// Trilhas ("Por onde começar"): ordered learning paths whose stops are real AI chapters of the archive.
//
//   selectTrilhas({videos, vids, speakers, tax}, {debug}) -> trilhas  [{slug, title, ..., stops:[chapter + {step, why, score}], total}]
// The whole selection rule is below; only path names, step names and keywords are written by hand.
// Logs "trilha dropped ..." for paths with too little material; with debug (node build.mjs --trilha-debug) prints the top candidates of every step.
import { norm } from '../text.mjs';
import { kwRe, kwHits, GENERIC_CH } from './rules.mjs';

/* ---------- trilhas ("Por onde começar"): curated learning paths built only from real chapters ----------
   Selection rule (nothing here is written by hand except the path names, the step names and the keywords):
   1. Candidates are the AI chapters of each transcribed video (engine enrichment: start_seconds, title, summary). A chapter ends where the next one starts
      (or at the end of the video) and must be 90 s to 45 min long and start inside the video.
   2. Each path is an ordered list of steps. A step has keywords matched at the start of a word in the normalised chapter title (3 points each)
      and summary (1 point each); keywords ending in "$" must match a whole word. "need" lists words of which at least one must appear in title or summary.
      A chapter qualifies only if a keyword is in its title, or if 2+ keywords are in its summary and the video carries one of the path's tags.
      "not" lists words that disqualify a chapter by its title (e.g. an acquisition story is not an "Executar" lesson; a pivot story is not "Vender para empresas").
   3. Bonuses: the video has one of the path's tags (+1), speaker-labeled transcript (+1), Alexandre's identified voice covers 15%+ of the chapter (+1),
      the chapter contains an AI lesson (key_takeaway) to show as "por que ouvir" (+1). Catch-all live chapters (chat Q&A, sign-off) get -3. Ties go to the more recent video.
   4. One stop per step, the best one; a video is used at most once across all paths (paths are filled in order). Steps without a candidate are dropped,
      and a path with fewer than 5 stops is dropped. Each stop links to the chapter's real start second (/v/<id>/?t=<start>).
   5. "Por que ouvir" is the AI lesson whose timestamp falls inside the chapter (the one with most keyword hits), shown with its own second and speaker. */
const TRILHAS_DEF = [
  {slug:'startups', title:'SaaS e startups', sub:'Da ideia à primeira rodada', dek:'Um caminho em ordem pelos trechos do arquivo que tratam de tirar uma startup do papel.',
   tags:['startups','empreendedorismo','saas','y-combinator','fundraising','bootstrapping'], steps:[
    {h:'Achar e validar a ideia', kw:['valid','ideia','problema real','mvp$']},
    {h:'Escolher com quem empreender', kw:['cofundador','co-fundador','socio$','socios$','sociedade']},
    {h:'Entrar numa aceleradora', kw:['y combinator','aceleradora','yc$']},
    {h:'Achar product-market fit', kw:['product-market','product market','pmf$','retencao','tracao']},
    {h:'Levantar a primeira rodada', kw:['rodada','seed$','pre-seed','captacao','captar','fundraising']},
    {h:'Montar o primeiro time', kw:['primeiros funcionarios','primeiros colaboradores','contratacao','contratar','formacao de time','founding engineer']},
    {h:'Vender para empresas (B2B)', kw:['b2b$','vendas b2b','go-to-market','grandes clientes','cases$','receita recorrente'], not:['pivot']}]},
  {slug:'vendas', title:'Vendas e crescimento', sub:'Do primeiro cliente à máquina de vendas', dek:'Trechos sobre vender e crescer, na ordem em que esses problemas costumam aparecer.',
   tags:['vendas','vendas-b2b','marketing-digital','marketing','growth','growth-hacking','branding','ecommerce'], steps:[
    {h:'Aprender a vender', kw:['vendas$','vender$','venda$','comercial']},
    {h:'Conseguir os primeiros clientes', kw:['primeiros clientes','primeiro cliente','primeiras vendas']},
    {h:'Prospectar e abordar', kw:['cold call','prospec','outbound','sdr$','bdr$','leads$','lead scoring']},
    {h:'Definir o preço', kw:['preco','precos','precific','pricing','ancoragem']},
    {h:'Marketing e aquisição', kw:['marketing','aquisicao','trafego','ads$','anuncio','landing page']},
    {h:'Crescer', kw:['growth','crescimento']},
    {h:'Vendas enterprise', kw:['enterprise','vendas complexas','venda complexa','ciclo de venda']}]},
  {slug:'carreira', title:'Carreira e execução', sub:'Estudar, trabalhar, liderar e aguentar o ritmo', dek:'Trechos sobre formação, trabalho, liderança e saúde de quem constrói empresas.',
   tags:['carreira','produtividade','lideranca','gestao','educacao','ita','saude-mental','cultura-organizacional'], steps:[
    {h:'Estudar e escolher o caminho', kw:['faculdade','ita$','universidade','vestibular','stanford','harvard','estudos','vida academica','jornada academica']},
    {h:'Primeiros empregos', kw:['primeiro emprego','estagio','inicio de carreira','carreira']},
    {h:'Rotina e produtividade', kw:['rotina','produtividade','disciplina','foco$','habito']},
    {h:'Executar', kw:['execucao','executar','velocidade','foco$','foco disperso','foco radical','gargalo','prioriz','trabalho duro','obsessiv'], not:['aquisicao']},
    {h:'Liderar pessoas', kw:['lideranca','lider$','lideres','gestao de pessoas','cultura']},
    {h:'Cuidar da cabeça', kw:['burnout','saude mental','depressao','ansiedade','equilibrio','resiliencia']}]},
  {slug:'investimentos', title:'Investimento e finanças', sub:'Venture capital, valuation, crédito e cripto', dek:'Trechos sobre o lado do dinheiro: fundos, investidores, valuation e mercado financeiro.',
   tags:['venture-capital','fundraising','investimentos','fintech','cripto','criptomoedas','investimento-anjo','mercado-financeiro','credito'], steps:[
    {h:'Como funciona um fundo de venture capital', kw:['venture capital','fundo de vc','fundos de vc','vc$']},
    {h:'Investidores-anjo e smart money', kw:['anjo','smart money','primeiros aportes']},
    {h:'Valuation e tamanho de rodada', kw:['valuation','tamanho de rodada','dilui','cap table','captable','equity']},
    {h:'Crédito e fintechs', kw:['credito','fintech','spread','fidc']},
    {h:'Cripto e blockchain', kw:['cripto','bitcoin','blockchain','tokeniz']},
    {h:'Patrimônio e investimentos', kw:['investir','investimento pessoal','estrategia pessoal de investimentos','bolsa$','acoes$','patrimonio','renda fixa','dividendo','acumular','educacao financeira','financas pessoais','independencia financeira','juros compostos'], not:['mercado de gestao']}]},
  {slug:'ia', title:'IA e tecnologia', sub:'O que muda para quem constrói software', dek:'Trechos sobre inteligência artificial, programação e o que muda no trabalho com tecnologia.',
   tags:['ia','tecnologia','programacao','engenharia-de-software','product-management','produto'], steps:[
    {h:'O que está mudando com a IA', kw:['inteligencia artificial','ia$','llm','gpt','chatgpt','openai','futuro da ia','ia e o futuro','era da ia','barreiras de entrada','commoditiz']},
    {h:'Agentes de IA na prática', kw:['agentes de ia','agente de ia','agentes$','automacao'], need:['ia$','inteligencia artificial','llm','automac']},
    {h:'Programar com IA', kw:['vibe coding','cursor$','programacao com ia','programar com ia']},
    {h:'Aprender a programar', kw:['aprender a programar','programacao','programar','cs50','engenharia de software']},
    {h:'IA e o futuro do trabalho', kw:['futuro dos empregos','futuro do trabalho','mercado de trabalho','empregos'], need:['ia$','inteligencia artificial']}]},
];

