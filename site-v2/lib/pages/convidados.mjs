// Guest pages: /convidados/ (directory) and /convidados/<slug>/ (one profile per guest).
import { esc, norm } from '../text.mjs';
import { dLong, dMid, durTxt } from '../format.mjs';
import { avatarSrc, dS, socialLinks, vsrc } from './common.mjs';
import { THEME_SKIP } from '../curation/home.mjs';
import { okQuote } from '../curation/rules.mjs';
import { personLd } from '../seo.mjs';

export function renderConvidados(site, output) {
  const { ASSET_V, SITE, attr, canon, chaptersOf, guestMap, guestProfile, guestNames, guests, kindTxt, ogImage, page2, slug, speakerAt, tagLabel, tagV, tc, videos } = site; const w = output.write;
  /* ---------- guests: directory + one profile per guest ----------
     Everything on a profile comes from the enrichment of the guest's own videos: role/bio, tags, chapters, key_takeaways and quotes, each with its real second.
     Quotes are attributed with attr(): the guest's name only when the speaker label at that second is a name, otherwise "no episódio" / "na live". */
  const okT = (id, t) => typeof t==='number' && t>=0 && t<=videos[id].duration_seconds;
  const unq = s => s.replace(/^["“]|["”]$/g,'');
  const sameName = (a, b) => { const x = norm(a).split(/\s+/), y = norm(b).split(/\s+/); return x[0]===y[0] && (x.length===1 || y.length===1 || x[x.length-1]===y[y.length-1]); };
  for (const g of guests) { g.vidsD = g.vids.slice().sort((a,b)=>videos[b].date.localeCompare(videos[a].date));
    const tc0 = {}; for (const id of g.vids) for (const t of new Set((videos[id].enrichment.tags||[]).map(canon))) if (!THEME_SKIP.has(t) && tagV[t]?.length>=2) tc0[t]=(tc0[t]||0)+1;
    g.tags = Object.entries(tc0).sort((a,b)=>b[1]-a[1]||tagV[b[0]].length-tagV[a[0]].length).map(([t])=>t);
    const bio = (videos[g.vids[0]].enrichment.guests||[]).find(x=>slug(x.name||'')===g.k)?.bio; if (!g.bio && bio) g.bio = bio; }
  const L0 = n => { const c = norm(n).charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };
  const byLetter = {}; for (const g of guests.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt'))) (byLetter[L0(g.name)] ??= []).push(g);
  const frequent = guests.filter(g=>g.vids.length>=2);
  /* the directory is a grid of cards: avatar (portrait or latest episode thumbnail), name, role and episode count. Each card is one link to the
     guest's profile; the verified social links (X, Instagram) live on the profile page only (/convidados/<slug>/), so no card has a second,
     nested action. The episode titles and themes stay in data-s, so the filter still finds a guest by any of them. */
  const epTxt = n => n===1 ? '1 episódio' : n+' episódios';
  const card = (g) => { const p = guestProfile(g.k);
    return '<a class="gcard" href="/convidados/'+g.k+'/"><img src="'+esc(avatarSrc(p.portrait, g.vidsD[0]))+'" alt="" width="320" height="180"'+' loading="lazy"'+' decoding="async"'+(p.portrait?' class="gph"':'')+'><span class="gc-n">'+esc(g.name)+'</span>'+(g.role?'<span class="gc-r">'+esc(g.role)+'</span>':'')+'<span class="gc-c">'+epTxt(g.vids.length)+'</span></a>'; };
  const guestLi = g => '<li id="'+g.k+'"'+dS(g.name, g.role, g.tags.map(tagLabel).join(' '), g.vids.map(id=>videos[id].title).join(' '))+'>'+card(g)+'</li>';
  w('convidados/index.html', page2('Convidados', '<div class="wrap gdir"><header class="page-h gdh"><div class="gdh-t"><h1>Convidados</h1><p class="dek">'+guests.length+' pessoas passaram pelo GigaCast, '+frequent.length+' delas mais de uma vez.</p></div>'+
  /* compact directory header (filter, count, "Lista compacta" and A-Z in two short rows) so the guest cards start in the first screen on a phone */
  '<div class="hubfilter gdh-f"><label for="gf" class="sr">Filtrar convidados</label><span class="gdh-in"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M13 13l4 4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg><input id="gf" type="search" placeholder="Nome, empresa ou tema" autocomplete="off" data-filter="#glist" data-count="gfc"></span><span id="gfc" class="ac" role="status" aria-live="polite"></span>'+
  /* photo switch: the directory opens without the photos (compact list, html.g-compact is in the static HTML); the button shows them (aria-pressed = photos shown). src/gthumbs.js runs right here, before the cards, so a saved "show photos" choice never flashes */
  '<button type="button" id="gthumb" class="gthumb" aria-pressed="false" aria-controls="glist" title="Mostrar fotos" aria-label="Mostrar fotos"><svg class="gt-l" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg><svg class="gt-g" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><rect x="2" y="2" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="9" y="2" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="2" y="9" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="9" y="9" width="5" height="5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><span class="gt-t">Mostrar fotos</span></button>'+
  '<script src="/assets/gthumbs.js?v='+ASSET_V+'"><\/script></div>'+
  '<nav class="az" aria-label="Letras"><ul class="hrail">'+Object.keys(byLetter).sort().map(L=>'<li><a href="#letra-'+L.toLowerCase().replace('#','outros')+'">'+L+'</a></li>').join('')+'</ul></nav></header>'+
  (frequent.length?'<section class="gtop" aria-labelledby="gq-h"><header class="row-h"><h2 id="gq-h">Quem mais voltou</h2></header><ul class="hrail hrail-g">'+frequent.map((g,i)=>'<li>'+card(g)+'</li>').join('')+'</ul></section>':'')+
  '<div id="glist">'+Object.keys(byLetter).sort().map(L=>'<section class="gletter" data-g id="letra-'+L.toLowerCase().replace('#','outros')+'"><h2 class="h-sec">'+L+'</h2><ol class="gcards">'+byLetter[L].map(guestLi).join('')+'</ol></section>').join('')+'</div>'+
  '<details class="how"><summary>Como montamos esta lista</summary><p>Nomes e cargos foram identificados por IA a partir do título e da conversa de cada vídeo. A foto é a miniatura do episódio mais recente, a menos que o convidado tenha um retrato próprio aqui. Os perfis nas redes só aparecem quando uma fonte pública confirma que a conta é da mesma pessoa.</p></details></div>',
   {nav:'/convidados/', htmlCls:'g-compact', scripts:['filtro.js'], desc:'Os '+guests.length+' convidados do GigaCast, com perfil, participações, temas e trechos no segundo exato.', og:{path:'/convidados/', title:'Convidados do GigaCast · '+guests.length+' pessoas'}}));
  for (const g of guests) {
    const voiced = (id, t) => { const sp = speakerAt(id, t); return !!(sp && !sp.generic && sameName(sp.label, g.name)); };
    const pv = {}; const quotes = []; for (const id of g.vidsD) for (const q of videos[id].enrichment.quotes||[]) if (okQuote(q) && okT(id, q.start_seconds)) quotes.push({id, ...q, mine: voiced(id, q.start_seconds)});
    const qShow = quotes.sort((a,b)=>(b.mine-a.mine)).filter(q=>(pv[q.id]=(pv[q.id]||0)+1)<=3).slice(0,8);
    const pk = {}; const lessons = []; for (const id of g.vidsD) for (const k of videos[id].enrichment.key_takeaways||[]) if (k.text && okT(id, k.start_seconds) && (pk[id]=(pk[id]||0)+1)<=4) lessons.push({id, ...k});
    const co = {}; for (const id of g.vids) for (const n of guestNames(id)) { const k = slug(n); if (k!==g.k && guestMap[k]) co[k]=(co[k]||0)+1; }
    const src = (id, t0) => '<p class="src">'+tc(id, t0)+' '+attr(id, t0)+(g.vids.length>1?' · <a href="/v/'+id+'/">'+esc(videos[id].title)+'</a>':'')+'</p>';
    const apps = g.vidsD.map(id=>{ const v = videos[id], en = v.enrichment; const chs = chaptersOf(id).filter(c=>okT(id, c.start));
      return '<li class="gapp"><p class="dateline">'+kindTxt(v.type)+' <time datetime="'+v.date+'">'+dLong(v.date)+'</time> · '+durTxt(v.duration_seconds)+'</p><h3><a href="/v/'+id+'/">'+esc(v.title)+'</a></h3>'+(en.summary?'<p class="gsum">'+esc(en.summary)+'</p>':'')+
        (chs.length?'<details class="gch"><summary>Capítulos ('+chs.length+')</summary><ol class="chlist">'+chs.map(c=>'<li'+vsrc('ch', id, c.start)+'>'+tc(id, c.start)+'<div><b class="vt">'+esc(c.title)+'</b>'+(c.sum?' <span>'+esc(c.sum)+'</span>':'')+'</div></li>').join('')+'</ol></details>':'')+'</li>'; }).join('');
    const lab = g.vids.length===1 ? '1 participação' : g.vids.length+' participações'; const gp = guestProfile(g.k);
    w('convidados/'+g.k+'/index.html', page2(g.name, '<div class="wrap"><article class="profile"><header class="page-h ghead"><p class="label"><a href="/convidados/">Convidados</a> / '+esc(g.name)+'</p><div class="gh-in"><img class="gav'+(gp.portrait?' gph':'')+'" src="'+esc(avatarSrc(gp.portrait, g.vidsD[0]))+'" alt="" width="320" height="320" decoding="async"><div class="gh-t"><h1>'+esc(g.name)+'</h1>'+(g.role?'<p class="dek">'+esc(g.role)+'</p>':'')+'<p class="gh-c">'+epTxt(g.vids.length)+'</p>'+socialLinks(gp.links, g.name)+'</div></div>'+(g.bio&&g.bio!==g.role?'<p class="gbio">'+esc(g.bio)+'</p>':'')+'<p class="small">'+lab+' no GigaCast'+(g.vids.length>1?', de '+dMid(videos[g.vidsD[g.vidsD.length-1]].date)+' a '+dMid(videos[g.vidsD[0]].date):', em '+dMid(videos[g.vidsD[0]].date))+'. Nome, cargo e descrição identificados por IA; confira no vídeo.</p></header>'+
    '<div class="topic-grid"><div class="topic-main">'+
    '<section aria-labelledby="pa-h"><h2 id="pa-h" class="h-sec">Participações</h2><ol class="gapps-l">'+apps+'</ol></section>'+
    (qShow.length?'<section aria-labelledby="pq-h"><h2 id="pq-h" class="h-sec">Frases dos episódios</h2><ul class="quotes">'+qShow.map(q=>'<li'+vsrc('q', q.id, q.start_seconds)+'><blockquote><p>“<span class="vt">'+esc(unq(q.text))+'</span>”</p></blockquote>'+src(q.id, q.start_seconds)+'</li>').join('')+'</ul></section>':'')+
    (lessons.length?'<section aria-labelledby="pl-h"><h2 id="pl-h" class="h-sec">Lições das conversas</h2><ol class="lessons">'+lessons.map(l=>'<li'+vsrc('kt', l.id, l.start_seconds)+'><p class="lesson vt">'+esc(l.text)+'</p>'+src(l.id, l.start_seconds)+'</li>').join('')+'</ol><p class="small">Lições e frases extraídas por IA das transcrições. O nome ao lado do tempo é de quem fala naquele segundo, quando a voz foi identificada.</p></section>':'')+
    '</div><aside class="margin" aria-label="Notas na margem">'+
    (g.tags.length?'<div class="mnote"><h2>Temas das conversas</h2><ul class="plain">'+g.tags.slice(0,10).map(t=>'<li><a href="/temas/'+t+'/">'+esc(tagLabel(t))+'</a><span class="pg">'+tagV[t].length+'</span></li>').join('')+'</ul></div>':'')+
    (Object.keys(co).length?'<div class="mnote"><h2>No mesmo vídeo</h2><ul class="plain">'+Object.entries(co).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k])=>'<li><a href="/convidados/'+k+'/">'+esc(guestMap[k].name)+'</a></li>').join('')+'</ul></div>':'')+
    '<div class="mnote"><a class="arrow" href="/busca/?q='+encodeURIComponent('"'+g.name+'"')+'">Onde mais “'+esc(g.name)+'” é citado</a><br><a class="arrow" href="/convidados/">Todos os convidados</a></div></aside></div></article></div>',
    {nav:'/convidados/', jsonld: personLd({SITE, g, profile: gp}), desc:(g.name+(g.role?', '+g.role:'')+': '+lab+' no GigaCast, com trechos no segundo exato.').slice(0,200), og:{path:'/convidados/'+g.k+'/', title:g.name+' no GigaCast', desc:(g.role?g.role+'. ':'')+lab.charAt(0).toUpperCase()+lab.slice(1)+' no GigaCast. Cada fala abre no segundo exato.', image:ogImage('convidados/'+g.k+'.jpg')||'https://i.ytimg.com/vi/'+g.vidsD[0]+'/hqdefault.jpg'}}));
  }
}
