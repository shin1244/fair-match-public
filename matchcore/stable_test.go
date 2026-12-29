package matchcore

import (
	"errors"
	"fmt"
	"math/rand/v2"
	"slices"
	"testing"
)

var allRules = []Rule{MenPropose, WomenPropose, Egalitarian}

// galeShapleyExample1 은 Gale & Shapley (1962) 의 Example 1 이다.
// 안정 매칭이 세 개다: 남성이 모두 1순위를 얻는 것, 여성이 모두 1순위를 얻는 것,
// 모두가 2순위를 얻는 것. 세 매칭 모두 순위 합이 12로 같다.
func galeShapleyExample1() Market {
	return Market{
		Men:   ids("m1", "m2", "m3"),
		Women: ids("w1", "w2", "w3"),
		Rankings: map[ID][]ID{
			"m1": ids("w1", "w2", "w3"),
			"m2": ids("w2", "w3", "w1"),
			"m3": ids("w3", "w1", "w2"),
			"w1": ids("m2", "m3", "m1"),
			"w2": ids("m3", "m1", "m2"),
			"w3": ids("m1", "m2", "m3"),
		},
	}
}

var (
	ex1MenOptimal   = []Pair{pr("m1", "w1"), pr("m2", "w2"), pr("m3", "w3")}
	ex1WomenOptimal = []Pair{pr("m1", "w3"), pr("m2", "w1"), pr("m3", "w2")}
	ex1Middle       = []Pair{pr("m1", "w2"), pr("m2", "w3"), pr("m3", "w1")}
)

// fourByFour 는 안정 매칭이 세 개이고, 순위 합이 가장 작은 것이 남성 최적도
// 여성 최적도 아닌 시장이다.
//
//	남성 최적: (m1,w4) (m2,w1) (m3,w3) (m4,w2)  남 5 + 여 10 = 15
//	여성 최적: (m1,w3) (m2,w1) (m3,w2) (m4,w4)  남 10 + 여 5 = 15
//	평등 안정: (m1,w2) (m2,w1) (m3,w3) (m4,w4)  남 7 + 여 7 = 14
func fourByFour() Market {
	return Market{
		Men:   ids("m1", "m2", "m3", "m4"),
		Women: ids("w1", "w2", "w3", "w4"),
		Rankings: map[ID][]ID{
			"m1": ids("w4", "w2", "w1", "w3"),
			"m2": ids("w1", "w4", "w3", "w2"),
			"m3": ids("w3", "w2", "w1", "w4"),
			"m4": ids("w1", "w2", "w4", "w3"),
			"w1": ids("m2", "m3", "m4", "m1"),
			"w2": ids("m3", "m1", "m2", "m4"),
			"w3": ids("m2", "m1", "m3", "m4"),
			"w4": ids("m4", "m1", "m2", "m3"),
		},
	}
}

var (
	ex2MenOptimal   = []Pair{pr("m1", "w4"), pr("m2", "w1"), pr("m3", "w3"), pr("m4", "w2")}
	ex2WomenOptimal = []Pair{pr("m1", "w3"), pr("m2", "w1"), pr("m3", "w2"), pr("m4", "w4")}
	ex2Egalitarian  = []Pair{pr("m1", "w2"), pr("m2", "w1"), pr("m3", "w3"), pr("m4", "w4")}
)

func mustMatch(t *testing.T, mk Market, rule Rule, seed uint64) Matching {
	t.Helper()
	got, err := StableMatch(mk, rule, seed)
	if err != nil {
		t.Fatalf("StableMatch(rule=%d, seed=%d): %v", rule, seed, err)
	}
	checkStable(t, mk, got)
	return got
}

func TestStableMatch_GaleShapley예제1(t *testing.T) {
	mk := galeShapleyExample1()
	wantPairs(t, mustMatch(t, mk, MenPropose, 0).Pairs, ex1MenOptimal)
	wantPairs(t, mustMatch(t, mk, WomenPropose, 0).Pairs, ex1WomenOptimal)
	if n := len(allStableMatchings(mk)); n != 3 {
		t.Fatalf("테스트 도구 오류: 안정 매칭이 %d개로 나왔습니다. 3개여야 합니다", n)
	}
}

func TestStableMatch_평등안정은양쪽제안결과와다를수있다(t *testing.T) {
	mk := fourByFour()
	wantPairs(t, mustMatch(t, mk, MenPropose, 0).Pairs, ex2MenOptimal)
	wantPairs(t, mustMatch(t, mk, WomenPropose, 0).Pairs, ex2WomenOptimal)
	for seed := uint64(0); seed < 10; seed++ {
		wantPairs(t, mustMatch(t, mk, Egalitarian, seed).Pairs, ex2Egalitarian)
	}
}

