package matchcore

// 이 파일은 테스트 전용 도구다. 패키지 구현과 독립적으로 정답을 확인하려고
// 일부러 느리고 단순한 전수 조사로 만들었다. 구현에 가져다 쓰지 않는다.

import (
	"fmt"
	"math/rand/v2"
	"slices"
	"testing"
)

func pr(m, w string) Pair { return Pair{M: ID(m), W: ID(w)} }

func ids(ss ...string) []ID {
	out := make([]ID, len(ss))
	for i, s := range ss {
		out[i] = ID(s)
	}
	return out
}

func newRNG(seed uint64) *rand.Rand { return rand.New(rand.NewPCG(seed, 1)) }

func comparePairs(a, b Pair) int {
	if a.M != b.M {
		if a.M < b.M {
			return -1
		}
		return 1
	}
	if a.W != b.W {
		if a.W < b.W {
			return -1
		}
		return 1
	}
	return 0
}

func sortedPairs(ps []Pair) []Pair {
	out := slices.Clone(ps)
	slices.SortFunc(out, comparePairs)
	return out
}

// samePairs 는 순서와 무관하게 같은 쌍 집합인지 본다.
func samePairs(a, b []Pair) bool {
	return slices.Equal(sortedPairs(a), sortedPairs(b))
}

// wantPairs 는 정렬 상태까지 포함해 결과를 비교한다.
func wantPairs(t *testing.T, got, want []Pair) {
	t.Helper()
	if !slices.IsSortedFunc(got, comparePairs) {
		t.Errorf("결과가 M, W 오름차순이 아닙니다: %v", got)
	}
	if !samePairs(got, want) {
		t.Errorf("쌍이 다릅니다\n got: %v\nwant: %v", got, sortedPairs(want))
	}
}

func cloneMarket(mk Market) Market {
	out := Market{Men: slices.Clone(mk.Men), Women: slices.Clone(mk.Women)}
	if mk.Rankings != nil {
		out.Rankings = make(map[ID][]ID, len(mk.Rankings))
		for id, l := range mk.Rankings {
			out.Rankings[id] = slices.Clone(l)
		}
	}
	return out
}

func sameMarket(a, b Market) bool {
	if !slices.Equal(a.Men, b.Men) || !slices.Equal(a.Women, b.Women) {
		return false
	}
	seen := map[ID]bool{}
	for id := range a.Rankings {
		seen[id] = true
	}
	for id := range b.Rankings {
		seen[id] = true
	}
	for id := range seen {
		if !slices.Equal(a.Rankings[id], b.Rankings[id]) {
			return false
		}
	}
	return true
}

// rankIn 은 list 에서 x 의 순위(1부터)다. 없으면 0.
func rankIn(list []ID, x ID) int {
	return slices.Index(list, x) + 1
}

func mutual(mk Market, m, w ID) bool {
	return rankIn(mk.Rankings[m], w) > 0 && rankIn(mk.Rankings[w], m) > 0
}

// oracleBlocking 은 정의를 그대로 옮긴 blocking pair 검사다.
func oracleBlocking(mk Market, pairs []Pair) []Pair {
	partner := map[ID]ID{}
	for _, p := range pairs {
		partner[p.M], partner[p.W] = p.W, p.M
	}
	prefers := func(x, cand ID) bool {
		cur, ok := partner[x]
		return !ok || rankIn(mk.Rankings[x], cand) < rankIn(mk.Rankings[x], cur)
	}
	var out []Pair
	for _, m := range mk.Men {
		for _, w := range mk.Women {
			if !mutual(mk, m, w) || partner[m] == w {
				continue
			}
			if prefers(m, w) && prefers(w, m) {
				out = append(out, Pair{m, w})
			}
		}
	}
	return sortedPairs(out)
}

// checkStable 은 got 이 mk 의 올바른 안정 매칭인지 구현과 독립적으로 검사한다.
func checkStable(t *testing.T, mk Market, got Matching) {
	t.Helper()
	if !slices.IsSortedFunc(got.Pairs, comparePairs) {
		t.Errorf("Pairs 가 정렬돼 있지 않습니다: %v", got.Pairs)
	}
	if !slices.IsSorted(got.Unmatched) {
		t.Errorf("Unmatched 가 정렬돼 있지 않습니다: %v", got.Unmatched)
	}
	count := map[ID]int{}
	isMan, isWoman := map[ID]bool{}, map[ID]bool{}
	for _, m := range mk.Men {
		isMan[m] = true
	}
	for _, w := range mk.Women {
		isWoman[w] = true
	}
	for _, p := range got.Pairs {
		if !isMan[p.M] || !isWoman[p.W] {
			t.Errorf("쌍 %v 의 M 은 남성, W 는 여성이어야 합니다", p)
		}
		if !mutual(mk, p.M, p.W) {
			t.Errorf("쌍 %v 는 서로의 순위에 들어 있지 않습니다", p)
		}
		count[p.M]++
		count[p.W]++
	}
	for _, id := range got.Unmatched {
		count[id]++
	}
	for _, id := range slices.Concat(mk.Men, mk.Women) {
		if count[id] != 1 {
			t.Errorf("%s 는 Pairs 와 Unmatched 를 합쳐 정확히 한 번 나와야 하는데 %d번 나왔습니다", id, count[id])
		}
	}
	if len(count) != len(mk.Men)+len(mk.Women) {
		t.Errorf("시장에 없는 사람이 결과에 들어 있습니다")
	}
	if bp := oracleBlocking(mk, got.Pairs); len(bp) > 0 {
		t.Errorf("blocking pair 가 있습니다: %v\n결과: %v", bp, got.Pairs)
	}
}

