package matchcore

// 매칭 규칙의 공정성과 한계를 확인한다.
// 구현이 아니라 성질을 검사하며, 정답은 helpers_test.go 의 전수 조사로 구한다.

import (
	"fmt"
	"slices"
	"testing"
)

// reports 는 목록에서 고를 수 있는 모든 거짓 보고(부분집합의 모든 순서)다.
func reports(list []ID) [][]ID {
	var out [][]ID
	var rec func(cur []ID, used []bool)
	rec = func(cur []ID, used []bool) {
		out = append(out, slices.Clone(cur))
		for i, x := range list {
			if !used[i] {
				used[i] = true
				rec(append(cur, x), used)
				used[i] = false
			}
		}
	}
	rec(nil, make([]bool, len(list)))
	return out
}

func partnerIn(pairs []Pair, x ID) ID {
	for _, p := range pairs {
		if p.M == x {
			return p.W
		}
		if p.W == x {
			return p.M
		}
	}
	return ""
}

// betterFor 는 x 의 진짜 목록 기준으로 a 가 b 보다 좋은 상대인지 본다.
// 짝이 없는 것은 목록의 누구보다 나쁘다.
func betterFor(truth []ID, a, b ID) bool {
	ra, rb := rankIn(truth, a), rankIn(truth, b)
	if ra == 0 {
		return false
	}
	return rb == 0 || ra < rb
}

// manipulation 은 who 가운데 순위를 속여 더 좋은 상대를 얻는 사람이 있으면
// 그 사람과 거짓 보고를 돌려준다.
func manipulation(mk Market, rule Rule, who []ID) (ID, []ID, bool) {
	honest, _ := StableMatch(mk, rule, 1)
	for _, x := range who {
		truth := mk.Rankings[x]
		for _, lie := range reports(truth) {
			alt := cloneMarket(mk)
			alt.Rankings[x] = lie
			got, _ := StableMatch(alt, rule, 1)
			if betterFor(truth, partnerIn(got.Pairs, x), partnerIn(honest.Pairs, x)) {
				return x, lie, true
			}
		}
	}
	return "", nil, false
}

// Roth (1982) 정리 5: 제안하는 쪽에게는 진짜 순위를 내는 것이 우월전략이다.
// 원문은 모든 상대를 순위에 넣는 경우를 다룬다. 우리는 후보 8명을 모두
// 넣을 수 있으므로 목록 길이 제한(Haeringer & Klijn 2009)은 걸리지 않는다.
// 순위에서 사람을 뺄 수 있는 경우에도 성립하는지 작은 시장에서 전수 조사한다.
func TestFairness_제안하는쪽은순위를속여도이득이없다(t *testing.T) {
	rng := newRNG(1982)
	for trial := 0; trial < 600; trial++ {
		n := 2 + rng.IntN(3)
		mk := randomMarket(rng, n, n, n, 0.9)
		if x, lie, ok := manipulation(mk, MenPropose, mk.Men); ok {
			t.Fatalf("MenPropose 에서 %s 가 %v 로 속여 이득을 봤습니다\nmarket: %+v", x, lie, mk)
		}
		if x, lie, ok := manipulation(mk, WomenPropose, mk.Women); ok {
			t.Fatalf("WomenPropose 에서 %s 가 %v 로 속여 이득을 봤습니다\nmarket: %+v", x, lie, mk)
		}
	}
}

