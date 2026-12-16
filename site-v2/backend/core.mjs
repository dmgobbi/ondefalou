// GigaCast API core, shared by the Cloudflare Pages Functions in functions/api/ and by test/api.mjs.
// Everything here takes the Pages `env` (DB = D1, VECTORIZE = Vectorize index, AI = Workers AI) and a Request,
// and returns a Response. No secrets live here; bindings come from wrangler.toml / the Pages dashboard.
//
//   GET    /api/search?q=&type=live|episode&who=alex|guest&sort=relevance|newest|oldest&period=1m|6m|1y|YYYY&vid=&k=&dv=
//                                                         (edge-cached 10 min per normalized query; x-cache HIT|MISS)
//                                                         semantic (Vectorize) + keyword (D1 FTS5), fused with RRF; newest/oldest
//                                                         order the keyword list by the video's date (the static site does the same);
//                                                         vid keeps one video (/pergunte/?ep=), its passages scored one by one
//   GET    /api/session                                   {active, prefs}; never creates a session
//   POST   /api/session                                   creates one (or touches it), sets the HttpOnly cookie
//   PATCH  /api/session  {prefs}                          saves search preferences (whitelisted keys and values)
//   DELETE /api/session                                   erases the session, its bookmarks and recent searches
//   GET/POST/DELETE /api/bookmarks                        saved moments: {video_id, t, chunk_id?, note?}
//   GET/POST/DELETE /api/recent                           last 20 searches
import { tokenize, STOP, stem, alias } from './text.mjs';

export const EMBED_MODEL = '@cf/baai/bge-m3';   // 1024 dims, multilingual; scripts/cf-ingest.mjs embeds the chunks with the same model
export const COOKIE = '__Host-gc_sid';
export const SESSION_DAYS = 180;
export const MAX_BOOKMARKS = 500, MAX_RECENT = 20, MAX_Q = 200, MAX_NOTE = 280;
const VID = /^[A-Za-z0-9_-]{11}$/;
const PREFS = { mode: ['hybrid', 'keyword', 'semantic'], type: ['', 'live', 'episode'], who: ['', 'alex', 'guest'], sort: ['relevance', 'oldest', 'newest'], theme: ['auto', 'light', 'dark'] };

/* ---------- responses ---------- */
export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: {
  'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', ...headers } });
const fail = (status, error) => json({ error }, status);

/* ---------- edge cache ----------
   Pages Function responses are not cached by Cloudflare just because they send Cache-Control, so public reads go through the Cache
   API (caches.default): a hit is answered at the edge without running the search again (no Workers AI, Vectorize or D1 work).
   The cache is per data center and does not merge simultaneous misses. key: a full URL naming the content; ttl: seconds the edge
   keeps it (only 200s that are not no-store/private); a response marks x-cache HIT or MISS. Without a Cache API (tests, local) it just computes. */
export async function edgeCached(key, ttl, ctx, compute) {
  const c = typeof caches !== 'undefined' && caches.default; if (!c) return compute();
  const k = new Request(key, { method: 'GET' });
  const hit = await c.match(k).catch(() => null);
  if (hit) { const r = new Response(hit.body, hit); r.headers.set('x-cache', 'HIT'); return r; }
  const res = await compute();
  if (res.status === 200 && !/no-store|private/.test(res.headers.get('cache-control') || '')) {
    const copy = new Response(res.clone().body, res); copy.headers.set('cache-control', 'public, max-age=' + ttl); copy.headers.delete('set-cookie');
    const p = c.put(k, copy).catch(() => {}); if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(p); else await p;
  }
  res.headers.set('x-cache', 'MISS'); return res;
}
export const SEARCH_EDGE_TTL = 600;

/* ---------- search ---------- */
// Same folding as the browser: accents off, lower case, stop words out, light pt-BR stemmer. The last word also
// matches as a prefix (the browser does the same while you type).
export function ftsQuery(q) {
  let toks = alias.tokens(tokenize(q)); const t2 = toks.filter(t => !STOP.has(t) && t.length > 1); if (t2.length) toks = t2;
  const stems = [...new Set(toks.map(stem))].slice(0, 8);
  if (!stems.length) return null;
  const last = stems.length - 1, partial = !/\s$/.test(q) && stems[last].length >= 3 && stems[last] !== alias.canon;
  /* the "Capivarafy" spellings are one word: any one-word spelling, or both words of a two-word one, in the same passage */
  const group = '(' + [...alias.terms.map(t => '"' + stem(t) + '"'), ...alias.pairs.map(p => '(' + p.map(w => '"' + stem(w) + '"').join(' AND ') + ')')].join(' OR ') + ')';
  const term = (t, i) => t === alias.canon ? group : '"' + t + '"' + (partial && i === last ? '*' : '');
  return { all: stems.map(term).join(' AND '), any: stems.map(term).join(' OR '), stems };
}

