package rules_test

import (
	"errors"
	"fmt"
	"reflect"
	"slices"
	"testing"

	"github.com/shin1244/fair-match-public/matchcore"
	"github.com/shin1244/fair-match-public/server/rules"
)

func ent(id string, g rules.Gender) rules.Entrant {
	return rules.Entrant{
		UserID: id, Gender: g, BirthYear: 1995,
		PhoneHMAC: []byte("ph-" + id), CIHMAC: []byte("ci-" + id),
		RegionCode: "41135", DistanceLevel: 5,
	}
}

func ptr(v int) *int { return &v }

func build(t *testing.T, es ...rules.Entrant) map[matchcore.ID]matchcore.Participant {
	t.Helper()
	ps, err := rules.BuildParticipants(es)
	if err != nil {
		t.Fatal(err)
	}
	if len(ps) != len(es) {
		t.Fatalf("참가자 %d명, 기대 %d명", len(ps), len(es))
	}
	out := map[matchcore.ID]matchcore.Participant{}
	for i, p := range ps {
		if string(p.ID) != es[i].UserID {
			t.Fatalf("%d번째가 %s, 입력 순서(%s)를 지켜야 합니다", i, p.ID, es[i].UserID)
		}
		out[p.ID] = p
	}
	return out
}

func rng(min, max int) matchcore.Range { return matchcore.Range{Min: min, Max: max} }

// ─── BuildParticipants ────────────────────────────────────────────────

func TestBuildParticipantsBasics(t *testing.T) {
	ps := build(t, ent("m1", rules.Male), ent("w1", rules.Female))
	m, w := ps["m1"], ps["w1"]
	if m.Gender != matchcore.Male || w.Gender != matchcore.Female {
		t.Fatalf("성별 %v %v", m.Gender, w.Gender)
	}
	age := m.Conditions[rules.KeyBirthYear]
	if age.Value != 1995 || len(age.Accept) != 0 {
		t.Fatalf("나이대를 안 정하면 Accept 가 비어야 합니다: %+v", age)
	}
	region := m.Conditions[rules.KeyRegion]
	if region.Value != 41135 || len(region.Accept) != 0 {
		t.Fatalf("거리 5단계는 Accept 가 비어야 합니다: %+v", region)
	}
	if len(m.Excluded) != 0 || len(m.Crushes) != 0 {
		t.Fatalf("제외·호감이 없어야 합니다: %+v", m)
	}
}

func TestBuildParticipantsAgeRange(t *testing.T) {
	a, b, c := ent("a", rules.Male), ent("b", rules.Male), ent("c", rules.Male)
	a.AgeMin = ptr(1993)
	b.AgeMax = ptr(1999)
	c.AgeMin, c.AgeMax = ptr(1993), ptr(1997)
	ps := build(t, a, b, c)
	want := map[matchcore.ID][]matchcore.Range{
		"a": {rng(1993, 2100)},
		"b": {rng(1900, 1999)},
		"c": {rng(1993, 1997)},
	}
	for id, w := range want {
		if got := ps[id].Conditions[rules.KeyBirthYear].Accept; !slices.Equal(got, w) {
			t.Errorf("%s: %v, 기대 %v", id, got, w)
		}
	}
}

func TestBuildParticipantsRegionReach(t *testing.T) {
	e := ent("m1", rules.Male)
	e.DistanceLevel = 2
	e.Reach = []string{"41135", "41131", "41135", "11680"}
	got := build(t, e)["m1"].Conditions[rules.KeyRegion]
	want := []matchcore.Range{rng(11680, 11680), rng(41131, 41131), rng(41135, 41135)}
	if got.Value != 41135 || !slices.Equal(got.Accept, want) {
		t.Fatalf("got %+v, 기대 Accept %v (오름차순, 중복 없이)", got, want)
	}
}

func TestBuildParticipantsSurveyConditions(t *testing.T) {
	e := ent("m1", rules.Male)
	e.Conditions = []rules.ConditionAnswer{
		{Key: "drinking", Value: 2, Accept: []int{1, 2}},
		{Key: "smoking", Value: 1},
	}
	c := build(t, e)["m1"].Conditions
	if d := c["drinking"]; d.Value != 2 || !slices.Equal(d.Accept, []matchcore.Range{rng(1, 1), rng(2, 2)}) {
		t.Fatalf("drinking %+v", d)
	}
	if s, ok := c["smoking"]; !ok || s.Value != 1 || len(s.Accept) != 0 {
		t.Fatalf("스위치를 끈 문항도 답은 넣어야 합니다: %+v %v", s, ok)
	}
	if len(c) != 4 {
		t.Fatalf("birth_year, region, 문항 2개: %v", c)
	}
}

