// Archive statistics for /estatisticas/ and data/estatisticas.json. Every number is counted here, at build time, from the same data
// the rest of the site uses: the inventory (dates, types, durations), the transcripts and their speaker labels, the AI enrichment
// (guests, tags) and the X posts. The YouTube block reads the yt-dlp metadata saved in inventory/meta/ (one snapshot, no history);
// it is left out when those files are missing.
//
//   computeStats({root, cat, videos, vids, txOk, speakers, guests, tagsSorted, tagLabel, STOP, S, N, xposts}) -> plain object (see the return)
import fs from 'node:fs'; import path from 'node:path';
import { norm } from './text.mjs';
import { THEME_SKIP } from './curation/home.mjs';

/* words that carry no meaning on their own in spoken pt-BR (beyond the search stop words in src/app.js): verbs like "fazer", "vai",
   adverbs like "aqui", "assim", fillers like "tipo", "né". Left out of "the words he uses most" so the list says something. */
const FILLER = new Set(('aqui assim vai entao fazer tal vou vamos acho porque agora sei ver faz tudo bem todo toda todos todas pode ali nada dar dia tava fica ficar quer hoje '+
  'meio fala falar falou falando fazendo sabe conseguir consegue pegar tipo coisa coisas gente cara caras vao ir ia vem veio deu tao estava estou isso aquilo esse essa '+
  'ai la ne ta to pra pro pros pras po pq tambem ainda sim nao vez vezes outro outra outros outras alguma algum alguns cada sendo sido fiz fez feito tenho temos teve tinha '+
  'quanto quando onde pois sobre mesmo mesma bom boa melhor pior grande muito muita muitos muitas pouco pouca nunca sempre ate entendeu entende olha olhar deixa deixar '+
  'dizer disse diz falei ficou faco fazem vir chegar chegou dois tres quatro cinco mil cem anos ano hora horas tô uns umas nessa nesse mim acha achei quero queria quiser '+
  'estar qualquer talvez menos tanto realmente alguem ninguem pessoa pessoas tempo vai vendo manda mandar colocar botar pronto hein mal entendi vem tipo').split(' '));
/* profanity never makes the lists (it is in the transcripts; the search still finds it) */
const BAD = /^(porra|porras|porrar|caralho|caralhos|foda|fodase|foder|fuder|fodido|cu|cuzao|puta|putaria|merda|bosta|buceta|pau|piroca|viado|fdp)$/;

/* a phrase does not start or end on an article, preposition or conjunction ("o bagulho", "acha que" are not phrases of their own) */
const EDGE = new Set('a o as os e de do da dos das em no na nos nas um uma uns umas que pra pro com por se ou mas pelo pela ao eu ele ela voce'.split(' '));
const ym = d => d.slice(0, 7);
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

