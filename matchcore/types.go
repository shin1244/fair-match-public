package matchcore

import "errors"

// ID 는 참가자 식별자다. 코어는 값을 해석하지 않고 비교와 정렬에만 쓴다.
type ID string

// Gender 는 시즌 1의 두 집단이다.
type Gender uint8

const (
	Male Gender = iota + 1
	Female
)

// Pair 는 남성 한 명과 여성 한 명의 쌍이다.
// []Pair 를 돌려주는 함수는 모두 M, W 오름차순으로 정렬해 돌려준다.
type Pair struct {
	M, W ID
}

// QuestionID 는 하드 조건 문항의 식별자다. 예: "age", "region".
type QuestionID string

// Range 는 양 끝을 포함하는 정수 구간이다. 선택지 하나는 Min == Max 로 적는다.
type Range struct {
	Min, Max int
}

// Condition 은 하드 조건 문항 하나에 대한 답이다.
type Condition struct {
	// Value 는 내 답이다. 나이 같은 수치는 그대로, 선택형은 선택지 번호를 넣는다.
	Value int
	// Accept 는 상대의 답으로 허용하는 구간들이다. 비어 있으면 상관없다는 뜻이다.
	Accept []Range
}

// Participant 는 순위 제출 전 단계의 입력이다.
type Participant struct {
	ID     ID
	Gender Gender
	// Conditions 는 하드 조건 문항에 대한 답이다. 대화 거리용 문항은 넣지 않는다.
	Conditions map[QuestionID]Condition
	// Excluded 는 매칭되면 안 되는 사람이다. 지인 제외 목록, 같은 회사 제외,
	// 초대한 사람과 초대받은 사람 관계를 호출하는 쪽이 ID 로 풀어서 넣는다.
	// 한쪽만 적어도 양쪽에 적용된다.
	Excluded []ID
	// Crushes 는 이미 아는 사람 중 호감이 있는 사람이다. 앞이 더 선호하는
	// 사람이고 최대 MaxCrushes 명이다.
	Crushes []ID
}

const (
	// DefaultCandidates 는 한 사람에게 배정하는 후보 수다.
	DefaultCandidates = 8
	// MaxCrushes 는 상호 호감 후보로 적을 수 있는 최대 인원이다.
	MaxCrushes = 3
)

// Market 은 안정 매칭의 입력이다.
type Market struct {
	// Men, Women 은 이 시장에 참여하는 사람이다. 순위를 내지 않은 사람도 넣는다.
	Men, Women []ID
	// Rankings 는 각자가 낸 순위다. 앞이 1순위다. 만나고 싶지 않은 상대는
	// 빠져 있다. 키가 없거나 목록이 비어 있으면 아무도 고르지 않은 것이다.
	//
	// 두 사람이 서로의 목록에 모두 있을 때만 맺어질 수 있다.
	Rankings map[ID][]ID
}

// Rule 은 여러 안정 매칭 가운데 어느 것을 고를지 정한다.
// 어느 규칙이든 매칭되는 사람의 집합은 같다(McVitie & Wilson 1970).
type Rule uint8

const (
	// MenPropose 는 남성이 제안하는 지연 수락이다. 남성에게 최적이다.
	MenPropose Rule = iota + 1
	// WomenPropose 는 여성이 제안하는 지연 수락이다. 여성에게 최적이다.
	WomenPropose
	// Egalitarian 은 전체 순위 합, 쌍별 큰 순위의 합 순으로 최소화한 안정 매칭이다.
	Egalitarian
)

// Matching 은 매칭 결과다.
type Matching struct {
	// Pairs 는 맺어진 쌍이다. M, W 오름차순.
	Pairs []Pair
	// Unmatched 는 짝이 없는 사람이다. ID 오름차순.
	Unmatched []ID
}

// Response 는 매칭 발표 뒤 한 사람의 응답이다.
type Response uint8

const (
	Accepted Response = iota + 1
	Declined
	// NoResponse 는 수락 마감까지 응답하지 않은 것이다.
	NoResponse
)

// Outcome 은 발표된 쌍 하나에 대한 양쪽의 응답이다.
type Outcome struct {
	Pair Pair
	M, W Response
}

// 오류는 errors.Is 로 구분한다. 감싸서 돌려줘도 된다.
var (
	ErrDuplicateID    = errors.New("matchcore: 같은 ID가 두 번 나왔습니다")
	ErrUnknownID      = errors.New("matchcore: 알 수 없는 ID입니다")
	ErrInvalidGender  = errors.New("matchcore: 성별 값이 잘못됐습니다")
	ErrTooManyCrushes = errors.New("matchcore: 상호 호감 후보가 너무 많습니다")
	ErrInvalidK       = errors.New("matchcore: 후보 수는 1 이상이어야 합니다")
	ErrNotCandidate   = errors.New("matchcore: 후보가 아닌 사람을 순위에 넣었습니다")
	ErrDuplicateRank  = errors.New("matchcore: 같은 사람을 순위에 두 번 넣었습니다")
	ErrInvalidMarket  = errors.New("matchcore: 시장 입력이 잘못됐습니다")
	ErrInvalidRule    = errors.New("matchcore: 알 수 없는 매칭 규칙입니다")
)
