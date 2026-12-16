// Fragments shared by several page families.
import { esc, norm } from '../text.mjs';
import { dShort, dMid, durTxt, hms } from '../format.mjs';

/* Theme headings: "Alexandre sobre X" only when every quote/lesson shown there is attributed to Alexandre by the speaker labels.
   Otherwise "O GigaCast sobre X", so the page never implies he said something a guest (or an unidentified voice) said. */
const themeHeading = (lab, allAlex) => (allAlex ? 'Alexandre sobre ' : 'O GigaCast sobre ') + '<span class="hl">' + esc(lab) + '</span>';
const themeHeadingText = (lab, allAlex) => (allAlex ? 'Alexandre sobre ' : 'O GigaCast sobre ') + lab;
/* data-s: the normalised text the page's own filter box searches */
const dS = (...xs) => ' data-s="'+esc(norm(xs.join(' ')))+'"';
/* data-k / data-v / data-t: the source of a verifiable line (test/trust.mjs checks it against the data on disk) */
const vsrc = (k, id, t) => ' data-k="'+k+'" data-v="'+id+'" data-t="'+Math.floor(t)+'"';

/* The episode archive list (home and topic pages): one row per inventory video, grouped by year, newest first.
   createArchive({guestNames, canon, tagLabel, kindTxt}) -> {archRow, archList} */
export function createArchive({guestNames, canon, tagLabel, kindTxt}) {
  const archRow = v => { const g = v.hasTranscript ? guestNames(v.id) : []; const tags = (v.tags||[]).map(canon); const href = v.hasTranscript ? '/v/'+v.id+'/' : v.url;
    return '<li data-k="'+v.type+'" data-s="'+esc(norm(v.title+' '+g.join(' ')+' '+tags.map(tagLabel).join(' ')+' '+tags.join(' ')))+'"><time datetime="'+v.date+'">'+dShort(v.date)+'</time><span class="at"><a href="'+href+'"'+(v.hasTranscript?'':' rel="noopener"')+'>'+esc(v.title)+'</a>'+(g.length?'<span class="ag"> com '+esc(g.slice(0,3).join(', '))+'</span>':'')+(v.hasTranscript?'':'<span class="ag"> (sem legenda, abre no YouTube)</span>')+'</span>'+kindTxt(v.type)+'<span class="dur">'+durTxt(v.dur)+'</span></li>'; };
  const archList = list => { const by = {}; for (const v of list) (by[v.date.slice(0,4)] ??= []).push(v); return Object.keys(by).sort().reverse().map(y=>'<section class="yr" data-y="'+y+'"><h3 class="year">'+y+'</h3><ol class="arch">'+by[y].sort((a,b)=>b.date.localeCompare(a.date)).map(archRow).join('')+'</ol></section>').join(''); };
  return {archRow, archList};
}

/* ---------- Tap-to-play cards (src/clips.js) ----------
   playMedia: a YouTube thumbnail that is also a plain link to the archive page at that second, so it works with no script.
   src/clips.js swaps it for the YouTube embed (start..end) on tap; until then nothing from YouTube loads but the thumbnail.
   Pages that use it load scripts:['clips.js']. */
const PLAY_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" focusable="false"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>';
const thumb = id => 'https://i.ytimg.com/vi/'+encodeURIComponent(id)+'/mqdefault.jpg';
const playMedia = ({id, start, end, label}) => { const s = Math.floor(start), e = end ? Math.ceil(end) : 0;
  return '<a class="pm" href="/v/'+id+'/?t='+s+'" data-yt="'+esc(id)+'" data-start="'+s+'"'+(e>s?' data-end="'+e+'"':'')+' aria-label="'+esc(label)+'">'+
    '<img src="'+thumb(id)+'" alt="" width="320" height="180" loading="lazy" decoding="async">'+
    '<span class="pm-play" aria-hidden="true">'+PLAY_SVG+'</span><span class="pm-time">'+hms(s)+(e>s?' · '+durShort(e-s):'')+'</span></a>'; };
