import { describe, expect, it } from 'vitest'
import { ApiError, FALLBACK_MESSAGE, NETWORK_MESSAGE, networkError, toApiError } from './errors'

describe('toApiError', () => {
  it('명세 모양의 본문을 그대로 옮긴다', () => {
    const e = toApiError(409, {
      error: { code: 'phase_closed', message: '관심 마감이 지났어요.' },
    })
    expect(e).toBeInstanceOf(ApiError)
    expect(e).toBeInstanceOf(Error)
    expect(e.status).toBe(409)
    expect(e.code).toBe('phase_closed')
    expect(e.message).toBe('관심 마감이 지났어요.')
    expect(e.fields).toEqual([])
  })

  it('fields 를 옮긴다', () => {
    const e = toApiError(422, {
      error: {
        code: 'onboarding_incomplete',
        message: '참가 신청 단계가 남았어요.',
        fields: [{ field: 'photos', code: 'required' }],
      },
    })
    expect(e.fields).toEqual([{ field: 'photos', code: 'required' }])
  })

  it('명세에 없는 code 는 unknown 으로 두고 서버 문장은 살린다', () => {
    const e = toApiError(400, { error: { code: 'brand_new_code', message: '새로운 오류예요.' } })
    expect(e.code).toBe('unknown')
    expect(e.message).toBe('새로운 오류예요.')
    expect(e.status).toBe(400)
  })

  it.each([
    ['undefined(JSON 해석 실패)', undefined],
    ['null', null],
    ['문자열', '<html>502 Bad Gateway</html>'],
    ['error 가 없음', { message: 'x' }],
    ['message 가 없음', { error: { code: 'not_found' } }],
    ['code 가 문자열이 아님', { error: { code: 404, message: '없어요' } }],
  ])('모양이 다르면 unknown 과 기본 문장: %s', (_, body) => {
    const e = toApiError(502, body)
    expect(e.code).toBe('unknown')
    expect(e.message).toBe(FALLBACK_MESSAGE)
    expect(e.status).toBe(502)
    expect(e.fields).toEqual([])
  })
})

describe('networkError', () => {
  it('status 0, code network', () => {
    const e = networkError()
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(0)
    expect(e.code).toBe('network')
    expect(e.message).toBe(NETWORK_MESSAGE)
  })
})
