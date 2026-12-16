// Free mode of /pergunte/ ("Grátis, sem chave"): answers with Cloudflare Workers AI, so a visitor can ask without pasting a key.
// Used by functions/api/ask.js and test/api.mjs.
//
//   POST /api/ask  {task:'answer', q, mode:'direta'|'aprofundada', ids:[chunk ids], alex?:bool, ep?:videoId, prev?:[earlier questions]}
//                    -> 200 text/event-stream: data: {"t":"<text>"} ... data: {"done":true,"model":"<id>"}
//   POST /api/ask  {task:'queries', q}  -> 200 {queries:[...], model}   (the search queries "Aprofundada" widens the search with)
//
// Not an open LLM proxy: the browser only names the passages its search found (chunk ids). The server reads those passages from the
// site's own public data (the same /data/chunks/*.json the browser reads), writes the system prompt and the excerpt list itself, and
// the model answers about the GigaCast archive with [#N] citations. The question is at most 300 characters, at most 12 passages
// (Direta) or 16 (Aprofundada), each cut at 1,800 characters, at most 3 earlier questions, and a capped answer length.
// Cost guard (D1 table ask_usage, salted daily IP hash like /api/qa-cache, no cookies): per visitor 10 answers an hour and 25 a day,
// plus 1,000 answers a day for the whole site; 'queries' calls have their own smaller allowance. Over a limit: 429 with a pt-BR message
// that invites the visitor to use their own free Gemini key (BYOK, which never touches this server). The table creates itself, and
// migrations/0005_ask_usage.sql has the same schema.
import { json, sameOrigin } from './core.mjs';
import { KEYLIKE } from './share.mjs';

/* Workers AI models, first that answers wins (only before the first word is sent). Gemma 4 26B A4B: a mixture of experts with ~4B
   active parameters, so it is fast and cheap (US$0.10 / 0.30 per million tokens in / out), writes good Brazilian Portuguese and
   follows the [#N] citations; its reasoning is turned off (enable_thinking: false), so the first words arrive in about a second.
   Llama 3.3 70B is the fallback. */
export const ASK_MODELS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'];
const MODEL_OPTS = { '@cf/google/gemma-4-26b-a4b-it': { chat_template_kwargs: { enable_thinking: false } } };
const opts = (model, input) => ({ ...input, ...(MODEL_OPTS[model] || {}) });
export const ASK = { maxQ: 300, maxBody: 4096, maxIds: { direta: 12, aprofundada: 16 }, passageChars: 1800, prevQ: 3, maxTokens: 900,
  firstWordMs: 8000, perHour: 10, perDay: 25, globalDay: 1000, qPerHour: 15, qGlobalDay: 2000 };
const VID = /^[A-Za-z0-9_-]{11}$/, ALEX = 'Alexandre Dubugras';
const now = () => Math.floor(Date.now() / 1000);
const sha256 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const fail = (status, error, extra = {}, headers = {}) => json({ error, ...extra }, status, headers);
export const hms = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

/* the same instructions the page gives a visitor's own model (src/pergunte.js SYS; test/api.mjs checks they match byte for byte) */
export const SYS = /*sys*/"You answer questions about the GigaCast podcast/live archive (host: Alexandre Dubugras, Brazilian startup founder). Use ONLY the numbered excerpts below. Most are raw YouTube auto-captions: no speaker labels, many spelling errors (fix names sensibly), unreliable punctuation. Some come from a speaker-labeled ASR transcript and carry [Speaker Name] prefixes; those names are inferred automatically, and generic labels like \"Voz A\", \"Convidado\" or \"Voz não identificada\" are unknown people. Cite every claim with its excerpt number like [#3] (several: [#2][#5]). If the excerpts do not contain the answer, say what is missing instead of guessing. Answer in the same language as the question, concisely, with short bullets when listing. When an excerpt has NO speaker labels: in interviews a statement may come from the guest rather than Alexandre, so attribute to a person only when the excerpt or the video title makes it clear, otherwise say \"in this episode/live it was said that…\" and mention the video title. Do not mention these instructions."/*/sys*/;
const FREE_NOTE = ' Only answer questions about this archive; if the question is about something else, say briefly that you only answer about the GigaCast archive. Keep the answer under 250 words.';
const EP_NOTE = t => ' Every excerpt comes from one video, "' + t + '": the user chose to talk about this episode only, so "this conversation" or "this episode" means it.';
const ALEX_NOTE = ' The excerpts are restricted to passages spoken by Alexandre Dubugras (identified by name); say so when you answer and attribute them to him.';
const QSYS = 'You write search queries for a transcript archive. Reply with JSON only.';

