package app

// 동의서와 동의.

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/shin1244/fair-match-public/server/api"
	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/rules"
)

// consentDocs 는 지금 유효한 동의서다. 본문은 web/public/docs 에 있다.
// 내용을 바꾸면 버전도 바꾼다. 그러면 모두 다시 동의해야 다음 시즌에 참가할 수 있다.
var consentDocs = []api.ConsentDocument{
	{Kind: "terms", Version: "2026-12-01", Title: "참가 규칙에 동의해요", URL: "/docs/terms.html", Required: true},
	{Kind: "privacy", Version: "2026-12-01", Title: "개인정보 수집·이용에 동의해요", URL: "/docs/privacy.html", Required: true},
	{Kind: "adult", Version: "2026-12-01", Title: "만 19세 이상이에요", URL: "/docs/adult.html", Required: true},
	{Kind: "sensitive", Version: "2026-12-01", Title: "민감정보(종교) 처리 동의", URL: "/docs/sensitive.html"},
	{Kind: "retention", Version: "2026-12-01", Title: "프로필을 1년 동안 보관해요", URL: "/docs/retention.html"},
}

func (s *Service) ListCurrentConsents(context.Context) (*api.ConsentList, error) {
	out := &api.ConsentList{}
	for _, d := range consentDocs {
		d.URL = s.PublicURL + d.URL
		out.Documents = append(out.Documents, d)
	}
	return out, nil
}

func (s *Service) AgreeConsents(ctx context.Context, c api.Caller, in api.ConsentRequest) (*api.Me, error) {
	if len(in.Items) == 0 {
		return nil, invalid("items")
	}
	if err := checkConsentVersions(in.Items); err != nil {
		return nil, err
	}
	err := s.tx(ctx, func(tx pgx.Tx) error { return saveConsents(ctx, tx, c.UserID, in.Items, s.Now()) })
	if err != nil {
		return nil, err
	}
	return loadMe(ctx, s.DB, c.UserID)
}

// WithdrawConsent 는 선택 동의를 철회한다. sensitive 면 민감 문항의 답도 지운다.
// retention 을 철회한 사람의 프로필은 시즌 정리(db/README.md 4번)가 지운다.
func (s *Service) WithdrawConsent(ctx context.Context, c api.Caller, kind string) error {
	if kind != "sensitive" && kind != "retention" {
		return apierr.New(apierr.NotFound)
	}
	return s.tx(ctx, func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `
			UPDATE consents SET withdrawn_at = $3 WHERE user_id = $1 AND kind = $2 AND withdrawn_at IS NULL`,
			c.UserID, kind, s.Now())
		if err != nil || kind != "sensitive" {
			return err
		}
		_, err = tx.Exec(ctx, `UPDATE entries SET survey = survey - $2::text[] WHERE user_id = $1`,
			c.UserID, rules.SensitiveQuestions)
		return err
	})
}

// checkRequiredConsents 는 가입할 때 필수 동의가 모두 있고 지금 버전인지 본다.
func checkRequiredConsents(items []api.ConsentItem) error {
	have := map[string]bool{}
	for _, it := range items {
		have[it.Kind] = true
	}
	for _, d := range consentDocs {
		if d.Required && !have[d.Kind] {
			return apierr.New(apierr.ConsentRequired).WithField("consents", d.Kind)
		}
	}
	return checkConsentVersions(items)
}

func checkConsentVersions(items []api.ConsentItem) error {
	current := map[api.ConsentItem]bool{}
	for _, d := range consentDocs {
		current[api.ConsentItem{Kind: d.Kind, Version: d.Version}] = true
	}
	for _, it := range items {
		if !current[it] {
			return apierr.New(apierr.ConsentOutdated).WithField("consents", it.Kind)
		}
	}
	return nil
}

// saveConsents 는 동의를 저장한다. 이미 한 동의는 처음 동의한 시각을 남기고, 철회했던 것은 새로 동의한 것으로 바꾼다.
func saveConsents(ctx context.Context, tx pgx.Tx, userID string, items []api.ConsentItem, now time.Time) error {
	for _, it := range items {
		_, err := tx.Exec(ctx, `
			INSERT INTO consents (user_id, kind, version, agreed_at) VALUES ($1, $2, $3, $4)
			ON CONFLICT (user_id, kind, version) DO UPDATE
			   SET agreed_at = EXCLUDED.agreed_at, withdrawn_at = NULL
			 WHERE consents.withdrawn_at IS NOT NULL`,
			userID, it.Kind, it.Version, now)
		if err != nil {
			return err
		}
	}
	return nil
}
