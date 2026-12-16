-- Shared answers from /pergunte/ ("Compartilhar"). Apply with: npx wrangler d1 migrations apply gigacast --remote
-- snapshot is the whitelisted JSON {question, answer_markdown, cited_clips, only_alex, model, created_at}; it never holds an
-- API key (backend/share.mjs refuses anything that looks like one). Rows never change once written.
CREATE TABLE IF NOT EXISTS shared_qa (
  id           TEXT    PRIMARY KEY,          -- 10 characters, base62, the /pergunte/s/<id> link
  content_hash TEXT    NOT NULL UNIQUE,      -- SHA-256 of the snapshot, so sharing the same answer twice gives the same link
  snapshot     TEXT    NOT NULL,
  ip_hash      TEXT    NOT NULL,             -- SHA-256 of IP + day + salt, only for the 20-per-hour limit
  created_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS shared_qa_rate ON shared_qa (ip_hash, created_at);
