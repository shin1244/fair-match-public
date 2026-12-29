package rules

import (
	"slices"
	"strings"

	"github.com/shin1244/fair-match-public/server/apierr"
)

// ─── 4. 순위 제출 ──────────────────────────────────────────────────────
// 쓰는 곳: PUT /seasons/{id}/ranking. 호출자가 먼저 시즌과 제출 기한을 확인한다.

// CheckRanking 은 제출한 순위를 검사하고 저장할 목록을 돌려준다.
// candidates 는 내 후보의 user id(소문자 UUID, candidate_views), ranked 는 요청 본문의
// candidate_ids(앞이 1위), k 는 seasons.candidates_k 다.
//
//   - 돌려주는 목록은 ranked 를 소문자로 바꾼 것이다(순서 그대로). 서비스는 i 번째를 position i+1 로 저장한다.
//   - 빈 목록도 된다(아무와도 매칭하지 않음). 이때 돌려주는 값은 nil 이 아닌 빈 슬라이스다.
//   - ranked 는 바꾸지 않는다.
//
// 오류는 아래 순서로 먼저 걸린 하나다. fields 는 모두 "candidate_ids".
//  1. k 명보다 많음 → apierr.InvalidRequest
//  2. 같은 사람이 두 번(대소문자만 다른 것도 같은 사람) → apierr.InvalidRequest
//  3. 내 후보가 아닌 사람 → apierr.NotCandidate
func CheckRanking(candidates, ranked []string, k int) ([]string, error) {
	if len(ranked) > k {
		return nil, apierr.New(apierr.InvalidRequest).WithField("candidate_ids", "too_many")
	}
	out := make([]string, len(ranked))
	for i, id := range ranked {
		out[i] = strings.ToLower(id)
		if slices.Contains(out[:i], out[i]) {
			return nil, apierr.New(apierr.InvalidRequest).WithField("candidate_ids", "duplicate")
		}
	}
	for _, id := range out {
		if !slices.Contains(candidates, id) {
			return nil, apierr.New(apierr.NotCandidate).WithField("candidate_ids", "")
		}
	}
	return out, nil
}
