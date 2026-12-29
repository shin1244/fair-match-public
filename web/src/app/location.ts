// 브라우저 위치 기능. 좌표는 이 함수를 부른 화면 안에서만 쓰고, 저장하거나 서버로 보내지 않습니다.
import type { Position } from '../logic/area'

export type PositionResult = { ok: true; position: Position } | { ok: false; reason: 'denied' | 'unavailable' }

const TIMEOUT_MS = 15_000

/** 지금 위치를 새로 잽니다. 처음 부르면 브라우저가 위치 권한을 묻습니다(HTTPS 와 localhost 에서만 동작). */
export function currentPosition(): Promise<PositionResult> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve({ ok: false, reason: 'unavailable' })
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ ok: true, position: { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy } }),
      (e) => resolve({ ok: false, reason: e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: true, maximumAge: 0, timeout: TIMEOUT_MS },
    )
  })
}
