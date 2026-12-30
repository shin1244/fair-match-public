package rules

// ─── 회사 메일 ─────────────────────────────────────────────────────────
// 쓰는 곳: PATCH /me(메일), GET /me 와 모집 마감(회사 도메인).

import (
	_ "embed"
	"regexp"
	"strings"
	"sync"

	"github.com/shin1244/fair-match-public/server/apierr"
)

// 누구나 만들 수 있는 메일의 도메인. 이 메일로는 같은 회사 사람을 가려낼 수 없어서 받지 않는다.
// 손으로 고른 목록이라 빠진 곳이 있을 수 있다. 보이는 대로 더하되, 회사가 직원 메일로 쓰는
// 도메인은 넣지 않는다(그 회사 사람은 참가할 수 없게 된다).
var personalDomains = domainSet(`
	gmail.com googlemail.com
	naver.com hanmail.net daum.net kakao.com nate.com
	empas.com lycos.co.kr netsgo.com korea.com dreamwiz.com hanmir.com chol.com chollian.net
	paran.com freechal.com netian.com hanafos.com hitel.net unitel.co.kr
	outlook.com outlook.kr hotmail.com hotmail.co.kr live.com live.co.kr msn.com
	icloud.com me.com mac.com privaterelay.appleid.com
	yahoo.com yahoo.co.kr yahoo.co.jp ymail.com rocketmail.com aol.com
	proton.me protonmail.com pm.me passmail.net tuta.com tuta.io tutanota.com tutamail.com
	gmx.com gmx.net gmx.de web.de mail.com email.com inbox.com hushmail.com fastmail.com hey.com
	zoho.com zohomail.com duck.com mozmail.com
	yandex.com yandex.ru mail.ru qq.com foxmail.com 163.com 126.com sina.com
	kro.kr p-e.kr o-r.kr n-e.kr r-e.kr
`) // 마지막 줄은 누구나 무료로 하위 도메인을 받는 곳이다

// 임시 메일 도메인 목록(한 줄에 하나, 소문자). 2026-12-30 에 받은 그대로이고 손으로 고치지 않는다.
// 출처: https://github.com/disposable-email-domains/disposable-email-domains (CC0 1.0)
//
// 새로 받을 때:
//
//	curl -fsSo server/rules/disposable_domains.txt \
//	  https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf
//
//go:embed disposable_domains.txt
var disposableList string

var disposableDomains = sync.OnceValue(func() map[string]bool { return domainSet(disposableList) })

func domainSet(list string) map[string]bool {
	m := map[string]bool{}
	for _, d := range strings.Fields(list) {
		m[d] = true
	}
	return m
}

// inSet 은 domain 이나 그 상위 도메인이 set 에 있는지다.
func inSet(set map[string]bool, domain string) bool {
	for {
		if set[domain] {
			return true
		}
		_, parent, ok := strings.Cut(domain, ".")
		if !ok {
			return false
		}
		domain = parent
	}
}

// IsPersonalDomain 은 domain(소문자)이 누구나 만들 수 있는 개인 메일인지다.
func IsPersonalDomain(domain string) bool { return inSet(personalDomains, domain) }

// IsDisposableDomain 은 domain(소문자)이 임시 메일 목록에 있는지다.
// 목록에 없는 임시 메일은 거르지 못한다.
func IsDisposableDomain(domain string) bool { return inSet(disposableDomains(), domain) }

var domainLabel = regexp.MustCompile(`^[a-z0-9-]+$`)

// NormalizeEmail 은 회사 메일 주소를 저장하는 모양(소문자)으로 바꾼다. 254자 이하이고,
// '@' 앞이 공백 없는 ASCII, 뒤가 점으로 나뉜 도메인이어야 한다. 개인 메일과 임시 메일은 받지 않는다.
// 아니면 InvalidRequest 이고, 이유는 email 필드의 코드(format, personal, disposable)로 알린다.
//
// 통과했다고 회사 메일인 것은 아니다. 두 목록에 없다는 뜻일 뿐이고, 본인 주소인지도 확인하지 않는다.
func NormalizeEmail(raw string) (string, error) {
	reject := func(code, message string) (string, error) {
		return "", apierr.New(apierr.InvalidRequest).WithMessage(message).WithField("email", code)
	}
	s := strings.ToLower(strings.TrimSpace(raw))
	local, domain, ok := strings.Cut(s, "@")
	if !ok || !validLocal(local) || !validDomain(domain) || len(s) > 254 {
		return reject("format", "메일 주소를 확인해 주세요.")
	}
	if IsPersonalDomain(domain) {
		return reject("personal", "개인 메일은 쓸 수 없어요. 회사 메일을 적어 주세요.")
	}
	if IsDisposableDomain(domain) {
		return reject("disposable", "임시 메일은 쓸 수 없어요. 회사 메일을 적어 주세요.")
	}
	return s, nil
}

func validLocal(local string) bool {
	for _, r := range local {
		if r < 0x21 || r > 0x7e {
			return false
		}
	}
	return local != ""
}

func validDomain(domain string) bool {
	labels := strings.Split(domain, ".")
	for _, l := range labels {
		if !domainLabel.MatchString(l) { // '@' 가 두 개인 주소도 여기서 걸린다
			return false
		}
	}
	return len(labels) >= 2
}

// CompanyDomain 은 '같은 회사 빼기'에 쓸 메일 도메인이다(소문자).
// NormalizeEmail 이 받지 않는 주소면 "" 를 돌려준다.
//
// 메일은 본인이 적은 값이고 확인하지 않는다. 같은 회사 사람을 덜 만나게 도울 뿐,
// 그 회사 사람이라는 증거가 아니다.
func CompanyDomain(email string) string {
	s, err := NormalizeEmail(email)
	if err != nil {
		return ""
	}
	_, domain, _ := strings.Cut(s, "@")
	return domain
}
