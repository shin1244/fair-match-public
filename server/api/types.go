// Package api 는 api/openapi.yaml 의 요청·응답 모양(Go 구조체)과 서버가 해야 할
// 작업 목록(Service 인터페이스)이다.
//
// 구조체는 명세의 스키마 이름을 그대로 따른다. 필드가 명세와 어긋나면
// contract_test.go 가 실패한다(웹의 목 서버와 생성 타입도 같은 명세에서 나온다).
//
// 규칙
//   - required 이고 null 이 될 수 있는 값은 포인터(또는 슬라이스)이고 omitempty 가 없다. nil 이면 null 로 나간다.
//   - required 이고 null 이 될 수 없는 슬라이스는 nil 대신 빈 슬라이스를 넣는다([] 로 나가야 한다).
//   - required 가 아닌 값만 omitempty 를 단다.
//   - json:"-" 필드는 명세에 없는, 서버 안에서만 쓰는 값이다.
package api

import "time"

// ─── 시즌과 공개 자료 ─────────────────────────────────────────────────────

type Season struct {
	ID          int            `json:"id"`
	Name        string         `json:"name"`
	Phase       string         `json:"phase"` // recruiting, browsing, ranking, announced, closed
	CandidatesK int            `json:"candidates_k"`
	RecruitArea *RecruitArea   `json:"recruit_area"` // 없으면 null
	InvitesOpen bool           `json:"invites_open"` // 참가자가 친구를 초대할 수 있는지
	RegionScope []SidoScope    `json:"region_scope"`
	Schedule    SeasonSchedule `json:"schedule"`
	Stats       SeasonStats    `json:"stats"`
}

// RecruitArea 는 모집 지역이다. 위치 확인은 클라이언트가 기기 안에서 하고 좌표를 서버로 보내지 않는다.
type RecruitArea struct {
	Name  string     `json:"name"`
	Zones []AreaZone `json:"zones"`
}

type AreaZone struct {
	Name      string  `json:"name"`
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
	RadiusM   int     `json:"radius_m"`
}

type SidoScope struct {
	SidoCode string `json:"sido_code"`
	SidoName string `json:"sido_name"`
}

type SeasonSchedule struct {
	RecruitEndsAt  time.Time `json:"recruit_ends_at"`
	InterestEndsAt time.Time `json:"interest_ends_at"`
	RankEndsAt     time.Time `json:"rank_ends_at"`
	AnnounceAt     time.Time `json:"announce_at"`
	AcceptEndsAt   time.Time `json:"accept_ends_at"`
	RematchAt      time.Time `json:"rematch_at"`
	PurgeAt        time.Time `json:"purge_at"`
}

type SeasonStats struct {
	Participants     int      `json:"participants"`
	Women            int      `json:"women"`
	Men              int      `json:"men"`
	ExpectedMatchPct *float64 `json:"expected_match_pct"`
}

type Region struct {
	Code      string `json:"code"`
	SidoName  string `json:"sido_name"`
	Name      string `json:"name"`
	ShortName string `json:"short_name"`
}

// RegionList 는 GET /regions 의 응답이다.
type RegionList struct {
	Regions []Region `json:"regions"`
}

type RegionReach struct {
	Origin Region       `json:"origin"`
	Levels []ReachLevel `json:"levels"`
}

type ReachLevel struct {
	Level      int      `json:"level"`
	Label      string   `json:"label"`
	AllRegions bool     `json:"all_regions"`
	Regions    []Region `json:"regions"`
}

type ConsentDocument struct {
	Kind     string `json:"kind"` // terms, privacy, sensitive
	Version  string `json:"version"`
	Title    string `json:"title"`
	URL      string `json:"url"`
	Required bool   `json:"required"`
}

// ConsentList 는 GET /consents/current 의 응답이다.
type ConsentList struct {
	Documents []ConsentDocument `json:"documents"`
}

type InvitePublic struct {
	Valid  bool         `json:"valid"`
	Gender string       `json:"gender"`
	Season InviteSeason `json:"season"`
}

type InviteSeason struct {
	ID            int       `json:"id"`
	Name          string    `json:"name"`
	RecruitEndsAt time.Time `json:"recruit_ends_at"`
}

// ─── 인증 ─────────────────────────────────────────────────────────────────

type EmailStartRequest struct {
	Email      string `json:"email"`
	Intent     string `json:"intent"`                // signup, login
	Route      string `json:"route,omitempty"`       // work, school, invite, area
	InviteCode string `json:"invite_code,omitempty"` // route 가 invite 일 때
}

type EmailStartResponse struct {
	ChallengeID        string        `json:"challenge_id"`
	ExpiresAt          time.Time     `json:"expires_at"`
	ResendAfterSeconds int           `json:"resend_after_seconds"`
	Organization       *Organization `json:"organization,omitempty"`
}

