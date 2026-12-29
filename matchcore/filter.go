package matchcore

import "slices"

// Compatible 은 두 사람이 서로의 하드 조건을 통과하는지 알려 준다.
//
// 다음을 모두 만족해야 true 다.
//   - 서로 다른 사람이고 성별이 다르다.
//   - 어느 쪽도 상대를 Excluded 에 넣지 않았다.
//   - a 가 Accept 를 적은 모든 문항에 b 가 답했고, 그 답이 a 의 Accept 구간 중
//     하나에 들어간다. b 에서 a 방향으로도 같다.
//
// 상대가 그 문항에 답하지 않았으면 통과하지 못한 것으로 본다.
// Compatible(a, b) 와 Compatible(b, a) 는 항상 같다.
func Compatible(a, b Participant) bool {
	if a.ID == b.ID || a.Gender == b.Gender {
		return false
	}
	if !validGender(a.Gender) || !validGender(b.Gender) {
		return false
	}
	return accepts(a, b) && accepts(b, a)
}

// accepts 는 a 의 기준에서 b 가 통과인지 본다.
func accepts(a, b Participant) bool {
	if slices.Contains(a.Excluded, b.ID) {
		return false
	}
	for q, mine := range a.Conditions {
		if len(mine.Accept) == 0 {
			continue
		}
		theirs, answered := b.Conditions[q]
		if !answered || !inAnyRange(theirs.Value, mine.Accept) {
			return false
		}
	}
	return true
}

func inAnyRange(v int, ranges []Range) bool {
	for _, r := range ranges {
		if r.Min <= v && v <= r.Max {
			return true
		}
	}
	return false
}

func validGender(g Gender) bool {
	return g == Male || g == Female
}

// EligiblePairs 는 하드 조건을 통과한 모든 쌍을 돌려준다.
// AssignCandidates 의 입력이 된다.
//
// 오류: 같은 ID 가 두 번 나오면 ErrDuplicateID,
// 성별이 Male, Female 이 아니면 ErrInvalidGender.
func EligiblePairs(ps []Participant) ([]Pair, error) {
	seen := make(map[ID]bool, len(ps))
	var men, women []Participant
	for _, p := range ps {
		if seen[p.ID] {
			return nil, ErrDuplicateID
		}
		seen[p.ID] = true
		switch p.Gender {
		case Male:
			men = append(men, p)
		case Female:
			women = append(women, p)
		default:
			return nil, ErrInvalidGender
		}
	}
	out := []Pair{}
	for _, m := range men {
		for _, w := range women {
			if Compatible(m, w) {
				out = append(out, Pair{M: m.ID, W: w.ID})
			}
		}
	}
	sortPairs(out)
	return out, nil
}
