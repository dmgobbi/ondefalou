// Tool pages: /busca/ (search), /pergunte/ (ask), /cortes/ (clip candidates). /x/ is lib/pages/x.mjs.
import { esc } from '../text.mjs';
import { cap1, hms } from '../format.mjs';
import { clipOk, clipCard, CLIP_KIND } from './common.mjs';
import { searchView } from './search-view.mjs';

const CORTES_PER_KIND = 24;  // cards per kind on /cortes/; each card is about 1 KB, so the page stays under about 150 KB

export function renderTools(site, output) {
  const { ALEXSTAT, stats: S, chaptersOf, chunksPerVideo, clips, page2, tc, videos, vids, vmeta, xposts, N } = site; const w = output.write;
  /* chapter titles for the search cards ("episode · chapter"): {videoId: [[start, title], ...]}, only chapters inside the video */
  const chap = {}; for (const id of vids) { const v = videos[id]; if (!v) continue;
    const cs = chaptersOf(id).filter(c => typeof c.start==='number' && c.start>=0 && c.start<=v.duration_seconds && c.title).map(c => [Math.floor(c.start), c.title]);
    if (cs.length) chap[id] = cs; }
  w('data/search/chapters.json', JSON.stringify(chap));
  /* ---------- /busca/: the same search view as the home, kept so older links (and the WebSite SearchAction) keep working with
     their query. Its canonical is the home, since both show the same thing. ---------- */
  w('busca/index.html', page2('Busca', searchView(site, {h1:'Buscar no que foi dito no GigaCast', em:''}), {nav:'/busca/', scripts:['api.js','player.js','xsearch.js','busca.js'],
    desc:'Busque uma frase, uma ideia ou um nome nas transcrições do GigaCast e ouça a partir do segundo exato.',
    og:{path:'/', title:'Buscar no que foi dito no GigaCast', desc:'Busque uma frase, uma ideia ou um nome nas transcrições do GigaCast e ouça a partir do segundo exato.', image: site.ogImage('home.png')}}));

  /* ---------- ask (Caderno): the question first; key, provider, model and "Só o Alexandre" in a settings popover. "Conversar com"
     on the left: the whole archive, or one episode when the link carries ?ep=<videoId> (src/pergunte.js fills its title, scopes the
     search to it and swaps the suggestions for the episode ones in EP_SUG) ---------- */
  const SUG = [['Levantar investimento cedo demais','O que o Alexandre acha de levantar investimento cedo demais?'],['Entrar na Y Combinator','Quais conselhos ele dá para quem quer entrar na Y Combinator?'],['Os primeiros funcionários','Como ele pensa a contratação dos primeiros funcionários?'],['Morar nos Estados Unidos','O que ele aprendeu morando nos Estados Unidos?']];
  const GEAR = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h7M13 4h1M2 12h1M7 12h7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="11" cy="4" r="2" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="5" cy="12" r="2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
  const EP_SUG = [['Resumo em 5 tópicos','Resuma esta conversa em 5 tópicos.'],['Momentos mais surpreendentes','Quais foram os momentos mais surpreendentes?'],['Conselhos práticos','Quais conselhos práticos apareceram neste episódio?']];
  const nvid = Object.keys(chunksPerVideo).filter(id => chunksPerVideo[id]).length;
  const conv = '<aside class="convc" aria-labelledby="conv-l"><p class="flab" id="conv-l">Conversar com</p>'+
    '<button type="button" class="convo" id="conv-all" aria-pressed="true"><b>Todos os episódios</b><span>'+nvid+' episódios · '+N.toLocaleString('pt-BR')+' trechos</span></button>'+
    '<button type="button" class="convo" id="conv-ep" aria-pressed="false" hidden><b id="conv-t"></b><span id="conv-s"></span></button></aside>';
  w('pergunte/index.html', page2('Pergunte ao arquivo', '<div class="wrap ask askg">'+conv+'<div class="askm"><header class="ask-h"><h1>Pergunte ao arquivo</h1><p class="ask-dek">Respostas sobre o que foi dito no GigaCast, cada uma com o trecho para ouvir no segundo exato.</p></header>'+
  '<form id="askf" class="askbox" novalidate><label for="aq" class="sr">Sua pergunta</label><textarea id="aq" rows="2" maxlength="500" placeholder="Pergunte sobre qualquer live ou episódio…"></textarea>'+
  '<div class="askrow"><details class="setd" id="setd"><summary class="sets" id="sets" aria-label="Ajustes: chave, modelo e filtro"><span class="dot" aria-hidden="true"></span>'+GEAR+'<span id="setl">Ajustes</span></summary>'+
  '<div class="setp" id="setp"><div class="freef" id="freef" hidden><p><b>Modo grátis.</b> Responde com um modelo aberto que roda na Cloudflare (Workers AI), sem chave e sem cadastro: até 10 perguntas por hora. Para usar Gemini, Claude, GPT ou Grok, escolha “Minha chave”.</p></div>'+
  '<div class="byokf" id="byokf"><div class="fld"><label for="prov">Provedor</label><select id="prov"></select></div>'+
  '<div class="fld" id="basef" hidden><label for="base">Endereço da API</label><input id="base" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://…/v1"><p class="fe" id="basee" role="alert"></p></div>'+
  '<div class="fld"><label for="keyin" id="keyl">Chave da API</label><div class="keyline" id="keyform"><input id="keyin" type="password" autocomplete="off" spellcheck="false"><button type="button" id="keysave" class="sbtn">Salvar</button></div><p class="keyst" id="keystate"></p><p class="fh" id="keyhint"></p></div>'+
  '<div class="fld"><label for="models" id="modl">Modelo</label><select id="models" aria-describedby="modh"></select><input id="model" type="text" autocomplete="off" spellcheck="false" aria-labelledby="modl" placeholder="ID exato do modelo" hidden><p class="fh" id="modh"></p></div></div>'+
  '<div class="fld"><label class="tog"><input class="vh" type="checkbox" id="onlyalex"><span>Só o Alexandre</span></label><p class="fh">Usa só trechos em que a voz foi identificada como Alexandre Dubugras: '+ALEXSTAT.chunks.toLocaleString('pt-BR')+' trechos em '+ALEXSTAT.videos+' vídeos com vozes nomeadas. Nos outros vídeos as vozes ainda não têm nome, então o filtro não os alcança.</p></div>'+
  '<p class="fh priv" id="priv">No modo grátis, a pergunta e os trechos públicos encontrados vão para o servidor do arquivo (Cloudflare Workers AI), sem guardar nada que identifique você. Com “Minha chave”, a chave fica só neste navegador e vai direto para o provedor escolhido: nunca passa pelo servidor do arquivo e nunca entra numa resposta compartilhada. Perguntas sobre o arquivo todo e suas respostas ficam guardadas, sem identificar ninguém, para responder na hora quem perguntar o mesmo.</p></div></details>'+
  '<span class="eppill" id="eppill" hidden>1 episódio</span><button type="submit" id="ask" class="askgo">Perguntar</button></div></form>'+
  /* IA: Grátis (default without a saved key: /api/ask, Cloudflare Workers AI, no key) or Minha chave (BYOK, straight from this browser) */
  '<div class="modes access" id="access" role="group" aria-labelledby="accl" aria-describedby="acch"><span class="mlab" id="accl">IA</span><button type="button" data-acc="free" aria-pressed="true">Grátis (sem chave)</button><button type="button" data-acc="byok" aria-pressed="false">Minha chave (BYOK)</button><span class="modeh" id="acch">Sem chave e sem cadastro.</span></div>'+
  /* Modo: Direta (default, one fast model call, ~12 passages) or Aprofundada (wider search, up to 24 passages); src/pergunte.js keeps the choice */
  '<div class="modes" id="modes" role="group" aria-labelledby="model2" aria-describedby="modeh"><span class="mlab" id="model2">Modo</span><button type="button" data-mode="direta" aria-pressed="true">Direta</button><button type="button" data-mode="aprofundada" aria-pressed="false">Aprofundada</button><span class="modeh" id="modeh">Mais rápida: os trechos mais fortes, resposta em segundos.</span></div>'+
  '<ul class="sugc" id="sug" aria-label="Sugestões de pergunta">'+SUG.map(([l,q])=>'<li><button type="button" data-q="'+esc(q)+'">'+esc(l)+'</button></li>').join('')+'</ul>'+
  '<ul class="sugc" id="sugep" aria-label="Sugestões de pergunta sobre este episódio" hidden>'+EP_SUG.map(([l,q])=>'<li><button type="button" data-q="'+esc(q)+'">'+esc(l)+'</button></li>').join('')+'</ul>'+
  '<div id="chat" class="chat" aria-live="polite"></div></div></div>',
  {nav:'/pergunte/', scripts:['api.js','player.js','llm.js','answer.js','xsearch.js','pergunte.js'], desc:'Pergunte qualquer coisa sobre o GigaCast e receba a resposta com os trechos citados para ouvir no segundo exato.', og:{path:'/pergunte/', title:'Pergunte ao GigaCast · ondefalou', desc:'Faça uma pergunta e ouça os trechos que respondem, no segundo exato.'}}));
  /* a shared answer: /pergunte/s/<id> (functions/pergunte/s/[id].js fills the preview tags and the snapshot) or /pergunte/s/#z=… */
  w('pergunte/s/index.html', page2('Resposta compartilhada', '<div class="wrap narrowish ask shared" id="shared"><p class="label">Resposta compartilhada</p><div id="sv" aria-live="polite"><p class="small" id="svs">Carregando a resposta…</p></div>'+
  '<noscript><p class="small">Esta página precisa de JavaScript para mostrar a resposta.</p></noscript>'+
  '<div class="ctaw"><a class="cta" href="/pergunte/">Fazer sua própria pergunta</a></div></div>',
  {nav:'/pergunte/', scripts:['player.js','answer.js','shared.js'], desc:'Uma resposta sobre o GigaCast, com os trechos citados para ouvir no segundo exato.', og:{path:'/pergunte/s/', title:'Resposta compartilhada · ondefalou', desc:'Uma resposta sobre o GigaCast, com os trechos citados para ouvir no segundo exato.'}}));

  /* ---------- clips, X ---------- */
  /* /cortes/: the AI clip candidates as tap-to-play cards, newest first inside each kind; only clips whose times fit the video */
  const okClips = clips.filter(c=>clipOk(c, videos)); const clipKinds = {}; for (const c of okClips) (clipKinds[c.kind||'other'] ??= []).push(c);
  const kindList = Object.entries(clipKinds).sort((a,b)=>b[1].length-a[1].length);
  const kindName = k => CLIP_KIND[k]||cap1(k.replace(/_/g,' '));
  w('cortes/index.html', page2('Cortes', '<div class="wrap cortes"><header class="page-h"><p class="label">Cortes</p><h1>Cortes para ouvir</h1><p class="dek"><span class="num">'+okClips.length+'</span> trechos curtos sugeridos por IA. Toque na imagem para ouvir aqui mesmo, no segundo exato. Confira no vídeo antes de cortar.</p>'+
  '<ul class="chips" aria-label="Tipos de corte">'+kindList.map(([k,list])=>'<li><a href="#k-'+k+'">'+esc(kindName(k))+' <span class="num">'+list.length+'</span></a></li>').join('')+'</ul></header>'+
  kindList.map(([k,list])=>'<section class="clipsec" id="k-'+k+'" aria-labelledby="kh-'+k+'"><h2 class="h-sec" id="kh-'+k+'">'+esc(kindName(k))+' <span class="pg">'+list.length+'</span></h2><ul class="cgrid">'+
    list.sort((a,b)=>b.date.localeCompare(a.date)||a.start_seconds-b.start_seconds).slice(0,CORTES_PER_KIND).map(c=>'<li>'+clipCard(c, videos, {why:true, tag:'div'})+'</li>').join('')+'</ul>'+
    (list.length>CORTES_PER_KIND?'<p class="more-n">Mostrando os '+CORTES_PER_KIND+' mais recentes de '+list.length+'. <a href="/busca/">Busque um assunto</a> para achar os outros.</p>':'')+'</section>').join('')+'</div>',
   {nav:'/cortes/', scripts:['clips.js'], desc:okClips.length+' cortes do GigaCast sugeridos por IA, cada um tocando no segundo exato.', og:{path:'/cortes/', title:'Cortes do GigaCast para ouvir agora', desc:okClips.length+' trechos curtos do GigaCast. Toque e ouça no segundo exato.'}}));
  /* /x/ is lib/pages/x.mjs */
}
