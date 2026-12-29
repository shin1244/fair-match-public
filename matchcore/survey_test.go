package matchcore

// 설문 구조가 Compatible 에 그대로 들어가는지 확인한다.
//   - 조건 문항: 내 답은 선택지 번호. '꼭 맞아야 해요'를 켠 문항에만 허용 답 집합.
//   - 나이대: 내 답은 출생 연도, 허용 범위는 최소·최대 나이를 출생 연도로 바꾼 구간.
//   - 거리: 내 답은 지내는 시군구 번호, 허용 답은 거리 단계를 시군구 목록으로 바꾼 것.
//     '멀어도 좋아요'는 허용 답이 비어 있다(조건 없음).
// 시군구 번호와 이웃 관계 표는 호출하는 쪽에 있다. 코어는 숫자만 비교한다.

import "testing"

const (
	qBirthYear QuestionID = "birth_year"
	qDistrict  QuestionID = "district"
	qReligion  QuestionID = "religion"
)

// 시군구 번호 예: 11 강남구, 12 서초구(강남과 맞닿음), 13 송파구(강남과 맞닿음), 21 성남시 분당구
func setOf(values ...int) []Range {
	out := make([]Range, len(values))
	for i, v := range values {
		out[i] = Range{v, v}
	}
	return out
}

// ageToYears 는 2027년 시즌 기준 만 나이 범위를 출생 연도 구간으로 바꾼다.
// 나이가 많을수록 출생 연도가 작으므로 순서가 뒤집힌다.
func ageToYears(minAge, maxAge int) Range {
	return Range{Min: 2027 - maxAge, Max: 2027 - minAge}
}

func TestCompatible_설문구조(t *testing.T) {
	jun := Participant{ID: "m1", Gender: Male, Conditions: map[QuestionID]Condition{
		qBirthYear: {Value: 1996, Accept: []Range{ageToYears(27, 33)}},
		qDistrict:  {Value: 11, Accept: setOf(11, 12, 13)}, // 이웃 동네까지 괜찮아요
		qSmoke:     {Value: 0, Accept: setOf(0)},           // 꼭 맞아야 해요: 비흡연
		qReligion:  {Value: 2},                             // 스위치 꺼짐
	}}
	base := func() Participant {
		return Participant{ID: "w1", Gender: Female, Conditions: map[QuestionID]Condition{
			qBirthYear: {Value: 1998, Accept: []Range{ageToYears(26, 35)}},
			qDistrict:  {Value: 12}, // 멀어도 좋아요: 허용 답 없음
			qSmoke:     {Value: 0},
			qReligion:  {Value: 1},
		}}
	}

	if !Compatible(jun, base()) {
		t.Error("모든 조건을 통과하는 경우입니다")
	}

	far := base()
	far.Conditions[qDistrict] = Condition{Value: 21}
	if Compatible(jun, far) {
		t.Error("분당구는 m1 의 거리 범위 밖입니다")
	}

	young := base()
	young.Conditions[qBirthYear] = Condition{Value: 2001, Accept: []Range{ageToYears(19, 40)}}
	if Compatible(jun, young) {
		t.Error("2001년생(만 26세)은 m1 의 27~33세 범위 밖입니다")
	}

	strict := base()
	strict.Conditions[qReligion] = Condition{Value: 1, Accept: setOf(1)} // 같은 종교만
	if Compatible(jun, strict) {
		t.Error("w1 이 종교 스위치를 켰고 m1 의 답이 허용 답 밖입니다")
	}

	// 스위치를 끈 문항도 답은 넣어야 한다. 빠지면 그 문항 스위치를 켠 사람에게
	// 걸러진다. 종교처럼 답하지 않을 수 있는 문항은 이 규칙을 정해야 한다.
	silent := jun
	silent.Conditions = map[QuestionID]Condition{
		qBirthYear: jun.Conditions[qBirthYear],
		qDistrict:  jun.Conditions[qDistrict],
		qSmoke:     jun.Conditions[qSmoke],
	}
	if Compatible(silent, strict) {
		t.Error("종교에 답하지 않은 사람은 종교 스위치를 켠 사람에게 걸러집니다")
	}
	if !Compatible(silent, base()) {
		t.Error("종교 스위치를 켜지 않은 사람과는 종교 답이 없어도 통과입니다")
	}
}
