-- GigaCast API schema (Cloudflare D1). Apply with: npx wrangler d1 migrations apply gigacast --remote
-- The chunk rows themselves come from scripts/cf-ingest.mjs (sql step), which writes cf-out/chunks.sql.

-- One row per search chunk. id is the same chunk id the browser uses (public/data/chunks/<id/100>.json),
-- so the API can answer with ids the site already knows how to show.
CREATE TABLE IF NOT EXISTS chunks (
  id       INTEGER PRIMARY KEY,
  video_id TEXT    NOT NULL,
  vtype    TEXT    NOT NULL,           -- 'live' | 'episode'
  start    REAL    NOT NULL,           -- seconds
  alex     INTEGER NOT NULL DEFAULT 0, -- 1 when the chunk is Alexandre speaking (same set as "Só o Alexandre")
  text     TEXT    NOT NULL,
  stems    TEXT    NOT NULL            -- the text folded like the browser search does (accents off, stop words out, pt-BR stemmer)
);
CREATE INDEX IF NOT EXISTS chunks_video ON chunks (video_id);

-- Keyword index over the folded text. External content: the words live once, in chunks.
CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5 (stems, content = 'chunks', content_rowid = 'id', tokenize = 'unicode61');

-- Sessions: the cookie holds a random token, this table only its SHA-256.
CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT    PRIMARY KEY,
  created_at INTEGER NOT NULL,
  last_seen  INTEGER NOT NULL,
  prefs      TEXT    NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS sessions_seen ON sessions (last_seen);

CREATE TABLE IF NOT EXISTS bookmarks (
  session_id TEXT    NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  video_id   TEXT    NOT NULL,
  t          INTEGER NOT NULL,
  chunk_id   INTEGER,
  note       TEXT    NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (session_id, video_id, t)
);

CREATE TABLE IF NOT EXISTS recent_searches (
  session_id TEXT    NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  q          TEXT    NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS recent_by_session ON recent_searches (session_id, created_at);
