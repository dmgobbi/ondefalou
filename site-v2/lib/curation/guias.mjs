// Guias (playbooks): for each guide, ordered steps of verbatim archive lines (AI lessons and quotes) plus one chapter "para ouvir".
//
//   selectGuias({videos, vids, speakers, tax, corpus, pool}) -> guias  [{slug, title, intro, tags, evol, steps:[{h, items, listen}], n, nAlex}]
// Logs dropped steps/guides and a one-line summary ("guias: ...").
import { norm } from '../text.mjs';
import { kwRe, w2Hits, GENERIC_CH } from './rules.mjs';

/* ----- Guias -----
   Selection rule for each step (deterministic; documented here and on the page):
   1. Candidates are all AI lessons (key_takeaways) and AI quotes of the archive (pt-BR, no profanity, quotes 30-320 characters).
   2. A candidate qualifies for a step only if its OWN text contains one of the step keywords ("kw", matched at the start of a word in the normalised text;
      a trailing "$" means whole word) and, when the step has "need", also one of those words (e.g. "sócio" for every cofounder step).
   3. Score = 3 per keyword in the text + 1 per keyword in the title/summary of the chapter at that second + 1 if the video carries one of the guide's tags
      + 3 if the voice at that second is identified as Alexandre (his own identified voice is preferred) + 0.5 for a quote (his words, not a summary).
   4. Up to 3 lines per step, best score first; at most 1 line per video per step and 2 per video per guide; a line is never reused across guides.
      Steps may also list "not" words: a candidate containing one is skipped (e.g. "estágio inicial" = early stage, not an internship).
   5. "Para ouvir": the chapter whose TITLE contains a step keyword, with 2+ step/need words in title + summary (a "need" word is required when the step has one),
      not an intro/chat/sign-off chapter; best keyword count, then Alexandre's voice, then most recent. Optional: no match, no link.
   6. A step with fewer than 2 lines is dropped; a guide with fewer than 4 steps is dropped. Steps keep the order written below. */
