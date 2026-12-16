// The /pergunte/ model adapters (src/llm.js) without a network: every provider's request shape, where keys go (only to that
// provider, in a header, never to this site), how replies and errors are read, streaming (server-sent events) for every provider,
// Gemini's thinking settings and their 400 fallback, model fallback before the first word, and the share link helpers (src/answer.js).
// No key is real and nothing leaves this machine. Run: node test/providers.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const SRC = path.resolve(import.meta.dirname, '..', 'src'); const out = [];
const ok = (n, c, d = '') => out.push((c ? 'PASS ' : 'FAIL ') + n + (d ? ' — ' + d : ''));
const ORIGIN = 'https://ondefalou.com.br';
function ctx(fetchImpl) {
  const store = new Map(); const c = { console, URL, JSON, Promise, Object, Array, String, Number, Error, Map, Set, RegExp, setTimeout, clearTimeout, AbortController, TextEncoder, TextDecoder, Blob, Response, ReadableStream, CompressionStream, DecompressionStream, btoa, atob, Uint8Array,
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }, location: { origin: ORIGIN, href: ORIGIN + '/pergunte/' }, calls: [], store };
  c.fetch = async (u, o = {}) => { c.calls.push({ url: String(u), ...o }); return fetchImpl(String(u), o); };
  c.GC = { esc: s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])), hms: s => { s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); } };
  c.globalThis = c; vm.createContext(c);
  vm.runInContext(fs.readFileSync(SRC + '/llm.js', 'utf8'), c); vm.runInContext(fs.readFileSync(SRC + '/answer.js', 'utf8'), c);
  return c;
}
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => typeof body === 'string' ? body : JSON.stringify(body) });
const KEYS = { gemini: 'AIzaTEST' + 'g'.repeat(30), openai: 'sk-proj-' + 'o'.repeat(30), anthropic: 'sk-ant-api03-' + 'a'.repeat(30), xai: 'xai-' + 'x'.repeat(30), openrouter: 'sk-or-v1-' + 'r'.repeat(30), custom: 'local-' + 'c'.repeat(10) };
const REPLY = { gemini: { candidates: [{ content: { parts: [{ text: 'olá [#1]' }] } }] }, anthropic: { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'olá [#1]' }] } };
const replyFor = u => /googleapis/.test(u) ? REPLY.gemini : /anthropic/.test(u) ? REPLY.anthropic : { choices: [{ message: { content: 'olá [#1]' } }] };

/* ---------- 1. storage: one key per provider, Gemini shares /busca/'s key ---------- */
let c = ctx(async u => res(200, replyFor(u))); const L = c.GC.LLM;
ok('six providers, Gemini first and the default', JSON.stringify(L.ORDER) === JSON.stringify(['gemini', 'openai', 'anthropic', 'xai', 'openrouter', 'custom']) && L.provider() === 'gemini');
for (const p of L.ORDER) L.setKey(p, KEYS[p]);
ok('the Gemini key is the one /busca/ uses (gc_gemini_key)', c.store.get('gc_gemini_key') === KEYS.gemini);
ok('each provider keeps its own key', L.ORDER.every(p => L.getKey(p) === KEYS[p]) && c.store.get('gc_key_anthropic') === KEYS.anthropic);
L.setProvider('anthropic'); ok('the chosen provider is remembered', L.provider() === 'anthropic' && c.store.get('gc_llm_provider') === 'anthropic');
L.setProvider('gemini'); ok('choosing Gemini again clears the setting', !c.store.has('gc_llm_provider') && L.provider() === 'gemini');
c.store.set('gc_model', 'gemini-3.6-flash'); ok('an older saved Gemini model is still honoured', L.getModel('gemini') === 'gemini-3.6-flash');
L.setModel('openai', 'gpt-6.2-sol'); ok('a model per provider', L.getModel('openai') === 'gpt-6.2-sol' && L.getModel('xai') === 'grok-4.3');
ok('every curated model has a friendly name for the Ajustes list', L.ORDER.every(p => L.PROVIDERS[p].models.every(m => L.MODEL_NAMES[m])));

