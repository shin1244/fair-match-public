// 참가 신청(온보딩) 화면 순서와 홈에서 갈 곳.
import type { OnboardingStep } from '../api/types'
import { paths } from '../app/paths'
import type { HomeState } from './home'

/** 온보딩 화면. 진행 막대 순서와 같습니다(screens/onboarding.tsx 의 PROGRESS). */
export type FlowScreen = 'verify' | 'age' | 'distance' | 'survey' | 'photos' | 'intro' | 'contact' | 'exclude' | 'crush'

export const FLOW: readonly FlowScreen[] = ['verify', 'age', 'distance', 'survey', 'photos', 'intro', 'contact', 'exclude', 'crush']

/** 남은 단계(Entry.onboarding.missing 의 첫 것)를 보여 줄 화면 */
export function stepScreen(step: OnboardingStep | 'extras'): FlowScreen {
  switch (step) {
    case 'consents':
    case 'identity':
      return 'verify'
    case 'age':
      return 'age'
    case 'location':
      return 'distance'
    case 'survey':
      return 'survey'
    case 'photos':
      return 'photos'
    case 'profile':
      return 'intro'
    case 'contact':
      return 'contact'
    case 'extras':
      return 'exclude'
  }
}

/** 화면 주소. 설문은 몇 번째 문항인지(1부터) */
export function flowPath(screen: FlowScreen, surveyNumber = 1): string {
  switch (screen) {
    case 'verify':
      return paths.verify
    case 'age':
      return paths.age
    case 'distance':
      return paths.distance
    case 'survey':
      return paths.survey(surveyNumber)
    case 'photos':
      return paths.photos
    case 'intro':
      return paths.intro
    case 'contact':
      return paths.contact
    case 'exclude':
      return paths.exclude
    case 'crush':
      return paths.crush
  }
}

/** 다음 화면. 마지막(S05b) 다음은 없음(null, 참가 신청 완료 뒤 홈으로) */
export function nextScreen(screen: FlowScreen): FlowScreen | null {
  return FLOW[FLOW.indexOf(screen) + 1] ?? null
}

/** 이전 화면. 첫 화면(S02c) 앞은 없음(null) */
export function prevScreen(screen: FlowScreen): FlowScreen | null {
  const i = FLOW.indexOf(screen)
  return i > 0 ? FLOW[i - 1]! : null
}

/**
 * 홈 카드의 버튼이 갈 곳. 버튼이 없는 상태는 null.
 * onboarding 은 이어서 할 화면(설문이면 이어서 할 문항 번호 surveyNumber)으로 갑니다.
 */
export function homeActionPath(state: HomeState, surveyNumber = 1): string | null {
  switch (state.kind) {
    case 'join':
      return paths.join
    case 'onboarding':
      return flowPath(stepScreen(state.next), surveyNumber)
    case 'recruiting':
      return state.canInvite ? paths.invites : null
    case 'browse':
      return paths.candidates
    case 'rank':
      return paths.ranking
    case 'result':
      return paths.match
    default:
      return null
  }
}
