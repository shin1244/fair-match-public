import { describe, expect, it } from 'vitest'
import type { PhotoRef } from '../api/types'
import { dropGonePhotos, initBoard, isChanged, missingPick, pickPhoto, place, poolOf, rankedOf, toRankingInput, unplace, type RankBoard } from './ranking'

const photo = (id: string) => ({ id }) as PhotoRef

// display_order 를 일부러 뒤섞어 둠: 화면 순서는 a b c d e. 사진은 사람마다 두 장(a1, a2 …)
const candidates = (
  [
    ['c', 3],
    ['a', 1],
    ['e', 5],
    ['b', 2],
    ['d', 4],
  ] as const
).map(([id, display_order]) => ({ user_id: id, display_order, photos: [photo(`${id}1`), photo(`${id}2`)] }))

const saved = (...items: [string, string | null][]) => items.map(([candidate_id, photo_id]) => ({ candidate_id, photo_id }))

describe('initBoard', () => {
  it('order 는 display_order 순, 저장된 순위가 없으면 아무도 꽂히지 않음', () => {
    expect(initBoard(candidates, [])).toEqual({ order: ['a', 'b', 'c', 'd', 'e'], placed: [], picks: {} })
  })

  it('저장된 순위와 고른 사진을 그대로 꽂는다', () => {
    const b = initBoard(candidates, saved(['d', 'd2'], ['a', 'a1']))
    expect(b.placed).toEqual(['d', 'a'])
    expect(b.picks).toEqual({ d: 'd2', a: 'a1' })
  })

  it('후보가 아닌 사람과 중복은 버린다', () => {
    const b = initBoard(candidates, saved(['x', 'x1'], ['b', 'b1'], ['b', 'b2'], ['e', 'e1']))
    expect(b.placed).toEqual(['b', 'e'])
    expect(b.picks).toEqual({ b: 'b1', e: 'e1' })
  })

  it('고른 사진이 지워졌으면 순위는 남고 사진만 빈다', () => {
    const b = initBoard(candidates, saved(['d', null], ['a', 'a9'], ['b', 'c1']))
    expect(b.placed).toEqual(['d', 'a', 'b'])
    expect(b.picks).toEqual({})
  })
})

describe('poolOf', () => {
  it('꽂지 않은 사람을 화면 순서대로', () => {
    expect(poolOf({ order: ['a', 'b', 'c', 'd'], placed: ['c', 'a'], picks: {} })).toEqual(['b', 'd'])
  })
})

describe('pickPhoto, place', () => {
  const start: RankBoard = { order: ['a', 'b', 'c', 'd'], placed: ['c'], picks: { c: 'c1' } }

  it('사진을 고르면 다음 순위에 꽂는다', () => {
    const next = pickPhoto(start, 'a', 'a2')
    expect(next.placed).toEqual(['c', 'a'])
    expect(next.picks).toEqual({ c: 'c1', a: 'a2' })
    expect(poolOf(next)).toEqual(['b', 'd'])
  })

  it('꽂힌 사람의 사진을 바꿔도 자리는 그대로', () => {
    const next = pickPhoto(pickPhoto(start, 'a', 'a2'), 'c', 'c2')
    expect(next.placed).toEqual(['c', 'a'])
    expect(next.picks).toEqual({ c: 'c2', a: 'a2' })
  })

  it('원래 board 는 바뀌지 않는다', () => {
    pickPhoto(start, 'a', 'a1')
    expect(start).toEqual({ order: ['a', 'b', 'c', 'd'], placed: ['c'], picks: { c: 'c1' } })
  })

  it('사진을 고르지 않은 사람은 꽂을 수 없다', () => {
    expect(place(start, 'a')).toBe(start)
  })

  it('이미 꽂힌 사람이나 후보가 아닌 사람은 그대로', () => {
    expect(place(start, 'c')).toBe(start)
    expect(pickPhoto(start, 'zzz', 'z1')).toBe(start)
  })

  it('모두 꽂을 수 있다', () => {
    let b = initBoard(candidates, [])
    for (const id of ['e', 'd', 'c', 'b', 'a']) b = pickPhoto(b, id, `${id}1`)
    expect(b.placed).toEqual(['e', 'd', 'c', 'b', 'a'])
    expect(poolOf(b)).toEqual([])
  })
})

describe('unplace', () => {
  const start: RankBoard = { order: ['a', 'b', 'c', 'd'], placed: ['d', 'b', 'a'], picks: { d: 'd1', b: 'b1', a: 'a1' } }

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
    expect(unplace(start, 'c')).toBe(start)
  })

  it('뺐다가 다시 꽂으면 사진을 또 고르지 않고 맨 뒤로 간다', () => {
    const next = place(unplace(start, 'd'), 'd')
    expect(next.placed).toEqual(['b', 'a', 'd'])
    expect(next.picks).toEqual(start.picks)
  })
})

describe('제출', () => {
  it('꽂은 순서대로 고른 사진과 함께', () => {
    expect(toRankingInput({ order: ['a', 'b', 'c'], placed: ['c', 'a'], picks: { a: 'a1', b: 'b1', c: 'c2' } })).toEqual({
      items: [
        { candidate_id: 'c', photo_id: 'c2' },
        { candidate_id: 'a', photo_id: 'a1' },
      ],
    })
  })

  it('빈 목록도 보낸다', () => {
    expect(toRankingInput({ order: ['a'], placed: [], picks: {} })).toEqual({ items: [] })
  })

  it('사진이 지워진 사람을 찾는다', () => {
    const b = initBoard(candidates, saved(['b', 'b1'], ['a', 'a1']))
    expect(missingPick(b)).toBeNull()
    const gone = dropGonePhotos(b, candidates.map((c) => (c.user_id === 'a' ? { ...c, photos: [photo('a2')] } : c)))
    expect(gone.placed).toEqual(['b', 'a'])
    expect(missingPick(gone)).toBe('a')
  })
})

describe('isChanged', () => {
  const b: RankBoard = { order: ['a', 'b', 'c'], placed: ['b', 'a'], picks: { a: 'a1', b: 'b1' } }

  it('같으면 false', () => {
    expect(isChanged(b, rankedOf(b))).toBe(false)
    expect(isChanged(b, saved(['b', 'b1'], ['a', 'a1']))).toBe(false)
  })

  it('순서, 길이, 고른 사진이 다르면 true', () => {
    expect(isChanged(b, saved(['a', 'a1'], ['b', 'b1']))).toBe(true)
    expect(isChanged(b, saved(['b', 'b1']))).toBe(true)
    expect(isChanged(b, saved(['b', 'b1'], ['a', 'a1'], ['c', 'c1']))).toBe(true)
    expect(isChanged(b, saved(['b', 'b2'], ['a', 'a1']))).toBe(true)
  })
})
