package matchcore

import (
	"fmt"
	"testing"
)

// copies 는 mk 를 n 번 복제해 서로 독립인 블록으로 이어 붙인다.
// 블록마다 안정 매칭이 s 개면 전체는 s^n 개가 된다.
func copies(mk Market, n int) Market {
	out := Market{Rankings: map[ID][]ID{}}
	rename := func(id ID, block int) ID { return ID(fmt.Sprintf("b%03d-%s", block, id)) }
	for b := 0; b < n; b++ {
		for _, m := range mk.Men {
			out.Men = append(out.Men, rename(m, b))
		}
		for _, w := range mk.Women {
			out.Women = append(out.Women, rename(w, b))
		}
		for id, list := range mk.Rankings {
			for _, other := range list {
				out.Rankings[rename(id, b)] = append(out.Rankings[rename(id, b)], rename(other, b))
			}
		}
	}
	return out
}

// 안정 매칭이 3^40 개(약 10^19)인 시장이다. 전부 나열하는 구현은 끝나지 않는다.
func TestStableMatch_안정매칭이매우많아도풀린다(t *testing.T) {
	const blocks = 40
	mk := copies(fourByFour(), blocks)
	got := mustMatch(t, mk, Egalitarian, 1)
	men, women := RankSum(mk, got.Pairs)
	if men != 7*blocks || women != 7*blocks {
		t.Errorf("RankSum = (%d, %d), want (%d, %d)", men, women, 7*blocks, 7*blocks)
	}

	// 블록마다 두 목적이 모두 동률인 시장(2^40개 최적해).
	tied := copies(tiedMarket(), blocks)
	seen := map[string]bool{}
	for seed := uint64(0); seed < 16; seed++ {
		got := mustMatch(t, tied, Egalitarian, seed)
		if men, women := RankSum(tied, got.Pairs); men+women != 6*blocks {
			t.Errorf("seed %d: 순위 합 = %d, want %d", seed, men+women, 6*blocks)
		}
		seen[fmt.Sprint(got.Pairs)] = true
	}
	if len(seen) < 2 {
		t.Error("seed 16개가 모두 같은 매칭을 골랐습니다")
	}
}

func TestAssignCandidates_시즌규모(t *testing.T) {
	// 한쪽 150명이 모두 서로 가능한 경우. 쌍 22,500개에서 1,200개를 고른다.
	eligible := completePairs(150, 150)
	got, err := AssignCandidates(eligible, DefaultCandidates, 2026)
	if err != nil {
		t.Fatal(err)
	}
	checkAssignment(t, eligible, got, DefaultCandidates)
	d := degrees(got)
	if len(d) != 300 {
		t.Fatalf("후보를 받은 사람이 %d명입니다. 300명이어야 합니다", len(d))
	}
	for id, n := range d {
		if n != DefaultCandidates {
			t.Errorf("%s 의 후보가 %d명입니다", id, n)
		}
	}
}

