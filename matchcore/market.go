package matchcore

import "slices"

// NewMarket 은 배정된 후보와 제출된 순위로 Market 을 만든다.
//
// Men, Women 은 candidates 에 나온 사람 전부다(ID 오름차순). 순위를 내지 않은
// 사람도 들어가고, 그 사람은 매칭에서 짝이 없는 채로 남는다.
// rankings 는 복사해서 넣는다.
//
// 오류:
//   - rankings 의 키가 candidates 에 없는 사람이면 ErrUnknownID
//   - 자기 후보가 아닌 사람을 순위에 넣었으면 ErrNotCandidate
//   - 같은 사람을 두 번 넣었으면 ErrDuplicateRank
func NewMarket(candidates []Pair, rankings map[ID][]ID) (Market, error) {
	men, women := map[ID]bool{}, map[ID]bool{}
	for _, p := range candidates {
		men[p.M], women[p.W] = true, true
	}
	shown := CandidatesOf(candidates)

	mk := Market{
		Men:      sortedIDs(men),
		Women:    sortedIDs(women),
		Rankings: make(map[ID][]ID, len(rankings)),
	}
	for id, list := range rankings {
		mine, known := shown[id]
		if !known {
			return Market{}, ErrUnknownID
		}
		for i, x := range list {
			if !slices.Contains(mine, x) {
				return Market{}, ErrNotCandidate
			}
			if slices.Contains(list[:i], x) {
				return Market{}, ErrDuplicateRank
			}
		}
		mk.Rankings[id] = slices.Clone(list)
	}
	return mk, nil
}
