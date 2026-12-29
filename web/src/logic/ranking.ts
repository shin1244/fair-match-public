import type { CandidateDetail, RankedCandidate, RankingInput } from '../api/types'

/**
 * S10 순위 정하기 화면의 상태. 사진 카드를 누른 순서대로 1위부터 자리에 꽂습니다.
 * - order: 후보 전체를 내 화면 순서(display_order 오름차순)로
 * - placed: 꽂은 사람. 0번이 1위
 * - picks: 사람마다 고른 가장 괜찮은 사진의 id. 순위에서 빼도 남겨 두어, 다시 꽂을 때 또 묻지 않습니다.
 * 아직 고르지 않은 사람(pool)은 order 에서 placed 를 뺀 것이라 따로 들고 있지 않습니다.
 *
 * 모든 함수는 board 를 고치지 않고 새 값을 돌려줍니다(React 상태로 그대로 씀).
 */
export interface RankBoard {
  readonly order: readonly string[]
  readonly placed: readonly string[]
  readonly picks: Readonly<Record<string, string>>
}

type Person = Pick<CandidateDetail, 'user_id' | 'display_order' | 'photos'>

/**
 * 후보와 저장된 순위(GET /ranking 의 items)로 시작 상태를 만듭니다.
 * - order 는 display_order 오름차순의 user_id
 * - placed 는 저장된 순위에서 지금 후보에 있는 사람만, 저장된 순서대로. 같은 사람이 두 번 나오면 처음 것만.
 * - picks 는 지금도 볼 수 있는 사진만. 그사이 지워진 사진이면 순위는 남고 사진만 비어 있습니다.
 */
export function initBoard(candidates: readonly Person[], saved: readonly RankedCandidate[]): RankBoard {
  const order = [...candidates].sort((a, b) => a.display_order - b.display_order).map((c) => c.user_id)
  const placed: string[] = []
  const picks: Record<string, string> = {}
  for (const { candidate_id: id, photo_id } of saved) {
    if (!order.includes(id) || placed.includes(id)) continue
    placed.push(id)
    if (photo_id) picks[id] = photo_id
  }
  return dropGonePhotos({ order, placed, picks }, candidates)
}

/** 지금 볼 수 없는 사진을 고른 것은 비웁니다. 순위는 그대로 둡니다. */
export function dropGonePhotos(board: RankBoard, candidates: readonly Person[]): RankBoard {
  const visible = new Set(candidates.flatMap((c) => c.photos.map((p) => `${c.user_id}/${p.id}`)))
  return { ...board, picks: Object.fromEntries(Object.entries(board.picks).filter(([id, photo]) => visible.has(`${id}/${photo}`))) }
}

/** 아직 고르지 않은 사람. order 순서 그대로 */
export function poolOf(board: RankBoard): string[] {
  return board.order.filter((id) => !board.placed.includes(id))
}

/**
 * 아직 고르지 않은 사람을 다음 순위에 꽂습니다.
 * 사진을 고르지 않았거나, 이미 꽂혀 있거나, 후보가 아니면 board 를 그대로 돌려줍니다.
 */
export function place(board: RankBoard, id: string): RankBoard {
  if (!board.order.includes(id) || board.placed.includes(id) || !board.picks[id]) return board
  return { ...board, placed: [...board.placed, id] }
}

/** 그 사람의 가장 괜찮은 사진을 고릅니다. 아직 꽂지 않았으면 다음 순위에 꽂고, 꽂혀 있으면 자리는 그대로입니다. */
export function pickPhoto(board: RankBoard, id: string, photoId: string): RankBoard {
  if (!board.order.includes(id)) return board
  return place({ ...board, picks: { ...board.picks, [id]: photoId } }, id)
}

/** 꽂은 사람을 뺍니다. 뒤 순위는 한 칸씩 당겨집니다. 꽂혀 있지 않으면 board 를 그대로 돌려줍니다. */
export function unplace(board: RankBoard, id: string): RankBoard {
  if (!board.placed.includes(id)) return board
  return { ...board, placed: board.placed.filter((x) => x !== id) }
}

/** 꽂은 사람 중 사진을 고르지 않은 첫 사람(고른 사진이 지워진 경우). 없으면 null */
export function missingPick(board: RankBoard): string | null {
  return board.placed.find((id) => !board.picks[id]) ?? null
}

/** 꽂은 사람과 고른 사진을 1위부터 */
export function rankedOf(board: RankBoard): RankedCandidate[] {
  return board.placed.map((id) => ({ candidate_id: id, photo_id: board.picks[id] ?? null }))
}

/**
 * PUT /ranking 본문. 꽂지 않은 사람과는 매칭되지 않으므로 placed 만 보냅니다(빈 목록도 됨).
 * 사진을 고르지 않은 사람은 보낼 수 없으므로 missingPick 이 null 인지 먼저 봅니다.
 */
export function toRankingInput(board: RankBoard): RankingInput {
  return { items: board.placed.map((id) => ({ candidate_id: id, photo_id: board.picks[id]! })) }
}

/** 저장된 순위나 고른 사진이 달라졌는지(제출 버튼 문구, 떠날 때 확인에 씀) */
export function isChanged(board: RankBoard, saved: readonly RankedCandidate[]): boolean {
  const now = rankedOf(board)
  return now.length !== saved.length || now.some((r, i) => r.candidate_id !== saved[i]!.candidate_id || r.photo_id !== saved[i]!.photo_id)
}
