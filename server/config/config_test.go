package config_test

import (
	"encoding/base64"
	"maps"
	"strings"
	"testing"

	"github.com/shin1244/fair-match-public/server/config"
)

var full = map[string]string{
	"DATABASE_URL":        "postgres:///fm",
	"FM_HMAC_KEY":         base64.StdEncoding.EncodeToString([]byte("0123456789abcdef0123456789abcdef")),
	"FM_FIREBASE_PROJECT": "demo-fair-match",
	"FM_PUBLIC_URL":       "https://example.org/",
}

func load(over map[string]string) (config.Config, bool, error) {
	env := maps.Clone(full)
	maps.Copy(env, over)
	return config.Load(func(k string) string { return env[k] })
}

func TestLoad(t *testing.T) {
	c, ok, err := load(nil)
	if err != nil || !ok {
		t.Fatal(ok, err)
	}
	if len(c.HMACKey) != 32 || c.PublicURL != "https://example.org" || c.FirebaseProject != "demo-fair-match" {
		t.Fatalf("%+v", c)
	}
}

func TestNoDatabase(t *testing.T) {
	// 지금 배포된 서버처럼 아무 설정이 없어도 떠야 한다.
	if _, ok, err := config.Load(func(string) string { return "" }); ok || err != nil {
		t.Fatal(ok, err)
	}
	if _, ok, err := load(map[string]string{"DATABASE_URL": " "}); ok || err != nil {
		t.Fatal(ok, err)
	}
}

func TestLoadErrors(t *testing.T) {
	for name, c := range map[string]struct {
		over map[string]string
		want []string
	}{
		"짧은 키":       {map[string]string{"FM_HMAC_KEY": "c2hvcnQ="}, []string{"FM_HMAC_KEY"}},
		"base64 아님":  {map[string]string{"FM_HMAC_KEY": "***"}, []string{"FM_HMAC_KEY"}},
		"주소 아님":      {map[string]string{"FM_PUBLIC_URL": "example.org"}, []string{"FM_PUBLIC_URL"}},
		"여럿이면 한 번에":  {map[string]string{"FM_HMAC_KEY": "", "FM_FIREBASE_PROJECT": "", "FM_PUBLIC_URL": ""}, []string{"FM_HMAC_KEY", "FM_FIREBASE_PROJECT", "FM_PUBLIC_URL"}},
		"운영에서 에뮬레이터": {map[string]string{"FIREBASE_AUTH_EMULATOR_HOST": "127.0.0.1:9099", "K_SERVICE": "fair-match-api"}, []string{"EMULATOR"}},
	} {
		_, ok, err := load(c.over)
		if ok || err == nil {
			t.Errorf("%s: 오류여야 합니다", name)
			continue
		}
		for _, w := range c.want {
			if !strings.Contains(err.Error(), w) {
				t.Errorf("%s: %q 에 %s 가 없습니다", name, err, w)
			}
		}
		if s := c.over["FM_HMAC_KEY"]; s != "" && strings.Contains(err.Error(), s) {
			t.Errorf("%s: 오류에 키가 나왔습니다", name)
		}
	}
	if _, ok, err := load(map[string]string{"FIREBASE_AUTH_EMULATOR_HOST": "127.0.0.1:9099"}); !ok || err != nil {
		t.Errorf("내 컴퓨터에서는 에뮬레이터를 쓸 수 있어야 합니다: %v", err)
	}
}
