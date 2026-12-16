// Shared selection rules for curated pages: keyword matching on normalised text, the pt-BR test, the quote filter and the profanity filter.
import { norm } from '../text.mjs';

/* kwRe("capta") matches at the start of a word in normalised text; a trailing "$" means whole word. */
const kwRe = k => new RegExp('(?:^|[^a-z0-9])'+norm(k.replace(/\$$/,'')).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+(k.endsWith('$')?'(?![a-z0-9])':''));
/* number of patterns that match */
const kwHits = (txt, res) => res.reduce((a,r)=>a+(r.test(txt)?1:0),0);
export const w2Hits = kwHits;
const EN = new Set('the of you get out and is to it if this that what we your are my just do not'.split(' '));
const isPt = t => { const w = norm(t).split(/[^a-z]+/).filter(Boolean); return w.length && w.filter(x=>EN.has(x)).length/w.length < 0.12; };
const okQuote = q => q && q.text && q.text.length>=40 && q.text.length<=230 && isPt(q.text) && !/\bfuck|caralho|porra\b/i.test(q.text);
const W2_BAD = /\[\s*__\s*\]|caralho|porra|\bfod[aeio]|\bfud[eê]|\bputa\b|merda|buceta|cacete|\bpica\b|\bfuck/i;
/* catch-all chapters of lives (chat Q&A, breaks, sign-off) lose 3 points: they rarely stay on one subject */
const GENERIC_CH = /perguntas do chat|duvidas do chat|encerramento|intervalo|despedida/;
function unq0(s){ return s.replace(/^["“]|["”]$/g,''); }
export { kwRe, kwHits, isPt, okQuote, W2_BAD, GENERIC_CH, unq0 };
