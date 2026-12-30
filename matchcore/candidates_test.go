package matchcore

import (
	"errors"
	"fmt"
	"slices"
	"testing"
)

// checkAssignment 는 어떤 입력에서도 지켜져야 하는 조건을 검사한다.
func checkAssignment(t *testing.T, eligible, got []Pair, k int) {
	t.Helper()
	if !slices.IsSortedFunc(got, comparePairs) {
		t.Errorf("결과가 정렬돼 있지 않습니다")
	}
	ok := map[Pair]bool{}
	for _, p := range eligible {
		ok[p] = true
	}
	seen := map[Pair]bool{}
	for _, p := range got {
		if !ok[p] {
			t.Errorf("%v 는 하드 조건을 통과한 쌍이 아닙니다", p)
		}
		if seen[p] {
			t.Errorf("%v 가 두 번 나왔습니다", p)
		}
		seen[p] = true
	}
	for id, d := range degrees(got) {
		if d > k {
			t.Errorf("%s 의 후보가 %d명입니다. 최대 %d명이어야 합니다", id, d, k)
		}
	}
}

func TestAssignCandidates_모두가능하면전원이k명을받는다(t *testing.T) {
	eligible := completePairs(10, 10)
	for seed := uint64(0); seed < 5; seed++ {
		got, err := AssignCandidates(eligible, DefaultCandidates, seed)
		if err != nil {
			t.Fatal(err)
		}
		checkAssignment(t, eligible, got, DefaultCandidates)
		d := degrees(got)
		if len(d) != 20 {
			t.Fatalf("후보를 받은 사람이 %d명입니다. 20명이어야 합니다", len(d))
		}
		for id, n := range d {
			if n != DefaultCandidates {
				t.Errorf("seed %d: %s 의 후보가 %d명입니다", seed, id, n)
			}
		}
	}
}

func TestAssignCandidates_성비가다르면많은쪽에고르게나눈다(t *testing.T) {
	// 남 10, 여 8, k = 7. 여성 쪽 자리는 56개뿐이다.
	// 남성 10명이 56개를 가장 고르게 나누면 4명이 5개, 6명이 6개다.
	eligible := completePairs(10, 8)
	for seed := uint64(0); seed < 5; seed++ {
		got, err := AssignCandidates(eligible, 7, seed)
		if err != nil {
			t.Fatal(err)
		}
		checkAssignment(t, eligible, got, 7)
		if len(got) != 56 {
			t.Errorf("seed %d: 쌍이 %d개입니다. 56개여야 합니다", seed, len(got))
		}
		for id, n := range degrees(got) {
			switch id[0] {
			case 'w':
				if n != 7 {
					t.Errorf("seed %d: %s 의 후보가 %d명입니다. 7명이어야 합니다", seed, id, n)
				}
			case 'm':
				if n != 5 && n != 6 {
					t.Errorf("seed %d: %s 의 후보가 %d명입니다. 5명 또는 6명이어야 합니다", seed, id, n)
				}
			}
		}
	}
}

func TestAssignCandidates_먼저본쌍부터잡으면안된다(t *testing.T) {
	// k = 1. (m1, w1) 을 먼저 잡으면 m2 는 후보가 없다.
	// (m1, w2), (m2, w1) 로 잡아야 모두 한 명씩 받는다.
	eligible := []Pair{pr("m1", "w1"), pr("m1", "w2"), pr("m2", "w1")}
	for seed := uint64(0); seed < 50; seed++ {
		got, err := AssignCandidates(eligible, 1, seed)
		if err != nil {
			t.Fatal(err)
		}
		wantPairs(t, got, []Pair{pr("m1", "w2"), pr("m2", "w1")})
	}
}

