package rules

import (
	_ "embed"
	"strings"
	"sync"
)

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

var disposableDomains = sync.OnceValue(func() map[string]bool {
	m := map[string]bool{}
	for _, d := range strings.Fields(disposableList) {
		m[d] = true
	}
	return m
})

// IsDisposableDomain 은 domain(소문자)이나 그 상위 도메인이 임시 메일 목록에 있는지다.
//
// 목록에 없는 임시 메일은 거르지 못한다. false 라고 해서 회사 도메인이라는 뜻도 아니다.
func IsDisposableDomain(domain string) bool {
	for {
		if disposableDomains()[domain] {
			return true
		}
		_, parent, ok := strings.Cut(domain, ".")
		if !ok {
			return false
		}
		domain = parent
	}
}
