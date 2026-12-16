// Arquivo GigaCast v2 static site builder. Usage: nice node build.mjs  (reads ../youtube-captions, ../transcripts, ../engine, ../x, ../inventory; writes ./public)
// This file only orchestrates: each stage is a module under lib/ (map in docs/adr/0001-build-orchestrator-and-module-map.md, terms in GLOSSARY.md).
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const ROOT = path.resolve(import.meta.dirname, '..');
const ENG = ROOT+'/engine';
const OUT = path.resolve(import.meta.dirname, 'public'), SRC = path.resolve(import.meta.dirname, 'src');

/* Everything above the "chunks, blocks, keyword shards" marker is also run by emb-hash/dump_chunks.mjs, which copies this text, rewrites
   ROOT, SRC and the tx_chunks writer, and runs it from emb-hash/ to export the exact chunk list the site ships (docs/adr/0002).
   So this part loads lib/ through SRC (not a relative import), writes nothing but engine/tx_chunks, and must end with `chunks` and `txOk`. */
const { loadCorpus, chunkTranscript } = await import(pathToFileURL(path.join(SRC, '..', 'lib', 'corpus.mjs')).href);
const corpus = loadCorpus(ROOT);
const { invRows, videos, vids, txOk, capChunks } = corpus;
const chunkTx = id => chunkTranscript(id, videos[id].segments);
fs.mkdirSync(ENG+'/tx_chunks', {recursive:true});
const chunks = []; for (const id of vids) { let list = capChunks[id]||[];
  if (txOk.has(id)) { list = chunkTx(id); const f = ENG+'/tx_chunks/'+id+'.jsonl', body = list.map(c=>JSON.stringify(c)).join('\n')+'\n'; if (!fs.existsSync(f) || fs.readFileSync(f,'utf8')!==body) { fs.writeFileSync(f+'.tmp', body); fs.renameSync(f+'.tmp', f); } }
  for (const c of list) chunks.push({...c, id: chunks.length, video_id: id}); }

/* chunks, blocks, keyword shards */
/* Static imports are hoisted, so placing them here changes nothing at run time; it keeps them out of the part dump_chunks.mjs copies. */
import { createOutput } from './lib/output.mjs';
import { loadAnalyzer } from './lib/text.mjs';
import { loadXPosts } from './lib/corpus.mjs';
import { loadXArchive, writeXArchive } from './lib/xarchive.mjs';
import { createSpeakers, checkSpeakerLabels } from './lib/speakers.mjs';
import { writeSearchIndex } from './lib/search-index.mjs';
import { writeCatalog } from './lib/catalog.mjs';
import { writeDataset } from './lib/dataset.mjs';
import { createTaxonomy } from './lib/taxonomy.mjs';
import { createShell } from './lib/shell.mjs';
import { selectTrilhas } from './lib/curation/trilhas.mjs';
import { selectHome } from './lib/curation/home.mjs';
import { createPool } from './lib/curation/pool.mjs';
import { selectGuias } from './lib/curation/guias.mjs';
import { selectEvolucao } from './lib/curation/evolucao.mjs';
import { selectLore, selectLoreStory } from './lib/curation/lore.mjs';
import { selectHomeClips } from './lib/curation/clips.mjs';
import { writeOgCards } from './lib/og-cards.mjs';
import { createArchive } from './lib/pages/common.mjs';
import { renderHome } from './lib/pages/home.mjs';
import { renderTemas } from './lib/pages/temas.mjs';
import { renderConvidados } from './lib/pages/convidados.mjs';
import { renderTrilhas } from './lib/pages/trilhas.mjs';
import { renderGuiasEvolucao } from './lib/pages/guias-evolucao.mjs';
import { renderEpisodes } from './lib/pages/episodes.mjs';
import { renderTools } from './lib/pages/tools.mjs';
import { renderAbout } from './lib/pages/about.mjs';
import { renderEstatisticas } from './lib/pages/estatisticas.mjs';
import { renderX } from './lib/pages/x.mjs';
import { writeStaticFiles, checkFileLimits } from './lib/hosting.mjs';
import { loadGuestProfiles } from './lib/guest-profiles.mjs';
import { writeSeo } from './lib/seo.mjs';
import { writeWords } from './lib/words.mjs';

const out = createOutput(OUT);
const speakers = createSpeakers(videos, vids);

/* data: search index, catalog, X posts, dataset downloads (in this order: speaker letters are assigned on first use) */
const search = writeSearchIndex({root: ROOT, chunks, videos, vids, txOk, speakers, analyzer: loadAnalyzer(SRC)}, out);
const catalog = writeCatalog({invRows, videos, vids, txOk, alex: search.alex, N: search.N, vmeta: search.vmeta}, out);
const xposts = loadXPosts(ROOT).timeline;
out.json('data/x/posts.json', xposts);
const xarch = loadXArchive(ROOT); writeXArchive(xarch, out);
const dataset = writeDataset({root: ROOT, videos, vids, txOk, speakers}, out);
const words = writeWords({root: ROOT, vids, txOk}, out); /* data/words/<id>.json, the word timings /v/<id>/ loads on demand */