export function selectTrilhas({videos, vids, speakers, tax}, {debug = false} = {}) {
  const spkOfSeg = speakers.ofSeg, canon = tax.canon, TRILHA_DEBUG = debug;
  /* candidate chapters: enrichment chapters with their real end, plus Alexandre's share of identified speech in them */
  const chapCands = []; for (const id of vids) { const v = videos[id], en = v.enrichment; if (!en?.chapters?.length) continue; const ch = en.chapters.filter(c=>c.title).slice().sort((a,b)=>a.start_seconds-b.start_seconds);
    ch.forEach((c,i)=>{ const start = c.start_seconds, end = i+1<ch.length ? ch[i+1].start_seconds : v.duration_seconds; const len = end-start; if (!(start>=0 && start<v.duration_seconds && len>=90 && len<=2700)) return;
      let alexS = 0; if (v.speaker_labeled) for (const s of v.segments) { if (s.end<=start) continue; if (s.start>=end) break; const sp = spkOfSeg(id, s); if (sp && sp.alex) alexS += Math.min(s.end,end)-Math.max(s.start,start); }
      const kts = (en.key_takeaways||[]).filter(k=>k.text && k.start_seconds>=start && k.start_seconds<end);
      chapCands.push({id, start, end, len, title:c.title, sum:c.summary||'', nt:norm(c.title), ns:norm(c.summary||''), tags:new Set((en.tags||[]).map(canon)), sl:!!v.speaker_labeled, alex: alexS/len, kts, date:v.date}); }); }
  const usedVid = new Set();
  const trilhas =TRILHAS_DEF.map(T=>{ const stops = [];
    for (const st of T.steps) { const res = st.kw.map(kwRe), need = (st.need||[]).map(kwRe), not = (st.not||[]).map(kwRe); let best = null; const dbg = [];
      for (const c of chapCands) { if (usedVid.has(c.id) || stops.some(s=>s.id===c.id) || not.some(r=>r.test(c.nt))) continue;
        const ht = kwHits(c.nt, res), hs = kwHits(c.ns, res), tagged = T.tags.some(t=>c.tags.has(t));
        if (!(ht>0 || (hs>=2 && tagged))) continue; if (need.length && !need.some(r=>r.test(c.nt+' '+c.ns))) continue;
        const score = 3*ht + hs + (tagged?1:0) + (c.sl?1:0) + (c.alex>=0.15?1:0) + (c.kts.length?1:0) - (GENERIC_CH.test(c.nt)?3:0);
        if (TRILHA_DEBUG) dbg.push([score, c.date, c.id+'@'+c.start, c.title]);
        if (!best || score>best.score || (score===best.score && c.date>best.c.date)) best = {c, score}; }
      if (TRILHA_DEBUG) console.log('TRILHA', T.slug, '/', st.h, '\n  '+dbg.sort((a,b)=>b[0]-a[0]||b[1].localeCompare(a[1])).slice(0,8).map(x=>x.join(' | ')).join('\n  '));
      if (!best) continue; const c = best.c;
      const why = c.kts.length ? c.kts.slice().sort((a,b)=>kwHits(norm(b.text),res)-kwHits(norm(a.text),res) || a.start_seconds-b.start_seconds)[0] : null;
      stops.push({...c, step:st.h, why, score:best.score}); }
    if (stops.length < 5) { console.log('trilha dropped (too little material):', T.slug, stops.length); return null; }
    for (const s of stops) usedVid.add(s.id);
    return {...T, stops, total: stops.reduce((a,s)=>a+s.len,0)}; }).filter(Boolean);
  return trilhas;
}
