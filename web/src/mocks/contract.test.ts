// 목 서버가 명세(api/openapi.yaml)대로 답하는지 확인합니다. 서버 쪽에는 같은 일을 하는
// server/api/contract_test.go 가 있어서, 두 테스트가 통과하면 웹이 보는 응답과 서버 응답의 모양이 같습니다.
// 엔드포인트 48개를 모두 한 번 이상 부르는지도 확인합니다.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020'
import addFormats from 'ajv-formats'
import { setupServer } from 'msw/node'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { demoToken } from '../app/demo'
import { toE164 } from '../logic/signup'
import { resetDb } from './db'
import { handlers, MOCK } from './handlers'
import type { ScenarioName } from './scenarios'

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'
interface Operation {
  operationId: string
  responses: Record<string, { $ref?: string; content?: Record<string, { schema: unknown }> }>
}
interface Spec {
  paths: Record<string, Partial<Record<Method, Operation>>>
  components: { responses: Record<string, { content?: Record<string, { schema: unknown }> }> }
}

const spec = parse(readFileSync(fileURLToPath(new URL('../../../api/openapi.yaml', import.meta.url)), 'utf8')) as Spec
const ajv = new Ajv2020({ strict: false, allErrors: true })
addFormats(ajv)
ajv.addSchema(spec as object, 'spec')

const ORIGIN = 'http://localhost'
const server = setupServer(...handlers)
const called = new Set<string>()

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

/**
 * 명세의 경로 틀(template)로 부르고, 응답 상태와 본문이 그 연산의 명세와 맞는지 확인한 뒤 본문을 돌려줍니다.
 * 쓰기 요청에는 웹과 같은 CSRF 헤더를 붙입니다.
 */
async function call(
  method: Method,
  template: string,
  params: Record<string, string | number> = {},
  body?: unknown,
): Promise<{ status: number; body: any }> {
  const op = spec.paths[template]?.[method]
  if (!op) throw new Error(`명세에 없는 요청: ${method.toUpperCase()} ${template}`)
  called.add(op.operationId)

  const path = template.replace(/\{(\w+)\}/g, (_, k: string) => encodeURIComponent(String(params[k])))
  const headers: Record<string, string> = method === 'get' ? {} : { 'X-Requested-With': 'fair-match' }
  let payload: BodyInit | undefined
  if (body instanceof FormData) payload = body
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  const res = await fetch(`${ORIGIN}/api/v1${path}`, { method: method.toUpperCase(), headers, body: payload })
  const text = await res.text()
  const json = text ? JSON.parse(text) : undefined

  const declared = op.responses[String(res.status)]
  expect(declared, `${op.operationId} 가 명세에 없는 상태 ${res.status} 로 답함: ${text}`).toBeDefined()
  const response = declared!.$ref ? spec.components.responses[declared!.$ref.split('/').pop()!]! : declared!
  const schema = response.content?.['application/json']?.schema
  if (schema) {
    const where = declared!.$ref ?? `#/paths/${pointer(template)}/${method}/responses/${res.status}`
    const validate = validator(`spec${where}/content/application~1json/schema`)
    expect(validate(json), `${op.operationId} ${res.status} 응답이 명세와 다름: ${ajv.errorsText(validate.errors)}\n${text}`).toBe(true)
  } else {
    expect(text, `${op.operationId} ${res.status} 는 본문이 없어야 함`).toBe('')
  }
  return { status: res.status, body: json }
}

