// 목 서버(MSW). Go 서버 없이 화면을 처음부터 끝까지 눌러 볼 수 있게 openapi.yaml 의 엔드포인트 55개에 답합니다.
// 상태는 db.ts 에 있고, 응답 모양은 contract.test.ts 가 명세와 대조합니다.
// 메일 인증 코드는 항상 123456, 본인 인증은 누르면 바로 통과합니다(제공자 미정).
import { http, HttpResponse, type HttpResponseResolver } from 'msw'
import type { CandidateDetail, ErrorCode, Interest, Me, MyMatch, Photo, Ranking } from '../api/types'
import type { components } from '../api/schema'
import { isBodyType, isHeightCm } from '../logic/appearance'
import { normalizePhone } from '../logic/validate'
import {
  CONSENT_DOCS,
  candidatesView,
  db,
  entryView,
  missingSteps,
  nextId,
  save,
  uuid,
  windowOpen,
  type MockState,
  type Window,
} from './db'
import { makeCandidateDetail, makeMatchDetail, silhouette, SURVEY_EXAMPLES, userId } from './fixtures'
import { findRegion, REGIONS, reachOf } from './regions'
import { MOCK_CODE, MOCK_EMAIL } from './scenarios'

type Schemas = components['schemas']

const API = '*/api/v1'

// ─── 응답 도우미 ──────────────────────────────────────────

const json = (body: unknown, status = 200) => HttpResponse.json(body as never, { status })
const noContent = () => new HttpResponse(null, { status: 204 })

function fail(status: number, code: ErrorCode, message: string, fields?: { field: string; code: string }[]) {
  return HttpResponse.json({ error: fields ? { code, message, fields } : { code, message } }, { status })
}

const unauthenticated = () => fail(401, 'unauthenticated', '로그인이 필요해요.')
const notFound = () => fail(404, 'not_found', '찾을 수 없어요.')
const phaseClosed = () => fail(409, 'phase_closed', '지금은 바꿀 수 없는 때예요.')
const badRequest = (message = '요청 모양이 맞지 않아요.') => fail(400, 'invalid_request', message)

type Resolver = HttpResponseResolver<Record<string, string | readonly string[]>, never>
type Info = Parameters<Resolver>[0]

/** 로그인이 필요한 요청. 쿠키 방식 쓰기 요청에 X-Requested-With 가 없으면 서버처럼 400 */
function signedIn(handler: (s: MockState, info: Info) => Response | Promise<Response>): Resolver {
  return async (info) => {
    const write = !['GET', 'HEAD'].includes(info.request.method)
    if (write && !info.request.headers.get('authorization') && info.request.headers.get('x-requested-with') !== 'fair-match') {
      return badRequest('X-Requested-With 헤더가 필요해요.')
    }
    const s = db()
    if (!s.signedIn) return unauthenticated()
    const res = await handler(s, info)
    save()
    return res
  }
}

/** 참가 중인 사람만. 시즌 번호가 다르면 404 */
function participant(handler: (s: MockState, info: Info) => Response | Promise<Response>): Resolver {
  return signedIn((s, info) => {
    if (Number(info.params.season_id) !== s.season.id) return notFound()
    if (!s.entry || s.entry.status === 'cancelled') return fail(403, 'not_participant', '이번 시즌 참가자가 아니에요.')
    return handler(s, info)
  })
}

function within(s: MockState, w: Window, handler: () => Response | Promise<Response>) {
  return windowOpen(s, w) ? handler() : phaseClosed()
}

async function body<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T
  } catch {
    return null
  }
}

const now = () => new Date().toISOString()
const hint = (phone: string) => phone.slice(-4)

function signIn(s: MockState, over: Partial<Me>) {
  s.signedIn = true
  s.hasAccount = true
  s.me = { ...s.me, ...over }
}

function myMatchFor(s: MockState): MyMatch {
  // 발표 전에는 상호 호감 확정자도 모두 waiting(명세 getMyMatch)
  if (s.season.phase !== 'announced' && s.season.phase !== 'closed') return { status: 'waiting', round: 0, match: null, rematch: null }
  return s.match
}

