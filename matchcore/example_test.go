package matchcore_test

import (
	"fmt"

	"github.com/shin1244/fair-match-public/matchcore"
)

// 후보 배정이 끝난 뒤 제출된 순위로 매칭하는 가장 짧은 예다.
func ExampleStableMatch() {
	// 서로 후보로 배정된 쌍
	candidates := []matchcore.Pair{
		{M: "민수", W: "지은"}, {M: "민수", W: "하나"},
		{M: "준호", W: "지은"}, {M: "준호", W: "하나"},
	}
	// 각자 낸 순위. 하나는 준호를 순위에서 뺐다.
	rankings := map[matchcore.ID][]matchcore.ID{
		"민수": {"지은", "하나"},
		"준호": {"지은", "하나"},
		"지은": {"준호", "민수"},
		"하나": {"민수"},
	}

	market, err := matchcore.NewMarket(candidates, rankings)
	if err != nil {
		panic(err)
	}
	result, err := matchcore.StableMatch(market, matchcore.Egalitarian, 2026)
	if err != nil {
		panic(err)
	}
	for _, p := range result.Pairs {
		fmt.Println(p.M, "-", p.W)
	}
	fmt.Println("blocking pair:", len(matchcore.BlockingPairs(market, result.Pairs)))
	// Output:
	// 민수 - 하나
	// 준호 - 지은
	// blocking pair: 0
}
