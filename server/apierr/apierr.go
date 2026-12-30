// Package apierr 는 API 오류 코드와 오류 값이다.
//
// 코드와 HTTP 상태는 api/openapi.yaml 의 ErrorCode 표를 그대로 옮긴 것이다
// (apierr_test.go 가 표와 맞는지 확인한다). 규칙(rules)과 서비스는 이 패키지의
// *Error 를 돌려주고, HTTP 층(httpapi)이 상태 코드와 본문으로 바꾼다.
package apierr

import (
	"errors"
	"net/http"
	"time"
)

// Code 는 바뀌지 않는 오류 코드다. 응답 본문의 error.code 로 나간다.
type Code string

// openapi.yaml ErrorCode 의 값들.
const (
	InvalidRequest           Code = "invalid_request"
	Unauthenticated          Code = "unauthenticated"
	ConsentRequired          Code = "consent_required"
	NotParticipant           Code = "not_participant"
	NotFound                 Code = "not_found"
	PhaseClosed              Code = "phase_closed"
	AlreadyResponded         Code = "already_responded"
	NoResponseNeeded         Code = "no_response_needed"
	QuotaExceeded            Code = "quota_exceeded"
	PhotoMinimum             Code = "photo_minimum"
	PhoneUnverified          Code = "phone_unverified"
	InviteInvalid            Code = "invite_invalid"
	NoAccount                Code = "no_account"
	AgeOutOfRange            Code = "age_out_of_range"
	AccountBanned            Code = "account_banned"
	ConsentOutdated          Code = "consent_outdated"
	SensitiveConsentRequired Code = "sensitive_consent_required"
	InvalidAnswer            Code = "invalid_answer"
	InvalidPhone             Code = "invalid_phone"
	NotCandidate             Code = "not_candidate"
	OnboardingIncomplete     Code = "onboarding_incomplete"
	PhotoInvalid             Code = "photo_invalid"
	PhotoUnavailable         Code = "photo_unavailable"
	FileTooLarge             Code = "file_too_large"
	RateLimited              Code = "rate_limited"
)

// 명세에 없는, 서버 사정으로 나가는 코드. 웹은 명세에 없는 코드를 'unknown' 으로
// 받고 message 를 그대로 보여 준다(web/src/api/errors.ts).
const (
	// Internal 은 예상하지 못한 오류(500)다. 원인은 로그에만 남기고 응답에는 넣지 않는다.
	Internal Code = "internal"
	// NotImplemented 는 아직 만들지 않은 API(501)다. 서버 뼈대 단계에서만 나간다.
	NotImplemented Code = "not_implemented"
)

type info struct {
	status  int
	message string
}

// table 은 코드별 HTTP 상태와 기본 문장(해요체)이다.
var table = map[Code]info{
	InvalidRequest:           {http.StatusBadRequest, "요청 형식이 맞지 않아요."},
	Unauthenticated:          {http.StatusUnauthorized, "로그인이 필요해요."},
	ConsentRequired:          {http.StatusForbidden, "필수 동의를 먼저 해 주세요."},
	NotParticipant:           {http.StatusForbidden, "이번 시즌 참가자가 아니에요."},
	NotFound:                 {http.StatusNotFound, "찾을 수 없어요."},
	PhaseClosed:              {http.StatusConflict, "지금은 할 수 없어요. 일정을 확인해 주세요."},
	AlreadyResponded:         {http.StatusConflict, "이미 답했어요."},
	NoResponseNeeded:         {http.StatusConflict, "따로 답하지 않아도 돼요."},
	QuotaExceeded:            {http.StatusConflict, "더 추가할 수 없어요."},
	PhotoMinimum:             {http.StatusConflict, "사진은 3장 이상 있어야 해요."},
	PhoneUnverified:          {http.StatusUnprocessableEntity, "휴대폰 인증을 다시 해 주세요."},
	InviteInvalid:            {http.StatusUnprocessableEntity, "쓸 수 없는 가입 링크예요."},
	NoAccount:                {http.StatusUnprocessableEntity, "이 번호로 가입한 계정이 없어요."},
	AgeOutOfRange:            {http.StatusUnprocessableEntity, "이번 시즌은 만 20~39세만 참가할 수 있어요."},
	AccountBanned:            {http.StatusUnprocessableEntity, "이용이 제한된 번호예요."},
	ConsentOutdated:          {http.StatusUnprocessableEntity, "동의서가 바뀌었어요. 다시 확인해 주세요."},
	SensitiveConsentRequired: {http.StatusUnprocessableEntity, "민감정보 동의가 필요해요."},
	InvalidAnswer:            {http.StatusUnprocessableEntity, "고를 수 없는 답이에요."},
	InvalidPhone:             {http.StatusUnprocessableEntity, "전화번호를 확인해 주세요."},
	NotCandidate:             {http.StatusUnprocessableEntity, "내 후보가 아니에요."},
	OnboardingIncomplete:     {http.StatusUnprocessableEntity, "참가 신청 단계가 남았어요."},
	PhotoInvalid:             {http.StatusUnprocessableEntity, "읽을 수 없는 사진이에요."},
	PhotoUnavailable:         {http.StatusUnprocessableEntity, "고른 사진을 볼 수 없게 됐어요. 사진을 다시 골라 주세요."},
	FileTooLarge:             {http.StatusRequestEntityTooLarge, "파일이 너무 커요. 10MB 이하로 올려 주세요."},
	RateLimited:              {http.StatusTooManyRequests, "잠시 뒤에 다시 해 주세요."},

	Internal:       {http.StatusInternalServerError, "잠시 뒤 다시 시도해 주세요."},
	NotImplemented: {http.StatusNotImplemented, "아직 준비 중인 기능이에요."},
}

