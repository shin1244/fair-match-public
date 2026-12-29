import { describe, expect, it } from 'vitest'
import { authHeaders } from './auth'

describe('authHeaders: cookie', () => {
  const cookie = { kind: 'cookie' } as const

  it.each(['GET', 'HEAD', 'OPTIONS'])('%s 에는 아무것도 붙이지 않는다', (m) => {
    expect(authHeaders(m, cookie)).toEqual({})
  })

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'post', 'Delete'])('%s 에는 CSRF 헤더', (m) => {
    expect(authHeaders(m, cookie)).toEqual({ 'X-Requested-With': 'fair-match' })
  })
})

describe('authHeaders: bearer', () => {
  it('토큰이 있으면 모든 요청에 Authorization', () => {
    const auth = { kind: 'bearer', token: () => 'abc.def' } as const
    expect(authHeaders('GET', auth)).toEqual({ Authorization: 'Bearer abc.def' })
    expect(authHeaders('POST', auth)).toEqual({ Authorization: 'Bearer abc.def' })
  })

  it('토큰이 없으면 아무것도 붙이지 않는다', () => {
    expect(authHeaders('GET', { kind: 'bearer', token: () => null })).toEqual({})
    expect(authHeaders('PUT', { kind: 'bearer', token: () => '' })).toEqual({})
  })

  it('토큰은 요청할 때마다 새로 읽는다', () => {
    let current: string | null = 'old'
    const auth = { kind: 'bearer', token: () => current } as const
    expect(authHeaders('GET', auth)).toEqual({ Authorization: 'Bearer old' })
    current = 'new'
    expect(authHeaders('GET', auth)).toEqual({ Authorization: 'Bearer new' })
  })
})
