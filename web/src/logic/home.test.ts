import { describe, expect, it } from 'vitest'
import type { OnboardingStep } from '../api/types'
import {
  makeEntry,
  makeMatchDetail,
  makeMyMatch,
  makeProgress,
  makeSeason,
  SCHEDULE,
} from '../mocks/fixtures'
import { homeState, nextOnboardingStep, resultScreen } from './home'

const at = (s: string) => new Date(s)
const BEFORE_RECRUIT_END = at('2026-12-26T12:00:00+09:00')
const AFTER_RECRUIT_END = at('2026-12-27T21:00:00+09:00') // 마감 시각과 같음 = 지남
const BROWSING = at('2026-12-29T12:00:00+09:00')
const AFTER_INTEREST_END = at('2026-12-30T21:30:00+09:00')
const RANKING = at('2026-12-31T12:00:00+09:00')
const AFTER_RANK_END = at('2027-01-02T22:00:00+09:00')

describe('nextOnboardingStep', () => {
  it('화면 순서상 가장 앞의 단계를 고른다(서버 순서와 무관)', () => {
    expect(nextOnboardingStep(['contact', 'photos', 'age'])).toBe('age')
    expect(nextOnboardingStep(['identity', 'consents'])).toBe('consents')
    expect(nextOnboardingStep(['profile', 'survey'])).toBe('survey')
  })

  it('하나만 남으면 그것', () => {
    expect(nextOnboardingStep(['contact'])).toBe('contact')
  })

  it('필수 단계가 없으면 extras', () => {
    expect(nextOnboardingStep([])).toBe('extras')
  })

  it('모르는 값은 무시한다', () => {
    expect(nextOnboardingStep(['mystery' as OnboardingStep, 'photos'])).toBe('photos')
    expect(nextOnboardingStep(['mystery' as OnboardingStep])).toBe('extras')
  })
})

describe('homeState: 참가하지 않은 사람', () => {
  it('모집 중이면 join', () => {
    expect(homeState(makeSeason('recruiting'), null, BEFORE_RECRUIT_END)).toEqual({
      kind: 'join',
      recruitEndsAt: SCHEDULE.recruit_ends_at,
    })
  })

  it('모집 마감 시각이 지났으면 단계가 아직 recruiting 이어도 missed', () => {
    expect(homeState(makeSeason('recruiting'), null, AFTER_RECRUIT_END)).toEqual({ kind: 'missed' })
  })

  it('모집 뒤 단계면 missed', () => {
    expect(homeState(makeSeason('browsing'), null, BROWSING)).toEqual({ kind: 'missed' })
  })

  it('시즌이 끝났으면 season_closed', () => {
    expect(homeState(makeSeason('closed'), null, AFTER_RANK_END)).toEqual({ kind: 'season_closed' })
  })
})

describe('homeState: 참가 신청 중', () => {
  const onboarding = makeEntry({
    status: 'onboarding',
    onboarding: { missing: ['photos', 'location'], complete: false },
  })

  it('모집 중이면 다음 단계로', () => {
    expect(homeState(makeSeason('recruiting'), onboarding, BEFORE_RECRUIT_END)).toEqual({
      kind: 'onboarding',
      next: 'location',
      recruitEndsAt: SCHEDULE.recruit_ends_at,
    })
  })

  it('필수 단계를 다 했으면 extras', () => {
    const e = makeEntry({ status: 'onboarding', onboarding: { missing: [], complete: true } })
    expect(homeState(makeSeason('recruiting'), e, BEFORE_RECRUIT_END)).toMatchObject({
      kind: 'onboarding',
      next: 'extras',
    })
  })

  it('끝내지 못하고 모집이 끝나면 missed', () => {
    expect(homeState(makeSeason('recruiting'), onboarding, AFTER_RECRUIT_END)).toEqual({ kind: 'missed' })
    expect(homeState(makeSeason('browsing'), onboarding, BROWSING)).toEqual({ kind: 'missed' })
  })
})

describe('homeState: 참가하지 못하게 된 사람', () => {
  it.each(['waitlisted', 'cancelled', 'removed'] as const)('%s → out', (status) => {
    const e = makeEntry({ status })
    expect(homeState(makeSeason('browsing'), e, BROWSING)).toEqual({ kind: 'out', reason: status })
  })

  it('시즌이 끝났으면 out 보다 season_closed 가 먼저', () => {
    expect(homeState(makeSeason('closed'), makeEntry({ status: 'removed' }), AFTER_RANK_END)).toEqual({
      kind: 'season_closed',
    })
  })
})

