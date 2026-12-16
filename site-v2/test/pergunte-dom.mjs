// /pergunte/ and shared answers without a browser: the built pages run in a small DOM (test/lib/minidom.mjs) against the built
// public/data, with every model provider and /api/share mocked. Checks the calm layout, Ajustes, keys staying in this browser,
// "Conversar com" (all episodes, or one from ?ep= with its own prompts and retrieval), Modo Direta/Aprofundada, the streamed answer, the answer cache (this browser and /api/qa-cache), numbered citation chips, "Trechos citados" cards that play in the shared player, "Detalhes da busca", "Compartilhar"
// (and that a share never carries a key), and the shared-answer page. No real key, no network. Run after build: node test/pergunte-dom.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
import { makeDocument, mkEvent } from './lib/minidom.mjs';
import { injectShare } from '../backend/share.mjs';
const ROOT = path.resolve(import.meta.dirname, '..'), PUB = ROOT + '/public', ORIGIN = 'https://ondefalou.com.br';
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await new Promise(r => setTimeout(r, 25)); } return false; };
const KEY = { gemini: 'AIzaTEST' + 'k'.repeat(31), anthropic: 'sk-ant-api03-' + 'q'.repeat(40), openai: 'sk-proj-' + 'p'.repeat(40) };
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => typeof body === 'string' ? JSON.parse(body) : body, text: async () => typeof body === 'string' ? body : JSON.stringify(body) });

