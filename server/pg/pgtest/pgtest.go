// Package pgtest 는 DB 를 쓰는 테스트에 스키마를 올린 빈 데이터베이스를 하나씩 만들어 준다.
//
// TEST_DATABASE_URL 에 데이터베이스를 만들 수 있는 계정의 접속 주소를 넣는다. 비어 있으면
// DB 테스트는 건너뛴다.
//
//	TEST_DATABASE_URL=postgres:///postgres go test ./server/...
package pgtest

import (
	"context"
	"crypto/rand"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/shin1244/fair-match-public/server/pg"
)

// EnvURL 은 테스트용 접속 주소를 담는 환경 변수다.
const EnvURL = "TEST_DATABASE_URL"

// NewPool 은 새 데이터베이스에 db/migrations 를 올리고 연결 풀을 돌려준다. 테스트가 끝나면 지운다.
func NewPool(t testing.TB) *pgxpool.Pool {
	t.Helper()
	admin := os.Getenv(EnvURL)
	if admin == "" {
		t.Skipf("%s 가 없어 DB 테스트를 건너뜁니다", EnvURL)
	}
	u, err := url.Parse(admin)
	if err != nil {
		t.Fatal(err)
	}
	name := "fm_test_" + strings.ToLower(rand.Text())
	run(t, admin, "CREATE DATABASE "+name)
	t.Cleanup(func() { run(t, admin, "DROP DATABASE IF EXISTS "+name+" WITH (FORCE)") })
	u.Path = "/" + name

	_, self, _, _ := runtime.Caller(0)
	files, err := filepath.Glob(filepath.Join(filepath.Dir(self), "../../../db/migrations/*.up.sql"))
	if err != nil || len(files) == 0 {
		t.Fatalf("db/migrations 를 찾지 못했어요: %v", err)
	}
	for _, f := range files { // Glob 은 이름 순으로 돌려준다
		sql, err := os.ReadFile(f)
		if err != nil {
			t.Fatal(err)
		}
		run(t, u.String(), string(sql))
	}

	pool, err := pg.Open(t.Context(), u.String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

// run 은 dsn 에 연결해 sql 을 한 번에 실행한다(인자가 없으면 여러 문장도 된다).
func run(t testing.TB, dsn, sql string) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		t.Fatalf("테스트 DB 에 연결하지 못했어요: %v", err)
	}
	defer conn.Close(ctx)
	if _, err := conn.Exec(ctx, sql); err != nil {
		t.Fatalf("테스트 DB 준비: %v", err)
	}
}