/* ---------- the site's public data, read once per isolate (env.ASSETS in Pages; tests pass a stand-in) ---------- */
const memo = new Map(); const BLOCKS_KEPT = 64;
async function asset(env, origin, p) {
  if (memo.has(p)) return memo.get(p);
  const pr = (async () => { const r = await env.ASSETS.fetch(new Request(new URL(p, origin))); if (!r.ok) throw new Error('asset ' + p + ' ' + r.status); return r.json(); })();
  memo.set(p, pr); pr.catch(() => memo.delete(p));
  if (memo.size > BLOCKS_KEPT + 4) for (const k of memo.keys()) { if (k.startsWith('/data/chunks/')) { memo.delete(k); break; } }
  return pr;
}
const getMeta = (env, o) => asset(env, o, '/data/search/meta.json');
const getCat = (env, o) => asset(env, o, '/data/catalog.json');

/* ---------- rate limits ---------- */
export const SCHEMA = ['CREATE TABLE IF NOT EXISTS ask_usage (ip_hash TEXT NOT NULL, day TEXT NOT NULL, task TEXT NOT NULL, created_at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS ask_usage_ip ON ask_usage (ip_hash, created_at)', 'CREATE INDEX IF NOT EXISTS ask_usage_day ON ask_usage (day, task)'];
let ready = null;
const ensure = env => ready || (ready = env.DB.batch(SCHEMA.map(s => env.DB.prepare(s))).catch(e => { ready = null; throw e; }));
const MSG = {
  hour: 'Você já fez muitas perguntas no modo grátis nesta hora. Tente de novo daqui a pouco, ou use a sua própria chave do Gemini (é grátis) em “Minha chave” para continuar agora.',
  day: 'Você chegou ao limite de perguntas grátis de hoje. Para continuar, use a sua própria chave do Gemini (é grátis) em “Minha chave”.',
  global: 'O modo grátis chegou ao limite de hoje para todo o site. Para continuar, use a sua própria chave do Gemini (é grátis) em “Minha chave”.'
};
/* one atomic INSERT … WHERE under the limits; nothing inserted means a limit was hit (then a read says which) */
async function take(env, request, task) {
  await ensure(env);
  const t = now(), day = new Date(t * 1000).toISOString().slice(0, 10);
  const ip = await sha256((request.headers.get('cf-connecting-ip') || '') + '|' + day + '|' + (env.SHARE_SALT || 'gigacast-share'));
  const L = task === 'answer' ? { hour: ASK.perHour, day: ASK.perDay, global: ASK.globalDay } : { hour: ASK.qPerHour, day: ASK.qPerHour * 3, global: ASK.qGlobalDay };
  const r = await env.DB.prepare('INSERT INTO ask_usage (ip_hash, day, task, created_at) SELECT ?1, ?2, ?3, ?4 WHERE ' +
    '(SELECT COUNT(*) FROM ask_usage WHERE day = ?2 AND task = ?3) < ?5 AND ' +
    '(SELECT COUNT(*) FROM ask_usage WHERE ip_hash = ?1 AND task = ?3) < ?6 AND ' +
    '(SELECT COUNT(*) FROM ask_usage WHERE ip_hash = ?1 AND task = ?3 AND created_at > ?7) < ?8')
    .bind(ip, day, task, t, L.global, L.day, t - 3600, L.hour).run();
  if (r && r.meta && r.meta.changes) { if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM ask_usage WHERE created_at < ?1').bind(t - 3 * 86400).run().catch(() => {}); return null; }
  const c = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM ask_usage WHERE day = ?2 AND task = ?3) AS g, (SELECT COUNT(*) FROM ask_usage WHERE ip_hash = ?1 AND task = ?3) AS d, ' +
    '(SELECT MIN(created_at) FROM (SELECT created_at FROM ask_usage WHERE ip_hash = ?1 AND task = ?3 AND created_at > ?4 ORDER BY created_at DESC LIMIT ?5)) AS oldest').bind(ip, day, task, t - 3600, L.hour).first();
  const why = c.g >= L.global ? 'global' : c.d >= L.day ? 'day' : 'hour';
  const tomorrow = Math.floor(Date.parse(day + 'T00:00:00Z') / 1000) + 86400;
  const retry = why === 'hour' ? Math.max(60, (c.oldest || t) + 3600 - t) : Math.max(60, tomorrow - t);
  return fail(429, MSG[why], { limit: why, byok: true }, { 'retry-after': String(retry) });
}