/** 개인 메일 도메인. 나머지는 모두 허용 목록에 있는 회사·학교로 봅니다. */
const isPersonalMail = (email: string) => ['gmail.com', 'naver.com', 'daum.net', 'kakao.com'].includes(email.split('@')[1]!.toLowerCase())

function organizationOf(route: Schemas['Route'] | undefined, email: string): Schemas['Organization'] | null {
  if (route === 'work' || (route === 'area' && !isPersonalMail(email))) return { kind: 'company', name: '예시 주식회사' }
  if (route === 'school') return { kind: 'school', name: '예시대학교' }
  return null
}

// ─── 엔드포인트 ──────────────────────────────────────────

export const handlers = [
  // 시즌과 공개 정보
  http.get(`${API}/seasons/current`, () => json(db().season)),
  http.get(`${API}/regions`, () => json({ regions: REGIONS })),
  http.get(`${API}/regions/:region_code/reach`, ({ params }) => {
    const origin = findRegion(String(params.region_code))
    return origin ? json(reachOf(origin)) : notFound()
  }),
  http.get(`${API}/consents/current`, () => json({ documents: CONSENT_DOCS })),
  http.get(`${API}/invites/:code`, ({ params }) => {
    const s = db()
    const invite = s.invites.find((i) => i.code === params.code)
    const valid = !invite || invite.status === 'open'
    // 목 서버에서는 모르는 코드도 여성 초대장으로 봅니다(링크를 손으로 만들어 볼 수 있게).
    if (!/^[A-HJ-NP-Z2-9]{10}$/.test(String(params.code))) return notFound()
    return json({
      valid,
      gender: invite?.gender ?? 'female',
      season: { id: s.season.id, name: s.season.name, recruit_ends_at: s.season.schedule.recruit_ends_at },
    })
  }),

  // 메일 인증과 로그인
  http.post(`${API}/auth/email/start`, async ({ request }) => {
    const s = db()
    const b = await body<Schemas['EmailStartRequest']>(request)
    if (!b || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email ?? '') || !['signup', 'login'].includes(b.intent)) {
      return fail(400, 'invalid_request', '메일 주소를 다시 확인해 주세요.', [{ field: 'email', code: 'invalid' }])
    }
    if (b.intent === 'signup' && !b.route) return badRequest()
    // 모집 지역이 있는 시즌은 위치 확인과 초대만, 없는 시즌은 위치 확인을 뺀 나머지만
    if (b.intent === 'signup' && b.route !== 'invite' && (b.route === 'area') !== (s.season.recruit_area !== null)) return badRequest()
    if (b.intent === 'signup' && (b.route === 'work' || b.route === 'school') && isPersonalMail(b.email)) {
      return fail(422, 'domain_not_allowed', '회사나 학교 메일로만 가입할 수 있어요.')
    }
    const id = uuid()
    const expires = new Date(Date.now() + 10 * 60_000).toISOString()
    s.challenges[id] = { email: b.email, intent: b.intent, route: b.route, invite_code: b.invite_code, expires_at: expires }
    save()
    const organization = b.intent === 'signup' ? organizationOf(b.route, b.email) : null
    return json({ challenge_id: id, expires_at: expires, resend_after_seconds: 60, organization }, 202)
  }),
  http.post(`${API}/auth/email/verify`, async ({ request }) => {
    const s = db()
    const b = await body<Schemas['EmailVerifyRequest']>(request)
    const c = b && s.challenges[b.challenge_id]
    if (!b || !c) return fail(422, 'invalid_code', '코드를 다시 받아 주세요.')
    if (Date.parse(c.expires_at) < Date.now()) return fail(422, 'code_expired', '코드가 만료됐어요. 다시 받아 주세요.')
    if (b.code !== MOCK_CODE) return fail(422, 'invalid_code', '코드가 맞지 않아요.')
    const known = s.hasAccount && c.email.toLowerCase() === s.me.email.toLowerCase()
    if (c.intent === 'login' && !known) return fail(422, 'no_account', '이 메일로 가입한 계정이 없어요.')
    delete s.challenges[b.challenge_id]
    if (known) signIn(s, {})
    else {
      signIn(s, {
        email: c.email,
        route: c.route ?? 'work',
        organization: organizationOf(c.route, c.email),
        identity: { verified: false, gender: null, birth_year: null },
        consents: [],
        created_at: now(),
      })
    }
    save()
    return json({ me: s.me, created: !known })
  }),
  http.post(`${API}/auth/logout`, () => {
    const s = db()
    s.signedIn = false
    save()
    return noContent()
  }),

  // 본인 인증과 동의
  http.post(
    `${API}/me/identity/start`,
    signedIn((s) => {
      if (s.me.identity.verified) return fail(409, 'already_verified', '이미 본인 인증을 마쳤어요.')
      s.identityPending = uuid()
      return json({ verification_id: s.identityPending, provider: 'mock', params: {} })
    }),
  ),
  http.post(
    `${API}/me/identity/complete`,
    signedIn(async (s, { request }) => {
      const b = await body<Schemas['IdentityCompleteRequest']>(request)
      if (!b || b.verification_id !== s.identityPending) return badRequest()
      s.identityPending = null
      // 초대 경로면 초대장 성별을 따릅니다. 목 서버의 초대장은 여성 초대장입니다.
      const gender = s.me.route === 'invite' ? 'female' : 'male'
      s.me.identity = { verified: true, gender, birth_year: 1996 }
      return json(s.me)
    }),
  ),
  http.post(
    `${API}/me/consents`,
    signedIn(async (s, { request }) => {
      const b = await body<Schemas['ConsentRequest']>(request)
      if (!b?.items?.length) return badRequest()
      for (const item of b.items) {
        const doc = CONSENT_DOCS.find((d) => d.kind === item.kind)
        if (!doc || doc.version !== item.version) return fail(422, 'consent_outdated', '동의서가 바뀌었어요. 다시 읽어 주세요.')
        s.me.consents = [...s.me.consents.filter((c) => c.kind !== item.kind), { kind: item.kind, version: item.version, agreed_at: now() }]
      }
      return json(s.me)
    }),
  ),
  http.delete(
    `${API}/me/consents/sensitive`,
    signedIn((s) => {
      s.me.consents = s.me.consents.filter((c) => c.kind !== 'sensitive')
      const religion = SURVEY_EXAMPLES.filter((q) => q.sensitive).map((q) => q.key)
      for (const key of religion) delete s.answers[key]
      return noContent()
    }),
  ),

  // 내 정보
  http.get(`${API}/me`, signedIn((s) => json(s.me))),
  http.patch(
    `${API}/me`,
    signedIn(async (s, { request }) => {
      const b = await body<Schemas['MePatch']>(request)
      if (!b) return badRequest()
      if (typeof b.notify_email === 'boolean') s.me.notify_email = b.notify_email
      return json(s.me)
    }),
  ),
  http.delete(
    `${API}/me`,
    signedIn((s) => {
      s.signedIn = false
      s.hasAccount = false
      s.entry = null
      s.profile = null
      s.contact = null
      s.photos = []
      s.answers = {}
      return noContent()
    }),
  ),
  http.get(
    `${API}/me/export`,
    signedIn((s) => json({ me: s.me, profile: s.profile, photos: s.photos, entry: entryView(s), answers: s.answers })),
  ),
  http.get(`${API}/me/profile`, signedIn((s) => json(profileView(s)))),
  http.put(
    `${API}/me/profile`,
    signedIn(async (s, { request }) => {
      const b = await body<Schemas['ProfileInput']>(request)
      if (!b || typeof b.display_name !== 'string' || typeof b.intro !== 'string') return badRequest()
      const name = b.display_name.trim()
      if (!name) return fail(400, 'invalid_request', '이름을 적어 주세요.', [{ field: 'display_name', code: 'required' }])
      if ([...name].length > 12) return fail(400, 'invalid_request', '이름은 12자까지예요.', [{ field: 'display_name', code: 'too_long' }])
      if (!isHeightCm(b.height_cm)) return fail(400, 'invalid_request', '키를 확인해 주세요.', [{ field: 'height_cm', code: 'invalid' }])
      if (!isBodyType(b.body_type)) return fail(400, 'invalid_request', '체형을 선택해 주세요.', [{ field: 'body_type', code: 'invalid' }])
      s.profile = {
        display_name: name,
        height_cm: b.height_cm,
        body_type: b.body_type,
        intro: b.intro.trim(),
        headline: b.headline?.trim() || null,
      }
      return json(profileView(s))
    }),
  ),
  http.put(
    `${API}/me/contact`,
    signedIn(async (s, { request }) => {
      const b = await body<Schemas['Contact']>(request)
      if (!b || !['phone', 'kakao', 'instagram', 'other'].includes(b.kind) || !b.value?.trim()) return badRequest()
      if (b.kind === 'phone' && !normalizePhone(b.value)) {
        return fail(400, 'invalid_request', '휴대폰 번호를 다시 확인해 주세요.', [{ field: 'value', code: 'invalid' }])
      }
      s.contact = { kind: b.kind, value: b.value.trim() }
      return json(profileView(s))
    }),
  ),

  // 사진
  http.get(`${API}/me/photos`, signedIn((s) => json({ photos: s.photos }))),
  http.post(
    `${API}/me/photos`,
    signedIn(async (s, { request }) => {
      if (s.photos.length >= 6) return fail(409, 'quota_exceeded', '사진은 6장까지 올릴 수 있어요.')
      let file: File | null = null
      try {
        const form = await request.formData()
        const f = form.get('file')
        file = typeof f === 'string' ? null : f
      } catch {
        return badRequest()
      }
      if (!file) return badRequest()
      if (file.size > 10 * 1024 * 1024) return fail(413, 'file_too_large', '10MB 이하 사진만 올릴 수 있어요.')
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        return fail(422, 'photo_invalid', 'JPG, PNG, WebP 사진만 올릴 수 있어요.')
      }
      const base = silhouette(s.photos.length)
      const url = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : base.url
      const photo: Photo = { ...base, id: uuid(), url, position: s.photos.length + 1 }
      s.photos = [...s.photos, photo]
      return json(photo, 201)
    }),
  ),
  http.put(
    `${API}/me/photos/order`,
    signedIn(async (s, { request }) => {
      const b = await body<Schemas['PhotoOrder']>(request)
      const ids = b?.photo_ids ?? []
      const same = ids.length === s.photos.length && ids.every((id) => s.photos.some((p) => p.id === id))
      if (!same) return fail(422, 'invalid_request', '사진 목록이 맞지 않아요.')
      s.photos = ids.map((id, i) => ({ ...s.photos.find((p) => p.id === id)!, position: i + 1 }))
      return json({ photos: s.photos })
    }),
  ),
  http.delete(
    `${API}/me/photos/:photo_id`,
    signedIn((s, { params }) => {
      if (!s.photos.some((p) => p.id === params.photo_id)) return notFound()
      if (s.entry?.status === 'ready' && s.photos.length <= 3) {
        return fail(409, 'photo_minimum', '참가 중에는 사진을 3장보다 적게 둘 수 없어요.')
      }
      s.photos = s.photos.filter((p) => p.id !== params.photo_id).map((p, i) => ({ ...p, position: i + 1 }))
      return noContent()
    }),
  ),

  // 참가
  http.post(
    `${API}/seasons/:season_id/entry`,
    signedIn((s, { params }) => {
      if (Number(params.season_id) !== s.season.id) return notFound()
      if (s.entry && s.entry.status !== 'cancelled') return json(entryView(s), 200)
      if (!s.me.identity.verified) return fail(403, 'identity_required', '본인 인증을 먼저 해 주세요.')
      if (missingSteps(s).includes('consents')) return fail(403, 'consent_required', '참가 규칙에 먼저 동의해 주세요.')
      if (!windowOpen(s, 'recruit')) return phaseClosed()
      s.entry = {
        status: 'onboarding',
        gender: s.me.identity.gender ?? 'male',
        birth_year_min: null,
        birth_year_max: null,
        age_set: false,
        region_code: null,
        distance_level: null,
        exclude_same_org: s.me.organization !== null,
        rematch_opt_in: true,
      }
      return json(entryView(s), 201)
    }),
  ),
  http.get(
    `${API}/seasons/:season_id/entry`,
    signedIn((s, { params }) => {
      if (Number(params.season_id) !== s.season.id || !s.entry) return notFound()
      return json(entryView(s))
    }),
  ),
  http.patch(
    `${API}/seasons/:season_id/entry`,
    participant(async (s, { request }) => {
      const b = await body<Schemas['EntryPatch']>(request)
      if (!b || Object.keys(b).length === 0) return badRequest()
      const e = s.entry!
      const onlyRematch = Object.keys(b).every((k) => k === 'rematch_opt_in')
      if (!windowOpen(s, onlyRematch ? 'rematch' : 'recruit')) return phaseClosed()
      if ('birth_year_min' in b || 'birth_year_max' in b) {
        e.birth_year_min = b.birth_year_min ?? null
        e.birth_year_max = b.birth_year_max ?? null
        e.age_set = true
      }
      if (b.region_code !== undefined) {
        if (!findRegion(b.region_code)) return fail(422, 'region_not_allowed', '이번 시즌은 서울·경기·인천만 받아요.')
        e.region_code = b.region_code
      }
      if (b.distance_level !== undefined) {
        if (b.distance_level < 1 || b.distance_level > 5) return badRequest()
        e.distance_level = b.distance_level
      }
      if (b.exclude_same_org !== undefined) e.exclude_same_org = b.exclude_same_org
      if (b.rematch_opt_in !== undefined) {
        e.rematch_opt_in = b.rematch_opt_in
        if (s.match.rematch) s.match = { ...s.match, rematch: { ...s.match.rematch, opted_in: b.rematch_opt_in } }
      }
      return json(entryView(s))
    }),
  ),
  http.delete(
    `${API}/seasons/:season_id/entry`,
    participant((s) => {
      s.entry = { ...s.entry!, status: 'cancelled' }
      return noContent()
    }),
  ),
  http.post(
    `${API}/seasons/:season_id/entry/complete`,
    participant((s) =>
      within(s, 'recruit', () => {
        const missing = missingSteps(s)
        if (missing.length > 0) {
          return fail(
            422,
            'onboarding_incomplete',
            '아직 끝내지 않은 단계가 있어요.',
            missing.map((step) => ({ field: step, code: 'missing' })),
          )
        }
        s.entry = { ...s.entry!, status: 'ready' }
        return json(entryView(s))
      }),
    ),
  ),

  // 설문
  http.get(`${API}/seasons/:season_id/survey`, () => json({ questions: SURVEY_EXAMPLES })),
  http.get(
    `${API}/seasons/:season_id/entry/survey`,
    participant((s) => json({ answers: Object.entries(s.answers).map(([question_key, a]) => ({ ...a, question_key })) })),
  ),
  http.put(
    `${API}/seasons/:season_id/entry/survey/:question_key`,
    participant(async (s, { request, params }) =>
      within(s, 'recruit', async () => {
        const q = SURVEY_EXAMPLES.find((x) => x.key === params.question_key)
        if (!q) return notFound()
        const b = await body<Schemas['SurveyAnswerInput']>(request)
        if (!b || typeof b.value !== 'number') return badRequest()
        const values = q.options.map((o) => o.value)
        const invalid =
          !values.includes(b.value) ||
          (q.kind === 'conversation' && b.must_match) ||
          (b.must_match && (b.accept.length === 0 || b.accept.some((v) => !values.includes(v)))) ||
          (!b.must_match && b.accept.length > 0)
        if (invalid) return fail(422, 'invalid_answer', '답을 다시 골라 주세요.')
        if (q.sensitive && !s.me.consents.some((c) => c.kind === 'sensitive')) {
          return fail(422, 'sensitive_consent_required', '종교 문항은 민감정보 동의가 필요해요.')
        }
        s.answers[q.key] = { value: b.value, must_match: b.must_match, accept: b.accept, hidden: b.hidden }
        return json({ ...s.answers[q.key], question_key: q.key })
      }),
    ),
  ),
  http.delete(
    `${API}/seasons/:season_id/entry/survey/:question_key`,
    participant((s, { params }) =>
      within(s, 'recruit', () => {
        delete s.answers[String(params.question_key)]
        return noContent()
      }),
    ),
  ),

  // 피하고 싶은 사람, 만나고 싶었던 사람
  http.get(
    `${API}/seasons/:season_id/entry/exclusions`,
    participant((s) => json({ exclude_same_org: s.entry!.exclude_same_org, items: s.exclusions })),
  ),
  http.post(
    `${API}/seasons/:season_id/entry/exclusions`,
    participant(async (s, { request }) =>
      within(s, 'recruit', async () => {
        const b = await body<Schemas['PhoneInput']>(request)
        const phone = b && normalizePhone(b.phone ?? '')
        if (!phone) return fail(400, 'invalid_request', '휴대폰 번호를 다시 확인해 주세요.', [{ field: 'phone', code: 'invalid' }])
        if (s.exclusions.length >= 50) return fail(409, 'quota_exceeded', '한 시즌에 50명까지 적을 수 있어요.')
        const item = { id: nextId(), phone_hint: hint(phone), created_at: now() }
        s.exclusions = [...s.exclusions, item]
        return json(item, 201)
      }),
    ),
  ),
  http.delete(
    `${API}/seasons/:season_id/entry/exclusions/:exclusion_id`,
    participant((s, { params }) =>
      within(s, 'recruit', () => {
        if (!s.exclusions.some((e) => e.id === Number(params.exclusion_id))) return notFound()
        s.exclusions = s.exclusions.filter((e) => e.id !== Number(params.exclusion_id))
        return noContent()
      }),
    ),
  ),
  http.get(`${API}/seasons/:season_id/entry/crushes`, participant((s) => json({ items: s.crushes }))),
  http.put(
    `${API}/seasons/:season_id/entry/crushes/:position`,
    participant(async (s, { request, params }) =>
      within(s, 'recruit', async () => {
        const position = Number(params.position)
        if (![1, 2, 3].includes(position)) return notFound()
        const b = await body<Schemas['PhoneInput']>(request)
        const phone = b && normalizePhone(b.phone ?? '')
        if (!phone) return fail(422, 'invalid_phone', '휴대폰 번호를 다시 확인해 주세요.')
        if (s.crushes.some((c) => c.position !== position && c.phone_hint === hint(phone))) {
          return fail(422, 'invalid_phone', '같은 번호를 두 번 적었어요.')
        }
        const item = { position, phone_hint: hint(phone) }
        s.crushes = [...s.crushes.filter((c) => c.position !== position), item].sort((a, b) => a.position - b.position)
        return json(item)
      }),
    ),
  ),
  http.delete(
    `${API}/seasons/:season_id/entry/crushes/:position`,
    participant((s, { params }) =>
      within(s, 'recruit', () => {
        s.crushes = s.crushes.filter((c) => c.position !== Number(params.position))
        return noContent()
      }),
    ),
  ),

  // 후보와 관심, 순위
  http.get(
    `${API}/seasons/:season_id/candidates`,
    participant((s) => {
      if (s.season.phase === 'recruiting') return phaseClosed()
      const deadline = s.season.phase === 'browsing' ? s.season.schedule.interest_ends_at : s.season.schedule.rank_ends_at
      const candidates = candidatesView(s)
      return json({ candidates, viewed_count: candidates.filter((c) => c.viewed).length, deadline })
    }),
  ),
  http.get(
    `${API}/seasons/:season_id/candidates/:user_id`,
    participant((s, { params }) => {
      const i = s.candidates.findIndex((c) => c.user_id === params.user_id)
      if (i < 0) return notFound()
      const detail: CandidateDetail = { ...makeCandidateDetail(i), ...candidatesView(s)[i]! }
      return json(detail)
    }),
  ),
  http.post(
    `${API}/seasons/:season_id/candidates/:user_id/viewed`,
    participant((s, { params }) => {
      const c = s.candidates.find((x) => x.user_id === params.user_id)
      if (!c) return notFound()
      c.viewed = true
      return noContent()
    }),
  ),
  http.get(
    `${API}/seasons/:season_id/interest`,
    participant((s) => json({ to_user_id: s.interestTo, editable_until: s.season.schedule.interest_ends_at } satisfies Interest)),
  ),
  http.put(
    `${API}/seasons/:season_id/interest`,
    participant(async (s, { request }) =>
      within(s, 'interest', async () => {
        const b = await body<{ to_user_id: string }>(request)
        if (!b?.to_user_id) return badRequest()
        if (!s.candidates.some((c) => c.user_id === b.to_user_id)) return fail(422, 'not_candidate', '내 후보에게만 보낼 수 있어요.')
        s.interestTo = b.to_user_id
        return json({ to_user_id: s.interestTo, editable_until: s.season.schedule.interest_ends_at } satisfies Interest)
      }),
    ),
  ),
  http.delete(
    `${API}/seasons/:season_id/interest`,
    participant((s) =>
      within(s, 'interest', () => {
        s.interestTo = null
        return noContent()
      }),
    ),
  ),
  http.get(
    `${API}/seasons/:season_id/ranking`,
    participant((s) =>
      json({ candidate_ids: s.ranking.ids, submitted_at: s.ranking.submitted_at, editable_until: s.season.schedule.rank_ends_at } satisfies Ranking),
    ),
  ),
  http.put(
    `${API}/seasons/:season_id/ranking`,
    participant(async (s, { request }) =>
      within(s, 'ranking', async () => {
        const b = await body<Schemas['RankingInput']>(request)
        if (!b || !Array.isArray(b.candidate_ids)) return badRequest()
        const ids = b.candidate_ids
        if (new Set(ids).size !== ids.length || ids.some((id) => !s.candidates.some((c) => c.user_id === id))) {
          return fail(422, 'not_candidate', '후보가 아닌 사람이 들어 있어요.')
        }
        s.ranking = { ids, submitted_at: now() }
        return json({ candidate_ids: ids, submitted_at: s.ranking.submitted_at, editable_until: s.season.schedule.rank_ends_at } satisfies Ranking)
      }),
    ),
  ),

  // 매칭과 피드백
  http.get(`${API}/seasons/:season_id/match`, participant((s) => json(myMatchFor(s)))),
  http.post(
    `${API}/matches/:match_id/response`,
    signedIn(async (s, { request, params }) => {
      const m = myMatchFor(s).match
      if (!m || m.id !== Number(params.match_id)) return notFound()
      if (m.kind === 'mutual') return fail(409, 'no_response_needed', '서로 적은 사이라 수락이 필요 없어요.')
      if (m.my_response !== null) return fail(409, 'already_responded', '이미 답했어요.')
      if (m.accept_deadline && Date.parse(m.accept_deadline) <= Date.now()) return phaseClosed()
      const b = await body<{ response: 'accept' | 'decline' }>(request)
      if (!b || !['accept', 'decline'].includes(b.response)) return badRequest()
      const accepted = b.response === 'accept'
      // 목 서버에서는 내가 거절하면 바로 이어지지 않은 것으로, 수락하면 상대를 기다리는 것으로 둡니다.
      s.match = accepted
        ? { ...s.match, status: 'waiting_partner', match: { ...m, my_response: 'accepted' } }
        : {
            status: 'not_connected',
            round: s.match.round,
            match: null,
            rematch: { scheduled_at: s.season.schedule.rematch_at, opted_in: s.entry?.rematch_opt_in ?? true },
          }
      return json(s.match)
    }),
  ),
  http.get(
    `${API}/matches/:match_id/feedback`,
    signedIn((s, { params }) => {
      const m = myMatchFor(s).match
      if (!m || m.id !== Number(params.match_id)) return notFound()
      return json(feedbackView(s, m.partner.display_name))
    }),
  ),
  http.put(
    `${API}/matches/:match_id/feedback`,
    signedIn(async (s, { request, params }) => {
      const m = myMatchFor(s).match
      if (!m || m.id !== Number(params.match_id)) return notFound()
      const b = await body<{ answers: Schemas['FeedbackAnswer'][] }>(request)
      if (!b?.answers?.length) return badRequest()
      for (const a of b.answers) s.feedback = [...s.feedback.filter((x) => x.question_key !== a.question_key), a]
      return json(feedbackView(s, m.partner.display_name))
    }),
  ),

  // 초대
  http.get(`${API}/seasons/:season_id/invites`, participant((s) => json(inviteOverview(s)))),
  http.post(
    `${API}/seasons/:season_id/invites`,
    participant(async (s, { request }) =>
      within(s, 'recruit', async () => {
        const b = await body<{ gender: 'male' | 'female' }>(request)
        if (!b || !['male', 'female'].includes(b.gender)) return badRequest()
        if (!s.season.invites_open) return phaseClosed()
        const quota = inviteOverview(s).quotas.find((q) => q.gender === b.gender)!
        if (quota.remaining <= 0) return fail(409, 'quota_exceeded', '이 성별 초대장을 다 썼어요.')
        const code = inviteCode(nextId())
        const invite = {
          code,
          url: `${typeof location === 'undefined' ? 'http://localhost:5173' : location.origin}/i/${code}`,
          gender: b.gender,
          status: 'open' as const,
          created_at: now(),
        }
        s.invites = [...s.invites, invite]
        return json(invite, 201)
      }),
    ),
  ),
  http.delete(
    `${API}/seasons/:season_id/invites/:code`,
    participant((s, { params }) => {
      const invite = s.invites.find((i) => i.code === params.code)
      if (!invite) return notFound()
      s.invites = s.invites.map((i) => (i.code === params.code ? { ...i, status: 'revoked' as const } : i))
      return noContent()
    }),
  ),

  // 신고
  http.post(
    `${API}/reports`,
    signedIn(async (s, { request }) => {
      const b = await body<Schemas['ReportInput']>(request)
      if (!b || !b.target_user_id || !b.reason) return badRequest()
      const target =
        s.candidates.find((c) => c.user_id === b.target_user_id)?.display_name ??
        (s.match.match?.partner.user_id === b.target_user_id ? s.match.match.partner.display_name : undefined)
      if (!target) return notFound()
      const report = { id: nextId(), target_display_name: target, reason: b.reason, block: b.block, status: 'open' as const, created_at: now() }
      s.reports = [report, ...s.reports]
      return json(report, 201)
    }),
  ),
  http.get(`${API}/me/reports`, signedIn((s) => json({ reports: s.reports }))),
]

