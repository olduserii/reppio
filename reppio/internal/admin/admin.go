package admin

import (
	"database/sql"
	"errors"
	"regexp"
	"strings"

	"reppio/internal/billing"
	"reppio/internal/orders"
	"reppio/internal/profiles"
)

var usernameRe = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_]{3,31}$`)

// Stats holds aggregate Reppio store metrics for the admin panel.
type Stats struct {
	People    int   `json:"people"`
	Paid      int64 `json:"paid"`
	Purchases int   `json:"purchases"`
	Downloads int   `json:"downloads"`
}

// Summary aggregates metrics, members, orders, ledger, and active settings.
type Summary struct {
	Stats         Stats             `json:"stats"`
	SessionPolicy profiles.Policy   `json:"sessionPolicy"`
	Members       []profiles.Member `json:"members"`
	Orders        []orders.Order    `json:"orders"`
	Ledger        []billing.Entry   `json:"ledger"`
	Offers        map[string]int    `json:"offers"`
	Support       string            `json:"support"`
	DefaultPrice  int               `json:"defaultPrice"`
	Live          bool              `json:"live"`
	Sales         bool              `json:"sales"`
}

// GetSummary returns the full admin panel snapshot from SQLite.
func GetSummary(db *sql.DB) (*Summary, error) {
	var st Stats
	err := db.QueryRow(`
		SELECT (SELECT count(*) FROM tg),
		       (SELECT COALESCE(sum(amount), 0) FROM bills WHERE paid IS NOT NULL AND refunded IS NULL),
		       (SELECT count(*) FROM orders WHERE refunded IS NULL),
		       (SELECT count(*) FROM orders WHERE completed_at IS NOT NULL)`).
		Scan(&st.People, &st.Paid, &st.Purchases, &st.Downloads)
	if err != nil {
		return nil, err
	}
	pol, _ := profiles.GetPolicy(db)
	members, _ := profiles.ListMembers(db)
	ord, _ := orders.ListRecent(db)
	ledger, _ := billing.Recent(db)

	offers := make(map[string]int)
	if rows, err := db.Query(`SELECT app, price FROM offers`); err == nil {
		defer rows.Close()
		for rows.Next() {
			var app string
			var price int
			if rows.Scan(&app, &price) == nil {
				offers[app] = price
			}
		}
	}

	var support string
	var price, live, sales int
	_ = db.QueryRow(`SELECT support, price, live, sales FROM bot WHERE id = 1`).
		Scan(&support, &price, &live, &sales)

	return &Summary{
		Stats:         st,
		SessionPolicy: pol,
		Members:       members,
		Orders:        ord,
		Ledger:        ledger,
		Offers:        offers,
		Support:       support,
		DefaultPrice:  price,
		Live:          live == 1,
		Sales:         sales == 1,
	}, nil
}

// UpdateSettings validates and updates store support handle, default price, and sales flags.
func UpdateSettings(tx *sql.Tx, support string, defaultPrice int, live, sales bool) error {
	clean := strings.TrimPrefix(strings.TrimPrefix(strings.TrimSpace(support), "https://t.me/"), "@")
	clean = strings.Trim(clean, "/")
	if clean != "" && !usernameRe.MatchString(clean) {
		return errors.New("укажите корректный Telegram @username поддержки")
	}
	if defaultPrice < 0 || defaultPrice > 10000 {
		return errors.New("цена должна быть от 0 до 10 000 звёзд")
	}
	liveInt, salesInt := 0, 0
	if live {
		liveInt = 1
	}
	if sales {
		salesInt = 1
	}
	_, err := tx.Exec(`UPDATE bot SET support = ?, price = ?, live = ?, sales = ? WHERE id = 1`, clean, defaultPrice, liveInt, salesInt)
	return err
}
