// Command simulate compares candidate limits on the same synthetic seasons.
// This exercises the initial ranked round. No real profiles or responses are read.
package main

import (
	"cmp"
	"flag"
	"fmt"
	"log"
	"math/rand/v2"
	"slices"

	mc "github.com/shin1244/fair-match-public/matchcore"
)

func main() {
	runs := flag.Int("runs", 5, "seasons per population size")
	seed := flag.Uint64("seed", 2026, "first season seed")
	flag.Parse()
	if *runs < 1 {
		log.Fatal("runs must be positive")
	}
	fmt.Println("people,seed,k,candidate_pairs,matched_pairs,rank_sum,worse_rank_sum,both_top3")
	for _, n := range []int{100, 500, 1000} {
		for i := range *runs {
			s := *seed + uint64(i)
			eligible, prefs, err := season(n, s)
			if err != nil {
				log.Fatal(err)
			}
			for _, k := range []int{6, mc.DefaultCandidates, 8, 10} {
				if err := simulate(n, s, k, eligible, prefs); err != nil {
					log.Fatal(err)
				}
			}
		}
	}
}

// Give each eligible pair two independent preferences before assigning
// candidates. Filtering a list for a different k preserves relative order.
type preferences map[mc.ID]map[mc.ID]float64

func season(n int, seed uint64) ([]mc.Pair, preferences, error) {
	rng := rand.New(rand.NewPCG(seed, 1))
	participants := make([]mc.Participant, n)
	prefs := preferences{}
	for i := range participants {
		id := mc.ID(fmt.Sprintf("p%04d", i))
		gender := mc.Male
		if i >= n/2 {
			gender = mc.Female
		}
		age, region := 20+rng.IntN(20), rng.IntN(5)
		participants[i] = mc.Participant{ID: id, Gender: gender, Conditions: map[mc.QuestionID]mc.Condition{
			"age":    {Value: age, Accept: []mc.Range{{Min: age - 4, Max: age + 4}}},
			"region": {Value: region, Accept: []mc.Range{{Min: region, Max: region}}},
		}}
		prefs[id] = map[mc.ID]float64{}
	}
	eligible, err := mc.EligiblePairs(participants)
	if err != nil {
		return nil, nil, err
	}
	for _, p := range eligible {
		prefs[p.M][p.W] = rng.Float64()
		prefs[p.W][p.M] = rng.Float64()
	}
	return eligible, prefs, nil
}

func simulate(n int, seed uint64, k int, eligible []mc.Pair, prefs preferences) error {
	shown, err := mc.AssignCandidates(eligible, k, seed)
	if err != nil {
		return err
	}
	rankings := mc.CandidatesOf(shown)
	for id, list := range rankings {
		scores := prefs[id]
		list = slices.DeleteFunc(list, func(other mc.ID) bool { return scores[other] < 0.2 })
		slices.SortStableFunc(list, func(a, b mc.ID) int { return cmp.Compare(scores[b], scores[a]) })
		rankings[id] = list
	}
	market, err := mc.NewMarket(shown, rankings)
	if err != nil {
		return err
	}
	result, err := mc.StableMatch(market, mc.Egalitarian, seed)
	if err != nil {
		return err
	}
	if len(mc.BlockingPairs(market, result.Pairs)) != 0 {
		return fmt.Errorf("unstable result: n=%d seed=%d k=%d", n, seed, k)
	}
	total, worse, top3 := 0, 0, 0
	for _, p := range result.Pairs {
		a, b := slices.Index(rankings[p.M], p.W)+1, slices.Index(rankings[p.W], p.M)+1
		if a == 0 || b == 0 {
			return fmt.Errorf("non-mutual pair: %v", p)
		}
		total += a + b
		worse += max(a, b)
		if max(a, b) <= 3 {
			top3++
		}
	}
	fmt.Printf("%d,%d,%d,%d,%d,%d,%d,%d\n", n, seed, k, len(shown), len(result.Pairs), total, worse, top3)
	return nil
}
