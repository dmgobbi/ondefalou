// The line pool for Guias and Evolução: every AI lesson and AI quote of the archive, filtered once.
//
//   createPool({videos, vids}) -> {pool, item, ok}
//     pool         [{k:'kt'|'q', id, t, text, n (normalised text), ...}]: pt-BR, no profanity, quotes 30-320 characters, valid second
//     item(k, id, t, text, extra)  a line record with the video's date
//     ok(id, t)    t is a valid second inside the video
import { norm } from '../text.mjs';
import { isPt, W2_BAD, unq0 } from './rules.mjs';

/* ---------- Wave 2: Guias (playbooks) and Evolução das Ideias ----------
   Nothing on these pages is generated text except: guide titles, the one-line intro of each guide, step headings, topic names and year headings.
   Every line shown under a step or a year is verbatim data from disk, with its own video id (or X post id), date and second:
     "kt"  = an AI lesson, enrichment key_takeaways[].text, labelled "lição resumida por IA";
     "q"   = an AI-selected quote, enrichment quotes[].text, labelled "frase destacada por IA";
     "ch"  = an AI chapter title, enrichment chapters[].title (guides only: "para ouvir");
     "seg" = one ASR transcript segment, segments[].text, labelled "transcrição automática" (evolução only);
     "x"   = one of his own X posts, x/posts.jsonl content_text, with the post date and a link to x.com (evolução only).
   Every item carries data-k / data-v / data-t / data-d so test/trust.mjs can check it is verbatim at that second and that the date is the video's (or post's) date.
   Speaker attribution always comes from attr(): a name only where the voice at that second was identified. */
export function createPool({videos, vids}) {
  const w2Item = (k, id, t, text, extra={}) => ({k, id, t, text, date: videos[id].date, ...extra});
  const w2ok = (id, t) => typeof t==='number' && t>=0 && t<=videos[id].duration_seconds;
  /* all lessons and quotes of the archive, once */
  const w2Pool = []; for (const id of vids) { const en = videos[id].enrichment; if (!en) continue;
    for (const k of en.key_takeaways||[]) if (k.text && w2ok(id, k.start_seconds) && isPt(k.text) && !W2_BAD.test(k.text)) w2Pool.push({k:'kt', id, t:k.start_seconds, text:k.text, n:norm(k.text)});
    for (const q of en.quotes||[]) if (q.text && q.text.length>=30 && q.text.length<=320 && w2ok(id, q.start_seconds) && isPt(q.text) && !W2_BAD.test(q.text)) w2Pool.push({k:'q', id, t:q.start_seconds, text:unq0(q.text), n:norm(q.text)}); }
  return {pool: w2Pool, item: w2Item, ok: w2ok};
}