func TestStableMatch_순위합이같으면쌍마다큰순위의합을최소화한다(t *testing.T) {
	// 1·3순위 세 쌍과 2·2순위 세 쌍은 모두 합이 12다.
	// 쌍별 큰 순위의 합은 각각 9와 6이므로 시드와 무관하게 후자가 이긴다.
	mk := galeShapleyExample1()
	for seed := uint64(0); seed < 64; seed++ {
		wantPairs(t, mustMatch(t, mk, Egalitarian, seed).Pairs, ex1Middle)
	}
}

// 두 안정 매칭 모두 1·2순위 두 쌍이다.
func tiedMarket() Market {
	return Market{
		Men: ids("m1", "m2"), Women: ids("w1", "w2"),
		Rankings: map[ID][]ID{
			"m1": ids("w1", "w2"), "m2": ids("w2", "w1"),
			"w1": ids("m2", "m1"), "w2": ids("m1", "m2"),
		},
	}
}

func TestStableMatch_두기준이모두같으면독립적으로추첨한다(t *testing.T) {
	mk := copies(tiedMarket(), 2)
	seen := map[string]bool{}
	for seed := uint64(0); seed < 64; seed++ {
		got := mustMatch(t, mk, Egalitarian, seed).Pairs
		wantPairs(t, mustMatch(t, mk, Egalitarian, seed).Pairs, got)
		seen[fmt.Sprint(got)] = true
	}
	if len(seen) != 4 {
		t.Errorf("두 그룹에서 가능한 네 조합 중 %d개만 나왔습니다", len(seen))
	}
}

func sumWorseRanks(mk Market, pairs []Pair) int {
	sum := 0
	for _, p := range pairs {
		sum += max(rankIn(mk.Rankings[p.M], p.W), rankIn(mk.Rankings[p.W], p.M))
	}
	return sum
}

func TestStableMatch_서로순위에넣어야맺어진다(t *testing.T) {
	tests := []struct {
		name string
		mk   Market
		want []Pair
		left []ID
	}{
		{
			name: "한쪽만 순위에 넣음",
			mk: Market{Men: ids("m1"), Women: ids("w1"),
				Rankings: map[ID][]ID{"m1": ids("w1"), "w1": {}}},
			left: ids("m1", "w1"),
		},
		{
			name: "아무도 순위를 내지 않음",
			mk:   Market{Men: ids("m1", "m2"), Women: ids("w1")},
			left: ids("m1", "m2", "w1"),
		},
		{
			name: "나를 고르지 않은 1순위는 건너뛴다",
			mk: Market{Men: ids("m1", "m2"), Women: ids("w1", "w2"),
				Rankings: map[ID][]ID{
					"m1": ids("w1", "w2"), // w1 은 m1 을 고르지 않았다
					"m2": ids("w1"),
					"w1": ids("m2"),
					"w2": ids("m1"),
				}},
			want: []Pair{pr("m1", "w2"), pr("m2", "w1")},
			left: []ID{},
		},
		{
			name: "남성이 더 많음",
			mk: Market{Men: ids("m1", "m2", "m3"), Women: ids("w1", "w2"),
				Rankings: map[ID][]ID{
					"m1": ids("w1", "w2"),
					"m2": ids("w1", "w2"),
					"m3": ids("w1", "w2"),
					"w1": ids("m3", "m1", "m2"),
					"w2": ids("m1", "m3", "m2"),
				}},
			want: []Pair{pr("m1", "w2"), pr("m3", "w1")},
			left: ids("m2"),
		},
		{
			name: "빈 시장",
			mk:   Market{},
			left: []ID{},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			for _, rule := range allRules {
				got := mustMatch(t, tc.mk, rule, 1)
				wantPairs(t, got.Pairs, tc.want)
				if !slices.Equal(got.Unmatched, tc.left) && len(got.Unmatched)+len(tc.left) > 0 {
					t.Errorf("rule %d: Unmatched = %v, want %v", rule, got.Unmatched, tc.left)
				}
			}
		})
	}
}

