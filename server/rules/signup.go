package rules

// ─── 0. 가입 ───────────────────────────────────────────────────────────
// 쓰는 곳: POST /auth/signup(나이), GET /me 와 모집 마감(회사 도메인).

import (
	"strings"
	"time"
)

// AdultAge 는 참가할 수 있는 만 나이다.
const AdultAge = 19

// Seoul 은 날짜를 셀 때 쓰는 시간대다.
var Seoul = func() *time.Location {
	loc, err := time.LoadLocation("Asia/Seoul")
	if err != nil {
		// tzdata 가 없는 환경에서도 돌도록. 한국은 서머타임이 없다.
		return time.FixedZone("KST", 9*60*60)
	}
	return loc
}()

// IsAdult 는 birth(생년월일, 날짜만 봄)에 태어난 사람이 now 에 만 AdultAge 세 이상인지다.
// 날짜는 한국 날짜로 센다. 생일 당일부터 한 살을 더하고, 2월 29일생은 평년에는 3월 1일부터다.
//
// 생년월일은 본인이 적은 값이다. 휴대폰 인증으로는 나이를 확인할 수 없으므로
// 이 함수가 true 여도 실제로 성인이라고 보장하지 않는다.
func IsAdult(birth, now time.Time) bool {
	y, m, d := birth.Date()
	ty, tm, td := now.In(Seoul).Date()
	adultDay := time.Date(y+AdultAge, m, d, 0, 0, 0, 0, Seoul)
	return !time.Date(ty, tm, td, 0, 0, 0, 0, Seoul).Before(adultDay)
}

// 누구나 만들 수 있는 메일의 도메인. 이 도메인이 같다고 같은 회사로 보지 않는다.
// 빠진 도메인이 있으면 서로 모르는 사람이 후보에서 빠질 수 있으므로, 보이는 대로 더한다.
var publicMailDomains = map[string]bool{
	"gmail.com": true, "googlemail.com": true,
	"naver.com": true, "hanmail.net": true, "daum.net": true, "kakao.com": true, "nate.com": true,
	"outlook.com": true, "outlook.kr": true, "hotmail.com": true, "live.com": true, "msn.com": true,
	"icloud.com": true, "me.com": true, "mac.com": true,
	"yahoo.com": true, "yahoo.co.kr": true, "proton.me": true, "protonmail.com": true,
}

// CompanyDomain 은 '같은 회사 빼기'에 쓸 메일 도메인이다(소문자).
// 누구나 쓰는 도메인이거나 메일 모양이 아니면 "" 를 돌려준다.
//
// 메일은 본인이 적은 값이고 확인하지 않는다. 같은 회사 사람을 덜 만나게 도울 뿐,
// 그 회사 사람이라는 증거가 아니다.
func CompanyDomain(email string) string {
	local, domain, ok := strings.Cut(strings.ToLower(strings.TrimSpace(email)), "@")
	if !ok || local == "" || !strings.Contains(domain, ".") || strings.Contains(domain, "@") || publicMailDomains[domain] {
		return ""
	}
	return domain
}
