package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/shin1244/fair-match-public/server/api"
	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/internal/spec"
)

// 등록한 경로의 작업 이름, 공개 여부, 성공 코드가 명세와 같아야 한다.
func TestRoutesMatchOpenAPI(t *testing.T) {
	ops := map[string]spec.Operation{}
	for _, op := range spec.Load(t).Operations() {
		ops[op.Method+" "+op.Path] = op
	}
	for _, rt := range routes {
		op, ok := ops[rt.method+" "+rt.path]
		if !ok || op.OperationID != rt.operationID || op.Public != rt.public || !slices.Contains(op.Success, rt.status) {
			t.Errorf("%s %s: 서버(%s, 공개 %v, %d)와 명세(%s, 공개 %v, %v)가 다릅니다",
				rt.method, rt.path, rt.operationID, rt.public, rt.status, op.OperationID, op.Public, op.Success)
		}
	}
}

// fake 는 쓰는 메서드만 덮어쓴 Service 다.
type fake struct {
	Service
	caller api.Caller
	calls  int
	err    error
}

const good = "good-session"

func (f *fake) Authenticate(_ context.Context, token string, viaCookie bool) (api.Caller, error) {
	f.calls++
	if token != good {
		return api.Caller{}, apierr.New(apierr.Unauthenticated)
	}
	f.caller = api.Caller{UserID: "u1", SessionToken: token, ViaCookie: viaCookie}
	return f.caller, nil
}

func (f *fake) SignUp(_ context.Context, in api.SignUpRequest) (*api.AuthResult, error) {
	return &api.AuthResult{Created: true, SessionToken: "new-session", SessionExpiresAt: time.Now().Add(14 * 24 * time.Hour)}, f.err
}

func (f *fake) LogIn(_ context.Context, in api.LogInRequest) (*api.AuthResult, error) {
	return f.SignUp(context.Background(), api.SignUpRequest{})
}

func (f *fake) Logout(context.Context, api.Caller) error           { return f.err }
func (f *fake) DeleteMe(context.Context, api.Caller) error         { return f.err }
func (f *fake) GetMe(context.Context, api.Caller) (*api.Me, error) { return &api.Me{ID: "u1"}, f.err }
func (f *fake) GetInvite(context.Context, string) (*api.InvitePublic, error) {
	return &api.InvitePublic{Valid: true}, f.err
}

type harness struct {
	*testing.T
	svc *fake
	h   http.Handler
	log bytes.Buffer
}

func newHarness(t *testing.T) *harness {
	h := &harness{T: t, svc: &fake{}}
	h.h = New(h.svc, slog.New(slog.NewTextHandler(&h.log, nil)), func(context.Context) error { return h.svc.err })
	return h
}

// do 는 요청을 보내고 상태와 오류 코드를 확인한다. headers 는 이름과 값을 번갈아 적는다.
func (h *harness) do(method, path, body string, status int, code string, headers ...string) *httptest.ResponseRecorder {
	h.Helper()
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	for i := 0; i < len(headers); i += 2 {
		r.Header.Set(headers[i], headers[i+1])
	}
	w := httptest.NewRecorder()
	h.h.ServeHTTP(w, r)
	var e struct {
		Error struct{ Code, Message string }
	}
	if w.Body.Len() > 0 {
		if err := json.Unmarshal(w.Body.Bytes(), &e); err != nil {
			h.Fatalf("%s %s: JSON 이 아닙니다: %s", method, path, w.Body)
		}
	}
	if w.Code != status || e.Error.Code != code || (code != "" && e.Error.Message == "") {
		h.Fatalf("%s %s: %d %s, 기대 %d %q", method, path, w.Code, w.Body, status, code)
	}
	if w.Header().Get("Cache-Control") != "no-store" {
		h.Fatalf("%s %s: Cache-Control 이 no-store 가 아닙니다", method, path)
	}
	return w
}

const (
	jsonType = "Content-Type"
	appJSON  = "application/json"
	cookie   = SessionCookie + "=" + good
)

func TestBearer(t *testing.T) {
	h := newHarness(t)
	h.do("GET", Prefix+"/me", "", 200, "", "Authorization", "Bearer "+good)
	if h.svc.caller.UserID != "u1" || h.svc.caller.ViaCookie {
		t.Fatalf("%+v", h.svc.caller)
	}
	// 앱은 CSRF 헤더가 필요 없고, 쿠키를 받지 않는다.
	if w := h.do("POST", Prefix+"/auth/logout", "", 204, "", "Authorization", "Bearer "+good); len(w.Result().Cookies()) != 0 {
		t.Fatal("앱 로그아웃이 쿠키를 건드렸습니다")
	}
	h.do("GET", Prefix+"/me", "", 401, "unauthenticated")
	h.do("GET", Prefix+"/me", "", 401, "unauthenticated", "Authorization", "Bearer wrong")
	h.do("GET", Prefix+"/me", "", 401, "unauthenticated", "Authorization", "Basic abc")
}