/* ---------- 2. request shapes ---------- */
const req = { system: 'SYS', messages: [{ role: 'user', text: 'q1' }, { role: 'assistant', text: 'a1' }, { role: 'user', text: 'q2' }] };
const host = { gemini: 'generativelanguage.googleapis.com', openai: 'api.openai.com', anthropic: 'api.anthropic.com', xai: 'api.x.ai', openrouter: 'openrouter.ai' };
for (const p of ['gemini', 'openai', 'anthropic', 'xai', 'openrouter']) {
  const s = L.settings(p), r = L.build(s, req), u = new URL(r.url);
  ok(p + ': https to ' + host[p] + ', key only in a header', u.protocol === 'https:' && u.hostname === host[p] && !r.url.includes(KEYS[p]) && !JSON.stringify(r.body).includes(KEYS[p]) && Object.values(r.headers).some(v => String(v).includes(KEYS[p])));
}
let r = L.build(L.settings('gemini'), { ...req, json: true });
ok('gemini: system instruction, model/user roles, JSON mode for the query step', r.body.systemInstruction.parts[0].text === 'SYS' && r.body.contents.map(x => x.role).join() === 'user,model,user' && r.body.generationConfig.responseMimeType === 'application/json' && r.headers['x-goog-api-key'] === KEYS.gemini);
r = L.build(L.settings('openai'), req);
ok('openai: Bearer key, system message first, no temperature (newer models refuse it)', r.headers.Authorization === 'Bearer ' + KEYS.openai && r.body.messages[0].role === 'system' && r.body.messages.map(m => m.role).join() === 'system,user,assistant,user' && !('temperature' in r.body) && r.body.model === 'gpt-6.2-sol');
r = L.build(L.settings('anthropic'), req);
ok('anthropic: x-api-key, version and direct-browser headers, top-level system, max_tokens, no temperature', r.headers['x-api-key'] === KEYS.anthropic && r.headers['anthropic-version'] === '2023-06-01' && r.headers['anthropic-dangerous-direct-browser-access'] === 'true' && r.body.system === 'SYS' && r.body.max_tokens > 0 && !('temperature' in r.body) && r.body.messages.map(m => m.role).join() === 'user,assistant,user' && r.body.model === 'claude-haiku-5-5');
r = L.build({ ...L.settings('anthropic'), model: 'claude-sonnet-5-5' }, req);
ok('anthropic: Sonnet 5.5 asks for the server-side fallback on a refusal', r.body.fallbacks === 'default' && r.headers['anthropic-beta'] === 'server-side-fallback-2026-07-01');
r = L.build(L.settings('openrouter'), req); ok('openrouter: OpenAI-style request with the site title', r.url === 'https://openrouter.ai/api/v1/chat/completions' && r.headers['X-Title'] === 'Arquivo GigaCast');
r = L.build(L.settings('xai'), req); ok('xai: OpenAI-style request', r.url === 'https://api.x.ai/v1/chat/completions');

/* ---------- 3. a custom endpoint: https or localhost, never this site ---------- */
ok('custom: https is fine', L.checkBase('https://llm.example.com/v1', ORIGIN) === '');
ok('custom: http on localhost is fine (LM Studio, Ollama)', L.checkBase('http://localhost:1234/v1', ORIGIN) === '' && L.checkBase('http://127.0.0.1:11434/v1', ORIGIN) === '');
ok('custom: plain http elsewhere is refused', L.checkBase('http://llm.example.com/v1', ORIGIN) !== '');
ok('custom: this site is refused, so a key can never reach our server', L.checkBase(ORIGIN + '/api/v1', ORIGIN) !== '' && L.checkBase('https://ondefalou.com.br', ORIGIN) !== '');
ok('custom: user:password in the address is refused', L.checkBase('https://u:p@llm.example.com/v1', ORIGIN) !== '');
ok('custom: not an address', L.checkBase('javascript:alert(1)', ORIGIN) !== '' && L.checkBase('', ORIGIN) !== '');
L.setBase('https://llm.example.com/v1/'); L.setModel('custom', 'qwen');
r = L.build(L.settings('custom'), req); ok('custom: /chat/completions on the saved base', r.url === 'https://llm.example.com/v1/chat/completions' && r.body.model === 'qwen');
L.setKey('custom', ''); r = L.build(L.settings('custom'), req); ok('custom: the key is optional', !('Authorization' in r.headers));
L.setBase(ORIGIN + '/v1');
let e = await L.call(L.settings('custom'), req).catch(x => x); ok('custom pointed at this site: refused before any request', e instanceof Error && e.setup && c.calls.length === 0);

