// The search view, rendered on / (the home) and on /busca/ (older links). A slim search field with the search time inside it, one
// line with "Busca híbrida" and the "Experimente:" chips, then two columns: the filters on the left ("Quem falou" as one segmented
// bar, Período, Tipo, the guest checklist), a bottom sheet behind "Filtros" under 1024px; the passages on the right under one
// toolbar (count, Um por episódio, Relevância | Mais recentes | Mais antigos, a quiet Compartilhar) and the active filters as removable chips. Passages show from the first paint, newest first, before
// anything is typed. src/busca.js runs it; every choice lives in the URL (?q, who, guest, sort, period, type, one), so a shared link
// opens the same search. The counts printed here are archive-wide; busca.js replaces them with counts for the current search.
//
//   searchView(site, {h1, em, sub}) -> HTML of the view; em is the last word of the heading, set in italic (inside <div class="wrap busca">);
//     sub(nums) -> the line under the heading as HTML, from the live counts {videos, chunks, hours, withTranscript} (default: hours and videos)
//   TRY -> the "Experimente:" chips: [label, params]
import { esc } from '../text.mjs';

/* "De onde veio o BIP?" first: the oldest live where "bip" is said is where the chat starts asking for it (lives only, because an
   older episode uses "bip" for basis points). The others are searches that land on strong moments. */
export const TRY = [
  ['De onde veio o BIP?', {q:'bip', sort:'oldest', type:'live'}],
  /* the pyramid meme starts in the 2026-12-06 live, where Alexandre reads GC Soares's chat message about the pyramids of Egypt */
  ['A pirâmide do GC Soares', {q:'pirâmide GC Soares', sort:'oldest', type:'live'}],
  /* the chat regular "Capivarafy": the first spelling in the archive is "Capivarify" (2025-09-19 live, 2:09:21); the search folds every spelling (GC.alias) */
  ['Capivarafy', {q:'capivarafy', sort:'oldest', type:'live'}],
  ['Y Combinator', {q:'Y Combinator'}],
  ['primeiros funcionários', {q:'primeiros funcionários'}],
  ['como achar cofundador', {q:'como achar cofundador'}],
  ['vender antes de construir', {q:'vender antes de construir'}],
];
const href = p => '/?'+Object.entries(p).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&amp;');
const fmt = n => n.toLocaleString('pt-BR');

