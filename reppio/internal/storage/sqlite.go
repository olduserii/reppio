package storage

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"sync"

	_ "modernc.org/sqlite"
)

// Store wraps a single SQLite database running in WAL mode for Reppio.
type Store struct {
	DB   *sql.DB
	Path string
	mu   sync.Mutex
}

// Open opens (or initializes) the unified Reppio SQLite database and applies schema migrations.
func Open(dataDir, migrationPath string) (*Store, error) {
	if err := os.MkdirAll(dataDir, 0o700); err != nil {
		return nil, fmt.Errorf("create data dir: %w", err)
	}
	dbPath := filepath.Join(dataDir, "reppio.sqlite")
	dsn := fmt.Sprintf("file:%s?_pragma=journal_mode(WAL)&_pragma=foreign_keys(ON)&_pragma=busy_timeout(5000)", dbPath)
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}
	db.SetMaxOpenConns(1)

	if migrationPath != "" {
		schema, err := os.ReadFile(migrationPath)
		if err != nil {
			_ = db.Close()
			return nil, fmt.Errorf("read migration: %w", err)
		}
		if _, err := db.Exec(string(schema)); err != nil {
			_ = db.Close()
			return nil, fmt.Errorf("apply migration: %w", err)
		}
	}

	if _, err := db.Exec(`INSERT OR IGNORE INTO bot(id) VALUES(1)`); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("seed bot row: %w", err)
	}
	if _, err := db.Exec(`INSERT OR IGNORE INTO session_policy(id, n, unit) VALUES(1, 3, 'months')`); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("seed session policy: %w", err)
	}

	return &Store{DB: db, Path: dbPath}, nil
}

// WithTx executes fn inside a serialized SQLite immediate transaction.
func (s *Store) WithTx(fn func(tx *sql.Tx) error) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	tx, err := s.DB.Begin()
	if err != nil {
		return err
	}
	if err := fn(tx); err != nil {
		_ = tx.Rollback()
		return err
	}
	return tx.Commit()
}

// Close shuts down the underlying SQLite connection.
func (s *Store) Close() error {
	return s.DB.Close()
}
