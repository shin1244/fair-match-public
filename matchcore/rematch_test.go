package matchcore

import (
	"errors"
	"testing"
)

func TestRematchMarket(t *testing.T) {
	mk := fourByFour()
	before := cloneMarket(mk)
	// 첫 매칭(평등 안정): (m1,w2) (m2,w1) (m3,w3) (m4,w4)
	outcomes := []Outcome{
		{Pair: pr("m1", "w2"), M: Accepted, W: Accepted},   // 확정
		{Pair: pr("m2", "w1"), M: Accepted, W: Declined},   // 깨짐, 둘 다 남음
		{Pair: pr("m3", "w3"), M: NoResponse, W: Accepted}, // 깨짐, m3 은 빠짐
		{Pair: pr("m4", "w4"), M: Declined, W: Declined},   // 깨짐, 둘 다 남음
	}
	got, err := RematchMarket(mk, outcomes)
	if err != nil {
		t.Fatal(err)
	}
	want := Market{
		Men:   ids("m2", "m4"),
		Women: ids("w1", "w3", "w4"),
		Rankings: map[ID][]ID{
			"m2": ids("w4", "w3"), // w1 은 깨진 상대, w2 는 확정돼 빠짐
			"m4": ids("w1", "w3"), // w2 는 확정, w4 는 깨진 상대
			"w1": ids("m4"),       // m2 는 깨진 상대, m3 은 무응답, m1 은 확정
			"w3": ids("m2", "m4"),
			"w4": ids("m2"),
		},
	}
	if !sameMarket(got, want) {
		t.Errorf("got  %+v\nwant %+v", got, want)
	}
	for _, id := range ids("m1", "w2", "m3") {
		if _, ok := got.Rankings[id]; ok {
			t.Errorf("시장에서 빠진 %s 의 순위가 Rankings 에 남아 있습니다", id)
		}
	}
	if !sameMarket(mk, before) {
		t.Error("RematchMarket 이 입력 Market 을 바꿨습니다")
	}

	// 재매칭: m2 와 m4 가 남은 목록의 1순위를 얻고 w3 은 짝이 없다.
	for _, rule := range allRules {
		re := mustMatch(t, got, rule, 3)
		wantPairs(t, re.Pairs, []Pair{pr("m2", "w4"), pr("m4", "w1")})
	}
}

func TestRematchMarket_첫매칭에서짝이없던사람은남는다(t *testing.T) {
	mk := Market{Men: ids("m1", "m2", "m3"), Women: ids("w1", "w2"),
		Rankings: map[ID][]ID{
			"m1": ids("w1", "w2"),
			"m2": ids("w1", "w2"),
			"m3": ids("w1", "w2"),
			"w1": ids("m3", "m1", "m2"),
			"w2": ids("m1", "m3", "m2"),
		}}
	// 첫 매칭: (m1,w2) (m3,w1), m2 는 짝이 없었다. w2 가 m1 을 거절했다.
	got, err := RematchMarket(mk, []Outcome{
		{Pair: pr("m1", "w2"), M: Accepted, W: Declined},
		{Pair: pr("m3", "w1"), M: Accepted, W: Accepted},
	})
	if err != nil {
		t.Fatal(err)
	}
	want := Market{Men: ids("m1", "m2"), Women: ids("w2"),
		Rankings: map[ID][]ID{
			"m1": {},
			"m2": ids("w2"),
			"w2": ids("m2"),
		}}
	if !sameMarket(got, want) {
		t.Errorf("got  %+v\nwant %+v", got, want)
	}
	re := mustMatch(t, got, Egalitarian, 1)
	wantPairs(t, re.Pairs, []Pair{pr("m2", "w2")})
}

func TestRematchMarket_응답이없으면원래시장과같다(t *testing.T) {
	mk := fourByFour()
	got, err := RematchMarket(mk, nil)
	if err != nil {
		t.Fatal(err)
	}
	if !sameMarket(got, mk) {
		t.Errorf("got %+v", got)
	}
}

func TestRematchMarket_오류(t *testing.T) {
	mk := fourByFour()
	unknown := []Outcome{{Pair: pr("m9", "w1"), M: Accepted, W: Accepted}}
	if _, err := RematchMarket(mk, unknown); !errors.Is(err, ErrUnknownID) {
		t.Errorf("err = %v, want ErrUnknownID", err)
	}
	twice := []Outcome{
		{Pair: pr("m1", "w1"), M: Accepted, W: Declined},
		{Pair: pr("m1", "w2"), M: Accepted, W: Declined},
	}
	if _, err := RematchMarket(mk, twice); !errors.Is(err, ErrInvalidMarket) {
		t.Errorf("err = %v, want ErrInvalidMarket", err)
	}
}

// 첫 매칭, 무작위 응답, 재매칭을 이어서 돌려 본다.
func TestRematch_전체흐름(t *testing.T) {
	rng := newRNG(48)
	responses := []Response{Accepted, Accepted, Accepted, Declined, NoResponse}
	for trial := 0; trial < 50; trial++ {
		mk := randomMarket(rng, 30, 30, DefaultCandidates, 0.8)
		first := mustMatch(t, mk, Egalitarian, uint64(trial))

		var outcomes []Outcome
		confirmed, silent := map[ID]bool{}, map[ID]bool{}
		broken := map[Pair]bool{}
		for _, p := range first.Pairs {
			o := Outcome{Pair: p, M: responses[rng.IntN(len(responses))], W: responses[rng.IntN(len(responses))]}
			outcomes = append(outcomes, o)
			if o.M == Accepted && o.W == Accepted {
				confirmed[p.M], confirmed[p.W] = true, true
				continue
			}
			broken[p] = true
			if o.M == NoResponse {
				silent[p.M] = true
			}
			if o.W == NoResponse {
				silent[p.W] = true
			}
		}

		rmk, err := RematchMarket(mk, outcomes)
		if err != nil {
			t.Fatal(err)
		}
		second := mustMatch(t, rmk, Egalitarian, uint64(trial))
		for _, p := range second.Pairs {
			if confirmed[p.M] || confirmed[p.W] {
				t.Errorf("trial %d: 이미 확정된 사람이 재매칭됐습니다: %v", trial, p)
			}
			if silent[p.M] || silent[p.W] {
				t.Errorf("trial %d: 무응답자가 재매칭됐습니다: %v", trial, p)
			}
			if broken[p] {
				t.Errorf("trial %d: 깨진 쌍이 다시 맺어졌습니다: %v", trial, p)
			}
			// 재매칭된 두 사람은 처음부터 서로를 순위에 넣었어야 한다.
			if !mutual(mk, p.M, p.W) {
				t.Errorf("trial %d: 처음 순위에 없던 쌍입니다: %v", trial, p)
			}
		}
		for _, id := range append(second.Unmatched, rmk.Men...) {
			if confirmed[id] || silent[id] {
				t.Errorf("trial %d: 빠져야 할 %s 가 재매칭 시장에 남아 있습니다", trial, id)
			}
		}
	}
}