export function searchView(site, {h1 = 'Tudo o que foi dito no GigaCast, no segundo', em = 'exato.', sub = null} = {}) {
  const { ALEXSTAT: AL, GUESTSTAT: GU, cat, chunksPerVideo: cpv, stats, vmeta, N } = site;
  const S = {...stats, hours: Math.round(stats.hours)}, nv = Object.keys(cpv).filter(id => cpv[id]).length;
  /* guests by archive-wide passages: every chunk of every video the guest is in (the same rule the checklist uses on a search) */
  const gc = new Map(); for (const v of cat) for (const name of new Set((v.guests||[]).map(g=>g.name).filter(n=>n && n!=='Alexandre Dubugras'))) gc.set(name, (gc.get(name)||0) + (cpv[v.id]||0));
  const glist = [...gc].filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt-BR'));
  const years = [...new Set(cat.filter(v=>cpv[v.id]).map(v=>String(v.date||'').slice(0,4)).filter(y=>/^\d{4}$/.test(y)))].sort().reverse();
  const opt = (v, l, sel) => '<option value="'+v+'"'+(sel?' selected':'')+'>'+esc(l)+'</option>';
  const who = [['', 'Qualquer', ''], ['alex', 'Alex', fmt(AL.chunks)], ['guest', 'Convidados', fmt(GU.chunks)]];
  const sorts = [['relevance', 'Relevância'], ['newest', 'Mais recentes'], ['oldest', 'Mais antigos']];
  const ICON = '<svg class="qi" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  const hero = '<header class="hero"><p class="kick">Arquivo aberto do GigaCast</p><h1 id="hero-h">'+esc(h1)+(em?' <em>'+esc(em)+'</em>':'')+'</h1>'+
    '<p class="hero-s">'+(sub ? sub({videos: S.videos, chunks: fmt(N), hours: S.hours, withTranscript: S.withTranscript}) : '<span class="num">'+S.hours+'</span> horas, '+S.videos+' lives e episódios do Alexandre Dubugras, '+S.withTranscript+' com transcrição.')+'</p></header>';
  /* Enter submits (one field, no button); the time of the last search shows inside the field, on the right */
  const form = '<form id="form" class="sform" role="search" action="/"><label for="q" class="sr">Buscar uma ideia, um nome ou uma frase</label>'+
    '<div class="qrow">'+ICON+'<input id="q" name="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="Busque uma ideia, nome ou “frase exata”"><span id="lat" class="lat" hidden></span></div></form>';
  const chips = '<div class="try"><p class="hyb"><span aria-hidden="true">✦</span> Busca híbrida · palavras + sentido</p><p class="try-l" id="try-l">Experimente:</p><ul class="try-c" aria-labelledby="try-l">'+
    TRY.map(([l,p])=>'<li><a class="try-chip" href="'+href(p)+'">'+esc(l)+'</a></li>').join('')+'</ul></div>';
  const whoBox = '<fieldset class="fwho"><legend class="flab">Quem falou</legend><div class="segc">'+
    who.map(([v,l,n],i)=>'<label><input class="vh" type="radio" name="who" value="'+v+'"'+(i===0?' checked':'')+'><span>'+esc(l)+(n?' <b class="n" data-who="'+v+'">'+n+'</b>':'')+'</span></label>').join('')+'</div>'+
    '<p class="who-note" id="whonote">Só trechos com a voz identificada pelo nome, o que vale para '+AL.namedVideos+' dos '+S.videos+' vídeos.</p></fieldset>';
  const guestBox = '<fieldset class="gpick"><legend class="flab">Convidado <span id="gfc" class="gfc"></span></legend>'+
    '<label for="gq" class="sr">Buscar convidado</label><input id="gq" class="gq" type="search" autocomplete="off" placeholder="Buscar convidado…">'+
    '<div id="gf" class="gf"><ul class="grows" aria-label="Convidados e número de trechos">'+glist.map(([g,n])=>'<li><label class="gr"><input type="checkbox" value="'+esc(g)+'"><span class="gn">'+esc(g)+'</span><span class="n">'+fmt(n)+'</span></label>').join('')+'</ul>'+
    '<p class="gnone" hidden>Nenhum convidado com esse nome.</p></div></fieldset>';
  /* Período and Tipo sit with the other filters: the left column on wide screens, the "Filtros" drawer on narrower ones */
  const whenBox = '<div class="fsel"><div><label class="flab" for="period">Período</label><span class="sel"><select id="period" name="period">'+opt('','Todo o período',1)+opt('1m','Último mês')+opt('6m','Últimos 6 meses')+opt('1y','Último ano')+years.map(y=>opt(y,y)).join('')+'</select></span></div>'+
    '<div><label class="flab" for="type">Tipo</label><span class="sel"><select id="type" name="type">'+opt('','Lives e episódios',1)+opt('live','Lives')+opt('episode','Episódios')+'</select></span></div></div>';
  const SHARE = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="3.5" r="2"/><circle cx="4" cy="8" r="2"/><circle cx="12" cy="12.5" r="2"/><path d="M5.8 7l4.4-2.5M5.8 9l4.4 2.5"/></g></svg>';
  const bar = '<div class="rbar" id="rbar"><p id="info" class="info" role="status" aria-live="polite"><b>'+fmt(N)+'</b> trechos em <b>'+nv+'</b> vídeos</p><div class="rctl">'+
    '<button type="button" id="ftog" class="ftog" aria-expanded="false" aria-controls="filt">Filtros <span id="fn" class="gfc"></span></button>'+
    '<label class="tgl"><input class="vh" type="checkbox" id="one" name="one"><span>Um por episódio</span></label>'+
    '<fieldset class="seg sortc"><legend class="sr">Ordenar</legend>'+sorts.map(([v,l],i)=>'<label><input class="vh" type="radio" name="sort" value="'+v+'"'+(i===0?' checked':'')+'><span>'+esc(l)+'</span></label>').join('')+'</fieldset>'+
    '<button type="button" id="share" class="shareb">'+SHARE+'<span class="shl">Compartilhar</span></button></div></div>'+
    /* the filters in use, one chip each: a tap removes that filter (src/busca.js fills it) */
    '<ul class="fchips" id="fchips" hidden></ul><p class="rnote small" id="rnote" hidden></p>';
  const keybox = vmeta.gvec.coverage>0 ? '<details class="keybox"><summary>Opcional: usar sua chave do Gemini para uma busca por sentido extra</summary><div id="keystate" class="small"></div><div id="keyform" class="keyrow"><label for="keyin" class="sr">Chave da API do Gemini</label><input id="keyin" type="password" placeholder="AIza…" autocomplete="off"><button type="button" id="keysave" class="btn">Salvar</button> <a href="https://aistudio.google.com/apikey" rel="noopener">Pegar uma chave grátis</a></div><p class="small">A chave fica só neste navegador e só é enviada ao Google.</p></details>' : '';
  return '<div class="wrap busca" id="sv">'+hero+form+chips+
    /* under 1024px the filters open as a bottom sheet; busca.js adds its header (title, close), footer (Limpar, "Ver N trechos") and backdrop */
    '<div class="sgrid"><aside class="filt" id="filt"><div class="fsh-b">'+whoBox+whenBox+guestBox+'</div></aside>'+
    '<section class="res" aria-label="Trechos" id="res">'+bar+'<aside class="xbox" id="xbox" aria-label="Posts de @xandubugras no X" hidden></aside><ol id="out" class="results quotes"></ol><p class="more-w"><button type="button" id="more" class="btn" hidden>Mais trechos</button></p>'+
    keybox+'<p class="small semnote" id="semnote"></p></section></div></div>';
}
