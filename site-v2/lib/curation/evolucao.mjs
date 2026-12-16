// Evolução das ideias: per topic, a chronological record of Alexandre's OWN statements (verified quotes, transcript segments in his
// identified voice, his own X posts), grouped by year.
//
//   selectEvolucao({root, videos, vids, speakers, corpus, pool, alexVidSet}) -> {evolucao, alexYearVids, txYearVids}
//     alexYearVids / txYearVids: per year, videos with his identified voice / all transcribed videos (the coverage line on the pages)
// Logs dropped topics and a one-line summary ("evolução: ...").
import { norm, readJSONL } from '../text.mjs';
import { kwRe, w2Hits, W2_BAD } from './rules.mjs';

/* ----- Evolução das Ideias -----
   A chronological record of Alexandre's OWN statements per topic, grouped by year. Selection rule:
   1. Quotes: AI quotes whose text contains a topic keyword and that pass alexSaid() (voice identified as Alexandre at that second, and the words are in his segments).
   2. Transcript segments: one ASR segment in his identified voice, 140-700 characters, starting with a capital letter (not mid-sentence), no profanity, at most one "?", with a first-person opinion marker
      ("eu acho", "na minha opinião", "eu aprendi"...) in the SAME sentence as a topic keyword (or, failing that, 3+ topic mentions in the segment), inside a chapter whose title or summary is also on the topic
      (so it is not a passing mention) and that is not a react / chat-questions / tier-list / intro / sign-off chapter (EV_SKIP_CH).
      A segment that overlaps a quote already shown is skipped.
   3. X posts: his own posts, quotes and replies (not reposts) in x/posts.jsonl, at least 50 characters, containing a topic keyword.
   4. Per year: best score first (quotes and posts 6 + keywords; segments 2 per keyword + 2 if the chapter title is on topic + opinion markers),
      at most 2 lines per video and 8 per year, each line under one topic only; then shown in date order. A topic needs 6+ lines across 2+ distinct years, otherwise it is dropped.
   Year headings only; no sentence says what changed. Coverage per year (videos where his voice is identified, of all transcribed videos) is shown on each page. */
const OPINION = ['eu acho','eu penso','na minha opiniao','na minha visao','minha visao','eu acredito','eu aprendi','o que eu aprendi','eu recomendo','meu conselho','eu defendo','eu aposto','se eu fosse voce','o que eu faria'].map(kwRe);
const EVOL_DEF = [
  {slug:'captacao', title:'Captação de investimento', short:'captação', tags:['fundraising','venture-capital','investimento-anjo','valuation'], kw:['captar','captacao','captando','rodada','rodadas','investidor','investidores','seed$','valuation','venture capital','fundraising','levantar dinheiro','levantar investimento','levantar capital','levantar grana','bootstrap']},
  {slug:'ia', title:'Inteligência artificial', short:'IA', tags:['ia','tecnologia'], kw:['inteligencia artificial','chatgpt','gpt$','llm','llms$','openai','agentes de ia','agente de ia','vibe coding','modelos de linguagem'], raw:/(?:^|[^\p{L}])(?:IA|IAs|AI)(?![\p{L}])/u},
  {slug:'empreender', title:'Empreender', short:'empreender', tags:['empreendedorismo','startups'], kw:['empreender','empreendedor','empreendedores','empreendedorismo','startup','startups','fundador','fundadores','founder','founders']},
  {slug:'produto', title:'Produto e product-market fit', short:'produto', tags:['produto','product-management','saas'], kw:['product-market','product market','pmf$','retencao','mvp$','produto$','produtos$','cliente usa','churn$']},
  {slug:'carreira', title:'Carreira', short:'carreira', tags:['carreira','educacao','carreira-tech'], kw:['carreira','primeiro emprego','estagio','faculdade','emprego$','empregos$']},
  {slug:'brasil-eua', title:'Brasil e Estados Unidos', short:'Brasil e EUA', tags:['eua','estados-unidos','silicon-valley','vale-do-silicio','startups-brasil'], kw:['estados unidos','eua$','vale do silicio','silicon valley','americano','americanos','san francisco','sao francisco','gringo','gringa','morar fora']},
  {slug:'vendas', title:'Vendas', short:'vendas', tags:['vendas','vendas-b2b'], kw:['vender$','vendas$','vendedor','vendedores','comercial','prospec','precific']},
  {slug:'y-combinator', title:'Y Combinator', short:'Y Combinator', tags:['y-combinator'], kw:['y combinator','yc$','aceleradora']},
  {slug:'contratacao', title:'Contratação e time', short:'contratação', tags:['contratacao','recrutamento','cultura-organizacional'], kw:['contratar','contratacao','contratei','contratando','demitir','demiti','primeiros funcionarios','recrutamento','recrutar']},
];

