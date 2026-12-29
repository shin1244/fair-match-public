import type { ErrorCode } from './types'

/** 서버의 `error.fields` 한 줄. 어느 입력(또는 온보딩 단계)이 문제인지. */
export interface FieldIssue {
  field: string
  code: string
}

/**
 * 화면이 다루는 오류 하나. `code` 로 분기하고 `message` 는 그대로 보여 줍니다.
 * - 서버가 보낸 오류: openapi.yaml 의 ErrorCode 중 하나
 * - 'unknown': 응답 본문을 해석할 수 없거나, 명세에 없는 code 가 왔을 때
 * - 'network': 서버에 닿지 못했을 때(오프라인 등)
 */
export class ApiError extends Error {
  readonly status: number
  readonly code: ErrorCode | 'unknown' | 'network'
  readonly fields: FieldIssue[]

  constructor(status: number, code: ApiError['code'], message: string, fields: FieldIssue[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

/** 본문을 해석할 수 없을 때 보여 줄 문장 */
export const FALLBACK_MESSAGE = '잠시 뒤 다시 시도해 주세요.'
/** 서버에 닿지 못했을 때 보여 줄 문장 */
export const NETWORK_MESSAGE = '인터넷 연결을 확인해 주세요.'

/**
 * 실패한 응답을 ApiError 로 바꿉니다.
 *
 * @param status HTTP 상태 코드
 * @param body   응답 본문을 JSON 으로 해석한 값. 해석에 실패했으면 undefined.
 *
 * 규칙
 * - 본문이 `{ error: { code, message, fields? } }` 모양이면 그 값을 씁니다. fields 가 없으면 빈 배열.
 * - code 가 명세(ErrorCode)에 없는 문자열이면 code 는 'unknown' 으로 두되, message 는 서버 문장을 씁니다.
 * - 모양이 다르면(HTML, null, 문자열, message 없음 등) code 'unknown', message FALLBACK_MESSAGE.
 */
export function toApiError(status: number, body: unknown): ApiError {
  const error = isRecord(body) ? body.error : undefined
  if (!isRecord(error) || typeof error.code !== 'string' || typeof error.message !== 'string') {
    return new ApiError(status, 'unknown', FALLBACK_MESSAGE)
  }
  const code = isErrorCode(error.code) ? error.code : 'unknown'
  return new ApiError(status, code, error.message, readFields(error.fields))
}

/** 서버에 닿지 못했을 때(fetch 가 예외를 던짐)의 ApiError. status 0, code 'network', message NETWORK_MESSAGE. */
export function networkError(): ApiError {
  return new ApiError(0, 'network', NETWORK_MESSAGE)
}

// 명세의 ErrorCode 전부. Record 라서 명세에 코드가 늘거나 줄면 타입 검사에서 걸립니다
// (`npm run gen:api` 뒤 `npm run typecheck`).
const ERROR_CODES: Record<ErrorCode, true> = {
  invalid_request: true,
  unauthenticated: true,
  identity_required: true,
  consent_required: true,
  not_participant: true,
  not_found: true,
  phase_closed: true,
  already_verified: true,
  already_responded: true,
  no_response_needed: true,
  quota_exceeded: true,
  photo_minimum: true,
  invite_used: true,
  domain_not_allowed: true,
  invite_invalid: true,
  invalid_code: true,
  code_expired: true,
  no_account: true,
  under_age: true,
  identity_in_use: true,
  identity_banned: true,
  invite_gender_mismatch: true,
  consent_outdated: true,
  sensitive_consent_required: true,
  invalid_answer: true,
  invalid_phone: true,
  region_not_allowed: true,
  not_candidate: true,
  onboarding_incomplete: true,
  photo_invalid: true,
  file_too_large: true,
  rate_limited: true,
  too_many_attempts: true,
}

function isErrorCode(code: string): code is ErrorCode {
  return Object.hasOwn(ERROR_CODES, code)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// 모양이 맞는 줄만 남깁니다. 서버가 이상한 값을 보내도 화면이 깨지지 않게.
function readFields(value: unknown): FieldIssue[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (f): f is FieldIssue => isRecord(f) && typeof f.field === 'string' && typeof f.code === 'string',
  )
}