const pointer = (template: string) => template.replace(/~/g, '~0').replace(/\//g, '~1')

const compiled = new Map<string, ReturnType<typeof ajv.compile>>()
function validator(ref: string) {
  let v = compiled.get(ref)
  if (!v) {
    v = ajv.compile({ $ref: ref })
    compiled.set(ref, v)
  }
  return v
}

function start(name: ScenarioName) {
  resetDb(name)
}

const S = 1 // 목 서버의 시즌 번호

/** 휴대폰 인증을 마친 새 번호 */
const NEW_PHONE = demoToken('+821011112222')

type Doc = { kind: string; version: string; required: boolean }

/** 필수 동의만 한 가입 요청 */
async function signUpBody() {
  const docs = (await call('get', '/consents/current')).body.documents as Doc[]
  const consents = docs.filter((d) => d.required).map(({ kind, version }) => ({ kind, version }))
  return { id_token: NEW_PHONE, client: 'web', route: 'area', birth_date: '1996-04-12', gender: 'female', consents }
}

describe('목 서버가 명세대로 답한다', () => {
  it('처음 온 사람: 휴대폰 인증으로 가입하고 참가 신청을 끝까지', async () => {
    start('visitor')
    expect((await call('get', '/seasons/current')).status).toBe(200)
    expect((await call('get', '/me')).status).toBe(401)
    expect((await call('get', '/invites/{code}', { code: 'ABCDEFGHJK' })).body.valid).toBe(true)
    expect((await call('get', '/invites/{code}', { code: 'nope' })).status).toBe(404)

    const auth = await call('post', '/auth/signup', {}, await signUpBody())
    expect(auth.body).toMatchObject({ created: true, me: { route: 'area', gender: 'female', birth_year: 1996, email: null, company_domain: null } })
    expect(auth.body.me.consents.map((c: Doc) => c.kind)).toEqual(['terms', 'privacy', 'adult'])

    expect((await call('post', '/seasons/{season_id}/entry', { season_id: S })).status).toBe(201)
    expect((await call('post', '/seasons/{season_id}/entry/complete', { season_id: S })).body.error.fields.length).toBeGreaterThan(0)

    await call('patch', '/seasons/{season_id}/entry', { season_id: S }, { birth_year_min: null, birth_year_max: null })
    const questions = (await call('get', '/seasons/{season_id}/survey', { season_id: S })).body.questions
    for (const q of questions) {
      await call('put', '/seasons/{season_id}/entry/survey/{question_key}', { season_id: S, question_key: q.key }, {
        value: q.options[0].value,
        must_match: q.kind === 'condition',
        accept: q.kind === 'condition' ? [q.options[0].value] : [],
        hidden: false,
      })
    }
    const bad = await call('put', '/seasons/{season_id}/entry/survey/{question_key}', { season_id: S, question_key: questions[0].key }, {
      value: 99, must_match: false, accept: [], hidden: false,
    })
    expect(bad.body.error.code).toBe('invalid_answer')
    await call('get', '/seasons/{season_id}/entry/survey', { season_id: S })
    await call('delete', '/seasons/{season_id}/entry/survey/{question_key}', { season_id: S, question_key: questions[0].key })
    await call('put', '/seasons/{season_id}/entry/survey/{question_key}', { season_id: S, question_key: questions[0].key }, {
      value: questions[0].options[0].value, must_match: false, accept: [], hidden: false,
    })

    for (let i = 0; i < 4; i++) {
      const form = new FormData()
      form.set('file', new File([new Uint8Array(10)], `p${i}.jpg`, { type: 'image/jpeg' }))
      expect((await call('post', '/me/photos', {}, form)).status).toBe(201)
    }
    const photos = (await call('get', '/me/photos')).body.photos as { id: string }[]
    await call('put', '/me/photos/order', {}, { photo_ids: [...photos].reverse().map((p) => p.id) })
    await call('delete', '/me/photos/{photo_id}', { photo_id: photos[0]!.id })

    const profile = { display_name: '지민', height_cm: 170, body_type: 'slim', intro: '안녕하세요', headline: null }
    expect((await call('put', '/me/profile', {}, { ...profile, height_cm: 160.5 })).body.error.fields[0].field).toBe('height_cm')
    expect((await call('put', '/me/profile', {}, { ...profile, body_type: 'unknown' })).body.error.fields[0].field).toBe('body_type')
    expect((await call('put', '/me/profile', {}, profile)).body).toMatchObject(profile)
    expect((await call('get', '/me/profile')).body).toMatchObject(profile)
    expect((await call('put', '/me/contact', {}, { kind: 'phone', value: '02-123-4567' })).body.error.fields[0].field).toBe('value')
    await call('put', '/me/contact', {}, { kind: 'kakao', value: 'jimin' })
    // 회사 메일이 없으면 참가를 확정하지 못합니다.
    expect((await call('post', '/seasons/{season_id}/entry/complete', { season_id: S })).body.error.fields.map((f: { field: string }) => f.field)).toEqual(['email'])
    expect((await call('patch', '/me', {}, { email: 'jimin@' })).body.error.fields[0].field).toBe('email')
    expect((await call('patch', '/me', {}, { email: 'jimin@mailinator.com' })).body.error.fields[0]).toEqual({ field: 'email', code: 'disposable' })
    expect((await call('patch', '/me', {}, { email: 'jimin@gmail.com' })).body.error.fields[0]).toEqual({ field: 'email', code: 'personal' })
    expect((await call('patch', '/me', {}, { email: 'Jimin@Example.com' })).body).toMatchObject({ email: 'jimin@example.com', company_domain: 'example.com' })

    const ex = await call('post', '/seasons/{season_id}/entry/exclusions', { season_id: S }, { phone: '010-1111-2222' })
    await call('get', '/seasons/{season_id}/entry/exclusions', { season_id: S })
    await call('delete', '/seasons/{season_id}/entry/exclusions/{exclusion_id}', { season_id: S, exclusion_id: ex.body.id })
    await call('put', '/seasons/{season_id}/entry/crushes/{position}', { season_id: S, position: 1 }, { phone: '010-3333-4444' })
    await call('get', '/seasons/{season_id}/entry/crushes', { season_id: S })
    await call('delete', '/seasons/{season_id}/entry/crushes/{position}', { season_id: S, position: 1 })

    const done = await call('post', '/seasons/{season_id}/entry/complete', { season_id: S })
    expect(done.body.status).toBe('ready')
    expect(done.body.onboarding.missing).toEqual([])

    await call('patch', '/me', {}, { notify_email: false })
    await call('get', '/me/export')
    const docs = (await call('get', '/consents/current')).body.documents as Doc[]
    const optional = docs.filter((d) => !d.required).map(({ kind, version }) => ({ kind, version }))
    await call('post', '/me/consents', {}, { items: optional })
    for (const { kind } of optional) await call('delete', '/me/consents/{kind}', { kind })
    expect((await call('get', '/me')).body.consents.map((c: Doc) => c.kind)).toEqual(['terms', 'privacy', 'adult'])
    await call('post', '/auth/logout')
    expect((await call('get', '/me')).status).toBe(401)
  })

  it('가입할 수 없는 경우와 이미 가입한 번호', async () => {
    start('visitor')
    const ok = await signUpBody()
    const code = async (change: object) => (await call('post', '/auth/signup', {}, { ...ok, ...change })).body.error.code
    expect(await code({ id_token: 'not-a-token' })).toBe('phone_unverified')
    expect(await code({ birth_date: `${new Date().getFullYear() - 19}-01-01` })).toBe('age_out_of_range')
    expect(await code({ birth_date: `${new Date().getFullYear() - 41}-01-01` })).toBe('age_out_of_range')
    expect(await code({ birth_date: '1996-02-30' })).toBe('invalid_request')
    expect(await code({ consents: ok.consents.filter((c) => c.kind !== 'adult') })).toBe('consent_required')
    expect(await code({ consents: ok.consents.map((c) => ({ ...c, version: 'old' })) })).toBe('consent_outdated')
    expect(await code({ route: 'invite' })).toBe('invite_invalid')
    expect((await call('get', '/me')).status).toBe(401)

    expect((await call('post', '/auth/signup', {}, { ...ok, route: 'invite', invite_code: 'ABCDEFGHJK' })).body.created).toBe(true)
    // 같은 번호로 다시 가입하면 그 계정으로 로그인하고, 보낸 가입 정보는 쓰지 않습니다.
    expect((await call('post', '/auth/signup', {}, { ...ok, gender: 'male' })).body).toMatchObject({ created: false, me: { gender: 'female', route: 'invite' } })
  })

  it('가입한 사람의 로그인, 없는 계정', async () => {
    start('returning')
    expect((await call('post', '/auth/login', {}, { id_token: NEW_PHONE, client: 'web' })).body.error.code).toBe('no_account')
    expect((await call('post', '/auth/login', {}, { id_token: 'not-a-token', client: 'web' })).body.error.code).toBe('phone_unverified')
    const auth = await call('post', '/auth/login', {}, { id_token: demoToken(toE164(MOCK.phone)), client: 'web' })
    expect(auth.body.created).toBe(false)
  })

  it('후보 둘러보기와 관심', async () => {
    start('browsing')
    const entry = await call('get', '/seasons/{season_id}/entry', { season_id: S })
    expect(entry.body.progress.candidates).toBe(7)
    const list = await call('get', '/seasons/{season_id}/candidates', { season_id: S })
    expect(list.body.candidates.every((c: { interest_to_me: unknown }) => c.interest_to_me === null)).toBe(true)
    const { user_id: id, height_cm, body_type } = list.body.candidates[3]
    const detail = await call('get', '/seasons/{season_id}/candidates/{user_id}', { season_id: S, user_id: id })
    expect(detail.body).toMatchObject({ height_cm, body_type })
    await call('post', '/seasons/{season_id}/candidates/{user_id}/viewed', { season_id: S, user_id: id })
    expect((await call('get', '/seasons/{season_id}/candidates/{user_id}', { season_id: S, user_id: '00000000-0000-4000-8000-999999999999' })).status).toBe(404)
    await call('get', '/seasons/{season_id}/interest', { season_id: S })
    await call('put', '/seasons/{season_id}/interest', { season_id: S }, { to_user_id: id })
    await call('delete', '/seasons/{season_id}/interest', { season_id: S })
    expect((await call('put', '/seasons/{season_id}/ranking', { season_id: S }, { items: [] })).body.error.code).toBe('phase_closed')
    expect((await call('patch', '/seasons/{season_id}/entry', { season_id: S }, { exclude_same_org: false })).body.error.code).toBe('phase_closed')
  })

  it('후보 0명이면 빈 목록과 progress 0', async () => {
    start('waiting')
    expect((await call('get', '/seasons/{season_id}/candidates', { season_id: S })).body.candidates).toEqual([])
    expect((await call('get', '/seasons/{season_id}/entry', { season_id: S })).body.progress.candidates).toBe(0)
    expect((await call('get', '/seasons/{season_id}/match', { season_id: S })).body.status).toBe('waiting')
  })

  it('순위 제출', async () => {
    start('ranking')
    const list = await call('get', '/seasons/{season_id}/candidates', { season_id: S })
    expect(list.body.candidates.filter((c: { interest_to_me: boolean }) => c.interest_to_me).length).toBe(1)
    const ids = list.body.candidates.map((c: { user_id: string }) => c.user_id).slice(0, 5) as string[]
    const items: { candidate_id: string; photo_id: string }[] = []
    for (const id of ids) {
      const detail = await call('get', '/seasons/{season_id}/candidates/{user_id}', { season_id: S, user_id: id })
      items.push({ candidate_id: id, photo_id: detail.body.photos[1].id })
    }
    await call('get', '/seasons/{season_id}/ranking', { season_id: S })
    const put = (body: object) => call('put', '/seasons/{season_id}/ranking', { season_id: S }, body)
    expect((await put({ items })).body.items).toEqual(items)
    expect((await call('get', '/seasons/{season_id}/ranking', { season_id: S })).body.items).toEqual(items)

    const [first, second] = items as [(typeof items)[0], (typeof items)[0]]
    expect((await put({ items: [first, first] })).status).toBe(400)
    expect((await put({ items: [{ candidate_id: first.candidate_id }] })).status).toBe(400)
    expect((await put({ items: [{ ...first, candidate_id: '00000000-0000-4000-8000-999999999999' }] })).body.error.code).toBe('not_candidate')
    expect((await put({ items: [second, { ...first, photo_id: '00000000-0000-4000-8000-999999999999' }] })).body.error.code).toBe('photo_unavailable')
    expect((await call('get', '/seasons/{season_id}/ranking', { season_id: S })).body.items).toEqual(items)
  })

  it('가장 많이 고른 내 사진은 재매칭의 수락 마감이 지난 뒤에만', async () => {
    start('rematch')
    const early = (await call('get', '/seasons/{season_id}/photo-result', { season_id: S })).body
    expect(Date.parse(early.available_at)).toBeGreaterThan(Date.now())
    expect(early.photos).toEqual([])

    start('photos')
    const result = (await call('get', '/seasons/{season_id}/photo-result', { season_id: S })).body
    expect(Date.parse(result.available_at)).toBeLessThan(Date.now())
    const mine = (await call('get', '/me/photos')).body.photos as { id: string }[]
    expect(result.photos.map((p: { id: string }) => p.id)).toEqual([mine[1]!.id])
  })

  it('발표 뒤: 수락, 신고, 재매칭 참여', async () => {
    start('respond')
    const m = await call('get', '/seasons/{season_id}/match', { season_id: S })
    expect(m.body.status).toBe('respond')
    const accepted = await call('post', '/matches/{match_id}/response', { match_id: m.body.match.id }, { response: 'accept' })
    expect(accepted.body.status).toBe('waiting_partner')
    expect((await call('post', '/matches/{match_id}/response', { match_id: m.body.match.id }, { response: 'decline' })).body.error.code).toBe('already_responded')
    await call('post', '/reports', {}, { season_id: S, target_user_id: MOCK.partnerId, reason: 'photo', block: true })
    await call('get', '/me/reports')

    start('mutual')
    const mutual = await call('get', '/seasons/{season_id}/match', { season_id: S })
    expect(mutual.body.match.kind).toBe('mutual')
    expect((await call('post', '/matches/{match_id}/response', { match_id: mutual.body.match.id }, { response: 'accept' })).body.error.code).toBe('no_response_needed')

    start('rematch')
    await call('patch', '/seasons/{season_id}/entry', { season_id: S }, { rematch_opt_in: false })
    expect((await call('get', '/seasons/{season_id}/match', { season_id: S })).body.rematch.opted_in).toBe(false)
    await call('delete', '/seasons/{season_id}/entry', { season_id: S })
    await call('delete', '/me')
  })

  it('피드백: 만난 사람에게만 또 만나고 싶은지, 짝을 못 찾은 사람에게도 재참여 의향을 묻는다', async () => {
    const get = async () => (await call('get', '/seasons/{season_id}/feedback', { season_id: S })).body
    const put = (question_key: string, value: number) => call('put', '/seasons/{season_id}/feedback', { season_id: S }, { answers: [{ question_key, value }] })
    const keys = (f: { questions: { key: string }[] }) => f.questions.map((q) => q.key)
    const answered = (f: { answers: { question_key: string }[] }) => f.answers.map((a) => a.question_key)

    start('connected')
    expect(keys(await get())).toEqual(['contacted', 'met', 'rejoin', 'comment'])
    expect((await put('meet_again', 1)).status).toBe(400)
    expect(keys((await put('met', 1)).body)).toEqual(['contacted', 'met', 'meet_again', 'rejoin', 'comment'])
    expect(answered((await put('meet_again', 1)).body)).toEqual(['met', 'meet_again'])
    expect(answered((await put('met', 0)).body)).toEqual(['met'])
    expect(answered((await put('met', 1)).body)).toEqual(['met'])

    start('unmatched')
    expect(Date.parse((await get()).available_at)).toBeGreaterThan(Date.now())
    expect((await put('rejoin', 1)).body.error.code).toBe('phase_closed')

    start('photos') // 짝 없이 매칭이 모두 끝난 뒤
    expect(keys(await get())).toEqual(['rejoin', 'comment'])
    expect(answered((await put('rejoin', 2)).body)).toEqual(['rejoin'])
    expect((await put('met', 1)).status).toBe(400)
  })

  it('쿠키 방식 쓰기 요청은 X-Requested-With 가 없으면 400(서버와 같음)', async () => {
    start('recruiting')
    const res = await fetch(`${ORIGIN}/api/v1/me`, { method: 'PATCH', body: JSON.stringify({ notify_email: false }) })
    expect(res.status).toBe(400)
  })

  it('명세의 엔드포인트를 모두 불렀다', () => {
    const methods: Method[] = ['get', 'post', 'put', 'patch', 'delete']
    const all = Object.values(spec.paths).flatMap((ops) => methods.flatMap((m) => (ops[m] ? [ops[m]!.operationId] : [])))
    expect(all.filter((id) => !called.has(id))).toEqual([])
    expect(all.length).toBe(49)
  })
})