/* the model's two replies: search queries, then an answer that cites excerpts 3 and 1 (and a number that doesn't exist) */
let ANSWER = 'Ele diz que **sim** [#3], e que vale testar cedo [#1][#3]. Um número fora da lista [#99].\n- primeiro ponto [#1]';
function llmReply(url, body) {
  const sys = body.systemInstruction ? body.systemInstruction.parts[0].text : body.system || (body.messages && body.messages[0].role === 'system' ? body.messages[0].content : '');
  const text = /search queries/.test(sys) ? '{"queries":["investimento cedo","levantar rodada","seed"]}' : ANSWER;
  if (/googleapis/.test(url)) return { candidates: [{ content: { parts: [{ text }] } }] };
  if (/anthropic/.test(url)) return { stop_reason: 'end_turn', content: [{ type: 'text', text }] };
  return { choices: [{ message: { content: text } }] };
}
/* a Gemini answer streamed as server-sent events, in `parts` pieces `gap` ms apart (a real Response with a ReadableStream body) */
function sseReply(j, { parts = 3, gap = 150 }) {
  const text = j.candidates[0].content.parts[0].text, n = Math.ceil(text.length / parts), enc = new TextEncoder();
  const body = new ReadableStream({ async start(c) { for (let i = 0; i < text.length; i += n) { c.enqueue(enc.encode('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: text.slice(i, i + n) }], role: 'model' } }] }) + '\r\n\r\n')); await new Promise(r => setTimeout(r, gap)); } c.close(); } });
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
function page(file, { search = '', pathname = '/pergunte/', hash = '', store = {}, html, apiShare = {}, semFromKw = false, sse = null, qa = null, ask = null } = {}) {
  const document = makeDocument(html || fs.readFileSync(PUB + file, 'utf8'));
  const ls = new Map(Object.entries(store)); const calls = []; const clip = [];
  const ctx = { console, URL, URLSearchParams, performance, setTimeout, clearTimeout, Promise, Set, Map, Math, JSON, Number, String, Object, Array, Error, Date, RegExp, Proxy,
    AbortController, TextEncoder, TextDecoder, Blob, Response, ReadableStream, CompressionStream, DecompressionStream, btoa, atob, Uint8Array, Float32Array, Int8Array, DataView, ArrayBuffer,
    document, localStorage: { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) },
    location: { origin: ORIGIN, search, pathname, hash, get href() { return ORIGIN + pathname + search + hash; } }, history: { replaceState() {} },
    navigator: { clipboard: { writeText: async t => { if (ctx._noclip) throw new Error('denied'); clip.push(t); } } }, matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, calls, clip, ls, share: { status: 201, bodies: [] }, apiShare, semFromKw, sse, qa, ask };
  ctx.fetch = async (u, o = {}) => {
    u = String(u); calls.push({ url: u, method: o.method || 'GET', headers: o.headers || {}, body: o.body || '' });
    if (u === '/api/share') { ctx.share.bodies.push(o.body); const s = ctx.share.status; if (s === 'offline') throw new TypeError('offline'); return s === 201 ? res(201, { id: 'Ab3dE5gH9k', url: '/pergunte/s/Ab3dE5gH9k' }) : res(s, { error: 'x' }); }
    if (u.startsWith('/api/share/')) { const j = ctx.apiShare[u.slice(11)]; return j ? res(200, j) : res(404, { error: 'not found' }); }
    if (u.startsWith('/api/qa-cache') && ctx.qa) { if ((o.method || 'GET') === 'POST') { ctx.qa.posts.push(o.body); return res(201, { ok: true }); } ctx.qa.gets.push(u); return ctx.qa.hit ? res(200, { hit: true, mode: 'direta', created_at: '2026-12-10T12:00:00.000Z', snap: ctx.qa.hit }) : res(200, { hit: false }); }
    if (u === '/api/ask' && ctx.ask) { ctx.ask.bodies.push(o.body); const b = JSON.parse(o.body); if (ctx.ask.status) return res(ctx.ask.status, { error: 'Você já fez muitas perguntas no modo grátis nesta hora. Tente de novo daqui a pouco, ou use a sua própria chave do Gemini (é grátis) em “Minha chave” para continuar agora.', limit: 'hour', byok: true });
      if (b.task === 'queries') return res(200, { queries: ['investimento cedo', 'levantar rodada', 'seed'], model: '@cf/google/gemma-4-26b-a4b-it' });
      const parts = ctx.ask.parts || 2, gap = ctx.ask.gap || 20, text = ANSWER, k = Math.ceil(text.length / parts), enc = new TextEncoder();
      const body = new ReadableStream({ async start(c) { for (let i = 0; i < text.length; i += k) { c.enqueue(enc.encode('data: ' + JSON.stringify({ t: text.slice(i, i + k) }) + '\n\n')); await new Promise(r => setTimeout(r, gap)); } c.enqueue(enc.encode('data: {"done":true,"model":"@cf/google/gemma-4-26b-a4b-it"}\n\n')); c.close(); } });
      return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-ask-model': '@cf/google/gemma-4-26b-a4b-it' } }); }
    if (u.startsWith('/api/')) return res(404, 'Not found');
    if (/^https:\/\//.test(u)) { if (/embedContent/.test(u)) return res(503, {}); if (ctx.llmStatus) return res(ctx.llmStatus, { error: { message: 'invalid key' } });
      if (ctx.sse && /streamGenerateContent\?alt=sse/.test(u)) return sseReply(llmReply(u, JSON.parse(o.body)), ctx.sse);
      return res(200, llmReply(u, JSON.parse(o.body))); }
    const f = path.join(PUB, decodeURIComponent(u.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return res(404, 'Not found');
    const b = fs.readFileSync(f); return { ok: true, status: 200, json: async () => JSON.parse(b), text: async () => b.toString(), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) };
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
  for (const s of document.querySelectorAll('script[src]')) { const src = s.getAttribute('src').split('?')[0];
    vm.runInContext(fs.readFileSync(PUB + src, 'utf8'), ctx, { filename: src });
    /* semantic search: none by default (keyword only), or `semFromKw` returns the keyword hits, so both searches agree (a strong search) */
    if (src === '/assets/api.js') { ctx.GC.semLocal = ctx.semFromKw ? async (q, o) => (await ctx.GC.kwSearch(q, { limit: 40, only: o.only })).hits.slice(0, 40).map(h => ({ id: h.id, score: h.score })) : async () => []; } }
  return { document, ctx, $: id => document.getElementById(id), calls, clip, ls };
}
const submit = p => p.$('askf').dispatchEvent(mkEvent('submit', { target: p.$('askf') }));
const turnDone = (p, k) => wait(() => { const t = p.$('t' + k); return t && (t.querySelector('.answer') || t.querySelector('.tstat.err')); });
const providerCalls = p => p.calls.filter(c => /^https:/.test(c.url));

/* ---------- 1. the page as built ---------- */
{ const p = page('/pergunte/index.html'), d = p.document;
  ok(!d.querySelector('.keypanel') && !d.querySelector('.msg') && !d.querySelector('.askbar'), 'no key wall or old chat bubbles left');
  ok(d.querySelector('main .ask .askm > header.ask-h > h1').textContent === 'Pergunte ao arquivo', 'calm header: "Pergunte ao arquivo"');
  const aq = p.$('aq'); ok(aq && aq.localName === 'textarea' && aq.getAttribute('maxlength') === '500' && d.querySelector('label[for="aq"]'), 'one question box, labelled, 500 characters max');
  ok(p.$('ask').type === 'submit' && p.$('ask').textContent === 'Perguntar', '"Perguntar" submits');
  ok(p.$('setd').localName === 'details' && !p.$('setd').open && p.$('sets').localName === 'summary', 'Ajustes is a closed disclosure next to the button');
  ok(['#prov', '#keyin', '#model', '#onlyalex'].every(s => d.querySelector('#setp ' + s)), 'provider, key, model and "Só o Alexandre" all live inside Ajustes');
  ok(p.$('keyin').type === 'password' && p.$('keyin').getAttribute('autocomplete') === 'off', 'the key field hides what is typed');
  ok(/nunca passa pelo servidor/.test(d.querySelector('.priv').textContent) && /nunca entra numa resposta compartilhada/.test(d.querySelector('.priv').textContent), 'privacy line: the key never reaches our server or a share');
  const chips = d.querySelectorAll('#sug button'); ok(chips.length === 4 && chips.every(b => b.type === 'button' && b.dataset.q.length > b.textContent.length), '4 short suggestion chips, each carrying a full question');
  ok(d.querySelector('.mnav a[aria-current="page"]').textContent === 'Pergunte', 'nav marks Pergunte');
  ok(d.querySelectorAll('select#prov option').length === 6 && p.$('prov').value === 'gemini', 'six providers, Gemini by default');
  ok(p.$('setl').textContent === 'Grátis · sem chave' && p.$('sets').classList.contains('on') && p.$('byokf').hidden, 'no key yet: free mode, "Grátis · sem chave"');
  // "Minha chave (BYOK)" without a key opens Ajustes on the key field
  d.querySelectorAll('#access button')[1].click(); ok(p.ls.get('gc_ask_access') === 'byok' && p.$('setd').open && !p.$('byokf').hidden && p.$('setl').textContent === 'Conectar uma chave' && !p.$('sets').classList.contains('on'), '"Minha chave" with no key: Ajustes opens, "Conectar uma chave", no connected badge');
  p.$('setd').open = false;
  ok(/aistudio\.google\.com\/apikey/.test(p.$('keyhint').innerHTML) && /Pegar uma chave grátis/.test(p.$('keyhint').textContent), 'free Gemini key link to Google AI Studio');
  // asking without a key opens Ajustes and sends nothing
  aq.value = 'O que ele acha de levantar investimento cedo?'; submit(p); await wait(() => p.$('setd').open, 3000);
  ok(p.$('setd').open && providerCalls(p).length === 0 && !p.$('chat').children.length && aq.value.length > 0, 'asking without a key opens Ajustes, keeps the question, calls nothing');
  (p.document._h.keydown || []).forEach(f => f(mkEvent('keydown', { key: 'Escape' })));
  ok(!p.$('setd').open, 'Escape closes Ajustes');
  // a suggestion chip without a key also opens Ajustes
  chips[1].click(); await wait(() => p.$('setd').open, 3000); ok(p.$('setd').open && aq.value === chips[1].dataset.q, 'a chip fills the box and opens Ajustes when there is no key');
  // clicking outside closes it
  (p.document._h.click || []).forEach(f => f(mkEvent('click', { target: p.$('chat') }))); ok(!p.$('setd').open, 'a click outside closes Ajustes');
}
/* ---------- 2. saving a key, asking with Gemini (Aprofundada: search queries first, then the answer) ---------- */
{ const p = page('/pergunte/index.html', { store: { gc_ask_mode: 'aprofundada' } }), d = p.document;
  p.$('keyin').value = KEY.gemini; p.$('keysave').click();
  ok(p.ls.get('gc_gemini_key') === KEY.gemini, 'the key is saved in this browser (the same key /busca/ uses)');
  ok(p.$('keyform').hidden && /••••kkkk/.test(p.$('keystate').textContent) && !d.documentElement.innerHTML.includes(KEY.gemini), 'the page shows only its last 4 characters');
  ok(p.$('sets').classList.contains('on') && p.$('setl').textContent === 'Gemini', 'connected badge: "Gemini"');
  p.$('aq').value = 'O que ele acha de levantar investimento cedo?'; submit(p);
  ok(p.$('aq').value === '' && p.$('sug').hidden && p.$('t1') && p.$('t1').querySelector('h2.tq').textContent === 'O que ele acha de levantar investimento cedo?', 'the question becomes the heading of its turn; chips step aside');
  ok(await turnDone(p, 1) && p.$('t1').querySelector('.answer'), 'Gemini answer arrives');
  const t = p.$('t1'), pc = providerCalls(p);
  ok(pc.length >= 2 && pc.every(c => new URL(c.url).hostname === 'generativelanguage.googleapis.com'), 'only Google was called (' + pc.length + ' calls)');
  ok(p.calls.filter(c => !/^https:/.test(c.url)).every(c => !JSON.stringify(c).includes(KEY.gemini)), 'the key never went to this site (' + p.calls.filter(c => !/^https:/.test(c.url)).length + ' local requests)');
  ok(pc.every(c => c.headers['x-goog-api-key'] === KEY.gemini && !c.url.includes(KEY.gemini)), 'the key travels in a header, never in the address');
  const ansReq = JSON.parse(pc[pc.length - 1].body); ok(/EXCERPTS:/.test(ansReq.contents.at(-1).parts[0].text) && !/restricted to passages spoken by Alexandre/.test(ansReq.systemInstruction.parts[0].text), 'the answer request carries the excerpts');
  const chips = t.querySelectorAll('.answer a.cn'); ok(chips.map(a => a.textContent).join() === '1,2,1,2', 'citations become small numbered chips 1, 2 in order of use (' + chips.map(a => a.textContent).join() + ')');
  ok(!/\[#/.test(t.querySelector('.answer').textContent) && !/\b99\b/.test(t.querySelector('.answer').textContent), 'no raw [#n] and the made-up number is gone');
  ok(chips[0].getAttribute('href') === '#t1c-1' && /^Trecho 1: .+, (\d+:)?\d+:\d\d$/.test(chips[0].getAttribute('aria-label')), 'a chip links its card and names the episode for screen readers');
  ok(t.querySelector('.answer b') && t.querySelector('.answer ul li'), 'bold and lists render');
  const sec = t.querySelector('section.cited'); ok(sec && sec.querySelector('h3').textContent === 'Trechos citados', '"Trechos citados" section');
  const cards = sec.querySelectorAll('ol.quotes > li.mom'); ok(cards.length === 2 && cards[0].id === 't1c-1' && cards[1].id === 't1c-2', 'one card per cited excerpt, in chip order');
  ok(cards.every(c => c.querySelector('.cnum') && c.querySelector('button.play[data-vid][data-t] .pp .pt') && c.querySelector('blockquote p').textContent.length > 10 && c.querySelector('a.tc[href^="/v/"]') && c.querySelector('a.yt')), 'each card: number, ▶ time pill, the words, episode link, YouTube');
  ok(cards.every(c => !c.querySelector('.ctxb')), 'no Contexto button on answer cards (the quote is already the context)');
  const det = t.querySelector('details.dets'); ok(det && !det.open && det.querySelector('summary').textContent === 'Detalhes da busca', '"Detalhes da busca" is closed by default');
  ok(/Buscas feitas/.test(det.textContent) && det.querySelectorAll('a[href^="/busca/?q="]').length === 4, 'searches made link to /busca/ (4)');
  ok(/Modelo/.test(det.textContent) && /\(Google Gemini\)/.test(det.textContent), 'model and provider are in Detalhes, not in the answer');
  ok(det.querySelectorAll('ol.rest li').length > 0 && !t.querySelector('.answer').textContent.includes('Outros'), 'the uncited excerpts wait in Detalhes (' + det.querySelectorAll('ol.rest li').length + ')');
  ok(!t.querySelector('.tstat'), 'the status line is gone once the answer is in');
  // chip -> card, ▶ -> the shared player
  chips[1].click(); ok(cards[1].classList.contains('hit'), 'a chip lights up its card');
  const play = cards[0].querySelector('button.play'); play.click(); const mp = p.$('mp');
  ok(mp && !mp.hidden && mp.querySelector('iframe').getAttribute('src').startsWith('https://www.youtube-nocookie.com/embed/' + play.dataset.vid + '?start=' + play.dataset.t + '&autoplay=1'), '▶ plays in the one youtube-nocookie player at the cited second');
  ok(play.classList.contains('on') && d.body.classList.contains('mp-on'), 'the playing card is marked');
  cards[1].querySelector('button.play').click(); ok(d.querySelectorAll('#mp').length === 1 && !play.classList.contains('on'), 'a second ▶ reuses the same player');
  // share: the POST body is the whitelist and never a key
  const sb = t.querySelector('button.shareb'); ok(sb && sb.textContent === 'Compartilhar', '"Compartilhar" on the finished turn');
  sb.click(); await wait(() => p.clip.length);
  const body = p.ctx.share.bodies[0], snap = JSON.parse(body);
  ok(JSON.stringify(Object.keys(snap).sort()) === JSON.stringify(['answer_markdown', 'cited_clips', 'model', 'only_alex', 'question']), 'share body holds only question, answer, clips, filter, model');
  ok(snap.cited_clips.length === 2 && snap.cited_clips.every(c => JSON.stringify(Object.keys(c).sort()) === JSON.stringify(['chapter', 'date', 'n', 'quote', 'speaker', 'start_s', 'title', 'video_id'])), 'each shared clip is the card data only');
  ok(![...p.ls.values()].some(v => v.length > 8 && body.includes(v)) && !/AIza|sk-|x-goog|api[_-]?key/i.test(body), 'the share snapshot holds no key and nothing from localStorage');
  ok(/\[1\].*\[2\]\[1\]/.test(snap.answer_markdown) && snap.question === 'O que ele acha de levantar investimento cedo?', 'the shared answer keeps the renumbered chips');
  ok(p.clip[0] === ORIGIN + '/pergunte/s/Ab3dE5gH9k' && p.$('toast').textContent === 'Link copiado.' && p.$('toast').getAttribute('role') === 'status', 'short link copied, "Link copiado." announced');
  sb.click(); await wait(() => p.clip.length === 2); ok(p.ctx.share.bodies.length === 1 && p.clip[1] === p.clip[0], 'a second tap reuses the same link');
  // second turn: no backend -> #z= link that opens the same answer
  p.ctx.share.status = 503; p.$('aq').value = 'E sobre a Y Combinator?'; submit(p); await turnDone(p, 2);
  ok(JSON.parse(providerCalls(p).at(-1).body).contents.length === 3, 'follow-up questions carry the earlier turn');
  p.$('t2').querySelector('.shareb').click(); await wait(() => p.clip.length === 3);
  const back = await p.ctx.GC.Answer.unpack(new URL(p.clip[2]).hash);
  ok(/\/pergunte\/s\/#z=/.test(p.clip[2]) && back && back.question === 'E sobre a Y Combinator?' && back.cited_clips.length === 2, 'no backend: a #z= link that carries the whole answer');
  // third turn: rate limited -> a toast, no link
  p.ctx.share.status = 429; p.$('aq').value = 'Terceira pergunta'; submit(p); await turnDone(p, 3);
  p.$('t3').querySelector('.shareb').click(); await wait(() => /Muitos compartilhamentos/.test(p.$('toast').textContent));
  ok(p.clip.length === 3 && /Muitos compartilhamentos/.test(p.$('toast').textContent), 'too many shares: says so, no link');
  // fourth: clipboard closed -> the link shown, ready to copy
  p.ctx.share.status = 201; p.ctx._noclip = true; p.$('aq').value = 'Quarta pergunta'; submit(p); await turnDone(p, 4);
  p.$('t4').querySelector('.shareb').click(); await wait(() => p.$('t4').querySelector('input.shu'));
  const shu = p.$('t4').querySelector('input.shu'); ok(shu && shu.value === ORIGIN + '/pergunte/s/Ab3dE5gH9k' && shu.hasAttribute('readonly') && !p.$('t4').querySelector('.shbox').hidden, 'clipboard closed: the link appears in a box to copy');
  // Remover
  p.$('keyclear').click(); ok(!p.ls.has('gc_gemini_key') && !p.$('keyform').hidden && (p.$('setl').textContent === 'Grátis · sem chave' || !p.$('sets').classList.contains('on')), '"Remover" deletes the key from this browser');
}
/* ---------- 3. Só o Alexandre ---------- */
{ const p = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini } });
  p.$('sets').click(); p.$('onlyalex').click(); ok(p.$('onlyalex').checked, '"Só o Alexandre" switches on inside Ajustes');
  ANSWER = 'Ele fala disso [#1] e [#2].'; p.$('aq').value = 'empreender'; submit(p); await turnDone(p, 1);
  const t = p.$('t1'), sys = JSON.parse(providerCalls(p).at(-1).body).systemInstruction.parts[0].text;
  if (t.querySelector('.answer')) {
    ok(/restricted to passages spoken by Alexandre Dubugras/.test(sys), 'the model is told the excerpts are his');
    const who = t.querySelectorAll('li.mom .who').map(w => w.textContent); ok(who.length > 0 && who.every(w => w === 'Alexandre Dubugras'), 'every cited card is his voice (' + who.length + ')');
    ok(/Só trechos do Alexandre/.test(t.querySelector('.dets').textContent), 'Detalhes says the filter was on');
    t.querySelector('.shareb').click(); await wait(() => p.clip.length); ok(JSON.parse(p.ctx.share.bodies[0]).only_alex === true, 'the share records the filter');
  } else ok(/Alexandre/.test(t.querySelector('.tstat').textContent), 'no passages of his: says so plainly');
}
/* ---------- 3b. Conversar com: one episode from ?ep= ---------- */
{ const meta = JSON.parse(fs.readFileSync(PUB + '/data/search/meta.json', 'utf8')), cat = JSON.parse(fs.readFileSync(PUB + '/data/catalog.json', 'utf8'));
  const cnt = new Map(); meta.cv.forEach(v => cnt.set(v, (cnt.get(v) || 0) + 1)); const vi = [...cnt].sort((a, b) => b[1] - a[1])[0][0], vid = meta.vids[vi], title = cat.videos.find(v => v.id === vid).title;
  const html = fs.readFileSync(PUB + '/pergunte/index.html', 'utf8'), nvid = new Set(meta.cv).size;
  ok(/id="conv-all"[^>]*aria-pressed="true"[^>]*><b>Todos os episódios<\/b><span>/.test(html) && html.includes(nvid + ' episódios · ' + meta.N.toLocaleString('pt-BR') + ' trechos'), '"Conversar com": "Todos os episódios", ' + nvid + ' episódios · ' + meta.N.toLocaleString('pt-BR') + ' trechos');
  { const p = page('/pergunte/index.html'); await wait(() => p.$('conv-ep').getAttribute('aria-pressed') === 'false', 3000);
    ok(p.$('conv-ep').hidden && p.$('eppill').hidden && !p.$('sug').hidden && p.$('sugep').hidden, 'without ?ep= only "Todos os episódios" shows, with the general prompts'); }
  { const p = page('/pergunte/index.html', { search: '?ep=zzzzzzzzzzz' }); await new Promise(r => setTimeout(r, 300)); ok(p.$('conv-ep').hidden && p.$('eppill').hidden, 'an unknown ?ep= is ignored'); }
  const p = page('/pergunte/index.html', { search: '?ep=' + vid, store: { gc_gemini_key: KEY.gemini } });
  await wait(() => !p.$('conv-ep').hidden);
  ok(p.$('conv-t').textContent === title && /trechos$/.test(p.$('conv-s').textContent) && p.$('conv-s').textContent.includes(cnt.get(vi).toLocaleString('pt-BR')), 'the episode card: ' + title + ' · ' + p.$('conv-s').textContent);
  ok(p.$('conv-ep').getAttribute('aria-pressed') === 'true' && p.$('conv-all').getAttribute('aria-pressed') === 'false' && !p.$('eppill').hidden && p.$('eppill').textContent === '1 episódio', 'it is highlighted and the composer shows "1 episódio"');
  const ep = p.$('sugep').querySelectorAll('button').map(b => b.dataset.q);
  ok(p.$('sug').hidden && !p.$('sugep').hidden && ep.join('|') === 'Resuma esta conversa em 5 tópicos.|Quais foram os momentos mais surpreendentes?|Quais conselhos práticos apareceram neste episódio?', 'episode prompts replace the general ones');
  p.$('conv-all').click(); ok(p.$('conv-all').getAttribute('aria-pressed') === 'true' && !p.$('conv-ep').hidden && p.$('conv-ep').getAttribute('aria-pressed') === 'false' && p.$('eppill').hidden && !p.$('sug').hidden, '"Todos os episódios" switches back and keeps the episode card to return to');
  p.$('conv-ep').click(); ok(p.$('conv-ep').getAttribute('aria-pressed') === 'true' && !p.$('eppill').hidden, 'a click on the episode card scopes it again');
  ANSWER = 'Primeiro [#1], depois [#2] e [#3].'; p.$('sugep').querySelectorAll('button')[0].click(); await turnDone(p, 1);
  const t = p.$('t1'), sys = JSON.parse(providerCalls(p).at(-1).body).systemInstruction.parts[0].text;
  const vids = t.querySelectorAll('button.play').map(b => b.dataset.vid), rest = t.querySelectorAll('.dets ol.rest a.tc').map(a => a.getAttribute('href'));
  ok(t.querySelector('.answer') && vids.length === 3 && vids.every(v => v === vid), 'every cited passage comes from that episode (' + vids.length + ')');
  ok(rest.length > 0 && rest.every(h => h.startsWith('/v/' + vid + '/')), 'and so does every other excerpt in Detalhes (' + rest.length + ')');
  ok(sys.includes('"' + title + '"') && /chose to talk about this episode only/.test(sys), 'the model is told it is one episode, by title');
  ok(t.querySelectorAll('li.mom a.chat').every(a => a.getAttribute('href') === '/pergunte/?ep=' + vid), 'cards keep "Conversar com este episódio"');
  const p2 = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini } }); ANSWER = 'Resposta [#1][#2].'; p2.$('aq').value = 'empreender'; submit(p2); await turnDone(p2, 1);
  ok(new Set(p2.$('t1').querySelectorAll('.dets ol.rest a.tc').map(a => a.getAttribute('href').split('/')[2])).size > 1, 'with "Todos os episódios" the excerpts span several videos');
}
/* ---------- 4. Claude: another provider, its own key (Aprofundada: two steps) ---------- */
{ const p = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini, gc_ask_mode: 'aprofundada' } }); ANSWER = 'Resposta [#2].';
  p.$('prov').value = 'anthropic'; p.$('prov').onchange();
  ok(p.ls.get('gc_llm_provider') === 'anthropic' && p.$('setl').textContent === 'Conectar uma chave' && p.$('keyl').textContent === 'Chave da API do Claude', 'switching to Claude asks for a Claude key');
  ok(/console\.anthropic\.com/.test(p.$('keyhint').innerHTML) && p.$('models').tagName === 'SELECT' && p.$('models').querySelectorAll('option').length === 4 && p.$('models').value === 'claude-haiku-5-5' && p.$('model').hidden, 'Claude: key link and a real model list (Haiku, Sonnet, Opus, Outro modelo…), Haiku by default');
  // "Outro modelo…" opens a field for any ID; a listed ID typed there goes back to the list
  p.$('models').value = 'claude-sonnet-5-5'; p.$('models').onchange(); ok(p.ls.get('gc_model_anthropic') === 'claude-sonnet-5-5' && p.$('model').hidden, 'picking Sonnet in the list saves it');
  p.$('models').value = '__outro'; p.$('models').onchange(); ok(!p.$('model').hidden && p.$('model').value === '' && p.ls.get('gc_model_anthropic') === 'claude-sonnet-5-5', '"Outro modelo…" opens an empty ID field and keeps the saved model until one is typed');
  p.$('model').value = 'claude-experimental-x'; p.$('model').onchange(); ok(p.ls.get('gc_model_anthropic') === 'claude-experimental-x' && p.$('models').value === '__outro' && !p.$('model').hidden && p.$('model').value === 'claude-experimental-x', 'a custom ID is saved and stays in its field');
  p.$('model').value = 'claude-haiku-5-5'; p.$('model').onchange(); ok(p.$('models').value === 'claude-haiku-5-5' && p.$('model').hidden, 'typing a listed ID selects it in the list');
  p.$('keyin').value = KEY.anthropic; p.$('keyin').dispatchEvent(mkEvent('keydown', { key: 'Enter' }));
  ok(p.ls.get('gc_key_anthropic') === KEY.anthropic && p.ls.get('gc_gemini_key') === KEY.gemini && p.$('setl').textContent === 'Claude', 'Enter saves the Claude key next to the Gemini one');
  p.$('aq').value = 'Pergunta para o Claude'; submit(p); await turnDone(p, 1);
  const pc = providerCalls(p).filter(c => !/embedContent/.test(c.url)), last = pc.at(-1);
  ok(p.$('t1').querySelector('.answer') && pc.length === 2 && pc.every(c => c.url === 'https://api.anthropic.com/v1/messages'), 'the question and answer steps went to Anthropic');
  ok(pc.every(c => c.headers['x-api-key'] === KEY.anthropic && c.headers['anthropic-dangerous-direct-browser-access'] === 'true' && !c.body.includes(KEY.gemini)), 'Claude gets its own key only');
  ok(providerCalls(p).filter(c => /googleapis/.test(c.url)).every(c => !JSON.stringify(c).includes(KEY.anthropic)), 'Google never sees the Claude key');
  ok(/\(Anthropic \(Claude\)\)/.test(p.$('t1').querySelector('.dets').textContent) && p.$('t1').querySelectorAll('li.mom').length === 1, 'Detalhes names Claude; one cited card');
  // a bad key: the error says so and opens Ajustes
  p.ctx.llmStatus = 401; p.$('aq').value = 'De novo'; submit(p); await turnDone(p, 2);
  const st = p.$('t2').querySelector('.tstat.err'); ok(st && /Claude 401/.test(st.textContent) && !st.textContent.includes(KEY.anthropic), 'a rejected key is reported, without the key');
  st.querySelector('button').click(); ok(p.$('setd').open, '"Abrir ajustes" opens the settings');
}
/* ---------- 5. a custom endpoint can never be this site ---------- */
{ const p = page('/pergunte/index.html'); p.$('prov').value = 'custom'; p.$('prov').onchange();
  ok(!p.$('basef').hidden && p.$('keyl').textContent === 'Chave da API (opcional)', 'custom: address field, key optional');
  p.$('base').value = ORIGIN + '/v1'; p.$('base').onchange(); ok(p.$('basee').textContent.length > 0 && !p.ls.has('gc_llm_base'), 'this site\'s own address is refused');
  p.$('base').value = 'http://example.com/v1'; p.$('base').onchange(); ok(p.$('basee').textContent.length > 0 && !p.ls.has('gc_llm_base'), 'plain http is refused');
  p.$('base').value = 'http://localhost:1234/v1'; p.$('base').onchange(); ok(p.$('basee').textContent === '' && p.ls.get('gc_llm_base') === 'http://localhost:1234/v1', 'a local server is fine');
  p.$('model').value = 'qwen3'; p.$('model').onchange(); ok(p.$('sets').classList.contains('on') && p.$('setl').textContent === 'Outro', 'with an address and a model it is ready, no key needed');
}
/* ---------- 6. the answer is text, never HTML ---------- */
{ const p = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini }, search: '?q=' + encodeURIComponent('Pergunta <b>vinda</b> do link') });
  ok(p.$('aq').value === 'Pergunta <b>vinda</b> do link', '?q= fills the box');
  ANSWER = 'Teste <img src=x onerror=alert(1)> [#1] <script>x()</script>'; submit(p); await turnDone(p, 1);
  const t = p.$('t1'); ok(!t.querySelector('.answer img') && !t.querySelector('script') && /<img src=x/.test(t.querySelector('.answer').textContent), 'HTML in an answer shows as text');
  ok(!t.querySelector('h2.tq b') && t.querySelector('h2.tq').textContent === 'Pergunta <b>vinda</b> do link', 'HTML in a question shows as text');
}
/* ---------- 6b. Modo: Direta (default) and Aprofundada ---------- */
{ const p = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini }, semFromKw: true });
  const bs = p.$('modes').querySelectorAll('button');
  ok(p.$('modes').getAttribute('role') === 'group' && bs.length === 2 && bs.map(b => b.textContent).join() === 'Direta,Aprofundada' && bs.every(b => b.type === 'button'), 'Modo: two buttons in a labelled group, Direta and Aprofundada');
  ok(bs[0].getAttribute('aria-pressed') === 'true' && bs[1].getAttribute('aria-pressed') === 'false' && /rápida/.test(p.$('modeh').textContent), 'Direta is the default (aria-pressed) with a one-line hint');
  bs[1].click(); ok(bs[1].getAttribute('aria-pressed') === 'true' && bs[0].getAttribute('aria-pressed') === 'false' && p.ls.get('gc_ask_mode') === 'aprofundada' && /ampla/.test(p.$('modeh').textContent), 'Aprofundada is saved in this browser (no cookie)');
  bs[0].click(); ok(!p.ls.has('gc_ask_mode') && bs[0].getAttribute('aria-pressed') === 'true', 'back to Direta clears the setting');
  ok(!p.document.documentElement.innerHTML.includes('cookie'), 'no cookie anywhere');
  // Direta with a strong search: one model call, the question only, 12 passages, little thinking, streamed
  ANSWER = 'Direto [#1] e [#2].'; p.$('aq').value = 'levantar investimento cedo'; submit(p); await turnDone(p, 1);
  const pc = providerCalls(p), req = JSON.parse(pc.at(-1).body), txt = req.contents.at(-1).parts[0].text;
  ok(pc.length === 1, 'Direta, strong search: one model call, no search-query step (' + pc.length + ')');
  ok(/:streamGenerateContent\?alt=sse$/.test(pc[0].url), 'the answer is streamed (streamGenerateContent?alt=sse)');
  ok(JSON.stringify(req.generationConfig.thinkingConfig) === '{"thinkingLevel":"minimal"}' && !('temperature' in req.generationConfig), 'Gemini 3.5 Flash: thinkingLevel minimal, no temperature');
  const nEx = (txt.match(/^\[#\d+\]/gm) || []).length; ok(nEx > 0 && nEx <= 12 && !/VIDEO SUMMARIES/.test(txt), 'Direta reads at most 12 passages and no summaries (' + nEx + ')');
  ok(/Modo Direta/.test(p.$('t1').querySelector('.dets').textContent), 'Detalhes names the mode');
  // Aprofundada: query step (little thinking) then the answer with normal reasoning, up to 24 passages + summaries
  bs[1].click(); ANSWER = 'Fundo [#1].'; const before = providerCalls(p).length; p.$('aq').value = 'Primeiros funcionários'; submit(p); await turnDone(p, 2);
  const pc2 = providerCalls(p).slice(before), q2 = JSON.parse(pc2[0].body), a2 = JSON.parse(pc2[1].body), t2 = a2.contents.at(-1).parts[0].text;
  ok(pc2.length === 2 && /search queries/.test(q2.systemInstruction.parts[0].text) && q2.generationConfig.thinkingConfig && q2.generationConfig.thinkingConfig.thinkingLevel === 'minimal', 'Aprofundada: the search-query step asks for minimal thinking');
  ok(!a2.generationConfig.thinkingConfig && (t2.match(/^\[#\d+\]/gm) || []).length > 12, 'Aprofundada: the answer keeps normal reasoning and reads more than 12 passages (' + (t2.match(/^\[#\d+\]/gm) || []).length + ')');
}
/* Direta with a thin search widens it with the model's queries */
{ const p = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini } }); ANSWER = 'Fino [#1].'; p.$('aq').value = 'xyzzyq plughw'; submit(p); await turnDone(p, 1);
  const pc = providerCalls(p); ok(pc.length === 2 && /search queries/.test(JSON.parse(pc[0].body).systemInstruction.parts[0].text) && p.$('t1').querySelector('.answer'), 'Direta, thin search (words found nowhere): widens with the search-query step and answers from what those queries find');
  ok((JSON.parse(pc[1].body).contents.at(-1).parts[0].text.match(/^\[#\d+\]/gm) || []).length <= 12, 'and still reads at most 12 passages');
}
{ const p = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini } }); ANSWER = 'Forte [#1].'; p.$('aq').value = 'levantar investimento'; submit(p); await turnDone(p, 1);
  ok(providerCalls(p).length === 1, 'Direta: passages holding most of the question\'s words count as strong too (keyword only here), one call');
}
/* ---------- 6c. streaming: the answer appears as it is written, escaped, then the cards ---------- */
{ const p = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini }, semFromKw: true, sse: { parts: 4, gap: 200 } });
  ANSWER = 'Primeira parte <img src=x onerror=alert(1)> **forte** [#1]. Segunda parte [#2]. Terceira [#1]. Fim do texto sem citação.';
  p.$('aq').value = 'levantar investimento cedo'; submit(p);
  const saw = await wait(() => { const a = p.$('t1') && p.$('t1').querySelector('.answer.streaming'); return a && a.textContent.length > 0; }, 15000);
  const mid = p.$('t1').querySelector('.answer.streaming'), midText = mid ? mid.textContent : '';
  ok(saw && midText.length < ANSWER.length && !p.$('t1').querySelector('section.cited'), 'part of the answer shows before the rest has arrived, cards not yet (' + midText.length + ' chars)');
  ok(/Escrevendo/.test(p.$('t1').querySelector('.tstat').textContent), 'status says it is writing');
  ok(!mid.querySelector('img') && /<img src=x/.test(mid.textContent), 'streamed text is escaped (HTML shows as text)');
  ok(!/\[#/.test(midText), 'no raw [#n] while streaming');
  await turnDone(p, 1); await wait(() => p.$('t1').querySelector('section.cited'));
  const t = p.$('t1'); ok(t.querySelector('.answer') && !t.querySelector('.answer.streaming') && !t.querySelector('.answer img') && t.querySelectorAll('.answer a.cn').length === 3 && t.querySelectorAll('section.cited li.mom').length === 2 && t.querySelector('.shareb'), 'then the finished answer: chips, "Trechos citados", Compartilhar');
  ok(/Fim do texto/.test(t.querySelector('.answer').textContent) && !t.querySelector('.tstat'), 'the whole text is there and the status line is gone');
  ok(p.calls.filter(c => !/^https:/.test(c.url)).every(c => !JSON.stringify(c).includes(KEY.gemini)), 'the key never went to this site while streaming');
}
/* ---------- 6d. answer cache: this browser, then the shared cache, "Resposta em cache" and "Gerar nova resposta" ---------- */
{ const qa = { gets: [], posts: [], hit: null };
  const p = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini }, semFromKw: true, qa }); ANSWER = 'Em cache [#1] e [#2].';
  p.$('aq').value = 'O que é BIP?'; submit(p); await turnDone(p, 1);
  const saved = JSON.parse(p.ls.get('gc_qa_cache') || '[]');
  ok(saved.length === 1 && saved[0].k === 'o que e bip|direta||0' && saved[0].s.question === 'O que é BIP?' && saved[0].s.cited_clips.length === 2, 'the answer is kept in this browser under the normalized question + mode + episode + filter');
  ok(!(p.ls.get('gc_qa_cache') || '').includes(KEY.gemini) && !/AIza|x-goog/.test(p.ls.get('gc_qa_cache')), 'the kept answer holds no key');
  ok(qa.gets.length === 1 && /q=o\+que\+e\+bip&mode=direta/.test(qa.gets[0]), 'the shared cache was asked first (normalized question)');
  await wait(() => qa.posts.length); const post = JSON.parse(qa.posts[0] || '{}');
  ok(post.q === 'o que e bip' && post.mode === 'direta' && post.snap && JSON.stringify(Object.keys(post.snap).sort()) === JSON.stringify(['answer_markdown', 'cited_clips', 'model', 'only_alex', 'question']) && !qa.posts[0].includes(KEY.gemini), 'and then given the answer: the share whitelist, no key');
  // the same question in a new visit of this browser: at once, no model call
  const p2 = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini, gc_qa_cache: p.ls.get('gc_qa_cache') }, qa: { gets: [], posts: [] } });
  p2.$('aq').value = 'o que é bip'; submit(p2); await wait(() => p2.$('t1') && p2.$('t1').querySelector('.answer'));
  const t = p2.$('t1');
  ok(t.querySelector('.cpill').textContent === 'Resposta em cache' && providerCalls(p2).length === 0 && p2.ctx.qa.gets.length === 0, '"Resposta em cache" from this browser, no model call, no server lookup');
  ok(t.querySelectorAll('.answer a.cn').length === 2 && t.querySelectorAll('li.mom').length === 2 && t.querySelector('.shareb'), 'the cached answer keeps chips, cards and Compartilhar');
  const rg = t.querySelector('button.regen'); ok(rg && rg.textContent === 'Gerar nova resposta', '"Gerar nova resposta" next to the badge');
  ANSWER = 'Nova [#1].'; rg.click(); await wait(() => p2.$('t2') && p2.$('t2').querySelector('.answer') && !p2.$('t2').querySelector('.answer.streaming'));
  ok(!p2.$('t1') && p2.$('t2') && !p2.$('t2').querySelector('.cpill') && providerCalls(p2).length >= 1 && /Nova/.test(p2.$('t2').querySelector('.answer').textContent), '"Gerar nova resposta" asks again with the visitor\'s key and replaces the cached turn');
  // Aprofundada answers serve Direta too; follow-ups are never cached
  const p3 = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini }, semFromKw: true, qa: { gets: [], posts: [] } }); ANSWER = 'Um [#1].';
  p3.$('aq').value = 'Primeira pergunta aqui'; submit(p3); await turnDone(p3, 1); p3.$('aq').value = 'E a segunda?'; submit(p3); await turnDone(p3, 2);
  ok(JSON.parse(p3.ls.get('gc_qa_cache')).length === 1 && p3.ctx.qa.gets.length === 1 && p3.ctx.qa.posts.length <= 1, 'a follow-up question is neither looked up nor kept (it depends on the turn before)');
  // shared cache hit: a visitor with no key at all gets the answer
  const SN = { question: 'O que é BIP?', answer_markdown: 'Compartilhado **sim** [1].', cited_clips: [{ n: 1, video_id: 'AAAAAAAAAAA', start_s: 30, title: 'Ep <i>x</i>', speaker: '', chapter: '', date: '2025-01-02', quote: 'trecho <b>citado</b>' }], only_alex: false, model: 'gemini-3.6-flash' };
  const p4 = page('/pergunte/index.html', { qa: { gets: [], posts: [], hit: SN }, ask: { bodies: [] } }); p4.$('aq').value = 'o que e bip?'; submit(p4);
  await wait(() => p4.$('t1') && p4.$('t1').querySelector('.answer'));
  const t4 = p4.$('t1'); ok(t4 && t4.querySelector('.cpill') && /gemini-3\.6-flash/.test(t4.querySelector('.cbadge').textContent) && !p4.$('setd').open && providerCalls(p4).length === 0, 'no key: a question already answered in the shared cache shows at once, with its model');
  ok(!t4.querySelector('.answer b i, li.mom blockquote b') && /trecho <b>citado<\/b>/.test(t4.querySelector('li.mom blockquote').textContent), 'a shared-cache answer is rendered escaped');
  t4.querySelector('button.regen').click(); await wait(() => p4.ctx.ask.bodies.length && p4.$('t2') && p4.$('t2').querySelector('.answer'));
  ok(p4.ctx.ask.bodies.length === 1 && providerCalls(p4).length === 0 && p4.$('t2').querySelector('.answer') && !p4.$('t2').querySelector('.cpill'), 'no key: "Gerar nova resposta" asks again in free mode');
  // episode or "Só o Alexandre": never the shared cache
  const p5 = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini }, qa: { gets: [], posts: [], hit: SN } }); p5.$('sets').click(); p5.$('onlyalex').click(); ANSWER = 'Dele [#1].';
  p5.$('aq').value = 'O que é BIP?'; submit(p5); await turnDone(p5, 1); await new Promise(r => setTimeout(r, 100));
  ok(p5.ctx.qa.gets.length === 0 && p5.ctx.qa.posts.length === 0, '"Só o Alexandre" never reads or writes the shared cache');
  // no backend (static server): silent
  const p6 = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini }, semFromKw: true }); ANSWER = 'Sem servidor [#1].'; p6.$('aq').value = 'levantar investimento'; submit(p6); await turnDone(p6, 1);
  ok(p6.$('t1').querySelector('.answer') && !p6.$('t1').querySelector('.tstat.err'), 'no /api/qa-cache (static server): the answer arrives as usual');
}
/* ---------- 6e. free mode: no key, /api/ask (Cloudflare Workers AI) ---------- */
{ const p = page('/pergunte/index.html', { semFromKw: true, ask: { bodies: [], parts: 3, gap: 120 }, qa: { gets: [], posts: [] } }), d = p.document; ANSWER = 'Grátis [#1] e também [#2].';
  const ab = d.querySelectorAll('#access button');
  ok(p.$('access').getAttribute('role') === 'group' && ab.length === 2 && ab[0].textContent === 'Grátis (sem chave)' && ab[1].textContent === 'Minha chave (BYOK)', 'IA: a labelled pair, "Grátis (sem chave)" and "Minha chave (BYOK)"');
  ok(ab[0].getAttribute('aria-pressed') === 'true' && p.$('setl').textContent === 'Grátis · sem chave' && p.$('sets').classList.contains('on') && p.$('byokf').hidden && !p.$('freef').hidden, 'no key saved: free is the default, Ajustes shows the free note instead of the key fields');
  ok(p.$('aq').maxLength === 300 && /modo grátis/i.test(d.querySelector('.priv').textContent) && /servidor do arquivo/.test(d.querySelector('.priv').textContent), 'free: 300-character questions; the privacy line says the question goes to our server');
  p.$('aq').value = 'levantar investimento cedo'; submit(p);
  await wait(() => p.$('t1') && p.$('t1').querySelector('.answer.streaming'), 8000); const sawStream = !!p.$('t1').querySelector('.answer.streaming');
  await turnDone(p, 1); await wait(() => p.$('t1').querySelector('.dets'), 8000); await new Promise(r => setTimeout(r, 100));
  const asks = p.ctx.ask.bodies.map(b => JSON.parse(b)), a0 = asks.at(-1);
  ok(asks.length === 1 && a0.task === 'answer' && a0.q === 'levantar investimento cedo' && a0.mode === 'direta' && Array.isArray(a0.ids) && a0.ids.length > 0 && a0.ids.length <= 12 && a0.ids.every(Number.isInteger), 'free Direta: one /api/ask call with the question and the passage ids (' + (a0 && a0.ids.length) + ')');
  ok(!('system' in a0) && !('messages' in a0) && !JSON.stringify(a0).includes('EXCERPTS') && providerCalls(p).length === 0, 'free: no prompt and no excerpts leave the page, and no provider is called');
  const t1 = p.$('t1');
  ok(sawStream && t1.querySelectorAll('.answer a.cn').length === 2 && t1.querySelectorAll('li.mom').length === 2 && !t1.querySelector('.tstat'), 'free: the answer streams in, with citation chips and the cited cards');
  ok(/gemma-4-26b/.test(t1.querySelector('.dets').textContent) && /Grátis, Cloudflare Workers AI/.test(t1.querySelector('.dets').textContent), '"Detalhes da busca" names the free model');
  ok(p.ctx.qa.posts.length === 1 && JSON.parse(p.ctx.qa.posts[0]).snap.model === '@cf/google/gemma-4-26b-a4b-it', 'a free answer warms the shared cache too');
  // a follow-up sends the earlier question, never the earlier answer
  p.$('aq').value = 'E depois disso?'; submit(p); await turnDone(p, 2); await wait(() => p.$('t2').querySelector('.dets'), 8000); const a1 = JSON.parse(p.ctx.ask.bodies.at(-1));
  ok(JSON.stringify(a1.prev) === JSON.stringify(['levantar investimento cedo']) && !JSON.stringify(a1).includes('Grátis [#1]'), 'free follow-up: earlier questions travel, answers do not');
  // too long for free
  const nb = p.ctx.ask.bodies.length; p.$('aq').value = 'x'.repeat(320); submit(p); await new Promise(r => setTimeout(r, 150));
  ok(p.ctx.ask.bodies.length === nb && p.$('aq').value.length === 320, 'free: a question over 300 characters is not sent (and stays in the box)');
  // over the limit: the friendly message and "Usar minha chave"
  p.ctx.ask.status = 429; p.$('aq').value = 'Mais uma pergunta'; submit(p); await turnDone(p, 3);
  const st = p.$('t3').querySelector('.tstat.err'); ok(st && /Minha chave/.test(st.textContent) && st.querySelector('button.linkbtn').textContent === 'Usar minha chave', 'free over the limit: a pt-BR message and "Usar minha chave"');
  st.querySelector('button.linkbtn').click(); ok(p.ls.get('gc_ask_access') === 'byok' && p.$('setd').open && !p.$('byokf').hidden && ab[1].getAttribute('aria-pressed') === 'true', '"Usar minha chave" switches to BYOK and opens the key field');
  ab[0].click(); ok(p.ls.get('gc_ask_access') === 'free' && ab[0].getAttribute('aria-pressed') === 'true', 'and back to free in one click');
}
{ const p = page('/pergunte/index.html', { store: { gc_ask_mode: 'aprofundada' }, ask: { bodies: [] } }); ANSWER = 'Fundo [#1].';
  p.$('aq').value = 'Como entrar na Y Combinator?'; submit(p); await turnDone(p, 1); await wait(() => p.$('t1').querySelector('.dets'), 8000); const bs = p.ctx.ask.bodies.map(b => JSON.parse(b));
  ok(bs.length === 2 && bs[0].task === 'queries' && bs[1].mode === 'aprofundada' && bs[1].ids.length > 12 && bs[1].ids.length <= 16 && p.$('t1').querySelector('.answer'), 'free Aprofundada: search queries from /api/ask, then up to 16 passages (' + (bs[1] && bs[1].ids.length) + ')');
}
{ const p = page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini }, semFromKw: true, ask: { bodies: [] } }); ANSWER = 'Chave [#1].';
  ok(p.$('access').querySelectorAll('button')[1].getAttribute('aria-pressed') === 'true' && p.$('setl').textContent === 'Gemini', 'a saved key: BYOK stays the default');
  p.$('access').querySelectorAll('button')[0].click(); p.$('aq').value = 'levantar investimento'; submit(p); await turnDone(p, 1);
  ok(p.ctx.ask.bodies.length === 1 && providerCalls(p).length === 0 && p.ls.get('gc_gemini_key') === KEY.gemini && !p.ctx.ask.bodies[0].includes('AIza'), 'with a key saved, free mode still asks /api/ask and the key never goes to our server');
}
/* ---------- 7. the shared answer page ---------- */
const SNAP = { question: 'O que ele acha de levantar cedo?', answer_markdown: 'Ele diz que **depende** [1], e cita um caso [2].', only_alex: true, model: 'gemini-3.5-flash', created_at: '2026-12-12T15:00:00.000Z',
  cited_clips: [{ n: 1, video_id: 'AAAAAAAAAAA', start_s: 125, title: 'Episódio um', speaker: 'Alexandre Dubugras', chapter: 'Rodadas', date: '2025-03-04', quote: 'a gente levantou cedo demais' }, { n: 2, video_id: 'BBBBBBBBBBB', start_s: 7, title: 'Live dois', speaker: '', chapter: '', date: '2024-11-30', quote: 'outro <b>trecho</b>' }] };
