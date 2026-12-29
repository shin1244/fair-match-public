// Package rules converts season entries into candidates and runs ranked matching.
package rules

// Gender 는 가입할 때 본인이 고른 성별이다(DB 의 'male', 'female').
type Gender string

const (
	Male   Gender = "male"
	Female Gender = "female"
)

// MatchKind 는 matches.kind 다.
type MatchKind string

const (
	// KindMutual 은 서로 '만나고 싶었던 사람'으로 적어 모집 마감 때 확정된 쌍이다. 수락 단계가 없다.
	KindMutual MatchKind = "mutual"
	// KindRanked 는 순위로 맺어진 쌍이다. 둘 다 수락해야 연락처가 열린다.
	KindRanked MatchKind = "ranked"
)

// Response 는 matches.man_response, woman_response 값이다. "" 는 아직 답하지 않은 것(NULL)이다.
type Response string

const (
	Accepted   Response = "accepted"
	Declined   Response = "declined"
	NoResponse Response = "no_response" // 수락 마감까지 답하지 않음(배치가 적음)
)
