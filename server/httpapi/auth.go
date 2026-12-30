package httpapi

import (
	"net/http"
	"strings"
	"time"

	"github.com/shin1244/fair-match-public/server/api"
	"github.com/shin1244/fair-match-public/server/apierr"
)

// 세션 쿠키와 CSRF 헤더(openapi.yaml 공통 규칙, web/src/api/auth.ts 와 같은 값).
// Firebase Hosting 이 뒤쪽 서버에 넘겨주는 쿠키는 __session 하나뿐이다.
const (
	SessionCookie = "__session"
	CSRFHeader    = "X-Requested-With"
	CSRFValue     = "fair-match"
)

// authenticate 는 요청의 세션 토큰을 확인한다. 앱은 Authorization: Bearer, 웹은 쿠키로 보낸다.
// 쿠키는 다른 사이트가 보낸 요청에도 붙을 수 있으므로, 쓰기 요청이면 CSRF 헤더도 있어야 한다.
func (s *server) authenticate(r *http.Request) (api.Caller, error) {
	if h := r.Header.Get("Authorization"); h != "" {
		scheme, token, _ := strings.Cut(h, " ")
		if !strings.EqualFold(scheme, "Bearer") {
			return api.Caller{}, apierr.New(apierr.Unauthenticated)
		}
		return s.svc.Authenticate(r.Context(), strings.TrimSpace(token), false)
	}
	ck, err := r.Cookie(SessionCookie)
	if err != nil || ck.Value == "" {
		return api.Caller{}, apierr.New(apierr.Unauthenticated)
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Header.Get(CSRFHeader) != CSRFValue {
		return api.Caller{}, apierr.New(apierr.InvalidRequest).
			WithMessage("요청 헤더가 빠졌어요. 화면을 새로 고쳐 주세요.").WithField(CSRFHeader, "missing")
	}
	return s.svc.Authenticate(r.Context(), ck.Value, true)
}

// session 은 가입·로그인 결과를 응답으로 바꾼다. 앱만 토큰을 본문으로 받고, 웹은 쿠키로만 받는다.
func session(w http.ResponseWriter, client string, res *api.AuthResult, err error) (any, error) {
	if err != nil {
		return nil, err
	}
	if client == "app" {
		return res, nil
	}
	setCookie(w, res.SessionToken, int(time.Until(res.SessionExpiresAt).Seconds()))
	out := *res
	out.SessionToken = ""
	return out, nil
}

// signedOut 은 로그아웃·탈퇴가 끝난 웹의 쿠키를 지운다.
func signedOut(w http.ResponseWriter, c api.Caller, err error) (any, error) {
	if err == nil && c.ViaCookie {
		setCookie(w, "", -1)
	}
	return nil, err
}

func setCookie(w http.ResponseWriter, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name: SessionCookie, Value: value, Path: "/", MaxAge: maxAge,
		HttpOnly: true, Secure: true, SameSite: http.SameSiteLaxMode,
	})
}
