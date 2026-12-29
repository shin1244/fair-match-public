package matchcore

import "slices"

// CrushMarket 은 상호 호감 쌍만 남긴 Market 을 만든다.
// 이 Market 으로 StableMatch 를 돌리면 먼저 확정할 쌍이 나온다.
//
// 두 사람이 다음을 모두 만족할 때 서로의 Rankings 에 남는다.
//   - 서로를 Crushes 에 적었다.
//   - 성별이 다르다.
//   - 어느 쪽도 상대를 Excluded 에 넣지 않았다.
//
// 하드 조건(Conditions)은 보지 않는다. 이미 아는 사이에서 서로를 직접
// 골랐기 때문이다. Rankings 의 순서는 Crushes 에 적은 순서를 따른다.
// Men, Women 에는 상호 호감 상대가 한 명이라도 있는 사람만 넣는다.
// 참가자 목록에 없는 ID 나 자기 자신을 적은 것은 무시한다.
//
// 한 사람이 여러 상호 호감 쌍에 걸릴 수 있어서 쌍을 바로 돌려주지 않고
// Market 을 돌려준다. 충돌은 StableMatch 가 각자 적은 순서로 푼다.
//
// 오류: 같은 ID 가 두 번 나오면 ErrDuplicateID,
// Crushes 가 MaxCrushes 보다 길면 ErrTooManyCrushes.
func CrushMarket(ps []Participant) (Market, error) {
	byID := make(map[ID]Participant, len(ps))
	for _, p := range ps {
		if _, dup := byID[p.ID]; dup {
			return Market{}, ErrDuplicateID
		}
		if len(p.Crushes) > MaxCrushes {
			return Market{}, ErrTooManyCrushes
		}
		byID[p.ID] = p
	}

	mk := Market{Rankings: map[ID][]ID{}}
	for _, p := range ps {
		var list []ID
		for _, id := range p.Crushes {
			other, joined := byID[id]
			if !joined || slices.Contains(list, id) {
				continue
			}
			if mutualCrush(p, other) {
				list = append(list, id)
			}
		}
		if len(list) == 0 {
			continue
		}
		mk.Rankings[p.ID] = list
		if p.Gender == Male {
			mk.Men = append(mk.Men, p.ID)
		} else {
			mk.Women = append(mk.Women, p.ID)
		}
	}
	slices.Sort(mk.Men)
	slices.Sort(mk.Women)
	return mk, nil
}

func mutualCrush(a, b Participant) bool {
	if a.ID == b.ID || a.Gender == b.Gender {
		return false
	}
	if !validGender(a.Gender) || !validGender(b.Gender) {
		return false
	}
	if !slices.Contains(a.Crushes, b.ID) || !slices.Contains(b.Crushes, a.ID) {
		return false
	}
	return !slices.Contains(a.Excluded, b.ID) && !slices.Contains(b.Excluded, a.ID)
}
