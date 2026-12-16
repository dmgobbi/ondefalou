// Text primitives shared by every stage of the build: HTML escaping, accent folding, JSONL reading,
// and the search analyzer (stop words + stemmer) that the keyword index shares with the browser.
import fs from 'node:fs'; import path from 'node:path';

export const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const readJSONL = f => fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l));

/* The keyword index (built here) and the query parser (src/app.js, in the browser) must cut text into the same terms.
   src/app.js owns the stop-word list and the stemmer; this reads them out of that exact file, so there is one definition and they can never drift.
   Returns {STOP, stem, words}: words(s) = stemmed, stop-word-free terms of s (2+ characters). */
export function loadAnalyzer(srcDir) {
  const app = fs.readFileSync(path.join(srcDir,'app.js'),'utf8');
  const STOP = new Set(app.match(/new Set\('([^']+)'/)[1].split(' '));
  const stem = new Function('return '+app.match(/\/\*stem\*\/([\s\S]*?)\/\*\/stem\*\//)[1])();
  const words = s => norm(s||'').split(/[^a-z0-9]+/).filter(t=>t.length>1 && !STOP.has(t)).map(stem);
  return {STOP, stem, words};
}
