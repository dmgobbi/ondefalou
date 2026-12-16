# ondefalou

A searchable archive of the GigaCast podcast and live streams, in Brazilian Portuguese. Every passage of every episode can be found by its words or by its meaning, and every result jumps to the exact second of the video. The live site is [ondefalou.com.br](https://ondefalou.com.br).

This is an unofficial, fan-made project. It is not affiliated with GigaCast or its hosts. All site copy is in pt-BR; this README is in English for a wider audience.

## What it does

- **Search** (`/`, `/busca/`): keyword search (BM25) and meaning search (vectors) run side by side and are merged with reciprocal rank fusion. Filters for who spoke, guests, period, video type and sort order live in the URL, so a shared link opens the same search.
- **Episode pages** (`/v/<id>/`): the full transcript with speaker labels, chapters and a player that stays in sync with the text. `/v/<id>/?t=<seconds>` opens at that second.
- **Pergunte** (`/pergunte/`): ask a question and get an answer that cites passages you can play. You bring your own model key (Gemini, OpenAI, Anthropic, xAI, OpenRouter or any OpenAI-compatible server), and the key stays in your browser. Answers can be shared as short links (`/pergunte/s/`).
- **Browse**: topics (`/temas/`), guests (`/convidados/`), clips (`/cortes/`), reading paths (`/trilhas/`), guides (`/guias/`), how ideas changed over time (`/evolucao/`), statistics (`/estatisticas/`) and the host's public X posts (`/x/`).
- **Open data** (`/dados/`): every transcript, chunk and catalog file the site uses, as plain JSON and JSONL, plus SRT and VTT subtitles.
- **Static first**: every page is generated ahead of time. No accounts, no cookies on any page, a strict Content Security Policy with hashed inline scripts, and an optional backend that the site can live without.

## Architecture

```
inventory/  youtube-captions/  transcripts/  x/        input data (see "Data layout")
        \          |               |          /
         site-v2/build.mjs  ->  site-v2/lib/*.mjs      static site generator (Node, no framework)
                      |
               site-v2/public/                          HTML pages, search index shards, vectors, data downloads
                      |
     site-v2/src/*.js (browser)   site-v2/functions/ + site-v2/backend/ (optional Cloudflare Pages Functions)
```

**Build** (`site-v2/build.mjs`). One Node script loads the corpus, cuts each transcript into 30 to 60 second chunks, and orchestrates the modules in `site-v2/lib/`:

| Module | Role |
|---|---|
| `corpus.mjs` | Merges the inventory, YouTube captions and speaker-labeled transcripts into one record per video; chunking. |
| `search-index.mjs`, `text.mjs` | Keyword index shards (folded, stemmed pt-BR tokens) and the per-chunk text blocks the browser loads on demand. |
| `vectors.mjs` | Packs per-chunk embeddings into int8 shards for the on-device meaning search. Optional: with no vectors the search runs on keywords only. |
| `speakers.mjs` | Neutral speaker labels ("Voz A", "Convidado", "Voz não identificada" or a real name). The build fails if a raw diarization label reaches a page. |
| `catalog.mjs`, `taxonomy.mjs`, `stats.mjs` | Catalog, topics and statistics. |
| `curation/` | Reading paths, guides, clips and "how ideas changed". Every line is a verbatim quote that links to its real second; anything that can't be found verbatim is dropped. |
| `pages/` | One module per page family. |
| `shell.mjs`, `seo.mjs` | Page shell (header, footer, theme), canonical URLs, JSON-LD, `sitemap.xml`, `llms.txt`. |
| `dataset.mjs` | The open data downloads under `/data/`. |
| `hosting.mjs` | Static assets, fonts, `_headers` (CSP and other security headers from `backend/security.mjs`), `_redirects`, and a guard that fails the build if any file passes 24 MiB. |

**Browser** (`site-v2/src/`). Plain JavaScript, no bundler. The search loads only the index shards a query needs. Meaning search runs on the server when the backend is available, and otherwise in the browser with `multilingual-e5-small` through Transformers.js. Light, dark and auto themes.

**Backend** (`site-v2/functions/`, `site-v2/backend/`, `site-v2/migrations/`). Optional Cloudflare Pages Functions: server-side search (a D1 full-text index plus Vectorize with `bge-m3` embeddings from Workers AI), shared answers, and a short-lived cache of answers to questions about the whole archive. With no bindings configured, every `/api/*` route answers 503 and the site keeps working from static files.

## Run it locally

Requirements: Node 22 or newer (the backend tests use `node:sqlite`).

```sh
cd site-v2
npm ci                 # fonts, and puppeteer-core for the browser tests
node build.mjs         # reads ../inventory, ../youtube-captions, ../transcripts, ../x and writes public/
python3 -m http.server 8765 --directory public
```

Then open http://127.0.0.1:8765. Any static file server works.

The repository ships a small sample of the archive (three videos and the newest X posts), so a fresh clone builds a working site with a few pages. To build the full archive, put the full data in the same layout.

## Data layout

All times are seconds from the start of the video. Text is pt-BR.

| Path | Content |
|---|---|
| `inventory/inventory.csv` | One row per video: `video_id, kind, is_live, title, upload_date, duration_seconds, duration_hms, url, duplicate_of, in_unique_set, note`. Videos not listed here are ignored. |
| `youtube-captions/index.json` | One summary object per video that has YouTube captions. |
| `youtube-captions/videos/<id>.json` | Per-video record: metadata, `segments` (`i`, `start`, `end`, `text`), YouTube chapters and an optional `enrichment` (summary, chapters, takeaways, quotes, topics, guests). |
| `youtube-captions/segments.jsonl`, `chunks.jsonl`, `enrichment.jsonl` | The same data flattened, one JSON object per line. Chunks are 30 to 60 second passages (`video_id, start, end, text, seg_first, seg_last`). |
| `youtube-captions/missing.json` | Videos with no caption track (listed on `/dados/`). |
| `transcripts/index.json`, `transcripts/videos/<id>.json` | Speaker-labeled transcripts. Same fields as the caption records, plus `speakers[]` (`id`, `name`, `role`, `confidence`) and `speaker` / `speaker_name` on each segment. When a video has one, it replaces the captions. Word-level timings (`words[]`) are optional and left out of the sample. |
| `transcripts/chunks.jsonl`, `transcripts/srt/`, `transcripts/vtt/` | Chunks with `speakers[]`, and subtitles for download. |
| `x/posts.jsonl`, `x/export/x-posts.json` | Public X posts of the host, with the post each one replies to or quotes. |
| `engine/tx_chunks/` | Written by the build: the chunks of each speaker-labeled transcript. |

Optional inputs the build uses when present: per-video vectors in `engine/emb_local/` and `engine/emb_local_tx/` (`<id>.bin` plus `<id>.meta.json`, 384 dimensions, int8), YouTube metadata in `inventory/meta/<id>.info.json` (view and like counts for `/estatisticas/`), images in `x/media/`, guest profiles in `site-v2/content/guests.json` with portraits in `site-v2/assets/guests/`, and designed share images in `site-v2/og/`.

The files published under `/data/` on the live site follow the same schema.

## Tests

From `site-v2/`:

| Command | Needs | What it checks |
|---|---|---|
| `node test/providers.mjs` | Node | The model adapters and share links of Pergunte, with no network and no key. |
| `node test/api.mjs` | Node, a build | The backend on a local SQLite stand-in for D1, with small stand-ins for Workers AI and Vectorize. |
| `node test/busca-dom.mjs`, `node test/pergunte-dom.mjs` | Node, a build | The search and Pergunte pages in a small DOM. |
| `node test/og.mjs` | Node, a build | Titles, descriptions, social cards and live counts. |
| `node test/trust.mjs`, `verify.mjs`, `mobile.mjs`, `x.mjs`, `sort.mjs`, `tlink.mjs`, `headings.mjs` | Chrome, and the build served at `BASE` (`http://127.0.0.1:8765` by default) | End to end in a real browser: search, playback at the right second, transcript sync, the mobile layout at 390 px, and zero Content Security Policy violations. |

The browser tests launch Chrome from `/usr/bin/google-chrome`; change `executablePath` in the test if yours is elsewhere. `providers` passes on the sample data. The other suites check real episodes, guests and counts from the full archive, so they pass only with the full data.

## Backend setup (optional)

From `site-v2/`, with a Cloudflare account and `npx wrangler` signed in:

1. `node build.mjs`
2. `npx wrangler d1 create gigacast`, then `cp wrangler.example.toml wrangler.toml` and paste the `database_id` it printed. `wrangler.toml` is git-ignored.
3. `npx wrangler d1 migrations apply gigacast --remote`
4. `node scripts/cf-ingest.mjs sql`, then `npx wrangler d1 execute gigacast --remote --file=cf-out/chunks.sql`
5. `npx wrangler vectorize create gigacast-chunks --dimensions=1024 --metric=cosine`, then, before inserting any vectors, the two metadata indexes:
   `npx wrangler vectorize create-metadata-index gigacast-chunks --property-name=type --type=string`
   `npx wrangler vectorize create-metadata-index gigacast-chunks --property-name=alex --type=number`
6. `node scripts/cf-ingest.mjs embed` prints an estimate. With `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` set in your shell (never in a file), `node scripts/cf-ingest.mjs embed --go` embeds every chunk with Workers AI on your account. It can be resumed.
7. `npx wrangler vectorize insert gigacast-chunks --file=cf-out/vectors.ndjson`
8. Deploy with `npx wrangler pages deploy public`.

The full archive does not fit Vectorize's free plan, so full meaning search on the server needs a paid Workers plan. Without the backend the site still searches by keywords, and by meaning in the browser.

## Ground rules for changes

- Every quote, timestamp, guest name and claim on a page comes from the transcripts, the enrichment or the X data, and links to its real second. If it can't be sourced, it's cut.
- Speaker labels stay neutral: "Voz A", "Voz B", "Convidado", "Voz não identificada" or a real name, never a raw diarization id. The build enforces this.
- No cookies, no trackers, and nothing inline that the CSP in `backend/security.mjs` doesn't allow by hash.
- New pages need tests, and the mobile layout at 390 px must have no horizontal overflow.

## Licenses

- Code: [MIT](LICENSE).
- Transcripts and data: [CC BY 4.0](LICENSE-DATA.txt). Credit the archive and link to the site.
- Fonts (Plus Jakarta Sans, Instrument Sans, Instrument Serif, IBM Plex Sans and Mono, Newsreader): SIL Open Font License 1.1, through the @fontsource packages.
- Transformers.js (Apache-2.0), `multilingual-e5-small` (MIT), `bge-m3` (MIT), puppeteer-core (Apache-2.0, tests only). The YouTube player is subject to YouTube's terms.

The videos and what is said in them belong to their creators. This archive only indexes them and links back to YouTube.
