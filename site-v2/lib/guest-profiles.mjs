// Guest profiles kept by hand: verified social links and local portraits (content/guests.json, assets/guests/<slug>.jpg).
// Everything else about a guest (name, role, episodes) still comes from the enrichment. This file only adds what a person checked.
//
//   loadGuestProfiles({siteDir, guestMap}) -> {profileOf(slug) -> {links: [{type, url, label}], portrait: url | null}, portraits: [[slug, Buffer, url]]}
//   The build stops when an entry is wrong: unknown slug, a link that is not https on the expected site, a link with no source,
//   or a remote portrait URL (portraits are always files in the repo, so nothing is hotlinked from LinkedIn or X).
import fs from 'node:fs'; import path from 'node:path';

/* the sites each link type may point at; website takes any https address */
const HOSTS = {x: ['x.com', 'twitter.com'], linkedin: ['linkedin.com'], youtube: ['youtube.com'], instagram: ['instagram.com'], website: null};
const LABEL = {x: 'X', linkedin: 'LinkedIn', youtube: 'YouTube', instagram: 'Instagram', website: 'Site'};
export const LINK_ORDER = Object.keys(HOSTS);

const hostOk = (type, u) => { let h; try { const x = new URL(u); if (x.protocol !== 'https:') return false; h = x.hostname.replace(/^www\./, ''); } catch { return false; }
  return HOSTS[type] === null || HOSTS[type].some(d => h === d || h.endsWith('.'+d)); };
const hashOf = buf => { let h = 0; for (const b of buf) h = (h*31 + b)|0; return (h>>>0).toString(36); };

export function loadGuestProfiles({siteDir, guestMap}) {
  const file = path.join(siteDir, 'content', 'guests.json'), dir = path.join(siteDir, 'assets', 'guests');
  const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {guests: {}};
  const bad = [], prof = {}, portraits = [];
  for (const [k, e] of Object.entries(data.guests || {})) {
    if (!guestMap[k]) { bad.push(k+': no guest with this slug'); continue; }
    const links = [];
    for (const [type, l] of Object.entries(e.links || {})) {
      if (!(type in HOSTS)) { bad.push(k+': unknown link type '+type); continue; }
      if (!l || !hostOk(type, l.url)) { bad.push(k+': '+type+' must be an https link on '+(HOSTS[type]||['any site']).join(' or ')); continue; }
      if (!l.source) { bad.push(k+': '+type+' has no source'); continue; }
      links.push({type, url: l.url, label: l.label || LABEL[type]}); }
    links.sort((a, b) => LINK_ORDER.indexOf(a.type) - LINK_ORDER.indexOf(b.type));
    if (e.portrait && typeof e.portrait === 'object' && e.portrait.url) bad.push(k+': portrait must be a file in assets/guests/, not a URL');
    prof[k] = {links}; }
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) { const m = f.match(/^([a-z0-9-]+)\.jpe?g$/); if (!m) continue;
    if (!guestMap[m[1]]) { bad.push('assets/guests/'+f+': no guest with this slug'); continue; }
    const buf = fs.readFileSync(path.join(dir, f)), url = '/assets/guests/'+m[1]+'.jpg?v='+hashOf(buf);
    portraits.push([m[1], buf, url]); (prof[m[1]] ??= {links: []}).portrait = url; }
  if (bad.length) throw new Error('content/guests.json:\n  '+bad.join('\n  '));
  return {profileOf: k => ({links: [], portrait: null, ...prof[k]}), portraits};
}
