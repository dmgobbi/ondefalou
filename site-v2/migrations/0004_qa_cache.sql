-- Shared answer cache for /pergunte/ (backend/qacache.mjs). Apply with: npx wrangler d1 migrations apply gigacast --remote
-- (the function also creates it on first use). key is SHA-256 of "<mode>|<normalized question>"; snapshot is the same whitelisted JSON
-- as a shared answer {question, answer_markdown, cited_clips, only_alex, model} and never holds an API key. Rows expire after 7 days.
CREATE TABLE IF NOT EXISTS qa_cache (
  key        TEXT    PRIMARY KEY,
  mode       TEXT    NOT NULL,          -- 'direta' | 'aprofundada'
  question   TEXT    NOT NULL,
  snapshot   TEXT    NOT NULL,
  ip_hash    TEXT    NOT NULL,          -- SHA-256 of IP + day + salt, only for the 30-per-hour limit
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS qa_cache_rate ON qa_cache (ip_hash, created_at);
