package app

// 가입, 로그인, 세션 확인.

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/shin1244/fair-match-public/server/api"
	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/phoneauth"
	"github.com/shin1244/fair-match-public/server/rules"
)

const (
	// SessionTTL 은 로그인이 이어지는 시간이다. Firebase 세션 쿠키의 최댓값이다.
	SessionTTL = 14 * 24 * time.Hour
	// PhoneFreshFor 는 문자 코드를 확인한 뒤 가입·로그인할 수 있는 시간이다.
	PhoneFreshFor = 5 * time.Minute

	maxToken = 4096
)

// Authenticate 는 세션 쿠키의 주인을 찾는다. 이용이 제한된 계정은 이미 받은 세션도 쓸 수 없다.
func (s *Service) Authenticate(ctx context.Context, token string, viaCookie bool) (api.Caller, error) {
	if token == "" || len(token) > maxToken {
		return api.Caller{}, apierr.New(apierr.Unauthenticated)
	}
	uid, err := s.Phones.SessionUID(ctx, token)
	if errors.Is(err, phoneauth.ErrInvalid) {
		return api.Caller{}, apierr.New(apierr.Unauthenticated)
	}
	if err != nil {
		return api.Caller{}, err
	}
	c := api.Caller{SessionToken: token, ViaCookie: viaCookie}
	err = s.DB.QueryRow(ctx, `SELECT id::text FROM users WHERE auth_subject = $1 AND status = 'active'`, uid).Scan(&c.UserID)
	if isNoRows(err) {
		return api.Caller{}, apierr.New(apierr.Unauthenticated)
	}
	return c, err
}

// SignUp 은 휴대폰 인증을 마친 사람의 계정을 만든다. 이미 가입한 번호면 보낸 가입 정보를 보지 않고 로그인한다.
func (s *Service) SignUp(ctx context.Context, in api.SignUpRequest) (*api.AuthResult, error) {
	return s.enter(ctx, in.IDToken, in.Client, func(p person) (string, error) { return s.createUser(ctx, p, in) })
}

// LogIn 은 가입한 번호로 로그인한다.
func (s *Service) LogIn(ctx context.Context, in api.LogInRequest) (*api.AuthResult, error) {
	return s.enter(ctx, in.IDToken, in.Client, func(person) (string, error) { return "", apierr.New(apierr.NoAccount) })
}

// Logout 은 서버에서 할 일이 없다. 웹은 HTTP 층이 쿠키를 지우고 앱은 토큰을 버린다.
// 서버가 세션을 저장하지 않으므로 한 기기의 세션만 골라 끝낼 수 없다.
func (s *Service) Logout(context.Context, api.Caller) error { return nil }

// person 은 휴대폰 인증을 마친 사람이다. 번호 원문은 여기부터 들고 다니지 않는다.
type person struct {
	uid       string
	phoneHMAC []byte
}

// enter 는 ID 토큰을 확인하고 그 번호의 회원으로 로그인한다. 회원이 아니면 newUser 가 정한다.
// 회원이 되지 못하고 끝나면 방금 생긴 Firebase 계정을 지워 번호가 남지 않게 한다.
func (s *Service) enter(ctx context.Context, idToken, client string, newUser func(person) (string, error)) (*api.AuthResult, error) {
	if idToken == "" || len(idToken) > maxToken {
		return nil, invalid("id_token")
	}
	if client != "web" && client != "app" {
		return nil, invalid("client")
	}
	who, err := s.Phones.Verify(ctx, idToken)
	if errors.Is(err, phoneauth.ErrInvalid) {
		return nil, apierr.New(apierr.PhoneUnverified)
	}
	if err != nil {
		return nil, err
	}

	userID, created, err := s.findOrCreate(ctx, who, newUser)
	if err != nil {
		// 그 밖의 오류는 계정을 만들었는지 확실하지 않으므로 지우지 않는다. 다시 시도하면 된다.
		if _, refused := apierr.As(err); refused {
			s.forgetPhone(ctx, who.UID)
		}
		return nil, err
	}
	now := s.Now()
	session, err := s.Phones.NewSession(ctx, idToken, SessionTTL)
	if err != nil {
		return nil, err
	}
	me, err := loadMe(ctx, s.DB, userID)
	if err != nil {
		return nil, err
	}
	return &api.AuthResult{Me: *me, Created: created, SessionToken: session, SessionExpiresAt: now.Add(SessionTTL)}, nil
}

