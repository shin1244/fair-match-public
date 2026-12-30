package phoneauth_test

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/shin1244/fair-match-public/server/phoneauth"
)

const project = "demo-fair-match"

// Firebase 에뮬레이터로 문자 인증부터 탈퇴까지 해 본다. 에뮬레이터가 없으면 건너뛴다.
//
//	npx firebase-tools emulators:exec --only auth --project demo-fair-match "go test ./server/phoneauth"
func TestEmulator(t *testing.T) {
	host := os.Getenv("FIREBASE_AUTH_EMULATOR_HOST")
	if host == "" {
		t.Skip("FIREBASE_AUTH_EMULATOR_HOST 가 없어 건너뜁니다")
	}
	f, err := phoneauth.NewFirebase(t.Context(), project)
	if err != nil {
		t.Fatal(err)
	}
	const phone = "+821012345678"
	idToken := signIn(t, host, phone)

	who, err := f.Verify(t.Context(), idToken)
	if err != nil || who.Phone != phone || who.UID == "" || time.Since(who.VerifiedAt).Abs() > time.Minute {
		t.Fatalf("%+v %v", who, err)
	}
	session, err := f.NewSession(t.Context(), idToken, 14*24*time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	if uid, err := f.SessionUID(t.Context(), session); err != nil || uid != who.UID {
		t.Fatalf("%q %v", uid, err)
	}
	// 두 토큰은 서로 대신할 수 없다.
	if _, err := f.Verify(t.Context(), session); !errors.Is(err, phoneauth.ErrInvalid) {
		t.Fatalf("세션을 ID 토큰으로 받았습니다: %v", err)
	}
	if _, err := f.SessionUID(t.Context(), idToken); !errors.Is(err, phoneauth.ErrInvalid) {
		t.Fatalf("ID 토큰을 세션으로 받았습니다: %v", err)
	}

	for range 2 { // 이미 지운 계정도 지운 것으로 본다
		if err := f.Delete(t.Context(), who.UID); err != nil {
			t.Fatal(err)
		}
	}
	if again := signIn(t, host, phone); again == "" {
		t.Fatal("지운 번호로 다시 인증할 수 있어야 합니다")
	}
}

// 서명이 없거나 틀린 토큰은 받지 않아야 한다. 에뮬레이터는 서명을 보지 않으므로 여기서 따로 확인한다.
func TestForgedToken(t *testing.T) {
	t.Setenv("FIREBASE_AUTH_EMULATOR_HOST", "")
	// SDK 는 자격 증명이 있어야 뜬다. 토큰 확인에는 쓰지 않으므로 가짜면 된다.
	adc := filepath.Join(t.TempDir(), "adc.json")
	if err := os.WriteFile(adc, []byte(`{"type":"authorized_user","client_id":"x","client_secret":"x","refresh_token":"x"}`), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("GOOGLE_APPLICATION_CREDENTIALS", adc)
	f, err := phoneauth.NewFirebase(t.Context(), project)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().Unix()
	claims := map[string]any{
		"iss": "https://securetoken.google.com/" + project, "aud": project, "sub": "attacker", "user_id": "attacker",
		"iat": now, "exp": now + 3600, "auth_time": now, "phone_number": "+821012345678",
		"firebase": map[string]any{"sign_in_provider": "phone"},
	}
	for name, token := range map[string]string{
		"서명 없음(alg none)": jwt(map[string]any{"alg": "none", "typ": "JWT"}, claims, ""),
		"모르는 키로 서명":       jwt(map[string]any{"alg": "RS256", "kid": "forged"}, claims, "c2lnbmF0dXJl"),
		"토큰 아님":           "abc",
	} {
		who, err := f.Verify(t.Context(), token)
		t.Logf("%s: %v", name, err)
		if err == nil {
			t.Errorf("%s: %+v 로 받아들였습니다", name, who)
		} else if name != "모르는 키로 서명" && !errors.Is(err, phoneauth.ErrInvalid) {
			t.Errorf("%s: %v", name, err) // 모르는 키는 공개 키를 받아 와야 알 수 있어, 네트워크가 없으면 다른 오류다
		}
	}
}

func jwt(header, claims any, sig string) string {
	enc := func(v any) string {
		b, _ := json.Marshal(v)
		return base64.RawURLEncoding.EncodeToString(b)
	}
	return enc(header) + "." + enc(claims) + "." + sig
}

// signIn 은 에뮬레이터에서 문자를 받아 ID 토큰을 얻는다. 웹의 phoneAuth.ts 가 하는 일이다.
func signIn(t *testing.T, host, phone string) string {
	t.Helper()
	call := func(method, path string, in, out any) {
		t.Helper()
		var body bytes.Buffer
		if in != nil {
			_ = json.NewEncoder(&body).Encode(in)
		}
		req, _ := http.NewRequest(method, "http://"+host+path, &body)
		req.Header.Set("Content-Type", "application/json")
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		if err := json.NewDecoder(res.Body).Decode(out); err != nil || res.StatusCode != 200 {
			t.Fatalf("%s: %d %v", path, res.StatusCode, err)
		}
	}
	var sent struct{ SessionInfo string }
	call("POST", "/identitytoolkit.googleapis.com/v1/accounts:sendVerificationCode?key=x",
		map[string]any{"phoneNumber": phone, "recaptchaToken": "x"}, &sent)
	var codes struct {
		VerificationCodes []struct{ SessionInfo, Code string }
	}
	call("GET", "/emulator/v1/projects/"+project+"/verificationCodes", nil, &codes)
	for _, c := range codes.VerificationCodes {
		if c.SessionInfo == sent.SessionInfo {
			var done struct{ IDToken string }
			call("POST", "/identitytoolkit.googleapis.com/v1/accounts:signInWithPhoneNumber?key=x",
				map[string]any{"sessionInfo": sent.SessionInfo, "code": c.Code}, &done)
			return done.IDToken
		}
	}
	t.Fatal("보낸 문자를 찾지 못했습니다")
	return ""
}