/* selection: taxonomy, then the curated pages' content */
const tax = createTaxonomy({videos, vids});
const shell = createShell(SRC);
const guestProfiles = loadGuestProfiles({siteDir: import.meta.dirname, guestMap: tax.guestMap});
const trilhas = selectTrilhas({videos, vids, speakers, tax}, {debug: process.argv.includes('--trilha-debug')});
const home = selectHome({videos, vids, tax, corpus});
const pool = createPool({videos, vids});
const guias = selectGuias({videos, vids, speakers, tax, corpus, pool});
const {evolucao, alexYearVids, txYearVids} = selectEvolucao({root: ROOT, videos, vids, speakers, corpus, pool, alexVidSet: search.alexVidSet});
const bip = selectLore({videos});
for (const key of ['piramide', 'capivarafy']) console.log('lore: '+key+' '+selectLoreStory(key, {videos}).length+' verified moments');
const homeClips = selectHomeClips({clips: catalog.clips, videos});

/* pages: every page module reads the same site context (names match GLOSSARY.md) */
const site = {
  videos, vids, txOk, chaptersOf: corpus.chaptersOf, chapterAt: corpus.chapterAt, xposts, xarch,
  spkDisplay: speakers.display, spkOfSeg: speakers.ofSeg, speakerAt: speakers.at, attr: speakers.attr, isAlexAt: speakers.isAlexAt,
  N: search.N, vmeta: search.vmeta, ALEXSTAT: search.alex, GUESTSTAT: search.guest, chunksPerVideo: search.chunksPerVideo,
  cat: catalog.cat, catById: catalog.catById, stats: catalog.stats, topics: catalog.topics, clips: catalog.clips,
  files: dataset.files, spkPerVideo: dataset.spkPerVideo, spkParts: dataset.spkParts, SPK_DIR: dataset.SPK_DIR, missing: dataset.missing, subs: dataset.subs, hasWords: id => words.has.has(id),
  ...tax, ...shell, ...createArchive({...tax, ...shell}),
  trilhas, lead: home.lead, themes: home.themes, guias, evolucao, alexYearVids, txYearVids, w2Item: pool.item, bip, homeClips, guestProfile: guestProfiles.profileOf,
};
renderHome(site, out);
renderTemas(site, out);
renderConvidados(site, out);
renderTrilhas(site, out);
renderGuiasEvolucao(site, out);
renderEpisodes(site, out);
renderTools(site, out);
renderAbout(site, out);
renderEstatisticas(site, out, {root: ROOT, STOP: loadAnalyzer(SRC).STOP});
renderX(site, out);
writeOgCards({stats: catalog.stats, trilhas, guests: tax.guests, videos, topics: tax.tagsSorted.length, chunks: search.N}, out);
writeStaticFiles({srcDir: SRC, siteDir: import.meta.dirname, TAG_ALIAS: tax.TAG_ALIAS, SITE: shell.SITE}, out);
writeSeo(site, out);
/* 404.html: Cloudflare Pages serves it, with HTTP 404, for any path that matches no file (without it, Pages answers unknown paths with the home page and 200).
   noindex, and no canonical/og:url (the shell would point them at /). */
{ const body = '<div class="wrap"><header class="hero"><p class="kick">Erro 404</p><h1>Página não encontrada</h1>'+
    '<p class="hero-s">O endereço que você abriu não existe ou mudou de lugar. Você pode buscar uma frase nas transcrições, fazer uma pergunta ao arquivo ou ver os posts do Alexandre no X.</p></header>'+
    '<p class="nf-links"><a class="btn" href="/">Busca</a> <a class="btn" href="/pergunte/">Pergunte</a> <a class="btn" href="/x/">Posts no X</a></p></div>';
  let html = site.page2('Página não encontrada', body, {robots: 'noindex, follow', desc: 'Página não encontrada no ondefalou.'});
  html = html.replace(/<link rel="canonical" href="[^"]*">/, '').replace(/<meta property="og:url" content="[^"]*">/, '');
  out.write('404.html', html); }
for (const [k, buf] of guestProfiles.portraits) out.write('assets/guests/'+k+'.jpg', buf);

/* build guards: raw speaker labels, then file sizes */
{ const {pages, labels, bad} = checkSpeakerLabels(OUT);
  if (bad.length) { const u = [...new Set(bad)]; console.error('BUILD FAILED: raw speaker labels leaked ('+u.length+'):\n  '+u.slice(0,30).join('\n  ')); process.exit(1); }
  console.log('label check: '+pages+' pages and '+labels.toLocaleString('en')+' segment labels, no raw speaker labels'); }
const {nFiles, biggest, tooBig} = checkFileLimits(OUT);
if (tooBig.length) { console.error('BUILD FAILED: files over 24 MiB (Cloudflare Pages limit is 25 MiB):\n  '+tooBig.join('\n  ')); process.exit(1); }
console.log(JSON.stringify({...catalog.stats, themes: home.themeTags, guests: tax.guests.length, topicPages: tax.tagsSorted.length, files: nFiles, largestFile: biggest[1]+' '+(biggest[0]/1048576).toFixed(1)+' MiB', speakerLabeledFiles: dataset.spkPerVideo.length, speakerLabeledParts: dataset.spkParts.length, wordFiles: words.files, wordTimings: words.words, wordBytes: (words.bytes/1048576).toFixed(1)+' MiB', largestWordFile: words.largest[1]+' '+(words.largest[0]/1024).toFixed(0)+' KiB'}));