func TestBuildParticipantsExcluded(t *testing.T) {
	m1, m2, w1, w2, w3, w4 := ent("m1", rules.Male), ent("m2", rules.Male), ent("w1", rules.Female), ent("w2", rules.Female), ent("w3", rules.Female), ent("w4", rules.Female)
	// ① 전화번호: w2, 참가하지 않은 번호, 내 번호
	m1.ExcludedPhones = [][]byte{[]byte("ph-w2"), []byte("ph-nobody"), []byte("ph-m1")}
	// ② 같은 소속: m1 과 w3 은 소속 7. w4 는 소속 없음(0), m2 도 소속 없음
	m1.OrgID, w3.OrgID = 7, 7
	m1.ExcludeSameOrg = true
	m2.ExcludeSameOrg = true
	// ③ 초대: w1 은 m1 이 초대함, w4 는 참가하지 않은 사람이 초대함
	w1.InvitedBy = "m1"
	w4.InvitedBy = "someone-else"
	// ④ 차단: m2 가 w2 를 차단, 참가하지 않은 사람도 차단
	m2.BlockedCIs = [][]byte{[]byte("ci-w2"), []byte("ci-ghost")}
	// 같은 사람을 두 경로로: m1 이 w3 을 번호로도 제외
	m1.ExcludedPhones = append(m1.ExcludedPhones, []byte("ph-w3"))

	ps := build(t, m1, m2, w1, w2, w3, w4)
	want := map[matchcore.ID][]matchcore.ID{
		"m1": {"w2", "w3"}, // 오름차순, 중복 없이, 자기 자신 빼고
		"m2": {"w2"},       // 소속 없음(0)끼리는 같은 소속이 아님
		"w1": {"m1"},
		"w2": nil,
		"w3": nil, // 같은 소속이어도 본인이 스위치를 안 켰으면 넣지 않음(m1 쪽에서 막힘)
		"w4": nil,
	}
	for id, w := range want {
		got := ps[id].Excluded
		if len(got) != len(w) || (len(w) > 0 && !slices.Equal(got, w)) {
			t.Errorf("%s.Excluded = %v, 기대 %v", id, got, w)
		}
	}
	// 매칭 코어에서 실제로 막히는지
	if matchcore.Compatible(ps["m1"], ps["w2"]) || matchcore.Compatible(ps["w3"], ps["m1"]) || matchcore.Compatible(ps["w1"], ps["m1"]) || matchcore.Compatible(ps["m2"], ps["w2"]) {
		t.Fatal("제외한 쌍은 Compatible 이 false 여야 합니다")
	}
	if !matchcore.Compatible(ps["m2"], ps["w4"]) {
		t.Fatal("제외하지 않은 쌍은 Compatible 이어야 합니다")
	}
}

func TestBuildParticipantsCrushes(t *testing.T) {
	m1, w1, w2, w3 := ent("m1", rules.Male), ent("w1", rules.Female), ent("w2", rules.Female), ent("w3", rules.Female)
	m1.CrushPhones = [][]byte{[]byte("ph-w3"), []byte("ph-outsider"), []byte("ph-m1"), []byte("ph-w1"), []byte("ph-w3")}
	ps := build(t, m1, w1, w2, w3)
	if got := ps["m1"].Crushes; !slices.Equal(got, []matchcore.ID{"w3", "w1"}) {
		t.Fatalf("Crushes %v, 기대 [w3 w1] (적은 순서, 참가자만, 자기와 중복 빼고)", got)
	}
}