export function computeStats({root, cat, videos, vids, txOk, speakers, guests, tagsSorted, tagLabel, STOP, S, N, xposts}) {
  /* ---------- volume: every inventory video (the same 213 the rest of the site counts), by year and by month ---------- */
  const years = {}, months = {};
  for (const v of cat) { const y = v.date.slice(0, 4), m = ym(v.date);
    const Y = (years[y] ??= {year: y, episodes: 0, lives: 0, seconds: 0}); Y[v.type==='live' ? 'lives' : 'episodes']++; Y.seconds += v.dur||0;
    const M = (months[m] ??= {month: m, videos: 0, seconds: 0}); M.videos++; M.seconds += v.dur||0; }
  const yearList = Object.values(years).sort((a, b) => a.year.localeCompare(b.year));
  const first = cat.map(v => v.date).sort()[0], last = cat.map(v => v.date).sort().at(-1);
  const videoSeconds = sum(cat, v => v.dur||0);
  const dupes = cat.filter(v => v.dup).length;

  /* ---------- words: every transcribed word, and who says what in the speaker-labeled videos ---------- */
  let words = 0; for (const id of vids) for (const s of videos[id].segments) words += (s.text.match(/\S+/g)||[]).length;
  /* names of people the enrichment mentions: a name is not a "word he uses" (and some are private people from the live chat) */
  const names = new Set(); for (const id of vids) { const en = videos[id].enrichment||{};
    for (const p of [...(en.people||[]), ...(en.guests||[])]) for (const w of norm(p.name||'').split(/[^a-z0-9]+/)) if (w.length>2) names.add(w); }
  const content = w => w.length>2 && !STOP.has(w) && !FILLER.has(w) && !BAD.test(w) && !names.has(w) && !/\d/.test(w);
  const speech = {alex: 0, guests: 0, unnamed: 0, other: 0}; const spVideos = {alex: new Set(), any: new Set()};
  const aW = new Map(), oW = new Map(), aP = new Map(), oP = new Map(), form = new Map(); let nA = 0, nO = 0;
  const pace = {alex: {words: 0, seconds: 0}, guests: {words: 0, seconds: 0}};  /* words per minute of speech, from segment times */
  const bump = (m, k) => m.set(k, (m.get(k)||0)+1);
  for (const id of vids) { if (!txOk.has(id)) continue;
    for (const s of videos[id].segments) { const d = speakers.ofSeg(id, s); if (!d) continue; const dur = Math.max(0, s.end-s.start);
      const k = d.alex ? 'alex' : d.kind==='other' ? 'other' : d.kind==='unknown' ? 'unnamed' : 'guests'; speech[k] += dur; spVideos.any.add(id); if (d.alex) spVideos.alex.add(id);
      if (k==='other' || k==='unnamed') continue;  /* the comparison is Alexandre against the other identified voices */
      const raw = s.text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean), ws = raw.map(norm);
      const pc = d.alex ? pace.alex : pace.guests; pc.words += ws.length; pc.seconds += dur;
      const W = d.alex ? aW : oW, P = d.alex ? aP : oP; if (d.alex) nA += ws.length; else nO += ws.length;
      for (let i = 0; i < ws.length; i++) { const w = ws[i];
        if (content(w)) { bump(W, w); if (d.alex) { const f = (form.get(w) ?? new Map()); form.set(w, f); bump(f, raw[i]); } }
        for (const n of [2, 3]) { if (i+n > ws.length) continue; const g = ws.slice(i, i+n);
          if (g.some(x => BAD.test(x) || names.has(x) || /\d/.test(x)) || !g.some(content) || EDGE.has(g[0]) || EDGE.has(g[n-1])) continue;
          const key = g.join(' '); bump(P, key); if (d.alex) { const f = (form.get(key) ?? new Map()); form.set(key, f); bump(f, raw.slice(i, i+n).join(' ')); } } } } }
  const shown = k => [...form.get(k)].sort((a, b) => b[1]-a[1])[0][0];
  /* how much more often Alexandre says it than the other identified voices, per word spoken (add-one smoothing) */
  const lift = (c, o) => ((c+1)/nA) / ((o+1)/Math.max(1, nO));
  const topWords = [...aW].sort((a, b) => b[1]-a[1]).slice(0, 15).map(([k, c]) => ({w: shown(k), n: c}));
  const used = new Set(topWords.map(x => norm(x.w)));
  const signature = [...aW].filter(([k, c]) => c>=150 && !used.has(k) && lift(c, oW.get(k)||0)>=2).sort((a, b) => b[1]-a[1]).slice(0, 15)
    .map(([k, c]) => ({w: shown(k), n: c, x: Math.round(lift(c, oW.get(k)||0)*10)/10}));
  /* phrases: 2-3 words, at least one meaningful, said 50+ times and at least twice as often as the others say it. A phrase that shares a
     meaningful word with one already listed ("ligado então" after "tá ligado", "aí mano" after "né mano") is left out, so each is a new expression */
  const phrases = [], taken = new Set(); for (const [k, c] of [...aP].filter(([k, c]) => c>=50 && lift(c, oP.get(k)||0)>=2).sort((a, b) => b[1]-a[1])) {
    const cw = k.split(' ').filter(content); if (cw.some(w => taken.has(w))) continue; cw.forEach(w => taken.add(w));
    phrases.push({w: shown(k), n: c, x: Math.round(lift(c, oP.get(k)||0)*10)/10}); if (phrases.length>=10) break; }

  /* ---------- guests ---------- */
  const firstYear = g => g.vids.map(id => videos[id].date).sort()[0].slice(0, 4);
  const guestYears = {}; for (const g of guests) { (guestYears[firstYear(g)] ??= {year: firstYear(g), newGuests: 0, appearances: 0}).newGuests++;
    for (const id of g.vids) (guestYears[videos[id].date.slice(0, 4)] ??= {year: videos[id].date.slice(0, 4), newGuests: 0, appearances: 0}).appearances++; }
  const returning = guests.filter(g => g.vids.length>=2);

  /* ---------- themes (AI tags, aliases merged; the four that describe the channel itself are left out, as on /temas/) ---------- */
  const themes = tagsSorted.filter(([t]) => !THEME_SKIP.has(t)).slice(0, 12).map(([t, ids]) => ({tag: t, label: tagLabel(t), videos: ids.length}));

  /* ---------- YouTube: one snapshot of the public counters, saved by yt-dlp with the inventory ---------- */
  let youtube = null; const metaDir = path.join(root, 'inventory', 'meta');
  if (fs.existsSync(metaDir)) { const rows = [];
    for (const v of cat) { const f = path.join(metaDir, v.id+'.info.json'); if (!fs.existsSync(f)) continue;
      try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (typeof j.view_count==='number') rows.push({id: v.id, views: j.view_count, likes: j.like_count||0, subs: j.channel_follower_count, epoch: j.epoch}); } catch (e) {} }
    if (rows.length) { const ep = rows.map(r => r.epoch).filter(Number.isFinite).sort((a, b) => a-b); const latest = rows.filter(r => r.epoch===ep.at(-1))[0];
      youtube = {videos: rows.length, of: cat.length, views: sum(rows, r => r.views), likes: sum(rows, r => r.likes), subscribers: Number.isFinite(latest?.subs) ? latest.subs : null,
        from: ep.length ? new Date(ep[0]*1000).toISOString().slice(0, 10) : null, to: ep.length ? new Date(ep.at(-1)*1000).toISOString().slice(0, 10) : null,
        top: rows.sort((a, b) => b.views-a.views).slice(0, 5).map(r => ({id: r.id, views: r.views}))}; } }

  /* ---------- length: how long the videos run (re-uploads left out), by length band and by year ---------- */
  const own = cat.filter(v => !v.dup && v.dur>0);
  const BANDS = [[0, 1800, 'até 30 min'], [1800, 3600, '30 min a 1 h'], [3600, 5400, '1 h a 1 h 30'], [5400, 7200, '1 h 30 a 2 h'], [7200, 10800, '2 h a 3 h'], [10800, Infinity, 'mais de 3 h']];
  const lengthBands = BANDS.map(([a, b, label]) => { const inB = own.filter(v => v.dur>=a && v.dur<b); return {label, from: a, to: Number.isFinite(b) ? b : null, episodes: inB.filter(v => v.type!=='live').length, lives: inB.filter(v => v.type==='live').length}; });
  const median = a => { const x = a.slice().sort((p, q) => p-q); const n = x.length; return n ? (n%2 ? x[(n-1)/2] : (x[n/2-1]+x[n/2])/2) : 0; };
  const lengthYears = yearList.map(y => { const inY = own.filter(v => v.date.startsWith(y.year)); const ep = inY.filter(v => v.type!=='live').map(v => v.dur), lv = inY.filter(v => v.type==='live').map(v => v.dur);
    return {year: y.year, episodeMedian: median(ep), liveMedian: median(lv), episodes: ep.length, lives: lv.length}; });
  const pick = (list, f) => list.length ? list.reduce((a, v) => f(v, a) ? v : a) : null;
  const vRef = v => v ? {id: v.id, title: v.title, date: v.date, type: v.type, seconds: v.dur} : null;
  const longest = vRef(pick(own, (v, a) => v.dur>a.dur)), longestEpisode = vRef(pick(own.filter(v => v.type!=='live'), (v, a) => v.dur>a.dur)), shortestEpisode = vRef(pick(own.filter(v => v.type!=='live'), (v, a) => v.dur<a.dur));

  /* ---------- rhythm: weekday of publication, the longest run of weeks in a row with a new video, the longest pause ---------- */
  const DAY = 86400000, dt = d => Date.parse(d+'T12:00:00Z');
  const weekdays = [0, 0, 0, 0, 0, 0, 0]; for (const v of cat) weekdays[new Date(dt(v.date)).getUTCDay()]++;
  const days = [...new Set(cat.map(v => v.date))].sort();
  let gap = {days: 0, from: null, to: null}; for (let i = 1; i < days.length; i++) { const g = Math.round((dt(days[i])-dt(days[i-1]))/DAY); if (g>gap.days) gap = {days: g, from: days[i-1], to: days[i]}; }
  /* weeks run Monday to Sunday; week number = whole weeks since the Monday on or before the first video */
  const mon = d => { const t = dt(d), wd = (new Date(t).getUTCDay()+6)%7; return t - wd*DAY; }; const w0 = mon(days[0]);
  const weeks = [...new Set(days.map(d => Math.round((mon(d)-w0)/(7*DAY))))].sort((a, b) => a-b);
  let streak = {weeks: 0, from: null, to: null}; for (let i = 0, j = 0; i < weeks.length; i = j) { j = i+1; while (j < weeks.length && weeks[j]===weeks[j-1]+1) j++;
    if (j-i > streak.weeks) { const a = weeks[i], b = weeks[j-1]; const inRun = days.filter(d => { const k = Math.round((mon(d)-w0)/(7*DAY)); return k>=a && k<=b; }); streak = {weeks: j-i, from: inRun[0], to: inRun.at(-1), videos: cat.filter(v => inRun.includes(v.date)).length}; } }

  /* ---------- themes year by year: share of that year's enriched videos tagged with each of the top themes ---------- */
  const enrichedByYear = {}; for (const id of vids) if (videos[id].enrichment) { const y = videos[id].date.slice(0, 4); enrichedByYear[y] = (enrichedByYear[y]||0)+1; }
  const tagIds = Object.fromEntries(tagsSorted); const themeYears = {years: Object.keys(enrichedByYear).sort().map(y => ({year: y, videos: enrichedByYear[y]})),
    rows: themes.slice(0, 8).map(t => ({tag: t.tag, label: t.label, counts: Object.keys(enrichedByYear).sort().map(y => (tagIds[t.tag]||[]).filter(id => videos[id].date.startsWith(y)).length)}))};

  /* ---------- companies the conversations mention (AI enrichment), counted once per video; same name up to case and accents ---------- */
  const comp = new Map(); for (const id of vids) { const en = videos[id].enrichment; if (!en) continue; const seen = new Set();
    for (const c of en.companies||[]) { const name = String((c && c.name) || c || '').trim(); const k = norm(name); if (!k || k.length<2 || seen.has(k)) continue; seen.add(k);
      const e = comp.get(k) ?? {forms: new Map(), videos: 0}; e.videos++; e.forms.set(name, (e.forms.get(name)||0)+1); comp.set(k, e); } }
  const companies = [...comp.values()].sort((a, b) => b.videos-a.videos).slice(0, 12).map(e => ({name: [...e.forms].sort((a, b) => b[1]-a[1])[0][0], videos: e.videos}));

  /* ---------- X ---------- */
  const xd = xposts.map(p => p.created_at).sort();
  return {
    totals: {videos: S.videos, episodes: S.episodes, lives: S.lives, videoHours: videoSeconds/3600, speechHours: S.speechHours, withTranscript: S.withTranscript, speakerLabeled: S.speakerLabeled,
      chunks: N, words, guests: guests.length, returningGuests: returning.length, xPosts: xposts.length, first, last, dupes},
    years: yearList, months: Object.values(months).sort((a, b) => a.month.localeCompare(b.month)),
    guests: {total: guests.length, returning: returning.length, top: returning.slice(0, 10).map(g => ({k: g.k, name: g.name, videos: g.vids.length})),
      years: Object.values(guestYears).sort((a, b) => a.year.localeCompare(b.year))},
    themes,
    speech: {seconds: speech, videos: spVideos.any.size, alexVideos: spVideos.alex.size},
    alex: {words: nA, otherWords: nO, top: topWords, signature, phrases},
    pace: {alexWpm: pace.alex.seconds ? pace.alex.words/(pace.alex.seconds/60) : 0, guestsWpm: pace.guests.seconds ? pace.guests.words/(pace.guests.seconds/60) : 0, alexMinutes: pace.alex.seconds/60, guestsMinutes: pace.guests.seconds/60},
    length: {bands: lengthBands, years: lengthYears, longest, longestEpisode, shortestEpisode, medianEpisode: median(own.filter(v => v.type!=='live').map(v => v.dur)), medianLive: median(own.filter(v => v.type==='live').map(v => v.dur))},
    rhythm: {weekdays, longestGap: gap, longestStreak: streak},
    themeYears, companies,
    youtube,
    x: {posts: xposts.length, from: xd[0]?.slice(0, 10) || null, to: xd.at(-1)?.slice(0, 10) || null},
  };
}
