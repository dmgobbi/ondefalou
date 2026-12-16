// /estatisticas/: the archive in numbers, and data/estatisticas.json with the same numbers. Everything is counted by lib/stats.mjs at
// build time; this module only draws it. Charts are plain HTML and inline SVG (no script, no inline style), so they render with the
// strict CSP, in both themes, and the numbers are always in the text next to each mark (the bars repeat them; they never replace them).
import { esc } from '../text.mjs';
import { dLong, dMid } from '../format.mjs';
import { computeStats } from '../stats.mjs';

const fmt = n => Math.round(n).toLocaleString('pt-BR');
const pct = (a, b) => b ? Math.round(a/b*100) : 0;
const MES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const MESL = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const plural = (n, one, many) => fmt(n)+' '+(n===1 ? one : many);
/* a bar: one or more segments [{v, c, t}] on a 0..max scale, 2 units of surface between stacked segments. preserveAspectRatio="none"
   stretches it to the row's width; the <title> of each segment is its hover tooltip. */
const bar = (segs, max) => { const W = 1000, list = segs.filter(s => s.v>0); let x = 0;
  return '<svg class="st-b" viewBox="0 0 '+W+' 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">'+list.map((s, i) => { const w = Math.max(3, s.v/max*W), gap = i<list.length-1 ? 4 : 0;
    const r = '<rect class="'+s.c+'" x="'+x.toFixed(1)+'" y="0" width="'+Math.max(1, w-gap).toFixed(1)+'" height="12"><title>'+esc(s.t)+'</title></rect>'; x += w; return r; }).join('')+'</svg>'; };
