// Package httpapi 는 API 작업을 HTTP 로 내보낸다.
//
// 여기서 하는 일: 경로 연결(routes.go), JSON 읽기·쓰기, 세션 토큰(쿠키·Bearer)과 CSRF 헤더,
// 오류 응답 모양, 접근 로그. 규칙 판단은 하지 않는다.
package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/shin1244/fair-match-public/server/api"
	"github.com/shin1244/fair-match-public/server/apierr"
)

// Prefix 는 모든 API 경로 앞에 붙는다(openapi.yaml servers).
const Prefix = "/api/v1"

// Service 는 지금 서버에 있는 작업이다. 전체 목록은 api.Service 이고, 만드는 대로 여기에 옮긴다.
type Service interface {
	Authenticate(ctx context.Context, token string, viaCookie bool) (api.Caller, error)

	GetCurrentSeason(ctx context.Context) (*api.Season, error)
	ListCurrentConsents(ctx context.Context) (*api.ConsentList, error)
	GetInvite(ctx context.Context, code string) (*api.InvitePublic, error)

	SignUp(ctx context.Context, in api.SignUpRequest) (*api.AuthResult, error)
	LogIn(ctx context.Context, in api.LogInRequest) (*api.AuthResult, error)
	Logout(ctx context.Context, c api.Caller) error
	AgreeConsents(ctx context.Context, c api.Caller, in api.ConsentRequest) (*api.Me, error)
	WithdrawConsent(ctx context.Context, c api.Caller, kind string) error

	GetMe(ctx context.Context, c api.Caller) (*api.Me, error)
	UpdateMe(ctx context.Context, c api.Caller, in api.MePatch) (*api.Me, error)
	DeleteMe(ctx context.Context, c api.Caller) error
}

// 메서드 모양이 api.Service 와 어긋나면 컴파일되지 않는다.
var _ Service = api.Service(nil)

type server struct {
	svc Service
	log *slog.Logger
}

// New 는 API 핸들러를 만든다. health 는 GET /healthz 가 부른다(DB 연결 확인).
func New(svc Service, log *slog.Logger, health func(context.Context) error) http.Handler {
	s := &server{svc: svc, log: log}
	mux := http.NewServeMux()
	for _, rt := range routes {
		mux.Handle(rt.method+" "+Prefix+rt.path, s.handle(rt))
	}
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if err := health(ctx); err != nil {
			s.log.ErrorContext(ctx, "health check failed", "err", err)
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "unavailable"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	// 명세에는 있지만 아직 만들지 않은 작업.
	mux.HandleFunc(Prefix+"/", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, apierr.New(apierr.NotImplemented))
	})
	return mux
}

// handle 은 작업 하나에 인증, 오류 응답, 로그를 씌운다. 로그에는 작업 이름만 남기고
// 경로(가입 링크 코드가 들어 있음), 쿼리, 본문, 헤더는 남기지 않는다.
func (s *server) handle(rt route) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		status := rt.status
		err := s.serve(rt, w, r)
		if err != nil {
			e, ok := apierr.As(err)
			if !ok {
				s.log.ErrorContext(r.Context(), "unexpected error", "op", rt.operationID, "err", err)
				e = apierr.New(apierr.Internal)
			}
			status = e.Status()
			writeError(w, e)
		}
		s.log.InfoContext(r.Context(), "http", "op", rt.operationID, "status", status, "ms", time.Since(start).Milliseconds())
	})
}

func (s *server) serve(rt route, w http.ResponseWriter, r *http.Request) error {
	var c api.Caller
	if !rt.public {
		var err error
		if c, err = s.authenticate(r); err != nil {
			return err
		}
	}
	out, err := rt.run(s, w, r, c)
	if err != nil {
		return err
	}
	if out == nil {
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(rt.status)
		return nil
	}
	writeJSON(w, rt.status, out)
	return nil
}
