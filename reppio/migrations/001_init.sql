-- Reppio unified database schema (24 tables, 7 indexes, 1 trigger).
-- Structure only. No account or session data.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login TEXT UNIQUE COLLATE NOCASE,
  password TEXT,
  admin INTEGER DEFAULT 0,
  active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS rights (
  uid INTEGER REFERENCES users ON DELETE CASCADE,
  app TEXT,
  PRIMARY KEY (uid, app)
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  uid INTEGER REFERENCES users ON DELETE CASCADE,
  host TEXT,
  expires INTEGER
);

CREATE TABLE IF NOT EXISTS tickets (
  token TEXT PRIMARY KEY,
  sid TEXT REFERENCES sessions ON DELETE CASCADE,
  app TEXT,
  expires INTEGER
);

CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  info TEXT
);

CREATE TABLE IF NOT EXISTS attempts (
  peer TEXT,
  stamp INTEGER
);

CREATE TABLE IF NOT EXISTS bot (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  botid INTEGER,
  name TEXT DEFAULT '',
  secret TEXT,
  support TEXT DEFAULT '',
  price INTEGER DEFAULT 0,
  live INTEGER DEFAULT 0,
  sales INTEGER DEFAULT 0,
  last_hook INTEGER DEFAULT 0,
  configured INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tg (
  uid INTEGER PRIMARY KEY REFERENCES users ON DELETE RESTRICT,
  tg_id INTEGER UNIQUE NOT NULL,
  handle TEXT DEFAULT '',
  display TEXT DEFAULT '',
  joined INTEGER NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS offers (
  app TEXT PRIMARY KEY,
  price INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS launches (
  sig TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS bills (
  payload TEXT PRIMARY KEY,
  uid INTEGER REFERENCES tg,
  amount INTEGER,
  created INTEGER,
  checkout TEXT,
  charge TEXT UNIQUE,
  paid INTEGER,
  refunded INTEGER
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  uid INTEGER NOT NULL REFERENCES tg,
  app TEXT,
  title TEXT,
  price INTEGER,
  created INTEGER,
  expires INTEGER,
  refunded INTEGER,
  first_request INTEGER,
  request_count INTEGER DEFAULT 0,
  completed_at INTEGER
);

CREATE TABLE IF NOT EXISTS journal (
  id INTEGER PRIMARY KEY,
  uid INTEGER NOT NULL REFERENCES tg,
  delta INTEGER NOT NULL,
  kind TEXT,
  reference TEXT UNIQUE NOT NULL,
  note TEXT,
  stamp INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS handoff (
  hash TEXT PRIMARY KEY,
  oid INTEGER REFERENCES orders,
  expires INTEGER
);

CREATE TABLE IF NOT EXISTS scopes (
  sid TEXT PRIMARY KEY REFERENCES sessions ON DELETE CASCADE,
  oid INTEGER REFERENCES orders
);

CREATE TABLE IF NOT EXISTS served (
  token TEXT PRIMARY KEY,
  oid INTEGER REFERENCES orders,
  stamp INTEGER
);

CREATE TABLE IF NOT EXISTS prepared (
  proof TEXT PRIMARY KEY,
  oid INTEGER REFERENCES orders,
  share TEXT,
  expires INTEGER
);

CREATE TABLE IF NOT EXISTS transfers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  oid INTEGER REFERENCES orders,
  link TEXT UNIQUE,
  manifest TEXT UNIQUE,
  file TEXT UNIQUE,
  share TEXT,
  package TEXT,
  expires INTEGER,
  started INTEGER,
  finished INTEGER,
  size INTEGER,
  covered TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS portions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transfer INTEGER REFERENCES transfers ON DELETE CASCADE,
  first INTEGER,
  last INTEGER
);

CREATE TABLE IF NOT EXISTS devices (
  sid TEXT PRIMARY KEY NOT NULL REFERENCES sessions(token) ON DELETE CASCADE,
  context TEXT UNIQUE NOT NULL,
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS device_launches (
  sig TEXT PRIMARY KEY NOT NULL REFERENCES launches(sig) ON DELETE CASCADE,
  sid TEXT NOT NULL REFERENCES devices(sid) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS session_policy (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  n INTEGER NOT NULL,
  unit TEXT NOT NULL,
  CHECK ((unit = 'months' AND n BETWEEN 1 AND 12) OR (unit = 'days' AND n BETWEEN 1 AND 365))
);

CREATE TABLE IF NOT EXISTS device_details (
  sid TEXT PRIMARY KEY REFERENCES devices(sid) ON DELETE CASCADE,
  ref TEXT UNIQUE NOT NULL,
  renewed INTEGER NOT NULL,
  platform TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS device_deliveries (
  tid INTEGER PRIMARY KEY REFERENCES transfers(id) ON DELETE CASCADE,
  sid TEXT NOT NULL REFERENCES devices(sid) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_orders ON orders(uid, app, expires);
CREATE INDEX IF NOT EXISTS ix_last_order ON orders(uid, app, id);
CREATE INDEX IF NOT EXISTS ix_journal ON journal(uid);
CREATE INDEX IF NOT EXISTS transfers_orders ON transfers(oid);
CREATE INDEX IF NOT EXISTS sessions_by_owner ON sessions(uid, host, expires);
CREATE INDEX IF NOT EXISTS launches_by_device ON device_launches(sid);
CREATE INDEX IF NOT EXISTS ix_device_deliveries ON device_deliveries(sid);

CREATE TRIGGER IF NOT EXISTS revoke_device_links
BEFORE DELETE ON devices
BEGIN
  UPDATE transfers
     SET link = NULL, manifest = NULL, file = NULL
   WHERE id IN (SELECT tid FROM device_deliveries WHERE sid = OLD.sid)
     AND finished IS NULL;
END;
