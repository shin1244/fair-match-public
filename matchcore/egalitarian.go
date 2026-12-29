package matchcore

// 평등 안정 매칭: 남녀 순위 합이 가장 작은 안정 매칭을 찾는다.
//
// 안정 매칭이 지수적으로 많을 수 있어서 전부 나열하지 않는다. 대신 다음
// 구조를 쓴다(Irving, Leather & Gusfield 1987 의 방법).
//
//  1. 남성 최적 매칭에서 시작한다.
//  2. 회전(rotation)을 하나씩 적용하면 남성은 조금 나빠지고 여성은 조금
//     좋아지는 다른 안정 매칭으로 옮겨 간다. 끝까지 가면 여성 최적 매칭이다.
//  3. 모든 안정 매칭은 "선행 관계에 닫힌 회전 집합"과 일대일로 대응한다.
//     회전마다 순위 합의 변화량을 무게로 두면, 무게 합이 가장 작은 닫힌
//     집합을 찾는 문제가 되고 이것은 최소 컷으로 풀린다.
//  4. 첫 최소 컷의 잔여 그래프가 허용하는 해 안에서 쌍별 두 순위 중 큰 값의
//     합을 한 번 더 최소화한다. 이 동률 기준은 서비스의 설계 선택이다.
//
// 회전의 선행 관계 규칙 두 가지는 Cooper & Manlove 의 arXiv:1905.06626
// 2.3절에 정리된 것을 확인하고 옮겼다. 이 논문은 Gusfield & Irving (1989)
// 를 인용하는데 그 책은 확인하지 못했다. 구현이 맞는지는 작은 시장을 전수
// 조사하는 테스트로 따로 검증한다.

// rotation 은 men[i] 가 from[i] 에서 to[i] 로 옮겨 가는 한 번의 회전이다.
// to[i] 는 men[i+1] 의 원래 상대다.
type rotation struct {
	men, from, to []int
	// weight 는 이 회전을 적용했을 때 남녀 순위 합이 변하는 양이다.
	weight int
	// worseDelta 는 쌍마다 두 순위 중 큰 값(덜 선호한 쪽)을 합한 값의 변화량이다.
	worseDelta int
}

func (in *instance) egalitarian(seed uint64) []int {
	start := in.menOptimal()
	rotations, end := in.findRotations(start)
	if len(rotations) == 0 {
		return start
	}
	edges := in.precedence(rotations, start, end)

	chosen := optimalRotations(rotations, edges, seed)

	// 회전은 찾은 순서가 곧 적용 가능한 순서다.
	partner := start
	for i, r := range rotations {
		if !chosen[i] {
			continue
		}
		for j, m := range r.men {
			partner[m] = r.to[j]
		}
	}
	return partner
}

// findRotations 는 남성 최적 매칭에서 시작해 더 적용할 회전이 없을 때까지
// 회전을 찾아 적용한다. 찾은 회전 전부와 마지막 매칭(여성 최적)을 돌려준다.
//
// 남성 m 의 "다음 상대"는 m 의 목록에서 지금 상대보다 아래에 있으면서 자기
// 지금 상대보다 m 을 더 좋아하는 첫 여성이다. m 에서 "다음 상대의 지금 상대"로
// 가는 화살표를 따라가다 같은 남성을 다시 만나면 그 고리가 회전이다.
func (in *instance) findRotations(start []int) ([]rotation, []int) {
	partner := append([]int(nil), start...)
	partnerOfWoman := invert(partner, len(in.women))

	// scan[m] 은 m 의 목록에서 다음 상대를 찾기 시작할 위치다. 여성의 상대는
	// 갈수록 좋아지기만 하므로 한 번 지나친 여성은 다시 볼 필요가 없다.
	scan := make([]int, len(in.men))
	// done[m] 은 m 이 더는 상대를 바꿀 수 없다는 뜻이다. 한 번 참이면 계속 참이다.
	done := make([]bool, len(in.men))
	for m, w := range partner {
		if w == none {
			done[m] = true
			continue
		}
		scan[m] = slicesIndex(in.menList[m], w) + 1
	}

	successor := func(m int) int {
		for scan[m] < len(in.menList[m]) {
			w := in.menList[m][scan[m]]
			rival := partnerOfWoman[w]
			if rival == none {
				// 서로 고른 여성이 짝 없이 남아 있다. m 이 그 아래로 내려가면
				// 둘이 blocking pair 가 되므로 m 은 여기서 멈춘다.
				scan[m] = len(in.menList[m])
				break
			}
			if in.womenPos[w][m] < in.womenPos[w][rival] {
				return w
			}
			scan[m]++
		}
		return none
	}

	var rotations []rotation
	onStack := make([]int, len(in.men)) // 스택에서의 위치. 없으면 none
	for i := range onStack {
		onStack[i] = none
	}
	var stack []int
	abandon := func() {
		for _, m := range stack {
			done[m] = true
			onStack[m] = none
		}
		stack = stack[:0]
	}

	for first := range in.men {
		for !done[first] {
			if len(stack) == 0 {
				stack = append(stack, first)
				onStack[first] = 0
			}
			m := stack[len(stack)-1]
			w := successor(m)
			if w == none || done[partnerOfWoman[w]] {
				// 막다른 길이다. 스택의 남성들은 모두 m 을 거쳐야 하므로 함께 끝난다.
				abandon()
				continue
			}
			nextMan := partnerOfWoman[w]
			if onStack[nextMan] == none {
				onStack[nextMan] = len(stack)
				stack = append(stack, nextMan)
				continue
			}

			// 고리를 찾았다. 스택에서 떼어 내 회전으로 적용한다.
			cycle := append([]int(nil), stack[onStack[nextMan]:]...)
			stack = stack[:onStack[nextMan]]
			r := rotation{men: cycle, from: make([]int, len(cycle)), to: make([]int, len(cycle))}
			for j, c := range cycle {
				onStack[c] = none
				r.from[j] = partner[c]
				r.to[j] = partner[cycle[(j+1)%len(cycle)]]
			}
			for j, c := range cycle {
				from, to := r.from[j], r.to[j]
				oldM, oldW := in.menPos[c][from], in.womenPos[from][c]
				newM, newW := in.menPos[c][to], in.womenPos[to][c]
				r.weight += (newM + newW) - (oldM + oldW)
				r.worseDelta += max(newM, newW) - max(oldM, oldW)
			}
			for j, c := range cycle {
				partner[c] = r.to[j]
				partnerOfWoman[r.to[j]] = c
				scan[c]++
			}
			rotations = append(rotations, r)
		}
	}
	return rotations, partner
}

