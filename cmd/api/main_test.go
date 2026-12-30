package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/shin1244/fair-match-public/server/config"
)

func TestStartup(t *testing.T) {
	handler := newHandler()
	for _, tc := range []struct {
		path   string
		status int
		code   string
	}{
		{"/healthz", http.StatusOK, ""},
		{"/api/v1/seasons/current", http.StatusNotFound, "not_found"},
		{"/api/v1/me", http.StatusUnauthorized, "unauthenticated"},
	} {
		t.Run(tc.path, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, tc.path, nil)
			req.Header.Set("Authorization", "Bearer invalid")
			req.Header.Set("Cookie", "__session=invalid")
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			if rec.Code != tc.status || rec.Header().Get("Cache-Control") != "no-store" ||
				rec.Header().Get("Content-Type") != "application/json; charset=utf-8" {
				t.Fatalf("unexpected response: %d %v", rec.Code, rec.Header())
			}
			var body struct {
				Status string
				Error  struct{ Code, Message string }
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if tc.code == "" {
				if body.Status != "ok" {
					t.Fatalf("unexpected health response: %s", rec.Body)
				}
			} else if body.Error.Code != tc.code || body.Error.Message == "" {
				t.Fatalf("unexpected error response: %s", rec.Body)
			}
		})
	}
}

// The deployed service has no configuration yet and must keep starting that way.
func TestStartsWithoutConfiguration(t *testing.T) {
	if _, members, err := config.Load(func(string) string { return "" }); members || err != nil {
		t.Fatalf("members=%v err=%v", members, err)
	}
}

func TestReadOnly(t *testing.T) {
	w := httptest.NewRecorder()
	newHandler().ServeHTTP(w, httptest.NewRequest(http.MethodPatch, "/api/v1/me", nil))
	if w.Code != http.StatusMethodNotAllowed {
		t.Fatalf("PATCH /me returned %d", w.Code)
	}
}