func TestAssignCandidates_작은무작위입력에서목적함수가최소다(t *testing.T) {
	rng := newRNG(20261213)
	for trial := 0; trial < 300; trial++ {
		nm, nw := 2+rng.IntN(4), 2+rng.IntN(4)
		var eligible []Pair
		for _, p := range completePairs(nm, nw) {
			if rng.Float64() < 0.55 && len(eligible) < 14 {
				eligible = append(eligible, p)
			}
		}
		k := 1 + rng.IntN(3)
		got, err := AssignCandidates(eligible, k, uint64(trial))
		if err != nil {
			t.Fatal(err)
		}
		checkAssignment(t, eligible, got, k)
		want := bruteMinShortfall(eligible, k)
		if s := shortfall(eligible, got, k); s != want {
			t.Fatalf("trial %d (k=%d): 목적함수 값 %d, 최소는 %d\neligible: %v\ngot: %v",
				trial, k, s, want, eligible, got)
		}
	}
}

func TestAssignCandidates_재현성(t *testing.T) {
	eligible := completePairs(12, 12)
	first, err := AssignCandidates(eligible, 4, 42)
	if err != nil {
		t.Fatal(err)
	}
	rng := newRNG(3)
	for i := 0; i < 20; i++ {
		again, err := AssignCandidates(shuffled(rng, eligible), 4, 42)
		if err != nil {
			t.Fatal(err)
		}
		if !slices.Equal(first, again) {
			t.Fatalf("같은 쌍 집합과 같은 seed 인데 결과가 다릅니다 (%d번째 실행)", i)
		}
	}
}

func TestAssignCandidates_seed가배정을바꾼다(t *testing.T) {
	// 6 x 6 에서 k = 2 면 쌍 36개 가운데 12개가 뽑힌다. 한 쌍이 뽑힐 확률은 1/3.
	// seed 200개를 돌렸는데 한 번도 안 뽑힌 쌍이 있으면 ID 순서에 치우친 것이다.
	eligible := completePairs(6, 6)
	hit := map[Pair]int{}
	distinct := map[string]bool{}
	for seed := uint64(0); seed < 200; seed++ {
		got, err := AssignCandidates(eligible, 2, seed)
		if err != nil {
			t.Fatal(err)
		}
		checkAssignment(t, eligible, got, 2)
		if len(got) != 12 {
			t.Fatalf("seed %d: 쌍이 %d개입니다. 12개여야 합니다", seed, len(got))
		}
		for _, p := range got {
			hit[p]++
		}
		distinct[fmt.Sprint(got)] = true
	}
	for _, p := range eligible {
		if hit[p] == 0 {
			t.Errorf("%v 가 seed 200개에서 한 번도 뽑히지 않았습니다", p)
		}
	}
	if len(distinct) < 20 {
		t.Errorf("seed 200개에서 서로 다른 배정이 %d가지뿐입니다", len(distinct))
	}
}

func TestAssignCandidates_빈입력(t *testing.T) {
	got, err := AssignCandidates(nil, DefaultCandidates, 1)
	if err != nil || len(got) != 0 {
		t.Errorf("got %v, %v; 빈 결과와 nil 오류여야 합니다", got, err)
	}
}

func TestAssignCandidates_오류(t *testing.T) {
	if _, err := AssignCandidates(completePairs(2, 2), 0, 1); !errors.Is(err, ErrInvalidK) {
		t.Errorf("err = %v, want ErrInvalidK", err)
	}
	both := []Pair{pr("a", "b"), pr("b", "c")} // b 가 양쪽에 나옴
	if _, err := AssignCandidates(both, 2, 1); !errors.Is(err, ErrInvalidMarket) {
		t.Errorf("err = %v, want ErrInvalidMarket", err)
	}
	dup := []Pair{pr("m1", "w1"), pr("m1", "w1")}
	if _, err := AssignCandidates(dup, 2, 1); !errors.Is(err, ErrInvalidMarket) {
		t.Errorf("err = %v, want ErrInvalidMarket", err)
	}
}

func TestCandidatesOf(t *testing.T) {
	got := CandidatesOf([]Pair{pr("m2", "w1"), pr("m1", "w2"), pr("m1", "w1")})
	want := map[ID][]ID{
		"m1": ids("w1", "w2"),
		"m2": ids("w1"),
		"w1": ids("m1", "m2"),
		"w2": ids("m1"),
	}
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for id, l := range want {
		if !slices.Equal(got[id], l) {
			t.Errorf("CandidatesOf[%s] = %v, want %v", id, got[id], l)
		}
	}
}