const CO = ['cofundador','co-fundador','cofounder','socio$','socios$','socia$','socias$','societari'];
const FR = ['rodada','captar','captacao','captando','levantar','levantou','investidor','investimento','fundo$','fundos$','vc$','vcs$','venture','seed$','pre-seed','anjo','aporte','cheque'];
const HI = ['contratar','contratacao','contratacoes','contrate$','contrata$','contratando','contratou','contratamos','contratem','recrut'];
const GUIAS_DEF = [
  {slug:'cofundador', title:'Como escolher um cofundador', intro:'O que o arquivo diz sobre sócios: se vale ter um, quem escolher, como dividir e o que fazer quando não dá certo.',
   tags:['empreendedorismo','startups','gestao','lideranca'], evol:null, steps:[
    {h:'Por que não empreender sozinho', kw:['sozinho','contraponto','carga emocional','dividir a carga','momentos de crise','confia'], need:CO},
    {h:'Procurar quem complementa você', kw:['complementa','complementar','complementaridade','socio tecnico','socios tecnicos','habilidades'], need:CO},
    {h:'Conhecer bem antes de virar sócio', kw:['conhece','conhecer','amigo','amizade','valores','conversas profundas','modos de trabalho'], need:CO},
    {h:'Alinhar visão, momento de vida e incentivos', kw:['alinha','alinhamento','alinhado','visao','momento de vida','incentivo'], need:CO},
    {h:'Dividir a participação com cuidado', kw:['equity','participacao','vesting','cap table','muitos socios','quatro socios','governanca','passivos'], need:CO},
    {h:'Quando a sociedade não funciona', kw:['briga','brigas','divorcio','conflito','abandon','perder um amigo','sair$','saida'], need:CO}]},
  {slug:'primeira-rodada', title:'Como levantar a primeira rodada', intro:'Trechos sobre captar o primeiro investimento: quando levantar, como contar a história, quem procurar e como negociar.',
   tags:['fundraising','venture-capital','startups','investimento-anjo'], evol:'captacao', steps:[
    {h:'Decidir se e quando levantar', kw:['bootstrap','bootstrapping','ferramenta','cedo demais','quando levantar','momento de levantar','momento certo','sem investimento','sem captar','dinheiro de investidor'], need:FR},
    {h:'Contar a história certa', kw:['pitch','deck','narrativa','storytelling','tese'], need:FR.concat(['vc$','vcs$'])},
    {h:'Pedir conselho antes de pedir dinheiro', kw:['pedindo conselho','pedir conselho','pede conselho','pedindo investimento'], need:FR},
    {h:'Chegar aos investidores certos', kw:['reputacao','referencia','referencias','indicac','networking','smart money','abrir portas'], need:FR},
    {h:'Negociar valuation e diluição', kw:['valuation','dilui','cap table','captable','tamanho da rodada','tamanho de rodada','termos'], need:FR.concat(['valuation'])},
    {h:'Depois do cheque', kw:['relacao com investidores','prestar contas','reportar','board$','comprometimento','transparente','feedbacks de fundos'], need:FR}]},
  {slug:'validar-vendendo', title:'Como validar uma ideia vendendo antes de construir', intro:'Trechos sobre achar um problema real, falar com clientes e vender antes de ter o produto pronto.',
   tags:['startups','empreendedorismo','vendas','produto','saas'], evol:'vendas', steps:[
    {h:'Começar por um problema real', kw:['problema real','dor$','dores$','dor do cliente','resolver um problema','problema do cliente','problemas reais']},
    {h:'Falar com clientes antes de tudo', kw:['falar com cliente','falar com os clientes','conversar com cliente','conversar com os clientes','ouvir o cliente','feedback do cliente','entrevistas com clientes']},
    {h:'Vender antes de construir', kw:['vender antes','pre-venda','pre venda','antes de construir','antes de ter o produto','antes de desenvolver','sem produto','mvp$']},
    {h:'Medir se pegou', kw:['tracao','retencao','product-market','product market','pmf$','recorrencia','churn$']},
    {h:'Iterar ou pivotar', kw:['pivot','pivotar','pivotagem','iterar','iteracao','mudar a ideia']}]},
  {slug:'primeiros-funcionarios', title:'Como contratar os primeiros funcionários', intro:'Trechos sobre montar o primeiro time: quem trazer, como atrair, como avaliar e quando desligar.',
   tags:['contratacao','gestao','cultura-organizacional','lideranca','startups','recrutamento'], evol:'contratacao', steps:[
    {h:'Não contratar cedo demais', kw:['rapido demais','excessivamente','precocemente','antes de ter product-market','contratando muitos','head de rh','sem grana para contratar'], need:HI},
    {h:'Quem contratar primeiro', kw:['senior$','seniores','juniores','jovens','missionarias','autogerenciaveis','product managers','times pequenos'], need:HI},
    {h:'Achar gente boa por indicação', kw:['indicac','referencia','ex-alunos','mais brabos','curriculo'], need:HI},
    {h:'Contratar por valores e cultura', kw:['cultura','cultural','valores'], need:HI},
    {h:'O fundador recruta', kw:['nao deve ser delegado','lideranca precisa','proprios lideres','terceirizar','contratacao obvia'], need:HI},
    {h:'Desligar rápido quando não funciona', kw:['demitir','demissao','desligar','desligamento','mandar embora','turnover'], need:HI.concat(['performa','cultura','encaixe']), not:['inteligencia artificial']}]},
  {slug:'carreira-cedo', title:'Como pensar a carreira cedo', intro:'Trechos sobre estudar, escolher o primeiro trabalho e construir uma carreira enquanto ainda se está começando.',
   tags:['carreira','educacao','ita','produtividade','carreira-tech'], evol:'carreira', steps:[
    {h:'Escolher o que e onde estudar', kw:['faculdade','universidade','ita$','vestibular','graduacao','diploma','curso$']},
    {h:'Otimizar para aprender', kw:['aprender','aprendizado','aprende'], need:['carreira','jovem','jovens','cedo','inicio','comeco','trabalh','emprego','empreend']},
    {h:'Escolher o primeiro emprego', kw:['primeiro emprego','estagio$','estagios$','estagiar','estagiario','trainee','primeiro trabalho','inicio de carreira','comeco de carreira','dentro de uma empresa'], not:['estagio inicial','estagios iniciais']},
    {h:'Startup, empresa grande ou empreender', kw:['big tech','trabalhar em startup','trabalhar numa startup','carreira corporativa','corporacao','clt$','diferentes carreiras','carreira executiva']},
    {h:'Construir sua rede', kw:['networking','rede de contatos','conhecer pessoas','pessoas certas','mentor','mentores'], not:['ideia de startup']}]},
  {slug:'vender-b2b', title:'Como vender para os primeiros clientes', intro:'Trechos sobre vendas: prospectar, definir preço, lidar com objeções e fechar.',
   tags:['vendas','vendas-b2b','growth','saas','b2b'], evol:'vendas', steps:[
    {h:'Aprender a vender', kw:['vender$','vendas$','vendedor','vendedores','comercial'], need:['fundador','founder','aprender','todo mundo','habilidade','primeir']},
    {h:'Prospectar', kw:['prospec','cold call','cold mail','outbound','sdr$','leads$','lead$'], not:['investidor','fundraising']},
    {h:'Definir o preço', kw:['preco$','precos$','precific','pricing','cobrar','ticket'], need:['cliente','clientes','vend','produto','servico','b2b'], not:['streaming','smart money','acionaria']},
    {h:'Lidar com objeções', kw:['objecao','objecoes','negociacao','negociar'], need:['vend','cliente','preco']},
    {h:'Fechar e manter o cliente', kw:['fechar','fechamento','follow-up','follow up','churn$','retencao','renovacao','valor continuo'], need:['cliente','clientes','negocio','produto','receita','vend'], not:['video$','videos$']}]},
];

