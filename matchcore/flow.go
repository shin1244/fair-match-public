package matchcore

// flowGraph 는 최대 유량(Dinic)을 구하는 작은 그래프다.
// 평등 안정 매칭의 최소 컷에만 쓴다.
type flowGraph struct {
	to, capacity []int64 // 호 2i 와 2i+1 이 서로의 역방향이다
	adj          [][]int
	level, iter  []int
}

func newFlowGraph(n int) *flowGraph {
	return &flowGraph{adj: make([][]int, n), level: make([]int, n), iter: make([]int, n)}
}

func (g *flowGraph) addArc(from, to int, capacity int64) {
	g.adj[from] = append(g.adj[from], len(g.to))
	g.to = append(g.to, int64(to))
	g.capacity = append(g.capacity, capacity)
	g.adj[to] = append(g.adj[to], len(g.to))
	g.to = append(g.to, int64(from))
	g.capacity = append(g.capacity, 0)
}

func (g *flowGraph) bfs(source int) {
	for i := range g.level {
		g.level[i] = -1
	}
	g.level[source] = 0
	queue := []int{source}
	for len(queue) > 0 {
		u := queue[0]
		queue = queue[1:]
		for _, a := range g.adj[u] {
			v := int(g.to[a])
			if g.capacity[a] > 0 && g.level[v] < 0 {
				g.level[v] = g.level[u] + 1
				queue = append(queue, v)
			}
		}
	}
}

func (g *flowGraph) dfs(u, sink int, limit int64) int64 {
	if u == sink {
		return limit
	}
	for ; g.iter[u] < len(g.adj[u]); g.iter[u]++ {
		a := g.adj[u][g.iter[u]]
		v := int(g.to[a])
		if g.capacity[a] <= 0 || g.level[v] != g.level[u]+1 {
			continue
		}
		if pushed := g.dfs(v, sink, min(limit, g.capacity[a])); pushed > 0 {
			g.capacity[a] -= pushed
			g.capacity[a^1] += pushed
			return pushed
		}
	}
	return 0
}

func (g *flowGraph) maxFlow(source, sink int) {
	const unlimited = int64(1) << 62
	for {
		g.bfs(source)
		if g.level[sink] < 0 {
			return
		}
		for i := range g.iter {
			g.iter[i] = 0
		}
		for g.dfs(source, sink, unlimited) > 0 {
		}
	}
}

// drawCut 은 최대 유량을 흘린 뒤 최소 컷 하나를 시드로 고른다.
// source 쪽으로 배정하면 잔여 호를 따라 도달하는 정점도 모두 같은 쪽이다.
// sink 쪽은 반대로 전파한다. 두 집합은 겹칠 수 없다(증가 경로가 없음).
// 독립된 동률마다 따로 추첨한다. 모든 최소 컷이 같은 확률인 것은 아니다.
func (g *flowGraph) drawCut(source, sink int, seed uint64) []bool {
	fixed := make([]bool, len(g.adj))
	chosen := make([]bool, len(g.adj))
	assign := func(start int, take bool) {
		queue := []int{start}
		fixed[start], chosen[start] = true, take
		for i := 0; i < len(queue); i++ {
			for _, a := range g.adj[queue[i]] {
				v := int(g.to[a])
				if !take {
					a ^= 1
				}
				if g.capacity[a] > 0 && !fixed[v] {
					fixed[v], chosen[v] = true, take
					queue = append(queue, v)
				}
			}
		}
	}
	assign(source, true)
	assign(sink, false)

	var free []int
	for i, set := range fixed {
		if !set {
			free = append(free, i)
		}
	}
	rng := newRNG64(seed)
	// 발견 순서가 먼저 결정할 회전을 정하지 않도록 섞는다.
	for i := len(free) - 1; i > 0; i-- {
		j := int(rng.next() % uint64(i+1))
		free[i], free[j] = free[j], free[i]
	}
	for _, v := range free {
		if !fixed[v] {
			assign(v, rng.bits(1) == 1)
		}
	}
	return chosen
}
