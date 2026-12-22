package catalog

import (
	"database/sql"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sync"

	"gopkg.in/yaml.v3"
)

// App represents a single catalog entry (synced store item or local uploaded IPA).
type App struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Alias    string `json:"alias"`
	Category string `json:"category"`
	Version  string `json:"version"`
	Build    string `json:"build,omitempty"`
	Size     int64  `json:"size"`
	IOS      string `json:"ios"`
	Date     string `json:"date"`
	Icon     string `json:"icon"`
	Source   string `json:"source"` // "store" or "local"
	Bundle   string `json:"bundle"`
	Price    int    `json:"price,omitempty"`
}

// Snapshot holds the published catalog release and indexed apps.
type Snapshot struct {
	Release string         `json:"release"`
	Apps    map[string]App `json:"apps"`
}

// Service loads cached store catalog data and merges locally uploaded IPA packages.
type Service struct {
	CacheDir string
	DataDir  string
	mu       sync.RWMutex
	cached   *Snapshot
}

// New creates a new catalog service.
func New(cacheDir, dataDir string) *Service {
	return &Service{CacheDir: cacheDir, DataDir: dataDir}
}

// Load reads catalog.json and overlays local IPA records from SQLite.
func (s *Service) Load(db *sql.DB) (*Snapshot, error) {
	path := filepath.Join(s.CacheDir, "catalog.json")
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var snap Snapshot
	if err := json.Unmarshal(raw, &snap); err != nil {
		return nil, err
	}
	if snap.Apps == nil {
		snap.Apps = make(map[string]App)
	}

	if db != nil {
		rows, err := db.Query(`SELECT id, info FROM files`)
		if err == nil {
			defer rows.Close()
			for rows.Next() {
				var id, infoJSON string
				if err := rows.Scan(&id, &infoJSON); err == nil {
					var a App
					if json.Unmarshal([]byte(infoJSON), &a) == nil {
						snap.Apps[id] = a
					}
				}
			}
		}
	}

	s.mu.Lock()
	s.cached = &snap
	s.mu.Unlock()
	return &snap, nil
}

// SyncYAML parses a store YAML index in-process (replacing sync.py) and writes catalog.json atomically.
func (s *Service) SyncYAML(indexPath string) (int, error) {
	raw, err := os.ReadFile(indexPath)
	if err != nil {
		return 0, err
	}
	var doc struct {
		ReleaseID string `yaml:"releaseId"`
		Store     struct {
			ID string `yaml:"id"`
		} `yaml:"store"`
		Categories []struct {
			ID   string            `yaml:"id"`
			Name map[string]string `yaml:"name"`
		} `yaml:"categories"`
		Products []struct {
			ID         string   `yaml:"id"`
			Name       string   `yaml:"name"`
			Aliases    []string `yaml:"aliases"`
			Categories []string `yaml:"categories"`
			Icon       string   `yaml:"icon"`
		} `yaml:"products"`
		Bundles []struct {
			ID        string `yaml:"id"`
			ProductID string `yaml:"productId"`
			Name      string `yaml:"name"`
			Icon      string `yaml:"icon"`
			Versions  []struct {
				Version     string `yaml:"version"`
				MinOS       string `yaml:"minOs"`
				ReleasedAt  string `yaml:"releasedAt"`
				PublishedAt string `yaml:"publishedAt"`
				File        struct {
					Size int64 `yaml:"size"`
				} `yaml:"file"`
			} `yaml:"versions"`
		} `yaml:"bundles"`
	}
	if err := yaml.Unmarshal(raw, &doc); err != nil {
		return 0, err
	}
	if doc.ReleaseID == "" {
		return 0, errors.New("empty releaseId in index")
	}
	if err := os.MkdirAll(s.CacheDir, 0o755); err != nil {
		return 0, err
	}

	cats := make(map[string]string, len(doc.Categories))
	for _, c := range doc.Categories {
		cats[c.ID] = c.Name["ru"]
	}
	prods := make(map[string]struct {
		Name    string
		Aliases []string
		Cats    []string
		Icon    string
	}, len(doc.Products))
	for _, p := range doc.Products {
		prods[p.ID] = struct {
			Name    string
			Aliases []string
			Cats    []string
			Icon    string
		}{Name: p.Name, Aliases: p.Aliases, Cats: p.Categories, Icon: p.Icon}
	}

	apps := make(map[string]App)
	for _, b := range doc.Bundles {
		key := b.ID
		name := b.Name
		icon := b.Icon
		if p, ok := prods[b.ProductID]; ok && b.ProductID != "" {
			key = "product:" + b.ProductID
			name = p.Name
			if p.Icon != "" {
				icon = p.Icon
			}
		}
		for _, v := range b.Versions {
			stamp := v.ReleasedAt
			if stamp == "" {
				stamp = v.PublishedAt
			}
			if prev, exists := apps[key]; exists && stamp <= prev.Date {
				continue
			}
			apps[key] = App{
				ID:      key,
				Name:    name,
				Version: v.Version,
				Size:    v.File.Size,
				IOS:     v.MinOS,
				Date:    stamp,
				Icon:    icon,
				Source:  "store",
				Bundle:  b.ID,
			}
		}
	}
	out, err := json.Marshal(Snapshot{Release: doc.ReleaseID, Apps: apps})
	if err != nil {
		return 0, err
	}
	tmp := filepath.Join(s.CacheDir, "catalog.json.tmp")
	if err := os.WriteFile(tmp, out, 0o644); err != nil {
		return 0, err
	}
	return len(apps), os.Rename(tmp, filepath.Join(s.CacheDir, "catalog.json"))
}
