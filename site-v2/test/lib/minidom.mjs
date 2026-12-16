// A very small DOM for page tests that run without a browser: it parses the built HTML, runs the page's scripts in a vm and
// supports what our scripts use (ids, classes, simple selectors, events that bubble, innerHTML/textContent, form fields).
// It is not a browser: no layout, no CSS. Browser suites (mobile.mjs, ask_alex.mjs, ...) cover what this can't.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m));
const escT = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escA = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

class Text { constructor(d, doc) { this.nodeType = 3; this.data = d; this.parentNode = null; this.ownerDocument = doc; } get textContent() { return this.data; } }

export class Element {
  constructor(tag, doc) { this.nodeType = 1; this.tagName = tag.toUpperCase(); this.attrs = new Map(); this.childNodes = []; this.parentNode = null; this.ownerDocument = doc; this._h = {}; this._p = {}; }
  get localName() { return this.tagName.toLowerCase(); }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  removeAttribute(k) { this.attrs.delete(k); }
  hasAttribute(k) { return this.attrs.has(k); }
  get id() { return this.getAttribute('id') || ''; } set id(v) { this.setAttribute('id', v); }
  get className() { return this.getAttribute('class') || ''; } set className(v) { this.setAttribute('class', v); }
  get classList() { const e = this, list = () => e.className.split(/\s+/).filter(Boolean), set = a => e.setAttribute('class', a.join(' '));
    return { contains: c => list().includes(c), add: (...c) => set([...new Set([...list(), ...c])]), remove: (...c) => set(list().filter(x => !c.includes(x))),
      toggle: (c, f) => { const on = f === undefined ? !list().includes(c) : !!f; on ? set([...new Set([...list(), c])]) : set(list().filter(x => x !== c)); return on; } }; }
  get dataset() { const e = this, k2a = k => 'data-' + k.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
    return new Proxy({}, { get: (_, k) => typeof k === 'string' ? (e.getAttribute(k2a(k)) ?? undefined) : undefined, set: (_, k, v) => (e.setAttribute(k2a(k), v), true),
      has: (_, k) => e.hasAttribute(k2a(k)), ownKeys: () => [...e.attrs.keys()].filter(a => a.startsWith('data-')).map(a => a.slice(5).replace(/-(\w)/g, (m, c) => c.toUpperCase())),
      getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }); }
  get hidden() { return this.hasAttribute('hidden'); } set hidden(v) { v ? this.setAttribute('hidden', '') : this.removeAttribute('hidden'); }
  get open() { return this.hasAttribute('open'); } set open(v) { v ? this.setAttribute('open', '') : this.removeAttribute('open'); }
  get disabled() { return this.hasAttribute('disabled'); } set disabled(v) { v ? this.setAttribute('disabled', '') : this.removeAttribute('disabled'); }
  get checked() { return 'checked' in this._p ? this._p.checked : this.hasAttribute('checked'); } set checked(v) { this._p.checked = !!v; // a radio turns off the others of its group, as in a browser
    if (v && this.type === 'radio' && this.getAttribute('name')) { let r = this; while (r.parentNode && r.parentNode.nodeType === 1) r = r.parentNode;
      for (const o of r.querySelectorAll('input')) if (o !== this && o.type === 'radio' && o.getAttribute('name') === this.getAttribute('name')) o._p.checked = false; } }
  get value() { if ('value' in this._p) return this._p.value; if (this.tagName === 'TEXTAREA') return this.textContent; if (this.tagName === 'SELECT') { const o = this.querySelectorAll('option'); const s = o.find(x => x.hasAttribute('selected')) || o[0]; return s ? (s.getAttribute('value') ?? s.textContent) : ''; } return this.getAttribute('value') ?? ''; }
  set value(v) { this._p.value = String(v); }
  get options() { return this.querySelectorAll('option').map(o => Object.assign(o, { get value() { return o.getAttribute('value') ?? o.textContent; }, get text() { return o.textContent; } })); }
  get selectedIndex() { const v = this.value; return Math.max(0, this.options.findIndex(o => o.value === v)); }
  get type() { return this.getAttribute('type') || (this.tagName === 'BUTTON' ? 'submit' : this.tagName === 'INPUT' ? 'text' : ''); } set type(v) { this.setAttribute('type', v); }
  get href() { return this.getAttribute('href') || ''; } set href(v) { this.setAttribute('href', v); }
  get placeholder() { return this.getAttribute('placeholder') || ''; } set placeholder(v) { this.setAttribute('placeholder', v); }
  get offsetWidth() { return 0; }
  get textContent() { return this.childNodes.map(n => n.textContent).join(''); }
  set textContent(v) { this.childNodes.forEach(n => n.parentNode = null); this.childNodes = []; if (v !== '' && v != null) this.appendChild(new Text(String(v), this.ownerDocument)); }
  get innerHTML() { return this.childNodes.map(serialize).join(''); }
  set innerHTML(v) { this.childNodes.forEach(n => n.parentNode = null); this.childNodes = []; parseInto(this, String(v)); }
  get outerHTML() { return serialize(this); }
  appendChild(n) { if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = this; this.childNodes.push(n); return n; }
  prepend(...ns) { ns.reverse().forEach(n => { n = typeof n === 'string' ? new Text(n, this.ownerDocument) : n; if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = this; this.childNodes.unshift(n); }); }
  append(...ns) { ns.forEach(n => this.appendChild(typeof n === 'string' ? new Text(n, this.ownerDocument) : n)); }
  removeChild(n) { this.childNodes = this.childNodes.filter(x => x !== n); n.parentNode = null; return n; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(t, f) { (this._h[t] = this._h[t] || []).push(f); }
  removeEventListener(t, f) { this._h[t] = (this._h[t] || []).filter(x => x !== f); }
  dispatchEvent(ev) { ev.target = ev.target || this; for (let n = this; n && !ev._stop; n = n.parentNode) { ev.currentTarget = n; (n._h[ev.type] || []).slice().forEach(f => f.call(n, ev)); if (typeof n['on' + ev.type] === 'function' && n !== this.ownerDocument) n['on' + ev.type](ev); } return !ev.defaultPrevented; }
  click() { if (this.disabled) return; const ev = mkEvent('click'); this.dispatchEvent(ev);
    if (ev.defaultPrevented) return; if (this.tagName === 'SUMMARY' && this.parentNode && this.parentNode.tagName === 'DETAILS') this.parentNode.open = !this.parentNode.open;
    if (this.tagName === 'INPUT' && this.type === 'checkbox') this.checked = !this.checked;
    if (this.tagName === 'BUTTON' && this.type === 'submit') { const f = this.closest('form'); if (f) f.dispatchEvent(mkEvent('submit')); } }
  focus() { this.ownerDocument.activeElement = this; } blur() { if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = null; } select() {} scrollIntoView() {}
  matches(sel) { return parseSel(sel).some(c => matchChain(this, c)); }
  closest(sel) { for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (n.matches(sel)) return n; return null; }
  querySelectorAll(sel) { const out = [], cs = parseSel(sel); (function walk(n) { for (const c of n.children) { if (cs.some(x => matchChain(c, x))) out.push(c); walk(c); } })(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
export const mkEvent = (type, o = {}) => ({ type, defaultPrevented: false, _stop: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this._stop = true; }, ...o });
function serialize(n) { if (n.nodeType === 3) return n.parentNode && RAW.has(n.parentNode.localName) && n.parentNode.localName !== 'textarea' ? n.data : escT(n.data);
  const a = [...n.attrs].map(([k, v]) => ' ' + k + (v === '' && /^(hidden|open|disabled|checked|readonly|selected|novalidate|allowfullscreen)$/.test(k) ? '' : '="' + escA(v) + '"')).join('');
  return '<' + n.localName + a + '>' + (VOID.has(n.localName) ? '' : n.childNodes.map(serialize).join('') + '</' + n.localName + '>'); }
function parseInto(root, html) {
  const doc = root.ownerDocument; let cur = root, i = 0;
  const re = /<!--[^]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/gi;
  let m;
  while ((m = re.exec(html))) {
    if (m.index > i) cur.appendChild(new Text(decode(html.slice(i, m.index)), doc));
    i = re.lastIndex;
    if (m[1]) { const t = m[1].toLowerCase(); for (let n = cur; n && n !== root.parentNode; n = n.parentNode) if (n.localName === t) { cur = n.parentNode || root; break; } if (cur === null) cur = root; continue; }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase(), e = new Element(tag, doc);
    for (const a of (m[3] || '').matchAll(/([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) e.attrs.set(a[1].toLowerCase(), decode(a[2] ?? a[3] ?? a[4] ?? ''));
    if (tag === 'li' && cur.localName === 'li') cur = cur.parentNode;
    if (tag === 'p' && cur.localName === 'p') cur = cur.parentNode;
    cur.appendChild(e);
    if (VOID.has(tag)) continue;
    if (RAW.has(tag)) { const end = html.toLowerCase().indexOf('</' + tag, i); const txt = html.slice(i, end < 0 ? html.length : end); if (txt) e.appendChild(new Text(tag === 'textarea' || tag === 'title' ? decode(txt) : txt, doc)); i = end < 0 ? html.length : html.indexOf('>', end) + 1; re.lastIndex = i; continue; }
    cur = e;
  }
  if (i < html.length) cur.appendChild(new Text(decode(html.slice(i)), doc));
}
/* selectors: lists of chains of compounds (tag#id.class[attr][attr="v"][attr^="v"]:checked:not(...)) joined by ' ' or '>' */
const selCache = new Map();
function parseSel(s) {
  if (selCache.has(s)) return selCache.get(s);
  const list = splitTop(s, ',').map(part => { const chain = []; let comb = ' ';
    for (const tok of part.trim().match(/(?:[^\s>()]+(?:\([^)]*\))?)+|>/g) || []) { if (tok === '>') { comb = '>'; continue; } chain.push({ comb, c: compound(tok) }); comb = ' '; }
    return chain; });
  selCache.set(s, list); return list;
}
function splitTop(s, ch) { const out = []; let d = 0, b = ''; for (const c of s) { if (c === '(' ) d++; if (c === ')') d--; if (c === ch && !d) { out.push(b); b = ''; } else b += c; } out.push(b); return out; }
function compound(t) {
  const c = { tag: null, ids: [], cls: [], attrs: [], pseudo: [] }; const re = /^[a-zA-Z*][\w-]*|#[\w-]+|\.[\w-]+|\[([\w-]+)(?:([\^$*]?=)"?([^"\]]*)"?)?\]|:([\w-]+)(?:\(([^)]*)\))?/g; let m;
  while ((m = re.exec(t)) && m[0]) { const x = m[0];
    if (x[0] === '#') c.ids.push(x.slice(1)); else if (x[0] === '.') c.cls.push(x.slice(1)); else if (x[0] === '[') c.attrs.push([m[1], m[2], m[3]]); else if (x[0] === ':') c.pseudo.push([m[4], m[5]]); else if (x !== '*') c.tag = x.toLowerCase(); }
  return c;
}
function matchC(e, c) {
  if (!e || e.nodeType !== 1) return false; if (c.tag && e.localName !== c.tag) return false;
  if (c.ids.some(i => e.id !== i)) return false; const cl = e.className.split(/\s+/); if (c.cls.some(x => !cl.includes(x))) return false;
  for (const [k, op, v] of c.attrs) { const a = e.getAttribute(k); if (a == null) return false; if (op === '=' && a !== v) return false; if (op === '^=' && !a.startsWith(v)) return false; if (op === '$=' && !a.endsWith(v)) return false; if (op === '*=' && !a.includes(v)) return false; }
  for (const [p, arg] of c.pseudo) { if (p === 'checked' && !e.checked) return false; if (p === 'not' && e.matches(arg)) return false; }
  return true;
}
function matchChain(e, chain) {
  const last = chain.length - 1; if (!matchC(e, chain[last].c)) return false;
  let n = e;
  for (let k = last; k > 0; k--) { const { comb } = chain[k], prev = chain[k - 1].c;
    if (comb === '>') { n = n.parentNode; if (!matchC(n, prev)) return false; }
    else { n = n.parentNode; while (n && n.nodeType === 1 && !matchC(n, prev)) n = n.parentNode; if (!n || n.nodeType !== 1) return false; } }
  return true;
}
export function makeDocument(html) {
  const doc = { activeElement: null, title: '', _h: {}, cookie: '' };
  const root = new Element('#root', doc); root.nodeType = 9; parseInto(root, html);
  const htmlEl = root.children.find(e => e.localName === 'html') || root;
  Object.assign(doc, {
    documentElement: htmlEl, get body() { return htmlEl.querySelector('body'); }, get head() { return htmlEl.querySelector('head'); },
    getElementById: id => { let f = null; (function walk(n) { for (const c of n.children) { if (f) return; if (c.id === String(id)) { f = c; return; } walk(c); } })(root); return f; }, querySelector: s => root.querySelector(s), querySelectorAll: s => root.querySelectorAll(s),
    createElement: t => new Element(t, doc), createTextNode: t => new Text(t, doc),
    addEventListener: (t, f) => (doc._h[t] = doc._h[t] || []).push(f), removeEventListener: (t, f) => { doc._h[t] = (doc._h[t] || []).filter(x => x !== f); },
  });
  root.parentNode = { nodeType: 0, _h: doc._h, parentNode: null }; // events that bubble out of <html> reach document listeners
  return doc;
}