// 하드 조건이 매칭 코어에서 의도대로 걸리는지 끝에서 끝까지 본다.
func TestBuildParticipantsCompatibleEndToEnd(t *testing.T) {
	m, w := ent("m", rules.Male), ent("w", rules.Female)
	m.BirthYear = 1996
	w.AgeMin, w.AgeMax = ptr(1990), ptr(1995)
	ps := build(t, m, w)
	if matchcore.Compatible(ps["m"], ps["w"]) {
		t.Fatal("w 의 나이대(1990~1995) 밖의 m(1996)은 걸러져야 합니다")
	}

	m, w = ent("m", rules.Male), ent("w", rules.Female)
	m.RegionCode, w.RegionCode = "11680", "41135"
	w.DistanceLevel, w.Reach = 1, []string{"41135"}
	ps = build(t, m, w)
	if matchcore.Compatible(ps["m"], ps["w"]) {
		t.Fatal("w 가 같은 구(1단계)만 원하면 강남구(11680)의 m 은 걸러져야 합니다")
	}
	w.DistanceLevel, w.Reach = 3, []string{"41135", "11680"}
	ps = build(t, m, w)
	if !matchcore.Compatible(ps["m"], ps["w"]) {
		t.Fatal("갈 수 있는 시군구에 있으면 통과해야 합니다")
	}

	m, w = ent("m", rules.Male), ent("w", rules.Female)
	w.Conditions = []rules.ConditionAnswer{{Key: "smoking", Value: 1, Accept: []int{1}}}
	ps = build(t, m, w)
	if matchcore.Compatible(ps["m"], ps["w"]) {
		t.Fatal("w 가 켠 문항에 m 이 답하지 않았으면 걸러져야 합니다")
	}
}

func TestBuildParticipantsErrors(t *testing.T) {
	cases := map[string]func() []rules.Entrant{
		"같은 사람 두 번": func() []rules.Entrant { return []rules.Entrant{ent("a", rules.Male), ent("a", rules.Male)} },
		"성별":        func() []rules.Entrant { e := ent("a", "other"); return []rules.Entrant{e} },
		"시군구 4자리":   func() []rules.Entrant { e := ent("a", rules.Male); e.RegionCode = "4113"; return []rules.Entrant{e} },
		"시군구 글자":    func() []rules.Entrant { e := ent("a", rules.Male); e.RegionCode = "4113x"; return []rules.Entrant{e} },
		"거리 0":      func() []rules.Entrant { e := ent("a", rules.Male); e.DistanceLevel = 0; return []rules.Entrant{e} },
		"거리 6":      func() []rules.Entrant { e := ent("a", rules.Male); e.DistanceLevel = 6; return []rules.Entrant{e} },
		"거리 2 인데 Reach 없음": func() []rules.Entrant {
			e := ent("a", rules.Male)
			e.DistanceLevel = 2
			return []rules.Entrant{e}
		},
		"Reach 코드가 틀림": func() []rules.Entrant {
			e := ent("a", rules.Male)
			e.DistanceLevel, e.Reach = 1, []string{"41135", "x"}
			return []rules.Entrant{e}
		},
		"예약 key birth_year": func() []rules.Entrant {
			e := ent("a", rules.Male)
			e.Conditions = []rules.ConditionAnswer{{Key: "birth_year", Value: 1}}
			return []rules.Entrant{e}
		},
		"예약 key region": func() []rules.Entrant {
			e := ent("a", rules.Male)
			e.Conditions = []rules.ConditionAnswer{{Key: "region", Value: 1}}
			return []rules.Entrant{e}
		},
	}
	for name, mk := range cases {
		if _, err := rules.BuildParticipants(mk()); err == nil {
			t.Errorf("%s: 오류여야 합니다", name)
		}
	}
}

// ─── CloseRecruit ─────────────────────────────────────────────────────

// people 은 서로 모두 맞는 남녀 n 명씩이다(m1.., w1..).
func people(n int) []matchcore.Participant {
	var ps []matchcore.Participant
	for i := 1; i <= n; i++ {
		ps = append(ps,
			matchcore.Participant{ID: matchcore.ID(fmt.Sprintf("m%d", i)), Gender: matchcore.Male},
			matchcore.Participant{ID: matchcore.ID(fmt.Sprintf("w%d", i)), Gender: matchcore.Female},
		)
	}
	return ps
}

func find(ps []matchcore.Participant, id matchcore.ID) *matchcore.Participant {
	for i := range ps {
		if ps[i].ID == id {
			return &ps[i]
		}
	}
	panic(id)
}

func pairs(s ...string) []matchcore.Pair {
	var out []matchcore.Pair
	for i := 0; i < len(s); i += 2 {
		out = append(out, matchcore.Pair{M: matchcore.ID(s[i]), W: matchcore.ID(s[i+1])})
	}
	return out
}