/* ---------- 4. replies and errors ---------- */
for (const p of ['gemini', 'openai', 'anthropic', 'xai', 'openrouter']) { const t = await L.call(L.settings(p), req); ok(p + ': reads the answer text', t === 'olá [#1]'); }
ok('no call ever went to this site', c.calls.every(x => !x.url.startsWith(ORIGIN) && !x.url.startsWith('/')));
ok('each key went only to its own provider', c.calls.every(x => { const h = new URL(x.url).hostname, hs = JSON.stringify(x.headers); return L.ORDER.filter(p => KEYS[p] && hs.includes(KEYS[p])).every(p => host[p] === h); }));
ok('anthropic: a refusal is reported, not shown as an answer', (() => { try { L.parse('anthropic', { stop_reason: 'refusal', content: [] }); return false; } catch (x) { return /recusou/.test(x.message); } })());
ok('gemini: a blocked prompt is reported', (() => { try { L.parse('gemini', { promptFeedback: { blockReason: 'SAFETY' } }); return false; } catch (x) { return /SAFETY/.test(x.message); } })());
c = ctx(async () => res(401, { error: { message: 'invalid x-api-key' } })); c.GC.LLM.setKey('anthropic', KEYS.anthropic);
e = await c.GC.LLM.call(c.GC.LLM.settings('anthropic'), req).catch(x => x);
ok('a bad key (401) says so and points to Ajustes', e.status === 401 && e.setup && /Claude 401: invalid x-api-key/.test(e.message) && /Ajustes/.test(e.message) && !e.message.includes(KEYS.anthropic));
c = ctx(async () => { throw new TypeError('Failed to fetch'); }); c.GC.LLM.setKey('openai', KEYS.openai);
e = await c.GC.LLM.call(c.GC.LLM.settings('openai'), req).catch(x => x); ok('a network failure is reported in Portuguese', /Não consegui falar com OpenAI/.test(e.message));
c = ctx(async () => res(200, {})); e = await c.GC.LLM.call(c.GC.LLM.settings('xai'), req).catch(x => x); ok('no key saved: asks for one, sends nothing', e.setup && c.calls.length === 0);
let n = 0; c = ctx(async u => (++n < 3 ? res(429, { error: { message: 'quota' } }) : res(200, REPLY.gemini))); c.GC.LLM.setKey('gemini', KEYS.gemini);
let g = await c.GC.LLM.generate(c.GC.LLM.settings('gemini'), req);
ok('gemini: out of quota on one model, tries the next', g.text === 'olá [#1]' && g.model !== c.calls[0].url.match(/models\/([^:]+)/)[1] && c.calls.length === 3);
c = ctx(async () => res(429, {})); c.GC.LLM.setKey('openai', KEYS.openai); e = await c.GC.LLM.generate(c.GC.LLM.settings('openai'), req).catch(x => x);
ok('other providers: no silent switch to another model', e.status === 429 && c.calls.length === 1);
ok('loose JSON: reads {"queries":[...]} wrapped in prose or a code fence', JSON.stringify(L.looseJSON('Claro!\n```json\n{"queries":["a","b"]}\n```')) === '{"queries":["a","b"]}' && L.looseJSON('nada') === null);

