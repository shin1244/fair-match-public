// S04 사진: 장수 한도와 순서 바꾸기(길게 눌러 끌어서 바꾸기).

/** 얼굴이 나온 사진 3~6장 */
export const MIN_PHOTOS = 3
export const MAX_PHOTOS = 6

/** from 자리의 것을 to 자리로 옮깁니다. 범위를 벗어나면 그대로 돌려줍니다. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list]
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item as T)
  return next
}

/** 참가를 마친 사람은 3장 아래로 줄일 수 없습니다(서버 409 photo_minimum). */
export function canRemovePhoto(count: number, entryReady: boolean): boolean {
  return !entryReady || count > MIN_PHOTOS
}

/** 끌고 있는 손가락 위치에서 들어갈 자리. 칸 사각형 중 가장 가까운 칸의 번호 */
export function dropIndex(point: { x: number; y: number }, cells: readonly { left: number; top: number; width: number; height: number }[]): number {
  let best = -1
  let bestDist = Infinity
  cells.forEach((c, i) => {
    const dx = point.x - (c.left + c.width / 2)
    const dy = point.y - (c.top + c.height / 2)
    const d = dx * dx + dy * dy
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  })
  return best
}
