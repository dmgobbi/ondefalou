import puppeteer from 'puppeteer-core';
const B=process.env.BASE; const out=[];
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required','--mute-audio']});
for (const [vpn,vp] of [['desktop',{width:1440,height:960}],['mobile',{width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}]]) {
for (const q of ['?t=240','?t=4m','?t=4:00','?t=240s','#t=4m0s','?t=1h2m3s']) {
  const pg=await b.newPage(); await pg.setViewport(vp); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,150)));
  await pg.goto(B+'/v/6Lw9NNv0UL4/'+q,{waitUntil:'networkidle2',timeout:60000});
  await new Promise(r=>setTimeout(r,2500));
  const r=await pg.evaluate(()=>{ const f=document.querySelector('.player iframe'); const on=document.querySelector('.s.on'); return {src:f?f.src:'', on:on?on.dataset.t:null, url:location.pathname+location.search+location.hash}; });
  const m=r.src.match(/[?&]start=(\d+)/); const exp = q==='?t=1h2m3s'?3723:240;
  out.push((m && +m[1]===exp && r.on!=null && Math.abs(+r.on-exp)<8?'PASS ':'FAIL ')+vpn+' '+q+' → player start='+(m?m[1]:'none')+', highlighted segment '+r.on+', address bar '+r.url+(errs.length?' ERR '+errs.join('|'):''));
  if (q==='?t=240') await pg.screenshot({path:'screenshots-review/tlink-'+vpn+'.png'});
  await pg.close(); } }
await b.close(); console.log(out.join('\n'));
