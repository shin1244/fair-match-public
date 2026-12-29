package matchcore

// 구현 내부를 직접 검사하는 테스트다. 공개 함수의 테스트만으로는 드러나지
// 않을 수 있는 구조적 오류를 잡는다.

import (
	"fmt"
	"slices"
	"testing"
)

// SplitMix64 의 알려진 출력과 비교한다. 다른 언어로 옮긴 구현도 이 값이
// 나와야 같은 시드로 같은 결과를 재현할 수 있다.
func TestSplitMix64_알려진출력(t *testing.T) {
	r := newRNG64(1234567)
	want := []uint64{
		6457827717110365317,
		3203168211198807973,
		9817491932198370423,
		4593380528125082431,
		16408922859458223821,
	}
	for i, w := range want {
		if got := r.next(); got != w {
			t.Fatalf("%d번째 출력 = %d, want %d", i+1, got, w)
		}
	}
	if got := newRNG64(0).next(); got != 0xe220a8397b1dcdaf {
		t.Errorf("seed 0 의 첫 출력 = %#x, want 0xe220a8397b1dcdaf", got)
	}
}

// 회전을 끝까지 적용하면 여성 최적 매칭에 도착해야 한다.
func TestFindRotations_끝은여성최적매칭이다(t *testing.T) {
	rng := newRNG(11)
	for trial := 0; trial < 300; trial++ {
		var mk Market
		if trial%3 == 0 {
			mk = randomMarket(rng, 30, 30, DefaultCandidates, 0.9)
		} else {
			mk = smallMarket(rng, trial)
		}
		in, err := newInstance(mk)
		if err != nil {
			t.Fatal(err)
		}
		_, end := in.findRotations(in.menOptimal())
		if want := in.womenOptimal(); !slices.Equal(end, want) {
			t.Fatalf("trial %d: 회전을 모두 적용한 결과가 여성 최적 매칭과 다릅니다\n got: %v\nwant: %v\nmarket: %+v",
				trial, end, want, mk)
		}
	}
}

// 선행 관계에 닫힌 회전 집합과 안정 매칭이 일대일로 대응하는지 전수 조사한다.
// 선행 관계가 하나라도 빠지면 안정적이지 않은 매칭이 나오고, 잘못 들어가면
// 안정 매칭 일부가 빠진다.
func TestPrecedence_닫힌집합과안정매칭이일대일이다(t *testing.T) {
	rng := newRNG(1987)
	checked := 0
	for trial := 0; trial < 400; trial++ {
		mk := smallMarket(rng, trial)
		in, err := newInstance(mk)
		if err != nil {
			t.Fatal(err)
		}
		start := in.menOptimal()
		rotations, end := in.findRotations(start)
		if len(rotations) > 14 {
			continue
		}
		edges := in.precedence(rotations, start, end)

		got := map[string]bool{}
		for mask := 0; mask < 1<<len(rotations); mask++ {
			closed := true
			for _, e := range edges {
				if mask&(1<<e[1]) != 0 && mask&(1<<e[0]) == 0 {
					closed = false
				}
			}
			if !closed {
				continue
			}
			partner := slices.Clone(start)
			initial := in.matching(start).Pairs
			cost, worse := totalRank(mk, initial), sumWorseRanks(mk, initial)
			for i, r := range rotations {
				if mask&(1<<i) == 0 {
					continue
				}
				for j, m := range r.men {
					partner[m] = r.to[j]
				}
				cost += r.weight
				worse += r.worseDelta
			}
			m := in.matching(partner)
			if bp := oracleBlocking(mk, m.Pairs); len(bp) > 0 {
				t.Fatalf("trial %d: 닫힌 집합 %b 이 불안정한 매칭을 냅니다: %v\nmarket: %+v", trial, mask, bp, mk)
			}
			if c := totalRank(mk, m.Pairs); c != cost {
				t.Fatalf("trial %d: 회전 무게로 계산한 순위 합 %d 가 실제 %d 와 다릅니다", trial, cost, c)
			}
			if w := sumWorseRanks(mk, m.Pairs); w != worse {
				t.Fatalf("trial %d: 회전으로 계산한 쌍별 큰 순위의 합 %d, 실제 %d", trial, worse, w)
			}
			key := fmt.Sprint(m.Pairs)
			if got[key] {
				t.Fatalf("trial %d: 서로 다른 닫힌 집합이 같은 매칭을 냅니다: %s", trial, key)
			}
			got[key] = true
		}

		want := allStableMatchings(mk)
		if len(got) != len(want) {
			t.Fatalf("trial %d: 닫힌 집합은 %d개인데 안정 매칭은 %d개입니다\nmarket: %+v", trial, len(got), len(want), mk)
		}
		for _, s := range want {
			if !got[fmt.Sprint(s)] {
				t.Fatalf("trial %d: 안정 매칭 %v 에 대응하는 닫힌 집합이 없습니다", trial, s)
			}
		}
		if len(want) > 1 {
			checked++
		}
	}
	if checked < 50 {
		t.Errorf("테스트 도구 오류: 안정 매칭이 둘 이상인 시장이 %d개뿐입니다", checked)
	}
}

// 먼저 필요한 회전의 비용과 뒤 회전의 이득이 상쇄되면 둘을 같이 넣거나
// 같이 빼야 한다. 첫 유량의 역방향 잔여 호가 이 제약을 만든다.
func TestOptimalRotations_순위합을희생하지않는다(t *testing.T) {
	rotations := []rotation{
		{weight: 1, worseDelta: -1}, {weight: -1, worseDelta: 2},
		{weight: 1, worseDelta: -100}, {weight: -1, worseDelta: 100},
	}
	for seed := uint64(0); seed < 16; seed++ {
		got := optimalRotations(rotations, [][2]int{{0, 1}}, seed)
		if !slices.Equal(got, []bool{false, false, false, true}) {
			t.Fatalf("seed %d: %v", seed, got)
		}
	}
}
