import { describe, expect, it } from 'vitest'
import { canRemovePhoto, dropIndex, moveItem } from './photos'

describe('사진 순서', () => {
  it('앞으로, 뒤로 옮기기', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c'])
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
  })
  it('같은 자리이거나 범위 밖이면 그대로(새 배열)', () => {
    const list = ['a', 'b']
    expect(moveItem(list, 1, 1)).toEqual(list)
    expect(moveItem(list, 0, 5)).toEqual(list)
    expect(moveItem(list, 0, 0)).not.toBe(list)
  })
  it('참가를 마치면 3장 아래로 못 줄임', () => {
    expect(canRemovePhoto(3, true)).toBe(false)
    expect(canRemovePhoto(4, true)).toBe(true)
    expect(canRemovePhoto(1, false)).toBe(true)
  })
  it('가장 가까운 칸', () => {
    const cells = [
      { left: 0, top: 0, width: 100, height: 100 },
      { left: 110, top: 0, width: 100, height: 100 },
      { left: 0, top: 110, width: 100, height: 100 },
    ]
    expect(dropIndex({ x: 150, y: 40 }, cells)).toBe(1)
    expect(dropIndex({ x: 20, y: 190 }, cells)).toBe(2)
    expect(dropIndex({ x: 0, y: 0 }, [])).toBe(-1)
  })
})
