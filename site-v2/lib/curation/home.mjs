// Home selection: the lead quote (most recent video with a usable AI quote) and the theme strip (top tags, one fresh quote each).
//
//   selectHome({videos, vids, tax, corpus}) -> {lead, themeTags, themes}   lead = {id, q} | null; themes = [{t, n, best: {id, q} | null}]
// A quote is shown at most once on the home page.
import { norm } from '../text.mjs';
import { okQuote } from './rules.mjs';

export const THEME_SKIP = new Set(['gigacast','podcast','negocios','tecnologia']);

export function selectHome({videos, vids, tax, corpus}) {
  const {tagsSorted, tagV, kwFor} = tax, chapterAt = corpus.chapterAt;
  const recent =vids.filter(id=>videos[id].enrichment).sort((a,b)=>videos[b].date.localeCompare(videos[a].date));
  let lead = null; for (const id of recent) { const q = (videos[id].enrichment.quotes||[]).find(okQuote); if (q) { lead = {id, q}; break; } }
  const usedQ = new Set(lead?[lead.q.text]:[]);
  const themeTags = tagsSorted.filter(([t,ids])=>!THEME_SKIP.has(t) && ids.length>=5).slice(0,12).map(([t])=>t);
  function bestQuote(t){ const kw = kwFor(t); let best=null, bs=-1;
    for (const id of tagV[t]) { const en = videos[id].enrichment; for (const q of en.quotes||[]) { if (!okQuote(q) || usedQ.has(q.text)) continue; const ch = chapterAt(id, q.start_seconds); const hay = ' '+norm(q.text+' '+(ch?ch.title+' '+ch.sum:''))+' ';
        const s = kw.reduce((a,k)=>a+(hay.includes(k)?2:0),0) + (videos[id].date>'2025'?0.5:0) + (q.text.length<160?0.5:0); if (s>bs) { bs=s; best={id,q}; } } }
    if (best) usedQ.add(best.q.text); return best; }
  const themes = themeTags.map(t=>({t, n:tagV[t].length, best:bestQuote(t)}));
  return {lead, themeTags, themes};
}
