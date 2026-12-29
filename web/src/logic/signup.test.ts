import { describe, expect, it } from 'vitest'
import { isAdult, isEmail, parseBirthDigits, toE164 } from './signup'

describe('parseBirthDigits', () => {
  it('여덟 자리를 날짜로', () => {
    expect(parseBirthDigits('19960412')).toBe('1996-04-12')
    expect(parseBirthDigits('20080229')).toBe('2008-02-29')
  })
  it.each(['', '960412', '1996041', '199604122', '19960431', '20070229', '19961301', '18991231', '1996-4-1'])('%s 는 null', (v) => {
    expect(parseBirthDigits(v)).toBeNull()
  })
})

// server/rules/signup_test.go 의 TestIsAdult 와 같은 경우들
describe('isAdult', () => {
  it.each([
    ['생일 전날 밤', '2026-12-13T23:59:59+09:00', false],
    ['생일 당일 0시', '2026-12-14T00:00:00+09:00', true],
    ['UTC 로 보면 전날', '2026-12-13T15:00:00Z', true],
    ['한 해 뒤', '2027-01-01T00:00:00+09:00', true],
    ['그해 1월 1일(연 나이로는 19)', '2026-01-01T12:00:00+09:00', false],
  ])('%s', (_, now, want) => {
    expect(isAdult('2007-12-14', new Date(now))).toBe(want)
  })
  it('2월 29일생은 평년에는 3월 1일부터', () => {
    expect(isAdult('2008-02-29', new Date('2027-02-28T12:00:00+09:00'))).toBe(false)
    expect(isAdult('2008-02-29', new Date('2027-03-01T00:00:00+09:00'))).toBe(true)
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
