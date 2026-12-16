// Static checks on the built site, no browser or server needed (run after the build): node test/og.mjs
// indexable on ondefalou.com.br (robots, sitemap, JSON-LD, llms.txt), link previews WhatsApp can show (absolute PNG/JPEG og:image that exists), a light home page that leads to
// the full list at /episodios/, and clip cards whose times fit their videos. Then the layout: the one-row header lists every section, the compact /convidados/
// header, the 16:9 player rule (Issue #29), and the /estatisticas/ numbers recounted here from catalog.json.
import fs from 'node:fs'; import path from 'node:path';
const PUB = path.join(import.meta.dirname, '..', 'public'); const read = rel => fs.readFileSync(path.join(PUB, rel), 'utf8');
const out = []; const ok = (n, c, d='') => out.push((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));
const html = []; let notFound = null; (function walk(dir){ for (const f of fs.readdirSync(dir,{withFileTypes:true})) { const p = path.join(dir, f.name); if (f.isDirectory()) walk(p); else if (f.name === '404.html' && dir === PUB) notFound = read('404.html'); else if (f.name.endsWith('.html')) html.push(path.relative(PUB, p)); } })(PUB);
const meta = (t, prop) => (t.match(new RegExp('<meta (?:property|name)="'+prop+'" content="([^"]*)"'))||[])[1];

/* 1. search engines and LLMs: indexable, canonical on ondefalou.com.br, a sitemap, structured data and llms.txt */
const CANON = 'https://ondefalou.com.br';
const notIndexable = html.filter(f => { const t = read(f); return !t.includes('<meta name="robots" content="index, follow">') || /noindex/.test(t); });
ok('every one of '+html.length+' HTML pages has meta robots index, follow and no noindex', notIndexable.length===0, notIndexable.slice(0,5).join(', '));
const badCanon = html.filter(f => !new RegExp('<link rel="canonical" href="'+CANON+'/').test(read(f)));
ok('every page has its canonical URL on '+CANON, badCanon.length===0, badCanon.slice(0,5).join(', '));
ok('404.html exists, is noindex, follow, has no canonical, and links /, /pergunte/ and /x/', !!notFound && notFound.includes('<meta name="robots" content="noindex, follow">') && !/rel="canonical"/.test(notFound) && ['/','/pergunte/','/x/'].every(h => notFound.includes('href="'+h+'">')) && notFound.includes('Página não encontrada'));
ok('robots.txt allows crawling and points to the sitemap', /User-agent: \*\nAllow: \/\n/.test(read('robots.txt')) && !/Disallow: \/\s*$/m.test(read('robots.txt')) && read('robots.txt').includes('Sitemap: '+CANON+'/sitemap.xml'));
ok('_headers sends no X-Robots-Tag noindex', !/X-Robots-Tag/i.test(read('_headers')));
const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const locBad = locs.filter(u => !u.startsWith(CANON+'/') || !fs.existsSync(path.join(PUB, u.slice(CANON.length), 'index.html')));
const mustLoc = ['/','/episodios/','/convidados/','/trilhas/','/guias/','/evolucao/','/cortes/','/estatisticas/','/pergunte/'].filter(p => !locs.includes(CANON+p));
const epPages = html.filter(f => /^v\/[^/]+\/index\.html$/.test(f)), guestPages = html.filter(f => /^convidados\/[^/]+\/index\.html$/.test(f));
ok('sitemap.xml lists '+locs.length+' canonical URLs that exist, incl. the main pages, every episode ('+epPages.length+') and every guest ('+guestPages.length+')',
  locBad.length===0 && mustLoc.length===0 && epPages.every(f => locs.includes(CANON+'/'+f.replace(/index\.html$/,''))) && guestPages.every(f => locs.includes(CANON+'/'+f.replace(/index\.html$/,''))), locBad.slice(0,3).concat(mustLoc).join(', '));
