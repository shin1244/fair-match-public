package rules_test

import (
	"strings"
	"testing"

	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/rules"
)

func TestNormalizeEmail(t *testing.T) {
	cases := []struct {
		in, want string
		field    string // 거절한 이유(email 필드의 코드)
	}{
		{" Doyun@Example.CO.KR ", "doyun@example.co.kr", ""},
		{"a+b@x-y.com", "a+b@x-y.com", ""},
		{"", "", "format"},
		{"doyun", "", "format"},
		{"@example.com", "", "format"},
		{"doyun@", "", "format"},
		{"doyun@localhost", "", "format"},
		{"doyun@example..com", "", "format"},
		{"do yun@example.com", "", "format"},
		{"도윤@example.com", "", "format"},
		{"a@b@example.com", "", "format"},
		{strings.Repeat("a", 250) + "@b.co", "", "format"},
		{"doyun@gmail.com", "", "personal"},
		{" Doyun@NAVER.com ", "", "personal"},
		{"doyun@vip.qq.com", "", "personal"},
		{"doyun@mycompany.kro.kr", "", "personal"}, // 누구나 무료로 받는 하위 도메인
		{"doyun@mailinator.com", "", "disposable"},
		{"doyun@x.mailinator.com", "", "disposable"},
		{"doyun@RUU.kr", "", "disposable"},
	}
	for _, c := range cases {
		got, err := rules.NormalizeEmail(c.in)
		if got != c.want {
			t.Errorf("NormalizeEmail(%q) = %q, 기대 %q", c.in, got, c.want)
		}
		if c.field == "" {
			if err != nil {
				t.Errorf("NormalizeEmail(%q): %v", c.in, err)
			}
			continue
		}
		e, ok := apierr.As(err)
		if !ok || e.Code != apierr.InvalidRequest || len(e.Fields) != 1 || e.Fields[0] != (apierr.FieldError{Field: "email", Code: c.field}) {
			t.Errorf("NormalizeEmail(%q) 의 오류 %+v, 기대 %s", c.in, err, c.field)
		}
	}
}

func TestCompanyDomain(t *testing.T) {
	cases := map[string]string{
		"doyun@example.co.kr":     "example.co.kr",
		" Doyun@Example.CO.KR ":   "example.co.kr",
		"doyun@dev.example.co.kr": "dev.example.co.kr", // 하위 도메인은 다른 도메인으로 본다
		"doyun@gmail.com":         "",
		"doyun@mailinator.com":    "",
		"":                        "",
		"doyun@localhost":         "",
	}
	for in, want := range cases {
		if got := rules.CompanyDomain(in); got != want {
			t.Errorf("CompanyDomain(%q) = %q, 기대 %q", in, got, want)
		}
	}
}

func TestPersonalAndDisposableDomain(t *testing.T) {
	for _, d := range []string{"gmail.com", "naver.com", "hanmail.net", "daum.net", "kakao.com", "nate.com", "outlook.com", "icloud.com"} {
		if !rules.IsPersonalDomain(d) {
			t.Errorf("%s 는 개인 메일입니다", d)
		}
	}
	// 회사와 학교 메일까지 막지 않는지. 임시 메일 목록을 새로 받았을 때도 본다.
	for _, d := range []string{
		"example.co.kr", "navercorp.com", "kakaocorp.com", "samsung.com", "lge.com", "nexon.com", "netmarble.com",
		"google.com", "microsoft.com", "snu.ac.kr", "co.kr", "or.kr", "ac.kr", "kr", "com", "io", "",
	} {
		if rules.IsPersonalDomain(d) || rules.IsDisposableDomain(d) {
			t.Errorf("%q 를 막습니다", d)
		}
	}
	for d, want := range map[string]bool{"mailinator.com": true, "a.b.mailinator.com": true, "ruu.kr": true, "mailinator.co.kr": false} {
		if got := rules.IsDisposableDomain(d); got != want {
			t.Errorf("IsDisposableDomain(%q) = %v, 기대 %v", d, got, want)
		}
	}
}
