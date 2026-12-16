-- Free mode of /pergunte/ (backend/ask.mjs, POST /api/ask): one row per Workers AI call, only to enforce the limits
-- (per visitor 10 answers an hour and 25 a day, 1,000 answers a day for the whole site). ip_hash is SHA-256 of IP + day + salt,
-- like qa_cache; no question or answer text is stored. Rows older than 3 days are deleted. The function also creates the table.
-- Apply with: npx wrangler d1 migrations apply gigacast --remote
CREATE TABLE IF NOT EXISTS ask_usage (
  ip_hash    TEXT    NOT NULL,
  day        TEXT    NOT NULL,          -- YYYY-MM-DD (UTC)
  task       TEXT    NOT NULL,          -- 'answer' | 'queries'
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ask_usage_ip ON ask_usage (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS ask_usage_day ON ask_usage (day, task);