type EmailVerifyRequest struct {
	ChallengeID string `json:"challenge_id"`
	Code        string `json:"code"`
	Client      string `json:"client"` // web, app
}

type AuthResult struct {
	Me      Me   `json:"me"`
	Created bool `json:"created"`
	// SessionToken 은 서비스가 항상 채운다. client 가 web 이면 HTTP 층이 쿠키로 옮기고
	// 본문에서는 지운다(명세: 웹은 쿠키로만 받음).
	SessionToken string `json:"session_token,omitempty"`
	// SessionExpiresAt 은 쿠키의 만료 시각이다. 본문에는 나가지 않는다.
	SessionExpiresAt time.Time `json:"-"`
}

type IdentityStartResponse struct {
	VerificationID string         `json:"verification_id"`
	Provider       string         `json:"provider"`
	Params         map[string]any `json:"params"`
}

type IdentityCompleteRequest struct {
	VerificationID string         `json:"verification_id"`
	ProviderResult map[string]any `json:"provider_result"`
}

type ConsentRequest struct {
	Items []ConsentItem `json:"items"`
}

type ConsentItem struct {
	Kind    string `json:"kind"`
	Version string `json:"version"`
}

// ─── 계정 ─────────────────────────────────────────────────────────────────

type Organization struct {
	Kind string `json:"kind"` // company, school
	Name string `json:"name"`
}

type Me struct {
	ID           string        `json:"id"`
	Email        string        `json:"email"`
	Route        string        `json:"route"`
	Organization *Organization `json:"organization"`
	Identity     MeIdentity    `json:"identity"`
	Consents     []MeConsent   `json:"consents"`
	NotifyEmail  bool          `json:"notify_email"`
	CreatedAt    time.Time     `json:"created_at"`
}

type MeIdentity struct {
	Verified  bool    `json:"verified"`
	Gender    *string `json:"gender"`
	BirthYear *int    `json:"birth_year"`
}

type MeConsent struct {
	Kind     string    `json:"kind"`
	Version  string    `json:"version"`
	AgreedAt time.Time `json:"agreed_at"`
}

type MePatch struct {
	NotifyEmail *bool `json:"notify_email,omitempty"`
}

type Profile struct {
	DisplayName *string  `json:"display_name"`
	HeightCM    *int     `json:"height_cm"`
	BodyType    *string  `json:"body_type"`
	Intro       *string  `json:"intro"`
	Headline    *string  `json:"headline"`
	Contact     *Contact `json:"contact"`
}

type ProfileInput struct {
	DisplayName string  `json:"display_name"`
	HeightCM    int     `json:"height_cm"`
	BodyType    string  `json:"body_type"`
	Intro       string  `json:"intro"`
	Headline    *string `json:"headline,omitempty"`
}

type Contact struct {
	Kind  string `json:"kind"` // phone, kakao, instagram, other
	Value string `json:"value"`
}

type PhotoRef struct {
	ID           string    `json:"id"`
	URL          string    `json:"url"`
	URLExpiresAt time.Time `json:"url_expires_at"`
	Width        int       `json:"width"`
	Height       int       `json:"height"`
}

type Photo struct {
	PhotoRef
	Position int `json:"position"` // 1 이 대표 사진
}

type PhotoList struct {
	Photos []Photo `json:"photos"`
}

type PhotoOrder struct {
	PhotoIDs []string `json:"photo_ids"`
}

// PhotoUpload 는 POST /me/photos 의 multipart 파일 부분이다(명세의 스키마가 아님).
type PhotoUpload struct {
	Data []byte
	// ContentType 은 클라이언트가 보낸 값이다. 믿지 말고 Data 로 다시 확인한다.
	ContentType string
	Filename    string
}

// ─── 참가 ─────────────────────────────────────────────────────────────────

type Entry struct {
	SeasonID       int                `json:"season_id"`
	Status         string             `json:"status"` // onboarding, ready, waitlisted, cancelled, removed
	Gender         string             `json:"gender"`
	Age            EntryAge           `json:"age"`
	Location       EntryLocation      `json:"location"`
	ExcludeSameOrg bool               `json:"exclude_same_org"`
	RematchOptIn   bool               `json:"rematch_opt_in"`
	Onboarding     OnboardingProgress `json:"onboarding"`
	Progress       *EntryProgress     `json:"progress"`
}

type EntryAge struct {
	BirthYearMin *int `json:"birth_year_min"`
	BirthYearMax *int `json:"birth_year_max"`
}

type EntryLocation struct {
	Region        *Region `json:"region"`
	DistanceLevel *int    `json:"distance_level"`
}

