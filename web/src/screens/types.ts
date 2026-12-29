// 화면이 쓰는 타입. API 타입을 그대로 쓰고, 화면에만 필요한 것을 더합니다.
export type {
  CandidateDetail,
  CandidateSummary,
  CommonAnswer,
  Contact,
  Photo,
  PhotoRef,
  Region,
  Route,
  SurveyAnswerInput,
  SurveyQuestion,
} from '../api/types'
export type { HomeState } from '../logic/home'

/** 소속 인증 종류(Me.organization.kind) */
export type OrganizationKind = 'company' | 'school'
