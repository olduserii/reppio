package billing

import (
	"database/sql"
	"errors"
	"time"
)

// Currency used for Telegram Stars invoices.
const CurrencyXTR = "XTR"

// Entry represents a single immutable ledger entry for a user wallet.
type Entry struct {
	ID    int64  `json:"id"`
	UID   int64  `json:"uid"`
	TgID  int64  `json:"tg_id,omitempty"`
	Delta int64  `json:"delta"`
	Kind  string `json:"kind"` // topup, purchase, refund, admin, stars_refund
	Note  string `json:"note"`
	Stamp int64  `json:"stamp"`
}

// Balance returns the authoritative Telegram Stars balance computed from the journal.
func Balance(db *sql.DB, uid int64) (int64, error) {
	var bal int64
	err := db.QueryRow(`SELECT COALESCE(sum(delta), 0) FROM journal WHERE uid = ?`, uid).Scan(&bal)
	return bal, err
}

// Record appends an idempotent delta entry into the ledger journal.
func Record(tx *sql.Tx, uid, delta int64, kind, reference, note string) error {
	if delta == 0 {
		return errors.New("сумма операции не может быть нулевой")
	}
	_, err := tx.Exec(
		`INSERT OR IGNORE INTO journal(uid, delta, kind, reference, note, stamp) VALUES(?, ?, ?, ?, ?, ?)`,
		uid, delta, kind, reference, note, time.Now().Unix(),
	)
	return err
}

// CreditStars records a confirmed Telegram Stars (XTR) payment exactly once.
func CreditStars(tx *sql.Tx, payload, chargeID string) error {
	var uid, amount int64
	err := tx.QueryRow(
		`SELECT uid, amount FROM bills WHERE payload = ? AND paid IS NULL`, payload,
	).Scan(&uid, &amount)
	if err != nil {
		return err
	}
	now := time.Now().Unix()
	if _, err := tx.Exec(`UPDATE bills SET charge = ?, paid = ? WHERE payload = ?`, chargeID, now, payload); err != nil {
		return err
	}
	return Record(tx, uid, amount, "topup", "stars:"+chargeID, "Пополнение Telegram Stars")
}

// Recent returns the latest 100 journal entries for the admin panel.
func Recent(db *sql.DB) ([]Entry, error) {
	rows, err := db.Query(`
		SELECT j.id, j.uid, tg.tg_id, j.delta, j.kind, j.note, j.stamp
		  FROM journal j JOIN tg ON j.uid = tg.uid
		 ORDER BY j.id DESC LIMIT 100`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []Entry
	for rows.Next() {
		var e Entry
		if err := rows.Scan(&e.ID, &e.UID, &e.TgID, &e.Delta, &e.Kind, &e.Note, &e.Stamp); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}
