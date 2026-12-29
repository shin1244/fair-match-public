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

// 후보마다 볼 수 있는 사진
var myCandidates = map[string][]string{c1: {"p1a", "p1b"}, c2: {"p2a"}, c3: {"p3a", "p3b", "p3c"}}

type rank = rules.RankItem

func TestCheckRankingOK(t *testing.T) {
	in := []rank{{c3, "p3b"}, {c1, "p1a"}, {c2, "p2a"}}
	got, err := rules.CheckRanking(myCandidates, in, 8)
	wantCode(t, err, "")
	if !slices.Equal(got, in) {
		t.Fatalf("순서와 고른 사진을 그대로 지켜야 합니다: %v", got)
	}

	got, err = rules.CheckRanking(myCandidates, []rank{{c2, "p2a"}}, 8)
	wantCode(t, err, "")
	if !slices.Equal(got, []rank{{c2, "p2a"}}) {
		t.Fatalf("일부만 내도 됩니다: %v", got)
	}

	upper := rank{"22222222-2222-4222-8222-22222222222A", "P2A"}
	lower := rank{"22222222-2222-4222-8222-22222222222a", "p2a"}
	in = []rank{upper, {c1, "p1b"}}
	got, err = rules.CheckRanking(map[string][]string{c1: {"p1b"}, lower.CandidateID: {"p2a"}}, in, 8)
	wantCode(t, err, "")
	if !slices.Equal(got, []rank{lower, {c1, "p1b"}}) {
		t.Fatalf("소문자로 바꿔야 합니다: %v", got)
	}
	if in[0] != upper {
		t.Fatal("입력 슬라이스를 바꾸면 안 됩니다")
	}

	got, err = rules.CheckRanking(myCandidates, []rank{{c1, "p1a"}, {c2, "p2a"}, {c3, "p3a"}}, 3)
	wantCode(t, err, "")
	if len(got) != 3 {
		t.Fatalf("k 명까지는 됩니다: %v", got)
	}
}

func TestCheckRankingEmpty(t *testing.T) {
	for _, in := range [][]rank{nil, {}} {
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
	aa := "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
	cases := []struct {
		name   string
		cands  map[string][]string
		ranked []rank
		k      int
		code   apierr.Code
	}{
		{"k 명보다 많음", myCandidates, []rank{{c1, "p1a"}, {c2, "p2a"}, {c3, "p3a"}}, 2, apierr.InvalidRequest},
		{"같은 사람 두 번", myCandidates, []rank{{c1, "p1a"}, {c2, "p2a"}, {c1, "p1b"}}, 8, apierr.InvalidRequest},
		{"대소문자만 다른 같은 사람", map[string][]string{aa: {"p"}},
			[]rank{{aa, "p"}, {"AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA", "p"}}, 8, apierr.InvalidRequest},
		{"사진을 고르지 않음", myCandidates, []rank{{c1, "p1a"}, {c2, ""}}, 8, apierr.InvalidRequest},
		{"후보가 아님", myCandidates, []rank{{c1, "p1a"}, {cx, "p"}}, 8, apierr.NotCandidate},
		{"후보가 0명인데 누군가를 냄", nil, []rank{{c1, "p1a"}}, 8, apierr.NotCandidate},
		{"형식이 이상한 값도 후보가 아님", myCandidates, []rank{{"not-a-uuid", "p"}}, 8, apierr.NotCandidate},
		{"지워졌거나 없는 사진", myCandidates, []rank{{c1, "p1z"}}, 8, apierr.PhotoUnavailable},
		{"다른 후보의 사진", myCandidates, []rank{{c1, "p2a"}}, 8, apierr.PhotoUnavailable},
		// 순서: 길이 → 중복 → 사진을 골랐는지 → 후보 여부 → 볼 수 있는 사진인지
		{"길이가 먼저", myCandidates, []rank{{cx, "p"}, {cx, "p"}, {cx, "p"}}, 2, apierr.InvalidRequest},
		{"중복이 후보 여부보다 먼저", myCandidates, []rank{{cx, "p"}, {cx, "p"}}, 8, apierr.InvalidRequest},
		{"고르지 않은 것이 후보 여부보다 먼저", myCandidates, []rank{{cx, ""}}, 8, apierr.InvalidRequest},
		{"후보 여부가 사진보다 먼저", myCandidates, []rank{{c1, "p1z"}, {cx, "p"}}, 8, apierr.NotCandidate},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, err := rules.CheckRanking(c.cands, c.ranked, c.k)
			wantCode(t, err, c.code)
			wantField(t, err, "items")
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
