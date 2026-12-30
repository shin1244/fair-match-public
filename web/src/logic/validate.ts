import type { Contact, ProfileInput } from '../api/types'
import { isBodyType, isHeightCm } from './appearance'
import { RECRUIT_AGE_MAX, RECRUIT_AGE_MIN } from './signup'

/** 입력 하나의 문제. 화면은 code 와 max 로 문장을 만듭니다. */
export interface FieldError {
  field: string
  code: 'required' | 'too_long' | 'invalid'
  /** too_long 일 때 최대 글자 수 */
  max?: number
}

/** 글자 수 한도(openapi.yaml 의 maxLength 와 같음) */
export const LIMITS = {
  display_name: 12,
  intro: 500,
  headline: 20,
  contact: 100,
  report_detail: 1000,
} as const

/**
 * 글자 수를 유니코드 코드 포인트로 셉니다. JSON Schema 의 maxLength, Go 의 utf8.RuneCountInString 과 같은 방식이라
 * 화면과 서버가 같은 수를 셉니다. JS 의 string.length 는 이모지를 2로 세므로 쓰지 않습니다.
 * @example charCount('가나다') === 3, charCount('😀') === 1
 */
export function charCount(s: string): number {
  // 문자열 반복은 코드 포인트 단위로 돕니다.
  return Array.from(s).length
}

// 선택 전에는 체형이 빈 문자열일 수 있다.
type ProfileDraft = Omit<ProfileInput, 'body_type'> & { body_type: string }

/** S04b 소개의 텍스트 앞뒤 공백을 지우고, 한 줄(headline)이 비면 null */
export function normalizeProfile(input: ProfileDraft): ProfileDraft {
  const headline = (input.headline ?? '').trim()
  return {
    display_name: input.display_name.trim(),
    height_cm: input.height_cm,
    body_type: input.body_type,
    intro: input.intro.trim(),
    headline: headline === '' ? null : headline,
  }
}

/**
 * 정리된(normalizeProfile 을 거친) 소개 입력을 검사합니다. 문제가 없으면 빈 배열.
 * 키는 cm 단위의 정수, 체형은 본인이 선택한 항목 하나가 필요합니다.
 * - display_name: 비면 required, 12자 넘으면 too_long
 * - intro: 500자 넘으면 too_long (비어도 됨)
 * - headline: null 이면 통과, 20자 넘으면 too_long
 */
export function checkProfile(input: ProfileDraft): FieldError[] {
  const errors: FieldError[] = []
  if (input.display_name === '') errors.push({ field: 'display_name', code: 'required' })
  else errors.push(...tooLong('display_name', input.display_name, LIMITS.display_name))
  if (!isHeightCm(input.height_cm)) errors.push({ field: 'height_cm', code: 'invalid' })
  if (!isBodyType(input.body_type)) errors.push({ field: 'body_type', code: 'invalid' })
  errors.push(...tooLong('intro', input.intro, LIMITS.intro))
  if (input.headline != null) errors.push(...tooLong('headline', input.headline, LIMITS.headline))
  return errors
}

/**
 * 휴대폰 번호를 숫자만 남긴 꼴로 정리합니다(S05 피하고 싶은 사람, S05b, 연락처).
 * - 하이픈, 공백, 괄호를 지우고, 맨 앞의 +82 는 0 으로 바꿉니다.
 * - 010 은 11자리, 011·016·017·018·019 는 10자리나 11자리여야 합니다.
 * - 그 밖(유선 번호, 자릿수 틀림, 글자 섞임)은 null.
 */
export function normalizePhone(raw: string): string | null {
  let digits = raw.trim().replace(/[\s\-()]/g, '')
  if (digits.startsWith('+82')) digits = '0' + digits.slice(3)
  return MOBILE_010.test(digits) || MOBILE_OLD.test(digits) ? digits : null
}

/** 저장된 끝 네 자리를 화면용으로: '1234' → '010-****-1234' */
export function maskPhone(hint: string): string {
  return `010-****-${hint}`
}

/**
 * 연락처 입력(앞뒤 공백을 지운 뒤) 검사. 문제가 없으면 빈 배열. field 는 'value'.
 * - 비면 required, 100자 넘으면 too_long
 * - kind 가 phone 이면 normalizePhone 이 null 일 때 invalid
 */
export function checkContact(c: Contact): FieldError[] {
  const value = c.value.trim()
  if (value === '') return [{ field: 'value', code: 'required' }]
  const long = tooLong('value', value, LIMITS.contact)
  if (long.length > 0) return long
  if (c.kind === 'phone' && normalizePhone(value) === null) return [{ field: 'value', code: 'invalid' }]
  return []
}

/**
 * S03 나이대 슬라이더의 양 끝. 모집하는 나이와 같고, 끝에 두면 그쪽은 제한 없음(null)입니다.
 * 나이를 '시즌 연도 − 출생 연도'로 세면 생일이 지나지 않은 만 39세는 40 이 되므로, 39 로 자르지 않고 제한을 없앱니다.
 */
export const AGE_MIN = RECRUIT_AGE_MIN
export const AGE_MAX = RECRUIT_AGE_MAX

/**
 * 나이대 슬라이더 값을 API 의 출생 연도 범위로 바꿉니다. 나이는 '시즌 연도 − 출생 연도'로 셉니다.
 * 화면에 '1993년생부터 1999년생까지'를 함께 보여 주므로 만 나이와의 차이는 출생 연도로 분명해집니다.
 * - youngest 가 AGE_MIN 이하이면 birth_year_max 는 null(제한 없음), 아니면 year − youngest
 * - oldest 가 AGE_MAX 이상이면 birth_year_min 은 null(제한 없음), 아니면 year − oldest
 * - youngest > oldest 이면 RangeError
 * @example agesToBirthYears(27, 33, 2026) → { birth_year_min: 1993, birth_year_max: 1999 }
 */
export function agesToBirthYears(
  youngest: number,
  oldest: number,
  year: number,
): { birth_year_min: number | null; birth_year_max: number | null } {
  if (youngest > oldest) throw new RangeError(`나이대가 거꾸로예요: ${youngest} > ${oldest}`)
  return {
    birth_year_min: oldest >= AGE_MAX ? null : year - oldest,
    birth_year_max: youngest <= AGE_MIN ? null : year - youngest,
  }
}

/**
 * 저장된 출생 연도 범위를 슬라이더 값으로 되돌립니다. agesToBirthYears 의 반대.
 * null 은 슬라이더 끝(AGE_MIN, AGE_MAX)이고, 범위를 벗어난 나이는 AGE_MIN..AGE_MAX 로 잘라 냅니다.
 */
export function birthYearsToAges(
  range: { birth_year_min: number | null; birth_year_max: number | null },
  year: number,
): { youngest: number; oldest: number } {
  return {
    youngest: range.birth_year_max == null ? AGE_MIN : clampAge(year - range.birth_year_max),
    oldest: range.birth_year_min == null ? AGE_MAX : clampAge(year - range.birth_year_min),
  }
}

/** 010 + 8자리 */
const MOBILE_010 = /^010\d{8}$/
/** 011·016·017·018·019 + 7~8자리 */
const MOBILE_OLD = /^01[16789]\d{7,8}$/

function tooLong(field: string, value: string, max: number): FieldError[] {
  return charCount(value) > max ? [{ field, code: 'too_long', max }] : []
}

function clampAge(age: number): number {
  return Math.min(AGE_MAX, Math.max(AGE_MIN, age))
}
