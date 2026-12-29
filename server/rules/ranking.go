package rules

import (
	"slices"
	"strings"

	"github.com/shin1244/fair-match-public/server/apierr"
)

// ─── 4. 순위 제출 ──────────────────────────────────────────────────────
// 쓰는 곳: PUT /seasons/{id}/ranking. 호출자가 먼저 시즌과 제출 기한을 확인한다.

// RankItem 은 순위 한 칸이다. 상대를 넣을 때 그 사람의 가장 괜찮은 사진 한 장을 꼭 함께 고른다.
type RankItem struct {
	CandidateID string
	PhotoID     string
}

// CheckRanking 은 제출한 순위를 검사하고 저장할 목록을 돌려준다.
// candidates 는 내 후보의 user id 마다 지금 볼 수 있는 사진(photos.status = 'ready')의 id 다(모두 소문자 UUID).
// ranked 는 요청 본문의 items(앞이 1위), k 는 seasons.candidates_k 다.
//
//   - 돌려주는 목록은 ranked 의 id 를 소문자로 바꾼 것이다(순서 그대로). 서비스는 i 번째를 순위 i+1 로 저장한다.
//   - 빈 목록도 된다(아무와도 매칭하지 않음). 이때 돌려주는 값은 nil 이 아닌 빈 슬라이스다.
//   - ranked 는 바꾸지 않는다.
//
// 오류는 아래 순서로 먼저 걸린 하나다. fields 는 모두 "items".
//  1. k 명보다 많음 → apierr.InvalidRequest
//  2. 같은 사람이 두 번(대소문자만 다른 것도 같은 사람) → apierr.InvalidRequest
//  3. 사진을 고르지 않은 사람이 있음 → apierr.InvalidRequest
//  4. 내 후보가 아닌 사람 → apierr.NotCandidate
//  5. 그 후보의 사진이 아니거나 지워지고 숨겨진 사진 → apierr.PhotoUnavailable
func CheckRanking(candidates map[string][]string, ranked []RankItem, k int) ([]RankItem, error) {
	if len(ranked) > k {
		return nil, apierr.New(apierr.InvalidRequest).WithField("items", "too_many")
	}
	out := make([]RankItem, len(ranked))
	for i, r := range ranked {
		out[i] = RankItem{strings.ToLower(r.CandidateID), strings.ToLower(r.PhotoID)}
		if slices.ContainsFunc(out[:i], func(o RankItem) bool { return o.CandidateID == out[i].CandidateID }) {
			return nil, apierr.New(apierr.InvalidRequest).WithField("items", "duplicate")
		}
	}
	if slices.ContainsFunc(out, func(r RankItem) bool { return r.PhotoID == "" }) {
		return nil, apierr.New(apierr.InvalidRequest).WithField("items", "photo_required")
	}
	for _, r := range out {
		if _, ok := candidates[r.CandidateID]; !ok {
			return nil, apierr.New(apierr.NotCandidate).WithField("items", "")
		}
	}
	for _, r := range out {
		if !slices.Contains(candidates[r.CandidateID], r.PhotoID) {
			return nil, apierr.New(apierr.PhotoUnavailable).WithField("items", "")
		}
	}
	return out, nil
}
