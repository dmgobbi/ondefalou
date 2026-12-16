// Trilha pages: /trilhas/ and /trilhas/<slug>/.
import { esc } from '../text.mjs';
import { dMid, durTxt, hms, minTxt } from '../format.mjs';
import { vsrc, playMedia } from './common.mjs';

export function renderTrilhas(site, output) {
  const { attr, guestMap, guestNames, kindTxt, ogImage, page2, slug, tagLabel, tagV, tc, trilhas, videos } = site; const w = output.write;
  /* ---------- trilhas pages ---------- */
  const stopHTML = (s, i) => { const v = videos[s.id]; const gn = guestNames(s.id);
    return '<li class="stop"'+vsrc('ch', s.id, s.start)+'><p class="stepn"><span class="num">'+String(i+1).padStart(2,'0')+'</span> '+esc(s.step)+'</p>'+
    playMedia({id:s.id, start:s.start, end:s.start+s.len, label:'Tocar o trecho “'+s.title+'”, '+hms(s.start)+' de '+v.title})+
    '<h3><a href="/v/'+s.id+'/?t='+Math.floor(s.start)+'"><span class="vt">'+esc(s.title)+'</span></a></h3>'+
    '<p class="stopmeta">'+kindTxt(v.type)+' <a href="/v/'+s.id+'/">'+esc(v.title)+'</a>'+(gn.length?' · com '+gn.slice(0,3).map(n=>guestMap[slug(n)]?'<a href="/convidados/'+slug(n)+'/">'+esc(n)+'</a>':esc(n)).join(', '):'')+' · <time datetime="'+v.date+'">'+dMid(v.date)+'</time></p>'+
    (s.sum?'<p class="stopsum clamp">'+esc(s.sum)+'</p>':'')+
    (s.why?'<div class="why"'+vsrc('kt', s.id, s.why.start_seconds)+'><p class="why-l">Por que ouvir</p><p class="vt clamp">'+esc(s.why.text)+'</p><p class="src">'+tc(s.id, s.why.start_seconds)+' '+attr(s.id, s.why.start_seconds)+'</p></div>':'')+
    '<p class="go"><a class="btn" href="/v/'+s.id+'/?t='+Math.floor(s.start)+'">Ouvir a partir de '+hms(s.start)+'</a> <span class="small">trecho de '+minTxt(s.len)+' · vídeo de '+durTxt(v.duration_seconds)+'</span></p></li>'; };
  w('trilhas/index.html', page2('Por onde começar', '<div class="wrap narrowish"><header class="page-h"><p class="label">Trilhas</p><h1>Por onde começar</h1><p class="dek">'+trilhas.length+' trilhas para quem chegou agora: trechos em ordem, cada um no segundo em que o assunto começa.</p><details class="how"><summary>Como escolhemos</summary><p>Os trechos são capítulos gerados por IA a partir das transcrições e escolhidos por uma regra fixa (palavras-chave no título e no resumo do capítulo, temas do vídeo; cada vídeo entra em uma trilha só), não por curadoria manual. Confira sempre no vídeo.</p></details></header>'+
  '<ol class="trails less">'+trilhas.map(T=>'<li><h2><a href="/trilhas/'+T.slug+'/">'+esc(T.title)+'</a></h2><p class="ts">'+esc(T.sub)+' · '+T.stops.length+' trechos · '+minTxt(T.total)+'</p><p class="clamp">'+esc(T.dek)+'</p><ol class="tsteps less">'+T.stops.map(s=>'<li><a href="/v/'+s.id+'/?t='+Math.floor(s.start)+'">'+esc(s.title)+'</a> <span class="small">'+minTxt(s.len)+'</span></li>').join('')+'</ol><p><a class="arrow" href="/trilhas/'+T.slug+'/">Abrir a trilha</a></p></li>').join('')+'</ol>'+
  '<p class="entry">Depois das trilhas: <a href="/guias/">guias práticos</a> passo a passo e <a href="/evolucao/">como a visão do Alexandre mudou</a> ano a ano.</p><p class="entry">Prefere explorar sozinho? Veja os <a href="/temas/">temas</a>, os <a href="/convidados/">convidados</a> ou <a href="/busca/">busque uma frase</a>.</p></div>',
   {nav:'/trilhas/', scripts:['less.js'], desc:'Trilhas para começar no GigaCast: trechos em ordem sobre startups, vendas, carreira, investimento e IA, cada um no segundo exato.', og:{path:'/trilhas/', title:'Por onde começar no GigaCast · trilhas'}}));
  for (const T of trilhas) {
    const others = trilhas.filter(x=>x!==T); const tt = T.tags.filter(t=>tagV[t]);
    w('trilhas/'+T.slug+'/index.html', page2(T.title+' · trilha', '<div class="wrap"><article class="trail"><header class="page-h"><p class="label"><a href="/trilhas/">Por onde começar</a> / '+esc(T.title)+'</p><h1>'+esc(T.title)+'</h1><p class="dek">'+esc(T.sub)+'. '+esc(T.dek)+'</p><p class="small">'+T.stops.length+' trechos · '+minTxt(T.total)+' no total</p><details class="how"><summary>Como escolhemos</summary><p>Cada trecho é um capítulo gerado por IA; “por que ouvir” é uma lição extraída por IA daquele mesmo trecho, com o segundo em que foi dita.</p></details></header>'+
    '<div class="topic-grid"><div class="topic-main"><ol class="stops less">'+T.stops.map(stopHTML).join('')+'</ol></div>'+
    '<aside class="margin" aria-label="Notas na margem">'+(tt.length?'<div class="mnote"><h2>Temas desta trilha</h2><ul class="plain">'+tt.map(t=>'<li><a href="/temas/'+t+'/">'+esc(tagLabel(t))+'</a><span class="pg">'+tagV[t].length+'</span></li>').join('')+'</ul></div>':'')+
    (others.length?'<div class="mnote"><h2>Outras trilhas</h2><ul class="plain">'+others.map(x=>'<li><a href="/trilhas/'+x.slug+'/">'+esc(x.title)+'</a></li>').join('')+'</ul></div>':'')+
    '<div class="mnote"><a class="arrow" href="/busca/?q='+encodeURIComponent(T.title.split(' e ')[0])+'">Buscar “'+esc(T.title.split(' e ')[0])+'” nas transcrições</a></div></aside></div></article></div>',
    {nav:'/trilhas/', scripts:['clips.js','less.js'], desc:T.title+': '+T.stops.length+' trechos do GigaCast em ordem, cada um no segundo exato.', og:{path:'/trilhas/'+T.slug+'/', title:'Trilha '+T.title+' · ondefalou', desc:T.sub+'. '+T.stops.length+' trechos em ordem, '+minTxt(T.total)+' no total, cada um no segundo exato.', image:ogImage('trilhas/'+T.slug+'.png')}}));
  }
}
