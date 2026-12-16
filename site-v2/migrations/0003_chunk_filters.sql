-- Filters for /api/search: "Quem falou → Convidado" and the period / date order. Apply with:
--   npx wrangler d1 migrations apply gigacast --remote
-- then reload the rows (node scripts/cf-ingest.mjs sql, and run cf-out/chunks.sql), which fills both columns.
ALTER TABLE chunks ADD COLUMN guest INTEGER NOT NULL DEFAULT 0;  -- 1 when the chunk has a guest voice (same set as "Convidado")
ALTER TABLE chunks ADD COLUMN date  TEXT    NOT NULL DEFAULT '';  -- the video's date, YYYY-MM-DD ('' when unknown)
CREATE INDEX IF NOT EXISTS chunks_date ON chunks (date);