export const rrf = (lists, k = 60) => { const m = new Map();
  for (const l of lists) l.hits.forEach((h, i) => { const e = m.get(h.id) || { id: h.id, score: 0, via: [] }; e.score += 1 / (k + i + 1); e.via.push(l.name); m.set(h.id, e); });
  return [...m.values()].sort((a, b) => b.score - a.score).map(e => ({ id: e.id, score: +e.score.toFixed(6), via: e.via.join(' ') })); };

/* "Último mês", "Últimos 6 meses", "Último ano" count back from now; a year is that calendar year. [from, to] as YYYY-MM-DD, '' = open */
export function periodRange(p, now = Date.now()) {
  if (!p) return null; if (/^\d{4}$/.test(p)) return [p + '-01-01', p + '-12-31'];
  const n = { '1m': 1, '6m': 6, '1y': 12 }[p]; if (!n) return null;
  const d = new Date(now); d.setMonth(d.getMonth() - n); return [d.toISOString().slice(0, 10), ''];
}
/* the WHERE parts shared by the keyword query and the semantic check; ?N placeholders start after the MATCH argument */
function filters({ type, who, range, vid }, first) {
  const where = [], args = [], ph = () => '?' + (first + args.length);
  if (vid) { where.push('c.video_id = ' + ph()); args.push(vid); }
  if (type) { where.push('c.vtype = ' + ph()); args.push(type); }
  if (who === 'alex') where.push('c.alex = 1'); else if (who === 'guest') where.push('c.guest = 1');
  if (range) { where.push("c.date <> ''", 'c.date >= ' + ph()); args.push(range[0]); if (range[1]) { where.push('c.date <= ' + ph()); args.push(range[1]); } }
  return { where, args };
}

async function keyword(env, f, o) {
  const { where, args } = filters(o, 2);
  const order = o.sort === 'oldest' ? 'c.date ASC, c.id ASC' : o.sort === 'newest' ? 'c.date DESC, c.id ASC' : 's';
  const sql = 'SELECT c.id AS id, bm25(chunks_fts) AS s FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid WHERE ' + ['chunks_fts MATCH ?1', ...where].join(' AND ') + ' ORDER BY ' + order + ' LIMIT ' + o.k;
  for (const [mode, expr] of [['all', f.all], ['any', f.any]]) {
    const { results } = await env.DB.prepare(sql).bind(expr, ...args).all();
    if (results.length || mode === 'any') return { mode, hits: results.map(r => ({ id: r.id, score: +(-r.s).toFixed(4) })) };
  }
}

/* Vectorize filters type and Alexandre in its own metadata; a guest voice and the period are checked against D1 afterwards, so the
   vectors already in the index keep working without being written again */
async function semantic(env, q, o) {
  if (!env.AI || !env.VECTORIZE) return null;
  const out = await env.AI.run(EMBED_MODEL, { text: [q] });
  const vec = out && out.data && out.data[0]; if (!vec || !vec.length) throw new Error('empty embedding');
  if (o.vid) return oneVideo(env, vec, o);
  const filter = {}; if (o.type) filter.type = o.type; if (o.who === 'alex') filter.alex = 1;
  const post = o.who === 'guest' || !!o.range; // filtered after the query, so ask for the most Vectorize returns
  const res = await env.VECTORIZE.query(vec, { topK: post ? 100 : Math.min(o.k, 100), returnValues: false, returnMetadata: 'none', ...(Object.keys(filter).length ? { filter } : {}) });
  let hits = (res.matches || []).map(m => ({ id: Number(m.id), score: +m.score.toFixed(4) })).filter(h => Number.isInteger(h.id) && h.id >= 0);
  if (hits.length && post) {
    const { where, args } = filters({ who: o.who === 'guest' ? 'guest' : '', range: o.range }, 1);
    const { results } = await env.DB.prepare('SELECT c.id AS id FROM chunks c WHERE c.id IN (' + hits.map(h => h.id).join(',') + ') AND ' + where.join(' AND ')).bind(...args).all();
    const keep = new Set(results.map(r => r.id)); hits = hits.filter(h => keep.has(h.id));
  }
  return hits.slice(0, o.k);
}

