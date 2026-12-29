import type { Entry, MyMatch, OnboardingStep, Season } from '../api/types'

/**
 * 필수 온보딩 단계의 화면 순서.
 * S02c(동의 → 휴대폰 본인 인증) → S03 나이대 → S03b 거리 → 설문 → S04 사진 → S04b 소개 → 연락처
 */
export const ONBOARDING_ORDER: readonly OnboardingStep[] = [
  'consents',
  'identity',
  'age',
  'location',
  'survey',
  'photos',
  'profile',
  'contact',
]

/**
 * 이어서 할 온보딩 단계. `Entry.onboarding.missing` 을 받습니다.
 * - 남은 단계 중 ONBOARDING_ORDER 에서 가장 앞의 것을 돌려줍니다(서버가 보낸 순서는 믿지 않음).
 * - 남은 필수 단계가 없으면 'extras': 선택 단계(S05 피하고 싶은 사람 → S05b 만나고 싶었던 사람)와 참가 신청 완료.
 */
export function nextOnboardingStep(missing: readonly OnboardingStep[]): OnboardingStep | 'extras' {
  return ONBOARDING_ORDER.find((step) => missing.includes(step)) ?? 'extras'
}

/** 홈(S06 자리)에 무엇을 보여 줄지 */
export type HomeState =
  /** 참가 전, 모집 중. S01 시작으로 */
  | { kind: 'join'; recruitEndsAt: string }
  /** 참가하지 않았거나 신청을 끝내지 못했는데 모집이 끝남. 다음 시즌 안내 */
  | { kind: 'missed' }
  /** 참가 신청 중. next 단계 화면으로 이어서 */
  | { kind: 'onboarding'; next: OnboardingStep | 'extras'; recruitEndsAt: string }
  /** 참가 확정, 모집 중. 홈에 모집 마감과, 초대를 연 시즌이면 초대 */
  | { kind: 'recruiting'; recruitEndsAt: string; canInvite: boolean }
  /** 마감 시각은 지났는데 서버가 다음 단계로 넘기기 전(배치 작업 중) */
  | { kind: 'preparing'; after: 'recruit' | 'interest' }
  /** 후보 둘러보기와 관심 보내기 */
  | { kind: 'browse'; deadline: string; candidates: number; viewed: number; interestSent: boolean }
  /** 순위 정하기 */
  | { kind: 'rank'; deadline: string; candidates: number; submitted: boolean; count: number }
  /** '발표를 기다려 주세요'. 후보 0명(상호 호감 확정자 포함, 구별하지 않음)이거나 순위 마감 뒤 */
  | { kind: 'waiting_announce'; announceAt: string }
  /** 발표 뒤. 어느 화면인지는 resultScreen 으로 */
  | { kind: 'result' }
  /** 좌석 추첨에서 빠짐, 본인 취소, 신고 처리로 제외 */
  | { kind: 'out'; reason: 'waitlisted' | 'cancelled' | 'removed' }
  /** 시즌이 끝남 */
  | { kind: 'season_closed' }

/**
 * 시즌 단계, 내 참가 상태, 지금 시각으로 홈 상태를 정합니다. 위에서부터 처음 맞는 규칙을 씁니다.
 *
 * 1. 시즌 phase 가 closed → season_closed
 * 2. entry 가 null(참가 안 함) → 모집 중이고 모집 마감 전이면 join, 아니면 missed
 * 3. status 가 waitlisted, cancelled, removed → out (reason 은 status 그대로)
 * 4. status 가 onboarding → 모집 중이고 모집 마감 전이면 onboarding(next 는 nextOnboardingStep), 아니면 missed
 * 5. status 가 ready
 *    - announced → result
 *    - recruiting → 모집 마감 전이면 recruiting, 지났으면 preparing(after 'recruit')
 *    - browsing → 후보가 0명(progress 가 null 이거나 candidates 0)이면 waiting_announce,
 *                 관심 마감이 지났으면 preparing(after 'interest'), 아니면 browse
 *    - ranking → 후보가 0명이거나 순위 마감이 지났으면 waiting_announce, 아니면 rank
 *
 * '마감 전'은 now < 마감 시각입니다. 마감 시각과 같으면 지난 것으로 봅니다.
 * 상호 호감으로 확정된 사람은 서버가 candidates 0 으로 보내므로, 조건 때문에 후보가 없는 사람과
 * 똑같이 waiting_announce 가 되어야 합니다.
 */
export function homeState(season: Season, entry: Entry | null, now: Date): HomeState {
  const { schedule } = season
  const before = (deadline: string) => now.getTime() < Date.parse(deadline)
  const recruitOpen = season.phase === 'recruiting' && before(schedule.recruit_ends_at)

  if (season.phase === 'closed') return { kind: 'season_closed' }

  if (entry === null) {
    return recruitOpen ? { kind: 'join', recruitEndsAt: schedule.recruit_ends_at } : { kind: 'missed' }
  }

  switch (entry.status) {
    case 'waitlisted':
    case 'cancelled':
    case 'removed':
      return { kind: 'out', reason: entry.status }
    case 'onboarding':
      return recruitOpen
        ? {
            kind: 'onboarding',
            next: nextOnboardingStep(entry.onboarding.missing),
            recruitEndsAt: schedule.recruit_ends_at,
          }
        : { kind: 'missed' }
    case 'ready':
      break
  }

  const progress = entry.progress
  const waiting: HomeState = { kind: 'waiting_announce', announceAt: schedule.announce_at }

  switch (season.phase) {
    case 'announced':
      return { kind: 'result' }
    case 'recruiting':
      return recruitOpen
        ? { kind: 'recruiting', recruitEndsAt: schedule.recruit_ends_at, canInvite: season.invites_open }
        : { kind: 'preparing', after: 'recruit' }
    case 'browsing':
      if (progress === null || progress.candidates === 0) return waiting
      if (!before(schedule.interest_ends_at)) return { kind: 'preparing', after: 'interest' }
      return {
        kind: 'browse',
        deadline: schedule.interest_ends_at,
        candidates: progress.candidates,
        viewed: progress.viewed,
        interestSent: progress.interest_sent,
      }
    case 'ranking':
      if (progress === null || progress.candidates === 0 || !before(schedule.rank_ends_at)) return waiting
      return {
        kind: 'rank',
        deadline: schedule.rank_ends_at,
        candidates: progress.candidates,
        submitted: progress.ranking_submitted,
        count: progress.ranking_count,
      }
  }
}

/** 발표 뒤 보여 줄 결과 화면 */
export type ResultScreen = 'S11' | 'S12' | 'S12b' | 'S13'

/**
 * 내 매칭 상태로 결과 화면을 고릅니다.
 * - respond, waiting_partner → S11 매칭 결과(수락·거절, 또는 수락하고 기다리는 중)
 * - connected → 상호 호감 쌍(match.kind 'mutual')이면 S12b, 아니면 S12
 * - not_connected, unmatched, waiting(재매칭 발표 대기) → S13
 */
export function resultScreen(m: MyMatch): ResultScreen {
  switch (m.status) {
    case 'respond':
    case 'waiting_partner':
      return 'S11'
    case 'connected':
      return m.match?.kind === 'mutual' ? 'S12b' : 'S12'
    case 'not_connected':
    case 'unmatched':
    case 'waiting':
      return 'S13'
  }
}
