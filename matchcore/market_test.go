package matchcore

import (
	"errors"
	"slices"
	"testing"
)

func TestNewMarket(t *testing.T) {
	candidates := []Pair{pr("m1", "w1"), pr("m1", "w2"), pr("m2", "w1")}
	rankings := map[ID][]ID{
		"m1": ids("w2", "w1"),
		"w1": ids("m2"), // m1 은 순위에서 뺐다
		// m2, w2 는 순위를 내지 않았다
	}
	mk, err := NewMarket(candidates, rankings)
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(mk.Men, ids("m1", "m2")) || !slices.Equal(mk.Women, ids("w1", "w2")) {
		t.Errorf("Men = %v, Women = %v; 후보에 나온 사람 전부가 ID 순으로 들어가야 합니다", mk.Men, mk.Women)
	}
	if !slices.Equal(mk.Rankings["m1"], ids("w2", "w1")) || !slices.Equal(mk.Rankings["w1"], ids("m2")) {
		t.Errorf("Rankings = %v", mk.Rankings)
	}
	if len(mk.Rankings["m2"]) != 0 || len(mk.Rankings["w2"]) != 0 {
		t.Errorf("순위를 내지 않은 사람의 목록은 비어 있어야 합니다: %v", mk.Rankings)
	}

	// 입력을 복사했는지 확인한다.
	rankings["m1"][0] = "w1"
	if mk.Rankings["m1"][0] != "w2" {
		t.Error("rankings 를 복사하지 않고 그대로 들고 있습니다")
	}
}

func TestNewMarket_오류(t *testing.T) {
	candidates := []Pair{pr("m1", "w1"), pr("m1", "w2"), pr("m2", "w1")}
	tests := []struct {
		name     string
		rankings map[ID][]ID
		want     error
	}{
		{"후보가 아닌 사람", map[ID][]ID{"m2": ids("w2")}, ErrNotCandidate},
		{"같은 사람 두 번", map[ID][]ID{"m1": ids("w1", "w1")}, ErrDuplicateRank},
		{"후보 배정에 없던 제출자", map[ID][]ID{"m3": ids("w1")}, ErrUnknownID},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := NewMarket(candidates, tc.rankings); !errors.Is(err, tc.want) {
				t.Errorf("err = %v, want %v", err, tc.want)
			}
		})
	}
}
