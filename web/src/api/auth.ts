/**
 * 세션을 보내는 방식(openapi.yaml 공통 규칙).
 * - cookie: 웹. 브라우저가 HttpOnly 쿠키 fm_session 을 알아서 보냅니다.
 * - bearer: 앱(Capacitor). 저장해 둔 토큰을 Authorization 헤더로 보냅니다.
 */
export type AuthMode = { kind: 'cookie' } | { kind: 'bearer'; token: () => string | null }

/** 쿠키 방식의 쓰기 요청에 붙이는 CSRF 방지 헤더 */
export const CSRF_HEADER = 'X-Requested-With'
export const CSRF_VALUE = 'fair-match'

/**
 * 요청 하나에 붙일 인증 헤더를 돌려줍니다.
 *
 * - cookie: POST, PUT, PATCH, DELETE 에만 `X-Requested-With: fair-match`. GET 등에는 아무것도 붙이지 않습니다.
 *   method 는 대소문자를 가리지 않습니다.
 * - bearer: 토큰이 있으면 모든 요청에 `Authorization: Bearer <토큰>`. 없으면(null, 빈 문자열) 아무것도 붙이지 않습니다.
 *   bearer 에는 CSRF 헤더가 필요 없습니다.
 */
export function authHeaders(method: string, auth: AuthMode): Record<string, string> {
  if (auth.kind === 'bearer') {
    const token = auth.token()
    return token ? { Authorization: `Bearer ${token}` } : {}
  }
  return WRITE_METHODS.has(method.toUpperCase()) ? { [CSRF_HEADER]: CSRF_VALUE } : {}
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
