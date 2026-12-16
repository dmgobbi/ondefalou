// The search view on / and /busca/ without a browser: the built pages run in a small DOM (test/lib/minidom.mjs) with
// src/app.js, api.js, player.js and busca.js against the built public/data. /api/ answers 404 here, so the search by
// meaning falls back (mocked to nothing) and keyword search does the work. Checks the passages shown before anything is typed,
// the "Experimente:" chips, quote cards (score badge, "Conversar com este episódio"), the one floating player, Contexto, the order
// buttons, period, "Um por episódio", "Quem falou" and the guest checklist with their live counts, the search time badge, the URL
// that restores a search, "Compartilhar", and that /busca/ is the same view. Run after build: node test/busca-dom.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
import { makeDocument, mkEvent } from './lib/minidom.mjs';
const ROOT = path.resolve(import.meta.dirname, '..'), PUB = ROOT + '/public', ORIGIN = 'https://gigacast.example';
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await new Promise(r => setTimeout(r, 25)); } return false; };
const meta = JSON.parse(fs.readFileSync(PUB + '/data/search/meta.json', 'utf8')), cat = JSON.parse(fs.readFileSync(PUB + '/data/catalog.json', 'utf8'));
const vguests = new Map(cat.videos.map(v => [v.id, (v.guests || []).map(g => g.name)]));
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });

