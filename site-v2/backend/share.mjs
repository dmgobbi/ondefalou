// Shared answers from /pergunte/ ("Compartilhar"), used by functions/api/share.js, functions/api/share/[id].js,
// functions/pergunte/s/[id].js and test/api.mjs.
//
//   POST /api/share        {question, answer_markdown, cited_clips:[...], only_alex, model}  -> 201 {id, url}
//   GET  /api/share/<id>   the stored snapshot (read-only, never changes)
//   GET  /pergunte/s/<id>  the static page public/pergunte/s/index.html with the question in its title and preview tags,
//                          and the snapshot inlined, so WhatsApp, X and Telegram show a real preview
//
// A snapshot is a whitelist copy of what the visitor saw: the question, the answer text, the cited clips (video id,
// second, title, speaker, chapter, date, quote), the "Só o Alexandre" flag and the model name. Nothing else is read
// from the request, so no API key or setting can end up stored. Anything that looks like a key is refused outright.
// Writes come only from the site itself (same origin), at most 32 KB, 20 per hour per visitor (by a salted hash of the
// IP that changes every day), and the same answer shared twice gets the same link.
import { json, sameOrigin, edgeCached } from './core.mjs';
import { SECURITY_HEADERS } from './security.mjs';

export const SHARE_MAX_BODY = 32 * 1024, SHARE_PER_HOUR = 20;
export const LIMITS = { question: 500, answer: 8000, clips: 24, title: 200, speaker: 80, chapter: 120, quote: 600, model: 80 };
const VID = /^[A-Za-z0-9_-]{11}$/, ID = /^[A-Za-z0-9]{10}$/, DATE = /^\d{4}-\d\d-\d\d$/, MODEL = /^[\w.:\/@+-]*$/;
// Gemini (AIza…), OpenAI / Anthropic / OpenRouter / Groq (sk-…, gsk_…), xAI (xai-…), and bearer tokens pasted by mistake.
export const KEYLIKE = /AIza[0-9A-Za-z_-]{20,}|\bsk-[A-Za-z0-9_-]{16,}|\bxai-[A-Za-z0-9_-]{16,}|\bgsk_[A-Za-z0-9]{16,}|\bBearer\s+[A-Za-z0-9._-]{20,}/;
const fail = (status, error) => json({ error }, status);
const now = () => Math.floor(Date.now() / 1000);
const sha256 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const B62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const newId = () => { const r = crypto.getRandomValues(new Uint8Array(10)); let s = ''; for (const b of r) s += B62[b % 62]; return s; };

/* text: a string, control characters out (newlines kept where asked), trimmed, at most n characters */
function text(v, n, lines = false) {
  if (typeof v !== 'string') return null;
  const s = v.replace(lines ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, lines ? '' : ' ').replace(/\r\n?/g, '\n').trim();
  return s.length > n ? null : s;
}
/* the whitelist: returns {snap} or {error} */
export function cleanSnapshot(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { error: 'expected a JSON object' };
  const question = text(o.question, LIMITS.question), answer = text(o.answer_markdown, LIMITS.answer, true);
  if (!question) return { error: 'question must be 1 to ' + LIMITS.question + ' characters' };
  if (!answer) return { error: 'answer_markdown must be 1 to ' + LIMITS.answer + ' characters' };
  const raw = o.cited_clips == null ? [] : o.cited_clips;
  if (!Array.isArray(raw) || raw.length > LIMITS.clips) return { error: 'cited_clips must be a list of at most ' + LIMITS.clips };
  const clips = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object') return { error: 'bad clip' };
    const n = c.n == null ? clips.length + 1 : c.n, s = c.start_s;
    if (!VID.test(String(c.video_id))) return { error: 'bad video_id' };
    if (!Number.isInteger(s) || s < 0 || s > 86400) return { error: 'bad start_s' };
    if (!Number.isInteger(n) || n < 1 || n > 99) return { error: 'bad clip number' };
    const clip = { n, video_id: c.video_id, start_s: s, title: text(c.title ?? '', LIMITS.title), speaker: text(c.speaker ?? '', LIMITS.speaker),
      chapter: text(c.chapter ?? '', LIMITS.chapter), date: c.date == null || c.date === '' ? '' : (DATE.test(c.date) ? c.date : null), quote: text(c.quote ?? '', LIMITS.quote) };
    if (Object.values(clip).some(v => v === null)) return { error: 'clip field too long or of the wrong type' };
    clips.push(clip);
  }
  const model = text(o.model ?? '', LIMITS.model);
  if (model === null || !MODEL.test(model)) return { error: 'bad model' };
  const snap = { question, answer_markdown: answer, cited_clips: clips, only_alex: o.only_alex === true, model };
  if (KEYLIKE.test(JSON.stringify(snap))) return { error: 'this looks like it contains an API key; nothing was saved' };
  return { snap };
}

async function readBody(request) {
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return { error: 'expected application/json', status: 415 };
  const len = +(request.headers.get('content-length') || 0); if (len > SHARE_MAX_BODY) return { error: 'too large', status: 413 };
  const txt = await request.text(); if (txt.length > SHARE_MAX_BODY) return { error: 'too large', status: 413 };
  try { return { o: JSON.parse(txt) }; } catch { return { error: 'bad JSON', status: 400 }; }
}

