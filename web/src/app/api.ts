// 웹에서 쓰는 API 클라이언트 하나와 작은 도우미. 앱(Capacitor)으로 감쌀 때는 auth 만 bearer 로 바꿉니다.
import { createApi, unwrap } from '../api/client'
import { ApiError } from '../api/errors'
import type { ErrorCode, Season } from '../api/types'

export const api = createApi({ auth: { kind: 'cookie' } })
export { unwrap }

/** 실패 코드가 codes 중 하나면 null, 아니면 그대로 던집니다. 예: 참가하지 않았으면 entry 가 null */
export async function orNull<T>(call: Promise<T>, ...codes: ErrorCode[]): Promise<T | null> {
  try {
    return await call
  } catch (e) {
    if (e instanceof ApiError && (codes as string[]).includes(e.code)) return null
    throw e
  }
}

/** 오류에서 화면에 보일 문장 */
export function messageOf(e: unknown): string {
  if (e instanceof ApiError) return e.message
  return '잠시 뒤 다시 시도해 주세요.'
}

export function isCode(e: unknown, ...codes: ApiError['code'][]): e is ApiError {
  return e instanceof ApiError && codes.includes(e.code)
}

// 지금 시즌은 거의 바뀌지 않아서 30초 동안 한 번만 부릅니다(화면마다 시즌 번호가 필요해서).
const SEASON_TTL_MS = 30_000
let seasonCache: { at: number; value: Promise<Season | null> } | null = null

/** 지금 시즌. 진행 중인 시즌이 없으면 null */
export function currentSeason(): Promise<Season | null> {
  if (!seasonCache || Date.now() - seasonCache.at > SEASON_TTL_MS) {
    const value = orNull(unwrap(api.GET('/seasons/current')), 'not_found')
    seasonCache = { at: Date.now(), value }
    value.catch(() => {
      seasonCache = null // 실패한 결과는 남기지 않음
    })
  }
  return seasonCache.value
}

/** 시즌이 있어야 하는 화면에서. 없으면 not_found 로 던져 오류 화면이 받습니다. */
export async function requireSeason(): Promise<Season> {
  const season = await currentSeason()
  if (!season) throw new ApiError(404, 'not_found', '지금은 진행 중인 시즌이 없어요.')
  return season
}

/** season_id 경로 값 */
export const sid = (season: Pick<Season, 'id'>) => ({ season_id: season.id })