const ld = f => [...read(f).matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)].map(m => { try { return JSON.parse(m[1]); } catch { return {bad: true}; } });
const homeLd = ld('index.html')[0] || {};
ok('home has WebSite JSON-LD with a SearchAction on /busca/', homeLd['@type']==='WebSite' && homeLd.potentialAction?.target?.urlTemplate===CANON+'/busca/?q={search_term_string}');
const epBad = []; for (const f of epPages) { const g = (ld(f)[0]||{})['@graph']||[]; const v = g.find(x=>x['@type']==='VideoObject'), e = g.find(x=>x['@type']==='PodcastEpisode');
  if (!v || !e || !v.name || !v.uploadDate || !/^PT/.test(v.duration) || !v.thumbnailUrl?.length || (v.hasPart||[]).some(c => c['@type']!=='Clip' || !(c.endOffset>c.startOffset) || !c.url.startsWith(CANON+'/'+f.replace(/index\.html$/,'')+'?t='+c.startOffset))) epBad.push(f); }
ok('every episode page has VideoObject (chapters as Clip with ?t= URLs) and PodcastEpisode JSON-LD', epBad.length===0, epBad.slice(0,5).join(', '));
const gBad = guestPages.filter(f => { const o = ld(f)[0]||{}; return o['@type']!=='ProfilePage' || o.mainEntity?.['@type']!=='Person' || !o.mainEntity.name; });
ok('every guest page has ProfilePage/Person JSON-LD', gBad.length===0, gBad.slice(0,5).join(', '));
const llms = read('llms.txt'); const llmsLinks = [...llms.matchAll(/\]\((https:[^)]+)\)/g)].map(m=>m[1]);
const llmsBad = llmsLinks.filter(u => { if (!u.startsWith(CANON+'/')) return true; const p = u.slice(CANON.length).replace(/\?.*$/,''); return !fs.existsSync(path.join(PUB, p.endsWith('/') ? p+'index.html' : p)); });
ok('llms.txt starts with the site name and a summary, and its '+llmsLinks.length+' links exist', /^# Arquivo GigaCast\n\n> /.test(llms) && llmsLinks.length>epPages.length && llmsBad.length===0, llmsBad.slice(0,3).join(', '));
ok('llms.txt links /pergunte/', llmsLinks.includes(CANON+'/pergunte/'));
ok('llms.txt and the footer of every page link /estatisticas/', llmsLinks.includes(CANON+'/estatisticas/') && html.every(f => /<footer[^]*?href="\/estatisticas\/"/.test(read(f))));
const mdBad = epPages.filter(f => { const m = f.replace(/index\.html$/,'index.md'); return !fs.existsSync(path.join(PUB, m)) || !read(f).includes('<link rel="alternate" type="text/markdown" href="/'+m+'">'); });
ok('every episode has a markdown summary for LLMs, linked from its page', mdBad.length===0, mdBad.slice(0,5).join(', '));

/* 2. link previews: absolute PNG/JPEG og:image (WhatsApp shows no SVG), served from this site's own files when local */
const SITE = meta(read('index.html'), 'og:url').replace(/\/$/, ''); const badOg = []; let nLocal = 0;
for (const f of html) { const t = read(f); const img = meta(t, 'og:image'), title = meta(t, 'og:title'), desc = meta(t, 'og:description');
  if (!title || !desc || !img) { badOg.push(f+' missing og tags'); continue; }
  if (!/^https:\/\/.+\.(png|jpe?g)$/.test(img)) badOg.push(f+' og:image '+img);
  else if (img.startsWith(SITE+'/')) { nLocal++; if (!fs.existsSync(path.join(PUB, img.slice(SITE.length)))) badOg.push(f+' og:image file missing '+img); } }
ok('every page has og:title, og:description and an absolute PNG/JPEG og:image ('+nLocal+' served from /og/)', badOg.length===0, badOg.slice(0,5).join('; '));
const home = read('index.html');
ok('home preview reads well in pt-BR', meta(home,'og:title')==='Já falaram disso no GigaCast?' && /<title>Já falaram disso no GigaCast\? · /.test(home) && /horas de lives e episódios do Alexandre Dubugras/.test(meta(home,'og:description')));
const noBrand = html.filter(f => meta(read(f), 'og:site_name') !== 'ondefalou');
ok('every page names ondefalou as og:site_name', noBrand.length===0, noBrand.slice(0,5).join(', '));
/* the home heading and the line under it: the counts must be this build's own (catalog stats and the search index), never typed in */
{ const st = JSON.parse(read('data/catalog.json')).stats, N = JSON.parse(read('data/search/meta.json')).N;
  const sub = (home.match(/<p class="hero-s">([^]*?)<\/p>/)||[])[1]||'', txt = sub.replace(/<[^>]+>/g,'');
  ok('home h1 is "Já falaram disso no GigaCast?" with GigaCast? as the italic accent', /<h1 id="hero-h">Já falaram disso no <em>GigaCast\?<\/em><\/h1>/.test(home));
  ok('home subtitle uses the live counts ('+st.videos+' vídeos, '+N+' trechos)', txt==='Provavelmente sim. Busque em '+st.videos+' lives e episódios, '+N.toLocaleString('pt-BR')+' trechos, e pule direto pro segundo exato.', txt); }
ok('footer and /sobre/ credit ondefalou; the masthead still reads GigaCast arquivo', /<p class="foot-c">Um projeto <span class="brand-of">ondefalou<\/span>/.test(home) &&
  /um projeto <span class="brand-of">ondefalou<\/span> · arquivo não oficial, feito por fã/.test(read('sobre/index.html')) && /<span class="wm-a">GigaCast<\/span><span class="wm-b">arquivo<\/span>/.test(home));
/* Issue #37: the open-source repository is linked from the footer of every page and from /sobre/ */
const REPO = 'https://github.com/dmgobbi/ondefalou';
const noRepo = html.filter(f => { const foot = (read(f).match(/<footer class="foot">[^]*?<\/footer>/)||[''])[0]; return !foot.includes('<a href="'+REPO+'" rel="noopener">código MIT</a>') || !foot.includes('<a href="'+REPO+'" rel="noopener">Código no GitHub</a>'); });
ok('the footer of every page links "código MIT" and "Código no GitHub" to '+REPO, noRepo.length===0, noRepo.slice(0,5).join(', '));
{ const sb = read('sobre/index.html'), sec = (sb.match(/<h2 id="codigo">Código aberto<\/h2><p>[^]*?<\/p>/)||[''])[0];
  ok('/sobre/ has a "Código aberto" section linking the repository (MIT) and /dados/ (CC BY 4.0)', sec.includes('<a href="'+REPO+'" rel="noopener">') && /MIT/.test(sec) && sec.includes('<a href="/dados/">') && /CC BY 4\.0/.test(sec) && /fork/.test(sec)); }
const tr = html.filter(f => /^trilhas\/[^/]+\/index\.html$/.test(f)), gs = html.filter(f => /^convidados\/[^/]+\/index\.html$/.test(f));
ok('each trilha ('+tr.length+') and guest ('+gs.length+') page has its own preview title and description',
  tr.every(f => /^Trilha /.test(meta(read(f),'og:title')) && /trechos em ordem/.test(meta(read(f),'og:description'))) &&
  gs.every(f => / no GigaCast$/.test(meta(read(f),'og:title')) && /no GigaCast\. Cada fala abre no segundo exato\.$/.test(meta(read(f),'og:description'))));
const cards = JSON.parse(read('og/cards.json'));

/* 2b. the preview cards themselves (make_og.py): the right size and format, small enough for WhatsApp, and a card of their own for each section */
{ const dims = buf => { if (buf.readUInt32BE(0) === 0x89504e47) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
    for (let i = 2; i < buf.length - 9;) { if (buf[i] !== 0xff) { i++; continue; } const m = buf[i+1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4,0xc8,0xcc].includes(m)) return [buf.readUInt16BE(i+7), buf.readUInt16BE(i+5)]; i += 2 + buf.readUInt16BE(i+2); } return [0, 0]; };
  const imgs = new Map(); for (const f of html) { const u = meta(read(f), 'og:image'); if (u && u.startsWith(SITE+'/')) (imgs.get(u) || imgs.set(u, []).get(u)).push(f); }
  const bad = [], sizes = []; for (const u of imgs.keys()) { const p = path.join(PUB, u.slice(SITE.length)), buf = fs.readFileSync(p), [w, h] = dims(buf); sizes.push(buf.length);
    if (w !== 1200 || h !== 630) bad.push(u.slice(SITE.length)+' is '+w+'x'+h); if (buf.length > 150*1024) bad.push(u.slice(SITE.length)+' is '+Math.round(buf.length/1024)+' KB'); }
  ok('all '+imgs.size+' og:image files from /og/ are 1200x630 and at most 150 KB (largest '+Math.round(Math.max(...sizes)/1024)+' KB)', imgs.size > 100 && bad.length === 0, bad.slice(0,5).join('; '));
  const own = {'index.html': '/og/home.png', 'busca/index.html': '/og/home.png'}; for (const s of ['pergunte','episodios','convidados','estatisticas','temas','trilhas','cortes','guias','evolucao','x','sobre','dados']) own[s+'/index.html'] = '/og/pages/'+s+'.png';
  const wrongOwn = Object.entries(own).filter(([f, img]) => meta(read(f), 'og:image') !== SITE+img);
  ok('the home, /busca/ and each of the '+(Object.keys(own).length-2)+' main sections has its own designed preview card, not the default', wrongOwn.length === 0, wrongOwn.map(([f]) => f+' -> '+meta(read(f), 'og:image')).join('; '));
  const trBad = tr.filter(f => meta(read(f), 'og:image') !== SITE+'/og/trilhas/'+f.split('/')[1]+'.png'), gBad2 = gs.filter(f => meta(read(f), 'og:image') !== SITE+'/og/convidados/'+f.split('/')[1]+'.jpg');
  ok('every trilha ('+tr.length+') and guest ('+gs.length+') page shows its own designed card', trBad.length === 0 && gBad2.length === 0, trBad.concat(gBad2).slice(0,5).join(', '));
  const dflt = fs.readFileSync(path.join(PUB, 'og/default.png')); ok('og/default.png (the card for every other page) is 1200x630 and small', dims(dflt).join('x') === '1200x630' && dflt.length <= 150*1024); }
{ const pages = notFound ? html.concat(['404.html']) : html, all = f => f === '404.html' ? notFound : read(f);
  const stale = pages.filter(f => /Arquivo GigaCast/.test(meta(all(f), 'og:title')||'') || /Arquivo GigaCast/.test(meta(all(f), 'twitter:title')||'') || /<title>[^<]*Arquivo GigaCast/.test(all(f)));
  ok('no page title or preview title still ends in the old "Arquivo GigaCast" name (they say ondefalou, like og:site_name)', stale.length === 0, stale.slice(0,5).join(', '));
  const tw = pages.filter(f => { const t = all(f); return meta(t,'twitter:card') !== 'summary_large_image' || meta(t,'twitter:title') !== meta(t,'og:title') || meta(t,'twitter:description') !== meta(t,'og:description') || meta(t,'twitter:image') !== meta(t,'og:image'); });
  ok('every page repeats og:title, og:description and og:image as twitter:title, twitter:description and twitter:image (summary_large_image)', tw.length === 0, tw.slice(0,5).join(', '));
  const urlBad = html.filter(f => { const t = read(f), want = f === 'busca/index.html' ? SITE+'/' : SITE+'/'+f.replace(/index\.html$/,''); return meta(t,'og:url') !== want || !t.includes('<link rel="canonical" href="'+want+'">'); });
  ok('every page has og:url and canonical equal to its own address (/busca/ is the same page as the home and points there)', urlBad.length === 0, urlBad.slice(0,5).join(', ')); }
