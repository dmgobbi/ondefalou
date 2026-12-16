// pt-BR display formats used on every page: dates, clock times and durations.
const MES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const MESL = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
export const dLong = d => { const [y,m,dd]=d.split('-'); return (+dd)+' de '+MESL[+m-1]+' de '+y; };
export const dShort = d => { const [y,m,dd]=d.split('-'); return (+dd)+' '+MES[+m-1]; };
export const dMid = d => { const [y,m,dd]=d.split('-'); return (+dd)+' '+MES[+m-1]+' '+y; };
export const hms = s => { s=Math.floor(s||0); const h=Math.floor(s/3600), m=Math.floor(s%3600/60), x=s%60; return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0'); };
export const durTxt = s => { const h=Math.floor(s/3600), m=Math.round(s%3600/60); return h? h+' h '+String(m).padStart(2,'0') : m+' min'; };
export const minTxt = s => { const m = Math.round(s/60); return m<60 ? m+' min' : Math.floor(m/60)+' h '+String(m%60).padStart(2,'0'); };
export const cap1 = s => s.charAt(0).toUpperCase()+s.slice(1);
