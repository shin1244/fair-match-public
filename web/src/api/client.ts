// openapi-fetch 로 만든 타입 있는 API 클라이언트. 이 파일은 연결만 하고,
// 판단은 auth.ts(authHeaders)와 errors.ts(toApiError, networkError)에 있습니다.
import createClient, { type Client } from 'openapi-fetch'
import { authHeaders, type AuthMode } from './auth'
import { networkError, toApiError } from './errors'
import type { paths } from './schema'

export type Api = Client<paths>

export interface ApiOptions {
  /** 기본값 '/api/v1'. 웹은 같은 출처, 앱은 서버 전체 주소를 넣습니다. */
  baseUrl?: string
  auth: AuthMode
  /** 테스트에서 가짜 fetch 를 넣을 때 */
  fetch?: (input: Request) => Promise<Response>
}

export function createApi({ baseUrl = '/api/v1', auth, fetch }: ApiOptions): Api {
  const client = createClient<paths>({
    baseUrl,
    ...(fetch ? { fetch } : {}),
    credentials: auth.kind === 'cookie' ? 'same-origin' : 'omit',
  })
  client.use({
    onRequest({ request }) {
      for (const [name, value] of Object.entries(authHeaders(request.method, auth))) {
        request.headers.set(name, value)
      }
      return request
    },
    onError() {
      return networkError()
    },
  })
  return client
}

/**
 * openapi-fetch 결과에서 data 를 꺼냅니다. 실패한 응답이면 ApiError 를 던집니다.
 *
 * @example
 * const season = await unwrap(api.GET('/seasons/current'))
 */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await call
  if (!response.ok) throw toApiError(response.status, error)
  return data as T
}
