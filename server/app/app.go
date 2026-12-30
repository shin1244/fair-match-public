// Package app 은 API 작업의 구현이다. DB 를 읽고 쓰는 순서와 트랜잭션을 맡고, 판단은
// server/rules 의 함수를 부른다.
//
// 지금 있는 것은 가입·로그인(auth), 동의(consent), 계정(me), 시즌 보기(season)다.
package app

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/phoneauth"
)

// PhoneAuth 는 휴대폰 인증 업체다. 운영에서는 phoneauth.Firebase 를 쓴다.
type PhoneAuth interface {
	Verify(ctx context.Context, idToken string) (phoneauth.Identity, error)
	NewSession(ctx context.Context, idToken string, ttl time.Duration) (string, error)
	SessionUID(ctx context.Context, session string) (string, error)
	Delete(ctx context.Context, uid string) error
}

// Service 는 API 작업의 구현이다. 모든 필드를 채워야 한다.
type Service struct {
	DB        *pgxpool.Pool
	Phones    PhoneAuth
	HMACKey   []byte // 전화번호 HMAC 의 키(config.HMACKey)
	PublicURL string // 동의서 주소의 앞부분(config.PublicURL)
	Now       func() time.Time
	Log       *slog.Logger
}

// tx 는 fn 을 트랜잭션 하나로 돌린다. fn 이 오류를 돌려주면 되돌린다.
func (s *Service) tx(ctx context.Context, fn func(pgx.Tx) error) error {
	return pgx.BeginFunc(ctx, s.DB, fn)
}

// querier 는 *pgxpool.Pool 과 pgx.Tx 가 함께 가진 메서드다.
type querier interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

func isNoRows(err error) bool { return errors.Is(err, pgx.ErrNoRows) }

func invalid(field string) error {
	return apierr.New(apierr.InvalidRequest).WithField(field, "")
}
