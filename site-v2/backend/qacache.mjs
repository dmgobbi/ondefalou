// Shared answer cache for /pergunte/ (functions/api/qa-cache.js, test/api.mjs).
//
//   GET  /api/qa-cache?q=<question>&mode=direta|aprofundada  -> 200 {hit:true, snap, mode, created_at} | 200 {hit:false}
//   POST /api/qa-cache  {q, mode, snap}                       -> 201 {ok:true} (stored) | 200 {ok:true, kept:true} (one already there)
//
// When a visitor's own key answers a question about the whole archive, the page posts the answer's share snapshot here, so the next
// visitor who asks the same question gets it at once ("Resposta em cache", with "Gerar nova resposta" to ask again with their own key).
// The key is the normalized question (accents, case and punctuation off) and the mode. A Direta lookup also takes an Aprofundada answer.
// What is stored is the same whitelist as a shared answer (backend/share.mjs cleanSnapshot): the question, the answer text, the cited
// clips, the model name. Never an API key: anything key-like is refused, and so are questions that look personal (e-mail, link, long
// numbers), "Só o Alexandre" answers and answers without a cited clip. Every cited clip must be a real passage start of a real video,
// with its quote taken from that passage. Writes come only from the site itself, at most 32 KB, 30 per hour per visitor (salted daily
// IP hash, like /api/share); the first answer for a question stays for 7 days. Reads are edge-cached for 10 minutes.
// The table creates itself (CREATE TABLE IF NOT EXISTS), and migrations/0004_qa_cache.sql has the same schema.
import { json, sameOrigin, edgeCached } from './core.mjs';
import { cleanSnapshot, KEYLIKE } from './share.mjs';