func slicesIndex(list []int, x int) int {
	for i, y := range list {
		if y == x {
			return i
		}
	}
	return none
}

// precedence 는 회전 사이의 선행 관계를 [앞, 뒤] 쌍으로 돌려준다.
// "뒤"를 적용하려면 "앞"이 먼저 적용돼 있어야 한다.
//
// 규칙 1: 회전 a 가 m 을 w 로 옮겼고 회전 b 가 m 을 w 에서 떼어 내면 a 가 앞이다.
// 규칙 2: 회전 b 가 m 을 w 보다 아래로 내리고, 회전 a 가 w 의 상대를 m 보다
// 좋은 사람으로 바꾼다면 a 가 앞이다. a 가 먼저가 아니면 m 과 w 가 서로를 더
// 원하는 상태가 되기 때문이다.
func (in *instance) precedence(rotations []rotation, start, end []int) [][2]int {
	// leaves[m][w] 는 m 을 w 에서 떼어 내는 회전이다.
	// lifts[m][w] 는 w 의 상대를 m 보다 좋은 사람으로 바꾸는 회전이다.
	leaves := make([]map[int]int, len(in.men))
	lifts := make([]map[int]int, len(in.men))
	for m := range in.men {
		leaves[m], lifts[m] = map[int]int{}, map[int]int{}
	}
	for id, r := range rotations {
		for j, m := range r.men {
			leaves[m][r.from[j]] = id
			// 여성 w 는 상대가 oldMan 에서 m 으로 좋아진다. w 의 목록에서 둘
			// 사이에 있는 남성은 이제 w 에게 밀린다.
			w := r.to[j]
			oldMan := r.men[(j+1)%len(r.men)]
			for _, between := range in.womenList[w] {
				pos := in.womenPos[w][between]
				if in.womenPos[w][m] < pos && pos < in.womenPos[w][oldMan] {
					lifts[between][w] = id
				}
			}
		}
	}

	var edges [][2]int
	for m := range in.men {
		if start[m] == none {
			continue
		}
		last := none // m 을 가장 최근에 옮긴 회전
		for _, w := range in.menList[m][slicesIndex(in.menList[m], start[m]):] {
			if id, ok := leaves[m][w]; ok {
				if last != none {
					edges = append(edges, [2]int{last, id})
				}
				last = id
			} else if id, ok := lifts[m][w]; ok && last != none && id != last {
				edges = append(edges, [2]int{id, last})
			}
			if w == end[m] {
				break
			}
		}
	}
	return edges
}

// optimalRotations 는 선행 관계에 닫힌 회전 집합을 고른다.
// source 쪽 회전을 적용한다. 손해는 sink 로, 이득은 source 에서 연결한다.
func optimalRotations(rotations []rotation, edges [][2]int, seed uint64) []bool {
	n := len(rotations)
	source, sink := n, n+1
	g := newFlowGraph(n + 2)
	const unlimited = int64(1) << 60
	addCost := func(i, delta int) {
		if delta < 0 {
			g.addArc(source, i, int64(-delta))
		} else if delta > 0 {
			g.addArc(i, sink, int64(delta))
		}
	}
	for _, e := range edges {
		g.addArc(e[1], e[0], unlimited) // 뒤를 넣으면 앞도 넣어야 한다
	}
	for i, r := range rotations {
		addCost(i, r.weight)
	}
	g.maxFlow(source, sink)

	// 첫 목적의 최소 컷은 잔여 용량이 양수인 호를 source 쪽에서 sink 쪽으로
	// 하나도 자르지 않는 컷과 정확히 같다. 역방향까지 포함해 이 호들을
	// 제약으로 바꾸면, 두 번째 목적이 순위 합을 희생할 수 없다.
	for a, capacity := range g.capacity {
		if capacity > 0 {
			g.capacity[a] = unlimited
		}
	}
	for i, r := range rotations {
		addCost(i, r.worseDelta)
	}
	g.maxFlow(source, sink)
	return g.drawCut(source, sink, seed)[:n]
}
