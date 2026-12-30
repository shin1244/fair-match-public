package rules

// ─── 전화번호 ──────────────────────────────────────────────────────────
// 쓰는 곳: 가입·로그인(인증한 번호), 제외·지목 목록(적은 번호).

import (
	"crypto/hmac"
	"crypto/sha256"
	"regexp"
	"strings"

	"github.com/shin1244/fair-match-public/server/apierr"
)

var (
	phoneChars = regexp.MustCompile(`^[0-9\- +]{9,20}$`)
	mobile     = regexp.MustCompile(`^01[016789][0-9]{7,8}$`)
)

// NormalizePhone 은 휴대폰 번호를 비교하는 모양(숫자만, 0 으로 시작)으로 바꾼다.
//
//   - openapi.yaml PhoneInput 의 형식이 아니면 InvalidRequest.
//   - 하이픈과 공백을 지우고 +82 를 0 으로 바꾼다(+82 10… → 010…).
//   - 한국 휴대폰 번호가 아니면 InvalidPhone.
//
// Firebase 가 준 번호(+821012345678)와 참가자가 적은 번호(010-1234-5678)를 같은 함수로
// 바꿔야 제외·지목 목록과 맞춰 볼 수 있다.
func NormalizePhone(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if !phoneChars.MatchString(s) {
		return "", apierr.New(apierr.InvalidRequest).WithField("phone", "format")
	}
	s = strings.NewReplacer("-", "", " ", "").Replace(s)
	if rest, ok := strings.CutPrefix(s, "+82"); ok {
		s = "0" + strings.TrimPrefix(rest, "0")
	}
	if !mobile.MatchString(s) {
		return "", apierr.New(apierr.InvalidPhone).WithField("phone", "format")
	}
	return s, nil
}

// PhoneHMAC 은 DB 의 *_hmac 열에 넣는 값이다. HMAC-SHA256(key, "phone" + 0x00 + 번호), 32바이트.
// normalized 는 NormalizePhone 을 거친 번호다. key 를 바꾸면 이미 저장한 값과 맞춰 볼 수 없다.
func PhoneHMAC(key []byte, normalized string) []byte {
	m := hmac.New(sha256.New, key)
	m.Write([]byte("phone\x00" + normalized))
	return m.Sum(nil)
}
