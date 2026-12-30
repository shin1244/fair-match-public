package matchcore

import (
	"container/heap"
	"slices"
)

// AssignCandidates 는 하드 조건을 통과한 쌍 가운데 서로에게 후보로 보여 줄
// 쌍을 고른다. 고른 쌍 (m, w) 는 m 의 후보에 w 가, w 의 후보에 m 이 들어간다는
// 뜻이므로 배정은 항상 대칭이다.
//
// 지켜야 할 것:
//   - 결과는 eligible 의 부분집합이고 중복이 없다.
//   - 누구도 후보가 k 명을 넘지 않는다.
//   - eligible 에 나온 모든 사람에 대해 (k - 후보 수)^2 의 합이 가장 작다.
//     이 조건 하나가 "후보를 최대한 많이"와 "사람마다 고르게"를 함께 요구한다.
//     예: 남 10명, 여 8명이 모두 서로 가능하고 k = 7 이면 여성은 모두 7명,
//     남성은 5명 또는 6명씩 받는다. 남성 두 명이 0명을 받는 배정은 안 된다.
//   - 목적함수 값이 같은 배정이 여럿이면 seed 로 고른다. 같은 eligible 집합과
//     같은 seed 면 결과가 같고, eligible 의 나열 순서는 결과에 영향을 주지 않는다.
//     ID 순서 때문에 특정 쌍이 항상 뽑히거나 항상 빠지면 안 된다.
//
// 적합도 점수는 쓰지 않는다. 설문은 걸러내는 용도로만 쓴다는 결정에 따른 것이다.
//
// 오류: k < 1 이면 ErrInvalidK, 같은 쌍이 두 번 나오거나 한 ID 가 M 과 W 양쪽에
// 나오면 ErrInvalidMarket.
//
// 구현: 최소 비용 유량으로 푼다. 한 사람의 j 번째 후보 자리는 앞 자리보다
// 덜 급하므로 이득이 작다. 자리마다 이득을 (k-j+1)^2 - (k-j)^2 로 두면 유량의
// 총이득이 목적함수의 감소량과 같아진다. 쌍마다 seed 로 정한 작은 무작위
// 비용을 더해 이득이 같은 배정 사이의 선택을 정한다.
func AssignCandidates(eligible []Pair, k int, seed uint64) ([]Pair, error) {
	if k < 1 {
		return nil, ErrInvalidK
	}
	pairs := slices.Clone(eligible)
	sortPairs(pairs)
	men, women := map[ID]bool{}, map[ID]bool{}
	for i, p := range pairs {
		if i > 0 && pairs[i-1] == p {
			return nil, ErrInvalidMarket
		}
		men[p.M], women[p.W] = true, true
	}
	for id := range men {
		if women[id] {
			return nil, ErrInvalidMarket
		}
	}

	// 정점 번호: 0 은 source, 1 은 sink, 그 뒤로 남성, 여성 순이다.
	const source, sink = 0, 1
	// 사람을 ID 순으로 늘어놓고 그 순서대로 그래프를 만든다. 맵을 직접 돌면
	// 순서가 실행마다 달라져 결과가 흔들릴 수 있다.
	people := append(sortedIDs(men), sortedIDs(women)...)
	node := make(map[ID]int, len(people))
	for i, id := range people {
		node[id] = i + 2
	}
	g := newCostGraph(len(people) + 2)

	// 무작위 비용의 합이 자리 하나의 이득 단위(seatUnit)를 넘지 않아야
	// 목적함수가 항상 먼저 비교된다. 쌍이 2^20 개(약 백만)까지는 안전하다.
	const tieBits = 20
	const seatUnit = int64(1) << (2 * tieBits)
	for _, id := range people {
		for j := 1; j <= k; j++ {
			gain := int64(2*(k-j)+1) * seatUnit
			if men[id] {
				g.addArc(source, node[id], -gain)
			} else {
				g.addArc(node[id], sink, -gain)
			}
		}
	}
	rng := newRNG64(seed)
	arcs := make([]int, len(pairs))
	for i, p := range pairs {
		arcs[i] = g.addArc(node[p.M], node[p.W], int64(rng.bits(tieBits)))
	}
	g.minCostFlow(source, sink)

	out := []Pair{}
	for i, p := range pairs {
		if g.used(arcs[i]) {
			out = append(out, p)
		}
	}
	return out, nil
}

// CandidatesOf 는 배정된 쌍을 사람별 후보 목록으로 바꾼다.
// 각 목록은 ID 오름차순이다.
func CandidatesOf(assigned []Pair) map[ID][]ID {
	out := map[ID][]ID{}
	for _, p := range assigned {
		out[p.M] = append(out[p.M], p.W)
		out[p.W] = append(out[p.W], p.M)
	}
	for _, list := range out {
		slices.Sort(list)
	}
	return out
}

