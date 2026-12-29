package matchcore

import "slices"

func comparePair(a, b Pair) int {
	if a.M != b.M {
		if a.M < b.M {
			return -1
		}
		return 1
	}
	if a.W != b.W {
		if a.W < b.W {
			return -1
		}
		return 1
	}
	return 0
}

func sortPairs(ps []Pair) {
	slices.SortFunc(ps, comparePair)
}

// sortedIDs 는 집합의 원소를 오름차순으로 돌려준다.
func sortedIDs(set map[ID]bool) []ID {
	out := make([]ID, 0, len(set))
	for id := range set {
		out = append(out, id)
	}
	slices.Sort(out)
	return out
}

// position 은 list 에서 x 의 순위(1부터)다. 없으면 0.
func position(list []ID, x ID) int {
	return slices.Index(list, x) + 1
}