/* ---------- 5. answer text: renumbered chips ---------- */
const A = ctx(async () => res(200, {})).GC.Answer;
const R = A.renumber('Primeiro [#3]. Depois [#1][#3] e [#7, #1]. Fora [#99] [#0].', 8);
ok('citations renumber 1, 2, 3 in order of first use; unknown numbers dropped', R.text === 'Primeiro [1]. Depois [2][1] e [3][2]. Fora  .' && JSON.stringify(R.order) === '[2,0,6]', R.text);
const clips = [{ n: 1, video_id: 'AAAAAAAAAAA', start_s: 65, title: 'Ep "um"' }, { n: 2, video_id: 'BBBBBBBBBBB', start_s: 7, title: 'Dois' }];
const html = A.md('**Sim** [1], e *talvez* [2] [5].\n- item <b>x</b> [1]\n1. passo', clips, 't1c');
ok('answer markdown: bold, italics, lists, escaped HTML', /<b>Sim<\/b>/.test(html) && /<i>talvez<\/i>/.test(html) && /<ul><li>item &lt;b&gt;x&lt;\/b&gt;/.test(html) && /<ol><li>passo<\/li><\/ol>/.test(html));
ok('chips: small numbered links to the card, title in the label', /<a class="cn" href="#t1c-1" data-n="1" aria-label="Trecho 1: Ep &quot;um&quot;, 1:05"[^>]*>1<\/a>/.test(html) && /href="#t1c-2"[^>]*>2<\/a>/.test(html) && !/>5</.test(html));

