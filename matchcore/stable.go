package matchcore

import "slices"

// StableMatch 는 mk 에서 안정 매칭 하나를 구한다.
//
// 결과가 지켜야 할 것:
//   - 맺어진 두 사람은 서로의 Rankings 에 들어 있다.
//   - 한 사람은 한 쌍에만 나온다. Men, Women 의 모든 사람은 Pairs 나
//     Unmatched 중 정확히 한 곳에 나온다.
//   - blocking pair 가 없다(BlockingPairs 참고).
//   - rule 이 MenPropose 면 모든 남성이, WomenPropose 면 모든 여성이 안정 매칭
//     가운데 자신에게 가장 좋은 상대를 얻는다(Gale & Shapley 1962).
//   - rule 이 Egalitarian 이면 RankSum 의 남녀 합이 모든 안정 매칭 가운데 가장
//     작다(Irving, Leather & Gusfield 1987). 동률이면 각 쌍의 두 순위 중
//     큰 숫자를 합한 값이 가장 작은 해를 고른다. 그래도 같으면 seed 로 추첨한다.
//
// MenPropose, WomenPropose 의 결과는 seed 와 무관하다.
// 같은 mk 와 같은 seed 면 결과가 같고, Men, Women 의 나열 순서는 결과에 영향을
// 주지 않는다. mk 는 변경하지 않는다.
//
// 오류:
//   - Men, Women 에 같은 ID 가 두 번 나오거나 양쪽에 모두 나오면,
//     Rankings 에 시장에 없는 사람이나 같은 성별이 들어 있으면,
//     한 목록에 같은 사람이 두 번 나오면 ErrInvalidMarket
//   - rule 이 정의된 값이 아니면 ErrInvalidRule
func StableMatch(mk Market, rule Rule, seed uint64) (Matching, error) {
	in, err := newInstance(mk)
	if err != nil {
		return Matching{}, err
	}
	switch rule {
	case MenPropose:
		return in.matching(in.menOptimal()), nil
	case WomenPropose:
		return in.matching(in.womenOptimal()), nil
	case Egalitarian:
		return in.matching(in.egalitarian(seed)), nil
	default:
		return Matching{}, ErrInvalidRule
	}
}

// BlockingPairs 는 pairs 를 깨고 싶어 하는 쌍을 모두 돌려준다.
//
// (m, w) 가 다음을 모두 만족하면 blocking pair 다.
//   - 서로의 Rankings 에 들어 있고, pairs 에서 맺어져 있지 않다.
//   - m 은 짝이 없거나 지금 짝보다 w 를 앞 순위에 적었다.
//   - w 는 짝이 없거나 지금 짝보다 m 을 앞 순위에 적었다.
//
// 빈 결과면 안정적이다. 시뮬레이터의 안정성 지표와 결과 공개 검증에 쓴다.
func BlockingPairs(mk Market, pairs []Pair) []Pair {
	partner := make(map[ID]ID, 2*len(pairs))
	for _, p := range pairs {
		partner[p.M], partner[p.W] = p.W, p.M
	}
	// wants 는 x 가 지금 상태보다 other 를 더 원하는지 알려 준다.
	wants := func(x, other ID) bool {
		list := mk.Rankings[x]
		rank := position(list, other)
		if rank == 0 {
			return false
		}
		current, matched := partner[x]
		return !matched || rank < position(list, current)
	}

	out := []Pair{}
	for _, m := range mk.Men {
		for _, w := range mk.Rankings[m] {
			if partner[m] != w && wants(m, w) && wants(w, m) {
				out = append(out, Pair{M: m, W: w})
			}
		}
	}
	sortPairs(out)
	return out
}

// RankSum 은 맺어진 상대가 각자의 제출 순위에서 몇 번째인지(1부터)를 성별로
// 더한다. 순위는 제출한 목록 그대로의 위치다. 나를 고르지 않은 사람이 내 목록
// 앞쪽에 있어도 건너뛰지 않고 센다.
//
// 짝이 없는 사람은 세지 않는다. 짝이 없는 사람의 집합은 모든 안정 매칭에서
// 같으므로 비교에 영향을 주지 않는다.
func RankSum(mk Market, pairs []Pair) (men, women int) {
	for _, p := range pairs {
		men += position(mk.Rankings[p.M], p.W)
		women += position(mk.Rankings[p.W], p.M)
	}
	return men, women
}

// instance 는 Market 을 번호로 바꾼 것이다. 사람은 ID 오름차순 번호로 부른다.
// 입력의 나열 순서가 결과에 영향을 주지 않게 하려고 여기서 정렬한다.
type instance struct {
	men, women []ID
	// menList[m] 은 m 이 고른 여성 가운데 m 을 고른 여성만 선호 순으로 남긴 것이다.
	menList, womenList [][]int
	// menPos[m][w] 는 m 이 제출한 목록에서 w 의 위치(1부터)다. 서로 고른
	// 상대에 대해서만 있다. 선호 비교와 순위 합 계산에 함께 쓴다.
	menPos, womenPos []map[int]int
}

const none = -1