function page(file = '/index.html', { search = '', pathname = '/', coarse = false, narrow = false } = {}) {
  const document = makeDocument(fs.readFileSync(PUB + file, 'utf8'));
  document.title = (document.querySelector('title') || { textContent: '' }).textContent;
  const loc = { origin: ORIGIN, search, pathname, hash: '', get href() { return ORIGIN + this.pathname + this.search; } };
  const urls = [], clip = [], shared = [], winH = {}, mqs = { narrow }, mqH = [];
  const ctx = { console, URL, URLSearchParams, performance, setTimeout, clearTimeout, Promise, Set, Map, Math, JSON, Number, String, Object, Array, Error, Date, RegExp,
    AbortController, TextEncoder, TextDecoder, Uint8Array, Float32Array, Int8Array, DataView, ArrayBuffer, document, location: loc,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    history: { replaceState(a, b, u) { urls.push(u); const i = u.indexOf('?'); loc.search = i < 0 ? '' : u.slice(i); } },
    navigator: { clipboard: { writeText: async t => { clip.push(t); } }, ...(coarse ? { share: async o => { shared.push(o); } } : {}) },
    /* narrow: a phone-width window, so "(max-width:…)" queries match; mqs.narrow and mqH let a test resize it */
    matchMedia: q => ({ get matches() { return (coarse && /coarse/.test(q)) || (mqs.narrow && /max-width/.test(q)); }, addEventListener(t, f) { if (/max-width/.test(q)) mqH.push(f); } }),
    addEventListener: (t, f) => (winH[t] = winH[t] || []).push(f), getSelection: () => '' };
  ctx.fetch = async u => {
    u = String(u); if (u.startsWith('/api/')) return res(404, { error: 'not found' });
    const f = path.join(PUB, decodeURIComponent(u.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return res(404, 'Not found');
    const b = fs.readFileSync(f); return { ok: true, status: 200, json: async () => JSON.parse(b), text: async () => b.toString(), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) };
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
  for (const s of document.querySelectorAll('script[src]')) { const src = s.getAttribute('src').split('?')[0];
    vm.runInContext(fs.readFileSync(PUB + src, 'utf8'), ctx, { filename: src });
    if (src === '/assets/api.js') ctx.GC.semLocal = async () => []; }
  const $ = id => document.getElementById(id);
  return { document, ctx, $, urls, clip, shared, winH, mqs, mqH, cards: () => $('out').children, loc };
}
const done = p => wait(() => /trecho|Nada encontrado|Nenhum trecho/.test(p.$('info').textContent) && !/Buscando/.test(p.$('info').textContent) && (p.$('more').hidden === false || p.cards().length > 0 || /Nada|Nenhum/.test(p.$('info').textContent)));
const vidOf = li => /data-vid="([\w-]{11})"/.exec(li.innerHTML)[1];
const dateOf = li => (/datetime="([^"]*)"/.exec(li.innerHTML) || [])[1] || '';
const whoOf = li => (/class="who[^"]*">([^<]+)/.exec(li.innerHTML) || [])[1] || '';
const change = el => el.dispatchEvent(mkEvent('change', { target: el }));
const sortV = p => p.document.querySelector('input[name="sort"]:checked').value;
const fmt = n => n.toLocaleString('pt-BR'), NV = new Set(meta.cv).size;
const pick = (p, v) => { const r = p.document.querySelector('input[name="who"][value="' + v + '"]'); r.checked = true; change(r); };

/* ---------- 1. / before anything is typed: passages already on the page ---------- */
{ const p = page(); await wait(() => p.cards().length >= 20);
  ok(p.$('sv') && !p.$('sv').classList.contains('on') && !p.$('res').hidden && p.cards().length === 20, '/ at rest shows 20 passages right away');
  ok(p.$('info').textContent === fmt(meta.N) + ' trechos em ' + NV + ' vídeos', 'the count reads "' + p.$('info').textContent + '"');
  const d0 = p.cards().map(dateOf); ok(d0.every((x, i) => i === 0 || d0[i - 1] >= x), 'newest first at rest: ' + d0[0] + ' .. ' + d0.at(-1));
  ok(sortV(p) === 'relevance' && p.document.querySelector('.sortc').classList.contains('auto'), 'nothing typed: "Relevância" stays picked and "Mais recentes" shows as the order in use');
  ok(p.$('lat').hidden && p.$('rnote').hidden && !p.$('one').checked, 'no search time and no note yet; "Um por episódio" off');
  ok(p.document.querySelector('.hyb').textContent.includes('Busca híbrida · palavras + sentido') && !p.document.querySelector('.qrow button'), 'one line "Busca híbrida · palavras + sentido"; no Buscar button');
  ok(!/class="score"/.test(p.cards()[0].innerHTML), 'no relevance badge when nothing is ranked');
  ok(!p.document.querySelector('.msearch') && p.$('form').getAttribute('action') === '/', 'no second search box in the header; the form searches on /');
  const chips = p.document.querySelectorAll('a.try-chip');
  ok(chips.length >= 5 && chips.length <= 7 && chips[0].textContent === 'De onde veio o BIP?', '"Experimente:" has ' + chips.length + ' chips, "De onde veio o BIP?" first');
  ok(!chips.some(c => /otimizar/i.test(c.textContent + c.getAttribute('href'))), 'no "otimizar para aprender" chip: nobody says that phrase in any transcript');
  const c1 = chips[1] && new URL(chips[1].href, ORIGIN).searchParams;
  ok(chips[1] && chips[1].textContent === 'A pirâmide do GC Soares' && c1.get('q') === 'pirâmide GC Soares' && c1.get('sort') === 'oldest' && c1.get('type') === 'live',
    'chip #2 is "A pirâmide do GC Soares", linking "pirâmide GC Soares", oldest first, lives only: ' + (chips[1] && chips[1].getAttribute('href')));
  const c0 = new URL(chips[0].href, ORIGIN).searchParams; ok(c0.get('q') === 'bip' && c0.get('sort') === 'oldest', 'the BIP chip searches "bip", oldest first');
  const whoL = p.document.querySelectorAll('input[name="who"]').map(r => r.closest('label').textContent.replace(/\s+/g, ' ').trim());
  ok(whoL.length === 3 && whoL[0] === 'Qualquer' && whoL[1] === 'Alex ' + fmt(meta.alex.chunks) && whoL[2] === 'Convidados ' + fmt(meta.guest.chunks), '"Quem falou": ' + whoL.join(' | '));
  ok(p.$('whonote').textContent.includes(String(meta.alex.namedVideos)), 'coverage note names the ' + meta.alex.namedVideos + ' videos with named voices');
  const rows = p.$('gf').querySelectorAll('label.gr'); const nums = rows.map(r => +r.querySelector('.n').textContent.replace(/\./g, ''));
  ok(rows.length > 50 && nums.every((x, i) => x > 0 && (i === 0 || nums[i - 1] >= x)), 'guest checklist: ' + rows.length + ' guests with passage counts, most first');
  ok(p.$('gq').getAttribute('placeholder') === 'Buscar convidado…', 'guest name box "Buscar convidado…"');
  p.$('gq').value = 'zzzz'; p.$('gq').dispatchEvent(mkEvent('input')); ok(rows.every(r => r.parentNode.hidden) && !p.document.querySelector('.gnone').hidden, 'a name nobody has hides every row and says so');
  p.$('gq').value = rows[3].querySelector('.gn').textContent.slice(0, 5); p.$('gq').dispatchEvent(mkEvent('input'));
  ok(!rows[3].parentNode.hidden && rows.filter(r => !r.parentNode.hidden).length < rows.length, 'typing part of a name narrows the list');
  /* the BIP chip runs in place */
  const ev = mkEvent('click', { button: 0 }); chips[0].dispatchEvent(ev); ok(ev.defaultPrevented, 'chip click stays on the page');
  ok(await done(p), 'BIP chip runs: ' + p.$('info').textContent.slice(0, 100));
  await wait(() => p.cards().length > 0);
  ok(p.$('q').value === 'bip' && sortV(p) === 'oldest' && p.$('sv').classList.contains('on') && !p.$('res').hidden, 'chip fills the box and the order, results show');
  ok(!p.$('lat').hidden && /^\d+ ms$/.test(p.$('lat').textContent), 'search time shows in the field: ' + p.$('lat').textContent);
  ok(/^\/\?q=bip&sort=oldest/.test(p.urls.at(-1)), 'URL follows the chip: ' + p.urls.at(-1));
  ok(vidOf(p.cards()[0]) === 'AoN2iU5ufSk', 'first BIP card is the origin live (AoN2iU5ufSk, ' + dateOf(p.cards()[0]) + ')');
  ok(p.$('gq').value === '', 'chip clears the guest name box');
}

/* the pyramid chip runs in place: oldest first, starting at the 2026-12-06 live where the pyramid story begins */
{ const p = page('/index.html'); ok(await done(p), 'home ready for the pyramid chip');
  const chip = p.document.querySelectorAll('a.try-chip')[1]; const ev = mkEvent('click', { button: 0 }); chip.dispatchEvent(ev);
  ok(ev.defaultPrevented, 'pyramid chip click stays on the page');
  ok(await done(p), 'pyramid chip runs: ' + p.$('info').textContent.slice(0, 100));
  await wait(() => p.cards().length > 0);
  const u = new URL(p.urls.at(-1), ORIGIN).searchParams;
  ok(p.$('q').value === 'pirâmide GC Soares' && sortV(p) === 'oldest' && u.get('q') === 'pirâmide GC Soares' && u.get('sort') === 'oldest' && u.get('type') === 'live',
    'pyramid chip sets q, sort=oldest and type=live in the box and the URL: ' + p.urls.at(-1));
  const cards = p.cards(), first = cards[0], tc = first && (/class="tc" href="\/v\/[\w-]{11}\/\?t=(\d+)"/.exec(first.innerHTML) || [])[1];
  ok(first && vidOf(first) === 'KGlzOUx8BBo' && dateOf(first) === '2026-12-06' && +tc >= 11760 && +tc <= 11770,
    'first pyramid card is KGlzOUx8BBo (6 dez 2026) at the pyramid pitch: t=' + tc + ', ' + (first && (/<span class="pt">([^<]*)</.exec(first.innerHTML) || [])[1]));
  ok(first && /pirâmide/i.test(first.textContent) && /GC Soares/.test(first.textContent), 'first pyramid card shows the pyramid pitch: ' + (first && first.textContent.replace(/\s+/g, ' ').slice(0, 160)));
  const dates = cards.map(dateOf); ok(cards.length >= 3 && dates.every((d, i) => i === 0 || dates[i - 1] <= d), 'pyramid results run from the oldest to the newest (' + cards.length + ' cards): ' + [...new Set(dates)].join(', '));
}

/* the Capivarafy chip runs in place: oldest first, lives only, starting at the "Capivarify" in the 2025-09-19 live (7761 s) */
{ const p = page('/index.html'); ok(await done(p), 'home ready for the Capivarafy chip');
  const chip = p.document.querySelectorAll('a.try-chip')[2], c2 = chip && new URL(chip.href, ORIGIN).searchParams;
  ok(chip && chip.textContent === 'Capivarafy' && c2.get('q') === 'capivarafy' && c2.get('sort') === 'oldest' && c2.get('type') === 'live', 'chip #3 is "Capivarafy": ' + (chip && chip.getAttribute('href')));
  const ev = mkEvent('click', { button: 0 }); chip.dispatchEvent(ev); ok(ev.defaultPrevented, 'Capivarafy chip click stays on the page');
  ok(await done(p), 'Capivarafy chip runs: ' + p.$('info').textContent.slice(0, 100)); await wait(() => p.cards().length > 0);
  const u = new URL(p.urls.at(-1), ORIGIN).searchParams;
  ok(p.$('q').value === 'capivarafy' && sortV(p) === 'oldest' && u.get('q') === 'capivarafy' && u.get('sort') === 'oldest' && u.get('type') === 'live', 'Capivarafy chip sets q, sort=oldest and type=live in the box and the URL: ' + p.urls.at(-1));
  const cards = p.cards(), first = cards[0], tc = first && (/class="tc" href="\/v\/[\w-]{11}\/\?t=(\d+)"/.exec(first.innerHTML) || [])[1];
  ok(first && vidOf(first) === 'LqrQeclYYqE' && dateOf(first) === '2025-09-19' && +tc >= 7700 && +tc <= 7790 && /Capivarify/.test(first.textContent), 'first Capivarafy card is LqrQeclYYqE (19 set 2025) at the "Capivarify": t=' + tc + ', ' + (first && first.textContent.replace(/\s+/g, ' ').slice(0, 140)));
  const dates = cards.map(dateOf); ok(cards.length >= 5 && dates.every((d, i) => i === 0 || dates[i - 1] <= d), 'Capivarafy results run from the oldest to the newest (' + cards.length + ' cards): ' + [...new Set(dates)].join(', '));
  ok(/<mark>Capivar(ify|afy|afi|ifi)[^<]*<\/mark>/i.test(first.innerHTML), 'the matching spelling is highlighted in the first card'); }

/* ---------- 2. a keyword search: cards, more, player, Contexto ---------- */
{ const p = page('/index.html', { search: '?q=empreender&mode=keyword' }); ok(await done(p), 'keyword search finishes: ' + p.$('info').textContent.slice(0, 90));
  await wait(() => p.cards().length >= 20); const out = p.$('out'); ok(p.cards().length === 20, 'first page shows 20 quote cards (' + p.cards().length + ')');
  const h = p.cards()[0].innerHTML;
  ok(/class="play" data-vid="[\w-]{11}" data-t="\d+"/.test(h) && /<span class="pp"><svg[^]*?<span class="pt">\d+:\d\d<\/span><\/span><\/button>/.test(h), 'card has ▶ mm:ss play pill');
  ok(/<blockquote><p>.*<mark>/.test(h), 'card quote highlights the match');
  ok(/<a class="tc" href="\/v\/[\w-]{11}\/\?t=\d+">/.test(h), 'card links the episode at ?t=');
  ok(/<time class="d" datetime="\d{4}-\d\d-\d\d">/.test(h), 'card carries the episode date');
  ok(/class="ctxb" aria-expanded="false">Contexto</.test(h), 'card has Contexto button');
  ok(/<a class="yt" href="https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&amp;t=\d+s" target="_blank" rel="noopener">YouTube <span aria-hidden="true">↗<\/span><\/a>/.test(h), 'card has a YouTube ↗ link at the same second');
  const v0 = vidOf(p.cards()[0]); ok(h.includes('<a class="chat" href="/pergunte/?ep=' + v0 + '">Conversar com este episódio</a>'), 'card has "Conversar com este episódio" to /pergunte/?ep=' + v0);
  const sc = p.cards().map(c => (/class="score"[^>]*>([\d,]+)</.exec(c.innerHTML) || [])[1]).map(x => x && +x.replace(',', '.'));
  ok(sc[0] === 1 && sc.every((x, i) => typeof x === 'number' && x > 0 && x <= 1 && (i === 0 || sc[i - 1] >= x)), 'relevance badges from 1,00 down: ' + sc.slice(0, 4).join(' '));
  ok(!p.$('more').hidden, 'Mais trechos visible');
  const n0 = p.cards().length; p.$('more').click(); await wait(() => p.cards().length > n0); ok(p.cards().length === n0 + 20, 'Mais trechos adds 20 (' + p.cards().length + ')');
  const c0 = p.cards()[0], b0 = c0.querySelector('button.play'); b0.click(); const mp = p.$('mp');
  ok(mp && !mp.hidden && p.document.body.classList.contains('mp-on'), 'tap ▶ opens one floating player');
  ok(mp.querySelector('.mp-v').innerHTML.includes('youtube-nocookie.com/embed/' + b0.dataset.vid + '?start=' + b0.dataset.t), 'player starts at the card second');
  const b5 = p.cards()[5].querySelector('button.play'); b5.click();
  ok(p.document.querySelectorAll('#mp').length === 1 && mp.querySelector('.mp-v').innerHTML.includes(b5.dataset.vid + '?start=' + b5.dataset.t), 'second tap reuses the same player');
  const bq = p.cards()[2].querySelector('blockquote'); bq.dispatchEvent(mkEvent('click', { target: bq })); const b2 = p.cards()[2].querySelector('button.play');
  ok(mp.querySelector('.mp-v').innerHTML.includes(b2.dataset.vid + '?start=' + b2.dataset.t), 'a tap on the quote itself plays it');
  (p.document._h.keydown || []).forEach(f => f({ key: 'Escape' })); ok(mp.hidden && !p.document.body.classList.contains('mp-on'), 'Escape closes the player');
  const cb = c0.querySelector('button.ctxb'); cb.click(); const box = c0.querySelector('.ctx'); await wait(() => box.innerHTML.length > 0);
  ok(cb.getAttribute('aria-expanded') === 'true' && !box.hidden && /class="cl in"><button type="button" class="tl" data-vid="[\w-]{11}" data-t="\d+"/.test(box.innerHTML), 'Contexto opens lines with tappable seconds');
  ok(/Abrir a transcrição completa/.test(box.innerHTML), 'Contexto links the full transcript');
  ok(out.querySelectorAll('li.mom').length === p.cards().length, 'every result is a quote card');
}

/* ---------- 3. order and period from the URL ---------- */
{ const p = page('/index.html', { search: '?q=bip&sort=newest' }); ok(await done(p), 'newest: ' + p.$('info').textContent.slice(0, 80)); await wait(() => p.cards().length > 0);
  const d = p.cards().map(dateOf); ok(sortV(p) === 'newest' && d.every((x, i) => i === 0 || d[i - 1] >= x), 'newest first by card dates: ' + d[0] + ' .. ' + d.at(-1)); }
{ const p = page('/index.html', { search: '?q=empreender&mode=keyword&period=2025' }); ok(await done(p), 'period=2025: ' + p.$('info').textContent.slice(0, 110)); await wait(() => p.cards().length > 0);
  const d = p.cards().map(dateOf); ok(p.$('period').value === '2025' && d.length > 0 && d.every(x => x.startsWith('2025-')), 'every card is from 2025 (' + d.length + ')');
  ok(!/class="score"/.test(p.cards()[0].innerHTML) || sortV(p) === 'relevance', 'badges only when ranked by relevance'); }
{ const p = page('/index.html', { search: '?q=empreender&mode=keyword&one=1' }); ok(await done(p), 'Um por episódio: ' + p.$('info').textContent.slice(0, 80)); await wait(() => p.cards().length > 0);
  const v = p.cards().map(vidOf); const nv = +p.$('info').textContent.match(/em ([\d.]+) vídeo/)[1].replace(/\./g, ''), nt = +p.$('info').textContent.match(/^([\d.]+)/)[1].replace(/\./g, '');
  ok(p.$('one').checked && new Set(v).size === v.length && nt === nv, 'one=1 restores the toggle, one passage per episode (' + nt + ' in ' + nv + ' videos)');
  p.$('one').checked = false; change(p.$('one')); await wait(() => !/one=1/.test(p.urls.at(-1) || 'one=1'));
  ok(!/one=1/.test(p.urls.at(-1)) && +p.$('info').textContent.match(/^([\d.]+)/)[1].replace(/\./g, '') > nt, 'turning it off brings every passage back and drops one=1 from the URL'); }
{ const now = new Date('2026-12-12T12:00:00Z'); const p = page(); await new Promise(r => setTimeout(r, 200));
  const r = p.ctx.GC.periodRange; ok(JSON.stringify(r('1m', now)) === '["2026-11-12",""]' && JSON.stringify(r('6m', now)) === '["2026-06-12",""]' && JSON.stringify(r('1y', now)) === '["2025-12-12",""]' && JSON.stringify(r('2024', now)) === '["2024-01-01","2024-12-31"]' && r('x', now) === null, 'periods: last month, 6 months, year, a calendar year'); }
{ const p = page('/index.html', { search: '?q=bip&sort=oldest&type=live' }); ok(await done(p), 'a shared BIP link restores itself'); await wait(() => p.cards().length > 0);
  ok(p.$('type').value === 'live' && sortV(p) === 'oldest' && vidOf(p.cards()[0]) === 'AoN2iU5ufSk', 'restored: lives, oldest first, origin card first'); }

/* ---------- 4. Quem falou ---------- */
{ const p = page('/index.html', { search: '?q=empreender&mode=keyword&who=alex' }); ok(await done(p), 'Alexandre only: ' + p.$('info').textContent.slice(0, 110)); await wait(() => p.cards().length > 0);
  const w = p.cards().map(whoOf); ok(w.length > 0 && w.every(x => x === 'Alexandre Dubugras'), 'every card speaker is Alexandre (' + w.length + ')');
  ok(p.$('fn').textContent === '1', '"Filtros" counts the filter'); }
{ const p = page('/index.html', { search: '?q=empreender&mode=keyword&who=1' }); await done(p); ok(p.document.querySelector('input[name="who"]:checked').value === 'alex', 'older links with who=1 still mean Alexandre'); }
{ const p = page('/index.html', { search: '?q=empreender&mode=keyword&who=guest' }); ok(await done(p), 'guests only: ' + p.$('info').textContent.slice(0, 110)); await wait(() => p.cards().length > 0);
  const labels = new Set(meta.guest.labels), w = p.cards().map(whoOf); ok(w.length > 0 && w.every(x => labels.has(x) && x !== 'Alexandre Dubugras'), 'every card speaker is a named guest voice (' + [...new Set(w)].slice(0, 3).join(', ') + ')'); }
{ const p = page('/index.html', { search: '?q=empreender&mode=keyword' }); await done(p); await wait(() => p.cards().length > 0);
  const total = +(/^([\d.]+) trecho/.exec(p.$('info').textContent) || [0, '0'])[1].replace(/\./g, '');
  const na = +p.document.querySelector('.fwho .n[data-who="alex"]').textContent.replace(/\./g, ''), ng = +p.document.querySelector('.fwho .n[data-who="guest"]').textContent.replace(/\./g, '');
  ok(total > 0 && na > 0 && ng > 0 && na < total && ng < total && na < meta.alex.chunks, 'live counts for this search: ' + total + ' in all, ' + na + ' Alexandre, ' + ng + ' guests');
  pick(p, 'alex'); await wait(() => /who=alex/.test(p.urls.at(-1) || '') && +p.$('info').textContent.match(/^([\d.]+)/)[1].replace(/\./g, '') === na); await wait(() => p.cards().length > 0);
  ok(+p.$('info').textContent.match(/^([\d.]+)/)[1].replace(/\./g, '') === na && p.cards().every(c => whoOf(c) === 'Alexandre Dubugras'), 'picking Alexandre narrows to the ' + na + ' passages it counted');
  ok(/who=alex/.test(p.urls.at(-1)), 'URL carries who=alex');
  pick(p, ''); await wait(() => !/who=/.test(p.urls.at(-1))); ok(!/who=/.test(p.urls.at(-1)) && +p.$('info').textContent.match(/^([\d.]+)/)[1].replace(/\./g, '') === total, '"Qualquer" clears it from the URL and brings the ' + total + ' back');
}

/* ---------- 5. Convidado checklist ---------- */
{ const p = page('/index.html', { search: '?q=empreender&mode=keyword' }); await done(p); await wait(() => p.cards().length > 0);
  const rows = p.$('gf').querySelectorAll('label.gr').filter(r => !r.parentNode.hidden), g = rows[0].querySelector('input').value, gn = +rows[0].querySelector('.n').textContent.replace(/\./g, '');
  ok(rows.length > 0 && gn > 0, 'checklist re-counts for this search: ' + g + ' ' + gn);
  const b = rows[0].querySelector('input'); b.checked = true; change(b); await wait(() => +p.$('info').textContent.match(/^([\d.]+)/)[1].replace(/\./g, '') === gn); await wait(() => p.cards().length > 0);
  const vids = p.cards().map(vidOf); ok(vids.length > 0 && vids.every(v => vguests.get(v).includes(g)), 'ticking ' + g + ' keeps only their episodes (' + vids.length + ' cards)');
  ok(+p.$('info').textContent.match(/^([\d.]+)/)[1].replace(/\./g, '') === gn, 'and the number matches its row (' + gn + ')');
  ok(p.$('gfc').textContent === '1' && new URL(ORIGIN + p.urls.at(-1)).searchParams.getAll('guest').includes(g), '"Convidado" shows 1 and the URL carries guest=');
}
{ const cat0 = cat.videos.find(v => (v.guests || []).some(x => x.name !== 'Alexandre Dubugras')); const g = cat0.guests.find(x => x.name !== 'Alexandre Dubugras').name;
  const p = page('/index.html', { search: '?g=' + encodeURIComponent(g) }); ok(await done(p), 'older ?g= links and no words: ' + p.$('info').textContent.slice(0, 100)); await wait(() => p.cards().length > 0);
  const vids = p.cards().map(vidOf), d = p.cards().map(dateOf);
  ok(vids.every(v => vguests.get(v).includes(g)) && d.every((x, i) => i === 0 || d[i - 1] >= x), 'a guest with no words lists their passages, newest first (' + g + ')');
  ok(p.$('gf').querySelectorAll('input').some(b => b.value === g && b.checked), 'their row is ticked'); }

/* ---------- 6. typing searches as you go; clearing goes back to rest ---------- */
{ const p = page('/index.html', { narrow: true }); await new Promise(r => setTimeout(r, 200));
  p.$('q').value = 'investimento'; p.$('q').dispatchEvent(mkEvent('input')); await wait(() => p.urls.at(-1) === '/?q=investimento', 3000); ok(await done(p), 'typing runs the search: ' + p.$('info').textContent.slice(0, 80));
  ok(p.urls.at(-1) === '/?q=investimento', 'URL follows the words: ' + p.urls.at(-1));
  ok(p.$('ftog').getAttribute('aria-expanded') === 'false', '"Filtros" starts folded'); p.$('ftog').click(); ok(p.$('sv').classList.contains('fopen') && p.$('ftog').getAttribute('aria-expanded') === 'true', '"Filtros" unfolds the filters');
  p.$('q').value = ''; p.$('q').dispatchEvent(mkEvent('input')); await wait(() => !p.$('sv').classList.contains('on') && p.$('info').textContent.startsWith(fmt(meta.N)));
  ok(!p.$('sv').classList.contains('on') && p.urls.at(-1) === '/' && p.$('info').textContent.startsWith(fmt(meta.N)) && p.cards().length === 20 && p.$('lat').hidden, 'an empty box goes back to every passage, newest first');
  const w0 = p.document.querySelector('.fwho .n[data-who="alex"]').textContent; ok(+w0.replace(/\./g, '') === meta.alex.chunks, 'archive counts come back at rest (' + w0 + ')'); }

/* ---------- 6b. Período and Tipo count on "Filtros" ---------- */
{ const p = page('/index.html', { search: '?q=empreender&mode=keyword' }); await done(p); ok(p.$('fn').textContent === '', '"Filtros" shows no count with nothing set');
  p.$('period').value = '2025'; change(p.$('period')); await done(p); ok(p.$('fn').textContent === '1', '"Filtros" counts Período');
  p.$('type').value = 'live'; change(p.$('type')); await done(p); ok(p.$('fn').textContent === '2', 'and Tipo');
  ok(/period=2025/.test(p.urls.at(-1) || '') && /type=live/.test(p.urls.at(-1) || ''), 'both stay in the URL'); }
/* ---------- 7. Compartilhar ---------- */
{ const p = page('/index.html', { search: '?q=bip&sort=oldest&type=live' }); await done(p);
  p.$('share').click(); await wait(() => p.clip.length > 0, 2000);
  ok(p.clip[0] === ORIGIN + '/?q=bip&sort=oldest&type=live', 'desktop: copies the exact search link: ' + p.clip[0]);
  await wait(() => p.$('toast'), 2000); ok(p.$('toast') && p.$('toast').textContent === 'Link copiado', 'and says "Link copiado"'); }
{ const p = page('/index.html', { search: '?q=empreender&who=guest', coarse: true }); await done(p);
  p.$('share').click(); await wait(() => p.shared.length > 0, 2000);
  ok(p.shared[0] && p.shared[0].url === ORIGIN + '/?q=empreender&who=guest' && !p.clip.length, 'phone: opens the share sheet with the same link'); }

/* ---------- 8. /busca/ is the same view ---------- */
{ const html = fs.readFileSync(PUB + '/busca/index.html', 'utf8');
  ok(/<link rel="canonical" href="[^"]*\/">/.test(html) && /id="sv"/.test(html) && /class="try-chip"/.test(html), '/busca/ renders the same view, canonical to /');
  const p = page('/busca/index.html', { search: '?q=empreender&mode=keyword&who=alex', pathname: '/busca/' }); ok(await done(p), '/busca/?q=…&who=alex still works: ' + p.$('info').textContent.slice(0, 80));
  await wait(() => p.cards().length > 0); ok(p.cards().every(c => whoOf(c) === 'Alexandre Dubugras'), 'with the same filters');
  p.$('share').click(); await wait(() => p.clip.length > 0, 2000); ok(p.clip[0] === ORIGIN + '/?q=empreender&who=alex&mode=keyword', 'and shares the link on /'); }

/* ---------- 9. "Filtros" as a bottom sheet on phones, and the active filters as removable chips ---------- */
const num = p => +((p.$('info').textContent.match(/^([\d.]+)/) || [0, '0'])[1].replace(/\./g, ''));
const chipL = p => p.$('fchips').querySelectorAll('.fchip-l').map(x => x.textContent);
const chipB = (p, l) => p.$('fchips').querySelectorAll('button.fchip').find(b => (b.querySelector('.fchip-l') || {}).textContent === l);
const esc = () => ({ key: 'Escape', preventDefault() {} });
{ const p = page('/index.html', { search: '?q=bip&sort=oldest&type=live', narrow: true }); ok(await done(p), 'phone: the shared BIP link runs'); await wait(() => p.cards().length > 0);
  const sv = p.$('sv'), filt = p.$('filt'), root = p.document.documentElement, ftog = p.$('ftog'), shut = () => !sv.classList.contains('fopen') && p.$('fback').hidden && !root.classList.contains('fsheet-lock') && !filt.hasAttribute('role') && !filt.hasAttribute('aria-modal') && !filt.hasAttribute('aria-labelledby') && ftog.getAttribute('aria-expanded') === 'false';
  ok(filt.tagName === 'ASIDE' && shut(), 'closed sheet: no dialog role, no backdrop, no scroll lock');
  ok(!p.$('fchips').hidden && chipL(p).join('|') === 'Lives' && chipB(p, 'Lives').getAttribute('aria-label') === 'Remover filtro: Lives', 'the Tipo filter shows as one chip "Lives ×" (aria-label "Remover filtro: Lives")');
  ftog.click();
  ok(sv.classList.contains('fopen') && ftog.getAttribute('aria-expanded') === 'true' && filt.getAttribute('role') === 'dialog' && filt.getAttribute('aria-modal') === 'true' && filt.getAttribute('aria-labelledby') === 'fsh-t' && p.$('fsh-t').textContent === 'Filtros', '"Filtros" opens the sheet as a modal dialog labelled "Filtros"');
  ok(!p.$('fback').hidden && root.classList.contains('fsheet-lock'), 'the dim backdrop shows and the page behind is locked');
  ok(p.document.activeElement === p.$('fclose') && p.$('fclose').getAttribute('aria-label') === 'Fechar filtros', 'the focus moves into the sheet, on "Fechar filtros"');
  const n0 = num(p); ok(n0 > 0 && p.$('fsee').textContent === 'Ver ' + fmt(n0) + ' trecho' + (n0 === 1 ? '' : 's'), 'the footer button reads "' + p.$('fsee').textContent + '"');
  ok(!p.$('fclear').disabled, 'Limpar is on with a filter set');
  p.$('fclose').click(); ok(shut() && p.document.activeElement === ftog, 'the × closes it, unlocks the page and gives the focus back to "Filtros"');
  ftog.click(); p.$('fback').click(); ok(shut() && p.document.activeElement === ftog, 'a tap on the backdrop closes it');
  ftog.click(); (p.document._h.keydown || []).forEach(f => f(esc())); ok(shut() && p.document.activeElement === ftog, 'Escape closes it');
  ftog.click(); p.$('fsee').click(); ok(shut() && p.document.activeElement === ftog, '"Ver N trechos" closes it');
  ftog.click(); ftog.click(); ok(shut(), '"Filtros" again closes it too');
  /* filters picked inside the sheet show as chips at once */
  ftog.click(); pick(p, 'alex'); await done(p);
  const row = p.$('gf').querySelectorAll('label.gr').find(r => !r.parentNode.hidden), g = row && row.querySelector('input').value;
  if (row) { const b = row.querySelector('input'); b.checked = true; change(b); await done(p); }
  ok(!!g && chipL(p).join('|') === 'Só Alexandre|Lives|' + g && p.$('fn').textContent === '3' && !!p.$('fchips').querySelector('.fchip-all'), 'chips follow the sheet: ' + chipL(p).join(' × ') + ' ×, plus "Limpar filtros"');
  p.$('period').value = '1y'; change(p.$('period')); await done(p); ok(chipL(p).includes('Último ano'), 'Período shows as "Último ano"');
  ok(sv.classList.contains('fopen'), 'the sheet stays open while filters change');
  /* a chip removes only its own filter */
  chipB(p, g).click(); await done(p);
  ok(!chipL(p).includes(g) && !p.$('gf').querySelectorAll('input').some(b => b.checked) && !/guest=/.test(p.urls.at(-1)), 'the guest chip unticks ' + g + ' and drops guest= from the URL');
  chipB(p, 'Só Alexandre').click(); await done(p);
  ok(p.document.querySelector('input[name="who"]:checked').value === '' && !/who=/.test(p.urls.at(-1)) && chipL(p).join('|') === 'Último ano|Lives', '"Só Alexandre ×" sets Quem falou back to Qualquer, other chips stay');
  /* Limpar: every filter off, the count and the chips follow, the words and the order stay */
  p.$('fclear').click(); await done(p); await wait(() => num(p) > 0);
  ok(p.$('fchips').hidden && chipL(p).length === 0 && p.$('fn').textContent === '' && p.$('fclear').disabled, 'Limpar clears every filter: no chips, no count on "Filtros", Limpar off');
  ok(p.$('type').value === '' && p.$('period').value === '' && p.urls.at(-1) === '/?q=bip&sort=oldest' && p.$('q').value === 'bip', 'the URL keeps the words and the order: ' + p.urls.at(-1));
  ok(num(p) > n0 && p.$('fsee').textContent === 'Ver ' + fmt(num(p)) + ' trechos', 'more passages without the filters (' + num(p) + ' > ' + n0 + '), and the button says so');
  ok(p.document.activeElement === p.$('fsee'), 'the focus moves to "Ver N trechos" after Limpar');
  /* opened on a phone, then the window grows to desktop: no backdrop and no scroll lock are left behind */
  p.mqs.narrow = false; p.mqH.forEach(f => f({})); ok(shut(), 'resizing to desktop closes the sheet and unlocks the page'); }
{ const p = page('/index.html', { search: '?q=empreender&mode=keyword&who=alex&type=episode', narrow: true }); await done(p);
  ok(chipL(p).join('|') === 'Só Alexandre|Episódios', 'chips from the URL: ' + chipL(p).join(' | '));
  const chip = p.document.querySelectorAll('a.try-chip')[0]; chip.dispatchEvent(mkEvent('click', { button: 0 })); await done(p);
  ok(chipL(p).join('|') === 'Lives' && !p.$('fchips').querySelector('.fchip-all'), 'an "Experimente:" chip resets the chips to its own filter: ' + chipL(p).join('|')); }
{ const p = page('/index.html', { search: '?q=bip&sort=oldest&type=live' }); ok(await done(p), 'desktop: the BIP link runs'); const n1 = num(p);
  p.$('ftog').click(); ok(!p.$('sv').classList.contains('fopen') && !p.$('filt').hasAttribute('role') && p.$('fback').hidden && !p.document.documentElement.classList.contains('fsheet-lock'), 'desktop: no sheet, no backdrop, no lock (the filters are the left column)');
  ok(chipL(p).join('|') === 'Lives', 'desktop shows the "Lives" chip too');
  chipB(p, 'Lives').click(); await done(p); await wait(() => num(p) > n1);
  ok(p.$('type').value === '' && p.urls.at(-1) === '/?q=bip&sort=oldest' && p.$('fchips').hidden && num(p) > n1, 'one tap on "Lives ×" removes it: ' + p.urls.at(-1) + ', ' + num(p) + ' passages');
  ok(p.document.activeElement === p.$('q'), 'with no chip left the focus goes to the search field'); }


/* ---------- a "quoted phrase" no passage has word for word: say so, truthfully ---------- */
{ const Q = '"otimizar para aprender"', NOTE = 'Nenhum trecho tem a frase exata “otimizar para aprender”.';
  /* hybrid, the search by meaning finds nothing: only the exact-phrase notice, no promise of passages by meaning, no "todas as palavras" */
  { const p = page('/index.html', { search: '?q=' + encodeURIComponent(Q) }); ok(await done(p), 'a quoted phrase nobody says: the search finishes');
    ok(p.$('rnote').textContent.includes(NOTE) && !/pelo sentido/.test(p.$('rnote').textContent) && !/todas as palavras/.test(p.$('rnote').textContent) && !p.$('rnote').hidden, 'no meaning results: "' + p.$('rnote').textContent.trim() + '"'); }
  /* hybrid, the search by meaning fills the list: the notice says those are by meaning (the cards are marked "pelo sentido") */
  { const p = page('/index.html', { search: '?q=' + encodeURIComponent(Q) }); p.ctx.GC.semLocal = async () => [{ id: 100, score: .9 }, { id: 2000, score: .8 }, { id: 20000, score: .7 }];
    ok(await done(p) && await wait(() => p.cards().length >= 3), 'with passages by meaning the list fills');
    const t = p.$('rnote').textContent;
    ok(p.cards().length >= 3 && t.includes(NOTE + ' Mostrando trechos parecidos pelo sentido.') && !/todas as palavras/.test(t), 'the notice sits above the meaning results: "' + t.trim() + '"');
    ok(p.cards().every(li => /pelo sentido/.test(li.innerHTML)), 'and every card is marked "pelo sentido"'); }
  /* oldest first (keyword-only pool): the same notice, no meaning part */
  { const p = page('/index.html', { search: '?q=' + encodeURIComponent(Q) + '&sort=oldest' }); await done(p);
    ok(p.$('rnote').textContent.includes(NOTE) && !/pelo sentido/.test(p.$('rnote').textContent), 'oldest first: the notice is there too, without the meaning part'); }
  /* keyword-only mode */
  { const p = page('/index.html', { search: '?q=' + encodeURIComponent(Q) + '&mode=keyword' }); await done(p);
    ok(p.$('rnote').textContent.includes(NOTE) && !/pelo sentido/.test(p.$('rnote').textContent), 'keyword mode: the notice says the phrase was not found'); }
  /* two phrases */
  { const p = page('/index.html', { search: '?q=' + encodeURIComponent('"otimizar para aprender" "zzqx wvk"') }); await done(p);
    ok(/Nenhum trecho tem todas estas frases exatas: “otimizar para aprender”, “zzqx wvk”\./.test(p.$('rnote').textContent), 'two quoted phrases: both are named'); }
  /* the phrase is escaped: it never becomes markup */
  { const evil = '"<img src=x onerror=alert(1)>"'; const p = page('/index.html', { search: '?q=' + encodeURIComponent(evil) }); await done(p);
    const h = p.$('rnote').innerHTML; ok(h.includes('&lt;img src=x onerror=alert(1)&gt;') && !/<img/i.test(h) && p.$('rnote').querySelectorAll('img').length === 0, 'the quoted text is HTML-escaped in the notice'); }
  /* a quoted phrase that IS said keeps working: results, no notice; and plain searches never show it */
  { const p = page('/index.html', { search: '?q=' + encodeURIComponent('"y combinator"') + '&mode=keyword' }); await done(p);
    ok(p.cards().length > 0 && !/frase exata|frases exatas/.test(p.$('rnote').textContent), 'a quoted phrase that is said ("y combinator"): passages, no notice (' + p.cards().length + ' cards)');
    ok(p.cards().every(li => /combinator/i.test(li.innerHTML)), 'and every card has the phrase'); }
  { const p = page('/index.html', { search: '?q=' + encodeURIComponent('otimizar para aprender') }); await done(p);
    ok(!/frase exata|frases exatas/.test(p.$('rnote').textContent), 'the same words without quotes: no exact-phrase notice'); }
  /* typing it into the box and pressing Enter shows it, and clearing the box takes it away */
  { const p = page('/index.html'); await wait(() => p.cards().length >= 20); p.$('q').value = Q; p.$('form').dispatchEvent(mkEvent('submit', { target: p.$('form') })); await done(p);
    ok(p.$('rnote').textContent.includes(NOTE), 'typed in the box + Enter: the notice shows');
    p.$('q').value = 'y combinator'; p.$('form').dispatchEvent(mkEvent('submit', { target: p.$('form') })); await done(p); await wait(() => !/frase exata/.test(p.$('rnote').textContent));
    ok(!/frase exata/.test(p.$('rnote').textContent), 'a new search without quotes clears the notice'); }
}


// Search-card snippets: when a long passage is cropped to ~40 words around the match, the card starts at the start of a nearby sentence
// and its time (▶ pill, episode link, YouTube link) is moved to where the shown text starts, by linear interpolation inside that segment,
// 2 s earlier. Cards whose text starts at the window's first word keep the segment start.
{
  const meta2 = JSON.parse(fs.readFileSync(PUB + '/data/search/meta.json', 'utf8'));
  const chunkSegs = id => JSON.parse(fs.readFileSync(PUB + '/data/chunks/' + Math.floor(id / meta2.B) + '.json', 'utf8'))[id % meta2.B][1];
  const loadAll = async p => { await done(p); await wait(() => p.cards().length > 0);
    for (let k = 0; k < 60; k++) { if (p.$('more').hidden) break; const n = p.cards().length; p.$('more').click(); await wait(() => p.cards().length > n, 5000); } };
  const cardInfo = li => { const h = li.innerHTML; return { id: +li.dataset.id, t: +/class="play" data-vid="[\w-]{11}" data-t="(\d+)"/.exec(h)[1],
    pill: /class="pt">([^<]+)</.exec(h)[1], ep: +(/class="tc" href="\/v\/[\w-]{11}\/\?t=(\d+)"/.exec(h) || [])[1], yt: +(/&amp;t=(\d+)s"/.exec(h) || [])[1],
    q: li.querySelector('blockquote p').textContent.replace(/\s+/g, ' ').trim(), marks: li.querySelectorAll('blockquote mark').length }; };
  const linksAgree = (p, c) => c.ep === c.t && c.yt === c.t && c.pill === p.ctx.GC.hms(c.t);
  const bodyWords = q => q.replace(/^… /, '').replace(/ …$/, '').split(' ').length;
  const SENT = /[.?!]["')\]\u201d\u2019]*$/;
  const p = page('/index.html', { search: '?q=GC+Soares&mode=keyword' }); await loadAll(p);
  const C = new Map(p.cards().map(li => { const c = cardInfo(li); return [c.id, c]; }));

  /* the real case: KGlzOUx8BBo, chunk 7847, one 29 s segment 10359.5 → 10388.6 (92 words) followed by the next one */
  const segs = chunkSegs(7847), c = C.get(7847);
  ok(segs.length === 2 && segs[0][0] === 10359.5 && segs[1][0] === 10388.6 && segs[0][1].split(/\s+/).length === 92, 'KGlzOUx8BBo chunk 7847: segment 10359.5–10388.6 with 92 words, next segment at 10388.6');
  const words = segs.map(s => s[1].replace(/>>/g, '—')).join(' ').split(/\s+/).filter(Boolean);
  const mi = words.findIndex(w => /^GC$/.test(w)), a0 = Math.max(0, mi - 12);
  ok(words.length === 187 && mi === 55 && a0 === 43 && words[a0] === 'com', 'before: the 40-word window started at word ' + a0 + ' ("' + words[a0] + '"), 12 words before the match');
  const a = a0 + 3;
  ok(words[a] === 'Negócio' && SENT.test(words[a - 1]) && words[a - 1] === 'bro.', 'sentence snap: "bro." ends a sentence 3 words after, so the window starts at "Negócio"');
  const exp = Math.floor(segs[0][0] + (a / 92) * (segs[1][0] - segs[0][0]) - 2);
  ok(c && c.q.startsWith('… Negócio é arrumar. Porra, mano, tô sentindo que o GC Soares') && !/com nada/.test(c.q), 'card text now opens at the sentence: "' + (c ? c.q.slice(0, 60) : '') + '"');
  ok(c && bodyWords(c.q) === 40, 'card stays compact: ' + (c ? bodyWords(c.q) : 0) + ' words');
  ok(c && c.t === exp && c.t === 10372, 'interpolated time ' + exp + ' s (2:52:52), was 10359 (2:52:39); card shows ' + (c && c.t));
  ok(c && c.pill === '2:52:52' && linksAgree(p, c), 'pill "' + (c && c.pill) + '", episode ?t=' + (c && c.ep) + ' and YouTube &t=' + (c && c.yt) + 's all use it');
  ok(c && c.marks > 0 && /<mark>GC<\/mark>/.test(p.cards().find(li => +li.dataset.id === 7847).innerHTML), 'the matched words are still highlighted');
  /* word timings of the episode (data/words) put "Negócio" at 10372.8 s: the card starts within 2 s before it */
  ok(c && c.t <= 10372.8 && 10372.8 - c.t <= 2.5, 'playback starts ' + (c ? (10372.8 - c.t).toFixed(1) : '?') + ' s before "Negócio" is said (word timings), was 13.3 s');

  /* a = 0: the text starts at the window's first word, so the segment start stays */
  const c73 = C.get(7873), s73 = chunkSegs(7873);
  ok(c73 && !c73.q.startsWith('…') && c73.t === Math.floor(s73[0][0]) && linksAgree(p, c73), 'a=0, no leading …: #' + (c73 && c73.id) + ' keeps the segment start ' + (c73 && c73.t));
  /* the matched segment is the last of its passage, so its end is unknown: interpolation falls back to the segment start */
  const c52 = C.get(7852), s52 = chunkSegs(7852);
  ok(c52 && s52.length === 2 && c52.q.startsWith('… ') && c52.q !== '' && c52.t === Math.floor(s52[1][0]) && c52.t === 10647, 'last segment of a passage (no end known): #' + (c52 && c52.id) + ' falls back to the segment start ' + (c52 && c52.t));
  /* snapping back to a sentence that began in the segment before: the time follows into that segment */
  const c54 = C.get(7854), s54 = chunkSegs(7854);
  ok(c54 && c54.q.startsWith('… Moleque, nem vi, já acho que é golpe.') && c54.t < Math.floor(s54[1][0]) && c54.t >= Math.floor(s54[0][0]) && linksAgree(p, c54), 'text snapped back into the segment before: time ' + (c54 && c54.t) + ' is inside that segment [' + Math.floor(s54[0][0]) + ', ' + s54[1][0] + ')');

  /* every card of keyword searches: rebuilt from the passage the way snip() picks its window, with the matched segment found from the
     highlighted words; then checked for link agreement, size, sentence starts, the interpolated time and unchanged uncropped cards */
  let n = 0, cropped = 0, atStart = 0, snapMiss = 0, timeBad = 0, linkBad = 0, long = 0, lost = 0, movedUncropped = 0, clamped = 0, skipped = 0;
  for (const [s, stems] of [['?q=GC+Soares&mode=keyword', ['gc', 'soar']], ['?q=empreender&mode=keyword', ['empreend']], ['?q=bitcoin&mode=keyword', ['bitcoin']]]) {
    const pp = page('/index.html', { search: s }); await loadAll(pp);
    for (const li of pp.cards()) {
      const k = cardInfo(li), S = chunkSegs(k.id); n++;
      if (!linksAgree(pp, k)) linkBad++;
      if (bodyWords(k.q) > 40) long++;
      const marks = li.querySelectorAll('blockquote mark').map(m => pp.ctx.GC.norm(m.textContent).replace(/[^a-z0-9]/g, ''));
      if (!marks.length) { skipped++; continue; }
      const isMark = w => marks.includes(pp.ctx.GC.norm(w).replace(/[^a-z0-9]/g, ''));
      const best = S.findIndex(x => x[1].split(/\s+/).some(isMark));
      if (best < 0) { skipped++; continue; }
      const win = [S[best - 1], S[best], S[best + 1]].filter(Boolean).filter(x => !S[best][2] || x[2] === S[best][2]);
      let W = [], spans = [];
      for (const x of win) { const ws = x[1].replace(/>>/g, '—').split(/\s+/).filter(Boolean); spans.push({ i: S.indexOf(x), from: W.length, to: W.length + ws.length }); W = W.concat(ws); }
      const body = k.q.replace(/^… /, '').replace(/ …$/, ''), J = W.join(' '), at = J.indexOf(body);
      if (at < 0 || (at > 0 && J[at - 1] !== ' ')) { skipped++; continue; }
      const wi = J.slice(0, at).split(' ').filter(Boolean).length, segT = Math.floor(S[best][0]);
      if (W.length <= 40 || wi === 0) { atStart++; if (k.t !== segT) movedUncropped++; if (k.q.startsWith('… ') && W.length > 40) snapMiss++; continue; }
      cropped++;
      if (!k.q.startsWith('… ')) snapMiss++;
      if (!SENT.test(W[wi - 1])) { let near = false; for (let d = 1; d <= 8; d++) for (const x of [wi - d, wi + d]) if (x > 0 && x < W.length && SENT.test(W[x - 1])) near = true; if (near) snapMiss++; }
      const m2 = W.findIndex(isMark); if (wi > m2) snapMiss++;
      const sp = spans.find(x => wi >= x.from && wi < x.to), st = S[sp.i][0], en = S[sp.i + 1] ? S[sp.i + 1][0] : NaN;
      let e = st;
      if (en > st) { const raw = st + ((wi - sp.from) / (sp.to - sp.from)) * (en - st) - 2; e = Math.max(st, Math.min(Math.floor(en) - 1, Math.floor(raw))); if (raw < st) clamped++; }
      e = Math.floor(e);
      if (k.t !== e) timeBad++;
    }
  }
  ok(n > 1000 && cropped > 300 && atStart > 300, 'checked ' + n + ' keyword cards: ' + cropped + ' cropped inside the passage, ' + atStart + ' starting at the window/segment start, ' + skipped + ' without a keyword highlight in the passage');
  ok(linkBad === 0, 'every card: ▶ pill, /v/<id>/?t= and YouTube &t= carry the same second (' + linkBad + ' differ)');
  ok(long === 0, 'every card stays within 40 words (' + long + ' longer)');
  ok(movedUncropped === 0, 'cards whose text starts at the first word keep the segment start (' + movedUncropped + ' changed)');
  ok(snapMiss === 0, 'cropped cards open at a sentence start when one is within 8 words, never past the match, with a leading … (' + snapMiss + ' missed)');
  ok(timeBad === 0, 'cropped cards use the interpolated time, 2 s before the shown text, inside its segment (' + timeBad + ' differ; ' + clamped + ' held at the segment start by the 2 s lead)');
}

console.log('\n' + (n - fails) + '/' + n + ' PASS'); if (fails) { console.log(fails + ' FAILED'); process.exit(1); } else console.log('ALL PASS');
