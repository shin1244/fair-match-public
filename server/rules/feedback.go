package rules

import "time"

// ─── 7. 피드백 ──────────────────────────────────────────────────────────
// 쓰는 곳: GET·PUT /seasons/{id}/feedback.

// FeedbackOpensAt 은 피드백 설문을 여는 시각이다.
//
//   - 연락처가 열린 사람: 열린 시각 + after(seasons.feedback_after).
//   - 그 밖의 참가자: 재매칭의 수락 마감(rematchAt + acceptWindow). 이때부터는 새로 이어질 수 없다.
func FeedbackOpensAt(revealedAt *time.Time, after time.Duration, rematchAt time.Time, acceptWindow time.Duration) time.Time {
	if revealedAt != nil {
		return revealedAt.Add(after)
	}
	return rematchAt.Add(acceptWindow)
}

// FeedbackKeys 는 물어볼 문항을 순서대로 돌려준다.
//
//   - contacted, met: 연락처가 열린 사람에게만.
//   - meet_again: 만났다(met = 1)고 답한 사람에게만. 만나지 않은 사람의 '아니요'가 섞이지 않게 한다.
//   - rejoin, comment: 짝을 찾지 못한 사람까지 모두에게.
//
// 문항에 없는 답은 저장하지 않는다. met 을 '아직'으로 고치면 전에 낸 meet_again 도 지운다.
func FeedbackKeys(revealed, met bool) []string {
	keys := []string{}
	if revealed {
		keys = append(keys, "contacted", "met")
		if met {
			keys = append(keys, "meet_again")
		}
	}
	return append(keys, "rejoin", "comment")
}