/* One video (a few hundred passages at most): its chunk ids come from D1, their vectors from Vectorize by id, and each one is scored
   against the query here, so every passage of the episode can rank, not only those among the 100 nearest in the whole archive */
const cosine = (a, b) => { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? d / Math.sqrt(na * nb) : 0; };
async function oneVideo(env, vec, o) {
  const { where, args } = filters({ vid: o.vid, type: o.type, who: o.who, range: o.range }, 1);
  const { results } = await env.DB.prepare('SELECT c.id AS id FROM chunks c WHERE ' + where.join(' AND ') + ' ORDER BY c.id LIMIT 2000').bind(...args).all();
  const ids = results.map(r => String(r.id)), hits = [];
  for (let i = 0; i < ids.length; i += 20) for (const v of (await env.VECTORIZE.getByIds(ids.slice(i, i + 20))) || [])
    if (v && v.values) hits.push({ id: Number(v.id), score: +cosine(vec, v.values).toFixed(4) });
  return hits.filter(h => Number.isInteger(h.id) && h.id >= 0).sort((a, b) => b.score - a.score || a.id - b.id).slice(0, o.k);
}

/* the same question asked by many visitors at once is answered from the edge: the key is the normalized query (spaces collapsed, lower
   case), every filter, k, and dv (the site's data version from meta.json, so a new build never reads ids cached for the old one) */
export async function search(request, env, ctx) {
  if (!env.DB) return fail(503, 'backend not configured');
  const u = new URL(request.url), q = (u.searchParams.get('q') || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!q || q.length > MAX_Q) return fail(400, 'q must be 1 to ' + MAX_Q + ' characters');
  const key = new URL('/api/search', u.origin); key.searchParams.set('q', q);
  for (const p of ['type', 'who', 'sort', 'period', 'vid', 'k']) { const v = u.searchParams.get(p); if (v) key.searchParams.set(p, v.slice(0, 20)); }
  const dv = u.searchParams.get('dv') || ''; if (/^[a-f0-9]{1,16}$/.test(dv)) key.searchParams.set('dv', dv);
  return edgeCached(key.toString(), SEARCH_EDGE_TTL, ctx, () => searchNow(u, q, env));
}
async function searchNow(u, q, env) {
  const type = ['live', 'episode'].includes(u.searchParams.get('type')) ? u.searchParams.get('type') : null;
  const who = ['alex', 'guest'].includes(u.searchParams.get('who')) ? u.searchParams.get('who') : '';
  const sort = ['newest', 'oldest'].includes(u.searchParams.get('sort')) ? u.searchParams.get('sort') : 'relevance';
  const period = u.searchParams.get('period') || '', range = periodRange(period);
  const vid = u.searchParams.get('vid') || ''; if (vid && !VID.test(vid)) return fail(400, 'vid must be a YouTube video id');
  if (period && !range) return fail(400, 'period must be 1m, 6m, 1y or a year');
  const k = Math.max(1, Math.min(200, parseInt(u.searchParams.get('k'), 10) || 100));
  const t0 = Date.now(), f = ftsQuery(q), notes = [], o = { type, who, sort, range, vid, k };
  const [kw, sem] = await Promise.all([
    f ? keyword(env, f, o) : { mode: 'none', hits: [] },
    semantic(env, q, o).catch(e => { notes.push('semantic: ' + String(e.message || e).slice(0, 80)); return null; }),
  ]);
  if (sem === null && !notes.length) notes.push('semantic search is not configured on this deployment');
  const lists = [{ name: 'keyword', hits: kw.hits }]; if (sem) lists.push({ name: 'semantic', hits: sem });
  /* newest / oldest: the date order is the answer, so the fused list is the keyword list as ordered */
  const hybrid = sort === 'relevance' ? rrf(lists).slice(0, k) : kw.hits.map(h => ({ id: h.id, score: h.score, via: 'keyword' }));
  return json({ q, model: sem ? EMBED_MODEL : null, keywordMode: kw.mode, stems: f ? f.stems : [], sort, period: range ? period : '', vid,
    semantic: sem || [], keyword: kw.hits, hybrid, notes, ms: Date.now() - t0 },
    200, { 'cache-control': 'public, max-age=300' });
}