export function selectEvolucao({root, videos, vids, speakers, corpus, pool, alexVidSet}) {
  const XD = root+'/x';
  const {ofSeg: spkOfSeg, alexSaid} = speakers, chapterAt = corpus.chapterAt, w2Pool = pool.pool, w2Item = pool.item, w2ok = pool.ok;
  const alexYearVids = {}, txYearVids = {}; for (const id of vids) { const y = videos[id].date.slice(0,4); txYearVids[y] = (txYearVids[y]||0)+1; if (alexVidSet.has(id)) alexYearVids[y] = (alexYearVids[y]||0)+1; }
  const xOwn = readJSONL(XD+'/posts.jsonl').filter(p=>p.author?.username==='xandubugras' && ['post','quote','reply'].includes(p.type) && (p.content_text||'').length>=50 && !W2_BAD.test(p.content_text||''))
    .map(p=>({k:'x', id:p.id, url:p.url, type:p.type, t:0, text:p.content_text, date:(p.created_at_brt||p.created_at).slice(0,10), ctx: p.in_reply_to?.author?.username || p.quoted_post?.author?.username || ''}));
  /* live chapters where he mostly reacts to videos, reads the chat or ranks things: his words there are rarely a stated view */
  const EV_SKIP_CH = /\breact|perguntas|duvidas|chat\b|tier ?list|leitura|lendo|encerramento|intervalo|despedida|introducao|abertura|^inicio/;
  /* a line is shown under one topic only: topics with the fewest candidates pick first, so a broad topic never starves a narrow one; pages keep the EVOL_DEF order */
  const evolucao = [], evUsed = new Set(); { const evCands = EVOL_DEF.map(E=>{ const res = E.kw.map(kwRe); const match = (txt, n) => w2Hits(n, res) + (E.raw && E.raw.test(txt) ? 1 : 0);
      const resG = res.map(r=>new RegExp(r.source, 'g')); const rawG = E.raw ? new RegExp(E.raw.source, 'gu') : null;
      const occ = (txt, n) => resG.reduce((a,r)=>a+(n.match(r)||[]).length,0) + (rawG ? (txt.match(rawG)||[]).length : 0);
      const items = [];
      for (const c of w2Pool) { if (c.k!=='q') continue; const h = match(c.text, c.n); if (!h || !alexSaid(c.id, c.t, c.text)) continue; items.push({...w2Item('q', c.id, c.t, c.text), score:6+h}); }
      for (const id of vids) { const v = videos[id]; if (!v.speaker_labeled || !alexVidSet.has(id)) continue; const qs = items.filter(x=>x.id===id).map(x=>x.t);
        for (const s of v.segments) { const L = s.text.length; if (L<140 || L>700 || !/^[A-ZÀ-Ý]/.test(s.text)) continue; const sp = spkOfSeg(id, s); if (!sp || !sp.alex) continue;
          if (W2_BAD.test(s.text) || (s.text.match(/\?/g)||[]).length>1) continue; const n = norm(s.text); const h = match(s.text, n); if (!h) continue; const o = occ(s.text, n); const op = w2Hits(n, OPINION); if (!op) continue;
          const sameSent = s.text.split(/(?<=[.!?…])\s+/).some(x=>{ const nx = norm(x); return w2Hits(nx, OPINION)>0 && match(x, nx)>0; }); if (!sameSent && o<3) continue;
          const ch = chapterAt(id, s.start); if (!ch || EV_SKIP_CH.test(norm(ch.title))) continue; const ct = match(ch.title, norm(ch.title)); if (!ct && !match(ch.sum, norm(ch.sum))) continue;
          if (qs.some(t=>t>=s.start-5 && t<=s.end+5) || !w2ok(id, s.start)) continue;
          items.push({...w2Item('seg', id, s.start, s.text), score: 2*h + Math.min(o,4) + (ct?2:0) + op + (L>=200&&L<=520?1:0)}); } }
      for (const p of xOwn) { const h = match(p.text, norm(p.text)); if (h) items.push({...p, score:6+h}); }
      return {E, items}; });
    for (const {E, items} of evCands.slice().sort((a,b)=>a.items.length-b.items.length)) {
      const byY = {}; for (const it of items) if (!evUsed.has(it.k+it.id+'@'+it.t)) (byY[it.date.slice(0,4)] ??= []).push(it);
      const years = Object.keys(byY).sort().map(y=>{ const perV = {}; const pick = byY[y].sort((a,b)=>b.score-a.score || a.date.localeCompare(b.date)).filter(it=>(perV[it.id]=(perV[it.id]||0)+1)<=2).slice(0,8)
        .sort((a,b)=>a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)) || a.t-b.t); return {y, items:pick, found:byY[y].length}; });
      const total = years.reduce((a,x)=>a+x.items.length,0);
      if (years.length < 2 || total < 6) { console.log('evolução dropped (too little material):', E.slug, years.map(x=>x.y+':'+x.items.length).join(' ')); continue; }
      for (const x of years) for (const it of x.items) evUsed.add(it.k+it.id+'@'+it.t);
      evolucao.push({...E, years, total, nVid: new Set(years.flatMap(x=>x.items.filter(i=>i.k!=='x').map(i=>i.id))).size, nX: years.reduce((a,x)=>a+x.items.filter(i=>i.k==='x').length,0)}); }
    evolucao.sort((a,b)=>EVOL_DEF.indexOf(EVOL_DEF.find(e=>e.slug===a.slug))-EVOL_DEF.indexOf(EVOL_DEF.find(e=>e.slug===b.slug)));
    console.log('evolução:', evolucao.map(e=>e.slug+' '+e.years.map(x=>x.y+':'+x.items.length+'/'+x.found).join(' ')).join('; ')); }
  return {evolucao, alexYearVids, txYearVids};
}
