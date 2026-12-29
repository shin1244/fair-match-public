package rules_test

import (
	"testing"
	"time"

	"github.com/shin1244/fair-match-public/server/rules"
)

func TestIsAdult(t *testing.T) {
	kst := func(y int, m time.Month, d, h int) time.Time { return time.Date(y, m, d, h, 0, 0, 0, rules.Seoul) }
	birth := time.Date(2007, 12, 14, 0, 0, 0, 0, time.UTC)
	cases := []struct {
		name string
		now  time.Time
		want bool
	}{
		{"생일 전날 밤", kst(2026, 12, 13, 23), false},
		{"생일 당일 0시", kst(2026, 12, 14, 0), true},
		// UTC 로는 13일 15시지만 한국은 14일 0시다.
		{"UTC 로 보면 전날", time.Date(2026, 12, 13, 15, 0, 0, 0, time.UTC), true},
		{"한 해 뒤", kst(2027, 1, 1, 0), true},
		{"그해 1월 1일(연 나이로는 19)", kst(2026, 1, 1, 12), false},
	}
	for _, c := range cases {
		if got := rules.IsAdult(birth, c.now); got != c.want {
			t.Errorf("%s: %v, 기대 %v", c.name, got, c.want)
		}
	}

	leap := time.Date(2008, 2, 29, 0, 0, 0, 0, time.UTC)
	if rules.IsAdult(leap, kst(2027, 2, 28, 12)) {
		t.Error("2월 29일생은 평년 2월 28일에는 아직 아닙니다")
	}
	if !rules.IsAdult(leap, kst(2027, 3, 1, 0)) {
		t.Error("2월 29일생은 평년 3월 1일부터입니다")
	}
}

func TestCompanyDomain(t *testing.T) {
	cases := map[string]string{
		"doyun@example.co.kr":     "example.co.kr",
		" Doyun@Example.CO.KR ":   "example.co.kr",
		"doyun@dev.example.co.kr": "dev.example.co.kr", // 하위 도메인은 다른 도메인으로 본다
		"doyun@gmail.com":         "",
		"doyun@NAVER.com":         "",
		"":                        "",
		"doyun":                   "",
		"@example.co.kr":          "",
		"doyun@localhost":         "",
		"a@b@example.co.kr":       "",
	}
	for in, want := range cases {
		if got := rules.CompanyDomain(in); got != want {
			t.Errorf("CompanyDomain(%q) = %q, 기대 %q", in, got, want)
		}
	}
}
