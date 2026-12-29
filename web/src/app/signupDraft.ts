// 가입 화면(위치 확인 → 가입 정보 → 휴대폰 인증) 사이에서 들고 다니는 값.
// 생년월일이 들어 있어서 주소, 방문 기록, 저장소에 남기지 않고 메모리에만 둡니다. 새로고침하면 처음부터 합니다.
import type { ConsentKind, Gender, Route } from '../api/types'

export interface SignUpDraft {
  /** area 는 위치 확인을 통과한 것, invite 는 운영자가 보낸 링크로 온 것 */
  route: Route
  inviteCode?: string
  /** 적은 숫자 그대로(최대 여덟 자리) */
  birthDigits: string
  gender: Gender | null
  /** 동의한 문서의 종류와 버전 */
  consents: { kind: ConsentKind; version: string }[]
}

let draft: SignUpDraft | null = null

export const signUpDraft = () => draft

export function startSignUp(from: { route: 'area' } | { route: 'invite'; inviteCode: string }) {
  draft = { birthDigits: '', gender: null, consents: [], ...from }
}

export function updateSignUp(next: Partial<SignUpDraft>) {
  if (draft) draft = { ...draft, ...next }
}

export function clearSignUp() {
  draft = null
}
