// Chronological search test. Part A (Node vm, real src/app.js over public/data): "Mais antigos" / "Mais recentes" sort the FULL
// candidate pool (not just the top-N relevance hits), are strictly chronological, are mirror images, lose no matching chunk
// (brute-force scan of every chunk block) and leave the default relevance ranking untouched. Part B (puppeteer): UI + URL state + mobile.
// Usage (from site-v2, with the site served on :8765): nice -n 19 node test/sort.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const SITE = path.resolve(import.meta.dirname, '..'), PUB = SITE + '/public', BASE = process.env.BASE || 'http://127.0.0.1:8765';
const out = []; const ok = (n, c, d = '') => { out.push((c ? 'PASS ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };
const APP = fs.readFileSync(SITE + '/src/app.js', 'utf8');
const ctx = { window: { addEventListener() {} }, document: { addEventListener() {}, getElementById() { return null; }, documentElement: { setAttribute() {}, removeAttribute() {} } }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  fetch: async u => { const buf = fs.readFileSync(PUB + u); return { ok: true, status: 200, json: async () => JSON.parse(buf.toString('utf8')), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) }; } };
ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(APP, ctx); const GC = ctx.window.GC;
const meta = await GC.meta(), cat = await GC.catalog(); const rj = f => JSON.parse(fs.readFileSync(PUB + f, 'utf8'));
const blocks = []; for (let b = 0; b * meta.B < meta.N; b++) blocks.push(rj('/data/chunks/' + b + '.json'));
const rec = id => blocks[Math.floor(id / meta.B)][id % meta.B]; const vidOf = id => meta.vids[meta.cv[id]]; const dateOf = id => (cat.byId[vidOf(id)] || {}).date || '';
const t0 = id => rec(id)[1][0][0];
const strict = (list, sgn) => list.every((h, i) => { if (!i) return true; const a = list[i - 1].id, b = h.id; const ka = [dateOf(a), meta.cv[a], t0(a)], kb = [dateOf(b), meta.cv[b], t0(b)];
  for (let k = 0; k < 3; k++) if (ka[k] !== kb[k]) return (ka[k] < kb[k] ? 1 : -1) * sgn > 0; return a !== b; });
for (const q of ['bip', 'build in public', 'investidor', '"código de barras"', 'primeira rodada']) {
  const kw = await GC.kwSearch(q, { pool: true }), def = await GC.kwSearch(q, {});
  const old = await GC.chronoSort(kw.hits, 'oldest'), nw = await GC.chronoSort(kw.hits, 'newest');
  ok('"' + q + '": pool (' + kw.hits.length + ') contains the top-5 relevance hits', q === 'build in public' || def.hits.slice(0, 5).every(h => kw.hits.some(x => x.id === h.id)));
  ok('"' + q + '": Mais antigos strictly chronological (date, then timestamp)', strict(old, 1), old.length + ' chunks');
  ok('"' + q + '": Mais recentes strictly reverse-chronological', strict(nw, -1));
  ok('"' + q + '": newest is the exact mirror of oldest', old.map(h => h.id).reverse().join() === nw.map(h => h.id).join());
  if (q === 'investidor') ok('"' + q + '": pool is larger than the 300-hit relevance cap (recall beyond top-N)', kw.hits.length > def.hits.length || def.hits.length < 300, kw.hits.length + ' vs ' + def.hits.length);
}
// recall: single-word pool == brute-force scan of every chunk's text
for (const [q, rx] of [['bip', /(^|[^a-z0-9])bips?($|[^a-z0-9])/], ['barcode', /(^|[^a-z0-9])barcodes?($|[^a-z0-9])/]]) {
  const want = new Set(); blocks.forEach((b, bi) => b.forEach((r, i) => { if (rx.test(GC.norm(r[1].map(s => s[1]).join(' ')))) want.add(bi * meta.B + i); }));
  const got = new Set((await GC.kwSearch(q, { pool: true })).hits.map(h => h.id)); const miss = [...want].filter(i => !got.has(i));
  ok('recall "' + q + '": every chunk containing the word is in the pool, and nothing else', miss.length === 0 && want.size > 0 && got.size === want.size, want.size + ' chunks by brute force, ' + got.size + ' in pool, missing ' + miss.length);
}
// the BIP use case
const bip = await GC.chronoSort((await GC.kwSearch('bip', { pool: true })).hits, 'oldest'); const txt = h => rec(h.id)[1].map(s => s[1]).join(' ');
const origin = bip.find(h => vidOf(h.id) === 'AoN2iU5ufSk' && /bipar|aparelhinho|faz bip/i.test(txt(h)));
ok('"bip" oldest list reaches the 2025-09-23 live where "bipar / código de barras" is first explained', !!origin && dateOf(origin.id) === '2025-09-23', origin ? 'chunk at ' + GC.hms(t0(origin.id)) : '');
const firstSep = bip.find(h => dateOf(h.id) >= '2025-09-01');
ok('first "bip" chunk since Sept 2025 is that live (2025-09-23)', vidOf(firstSep.id) === 'AoN2iU5ufSk', dateOf(firstSep.id) + ' ' + vidOf(firstSep.id));
ok('filters still apply to the pool (type=live)', (await GC.kwSearch('bip', { pool: true, type: 'live' })).hits.every(h => meta.vtype[meta.cv[h.id]] === 'live'));
// relevance default untouched: no 'pool' option -> same capped list as before
const d1 = await GC.kwSearch('investidor', {}); ok('relevance default unchanged (capped at 300, BM25 order)', d1.hits.length === 300 && d1.hits.every((h, i) => !i || d1.hits[i - 1].score >= h.score));
// Part B: UI
const puppeteer = await import('puppeteer-core').then(m => m.default, () => null); // Part A runs without it
if (!puppeteer) { console.log(out.join('\n') + '\nPart B skipped: puppeteer-core is not installed'); process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0); }
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] }); const errs = [];
for (const [vpn, vp] of [['desktop', { width: 1440, height: 960 }], ['mobile', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const pg = await b.newPage(); await pg.setViewport(vp); pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  const load = async u => { await pg.goto(BASE + u, { waitUntil: 'networkidle2', timeout: 90000 }); await pg.waitForFunction(() => document.querySelectorAll('#out .mom').length > 0, { timeout: 60000 }); };
  const state = () => pg.evaluate(() => ({ sort: document.querySelector('input[name="sort"]:checked').value, dates: [...document.querySelectorAll('#out .mom time.d')].map(t => t.getAttribute('datetime')), info: document.getElementById('info').textContent, more: !document.getElementById('more').hidden, first: document.querySelector('#out .mom a.tc')?.getAttribute('href'), over: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 }));
  await load('/busca/?q=bip&sort=oldest'); let s = await state();
  ok(vpn + ': ?q=bip&sort=oldest selects "Mais antigos" and lists oldest videos first', s.sort === 'oldest' && s.dates.length > 0 && s.dates.every((d, i) => !i || s.dates[i - 1] <= d) && /sort=oldest/.test(await pg.evaluate(() => location.search)), s.dates.slice(0, 3).join(' ') + ' | ' + s.info.slice(0, 90));
  if (vpn === 'mobile') await pg.screenshot({ path: SITE + '/screenshots-review/search-sort-oldest-mobile.png' }); else await pg.screenshot({ path: SITE + '/screenshots-review/search-sort-oldest-desktop.png' });
  ok(vpn + ': no horizontal overflow', !s.over);
  await load('/busca/?q=bip&sort=newest'); s = await state();
  ok(vpn + ': ?q=bip&sort=newest lists newest videos first', s.sort === 'newest' && s.dates.every((d, i) => !i || s.dates[i - 1] >= d) && s.dates[0] >= '2026-12-01', s.dates.slice(0, 3).join(' '));
  await load('/busca/?q=bip'); s = await state(); ok(vpn + ': default URL = Relevância, no sort in the URL', s.sort === 'relevance' && !/sort=/.test(await pg.evaluate(() => location.search)));
  await pg.evaluate(() => document.querySelector('input[name="sort"][value="oldest"]').closest('label').click()); await pg.waitForFunction(() => /[?&]sort=oldest/.test(location.search) && document.querySelectorAll('#out .mom').length > 0 && !/Buscando/.test(document.getElementById('info').textContent), { timeout: 60000 });
  ok(vpn + ': picking "Mais antigos" re-runs the search and writes ?sort=oldest to the URL', /[?&]sort=oldest/.test(await pg.evaluate(() => location.search)) && /q=bip/.test(await pg.evaluate(() => location.search)));
  const lay = await pg.evaluate(() => { const g = document.getElementById('filt').getBoundingClientRect(), o = document.getElementById('out').getBoundingClientRect(), f = document.querySelector('#out .mom').getBoundingClientRect(); return { gw: Math.round(g.width), shown: g.height > 0, side: g.height > 0 && g.right <= o.left, firstTop: Math.round(f.top + scrollY), vh: innerHeight }; });
  if (vpn === 'desktop') ok(vpn + ': "Quem falou" and the guest checklist are a 240 to 252px column beside the cards', lay.side && lay.gw >= 240 && lay.gw <= 252, JSON.stringify(lay));
  else ok(vpn + ': the filters fold behind "Filtros" and the first card starts above the fold', !lay.shown && lay.firstTop < lay.vh, JSON.stringify(lay));
  const chip = await pg.evaluate(() => { const t = document.getElementById('ftog'); if (t && t.offsetParent) t.click(); const r = document.querySelector('#gf li:not([hidden]) .gr'); if (!r || !r.offsetParent) return null; const i = r.querySelector('input'); const n = +r.querySelector('.n').textContent.replace(/\./g, ''); i.click(); return { g: i.value, n }; });
  if (chip) { await pg.waitForFunction(n => document.getElementById('gfc').textContent === '1' && +(document.getElementById('info').textContent.match(/^([\d.]+)/) || [0, '0'])[1].replace(/\./g, '') === n, { timeout: 30000 }, chip.n);
    const gs = await pg.evaluate(() => ({ cards: document.querySelectorAll('#out .mom').length, url: location.search, ticked: document.querySelector('#gf .gr input:checked')?.value, badge: document.getElementById('gfc').textContent, n: +(document.getElementById('info').textContent.match(/^([\d.]+)/) || [0, '0'])[1].replace(/\./g, '') }));
    ok(vpn + ': ticking a guest filters the cards to that guest, matches its count and writes ?guest=', gs.ticked === chip.g && gs.badge === '1' && gs.cards > 0 && gs.n === chip.n && /[?&]guest=/.test(gs.url), chip.g + ' (' + chip.n + ') -> ' + JSON.stringify(gs)); }
  else ok(vpn + ': guest checklist shows for "bip"', false, 'no rows');
  await pg.close();
}
ok('no page errors', errs.length === 0, errs.join(' | ')); await b.close();
console.log(out.join('\n')); const fail = out.filter(l => l.startsWith('FAIL')).length; console.log('\n' + (out.length - fail) + '/' + out.length + ' PASS'); process.exit(fail ? 1 : 0);