const searchHref = (q, phrase) => '/busca/?q='+encodeURIComponent(phrase ? '"'+q+'"' : q)+'&who=alex&mode=keyword';
const anyHref = q => '/busca/?q='+encodeURIComponent('"'+q+'"')+'&mode=keyword';
/* a length in seconds, as people say it: "1 h 44", "44 min", "10 h 47" */
const hm = sec => { const m = Math.round(sec/60), h = Math.floor(m/60), r = m%60; return h ? h+' h'+(r ? ' '+String(r).padStart(2, '0') : '') : r+' min'; };
const DIAS = ['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
const DIAC = ['dom','seg','ter','qua','qui','sex','sáb'];

export function renderEstatisticas(site, output, {root, STOP}) {
  const { cat, catById, videos, vids, txOk, guests, tagsSorted, tagLabel, stats: S, N, xposts, page2, spkOfSeg } = site; const w = output.write;
  const st = computeStats({root, cat, videos, vids, txOk, speakers: {ofSeg: spkOfSeg}, guests, tagsSorted, tagLabel, STOP, S, N, xposts});
  output.json('data/estatisticas.json', {generated_from: 'inventory, transcripts, AI enrichment and X posts of the GigaCast archive', ...st});
  const T = st.totals;

  /* ---------- headline numbers ---------- */
  const kpi = (n, label, sub, href) => '<div class="st-kpi"><dt>'+label+'</dt><dd><b class="st-n">'+n+'</b>'+(sub ? '<span class="st-s">'+(href ? '<a href="'+href+'">'+sub+'</a>' : sub)+'</span>' : '')+'</dd></div>';
  const kpis = '<dl class="st-kpis">'+
    kpi(fmt(T.videos), 'vídeos', fmt(T.episodes)+' episódios · '+fmt(T.lives)+' lives', '/episodios/')+
    kpi(fmt(T.videoHours), 'horas de vídeo', fmt(T.speechHours)+' h de fala transcrita')+
    kpi(fmt(T.words), 'palavras transcritas', fmt(T.chunks)+' trechos buscáveis', '/busca/')+
    kpi(fmt(T.guests), 'convidados', fmt(T.returningGuests)+' voltaram mais de uma vez', '/convidados/')+
    '</dl>';

  /* ---------- year by year: episodes and lives (stacked), hours ---------- */
  const yMax = Math.max(...st.years.map(y => y.episodes+y.lives));
  const legend2 = '<ul class="st-leg" aria-label="Legenda"><li><i class="c1" aria-hidden="true"></i>Episódios</li><li><i class="c2" aria-hidden="true"></i>Lives</li></ul>';
  const years = '<section class="st-sec" id="ano" aria-labelledby="st-ano"><header class="st-h"><h2 id="st-ano">Ano a ano</h2>'+legend2+'</header>'+
    '<ol class="st-rows">'+st.years.map(y => '<li><span class="st-k">'+y.year+'</span>'+bar([{v: y.episodes, c: 'c1', t: plural(y.episodes, 'episódio', 'episódios')+' em '+y.year}, {v: y.lives, c: 'c2', t: plural(y.lives, 'live', 'lives')+' em '+y.year}], yMax)+
      '<span class="st-v"><b>'+fmt(y.episodes+y.lives)+'</b> <span>'+fmt(y.episodes)+' ep.'+(y.lives ? ' · '+fmt(y.lives)+' lives' : '')+' · '+fmt(y.seconds/3600)+' h</span></span></li>').join('')+'</ol></section>';

  /* ---------- month by month: a calendar table, shaded by the number of videos (one hue, light to dark) ---------- */
  const byM = Object.fromEntries(st.months.map(m => [m.month, m])); const mMax = Math.max(...st.months.map(m => m.videos));
  const lvl = n => !n ? 0 : Math.min(4, Math.ceil(n/mMax*4));
  const peak = st.months.reduce((a, m) => m.videos>a.videos ? m : a, st.months[0]);
  const first = T.first.slice(0, 7), last = T.last.slice(0, 7);
  const months = '<section class="st-sec" id="mes" aria-labelledby="st-mes"><header class="st-h"><h2 id="st-mes">Mês a mês</h2><p class="st-d">Vídeos publicados por mês. O pico foi '+MESL[+peak.month.slice(5)-1]+' de '+peak.month.slice(0, 4)+', com '+fmt(peak.videos)+'.</p></header>'+
    '<div class="st-cal-w"><table class="st-cal"><caption class="sr">Vídeos publicados por mês, de '+dMid(T.first)+' a '+dMid(T.last)+'</caption><thead><tr><th scope="col"><span class="sr">Ano</span></th>'+MES.map((m, i) => '<th scope="col"><abbr title="'+MESL[i]+'">'+m.charAt(0).toUpperCase()+'</abbr></th>').join('')+'</tr></thead><tbody>'+
    st.years.map(y => '<tr><th scope="row">'+y.year+'</th>'+MES.map((_, i) => { const k = y.year+'-'+String(i+1).padStart(2, '0'); const m = byM[k];
      if (k<first || k>last) return '<td class="na"><span class="sr">sem dados</span></td>';
      const n = m ? m.videos : 0; return '<td class="q'+lvl(n)+'" title="'+MESL[i]+' de '+y.year+': '+plural(n, 'vídeo', 'vídeos')+(m ? ', '+fmt(m.seconds/3600)+' h' : '')+'">'+n+'</td>'; }).join('')+'</tr>').join('')+
    '</tbody></table></div><p class="st-scale" aria-hidden="true"><span>menos</span><i class="q1"></i><i class="q2"></i><i class="q3"></i><i class="q4"></i><span>mais</span></p></section>';

  /* ---------- guests ---------- */
  const G = st.guests; const gMax = Math.max(...G.top.map(g => g.videos)); const gyMax = Math.max(...G.years.map(y => y.newGuests));
  const guestsS = '<section class="st-sec" id="convidados" aria-labelledby="st-conv"><header class="st-h"><h2 id="st-conv">Convidados</h2><p class="st-d">'+fmt(G.total)+' pessoas passaram pelo GigaCast; '+fmt(G.returning)+' voltaram.</p></header><div class="st-2">'+
    '<div><h3 class="st-h3">Quem mais voltou</h3><ol class="st-rows st-named">'+G.top.map(g => '<li><a class="st-k st-a" href="/convidados/'+g.k+'/">'+esc(g.name)+'</a>'+bar([{v: g.videos, c: 'c1', t: g.name+': '+plural(g.videos, 'vídeo', 'vídeos')}], gMax)+'<span class="st-v"><b>'+g.videos+'</b></span></li>').join('')+'</ol></div>'+
    '<div><h3 class="st-h3">Convidados novos por ano</h3><ol class="st-rows">'+G.years.map(y => '<li><span class="st-k">'+y.year+'</span>'+bar([{v: y.newGuests, c: 'c1', t: plural(y.newGuests, 'convidado novo', 'convidados novos')+' em '+y.year}], gyMax)+'<span class="st-v"><b>'+fmt(y.newGuests)+'</b> <span>'+plural(y.appearances, 'participação', 'participações')+'</span></span></li>').join('')+'</ol></div>'+
    '</div></section>';

  /* ---------- themes ---------- */
  const tMax = Math.max(...st.themes.map(t => t.videos));
  const themes = '<section class="st-sec" id="temas" aria-labelledby="st-temas"><header class="st-h"><h2 id="st-temas">Temas mais frequentes</h2><p class="st-d">Em quantos vídeos cada tema aparece, de '+fmt(vids.length)+' com transcrição.</p></header>'+
    '<ol class="st-rows st-named">'+st.themes.map(t => '<li><a class="st-k st-a" href="/temas/'+t.tag+'/">'+esc(t.label)+'</a>'+bar([{v: t.videos, c: 'c1', t: t.label+': '+plural(t.videos, 'vídeo', 'vídeos')}], tMax)+'<span class="st-v"><b>'+fmt(t.videos)+'</b></span></li>').join('')+'</ol></section>';

  /* ---------- pace of speech: words per minute ---------- */
  const P = st.pace; const pMax = Math.max(P.alexWpm, P.guestsWpm);
  const pace = P.alexWpm && P.guestsWpm ? '<div class="st-pace"><h3 class="st-h3">Ritmo de fala</h3><ol class="st-rows st-wide">'+
    [['Alexandre', P.alexWpm, P.alexMinutes], ['Convidados', P.guestsWpm, P.guestsMinutes]].map(([l, v, m]) => '<li><span class="st-k">'+l+'</span>'+bar([{v, c: 'c1', t: l+': '+fmt(v)+' palavras por minuto, em '+fmt(m/60)+' h de fala'}], pMax)+'<span class="st-v"><b>'+fmt(v)+'</b> <span>palavras/min</span></span></li>').join('')+
    '</ol><p class="small">Palavras por minuto, nos trechos em que a voz foi identificada. '+(Math.round(P.alexWpm)===Math.round(P.guestsWpm) ? 'Alexandre e os convidados falam no mesmo ritmo.' : 'Alexandre fala cerca de '+Math.max(1, pct(Math.abs(P.alexWpm-P.guestsWpm), P.guestsWpm))+'% '+(P.alexWpm>P.guestsWpm ? 'mais rápido' : 'mais devagar')+' que os convidados.')+'</p></div>' : '';

  /* ---------- who speaks: speech time by voice, in the speaker-labeled videos ---------- */
  const sp = st.speech.seconds, spAll = sp.alex+sp.guests+sp.unnamed+sp.other;
  const SPK = [['alex', 'c1', 'Alexandre Dubugras'], ['guests', 'c2', 'Convidados e coapresentadores'], ['unnamed', 'c3', 'Vozes ainda sem nome'], ['other', 'c4', 'Vídeos, plateia e doações lidas']];
  const speech = '<section class="st-sec" id="voz" aria-labelledby="st-voz"><header class="st-h"><h2 id="st-voz">Quem fala</h2><p class="st-d">Tempo de fala nos '+fmt(st.speech.videos)+' vídeos com vozes separadas. Alexandre já foi identificado em '+fmt(st.speech.alexVideos)+' deles; a parte “sem nome” encolhe conforme as vozes ganham nome.</p></header>'+
    '<div class="st-stack">'+bar(SPK.map(([k, c, l]) => ({v: sp[k], c, t: l+': '+fmt(sp[k]/3600)+' h ('+pct(sp[k], spAll)+'%)'})), spAll)+'</div>'+
    '<ul class="st-spk">'+SPK.map(([k, c, l]) => '<li><i class="'+c+'" aria-hidden="true"></i><span class="st-sl">'+l+'</span><span class="st-v"><b>'+pct(sp[k], spAll)+'%</b> <span>'+fmt(sp[k]/3600)+' h</span></span></li>').join('')+'</ul>'+pace+'</section>';

  /* ---------- Alexandre's words: each opens the search, only his lines, exact words ---------- */
  const A = st.alex;
  const wl = (list, phrase, extra) => '<ol class="st-words">'+list.map((x, i) => '<li><span class="st-i" aria-hidden="true">'+(i+1)+'</span><a class="st-a" href="'+esc(searchHref(x.w, phrase))+'">'+(phrase ? '“'+esc(x.w)+'”' : esc(x.w))+'</a><span class="st-c">'+fmt(x.n)+(extra && x.x ? ' <span title="vezes mais frequente na fala dele do que na dos convidados">'+String(x.x).replace('.', ',')+'×</span>' : '')+'</span></li>').join('')+'</ol>';
  const words = A.words ? '<section class="st-sec" id="palavras" aria-labelledby="st-pal"><header class="st-h"><h2 id="st-pal">O jeito de falar do Alexandre</h2><p class="st-d">Contado nas '+fmt(A.words)+' palavras ditas por ele nos trechos em que a voz foi identificada. Toque numa palavra para ouvir onde ele diz.</p></header><div class="st-3">'+
    '<div><h3 class="st-h3">Palavras que mais usa</h3>'+wl(A.top, false)+'</div>'+
    '<div><h3 class="st-h3">Mais dele que dos convidados</h3>'+wl(A.signature, false, true)+'</div>'+
    '<div><h3 class="st-h3">Expressões de marca</h3>'+wl(A.phrases, true, true)+'</div></div>'+
    '<p class="small">Ao lado: quantas vezes ele disse; o “×” é quantas vezes mais frequente na fala dele do que na das outras vozes identificadas.</p></section>' : '';

  /* ---------- YouTube: one snapshot, only when inventory/meta has it ---------- */
  const Y = st.youtube; let yt = '';
  if (Y) { const vMax = Y.top[0]?.views || 1; const when = Y.from===Y.to ? 'em '+dLong(Y.from) : 'entre '+dLong(Y.from)+' e '+dLong(Y.to);
    const vLink = id => { const c = catById[id]; return c.hasTranscript ? '/v/'+id+'/' : c.url; };
    yt = '<section class="st-sec" id="youtube" aria-labelledby="st-yt"><header class="st-h"><h2 id="st-yt">No YouTube</h2><p class="st-d">Contadores públicos do canal lidos '+when+', na coleta dos vídeos. É um retrato daquele dia: o arquivo não guarda o histórico, então não há curva de crescimento aqui.</p></header>'+
      '<dl class="st-kpis st-kpis-s">'+(Y.subscribers!=null ? kpi(fmt(Y.subscribers), 'inscritos', '') : '')+kpi(fmt(Y.views), 'visualizações', 'somando '+fmt(Y.videos)+' vídeos')+kpi(fmt(Y.likes), 'curtidas', '')+'</dl>'+
      '<h3 class="st-h3">Os mais vistos</h3><ol class="st-rows st-named st-long">'+Y.top.map(r => '<li><a class="st-k st-a" href="'+esc(vLink(r.id))+'"'+(catById[r.id].hasTranscript ? '' : ' rel="noopener"')+'>'+esc(catById[r.id].title)+'</a>'+bar([{v: r.views, c: 'c1', t: fmt(r.views)+' visualizações'}], vMax)+'<span class="st-v"><b>'+fmt(r.views)+'</b></span></li>').join('')+'</ol></section>'; }

  const vHref = v => { const c = catById[v.id]; return c && c.hasTranscript ? '/v/'+v.id+'/' : (c ? c.url : '/episodios/'); };
  const vTitle = v => esc(String(v.title).replace(/\s*\|\s*GigaCast\s*#?\d*\s*$/i, ''));

  /* ---------- records: one card each, the number first and what it is under it ---------- */
  const L = st.length, R = st.rhythm;
  const rec = (n, label, sub) => '<li class="st-rec"><b class="st-n">'+n+'</b><span class="st-rl">'+label+'</span>'+(sub ? '<span class="st-s">'+sub+'</span>' : '')+'</li>';
  const records = '<section class="st-sec" id="recordes" aria-labelledby="st-rec"><header class="st-h"><h2 id="st-rec">Recordes</h2></header><ol class="st-recs">'+
    (L.longest ? rec(hm(L.longest.seconds), 'o vídeo mais longo', '<a href="'+esc(vHref(L.longest))+'">'+vTitle(L.longest)+'</a>, '+(L.longest.type==='live' ? 'live de ' : '')+dMid(L.longest.date)) : '')+
    (L.longestEpisode && L.longestEpisode.id!==L.longest?.id ? rec(hm(L.longestEpisode.seconds), 'o episódio mais longo', '<a href="'+esc(vHref(L.longestEpisode))+'">'+vTitle(L.longestEpisode)+'</a>, '+dMid(L.longestEpisode.date)) : '')+
    (R.longestStreak.weeks>1 ? rec(fmt(R.longestStreak.weeks)+' semanas', 'seguidas com vídeo novo', 'de '+dMid(R.longestStreak.from)+' a '+dMid(R.longestStreak.to)+', '+plural(R.longestStreak.videos, 'vídeo', 'vídeos')+' no período') : '')+
    (R.longestGap.days ? rec(fmt(R.longestGap.days)+' dias', 'a maior pausa entre dois vídeos', 'de '+dMid(R.longestGap.from)+' a '+dMid(R.longestGap.to)) : '')+
    '</ol></section>';

  /* ---------- length: how long a conversation runs ---------- */
  const bMax = Math.max(1, ...L.bands.map(b => b.episodes+b.lives));
  const lenYears = L.years.filter(y => y.episodes || y.lives);
  const length = '<section class="st-sec" id="duracao" aria-labelledby="st-dur"><header class="st-h"><h2 id="st-dur">Quanto dura uma conversa</h2>'+legend2+
    '<p class="st-d">O episódio típico dura '+hm(L.medianEpisode)+(L.medianLive ? ', e a live típica, '+hm(L.medianLive) : '')+' (a mediana: metade dura mais, metade menos). Reenvios ficam de fora.</p></header><div class="st-2">'+
    '<div><h3 class="st-h3">Vídeos por duração</h3><ol class="st-rows st-wide">'+L.bands.map(b => '<li><span class="st-k">'+b.label+'</span>'+bar([{v: b.episodes, c: 'c1', t: plural(b.episodes, 'episódio', 'episódios')+', '+b.label}, {v: b.lives, c: 'c2', t: plural(b.lives, 'live', 'lives')+', '+b.label}], bMax)+
      '<span class="st-v"><b>'+fmt(b.episodes+b.lives)+'</b></span></li>').join('')+'</ol></div>'+
    '<div><h3 class="st-h3">Duração mediana por ano</h3><table class="st-tab"><caption class="sr">Duração mediana de episódios e lives por ano</caption><thead><tr><th scope="col">Ano</th><th scope="col">Episódios</th><th scope="col">Lives</th></tr></thead><tbody>'+
      lenYears.map(y => '<tr><th scope="row">'+y.year+'</th><td>'+(y.episodes ? hm(y.episodeMedian) : '<span class="st-0">nenhum</span>')+'</td><td>'+(y.lives ? hm(y.liveMedian) : '<span class="st-0">nenhuma</span>')+'</td></tr>').join('')+'</tbody></table></div>'+
    '</div></section>';

  /* ---------- weekday: one column per day, Monday first ---------- */
  const wMax = Math.max(1, ...R.weekdays), wTop = R.weekdays.indexOf(wMax), wAll = R.weekdays.reduce((a, b) => a+b, 0);
  const dayName = d => DIAS[d].charAt(0).toUpperCase()+DIAS[d].slice(1)+(d===0||d===6 ? '' : '-feira');
  const weekday = '<section class="st-sec" id="dia" aria-labelledby="st-dia"><header class="st-h"><h2 id="st-dia">Dia de estreia</h2><p class="st-d">Em que dia da semana cada vídeo foi publicado. '+dayName(wTop)+' fica com '+pct(wMax, wAll)+'% deles.</p></header>'+
    '<ol class="st-days">'+[1, 2, 3, 4, 5, 6, 0].map(d => { const h = Math.max(2, R.weekdays[d]/wMax*100);
      return '<li'+(d===wTop ? ' class="top"' : '')+'><span class="st-dv">'+fmt(R.weekdays[d])+'</span>'+
      '<svg class="st-col" viewBox="0 0 10 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect class="c1" x="0" y="'+(100-h).toFixed(1)+'" width="10" height="'+h.toFixed(1)+'"><title>'+dayName(d)+': '+plural(R.weekdays[d], 'vídeo', 'vídeos')+'</title></rect></svg>'+
      '<abbr class="st-dk" title="'+dayName(d)+'">'+DIAC[d]+'</abbr></li>'; }).join('')+'</ol></section>';

  /* ---------- themes year by year: share of that year's enriched videos ---------- */
  const TY = st.themeYears; const tyl = v => !v ? 0 : v<.15 ? 1 : v<.35 ? 2 : v<.6 ? 3 : 4;
  const iaRow = TY.rows.find(x => x.tag==='ia'), y0 = TY.years[0], y1 = TY.years.at(-1);
  const iaLine = iaRow && y0 && y1 && y0!==y1 ? ' Inteligência artificial foi de '+pct(iaRow.counts[0], y0.videos)+'% dos vídeos em '+y0.year+' para '+pct(iaRow.counts.at(-1), y1.videos)+'% em '+y1.year+'.' : '';
  const themeYears = TY.rows.length ? '<section class="st-sec" id="temas-ano" aria-labelledby="st-tano"><header class="st-h"><h2 id="st-tano">Temas ano a ano</h2><p class="st-d">Em que parte dos vídeos de cada ano o tema aparece.'+iaLine+'</p></header>'+
    '<div class="st-heat-w"><table class="st-heat"><caption class="sr">Parte dos vídeos de cada ano em que cada tema aparece</caption><thead><tr><th scope="col"><span class="sr">Tema</span></th>'+TY.years.map(y => '<th scope="col">'+y.year+'<span class="st-hn">'+plural(y.videos, 'vídeo', 'vídeos')+'</span></th>').join('')+'</tr></thead><tbody>'+
    TY.rows.map(r => '<tr><th scope="row">'+esc(r.label)+'</th>'+r.counts.map((n, i) => { const yv = TY.years[i].videos, sh = yv ? n/yv : 0;
      return '<td class="q'+tyl(sh)+'" title="'+esc(r.label)+' em '+TY.years[i].year+': '+n+' de '+plural(yv, 'vídeo', 'vídeos')+'">'+pct(n, yv)+'%</td>'; }).join('')+'</tr>').join('')+
    '</tbody></table></div><p class="st-scale" aria-hidden="true"><span>menos</span><i class="q1"></i><i class="q2"></i><i class="q3"></i><i class="q4"></i><span>mais</span></p></section>' : '';

  /* ---------- companies the conversations mention ---------- */
  const cMax = Math.max(1, ...st.companies.map(c => c.videos));
  const companies = st.companies.length ? '<section class="st-sec" id="empresas" aria-labelledby="st-emp"><header class="st-h"><h2 id="st-emp">Empresas mais citadas</h2><p class="st-d">Em quantos vídeos cada empresa entra na conversa, segundo a leitura por IA de cada episódio. Toque numa empresa para buscar onde ela aparece.</p></header>'+
    '<ol class="st-rows st-named">'+st.companies.map(c => '<li><a class="st-k st-a" href="'+esc(anyHref(c.name))+'">'+esc(c.name)+'</a>'+bar([{v: c.videos, c: 'c1', t: c.name+': '+plural(c.videos, 'vídeo', 'vídeos')}], cMax)+'<span class="st-v"><b>'+fmt(c.videos)+'</b></span></li>').join('')+'</ol></section>' : '';

  /* ---------- jump links ---------- */
  const jump = '<nav class="st-jump" aria-label="Nesta página"><ul class="chips">'+[['recordes', 'Recordes'], ['ano', 'Ano a ano'], ['duracao', 'Duração'], ['dia', 'Dia de estreia'], ['convidados', 'Convidados'], ['temas', 'Temas'], ['empresas', 'Empresas'], ['voz', 'Quem fala'], ['palavras', 'Palavras do Alexandre'], ['youtube', 'YouTube']]
    .filter(([id]) => (id!=='empresas' || st.companies.length) && (id!=='youtube' || Y) && (id!=='palavras' || A.words)).map(([id, l]) => '<li><a href="#'+id+'">'+l+'</a></li>').join('')+'</ul></nav>';

  const how = '<details class="how"><summary>Como contamos</summary><ul>'+
    '<li>Vídeos, datas e durações vêm do inventário do canal ('+fmt(T.videos)+' vídeos, de '+dMid(T.first)+' a '+dMid(T.last)+'), contados como o canal os publica'+(T.dupes ? ', inclusive '+plural(T.dupes, 'vídeo marcado', 'vídeos marcados')+' como reenvio de outro' : '')+'.</li>'+
    '<li>Palavras e horas de fala vêm das transcrições automáticas ('+fmt(T.withTranscript)+' vídeos). Elas erram às vezes; as contagens herdam esses erros.</li>'+
    '<li>Convidados, temas e empresas foram identificados por IA a partir de cada vídeo. Empresas com o mesmo nome (sem contar maiúsculas e acentos) contam juntas; nomes diferentes da mesma empresa, como uma marca e a sua loja, contam separados. O tempo e o ritmo de fala usam a separação de vozes de '+fmt(T.speakerLabeled)+' vídeos.</li>'+
    '<li>Durações, recordes e dia de estreia vêm das datas e durações do inventário. As semanas contam de segunda a domingo; uma semana entra na sequência quando teve ao menos um vídeo novo.</li>'+
    '<li>Nas palavras do Alexandre ficam de fora palavras de ligação (“de”, “que”, “aqui”, “tipo”…), nomes de pessoas e palavrões. A busca ainda encontra todas.</li>'+
    '<li>Também no arquivo: '+plural(T.xPosts, 'post', 'posts')+' de Alexandre no <a href="/x/">X</a>. Os números desta página estão em <a href="/data/estatisticas.json">estatisticas.json</a> (CC BY 4.0).</li></ul></details>';

  w('estatisticas/index.html', page2('Estatísticas', '<div class="wrap st">'+
    '<header class="page-h"><p class="label">Números</p><h1>O GigaCast <em>em números</em></h1><p class="dek">'+fmt(T.videoHours)+' horas de conversa desde '+dMid(T.first)+', contadas a partir do próprio arquivo. Atualizado até o vídeo de '+dLong(T.last)+'.</p></header>'+
    kpis+jump+records+years+months+length+weekday+guestsS+themes+themeYears+companies+speech+words+yt+how+'</div>',
    {nav: '/estatisticas/', desc: 'O GigaCast em números: '+fmt(T.videos)+' vídeos, '+fmt(T.videoHours)+' horas, '+fmt(T.guests)+' convidados, temas, quem fala e as palavras do Alexandre, tudo contado das transcrições.',
     og: {path: '/estatisticas/', title: 'O GigaCast em números · '+fmt(T.videos)+' vídeos, '+fmt(T.videoHours)+' horas'}}));
  return st;
}
