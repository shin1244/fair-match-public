import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/errors'
import { DEMO_CODE, phoneOfDemoToken } from './demo'
import { phoneAuthError, sendCode } from './phoneAuth'

describe('데모의 문자 인증', () => {
  it('맞는 코드면 그 번호의 토큰, 틀리면 오류', async () => {
    const sent = await sendCode('01000000000')
    await expect(sent.confirm('000000')).rejects.toThrow('코드가 맞지 않아요.')
    expect(phoneOfDemoToken(await sent.confirm(DEMO_CODE))).toBe('+821000000000')
  })
})

describe('Firebase 오류를 문장으로', () => {
  it('아는 코드', () => {
    expect(phoneAuthError({ code: 'auth/too-many-requests' }).message).toMatch(/몇 시간 뒤/)
    expect(phoneAuthError({ code: 'auth/network-request-failed' }).code).toBe('network')
  })
  it('모르는 코드는 기록만 남기고 같은 문장으로', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(phoneAuthError({ code: 'auth/operation-not-allowed' }).message).toBe('문자를 보내지 못했어요. 잠시 뒤 다시 해 주세요.')
    expect(log).toHaveBeenCalledWith('휴대폰 인증 실패', 'auth/operation-not-allowed')
    log.mockRestore()
  })
  it('ApiError 는 그대로', () => {
    const e = new ApiError(0, 'unknown', 'x')
    expect(phoneAuthError(e)).toBe(e)
  })
})
