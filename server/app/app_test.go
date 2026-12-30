package app_test

// DB 통합 테스트. TEST_DATABASE_URL 이 없으면 건너뛴다(server/pg/pgtest).

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"maps"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/shin1244/fair-match-public/server/api"
	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/app"
	"github.com/shin1244/fair-match-public/server/pg/pgtest"
	"github.com/shin1244/fair-match-public/server/phoneauth"
	"github.com/shin1244/fair-match-public/server/rules"
)

var key = bytes.Repeat([]byte("k"), 32)

// phones 는 Firebase 흉내다. 번호마다 uid 하나를 준다. ID 토큰은 "id:" + uid, 세션은 "session:" + uid.
type phones struct {
	mu       sync.Mutex
	accounts map[string]phoneauth.Identity // uid → 인증한 번호
	n        int
	down     error // 있으면 NewSession 과 Delete 가 실패한다
}

func (p *phones) Verify(_ context.Context, idToken string) (phoneauth.Identity, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if id, ok := p.accounts[idToken[min(3, len(idToken)):]]; ok {
		return id, nil
	}
	return phoneauth.Identity{}, phoneauth.ErrInvalid
}

func (p *phones) NewSession(_ context.Context, idToken string, _ time.Duration) (string, error) {
	return "session:" + idToken[3:], p.down
}

func (p *phones) SessionUID(_ context.Context, session string) (string, error) {
	if uid, ok := strings.CutPrefix(session, "session:"); ok {
		return uid, nil
	}
	return "", phoneauth.ErrInvalid
}

func (p *phones) Delete(_ context.Context, uid string) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.down == nil {
		delete(p.accounts, uid)
	}
	return p.down
}

type env struct {
	*testing.T
	ctx    context.Context
	db     *pgxpool.Pool
	svc    *app.Service
	phones *phones
	now    time.Time
}

func newEnv(t *testing.T) *env {
	t.Parallel()
	e := &env{
		T: t, ctx: t.Context(), db: pgtest.NewPool(t),
		phones: &phones{accounts: map[string]phoneauth.Identity{}},
		now:    time.Date(2026, 12, 30, 12, 0, 0, 0, rules.Seoul),
	}
	e.svc = &app.Service{
		DB: e.db, Phones: e.phones, HMACKey: key, PublicURL: "https://fm.test",
		Now: func() time.Time { return e.now }, Log: slog.New(slog.DiscardHandler),
	}
	return e
}

// text 는 phone 으로 문자 인증을 마친 ID 토큰이다. 이미 있는 번호면 같은 uid 다.
func (e *env) text(phone string) string {
	e.phones.mu.Lock()
	defer e.phones.mu.Unlock()
	for uid, a := range e.phones.accounts {
		if a.Phone == phone {
			a.VerifiedAt = e.now
			e.phones.accounts[uid] = a
			return "id:" + uid
		}
	}
	e.phones.n++
	uid := "uid" + string(rune('0'+e.phones.n))
	e.phones.accounts[uid] = phoneauth.Identity{UID: uid, Phone: phone, VerifiedAt: e.now}
	return "id:" + uid
}

func (e *env) firebaseUIDs() []string { return slices.Sorted(maps.Keys(e.phones.accounts)) }

func (e *env) exec(sql string, args ...any) {
	e.Helper()
	if _, err := e.db.Exec(e.ctx, sql, args...); err != nil {
		e.Fatalf("%v\n%s", err, sql)
	}
}

func scan[V any](e *env, sql string, args ...any) V {
	e.Helper()
	var v V
	if err := e.db.QueryRow(e.ctx, sql, args...).Scan(&v); err != nil {
		e.Fatalf("%v\n%s", err, sql)
	}
	return v
}

func (e *env) code(err error, want apierr.Code) {
	e.Helper()
	if got := apierr.CodeOf(err); got != want || err == nil {
		e.Fatalf("오류 %q(%v), 기대 %q", got, err, want)
	}
}

func consents(kinds ...string) []api.ConsentItem {
	var out []api.ConsentItem
	for _, k := range kinds {
		out = append(out, api.ConsentItem{Kind: k, Version: "2026-12-01"})
	}
	return out
}

func form(idToken string) api.SignUpRequest {
	return api.SignUpRequest{
		IDToken: idToken, Client: "web", Route: "area", BirthDate: "1996-04-12", Gender: "female",
		Consents: consents("terms", "privacy", "adult", "retention"),
	}
}

func (e *env) signUp(phone string) (*api.AuthResult, api.Caller) {
	e.Helper()
	res, err := e.svc.SignUp(e.ctx, form(e.text(phone)))
	if err != nil {
		e.Fatal(err)
	}
	return res, e.caller(res)
}