func TestCookieAndCSRF(t *testing.T) {
	h := newHarness(t)
	h.do("GET", Prefix+"/me", "", 200, "", "Cookie", cookie)
	if !h.svc.caller.ViaCookie {
		t.Fatal("쿠키로 인증했으면 ViaCookie")
	}
	calls := h.svc.calls
	h.do("DELETE", Prefix+"/me", "", 400, "invalid_request", "Cookie", cookie)
	if h.svc.calls != calls {
		t.Fatal("CSRF 헤더가 없으면 인증하기 전에 막아야 합니다")
	}
	for _, rt := range [][2]string{{"POST", "/auth/logout"}, {"DELETE", "/me"}} {
		w := h.do(rt[0], Prefix+rt[1], "", 204, "", "Cookie", cookie, CSRFHeader, CSRFValue)
		if ck := w.Result().Cookies(); len(ck) != 1 || ck[0].Name != SessionCookie || ck[0].MaxAge >= 0 {
			t.Fatalf("%v: 쿠키를 지워야 합니다: %v", rt, ck)
		}
	}
	h.svc.err = errors.New("firebase down")
	if w := h.do("DELETE", Prefix+"/me", "", 500, "internal", "Cookie", cookie, CSRFHeader, CSRFValue); len(w.Result().Cookies()) != 0 {
		t.Fatal("탈퇴하지 못했으면 로그인을 유지해야 합니다")
	}
}

func TestSessionDelivery(t *testing.T) {
	h := newHarness(t)
	for _, path := range []string{"/auth/signup", "/auth/login"} {
		w := h.do("POST", Prefix+path, `{"client":"web"}`, 200, "", jsonType, appJSON)
		ck := w.Result().Cookies()
		if len(ck) != 1 || ck[0].Name != "__session" || ck[0].Value != "new-session" || !ck[0].HttpOnly || !ck[0].Secure ||
			ck[0].SameSite != http.SameSiteLaxMode || ck[0].Path != "/" || ck[0].MaxAge < 14*24*3600-60 {
			t.Fatalf("%s: 쿠키 %v", path, ck)
		}
		if strings.Contains(w.Body.String(), "new-session") {
			t.Fatalf("%s: 웹 본문에 토큰이 있습니다: %s", path, w.Body)
		}
		w = h.do("POST", Prefix+path, `{"client":"app"}`, 200, "", jsonType, "application/json; charset=utf-8")
		if len(w.Result().Cookies()) != 0 || !strings.Contains(w.Body.String(), `"session_token":"new-session"`) {
			t.Fatalf("%s: 앱은 본문으로 받습니다: %s", path, w.Body)
		}
	}
	h.svc.err = apierr.New(apierr.NoAccount)
	if w := h.do("POST", Prefix+"/auth/login", `{"client":"web"}`, 422, "no_account", jsonType, appJSON); len(w.Result().Cookies()) != 0 {
		t.Fatal("실패하면 쿠키를 주지 않습니다")
	}
}

func TestBadBody(t *testing.T) {
	h := newHarness(t)
	for _, b := range []string{"", `{"client":`, `{} {}`, `{"client": 1}`, `{"client":"` + strings.Repeat("a", 70<<10) + `"}`} {
		h.do("POST", Prefix+"/auth/login", b, 400, "invalid_request", jsonType, appJSON)
	}
	// 다른 사이트의 <form> 으로 남의 계정에 로그인시키는 요청
	h.do("POST", Prefix+"/auth/login", `{"client":"web","x":"="}`, 400, "invalid_request", jsonType, "text/plain")
	h.do("POST", Prefix+"/auth/login", `{"client":"web","extra":1}`, 200, "", jsonType, appJSON) // 모르는 필드는 무시
}

func TestErrorsAndLog(t *testing.T) {
	h := newHarness(t)
	h.svc.err = errors.New("password=hunter2")
	w := h.do("GET", Prefix+"/me", "", 500, "internal", "Authorization", "Bearer "+good)
	if strings.Contains(w.Body.String(), "hunter2") || !strings.Contains(h.log.String(), "hunter2") {
		t.Fatal("내부 오류는 로그에만 남아야 합니다")
	}
	h.svc.err = nil
	h.log.Reset()
	h.do("GET", Prefix+"/invites/ABCDEFGHJK?q=secret", "", 200, "", "Cookie", cookie)
	if log := h.log.String(); !strings.Contains(log, "op=getInvite") || strings.Contains(log, "ABCDEFGHJK") ||
		strings.Contains(log, "secret") || strings.Contains(log, good) {
		t.Fatalf("로그: %s", log)
	}
	h.do("GET", Prefix+"/invites/abc", "", 404, "not_found")
	h.do("GET", Prefix+"/me/profile", "", 501, "not_implemented", "Authorization", "Bearer "+good)
}

func TestHealth(t *testing.T) {
	h := newHarness(t)
	h.do("GET", "/healthz", "", 200, "")
	h.svc.err = errors.New("db down")
	h.do("GET", "/healthz", "", 503, "")
}