// smallMarket 은 전수 조사가 가능한 크기의 시장을 만든다. 짝수 번째는 모두가
// 모두를 순위에 넣은 시장이라 안정 매칭이 여러 개인 경우가 자주 나오고,
// 홀수 번째는 후보가 적고 순위에서 빠진 사람이 있는 시장이다.
func smallMarket(rng *rand.Rand, trial int) Market {
	if trial%2 == 0 {
		n := 3 + rng.IntN(3)
		return randomMarket(rng, n, n, n, 1.0)
	}
	return randomMarket(rng, 1+rng.IntN(5), 1+rng.IntN(5), 1+rng.IntN(4), 0.85)
}

// 작은 시장을 전수 조사해서 구현의 결과를 정의와 직접 비교한다.
func TestStableMatch_전수조사와비교(t *testing.T) {
	rng := newRNG(1962)
	multi := 0
	for trial := 0; trial < 400; trial++ {
		mk := smallMarket(rng, trial)
		all := allStableMatchings(mk)
		if len(all) == 0 {
			t.Fatalf("trial %d: 테스트 도구 오류: 안정 매칭이 없습니다", trial)
		}
		if len(all) > 1 {
			multi++
		}
		fail := func(format string, args ...any) {
			t.Helper()
			t.Fatalf("trial %d: %s\nmarket: %+v", trial, fmt.Sprintf(format, args...), mk)
		}

		men := mustMatch(t, mk, MenPropose, uint64(trial))
		women := mustMatch(t, mk, WomenPropose, uint64(trial))
		egal := mustMatch(t, mk, Egalitarian, uint64(trial))

		minTotal, minWorse := -1, -1
		for _, s := range all {
			// 제안하는 쪽은 어떤 안정 매칭에서보다 나쁘지 않은 상대를 얻는다.
			for _, m := range mk.Men {
				if a, b := partnerRank(mk, men.Pairs, m), partnerRank(mk, s, m); a > b {
					fail("MenPropose 에서 %s 의 상대는 %d순위인데 안정 매칭 %v 에서는 %d순위입니다", m, a, s, b)
				}
			}
			for _, w := range mk.Women {
				if a, b := partnerRank(mk, women.Pairs, w), partnerRank(mk, s, w); a > b {
					fail("WomenPropose 에서 %s 의 상대는 %d순위인데 안정 매칭 %v 에서는 %d순위입니다", w, a, s, b)
				}
			}
			c, w := totalRank(mk, s), sumWorseRanks(mk, s)
			if minTotal < 0 || c < minTotal || (c == minTotal && w < minWorse) {
				minTotal, minWorse = c, w
			}
		}
		if w := sumWorseRanks(mk, egal.Pairs); w != minWorse {
			fail("최소 순위 합에서 쌍별 큰 순위의 합은 %d, 기대값 %d", w, minWorse)
		}
		if c := totalRank(mk, egal.Pairs); c != minTotal {
			fail("Egalitarian 의 순위 합은 %d 인데 최소는 %d 입니다. 결과: %v", c, minTotal, egal.Pairs)
		}
	}
	if multi < 50 {
		t.Errorf("테스트 도구 오류: 안정 매칭이 둘 이상인 시장이 %d개뿐이라 검증이 약합니다", multi)
	}
}

// 이 테스트는 구현이 아니라 이론을 검사한다. "짝이 없는 사람은 모든 안정
// 매칭에서 같다"는 성질은 순위에서 상대를 뺄 수 있는 경우에 대해 원문을
// 확인하지 못했다. RankSum 이 짝 없는 사람을 세지 않아도 되는 근거이므로
// 작은 시장 2,000개를 전수 조사해 직접 확인한다.
func TestTheory_짝이없는사람은모든안정매칭에서같다(t *testing.T) {
	rng := newRNG(1970)
	multi := 0
	for trial := 0; trial < 2000; trial++ {
		// 순위에서 빠진 사람이 있으면서 안정 매칭이 여러 개인 시장이 필요하다.
		mk := randomMarket(rng, 3+rng.IntN(3), 3+rng.IntN(3), 5, 0.85)
		all := allStableMatchings(mk)
		if len(all) > 1 {
			multi++
		}
		matched := func(s []Pair) []ID {
			var out []ID
			for _, p := range s {
				out = append(out, p.M, p.W)
			}
			slices.Sort(out)
			return out
		}
		first := matched(all[0])
		for _, s := range all[1:] {
			if !slices.Equal(first, matched(s)) {
				t.Fatalf("반례: 매칭되는 사람이 다른 두 안정 매칭 %v, %v\nmarket: %+v", all[0], s, mk)
			}
		}
	}
	if multi < 100 {
		t.Errorf("테스트 도구 오류: 안정 매칭이 둘 이상인 시장이 %d개뿐이라 검증이 약합니다", multi)
	}
}