func (s *Service) findOrCreate(ctx context.Context, who phoneauth.Identity, newUser func(person) (string, error)) (id string, created bool, err error) {
	if s.Now().Sub(who.VerifiedAt) > PhoneFreshFor {
		return "", false, apierr.New(apierr.PhoneUnverified)
	}
	phone, err := rules.NormalizePhone(who.Phone)
	if err != nil {
		return "", false, apierr.New(apierr.PhoneUnverified).WithMessage("한국 휴대폰 번호로만 가입할 수 있어요.")
	}
	p := person{uid: who.UID, phoneHMAC: rules.PhoneHMAC(s.HMACKey, phone)}

	if id, err = s.findUser(ctx, p); err != nil || id != "" {
		return id, false, err
	}
	if id, err = newUser(p); err != nil || id != "" {
		return id, true, err
	}
	// 같은 번호의 다른 요청이 먼저 가입했다. 그 계정으로 로그인한다.
	id, err = s.findUser(ctx, p)
	if err == nil && id == "" {
		err = errors.New("가입이 겹친 계정을 찾지 못했어요")
	}
	return id, false, err
}

// findUser 는 회원을 uid 로 찾고, 없으면 번호로 찾아 uid 를 고친다. 회원이 아니면 "".
// 이용이 제한된 번호나 계정이면 AccountBanned.
func (s *Service) findUser(ctx context.Context, p person) (string, error) {
	var banned bool
	err := s.DB.QueryRow(ctx, `
		SELECT EXISTS (SELECT 1 FROM banned_identities
		                WHERE phone_hmac = $1 AND (expires_at IS NULL OR expires_at > $2))`,
		p.phoneHMAC, s.Now()).Scan(&banned)
	if err != nil {
		return "", err
	}
	if banned {
		return "", apierr.New(apierr.AccountBanned)
	}

	var id, uid, status string
	err = s.DB.QueryRow(ctx, `
		SELECT id::text, auth_subject, status FROM users
		 WHERE auth_subject = $1 OR phone_hmac = $2
		 ORDER BY auth_subject = $1 DESC LIMIT 1`, p.uid, p.phoneHMAC).Scan(&id, &uid, &status)
	if isNoRows(err) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	if status != "active" {
		return "", apierr.New(apierr.AccountBanned)
	}
	if uid != p.uid {
		if _, err := s.DB.Exec(ctx, `UPDATE users SET auth_subject = $2 WHERE id = $1`, id, p.uid); err != nil {
			return "", err
		}
	}
	return id, nil
}

// createUser 는 가입 정보를 확인하고 계정과 동의를 저장한다. 같은 번호나 uid 가 이미 있으면 "".
func (s *Service) createUser(ctx context.Context, p person, in api.SignUpRequest) (string, error) {
	if in.Route != "area" && in.Route != "invite" {
		return "", invalid("route")
	}
	if in.Gender != "male" && in.Gender != "female" {
		return "", invalid("gender")
	}
	birth, err := time.Parse(time.DateOnly, in.BirthDate)
	if err != nil {
		return "", invalid("birth_date")
	}
	now := s.Now()
	if in.Route == "invite" {
		inv, err := s.GetInvite(ctx, in.InviteCode)
		if apierr.CodeOf(err) == apierr.NotFound || (err == nil && !inv.Valid) {
			return "", apierr.New(apierr.InviteInvalid)
		}
		if err != nil {
			return "", err
		}
	}
	if !rules.CanRecruit(birth, now) {
		return "", apierr.New(apierr.AgeOutOfRange)
	}
	if err := checkRequiredConsents(in.Consents); err != nil {
		return "", err
	}

	var id string
	err = s.tx(ctx, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, `
			INSERT INTO users (auth_subject, phone_hmac, route, gender, birth_year, created_at)
			VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING RETURNING id::text`,
			p.uid, p.phoneHMAC, in.Route, in.Gender, birth.Year(), now).Scan(&id)
		if isNoRows(err) {
			return nil
		}
		if err != nil {
			return err
		}
		return saveConsents(ctx, tx, id, in.Consents, now)
	})
	return id, err
}

// forgetPhone 은 회원이 아닌 사람의 Firebase 계정을 지운다. 실패해도 응답은 바뀌지 않는다.
func (s *Service) forgetPhone(ctx context.Context, uid string) {
	// 답을 기다리지 않고 창을 닫아도 지운다.
	ctx = context.WithoutCancel(ctx)
	var member bool
	err := s.DB.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM users WHERE auth_subject = $1)`, uid).Scan(&member)
	if err == nil && !member {
		err = s.Phones.Delete(ctx, uid)
	}
	if err != nil {
		s.Log.ErrorContext(ctx, "firebase account not deleted", "uid", uid, "err", err)
	}
}
