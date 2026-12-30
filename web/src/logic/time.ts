// 화면의 날짜는 모두 한국 시간(Asia/Seoul, UTC+9, 서머타임 없음) 기준입니다(openapi.yaml 공통 규칙).
// 기기의 시간대와 상관없이 같은 결과가 나와야 합니다. 테스트는 일부러 기기 시간대를
// America/Los_Angeles 로 바꿔서 돌립니다(vitest.setup.ts).

/**
 * now 에서 deadline 까지 남은 날 수를 한국 달력 날짜로 셉니다.
 * 시각은 보지 않고 날짜만 봅니다. 같은 날이면 0, deadline 날짜가 지났으면 음수.
 *
 * @param deadline RFC 3339 문자열(오프셋 포함)
 * @example daysLeft('2026-12-20T20:00:00+09:00', new Date('2026-12-18T23:59:00+09:00')) === 2
 */
export function daysLeft(deadline: string, now: Date): number {
  return seoulDayNumber(Date.parse(deadline)) - seoulDayNumber(now.getTime())
}

/**
 * 마감 표시(홈의 '관심 마감 D-2' 같은 자리).
 * - 마감 시각이 지났거나 바로 그 시각이면 '마감'
 * - 아직 안 지났고 같은 날이면 'D-day'
 * - 그 밖에는 'D-' + daysLeft
 * 초 단위 카운트다운은 쓰지 않습니다(체류 시간을 늘리지 않는다는 원칙).
 */
export function ddayLabel(deadline: string, now: Date): string {
  if (now.getTime() >= Date.parse(deadline)) return '마감'
  const days = daysLeft(deadline, now)
  return days === 0 ? 'D-day' : `D-${days}`
}

/**
 * 한국 시간으로 날짜를 적습니다. 연도는 적지 않습니다.
 * - 'date':     '12월 20일 (일)'
 * - 'datetime': '12월 20일 (일) 오후 8시', 분이 0 이 아니면 '오후 8시 30분'
 *   자정은 '오전 12시', 정오는 '오후 12시'.
 */
export function formatSeoul(iso: string, style: 'date' | 'datetime'): string {
  // 9시간을 더한 시각을 UTC 로 읽으면 한국 시간의 달력 값이 됩니다.
  const t = new Date(Date.parse(iso) + SEOUL_OFFSET_MS)
  const date = `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 (${WEEKDAYS[t.getUTCDay()]})`
  if (style === 'date') return date

  const hour = t.getUTCHours()
  const minute = t.getUTCMinutes()
  const half = hour < 12 ? '오전' : '오후'
  const hour12 = hour % 12 === 0 ? 12 : hour % 12
  return `${date} ${half} ${hour12}시${minute === 0 ? '' : ` ${minute}분`}`
}

/** 한국 시간의 연도. 나이대 계산의 '시즌 연도'는 모집 마감 시각의 연도로 봅니다. */
export function seoulYear(iso: string): number {
  return new Date(Date.parse(iso) + SEOUL_OFFSET_MS).getUTCFullYear()
}

/** 한국 시간의 날짜. 'YYYY-MM-DD' */
export function seoulDate(now: Date): string {
  return new Date(now.getTime() + SEOUL_OFFSET_MS).toISOString().slice(0, 10)
}

const DAY_MS = 24 * 60 * 60 * 1000
const SEOUL_OFFSET_MS = 9 * 60 * 60 * 1000
const WEEKDAYS = '일월화수목금토'

/** 1970-01-01(한국 날짜)부터 센 한국 달력 날짜 번호 */
export function seoulDayNumber(epochMs: number): number {
  return Math.floor((epochMs + SEOUL_OFFSET_MS) / DAY_MS)
}