func newInstance(mk Market) (*instance, error) {
	in := &instance{men: slices.Clone(mk.Men), women: slices.Clone(mk.Women)}
	slices.Sort(in.men)
	slices.Sort(in.women)

	manIndex := make(map[ID]int, len(in.men))
	womanIndex := make(map[ID]int, len(in.women))
	for i, id := range in.men {
		if _, dup := manIndex[id]; dup {
			return nil, ErrInvalidMarket
		}
		manIndex[id] = i
	}
	for i, id := range in.women {
		if _, dup := womanIndex[id]; dup {
			return nil, ErrInvalidMarket
		}
		if _, both := manIndex[id]; both {
			return nil, ErrInvalidMarket
		}
		womanIndex[id] = i
	}

	// ranked[x][y] 는 x 가 제출한 목록에서 y 의 위치(1부터)다.
	ranked := make(map[ID]map[ID]int, len(mk.Rankings))
	for id, list := range mk.Rankings {
		_, isMan := manIndex[id]
		_, isWoman := womanIndex[id]
		if !isMan && !isWoman {
			return nil, ErrInvalidMarket
		}
		others := manIndex
		if isMan {
			others = womanIndex
		}
		pos := make(map[ID]int, len(list))
		for i, other := range list {
			if _, ok := others[other]; !ok {
				return nil, ErrInvalidMarket
			}
			if pos[other] != 0 {
				return nil, ErrInvalidMarket
			}
			pos[other] = i + 1
		}
		ranked[id] = pos
	}

	build := func(ids []ID, others map[ID]int) ([][]int, []map[int]int) {
		lists := make([][]int, len(ids))
		positions := make([]map[int]int, len(ids))
		for i, id := range ids {
			positions[i] = map[int]int{}
			for at, other := range mk.Rankings[id] {
				if ranked[other][id] == 0 {
					continue // 상대가 나를 고르지 않았다
				}
				lists[i] = append(lists[i], others[other])
				positions[i][others[other]] = at + 1
			}
		}
		return lists, positions
	}
	in.menList, in.menPos = build(in.men, womanIndex)
	in.womenList, in.womenPos = build(in.women, manIndex)
	return in, nil
}

// matching 은 남성별 상대 번호를 결과 형식으로 바꾼다.
func (in *instance) matching(partnerOfMan []int) Matching {
	out := Matching{Pairs: []Pair{}, Unmatched: []ID{}}
	taken := make([]bool, len(in.women))
	for m, w := range partnerOfMan {
		if w == none {
			out.Unmatched = append(out.Unmatched, in.men[m])
			continue
		}
		taken[w] = true
		out.Pairs = append(out.Pairs, Pair{M: in.men[m], W: in.women[w]})
	}
	for w, ok := range taken {
		if !ok {
			out.Unmatched = append(out.Unmatched, in.women[w])
		}
	}
	sortPairs(out.Pairs)
	slices.Sort(out.Unmatched)
	return out
}

func (in *instance) menOptimal() []int {
	return deferredAcceptance(in.menList, in.womenPos, len(in.women))
}

func (in *instance) womenOptimal() []int {
	partnerOfWoman := deferredAcceptance(in.womenList, in.menPos, len(in.men))
	return invert(partnerOfWoman, len(in.men))
}

// invert 는 "한쪽 사람별 상대"를 "반대쪽 사람별 상대"로 뒤집는다.
func invert(partner []int, n int) []int {
	out := make([]int, n)
	for i := range out {
		out[i] = none
	}
	for a, b := range partner {
		if b != none {
			out[b] = a
		}
	}
	return out
}

// deferredAcceptance 는 지연 수락 절차다(Gale & Shapley 1962).
// 제안하는 쪽은 자기 목록 순서대로 제안하고, 받는 쪽은 지금까지 받은 제안 중
// 가장 좋은 하나만 붙잡아 둔다. 제안하는 쪽 사람별 상대를 돌려준다.
//
// 누가 먼저 제안하든 결과는 같으므로 처리 순서는 결과에 영향을 주지 않는다.
func deferredAcceptance(lists [][]int, receiverPos []map[int]int, receivers int) []int {
	partner := make([]int, len(lists)) // 제안자별 상대
	holding := make([]int, receivers)  // 받는 쪽이 붙잡아 둔 제안자
	next := make([]int, len(lists))    // 제안자가 다음에 제안할 목록 위치
	for i := range partner {
		partner[i] = none
	}
	for i := range holding {
		holding[i] = none
	}

	free := make([]int, 0, len(lists))
	for p := len(lists) - 1; p >= 0; p-- {
		free = append(free, p)
	}
	for len(free) > 0 {
		p := free[len(free)-1]
		free = free[:len(free)-1]
		for next[p] < len(lists[p]) {
			r := lists[p][next[p]]
			next[p]++
			rival := holding[r]
			if rival != none && receiverPos[r][rival] < receiverPos[r][p] {
				continue // 거절당했다. 다음 사람에게 제안한다
			}
			holding[r], partner[p] = p, r
			if rival != none {
				partner[rival] = none
				free = append(free, rival)
			}
			break
		}
	}
	return partner
}
