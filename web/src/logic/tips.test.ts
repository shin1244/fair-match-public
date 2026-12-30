import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { homeTipPlace, TIP_PLACES, TIPS, tipFor, type Tip } from './tips'

const research = readFileSync(new URL('../../../docs/research.md', import.meta.url), 'utf8').split('\n')

describe('tips.json', () => {
  it('id 가 겹치지 않고, 자리마다 TIP 이 하나 이상 있다', () => {
    expect(new Set(TIPS.map((t) => t.id)).size).toBe(TIPS.length)
    for (const place of TIP_PLACES) expect(TIPS.some((t) => t.places.includes(place)), place).toBe(true)
  })

  it.each(TIPS)('$id: 아는 자리에만 있고, 세 줄 안팎으로 짧다', (tip) => {
    expect(tip.places.length).toBeGreaterThan(0)
    expect(TIP_PLACES).toEqual(expect.arrayContaining(tip.places))
    expect(tip.text.length).toBeLessThanOrEqual(75)
  })

  it.each(TIPS)('$id: docs/research.md 에 있는 논문이고 확인 수준이 같다', ({ source }) => {
    const row = research.find((line) => line.startsWith('| [') && line.includes(`](${source.url})`))
    expect(row, `${source.url} 이 논문 표에 없음`).toBeDefined()
    // 표의 칸: | 논문 | 확인 | 참고한 내용 |
    expect(['원문', '원문 일부', '초록']).toContain(source.checked)
    expect(row!.split(' | ')[1]).toBe(source.checked)
  })
})

describe('tipFor', () => {
  const tip = (id: string, ...places: Tip['places']): Tip => ({ id, text: id, places, source: { label: id, url: '', checked: '초록' } })
  const tips = [tip('a', 'area'), tip('b', 'waiting'), tip('c', 'waiting', 'after')]
  const at = (iso: string) => tipFor('waiting', new Date(iso), tips)?.id

  it('그 자리의 TIP 만 고르고, 없으면 null', () => {
    expect(tipFor('area', new Date(), tips)?.id).toBe('a')
    expect(tipFor('after', new Date(), tips)?.id).toBe('c')
    expect(tipFor('photos', new Date(), tips)).toBeNull()
  })

  it('한국 날짜가 같으면 같은 TIP, 다음 날이면 다음 TIP', () => {
    const today = at('2026-12-30T00:00:00+09:00')
    expect(at('2026-12-30T23:59:59+09:00')).toBe(today)
    expect(at('2026-12-31T00:00:00+09:00')).not.toBe(today)
    expect(at('2027-01-01T00:00:00+09:00')).toBe(today)
  })
})

describe('homeTipPlace', () => {
  it('기다리는 동안과 시즌이 끝난 뒤에만 자리가 있다', () => {
    expect(homeTipPlace({ kind: 'recruiting', recruitEndsAt: '' })).toBe('waiting')
    expect(homeTipPlace({ kind: 'preparing', after: 'interest' })).toBe('waiting')
    expect(homeTipPlace({ kind: 'waiting_announce', announceAt: '' })).toBe('waiting')
    expect(homeTipPlace({ kind: 'season_closed' })).toBe('after')
  })

  it('고르는 중이거나 참가하지 못한 사람에게는 보여 주지 않는다', () => {
    expect(homeTipPlace({ kind: 'browse', deadline: '', candidates: 7, viewed: 0, interestSent: false })).toBeNull()
    expect(homeTipPlace({ kind: 'rank', deadline: '', candidates: 7, submitted: true, count: 3 })).toBeNull()
    expect(homeTipPlace({ kind: 'result' })).toBeNull()
    expect(homeTipPlace({ kind: 'out', reason: 'waitlisted' })).toBeNull()
  })
})
