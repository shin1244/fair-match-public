// 모집 지역 확인. 좌표는 기기 안에서만 쓰고 서버로 보내지 않습니다.
import type { RecruitArea } from '../api/types'

export interface Position {
  latitude: number
  longitude: number
  /** 오차 반경(m). 브라우저가 95% 신뢰 수준으로 알려 주는 값 */
  accuracy: number
}

/** 오차가 이보다 크면 안인지 밖인지 정하지 않습니다(정확한 위치를 끈 휴대폰, IP 로 짐작한 컴퓨터). 가설 값입니다. */
export const MAX_ACCURACY_M = 500

export type AreaCheck = 'inside' | 'outside' | 'imprecise'

const EARTH_RADIUS_M = 6_371_000

/** 두 지점 사이의 거리(m). 하버사인 공식 */
export function distanceMeters(a: Pick<Position, 'latitude' | 'longitude'>, b: Pick<Position, 'latitude' | 'longitude'>): number {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLng = rad(b.longitude - a.longitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** 지금 위치가 모집 지역의 원 가운데 하나에라도 들어 있는지 */
export function checkArea(area: Pick<RecruitArea, 'zones'>, at: Position): AreaCheck {
  if (!(at.accuracy <= MAX_ACCURACY_M)) return 'imprecise'
  return area.zones.some((z) => distanceMeters(z, at) <= z.radius_m) ? 'inside' : 'outside'
}
