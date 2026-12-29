// 화면 주소표. 화면 하나 = 주소 하나 = 앱 딥링크 하나.
// 시트(규칙, 일정, 신고)는 주소 뒤에 ?sheet= 를 붙여 어느 화면에서나 열 수 있게 합니다.
export const paths = {
  start: '/', // S01
  login: '/login', // S01 '이미 가입했어요' → 가입한 메일로 코드 받기
  join: '/join', // S02
  joinEmail: '/join/email', // S02b (?route=work|school|invite|area)
  invite: (code: string) => `/i/${code}`, // 초대 링크 → S02b
  verify: '/join/verify', // S02c
  age: '/join/age', // S03
  distance: '/join/distance', // S03b
  survey: (n: number) => `/join/survey/${n}`, // 설문(시안 없음)
  photos: '/join/photos', // S04
  intro: '/join/intro', // S04b
  contact: '/join/contact', // 연락처(시안 없음)
  exclude: '/join/exclude', // S05
  crush: '/join/crush', // S05b
  home: '/home', // S06 (발표 대기 등 홈 상태 포함)
  invites: '/invite', // S07
  me: '/me', // S15
  candidates: '/candidates', // S08, S08d
  interest: '/candidates/interest', // S08c
  candidate: (userId: string) => `/candidates/${userId}`, // S09
  ranking: '/ranking', // S10
  match: '/match', // S11, S12, S12b, S13 (상태에 따라)
  feedback: '/match/feedback', // S16
} as const

export type Sheet = 'rules' | 'schedule' | 'report' | 'terms' | 'invited' | 'reports' | 'region' | 'profile' | 'confirm'
export const withSheet = (path: string, sheet: Sheet) => `${path}?sheet=${sheet}`