func TestCloseRecruitMutualFirst(t *testing.T) {
	ps := people(2)
	find(ps, "m1").Crushes = []matchcore.ID{"w1"}
	find(ps, "w1").Crushes = []matchcore.ID{"m1"}
	res, err := rules.CloseRecruit(ps, 8, 42)
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(res.Mutual, pairs("m1", "w1")) {
		t.Fatalf("Mutual %v", res.Mutual)
	}
	if !slices.Equal(res.Candidates, pairs("m2", "w2")) {
		t.Fatalf("상호 호감 확정자는 후보에서 빠져야 합니다: %v", res.Candidates)
	}
}

func TestCloseRecruitOneSidedCrushIsNotMutual(t *testing.T) {
	ps := people(2)
	find(ps, "m1").Crushes = []matchcore.ID{"w1"}
	res, err := rules.CloseRecruit(ps, 8, 42)
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Mutual) != 0 {
		t.Fatalf("한쪽만 적으면 확정이 아닙니다: %v", res.Mutual)
	}
	if !slices.Equal(res.Candidates, pairs("m1", "w1", "m1", "w2", "m2", "w1", "m2", "w2")) {
		t.Fatalf("모두 맞으면 모든 쌍이 후보: %v", res.Candidates)
	}
}

func TestCloseRecruitExcludedCrushIsNotMutual(t *testing.T) {
	ps := people(1)
	find(ps, "m1").Crushes = []matchcore.ID{"w1"}
	find(ps, "w1").Crushes = []matchcore.ID{"m1"}
	find(ps, "w1").Excluded = []matchcore.ID{"m1"}
	res, err := rules.CloseRecruit(ps, 8, 1)
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Mutual) != 0 || len(res.Candidates) != 0 {
		t.Fatalf("제외한 사람과는 확정도 후보도 안 됩니다: %+v", res)
	}
}

func TestCloseRecruitConflictFollowsCrushOrder(t *testing.T) {
	ps := people(2)
	find(ps, "m1").Crushes = []matchcore.ID{"w1", "w2"}
	find(ps, "w1").Crushes = []matchcore.ID{"m1"}
	find(ps, "w2").Crushes = []matchcore.ID{"m1"}
	res, err := rules.CloseRecruit(ps, 8, 7)
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(res.Mutual, pairs("m1", "w1")) {
		t.Fatalf("m1 이 먼저 적은 w1 과 확정돼야 안정적입니다: %v", res.Mutual)
	}
	if !slices.Equal(res.Candidates, pairs("m2", "w2")) {
		t.Fatalf("w2 는 후보 배정으로 돌아가야 합니다: %v", res.Candidates)
	}
}

func TestCloseRecruitRespectsKAndConditions(t *testing.T) {
	ps := people(4)
	find(ps, "w4").Excluded = []matchcore.ID{"m1", "m2"}
	res, err := rules.CloseRecruit(ps, 2, 99)
	if err != nil {
		t.Fatal(err)
	}
	byID := map[matchcore.ID]matchcore.Participant{}
	for _, p := range ps {
		byID[p.ID] = p
	}
	count := map[matchcore.ID]int{}
	for _, p := range res.Candidates {
		if !matchcore.Compatible(byID[p.M], byID[p.W]) {
			t.Errorf("맞지 않는 쌍이 후보에 있습니다: %v", p)
		}
		count[p.M]++
		count[p.W]++
	}
	for id, n := range count {
		if n > 2 {
			t.Errorf("%s 의 후보가 %d명(k=2)", id, n)
		}
	}
	if !slices.IsSortedFunc(res.Candidates, func(a, b matchcore.Pair) int {
		if a.M != b.M {
			return cmpID(a.M, b.M)
		}
		return cmpID(a.W, b.W)
	}) {
		t.Fatalf("M, W 오름차순이어야 합니다: %v", res.Candidates)
	}

	again, _ := rules.CloseRecruit(ps, 2, 99)
	if !reflect.DeepEqual(res, again) {
		t.Fatal("같은 입력과 시드면 같은 결과여야 합니다")
	}
}

func cmpID(a, b matchcore.ID) int {
	switch {
	case a < b:
		return -1
	case a > b:
		return 1
	}
	return 0
}

func TestCloseRecruitErrors(t *testing.T) {
	if _, err := rules.CloseRecruit(people(1), 0, 1); !errors.Is(err, matchcore.ErrInvalidK) {
		t.Fatalf("k=0: %v (errors.Is ErrInvalidK)", err)
	}
	ps := people(4)
	find(ps, "m1").Crushes = []matchcore.ID{"w1", "w2", "w3", "w4"}
	if _, err := rules.CloseRecruit(ps, 8, 1); !errors.Is(err, matchcore.ErrTooManyCrushes) {
		t.Fatalf("호감 4명: %v (errors.Is ErrTooManyCrushes)", err)
	}
}