// costGraph 는 용량이 모두 1 인 최소 비용 유량 그래프다.
type costGraph struct {
	to       []int
	cost     []int64
	residual []bool // 남은 용량이 있는지. 호 2i 와 2i+1 이 서로의 역방향이다
	adj      [][]int
}

func newCostGraph(n int) *costGraph {
	return &costGraph{adj: make([][]int, n)}
}

func (g *costGraph) addArc(from, to int, cost int64) int {
	id := len(g.to)
	g.adj[from] = append(g.adj[from], id)
	g.to = append(g.to, to)
	g.cost = append(g.cost, cost)
	g.residual = append(g.residual, true)
	g.adj[to] = append(g.adj[to], id+1)
	g.to = append(g.to, from)
	g.cost = append(g.cost, -cost)
	g.residual = append(g.residual, false)
	return id
}

func (g *costGraph) used(arc int) bool {
	return !g.residual[arc]
}

// minCostFlow 는 비용이 줄어드는 동안 가장 싼 경로로 한 단위씩 흘린다.
// 처음 그래프에 음수 순환이 없으므로 매번 가장 싼 경로를 고르면 끝까지
// 최적이 유지된다(연속 최단 경로법).
//
// 비용에 음수가 있어서 처음 한 번만 벨만-포드 방식으로 거리를 구해 퍼텐셜로
// 삼고, 그 뒤로는 퍼텐셜로 보정한 비용(항상 0 이상)에 다익스트라를 쓴다.
func (g *costGraph) minCostFlow(source, sink int) {
	const unreachable = int64(1) << 62
	n := len(g.adj)

	potential := make([]int64, n)
	for i := range potential {
		potential[i] = unreachable
	}
	potential[source] = 0
	queued := make([]bool, n)
	queue := []int{source}
	for len(queue) > 0 {
		u := queue[0]
		queue = queue[1:]
		queued[u] = false
		for _, a := range g.adj[u] {
			v := g.to[a]
			if g.residual[a] && potential[u]+g.cost[a] < potential[v] {
				potential[v] = potential[u] + g.cost[a]
				if !queued[v] {
					queued[v] = true
					queue = append(queue, v)
				}
			}
		}
	}
	if potential[sink] == unreachable {
		return
	}

	dist := make([]int64, n)
	via := make([]int, n)
	settled := make([]bool, n)
	for {
		for i := range dist {
			dist[i] = unreachable
			settled[i] = false
		}
		dist[source] = 0
		frontier := &nodeHeap{{node: source}}
		for frontier.Len() > 0 {
			top := heap.Pop(frontier).(nodeDist)
			u := top.node
			if settled[u] {
				continue
			}
			settled[u] = true
			if u == sink {
				break
			}
			if potential[u] == unreachable {
				continue
			}
			for _, a := range g.adj[u] {
				v := g.to[a]
				if !g.residual[a] || settled[v] || potential[v] == unreachable {
					continue
				}
				d := dist[u] + g.cost[a] + potential[u] - potential[v]
				if d < dist[v] {
					dist[v] = d
					via[v] = a
					heap.Push(frontier, nodeDist{node: v, dist: d})
				}
			}
		}
		if !settled[sink] {
			return
		}
		// 다익스트라를 sink 에서 멈췄으므로 확정되지 않은 정점은 sink 까지의
		// 거리만큼만 올린다. 그래야 보정한 비용이 계속 0 이상이다.
		for v := range potential {
			if potential[v] == unreachable {
				continue
			}
			if settled[v] {
				potential[v] += dist[v]
			} else {
				potential[v] += dist[sink]
			}
		}
		if potential[sink]-potential[source] >= 0 {
			return // 더 흘려도 비용이 줄지 않는다
		}
		for v := sink; v != source; v = g.to[via[v]^1] {
			g.residual[via[v]] = false
			g.residual[via[v]^1] = true
		}
	}
}

type nodeDist struct {
	node int
	dist int64
}

// nodeHeap 은 거리가 짧은 정점이 먼저 나오는 힙이다. 거리가 같으면 번호가
// 작은 정점이 먼저 나와서 실행마다 순서가 같다.
type nodeHeap []nodeDist

func (h nodeHeap) Len() int { return len(h) }
func (h nodeHeap) Less(i, j int) bool {
	if h[i].dist != h[j].dist {
		return h[i].dist < h[j].dist
	}
	return h[i].node < h[j].node
}
func (h nodeHeap) Swap(i, j int) { h[i], h[j] = h[j], h[i] }
func (h *nodeHeap) Push(x any)   { *h = append(*h, x.(nodeDist)) }
func (h *nodeHeap) Pop() any {
	old := *h
	x := old[len(old)-1]
	*h = old[:len(old)-1]
	return x
}