/* ---------- 6. share links ---------- */
const snap = { question: 'Pergunta?', answer_markdown: 'Resposta [1]', cited_clips: [{ n: 1, video_id: 'AAAAAAAAAAA', start_s: 10, title: 'T', speaker: 'Alexandre Dubugras', chapter: '', date: '2025-01-02', quote: 'q' }], only_alex: false, model: 'gemini-3.5-flash' };
c = ctx(async u => u === '/api/share' ? res(201, { id: 'Ab3dE5gH9k', url: '/pergunte/s/Ab3dE5gH9k' }) : res(404, {}));
ok('share: /api/share gives a short link', await c.GC.Answer.link(snap) === ORIGIN + '/pergunte/s/Ab3dE5gH9k' && c.calls[0].method === 'POST' && JSON.parse(c.calls[0].body).question === 'Pergunta?');
c = ctx(async () => res(201, { url: 'https://evil.example/x' })); let l = await c.GC.Answer.link(snap);
ok('share: a strange answer from the server is not trusted; falls back to a self-contained link', l.startsWith(ORIGIN + '/pergunte/s/#'));
for (const [why, f] of [['no backend (503)', async () => res(503, {})], ['no function yet (404)', async () => res(404, 'Not found')], ['offline', async () => { throw new TypeError('offline'); }]]) {
  c = ctx(f); l = await c.GC.Answer.link(snap); const back = await c.GC.Answer.unpack(new URL(l).hash);
  ok('share fallback, ' + why + ': a #z= link that carries the answer', /\/pergunte\/s\/#z=[A-Za-z0-9_-]+$/.test(l) && back.question === snap.question && back.cited_clips[0].video_id === 'AAAAAAAAAAA');
}
c = ctx(async (u, o) => new Promise((_, rej) => o.signal && o.signal.addEventListener('abort', () => rej(new Error('aborted'))))); c.GC.Answer.TIMEOUT = 50; l = await c.GC.Answer.link(snap); ok('share fallback when the server hangs (timeout)', l.includes('#z='));
c = ctx(async () => res(429, { error: 'too many' })); e = await c.GC.Answer.link(snap).catch(x => x); ok('share: 429 says to try later, no fallback link', e.user && /Muitos compartilhamentos/.test(e.message));
c = ctx(async () => res(201, {})); e = await c.GC.Answer.link({ ...snap, answer_markdown: 'chave ' + KEYS.gemini }).catch(x => x);
ok('share: an answer holding something key-like is never sent', e.user && /chave de API/.test(e.message) && c.calls.length === 0);
const A2 = ctx(async () => res(200, {})).GC.Answer;
ok('#z= link: tampered or broken data is rejected', await A2.unpack('#z=!!!') === null && await A2.unpack('#z=AAAA') === null && await A2.unpack('#x=abc') === null);
const evil = await A2.pack({ ...snap, cited_clips: [{ n: 1, video_id: 'javascript:x', start_s: 1 }, { n: 2, video_id: 'BBBBBBBBBBB', start_s: 3, title: 7, extra: 'x' }], model: 'm"><script>', api_key: KEYS.openai });
const ev = await A2.unpack('#' + evil);
ok('#z= link: unpacked through the same whitelist', ev.cited_clips.length === 1 && ev.cited_clips[0].title === '' && !('extra' in ev.cited_clips[0]) && ev.model === 'mscript' && !('api_key' in ev));

/* ---------- 7. streaming: each provider's server-sent events, read as they arrive ---------- */
const enc = new TextEncoder();
/* a streamed reply from raw SSE text, cut into pieces at awkward places (mid-line, mid-\r\n) to check the parser */
const sseRes = (raw, cut = 7, ct = 'text/event-stream') => new Response(new ReadableStream({ start(c) { for (let i = 0; i < raw.length; i += cut) c.enqueue(enc.encode(raw.slice(i, i + cut))); c.close(); } }), { status: 200, headers: { 'content-type': ct } });
const SSE = {
  gemini: ['{"candidates":[{"content":{"parts":[{"text":"Olá, "}],"role":"model"}}]}', '{"candidates":[{"content":{"parts":[{"text":"pensando","thought":true}],"role":"model"}}]}', '{"candidates":[{"content":{"parts":[{"text":"mundo [#1]"}],"role":"model"},"finishReason":"STOP"}]}'].map(d => 'data: ' + d + '\r\n\r\n').join(''),
  openai: ': OPENROUTER PROCESSING\n\n' + ['{"choices":[{"delta":{"role":"assistant","content":""}}]}', '{"choices":[{"delta":{"content":"Olá, "}}]}', '{"choices":[{"delta":{"content":"mundo [#1]"},"finish_reason":"stop"}]}', '{"choices":[],"usage":{"total_tokens":9}}'].map(d => 'data: ' + d + '\n\n').join('') + 'data: [DONE]\n\n',
  anthropic: ['message_start|{"type":"message_start","message":{"id":"m","content":[]}}', 'content_block_start|{"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}', 'ping|{"type":"ping"}', 'content_block_delta|{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Olá, "}}', 'content_block_delta|{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"mundo [#1]"}}', 'message_delta|{"type":"message_delta","delta":{"stop_reason":"end_turn"}}', 'message_stop|{"type":"message_stop"}'].map(x => { const [e, d] = x.split('|'); return 'event: ' + e + '\ndata: ' + d + '\n\n'; }).join('')
};
for (const p of ['gemini', 'openai', 'anthropic', 'xai', 'openrouter', 'custom']) {
  const raw = p === 'gemini' ? SSE.gemini : p === 'anthropic' ? SSE.anthropic : SSE.openai;
  c = ctx(async () => sseRes(raw)); const LL = c.GC.LLM; LL.setKey(p, KEYS[p]); if (p === 'custom') { LL.setBase('https://llm.example.com/v1'); LL.setModel('custom', 'm'); }
  const deltas = []; const r = await LL.generate(LL.settings(p), req, { onDelta: (d, full) => deltas.push([d, full]) });
  const body = JSON.parse(c.calls[0].body), url = c.calls[0].url;
  const asked = p === 'gemini' ? /:streamGenerateContent\?alt=sse$/.test(url) : body.stream === true;
  ok(p + ': streams (' + (p === 'gemini' ? 'streamGenerateContent?alt=sse' : 'stream:true') + '), text arrives in pieces, thoughts and pings skipped', asked && r.text === 'Olá, mundo [#1]' && deltas.length === 2 && deltas[0][1] === 'Olá, ' && deltas[1][1] === 'Olá, mundo [#1]', JSON.stringify(deltas));
}
c = ctx(async () => res(200, { choices: [{ message: { content: 'sem stream [#1]' } }] })); c.GC.LLM.setBase('http://localhost:1234/v1'); c.GC.LLM.setModel('custom', 'qwen');
{ const d = []; const r = await c.GC.LLM.generate(c.GC.LLM.settings('custom'), req, { onDelta: (x, f) => d.push(f) }); ok('custom endpoint that ignores stream:true and answers JSON: still read, as one piece', r.text === 'sem stream [#1]' && d.length === 1); }
c = ctx(async () => new Response(JSON.stringify(REPLY.gemini), { status: 200, headers: { 'content-type': 'application/json' } })); c.GC.LLM.setKey('gemini', KEYS.gemini);
{ const r = await c.GC.LLM.generate(c.GC.LLM.settings('gemini'), req, { onDelta: () => {} }); ok('a JSON answer to a streaming request (real Response) is read too', r.text === 'olá [#1]'); }
c = ctx(async () => sseRes('data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"meio"}}\n\nevent: error\ndata: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}\n\n')); c.GC.LLM.setKey('anthropic', KEYS.anthropic);
{ const d = []; const e2 = await c.GC.LLM.generate(c.GC.LLM.settings('anthropic'), req, { onDelta: (x, f) => d.push(f) }).catch(x => x); ok('an error inside the stream is reported (after the text so far)', e2 instanceof Error && /Overloaded/.test(e2.message) && d[0] === 'meio'); }
c = ctx(async () => sseRes('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: {"error":{"message":"upstream failed"},"choices":[{"finish_reason":"error"}]}\n\n')); c.GC.LLM.setKey('openrouter', KEYS.openrouter);
{ const e2 = await c.GC.LLM.generate(c.GC.LLM.settings('openrouter'), req, { onDelta: () => {} }).catch(x => x); ok('openrouter: an error chunk mid-stream is reported', e2 instanceof Error && /upstream failed/.test(e2.message)); }
c = ctx(async () => sseRes('data: {"promptFeedback":{"blockReason":"SAFETY"}}\r\n\r\n')); c.GC.LLM.setKey('gemini', KEYS.gemini);
{ const e2 = await c.GC.LLM.generate(c.GC.LLM.settings('gemini'), req, { onDelta: () => {} }).catch(x => x); ok('gemini: a blocked prompt in a stream is reported', /SAFETY/.test(e2.message)); }
c = ctx(async () => sseRes('data: [DONE]\n\n')); c.GC.LLM.setKey('openai', KEYS.openai);
{ const e2 = await c.GC.LLM.generate(c.GC.LLM.settings('openai'), req, { onDelta: () => {} }).catch(x => x); ok('an empty stream is an error, not a blank answer', /vazia/.test(e2.message)); }
{ const got = []; const P = L.sse(d => got.push(d)); P.push('data: a\r'); P.push('\n\r\ndata: b\ndata: c\n'); P.push('\n: comentário\n\ndata: [DONE]\n\ndata: tail'); P.end();
  ok('SSE parser: \\r\\n split across pieces, multi-line data, comments, [DONE], and an unterminated last event', JSON.stringify(got) === '["a","b\\nc","tail"]', JSON.stringify(got)); }

/* ---------- 8. Gemini: as little thinking as each model allows, and a 400 to it falls back ---------- */
ok('thinking ladder: 2.5 Flash budget 0; 3.x Flash minimal → low → none; 3.8 Flash and Gemini 4 low → none; Pro untouched',
  JSON.stringify(L.thinkLadder('gemini-2.5-flash')) === '[{"thinkingBudget":0},null]' && JSON.stringify(L.thinkLadder('gemini-3.5-flash')) === '[{"thinkingLevel":"minimal"},{"thinkingLevel":"low"},null]' &&
  JSON.stringify(L.thinkLadder('gemini-3.1-flash-lite')) === '[{"thinkingLevel":"minimal"},{"thinkingLevel":"low"},null]' && JSON.stringify(L.thinkLadder('gemini-3.8-flash')) === '[{"thinkingLevel":"low"},null]' &&
  JSON.stringify(L.thinkLadder('gemini-4-hydrogen')) === '[{"thinkingLevel":"low"},null]' && JSON.stringify(L.thinkLadder('gemini-3-pro-preview')) === '[null]');
r = L.build(L.settings('gemini'), { ...req, thinking: { thinkingLevel: 'minimal' } }); ok('gemini 3.x: thinkingConfig goes in generationConfig, and no temperature', r.body.generationConfig.thinkingConfig.thinkingLevel === 'minimal' && !('temperature' in r.body.generationConfig));
r = L.build({ ...L.settings('gemini'), model: 'gemini-2.5-flash' }, req); ok('gemini 2.x keeps temperature 0.3', r.body.generationConfig.temperature === 0.3);
c = ctx(async () => res(200, REPLY.gemini)); c.GC.LLM.setKey('gemini', KEYS.gemini);
await c.GC.LLM.generate(c.GC.LLM.settings('gemini'), req); ok('a normal (deep) call sends no thinkingConfig', !JSON.parse(c.calls[0].body).generationConfig.thinkingConfig);
{ const seen = []; c = ctx(async (u, o) => { const tc = JSON.parse(o.body).generationConfig.thinkingConfig; seen.push(tc ? JSON.stringify(tc) : 'none'); return tc ? res(400, { error: { code: 400, message: 'Thinking level is not supported for this model.', status: 'INVALID_ARGUMENT' } }) : res(200, REPLY.gemini); });
  c.GC.LLM.setKey('gemini', KEYS.gemini); const g2 = await c.GC.LLM.generate(c.GC.LLM.settings('gemini'), { ...req, fast: true });
  ok('a model that answers 400 to the thinking setting: minimal, then low, then without thinkingConfig, and it answers', g2.text === 'olá [#1]' && seen.join(' > ') === '{"thinkingLevel":"minimal"} > {"thinkingLevel":"low"} > none', seen.join(' > '));
  seen.length = 0; await c.GC.LLM.generate(c.GC.LLM.settings('gemini'), { ...req, fast: true }); ok('what worked is remembered (no second round of 400s)', seen.join() === 'none' && /gemini-3\.5-flash/.test(c.store.get('gc_think_ok')), seen.join()); }
{ c = ctx(async (u, o) => res(400, { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } })); c.GC.LLM.setKey('gemini', KEYS.gemini);
  const e2 = await c.GC.LLM.generate(c.GC.LLM.settings('gemini'), { ...req, fast: true }).catch(x => x); ok('a 400 about the key is not retried as a thinking problem', e2.status === 400 && c.calls.length === 1 && !c.store.has('gc_think_ok')); }
{ c = ctx(async (u, o) => JSON.parse(o.body).generationConfig.thinkingConfig ? res(400, { error: { message: 'Unsupported thinking config' } }) : sseRes(SSE.gemini)); c.GC.LLM.setKey('gemini', KEYS.gemini);
  const g2 = await c.GC.LLM.generate(c.GC.LLM.settings('gemini'), { ...req, fast: true }, { onDelta: () => {} }); ok('streaming + thinking fallback together', g2.text === 'Olá, mundo [#1]' && c.calls.length >= 2); }

