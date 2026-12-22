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
	"reppio/internal/core/engine/app"
	"reppio/internal/core/engine/storeclient"
	"reppio/internal/delivery"
	"reppio/internal/orders"
	"reppio/internal/profiles"
	"reppio/internal/storage"
)

type Server struct {
	store   *storage.Store
	coreApp *app.App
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

func isCoreRoute(path string) bool {
	for _, exact := range []string{
		"/api/health",
		"/api/state",
		"/api/update",
		"/api/preferences",
		"/api/login",
		"/api/logout",
		"/api/profile",
		"/api/catalog",
		"/api/library",
		"/api/drm-keys",
		"/api/shares",
	} {
		if path == exact {
			return true
		}
	}
	for _, prefix := range []string{
		"/api/table-settings/",
		"/api/catalog/",
		"/api/store/",
		"/api/library/",
		"/api/drm-keys/",
		"/api/downloads/",
		"/api/shares/",
		"/api/icons/",
		"/api/admin/device",
	} {
		if strings.HasPrefix(path, prefix) {
			return true
		}
	}
	return false
}

func isDistributionRoute(path string) bool {
	return strings.HasPrefix(path, "/manifests/") || strings.HasPrefix(path, "/packages/")
}

func (s *Server) routes() http.Handler {
	mux := http.NewServeMux()
	coreHandler := s.coreApp.Handler()
	distHandler := s.coreApp.Distribution()

	// Health check for systemd & reverse proxy.
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{
			"service": "reppio",
			"status":  "ok",
			"core":    "embedded",
		})
	})

	// Shared static assets (logos, theme CSS/JS) and login page assets.
	mux.Handle("/gate/shared/", http.StripPrefix("/gate/shared/", http.FileServer(http.Dir(filepath.Join(s.webDir, "shared")))))
	mux.Handle("/gate/login/", http.StripPrefix("/gate/login/", http.FileServer(http.Dir(filepath.Join(s.webDir, "login")))))

	// Host-scoped entry routes.
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		if s.isPanel(r) {
			http.ServeFile(w, r, filepath.Join(s.webDir, "panel", "panel.html"))
			return
		}
		http.ServeFile(w, r, filepath.Join(s.webDir, "mini", "mini.html"))
	})
	mux.HandleFunc("GET /login", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, filepath.Join(s.webDir, "login", "login.html"))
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

	// Public Reppio portal catalog (separate from authenticated Apple Account /api/catalog).
	mux.HandleFunc("GET /api/portal/catalog", func(w http.ResponseWriter, _ *http.Request) {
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

	// Explicit billing balance endpoint.
	mux.HandleFunc("GET /api/wallet", func(w http.ResponseWriter, _ *http.Request) {
		bal, _ := billing.Balance(s.store.DB, 0)
		writeJSON(w, http.StatusOK, map[string]any{"balance": bal, "currency": billing.CurrencyXTR})
	})

	// Single unified dispatcher:
	// - OTA manifests/packages -> embedded Go core Distribution handler
	// - Auth / Apple ID / 2FA / DRM / library / shares -> embedded Go core API handler
	// - Everything else -> Reppio portal mux
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case isDistributionRoute(r.URL.Path):
			distHandler.ServeHTTP(w, r)
		case isCoreRoute(r.URL.Path):
			coreHandler.ServeHTTP(w, r)
		default:
			mux.ServeHTTP(w, r)
		}
	})
}

func main() {
	addr := envOr("REPPIO_ADDR", "127.0.0.1:18760")
	dataDir := envOr("REPPIO_DATA", "/var/lib/reppio")
	cacheDir := envOr("REPPIO_CACHE", filepath.Join(dataDir, "catalog"))
	webDir := envOr("REPPIO_WEB", "web")
	migration := envOr("REPPIO_MIGRATION", "migrations/001_init.sql")
	ipaHost := envOr("REPPIO_IPA_HOST", "ipa.abdm.dpdns.org")
	admHost := envOr("REPPIO_PANEL_HOST", "panel.abdm.dpdns.org")

	store, err := storage.Open(dataDir, migration)
	if err != nil {
		log.Fatalf("reppio storage init failed: %v", err)
	}
	defer store.Close()

	// Optional custom store index URL (set REPPIO_STORE_INDEX_URL to your own index.v2.zip endpoint).
	var storeSources []storeclient.StoreConfig
	if customIndexURL := strings.TrimSpace(os.Getenv("REPPIO_STORE_INDEX_URL")); customIndexURL != "" {
		cfg := storeclient.DefSourceConfig()
		cfg.IndexUrl = customIndexURL
		cfg.Homepage = "https://" + ipaHost
		storeSources = []storeclient.StoreConfig{cfg}
	}

	coreApp, err := app.New(app.Config{
		DataDir:        filepath.Join(dataDir, "core"),
		Public:         true,
		Admin:          true,
		RemoteHost:     ipaHost,
		StoreSources:   storeSources,
		UpdateDisabled: true,
	})
	if err != nil {
		log.Fatalf("reppio core init failed: %v", err)
	}
	defer func() { _ = coreApp.Close() }()

	srv := &Server{
		store:   store,
		coreApp: coreApp,
		catalog: catalog.New(cacheDir, dataDir),
		webDir:  webDir,
		ipaHost: ipaHost,
		admHost: admHost,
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
		log.Printf("Reppio unified Go server (portal + embedded core) listening on http://%s", addr)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("reppio serve error: %v", err)
		}
	}()

	<-stop
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	coreApp.BeginShutdown()
	_ = httpServer.Shutdown(ctx)
}
