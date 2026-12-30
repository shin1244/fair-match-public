package rules_test

import (
	"testing"
	"time"

	"github.com/shin1244/fair-match-public/server/rules"
)

func TestAgeOn(t *testing.T) {
	kst := func(y int, m time.Month, d, h int) time.Time { return time.Date(y, m, d, h, 0, 0, 0, rules.Seoul) }
	birth := time.Date(2006, 12, 14, 0, 0, 0, 0, time.UTC)
	leap := time.Date(2008, 2, 29, 0, 0, 0, 0, time.UTC)
	cases := []struct {
		name  string
		birth time.Time
		now   time.Time
		want  int
	}{
		{"생일 전날 밤", birth, kst(2026, 12, 13, 23), 19},
		{"생일 당일 0시", birth, kst(2026, 12, 14, 0), 20},
		// UTC 로는 13일 15시지만 한국은 14일 0시다.
		{"UTC 로 보면 전날", birth, time.Date(2026, 12, 13, 15, 0, 0, 0, time.UTC), 20},
		{"해가 바뀐 뒤", birth, kst(2027, 1, 1, 0), 20},
		{"그해 1월 1일(연 나이로는 20)", birth, kst(2026, 1, 1, 12), 19},
		{"2월 29일생의 평년 2월 28일", leap, kst(2027, 2, 28, 12), 18},
		{"2월 29일생의 평년 3월 1일", leap, kst(2027, 3, 1, 0), 19},
	}
	for _, c := range cases {
		if got := rules.AgeOn(c.birth, c.now); got != c.want {
			t.Errorf("%s: 만 %d세, 기대 만 %d세", c.name, got, c.want)
		}
	}
}

func TestCanRecruit(t *testing.T) {
	now := time.Date(2026, 12, 29, 12, 0, 0, 0, rules.Seoul)
	cases := map[string]bool{
		"2006-12-30": false, // 내일 만 20세
		"2006-12-29": true,  // 오늘 만 20세
		"1996-04-12": true,
		"1986-12-30": true,  // 만 39세의 마지막 날
		"1986-12-29": false, // 오늘 만 40세
	}
	for in, want := range cases {
		birth, err := time.Parse(time.DateOnly, in)
		if err != nil {
			t.Fatal(err)
		}
		if got := rules.CanRecruit(birth, now); got != want {
			t.Errorf("%s: %v, 기대 %v", in, got, want)
		}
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