func TestStableMatch_시즌규모(t *testing.T) {
	// 한쪽 150명, 후보 8명, 모두가 후보 전원을 순위에 넣은 경우.
	rng := newRNG(5)
	mk := randomMarket(rng, 150, 150, DefaultCandidates, 1.0)

	men := mustMatch(t, mk, MenPropose, 1)
	women := mustMatch(t, mk, WomenPropose, 1)
	egal := mustMatch(t, mk, Egalitarian, 1)

	if !slices.Equal(men.Unmatched, women.Unmatched) || !slices.Equal(men.Unmatched, egal.Unmatched) {
		t.Error("규칙에 따라 짝이 없는 사람이 달라졌습니다. 모든 안정 매칭에서 같아야 합니다")
	}
	mm, mw := RankSum(mk, men.Pairs)
	wm, ww := RankSum(mk, women.Pairs)
	em, ew := RankSum(mk, egal.Pairs)
	if mm > em || mm > wm {
		t.Errorf("남성 순위 합은 MenPropose 에서 가장 작아야 합니다: %d (Egalitarian %d, WomenPropose %d)", mm, em, wm)
	}
	if ww > ew || ww > mw {
		t.Errorf("여성 순위 합은 WomenPropose 에서 가장 작아야 합니다: %d (Egalitarian %d, MenPropose %d)", ww, ew, mw)
	}
	if em+ew > mm+mw || em+ew > wm+ww {
		t.Errorf("Egalitarian 의 순위 합 %d 가 MenPropose %d 나 WomenPropose %d 보다 큽니다", em+ew, mm+mw, wm+ww)
	}
}

func TestStableMatch_재현성(t *testing.T) {
	rng := newRNG(99)
	mk := randomMarket(rng, 40, 36, DefaultCandidates, 0.8)
	before := cloneMarket(mk)
	for _, rule := range allRules {
		first := mustMatch(t, mk, rule, 2026)
		for i := 0; i < 20; i++ {
			other := cloneMarket(mk)
			other.Men = shuffled(rng, other.Men)
			other.Women = shuffled(rng, other.Women)
			again := mustMatchUnordered(t, other, rule, 2026)
			if !slices.Equal(first.Pairs, again.Pairs) || !slices.Equal(first.Unmatched, again.Unmatched) {
				t.Fatalf("rule %d: 같은 시장과 같은 seed 인데 결과가 다릅니다 (%d번째 실행)", rule, i)
			}
		}
	}
	if !sameMarket(mk, before) {
		t.Error("StableMatch 가 입력 Market 을 바꿨습니다")
	}
}

func mustMatchUnordered(t *testing.T, mk Market, rule Rule, seed uint64) Matching {
	t.Helper()
	got, err := StableMatch(mk, rule, seed)
	if err != nil {
		t.Fatal(err)
	}
	return got
}

func TestStableMatch_제안규칙은seed와무관하다(t *testing.T) {
	mk := galeShapleyExample1()
	for seed := uint64(0); seed < 20; seed++ {
		wantPairs(t, mustMatch(t, mk, MenPropose, seed).Pairs, ex1MenOptimal)
		wantPairs(t, mustMatch(t, mk, WomenPropose, seed).Pairs, ex1WomenOptimal)
	}
}

func TestStableMatch_오류(t *testing.T) {
	ok := galeShapleyExample1()
	if _, err := StableMatch(ok, Rule(0), 1); !errors.Is(err, ErrInvalidRule) {
		t.Errorf("err = %v, want ErrInvalidRule", err)
	}
	tests := []struct {
		name string
		mk   Market
	}{
		{"양쪽에 모두 나온 ID", Market{Men: ids("a"), Women: ids("a")}},
		{"같은 쪽에 두 번 나온 ID", Market{Men: ids("m1", "m1"), Women: ids("w1")}},
		{"시장에 없는 사람을 순위에 넣음", Market{Men: ids("m1"), Women: ids("w1"),
			Rankings: map[ID][]ID{"m1": ids("w9")}}},
		{"같은 성별을 순위에 넣음", Market{Men: ids("m1", "m2"), Women: ids("w1"),
			Rankings: map[ID][]ID{"m1": ids("m2")}}},
		{"시장에 없는 사람이 낸 순위", Market{Men: ids("m1"), Women: ids("w1"),
			Rankings: map[ID][]ID{"m9": ids("w1")}}},
		{"순위에 같은 사람이 두 번", Market{Men: ids("m1"), Women: ids("w1"),
			Rankings: map[ID][]ID{"m1": ids("w1", "w1")}}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			for _, rule := range allRules {
				if _, err := StableMatch(tc.mk, rule, 1); !errors.Is(err, ErrInvalidMarket) {
					t.Errorf("rule %d: err = %v, want ErrInvalidMarket", rule, err)
				}
			}
		})
	}
}

