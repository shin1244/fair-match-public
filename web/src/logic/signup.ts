// 가입 정보(생년월일, 전화번호, 회사 메일) 확인. 서버도 같은 규칙으로 다시 봅니다.
import { seoulDate } from './time'

/** 시즌 1 에 가입할 수 있는 만 나이, 양 끝 포함(서버 rules.RecruitAgeMin, RecruitAgeMax 와 같음) */
export const RECRUIT_AGE_MIN = 20
export const RECRUIT_AGE_MAX = 39

/** 모집하는 나이가 아닐 때의 안내(서버 apierr.AgeOutOfRange 와 같은 문장) */
export const AGE_OUT_OF_RANGE = `이번 시즌은 만 ${RECRUIT_AGE_MIN}~${RECRUIT_AGE_MAX}세만 참가할 수 있어요.`

/**
 * 생년월일 여덟 자리를 'YYYY-MM-DD' 로. 달력에 없는 날짜, 1900년 이전, 자릿수가 틀리면 null.
 * @example parseBirthDigits('19960412') === '1996-04-12'
 */
export function parseBirthDigits(digits: string): string | null {
  if (!/^(19|20)\d{6}$/.test(digits)) return null
  const iso = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`
  const t = Date.parse(`${iso}T00:00:00Z`)
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(iso) ? iso : null
}

/**
 * 생년월일('YYYY-MM-DD')로 센 만 나이. 한국 날짜로 생일 당일부터 한 살을 더합니다.
 * 2월 29일생은 평년에는 3월 1일부터입니다(서버 rules.AgeOn 과 같은 규칙).
 */
export function ageOn(birthDate: string, now: Date): number {
  const today = seoulDate(now)
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4))
  return today.slice(4) < birthDate.slice(4) ? years - 1 : years
}

/** 모집하는 나이인지(서버 rules.CanRecruit 와 같은 규칙) */
export function canRecruit(birthDate: string, now: Date): boolean {
  const age = ageOn(birthDate, now)
  return RECRUIT_AGE_MIN <= age && age <= RECRUIT_AGE_MAX
}

/** 한국 휴대폰 번호를 국제 표기로. '01012345678' → '+821012345678' */
export function toE164(phone: string): string {
  return `+82${phone.replace(/^0/, '')}`
}

/** 메일 주소 모양인지(명세의 maxLength 254) */
export function isEmail(value: string): boolean {
  return value.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
}
