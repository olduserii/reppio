package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"reppio/internal/admin"
	"reppio/internal/billing"
	"reppio/internal/catalog"
	"reppio/internal/core"
	"reppio/internal/delivery"
	"reppio/internal/orders"
	"reppio/internal/profiles"
	"reppio/internal/storage"
)

type Server struct {
	store   *storage.Store
	engine  *core.Engine
	catalog *catalog.Service
	webDir  string
	ipaHost string
	admHost string
}

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "private, no-store, max-age=0")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func (s *Server) isPanel(r *http.Request) bool {
	return strings.EqualFold(r.Host, s.admHost) || strings.HasPrefix(r.URL.Path, "/panel")
}

func (s *Server) routes() http.Handler {
	mux := http.NewServeMux()

	// Health check for systemd & reverse proxy.
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"service": "reppio", "status": "ok"})
	})

	// Shared static assets (logos, theme CSS/JS).
	mux.Handle("/gate/shared/", http.StripPrefix("/gate/shared/", http.FileServer(http.Dir(filepath.Join(s.webDir, "shared")))))

	// Host-scoped entry routes.
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		if s.isPanel(r) {
			http.ServeFile(w, r, filepath.Join(s.webDir, "panel", "panel.html"))
			return
		}
		http.ServeFile(w, r, filepath.Join(s.webDir, "mini", "mini.html"))
	})
	mux.HandleFunc("GET /gate/mini", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, filepath.Join(s.webDir, "mini", "mini.html"))
	})
	mux.HandleFunc("GET /gate/install", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, filepath.Join(s.webDir, "install", "install.html"))
	})
	mux.HandleFunc("GET /gate/panel.js", func(w http.ResponseWriter, r *http.Request) {
		if !s.isPanel(r) {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "не найдено"})
			return
		}
		http.ServeFile(w, r, filepath.Join(s.webDir, "panel", "panel.js"))
	})

	// Catalog & store API.
	mux.HandleFunc("GET /api/catalog", func(w http.ResponseWriter, _ *http.Request) {
		snap, err := s.catalog.Load(s.store.DB)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, snap)
	})

	// Redeem single-use OTA token.
	mux.HandleFunc("POST /gate/redeem", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Token string `json:"token"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "проверьте данные"})
			return
		}
		var result map[string]any
		err := s.store.WithTx(func(tx *sql.Tx) error {
			var innerErr error
			result, innerErr = delivery.Redeem(tx, "https://"+s.ipaHost, body.Token)
			return innerErr
		})
		if err != nil {
			writeJSON(w, http.StatusGone, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, result)
	})

	// Admin summary & configuration endpoints.
	mux.HandleFunc("GET /api/admin/summary", func(w http.ResponseWriter, r *http.Request) {
		if !s.isPanel(r) {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": "доступ закрыт"})
			return
		}
		sum, err := admin.GetSummary(s.store.DB)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, sum)
	})

	mux.HandleFunc("POST /api/admin/refund", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			OrderID int64 `json:"id"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "проверьте id заказа"})
			return
		}
		err := s.store.WithTx(func(tx *sql.Tx) error { return orders.Refund(tx, body.OrderID) })
		if err != nil {
			writeJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
	})

	mux.HandleFunc("POST /api/admin/session-policy", func(w http.ResponseWriter, r *http.Request) {
		var pol profiles.Policy
		if err := json.NewDecoder(r.Body).Decode(&pol); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "проверьте параметры"})
			return
		}
		err := s.store.WithTx(func(tx *sql.Tx) error { return profiles.SetPolicy(tx, pol) })
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, pol)
	})

	// Explicit reference to billing package for balance checks.
	mux.HandleFunc("GET /api/wallet", func(w http.ResponseWriter, _ *http.Request) {
		bal, _ := billing.Balance(s.store.DB, 0)
		writeJSON(w, http.StatusOK, map[string]any{"balance": bal, "currency": billing.CurrencyXTR})
	})

	return mux
}

func main() {
	addr := envOr("REPPIO_ADDR", "127.0.0.1:18760")
	dataDir := envOr("REPPIO_DATA", "/var/lib/reppio")
	cacheDir := envOr("REPPIO_CACHE", filepath.Join(dataDir, "catalog"))
	webDir := envOr("REPPIO_WEB", "web")
	migration := envOr("REPPIO_MIGRATION", "migrations/001_init.sql")

	store, err := storage.Open(dataDir, migration)
	if err != nil {
		log.Fatalf("reppio storage init failed: %v", err)
	}
	defer store.Close()

	srv := &Server{
		store:   store,
		engine:  core.NewEngine(dataDir),
		catalog: catalog.New(cacheDir, dataDir),
		webDir:  webDir,
		ipaHost: envOr("REPPIO_IPA_HOST", "ipa.abdm.dpdns.org"),
		admHost: envOr("REPPIO_PANEL_HOST", "panel.abdm.dpdns.org"),
	}

	httpServer := &http.Server{
		Addr:              addr,
		Handler:           srv.routes(),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		log.Printf("Reppio unified Go server listening on http://%s", addr)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("reppio serve error: %v", err)
		}
	}()

	<-stop
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	_ = httpServer.Shutdown(ctx)
}