type OnboardingProgress struct {
	Missing  []string `json:"missing"`
	Complete bool     `json:"complete"`
}

type EntryProgress struct {
	Candidates       int  `json:"candidates"`
	Viewed           int  `json:"viewed"`
	InterestSent     bool `json:"interest_sent"`
	RankingSubmitted bool `json:"ranking_submitted"`
	RankingCount     int  `json:"ranking_count"`
}

// EntryPatch 는 보낸 필드만 바꾼다. 나이대는 null(제한 없음)로 바꿀 수 있어서
// "안 보냄"과 "null" 을 구분하는 Nullable 이다.
type EntryPatch struct {
	BirthYearMin   Nullable[int] `json:"birth_year_min,omitzero"`
	BirthYearMax   Nullable[int] `json:"birth_year_max,omitzero"`
	RegionCode     *string       `json:"region_code,omitempty"`
	DistanceLevel  *int          `json:"distance_level,omitempty"`
	ExcludeSameOrg *bool         `json:"exclude_same_org,omitempty"`
	RematchOptIn   *bool         `json:"rematch_opt_in,omitempty"`
}

type SurveyQuestion struct {
	Key       string         `json:"key"`
	Position  int            `json:"position"`
	Kind      string         `json:"kind"` // condition, conversation
	Sensitive bool           `json:"sensitive"`
	Prompt    string         `json:"prompt"`
	Options   []SurveyOption `json:"options"`
}

type SurveyOption struct {
	Value int    `json:"value"`
	Label string `json:"label"`
	Tag   string `json:"tag,omitempty"`
}

// SurveyQuestionList 는 GET /seasons/{id}/survey 의 응답이다.
type SurveyQuestionList struct {
	Questions []SurveyQuestion `json:"questions"`
}

type SurveyAnswerInput struct {
	Value     int   `json:"value"`
	MustMatch bool  `json:"must_match"`
	Accept    []int `json:"accept"`
	Hidden    bool  `json:"hidden,omitempty"`
}

type SurveyAnswer struct {
	QuestionKey string `json:"question_key"`
	Value       int    `json:"value"`
	MustMatch   bool   `json:"must_match"`
	Accept      []int  `json:"accept"`
	Hidden      bool   `json:"hidden"`
}

// SurveyAnswerList 는 GET /seasons/{id}/entry/survey 의 응답이다.
type SurveyAnswerList struct {
	Answers []SurveyAnswer `json:"answers"`
}

type PhoneInput struct {
	Phone string `json:"phone"`
}

type Exclusion struct {
	ID        int64     `json:"id"`
	PhoneHint string    `json:"phone_hint"`
	CreatedAt time.Time `json:"created_at"`
}

// ExclusionList 는 GET /seasons/{id}/entry/exclusions 의 응답이다.
type ExclusionList struct {
	ExcludeSameOrg bool        `json:"exclude_same_org"`
	Items          []Exclusion `json:"items"`
}

type Crush struct {
	Position  int    `json:"position"`
	PhoneHint string `json:"phone_hint"`
}

// CrushList 는 GET /seasons/{id}/entry/crushes 의 응답이다.
type CrushList struct {
	Items []Crush `json:"items"`
}

// ─── 후보, 관심, 순위 ─────────────────────────────────────────────────────

type CommonAnswer struct {
	QuestionKey string `json:"question_key"`
	Tag         string `json:"tag"`
}

type CandidateSummary struct {
	UserID       string   `json:"user_id"`
	DisplayOrder int      `json:"display_order"`
	DisplayName  string   `json:"display_name"`
	HeightCM     int      `json:"height_cm"`
	BodyType     string   `json:"body_type"`
	BirthYear    int      `json:"birth_year"`
	RegionName   string   `json:"region_name"`
	Headline     *string  `json:"headline"`
	CoverPhoto   PhotoRef `json:"cover_photo"`
	Viewed       bool     `json:"viewed"`
	InterestToMe *bool    `json:"interest_to_me"` // 관심 마감 전에는 null
}

type CandidateList struct {
	Candidates  []CandidateSummary `json:"candidates"`
	ViewedCount int                `json:"viewed_count"`
	Deadline    time.Time          `json:"deadline"`
}

type CandidateDetail struct {
	CandidateSummary
	Intro         string         `json:"intro"`
	Photos        []PhotoRef     `json:"photos"`
	CommonAnswers []CommonAnswer `json:"common_answers"`
}

type Interest struct {
	ToUserID      *string   `json:"to_user_id"`
	EditableUntil time.Time `json:"editable_until"`
}

// InterestInput 은 PUT /seasons/{id}/interest 의 본문이다.
type InterestInput struct {
	ToUserID string `json:"to_user_id"`
}

