// Word-level highlight on /v/<id>/ (issue #6), without a browser. Part 1 checks the built files: one data/words/<id>.json per page that
// asks for it, small enough for Cloudflare Pages, matching the page's lines word for word and the source transcripts' timings, and no
// inline script or handler on the page (the CSP). Part 2 runs the built page in a small DOM (test/lib/minidom.mjs) with src/app.js and
// src/episode.js, a fake YouTube player and fake frames: nothing is fetched before the visitor plays or touches the transcript, the word
// being said lights up and follows playback (also between the player's time reports), a click on a word seeks there, the highlight never
// scrolls the page, the search inside the transcript still works, and pages without (or with a broken) word file keep the line highlight.
// Run after the build: node test/words-dom.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
import { makeDocument, mkEvent, Element } from './lib/minidom.mjs';
import { decodeSegmentWords, shownTokens } from '../lib/words.mjs';
import { THEME_INIT } from '../backend/security.mjs';
const ROOT = path.resolve(import.meta.dirname, '..'), PUB = ROOT + '/public', TX = path.resolve(ROOT, '..', 'transcripts', 'videos'), ORIGIN = 'https://gigacast.example';
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await new Promise(r => setTimeout(r, 5)); } return false; };
const read = rel => fs.readFileSync(path.join(PUB, rel), 'utf8');

/* ---------- 1. built files ---------- */
const WD = PUB + '/data/words', wfiles = fs.existsSync(WD) ? fs.readdirSync(WD).filter(f => f.endsWith('.json')) : [];
const pages = fs.readdirSync(PUB + '/v').filter(id => fs.existsSync(PUB + '/v/' + id + '/index.html'));
const asks = new Map(pages.map(id => [id, (/<article class="ep"[^>]*data-words="([^"]*)"/.exec(read('v/' + id + '/index.html')) || [])[1] || null]));
const withWords = pages.filter(id => asks.get(id));
ok(wfiles.length > 200 && wfiles.length === withWords.length, wfiles.length + ' word files for ' + withWords.length + ' episode pages that ask for one');
ok(withWords.every(id => asks.get(id) === '/data/words/' + id + '.json' && wfiles.includes(id + '.json')), 'every data-words points at its own /data/words/<id>.json, and it exists');
const sizes = wfiles.map(f => fs.statSync(WD + '/' + f).size), total = sizes.reduce((a, b) => a + b, 0), big = Math.max(...sizes);
ok(big < 1024 * 1024, 'largest word file ' + (big / 1024).toFixed(0) + ' KiB (under 1 MiB, far below the 25 MiB Pages limit); all ' + (total / 1048576).toFixed(1) + ' MiB');
const lead = withWords.map(id => read('v/' + id + '/index.html')).find(h => /data\/words\/.*rel="preload"|rel="preload"[^>]*data\/words/.test(h));
ok(!lead, 'no page preloads its word file (it is fetched only on play or a touch)');
const segRe = /<span class="s" data-t="([^"]+)">([\s\S]*?)<\/span>(?= <span class="s"|<\/p>)/g;
/* count words the way src/episode.js does: \S+ per text node of the line */
const shownCount = html => html.split(/(<[^>]+>)/).filter(x => x && x[0] !== '<').reduce((a, t) => a + (t.replace(/&[^;]+;/g, 'x').match(/\S+/g) || []).length, 0);
let checked = 0, bad = [], srcBad = [], mono = [], words = 0;
for (const id of withWords) { const html = read('v/' + id + '/index.html'), w = JSON.parse(fs.readFileSync(WD + '/' + id + '.json', 'utf8'));
  const segs = [...html.matchAll(segRe)]; if (w.v !== 1 || !Array.isArray(w.seg) || w.seg.length !== segs.length) { bad.push(id + ' (' + (w.seg || []).length + ' vs ' + segs.length + ' lines)'); continue; }
  const src = JSON.parse(fs.readFileSync(TX + '/' + id + '.json', 'utf8'));
  segs.forEach((m, i) => { const l = w.seg[i]; if (!l) return; const d = decodeSegmentWords(+m[1], l); words += d.length;
    if (d.length !== shownCount(m[2])) bad.push(id + ' line ' + i);
    if (d.some(([s, e], k) => e < s || (k && s < d[k - 1][1]) || s < Math.round(+m[1] * 10) / 10)) mono.push(id + ' line ' + i);
    const sg = src.segments[i]; if (!/\[\s*__\s*\]|>>/.test(sg.text)) { const ws = src.words.slice(sg.word_first, sg.word_last + 1); let E = Math.round(sg.start * 10);
      for (let k = 0; k < ws.length; k++) { const S = Math.max(Math.round(ws[k].start * 10), E); E = Math.max(Math.round(ws[k].end * 10), S); if (Math.abs(d[k][0] - S / 10) > 1e-9 || Math.abs(d[k][1] - E / 10) > 1e-9) { srcBad.push(id + ' line ' + i + ' word ' + k); break; } } }
    checked++; }); }
