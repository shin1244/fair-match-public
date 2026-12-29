// 목 서버가 명세(api/openapi.yaml)대로 답하는지 확인합니다. 서버 쪽에는 같은 일을 하는
// server/api/contract_test.go 가 있어서, 두 테스트가 통과하면 웹이 보는 응답과 서버 응답의 모양이 같습니다.
// 엔드포인트 55개를 모두 한 번 이상 부르는지도 확인합니다.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020'
import addFormats from 'ajv-formats'
import { setupServer } from 'msw/node'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parse } from 'yaml'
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

describe('목 서버가 명세대로 답한다', () => {
  it('처음 온 사람: 가입, 동의, 본인 인증, 참가 신청을 끝까지', async () => {
    start('visitor')
    expect((await call('get', '/seasons/current')).status).toBe(200)
    expect((await call('get', '/me')).status).toBe(401)
    expect((await call('get', '/consents/current')).body.documents.length).toBeGreaterThan(0)
    expect((await call('get', '/invites/{code}', { code: 'ABCDEFGHJK' })).status).toBe(200)

    const wrongRoute = await call('post', '/auth/email/start', {}, { email: 'new@company.example', intent: 'signup', route: 'work' })
    expect(wrongRoute.body.error.code).toBe('invalid_request')
    const personal = await call('post', '/auth/email/start', {}, { email: 'a@gmail.com', intent: 'signup', route: 'area' })
    expect(personal.body.organization).toBeNull()
    const ch = await call('post', '/auth/email/start', {}, { email: 'new@company.example', intent: 'signup', route: 'area' })
    expect(ch.status).toBe(202)
    expect(ch.body.organization.kind).toBe('company')
    expect((await call('post', '/auth/email/verify', {}, { challenge_id: ch.body.challenge_id, code: '000000', client: 'web' })).body.error.code).toBe('invalid_code')
    const auth = await call('post', '/auth/email/verify', {}, { challenge_id: ch.body.challenge_id, code: MOCK.code, client: 'web' })
    expect(auth.body.created).toBe(true)

    expect((await call('post', '/seasons/{season_id}/entry', { season_id: S })).body.error.code).toBe('identity_required')
    const docs = (await call('get', '/consents/current')).body.documents as { kind: string; version: string; required: boolean }[]
    await call('post', '/me/consents', {}, { items: docs.map(({ kind, version }) => ({ kind, version })) })
    const idv = await call('post', '/me/identity/start')
    const me = await call('post', '/me/identity/complete', {}, { verification_id: idv.body.verification_id, provider_result: {} })
    expect(me.body.identity.verified).toBe(true)
    expect((await call('post', '/me/identity/start')).body.error.code).toBe('already_verified')

    expect((await call('post', '/seasons/{season_id}/entry', { season_id: S })).status).toBe(201)
    expect((await call('post', '/seasons/{season_id}/entry/complete', { season_id: S })).body.error.fields.length).toBeGreaterThan(0)

    await call('patch', '/seasons/{season_id}/entry', { season_id: S }, { birth_year_min: null, birth_year_max: null })
    const regions = (await call('get', '/regions')).body.regions
    await call('get', '/regions/{region_code}/reach', { region_code: regions[0].code })
    await call('patch', '/seasons/{season_id}/entry', { season_id: S }, { region_code: regions[0].code, distance_level: 3 })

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

    const ex = await call('post', '/seasons/{season_id}/entry/exclusions', { season_id: S }, { phone: '010-1111-2222' })
    await call('get', '/seasons/{season_id}/entry/exclusions', { season_id: S })
    await call('delete', '/seasons/{season_id}/entry/exclusions/{exclusion_id}', { season_id: S, exclusion_id: ex.body.id })
    await call('put', '/seasons/{season_id}/entry/crushes/{position}', { season_id: S, position: 1 }, { phone: '010-3333-4444' })
    await call('get', '/seasons/{season_id}/entry/crushes', { season_id: S })
    await call('delete', '/seasons/{season_id}/entry/crushes/{position}', { season_id: S, position: 1 })

    const done = await call('post', '/seasons/{season_id}/entry/complete', { season_id: S })
    expect(done.body.status).toBe('ready')
    expect(done.body.onboarding.missing).toEqual([])

    expect((await call('post', '/seasons/{season_id}/invites', { season_id: S }, { gender: 'female' })).body.error.code).toBe('phase_closed')

    await call('patch', '/me', {}, { notify_email: false })
    await call('get', '/me/export')
    await call('delete', '/me/consents/sensitive')
    await call('post', '/auth/logout')
    expect((await call('get', '/me')).status).toBe(401)
  })

  it('모집 지역이 없는 시즌: 회사·학교 메일로 가입하고, 위치 확인 경로는 없다', async () => {
    start('inviting')
    const signup = (email: string, route: string) => call('post', '/auth/email/start', {}, { email, intent: 'signup', route })
    expect((await signup('new@company.example', 'work')).body.organization.kind).toBe('company')
    expect((await signup('new@school.example', 'school')).body.organization.kind).toBe('school')
    expect((await signup('a@gmail.com', 'work')).body.error.code).toBe('domain_not_allowed')
    expect((await signup('new@company.example', 'area')).body.error.code).toBe('invalid_request')
  })

  it('참가자 초대를 연 시즌: 초대장 만들기와 거두기', async () => {
    start('inviting')
    const overview = await call('get', '/seasons/{season_id}/invites', { season_id: S })
    const invite = await call('post', '/seasons/{season_id}/invites', { season_id: S }, { gender: overview.body.shortage_gender })
    expect(invite.status).toBe(201)
    await call('delete', '/seasons/{season_id}/invites/{code}', { season_id: S, code: invite.body.code })
    expect((await call('get', '/invites/{code}', { code: invite.body.code })).body.valid).toBe(false)
  })

  it('가입한 사람의 로그인, 없는 계정', async () => {
    start('returning')
    const nobody = await call('post', '/auth/email/start', {}, { email: 'nobody@example.com', intent: 'login' })
    expect((await call('post', '/auth/email/verify', {}, { challenge_id: nobody.body.challenge_id, code: MOCK.code, client: 'web' })).body.error.code).toBe('no_account')
    const ch = await call('post', '/auth/email/start', {}, { email: MOCK.email, intent: 'login' })
    const auth = await call('post', '/auth/email/verify', {}, { challenge_id: ch.body.challenge_id, code: MOCK.code, client: 'web' })
    expect(auth.body.created).toBe(false)
  })

  it('후보 둘러보기와 관심', async () => {
    start('browsing')
    const entry = await call('get', '/seasons/{season_id}/entry', { season_id: S })
    expect(entry.body.progress.candidates).toBe(8)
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
    expect((await call('put', '/seasons/{season_id}/ranking', { season_id: S }, { candidate_ids: [] })).body.error.code).toBe('phase_closed')
    expect((await call('patch', '/seasons/{season_id}/entry', { season_id: S }, { distance_level: 2 })).body.error.code).toBe('phase_closed')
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
    const ids = list.body.candidates.map((c: { user_id: string }) => c.user_id).slice(0, 5)
    await call('get', '/seasons/{season_id}/ranking', { season_id: S })
    const saved = await call('put', '/seasons/{season_id}/ranking', { season_id: S }, { candidate_ids: ids })
    expect(saved.body.candidate_ids).toEqual(ids)
    expect((await call('put', '/seasons/{season_id}/ranking', { season_id: S }, { candidate_ids: [ids[0], ids[0]] })).status).toBe(422)
  })

  it('발표 뒤: 수락, 신고, 피드백, 재매칭 참여', async () => {
    start('respond')
    const m = await call('get', '/seasons/{season_id}/match', { season_id: S })
    expect(m.body.status).toBe('respond')
    const accepted = await call('post', '/matches/{match_id}/response', { match_id: m.body.match.id }, { response: 'accept' })
    expect(accepted.body.status).toBe('waiting_partner')
    expect((await call('post', '/matches/{match_id}/response', { match_id: m.body.match.id }, { response: 'decline' })).body.error.code).toBe('already_responded')
    await call('get', '/matches/{match_id}/feedback', { match_id: m.body.match.id })
    await call('put', '/matches/{match_id}/feedback', { match_id: m.body.match.id }, { answers: [{ question_key: 'contacted', value: 1 }] })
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

  it('쿠키 방식 쓰기 요청은 X-Requested-With 가 없으면 400(서버와 같음)', async () => {
    start('recruiting')
    const res = await fetch(`${ORIGIN}/api/v1/me`, { method: 'PATCH', body: JSON.stringify({ notify_email: false }) })
    expect(res.status).toBe(400)
  })

  it('명세의 엔드포인트를 모두 불렀다', () => {
    const methods: Method[] = ['get', 'post', 'put', 'patch', 'delete']
    const all = Object.values(spec.paths).flatMap((ops) => methods.flatMap((m) => (ops[m] ? [ops[m]!.operationId] : [])))
    expect(all.filter((id) => !called.has(id))).toEqual([])
    expect(all.length).toBe(55)
  })
})