// Roth (1982) 정리 3: 모든 사람에게 진실 보고가 우월전략인 안정 매칭 규칙은 없다.
// 제안받는 쪽과 Egalitarian 에서 실제로 조작이 통하는 예를 남겨 둔다.
func TestFairness_제안받는쪽과평등안정은조작이가능하다(t *testing.T) {
	// MenPropose 에서 w1 이 m3 을 순위에서 빼면 2순위 m3 대신 1순위 m2 를 얻는다.
	receiver := Market{
		Men:   ids("m1", "m2", "m3"),
		Women: ids("w1", "w2", "w3"),
		Rankings: map[ID][]ID{
			"m1": ids("w1", "w2", "w3"),
			"m2": ids("w3", "w1", "w2"),
			"m3": ids("w1", "w2", "w3"),
			"w1": ids("m2", "m3", "m1"),
			"w2": ids("m2", "m1"),
			"w3": ids("m1", "m3", "m2"),
		},
	}
	x, lie, ok := manipulation(receiver, MenPropose, receiver.Women)
	if !ok || x != "w1" || !slices.Equal(lie, ids("m2")) {
		t.Errorf("w1 이 [m2] 로 속여 이득을 보는 예여야 합니다: %s %v %v", x, lie, ok)
	}

	// Egalitarian 에서 m1 이 w1 을 순위에서 빼면 2순위 w1 대신 1순위 w2 를 얻는다.
	egal := Market{
		Men:   ids("m1", "m2", "m3"),
		Women: ids("w1", "w2", "w3"),
		Rankings: map[ID][]ID{
			"m1": ids("w2", "w1"),
			"m2": ids("w1", "w2", "w3"),
			"m3": ids("w3", "w2", "w1"),
			"w1": ids("m1", "m2", "m3"),
			"w2": ids("m2", "m3", "m1"),
			"w3": ids("m2", "m1", "m3"),
		},
	}
	x, lie, ok = manipulation(egal, Egalitarian, egal.Men)
	if !ok || x != "m1" || !slices.Equal(lie, ids("w2")) {
		t.Errorf("m1 이 [w2] 로 속여 이득을 보는 예여야 합니다: %s %v %v", x, lie, ok)
	}
}

// 남성 최적 안정 매칭은 모든 여성에게 안정 매칭 가운데 가장 나쁘다(반대도 같다).
// 제안 규칙을 고르면 한쪽 성별 전체가 가장 불리한 결과를 받는다는 뜻이다.
func TestFairness_한쪽에최적이면다른쪽에최악이다(t *testing.T) {
	rng := newRNG(1976)
	for trial := 0; trial < 400; trial++ {
		mk := smallMarket(rng, trial)
		men := mustMatch(t, mk, MenPropose, 0)
		women := mustMatch(t, mk, WomenPropose, 0)
		for _, s := range allStableMatchings(mk) {
			for _, w := range mk.Women {
				if partnerRank(mk, men.Pairs, w) < partnerRank(mk, s, w) {
					t.Fatalf("trial %d: MenPropose 가 %s 에게 최악이 아닙니다", trial, w)
				}
			}
			for _, m := range mk.Men {
				if partnerRank(mk, women.Pairs, m) < partnerRank(mk, s, m) {
					t.Fatalf("trial %d: WomenPropose 가 %s 에게 최악이 아닙니다", trial, m)
				}
			}
		}
	}
}

// Egalitarian 은 남녀 순위 합의 '합'을 줄이지 '차이'를 줄이지 않는다.
// 이 시장에서 Egalitarian 은 남 7, 여 3 이고, 남 5, 여 7 인 안정 매칭이 따로 있다.
func TestFairness_평등안정은성별차이를줄이지는않는다(t *testing.T) {
	mk := Market{
		Men:   ids("m1", "m2", "m3"),
		Women: ids("w1", "w2", "w3"),
		Rankings: map[ID][]ID{
			"m1": ids("w3", "w1", "w2"),
			"m2": ids("w3", "w1", "w2"),
			"m3": ids("w3", "w2", "w1"),
			"w1": ids("m3", "m2", "m1"),
			"w2": ids("m1", "m2", "m3"),
			"w3": ids("m2", "m3", "m1"),
		},
	}
	got := mustMatch(t, mk, Egalitarian, 1)
	if m, w := RankSum(mk, got.Pairs); m != 7 || w != 3 {
		t.Errorf("Egalitarian RankSum = (%d, %d), want (7, 3)", m, w)
	}
	other := []Pair{pr("m1", "w1"), pr("m2", "w3"), pr("m3", "w2")}
	if bp := BlockingPairs(mk, other); len(bp) != 0 {
		t.Fatalf("비교용 매칭이 안정적이지 않습니다: %v", bp)
	}
	if m, w := RankSum(mk, other); m != 5 || w != 7 {
		t.Errorf("비교용 RankSum = (%d, %d), want (5, 7)", m, w)
	}
}