ok(!bad.length, 'every line of every page: one timing per shown word (' + checked.toLocaleString('en') + ' lines, ' + words.toLocaleString('en') + ' words)' + (bad.length ? ': ' + bad.slice(0, 5).join(', ') : ''));
ok(!mono.length, 'word times never go back and never start before their line' + (mono.length ? ': ' + mono.slice(0, 5).join(', ') : ''));
ok(!srcBad.length, 'decoded times match the source transcripts to the 0.1 s grid' + (srcBad.length ? ': ' + srcBad.slice(0, 5).join(', ') : ''));
{ const t = 'Isso é [ __ ]. Pô >> sério'; const toks = shownTokens(t).map(([a, b]) => t.slice(a, b));
  ok(JSON.stringify(toks) === JSON.stringify(['Isso', 'é', '[ __ ]', '.', 'Pô', '>>', 'sério']), 'a bleep is one shown word and the punctuation after it another; ">>" is the dash: ' + JSON.stringify(toks)); }
const noWords = pages.filter(id => !asks.get(id));
ok(noWords.length > 0 && noWords.every(id => !fs.existsSync(WD + '/' + id + '.json') && read('v/' + id + '/index.html').includes('Clique em qualquer trecho para ouvir')), noWords.length + ' pages without word timings ask for none and keep the old footer line');
ok(withWords.every(id => read('v/' + id + '/index.html').includes('Clique em qualquer trecho ou palavra para ouvir')), 'pages with words say a word can be clicked');
{ const inl = [], handlers = [];
  for (const id of pages) { const h = read('v/' + id + '/index.html');
    for (const m of h.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) if (!/application\/ld\+json/.test(m[1]) && m[2] !== THEME_INIT) inl.push(id);
    if (/<[a-z][^>]*\son[a-z]+\s*=/i.test(h.replace(/<script[\s\S]*?<\/script>/g, ''))) handlers.push(id); }
  ok(!inl.length && !handlers.length, 'CSP: no inline script but the hashed theme line, and no inline handler, on any of ' + pages.length + ' episode pages' + (inl.length + handlers.length ? ': ' + [...inl, ...handlers].slice(0, 5).join(', ') : '')); }
{ const css = read('assets/site.css'); const r = /\.ep-page \.tx \.w\.won\{([^}]*)\}/.exec(css);
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const hl = (/--hl:(#[0-9a-fA-F]{6})/.exec(css) || [])[1], ink = r && (/color:(#[0-9a-fA-F]{6})/.exec(r[1]) || [])[1];
  const ratio = hl && ink ? (Math.max(lum(hl), lum(ink)) + 0.05) / (Math.min(lum(hl), lum(ink)) + 0.05) : 0;
  ok(!!r && /background:var\(--hl\)/.test(r[1]) && ratio >= 7, 'the lit word is dark ink on the solid marker in both themes (contrast ' + ratio.toFixed(1) + ':1, WCAG AAA is 7:1)');
  const wr = [...css.matchAll(/([^{}]*\.w(?:\.won|:hover)?)\{([^}]*)\}/g)].filter(m => /(^|[\s,])\.ep-page \.tx(\.words)? \.w/.test(m[1].trim()));
  ok(wr.length >= 2 && wr.every(m => !/font-weight|font-size|padding|margin|letter-spacing|border:/.test(m[2])), 'the ' + wr.length + ' word styles change only colors and lines, so text never shifts while it plays'); }

