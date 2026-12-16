// Search engines and LLMs: structured data for page heads, sitemap.xml, llms.txt and one markdown summary per episode.
// Everything here is built from the same data as the pages (titles, dates, AI chapters, AI-picked quotes with their second),
// so a crawler or an LLM can cite a line with the link that opens the video at that second. Nothing is written by hand.
//
//   ldScript(obj)                              -> '<script type="application/ld+json">…</script>' (safe inside HTML)
//   websiteLd(SITE)                            -> WebSite with a SearchAction on /busca/ (home page)
//   episodeLd({SITE, id, v, en, chapters, guests})   -> @graph with a VideoObject (Clip per chapter) and a PodcastEpisode
//   personLd({SITE, g, profile})               -> ProfilePage whose mainEntity is the guest (sameAs = verified links only)
//   writeSeo(site, out)                        -> sitemap.xml, llms.txt, v/<id>/index.md
import { hms, dLong } from './format.mjs';
import { isHost } from './speakers.mjs';
import { okQuote } from './curation/rules.mjs';

const SERIES = {'@type': 'PodcastSeries', name: 'GigaCast', url: 'https://www.youtube.com/@Gigacastbr'};
export const ldScript = obj => '<script type="application/ld+json">'+JSON.stringify(obj).replace(/</g, '\\u003c')+'</script>';
const isoDur = s => { s = Math.max(0, Math.round(s||0)); const h = Math.floor(s/3600), m = Math.floor(s%3600/60), x = s%60; return 'PT'+(h?h+'H':'')+(m?m+'M':'')+x+'S'; };
const md = s => String(s).replace(/\s+/g, ' ').replace(/([\\`*_[\]])/g, '\\$1').trim();

export const websiteLd = SITE => ({'@context': 'https://schema.org', '@type': 'WebSite', '@id': SITE+'/#site', name: 'Arquivo GigaCast', url: SITE+'/', inLanguage: 'pt-BR',
  description: 'Arquivo não oficial e pesquisável do GigaCast, de Alexandre Dubugras, com transcrições no segundo exato.',
  potentialAction: {'@type': 'SearchAction', target: {'@type': 'EntryPoint', urlTemplate: SITE+'/busca/?q={search_term_string}'}, 'query-input': 'required name=search_term_string'}});

export function episodeLd({SITE, id, v, en, chapters, guests}) {
  const url = SITE+'/v/'+id+'/', dur = v.duration_seconds;
  const ch = chapters.filter(c => typeof c.start==='number' && c.start>=0 && c.start<dur);
  const clips = ch.map((c, i) => ({'@type': 'Clip', name: c.title, startOffset: Math.floor(c.start), endOffset: Math.max(Math.floor(c.start)+1, Math.floor(i+1<ch.length ? ch[i+1].start : dur)), url: url+'?t='+Math.floor(c.start)}));
  const people = guests.map(g => ({'@type': 'Person', name: g.name, ...(g.url ? {url: g.url} : {})}));
  const desc = en?.summary || v.title;
  const video = {'@type': 'VideoObject', '@id': url+'#video', name: v.title, description: desc, url, inLanguage: 'pt-BR', uploadDate: v.date, duration: isoDur(dur),
    thumbnailUrl: ['https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'], embedUrl: 'https://www.youtube.com/embed/'+id, isPartOf: SERIES, ...(clips.length ? {hasPart: clips} : {}),
    ...(people.length ? {actor: people} : {})};
  const ep = {'@type': 'PodcastEpisode', '@id': url+'#episode', name: v.title, url, datePublished: v.date, description: desc, inLanguage: 'pt-BR', timeRequired: isoDur(dur),
    partOfSeries: SERIES, associatedMedia: {'@id': url+'#video'}, ...(people.length ? {actor: people} : {})};
  return {'@context': 'https://schema.org', '@graph': [video, ep]};
}

export function personLd({SITE, g, profile}) {
  const url = SITE+'/convidados/'+g.k+'/';
  const person = {'@type': 'Person', '@id': url+'#person', name: g.name, url, ...(g.role ? {description: g.role} : {}),
    ...(profile.portrait ? {image: SITE+profile.portrait.replace(/\?.*$/, '')} : {}), ...(profile.links.length ? {sameAs: profile.links.map(l => l.url)} : {})};
  return {'@context': 'https://schema.org', '@type': 'ProfilePage', url, mainEntity: person};
}

/* the episodes that have their own page (/v/<id>/), newest first */
const episodeIds = site => site.vids.filter(id => site.videos[id]).sort((a, b) => site.videos[b].date.localeCompare(site.videos[a].date));

export function writeSeo(site, out) {
  const { SITE, videos, guests, trilhas, guias, evolucao, stats, chaptersOf, speakerAt } = site; const w = out.write;
  const eps = episodeIds(site);
  const guestsOf = id => (videos[id].enrichment?.guests||[]).filter(x => x.name && !isHost(x.name)).map(x => x.name);

  /* sitemap.xml: the pages worth landing on from a search, each at its canonical URL on SITE */
  const paths = ['/', '/episodios/', '/convidados/', '/trilhas/', '/guias/', '/evolucao/', '/cortes/', '/temas/', '/estatisticas/', '/pergunte/', '/x/', '/sobre/',
    ...trilhas.map(T => '/trilhas/'+T.slug+'/'), ...guias.map(G => '/guias/'+G.slug+'/'), ...evolucao.map(E => '/evolucao/'+E.slug+'/'),
    ...guests.map(g => '/convidados/'+g.k+'/'), ...eps.map(id => '/v/'+id+'/')];
  const xml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  w('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    paths.map(p => '  <url><loc>'+xml(SITE+p)+'</loc>'+(p.startsWith('/v/') ? '<lastmod>'+videos[p.slice(3, -1)].date+'</lastmod>' : '')+'</url>').join('\n')+'\n</urlset>\n');

  /* one markdown summary per episode: what an LLM needs to answer and cite, with a link to the second for every line */
  for (const id of eps) { const v = videos[id], en = v.enrichment||{}, url = SITE+'/v/'+id+'/', at = t => url+'?t='+Math.floor(t);
    const ok = t => typeof t==='number' && t>=0 && t<=v.duration_seconds;
    const g = guestsOf(id);
    const chs = chaptersOf(id).filter(c => ok(c.start));
    const qs = (en.quotes||[]).filter(q => okQuote(q) && ok(q.start_seconds)).slice(0, 12);
    const kts = (en.key_takeaways||[]).filter(k => k.text && ok(k.start_seconds)).slice(0, 10);
    const who = t => { const sp = speakerAt(id, t); return sp && !sp.generic && sp.kind!=='other' && sp.label ? ' ('+md(sp.label)+')' : ''; };
    w('v/'+id+'/index.md', '# '+md(v.title)+'\n\n'+
      (v.type==='live' ? 'Live' : 'Episódio')+' do GigaCast, de Alexandre Dubugras, em '+dLong(v.date)+'. Duração: '+hms(v.duration_seconds)+'.'+(g.length ? ' Convidados: '+g.map(md).join(', ')+'.' : '')+'\n\n'+
      '- Página com a transcrição completa: '+url+'\n- Vídeo no YouTube: https://www.youtube.com/watch?v='+id+'\n- Dados (JSON, CC BY 4.0): '+SITE+'/data/videos/'+id+'.json\n\n'+
      'A transcrição é automática e pode conter erros. Para citar um trecho, use o link com ?t= (segundos), que abre o vídeo naquele ponto.\n\n'+
      (en.summary ? '## Resumo (gerado por IA)\n\n'+md(en.summary)+'\n\n' : '')+
      (chs.length ? '## Capítulos\n\n'+chs.map(c => '- ['+hms(c.start)+'] ['+md(c.title)+']('+at(c.start)+')'+(c.sum ? ': '+md(c.sum) : '')).join('\n')+'\n\n' : '')+
      (qs.length ? '## Frases (trechos escolhidos por IA, com o nome de quem fala quando a voz foi identificada)\n\n'+qs.map(q => '- “'+md(q.text.replace(/^["“]|["”]$/g, ''))+'”'+who(q.start_seconds)+' [' +hms(q.start_seconds)+']('+at(q.start_seconds)+')').join('\n')+'\n\n' : '')+
      (kts.length ? '## Lições (resumidas por IA a partir da transcrição)\n\n'+kts.map(k => '- '+md(k.text)+' ['+hms(k.start_seconds)+']('+at(k.start_seconds)+')').join('\n')+'\n' : ''));
  }

  /* llms.txt (llmstxt.org): what the site is, how to cite it, and links to the markdown summaries */
  const recurring = guests.filter(g => g.vids.length>=2);
  w('llms.txt', '# Arquivo GigaCast\n\n'+
    '> Arquivo não oficial e pesquisável do GigaCast, o podcast e as lives de Alexandre Dubugras (YouTube @Gigacastbr): '+stats.videos+' vídeos, cerca de '+Math.round(stats.hours)+' horas, com transcrição automática e o segundo exato de cada fala. Em português do Brasil.\n\n'+
    'Como citar: use a página do episódio com ?t=<segundos> (por exemplo '+SITE+'/v/<id>/?t=754), que abre o vídeo naquele segundo. As transcrições são automáticas e podem conter erros; resumos, capítulos, frases e lições foram gerados por IA a partir delas. Quem fala em cada trecho só é nomeado quando a voz foi identificada. Dados abertos em CC BY 4.0.\n\n'+
    '## Comece aqui\n\n'+
    '- [Busca nas transcrições]('+SITE+'/busca/): busca por palavra ou por sentido, com o segundo exato\n'+
    '- [Pergunte]('+SITE+'/pergunte/): faça uma pergunta em português e receba uma resposta montada com trechos das transcrições, cada um com link para o segundo exato\n'+
    '- [Todos os episódios e lives]('+SITE+'/episodios/): lista completa, do mais recente ao primeiro\n'+
    '- [Convidados]('+SITE+'/convidados/): '+guests.length+' pessoas, com perfil e participações\n'+
    '- [Estatísticas]('+SITE+'/estatisticas/): o arquivo em números (vídeos e horas por ano e por mês, convidados, temas, tempo de fala por voz, palavras do Alexandre), contados das transcrições\n'+
    '- [Posts no X]('+SITE+'/x/): os posts, respostas e quotes públicos de Alexandre Dubugras (@xandubugras) no X, com o contexto de cada resposta (dados em '+SITE+'/data/x-posts.json)\n'+
    '- [Como foi feito]('+SITE+'/sobre/): fontes, transcrição, identificação de vozes e limitações\n'+
    '- [Dados abertos]('+SITE+'/dados/): transcrições e metadados para baixar (CC BY 4.0)\n\n'+
    '## Trilhas, guias e evolução das ideias\n\n'+
    trilhas.map(T => '- [Trilha: '+md(T.title)+']('+SITE+'/trilhas/'+T.slug+'/): '+md(T.sub)).join('\n')+'\n'+
    guias.map(G => '- [Guia: '+md(G.title)+']('+SITE+'/guias/'+G.slug+'/): '+md(G.intro)).join('\n')+'\n'+
    evolucao.map(E => '- [Evolução: '+md(E.title)+']('+SITE+'/evolucao/'+E.slug+'/): o que Alexandre disse, ano a ano').join('\n')+'\n\n'+
    '## Episódios (resumo em markdown, com capítulos e frases no segundo exato)\n\n'+
    eps.map(id => { const v = videos[id], g = guestsOf(id); return '- ['+md(v.title)+']('+SITE+'/v/'+id+'/index.md): '+(v.type==='live' ? 'live' : 'episódio')+' de '+v.date+(g.length ? ', com '+g.slice(0, 3).map(md).join(', ') : ''); }).join('\n')+'\n\n'+
    '## Optional\n\n'+
    recurring.map(g => '- [Convidado: '+md(g.name)+']('+SITE+'/convidados/'+g.k+'/): '+g.vids.length+' participações'+(g.role ? ', '+md(g.role) : '')).join('\n')+'\n');
  return {nSitemap: paths.length, nMd: eps.length};
}
