// Hosting files and the Cloudflare Pages guards.
//   writeStaticFiles({srcDir, siteDir, TAG_ALIAS, SITE}, out)  front-end assets, social images (src/og-*.png and the designed cards in og/), fonts, robots.txt (crawl everything, sitemap on SITE),
//     _headers (security headers, caching, markdown and llms.txt types) and _redirects (old URLs and merged tag aliases)
//   checkFileLimits(dir) -> {nFiles, biggest: [bytes, relPath], tooBig: [line]}   Pages rejects any file over 25 MiB; the build fails at 24 MiB.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { SECURITY_HEADERS, THEME_INIT, THEME_INIT_SHA256 } from '../backend/security.mjs';

export function writeStaticFiles({srcDir, siteDir, TAG_ALIAS, SITE}, out) {
  const SRC = srcDir, w = out.write;
  for (const f of fs.readdirSync(SRC)) { if (/\.png$/.test(f)) w('og/'+f.replace(/^og-/,''), fs.readFileSync(path.join(SRC,f))); else w('assets/'+f, fs.readFileSync(path.join(SRC,f))); }
  /* designed share cards drawn by make_og.py (og/home.png, og/trilhas/<slug>.png, og/convidados/<slug>.jpg) */
  const OGD = path.join(siteDir, 'og'); const copyTree = (d, rel) => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, {withFileTypes:true})) { if (e.isDirectory()) copyTree(path.join(d, e.name), rel+e.name+'/'); else if (/\.(png|jpe?g)$/.test(e.name)) w('og/'+rel+e.name, fs.readFileSync(path.join(d, e.name))); } };
  copyTree(OGD, '');
  const FONTS = [['@fontsource-variable/plus-jakarta-sans','plus-jakarta-sans-latin-wght-normal.woff2'],['@fontsource-variable/instrument-sans','instrument-sans-latin-wght-normal.woff2'],['@fontsource-variable/newsreader','newsreader-latin-opsz-normal.woff2'],['@fontsource-variable/newsreader','newsreader-latin-opsz-italic.woff2'],['@fontsource/instrument-serif','instrument-serif-latin-400-normal.woff2'],['@fontsource/instrument-serif','instrument-serif-latin-400-italic.woff2'],['@fontsource/ibm-plex-sans','ibm-plex-sans-latin-400-normal.woff2'],['@fontsource/ibm-plex-sans','ibm-plex-sans-latin-500-normal.woff2'],['@fontsource/ibm-plex-sans','ibm-plex-sans-latin-600-normal.woff2'],['@fontsource/ibm-plex-mono','ibm-plex-mono-latin-400-normal.woff2'],['@fontsource/ibm-plex-mono','ibm-plex-mono-latin-500-normal.woff2']];
  for (const [pkg,f] of FONTS) w('fonts/'+f, fs.readFileSync(path.resolve(siteDir,'node_modules',pkg,'files',f)));
  w('fonts/LICENSE-OFL.txt', 'Plus Jakarta Sans, Instrument Sans, Newsreader, Instrument Serif, IBM Plex Sans and IBM Plex Mono are licensed under the SIL Open Font License, Version 1.1 (https://openfontlicense.org). Files from the @fontsource packages.\n');
  w('robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: '+SITE+'/sitemap.xml\n');
  if (crypto.createHash('sha256').update(THEME_INIT).digest('base64') !== THEME_INIT_SHA256) throw new Error('THEME_INIT changed: update THEME_INIT_SHA256 in backend/security.mjs (the CSP allows the inline script by hash)');
  w('_headers', '/*\n'+SECURITY_HEADERS.map(([k,v])=>'  '+k+': '+v+'\n').join('')+'/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/v/:id/index.md\n  Content-Type: text/markdown; charset=utf-8\n/llms.txt\n  Content-Type: text/plain; charset=utf-8\n');
  w('_redirects', '/data/segments-speaker-labeled.jsonl /dados/ 301\n/search/* /busca/ 301\n/topics/:t/ /temas/:t/ 301\n/topics/ /temas/ 301\n/ask/ /pergunte/ 301\n/clips/ /cortes/ 301\n/data/ /dados/ 301\n'+Object.entries(TAG_ALIAS).map(([a,t])=>'/temas/'+a+'/ /temas/'+t+'/ 301\n').join(''));
}

/* Build-time guard: Cloudflare Pages rejects any file over 25 MiB. Fail the build before uploading if any output file is over 24 MiB. */
export function checkFileLimits(OUT) {
  const LIMIT = 24*1024*1024; const tooBig = []; let nFiles = 0, biggest = [0,''];
  const walk = d => { for (const e of fs.readdirSync(d, {withFileTypes:true})) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else { nFiles++; const z = fs.statSync(f).size; if (z > biggest[0]) biggest = [z, path.relative(OUT, f)]; if (z > LIMIT) tooBig.push(path.relative(OUT, f)+' ('+(z/1048576).toFixed(1)+' MiB)'); } } };
  walk(OUT);
  return {nFiles, biggest, tooBig};
}
