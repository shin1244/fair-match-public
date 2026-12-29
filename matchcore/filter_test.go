package matchcore

import (
	"errors"
	"testing"
)

const (
	qAge    QuestionID = "age"
	qRegion QuestionID = "region"
	qSmoke  QuestionID = "smoke"
)

// person 은 나이와 허용 나이 구간만 가진 참가자를 만든다.
func person(id string, g Gender, age, min, max int) Participant {
	return Participant{
		ID:     ID(id),
		Gender: g,
		Conditions: map[QuestionID]Condition{
			qAge: {Value: age, Accept: []Range{{min, max}}},
		},
	}
}

func TestCompatible(t *testing.T) {
	m := person("m1", Male, 30, 27, 33)
	w := person("w1", Female, 29, 28, 35)

	tests := []struct {
		name string
		a, b Participant
		want bool
	}{
		{"서로의 나이 조건을 통과", m, w, true},
		{"같은 성별", m, person("m2", Male, 30, 20, 40), false},
		{"자기 자신", m, m, false},
		{"상대 나이가 내 구간 밖", m, person("w2", Female, 34, 20, 40), false},
		{"내 나이가 상대 구간 밖", m, person("w3", Female, 29, 31, 35), false},
		{"구간 경계는 포함", m, person("w4", Female, 33, 30, 30), true},
		{"조건이 전혀 없는 두 사람", Participant{ID: "m9", Gender: Male}, Participant{ID: "w9", Gender: Female}, true},
		{"성별 값이 잘못됨", m, Participant{ID: "x", Gender: 0}, false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := Compatible(tc.a, tc.b); got != tc.want {
				t.Errorf("Compatible(a, b) = %v, want %v", got, tc.want)
			}
			if got := Compatible(tc.b, tc.a); got != tc.want {
				t.Errorf("Compatible(b, a) = %v, want %v (대칭이어야 합니다)", got, tc.want)
			}
		})
	}
}

func TestCompatible_선택형문항은여러구간으로허용한다(t *testing.T) {
	// 지역 1=판교, 2=가산, 3=구로. m 은 판교나 구로만 허용한다.
	m := Participant{ID: "m1", Gender: Male, Conditions: map[QuestionID]Condition{
		qRegion: {Value: 1, Accept: []Range{{1, 1}, {3, 3}}},
	}}
	region := func(id string, v int) Participant {
		return Participant{ID: ID(id), Gender: Female, Conditions: map[QuestionID]Condition{
			qRegion: {Value: v}, // Accept 가 비어 있으면 상관없음
		}}
	}
	if !Compatible(m, region("w1", 3)) {
		t.Error("구로(3)는 허용 구간에 있습니다")
	}
	if Compatible(m, region("w2", 2)) {
		t.Error("가산(2)은 허용 구간에 없습니다")
	}
}

func TestCompatible_상대가답하지않은문항은통과하지못한다(t *testing.T) {
	m := Participant{ID: "m1", Gender: Male, Conditions: map[QuestionID]Condition{
		qSmoke: {Value: 0, Accept: []Range{{0, 0}}},
	}}
	w := Participant{ID: "w1", Gender: Female}
	if Compatible(m, w) || Compatible(w, m) {
		t.Error("조건을 건 문항에 상대의 답이 없으면 false 여야 합니다")
	}
	// 조건을 걸지 않은 문항은 상대가 답하지 않아도 된다.
	m.Conditions[qSmoke] = Condition{Value: 0}
	if !Compatible(m, w) {
		t.Error("Accept 가 비어 있으면 상대의 답이 없어도 통과입니다")
	}
}

func TestCompatible_제외목록은한쪽만적어도적용된다(t *testing.T) {
	m := Participant{ID: "m1", Gender: Male}
	w := Participant{ID: "w1", Gender: Female, Excluded: ids("m0")}
	if !Compatible(m, w) || !Compatible(w, m) {
		t.Error("제외 목록에 상대가 없으면 통과입니다")
	}
	w.Excluded = ids("m0", "m1")
	if Compatible(m, w) || Compatible(w, m) {
		t.Error("w 가 m 을 제외했으면 양방향 모두 false 여야 합니다")
	}
}

func TestEligiblePairs(t *testing.T) {
	ps := []Participant{
		person("w2", Female, 26, 25, 30),
		person("m2", Male, 26, 24, 28),
		person("w1", Female, 31, 30, 36),
		person("m1", Male, 33, 29, 33),
	}
	// m1(33, 29~33) - w1(31, 30~36): 통과
	// m1 - w2(26, 25~30): m1 은 26 을 허용하지 않음
	// m2(26, 24~28) - w1: m2 는 31 을 허용하지 않음
	// m2 - w2: 통과
	want := []Pair{pr("m1", "w1"), pr("m2", "w2")}

	got, err := EligiblePairs(ps)
	if err != nil {
		t.Fatal(err)
	}
	wantPairs(t, got, want)

	rng := newRNG(1)
	for i := 0; i < 10; i++ {
		again, err := EligiblePairs(shuffled(rng, ps))
		if err != nil {
			t.Fatal(err)
		}
		wantPairs(t, again, want)
	}
}

func TestEligiblePairs_빈입력(t *testing.T) {
	got, err := EligiblePairs(nil)
	if err != nil || len(got) != 0 {
		t.Errorf("got %v, %v; 빈 결과와 nil 오류여야 합니다", got, err)
	}
}

func TestEligiblePairs_오류(t *testing.T) {
	dup := []Participant{{ID: "m1", Gender: Male}, {ID: "m1", Gender: Male}}
	if _, err := EligiblePairs(dup); !errors.Is(err, ErrDuplicateID) {
		t.Errorf("err = %v, want ErrDuplicateID", err)
	}
	bad := []Participant{{ID: "m1", Gender: Male}, {ID: "x", Gender: 3}}
	if _, err := EligiblePairs(bad); !errors.Is(err, ErrInvalidGender) {
		t.Errorf("err = %v, want ErrInvalidGender", err)
	}
}
