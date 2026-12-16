// Page shell: every HTML page is page2(title, body, opts), which adds the head (robots index, follow, canonical on SITE, Open Graph, optional JSON-LD, theme),
// the masthead, the footer and the versioned asset links. Small inline fragments shared by many pages (tc, kindTxt) live here too.
//
//   createShell(srcDir) -> {page2, tc, kindTxt, SITE, ogImage, ASSET_V}
//   ogImage(rel) -> the absolute URL of a designed share image site-v2/og/<rel> (drawn by make_og.py), or undefined when it is not there yet
//   ASSET_V (the ?v= cache buster) is a hash of every file in srcDir, so it changes exactly when a front-end asset changes.
import fs from 'node:fs'; import path from 'node:path';
import { esc } from './text.mjs';
import { hms } from './format.mjs';
import { ldScript } from './seo.mjs';
import { THEME_INIT } from '../backend/security.mjs';  /* the inline theme script; the CSP allows it by hash */

export function createShell(srcDir) {
  const SRC = srcDir;
  const hashOf = s => { let h=0; for (let i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))|0; return (h>>>0).toString(36); };
  const ASSET_V = hashOf(fs.readdirSync(SRC).map(f=>fs.readFileSync(path.join(SRC,f),'utf8')).join(''));
  /* Header navigation, priority+ (see the PR for the research): the bar shows as many sections as fit and the rest sit behind one
     labeled button ("Mais" from 761px, "Menu" on phones, where the bar holds only the wordmark, that button and the theme toggle).
     NAV2 rows: [href, label, tier]. Tier 1 is inline from 761px, tier 2 from 1024px, tier 3 from 1280px, tier 0 only in the panel.
     The panel lists every section; CSS hides the copies that are already inline at the current width. */
  const NAV2 = [['/','Buscar',1],['/pergunte/','Pergunte',1],['/episodios/','Episódios',1],['/convidados/','Convidados',1],['/estatisticas/','Estatísticas',2],['/temas/','Temas',2],['/trilhas/','Trilhas',3],['/cortes/','Cortes',0],['/x/','Posts no X',0],['/dados/','Dados',0],['/sobre/','Sobre',0]];
  const cur = (h, nav) => (nav===h||(h==='/'&&SEARCH_NAV.has(nav))) ? ' aria-current="page"' : '';
  /* the tier of the current section, so the Mais/Menu button can show it is inside when the bar does not */
  const curTier = nav => { const r = NAV2.find(([h])=>cur(h,nav)); return r ? r[2] : -1; };
  const SEARCH_NAV = new Set(['/','/busca/']);  /* pages that are the search: "Buscar" is current there and the header box is left out */
  const FAV = "data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="3" y="19" width="26" height="8" fill="#FFE066"/><text x="16" y="25" font-family="Georgia,serif" font-style="italic" font-size="26" text-anchor="middle" fill="#091929">g</text></svg>');
  const SITE = 'https://ondefalou.com.br';
  const BRAND = 'ondefalou'; /* the suffix of every page title and preview title (og:site_name says the same) */
  const DEFAULT_DESC = 'Arquivo pesquisável do GigaCast, de Alexandre Dubugras: transcrições com o segundo exato, temas, convidados e dados abertos.';
  /* Open Graph / Twitter cards so link previews (WhatsApp, LinkedIn, X) show a title, a description and an image. */
  /* WhatsApp only renders PNG/JPEG previews (never SVG), so every og:image is a PNG or JPEG: a designed card from site-v2/og/ when
     make_og.py has drawn one, else /og/default.png (or a YouTube thumbnail on guest pages). Designed cards and the default are 1200x630. */
  const OGDIR = path.join(SRC, '..', 'og');
  const ogImage = rel => fs.existsSync(path.join(OGDIR, rel)) ? SITE+'/og/'+rel : undefined; const ogImageOf = ogImage;
  /* a section page (/pergunte/, /estatisticas/, ...) without an image of its own gets the card drawn for it in og/pages/<section>.png, else the default */
  const ogTags = ({ogTitle, ogDesc, ogImage, ogPath, ogType}) => { const sec = /^\/([a-z]+)\/$/.exec(ogPath||''); const img = ogImage || (sec && ogImageOf('pages/'+sec[1]+'.png')) || SITE+'/og/default.png'; const yt = /i\.ytimg\.com/.test(img);
    return '<link rel="canonical" href="'+esc(SITE+ogPath)+'"><meta property="og:site_name" content="ondefalou"><meta property="og:locale" content="pt_BR"><meta property="og:type" content="'+(ogType||'website')+'"><meta property="og:title" content="'+esc(ogTitle)+'"><meta property="og:description" content="'+esc(ogDesc)+'"><meta property="og:url" content="'+esc(SITE+ogPath)+'"><meta property="og:image" content="'+esc(img)+'"><meta property="og:image:type" content="image/'+(/\.png$/.test(img)?'png':'jpeg')+'">'+(yt?'':'<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">')+'<meta property="og:image:alt" content="'+esc(ogTitle)+'"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="'+esc(ogTitle)+'"><meta name="twitter:description" content="'+esc(ogDesc)+'"><meta name="twitter:image" content="'+esc(img)+'">'; };
  /* Theme: light / dark / auto, saved in localStorage "gigacast-theme". Runs inline in <head> before first paint so the saved theme never flashes. */
  const THEME_BTN = '<button type="button" class="themebtn" id="themebtn" data-theme-pref="auto" aria-label="Tema: automático. Mudar para claro" title="Tema: automático"><svg class="ti ti-auto" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 3a7 7 0 0 1 0 14z" fill="currentColor"/></svg><svg class="ti ti-light" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="3.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 1.6v2.2M10 16.2v2.2M1.6 10h2.2M16.2 10h2.2M4.1 4.1l1.5 1.5M14.4 14.4l1.5 1.5M4.1 15.9l1.5-1.5M14.4 5.6l1.5-1.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><svg class="ti ti-dark" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><path d="M16.4 12.6A7 7 0 0 1 7.4 3.6a7 7 0 1 0 9 9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg><span class="themebtn-l">Auto</span></button>';
  /* jsonld: one structured-data object (or a list) for search engines (lib/seo.mjs); alt: a path to the page's markdown summary for LLMs */
  const page2 = (title, body, {cls='caderno', htmlCls='', nav='', scripts=[], bodyAttr='', desc=DEFAULT_DESC, og={}, jsonld=null, alt='', robots='index, follow', head=''}={}) =>
  '<!doctype html><html lang="pt-BR"'+(htmlCls?' class="'+htmlCls+'"':'')+'><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="'+robots+'"><title>'+esc(title)+' · '+BRAND+'</title><meta name="description" content="'+esc(desc)+'">'+ogTags({ogTitle: og.title || title+' · '+BRAND, ogDesc: og.desc || desc, ogImage: og.image, ogPath: og.path || '/', ogType: og.type})+(alt?'<link rel="alternate" type="text/markdown" href="'+esc(alt)+'">':'')+[].concat(jsonld||[]).map(ldScript).join('')+head+'<link rel="icon" href="'+FAV+'"><meta name="theme-color" content="#F7FBFD">'+
  '<script>'+THEME_INIT+'<\/script>'+
  '<link rel="preload" href="/fonts/instrument-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/plus-jakarta-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/assets/site.css?v='+ASSET_V+'"></head>'+
  '<body class="'+cls+'" '+bodyAttr+'><a class="skip" href="#main">Pular para o conteúdo</a>'+
  '<header class="mast"><div class="wrap mast-in"><a class="wordmark" href="/" aria-label="Arquivo GigaCast, página inicial"><span class="wm-a">GigaCast</span><span class="wm-b">arquivo</span></a>'+
  '<nav class="mnav" aria-label="Seções">'+NAV2.filter(r=>r[2]).map(([h,l,t])=>'<a href="'+h+'"'+(t>1?' class="t'+t+'"':'')+cur(h,nav)+'>'+l+'</a>').join('')+'</nav>'+
  '<details class="mmore" id="mmore" data-cur="'+curTier(nav)+'"><summary class="mmore-b"><span class="mm-hb" aria-hidden="true"></span><span class="mm-m">Menu</span><span class="mm-d">Mais</span><span class="mm-cv" aria-hidden="true"></span></summary>'+
  '<nav class="mpan" aria-label="Todas as seções"><ul>'+NAV2.map(([h,l,t])=>'<li'+(t?' class="q'+t+'"':'')+'><a href="'+h+'"'+cur(h,nav)+'>'+l+'</a></li>').join('')+'</ul></nav></details>'+
  (SEARCH_NAV.has(nav)?'':'<form class="msearch" action="/" role="search"><label for="mq" class="sr">Buscar nas transcrições</label><input id="mq" name="q" type="search" placeholder="Buscar uma frase…" autocomplete="off"><kbd aria-hidden="true">/</kbd></form>')+THEME_BTN+
  '</div></header><main id="main">'+body+'</main>'+
  '<footer class="foot"><div class="wrap foot-in"><div class="foot-brand"><p class="foot-wm"><span class="brand-of">ondefalou</span></p><p class="foot-tag">Busque qualquer trecho do GigaCast e pule direto pro segundo exato.</p></div><nav class="foot-n" aria-label="Rodapé"><div class="foot-g"><p class="foot-h">Explorar</p><ul><li><a href="/episodios/">Episódios</a></li><li><a href="/temas/">Temas</a></li><li><a href="/convidados/">Convidados</a></li><li><a href="/cortes/">Cortes</a></li><li><a href="/estatisticas/">Estatísticas</a></li></ul></div><div class="foot-g"><p class="foot-h">Coleções</p><ul><li><a href="/trilhas/">Por onde começar</a></li><li><a href="/guias/">Guias</a></li><li><a href="/evolucao/">Evolução das ideias</a></li><li><a href="/x/">Posts no X</a></li></ul></div><div class="foot-g"><p class="foot-h">Ferramentas</p><ul><li><a href="/busca/">Busca</a></li><li><a href="/pergunte/">Pergunte</a></li><li><a href="/dados/">Baixar os dados</a></li></ul></div><div class="foot-g"><p class="foot-h">Projeto</p><ul><li><a href="/sobre/">Como foi feito</a></li><li><a href="https://github.com/dmgobbi/ondefalou" rel="noopener">Código no GitHub</a></li><li><a href="/sobre/#apoie">Apoie o projeto</a></li><li><a href="https://www.youtube.com/@Gigacastbr" rel="noopener">YouTube @Gigacastbr</a></li></ul></div></nav><div class="foot-bar"><p class="foot-a">Arquivo <b>não oficial</b>, feito por fãs, do GigaCast de Alexandre Dubugras. Transcrições automáticas, com erros.</p><p class="foot-c">Um projeto <span class="brand-of">ondefalou</span> · dados <a href="/sobre/#licenca">CC BY 4.0</a> · <a href="https://github.com/dmgobbi/ondefalou" rel="noopener">código MIT</a></p></div></div></footer>'+
  '<script src="/assets/app.js?v='+ASSET_V+'"><\/script>'+scripts.map(s=>'<script src="/assets/'+s+'?v='+ASSET_V+'"><\/script>').join('')+'</body></html>';

  const tc = (id, t, cls='tc') => '<a class="'+cls+'" href="/v/'+id+'/?t='+Math.floor(t)+'">'+hms(t)+'</a>';
  const kindTxt = ty => ty==='live' ? '<span class="kind live"><i aria-hidden="true"></i>Live</span>' : '<span class="kind">Episódio</span>';
  return {page2, tc, kindTxt, SITE, ogImage, ASSET_V};
}