/* ---------- sessions ---------- */
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha256 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const readCookie = (request, name) => { const c = request.headers.get('cookie') || ''; for (const part of c.split(/;\s*/)) { const i = part.indexOf('='); if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1); } return null; };
const setCookie = token => COOKIE + '=' + token + '; Path=/; Max-Age=' + SESSION_DAYS * 86400 + '; HttpOnly; Secure; SameSite=Lax';
const clearCookie = () => COOKIE + '=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax';
const now = () => Math.floor(Date.now() / 1000);

// The cookie holds a random token; D1 stores only its SHA-256, so a copy of the database can't be replayed as cookies.
export async function currentSession(request, env) {
  const token = readCookie(request, COOKIE); if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const id = await sha256(token);
  const row = await env.DB.prepare('SELECT id, prefs, last_seen FROM sessions WHERE id = ?1').bind(id).first();
  if (!row || row.last_seen < now() - SESSION_DAYS * 86400) return null;
  if (row.last_seen < now() - 86400) await env.DB.prepare('UPDATE sessions SET last_seen = ?2 WHERE id = ?1').bind(id, now()).run();
  return { id, prefs: JSON.parse(row.prefs || '{}') };
}

// Writes must come from the site itself: same Origin (or a same-origin fetch), and a JSON body where there is one.
export function sameOrigin(request) {
  const origin = request.headers.get('origin'), site = request.headers.get('sec-fetch-site');
  if (origin) return origin === new URL(request.url).origin;
  return site === 'same-origin';
}
async function body(request) {
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return null;
  const txt = await request.text(); if (txt.length > 4096) return null;
  try { const o = JSON.parse(txt); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; }
}
function cleanPrefs(p) { if (!p || typeof p !== 'object') return null; const out = {};
  for (const [k, v] of Object.entries(p)) { if (!PREFS[k] || !PREFS[k].includes(v)) return null; out[k] = v; } return out; }

export async function session(request, env) {
  if (!env.DB) return fail(503, 'backend not configured');
  const m = request.method;
  if (m !== 'GET' && !sameOrigin(request)) return fail(403, 'cross-site request');
  let s = await currentSession(request, env);
  if (m === 'GET') return json(s ? { active: true, prefs: s.prefs } : { active: false, prefs: {} });
  if (m === 'POST') {
    if (s) return json({ active: true, prefs: s.prefs });
    const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
    await env.DB.prepare('INSERT INTO sessions (id, created_at, last_seen, prefs) VALUES (?1, ?2, ?2, ?3)').bind(await sha256(token), now(), '{}').run();
    return json({ active: true, prefs: {} }, 201, { 'set-cookie': setCookie(token) });
  }
  if (m === 'PATCH') {
    if (!s) return fail(401, 'no session');
    const b = await body(request), p = b && cleanPrefs(b.prefs); if (!p) return fail(400, 'prefs: only ' + Object.keys(PREFS).join(', ') + ' with their allowed values');
    const prefs = { ...s.prefs, ...p };
    await env.DB.prepare('UPDATE sessions SET prefs = ?2, last_seen = ?3 WHERE id = ?1').bind(s.id, JSON.stringify(prefs), now()).run();
    return json({ active: true, prefs });
  }
  if (m === 'DELETE') {
    if (s) await env.DB.batch(['bookmarks', 'recent_searches'].map(t => env.DB.prepare('DELETE FROM ' + t + ' WHERE session_id = ?1').bind(s.id))
      .concat(env.DB.prepare('DELETE FROM sessions WHERE id = ?1').bind(s.id)));
    return json({ active: false }, 200, { 'set-cookie': clearCookie() });
  }
  return fail(405, 'method not allowed');
}

