// @vitest-environment jsdom
// 실제 문자를 보내는 길. Firebase SDK 는 가짜로 바꾸고, 우리가 어떤 순서와 값으로 부르는지 확인합니다.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const fb = vi.hoisted(() => ({
  auth: { languageCode: null as string | null },
  initializeApp: vi.fn((config: unknown) => ({ config })),
  initializeAuth: vi.fn(),
  signInWithPhoneNumber: vi.fn(),
  signOut: vi.fn(async () => {}),
  clear: vi.fn(),
}))

vi.mock('./demo', () => ({ DEMO: false }))
vi.mock('firebase/app', () => ({ initializeApp: fb.initializeApp }))
vi.mock('firebase/auth', () => ({
  inMemoryPersistence: 'memory',
  initializeAuth: fb.initializeAuth,
  signInWithPhoneNumber: fb.signInWithPhoneNumber,
  signOut: fb.signOut,
  RecaptchaVerifier: class {
    clear = fb.clear
  },
}))

const config = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  document.body.innerHTML = ''
  fb.initializeAuth.mockReturnValue(fb.auth)
  config({ apiKey: 'test-key', projectId: 'test' })
})

describe('Firebase 로 문자 인증', () => {
  it('국제 표기로 보내고, 코드가 맞으면 토큰을 받고 로그아웃한다', async () => {
    const confirm = vi.fn(async () => ({ user: { getIdToken: async () => 'id-token' } }))
    fb.signInWithPhoneNumber.mockResolvedValue({ confirm })
    const { sendCode } = await import('./phoneAuth')
    const sent = await sendCode('01000000000')

    expect(fetch).toHaveBeenCalledWith('/__/firebase/init.json')
    expect(fb.initializeAuth).toHaveBeenCalledWith(expect.anything(), { persistence: 'memory' })
    expect(fb.auth.languageCode).toBe('ko')
    expect(fb.signInWithPhoneNumber).toHaveBeenCalledWith(fb.auth, '+821000000000', expect.anything())
    expect(await sent.confirm('123456')).toBe('id-token')
    expect(fb.signOut).toHaveBeenCalledWith(fb.auth)
  })

  it('보내기에 실패해도 reCAPTCHA 자리를 치우고, 다시 보낼 때 Firebase 를 또 만들지 않는다', async () => {
    fb.signInWithPhoneNumber.mockRejectedValue({ code: 'auth/too-many-requests' })
    const { sendCode } = await import('./phoneAuth')
    await expect(sendCode('01000000000')).rejects.toThrow(/너무 많이/)
    await expect(sendCode('01000000000')).rejects.toThrow(/너무 많이/)
    expect(fb.clear).toHaveBeenCalledTimes(2)
    expect(document.body.children.length).toBe(0)
    expect(fb.initializeApp).toHaveBeenCalledTimes(1)
  })

  it('Firebase 설정이 없으면 알려 주고, 다음에 다시 시도한다', async () => {
    config({}, 404)
    fb.signInWithPhoneNumber.mockResolvedValue({ confirm: vi.fn() })
    const { sendCode } = await import('./phoneAuth')
    await expect(sendCode('01000000000')).rejects.toThrow('휴대폰 인증이 아직 연결되지 않았어요.')
    config({ apiKey: 'test-key' })
    await expect(sendCode('01000000000')).resolves.toBeDefined()
  })
})