func (e *env) caller(res *api.AuthResult) api.Caller {
	e.Helper()
	c, err := e.svc.Authenticate(e.ctx, res.SessionToken, true)
	if err != nil {
		e.Fatal(err)
	}
	return c
}

const (
	alice = "+821012345678"
	bob   = "+821087654321"
)

func TestSignUp(t *testing.T) {
	e := newEnv(t)
	res, c := e.signUp(alice)
	me := res.Me
	if !res.Created || c.UserID != me.ID || !res.SessionExpiresAt.Equal(e.now.Add(14*24*time.Hour)) {
		t.Fatalf("%+v %+v", res, c)
	}
	if me.Route != "area" || me.Gender != "female" || me.BirthYear != 1996 || me.Email != nil || me.CompanyDomain != nil ||
		!me.NotifyEmail || !me.CreatedAt.Equal(e.now) || len(me.Consents) != 4 || !me.Consents[0].AgreedAt.Equal(e.now) {
		t.Fatalf("%+v", me)
	}
	// 번호와 생년월일의 원문이 어느 열에도 없어야 한다.
	row := scan[string](e, `SELECT users::text FROM users`)
	for _, leak := range []string{"1012345678", "04-12"} {
		if strings.Contains(row, leak) {
			t.Fatalf("users 에 %q 가 남았습니다: %s", leak, row)
		}
	}
	// 제외·지목 목록에 적는 번호와 맞춰 볼 수 있어야 한다.
	if !bytes.Equal(scan[[]byte](e, `SELECT phone_hmac FROM users`), rules.PhoneHMAC(key, "01012345678")) {
		t.Fatal("phone_hmac 이 적은 번호의 HMAC 과 다릅니다")
	}
}

func TestSignUpAgainIsLogin(t *testing.T) {
	e := newEnv(t)
	first, _ := e.signUp(alice)
	again := form(e.text(alice))
	again.Gender, again.BirthDate, again.Consents = "x", "2020-01-01", nil // 보지 않는다
	res, err := e.svc.SignUp(e.ctx, again)
	if err != nil || res.Created || res.Me.ID != first.Me.ID || res.Me.Gender != "female" {
		t.Fatalf("%+v %v", res, err)
	}
}

// 계정을 만들지 않으면 오류 코드가 명세대로이고, Firebase 에도 번호가 남지 않아야 한다.
func TestSignUpRefused(t *testing.T) {
	e := newEnv(t)
	e.exec(`INSERT INTO banned_identities (phone_hmac, reason, created_at, expires_at) VALUES
		($1, '시험', $3, NULL), ($2, '시험', $3, $4)`,
		rules.PhoneHMAC(key, "01000000001"), rules.PhoneHMAC(key, "01000000002"), e.now.Add(-48*time.Hour), e.now.Add(-time.Hour))

	for name, c := range map[string]struct {
		phone string
		edit  func(*api.SignUpRequest)
		want  apierr.Code
	}{
		"만 19세":        {alice, func(r *api.SignUpRequest) { r.BirthDate = "2006-12-31" }, apierr.AgeOutOfRange},
		"만 40세":        {alice, func(r *api.SignUpRequest) { r.BirthDate = "1986-12-30" }, apierr.AgeOutOfRange},
		"없는 날짜":        {alice, func(r *api.SignUpRequest) { r.BirthDate = "1996-02-30" }, apierr.InvalidRequest},
		"성별 없음":        {alice, func(r *api.SignUpRequest) { r.Gender = "" }, apierr.InvalidRequest},
		"모르는 경로":       {alice, func(r *api.SignUpRequest) { r.Route = "work" }, apierr.InvalidRequest},
		"필수 동의 빠짐":     {alice, func(r *api.SignUpRequest) { r.Consents = consents("terms", "privacy") }, apierr.ConsentRequired},
		"지난 버전":        {alice, func(r *api.SignUpRequest) { r.Consents[0].Version = "2026-01-01" }, apierr.ConsentOutdated},
		"없는 링크":        {alice, func(r *api.SignUpRequest) { r.Route, r.InviteCode = "invite", "ABCDEFGHJK" }, apierr.InviteInvalid},
		"제한된 번호":       {"+821000000001", func(*api.SignUpRequest) {}, apierr.AccountBanned},
		"외국 번호":        {"+16505550100", func(*api.SignUpRequest) {}, apierr.PhoneUnverified},
		"인증한 지 5분이 지남": {alice, func(*api.SignUpRequest) { e.now = e.now.Add(5*time.Minute + time.Second) }, apierr.PhoneUnverified},
	} {
		in := form(e.text(c.phone))
		c.edit(&in)
		_, err := e.svc.SignUp(e.ctx, in)
		if got := apierr.CodeOf(err); got != c.want {
			t.Errorf("%s: %q(%v), 기대 %q", name, got, err, c.want)
		}
		if left := e.firebaseUIDs(); len(left) != 0 {
			t.Errorf("%s: Firebase 에 %v 가 남았습니다", name, left)
		}
	}
	if n := scan[int](e, `SELECT count(*) FROM users`); n != 0 {
		t.Errorf("계정이 %d개 생겼습니다", n)
	}
	e.signUp("+821000000002") // 제한 기한이 지난 번호

	for _, in := range []api.SignUpRequest{{IDToken: "", Client: "web"}, {IDToken: "id:uid1", Client: "tv"}} {
		_, err := e.svc.SignUp(e.ctx, in)
		e.code(err, apierr.InvalidRequest)
	}
	_, err := e.svc.SignUp(e.ctx, form("id:forged"))
	e.code(err, apierr.PhoneUnverified)
}

