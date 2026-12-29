// 로컬 데모에서 모의 본인 인증만 처리합니다.
import { ApiError } from '../api/errors'
import type { components } from '../api/schema'

type IdentityStart = components['schemas']['IdentityStartResponse']

export async function runIdentityProvider(start: IdentityStart): Promise<Record<string, unknown>> {
  if (start.provider === 'mock') return { mock: true }
  throw new ApiError(0, 'unknown', '본인 인증 제공자가 아직 연결되지 않았어요.')
}
