// 목 서버 시나리오. 시즌 단계와 내 상태를 한 묶음으로 정해 두고, 목 서버(db.ts)가 이 값에서 시작합니다.
// 브라우저 주소에 ?scenario=browsing 처럼 붙이면 그 시나리오로 처음부터 다시 시작합니다.
// 일정은 여는 시각을 기준으로 만들어서 언제 열어도 그 단계가 진행 중으로 보입니다.
import type {
  CandidateSummary,
  Contact,
  Me,
  MyMatch,
  Phase,
  Photo,
  ProfileInput,
  RankedCandidate,
  Season,
  SurveyAnswerInput,
} from '../api/types'
import {
  makeCandidateDetail,
  makeCandidates,
  makeMatchDetail,
  makeMyMatch,
  makeSeason,
  scheduleAround,
  silhouette,
  SURVEY_EXAMPLES,
} from './fixtures'

/** 목 서버가 들고 있는 참가 정보. 응답의 Entry 는 여기서 계산합니다. */
export interface StoredEntry {
  status: 'onboarding' | 'ready' | 'waitlisted' | 'cancelled' | 'removed'
  gender: 'male' | 'female'
  birth_year_min: number | null
  birth_year_max: number | null
  /** S03 나이대를 저장한 적이 있는지('제한 없음' 포함). 서버의 entries.age_set_at */
  age_set: boolean
  exclude_same_org: boolean
  rematch_opt_in: boolean
}

export interface ScenarioSeed {
  label: string
  signedIn: boolean
  /** MOCK_PHONE 으로 로그인할 수 있는 계정이 있는지 */
  hasAccount: boolean
  season: Season
  me: Me
  profile: Required<ProfileInput> | null
  contact: Contact | null
  photos: Photo[]
  entry: StoredEntry | null
  answers: Record<string, SurveyAnswerInput>
  candidates: CandidateSummary[]
  interestTo: string | null
  ranking: RankedCandidate[]
  match: MyMatch
  /** 가장 많이 고른 내 사진의 id. 없으면 한 사진에 표가 모이지 않은 것 */
  topPhotos: string[]
}

/** 예시 계정의 휴대폰 번호. 실제로 쓰지 않는 번호입니다. */
export const MOCK_PHONE = '01000000000'

const AGREED_AT = '2026-12-01T10:00:00+09:00'

function me(over: Partial<Me> = {}): Me {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    route: 'area',
    gender: 'male',
    birth_year: 1995,
    email: 'doyun@example.com',
    company_domain: 'example.com',
    consents: [
      { kind: 'terms', version: '2026-12-01', agreed_at: AGREED_AT },
      { kind: 'privacy', version: '2026-12-01', agreed_at: AGREED_AT },
      { kind: 'adult', version: '2026-12-01', agreed_at: AGREED_AT },
      { kind: 'sensitive', version: '2026-12-01', agreed_at: AGREED_AT },
    ],
    notify_email: true,
    created_at: AGREED_AT,
    ...over,
  }
}

function entry(over: Partial<StoredEntry> = {}): StoredEntry {
  return {
    status: 'ready',
    gender: 'male',
    birth_year_min: 1993,
    birth_year_max: 1999,
    age_set: true,
    exclude_same_org: true,
    rematch_opt_in: true,
    ...over,
  }
}

function photos(n: number): Photo[] {
  return Array.from({ length: n }, (_, i) => ({ ...silhouette(10 + i), position: i + 1 }))
}

/** 열두 문항 모두에 첫 번째 보기로 답한 상태 */
function allAnswers(): Record<string, SurveyAnswerInput> {
  return Object.fromEntries(
    SURVEY_EXAMPLES.map((q) => [q.key, { value: q.options[0]!.value, must_match: false, accept: [], hidden: false }]),
  )
}

const PROFILE: Required<ProfileInput> = {
  display_name: '도윤',
  height_cm: 176,
  body_type: 'average',
  intro: '평일엔 서버를 만들고, 주말엔 자전거로 한강을 달려요. 맛있는 국밥집을 같이 찾을 사람을 기다려요.',
  headline: '백엔드 개발자',
}

/** 참가를 마친 사람의 기본 상태 */
function ready(phase: Phase, now: Date, over: Partial<ScenarioSeed> = {}): ScenarioSeed {
  return {
    label: '',
    signedIn: true,
    hasAccount: true,
    season: makeSeason(phase, {
      schedule: scheduleAround(phase, now),
      stats: { participants: 124, women: 60, men: 64, expected_match_pct: 71 },
    }),
    me: me(),
    profile: PROFILE,
    contact: { kind: 'kakao', value: 'demo_user_01' },
    photos: photos(3),
    entry: entry(),
    answers: allAnswers(),
    candidates: [],
    interestTo: null,
    ranking: [],
    match: makeMyMatch(),
    topPhotos: [],
    ...over,
  }
}

const withRevealed = () => makeCandidates({ revealed: true })