// 한 시즌을 처음부터 끝까지 돌린다: 상호 호감 확정, 하드 조건, 후보 배정,
// 순위 제출, 매칭, 응답, 재매칭.
func TestSeason_전체흐름(t *testing.T) {
	rng := newRNG(2026)
	const perSide = 60
	var ps []Participant
	for i := 0; i < perSide; i++ {
		for _, g := range []Gender{Male, Female} {
			prefix := "m"
			if g == Female {
				prefix = "w"
			}
			age := 25 + rng.IntN(12)
			ps = append(ps, Participant{
				ID:     ID(fmt.Sprintf("%s%02d", prefix, i)),
				Gender: g,
				Conditions: map[QuestionID]Condition{
					qAge:    {Value: age, Accept: []Range{{age - 6, age + 6}}},
					qRegion: {Value: 1 + rng.IntN(3)},
				},
			})
		}
	}
	// m00 과 w00, m01 과 w01 은 서로 호감을 적었다. m02 는 w00 을 혼자 적었다.
	set := func(id string, f func(*Participant)) {
		for i := range ps {
			if ps[i].ID == ID(id) {
				f(&ps[i])
			}
		}
	}
	set("m00", func(p *Participant) { p.Crushes = ids("w00") })
	set("w00", func(p *Participant) { p.Crushes = ids("m00") })
	set("m01", func(p *Participant) { p.Crushes = ids("w01") })
	set("w01", func(p *Participant) { p.Crushes = ids("m01") })
	set("m02", func(p *Participant) { p.Crushes = ids("w00") })
	// m03 과 w03 은 아는 사이라 서로 제외했다.
	set("m03", func(p *Participant) { p.Excluded = ids("w03") })

	const seed = 20261213

	// 1. 상호 호감 쌍 확정
	crushMarket, err := CrushMarket(ps)
	if err != nil {
		t.Fatal(err)
	}
	crush := mustMatch(t, crushMarket, Egalitarian, seed)
	wantPairs(t, crush.Pairs, []Pair{pr("m00", "w00"), pr("m01", "w01")})

	// 2. 확정된 사람을 빼고 하드 조건을 통과한 쌍을 구한다
	settled := map[ID]bool{}
	for _, p := range crush.Pairs {
		settled[p.M], settled[p.W] = true, true
	}
	var rest []Participant
	for _, p := range ps {
		if !settled[p.ID] {
			rest = append(rest, p)
		}
	}
	eligible, err := EligiblePairs(rest)
	if err != nil {
		t.Fatal(err)
	}

	// 3. 후보 배정
	assigned, err := AssignCandidates(eligible, DefaultCandidates, seed)
	if err != nil {
		t.Fatal(err)
	}
	checkAssignment(t, eligible, assigned, DefaultCandidates)
	candidates := CandidatesOf(assigned)
	for _, p := range assigned {
		if settled[p.M] || settled[p.W] {
			t.Errorf("이미 확정된 사람이 후보로 배정됐습니다: %v", p)
		}
		if p == pr("m03", "w03") {
			t.Error("서로 제외한 두 사람이 후보로 배정됐습니다")
		}
	}

	// 4. 참가자가 후보 가운데 일부를 골라 순위를 낸다
	rankings := map[ID][]ID{}
	for _, id := range sortedIDs(keysOf(candidates)) {
		list := candidates[id]
		var picked []ID
		for _, c := range list {
			if rng.Float64() < 0.8 {
				picked = append(picked, c)
			}
		}
		rankings[id] = shuffled(rng, picked)
	}
	market, err := NewMarket(assigned, rankings)
	if err != nil {
		t.Fatal(err)
	}
	first := mustMatch(t, market, Egalitarian, seed)
	if len(first.Pairs) < perSide/2 {
		t.Errorf("첫 매칭에서 %d쌍만 맺어졌습니다", len(first.Pairs))
	}
	if bp := BlockingPairs(market, first.Pairs); len(bp) != 0 {
		t.Errorf("BlockingPairs = %v", bp)
	}

	// 5. 응답을 받고 재매칭한다
	var outcomes []Outcome
	confirmed := map[ID]bool{}
	for i, p := range first.Pairs {
		o := Outcome{Pair: p, M: Accepted, W: Accepted}
		switch i % 4 {
		case 1:
			o.W = Declined
		case 2:
			o.M = NoResponse
		}
		if o.M == Accepted && o.W == Accepted {
			confirmed[p.M], confirmed[p.W] = true, true
		}
		outcomes = append(outcomes, o)
	}
	rematchMarket, err := RematchMarket(market, outcomes)
	if err != nil {
		t.Fatal(err)
	}
	second := mustMatch(t, rematchMarket, Egalitarian, seed)
	for _, p := range second.Pairs {
		if confirmed[p.M] || confirmed[p.W] {
			t.Errorf("확정된 사람이 재매칭됐습니다: %v", p)
		}
	}

	// 같은 입력과 같은 seed 로 처음부터 다시 돌리면 결과가 같아야 한다.
	again, err := AssignCandidates(shuffled(rng, eligible), DefaultCandidates, seed)
	if err != nil {
		t.Fatal(err)
	}
	wantPairs(t, again, assigned)
}
