import { describe, expect, it } from 'vitest'
import { numberPuffs } from './puffs'

describe('numberPuffs', () => {
  it('같은 숫자는 늘 같은 모양이다', () => {
    expect(numberPuffs(60)).toEqual(numberPuffs(60))
  })

  it('0부터 9까지 모두 너비와 높이 안에 들어온다', () => {
    for (let d = 0; d <= 9; d++) {
      const { puffs, width } = numberPuffs(d)
      expect(puffs.length).toBeGreaterThan(8)
      for (const p of puffs) {
        expect(p.x - p.r).toBeGreaterThan(-0.12)
        expect(p.x + p.r).toBeLessThan(width + 0.12)
        expect(p.y - p.r).toBeGreaterThan(-0.12)
        expect(p.y + p.r).toBeLessThan(1.12)
      }
    }
  })

  it('이웃한 동그라미가 겹쳐서 획이 끊기지 않는다', () => {
    for (const p of [numberPuffs(1).puffs, numberPuffs(0).puffs]) {
      for (let i = 1; i < p.length; i++) {
        const [a, b] = [p[i - 1]!, p[i]!]
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan((a.r + b.r) * 0.85)
      }
    }
  })

  it('자릿수만큼 넓어진다', () => {
    expect(numberPuffs(124).width).toBeGreaterThan(numberPuffs(60).width)
    expect(numberPuffs(60).width).toBeGreaterThan(numberPuffs(8).width)
  })
})