func TestSignUpWithLink(t *testing.T) {
	e := newEnv(t)
	season(e, "recruiting")
	in := form(e.text(alice))
	in.Route, in.InviteCode = "invite", "ABCDEFGHJK"
	res, err := e.svc.SignUp(e.ctx, in)
	if err != nil || res.Me.Route != "invite" {
		t.Fatalf("%+v %v", res, err)
	}

	e.now = e.now.Add(8 * 24 * time.Hour) // 모집 마감 뒤
	in = form(e.text(bob))
	in.Route, in.InviteCode = "invite", "ABCDEFGHJK"
	_, err = e.svc.SignUp(e.ctx, in)
	e.code(err, apierr.InviteInvalid)
}

func TestSignUpTwiceAtOnce(t *testing.T) {
	e := newEnv(t)
	in := form(e.text(alice))
	var wg sync.WaitGroup
	var mu sync.Mutex
	created := 0
	for range 8 {
		wg.Go(func() {
			res, err := e.svc.SignUp(e.ctx, in)
			mu.Lock()
			defer mu.Unlock()
			if err != nil {
				t.Error(err)
			} else if res.Created {
				created++
			}
		})
	}
	wg.Wait()
	if n := scan[int](e, `SELECT count(*) FROM users`); n != 1 || created != 1 || len(e.firebaseUIDs()) != 1 {
		t.Fatalf("계정 %d개, created %d번, Firebase %v", n, created, e.firebaseUIDs())
	}
}

func TestLogIn(t *testing.T) {
	e := newEnv(t)
	login := func(phone string) (*api.AuthResult, error) {
		return e.svc.LogIn(e.ctx, api.LogInRequest{IDToken: e.text(phone), Client: "app"})
	}
	joined, oldSession := e.signUp(alice)

	_, err := login(bob)
	e.code(err, apierr.NoAccount)
	if left := e.firebaseUIDs(); !slices.Equal(left, []string{"uid1"}) {
		t.Fatalf("가입하지 않은 번호가 Firebase 에 남았습니다: %v", left)
	}

	res, err := login(alice)
	if err != nil || res.Created || res.Me.ID != joined.Me.ID {
		t.Fatalf("%+v %v", res, err)
	}

	// 같은 번호의 uid 가 바뀌면 그 회원의 uid 를 고친다. 예전 uid 의 세션은 끝난다.
	delete(e.phones.accounts, "uid1")
	if res, err = login(alice); err != nil || res.Me.ID != joined.Me.ID {
		t.Fatalf("%+v %v", res, err)
	}
	if uid := scan[string](e, `SELECT auth_subject FROM users`); uid == "uid1" {
		t.Fatal("auth_subject 를 고치지 않았습니다")
	}
	_, err = e.svc.Authenticate(e.ctx, oldSession.SessionToken, true)
	e.code(err, apierr.Unauthenticated)
}

func TestSuspended(t *testing.T) {
	e := newEnv(t)
	res, _ := e.signUp(alice)
	e.exec(`UPDATE users SET status = 'suspended'`)
	_, err := e.svc.Authenticate(e.ctx, res.SessionToken, true)
	e.code(err, apierr.Unauthenticated)
	_, err = e.svc.LogIn(e.ctx, api.LogInRequest{IDToken: e.text(alice), Client: "web"})
	e.code(err, apierr.AccountBanned)
	if len(e.firebaseUIDs()) != 1 {
		t.Fatal("회원의 Firebase 계정은 지우지 않습니다")
	}
}

