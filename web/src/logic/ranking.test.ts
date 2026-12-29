import { describe, expect, it } from 'vitest'
import { initBoard, isChanged, place, poolOf, toRankingInput, unplace, type RankBoard } from './ranking'

// display_order 를 일부러 뒤섞어 둠: 화면 순서는 a b c d e
const candidates = [
  { user_id: 'c', display_order: 3 },
  { user_id: 'a', display_order: 1 },
  { user_id: 'e', display_order: 5 },
  { user_id: 'b', display_order: 2 },
  { user_id: 'd', display_order: 4 },
]

describe('initBoard', () => {
  it('order 는 display_order 순, 저장된 순위가 없으면 아무도 꽂히지 않음', () => {
    expect(initBoard(candidates, [])).toEqual({ order: ['a', 'b', 'c', 'd', 'e'], placed: [] })
  })

  it('저장된 순위를 그대로 꽂는다', () => {
    expect(initBoard(candidates, ['d', 'a']).placed).toEqual(['d', 'a'])
  })

  it('후보가 아닌 사람과 중복은 버린다', () => {
    expect(initBoard(candidates, ['x', 'b', 'b', 'e']).placed).toEqual(['b', 'e'])
  })
})

describe('poolOf', () => {
  it('꽂지 않은 사람을 화면 순서대로', () => {
    expect(poolOf({ order: ['a', 'b', 'c', 'd'], placed: ['c', 'a'] })).toEqual(['b', 'd'])
  })
})

describe('place', () => {
  const start: RankBoard = { order: ['a', 'b', 'c', 'd'], placed: ['c'] }

  it('다음 순위에 꽂는다', () => {
    const next = place(start, 'a')
    expect(next.placed).toEqual(['c', 'a'])
    expect(poolOf(next)).toEqual(['b', 'd'])
  })

  it('원래 board 는 바뀌지 않는다', () => {
    place(start, 'a')
    expect(start).toEqual({ order: ['a', 'b', 'c', 'd'], placed: ['c'] })
  })

  it('이미 꽂힌 사람이나 후보가 아닌 사람은 그대로', () => {
    expect(place(start, 'c')).toEqual(start)
    expect(place(start, 'zzz')).toEqual(start)
  })

  it('모두 꽂을 수 있다', () => {
    let b = initBoard(candidates, [])
    for (const id of ['e', 'd', 'c', 'b', 'a']) b = place(b, id)
    expect(b.placed).toEqual(['e', 'd', 'c', 'b', 'a'])
    expect(poolOf(b)).toEqual([])
  })
})

describe('unplace', () => {
  const start: RankBoard = { order: ['a', 'b', 'c', 'd'], placed: ['d', 'b', 'a'] }

  it('빼면 뒤 순위가 당겨진다', () => {
    const next = unplace(start, 'b')
    expect(next.placed).toEqual(['d', 'a'])
    expect(poolOf(next)).toEqual(['b', 'c'])
  })

  it('원래 board 는 바뀌지 않는다', () => {
    unplace(start, 'b')
    expect(start.placed).toEqual(['d', 'b', 'a'])
  })

  it('꽂혀 있지 않으면 그대로', () => {
    expect(unplace(start, 'c')).toEqual(start)
  })

  it('뺐다가 다시 꽂으면 맨 뒤로 간다', () => {
    expect(place(unplace(start, 'd'), 'd').placed).toEqual(['b', 'a', 'd'])
  })
})

describe('toRankingInput', () => {
  it('꽂은 순서 그대로', () => {
    expect(toRankingInput({ order: ['a', 'b', 'c'], placed: ['c', 'a'] })).toEqual({
      candidate_ids: ['c', 'a'],
    })
  })

  it('빈 목록도 보낸다', () => {
    expect(toRankingInput({ order: ['a'], placed: [] })).toEqual({ candidate_ids: [] })
  })
})

describe('isChanged', () => {
  const b: RankBoard = { order: ['a', 'b', 'c'], placed: ['b', 'a'] }

  it('같으면 false', () => {
    expect(isChanged(b, ['b', 'a'])).toBe(false)
  })

  it('순서가 다르거나 길이가 다르면 true', () => {
    expect(isChanged(b, ['a', 'b'])).toBe(true)
    expect(isChanged(b, ['b'])).toBe(true)
    expect(isChanged(b, ['b', 'a', 'c'])).toBe(true)
  })
})
