package delivery

import (
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"net/url"
	"time"

	"howett.net/plist"
	"reppio/internal/core"
	"reppio/internal/profiles"
)

const (
	ShortTTL   = 180 * time.Second
	ErrExpired = "Ссылка истекла или уже использована. Откройте покупку в Telegram."
)

// Link describes a one-time OTA installation link issued for a valid order.
type Link struct {
	Token    string `json:"token"`
	Expires  int64  `json:"expires"`
	Transfer int64  `json:"transfer"`
	URL      string `json:"url,omitempty"`
}

// Proof computes an HMAC-SHA256 binding between a session, order ID, and share ticket.
func Proof(sessionID string, orderID int64, share string) string {
	mac := hmac.New(sha256.New, []byte(sessionID))
	fmt.Fprintf(mac, "prepared:%d:%s", orderID, share)
	return hex.EncodeToString(mac.Sum(nil))
}

// Issue creates a single-use OTA transfer and optionally attaches a direct itms-services URL.
func Issue(tx *sql.Tx, origin string, orderID int64, orderExpires int64, share string, direct bool) (*Link, error) {
	_, _ = tx.Exec(`DELETE FROM transfers WHERE oid = ? OR (expires <= unixepoch() AND NOT EXISTS(SELECT 1 FROM portions WHERE transfer = transfers.id))`, orderID)

	plain, hashed, err := profiles.NewToken()
	if err != nil {
		return nil, err
	}
	expires := time.Now().Add(ShortTTL).Unix()
	if orderExpires < expires {
		expires = orderExpires
	}

	var directPlain, directHash string
	if direct {
		directPlain, directHash, err = profiles.NewToken()
		if err != nil {
			return nil, err
		}
	}

	var manifestArg any
	if direct {
		manifestArg = directHash
	}
	res, err := tx.Exec(
		`INSERT INTO transfers(oid, link, share, expires, manifest) VALUES(?, ?, ?, ?, ?)`,
		orderID, hashed, share, expires, manifestArg,
	)
	if err != nil {
		return nil, err
	}
	tid, err := res.LastInsertId()
	if err != nil {
		return nil, err
	}
	link := &Link{Token: plain, Expires: expires, Transfer: tid}
	if direct {
		link.URL = InstallURL(origin, directPlain)
	}
	return link, nil
}

// Redeem exchanges a one-time page token into a single-use manifest.plist URL.
func Redeem(tx *sql.Tx, origin, token string) (map[string]any, error) {
	var tid int64
	var title string
	var until int64
	err := tx.QueryRow(`
		SELECT t.id, o.title, o.expires
		  FROM transfers t
		  JOIN orders o ON t.oid = o.id
		  JOIN users u ON u.id = o.uid
		 WHERE t.link = ? AND u.active = 1 AND o.refunded IS NULL
		   AND t.finished IS NULL AND o.completed_at IS NULL
		   AND min(o.expires, t.expires) > unixepoch()`, core.Digest(token),
	).Scan(&tid, &title, &until)
	if err != nil {
		return nil, errors.New(ErrExpired)
	}

	manifestPlain, manifestHash, err := profiles.NewToken()
	if err != nil {
		return nil, err
	}
	expires := time.Now().Add(ShortTTL).Unix()
	if until < expires {
		expires = until
	}
	if _, err := tx.Exec(`UPDATE transfers SET link = NULL, manifest = ?, expires = ? WHERE id = ?`, manifestHash, expires, tid); err != nil {
		return nil, err
	}
	return map[string]any{
		"title":   title,
		"url":     InstallURL(origin, manifestPlain),
		"expires": expires,
		"clock":   time.Now().Unix(),
	}, nil
}

// InstallURL builds the Apple OTA itms-services URI.
func InstallURL(origin, manifestToken string) string {
	target := origin + "/ota/once/" + manifestToken + "/manifest.plist"
	return "itms-services://?action=download-manifest&url=" + url.QueryEscape(target)
}

// BuildManifest encodes an Apple OTA XML property list pointing at a single-use IPA download token.
func BuildManifest(bundleID, version, title, packageURL string) ([]byte, error) {
	doc := map[string]any{
		"items": []map[string]any{
			{
				"assets": []map[string]string{
					{"kind": "software-package", "url": packageURL},
				},
				"metadata": map[string]string{
					"bundle-identifier": bundleID,
					"bundle-version":    version,
					"kind":              "software",
					"title":             title,
				},
			},
		},
	}
	return plist.MarshalIndent(doc, plist.XMLFormat, "  ")
}