export async function createShare(request, env) {
  if (request.method !== 'POST') return fail(405, 'POST only');
  if (!env.DB) return fail(503, 'backend not configured');
  if (!sameOrigin(request)) return fail(403, 'cross-site request');
  const b = await readBody(request); if (b.error) return fail(b.status, b.error);
  const { snap, error } = cleanSnapshot(b.o); if (error) return fail(400, error);
  // every cited video must be one the archive knows (skipped while the chunks table is still empty)
  const vids = [...new Set(snap.cited_clips.map(c => c.video_id))];
  if (vids.length) {
    const any = await env.DB.prepare('SELECT 1 AS x FROM chunks LIMIT 1').first();
    if (any) {
      const { results } = await env.DB.prepare('SELECT DISTINCT video_id FROM chunks WHERE video_id IN (' + vids.map((_, i) => '?' + (i + 1)).join(',') + ')').bind(...vids).all();
      if (results.length !== vids.length) return fail(400, 'unknown video_id');
    }
  }
  const body = JSON.stringify(snap), hash = await sha256(body);
  const same = await env.DB.prepare('SELECT id FROM shared_qa WHERE content_hash = ?1').bind(hash).first();
  if (same) return json({ id: same.id, url: '/pergunte/s/' + same.id }, 200);
  const t = now(), day = new Date(t * 1000).toISOString().slice(0, 10);
  const ip = await sha256((request.headers.get('cf-connecting-ip') || '') + '|' + day + '|' + (env.SHARE_SALT || 'gigacast-share'));
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM shared_qa WHERE ip_hash = ?1 AND created_at > ?2').bind(ip, t - 3600).first();
  if (n && n.n >= SHARE_PER_HOUR) return fail(429, 'too many shares; try again later');
  const stored = JSON.stringify({ ...snap, created_at: new Date(t * 1000).toISOString() });
  for (let i = 0; i < 3; i++) {
    const id = newId();
    try { await env.DB.prepare('INSERT INTO shared_qa (id, content_hash, snapshot, ip_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(id, hash, stored, ip, t).run(); return json({ id, url: '/pergunte/s/' + id }, 201); }
    catch (e) { const again = await env.DB.prepare('SELECT id FROM shared_qa WHERE content_hash = ?1').bind(hash).first(); if (again) return json({ id: again.id, url: '/pergunte/s/' + again.id }, 200); }
  }
  return fail(500, 'could not save');
}

async function load(env, id) {
  if (!ID.test(String(id || ''))) return null;
  const row = await env.DB.prepare('SELECT snapshot FROM shared_qa WHERE id = ?1').bind(id).first();
  return row ? JSON.parse(row.snapshot) : null;
}
export async function getShare(request, env, id, ctx) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return fail(405, 'GET only');
  if (!env.DB) return fail(503, 'backend not configured');
  if (!ID.test(String(id || ''))) return fail(404, 'not found');
  /* a snapshot never changes, so the edge keeps it a day */
  return edgeCached(new URL('/api/share/' + id, request.url).toString(), 86400, request.method === 'GET' ? ctx : null, async () => {
    const snap = await load(env, id); if (!snap) return fail(404, 'not found');
    return json(snap, 200, { 'cache-control': 'public, max-age=86400, immutable' }); });
}

/* ---------- the shared page: the static shell with this answer's preview tags and the snapshot inlined ---------- */
const SITE = 'https://ondefalou.com.br';
export const attr = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const inlineJSON = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const plain = md => md.replace(/\[#?\d+(?:\s*,\s*#?\d+)*\]/g, '').replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim();
const cut = (s, n) => s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s;
export function injectShare(html, id, snap) {
  const title = cut(snap.question, 110), desc = cut(plain(snap.answer_markdown), 160) || 'Uma resposta do Arquivo GigaCast, com os trechos citados para ouvir.';
  const url = SITE + '/pergunte/s/' + id, T = attr(title), D = attr(desc);
  const set = (re, v) => { html = html.replace(re, (m, a, b) => a + v + b); };
  set(/(<title>)[^<]*(<\/title>)/, T + ' · Arquivo GigaCast');
  set(/(<meta name="description" content=")[^"]*(">)/, D);
  set(/(<link rel="canonical" href=")[^"]*(">)/, url);
  set(/(<meta property="og:url" content=")[^"]*(">)/, url);
  set(/(<meta property="og:type" content=")[^"]*(">)/, 'article');
  for (const k of ['og:title', 'og:image:alt']) set(new RegExp('(<meta property="' + k + '" content=")[^"]*(">)'), T);
  set(/(<meta name="twitter:title" content=")[^"]*(">)/, T);
  for (const k of ['property="og:description"', 'name="twitter:description"']) set(new RegExp('(<meta ' + k + ' content=")[^"]*(">)'), D);
  /* function replacer: a $' or $& in the answer must stay literal text, never a replacement pattern */
  return html.replace('</head>', () => '<script type="application/json" id="snap" data-id="' + attr(id) + '">' + inlineJSON(snap) + '</script></head>');
}
export async function sharePage(request, env, id) {
  const shell = env.ASSETS ? await env.ASSETS.fetch(new URL('/pergunte/s/', request.url)) : null;
  if (!shell || !shell.ok) return new Response('Not found', { status: 404 });
  const html = await shell.text(), headers = { ...Object.fromEntries(SECURITY_HEADERS), 'content-type': 'text/html; charset=utf-8' };
  const snap = env.DB && ID.test(String(id || '')) ? await load(env, id).catch(() => null) : null;
  if (!snap) return new Response(html, { status: env.DB ? 404 : 200, headers: { ...headers, 'cache-control': 'no-store' } });
  return new Response(injectShare(html, id, snap), { status: 200, headers: { ...headers, 'cache-control': 'public, max-age=300' } });
}
