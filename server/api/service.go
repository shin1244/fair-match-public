package api

import "context"

// Caller 는 로그인한 요청의 주인이다. 인증 미들웨어가 Service.Authenticate 로 만든다.
type Caller struct {
	UserID string
	// SessionToken 은 이 요청에 쓴 세션 토큰 원문이다. 로그아웃할 때 그 세션만 끝내는 데 쓴다.
	SessionToken string
	// ViaCookie 는 웹 쿠키로 인증했는지다(앱 Bearer 면 false).
	ViaCookie bool
}

// Service 는 공개 API 의 작업 전부다. 메서드 하나가 openapi.yaml 의 operationId 하나다
// (Authenticate 만 예외로, 인증 미들웨어가 부른다).
//
// HTTP 층(httpapi)이 하는 일은 여기까지다: 경로 값의 형식 확인(틀리면 404),
// 본문 JSON 읽기(틀리면 400), 인증 헤더와 쿠키, CSRF 헤더, 응답 상태 코드와 JSON.
// 본문 값이 규칙에 맞는지, 단계와 마감, 권한, DB 는 모두 Service 가 판단한다.
//
// 오류는 *apierr.Error 로 돌려준다. 그 밖의 오류는 500 internal 로 나가고 원인은 로그에만 남는다.
// 응답 구조체의 required 슬라이스는 nil 이 아니라 빈 슬라이스여야 한다.
type Service interface {
	// Authenticate 는 세션 토큰 원문으로 사용자를 찾는다. 없거나 끝난 세션이면
	// apierr.Unauthenticated. viaCookie 는 Caller 에 그대로 담는다.
	Authenticate(ctx context.Context, token string, viaCookie bool) (Caller, error)

	// ─── 시즌과 공개 자료 (로그인 없이) ───
	GetCurrentSeason(ctx context.Context) (*Season, error)
	ListRegions(ctx context.Context) (*RegionList, error)
	GetRegionReach(ctx context.Context, regionCode string) (*RegionReach, error)
	ListCurrentConsents(ctx context.Context) (*ConsentList, error)
	GetInvite(ctx context.Context, code string) (*InvitePublic, error)

	// ─── 인증 ───
	StartEmailChallenge(ctx context.Context, in EmailStartRequest) (*EmailStartResponse, error)
	// VerifyEmailChallenge 는 AuthResult.SessionToken 과 SessionExpiresAt 을 항상 채운다.
	// client 가 web 이면 HTTP 층이 토큰을 쿠키로 옮기고 본문에서 지운다.
	VerifyEmailChallenge(ctx context.Context, in EmailVerifyRequest) (*AuthResult, error)
	Logout(ctx context.Context, c Caller) error
	StartIdentityVerification(ctx context.Context, c Caller) (*IdentityStartResponse, error)
	CompleteIdentityVerification(ctx context.Context, c Caller, in IdentityCompleteRequest) (*Me, error)
	AgreeConsents(ctx context.Context, c Caller, in ConsentRequest) (*Me, error)
	WithdrawSensitiveConsent(ctx context.Context, c Caller) error

	// ─── 계정, 프로필, 사진 ───
	GetMe(ctx context.Context, c Caller) (*Me, error)
	UpdateMe(ctx context.Context, c Caller, in MePatch) (*Me, error)
	DeleteMe(ctx context.Context, c Caller) error
	ExportMyData(ctx context.Context, c Caller) (map[string]any, error)
	GetProfile(ctx context.Context, c Caller) (*Profile, error)
	PutProfile(ctx context.Context, c Caller, in ProfileInput) (*Profile, error)
	PutContact(ctx context.Context, c Caller, in Contact) (*Profile, error)
	ListPhotos(ctx context.Context, c Caller) (*PhotoList, error)
	UploadPhoto(ctx context.Context, c Caller, in PhotoUpload) (*Photo, error)
	ReorderPhotos(ctx context.Context, c Caller, in PhotoOrder) (*PhotoList, error)
	DeletePhoto(ctx context.Context, c Caller, photoID string) error

	// ─── 시즌 참가(온보딩) ───
	// JoinSeason 은 새로 참가했으면 created true(201), 이미 참가 중이면 false(200)다.
	JoinSeason(ctx context.Context, c Caller, seasonID int) (entry *Entry, created bool, err error)
	GetEntry(ctx context.Context, c Caller, seasonID int) (*Entry, error)
	UpdateEntry(ctx context.Context, c Caller, seasonID int, in EntryPatch) (*Entry, error)
	CancelEntry(ctx context.Context, c Caller, seasonID int) error
	CompleteEntry(ctx context.Context, c Caller, seasonID int) (*Entry, error)
	GetSurvey(ctx context.Context, c Caller, seasonID int) (*SurveyQuestionList, error)
	GetSurveyAnswers(ctx context.Context, c Caller, seasonID int) (*SurveyAnswerList, error)
	PutSurveyAnswer(ctx context.Context, c Caller, seasonID int, questionKey string, in SurveyAnswerInput) (*SurveyAnswer, error)
	DeleteSurveyAnswer(ctx context.Context, c Caller, seasonID int, questionKey string) error
	ListExclusions(ctx context.Context, c Caller, seasonID int) (*ExclusionList, error)
	AddExclusion(ctx context.Context, c Caller, seasonID int, in PhoneInput) (*Exclusion, error)
	DeleteExclusion(ctx context.Context, c Caller, seasonID int, exclusionID int64) error
	ListCrushes(ctx context.Context, c Caller, seasonID int) (*CrushList, error)
	PutCrush(ctx context.Context, c Caller, seasonID, position int, in PhoneInput) (*Crush, error)
	DeleteCrush(ctx context.Context, c Caller, seasonID, position int) error

	// ─── 후보, 관심, 순위 ───
	ListCandidates(ctx context.Context, c Caller, seasonID int) (*CandidateList, error)
	GetCandidate(ctx context.Context, c Caller, seasonID int, userID string) (*CandidateDetail, error)
	MarkCandidateViewed(ctx context.Context, c Caller, seasonID int, userID string) error
	GetInterest(ctx context.Context, c Caller, seasonID int) (*Interest, error)
	PutInterest(ctx context.Context, c Caller, seasonID int, in InterestInput) (*Interest, error)
	DeleteInterest(ctx context.Context, c Caller, seasonID int) error
	GetRanking(ctx context.Context, c Caller, seasonID int) (*Ranking, error)
	PutRanking(ctx context.Context, c Caller, seasonID int, in RankingInput) (*Ranking, error)

	// ─── 매칭 결과 ───
	GetMyMatch(ctx context.Context, c Caller, seasonID int) (*MyMatch, error)
	RespondToMatch(ctx context.Context, c Caller, matchID int64, in MatchResponseInput) (*MyMatch, error)
	GetFeedback(ctx context.Context, c Caller, matchID int64) (*Feedback, error)
	PutFeedback(ctx context.Context, c Caller, matchID int64, in FeedbackInput) (*Feedback, error)

	// ─── 초대 ───
	GetInviteOverview(ctx context.Context, c Caller, seasonID int) (*InviteOverview, error)
	CreateInvite(ctx context.Context, c Caller, seasonID int, in InviteCreateInput) (*Invite, error)
	RevokeInvite(ctx context.Context, c Caller, seasonID int, code string) error

	// ─── 신고 ───
	CreateReport(ctx context.Context, c Caller, in ReportInput) (*Report, error)
	ListMyReports(ctx context.Context, c Caller) (*ReportList, error)
}
