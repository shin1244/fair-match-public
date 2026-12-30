package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"math"
	"mime"
	"net/http"
	"strconv"

	"github.com/shin1244/fair-match-public/server/apierr"
)

// maxBody 는 JSON 본문 크기 한도다. 가장 긴 입력(신고 1,000자)도 충분히 들어간다.
const maxBody = 64 << 10

func writeJSON(w http.ResponseWriter, status int, v any) {
	h := w.Header()
	h.Set("Content-Type", "application/json; charset=utf-8")
	h.Set("Cache-Control", "no-store")
	h.Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, e *apierr.Error) {
	if e.RetryAfter > 0 {
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(e.RetryAfter.Seconds()))))
	}
	body := map[string]any{"code": e.Code, "message": e.Message}
	if len(e.Fields) > 0 {
		body["fields"] = e.Fields
	}
	writeJSON(w, e.Status(), map[string]any{"error": body})
}

// readJSON 은 본문을 읽는다. 모르는 필드는 무시한다. JSON 이라고 밝힌 요청만 받는다. 다른 사이트의
// <form> 은 이 Content-Type 을 보낼 수 없어서, 남의 계정으로 로그인시키는 요청을 막는다.
func readJSON[T any](r *http.Request) (T, error) {
	var v T
	bad := apierr.New(apierr.InvalidRequest)
	if ct, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type")); ct != "application/json" {
		return v, bad.WithField("Content-Type", "application/json")
	}
	b, err := io.ReadAll(http.MaxBytesReader(nil, r.Body, maxBody))
	if err != nil {
		return v, bad
	}
	if err := json.Unmarshal(b, &v); err != nil {
		var te *json.UnmarshalTypeError
		if errors.As(err, &te) && te.Field != "" {
			bad = bad.WithField(te.Field, "type")
		}
		return v, bad
	}
	return v, nil
}