export const QA_MODES = ['direta', 'aprofundada'], QA_TTL = 7 * 86400, QA_MAX_BODY = 32 * 1024, QA_PER_HOUR = 30, QA_MAX_Q = 200, QA_EDGE_TTL = 600;
export const normQ = q => String(q || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const PERSONAL = /@|https?:|www\.|\d{6,}/i;
const fail = (status, error) => json({ error }, status);
const now = () => Math.floor(Date.now() / 1000);
const sha256 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
export const SCHEMA = ['CREATE TABLE IF NOT EXISTS qa_cache (key TEXT PRIMARY KEY, mode TEXT NOT NULL, question TEXT NOT NULL, snapshot TEXT NOT NULL, ip_hash TEXT NOT NULL, created_at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS qa_cache_rate ON qa_cache (ip_hash, created_at)'];
let ready = null;
const ensure = env => ready || (ready = env.DB.batch(SCHEMA.map(s => env.DB.prepare(s))).catch(e => { ready = null; throw e; }));
const keyOf = (q, mode) => sha256(mode + '|' + q);
const fold = s => normQ(String(s).replace(/—|…/g, ' ')).split(' ').filter(Boolean);

export async function qaCache(request, env, ctx) {
  if (!env.DB) return fail(503, 'backend not configured');
  if (request.method === 'GET') return lookup(request, env, ctx);
  if (request.method === 'POST') return store(request, env, ctx);
  return fail(405, 'GET or POST');
}

async function lookup(request, env, ctx) {
  const u = new URL(request.url), q = normQ(u.searchParams.get('q')), mode = u.searchParams.get('mode') || 'direta';
  if (!q || q.length > QA_MAX_Q) return fail(400, 'q must be 1 to ' + QA_MAX_Q + ' characters');
  if (!QA_MODES.includes(mode)) return fail(400, 'mode must be direta or aprofundada');
  const ek = new URL('/api/qa-cache', u.origin); ek.searchParams.set('q', q); ek.searchParams.set('mode', mode);
  return edgeCached(ek.toString(), QA_EDGE_TTL, ctx, async () => {
    await ensure(env);
    const modes = mode === 'direta' ? ['aprofundada', 'direta'] : ['aprofundada'], keys = await Promise.all(modes.map(m => keyOf(q, m)));
    const { results } = await env.DB.prepare('SELECT key, mode, snapshot, created_at FROM qa_cache WHERE key IN (' + keys.map((_, i) => '?' + (i + 1)).join(',') + ') AND created_at > ?' + (keys.length + 1)).bind(...keys, now() - QA_TTL).all();
    const row = modes.map(m => results.find(r => r.mode === m)).find(Boolean);
    if (!row) return json({ hit: false }); // no-store: a miss is never kept at the edge, so the next answer posted is visible at once
    return json({ hit: true, mode: row.mode, created_at: new Date(row.created_at * 1000).toISOString(), snap: JSON.parse(row.snapshot) }, 200, { 'cache-control': 'public, max-age=300' });
  });
}

/* the cited clips must be real: each one a passage that starts at that second in that video, its quote the start of that passage */
async function clipsAreReal(env, clips) {
  const any = await env.DB.prepare('SELECT 1 AS x FROM chunks LIMIT 1').first(); if (!any) return true; // chunks not loaded yet (fresh setup)
  const where = clips.map((_, i) => '(video_id = ?' + (3 * i + 1) + ' AND start >= ?' + (3 * i + 2) + ' AND start < ?' + (3 * i + 3) + ')').join(' OR ');
  const { results } = await env.DB.prepare('SELECT video_id, start, text FROM chunks WHERE ' + where).bind(...clips.flatMap(c => [c.video_id, c.start_s, c.start_s + 1])).all();
  return clips.every(c => { const w = fold(c.quote).slice(0, 6); if (!w.length) return false; const need = ' ' + w.join(' ') + ' ';
    return results.some(r => r.video_id === c.video_id && Math.floor(r.start) === c.start_s && (' ' + fold(r.text).join(' ') + ' ').includes(need)); });
}

async function store(request, env, ctx) {
  if (!sameOrigin(request)) return fail(403, 'cross-site request');
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return fail(415, 'expected application/json');
  if (+(request.headers.get('content-length') || 0) > QA_MAX_BODY) return fail(413, 'too large');
  const txt = await request.text(); if (txt.length > QA_MAX_BODY) return fail(413, 'too large');
  if (KEYLIKE.test(txt)) return fail(400, 'this looks like it contains an API key; nothing was saved');
  let o; try { o = JSON.parse(txt); } catch { return fail(400, 'bad JSON'); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return fail(400, 'expected a JSON object');
  const q = normQ(o.q), mode = o.mode;
  if (!q || q.length > QA_MAX_Q || typeof o.q !== 'string') return fail(400, 'q must be 1 to ' + QA_MAX_Q + ' characters');
  if (!QA_MODES.includes(mode)) return fail(400, 'mode must be direta or aprofundada');
  const { snap, error } = cleanSnapshot(o.snap); if (error) return fail(400, error);
  if (normQ(snap.question) !== q) return fail(400, 'the answer is for another question');
  if (PERSONAL.test(snap.question)) return fail(400, 'personal-looking questions are not cached');
  if (snap.only_alex) return fail(400, 'only answers about the whole archive are cached');
  if (!snap.cited_clips.length || !/\[\d+\]/.test(snap.answer_markdown)) return fail(400, 'only answers that cite a passage are cached');
  if (/https?:|www\./i.test(snap.answer_markdown)) return fail(400, 'answers with links are not cached');
  await ensure(env);
  if (!(await clipsAreReal(env, snap.cited_clips))) return fail(400, 'a cited clip does not match the archive');
  const t = now(), day = new Date(t * 1000).toISOString().slice(0, 10);
  const ip = await sha256((request.headers.get('cf-connecting-ip') || '') + '|' + day + '|' + (env.SHARE_SALT || 'gigacast-share'));
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM qa_cache WHERE ip_hash = ?1 AND created_at > ?2').bind(ip, t - 3600).first();
  if (n && n.n >= QA_PER_HOUR) return fail(429, 'too many; try again later');
  const key = await keyOf(q, mode);
  /* the first answer stays until it expires; an expired one is replaced */
  const r = await env.DB.prepare('INSERT INTO qa_cache (key, mode, question, snapshot, ip_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (key) DO UPDATE SET snapshot = excluded.snapshot, question = excluded.question, ip_hash = excluded.ip_hash, created_at = excluded.created_at WHERE qa_cache.created_at <= ?7')
    .bind(key, mode, snap.question, JSON.stringify(snap), ip, t, t - QA_TTL).run();
  const stored = !!(r && r.meta && r.meta.changes);
  if (stored && Math.random() < 0.05) await env.DB.prepare('DELETE FROM qa_cache WHERE created_at <= ?1').bind(t - QA_TTL).run().catch(() => {});
  return json(stored ? { ok: true } : { ok: true, kept: true }, stored ? 201 : 200);
}