func TestAuthenticateRejects(t *testing.T) {
	e := newEnv(t)
	for _, token := range []string{"", "forged", "session:stranger", strings.Repeat("a", 5000)} {
		_, err := e.svc.Authenticate(e.ctx, token, true)
		e.code(err, apierr.Unauthenticated)
	}
}

func TestUpdateMe(t *testing.T) {
	e := newEnv(t)
	_, c := e.signUp(alice)
	email, off := " Doyun@Example.co.kr ", false
	me, err := e.svc.UpdateMe(e.ctx, c, api.MePatch{Email: &email})
	if err != nil || *me.Email != "doyun@example.co.kr" || *me.CompanyDomain != "example.co.kr" || !me.NotifyEmail {
		t.Fatalf("%+v %v", me, err)
	}
	me, err = e.svc.UpdateMe(e.ctx, c, api.MePatch{NotifyEmail: &off})
	if err != nil || me.NotifyEmail || *me.Email != "doyun@example.co.kr" {
		t.Fatalf("%+v %v", me, err)
	}
	for _, bad := range []string{"doyun", "doyun@gmail.com", "doyun@mailinator.com"} {
		_, err = e.svc.UpdateMe(e.ctx, c, api.MePatch{Email: &bad})
		e.code(err, apierr.InvalidRequest)
	}
	if me, err = e.svc.GetMe(e.ctx, c); err != nil || *me.Email != "doyun@example.co.kr" {
		t.Fatalf("거절한 메일로 바뀌었습니다: %+v %v", me, err)
	}
	_, err = e.svc.UpdateMe(e.ctx, c, api.MePatch{})
	e.code(err, apierr.InvalidRequest)
}

func TestConsents(t *testing.T) {
	e := newEnv(t)
	_, c := e.signUp(alice)
	kinds := func(me *api.Me) (out []string) {
		for _, a := range me.Consents {
			out = append(out, a.Kind)
		}
		return out
	}
	joinedAt := e.now
	e.now = e.now.Add(time.Hour)

	me, err := e.svc.AgreeConsents(e.ctx, c, api.ConsentRequest{Items: consents("sensitive", "terms")})
	if err != nil || !slices.Equal(kinds(me), []string{"terms", "privacy", "adult", "sensitive", "retention"}) {
		t.Fatalf("%+v %v", me, err)
	}
	if !me.Consents[0].AgreedAt.Equal(joinedAt) || !me.Consents[3].AgreedAt.Equal(e.now) {
		t.Fatalf("처음 동의한 시각을 남겨야 합니다: %+v", me.Consents)
	}

	// 민감정보 동의를 철회하면 종교 문항의 답만 지운다.
	id := season(e, "recruiting")
	e.exec(`INSERT INTO entries (season_id, user_id, gender, survey) VALUES ($1, $2, 'female', '{"religion": {"value": 1}, "drinking": {"value": 2}}')`, id, c.UserID)
	for _, k := range []string{"sensitive", "retention"} {
		if err := e.svc.WithdrawConsent(e.ctx, c, k); err != nil {
			t.Fatal(err)
		}
	}
	if s := scan[string](e, `SELECT survey::text FROM entries`); s != `{"drinking": {"value": 2}}` {
		t.Fatal(s)
	}
	if me, _ = e.svc.GetMe(e.ctx, c); !slices.Equal(kinds(me), []string{"terms", "privacy", "adult"}) {
		t.Fatalf("%+v", me.Consents)
	}

	e.now = e.now.Add(time.Hour) // 다시 동의하면 새로 동의한 시각이 된다
	me, err = e.svc.AgreeConsents(e.ctx, c, api.ConsentRequest{Items: consents("retention")})
	if err != nil || !me.Consents[3].AgreedAt.Equal(e.now) {
		t.Fatalf("%+v %v", me, err)
	}

	e.code(e.svc.WithdrawConsent(e.ctx, c, "terms"), apierr.NotFound)
	_, err = e.svc.AgreeConsents(e.ctx, c, api.ConsentRequest{})
	e.code(err, apierr.InvalidRequest)
	_, err = e.svc.AgreeConsents(e.ctx, c, api.ConsentRequest{Items: []api.ConsentItem{{Kind: "terms", Version: "old"}}})
	e.code(err, apierr.ConsentOutdated)
}

