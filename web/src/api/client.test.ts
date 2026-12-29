// createApi 와 unwrap 의 연결 확인. authHeaders, toApiError, networkError 가 구현되면 통과합니다.
import { describe, expect, it } from 'vitest'
import { createApi, unwrap } from './client'
import { ApiError } from './errors'

function recorder(response: () => Response) {
  const seen: Request[] = []
  const fetch = async (req: Request) => {
    seen.push(req)
    return response()
  }
  return { seen, fetch }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('createApi', () => {
  it('쿠키 방식의 쓰기 요청에 CSRF 헤더를 싣는다', async () => {
    const { seen, fetch } = recorder(() => new Response(null, { status: 204 }))
    const api = createApi({ baseUrl: 'https://example.test/api/v1', auth: { kind: 'cookie' }, fetch })
    await api.POST('/auth/logout')
    expect(seen[0]?.url).toBe('https://example.test/api/v1/auth/logout')
    expect(seen[0]?.headers.get('X-Requested-With')).toBe('fair-match')
  })

  it('앱 방식은 Bearer 토큰을 싣는다', async () => {
    const { seen, fetch } = recorder(() => json(200, { documents: [] }))
    const api = createApi({
      baseUrl: 'https://example.test/api/v1',
      auth: { kind: 'bearer', token: () => 't0k' },
      fetch,
    })
    await api.GET('/consents/current')
    expect(seen[0]?.headers.get('Authorization')).toBe('Bearer t0k')
  })
})

describe('unwrap', () => {
  it('성공하면 data 를 돌려준다', async () => {
    const { fetch } = recorder(() => json(200, { documents: [] }))
    const api = createApi({ baseUrl: 'https://example.test/api/v1', auth: { kind: 'cookie' }, fetch })
    await expect(unwrap(api.GET('/consents/current'))).resolves.toEqual({ documents: [] })
  })

  it('실패하면 ApiError 를 던진다', async () => {
    const { fetch } = recorder(() =>
      json(409, { error: { code: 'phase_closed', message: '관심 마감이 지났어요.' } }),
    )
    const api = createApi({ baseUrl: 'https://example.test/api/v1', auth: { kind: 'cookie' }, fetch })
    const err = await unwrap(api.GET('/consents/current')).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).code).toBe('phase_closed')
  })

  it('서버에 닿지 못하면 network 오류', async () => {
    const fetch = async () => {
      throw new TypeError('Failed to fetch')
    }
    const api = createApi({ baseUrl: 'https://example.test/api/v1', auth: { kind: 'cookie' }, fetch })
    const err = await unwrap(api.GET('/consents/current')).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).code).toBe('network')
  })
})