const sharedShell = fs.readFileSync(PUB + '/pergunte/s/index.html', 'utf8');
{ const s0 = page('/pergunte/s/index.html', { pathname: '/pergunte/s/' }), d0 = s0.document;
  ok(d0.querySelector('.ctaw a.cta[href="/pergunte/"]').textContent === 'Fazer sua própria pergunta', 'shared page: "Fazer sua própria pergunta" at the bottom');
  ok(!d0.querySelector('script[src*="llm.js"]') && !d0.querySelector('#keyin'), 'shared page loads no provider code and asks for no key');
  await wait(() => /Não encontrei/.test(s0.$('sv').textContent)); ok(/Não encontrei essa resposta/.test(s0.$('sv').textContent), 'no snapshot: a plain "Não encontrei essa resposta"');
}
{ const html = injectShare(sharedShell, 'Ab3dE5gH9k', SNAP); const s = page('/pergunte/s/index.html', { pathname: '/pergunte/s/Ab3dE5gH9k', html }), d = s.document;
  await wait(() => d.querySelector('#sv .answer'));
  ok(d.querySelector('#sv h1.tq').textContent === SNAP.question && d.title.startsWith(SNAP.question), 'saved answer (inlined by the server): the question is the heading and title');
  ok(/Respondido em 12 de dezembro de 2026 · só trechos do Alexandre · por gemini-3\.5-flash/.test(d.querySelector('.tmeta').textContent), 'a quiet line: when, the filter, the model');
  ok(d.querySelectorAll('#sv .answer a.cn').length === 2 && d.querySelectorAll('#sv li.mom').length === 2, 'chips and both cited cards');
  ok(d.querySelector('#sc-2 blockquote p').textContent === 'outro <b>trecho</b>' && !d.querySelector('#sc-2 blockquote b'), 'a quote with HTML shows as text');
  d.querySelector('#sc-1 button.play').click(); ok(s.$('mp') && /youtube-nocookie\.com\/embed\/AAAAAAAAAAA\?start=125/.test(s.$('mp').querySelector('iframe').getAttribute('src')), 'anyone can play the cited clip, no key');
  ok(s.calls.every(c => !/^https:/.test(c.url)), 'the shared page calls no provider');
  d.querySelector('#sv .shareb').click(); await wait(() => s.clip.length); ok(s.clip[0] === ORIGIN + '/pergunte/s/Ab3dE5gH9k', 'sharing a shared answer passes on its own address');
  ok(/<meta property="og:title" content="O que ele acha de levantar cedo\?/.test(html) && /<script type="application\/json" id="snap"/.test(html), 'preview tags and the snapshot are in the HTML for WhatsApp, X, Telegram');
}
{ const s = page('/pergunte/s/index.html', { pathname: '/pergunte/s/Ab3dE5gH9k', apiShare: { Ab3dE5gH9k: SNAP } });
  await wait(() => s.document.querySelector('#sv .answer')); ok(s.document.querySelectorAll('#sv li.mom').length === 2 && s.calls.some(c => c.url === '/api/share/Ab3dE5gH9k'), 'without the inlined copy it reads /api/share/<id>');
}
{ const A0 = page('/pergunte/s/index.html', { pathname: '/pergunte/s/' }).ctx.GC.Answer; const h = '#' + await A0.pack({ ...SNAP, api_key: KEY.openai, cited_clips: [...SNAP.cited_clips, { n: 3, video_id: 'javascript:alert(1)', start_s: 1 }] });
  const s = page('/pergunte/s/index.html', { pathname: '/pergunte/s/', hash: h }), d = s.document; await wait(() => d.querySelector('#sv .answer'));
  ok(d.querySelector('#sv h1.tq').textContent === SNAP.question && d.querySelectorAll('#sv li.mom').length === 2, 'a #z= link opens the answer with no server at all');
  ok(!d.documentElement.innerHTML.includes(KEY.openai) && !/javascript:/.test(d.querySelector('#sv').innerHTML), 'extra fields and bad clips in a link are dropped');
  const bad = page('/pergunte/s/index.html', { pathname: '/pergunte/s/', hash: h.slice(0, 40) }); await wait(() => /Não encontrei/.test(bad.$('sv').textContent));
  ok(/Não encontrei essa resposta/.test(bad.$('sv').textContent), 'a link cut in half says so');
}
/* a quoted phrase no passage has word for word: the answer says so above itself (the passages it reads are the ones found by meaning) */
{ const mk = () => page('/pergunte/index.html', { store: { gc_gemini_key: KEY.gemini, gc_ask_mode: 'aprofundada' } });
  { const p = mk(); ANSWER = 'Não achei [#1].'; p.$('aq').value = 'Quem disse "otimizar para aprender" no podcast?'; submit(p); await turnDone(p, 1); await wait(() => p.$('t1').querySelector('.dets'), 8000);
    const m = p.$('t1').querySelector('.pmiss'); ok(m && m.getAttribute('role') === 'note' && m.textContent === 'Nenhum trecho tem a frase exata “otimizar para aprender”. A resposta usa trechos parecidos pelo sentido.', 'a quoted phrase nobody says: the notice above the answer (' + (m && m.textContent) + ')');
    ok(p.$('t1').querySelector('.tbody').children[0] === m && p.$('t1').querySelector('.answer'), 'it comes first, then the answer'); }
  { const p = mk(); ANSWER = 'Ok [#1].'; p.$('aq').value = 'Quem disse "<img src=x onerror=1>" no podcast?'; submit(p); await turnDone(p, 1); await wait(() => p.$('t1').querySelector('.dets'), 8000);
    const m = p.$('t1').querySelector('.pmiss'); ok(m && m.innerHTML.includes('&lt;img src=x onerror=1&gt;') && !/<img/i.test(m.innerHTML), 'the quoted text is escaped in the notice'); }
  { const p = mk(); ANSWER = 'Ok [#1].'; p.$('aq').value = 'O que é a "Y Combinator"?'; submit(p); await turnDone(p, 1); await wait(() => p.$('t1').querySelector('.dets'), 8000);
    ok(!p.$('t1').querySelector('.pmiss') && p.$('t1').querySelector('.answer'), 'a quoted phrase that is said: no notice'); }
  { const p = mk(); ANSWER = 'Ok [#1].'; p.$('aq').value = 'Como achar cofundador?'; submit(p); await turnDone(p, 1); await wait(() => p.$('t1').querySelector('.dets'), 8000);
    ok(!p.$('t1').querySelector('.pmiss') && p.$('t1').querySelector('.answer'), 'a question without quotes: no notice'); }
}
console.log('\n' + (n - fails) + '/' + n + ' PASS'); process.exit(fails ? 1 : 0);
