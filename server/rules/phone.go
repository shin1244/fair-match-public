package rules

// ─── 전화번호와 메일 ────────────────────────────────────────────────────
// 쓰는 곳: 가입·로그인(인증한 번호), 제외·지목 목록(적은 번호), PATCH /me(알림 메일).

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

var domainLabel = regexp.MustCompile(`^[a-z0-9-]+$`)

// NormalizeEmail 은 알림 메일 주소를 저장하는 모양(소문자)으로 바꾼다. 254자 이하이고,
// '@' 앞이 공백 없는 ASCII, 뒤가 점으로 나뉜 도메인이어야 한다. 임시 메일도 받지 않는다. 아니면 InvalidRequest.
// 본인 주소인지는 확인하지 않는다.
func NormalizeEmail(raw string) (string, error) {
	bad := apierr.New(apierr.InvalidRequest).WithMessage("메일 주소를 확인해 주세요.").WithField("email", "format")
	s := strings.ToLower(strings.TrimSpace(raw))
	local, domain, ok := strings.Cut(s, "@")
	if !ok || local == "" || len(s) > 254 {
		return "", bad
	}
	for _, r := range local {
		if r < 0x21 || r > 0x7e {
			return "", bad
		}
	}
	labels := strings.Split(domain, ".")
	if len(labels) < 2 {
		return "", bad
	}
	for _, l := range labels {
		if !domainLabel.MatchString(l) { // '@' 가 두 개인 주소도 여기서 걸린다
			return "", bad
		}
	}
	if IsDisposableDomain(domain) {
		return "", apierr.New(apierr.InvalidRequest).WithMessage("임시 메일은 쓸 수 없어요. 회사 메일이나 평소에 쓰는 메일을 적어 주세요.").WithField("email", "disposable")
	}
	return s, nil
}
