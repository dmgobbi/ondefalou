// /pergunte/ retrieval with "Só o Alexandre" (in Ajustes): Gemini is mocked (no key, no network call to Google); checks that only Alexandre's passages are sent as excerpts.
import puppeteer from 'puppeteer-core';
const BASE=process.env.BASE||'http://127.0.0.1:8765';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const pg=await b.newPage(); await pg.setViewport({width:1000,height:900}); const bodies=[];
await pg.setRequestInterception(true);
pg.on('request',r=>{ const u=r.url(); if(u.includes('generativelanguage.googleapis.com')){ if(r.method()==='OPTIONS'){ r.respond({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, OPTIONS'}}); return; } const body=JSON.parse(r.postData()||'{}'); bodies.push(body); const isAnswer=!!body.systemInstruction&&!/search queries/.test(JSON.stringify(body.systemInstruction)); const text=isAnswer?'Resposta de teste [#1].':JSON.stringify({queries:['levantar investimento','primeira rodada']});
    r.respond({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify({candidates:[{content:{parts:[{text}]}}]})}); } else r.continue(); });
await pg.goto(BASE+'/pergunte/',{waitUntil:'domcontentloaded'}); await pg.evaluate(()=>localStorage.setItem('gc_gemini_key','AIzaFAKEFAKEFAKE')); await pg.reload({waitUntil:'networkidle2'});
await pg.click('#sets'); await pg.click('label.tog'); await pg.click('#sets'); await pg.type('#aq','O que o Alexandre acha de levantar investimento?'); await pg.click('#ask');
try{ await pg.waitForFunction(()=>document.querySelector('.turn .answer')||document.querySelector('.turn .tstat.err'),{timeout:200000}); }catch(e){}
console.log('calls',bodies.length, await pg.evaluate(()=>document.querySelector('.turn')?.textContent.slice(0,300)));
const ans=bodies.find(x=>x.systemInstruction&&/GigaCast/.test(JSON.stringify(x.systemInstruction))); const ex=ans?ans.contents[ans.contents.length-1].parts[0].text:''; const excerpts=ex.split('EXCERPTS:')[1]?.split('QUESTION:')[0]||'';
const labels=[...excerpts.matchAll(/\[([^\]#][^\]]*)\] /g)].map(m=>m[1]);
const n=(excerpts.match(/\[#\d+\]/g)||[]).length;
const bad=labels.filter(l=>l!=='Alexandre Dubugras');
console.log((n>0&&bad.length===0&&labels.length>0?'PASS':'FAIL')+' chat with the filter sends '+n+' excerpts; speaker labels inside: '+[...new Set(labels)].join(', ')+(bad.length?' (unexpected: '+bad.slice(0,3)+')':''));
console.log((/restricted to passages spoken by Alexandre/.test(JSON.stringify(ans?.systemInstruction))?'PASS':'FAIL')+' system prompt says excerpts are restricted to Alexandre');
await pg.evaluate(()=>document.querySelector('.turn .tq')&&document.querySelector('.turn .tq').scrollIntoView()); await pg.screenshot({path:'screenshots-review/ask-only-alexandre.png'});
await pg.evaluate(()=>localStorage.clear()); await b.close();