const durShort = sec => sec < 60 ? Math.round(sec)+' s' : Math.round(sec/60)+' min';

/* AI clip candidates (data/clips.json): only ones whose times fit inside the video */
const CLIP_KIND = {funny:'Engraçado', hot_take:'Opinião forte', advice:'Conselho', story:'História', insight:'Ideia', controversial:'Polêmico', emotional:'Emoção', music:'Música', singing:'Música', music_or_singing:'Música', meme:'Meme', other:'Outros'};
const clipOk = (c, videos) => { const v = videos[c.video_id]; return !!v && c.title && typeof c.start_seconds==='number' && typeof c.end_seconds==='number' && c.start_seconds>=0 && c.end_seconds>c.start_seconds && c.end_seconds<=v.duration_seconds; };
/* one clip as a card: thumbnail that plays the clip in place, its AI title, and the episode it comes from */
const clipCard = (c, videos, {why=false, tag='article'}={}) => { const v = videos[c.video_id];
  return '<'+tag+' class="pc">'+playMedia({id:c.video_id, start:c.start_seconds, end:c.end_seconds, label:'Tocar o trecho “'+c.title+'”, '+hms(c.start_seconds)+' de '+v.title})+
    '<div class="pc-b"><p class="pc-k">'+esc(CLIP_KIND[c.kind]||'Trecho')+' · <time datetime="'+v.date+'">'+dMid(v.date)+'</time></p><h3 class="pc-t">'+esc(c.title)+'</h3>'+
    (why && c.why ? '<p class="pc-w">'+esc(c.why)+'</p>' : '')+
    '<p class="pc-e"><a href="/v/'+c.video_id+'/?t='+Math.floor(c.start_seconds)+'">'+esc(v.title)+'</a></p></div></'+tag+'>'; };


/* ---------- Guest avatar and social links (content/guests.json, lib/guest-profiles.mjs) ----------
   The avatar is the guest's own portrait when assets/guests/<slug>.jpg exists, else the thumbnail of their latest episode.
   Each social link is its own 44px target with the network's mark and an accessible name ("X de Fulano"). */
const SOC_SVG = {
  x: '<path d="M13.7 10.6 20.2 3h-1.6l-5.6 6.6L8.5 3H3.3l6.8 9.9L3.3 21h1.6l5.9-6.9 4.8 6.9h5.2l-7.1-10.4zm-2.1 2.5-.7-1-5.5-7.9h2.4l4.4 6.3.7 1 5.8 8.3h-2.4l-4.7-6.7z" fill="currentColor"/>',
  linkedin: '<path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.5h4V21H3zM9.5 9.5h3.8v1.6h.06c.53-1 1.83-2.06 3.77-2.06 4.03 0 4.77 2.65 4.77 6.1V21h-4v-5.2c0-1.24-.02-2.84-1.73-2.84-1.73 0-2 1.35-2 2.75V21h-4z" fill="currentColor"/>',
  youtube: '<path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3z" fill="currentColor"/>',
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17.2" cy="6.8" r="1.2" fill="currentColor"/>',
  website: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.1 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.1-3.6-8.5S9.6 5.8 12 3.5z" fill="none" stroke="currentColor" stroke-width="1.7"/>',
};
const socialLinks = (links, name) => links.length ? '<ul class="gsoc" aria-label="Perfis de '+esc(name)+'">'+links.map(l=>'<li><a href="'+esc(l.url)+'" rel="noopener" aria-label="'+esc(l.label+' de '+name)+'" title="'+esc(l.label)+'"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">'+SOC_SVG[l.type]+'</svg></a></li>').join('')+'</ul>' : '';
const avatarSrc = (portrait, lastId) => portrait || thumb(lastId);

export { socialLinks, avatarSrc, themeHeading, themeHeadingText, dS, vsrc, playMedia, thumb, clipOk, clipCard, CLIP_KIND };
