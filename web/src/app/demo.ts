// 데모(목 서버)에서만 쓰는 값. 실제 문자를 보내지 않고 가입 화면을 눌러 볼 수 있게 합니다.

/** 목 서버로 돌고 있는지. 빌드에서는 항상 false 입니다. */
export const DEMO = import.meta.env.DEV && import.meta.env.VITE_MOCK !== 'off'

/** 데모의 문자 코드. 어느 번호로 보내도 이 코드가 맞습니다. */
export const DEMO_CODE = '123456'

const PREFIX = 'demo:'

/** 데모의 ID 토큰. 목 서버만 알아봅니다. */
export const demoToken = (phone: string) => PREFIX + phone

/** 데모 토큰의 번호('+8210…'). 데모 토큰이 아니면 null */
export const phoneOfDemoToken = (token: string) => (token.startsWith(PREFIX) ? token.slice(PREFIX.length) : null)
