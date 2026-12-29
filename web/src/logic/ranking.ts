import type { CandidateSummary, RankingInput } from '../api/types'

/**
 * S10 순위 정하기 화면의 상태. 사진 카드를 누른 순서대로 1위부터 자리에 꽂습니다.
 * - order: 후보 전체를 내 화면 순서(display_order 오름차순)로
 * - placed: 꽂은 사람. 0번이 1위
 * 아직 고르지 않은 사람(pool)은 order 에서 placed 를 뺀 것이라 따로 들고 있지 않습니다.
 *
 * 모든 함수는 board 를 고치지 않고 새 값을 돌려줍니다(React 상태로 그대로 씀).
 */
export interface RankBoard {
  readonly order: readonly string[]
  readonly placed: readonly string[]
}

/**
 * 후보 목록과 저장된 순위(GET /ranking 의 candidate_ids)로 시작 상태를 만듭니다.
 * - order 는 display_order 오름차순의 user_id
 * - placed 는 저장된 순위에서 지금 후보에 있는 사람만, 저장된 순서대로. 같은 사람이 두 번 나오면 처음 것만.
 */
export function initBoard(
  candidates: readonly Pick<CandidateSummary, 'user_id' | 'display_order'>[],
  saved: readonly string[],
): RankBoard {
  const order = [...candidates]
    .sort((a, b) => a.display_order - b.display_order)
    .map((c) => c.user_id)
  const inOrder = new Set(order)
  const placed: string[] = []
  for (const id of saved) {
    if (inOrder.has(id) && !placed.includes(id)) placed.push(id)
  }
  return { order, placed }
}

/** 아직 고르지 않은 사람. order 순서 그대로 */
export function poolOf(board: RankBoard): string[] {
  return board.order.filter((id) => !board.placed.includes(id))
}

/** 아직 고르지 않은 사람을 다음 순위에 꽂습니다. 이미 꽂혀 있거나 후보가 아니면 board 를 그대로 돌려줍니다. */
export function place(board: RankBoard, id: string): RankBoard {
  if (!board.order.includes(id) || board.placed.includes(id)) return board
  return { ...board, placed: [...board.placed, id] }
}

/** 꽂은 사람을 뺍니다. 뒤 순위는 한 칸씩 당겨집니다. 꽂혀 있지 않으면 board 를 그대로 돌려줍니다. */
export function unplace(board: RankBoard, id: string): RankBoard {
  if (!board.placed.includes(id)) return board
  return { ...board, placed: board.placed.filter((x) => x !== id) }
}

/** PUT /ranking 본문. 꽂지 않은 사람과는 매칭되지 않으므로 placed 만 보냅니다(빈 목록도 됨). */
export function toRankingInput(board: RankBoard): RankingInput {
  return { candidate_ids: [...board.placed] }
}

/** 저장된 순위와 다른지(제출 버튼 문구, 떠날 때 확인에 씀) */
export function isChanged(board: RankBoard, saved: readonly string[]): boolean {
  return board.placed.length !== saved.length || board.placed.some((id, i) => id !== saved[i])
}