/* ---------- bookmarks (saved moments) ---------- */
export async function bookmarks(request, env) {
  if (!env.DB) return fail(503, 'backend not configured');
  const m = request.method;
  if (m !== 'GET' && !sameOrigin(request)) return fail(403, 'cross-site request');
  const s = await currentSession(request, env); if (!s) return m === 'GET' ? json({ bookmarks: [] }) : fail(401, 'no session');
  if (m === 'GET') {
    const { results } = await env.DB.prepare('SELECT video_id, t, chunk_id, note, created_at FROM bookmarks WHERE session_id = ?1 ORDER BY created_at DESC, rowid DESC').bind(s.id).all();
    return json({ bookmarks: results });
  }
  if (m === 'POST') {
    const b = await body(request); if (!b) return fail(400, 'JSON body required');
    const t = b.t, cid = b.chunk_id ?? null, note = b.note == null ? '' : String(b.note).trim();
    if (!VID.test(b.video_id || '') || !Number.isInteger(t) || t < 0 || t > 86400 || (cid !== null && !Number.isInteger(cid)) || note.length > MAX_NOTE) return fail(400, 'need video_id (11 chars), t (whole seconds), optional chunk_id and note (≤' + MAX_NOTE + ')');
    const known = await env.DB.prepare('SELECT 1 AS ok FROM chunks WHERE video_id = ?1 LIMIT 1').bind(b.video_id).first();
    if (!known) return fail(404, 'unknown video');
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM bookmarks WHERE session_id = ?1').bind(s.id).first();
    if (n.n >= MAX_BOOKMARKS) return fail(409, 'bookmark limit reached (' + MAX_BOOKMARKS + ')');
    await env.DB.prepare('INSERT INTO bookmarks (session_id, video_id, t, chunk_id, note, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (session_id, video_id, t) DO UPDATE SET note = excluded.note, chunk_id = excluded.chunk_id')
      .bind(s.id, b.video_id, t, cid, note, now()).run();
    return json({ ok: true }, 201);
  }
  if (m === 'DELETE') {
    const u = new URL(request.url), v = u.searchParams.get('video_id'), t = Number(u.searchParams.get('t'));
    if (v == null && u.searchParams.get('t') == null) { await env.DB.prepare('DELETE FROM bookmarks WHERE session_id = ?1').bind(s.id).run(); return json({ ok: true }); }
    if (!VID.test(v || '') || !Number.isInteger(t)) return fail(400, 'need video_id and t, or neither to delete all');
    await env.DB.prepare('DELETE FROM bookmarks WHERE session_id = ?1 AND video_id = ?2 AND t = ?3').bind(s.id, v, t).run();
    return json({ ok: true });
  }
  return fail(405, 'method not allowed');
}

/* ---------- recent searches ---------- */
export async function recent(request, env) {
  if (!env.DB) return fail(503, 'backend not configured');
  const m = request.method;
  if (m !== 'GET' && !sameOrigin(request)) return fail(403, 'cross-site request');
  const s = await currentSession(request, env); if (!s) return m === 'GET' ? json({ recent: [] }) : fail(401, 'no session');
  if (m === 'GET') {
    const { results } = await env.DB.prepare('SELECT q, created_at FROM recent_searches WHERE session_id = ?1 ORDER BY created_at DESC, rowid DESC LIMIT ' + MAX_RECENT).bind(s.id).all();
    return json({ recent: results });
  }
  if (m === 'POST') {
    const b = await body(request), q = b && typeof b.q === 'string' ? b.q.trim().replace(/\s+/g, ' ') : '';
    if (!q || q.length > MAX_Q) return fail(400, 'q must be 1 to ' + MAX_Q + ' characters');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM recent_searches WHERE session_id = ?1 AND q = ?2').bind(s.id, q),
      env.DB.prepare('INSERT INTO recent_searches (session_id, q, created_at) VALUES (?1, ?2, ?3)').bind(s.id, q, now()),
      env.DB.prepare('DELETE FROM recent_searches WHERE session_id = ?1 AND rowid NOT IN (SELECT rowid FROM recent_searches WHERE session_id = ?1 ORDER BY created_at DESC, rowid DESC LIMIT ' + MAX_RECENT + ')').bind(s.id),
    ]);
    return json({ ok: true }, 201);
  }
  if (m === 'DELETE') { await env.DB.prepare('DELETE FROM recent_searches WHERE session_id = ?1').bind(s.id).run(); return json({ ok: true }); }
  return fail(405, 'method not allowed');
}