describe('homeState: 참가 확정', () => {
  it.each([true, false])('모집 중(초대를 연 시즌: %s)', (open) => {
    expect(homeState(makeSeason('recruiting', { invites_open: open }), makeEntry(), BEFORE_RECRUIT_END)).toEqual({
      kind: 'recruiting',
      recruitEndsAt: SCHEDULE.recruit_ends_at,
      canInvite: open,
    })
  })

  it('모집 마감 뒤 후보 배정 전', () => {
    expect(homeState(makeSeason('recruiting'), makeEntry(), AFTER_RECRUIT_END)).toEqual({
      kind: 'preparing',
      after: 'recruit',
    })
  })

  it('후보 둘러보기', () => {
    const e = makeEntry({ progress: makeProgress({ candidates: 7, viewed: 3, interest_sent: true }) })
    expect(homeState(makeSeason('browsing'), e, BROWSING)).toEqual({
      kind: 'browse',
      deadline: SCHEDULE.interest_ends_at,
      candidates: 7,
      viewed: 3,
      interestSent: true,
    })
  })

  it('관심 마감 뒤 공개 전', () => {
    const e = makeEntry({ progress: makeProgress() })
    expect(homeState(makeSeason('browsing'), e, AFTER_INTEREST_END)).toEqual({
      kind: 'preparing',
      after: 'interest',
    })
  })

  it('순위 정하기', () => {
    const e = makeEntry({
      progress: makeProgress({ ranking_submitted: true, ranking_count: 5 }),
    })
    expect(homeState(makeSeason('ranking'), e, RANKING)).toEqual({
      kind: 'rank',
      deadline: SCHEDULE.rank_ends_at,
      candidates: 8,
      submitted: true,
      count: 5,
    })
  })

  it('순위 마감 뒤에는 모두 발표를 기다린다', () => {
    const e = makeEntry({ progress: makeProgress({ ranking_submitted: true, ranking_count: 8 }) })
    expect(homeState(makeSeason('ranking'), e, AFTER_RANK_END)).toEqual({
      kind: 'waiting_announce',
      announceAt: SCHEDULE.announce_at,
    })
  })

  it('발표 뒤에는 result', () => {
    const e = makeEntry({ progress: makeProgress() })
    expect(homeState(makeSeason('announced'), e, AFTER_RANK_END)).toEqual({ kind: 'result' })
  })

  it('시즌이 끝났으면 season_closed', () => {
    expect(homeState(makeSeason('closed'), makeEntry({ progress: makeProgress() }), AFTER_RANK_END)).toEqual({
      kind: 'season_closed',
    })
  })
})

describe('homeState: 후보 0명은 발표까지 같은 화면(상호 호감 확정자와 구별하지 않음)', () => {
  const zero = makeEntry({ progress: makeProgress({ candidates: 0 }) })
  const nullProgress = makeEntry({ progress: null })
  const waiting = { kind: 'waiting_announce', announceAt: SCHEDULE.announce_at }

  it.each([
    ['browsing', BROWSING],
    ['browsing', AFTER_INTEREST_END],
    ['ranking', RANKING],
    ['ranking', AFTER_RANK_END],
  ] as const)('%s, %s', (phase, now) => {
    expect(homeState(makeSeason(phase), zero, now)).toEqual(waiting)
    expect(homeState(makeSeason(phase), nullProgress, now)).toEqual(waiting)
  })

  it('모집 마감 직후(배정 전)는 후보 수와 상관없이 모두 preparing', () => {
    expect(homeState(makeSeason('recruiting'), zero, AFTER_RECRUIT_END)).toEqual({
      kind: 'preparing',
      after: 'recruit',
    })
  })
})

describe('resultScreen', () => {
  it.each([
    ['respond', 'S11'],
    ['waiting_partner', 'S11'],
    ['not_connected', 'S13'],
    ['unmatched', 'S13'],
    ['waiting', 'S13'],
  ] as const)('%s → %s', (status, want) => {
    expect(resultScreen(makeMyMatch({ status, match: makeMatchDetail() }))).toBe(want)
  })

  it('둘 다 수락해 연결되면 S12', () => {
    const m = makeMyMatch({ status: 'connected', match: makeMatchDetail({ kind: 'ranked' }) })
    expect(resultScreen(m)).toBe('S12')
  })

  it('상호 호감 쌍이면 S12b', () => {
    const m = makeMyMatch({
      status: 'connected',
      match: makeMatchDetail({ kind: 'mutual', accept_deadline: null }),
    })
    expect(resultScreen(m)).toBe('S12b')
  })

  it('짝이 없으면 match 가 null 이어도 S13', () => {
    expect(resultScreen(makeMyMatch({ status: 'unmatched', match: null }))).toBe('S13')
  })
})
