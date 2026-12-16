// Topic pages: /temas/ (index with groups, letters and a top-12 strip) and /temas/<tag>/ (one page per canonical tag).
import { esc, norm } from '../text.mjs';
import { cap1, dMid } from '../format.mjs';
import { dS, themeHeading, themeHeadingText } from './common.mjs';
import { THEME_SKIP } from '../curation/home.mjs';
import { isHost } from '../speakers.mjs';
import { okQuote } from '../curation/rules.mjs';

export function renderTemas(site, output) {
  const { archList, attr, canon, cat, catById, chapterAt, chaptersOf, evolucao, guestNames, guias, isAlexAt, kwFor, page2, slug, tagLabel, tagV, tagsSorted, tc, topics, videos, vids } = site; const w = output.write;
  const evolForTag = t => evolucao.find(e=>e.tags.includes(t));
  const guiasForTag = t => guias.filter(g=>g.tags.includes(t));
  /* ---------- topics index + topic pages (Caderno) ---------- */
  const letters = {}; const rare = tagsSorted.filter(([t,ids])=>ids.length<2); for (const [t,ids] of tagsSorted.filter(([t,ids])=>ids.length>=2)) { const L = norm(tagLabel(t)).charAt(0).toUpperCase(); (letters[L] ??= []).push([t,ids.length]); }
  /* Topic hub groups: an editorial grouping of the existing canonical tags (only tags that exist are shown, each with its real video count). */
  const TEMA_GROUPS = [
    ['Empreender e startups', ['empreendedorismo','startups','y-combinator','bootstrapping','building-in-public','saas','b2b','pivotagem','exit','pitch','mentoria','networking','inovacao','startups-brasil','silicon-valley','vale-do-silicio']],
    ['Dinheiro e investimento', ['fundraising','venture-capital','investimentos','investimento-anjo','valuation','fintech','credito','pagamentos','open-finance','banco-central','mercado-financeiro','cripto','blockchain','tokenizacao','seguros','insurtech']],
    ['Vendas, marketing e crescimento', ['vendas','vendas-b2b','marketing-digital','marketing','growth','growth-hacking','branding','trafego-pago','storytelling','ecommerce','varejo','whatsapp']],
    ['Gestão, pessoas e cultura', ['gestao','lideranca','cultura-organizacional','cultura','contratacao','recrutamento','meritocracia','produtividade','resiliencia','saude-mental','trabalho-remoto','estrategia']],
    ['Tecnologia e IA', ['ia','tecnologia','programacao','engenharia-de-software','product-management','produto','carreira-tech']],
    ['Carreira e educação', ['carreira','educacao','ita','stanford','harvard','fundacao-estudar','edtech']],
    ['Setores', ['saude','healthtech','logistica','agronegocio','imobiliario','educacao-financeira']]];
  const temaGroups = TEMA_GROUPS.map(([g,ts])=>[g, ts.filter((t,i)=>tagV[t] && ts.indexOf(t)===i).sort((a,b)=>tagV[b].length-tagV[a].length)]).filter(([g,ts])=>ts.length>=2);
  const topTags = tagsSorted.filter(([t])=>!THEME_SKIP.has(t)).slice(0,12); const topMax = topTags.length ? topTags[0][1].length : 1;
  w('temas/index.html', page2('Temas', '<div class="wrap"><header class="page-h"><p class="label">Índice</p><h1>Temas, pessoas e empresas</h1><p class="dek">'+tagsSorted.length+' temas extraídos por IA de cada vídeo, organizados como o índice remissivo de um livro. O número indica em quantos vídeos o tema aparece.</p>'+
  '<div class="hubfilter"><label for="tf" class="sr">Filtrar temas</label><input id="tf" type="search" placeholder="Filtrar temas, ex.: vendas, cripto, ITA" autocomplete="off" data-filter="#temas-all" data-count="tfc"><span id="tfc" class="ac" role="status" aria-live="polite"></span></div>'+
  '<p class="entry">Também: <a href="/trilhas/">trilhas para começar</a> · <a href="/guias/">guias práticos</a> · <a href="/evolucao/">como a visão mudou</a> · <a href="/convidados/">convidados</a> · <a href="/busca/">busca nas transcrições</a></p></header><div id="temas-all">'+
  '<section aria-labelledby="tt-h" data-g><h2 id="tt-h" class="h-sec">Os mais cobertos</h2><ol class="topbars">'+topTags.map(([t,ids])=>'<li'+dS(tagLabel(t),t)+'><a href="/temas/'+t+'/">'+esc(cap1(tagLabel(t)))+'</a><span class="bar" aria-hidden="true"><i style="width:'+(ids.length/topMax*100).toFixed(1)+'%"></i></span><span class="pg">'+ids.length+'</span></li>').join('')+'</ol></section>'+
  '<section aria-labelledby="tg-h"><h2 id="tg-h" class="h-sec">Por assunto</h2><div class="tgroups">'+temaGroups.map(([g,ts])=>'<section class="tgroup" data-g><h3>'+esc(g)+'</h3><ul class="plain">'+ts.map(t=>'<li'+dS(tagLabel(t),t,g)+'><a href="/temas/'+t+'/">'+esc(cap1(tagLabel(t)))+'</a><span class="pg">'+tagV[t].length+'</span></li>').join('')+'</ul></section>').join('')+'</div></section>'+
  '<section aria-labelledby="ti-h"><h2 id="ti-h" class="h-sec">De A a Z</h2><div class="bookindex">'+Object.keys(letters).sort().map(L=>'<section data-g><h2>'+L+'</h2><ul>'+letters[L].sort((a,b)=>tagLabel(a[0]).localeCompare(tagLabel(b[0]),'pt')).map(([t,n])=>'<li'+dS(tagLabel(t),t)+'><a href="/temas/'+t+'/">'+esc(tagLabel(t))+'</a><span class="pg">'+n+'</span></li>').join('')+'</ul></section>').join('')+'</div>'+
  '<details class="rare" data-g><summary>Mais '+rare.length+' temas que aparecem em um vídeo só</summary><ul class="names">'+rare.sort((a,b)=>tagLabel(a[0]).localeCompare(tagLabel(b[0]),'pt')).map(([t])=>'<li'+dS(tagLabel(t),t)+'><a href="/temas/'+t+'/">'+esc(tagLabel(t))+'</a></li>').join('')+'</ul></details></section></div>'+
  '<div class="twocol"><section><h2 class="h-sm">Pessoas citadas</h2><ul class="plain">'+topics.people.filter(([n])=>!isHost(n)).slice(0,60).map(([n,c])=>'<li><a href="/busca/?q='+encodeURIComponent('"'+n+'"')+'">'+esc(n)+'</a><span class="pg">'+c+'</span></li>').join('')+'</ul></section>'+
  '<section><h2 class="h-sm">Empresas citadas</h2><ul class="plain">'+topics.companies.slice(0,60).map(([n,c])=>'<li><a href="/busca/?q='+encodeURIComponent('"'+n+'"')+'">'+esc(n)+'</a><span class="pg">'+c+'</span></li>').join('')+'</ul></section></div></div>', {nav:'/temas/', scripts:['filtro.js'], desc:'Os temas do GigaCast agrupados por assunto, dos mais cobertos aos mais raros, cada um com lições e frases no segundo exato.', og:{path:'/temas/', title:'Temas do GigaCast · índice'}}));

  const years = [...new Set(cat.map(v=>v.date.slice(0,4)))].sort();
  const perYearAll = Object.fromEntries(years.map(y=>[y, vids.filter(id=>videos[id].date.startsWith(y)).length]));
  for (const [t, ids] of tagsSorted) {
    const kw = kwFor(t); const lab = tagLabel(t); const idsR = ids.slice().sort((a,b)=>videos[b].date.localeCompare(videos[a].date));
    const rel = (id, txt, at) => { const ch = chapterAt(id, at); const hay = ' '+norm(txt+' '+(ch?ch.title+' '+ch.sum:''))+' '; return kw.some(k=>hay.includes(k)); };
    let lessons = []; for (const id of idsR) for (const k of videos[id].enrichment.key_takeaways||[]) if (rel(id,k.text,k.start_seconds)) lessons.push({id,...k});
    if (lessons.length < 8) { const have = new Set(lessons.map(l=>l.id)); for (const id of idsR) { if (have.has(id)) continue; const k=(videos[id].enrichment.key_takeaways||[])[0]; if (k) lessons.push({id,...k}); if (lessons.length>=8) break; } }
    const perVid = {}; lessons = lessons.filter(l=>(perVid[l.id]=(perVid[l.id]||0)+1)<=2).slice(0,24);
    let quotes = []; for (const id of idsR) for (const q of videos[id].enrichment.quotes||[]) if (okQuote(q) && rel(id,q.text,q.start_seconds)) quotes.push({id,...q});
    const pq = {}; quotes = quotes.filter(q=>(pq[q.id]=(pq[q.id]||0)+1)<=1).slice(0,14);
    const chs = []; for (const id of idsR) for (const c of chaptersOf(id)) { const hay=' '+norm(c.title+' '+c.sum)+' '; if (kw.some(k=>hay.includes(k))) chs.push({id,...c}); }
    const py = Object.fromEntries(years.map(y=>[y, ids.filter(id=>videos[id].date.startsWith(y)).length]));
    const maxY = Math.max(1,...years.map(y=>perYearAll[y]));
    const bars = '<svg class="bars" viewBox="0 0 '+(years.length*44)+' 120" role="img" aria-label="Vídeos sobre o tema por ano">'+years.map((y,i)=>{ const hA=perYearAll[y]/maxY*90, hT=py[y]/maxY*90; return '<rect x="'+(i*44+8)+'" y="'+(100-hA)+'" width="28" height="'+hA+'" class="ba"/><rect x="'+(i*44+8)+'" y="'+(100-hT)+'" width="28" height="'+hT+'" class="bt"/><text x="'+(i*44+22)+'" y="116" text-anchor="middle">'+y+'</text><text x="'+(i*44+22)+'" y="'+(96-hA)+'" text-anchor="middle" class="bn">'+py[y]+'</text>'; }).join('')+'</svg>';
    const co = {}; for (const id of ids) for (const t2 of new Set((videos[id].enrichment.tags||[]).map(canon))) if (t2!==t) co[t2]=(co[t2]||0)+1;
    const coL = Object.entries(co).sort((a,b)=>b[1]-a[1]).slice(0,8);
    const gc = {}; for (const id of ids) for (const n of guestNames(id)) gc[n]=(gc[n]||0)+1; const gL = Object.entries(gc).sort((a,b)=>b[1]-a[1]).slice(0,8);
    const shown = quotes.length ? quotes.map(q=>[q.id,q.start_seconds]) : lessons.map(l=>[l.id,l.start_seconds]);
    const allAlex = shown.length>0 && shown.every(([i,t0])=>isAlexAt(i,t0));
    const src = (id,t0) => '<p class="src">'+tc(id,t0)+' '+attr(id,t0)+' · <a href="/v/'+id+'/">'+esc(videos[id].title)+'</a> <span class="dt">'+dMid(videos[id].date)+'</span></p>';
    w('temas/'+t+'/index.html', page2(themeHeadingText(lab, allAlex), '<div class="wrap"><article class="topic"><header class="page-h"><p class="label"><a href="/temas/">Temas</a> / '+esc(lab)+'</p><h1>'+themeHeading(lab, allAlex)+'</h1><p class="dek">'+ids.length+' '+(ids.length===1?'vídeo toca':'vídeos tocam')+' no tema. Abaixo estão as lições e as frases ligadas a ele, cada uma com o segundo exato em que foi dita. Extraídas por IA das transcrições, então confira no vídeo.</p></header>'+
    '<div class="topic-grid"><div class="topic-main">'+
    (lessons.length?'<section aria-labelledby="l-h"><h2 id="l-h" class="h-sec">Lições</h2><ol class="lessons">'+lessons.map(l=>'<li><p class="lesson">'+esc(l.text)+'</p>'+src(l.id,l.start_seconds)+'</li>').join('')+'</ol></section>':'')+
    (quotes.length?'<section aria-labelledby="q-h"><h2 id="q-h" class="h-sec">Frases</h2><ul class="quotes">'+quotes.map(q=>'<li><blockquote><p>“'+esc(q.text.replace(/^["“]|["”]$/g,''))+'”</p></blockquote>'+src(q.id,q.start_seconds)+'</li>').join('')+'</ul></section>':'')+
    (chs.length?'<section aria-labelledby="c-h"><h2 id="c-h" class="h-sec">Trechos sobre o tema</h2><ol class="chlist">'+chs.slice(0,30).map(c=>'<li>'+tc(c.id,c.start)+'<div><b>'+esc(c.title)+'</b>'+(c.sum?' <span>'+esc(c.sum)+'</span>':'')+'<span class="ep"> · '+esc(videos[c.id].title)+'</span></div></li>').join('')+'</ol></section>':'')+
    '<section aria-labelledby="e-h"><h2 id="e-h" class="h-sec">Todos os vídeos do tema</h2>'+archList(idsR.map(id=>catById[id]))+'</section>'+
    '</div><aside class="margin" aria-label="Notas na margem"><div class="mnote"><h2>Ao longo do tempo</h2>'+bars+'<p class="small">Em azul, vídeos com o tema; em cinza, todos os vídeos do ano.</p>'+(evolForTag(t)?'<p><a class="arrow" href="/evolucao/'+evolForTag(t).slug+'/">Como a visão mudou: '+esc(evolForTag(t).title)+', ano a ano</a></p>':'')+'</div>'+
    (guiasForTag(t).length?'<div class="mnote"><h2>Guias</h2><ul class="plain">'+guiasForTag(t).map(g=>'<li><a href="/guias/'+g.slug+'/">'+esc(g.title)+'</a></li>').join('')+'</ul></div>':'')+
    (gL.length?'<div class="mnote"><h2>Quem fala disso</h2><ul class="plain">'+gL.map(([n,c])=>'<li><a href="/convidados/'+slug(n)+'/">'+esc(n)+'</a><span class="pg">'+c+'</span></li>').join('')+'</ul></div>':'')+
    (coL.length?'<div class="mnote"><h2>Temas vizinhos</h2><ul class="plain">'+coL.map(([t2,c])=>'<li><a href="/temas/'+t2+'/">'+esc(tagLabel(t2))+'</a><span class="pg">'+c+'</span></li>').join('')+'</ul></div>':'')+
    '<div class="mnote"><a class="arrow" href="/busca/?q='+encodeURIComponent(lab)+'">Buscar “'+esc(lab)+'” nas transcrições</a><br><a class="arrow" href="/pergunte/?q='+encodeURIComponent('O que o Alexandre pensa sobre '+lab+'?')+'">Perguntar ao arquivo sobre '+esc(lab)+'</a></div></aside></div></article></div>', {nav:'/temas/', og:{path:'/temas/'+t+'/', title:themeHeadingText(lab, allAlex)+' · ondefalou', desc:'Lições, frases e trechos do GigaCast sobre '+lab+', cada um com o segundo exato.'}}));
  }
}