// 안정 매칭은 맺어지는 쌍의 수를 최대로 하지 않는다.
// m1 과 w1 이 서로 1순위라서 둘을 떼어 놓으면 blocking pair 가 된다.
// 둘을 묶으면 m2 와 w2 는 짝이 없다. 쌍 수만 보면 (m1,w2) (m2,w1) 로 2쌍이 가능하다.
func TestFairness_안정성은쌍의수보다우선한다(t *testing.T) {
	mk := Market{
		Men:   ids("m1", "m2"),
		Women: ids("w1", "w2"),
		Rankings: map[ID][]ID{
			"m1": ids("w1", "w2"),
			"m2": ids("w1"),
			"w1": ids("m1", "m2"),
			"w2": ids("m1"),
		},
	}
	for _, rule := range allRules {
		wantPairs(t, mustMatch(t, mk, rule, 1).Pairs, []Pair{pr("m1", "w1")})
	}
	if bp := BlockingPairs(mk, []Pair{pr("m1", "w2"), pr("m2", "w1")}); len(bp) == 0 {
		t.Error("2쌍 매칭에는 (m1, w1) blocking pair 가 있어야 합니다")
	}
}

// 상호 호감 쌍을 먼저 확정하고 나머지를 후보 순위로 매칭한 결과는, 각자의
// 목록을 "상호 호감 상대 → 후보 순위" 순으로 이어 붙인 시장에서도 안정적이다.
// 이어 붙인 순서가 곧 가정이다: 서로 호감을 적은 상대를 후보 누구보다 원한다.
func TestFairness_상호호감선확정은이어붙인시장에서도안정적이다(t *testing.T) {
	rng := newRNG(2026)
	losers := 0
	for trial := 0; trial < 1000; trial++ {
		n := 3 + rng.IntN(5)
		var men, women []ID
		for i := 0; i < n; i++ {
			men = append(men, ID(fmt.Sprintf("m%d", i)))
			women = append(women, ID(fmt.Sprintf("w%d", i)))
		}
		var ps []Participant
		for _, m := range men {
			ps = append(ps, Participant{ID: m, Gender: Male, Crushes: shuffled(rng, women)[:rng.IntN(MaxCrushes)]})
		}
		for _, w := range women {
			ps = append(ps, Participant{ID: w, Gender: Female, Crushes: shuffled(rng, men)[:rng.IntN(MaxCrushes)]})
		}

		crushMk, err := CrushMarket(ps)
		if err != nil {
			t.Fatal(err)
		}
		crush := mustMatch(t, crushMk, Egalitarian, uint64(trial))
		settled := map[ID]bool{}
		for _, p := range crush.Pairs {
			settled[p.M], settled[p.W] = true, true
		}
		if len(crushMk.Men)+len(crushMk.Women) > 2*len(crush.Pairs) {
			losers++ // 상호 호감이 있었지만 선확정되지 못한 사람이 있다
		}

		var eligible []Pair
		for _, m := range men {
			for _, w := range women {
				if !settled[m] && !settled[w] && rng.Float64() < 0.7 {
					eligible = append(eligible, Pair{M: m, W: w})
				}
			}
		}
		assigned, err := AssignCandidates(eligible, 3, uint64(trial))
		if err != nil {
			t.Fatal(err)
		}
		// 맵 순서는 실행마다 달라서 ID 순으로 돌아야 난수 소비 순서가 고정된다.
		rankings := map[ID][]ID{}
		candidates := CandidatesOf(assigned)
		for _, id := range sortedIDs(keysOf(candidates)) {
			list := candidates[id]
			var picked []ID
			for _, c := range list {
				if rng.Float64() < 0.85 {
					picked = append(picked, c)
				}
			}
			rankings[id] = shuffled(rng, picked)
		}
		candMk, err := NewMarket(assigned, rankings)
		if err != nil {
			t.Fatal(err)
		}
		cand := mustMatch(t, candMk, Egalitarian, uint64(trial))

		joined := Market{Men: men, Women: women, Rankings: map[ID][]ID{}}
		for _, id := range slices.Concat(men, women) {
			list := slices.Concat(crushMk.Rankings[id], candMk.Rankings[id])
			for i, x := range list {
				if slices.Contains(list[:i], x) {
					t.Fatalf("trial %d: %s 의 목록에 %s 가 두 번 나옵니다", trial, id, x)
				}
			}
			joined.Rankings[id] = list
		}
		all := slices.Concat(crush.Pairs, cand.Pairs)
		if bp := oracleBlocking(joined, all); len(bp) > 0 {
			t.Fatalf("trial %d: 이어 붙인 시장에서 blocking pair %v", trial, bp)
		}
	}
	if losers < 50 {
		t.Errorf("테스트 도구 오류: 상호 호감 경쟁에서 밀린 사람이 있는 시장이 %d개뿐입니다", losers)
	}
}

