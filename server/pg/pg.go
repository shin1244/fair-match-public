// Package pg 는 PostgreSQL 연결이다.
package pg

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Open 은 연결 풀을 만들고 한 번 연결해 본다. 풀 크기는 주소의 pool_max_conns 로 바꾼다.
func Open(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return nil, fmt.Errorf("DB 주소를 읽지 못했어요: %w", err)
	}
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("DB 에 연결하지 못했어요: %w", err)
	}
	return pool, nil
}