// FieldError 는 어느 입력(또는 온보딩 단계)이 문제인지다. 응답의 error.fields 한 줄.
type FieldError struct {
	Field string `json:"field"`
	Code  string `json:"code"`
}

// Error 는 API 오류다. 값을 바꾸는 메서드는 복사본을 돌려준다.
type Error struct {
	Code    Code
	Message string
	Fields  []FieldError
	// RetryAfter 가 0 보다 크면 429 응답에 Retry-After(초, 올림) 헤더를 붙인다.
	RetryAfter time.Duration
}

// New 는 기본 문장을 단 오류를 만든다. 표에 없는 코드면 Internal 로 바꾼다.
func New(code Code) *Error {
	in, ok := table[code]
	if !ok {
		code, in = Internal, table[Internal]
	}
	return &Error{Code: code, Message: in.message}
}

func (e *Error) Error() string { return string(e.Code) + ": " + e.Message }

// Status 는 HTTP 상태 코드다.
func (e *Error) Status() int { return StatusOf(e.Code) }

// WithMessage 는 문장을 바꾼 복사본이다.
func (e *Error) WithMessage(msg string) *Error {
	c := e.clone()
	c.Message = msg
	return c
}

// WithField 는 fields 에 한 줄을 더한 복사본이다. code 가 비면 오류 코드를 쓴다.
func (e *Error) WithField(field, code string) *Error {
	c := e.clone()
	if code == "" {
		code = string(e.Code)
	}
	c.Fields = append(c.Fields, FieldError{Field: field, Code: code})
	return c
}

// WithRetryAfter 는 Retry-After 를 단 복사본이다.
func (e *Error) WithRetryAfter(d time.Duration) *Error {
	c := e.clone()
	c.RetryAfter = d
	return c
}

func (e *Error) clone() *Error {
	c := *e
	c.Fields = append([]FieldError(nil), e.Fields...)
	return &c
}

// StatusOf 는 코드의 HTTP 상태다. 모르는 코드면 500.
func StatusOf(code Code) int {
	if in, ok := table[code]; ok {
		return in.status
	}
	return http.StatusInternalServerError
}

// As 는 err 가 감싸고 있는 *Error 를 꺼낸다.
func As(err error) (*Error, bool) {
	var e *Error
	if errors.As(err, &e) {
		return e, true
	}
	return nil, false
}

// CodeOf 는 err 의 오류 코드다. *Error 가 아니면 빈 문자열, nil 이면 빈 문자열.
func CodeOf(err error) Code {
	if e, ok := As(err); ok {
		return e.Code
	}
	return ""
}

// Codes 는 표에 있는 모든 코드다(테스트와 문서용).
func Codes() []Code {
	out := make([]Code, 0, len(table))
	for c := range table {
		out = append(out, c)
	}
	return out
}