// 재매칭 결과는 재매칭 시장(남은 사람, 깨진 쌍 제외) 안에서는 안정적이다.
// 하지만 이미 수락한 사람까지 넣고 처음 순위로 보면 blocking pair 가 생길 수 있다.
func TestFairness_재매칭은남은사람사이에서만안정적이다(t *testing.T) {
	mk := Market{
		Men:   ids("m1", "m2", "m3"),
		Women: ids("w1", "w2", "w3"),
		Rankings: map[ID][]ID{
			"m1": ids("w2", "w1", "w3"),
			"m2": ids("w2", "w3", "w1"),
			"m3": ids("w1", "w3", "w2"),
			"w1": ids("m2", "m1", "m3"),
			"w2": ids("m3", "m1", "m2"),
			"w3": ids("m2", "m3", "m1"),
		},
	}
	first := mustMatch(t, mk, Egalitarian, 1)
	wantPairs(t, first.Pairs, []Pair{pr("m1", "w2"), pr("m2", "w3"), pr("m3", "w1")})

	// w2 가 m1 을 거절하고 나머지 두 쌍은 수락했다.
	outcomes := []Outcome{
		{Pair: pr("m1", "w2"), M: Accepted, W: Declined},
		{Pair: pr("m2", "w3"), M: Accepted, W: Accepted},
		{Pair: pr("m3", "w1"), M: Accepted, W: Accepted},
	}
	rematch, err := RematchMarket(mk, outcomes)
	if err != nil {
		t.Fatal(err)
	}
	second := mustMatch(t, rematch, Egalitarian, 1)
	if len(second.Pairs) != 0 {
		t.Fatalf("m1 과 w2 만 남고 서로 다시 맺지 않으므로 재매칭 쌍은 없어야 합니다: %v", second.Pairs)
	}

	// 처음 순위에서 거절된 쌍만 뺀 기준으로 전체 결과를 본다.
	revealed := cloneMarket(mk)
	revealed.Rankings["m1"] = ids("w1", "w3")
	revealed.Rankings["w2"] = ids("m3", "m2")
	final := []Pair{pr("m2", "w3"), pr("m3", "w1")}
	// (m1, w1): w1 은 수락한 m3(3순위)보다 m1(2순위)을 원하고, m1 은 짝이 없다.
	// (m2, w2): m2 는 수락한 w3(2순위)보다 w2(1순위)를 원하고, w2 는 짝이 없다.
	// 두 사람 모두 w2 가 거절하기 전에 이미 수락했기 때문에 생긴 것이다.
	wantPairs(t, BlockingPairs(revealed, final), []Pair{pr("m1", "w1"), pr("m2", "w2")})
}

// 재매칭을 이어서 돌려도, 아직 시장에 남은 사람끼리는 blocking pair 가 없다.
func TestFairness_재매칭후남은사람끼리는blocking이없다(t *testing.T) {
	rng := newRNG(48)
	for trial := 0; trial < 300; trial++ {
		mk := randomMarket(rng, 3+rng.IntN(5), 3+rng.IntN(5), 4, 0.9)
		first := mustMatch(t, mk, Egalitarian, uint64(trial))
		var outcomes []Outcome
		confirmed := map[ID]bool{}
		for _, p := range first.Pairs {
			o := Outcome{Pair: p, M: Accepted, W: Accepted}
			switch rng.IntN(4) {
			case 0:
				o.W = Declined
			case 1:
				o.M = Declined
			default:
				confirmed[p.M], confirmed[p.W] = true, true
			}
			outcomes = append(outcomes, o)
		}
		rematch, err := RematchMarket(mk, outcomes)
		if err != nil {
			t.Fatal(err)
		}
		second := mustMatch(t, rematch, Egalitarian, uint64(trial))

		revealed := cloneMarket(mk)
		var final []Pair
		for _, o := range outcomes {
			if confirmed[o.Pair.M] {
				final = append(final, o.Pair)
				continue
			}
			m, w := o.Pair.M, o.Pair.W
			revealed.Rankings[m] = slices.DeleteFunc(slices.Clone(revealed.Rankings[m]), func(x ID) bool { return x == w })
			revealed.Rankings[w] = slices.DeleteFunc(slices.Clone(revealed.Rankings[w]), func(x ID) bool { return x == m })
		}
		final = append(final, second.Pairs...)
		for _, b := range oracleBlocking(revealed, final) {
			if !confirmed[b.M] && !confirmed[b.W] {
				t.Fatalf("trial %d: 수락하지 않은 사람끼리 blocking pair %v", trial, b)
			}
		}
	}
}
