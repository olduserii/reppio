package tests

import (
	"database/sql"
	"path/filepath"
	"testing"

	"reppio/internal/billing"
	"reppio/internal/delivery"
	"reppio/internal/orders"
	"reppio/internal/profiles"
	"reppio/internal/storage"
)

func TestUnifiedStoreAndOrderLifecycle(t *testing.T) {
	dir := t.TempDir()
	store, err := storage.Open(dir, filepath.Join("..", "migrations", "001_init.sql"))
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer store.Close()

	var uid int64

	if _, err := store.DB.Exec(`INSERT INTO users(login, active) VALUES('demo', 1)`); err != nil {
		t.Fatalf("insert user: %v", err)
	}
	if err := store.DB.QueryRow(`SELECT id FROM users WHERE login = 'demo'`).Scan(&uid); err != nil {
		t.Fatalf("select uid: %v", err)
	}
	if _, err := store.DB.Exec(`INSERT INTO tg(uid, tg_id, handle, display, joined) VALUES(?, 10001, 'demo', 'Demo', 1)`, uid); err != nil {
		t.Fatalf("insert tg: %v", err)
	}

	// Credit 500 Stars, buy an app for 190, then refund.
	tx, err := store.DB.Begin()
	if err != nil {
		t.Fatal(err)
	}
	if err := billing.Record(tx, uid, 500, "topup", "test:1", "Тест"); err != nil {
		t.Fatal(err)
	}
	ord, err := orders.Purchase(tx, uid, "BankiRuInfo2", "Банки.ру", 190)
	if err != nil {
		t.Fatal(err)
	}
	if err := orders.Refund(tx, ord.ID); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(); err != nil {
		t.Fatal(err)
	}

	bal, err := billing.Balance(store.DB, uid)
	if err != nil || bal != 500 {
		t.Fatalf("expected balance 500 after refund, got %d (%v)", bal, err)
	}

	// Also verify WithTx executes against *sql.Tx cleanly.
	if err := store.WithTx(func(tx *sql.Tx) error {
		_, err := tx.Exec(`UPDATE session_policy SET n = 3, unit = 'months' WHERE id = 1`)
		return err
	}); err != nil {
		t.Fatalf("with tx: %v", err)
	}
	pol, err := profiles.GetPolicy(store.DB)
	if err != nil || pol.Unit != "months" || pol.N != 3 {
		t.Fatalf("unexpected default policy: %+v (%v)", pol, err)
	}
	manifest, err := delivery.BuildManifest("com.reppio.app", "1.0.0", "Reppio App", "https://ipa.abdm.dpdns.org/ota/once/tok/app.ipa")
	if err != nil || len(manifest) == 0 {
		t.Fatalf("manifest build failed: %v", err)
	}
}
