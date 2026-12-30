// Package config 는 환경 변수에서 서버 설정을 읽는다. 비밀값(DB 비밀번호, HMAC 키)은
// 저장소에 넣지 않고 환경 변수로만 받는다.
package config

import (
	"encoding/base64"
	"errors"
	"fmt"
	"net/url"
	"strings"
)

// 환경 변수 이름. 뜻과 만드는 법은 server/README.md 에 있다.
const (
	EnvDatabase  = "DATABASE_URL"
	EnvHMACKey   = "FM_HMAC_KEY"
	EnvProject   = "FM_FIREBASE_PROJECT"
	EnvPublicURL = "FM_PUBLIC_URL"
)

// MinHMACKeyBytes 는 HMAC-SHA256 키의 최소 길이다.
const MinHMACKeyBytes = 32

// Config 는 회원 기능을 켠 서버의 설정이다.
type Config struct {
	DatabaseURL string
	// HMACKey 는 전화번호의 HMAC 키다. 원문을 저장하지 않아서, 바꾸면 기존 회원을 찾을 수 없다.
	HMACKey         []byte
	FirebaseProject string
	PublicURL       string // 웹 주소(끝의 / 없이). 동의서 주소의 앞부분이다
}

// Load 는 getenv(보통 os.Getenv)로 설정을 읽는다.
//
// DATABASE_URL 이 없으면 ok 가 false 다. 회원 기능 없이 모집 전 응답만 한다는 뜻이다.
// DATABASE_URL 이 있는데 나머지가 틀리면 문제를 한 번에 모두 알려 준다.
func Load(getenv func(string) string) (c Config, ok bool, err error) {
	get := func(k string) string { return strings.TrimSpace(getenv(k)) }
	c = Config{
		DatabaseURL:     get(EnvDatabase),
		FirebaseProject: get(EnvProject),
		PublicURL:       strings.TrimRight(get(EnvPublicURL), "/"),
	}
	if c.DatabaseURL == "" {
		return Config{}, false, nil
	}

	var errs []error
	if c.HMACKey, err = base64.StdEncoding.DecodeString(get(EnvHMACKey)); err != nil {
		errs = append(errs, fmt.Errorf("%s 가 base64 가 아니에요", EnvHMACKey))
	} else if len(c.HMACKey) < MinHMACKeyBytes {
		errs = append(errs, fmt.Errorf("%s 가 %d바이트예요. %d바이트 이상이어야 해요", EnvHMACKey, len(c.HMACKey), MinHMACKeyBytes))
	}
	if c.FirebaseProject == "" {
		errs = append(errs, fmt.Errorf("%s 가 비었어요", EnvProject))
	}
	if u, err := url.Parse(c.PublicURL); err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" {
		errs = append(errs, fmt.Errorf("%s 가 http(s) 주소가 아니에요", EnvPublicURL))
	}
	// 에뮬레이터에 붙으면 Firebase SDK 가 토큰의 서명을 확인하지 않아서 누구로든 로그인할 수 있다.
	if get("FIREBASE_AUTH_EMULATOR_HOST") != "" && get("K_SERVICE") != "" {
		errs = append(errs, errors.New("Cloud Run 에서는 FIREBASE_AUTH_EMULATOR_HOST 를 쓸 수 없어요"))
	}
	if len(errs) > 0 {
		return Config{}, false, errors.Join(errs...)
	}
	return c, true, nil
}
