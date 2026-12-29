import { describe, expect, it } from 'vitest'
import { ageOn, canRecruit, isEmail, parseBirthDigits, toE164 } from './signup'

describe('parseBirthDigits', () => {
  it('여덟 자리를 날짜로', () => {
    expect(parseBirthDigits('19960412')).toBe('1996-04-12')
    expect(parseBirthDigits('20080229')).toBe('2008-02-29')
  })
  it.each(['', '960412', '1996041', '199604122', '19960431', '20070229', '19961301', '18991231', '1996-4-1'])('%s 는 null', (v) => {
    expect(parseBirthDigits(v)).toBeNull()
  })
})

// server/rules/signup_test.go 의 TestAgeOn, TestCanRecruit 와 같은 경우들
describe('ageOn', () => {
  it.each([
    ['생일 전날 밤', '2006-12-14', '2026-12-13T23:59:59+09:00', 19],
    ['생일 당일 0시', '2006-12-14', '2026-12-14T00:00:00+09:00', 20],
    ['UTC 로 보면 전날', '2006-12-14', '2026-12-13T15:00:00Z', 20],
    ['해가 바뀐 뒤', '2006-12-14', '2027-01-01T00:00:00+09:00', 20],
    ['그해 1월 1일(연 나이로는 20)', '2006-12-14', '2026-01-01T12:00:00+09:00', 19],
    ['2월 29일생의 평년 2월 28일', '2008-02-29', '2027-02-28T12:00:00+09:00', 18],
    ['2월 29일생의 평년 3월 1일', '2008-02-29', '2027-03-01T00:00:00+09:00', 19],
  ])('%s', (_, birth, now, want) => {
    expect(ageOn(birth, new Date(now))).toBe(want)
  })
})

describe('canRecruit', () => {
  it.each([
    ['내일 만 20세', '2006-12-30', false],
    ['오늘 만 20세', '2006-12-29', true],
    ['30대', '1996-04-12', true],
    ['만 39세의 마지막 날', '1986-12-30', true],
    ['오늘 만 40세', '1986-12-29', false],
  ])('%s', (_, birth, want) => {
    expect(canRecruit(birth, new Date('2026-12-29T12:00:00+09:00'))).toBe(want)
  })
})

it('국제 표기', () => {
  expect(toE164('01012345678')).toBe('+821012345678')
  expect(toE164('0111234567')).toBe('+82111234567')
})

it('메일 주소 모양', () => {
  expect(isEmail('doyun@example.com')).toBe(true)
  for (const v of ['', 'doyun', 'doyun@example', 'a b@example.com', 'a@b@example.com', `${'a'.repeat(250)}@example.com`]) expect(isEmail(v)).toBe(false)
})