func TestDeleteMe(t *testing.T) {
	e := newEnv(t)
	res, c := e.signUp(alice)

	// Firebase 가 실패하면 아무것도 지우지 않아서 다시 시도할 수 있다.
	e.phones.down = errors.New("firebase down")
	if err := e.svc.DeleteMe(e.ctx, c); !errors.Is(err, e.phones.down) {
		t.Fatal(err)
	}
	e.caller(res)

	e.phones.down = nil
	if err := e.svc.DeleteMe(e.ctx, c); err != nil {
		t.Fatal(err)
	}
	if n := scan[int](e, `SELECT (SELECT count(*) FROM users) + (SELECT count(*) FROM consents)`); n != 0 || len(e.firebaseUIDs()) != 0 {
		t.Fatalf("행 %d개, Firebase %v 가 남았습니다", n, e.firebaseUIDs())
	}
	_, err := e.svc.Authenticate(e.ctx, res.SessionToken, true)
	e.code(err, apierr.Unauthenticated)

	if again, _ := e.signUp(alice); !again.Created || again.Me.ID == res.Me.ID {
		t.Fatalf("다시 가입하면 새 계정이어야 합니다: %+v", again)
	}
}

// 계정을 저장한 뒤 Firebase 가 실패해도, 다시 시도하면 그 계정으로 로그인된다.
func TestRetryAfterSessionFailure(t *testing.T) {
	e := newEnv(t)
	e.phones.down = errors.New("firebase down")
	if _, err := e.svc.SignUp(e.ctx, form(e.text(alice))); !errors.Is(err, e.phones.down) {
		t.Fatal(err)
	}
	e.phones.down = nil
	if res, _ := e.signUp(alice); res.Created {
		t.Fatal("이미 만든 계정으로 로그인해야 합니다")
	}
}

// season 은 e.now 에 모집을 시작해 7일 뒤 마감하는 시즌이다.
func season(e *env, phase string) int {
	e.Helper()
	day := func(n int) time.Time { return e.now.Add(time.Duration(n) * 24 * time.Hour) }
	return scan[int](e, `
		INSERT INTO seasons (name, phase, survey_version, invite_code, recruit_ends_at, interest_ends_at, rank_ends_at,
		                     announce_at, rematch_at, purge_at, expected_match_pct)
		VALUES ('SEASON 01', $1, '1', 'ABCDEFGHJK', $2, $3, $4, $5, $6, $7, 62.5) RETURNING id`,
		phase, day(7), day(10), day(13), day(14), day(17), day(60))
}

func TestSeasonAndInvite(t *testing.T) {
	e := newEnv(t)
	_, err := e.svc.GetCurrentSeason(e.ctx)
	e.code(err, apierr.NotFound)

	id := season(e, "draft")
	_, err = e.svc.GetCurrentSeason(e.ctx)
	e.code(err, apierr.NotFound)
	_, err = e.svc.GetInvite(e.ctx, "ABCDEFGHJK")
	e.code(err, apierr.NotFound)

	e.exec(`UPDATE seasons SET phase = 'recruiting'`)
	for i, phone := range []string{alice, bob, "+821011112222"} {
		res, _ := e.signUp(phone)
		e.exec(`INSERT INTO entries (season_id, user_id, gender, status, age_set_at, ready_at) VALUES ($1, $2, $3, $4, $5, $5)`,
			id, res.Me.ID, []string{"female", "male", "male"}[i], []string{"ready", "ready", "onboarding"}[i], e.now)
	}
	s, err := e.svc.GetCurrentSeason(e.ctx)
	if err != nil {
		t.Fatal(err)
	}
	if s.ID != id || s.Phase != "recruiting" || s.CandidatesK != 8 || len(s.RecruitArea.Zones) != 3 ||
		!s.Schedule.RecruitEndsAt.Equal(e.now.Add(7*24*time.Hour)) || !s.Schedule.AcceptEndsAt.Equal(e.now.Add(16*24*time.Hour)) ||
		s.Stats.Participants != 2 || s.Stats.Women != 1 || s.Stats.Men != 1 || *s.Stats.ExpectedMatchPct != 62.5 {
		t.Fatalf("%+v", s)
	}

	inv, err := e.svc.GetInvite(e.ctx, "ABCDEFGHJK")
	if err != nil || !inv.Valid || inv.Season.ID != id {
		t.Fatalf("%+v %v", inv, err)
	}
	e.now = e.now.Add(7 * 24 * time.Hour)
	if inv, err = e.svc.GetInvite(e.ctx, "ABCDEFGHJK"); err != nil || inv.Valid {
		t.Fatalf("마감 시각부터는 쓸 수 없습니다: %+v %v", inv, err)
	}
}

func TestConsentDocs(t *testing.T) {
	list, err := (&app.Service{PublicURL: "https://fm.test"}).ListCurrentConsents(t.Context())
	if err != nil || len(list.Documents) != 5 || list.Documents[0].URL != "https://fm.test/docs/terms.html" {
		t.Fatalf("%+v %v", list, err)
	}
}