/* ---------- 9. Gemini model fallback with streaming: only before the first word ---------- */
{ c = ctx(async u => /3\.5-flash:/.test(u) ? res(429, { error: { message: 'quota' } }) : /3\.8-flash:/.test(u) ? res(503, { error: { message: 'high demand' } }) : sseRes(SSE.gemini)); c.GC.LLM.setKey('gemini', KEYS.gemini);
  const d = []; const g2 = await c.GC.LLM.generate(c.GC.LLM.settings('gemini'), req, { onDelta: (x, f, m) => d.push(m) });
  ok('429 and 503 before the first word: the next model streams the answer', g2.text === 'Olá, mundo [#1]' && g2.model === 'gemini-3.7-flash' && d.every(m => m === 'gemini-3.7-flash') && c.calls.length === 3, g2.model); }
{ let n2 = 0; c = ctx(async () => { n2++; return new Response(new ReadableStream({ start(cc) { cc.enqueue(enc.encode('data: {"candidates":[{"content":{"parts":[{"text":"meio"}]}}]}\r\n\r\n')); cc.error(new TypeError('network lost')); } }), { status: 200, headers: { 'content-type': 'text/event-stream' } }); });
  c.GC.LLM.setKey('gemini', KEYS.gemini); const e2 = await c.GC.LLM.generate(c.GC.LLM.settings('gemini'), req, { onDelta: () => {} }).catch(x => x);
  ok('a stream cut after the first word is an error, not a silent switch to another model', e2 instanceof Error && n2 === 1); }

console.log(out.join('\n')); const fails = out.filter(x => x.startsWith('FAIL')).length;
console.log('\n' + (out.length - fails) + '/' + out.length + ' PASS'); process.exit(fails ? 1 : 0);
