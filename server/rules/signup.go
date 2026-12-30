package rules

// ─── 0. 가입 ───────────────────────────────────────────────────────────
// 쓰는 곳: POST /auth/signup(나이). 회사 메일은 mail.go 에 있다.

import "time"

// 시즌 1 에 가입할 수 있는 만 나이(양 끝 포함). 20대와 30대만 모집한다.
// 다음 시즌에 범위를 바꾸더라도 RecruitAgeMin 은 19 보다 낮추지 않는다(만 19세 이상만 참가).
const (
	RecruitAgeMin = 20
	RecruitAgeMax = 39
)

// Seoul 은 날짜를 셀 때 쓰는 시간대다.
var Seoul = func() *time.Location {
	loc, err := time.LoadLocation("Asia/Seoul")
	if err != nil {
		// tzdata 가 없는 환경에서도 돌도록. 한국은 서머타임이 없다.
		return time.FixedZone("KST", 9*60*60)
	}
	return loc
}()

// AgeOn 은 birth(생년월일, 날짜만 봄)에 태어난 사람의 now 기준 만 나이다.
// 날짜는 한국 날짜로 센다. 생일 당일부터 한 살을 더하고, 2월 29일생은 평년에는 3월 1일부터다.
func AgeOn(birth, now time.Time) int {
	y, m, d := birth.Date()
	ty, tm, td := now.In(Seoul).Date()
	age := ty - y
	if tm < m || (tm == m && td < d) {
		age--
	}
	return age
}

// CanRecruit 는 birth 에 태어난 사람이 now 에 모집하는 나이(RecruitAgeMin..RecruitAgeMax)인지다.
//
// 생년월일은 본인이 적은 값이다. 휴대폰 인증으로는 나이를 확인할 수 없으므로
// 이 함수가 true 여도 실제 나이를 보장하지 않는다.
func CanRecruit(birth, now time.Time) bool {
	age := AgeOn(birth, now)
	return RecruitAgeMin <= age && age <= RecruitAgeMax
}

// SensitiveQuestions 는 민감정보(종교)를 묻는 설문 문항의 키다. 답하려면 sensitive 동의가 있어야 하고,
// 동의를 철회하면 답을 지운다.
var SensitiveQuestions = []string{"religion"}
