/* Server-side semantic search. On a deployment with the Cloudflare backend (functions/api/search.js), GC.semLocal asks
   /api/search instead of downloading the on-device model (~118 MB), which is what makes search slow on phones.
   If the API is missing (local static server, a deploy without bindings), errors or takes longer than 2.5 s, this page
   falls back to the on-device model for the rest of the visit. Results come back as the same chunk ids the page uses. */
(function(){
  const onDevice = GC.semLocal; let down = false;
  GC.API_TIMEOUT = 2500;
  GC.semApi = async function(q, {type=null, limit=100, only=null, period='', vid='', who=''}={}){
    const p = new URLSearchParams({q: q, k: String(Math.min(limit, 200))}); if(type) p.set('type', type); if(who) p.set('who', who); else if(only && !vid) p.set('who', 'alex'); if(period) p.set('period', period); if(vid) p.set('vid', vid);
    try{ const m = await GC.meta(); if(m && m.dv) p.set('dv', m.dv); }catch(e){}
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), GC.API_TIMEOUT);
    try {
      const r = await fetch('/api/search?' + p, {signal: ctl.signal, headers: {accept: 'application/json'}});
      if(!r.ok) throw new Error('api ' + r.status);
      const j = await r.json(); if(!j || !Array.isArray(j.semantic) || !j.model) throw new Error('api: no semantic results');
      let hits = j.semantic.filter(h => Number.isInteger(h.id) && h.id >= 0); if(only) hits = hits.filter(h => only.has(h.id));
      return hits.slice(0, limit).map(h => ({id: h.id, score: h.score}));
    } finally { clearTimeout(tm); }
  };
  GC.semLocal = async function(q, o={}){
    if(!down){ try { const h = await GC.semApi(q, o); GC.semVia = 'server'; return h; } catch(e){ down = true; } }
    GC.semVia = 'device'; return onDevice(q, o);
  };
})();