func TestBlockingPairs(t *testing.T) {
	mk := fourByFour()
	for _, stable := range [][]Pair{ex2MenOptimal, ex2WomenOptimal, ex2Egalitarian} {
		if bp := BlockingPairs(mk, stable); len(bp) != 0 {
			t.Errorf("안정 매칭 %v 에 blocking pair %v 가 나왔습니다", stable, bp)
		}
	}
	// 번호가 같은 사람끼리 묶으면 네 쌍이 지금 짝보다 서로를 더 원한다.
	//   (m1, w2): m1 은 w2(2순위) > w1(3순위), w2 는 m1(2순위) > m2(3순위)
	//   (m2, w1): m2 는 w1(1순위) > w2(4순위), w1 은 m2(1순위) > m1(4순위)
	//   (m2, w3): m2 는 w3(3순위) > w2(4순위), w3 은 m2(1순위) > m3(3순위)
	//   (m4, w1): m4 는 w1(1순위) > w4(3순위), w1 은 m4(3순위) > m1(4순위)
	// (m1, w4) 는 아니다. m1 은 w4 를 더 원하지만 w4 의 지금 짝 m4 가 1순위다.
	byNumber := []Pair{pr("m1", "w1"), pr("m2", "w2"), pr("m3", "w3"), pr("m4", "w4")}
	wantPairs(t, BlockingPairs(mk, byNumber),
		[]Pair{pr("m1", "w2"), pr("m2", "w1"), pr("m2", "w3"), pr("m4", "w1")})
}

func TestBlockingPairs_짝이없는두사람이서로를골랐으면blocking이다(t *testing.T) {
	mk := Market{Men: ids("m1", "m2"), Women: ids("w1", "w2"),
		Rankings: map[ID][]ID{
			"m1": ids("w1"), "w1": ids("m1"),
			"m2": ids("w2"), // w2 는 m2 를 고르지 않았다
		}}
	wantPairs(t, BlockingPairs(mk, nil), []Pair{pr("m1", "w1")})
}

func TestBlockingPairs_무작위매칭에서정의와일치한다(t *testing.T) {
	rng := newRNG(5)
	for trial := 0; trial < 300; trial++ {
		mk := randomMarket(rng, 2+rng.IntN(6), 2+rng.IntN(6), 4, 0.8)
		// 서로 고른 쌍 가운데 아무렇게나 골라 매칭을 만든다. 대부분 불안정하다.
		used := map[ID]bool{}
		var pairs []Pair
		for _, m := range mk.Men {
			for _, w := range mk.Rankings[m] {
				if mutual(mk, m, w) && !used[w] && rng.IntN(2) == 0 {
					used[w] = true
					pairs = append(pairs, Pair{m, w})
					break
				}
			}
		}
		wantPairs(t, BlockingPairs(mk, pairs), oracleBlocking(mk, pairs))
	}
}

func TestRankSum(t *testing.T) {
	mk := fourByFour()
	tests := []struct {
		pairs      []Pair
		men, women int
	}{
		{ex2MenOptimal, 5, 10},
		{ex2WomenOptimal, 10, 5},
		{ex2Egalitarian, 7, 7},
		{nil, 0, 0},
	}
	for _, tc := range tests {
		if m, w := RankSum(mk, tc.pairs); m != tc.men || w != tc.women {
			t.Errorf("RankSum(%v) = (%d, %d), want (%d, %d)", tc.pairs, m, w, tc.men, tc.women)
		}
	}
}

func TestRankSum_제출한목록의위치로센다(t *testing.T) {
	mk := Market{Men: ids("m1", "m2"), Women: ids("w1", "w2"),
		Rankings: map[ID][]ID{
			"m1": ids("w1", "w2"), // w1 은 m1 을 고르지 않았지만 w2 는 여전히 2순위다
			"m2": ids("w1"),
			"w1": ids("m2"),
			"w2": ids("m1"),
		}}
	m, w := RankSum(mk, []Pair{pr("m1", "w2"), pr("m2", "w1")})
	if m != 3 || w != 2 {
		t.Errorf("RankSum = (%d, %d), want (3, 2)", m, w)
	}
}
