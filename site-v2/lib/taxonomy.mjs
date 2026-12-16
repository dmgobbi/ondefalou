// Taxonomy: canonical tags (aliases merged), their human labels and search keywords, and the guest directory.
// Built once from the AI enrichment of the transcribed videos.
//
//   createTaxonomy({videos, vids}) -> {TAG_ALIAS, canon, tagLabel, kwFor, slug, tagV, tagsSorted, guestMap, guests, guestNames}
//     canon(tag)       canonical tag for an alias          tagLabel(tag)  label shown on pages
//     kwFor(tag)       normalised keywords that signal the tag in a quote
//     tagV[tag]        video ids carrying the tag, in archive order; tagsSorted = [[tag, ids]] by video count
//     guests           guest records {k, name, vids, ...}, most frequent first; guestNames(id) = names of a video's guests
import { norm } from './text.mjs';
import { isHost } from './speakers.mjs';

export const slug = s => norm(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

export function createTaxonomy({videos, vids}) {
  /* duplicate spellings of the same tag are merged; the old /temas/<alias>/ URLs get a 301 in _redirects */
  const TAG_ALIAS = {'startup':'startups','inteligencia-artificial':'ia','bootstrap':'bootstrapping','build-in-public':'building-in-public','investimento':'investimentos','startup-brasil':'startups-brasil','criptomoedas':'cripto'};
  const canon = t => TAG_ALIAS[t]||t;
  const TAG_LABEL = {empreendedorismo:'empreendedorismo', startups:'startups', fundraising:'captação de investimento', gestao:'gestão', gigacast:'GigaCast, o canal', tecnologia:'tecnologia', ia:'inteligência artificial', 'y-combinator':'Y Combinator', fintech:'fintechs', 'venture-capital':'venture capital', vendas:'vendas', carreira:'carreira', 'marketing-digital':'marketing digital', lideranca:'liderança', saas:'SaaS', negocios:'negócios', bootstrapping:'bootstrapping', podcast:'podcast', networking:'networking', ita:'ITA', 'cultura-organizacional':'cultura organizacional', alude:'Alude', mentoria:'mentoria', investimentos:'investimentos', programacao:'programação', produtividade:'produtividade', growth:'growth', brex:'Brex', educacao:'educação', inovacao:'inovação', financas:'finanças', contratacao:'contratação', produto:'produto', cripto:'cripto', criptomoedas:'criptomoedas', 'mercado-financeiro':'mercado financeiro', estrategia:'estratégia', 'silicon-valley':'Vale do Silício', 'vale-do-silicio':'Vale do Silício', eua:'EUA', brasil:'Brasil', 'estados-unidos':'Estados Unidos'};
  const ACC = {}, ENT = {}; const keyOf = x => norm(x).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  for (const id of vids) { const en = videos[id].enrichment; if (!en) continue;
    for (const tp of en.topics||[]) { const k = keyOf(tp); (ACC[k] ??= {}); ACC[k][tp]=(ACC[k][tp]||0)+1; }
    for (const e of [...(en.people||[]), ...(en.companies||[])]) { if (!e.name) continue; const k = keyOf(e.name); (ENT[k] ??= {}); ENT[k][e.name]=(ENT[k][e.name]||0)+1; } }
  const top1 = e => Object.entries(e).sort((a,b)=>b[1]-a[1])[0][0];
  const accLabel = t => { if (ENT[t]) return top1(ENT[t]); if (!ACC[t]) return null; const best = top1(ACC[t]); return /^[A-ZÀ-Ý][^A-ZÀ-Ý]*$/.test(best) ? best.charAt(0).toLowerCase()+best.slice(1) : best; };
  const tagLabel = t => TAG_LABEL[t] || accLabel(t) || t.replace(/-/g,' ');
  const TAG_KW = {fundraising:['capta','investid','rodada','raise','fundrais','valuation','vc ','venture','seed','aporte'], ia:['ia ','inteligencia artificial',' ai ','gpt','llm','modelo','agente','openai','claude'], 'y-combinator':['y combinator','yc','aceleradora'], gestao:['gest','time','equipe','contrat','cultura','lider'], vendas:['vend','cliente','comercial','sales'], carreira:['carreira','emprego','trabalh','faculdade'], startups:['startup'], empreendedorismo:['empreend','fundador','negocio'], lideranca:['lider','gest'], 'venture-capital':['vc','venture','fundo','investid'], tecnologia:['tecnolog','software','engenh'], fintech:['fintech','banco','pagament','cartao','credito']};
  const kwFor = t => (TAG_KW[t]||[]).concat(norm(tagLabel(t)).split(/\s+/).filter(w=>w.length>3).map(w=>w.slice(0,Math.max(4,w.length-2))));

  /* canonical tags */
  const tagV = {}; for (const id of vids) { const en = videos[id].enrichment; if (!en) continue; for (const t of new Set((en.tags||[]).map(canon))) (tagV[t] ??= []).push(id); }
  const tagsSorted = Object.entries(tagV).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
  /* guests */
  const guestMap = {}; for (const id of vids) { const en = videos[id].enrichment; if (!en) continue; for (const g of en.guests||[]) { if (!g.name || isHost(g.name)) continue; const k = slug(g.name); if(!k) continue; const e = (guestMap[k] ??= {name:g.name, role:g.role||'', bio:g.bio||'', vids:[]}); if (!e.vids.includes(id)) e.vids.push(id); if(!e.role && g.role) e.role=g.role; } }
  const guests = Object.entries(guestMap).map(([k,g])=>({k,...g})).sort((a,b)=>b.vids.length-a.vids.length||a.name.localeCompare(b.name,'pt'));
  const guestNames = id => (videos[id]?.enrichment?.guests||[]).filter(g=>g.name&&!isHost(g.name)).map(g=>g.name);
  return {TAG_ALIAS, canon, tagLabel, kwFor, slug, tagV, tagsSorted, guestMap, guests, guestNames};
}
