package rules_test

import (
	"bytes"
	"strings"
	"testing"

	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/rules"
)

func TestNormalizePhone(t *testing.T) {
	cases := []struct {
		in, want string
		code     apierr.Code
	}{
		{"+821012345678", "01012345678", ""}, // Firebase 가 주는 모양
		{"+82 010-1234-5678", "01012345678", ""},
		{" 010-1234-5678 ", "01012345678", ""},
		{"010 1234 5678", "01012345678", ""},
		{"011-123-4567", "0111234567", ""},
		{"02-1234-5678", "", apierr.InvalidPhone},
		{"+16505550100", "", apierr.InvalidPhone},
		{"010-1234", "", apierr.InvalidRequest},
		{"공일공12345678", "", apierr.InvalidRequest},
		{"", "", apierr.InvalidRequest},
	}
	for _, c := range cases {
		got, err := rules.NormalizePhone(c.in)
		if got != c.want || apierr.CodeOf(err) != c.code {
			t.Errorf("NormalizePhone(%q) = %q, %v", c.in, got, err)
		}
	}
}

func TestPhoneHMAC(t *testing.T) {
	key := bytes.Repeat([]byte("k"), 32)
	a := rules.PhoneHMAC(key, "01012345678")
	if len(a) != 32 || !bytes.Equal(a, rules.PhoneHMAC(key, "01012345678")) {
		t.Fatal("같은 번호면 같은 32바이트여야 합니다")
	}
	if bytes.Equal(a, rules.PhoneHMAC(key, "01012345679")) || bytes.Equal(a, rules.PhoneHMAC([]byte("other"), "01012345678")) {
		t.Fatal("번호나 키가 다르면 값이 달라야 합니다")
	}
}

func TestNormalizeEmail(t *testing.T) {
	for in, want := range map[string]string{
		" Doyun@Example.CO.KR ":            "doyun@example.co.kr",
		"a+b@x-y.com":                      "a+b@x-y.com",
		"":                                 "",
		"doyun":                            "",
		"@example.com":                     "",
		"doyun@":                           "",
		"doyun@localhost":                  "",
		"doyun@example..com":               "",
		"do yun@example.com":               "",
		"도윤@example.com":                   "",
		"a@b@example.com":                  "",
		strings.Repeat("a", 250) + "@b.co": "",
	} {
		got, err := rules.NormalizeEmail(in)
		if got != want || (want == "") != (apierr.CodeOf(err) == apierr.InvalidRequest) {
			t.Errorf("NormalizeEmail(%q) = %q, %v", in, got, err)
		}
	}
}