// ─── 응답 모양 만들기 ─────────────────────────────────────

function profileView(s: MockState): Schemas['Profile'] {
  return {
    display_name: s.profile?.display_name ?? null,
    height_cm: s.profile?.height_cm ?? null,
    body_type: s.profile?.body_type ?? null,
    intro: s.profile?.intro ?? null,
    headline: s.profile?.headline ?? null,
    contact: s.contact,
  }
}

function feedbackView(s: MockState, partnerName: string): Schemas['Feedback'] {
  return {
    available_at: s.season.schedule.announce_at,
    questions: [
      { key: 'contacted', prompt: `${partnerName} 님과\n연락해 봤나요?`, kind: 'choice', options: [{ value: 1, label: '네, 연락했어요' }, { value: 0, label: '아직이요' }] },
      { key: 'met', prompt: '만나 봤나요?', kind: 'choice', options: [{ value: 1, label: '네, 만났어요' }, { value: 0, label: '아직이요' }] },
      { key: 'again', prompt: '다음 시즌에도\n참여하고 싶나요?', kind: 'choice', options: [{ value: 1, label: '네' }, { value: 0, label: '아니요' }, { value: 2, label: '잘 모르겠어요' }] },
      { key: 'comment', prompt: '더 하고 싶은\n말이 있나요?', kind: 'text' },
    ],
    answers: s.feedback,
  }
}

function inviteOverview(s: MockState): Schemas['InviteOverview'] {
  const shortage = 'female' as const
  const used = (g: 'male' | 'female') => s.invites.filter((i) => i.gender === g && i.status !== 'revoked').length
  const quotas = (['female', 'male'] as const).map((gender) => {
    const limit = gender === shortage ? 3 : 1
    return { gender, limit, remaining: Math.max(0, limit - used(gender)) }
  })
  return {
    shortage_gender: shortage,
    quotas,
    invites: s.invites,
    invited_count: s.invites.filter((i) => i.status === 'redeemed').length,
  }
}

/** 헷갈리는 글자를 뺀 10자리 초대 코드 */
function inviteCode(n: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let x = n * 2654435761
  let code = ''
  for (let i = 0; i < 10; i++) {
    code += alphabet[x % alphabet.length]
    x = Math.floor(x / alphabet.length) + 7919 * (i + 1)
  }
  return code
}

// 시나리오 밖에서도 쓰는 값(테스트)
export const MOCK = { email: MOCK_EMAIL, code: MOCK_CODE, partnerId: userId(0), matchId: makeMatchDetail().id }
