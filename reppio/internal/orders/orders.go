package orders

import (
	"database/sql"
	"errors"
	"fmt"
	"time"

	"reppio/internal/billing"
)

// InstallWindow bounds the single-purchase installation window.
const InstallWindow = 60 * time.Minute

// Order represents a one-time IPA installation purchase.
type Order struct {
	ID           int64  `json:"id"`
	UID          int64  `json:"uid"`
	TgID         int64  `json:"tg_id,omitempty"`
	Handle       string `json:"handle,omitempty"`
	App          string `json:"app"`
	Title        string `json:"title"`
	Price        int64  `json:"price"`
	Created      int64  `json:"created"`
	Expires      int64  `json:"expires"`
	Refunded     *int64 `json:"refunded"`
	FirstRequest *int64 `json:"first_request"`
	RequestCount int    `json:"request_count"`
	CompletedAt  *int64 `json:"completed_at"`
}

// Purchase atomically checks balance, creates a 60-minute order, and debits the ledger.
func Purchase(tx *sql.Tx, uid int64, appKey, title string, price int64) (*Order, error) {
	if price <= 0 {
		return nil, errors.New("для приложения не задана цена")
	}
	var bal int64
	if err := tx.QueryRow(`SELECT COALESCE(sum(delta), 0) FROM journal WHERE uid = ?`, uid).Scan(&bal); err != nil {
		return nil, err
	}
	if bal < price {
		return nil, errors.New("недостаточно звёзд на балансе")
	}
	now := time.Now()
	expires := now.Add(InstallWindow).Unix()
	res, err := tx.Exec(
		`INSERT INTO orders(uid, app, title, price, created, expires) VALUES(?, ?, ?, ?, ?, ?)`,
		uid, appKey, title, price, now.Unix(), expires,
	)
	if err != nil {
		return nil, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return nil, err
	}
	if err := billing.Record(tx, uid, -price, "purchase", fmt.Sprintf("order:%d", id), title); err != nil {
		return nil, err
	}
	return &Order{ID: id, UID: uid, App: appKey, Title: title, Price: price, Created: now.Unix(), Expires: expires}, nil
}

// Refund cancels an order, revokes active transfers/scopes, and returns Stars to the user ledger.
func Refund(tx *sql.Tx, orderID int64) error {
	var uid, price int64
	var title string
	var refunded sql.NullInt64
	err := tx.QueryRow(`SELECT uid, price, title, refunded FROM orders WHERE id = ?`, orderID).
		Scan(&uid, &price, &title, &refunded)
	if err != nil {
		return errors.New("заказ не найден")
	}
	if refunded.Valid {
		return errors.New("заказ уже возвращён")
	}
	now := time.Now().Unix()
	if _, err := tx.Exec(`UPDATE orders SET refunded = ? WHERE id = ?`, now, orderID); err != nil {
		return err
	}
	for _, stmt := range []string{
		`DELETE FROM scopes WHERE oid = ?`,
		`DELETE FROM transfers WHERE oid = ?`,
		`DELETE FROM prepared WHERE oid = ?`,
	} {
		if _, err := tx.Exec(stmt, orderID); err != nil {
			return err
		}
	}
	return billing.Record(tx, uid, price, "refund", fmt.Sprintf("refund:%d", orderID), title)
}

// ListRecent returns the latest 100 orders for the admin dashboard.
func ListRecent(db *sql.DB) ([]Order, error) {
	rows, err := db.Query(`
		SELECT o.id, o.uid, tg.tg_id, tg.handle, o.app, o.title, o.price,
		       o.created, o.expires, o.refunded, o.first_request, o.request_count, o.completed_at
		  FROM orders o JOIN tg ON o.uid = tg.uid
		 ORDER BY o.id DESC LIMIT 100`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []Order
	for rows.Next() {
		var o Order
		if err := rows.Scan(&o.ID, &o.UID, &o.TgID, &o.Handle, &o.App, &o.Title, &o.Price,
			&o.Created, &o.Expires, &o.Refunded, &o.FirstRequest, &o.RequestCount, &o.CompletedAt); err != nil {
			return nil, err
		}
		out = append(out, o)
	}
	return out, rows.Err()
}
