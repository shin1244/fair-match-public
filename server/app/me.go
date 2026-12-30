package app

// 내 계정과 탈퇴.

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/shin1244/fair-match-public/server/api"
	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/rules"
)

func (s *Service) GetMe(ctx context.Context, c api.Caller) (*api.Me, error) {
	return loadMe(ctx, s.DB, c.UserID)
}

func loadMe(ctx context.Context, q querier, userID string) (*api.Me, error) {
	var me api.Me
	err := q.QueryRow(ctx, `
		SELECT id::text, route, gender, birth_year, email, notify_email, created_at FROM users WHERE id = $1`, userID).
		Scan(&me.ID, &me.Route, &me.Gender, &me.BirthYear, &me.Email, &me.NotifyEmail, &me.CreatedAt)
	if isNoRows(err) { // 확인하고 읽는 사이에 다른 기기에서 탈퇴했다
		return nil, apierr.New(apierr.Unauthenticated)
	}
	if err != nil {
		return nil, err
	}
	if me.Email != nil {
		if d := rules.CompanyDomain(*me.Email); d != "" {
			me.CompanyDomain = &d
		}
	}

	rows, err := q.Query(ctx, `SELECT kind, version, agreed_at FROM consents WHERE user_id = $1 AND withdrawn_at IS NULL`, userID)
	if err != nil {
		return nil, err
	}
	agreed, err := pgx.CollectRows(rows, pgx.RowToStructByPos[api.MeConsent])
	if err != nil {
		return nil, err
	}
	// 지금 버전의 동의만 동의서 순서로 돌려준다.
	me.Consents = []api.MeConsent{}
	for _, d := range consentDocs {
		for _, a := range agreed {
			if a.Kind == d.Kind && a.Version == d.Version {
				me.Consents = append(me.Consents, a)
			}
		}
	}
	return &me, nil
}

func (s *Service) UpdateMe(ctx context.Context, c api.Caller, in api.MePatch) (*api.Me, error) {
	if in.Email == nil && in.NotifyEmail == nil {
		return nil, apierr.New(apierr.InvalidRequest)
	}
	if in.Email != nil {
		email, err := rules.NormalizeEmail(*in.Email)
		if err != nil {
			return nil, err
		}
		in.Email = &email
	}
	_, err := s.DB.Exec(ctx, `
		UPDATE users SET email = coalesce($2, email), notify_email = coalesce($3, notify_email) WHERE id = $1`,
		c.UserID, in.Email, in.NotifyEmail)
	if err != nil {
		return nil, err
	}
	return loadMe(ctx, s.DB, c.UserID)
}

// DeleteMe 는 Firebase 의 전화번호를 먼저 지우고 우리 DB 를 지운다. Firebase 가 실패하면 아무것도
// 지우지 않고 오류를 돌려준다. 순서를 바꾸면 번호만 남은 채 다시 지울 방법이 없어진다.
//
// 사진 올리기를 만들 때, 저장소의 사진 파일도 여기서 지워야 한다.
func (s *Service) DeleteMe(ctx context.Context, c api.Caller) error {
	var uid string
	err := s.DB.QueryRow(ctx, `SELECT auth_subject FROM users WHERE id = $1`, c.UserID).Scan(&uid)
	if isNoRows(err) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := s.Phones.Delete(ctx, uid); err != nil {
		return err
	}
	// 동의, 프로필, 사진, 시즌 데이터는 외래 키로 함께 지워진다. 신고와 이용 제한은 번호의 HMAC 으로 남는다.
	_, err = s.DB.Exec(ctx, `DELETE FROM users WHERE id = $1`, c.UserID)
	return err
}
