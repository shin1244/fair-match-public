// 목 서버의 상태. 시나리오에서 시작해 쓰기 요청을 반영하고, 브라우저에서는 localStorage 에 남겨
// 새로고침해도 이어집니다. 응답 모양은 openapi.yaml 을 따르고 contract.test.ts 가 확인합니다.
import type {
  CandidateSummary,
  Contact,
  Crush,
  Entry,
  Exclusion,
  Me,
  MyMatch,
  OnboardingStep,
  Photo,
  ProfileInput,
  RankedCandidate,
  Season,
  SurveyAnswerInput,
} from '../api/types'
import type { components } from '../api/schema'
import { isBodyType, isHeightCm } from '../logic/appearance'
import { ONBOARDING_ORDER } from '../logic/home'
import { toE164 } from '../logic/signup'
import { SURVEY_EXAMPLES } from './fixtures'
import { DEFAULT_SCENARIO, isScenarioName, MOCK_PHONE, SCENARIOS, type ScenarioName, type StoredEntry } from './scenarios'

type FeedbackAnswer = components['schemas']['FeedbackAnswer']
type Report = components['schemas']['Report']

export interface MockState {
  scenario: ScenarioName
  signedIn: boolean
  hasAccount: boolean
  /** 계정의 휴대폰 번호('+8210…') */
  phone: string
  season: Season
  me: Me
  profile: Required<ProfileInput> | null
  contact: Contact | null
  photos: Photo[]
  entry: StoredEntry | null
  answers: Record<string, SurveyAnswerInput>
  exclusions: Exclusion[]
  crushes: Crush[]
  candidates: CandidateSummary[]
  interestTo: string | null
  ranking: { items: RankedCandidate[]; submitted_at: string | null }
  match: MyMatch
  topPhotos: string[]
  feedback: FeedbackAnswer[]
  reports: Report[]
  seq: number
}

// 저장 모양이 바뀌면 번호를 올립니다. 옛 저장값에는 전에 입력한 값이 있을 수 있어 지웁니다.
const KEY = 'fm-mock-db-3'
const OLD_KEYS = ['fm-mock-db', 'fm-mock-db-2']

export function seedState(name: ScenarioName, now = new Date()): MockState {
  const s = SCENARIOS[name].seed(now)
  return {
    scenario: name,
    signedIn: s.signedIn,
    hasAccount: s.hasAccount,
    phone: toE164(MOCK_PHONE),
    season: s.season,
    me: s.me,
    profile: s.profile,
    contact: s.contact,
    photos: s.photos,
    entry: s.entry,
    answers: s.answers,
    exclusions: [],
    crushes: [],
    candidates: s.candidates,
    interestTo: s.interestTo,
    ranking: { items: s.ranking, submitted_at: s.ranking.length ? s.season.schedule.interest_ends_at : null },
    match: s.match,
    topPhotos: s.topPhotos,
    feedback: [],
    reports: [],
    seq: 100,
  }
}

let state: MockState | null = null

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** 지금 상태. 주소에 ?scenario= 가 있으면 그 시나리오로 다시 시작합니다. */
export function db(): MockState {
  const fromUrl = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('scenario')
  if (isScenarioName(fromUrl) && fromUrl !== consumedScenario) {
    consumedScenario = fromUrl
    state = seedState(fromUrl)
    save()
    return state
  }
  if (state) return state
  for (const key of OLD_KEYS) storage()?.removeItem(key)
  const saved = storage()?.getItem(KEY)
  if (saved) {
    try {
      state = JSON.parse(saved) as MockState
      // 새로고침하면 브라우저가 만든 임시 사진 주소(blob:)는 사라집니다.
      state.photos = state.photos.filter((p) => !p.url.startsWith('blob:'))
      return state
    } catch {
      // 모양이 바뀐 옛 저장값이면 새로 시작
    }
  }
  state = seedState(DEFAULT_SCENARIO)
  save()
  return state
}

let consumedScenario: string | null = null

/** 테스트용: 시나리오로 다시 시작 */
export function resetDb(name: ScenarioName, now = new Date()): MockState {
  state = seedState(name, now)
  save()
  return state
}

export function save(): void {
  if (state) storage()?.setItem(KEY, JSON.stringify(state))
}