ok('og/cards.json lists the home, every trilha and every guest for make_og.py', cards.home && cards.trilhas.length===tr.length && cards.guests.length===gs.length);

/* 3. a light home that leads to the full list */
const cat = JSON.parse(read('data/catalog.json')); const ep = read('episodios/index.html');
const homeKB = Buffer.byteLength(home)/1024;
ok('home HTML is under 40 KB ('+homeKB.toFixed(1)+' KB)', homeKB < 40);
ok('home is the search: one form on /, "Experimente:" chips (BIP first), "Quem falou", the guest checklist; no timeline or swipe rows', /<form id="form" class="sform" role="search" action="\/"/.test(home) && /<p class="try-l" id="try-l">Experimente:<\/p><ul class="try-c"[^>]*><li><a class="try-chip" href="\/\?q=bip&amp;sort=oldest&amp;type=live">De onde veio o BIP\?<\/a>/.test(home) && /<legend class="flab">Quem falou<\/legend>/.test(home) && /<input id="gq" class="gq"/.test(home) && !/<section class="bip"|<ul class="hrail|class="msearch"/.test(home));
/* the search controls: Período and Tipo with the filters, the toolbar keeps count, Um por episódio, the order and a quiet Compartilhar;
   every "Experimente:" chip looks the same; the order shows one pill and no highlighter underline */
{ const filt = (home.match(/<aside class="filt" id="filt"[^>]*>[^]*?<section class="res"/)||[''])[0], bar = (home.match(/<div class="rbar" id="rbar">[^]*?<p class="rnote/)||[''])[0];
  ok('Período and Tipo sit in the filter column, out of the results toolbar', /<select id="period"/.test(filt) && /<select id="type"/.test(filt) && /<label class="flab" for="period">Período<\/label>/.test(filt) && !/<select/.test(bar));
  ok('the toolbar holds the count, Filtros, Um por episódio, the order and Compartilhar with an icon', /id="info"/.test(bar) && /id="ftog"/.test(bar) && /id="one"/.test(bar) && /class="seg sortc"/.test(bar) && /<button type="button" id="share" class="shareb"><svg[^>]*aria-hidden="true"[^]*?<span class="shl">Compartilhar<\/span><\/button>/.test(bar));
  ok('the search field says "Busque uma ideia, nome ou “frase exata”"', /<input id="q"[^>]*placeholder="Busque uma ideia, nome ou “frase exata”"/.test(home));
  const css = read('assets/site.css'), rule = sel => [...css.matchAll(new RegExp('(?:^|[},\\s])'+sel.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\{([^}]*)\\}','g'))].map(m=>m[1]).join(';');
  ok('no chip gets a dark fill of its own (the BIP chip looks like the rest)', !/\.try-c>li:first-child/.test(css) && !/background:var\(--fg\)/.test(rule('.try-chip')));
  ok('the active order is a white pill with no highlighter underline, also before anything is typed', /box-shadow:0 1px 2px/.test(rule('.sortc input:checked+span')) && /box-shadow:none/.test(rule('.sortc.auto input[value=relevance]:checked+span')) && /background:var\(--pill/.test(rule('.sortc.auto label:has(input[value=newest]) span')));
  ok('Compartilhar is a ghost button: no fill, no border until hovered', /background:transparent/.test(rule('.busca .rctl .shareb')) && /border:1px solid transparent/.test(rule('.busca .rctl .shareb')));
  ok('the search field spans the content width and is 44px tall', !/max-width/.test(rule('.busca .sform')) && /height:44px/.test(rule('.busca .qrow input'))); }
ok('home links /episodios/ from the nav and the footer', /<nav class="mnav"[^]*?href="\/episodios\/"/.test(home) && /<footer[^]*?href="\/episodios\/"/.test(home));
ok('/episodios/ lists all '+cat.videos.length+' videos', (ep.match(/class="at"/g)||[]).length===cat.videos.length && ep.includes(cat.videos.length+' vídeos, do mais recente'));

/* 4. clip cards: real videos, inside their length, on every page that has them */
const dur = Object.fromEntries(cat.videos.map(v=>[v.id, v.dur])); const badC = []; let nC = 0;
for (const f of html) for (const [,id,s,e] of read(f).matchAll(/class="pm" href="\/v\/([\w-]+)\/\?t=(\d+)" data-yt="[\w-]+" data-start="\d+"(?: data-end="(\d+)")?/g)) { nC++;
  if (!(id in dur) || +s > dur[id] || (e && (+e <= +s || +e > Math.ceil(dur[id])))) badC.push(f+' '+id+'@'+s+'-'+e); }
ok('all '+nC+' tap-to-play thumbnails point at a real video, inside its length', nC>100 && badC.length===0, badC.slice(0,5).join('; '));
const pagesWithPm = html.filter(f => read(f).includes('class="pm"')), noScript = pagesWithPm.filter(f => !/\/assets\/clips\.js\?v=/.test(read(f)));
ok('every page with a tap-to-play thumbnail ('+pagesWithPm.length+') loads clips.js', noScript.length===0, noScript.slice(0,5).join(', '));

/* 6. the header: every page lists all sections in the Menu panel, in one order, marks the page it is on, and shows the core ones inline */
const SECTIONS = ['/','/pergunte/','/episodios/','/convidados/','/estatisticas/','/temas/','/trilhas/','/cortes/','/x/','/dados/','/sobre/'];
const INLINE = ['/','/pergunte/','/episodios/','/convidados/','/estatisticas/','/temas/','/trilhas/'];
const hBad = []; for (const f of html) { const t = read(f); if (!t.includes('<header class="mast">')) continue;
  const nav = (t.match(/<nav class="mnav"[^>]*>([^]*?)<\/nav>/)||[])[1]||'', pan = (t.match(/<nav class="mpan"[^>]*>([^]*?)<\/nav>/)||[])[1]||'';
  const ph = [...pan.matchAll(/href="([^"]+)"/g)].map(m=>m[1]), nh = [...nav.matchAll(/href="([^"]+)"/g)].map(m=>m[1]);
  const cur = (pan.match(/<a href="([^"]+)" aria-current="page"/)||[])[1], ncur = (nav.match(/<a href="([^"]+)"[^>]*aria-current="page"/)||[])[1], dc = (t.match(/<details class="mmore" id="mmore" data-cur="(-?\d)"/)||[])[1];
  const page = '/'+f.replace(/index\.html$/,''), own = SECTIONS.includes(page) ? page : null;
  if (ph.join()!==SECTIONS.join() || nh.join()!==INLINE.join() || (own && own!=='/' && cur!==own) || (cur && INLINE.includes(cur) && ncur!==cur) || dc===undefined || (t.match(/aria-current="page"/g)||[]).length>2) hBad.push(f+' cur='+cur+' data-cur='+dc); }
ok('every page header has the Menu panel with all '+SECTIONS.length+' sections in order, the core ones inline, and marks its own section', hBad.length===0, hBad.slice(0,5).join(', '));
const est = read('estatisticas/index.html');
ok('/estatisticas/ is in the header (inline and in the panel) and marked as current there', /<nav class="mnav"[^]*?<a href="\/estatisticas\/" class="t2" aria-current="page">Estatísticas<\/a>/.test(est) && /<nav class="mpan"[^]*?<a href="\/estatisticas\/" aria-current="page">/.test(est));
const css = read('assets/site.css'), cssAt = (sel, decl) => new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\{[^}]*'+decl).test(css);
ok('header CSS: one row (no wrap), the panel is closed unless open, Estatísticas and Temas inline from 1024px, Trilhas from 1280px', cssAt('.mast-in','flex-wrap:nowrap') && cssAt('.mmore:not([open])>.mpan','display:none') && /@media \(min-width:1024px\)\{[^@]*\.mnav a\.t2\{display:inline-flex\}/.test(css) && /@media \(min-width:1280px\)\{[^@]*\.mnav a\.t3\{display:inline-flex\}/.test(css));

/* 7. /convidados/: the compact header (title and count on one line, a search field with its icon, the list switch on the same row, then the A to Z) */
const cv = read('convidados/index.html'), cvHead = (cv.match(/<header class="page-h gdh">([^]*?)<\/header>/)||[])[1]||'';
ok('/convidados/ has the compact header: no "Índice" label, title with the count, search and list switch in one filter row, A to Z under it',
  !!cvHead && !/>Índice</.test(cvHead) && /<div class="gdh-t"><h1>Convidados<\/h1><p class="dek">\d+ pessoas passaram pelo GigaCast/.test(cvHead) && /<div class="hubfilter gdh-f">[^]*?<span class="gdh-in">[^]*?<input id="gf"[^]*?<button[^>]*id="gthumb"/.test(cvHead) && /<nav class="az"/.test(cvHead) && cv.indexOf('class="gtop"')>cv.indexOf('<nav class="az"'));

/* 7b. /convidados/: each directory card is one link to the profile (no X / Instagram buttons in the directory, neither in "Quem mais voltou" nor in the A-Z list);
   the verified social links stay on the guest's own profile page, so none is lost */
const socOn = t => [...t.matchAll(/<ul class="gsoc" aria-label="Perfis de ([^"]*)">([^]*?)<\/ul>/g)].map(m => [m[1], [...m[2].matchAll(/href="([^"]+)"/g)].map(x => x[1])]);
const profSoc = gs.map(f => [f.split('/')[1], socOn(read(f))]).filter(([, s]) => s.length);
const lost = profSoc.flatMap(([k, s]) => { const t = read('convidados/'+k+'/index.html'); return s.flatMap(([, urls]) => urls.filter(u => !t.includes('href="'+u+'"')).map(u => k+' '+u)); });
ok('/convidados/ directory has no social buttons (X / Instagram): every card is a single link to the profile', !/class="gsoc"/.test(cv) && !/x\.com|instagram\.com/.test(cv));
ok('guest profiles still show their verified X / Instagram links ('+profSoc.length+' guests, '+profSoc.reduce((a,[,s]) => a+s.reduce((b,[,u]) => b+u.length, 0), 0)+' links)', profSoc.length>=4 && lost.length===0 && ['henrique-dubugras','renner-lucena'].every(k => profSoc.some(([x]) => x===k)), JSON.stringify(profSoc.map(([k,s]) => k+': '+s.flatMap(x=>x[1]).join(' ')))+(lost.length?' lost '+lost.join(', '):''));
ok('/convidados/ "Quem mais voltou" CSS: cards stretch to equal height with the episode count on the bottom line, and the first letter follows close below',
  cssAt('.gtop .hrail>li','display:flex') && /\.gtop \.gcard\{[^}]*min-height:100%/.test(css) && /\.gtop \.gcard \.gc-c\{[^}]*margin-top:auto/.test(css) && !/\.g-compact \.gtop \.gcard\{[^}]*height:auto/.test(css) && /\.gdir \.gletter:first-child \.h-sec[^{]*\{margin-top:\.75rem\}/.test(css));

/* 8. Issue #29: the player box keeps 16:9; nothing in the sticky rail column may squash it */
ok('the /v/ player keeps 16:9 inside the sticky rail (Issue #29)', /\.player\{flex:0 0 auto;width:100%;height:auto;min-height:0;aspect-ratio:16\/9\}/.test(css) && /\.rail-in>\*\{flex-shrink:0\}/.test(css) && /\.rail-in>\.toc\{flex:1 1 auto;min-height:0\}/.test(css));

/* 9. /estatisticas/: the new numbers, recounted here from catalog.json the way the page explains them */
const st = JSON.parse(read('data/estatisticas.json')), CV = JSON.parse(read('data/catalog.json')).videos, own = CV.filter(v => !v.dup && v.dur>0);
const longest = own.reduce((a, v) => v.dur>a.dur ? v : a);
const wd = [0,0,0,0,0,0,0]; for (const v of CV) wd[new Date(v.date+'T12:00:00Z').getUTCDay()]++;
const ds = [...new Set(CV.map(v => v.date))].sort(); let gap = 0; for (let i = 1; i < ds.length; i++) gap = Math.max(gap, Math.round((Date.parse(ds[i])-Date.parse(ds[i-1]))/864e5));
const bandSum = st.length.bands.reduce((a, b) => a+b.episodes+b.lives, 0);
ok('estatisticas.json: longest video, weekdays, longest pause and length bands match catalog.json', st.length.longest.id===longest.id && st.length.longest.seconds===longest.dur && wd.join()===st.rhythm.weekdays.join() && gap===st.rhythm.longestGap.days && bandSum===own.length,
  JSON.stringify({longest: longest.id, wd, gap, bandSum, own: own.length}));
ok('estatisticas.json: the streak is a real run of weeks, the themes by year and the companies are counted per video', st.rhythm.longestStreak.weeks>=1 && st.rhythm.longestStreak.from<=st.rhythm.longestStreak.to &&
  st.themeYears.rows.every(r => r.counts.length===st.themeYears.years.length && r.counts.every((n, i) => n>=0 && n<=st.themeYears.years[i].videos)) && st.companies.every((c, i, a) => c.videos>0 && (!i || a[i-1].videos>=c.videos)) && st.pace.alexWpm>60 && st.pace.alexWpm<400 && st.pace.guestsWpm>60 && st.pace.guestsWpm<400);
const secIds = ['recordes','ano','mes','duracao','dia','convidados','temas','temas-ano','empresas','voz','palavras'];
const jumps = [...((est.match(/<nav class="st-jump"[^>]*>([^]*?)<\/nav>/)||[])[1]||'').matchAll(/href="#([^"]+)"/g)].map(m=>m[1]);
ok('/estatisticas/ has its new sections, and every jump link lands on a section of the page', secIds.every(id => est.includes('<section class="st-sec" id="'+id+'"')) && jumps.length>=8 && jumps.every(id => est.includes('id="'+id+'"')), jumps.join(','));
const fmtN = n => Math.round(n).toLocaleString('pt-BR');
ok('/estatisticas/ prints the recounted numbers (longest pause, weekday counts)', est.includes('<b class="st-n">'+fmtN(gap)+' dias</b>') && wd.every(n => est.includes('<span class="st-dv">'+fmtN(n)+'</span>')));

/* the pyramid origin story in lib/curation/lore.mjs: every moment's excerpt is verbatim in its transcript segment (same rule as the BIP timeline) */
{ const { loadCorpus } = await import('../lib/corpus.mjs'); const { LORE_STORIES, selectLoreStory } = await import('../lib/curation/lore.mjs');
  const { videos } = loadCorpus(path.resolve(import.meta.dirname, '../..'));
  const kept = selectLoreStory('piramide', {videos}), all = LORE_STORIES.piramide;
  ok('lore: all '+all.length+' "pirâmide do GC Soares" moments are verbatim in the transcript', kept.length === all.length && all.length >= 1, kept.length + ' of ' + all.length);
  ok('lore: the pyramid story starts at KGlzOUx8BBo (2026-12-06) 3:16:06, with the chat message about the pyramids of Egypt',
    kept[0] && kept[0].id === 'KGlzOUx8BBo' && kept[0].t === 11766 && videos.KGlzOUx8BBo.date === '2026-12-06' && /^Eu descobri com as pirâmides do Egito/.test(kept[0].text)); }

/* the Capivarafy story: every excerpt is verbatim in its transcript segment, no swearing, chronological, and none of the duplicated segments */
{ const { loadCorpus } = await import('../lib/corpus.mjs'); const { LORE_STORIES, selectLoreStory } = await import('../lib/curation/lore.mjs');
  const { videos } = loadCorpus(path.resolve(import.meta.dirname, '../..'));
  const all = LORE_STORIES.capivarafy, kept = selectLoreStory('capivarafy', {videos});
  ok('lore: all '+all.length+' "Capivarafy" moments are verbatim in the transcript', all.length === 11 && kept.length === all.length, kept.length + ' of ' + all.length);
  ok('lore: the Capivarafy story starts at LqrQeclYYqE (2025-09-19) 1:24:26 and the origin "Capivarify" is the second moment (2:09:21)',
    kept[0] && kept[0].id === 'LqrQeclYYqE' && kept[0].t === 5066 && videos.LqrQeclYYqE.date === '2025-09-19' && kept[1].t === 7761 && /Felipe aí do Capivarify/.test(kept[1].text));
  const ds = kept.map(m => videos[m.id].date + String(m.t).padStart(6, '0'));
  ok('lore: the Capivarafy moments run in date order, ending with the 2026-01-05 episode', ds.every((d, i) => !i || ds[i - 1] <= d) && kept.at(-1).id === 'CO4cB74Gmn4' && videos.CO4cB74Gmn4.date === '2026-01-05');
  ok('lore: no swearing and no duplicated K92xC7bfBQk@18868 segment in the Capivarafy story', !kept.some(m => /porra|caralho|merda|foda|puta|buceta|cacete/i.test(m.text + ' ' + m.label)) && !kept.some(m => m.id === 'K92xC7bfBQk' && m.t === 18868));
  ok('lore: the Capivarafy excerpts name the character (Capivara / Capivarafy / Capivarify / CapivaraFi)', kept.every(m => /capiv/i.test(m.text))); }
ok('home "Experimente:" has the Capivarafy chip: oldest first, lives only, after the pyramid chip', /A pirâmide do GC Soares<\/a><\/li><li><a class="try-chip" href="\/\?q=capivarafy&amp;sort=oldest&amp;type=live">Capivarafy<\/a>/.test(home));

console.log(out.join('\n'));
if (out.some(l => l.startsWith('FAIL'))) process.exitCode = 1;