export function selectGuias({videos, vids, speakers, tax, corpus, pool}) {
  const isAlexAt = speakers.isAlexAt, canon = tax.canon, {chapterAt, chaptersOf} = corpus, w2Pool = pool.pool, w2ok = pool.ok;
  const guias = []; { const usedTxt = new Set();
    for (const G of GUIAS_DEF) { const perVid = {}; const steps = [];
      for (const st of G.steps) { const res = st.kw.map(kwRe), need = (st.need||[]).map(kwRe), not = (st.not||[]).map(kwRe); const cands = [];
        for (const c of w2Pool) { if (usedTxt.has(c.text)) continue; const h = w2Hits(c.n, res); if (!h) continue; if (need.length && !need.some(r=>r.test(c.n))) continue; if (not.some(r=>r.test(c.n))) continue;
          const ch = chapterAt(c.id, c.t); const chn = ch ? norm(ch.title+' '+ch.sum) : ''; const tagged = (videos[c.id].enrichment.tags||[]).map(canon).some(t=>G.tags.includes(t));
          cands.push({...c, score: 3*h + w2Hits(chn, res) + (tagged?1:0) + (isAlexAt(c.id, c.t)?3:0) + (c.k==='q'?0.5:0), date: videos[c.id].date}); }
        cands.sort((a,b)=>b.score-a.score || b.date.localeCompare(a.date) || a.t-b.t);
        const items = []; const stepVid = new Set();
        for (const c of cands) { if (items.length>=3) break; if (stepVid.has(c.id) || (perVid[c.id]||0)>=2 || usedTxt.has(c.text)) continue; items.push(c); stepVid.add(c.id); }
        if (items.length < 2) { console.log('guia step dropped (too little material):', G.slug, '/', st.h, items.length); continue; }
        for (const c of items) { usedTxt.add(c.text); perVid[c.id] = (perVid[c.id]||0)+1; }
        let listen = null; for (const id of vids) for (const ch of chaptersOf(id)) { if (!w2ok(id, ch.start)) continue; const nt = norm(ch.title), nb = norm(ch.title+' '+ch.sum); const ht = w2Hits(nt, res); if (!ht || GENERIC_CH.test(nt) || /^introducao/.test(nt)) continue;
          if (w2Hits(nb, res) + (need.length && need.some(r=>r.test(nb)) ? 1 : 0) < 2) continue; if (need.length && !need.some(r=>r.test(nb))) continue; if (not.some(r=>r.test(nb))) continue;
          const sc = [w2Hits(nb, res), isAlexAt(id, ch.start)?1:0, videos[id].date]; if (!listen || sc[0]>listen.sc[0] || (sc[0]===listen.sc[0] && (sc[1]>listen.sc[1] || (sc[1]===listen.sc[1] && sc[2]>listen.sc[2])))) listen = {id, t:ch.start, title:ch.title, sc}; }
        steps.push({h:st.h, items, listen}); }
      if (steps.length < 4) { console.log('guia dropped (too little material):', G.slug, steps.length); continue; }
      guias.push({...G, steps, n: steps.reduce((a,s)=>a+s.items.length,0), nAlex: steps.reduce((a,s)=>a+s.items.filter(c=>isAlexAt(c.id,c.t)).length,0)}); }
    console.log('guias:', guias.map(g=>g.slug+' '+g.steps.length+' passos/'+g.n+' linhas ('+g.nAlex+' na voz do Alexandre)').join('; ')); }
  return guias;
}
