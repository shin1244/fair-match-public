import { describe, expect, it } from 'vitest'
import { daysLeft, ddayLabel, formatSeoul, seoulYear } from './time'

const at = (s: string) => new Date(s)

describe('daysLeft', () => {
  const deadline = '2026-12-20T20:00:00+09:00'

  it.each([
    ['이틀 전 밤', '2026-12-18T23:59:00+09:00', 2],
    ['하루 전 새벽', '2026-12-19T00:00:00+09:00', 1],
    ['당일 아침', '2026-12-20T08:00:00+09:00', 0],
    ['당일 마감 뒤', '2026-12-20T21:00:00+09:00', 0],
    ['다음 날', '2026-12-21T09:00:00+09:00', -1],
  ])('%s', (_, now, want) => {
    expect(daysLeft(deadline, at(now))).toBe(want)
  })

  it('UTC 로는 같은 날이어도 한국 날짜가 다르면 다르게 센다', () => {
    // now: 한국 12월 19일 08:00 (UTC 12월 18일 23:00)
    // deadline: 한국 12월 20일 07:00 (UTC 12월 19일 22:00)
    expect(daysLeft('2026-12-19T22:00:00Z', at('2026-12-18T23:00:00Z'))).toBe(1)
  })

  it('오프셋이 다른 표기도 같은 순간이면 같다', () => {
    const now = at('2026-12-18T12:00:00+09:00')
    expect(daysLeft('2026-12-20T11:00:00Z', now)).toBe(2) // 한국 12월 20일 20:00
    expect(daysLeft('2026-12-20T20:00:00+09:00', now)).toBe(2)
  })

  it('달과 해를 넘긴다', () => {
    expect(daysLeft('2027-01-02T10:00:00+09:00', at('2026-12-30T22:00:00+09:00'))).toBe(3)
  })
})

describe('ddayLabel', () => {
  const deadline = '2026-12-20T20:00:00+09:00'

  it.each([
    ['2026-12-18T10:00:00+09:00', 'D-2'],
    ['2026-12-19T23:59:59+09:00', 'D-1'],
    ['2026-12-20T00:00:00+09:00', 'D-day'],
    ['2026-12-20T19:59:59+09:00', 'D-day'],
    ['2026-12-20T20:00:00+09:00', '마감'],
    ['2026-12-22T10:00:00+09:00', '마감'],
  ])('%s → %s', (now, want) => {
    expect(ddayLabel(deadline, at(now))).toBe(want)
  })
})

describe('formatSeoul', () => {
  it.each([
    ['2026-12-20T20:00:00+09:00', 'date', '12월 20일 (일)'],
    ['2026-12-20T11:00:00Z', 'date', '12월 20일 (일)'],
    ['2026-12-31T16:00:00Z', 'date', '1월 1일 (금)'],
    ['2026-12-20T20:00:00+09:00', 'datetime', '12월 20일 (일) 오후 8시'],
    ['2026-12-20T20:30:00+09:00', 'datetime', '12월 20일 (일) 오후 8시 30분'],
    ['2026-12-20T09:05:00+09:00', 'datetime', '12월 20일 (일) 오전 9시 5분'],
    ['2026-12-20T00:00:00+09:00', 'datetime', '12월 20일 (일) 오전 12시'],
    ['2026-12-20T12:00:00+09:00', 'datetime', '12월 20일 (일) 오후 12시'],
    ['2026-12-31T15:00:00Z', 'datetime', '1월 1일 (금) 오전 12시'],
  ] as const)('%s %s → %s', (iso, style, want) => {
    expect(formatSeoul(iso, style)).toBe(want)
  })
})

describe('seoulYear', () => {
  it('한국 시간으로 해가 바뀌는 순간을 따른다', () => {
    expect(seoulYear('2026-12-31T14:59:59Z')).toBe(2026)
    expect(seoulYear('2026-12-31T15:00:00Z')).toBe(2027)
    expect(seoulYear('2027-01-01T00:00:00+09:00')).toBe(2027)
  })
})
