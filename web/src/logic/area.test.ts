import { describe, expect, it } from 'vitest'
import { makeSeason } from '../mocks/fixtures'
import { checkArea, distanceMeters, MAX_ACCURACY_M } from './area'

const area = makeSeason('recruiting').recruit_area!
const at = (latitude: number, longitude: number, accuracy = 30) => ({ latitude, longitude, accuracy })

describe('모집 지역 확인', () => {
  it('거리: 위도 1도는 약 111km, 구디역에서 가디역까지는 약 1.7km', () => {
    expect(distanceMeters(at(37, 127), at(38, 127)) / 1000).toBeCloseTo(111.2, 1)
    expect(distanceMeters(at(37.4853, 126.9016), at(37.4817, 126.8825)) / 1000).toBeCloseTo(1.73, 1)
  })

  it.each([
    ['구로디지털단지역', 37.4853, 126.9016, 'inside'],
    ['가산디지털단지역', 37.4817, 126.8825, 'inside'],
    ['두 역 사이', 37.4835, 126.892, 'inside'],
    ['독산역', 37.4656, 126.8897, 'inside'],
    ['강남역', 37.4979, 127.0276, 'outside'],
    ['판교역', 37.3948, 127.1112, 'outside'],
  ] as const)('%s', (_, lat, lng, expected) => {
    expect(checkArea(area, at(lat, lng))).toBe(expected)
  })

  it('원의 경계: 반지름 안쪽만 통과', () => {
    const zone = { name: '가운데', latitude: 0, longitude: 0, radius_m: 1000 }
    const metersNorth = (m: number) => at(m / 111_194.93, 0)
    expect(checkArea({ zones: [zone] }, metersNorth(999))).toBe('inside')
    expect(checkArea({ zones: [zone] }, metersNorth(1001))).toBe('outside')
  })

  it('오차가 크거나 알 수 없으면 안팎을 정하지 않는다', () => {
    expect(checkArea(area, at(37.4853, 126.9016, MAX_ACCURACY_M))).toBe('inside')
    expect(checkArea(area, at(37.4853, 126.9016, MAX_ACCURACY_M + 1))).toBe('imprecise')
    expect(checkArea(area, at(37.4979, 127.0276, 3000))).toBe('imprecise')
    expect(checkArea(area, at(37.4853, 126.9016, NaN))).toBe('imprecise')
  })
})
