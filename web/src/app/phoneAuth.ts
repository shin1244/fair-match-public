// 휴대폰 번호로 문자 코드를 보내고 확인합니다. 결과는 서버에 보낼 Firebase ID 토큰 하나입니다.
// Firebase 를 아는 곳은 이 파일뿐입니다. 문자 인증 업체를 바꾸면 이 파일과 서버의 토큰 확인만 고칩니다.
import type { Auth } from 'firebase/auth'
import { ApiError, networkError } from '../api/errors'
import { toE164 } from '../logic/signup'
import { DEMO, DEMO_CODE, demoToken } from './demo'

/** 보낸 문자 하나. confirm 은 코드가 맞으면 ID 토큰을 돌려주고, 틀리면 ApiError 를 던집니다. */
export interface SentCode {
  confirm(code: string): Promise<string>
}

/** phone 은 normalizePhone 을 거친 번호('01012345678')입니다. */
export function sendCode(phone: string): Promise<SentCode> {
  return DEMO ? sendDemo(toE164(phone)) : sendWithFirebase(toE164(phone))
}

async function sendDemo(phone: string): Promise<SentCode> {
  return {
    async confirm(code) {
      if (code !== DEMO_CODE) throw phoneAuthError({ code: 'auth/invalid-verification-code' })
      return demoToken(phone)
    },
  }
}

async function sendWithFirebase(phone: string): Promise<SentCode> {
  const [auth, { RecaptchaVerifier, signInWithPhoneNumber, signOut }] = await Promise.all([firebaseAuth(), import('firebase/auth')])
  // 자동 요청을 막는 reCAPTCHA. 한 번 쓴 자리는 다시 못 써서 보낼 때마다 새로 만듭니다.
  const box = document.body.appendChild(document.createElement('div'))
  const verifier = new RecaptchaVerifier(auth, box, { size: 'invisible' })
  try {
    const sent = await signInWithPhoneNumber(auth, phone, verifier)
    return {
      async confirm(code) {
        try {
          const { user } = await sent.confirm(code)
          const token = await user.getIdToken()
          await signOut(auth) // 로그인 상태는 서버 쿠키로만 둡니다
          return token
        } catch (e) {
          throw phoneAuthError(e)
        }
      },
    }
  } catch (e) {
    throw phoneAuthError(e)
  } finally {
    verifier.clear()
    box.remove()
  }
}

let loading: Promise<Auth> | null = null

/** Firebase 는 문자를 처음 보낼 때 불러옵니다. 실패하면 다음에 다시 시도합니다. */
function firebaseAuth(): Promise<Auth> {
  loading ??= connect().catch((e: unknown) => {
    loading = null
    throw e
  })
  return loading
}

async function connect(): Promise<Auth> {
  const [config, { initializeApp }, { initializeAuth, inMemoryPersistence }] = await Promise.all([
    loadConfig(),
    import('firebase/app'),
    import('firebase/auth'),
  ])
  const auth = initializeAuth(initializeApp(config), { persistence: inMemoryPersistence })
  auth.languageCode = 'ko' // 문자와 reCAPTCHA 안내를 한국어로
  return auth
}

/** Firebase Hosting 이 프로젝트 설정을 이 주소로 알려 줍니다. 빌드에 설정값을 넣지 않아도 됩니다. */
async function loadConfig(): Promise<{ apiKey: string }> {
  const res = await fetch('/__/firebase/init.json').catch(() => {
    throw networkError()
  })
  const config = (await res.json().catch(() => null)) as { apiKey?: string } | null
  if (!res.ok || !config?.apiKey) throw new ApiError(0, 'unknown', '휴대폰 인증이 아직 연결되지 않았어요.')
  return { ...config, apiKey: config.apiKey }
}

const MESSAGES: Record<string, string> = {
  'auth/invalid-verification-code': '코드가 맞지 않아요.',
  'auth/code-expired': '코드가 만료됐어요. 문자를 다시 받아 주세요.',
  'auth/invalid-phone-number': '휴대폰 번호를 다시 확인해 주세요.',
  'auth/too-many-requests': '문자를 너무 많이 받았어요. 몇 시간 뒤에 다시 해 주세요.',
  'auth/quota-exceeded': '오늘은 문자를 더 보낼 수 없어요. 내일 다시 해 주세요.',
  'auth/user-disabled': '이용이 제한된 번호예요.',
}

/** Firebase 오류를 화면에 보일 문장으로 바꿉니다. */
export function phoneAuthError(e: unknown): ApiError {
  if (e instanceof ApiError) return e
  const code = (e as { code?: unknown } | null)?.code
  if (code === 'auth/network-request-failed') return networkError()
  const message = typeof code === 'string' ? MESSAGES[code] : undefined
  // 콘솔 설정이 빠진 경우(제공자 꺼짐, 도메인이나 나라가 허용되지 않음)는 여기로 옵니다.
  if (!message) console.error('휴대폰 인증 실패', code ?? e)
  return new ApiError(0, 'unknown', message ?? '문자를 보내지 못했어요. 잠시 뒤 다시 해 주세요.')
}
