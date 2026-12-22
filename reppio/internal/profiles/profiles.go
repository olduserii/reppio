package profiles

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"time"
)

// Policy defines the lifetime of bound Telegram Mini App device sessions.
type Policy struct {
	N    int    `json:"n"`
	Unit string `json:"unit"` // "months" (1..12) or "days" (1..365)
}

// Member summarizes a Telegram user profile for the admin panel.
type Member struct {
	UID       int64  `json:"uid"`
	TgID      int64  `json:"tg_id"`
	Handle    string `json:"handle"`
	Display   string `json:"display"`
	Joined    int64  `json:"joined"`
	Seen      int64  `json:"seen"`
	Active    bool   `json:"active"`
	Devices   int    `json:"devices"`
	Balance   int64  `json:"balance"`
	Purchases int    `json:"purchases"`
	Downloads int    `json:"downloads"`
}

// Device represents an active Mini App device session.
type Device struct {
	Ref      string `json:"ref"`
	Platform string `json:"platform"`
	Created  int64  `json:"created"`
	Seen     int64  `json:"seen"`
	Renewed  int64  `json:"renewed"`
	Expires  int64  `json:"expires"`
}

// GetPolicy returns the active device session TTL policy.
func GetPolicy(db *sql.DB) (Policy, error) {
	var p Policy
	err := db.QueryRow(`SELECT n, unit FROM session_policy WHERE id = 1`).Scan(&p.N, &p.Unit)
	if err != nil {
		return Policy{N: 3, Unit: "months"}, err
	}
	return p, nil
}

// SetPolicy validates and updates the device session lifetime policy.
func SetPolicy(tx *sql.Tx, p Policy) error {
	validMonths := p.Unit == "months" && p.N >= 1 && p.N <= 12
	validDays := p.Unit == "days" && p.N >= 1 && p.N <= 365
	if !validMonths && !validDays {
		return errors.New("укажите 1–12 месяцев или 1–365 дней")
	}
	_, err := tx.Exec(`UPDATE session_policy SET n = ?, unit = ? WHERE id = 1`, p.N, p.Unit)
	return err
}

// ExpiryFrom calculates session expiry timestamp based on the configured policy.
func ExpiryFrom(now time.Time, p Policy) int64 {
	if p.Unit == "months" {
		return now.AddDate(0, p.N, 0).Unix()
	}
	return now.AddDate(0, 0, p.N).Unix()
}

// NewToken generates a cryptographically secure URL-safe token and its SHA-256 hash.
func NewToken() (plain, hashed string, err error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", "", err
	}
	plain = base64.RawURLEncoding.EncodeToString(buf)
	sum := sha256.Sum256([]byte(plain))
	return plain, hex.EncodeToString(sum[:]), nil
}

// ListMembers returns Telegram profiles ordered by recent activity.
func ListMembers(db *sql.DB) ([]Member, error) {
	rows, err := db.Query(`
		SELECT t.uid, t.tg_id, t.handle, t.display, t.joined, t.seen, u.active,
		       (SELECT count(*) FROM devices d JOIN sessions s ON d.sid = s.token
		         WHERE s.uid = t.uid AND s.expires > unixepoch()),
		       (SELECT COALESCE(sum(delta), 0) FROM journal j WHERE j.uid = t.uid),
		       (SELECT count(*) FROM orders o WHERE o.uid = t.uid AND o.refunded IS NULL),
		       (SELECT count(*) FROM orders o WHERE o.uid = t.uid AND o.completed_at IS NOT NULL)
		  FROM tg t JOIN users u ON t.uid = u.id
		 ORDER BY t.seen DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []Member
	for rows.Next() {
		var m Member
		var active int
		if err := rows.Scan(&m.UID, &m.TgID, &m.Handle, &m.Display, &m.Joined, &m.Seen, &active, &m.Devices, &m.Balance, &m.Purchases, &m.Downloads); err != nil {
			return nil, err
		}
		m.Active = active == 1
		out = append(out, m)
	}
	return out, rows.Err()
}
