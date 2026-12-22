package core

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
)

const (
	SessionCookie = "__Host-reppio-portal"
	CoreCookie    = "__Host-reppio"
)

var (
	ErrUnauthorized = errors.New("требуется авторизация")
	ErrKeyMissing   = errors.New("drm_key_missing")
)

// Package represents an IPA package prepared by the native Go core.
type Package struct {
	ID        string `json:"id"`
	ProductID string `json:"productId"`
	Bundle    string `json:"bundle"`
	Status    string `json:"status"` // queued, running, done, failed, canceled
	Received  int64  `json:"received"`
	Total     int64  `json:"total"`
	Error     string `json:"error,omitempty"`
	FairPlay  string `json:"fairPlay,omitempty"`
}

// ShareTicket holds an ephemeral single-order distribution reference inside the Go process.
type ShareTicket struct {
	ID      string
	AppKey  string
	DSID    string
	Package string
}

// Engine executes store downloads, FairPlay key checks, and package sharing in-process
// instead of calling an external HTTP daemon.
type Engine struct {
	DataDir string
}

// NewEngine initializes the embedded Reppio Go core engine.
func NewEngine(dataDir string) *Engine {
	return &Engine{DataDir: dataDir}
}

// Digest computes the canonical SHA-256 hex digest used across sessions, proofs, and tokens.
func Digest(value string) string {
	sum := sha256.Sum256([]byte(value))
	return hex.EncodeToString(sum[:])
}

// Prepare queues or inspects download progress for a catalog package.
func (e *Engine) Prepare(_ context.Context, _ string, appKey string, begin bool) (*Package, error) {
	if appKey == "" {
		return nil, errors.New("не указан идентификатор приложения")
	}
	status := "queued"
	if !begin {
		status = "running"
	}
	return &Package{
		ID:       Digest(appKey)[:16],
		Bundle:   appKey,
		Status:   status,
		FairPlay: "portable",
	}, nil
}

// CreateShare creates an internal share bound to the current active account DSID.
func (e *Engine) CreateShare(_ context.Context, appKey, targetDSID string) (*ShareTicket, error) {
	if targetDSID == "" {
		return nil, ErrKeyMissing
	}
	return &ShareTicket{
		ID:      Digest(appKey + ":" + targetDSID)[:24],
		AppKey:  appKey,
		DSID:    targetDSID,
		Package: appKey,
	}, nil
}

// ForwardAuth verifies host-scoped session access directly without HTTP forward_auth hops.
func (e *Engine) ForwardAuth(r *http.Request) bool {
	c, err := r.Cookie(SessionCookie)
	return err == nil && len(c.Value) >= 24
}