type Ranking struct {
	CandidateIDs  []string   `json:"candidate_ids"`
	SubmittedAt   *time.Time `json:"submitted_at"`
	EditableUntil time.Time  `json:"editable_until"`
}

type RankingInput struct {
	CandidateIDs []string `json:"candidate_ids"`
}

// ─── 매칭 ─────────────────────────────────────────────────────────────────

type MyMatch struct {
	Status  string       `json:"status"` // waiting, respond, waiting_partner, connected, not_connected, unmatched
	Round   int          `json:"round"`
	Match   *MatchDetail `json:"match"`
	Rematch *RematchInfo `json:"rematch"`
}

type RematchInfo struct {
	ScheduledAt time.Time `json:"scheduled_at"`
	OptedIn     bool      `json:"opted_in"`
}

type MatchDetail struct {
	ID                  int64          `json:"id"`
	Kind                string         `json:"kind"` // mutual, ranked
	Partner             PartnerProfile `json:"partner"`
	MyResponse          *string        `json:"my_response"` // accepted, declined, no_response, null
	AcceptDeadline      *time.Time     `json:"accept_deadline"`
	Contact             *Contact       `json:"contact"`
	RevealedAt          *time.Time     `json:"revealed_at"`
	FeedbackAvailableAt *time.Time     `json:"feedback_available_at,omitempty"`
}

type PartnerProfile struct {
	UserID        string         `json:"user_id"`
	DisplayName   string         `json:"display_name"`
	HeightCM      int            `json:"height_cm"`
	BodyType      string         `json:"body_type"`
	BirthYear     int            `json:"birth_year"`
	RegionName    string         `json:"region_name"`
	Headline      *string        `json:"headline"`
	Intro         string         `json:"intro"`
	Photos        []PhotoRef     `json:"photos"`
	CommonAnswers []CommonAnswer `json:"common_answers"`
}

// MatchResponseInput 은 POST /matches/{id}/response 의 본문이다.
type MatchResponseInput struct {
	Response string `json:"response"` // accept, decline
}

type Feedback struct {
	AvailableAt time.Time          `json:"available_at"`
	Questions   []FeedbackQuestion `json:"questions"`
	Answers     []FeedbackAnswer   `json:"answers"`
}

type FeedbackQuestion struct {
	Key     string           `json:"key"`
	Prompt  string           `json:"prompt"`
	Kind    string           `json:"kind"` // choice, text
	Options []FeedbackOption `json:"options,omitempty"`
}

type FeedbackOption struct {
	Value int    `json:"value"`
	Label string `json:"label"`
}

type FeedbackAnswer struct {
	QuestionKey string  `json:"question_key"`
	Value       *int    `json:"value,omitempty"`
	Text        *string `json:"text,omitempty"`
}

// FeedbackInput 은 PUT /matches/{id}/feedback 의 본문이다.
type FeedbackInput struct {
	Answers []FeedbackAnswer `json:"answers"`
}

// ─── 초대 ─────────────────────────────────────────────────────────────────

type Invite struct {
	Code      string    `json:"code"`
	URL       string    `json:"url"`
	Gender    string    `json:"gender"`
	Status    string    `json:"status"` // open, claimed, redeemed, revoked
	CreatedAt time.Time `json:"created_at"`
}

type InviteOverview struct {
	ShortageGender *string       `json:"shortage_gender"`
	Quotas         []InviteQuota `json:"quotas"`
	Invites        []Invite      `json:"invites"`
	InvitedCount   int           `json:"invited_count"`
}

type InviteQuota struct {
	Gender    string `json:"gender"`
	Limit     int    `json:"limit"`
	Remaining int    `json:"remaining"`
}

// InviteCreateInput 은 POST /seasons/{id}/invites 의 본문이다.
type InviteCreateInput struct {
	Gender string `json:"gender"`
}

// ─── 신고 ─────────────────────────────────────────────────────────────────

type ReportInput struct {
	SeasonID     int    `json:"season_id"`
	TargetUserID string `json:"target_user_id"`
	Reason       string `json:"reason"` // photo, fake_profile, abusive, no_show, other
	Detail       string `json:"detail,omitempty"`
	Block        bool   `json:"block"`
}

type Report struct {
	ID                int64     `json:"id"`
	TargetDisplayName *string   `json:"target_display_name"`
	Reason            string    `json:"reason"`
	Block             bool      `json:"block"`
	Status            string    `json:"status"` // open, reviewing, actioned, dismissed
	CreatedAt         time.Time `json:"created_at"`
}

// ReportList 는 GET /me/reports 의 응답이다.
type ReportList struct {
	Reports []Report `json:"reports"`
}
