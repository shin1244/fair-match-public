package matchcore

// RematchMarket 은 응답 결과를 반영해 재매칭에 쓸 Market 을 만든다.
// 돌려받은 Market 으로 StableMatch 를 다시 돌린다. 순위는 처음 낸 것을 그대로
// 쓰고 새로 받지 않는다.
//
// outcomes 의 쌍마다:
//   - 양쪽 모두 Accepted 면 확정이다. 두 사람을 Men, Women 과 모든 Rankings 에서 뺀다.
//   - 그 밖에는 깨진 쌍이다. 두 사람을 서로의 Rankings 에서 뺀다.
//     같은 두 사람이 다시 맺어지지 않게 하기 위해서다.
//   - 깨진 쌍에서 NoResponse 인 사람은 시장에서 뺀다. Accepted 나 Declined 로
//     응답한 사람은 남는다.
//
// outcomes 에 없는 사람(첫 매칭에서 짝이 없던 사람)은 그대로 남는다.
// 남은 목록의 상대 순서는 바뀌지 않는다. mk 는 변경하지 않는다.
// 재매칭을 여러 번 하려면 이 함수가 돌려준 Market 에 다음 응답을 다시 넣는다.
//
// 오류: outcomes 의 사람이 mk 에 없으면 ErrUnknownID,
// 한 사람이 두 outcome 에 나오면 ErrInvalidMarket.
func RematchMarket(mk Market, outcomes []Outcome) (Market, error) {
	isMan, isWoman := map[ID]bool{}, map[ID]bool{}
	for _, id := range mk.Men {
		isMan[id] = true
	}
	for _, id := range mk.Women {
		isWoman[id] = true
	}

	left := map[ID]bool{}     // 시장에서 빠지는 사람
	broken := map[Pair]bool{} // 다시 맺지 않을 쌍
	answered := map[ID]bool{}
	for _, o := range outcomes {
		m, w := o.Pair.M, o.Pair.W
		if !isMan[m] || !isWoman[w] {
			return Market{}, ErrUnknownID
		}
		if answered[m] || answered[w] {
			return Market{}, ErrInvalidMarket
		}
		answered[m], answered[w] = true, true

		if o.M == Accepted && o.W == Accepted {
			left[m], left[w] = true, true
			continue
		}
		broken[o.Pair] = true
		if o.M == NoResponse {
			left[m] = true
		}
		if o.W == NoResponse {
			left[w] = true
		}
	}

	out := Market{Rankings: make(map[ID][]ID, len(mk.Rankings))}
	for _, id := range mk.Men {
		if !left[id] {
			out.Men = append(out.Men, id)
		}
	}
	for _, id := range mk.Women {
		if !left[id] {
			out.Women = append(out.Women, id)
		}
	}
	for id, list := range mk.Rankings {
		if left[id] {
			continue
		}
		kept := make([]ID, 0, len(list))
		for _, other := range list {
			pair := Pair{M: id, W: other}
			if isWoman[id] {
				pair = Pair{M: other, W: id}
			}
			if !left[other] && !broken[pair] {
				kept = append(kept, other)
			}
		}
		out.Rankings[id] = kept
	}
	return out, nil
}
