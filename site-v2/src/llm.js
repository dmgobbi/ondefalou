/* /pergunte/ language models, bring your own key. Every call goes from this browser straight to the provider's API with the
   visitor's own key. Keys live only in localStorage on this device: they are never sent to the GigaCast server and never put in a
   shared answer. One small adapter per provider: request(settings, {system, messages, json, stream, thinking}) -> {url, headers, body},
   parse(json) -> text, and delta(event) -> the text one streamed event adds. Messages are neutral: [{role:'user'|'assistant', text}].
   L.generate(s, req, {onDelta}) streams the reply as it is written (Gemini streamGenerateContent?alt=sse, OpenAI-style stream:true,
   Anthropic content_block_delta); an endpoint that answers plain JSON still works. req.fast asks Gemini for as little thinking as the
   model allows (see L.thinkLadder).
   Providers: Google Gemini (default, free key for personal use), OpenAI, Anthropic (Claude), xAI (Grok), OpenRouter, and any
   OpenAI-compatible endpoint (https, or http on localhost). The free mode (L.freeAnswer, no key) is the one call that goes to this
   site instead: /api/ask, Cloudflare Workers AI. */
(function(G){
const L={};
const store={ get(k){ try{ return localStorage.getItem(k)||''; }catch(e){ return ''; } }, set(k,v){ try{ v?localStorage.setItem(k,String(v).trim()):localStorage.removeItem(k); }catch(e){} } };
const GEMINI_MODELS=['gemini-3.5-flash','gemini-3.8-flash','gemini-3.7-flash','gemini-3.6-flash','gemini-3.1-flash-lite','gemini-3.5-flash-lite'];
L.PROVIDERS={
  gemini:{label:'Google Gemini', short:'Gemini', keyName:'gc_gemini_key', models:GEMINI_MODELS, keyUrl:'https://aistudio.google.com/apikey', keyHint:'Grátis para uso pessoal no Google AI Studio.', placeholder:'AIza…'},
  openai:{label:'OpenAI', short:'OpenAI', models:['gpt-6.1-terra','gpt-6-luna','gpt-6.2-sol'], base:'https://api.openai.com/v1', keyUrl:'https://platform.openai.com/api-keys', keyHint:'Cobrado pela OpenAI na sua conta.', placeholder:'sk-…'},
  anthropic:{label:'Anthropic (Claude)', short:'Claude', models:['claude-haiku-5-5','claude-sonnet-5-5','claude-opus-5-5'], keyUrl:'https://console.anthropic.com/settings/keys', keyHint:'Cobrado pela Anthropic na sua conta.', placeholder:'sk-ant-…'},
  xai:{label:'xAI (Grok)', short:'Grok', models:['grok-4.3','grok-4.7'], base:'https://api.x.ai/v1', keyUrl:'https://console.x.ai', keyHint:'Cobrado pela xAI na sua conta.', placeholder:'xai-…'},
  openrouter:{label:'OpenRouter', short:'OpenRouter', models:['openrouter/auto','x-ai/grok-4.3','google/gemini-2.5-flash'], base:'https://openrouter.ai/api/v1', keyUrl:'https://openrouter.ai/keys', keyHint:'Um modelo de vários provedores, cobrado pela OpenRouter.', placeholder:'sk-or-…'},
  custom:{label:'Outro (compatível com OpenAI)', short:'Outro', models:[], keyHint:'Qualquer servidor com /chat/completions, como LM Studio ou Ollama.', placeholder:'opcional', keyOptional:true}
};
L.ORDER=['gemini','openai','anthropic','xai','openrouter','custom'];
const keyName=p=>(L.PROVIDERS[p]||{}).keyName||('gc_key_'+p);
L.provider=()=>{ const p=store.get('gc_llm_provider'); return L.PROVIDERS[p]?p:'gemini'; };
L.setProvider=p=>store.set('gc_llm_provider', L.PROVIDERS[p]&&p!=='gemini'?p:'');
L.getKey=p=>store.get(keyName(p||L.provider()));
L.setKey=(p,k)=>store.set(keyName(p), k);
/* friendly names for the curated models in Ajustes (any other ID still works through "Outro modelo…") */
L.MODEL_NAMES={'gemini-3.5-flash':'Gemini 3.5 Flash','gemini-3.8-flash':'Gemini 3.8 Flash','gemini-3.7-flash':'Gemini 3.7 Flash','gemini-3.6-flash':'Gemini 3.6 Flash','gemini-3.1-flash-lite':'Gemini 3.1 Flash-Lite','gemini-3.5-flash-lite':'Gemini 3.5 Flash-Lite',
  'gpt-6.1-terra':'GPT-6.1 Terra','gpt-6-luna':'GPT-6 Luna (mais barato)','gpt-6.2-sol':'GPT-6.2 Sol (mais capaz)',
  'claude-haiku-5-5':'Claude Haiku 5.5 (rápido)','claude-sonnet-5-5':'Claude Sonnet 5.5','claude-opus-5-5':'Claude Opus 5.5 (mais capaz)',
  'grok-4.3':'Grok 4.3','grok-4.7':'Grok 4.7 (mais capaz)','openrouter/auto':'Automático (OpenRouter escolhe)','x-ai/grok-4.3':'Grok 4.3 via OpenRouter','google/gemini-2.5-flash':'Gemini 2.5 Flash via OpenRouter'};
L.modelName=m=>L.MODEL_NAMES[m]||m;
L.getModel=p=>{ p=p||L.provider(); return store.get('gc_model_'+p) || (p==='gemini'&&store.get('gc_model')) || L.PROVIDERS[p].models[0] || ''; };
L.setModel=(p,m)=>store.set('gc_model_'+p, m);
L.getBase=()=>store.get('gc_llm_base');
L.setBase=b=>store.set('gc_llm_base', b);
/* a custom endpoint must be https (or http on this machine) and never this site: the key would reach our server */
L.checkBase=function(b, here){
  let u; try{ u=new URL(String(b||'').trim()); }catch(e){ return 'Endereço inválido.'; }
  const local=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname);
  if(u.protocol!=='https:' && !(u.protocol==='http:' && local)) return 'Use https:// (ou http:// só em localhost).';
  if(u.username||u.password) return 'Tire usuário e senha do endereço.';
  if(here && u.origin===here) return 'Esse é o próprio site. Use o endereço do seu provedor.';
  return '';
};
/* ready: a key (or, for a custom endpoint, a valid address) is saved for the active provider */
L.ready=function(p){ p=p||L.provider(); if(p==='custom') return !L.checkBase(L.getBase(), (typeof location!=='undefined'&&location.origin)||''); return !!L.getKey(p); };

const openaiLike={
  request(s,{system,messages,stream}){
    const base=String(s.base||'').replace(/\/+$/,'');
    const headers={'Content-Type':'application/json'}; if(s.key) headers.Authorization='Bearer '+s.key;
    if(s.provider==='openrouter'){ headers['X-Title']='Arquivo GigaCast'; }
    const body={model:s.model, messages:[{role:'system',content:system}, ...messages.map(m=>({role:m.role,content:m.text}))]}; if(stream) body.stream=true;
    return {url:base+'/chat/completions', headers, body};
  },
  delta(j){ if(j&&j.error) throw new Error(String(j.error.message||j.error).slice(0,200)); const c=j&&j.choices&&j.choices[0]; if(!c) return ''; const d=c.delta||c.message||{}; const t=d.content; return typeof t==='string'?t:Array.isArray(t)?t.map(x=>x&&x.text||'').join(''):''; },
  parse(j){ const c=j&&j.choices&&j.choices[0]; const t=c&&c.message&&c.message.content; if(typeof t==='string') return t; if(Array.isArray(t)) return t.map(x=>x&&x.text||'').join(''); throw new Error('Resposta vazia do modelo.'); }
};
L.ADAPTERS={
  gemini:{
    request(s,{system,messages,json,stream,thinking}){
      /* temperature only for 1.x/2.x: Gemini 3.6+ ignores it and later generations refuse it */
      const gc=Object.assign(/^gemini-[12]\./.test(s.model)?{temperature:0.3}:{}, json?{responseMimeType:'application/json'}:{}, thinking?{thinkingConfig:thinking}:{});
      return {url:'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(s.model)+(stream?':streamGenerateContent?alt=sse':':generateContent'), headers:{'Content-Type':'application/json','x-goog-api-key':s.key},
        body:{systemInstruction:{parts:[{text:system}]}, contents:messages.map(m=>({role:m.role==='assistant'?'model':'user', parts:[{text:m.text}]})), generationConfig:gc}};
    },
    delta(j){ if(j&&j.error) throw Object.assign(new Error('Gemini: '+String(j.error.message||'erro').slice(0,200)),{status:j.error.code||0}); const c=j&&j.candidates&&j.candidates[0];
      if(!c){ if(j&&j.promptFeedback&&j.promptFeedback.blockReason) throw new Error('O Gemini recusou a pergunta ('+j.promptFeedback.blockReason+').'); return ''; }
      return (c.content&&c.content.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join(''); },
    parse(j){ const c=j&&j.candidates&&j.candidates[0]; if(!c||!c.content||!c.content.parts){ if(j&&j.promptFeedback&&j.promptFeedback.blockReason) throw new Error('O Gemini recusou a pergunta ('+j.promptFeedback.blockReason+').'); throw new Error('Resposta vazia do Gemini.'); } return c.content.parts.filter(p=>!p.thought).map(p=>p.text||'').join(''); }
  },
  anthropic:{
    request(s,{system,messages,stream}){
      const headers={'Content-Type':'application/json','x-api-key':s.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'};
      const body={model:s.model, max_tokens:4096, system, messages:messages.map(m=>({role:m.role, content:m.text})), output_config:{effort:'low'}}; if(stream) body.stream=true;
      if(/^claude-(sonnet-5-5|opus-5|fable-5)/.test(s.model)){ headers['anthropic-beta']='server-side-fallback-2026-07-01'; body.fallbacks='default'; }
      return {url:'https://api.anthropic.com/v1/messages', headers, body};
    },
    parse(j){ if(j&&j.stop_reason==='refusal') throw new Error('O Claude recusou responder a essa pergunta.'); const t=(j&&j.content||[]).filter(b=>b&&b.type==='text').map(b=>b.text).join(''); if(!t) throw new Error('Resposta vazia do Claude.'); return t; },
    delta(j){ if(!j) return ''; if(j.type==='error') throw Object.assign(new Error('Claude: '+String(j.error&&j.error.message||'erro').slice(0,200)),{status:529});
      if(j.type==='message_delta'&&j.delta&&j.delta.stop_reason==='refusal') throw new Error('O Claude recusou responder a essa pergunta.');
      return j.type==='content_block_delta'&&j.delta&&j.delta.type==='text_delta'?String(j.delta.text||''):''; }
  },
  openai:openaiLike, xai:openaiLike, openrouter:openaiLike, custom:openaiLike
};
/* settings for a call: the active provider unless told otherwise */
L.settings=function(p, model){ p=p||L.provider(); const P=L.PROVIDERS[p]; return {provider:p, key:L.getKey(p), model:model||L.getModel(p), base:p==='custom'?L.getBase():P.base}; };
L.build=function(s, req){ return L.ADAPTERS[s.provider].request(s, req); };
L.parse=function(p, j){ return L.ADAPTERS[p].parse(j); };
/* first {...} in a reply, for the search-query step on providers without a JSON mode */
L.looseJSON=function(t){ try{ return JSON.parse(t); }catch(e){} const a=String(t).indexOf('{'), b=String(t).lastIndexOf('}'); if(a>=0&&b>a){ try{ return JSON.parse(String(t).slice(a,b+1)); }catch(e){} } return null; };
function errText(t){ try{ const j=JSON.parse(t); const e=j.error; return (e&&(e.message||e.type))||j.message||t; }catch(e){ return t; } }
/* ---------- Gemini thinking: the fast steps ask for as little thinking as each model allows ----------
   Gemini 2.5 Flash turns thinking off with thinkingBudget 0; Gemini 3 and later deprecate the budget (a 400 on Gemini 4) and take a
   thinkingLevel instead: 'minimal' on the Flash and Flash-Lite models that have it, 'low' on 3.8 Flash and Gemini 4. A model that
   answers 400 to a setting gets the next one down the ladder and finally no thinkingConfig at all; what worked is remembered here. */
L.thinkLadder=function(model){ const m=String(model||'');
  if(!/^gemini-/.test(m) || /pro/.test(m)) return [null];
  if(/^gemini-(1|2)\./.test(m)) return /flash/.test(m)?[{thinkingBudget:0}, null]:[null];
  if(/^gemini-(3\.8|[4-9])/.test(m)) return [{thinkingLevel:'low'}, null];
  return [{thinkingLevel:'minimal'}, {thinkingLevel:'low'}, null];
};
const THINK_KEY='gc_think_ok'; let thinkOk=null;
const thinkMap=()=>{ if(!thinkOk){ try{ thinkOk=JSON.parse(store.get(THINK_KEY)||'{}')||{}; }catch(e){ thinkOk={}; } } return thinkOk; };
const thinkSave=(m,i)=>{ const t=thinkMap(); if(t[m]===i) return; t[m]=i; store.set(THINK_KEY, JSON.stringify(t)); };
/* ---------- server-sent events: 'data:' lines joined per event, ':' comments and [DONE] skipped ---------- */
L.sse=function(onData){ let buf='';
  const flush=all=>{ buf=buf.replace(/\r\n?/g,'\n'); let i; while((i=buf.indexOf('\n\n'))>=0 || (all && buf.trim() && (i=buf.length)>=0)){ const ev=buf.slice(0,i); buf=buf.slice(i+2);
      const data=ev.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5).replace(/^ /,'')).join('\n'); if(data && data!=='[DONE]') onData(data); if(all && !buf.trim()) break; } };
  return { push(t){ buf+=t; if(buf.endsWith('\r')){ buf=buf.slice(0,-1); flush(false); buf+='\r'; } else flush(false); }, end(){ flush(true); buf=''; } };
};
/* read a streamed reply; a server that answers plain JSON (no stream) still works */
async function readStream(provider, res, onDelta){
  const A=L.ADAPTERS[provider]; let full='';
  const add=d=>{ if(d){ full+=d; onDelta(d, full); } };
  const ct=(res.headers&&res.headers.get&&res.headers.get('content-type'))||'';
  if(!/event-stream/i.test(ct) || !res.body || !res.body.getReader){
    const t=await res.text(); let j; try{ j=JSON.parse(t); }catch(e){ j=undefined; }
    if(Array.isArray(j)) j.forEach(x=>add(A.delta(x))); else if(j!==undefined) add(L.parse(provider, j)); else { const p=L.sse(d=>{ let x; try{ x=JSON.parse(d); }catch(e){ return; } add(A.delta(x)); }); p.push(t); p.end(); }
  } else {
    const rd=res.body.getReader(), dec=new TextDecoder(); const p=L.sse(d=>{ let x; try{ x=JSON.parse(d); }catch(e){ return; } add(A.delta(x)); });
    for(;;){ const {done, value}=await rd.read(); if(done) break; p.push(dec.decode(value,{stream:true})); }
    p.push(dec.decode()); p.end();
  }
  if(!full) throw new Error('Resposta vazia do modelo.');
  return full;
}
/* one request. req: {system, messages, json, fast}; opts: {signal, onDelta(delta, fullText)} streams the reply as it is written */
L.call=async function(s, req, opts={}){
  const P=L.PROVIDERS[s.provider]; if(!P) throw new Error('Provedor desconhecido.');
  if(s.provider==='custom'){ const bad=L.checkBase(s.base, (typeof location!=='undefined'&&location.origin)||''); if(bad) throw Object.assign(new Error(bad),{status:0,setup:true}); }
  else if(!s.key) throw Object.assign(new Error('Salve uma chave do '+P.short+' em Ajustes.'),{status:0,setup:true});
  if(!s.model) throw Object.assign(new Error('Escolha um modelo em Ajustes.'),{status:0,setup:true});
  const stream=!!opts.onDelta, ladder=s.provider==='gemini'&&req.fast?L.thinkLadder(s.model):[null];
  let step=Math.min(thinkMap()[s.model]||0, ladder.length-1);
  for(;;){
    const thinking=ladder[step], r=L.build(s, Object.assign({}, req, {stream, thinking})); let res;
    try{ res=await fetch(r.url,{method:'POST', headers:r.headers, body:JSON.stringify(r.body), signal:opts.signal}); }
    catch(e){ throw Object.assign(new Error('Não consegui falar com '+P.short+' ('+String(e.message||e).slice(0,80)+').'),{status:0}); }
    if(!res.ok){ const t=await res.text().catch(()=>''); const msg=String(errText(t)).replace(/\s+/g,' ').slice(0,220);
      /* a 400 to the thinking setting (not to the key): try the next setting down */
      if(res.status===400 && thinking && step<ladder.length-1 && !/api[ _-]?key/i.test(msg)){ step++; thinkSave(s.model, step); continue; }
      const hint=res.status===401||res.status===403?' Confira a chave em Ajustes.':res.status===429?' Limite de uso atingido; tente de novo em instantes ou troque o modelo.':'';
      throw Object.assign(new Error(P.short+' '+res.status+': '+msg+hint),{status:res.status, setup:res.status===401||res.status===403}); }
    if(thinking) thinkSave(s.model, step);
    if(!stream) return L.parse(s.provider, await res.json());
    return readStream(s.provider, res, opts.onDelta);
  }
};
/* Gemini: if the chosen model is out of quota or gone, try the others (only before the first word has arrived); returns {text, model} */
L.generate=async function(s, req, opts){
  const order=s.provider==='gemini'?[s.model, ...GEMINI_MODELS.filter(m=>m!==s.model)]:[s.model]; let last;
  for(const m of order){ let got=false; const o=opts&&opts.onDelta?Object.assign({}, opts, {onDelta:(d,f)=>{ got=true; opts.onDelta(d,f,m); }}):opts;
    try{ return {text:await L.call(Object.assign({},s,{model:m}), req, o), model:m}; }
    catch(e){ last=e; if(got || !(s.provider==='gemini' && [404,429,503].includes(e.status))) throw e; } }
  throw last;
};
/* ---------- free mode ("Grátis, sem chave"): /api/ask on this site answers with Cloudflare Workers AI ----------
   The page sends only the question and the ids of the passages its search found; the server reads those passages from the site's
   public data, writes the prompt and streams the answer back (data: {"t":…} … data: {"done":true,"model":…}). No key is involved.
   A limit or an outage throws an Error with .status and .byok (the page then offers "Minha chave"). */
L.FREE={label:'Grátis, Cloudflare Workers AI', short:'Grátis', maxQ:300};
async function freePost(body, signal){
  let res; try{ res=await fetch('/api/ask',{method:'POST', headers:{'content-type':'application/json', accept:'text/event-stream, application/json'}, body:JSON.stringify(body), signal}); }
  catch(e){ throw Object.assign(new Error('Não consegui falar com o modo grátis ('+String(e.message||e).slice(0,80)+').'),{status:0, byok:true}); }
  if(!res.ok){ let j=null; try{ j=await res.json(); }catch(e){}
    const msg=j&&typeof j.error==='string'?j.error:(res.status===404?'O modo grátis não está disponível neste endereço.':'O modo grátis falhou ('+res.status+').');
    throw Object.assign(new Error(msg),{status:res.status, byok:res.status===429||res.status===503||res.status===404||!!(j&&j.byok)}); }
  return res;
}
L.freeAnswer=async function(payload, opts={}){
  const res=await freePost(Object.assign({task:'answer'}, payload), opts.signal); let full='', model='', err='';
  const on=d=>{ let x; try{ x=JSON.parse(d); }catch(e){ return; } if(!x) return; if(typeof x.t==='string'&&x.t){ full+=x.t; if(opts.onDelta) opts.onDelta(x.t, full); } if(x.done) model=String(x.model||''); if(x.error) err=String(x.error); };
  const ct=(res.headers&&res.headers.get&&res.headers.get('content-type'))||'';
  if(/event-stream/i.test(ct) && res.body && res.body.getReader){ const rd=res.body.getReader(), dec=new TextDecoder(), p=L.sse(on);
    for(;;){ const {done, value}=await rd.read(); if(done) break; p.push(dec.decode(value,{stream:true})); } p.push(dec.decode()); p.end(); }
  else { const t=await res.text(); if(/^\s*\{/.test(t)){ on(t); } else { const p=L.sse(on); p.push(t); p.end(); } }
  if(!model) model=(res.headers&&res.headers.get&&res.headers.get('x-ask-model'))||'';
  if(!full) throw Object.assign(new Error(err||'Resposta vazia do modo grátis.'),{status:502, byok:true});
  return {text:full, model:model||'workers-ai'};
};
/* the search queries "Aprofundada" (or a thin Direta search) widens the search with; [] when the free mode can't */
L.freeQueries=async function(q){ try{ const r=await freePost({task:'queries', q:String(q).slice(0,L.FREE.maxQ)}); const j=await r.json();
  return (j&&Array.isArray(j.queries)?j.queries:[]).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim().slice(0,120)).slice(0,3); }catch(e){ return []; } };
/* the provider's origin, for a preconnect while the visitor types */
L.origin=function(s){ try{ return new URL(L.build(s||L.settings(), {system:'', messages:[]}).url).origin; }catch(e){ return ''; } };
G.LLM=L;
})(typeof GC!=='undefined'?GC:(globalThis.GC=globalThis.GC||{}));
