// Command api is the fair-match API server. Without DATABASE_URL it only answers the web
// client's startup requests: no active season, nobody signed in.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/app"
	"github.com/shin1244/fair-match-public/server/config"
	"github.com/shin1244/fair-match-public/server/httpapi"
	"github.com/shin1244/fair-match-public/server/pg"
	"github.com/shin1244/fair-match-public/server/phoneauth"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	if n, err := strconv.ParseUint(port, 10, 16); err != nil || n == 0 {
		log.Fatal("PORT must be between 1 and 65535")
	}

	cfg, members, err := config.Load(os.Getenv)
	if err != nil {
		log.Fatal(err)
	}
	handler := newHandler()
	if members {
		var closeDB func()
		if handler, closeDB, err = newMemberHandler(context.Background(), cfg); err != nil {
			log.Fatal(err)
		}
		defer closeDB()
	} else {
		log.Printf("%s is not set: sign-up is closed", config.EnvDatabase)
	}

	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      30 * time.Second, // sign-up waits for the database and Firebase
		IdleTimeout:       60 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		log.Printf("listening on %s", srv.Addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()
	<-ctx.Done()
	// Cloud Run allows ten seconds between SIGTERM and SIGKILL.
	drain, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	if err := srv.Shutdown(drain); err != nil {
		log.Print(err)
	}
}

// newMemberHandler connects to the database and Firebase and serves the member API.
func newMemberHandler(ctx context.Context, cfg config.Config) (http.Handler, func(), error) {
	phones, err := phoneauth.NewFirebase(ctx, cfg.FirebaseProject)
	if err != nil {
		return nil, nil, err
	}
	db, err := pg.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return nil, nil, err
	}
	logger := slog.New(slog.NewJSONHandler(os.Stderr, nil))
	svc := &app.Service{
		DB: db, Phones: phones, HMACKey: cfg.HMACKey, PublicURL: cfg.PublicURL, Now: time.Now, Log: logger,
	}
	return httpapi.New(svc, logger, db.Ping), db.Close, nil
}

// newHandler answers without a database.
func newHandler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	// No active season or session store yet. Never accept a client-supplied identity.
	mux.HandleFunc("GET /api/v1/seasons/current", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, apierr.NotFound)
	})
	mux.HandleFunc("GET /api/v1/me", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, apierr.Unauthenticated)
	})
	return mux
}

func writeError(w http.ResponseWriter, code apierr.Code) {
	e := apierr.New(code)
	writeJSON(w, e.Status(), map[string]any{
		"error": map[string]any{"code": e.Code, "message": e.Message},
	})
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(body)
}
