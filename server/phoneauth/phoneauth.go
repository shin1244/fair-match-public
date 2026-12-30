// Package phoneauth 는 휴대폰 인증을 맡긴 Firebase Authentication 과 이야기한다.
// 서버에서 Firebase 를 아는 곳은 이 패키지뿐이다(웹은 web/src/app/phoneAuth.ts).
//
// 문자 코드를 보내고 확인하는 일은 클라이언트와 Firebase 가 한다. 서버는 그 결과인 ID 토큰을
// 확인하고, 로그인을 이어 갈 세션 쿠키를 받는다. 서명 확인은 Firebase Admin SDK 에 맡긴다.
package phoneauth

import (
	"context"
	"errors"
	"fmt"
	"time"

	firebase "firebase.google.com/go/v4"
	"firebase.google.com/go/v4/auth"
)

// ErrInvalid 는 토큰이 틀리거나 만료됐거나, 휴대폰으로 인증한 것이 아니라는 뜻이다.
// 다른 오류는 확인하지 못한 것(네트워크, 권한)이므로 틀린 토큰으로 다루지 않는다.
var ErrInvalid = errors.New("phoneauth: invalid token")

// Identity 는 휴대폰 인증을 마친 사람이다.
type Identity struct {
	UID        string
	Phone      string    // E.164(+821012345678)
	VerifiedAt time.Time // 문자 코드를 확인한 시각
}

// 응답을 기다리는 시간. 서버의 WriteTimeout 보다 짧아야 한다.
const timeout = 8 * time.Second

// Firebase 는 Firebase 프로젝트 하나의 휴대폰 인증이다.
type Firebase struct{ client *auth.Client }

// NewFirebase 는 projectID 의 토큰만 받는 Firebase 를 만든다. 자격 증명은 실행 환경의 서비스 계정을 쓴다.
//
// FIREBASE_AUTH_EMULATOR_HOST 가 있으면 SDK 가 에뮬레이터에 붙고 서명을 확인하지 않는다.
// 운영에서 켜지지 않도록 config 가 막는다.
func NewFirebase(ctx context.Context, projectID string) (*Firebase, error) {
	app, err := firebase.NewApp(ctx, &firebase.Config{ProjectID: projectID})
	if err != nil {
		return nil, fmt.Errorf("firebase: %w", err)
	}
	client, err := app.Auth(ctx)
	if err != nil {
		return nil, fmt.Errorf("firebase auth: %w", err)
	}
	return &Firebase{client: client}, nil
}

// Verify 는 ID 토큰의 서명, 프로젝트, 만료를 확인하고 인증한 번호를 꺼낸다.
func (f *Firebase) Verify(ctx context.Context, idToken string) (Identity, error) {
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	t, err := f.client.VerifyIDToken(ctx, idToken)
	if err != nil {
		return Identity{}, invalidOr(err, auth.IsIDTokenInvalid(err))
	}
	phone, _ := t.Claims["phone_number"].(string)
	if t.Firebase.SignInProvider != "phone" || phone == "" {
		return Identity{}, fmt.Errorf("%w: sign_in_provider %q", ErrInvalid, t.Firebase.SignInProvider)
	}
	return Identity{UID: t.UID, Phone: phone, VerifiedAt: time.Unix(t.AuthTime, 0)}, nil
}

// NewSession 은 확인을 마친 ID 토큰으로 ttl(5분~14일) 동안 쓸 세션 쿠키를 받는다.
func (f *Firebase) NewSession(ctx context.Context, idToken string, ttl time.Duration) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	return f.client.SessionCookie(ctx, idToken, ttl)
}

// SessionUID 는 세션 쿠키의 서명과 만료를 확인하고 uid 를 돌려준다. Firebase 를 매번 부르지
// 않으므로, 막은 계정인지는 부르는 쪽이 DB 에서 확인한다.
func (f *Firebase) SessionUID(ctx context.Context, session string) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	t, err := f.client.VerifySessionCookie(ctx, session)
	if err != nil {
		return "", invalidOr(err, auth.IsSessionCookieInvalid(err))
	}
	return t.UID, nil
}

// Delete 는 Firebase 에 남은 계정과 전화번호를 지운다. 이미 없으면 지운 것으로 본다.
func (f *Firebase) Delete(ctx context.Context, uid string) error {
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	if err := f.client.DeleteUser(ctx, uid); err != nil && !auth.IsUserNotFound(err) {
		return err
	}
	return nil
}

func invalidOr(err error, invalid bool) error {
	if invalid || auth.IsUserNotFound(err) { // 지운 계정인지는 에뮬레이터만 알려 준다
		return fmt.Errorf("%w: %v", ErrInvalid, err)
	}
	return err
}