func TestCloseRecruitEmpty(t *testing.T) {
	res, err := rules.CloseRecruit(nil, 8, 1)
	if err != nil {
		t.Fatal(err)
	}
	if res.Mutual == nil || res.Candidates == nil {
		t.Fatalf("빈 입력이어도 nil 이 아닌 빈 슬라이스: %#v", res)
	}
}

// ─── DisplayOrders ────────────────────────────────────────────────────

func allPairs(men, women int) []matchcore.Pair {
	var out []matchcore.Pair
	for i := 1; i <= men; i++ {
		for j := 1; j <= women; j++ {
			out = append(out, matchcore.Pair{M: matchcore.ID(fmt.Sprintf("m%d", i)), W: matchcore.ID(fmt.Sprintf("w%d", j))})
		}
	}
	return out
}

func TestDisplayOrdersArePermutations(t *testing.T) {
	ps := allPairs(4, 8)
	got := rules.DisplayOrders(ps, 2026)
	if len(got) != len(ps) {
		t.Fatalf("길이 %d", len(got))
	}
	manSeen := map[matchcore.ID][]int{}
	womanSeen := map[matchcore.ID][]int{}
	for i, o := range got {
		if o.Pair != ps[i] {
			t.Fatalf("%d번째 쌍이 %v, 입력 순서(%v)를 지켜야 합니다", i, o.Pair, ps[i])
		}
		manSeen[o.Pair.M] = append(manSeen[o.Pair.M], o.ManOrder)
		womanSeen[o.Pair.W] = append(womanSeen[o.Pair.W], o.WomanOrder)
	}
	check := func(seen map[matchcore.ID][]int, n int) {
		for id, orders := range seen {
			slices.Sort(orders)
			want := make([]int, n)
			for i := range want {
				want[i] = i + 1
			}
			if !slices.Equal(orders, want) {
				t.Errorf("%s 의 순서 %v, 기대 1..%d 한 번씩", id, orders, n)
			}
		}
	}
	check(manSeen, 8)
	check(womanSeen, 4)
}

func ordersOf(os []rules.PairOrder) map[matchcore.Pair][2]int {
	m := map[matchcore.Pair][2]int{}
	for _, o := range os {
		m[o.Pair] = [2]int{o.ManOrder, o.WomanOrder}
	}
	return m
}

func TestDisplayOrdersIgnoreInputOrder(t *testing.T) {
	ps := allPairs(3, 8)
	rev := slices.Clone(ps)
	slices.Reverse(rev)
	a, b := ordersOf(rules.DisplayOrders(ps, 5)), ordersOf(rules.DisplayOrders(rev, 5))
	if !reflect.DeepEqual(a, b) {
		t.Fatal("입력 순서가 달라도 쌍마다 같은 순서여야 합니다")
	}
	if !reflect.DeepEqual(a, ordersOf(rules.DisplayOrders(ps, 5))) {
		t.Fatal("같은 시드면 같은 결과여야 합니다")
	}
}

// manView 는 m 의 화면에서 후보가 보이는 차례(ID 목록)다.
func manView(os []rules.PairOrder, m matchcore.ID) string {
	view := map[int]matchcore.ID{}
	for _, o := range os {
		if o.Pair.M == m {
			view[o.ManOrder] = o.Pair.W
		}
	}
	return fmt.Sprint(view)
}

func TestDisplayOrdersAreShuffled(t *testing.T) {
	ps := allPairs(4, 8)
	views := map[string]bool{}
	for seed := uint64(1); seed <= 20; seed++ {
		views[manView(rules.DisplayOrders(ps, seed), "m1")] = true
	}
	if len(views) < 2 {
		t.Fatal("시드가 바뀌어도 순서가 늘 같습니다(섞지 않음)")
	}

	os := rules.DisplayOrders(ps, 77)
	people := map[string]bool{}
	for _, m := range []matchcore.ID{"m1", "m2", "m3", "m4"} {
		people[manView(os, m)] = true
	}
	if len(people) < 2 {
		t.Fatal("모든 사람에게 같은 순서입니다(사람마다 따로 섞어야 함)")
	}
}

func TestDisplayOrdersEmpty(t *testing.T) {
	if got := rules.DisplayOrders(nil, 1); len(got) != 0 {
		t.Fatalf("got %v", got)
	}
}