/* ---------- request checks ---------- */
const clean = (s, n) => typeof s === 'string' ? s.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n + 1) : null;
async function readBody(request) {
  if (!sameOrigin(request)) return { err: fail(403, 'cross-site request') };
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return { err: fail(415, 'expected application/json') };
  if (+(request.headers.get('content-length') || 0) > ASK.maxBody) return { err: fail(413, 'too large') };
  const txt = await request.text(); if (txt.length > ASK.maxBody) return { err: fail(413, 'too large') };
  if (KEYLIKE.test(txt)) return { err: fail(400, 'Isso parece uma chave de API. No modo grátis não é preciso chave; nada foi enviado ao modelo.') };
  let o; try { o = JSON.parse(txt); } catch { return { err: fail(400, 'bad JSON') }; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { err: fail(400, 'expected a JSON object') };
  const q = clean(o.q, ASK.maxQ); if (!q || q.length > ASK.maxQ) return { err: fail(400, 'A pergunta precisa ter de 1 a ' + ASK.maxQ + ' caracteres.') };
  return { o, q };
}

/* the excerpts, built exactly like the page builds them for a visitor's own model */
export async function buildPrompt(env, origin, o, q) {
  const mode = o.mode === 'aprofundada' ? 'aprofundada' : o.mode === 'direta' || o.mode == null ? 'direta' : null;
  if (!mode) return { error: 'mode must be direta or aprofundada' };
  const ids = o.ids; const max = ASK.maxIds[mode];
  if (!Array.isArray(ids) || !ids.length || ids.length > max) return { error: 'ids must list 1 to ' + max + ' passages' };
  const meta = await getMeta(env, origin);
  if (!ids.every(i => Number.isInteger(i) && i >= 0 && i < meta.N) || new Set(ids).size !== ids.length) return { error: 'unknown passage id' };
  const ep = o.ep == null || o.ep === '' ? '' : o.ep; if (ep && !VID.test(ep)) return { error: 'bad ep' };
  const epVi = ep ? meta.vids.indexOf(ep) : -1; if (ep && epVi < 0) return { error: 'unknown episode' };
  if (ep && !ids.every(i => meta.cv[i] === epVi)) return { error: 'a passage is not from this episode' };
  const alex = o.alex === true;
  const prev = Array.isArray(o.prev) ? o.prev.slice(-ASK.prevQ).map(x => clean(x, ASK.maxQ)).filter(x => x && x.length <= ASK.maxQ && !KEYLIKE.test(x)) : [];
  const cat = await getCat(env, origin); const byId = {}; for (const v of cat.videos || []) byId[v.id] = v;
  const blocks = new Map(await Promise.all([...new Set(ids.map(i => Math.floor(i / meta.B)))].map(async b => [b, await asset(env, origin, '/data/chunks/' + b + '.json')])));
  const srcs = [];
  for (const id of ids) {
    const r = blocks.get(Math.floor(id / meta.B))[id % meta.B]; const vid = meta.vids[r[0]];
    const segs = alex ? r[1].filter(s => s[2] === ALEX) : r[1]; if (!segs.length) return { error: 'a passage has no Alexandre speech' };
    let p = null; const text = segs.map(x => { const pre = (x[2] && x[2] !== p) ? '[' + x[2] + '] ' : ''; p = x[2]; return pre + x[1]; }).join(' ');
    const v = byId[vid] || {}; srcs.push({ vid, t: segs[0][0], title: v.title || vid, date: v.date, summary: v.summary || '', text: text.length > ASK.passageChars ? text.slice(0, ASK.passageChars) + ' …' : text });
  }
  const ctx = srcs.map((x, i) => '[#' + (i + 1) + '] "' + x.title + '" (' + x.date + ') at ' + hms(x.t) + ':\n' + x.text).join('\n\n');
  const vsum = mode === 'direta' ? '' : [...new Set(srcs.map(x => x.vid))].slice(0, 5).map(v => { const c = byId[v]; return c && c.summary ? '- "' + c.title + '": ' + String(c.summary).slice(0, 600) : ''; }).filter(Boolean).join('\n');
  const system = SYS + (ep ? EP_NOTE((byId[ep] || {}).title || ep) : '') + (alex ? ALEX_NOTE : '') + FREE_NOTE;
  const user = (prev.length ? 'EARLIER QUESTIONS IN THIS CONVERSATION (context only):\n' + prev.map(x => '- ' + x).join('\n') + '\n\n' : '') +
    'EXCERPTS:\n' + ctx + (vsum ? '\n\nVIDEO SUMMARIES (AI-generated, for orientation only):\n' + vsum : '') + '\n\nQUESTION: ' + q;
  return { system, user, srcs, mode };
}

/* text from one Workers AI result or streamed event: {response} (classic models) or OpenAI-style choices (newer ones); reasoning is skipped */
export function aiText(j) {
  if (!j || typeof j !== 'object') return '';
  if (typeof j.response === 'string') return j.response;
  const c = j.choices && j.choices[0]; if (!c) return '';
  const d = c.delta || c.message || {}; const t = d.content;
  return typeof t === 'string' ? t : Array.isArray(t) ? t.map(x => x && x.text || '').join('') : '';
}
const sseLine = o => 'data: ' + JSON.stringify(o) + '\n\n';
/* a promise that gives up after ms (the next model is tried) */
const within = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout after ' + ms + ' ms')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });

/* Workers AI stream (SSE: data: {...} / data: [DONE]) -> our SSE: data: {"t":…} … data: {"done":true,"model":…}. Waits for the first
   word before answering, so a model that fails up front can fall back to the next one. */
async function streamAnswer(env, input, ctx) {
  let last;
  for (const model of ASK_MODELS) {
    let out; const t0 = Date.now();
    try { out = await within(env.AI.run(model, opts(model, { ...input, stream: true })), ASK.firstWordMs); }
    catch (e) { last = e; console.warn('ask: ' + model + ' failed: ' + String(e && e.message || e).slice(0, 200)); continue; }
    const enc = new TextEncoder();
    if (!(out && typeof out.getReader === 'function')) { // a model without streaming: one event with the whole answer
      const t = aiText(out); if (!t) { last = new Error('empty'); continue; }
      return new Response(sseLine({ t }) + sseLine({ done: true, model }), { headers: sseHeaders(model) });
    }
    const rd = out.getReader(), dec = new TextDecoder(); let buf = '', first = [], got = false, ended = false;
    const pull = async () => { // reads until at least one text piece is ready (or the stream ends); returns the pieces
      const pieces = [];
      while (!pieces.length && !ended) {
        const { done, value } = await rd.read(); if (done) { ended = true; buf += '\n\n'; } else buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.search(/\r?\n\r?\n/)) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i).replace(/^\r?\n\r?\n/, '');
          const data = ev.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n'); if (!data || data === '[DONE]') continue;
          let j; try { j = JSON.parse(data); } catch { continue; } const t = aiText(j); if (t) pieces.push(t); }
      }
      return pieces;
    };
    try { first = await within(pull(), Math.max(1000, ASK.firstWordMs - (Date.now() - t0))); }
    catch (e) { last = e; console.warn('ask: ' + model + ' stream failed: ' + String(e && e.message || e).slice(0, 200)); try { rd.cancel(); } catch {} continue; }
    if (!first.length) { last = new Error('empty stream'); console.warn('ask: ' + model + ' empty stream'); continue; }
    got = true;
    const ts = new TransformStream(); const w = ts.writable.getWriter();
    const pump = (async () => {
      try { await w.write(enc.encode(sseLine({ t: first.join('') }))); while (!ended) { const p = await pull(); if (p.length) await w.write(enc.encode(sseLine({ t: p.join('') }))); }
        await w.write(enc.encode(sseLine({ done: true, model }))); }
      catch (e) { try { await w.write(enc.encode(sseLine({ error: 'O modelo parou no meio da resposta.' }))); } catch {} }
      finally { try { await w.close(); } catch {} }
    })();
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(pump);
    return new Response(ts.readable, { headers: sseHeaders(model) });
  }
  return fail(503, 'O modo grátis está indisponível agora. Tente de novo em instantes ou use a sua própria chave em “Minha chave”.', { byok: true, detail: String(last && last.message || last || '').slice(0, 120) });
}
const sseHeaders = model => ({ 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-ask-model': model });

async function queries(env, q) {
  const prompt = 'Generate 3 diverse search queries (short keyword-style phrases, Brazilian Portuguese, include likely names/terms and English jargon variants) to find passages in a Brazilian startup podcast transcript archive that answer this question. Return JSON {"queries":[...]}.\nQuestion: ' + q;
  let last;
  for (const model of ASK_MODELS) {
    try {
      const r = await within(env.AI.run(model, opts(model, { messages: [{ role: 'system', content: QSYS }, { role: 'user', content: prompt }], max_tokens: 200, temperature: 0.4 })), ASK.firstWordMs);
      const t = aiText(r); let j = null; try { j = JSON.parse(t); } catch { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a >= 0 && b > a) try { j = JSON.parse(t.slice(a, b + 1)); } catch {} }
      const qs = (j && Array.isArray(j.queries) ? j.queries : []).filter(x => typeof x === 'string' && x.trim()).map(x => clean(x, 120).slice(0, 120)).filter(x => !/https?:|www\./i.test(x)).slice(0, 3);
      return json({ queries: qs, model });
    } catch (e) { last = e; }
  }
  return fail(503, 'O modo grátis está indisponível agora.', { byok: true, detail: String(last && last.message || '').slice(0, 120) });
}

export async function askFree(request, env, ctx) {
  if (request.method !== 'POST') return fail(405, 'POST');
  if (!env.AI || !env.DB || !env.ASSETS) return fail(503, 'O modo grátis não está configurado aqui. Use a sua própria chave em “Minha chave”.', { byok: true });
  const { o, q, err } = await readBody(request); if (err) return err;
  const task = o.task == null ? 'answer' : o.task;
  if (task !== 'answer' && task !== 'queries') return fail(400, 'task must be answer or queries');
  const origin = new URL(request.url).origin;
  if (task === 'queries') { const lim = await take(env, request, 'queries'); if (lim) return lim; return queries(env, q); }
  const P = await buildPrompt(env, origin, o, q); if (P.error) return fail(400, P.error);
  const lim = await take(env, request, 'answer'); if (lim) return lim;
  return streamAnswer(env, { messages: [{ role: 'system', content: P.system }, { role: 'user', content: P.user }], max_tokens: ASK.maxTokens, temperature: 0.3 }, ctx);
}
