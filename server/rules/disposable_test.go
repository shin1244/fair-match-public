package rules_test

import (
	"testing"

	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/rules"
)

func TestIsDisposableDomain(t *testing.T) {
	for in, want := range map[string]bool{
		"mailinator.com":     true,
		"ruu.kr":             true,
		"a.b.mailinator.com": true,  // 하위 도메인도 같은 서비스다
		"mailinator.co.kr":   false, // 이름이 비슷하다고 막지 않는다
		"example.co.kr":      false,
		"co.kr":              false,
		"kr":                 false,
		"com":                false,
		"":                   false,
	} {
		if got := rules.IsDisposableDomain(in); got != want {
			t.Errorf("IsDisposableDomain(%q) = %v, 기대 %v", in, got, want)
		}
	}
}

// 목록을 새로 받았을 때 널리 쓰는 개인 메일까지 막히지 않는지 본다.
func TestDisposableListKeepsPersonalMail(t *testing.T) {
	for _, d := range []string{
		"gmail.com", "naver.com", "hanmail.net", "daum.net", "kakao.com", "nate.com",
		"outlook.com", "outlook.kr", "hotmail.com", "icloud.com", "me.com", "yahoo.com", "yahoo.co.kr", "proton.me",
	} {
		if rules.IsDisposableDomain(d) {
			t.Errorf("%s 가 임시 메일 목록에 있습니다", d)
		}
	}
}

func TestNormalizeEmailRejectsDisposable(t *testing.T) {
	for _, in := range []string{"doyun@mailinator.com", " Doyun@RUU.kr ", "doyun@x.mailinator.com"} {
		got, err := rules.NormalizeEmail(in)
		e, ok := apierr.As(err)
		if got != "" || !ok || e.Code != apierr.InvalidRequest || len(e.Fields) != 1 || e.Fields[0] != (apierr.FieldError{Field: "email", Code: "disposable"}) {
			t.Errorf("NormalizeEmail(%q) = %q, %+v", in, got, err)
		}
	}
}
