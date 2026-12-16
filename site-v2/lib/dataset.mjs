// Dataset: the open data downloads under data/ (CC BY 4.0), listed on /dados/.
// Big JSONL files are split so no file passes Cloudflare Pages' 25 MiB limit; speaker-labeled transcripts ship one file per video
// plus bundled parts of at most ~10 MB.
//
//   writeDataset({root, videos, vids, txOk, speakers}, out) -> {files, spkPerVideo, spkParts, SPK_DIR, missing, subs}
import fs from 'node:fs';

export function writeDataset({root: ROOT, videos, vids, txOk, speakers}, out) {
  const CAP = ROOT+'/youtube-captions', XD = ROOT+'/x'; const w = out.write, wj = out.json; const spkDisplay = speakers.display;
  /* dataset downloads (split big JSONL under ~18 MB each; Pages limit is 25 MiB per file) */
  const files = [];
  function splitCopy(src, base, filterFn) { const lines = fs.readFileSync(src,'utf8').split('\n').filter(Boolean).filter(filterFn||(()=>true)); let part=1, buf=[], size=0; const flush=()=>{ if(!buf.length) return; const name=base+'-'+String(part++).padStart(2,'0')+'.jsonl'; w('data/'+name, buf.join('\n')+'\n'); files.push([name, buf.length, size]); buf=[]; size=0; };
    for (const l of lines) { buf.push(l); size += Buffer.byteLength(l)+1; if (size > 18e6) flush(); } flush(); }
  splitCopy(CAP+'/segments.jsonl', 'segments-lives', l=>l.includes('"type":"live"'));
  splitCopy(CAP+'/segments.jsonl', 'segments-episodes', l=>l.includes('"type":"episode"'));
  splitCopy(CAP+'/chunks.jsonl', 'chunks');
  /* Speaker-labeled transcripts: one file per video (small, loaded on demand) plus bundled parts of at most ~10 MB for bulk download.
     The old single segments-speaker-labeled.jsonl passed Cloudflare Pages' 25 MiB per-file limit once 173 videos had speakers. */
  const SPK_DIR = 'data/segments-speaker-labeled'; const PART_MAX = 10e6;
  const spkPerVideo = [], spkParts = [];
  { let part=1, buf=[], size=0, count=0; const flush=()=>{ if(!buf.length) return; const name='segments-speaker-labeled-part-'+String(part++).padStart(2,'0')+'.jsonl'; w('data/'+name, buf.join('\n')+'\n'); spkParts.push([name, count, size]); buf=[]; size=0; count=0; };
    for (const id of vids) { if (!txOk.has(id)) continue; const rows = videos[id].segments.map(sg=>JSON.stringify({video_id:id, type:videos[id].type, source:videos[id].transcript_source, ...sg, speaker_label: sg.speaker ? spkDisplay(id, sg.speaker, sg.speaker_name).label : null}));
      const body = rows.join('\n')+'\n'; const bytes = Buffer.byteLength(body); w(SPK_DIR+'/'+id+'.jsonl', body); spkPerVideo.push({video_id:id, file:'/'+SPK_DIR+'/'+id+'.jsonl', records:rows.length, bytes, title:videos[id].title, date:videos[id].date, type:videos[id].type, source:videos[id].transcript_source});
      if (size && size+bytes > PART_MAX) flush(); buf.push(...rows); size += bytes; count += rows.length; }
    flush(); }
  wj(SPK_DIR+'/index.json', {description:'Transcrições com voz identificada, um arquivo JSONL por vídeo. As partes (segments-speaker-labeled-part-NN.jsonl) juntam vários vídeos, cada uma com até ~10 MB.', videos: spkPerVideo, parts: spkParts.map(([n,c,b])=>({file:'/data/'+n, records:c, bytes:b}))});
  for (const f of ['enrichment.jsonl','index.json']) out.copy(CAP+'/'+f, 'data/'+f);
  /* missing.json lists only videos that really have no transcript on the site (the capture file also lists ones transcribed later from audio) */
  const missing = JSON.parse(fs.readFileSync(CAP+'/missing.json')).filter(m => !txOk.has(m.video_id) && !videos[m.video_id]);
  wj('data/missing.json', missing);
  /* subtitle downloads (SRT/VTT) for every video on the site: small files (largest under 1 MB), far below Pages' 25 MiB per-file limit */
  const subs = {srt: new Set(), vtt: new Set()};
  for (const ext of ['srt','vtt']) for (const id of vids) { const src = ROOT+'/transcripts/'+ext+'/'+id+'.'+ext; if (fs.existsSync(src)) { out.copy(src, 'data/'+ext+'/'+id+'.'+ext); subs[ext].add(id); } }
  const LICENSE_NOTE = '\n\n## Licença\n\nAs transcrições e todos os arquivos de dados deste diretório são publicados sob Creative Commons Attribution 4.0 International (CC BY 4.0). Crédito sugerido: "Arquivo GigaCast, de Daniel Gobbi" com link para este site. O texto completo está em LICENSE.txt. O código que gera o site é MIT.\n\nO campo speaker_label (nos arquivos de voz identificada) é o rótulo neutro mostrado no site (Voz A, Convidado, Voz não identificada ou um nome); speaker_name é o valor bruto do ASR.\n';
  out.write('data/README.md', (fs.existsSync(CAP+'/README.md') ? fs.readFileSync(CAP+'/README.md','utf8') : '# Arquivo GigaCast, dados abertos\n') + LICENSE_NOTE);
  out.copy(ROOT+'/LICENSE-DATA.txt', 'data/LICENSE.txt');
  out.copy(XD+'/posts.jsonl', 'data/x/posts.jsonl');
  return {files, spkPerVideo, spkParts, SPK_DIR, missing, subs};
}
