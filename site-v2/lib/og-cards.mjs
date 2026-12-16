// What the designed share cards say: public/og/cards.json, the input of make_og.py (python3 make_og.py cards), which draws
// og/home.png, og/pages/<section>.png, og/trilhas/<slug>.png and og/convidados/<slug>.jpg. Every word and number on a card comes from
// here, and everything here comes from the same data the pages show (catalog stats, trilhas, guest names and AI-identified roles), so a
// card never says more than its page does. The build links a card only once its image exists (shell.ogImage), so a new guest or trilha
// falls back to the default image until make_og.py runs again. A section page (/pergunte/, /estatisticas/, ...) is linked to
// og/pages/<section>.png by shell.mjs from its own path, so adding a section card here is all it takes to give a page its own preview.
//
// A title is {title, em}: `em` is drawn as the italic serif accent after `title`, like the home heading's "GigaCast?".
//
//   writeOgCards({stats, trilhas, guests, videos, topics, chunks}, out) -> cards
import { minTxt, dMid } from './format.mjs';

const fmt = n => Math.round(n).toLocaleString('pt-BR');

export function writeOgCards({stats, trilhas, guests, videos, topics, chunks}, out) {
  const byDate = ids => ids.slice().sort((a,b)=>videos[b].date.localeCompare(videos[a].date));
  const hours = Math.round(stats.hours), base = fmt(stats.videos)+' vídeos  ·  '+fmt(hours)+' horas';
  const page = (slug, kicker, title, em, sub, stat) => ({file:'pages/'+slug+'.png', slug, kicker, title, em, sub, stat});
  const cards = {
    home: {file:'home.png', hours, videos: stats.videos, withTranscript: stats.withTranscript, lives: stats.lives, episodes: stats.episodes, chunks},
    pages: [
      page('pergunte', 'Pergunte', 'Pergunte ao', 'GigaCast', 'Faça uma pergunta e ouça os trechos que respondem, no segundo exato.', base+'  ·  '+fmt(chunks)+' trechos'),
      page('episodios', 'Episódios e lives', 'Todos os episódios', 'e lives', fmt(stats.lives)+' lives e '+fmt(stats.episodes)+' episódios do Alexandre Dubugras, do mais recente ao primeiro.', base),
      page('convidados', 'Convidados', fmt(guests.length)+' convidados', 'no GigaCast', 'Perfil, participações, temas e trechos de cada pessoa, no segundo exato.', fmt(guests.length)+' pessoas  ·  '+fmt(stats.videos)+' vídeos'),
      page('estatisticas', 'Estatísticas', 'O GigaCast', 'em números', 'Recordes, ritmo, quem fala, temas e as palavras mais ditas.', base+'  ·  '+fmt(guests.length)+' convidados'),
      page('temas', 'Temas', 'Temas do', 'GigaCast', 'Os assuntos agrupados, dos mais cobertos aos mais raros, cada um com trechos no segundo exato.', fmt(topics)+' temas  ·  '+fmt(chunks)+' trechos'),
      page('trilhas', 'Trilhas', 'Por onde', 'começar', 'Trechos em ordem sobre startups, vendas, carreira e investimento.', fmt(trilhas.length)+' trilhas  ·  cada trecho no segundo exato'),
      page('cortes', 'Cortes', 'Cortes para', 'ouvir agora', 'Trechos curtos do GigaCast. Toque e ouça no segundo exato.', base),
      page('guias', 'Guias práticos', 'Guias', 'práticos', 'Passos com lições e frases reais, cada uma ligada ao segundo exato.', base),
      page('evolucao', 'Evolução', 'Como a visão do Alexandre', 'mudou', 'As ideias dele por tema, ano a ano, só com falas dele e posts no X.', base),
      page('x', 'Posts no X', '@xandubugras', 'no X', 'Posts, respostas, quotes e reposts públicos do Alexandre Dubugras, para pesquisar.', 'Arquivo não oficial, feito por fã'),
      page('sobre', 'Sobre', 'Como foi', 'feito', 'Transcrição com o segundo exato, busca por palavras e sentido, dados abertos e código MIT.', 'Arquivo não oficial, feito por fã'),
      page('dados', 'Dados abertos', 'Dados', 'abertos', 'As transcrições e os dados do arquivo para baixar, com licença CC BY 4.0.', fmt(stats.videos)+' vídeos  ·  '+fmt(chunks)+' trechos'),
    ],
    trilhas: trilhas.map(T=>({file:'trilhas/'+T.slug+'.png', slug:T.slug, title:T.title, sub:T.sub, stops:T.stops.length, total:minTxt(T.total)})),
    guests: guests.map(g=>{ const ids = byDate(g.vids);
      return {file:'convidados/'+g.k+'.jpg', slug:g.k, name:g.name, role:g.role||'', n:g.vids.length,
        span: g.vids.length>1 ? dMid(videos[ids[ids.length-1]].date)+' a '+dMid(videos[ids[0]].date) : dMid(videos[ids[0]].date), thumb: ids[0]}; }),
  };
  out.json('og/cards.json', cards);
  return cards;
}
