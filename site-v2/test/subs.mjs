// Polish checks: SRT/VTT downloads on the episode page, missing.json only lists videos with no transcript, one hours figure. BASE=http://127.0.0.1:8765 node test/subs.mjs
const BASE=process.env.BASE||'http://127.0.0.1:8765'; let fails=0; const ok=(n,c,d='')=>{ if(!c) fails++; console.log((c?'PASS ':'FAIL ')+n+(d?' — '+d:'')); };
const get=async u=>{ const r=await fetch(BASE+u); return {s:r.status, t:await r.text(), h:r.headers}; };
const ID='-n-rnLwR6Sw';
const ep=await get('/v/'+ID+'/');
ok('episode page links .SRT and .VTT downloads', ep.s===200 && ep.t.includes('href="/data/srt/'+ID+'.srt" download') && ep.t.includes('href="/data/vtt/'+ID+'.vtt" download'));
const srt=await get('/data/srt/'+ID+'.srt'), vtt=await get('/data/vtt/'+ID+'.vtt');
ok('SRT file is served and looks like SRT', srt.s===200 && /^1\s*\n\d\d:\d\d:\d\d,\d{3} --> /.test(srt.t.replace(/^\uFEFF/,'')));
ok('VTT file is served and starts with WEBVTT', vtt.s===200 && /^\uFEFF?WEBVTT/.test(vtt.t));
const miss=JSON.parse((await get('/data/missing.json')).t);
ok('missing.json no longer lists transcribed videos', !miss.some(m=>['pEYmPVzwsgg','-n-rnLwR6Sw','2mzegvOw-QU'].includes(m.video_id)), miss.map(m=>m.video_id).join(','));
const cat=JSON.parse((await get('/data/catalog.json')).t); const noTx=cat.videos.filter(v=>!v.hasTranscript).map(v=>v.id).sort();
ok('missing.json equals the catalog videos without a transcript', JSON.stringify(miss.map(m=>m.video_id).sort())===JSON.stringify(noTx), noTx.join(','));
const silent=await get('/v/pEYmPVzwsgg/'); ok('/v/pEYmPVzwsgg/ explains the silent first 63 minutes', /primeiros 63 minutos/.test(silent.t));
const llms=(await get('/llms.txt')).t, st=JSON.parse((await get('/data/estatisticas.json')).t); const h=Math.round(st.totals.videoHours);
ok('/llms.txt hours match /estatisticas/ ('+h+')', llms.includes('cerca de '+h+' horas'), (llms.match(/cerca de \d+ horas/)||[])[0]);
process.exit(fails?1:0);