// allStableMatchings 는 모든 매칭을 만들어 보고 안정적인 것만 남긴다.
// 한쪽이 6명 이하인 작은 시장에서만 쓴다.
func allStableMatchings(mk Market) [][]Pair {
	var out [][]Pair
	used := map[ID]bool{}
	var cur []Pair
	var rec func(i int)
	rec = func(i int) {
		if i == len(mk.Men) {
			if len(oracleBlocking(mk, cur)) == 0 {
				out = append(out, sortedPairs(cur))
			}
			return
		}
		m := mk.Men[i]
		rec(i + 1) // m 을 비워 둔다
		for _, w := range mk.Rankings[m] {
			if used[w] || !mutual(mk, m, w) {
				continue
			}
			used[w] = true
			cur = append(cur, Pair{m, w})
			rec(i + 1)
			cur = cur[:len(cur)-1]
			used[w] = false
		}
	}
	rec(0)
	return out
}

func totalRank(mk Market, pairs []Pair) int {
	sum := 0
	for _, p := range pairs {
		sum += rankIn(mk.Rankings[p.M], p.W) + rankIn(mk.Rankings[p.W], p.M)
	}
	return sum
}

func partnerRank(mk Market, pairs []Pair, id ID) int {
	for _, p := range pairs {
		if p.M == id {
			return rankIn(mk.Rankings[id], p.W)
		}
		if p.W == id {
			return rankIn(mk.Rankings[id], p.M)
		}
	}
	return 0
}

// randomMarket 은 한 사람당 후보가 k 명 이하인 무작위 시장을 만든다.
// 각자 후보를 rankProb 확률로 순위에 넣고 순서를 섞는다.
func randomMarket(rng *rand.Rand, nm, nw, k int, rankProb float64) Market {
	mk := Market{Rankings: map[ID][]ID{}}
	for i := 0; i < nm; i++ {
		mk.Men = append(mk.Men, ID(fmt.Sprintf("m%03d", i)))
	}
	for i := 0; i < nw; i++ {
		mk.Women = append(mk.Women, ID(fmt.Sprintf("w%03d", i)))
	}
	cands := map[ID][]ID{}
	for _, m := range mk.Men {
		for _, wi := range rng.Perm(nw) {
			w := mk.Women[wi]
			if len(cands[m]) >= k {
				break
			}
			if len(cands[w]) < k {
				cands[m] = append(cands[m], w)
				cands[w] = append(cands[w], m)
			}
		}
	}
	for _, id := range slices.Concat(mk.Men, mk.Women) {
		var list []ID
		for _, c := range cands[id] {
			if rng.Float64() < rankProb {
				list = append(list, c)
			}
		}
		rng.Shuffle(len(list), func(i, j int) { list[i], list[j] = list[j], list[i] })
		mk.Rankings[id] = list
	}
	return mk
}

func shuffled[T any](rng *rand.Rand, xs []T) []T {
	out := slices.Clone(xs)
	rng.Shuffle(len(out), func(i, j int) { out[i], out[j] = out[j], out[i] })
	return out
}

func degrees(pairs []Pair) map[ID]int {
	d := map[ID]int{}
	for _, p := range pairs {
		d[p.M]++
		d[p.W]++
	}
	return d
}

// shortfall 은 AssignCandidates 의 목적함수다: (k - 후보 수)^2 의 합.
func shortfall(eligible, assigned []Pair, k int) int {
	d := degrees(assigned)
	people := map[ID]bool{}
	for _, p := range eligible {
		people[p.M], people[p.W] = true, true
	}
	sum := 0
	for id := range people {
		sum += (k - d[id]) * (k - d[id])
	}
	return sum
}

// bruteMinShortfall 은 eligible 의 모든 부분집합을 보고 최소 목적함수 값을 구한다.
// 쌍이 16개 이하일 때만 쓴다.
func bruteMinShortfall(eligible []Pair, k int) int {
	best := -1
	for mask := 0; mask < 1<<len(eligible); mask++ {
		var sub []Pair
		for i, p := range eligible {
			if mask&(1<<i) != 0 {
				sub = append(sub, p)
			}
		}
		ok := true
		for _, d := range degrees(sub) {
			if d > k {
				ok = false
			}
		}
		if !ok {
			continue
		}
		if s := shortfall(eligible, sub, k); best < 0 || s < best {
			best = s
		}
	}
	return best
}

func completePairs(nm, nw int) []Pair {
	var out []Pair
	for i := 0; i < nm; i++ {
		for j := 0; j < nw; j++ {
			out = append(out, pr(fmt.Sprintf("m%02d", i), fmt.Sprintf("w%02d", j)))
		}
	}
	return out
}

func keysOf(m map[ID][]ID) map[ID]bool {
	out := make(map[ID]bool, len(m))
	for id := range m {
		out[id] = true
	}
	return out
}
