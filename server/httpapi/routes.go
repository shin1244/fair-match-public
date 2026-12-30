package httpapi

import (
	"net/http"
	"regexp"

	"github.com/shin1244/fair-match-public/server/api"
	"github.com/shin1244/fair-match-public/server/apierr"
)

// route 는 openapi.yaml 의 작업 하나다. routes_test.go 가 명세와 맞춰 본다.
type route struct {
	method, path string // Prefix 뒤의 경로. 명세와 같은 {이름} 문법
	operationID  string
	public       bool // 명세의 security: [] (로그인 없이)
	status       int  // 성공 상태 코드
	// run 이 돌려준 값이 응답 본문이다. nil 이면 본문이 없다.
	run func(s *server, w http.ResponseWriter, r *http.Request, c api.Caller) (any, error)
}

var inviteCode = regexp.MustCompile(`^[A-HJ-NP-Z2-9]{10}$`)

var routes = []route{
	// ─── 시즌과 공개 자료 ───
	{"GET", "/seasons/current", "getCurrentSeason", true, 200, func(s *server, _ http.ResponseWriter, r *http.Request, _ api.Caller) (any, error) {
		return s.svc.GetCurrentSeason(r.Context())
	}},
	{"GET", "/consents/current", "listCurrentConsents", true, 200, func(s *server, _ http.ResponseWriter, r *http.Request, _ api.Caller) (any, error) {
		return s.svc.ListCurrentConsents(r.Context())
	}},
	{"GET", "/invites/{code}", "getInvite", true, 200, func(s *server, _ http.ResponseWriter, r *http.Request, _ api.Caller) (any, error) {
		code := r.PathValue("code")
		if !inviteCode.MatchString(code) {
			return nil, apierr.New(apierr.NotFound)
		}
		return s.svc.GetInvite(r.Context(), code)
	}},

	// ─── 인증 ───
	{"POST", "/auth/signup", "signUp", true, 200, func(s *server, w http.ResponseWriter, r *http.Request, _ api.Caller) (any, error) {
		in, err := readJSON[api.SignUpRequest](r)
		if err != nil {
			return nil, err
		}
		out, err := s.svc.SignUp(r.Context(), in)
		return session(w, in.Client, out, err)
	}},
	{"POST", "/auth/login", "logIn", true, 200, func(s *server, w http.ResponseWriter, r *http.Request, _ api.Caller) (any, error) {
		in, err := readJSON[api.LogInRequest](r)
		if err != nil {
			return nil, err
		}
		out, err := s.svc.LogIn(r.Context(), in)
		return session(w, in.Client, out, err)
	}},
	{"POST", "/auth/logout", "logout", false, 204, func(s *server, w http.ResponseWriter, r *http.Request, c api.Caller) (any, error) {
		return signedOut(w, c, s.svc.Logout(r.Context(), c))
	}},
	{"POST", "/me/consents", "agreeConsents", false, 200, func(s *server, _ http.ResponseWriter, r *http.Request, c api.Caller) (any, error) {
		in, err := readJSON[api.ConsentRequest](r)
		if err != nil {
			return nil, err
		}
		return s.svc.AgreeConsents(r.Context(), c, in)
	}},
	{"DELETE", "/me/consents/{kind}", "withdrawConsent", false, 204, func(s *server, _ http.ResponseWriter, r *http.Request, c api.Caller) (any, error) {
		return nil, s.svc.WithdrawConsent(r.Context(), c, r.PathValue("kind"))
	}},

	// ─── 계정 ───
	{"GET", "/me", "getMe", false, 200, func(s *server, _ http.ResponseWriter, r *http.Request, c api.Caller) (any, error) {
		return s.svc.GetMe(r.Context(), c)
	}},
	{"PATCH", "/me", "updateMe", false, 200, func(s *server, _ http.ResponseWriter, r *http.Request, c api.Caller) (any, error) {
		in, err := readJSON[api.MePatch](r)
		if err != nil {
			return nil, err
		}
		return s.svc.UpdateMe(r.Context(), c, in)
	}},
	{"DELETE", "/me", "deleteMe", false, 204, func(s *server, w http.ResponseWriter, r *http.Request, c api.Caller) (any, error) {
		return signedOut(w, c, s.svc.DeleteMe(r.Context(), c))
	}},
}
