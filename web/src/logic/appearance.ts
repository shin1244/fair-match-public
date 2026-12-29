import type { BodyType, ProfileInput } from '../api/types'

export const BODY_LABELS: Record<BodyType, string> = {
  slim: '마른 편',
  average: '보통',
  athletic: '탄탄한 편',
  muscular: '근육질',
  full: '통통한 편',
}

export function isBodyType(value: unknown): value is BodyType {
  return typeof value === 'string' && Object.hasOwn(BODY_LABELS, value)
}

export function isHeightCm(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 50 && value <= 275
}

export function appearanceLabel({ height_cm, body_type }: Pick<ProfileInput, 'height_cm' | 'body_type'>): string {
  if (!isHeightCm(height_cm) || !isBodyType(body_type)) return '키·체형 미입력'
  return `${height_cm}cm · ${BODY_LABELS[body_type]}`
}