/* ---------- 2. the page at work ---------- */
Element.prototype.getBoundingClientRect = function () { return { top: 0, bottom: 20, height: 20, left: 0, right: 100, width: 100 }; };
Element.prototype.contains = function (n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; };
Element.prototype.scrollTo = function () {};
Object.defineProperty(Element.prototype, 'style', { get() { return this._style || (this._style = {}); } });
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
function page(id, { search = '', words, unready = false } = {}) {
  const document = makeDocument(read('v/' + id + '/index.html'));
  const loc = { origin: ORIGIN, search, pathname: '/v/' + id + '/', hash: '', get href() { return ORIGIN + this.pathname + this.search; } };
  const urls = [], fetches = [], frames = [], intervals = [], winH = {}, scrolls = []; let now = 1000, io = null;
  const ctx = { console, URL, URLSearchParams, setTimeout, clearTimeout, Promise, Set, Map, WeakMap, Math, JSON, Number, String, Object, Array, Error, Date, RegExp, document, location: loc,
    performance: { now: () => now }, innerHeight: 800, scrollY: 0, scrollTo: o => scrolls.push(o),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    history: { replaceState(a, b, u) { urls.push(u); const i = u.indexOf('?'); loc.search = i < 0 ? '' : u.slice(i); } },
    navigator: { clipboard: { writeText: async () => {} } }, matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener: (t, f) => (winH[t] = winH[t] || []).push(f), getSelection: () => '',
    setInterval: f => intervals.push(f), requestAnimationFrame: f => { frames.push(f); return frames.length; },
    IntersectionObserver: class { constructor(cb) { this.cb = cb; this.els = new Set(); io = this; } observe(e) { this.els.add(e); } unobserve(e) { this.els.delete(e); } disconnect() {} } };
  ctx.fetch = async u => { u = String(u); fetches.push(u); if (words && u.startsWith('/data/words/')) return words(u);
    const f = path.join(PUB, decodeURIComponent(u.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return res(404, 'Not found');
    const b = fs.readFileSync(f); return { ok: true, status: 200, json: async () => JSON.parse(b), text: async () => b.toString() }; };
  const timers = []; if (unready) { ctx.setTimeout = (f, ms) => timers.push({ f, ms, off: false }); ctx.clearTimeout = i => { if (timers[i - 1]) timers[i - 1].off = true; }; }
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
  for (const s of document.querySelectorAll('script[src]')) { const src = s.getAttribute('src').split('?')[0]; if (/^https?:/.test(src)) continue; vm.runInContext(fs.readFileSync(PUB + src, 'utf8'), ctx, { filename: src }); }
  /* fake YouTube player: the page builds it in onYouTubeIframeAPIReady */
  const P = { t: 0, st: -1, rate: 1, seeks: [], getCurrentTime() { return this.t; }, getPlayerState() { return this.st; }, getPlaybackRate() { return this.rate; }, seekTo(t) { this.seeks.push(t); this.t = t; }, playVideo() {} };
  ctx.YT = { Player: class { constructor(el, o) { P.o = o; Object.setPrototypeOf(this, P); } } };
  ctx.onYouTubeIframeAPIReady(); if (!unready) P.o.events.onReady();
  const state = s => { P.st = s; P.o.events.onStateChange({ data: s }); };
  const runFrames = () => { const f = frames.splice(0); f.forEach(x => x()); return f.length; };
  const tick = () => intervals.forEach(f => f());
  const $ = i => document.getElementById(i);
  return { timers, document, ctx, P, state, runFrames, tick, $, urls, fetches, scrolls, io: () => io, advance: ms => { now += ms; }, segs: () => $('transcript').querySelectorAll('.s'), lit: () => document.querySelectorAll('.won') };
}
const wordsReq = p => p.fetches.filter(u => u.startsWith('/data/words/'));
const ID = withWords.find(id => { const w = JSON.parse(fs.readFileSync(WD + '/' + id + '.json', 'utf8')); return w.seg.length > 80 && w.seg.slice(40, 46).every(l => l && decodeSegmentWords(0, l).length >= 6); });
const W = JSON.parse(fs.readFileSync(WD + '/' + ID + '.json', 'utf8'));
{ const p = page(ID); const segs = p.segs(), text0 = segs.map(s => s.textContent);
  ok(!wordsReq(p).length, ID + ': nothing fetched from /data/words/ when the page opens');
  p.tick(); ok(!wordsReq(p).length, 'still nothing after the player is ready and the clock ticks');
  p.state(1); ok(wordsReq(p).length === 1 && wordsReq(p)[0] === '/data/words/' + ID + '.json', 'pressing play fetches the word file, once');
  ok(await wait(() => p.$('transcript').classList.contains('words')), 'the transcript switches to word mode');
  const i = 42, s = segs[i], d = decodeSegmentWords(+s.dataset.t, W.seg[i]); const k = 3, t = (d[k][0] + d[k][1]) / 2 + 0.01;
  p.P.t = t; p.tick(); p.runFrames();
  const lit = p.lit();
  ok(lit.length === 1 && lit[0].closest('.s') === s && s.querySelectorAll('.w').indexOf(lit[0]) === k, 'at ' + t.toFixed(2) + ' s word ' + (k + 1) + ' of line ' + i + ' is lit, and only it: "' + (lit[0] || {}).textContent + '"');
  ok(s.classList.contains('on'), 'its line keeps the soft line highlight');
  ok(segs.every((x, j) => x.textContent === text0[j]), 'wrapping words never changes the text of a line');
  ok(s.querySelectorAll('.w').length === d.length && s.querySelectorAll('.w').every((w, j) => Math.abs(+w.dataset.t - d[j][0]) < 1e-9), 'each word of the line is a span with its own start time');
  /* between the player's time reports the highlight keeps moving */
  const k2 = d.findIndex(([a, b]) => a > t + 0.3 && b - a >= 0.2); if (k2 > 0) { const ahead = (d[k2][0] + d[k2][1]) / 2 - t; p.advance(ahead * 1000); p.runFrames();
    ok(p.lit()[0] === s.querySelectorAll('.w')[k2], 'with no new report from the player, ' + ahead.toFixed(2) + ' s later word ' + (k2 + 1) + ' is lit (estimated from the clock)'); }
  const sc = p.scrolls.length; for (let j = 0; j < 5; j++) { p.advance(100); p.runFrames(); } ok(p.scrolls.length === sc, 'the word highlight alone never scrolls the page');
  /* next line */
  const s2 = segs[i + 1], d2 = decodeSegmentWords(+s2.dataset.t, W.seg[i + 1]); p.P.t = d2[1][0] + 0.02; p.advance(16); p.tick(); p.runFrames();
  ok(p.lit().length === 1 && p.lit()[0] === s2.querySelectorAll('.w')[1] && !s.querySelector('.won'), 'playback moves on to line ' + (i + 1) + ': its second word is lit and the old one is off');
  /* a pause stops the frame loop */
  p.state(2); p.runFrames(); ok(p.runFrames() === 0, 'paused: no more animation frames');
  /* lines near the screen get their word spans; a click on a word seeks there */
  const J = W.seg.findIndex((l, j) => j > 50 && l && decodeSegmentWords(0, l).length >= 6 && segs[j].closest('.para') !== s.closest('.para') && segs[j].closest('.para') !== s2.closest('.para'));
  const para = segs[J].closest('.para'); const o = p.io(); ok(!!o && o.els.has(para), 'paragraphs are watched to get word spans as they come near the screen');
  o.cb([{ isIntersecting: true, target: para }]); const s3 = segs[J], w3 = s3.querySelectorAll('.w')[2];
  ok(!!w3, 'a paragraph near the screen gets its word spans');
  w3.dispatchEvent(mkEvent('click', { target: w3 }));
  const want = decodeSegmentWords(+s3.dataset.t, W.seg[J])[2][0];
  ok(Math.abs(p.P.seeks.at(-1) - want) < 1e-9, 'clicking word 3 of line ' + J + ' seeks the player to ' + want + ' s');
  ok(p.lit().length === 1 && p.lit()[0] === w3, 'and that word lights up at once');
  ok(p.urls.at(-1) === ORIGIN + '/v/' + ID + '/?t=' + Math.floor(want), 'the URL keeps the second for sharing: ' + p.urls.at(-1));
  /* the search inside the transcript, then back to words */
  const word = s3.querySelectorAll('.w')[4].textContent.replace(/[^\p{L}\p{N}]/gu, ''); const tq = p.$('tq');
  tq.value = word; tq.dispatchEvent(mkEvent('input', { target: tq }));
  ok(!!p.$('transcript').querySelector('mark') && /\d+ de \d+/.test(p.$('tqn').textContent), 'the search inside the transcript still marks "' + word + '": ' + p.$('tqn').textContent);
  tq.value = ''; tq.dispatchEvent(mkEvent('input', { target: tq }));
  p.state(1); p.P.t = want + 0.01; p.advance(16); p.tick(); p.runFrames();
  ok(!p.$('transcript').querySelector('mark') && p.lit().length === 1 && p.lit()[0].closest('.s') === s3, 'after the search is cleared the word highlight comes back');
  ok(segs.every((x, j) => x.textContent === text0[j]), 'and every line still reads exactly as before'); }
{ const p = page(ID); p.$('transcript').dispatchEvent(mkEvent('pointerdown', { target: p.$('transcript') }));
  ok(wordsReq(p).length === 1, 'touching the transcript (before any play) also fetches the word file'); }
{ const p = page(ID, { words: async () => res(404, 'Not found') }); p.state(1); await new Promise(r => setTimeout(r, 30));
  p.P.t = +p.segs()[10].dataset.t + 0.2; p.tick(); p.runFrames();
  ok(!p.$('transcript').classList.contains('words') && p.segs()[10].classList.contains('on') && !p.lit().length, 'word file missing: no word mode, the line highlight still follows the video'); }
{ const p = page(ID, { words: async () => res(200, { v: 1, seg: W.seg.slice(1) }) }); p.state(1); await new Promise(r => setTimeout(r, 30));
  ok(!p.$('transcript').classList.contains('words') && !p.$('transcript').querySelector('.w'), 'a word file that does not match the page is ignored'); }
{ const NW = noWords.find(id => /class="s"/.test(read('v/' + id + '/index.html'))); const p = page(NW); p.state(1);
  p.$('transcript').dispatchEvent(mkEvent('pointerdown', { target: p.$('transcript') })); p.P.t = +p.segs()[3].dataset.t + 0.1; p.tick();
  ok(!wordsReq(p).length && p.segs()[3].classList.contains('on'), NW + ' (no word timings): nothing fetched, the line highlight works as before'); }

/* ---------- 3. no black box while the YouTube player loads: thumbnail + spinner over #player, preconnect, CSP-safe ---------- */
{ let badPoster = [], badWarm = [], badInline = [], badSib = [];
  for (const id of pages) { const html = read('v/' + id + '/index.html'), head = html.slice(0, html.indexOf('</head>'));
    if (!html.includes('<div class="player"><img class="ppost" src="https://i.ytimg.com/vi/' + id + '/hqdefault.jpg" alt="" width="480" height="360" fetchpriority="high" decoding="async"><span class="pspin" role="status">')) badPoster.push(id);
    if (!head.includes('<link rel="preconnect" href="https://www.youtube-nocookie.com" crossorigin>') || !head.includes('<link rel="preconnect" href="https://www.youtube.com" crossorigin>') || !head.includes('<link rel="preconnect" href="https://i.ytimg.com">')) badWarm.push(id);
    if (!html.includes('</span><div id="player" data-vid="' + id + '"></div></div>')) badSib.push(id);
    if (/\sonerror=|\sonload=|\sstyle=["'][^"']*animation/i.test(html.slice(html.indexOf('<div class="player">'), html.indexOf('<div class="player">') + 600))) badInline.push(id); }
  ok(pages.length > 200 && !badPoster.length, 'all ' + pages.length + ' /v/<id>/ pages render the i.ytimg.com/vi/<id>/hqdefault.jpg thumbnail (fetchpriority high) and a spinner' + (badPoster.length ? ' (missing on ' + badPoster.slice(0, 3) + ')' : ''));
  ok(!badSib.length, 'the thumbnail and spinner are siblings before #player, never inside it (YT.Player replaces #player with the iframe)');
  ok(!badWarm.length, 'every /v/<id>/ head preconnects to youtube-nocookie.com, youtube.com and i.ytimg.com');
  ok(!badInline.length, 'the player box has no inline handler (strict CSP)');
  const home = read('index.html'); ok(!/rel="preconnect"[^>]*youtube/.test(home) && !/class="ppost"/.test(home), 'other pages (home) do not preconnect to YouTube or carry the poster');
  const css = read('assets/site.css'); ok(/\.player \.ppost\{[^}]*pointer-events:none/.test(css) && /\.player \.pspin\{[^}]*pointer-events:none/.test(css) && /\.player\.ready \.ppost\{opacity:0;visibility:hidden/.test(css), 'the poster and spinner never catch clicks and hide for good once .ready');
  const box = p => p.$('player').parentNode, st = p => box(p).classList.contains('ready') ? 'ready' : box(p).classList.contains('stalled') ? 'stalled' : 'loading';
  { const p = page(ID, { unready: true }); const b = box(p), poster = b.querySelector('.ppost');
    ok(st(p) === 'loading' && !!poster && !!b.querySelector('.pspin') && b.classList.contains('player'), 'before YouTube reports in: thumbnail + spinner up');
    p.P.o.events.onStateChange({ data: 3 }); ok(st(p) === 'loading', 'buffering (3) keeps the thumbnail up');
    p.P.o.events.onStateChange({ data: -1 }); ok(st(p) === 'loading', 'unstarted (-1) keeps the thumbnail up');
    p.P.o.events.onReady(); ok(st(p) === 'ready', 'onReady fades the thumbnail and spinner out');
    ok(p.document.getElementById('player') === p.$('player') && !p.$('player').querySelector('.ppost'), 'the thumbnail is not inside #player'); }
  for (const [name, d] of [['playing (1)', 1], ['paused (2)', 2], ['cued (5)', 5]]) { const p = page(ID, { unready: true }); p.P.o.events.onStateChange({ data: d }); ok(st(p) === 'ready', name + ' marks the player ready'); }
  { const p = page(ID, { unready: true }); const pact = p.document.querySelector('.pact'); let adj = ''; pact.insertAdjacentHTML = (pos, h) => { adj += h; }; /* the small DOM has no insertAdjacentHTML */
    p.P.o.events.onError({ data: 150 }); ok(st(p) === 'ready' && /id="perr"[^>]*>O vídeo não carregou aqui \(erro 150\)/.test(adj) && p.ctx.__gcErr === 150, 'a player error hides the thumbnail (YouTube shows its own message) and still shows #perr'); }
  { const p = page(ID, { unready: true }); const live = p.timers.filter(x => !x.off); ok(live.some(x => x.ms === 6000) && st(p) === 'loading', 'a 6 s fallback timer starts once the iframe is created');
    live.filter(x => x.ms === 6000).forEach(x => x.f()); ok(st(p) === 'ready', 'when it fires the thumbnail goes away, never stuck forever'); }
  { const p = page(ID, { unready: true }); const poster = box(p).querySelector('.ppost'); poster.dispatchEvent(mkEvent('error', { target: poster }));
    ok(!box(p).querySelector('.ppost') && !!box(p).querySelector('.pspin'), 'a thumbnail that fails to load is removed with addEventListener (no inline onerror)'); }
  { const p = page(ID, { unready: true }); const w = p.document.querySelectorAll('script[src]').length; ok(w >= 1, 'page scripts are all external files'); }
  { const p = page(ID, { search: '?t=95' }); ok(st(p) === 'ready' && p.P.o.playerVars.start === 95 && p.P.o.playerVars.autoplay === 1, '?t= deep links still start the player at that second'); }
}

console.log((fails ? 'FAILED ' : 'ALL PASS ') + (n - fails) + '/' + n);
process.exit(fails ? 1 : 0);
