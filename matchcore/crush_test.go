package matchcore

import (
	"errors"
	"slices"
	"testing"
)

func crusher(id string, g Gender, crushes ...string) Participant {
	return Participant{ID: ID(id), Gender: g, Crushes: ids(crushes...)}
}

func TestCrushMarket_서로적은쌍만남는다(t *testing.T) {
	ps := []Participant{
		crusher("m1", Male, "w1", "w2"), // w1 과는 상호, w2 는 짝사랑
		crusher("m2", Male, "w3"),       // w3 은 참가자가 아님
		crusher("m3", Male, "m1"),       // 같은 성별
		crusher("w1", Female, "m1"),
		crusher("w2", Female, "m2"), // m2 는 w2 를 적지 않음
		crusher("w4", Female),
	}
	mk, err := CrushMarket(ps)
	if err != nil {
		t.Fatal(err)
	}
	want := Market{
		Men:      ids("m1"),
		Women:    ids("w1"),
		Rankings: map[ID][]ID{"m1": ids("w1"), "w1": ids("m1")},
	}
	if !sameMarket(mk, want) {
		t.Errorf("got %+v\nwant %+v", mk, want)
	}
}

func TestCrushMarket_제외목록이우선한다(t *testing.T) {
	m := crusher("m1", Male, "w1")
	w := crusher("w1", Female, "m1")
	w.Excluded = ids("m1") // 예: 초대한 사람과 초대받은 사람
	mk, err := CrushMarket([]Participant{m, w})
	if err != nil {
		t.Fatal(err)
	}
	if len(mk.Men) != 0 || len(mk.Women) != 0 {
		t.Errorf("제외된 쌍은 상호 호감이어도 남기지 않습니다: %+v", mk)
	}
}

func TestCrushMarket_하드조건은보지않는다(t *testing.T) {
	m := person("m1", Male, 40, 20, 25)
	w := person("w1", Female, 35, 20, 25)
	m.Crushes, w.Crushes = ids("w1"), ids("m1")
	mk, err := CrushMarket([]Participant{m, w})
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(mk.Rankings["m1"], ids("w1")) || !slices.Equal(mk.Rankings["w1"], ids("m1")) {
		t.Errorf("나이 조건이 안 맞아도 서로 적었으면 남아야 합니다: %+v", mk)
	}
}

func TestCrushMarket_적은순서를유지한다(t *testing.T) {
	ps := []Participant{
		crusher("m1", Male, "w3", "w1", "w2"),
		crusher("w1", Female, "m1"),
		crusher("w2", Female, "m1"),
		crusher("w3", Female, "m1"),
	}
	mk, err := CrushMarket(ps)
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(mk.Rankings["m1"], ids("w3", "w1", "w2")) {
		t.Errorf("Rankings[m1] = %v, want [w3 w1 w2]", mk.Rankings["m1"])
	}
	if !slices.Equal(mk.Women, ids("w1", "w2", "w3")) {
		t.Errorf("Women = %v, ID 오름차순이어야 합니다", mk.Women)
	}
}

func TestCrushMarket_오류(t *testing.T) {
	many := []Participant{crusher("m1", Male, "w1", "w2", "w3", "w4")}
	if _, err := CrushMarket(many); !errors.Is(err, ErrTooManyCrushes) {
		t.Errorf("err = %v, want ErrTooManyCrushes", err)
	}
	dup := []Participant{crusher("m1", Male), crusher("m1", Male)}
	if _, err := CrushMarket(dup); !errors.Is(err, ErrDuplicateID) {
		t.Errorf("err = %v, want ErrDuplicateID", err)
	}
}

// 한 사람이 여러 상호 호감 쌍에 걸리면 각자 적은 순서로 푼다.
// ID 순서대로 먼저 묶으면 (m1, w1) 이 되는데, 그러면 w1 과 m2 가 서로를 더
// 원하므로 blocking pair 가 생긴다.
func TestCrushMarket_충돌은안정매칭으로푼다(t *testing.T) {
	ps := []Participant{
		crusher("m1", Male, "w1", "w2"),
		crusher("m2", Male, "w1"),
		crusher("w1", Female, "m2", "m1"),
		crusher("w2", Female, "m1"),
	}
	mk, err := CrushMarket(ps)
	if err != nil {
		t.Fatal(err)
	}
	for _, rule := range []Rule{MenPropose, WomenPropose, Egalitarian} {
		got, err := StableMatch(mk, rule, 7)
		if err != nil {
			t.Fatal(err)
		}
		checkStable(t, mk, got)
		wantPairs(t, got.Pairs, []Pair{pr("m1", "w2"), pr("m2", "w1")})
	}
}