export const SCENARIOS = {
  visitor: {
    label: '처음 온 사람(모집 중)',
    seed: (now: Date) =>
      ready('recruiting', now, {
        signedIn: false,
        hasAccount: false,
        me: me({ email: null, company_domain: null, consents: [] }),
        profile: null,
        contact: null,
        photos: [],
        entry: null,
        answers: {},
      }),
  },
  returning: {
    label: '가입한 사람, 로그아웃 상태',
    seed: (now: Date) => ready('recruiting', now, { signedIn: false }),
  },
  onboarding: {
    label: '참가 신청 중(설문 3문항까지)',
    seed: (now: Date) =>
      ready('recruiting', now, {
        me: me({ email: null, company_domain: null }),
        profile: null,
        contact: null,
        photos: [],
        entry: entry({ status: 'onboarding' }),
        answers: Object.fromEntries(Object.entries(allAnswers()).slice(0, 3)),
      }),
  },
  newseason: {
    label: '가입한 사람, 이번 시즌은 아직 신청 전',
    seed: (now: Date) => ready('recruiting', now, { entry: null, answers: {} }),
  },
  recruiting: { label: '참가 확정, 모집 중', seed: (now: Date) => ready('recruiting', now) },
  browsing: {
    label: '후보 둘러보기',
    seed: (now: Date) =>
      ready('browsing', now, { candidates: makeCandidates().map((c, i) => ({ ...c, viewed: i < 3 })) }),
  },
  waiting: {
    label: '후보 0명(발표를 기다려 주세요)',
    seed: (now: Date) => ready('browsing', now),
  },
  ranking: {
    label: '순위 정하기(관심 공개 뒤)',
    seed: (now: Date) =>
      ready('ranking', now, {
        candidates: withRevealed().map((c) => ({ ...c, viewed: true })),
        interestTo: makeCandidates()[2]!.user_id,
      }),
  },
  respond: {
    label: '발표: 수락·거절',
    seed: (now: Date) =>
      matchSeed(now, (s) => makeMyMatch({ status: 'respond', round: 1, match: makeMatchDetail({ accept_deadline: s.accept_ends_at, revealed_at: s.announce_at }) })),
  },
  connected: {
    label: '발표: 둘 다 수락',
    seed: (now: Date) =>
      matchSeed(now, (s) =>
        makeMyMatch({
          status: 'connected',
          round: 1,
          match: makeMatchDetail({
            my_response: 'accepted',
            accept_deadline: s.accept_ends_at,
            contact: { kind: 'kakao', value: 'demo_user_02' },
            revealed_at: s.announce_at,
            feedback_available_at: s.announce_at,
          }),
        }),
      ),
  },
  mutual: {
    label: '발표: 상호 호감',
    seed: (now: Date) => ({
      ...matchSeed(now, (s) =>
        makeMyMatch({
          status: 'connected',
          round: 1,
          match: makeMatchDetail({
            kind: 'mutual',
            accept_deadline: null,
            contact: { kind: 'phone', value: '010-0000-0000' },
            revealed_at: s.announce_at,
            feedback_available_at: s.announce_at,
          }),
        }),
      ),
      candidates: [],
    }),
  },
  rematch: {
    label: '발표: 이어지지 않음(재매칭 대기)',
    seed: (now: Date) =>
      matchSeed(now, (s) => makeMyMatch({ status: 'not_connected', round: 1, rematch: { scheduled_at: s.rematch_at, opted_in: true } })),
  },
  unmatched: {
    label: '발표: 이번 시즌 짝 없음',
    seed: (now: Date) => matchSeed(now, () => makeMyMatch({ status: 'unmatched', round: 1 })),
  },
  photos: {
    label: '매칭이 모두 끝난 뒤: 가장 많이 고른 내 사진',
    seed: (now: Date) => {
      const s = matchSeed(now, () => makeMyMatch({ status: 'unmatched', round: 1 }), 15)
      return { ...s, topPhotos: [s.photos[1]!.id] }
    },
  },
} satisfies Record<string, { label: string; seed: (now: Date) => ScenarioSeed }>

function matchSeed(now: Date, match: (s: Season['schedule']) => MyMatch, day?: number): ScenarioSeed {
  const base = ready('announced', now, { candidates: withRevealed().map((c) => ({ ...c, viewed: true })) })
  const schedule = scheduleAround('announced', now, day)
  return {
    ...base,
    season: { ...base.season, schedule },
    ranking: base.candidates.map((c, i) => ({ candidate_id: c.user_id, photo_id: makeCandidateDetail(i).photos[0]!.id })),
    match: match(schedule),
  }
}

export type ScenarioName = keyof typeof SCENARIOS
export const DEFAULT_SCENARIO: ScenarioName = 'browsing'

export function isScenarioName(name: string | null | undefined): name is ScenarioName {
  return !!name && Object.hasOwn(SCENARIOS, name)
}