export function nextId(): number {
  const s = db()
  s.seq += 1
  return s.seq
}

export function uuid(): string {
  const n = nextId().toString(16).padStart(12, '0')
  return `00000000-0000-4000-8000-${n}`
}

// ─── 계산해서 내보내는 값 ─────────────────────────────────

const ORIGIN = typeof location === 'undefined' ? 'http://localhost' : location.origin

/** 동의서. 문서는 web/public/docs 의 예시 쪽(실제 문서는 출시 전에 운영자가 씀) */
export const CONSENT_DOCS = [
  { kind: 'terms', version: '2026-12-01', title: '참가 규칙에 동의해요', url: `${ORIGIN}/docs/terms.html`, required: true },
  { kind: 'privacy', version: '2026-12-01', title: '개인정보 수집·이용에 동의해요', url: `${ORIGIN}/docs/privacy.html`, required: true },
  { kind: 'adult', version: '2026-12-01', title: '만 19세 이상이에요', url: `${ORIGIN}/docs/adult.html`, required: true },
  { kind: 'sensitive', version: '2026-12-01', title: '민감정보(종교) 처리 동의', url: `${ORIGIN}/docs/sensitive.html`, required: false },
  { kind: 'retention', version: '2026-12-01', title: '프로필을 1년 동안 보관해요', url: `${ORIGIN}/docs/retention.html`, required: false },
] as const

/** 서버 rules.MissingSteps 와 같은 규칙 */
export function missingSteps(s: MockState): OnboardingStep[] {
  const e = s.entry
  const missing = new Set<OnboardingStep>()
  const agreed = (kind: string, version: string) => s.me.consents.some((c) => c.kind === kind && c.version === version)
  if (CONSENT_DOCS.some((d) => d.required && !agreed(d.kind, d.version))) missing.add('consents')
  if (!e?.age_set) missing.add('age')
  if (SURVEY_EXAMPLES.some((q) => !q.sensitive && !s.answers[q.key])) missing.add('survey')
  if (s.photos.length < 3) missing.add('photos')
  if (!isHeightCm(s.profile?.height_cm) || !isBodyType(s.profile?.body_type)) missing.add('profile')
  if (!s.contact) missing.add('contact')
  if (!s.me.email) missing.add('email')
  return ONBOARDING_ORDER.filter((step) => missing.has(step))
}

export function entryView(s: MockState): Entry | null {
  const e = s.entry
  if (!e) return null
  const missing = missingSteps(s)
  const assigned = s.season.phase !== 'recruiting'
  return {
    season_id: s.season.id,
    status: e.status,
    gender: e.gender,
    age: { birth_year_min: e.birth_year_min, birth_year_max: e.birth_year_max },
    exclude_same_org: e.exclude_same_org,
    rematch_opt_in: e.rematch_opt_in,
    onboarding: { missing, complete: missing.length === 0 },
    progress:
      assigned && e.status === 'ready'
        ? {
            candidates: s.candidates.length,
            viewed: s.candidates.filter((c) => c.viewed).length,
            interest_sent: s.interestTo !== null,
            ranking_submitted: s.ranking.submitted_at !== null,
            ranking_count: s.ranking.items.length,
          }
        : null,
  }
}

/** 관심 마감 전에는 아무에게도 null(명세의 CandidateSummary.interest_to_me) */
export function candidatesView(s: MockState): CandidateSummary[] {
  const revealed = s.season.phase !== 'browsing'
  return s.candidates.map((c) => ({ ...c, interest_to_me: revealed ? c.interest_to_me === true : null }))
}

/** 서버 rules.CheckWindow 와 같은 규칙 */
export type Window = 'recruit' | 'interest' | 'ranking' | 'rematch'
export function windowOpen(s: MockState, w: Window, now = new Date()): boolean {
  const { phase, schedule } = s.season
  const before = (iso: string) => now.getTime() < Date.parse(iso)
  switch (w) {
    case 'recruit':
      return phase === 'recruiting' && before(schedule.recruit_ends_at)
    case 'interest':
      return phase === 'browsing' && before(schedule.interest_ends_at)
    case 'ranking':
      return phase === 'ranking' && before(schedule.rank_ends_at)
    case 'rematch':
      return phase !== 'closed' && before(schedule.rematch_at)
  }
}
