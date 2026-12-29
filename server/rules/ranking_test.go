package rules_test

import (
	"slices"
	"testing"

	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/rules"
)

const (
	c1 = "11111111-1111-4111-8111-111111111111"
	c2 = "22222222-2222-4222-8222-222222222222"
	c3 = "33333333-3333-4333-8333-333333333333"
	cx = "99999999-9999-4999-8999-999999999999" // 후보가 아닌 사람
)

var myCandidates = []string{c1, c2, c3}

func TestCheckRankingOK(t *testing.T) {
	got, err := rules.CheckRanking(myCandidates, []string{c3, c1, c2}, 8)
	wantCode(t, err, "")
	if !slices.Equal(got, []string{c3, c1, c2}) {
		t.Fatalf("순서를 그대로 지켜야 합니다: %v", got)
	}

	got, err = rules.CheckRanking(myCandidates, []string{c2}, 8)
	wantCode(t, err, "")
	if !slices.Equal(got, []string{c2}) {
		t.Fatalf("일부만 내도 됩니다: %v", got)
	}

	upper := "22222222-2222-4222-8222-22222222222A"
	cands := []string{c1, "22222222-2222-4222-8222-22222222222a"}
	in := []string{upper, c1}
	got, err = rules.CheckRanking(cands, in, 8)
	wantCode(t, err, "")
	if !slices.Equal(got, []string{"22222222-2222-4222-8222-22222222222a", c1}) {
		t.Fatalf("소문자로 바꿔야 합니다: %v", got)
	}
	if in[0] != upper {
		t.Fatal("입력 슬라이스를 바꾸면 안 됩니다")
	}

	got, err = rules.CheckRanking(myCandidates, []string{c1, c2, c3}, 3)
	wantCode(t, err, "")
	if len(got) != 3 {
		t.Fatalf("k 명까지는 됩니다: %v", got)
	}
}

func TestCheckRankingEmpty(t *testing.T) {
	for _, in := range [][]string{nil, {}} {
		got, err := rules.CheckRanking(myCandidates, in, 8)
		wantCode(t, err, "")
		if got == nil || len(got) != 0 {
			t.Fatalf("빈 목록은 nil 이 아닌 빈 슬라이스로: %#v", got)
		}
	}
	// 후보가 0명이어도 빈 목록은 낼 수 있다.
	got, err := rules.CheckRanking(nil, nil, 8)
	wantCode(t, err, "")
	if got == nil {
		t.Fatal("nil 이 아닌 빈 슬라이스여야 합니다")
	}
}

func TestCheckRankingErrors(t *testing.T) {
	cases := []struct {
		name   string
		cands  []string
		ranked []string
		k      int
		code   apierr.Code
	}{
		{"k 명보다 많음", myCandidates, []string{c1, c2, c3}, 2, apierr.InvalidRequest},
		{"같은 사람 두 번", myCandidates, []string{c1, c2, c1}, 8, apierr.InvalidRequest},
		{"대소문자만 다른 같은 사람", []string{"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"},
			[]string{"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA"}, 8, apierr.InvalidRequest},
		{"후보가 아님", myCandidates, []string{c1, cx}, 8, apierr.NotCandidate},
		{"후보가 0명인데 누군가를 냄", nil, []string{c1}, 8, apierr.NotCandidate},
		{"형식이 이상한 값도 후보가 아님", myCandidates, []string{"not-a-uuid"}, 8, apierr.NotCandidate},
		// 순서: 길이 → 중복 → 후보 여부
		{"길이가 먼저", myCandidates, []string{cx, cx, cx}, 2, apierr.InvalidRequest},
		{"중복이 후보 여부보다 먼저", myCandidates, []string{cx, cx}, 8, apierr.InvalidRequest},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, err := rules.CheckRanking(c.cands, c.ranked, c.k)
			wantCode(t, err, c.code)
			wantField(t, err, "candidate_ids")
			if got != nil {
				t.Fatalf("오류일 때는 목록을 돌려주지 않습니다: %v", got)
			}
		})
	}
}

// wantCode 는 err 의 apierr 코드가 want 인지 본다. want 가 "" 면 nil 이어야 한다.
func wantCode(t *testing.T, err error, want apierr.Code) {
	t.Helper()
	if want == "" {
		if err != nil {
			t.Fatalf("오류가 없어야 하는데 %v", err)
		}
		return
	}
	if got := apierr.CodeOf(err); got != want {
		t.Fatalf("오류 코드 %q, 기대 %q (err=%v)", got, want, err)
	}
}

// wantField 는 err 의 첫 fields 항목이 field 인지 본다.
func wantField(t *testing.T, err error, field string) {
	t.Helper()
	e, ok := apierr.As(err)
	if !ok || len(e.Fields) == 0 {
		t.Fatalf("fields 가 있어야 합니다: %v", err)
	}
	if e.Fields[0].Field != field {
		t.Fatalf("fields[0].field %q, 기대 %q", e.Fields[0].Field, field)
	}
}
