// Reads the Care Quality Commission's register of active care services in England (its monthly "care directory
// with filters", HSCA Active Locations) and keeps, for each firm in a site whose Companies House number the
// register gives: the provider's CQC id, phone and website, and each registered location's name, town, postcode,
// kind of service, care home beds and latest overall rating. Open Government Licence v3.0.
//
// Not kept: registered managers and nominated individuals (named people), and anything about the people cared for.
//
// The register comes as a spreadsheet (.ods); the workflow turns it into CSV with LibreOffice first.
//
//   node tools/cqc-pull.mjs --site care --csv-dir cqc     reads the CSV(s) in cqc/, writes sites/care/data/cqc.json
//                                                         and web-seeds.json (websites for the crawler to start from)

import fs from 'node:fs';
import path from 'node:path';
import { sites, readJson, writeMap } from './sites.mjs';
import { log, TODAY } from './ch-api.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const DIR = opt('--csv-dir') || 'cqc';

// ---------- CSV ----------
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// the sheet with the register: the CSV whose header row (within the first 30 rows) has "Location ID"
let rows = null, file = null;
for (const f of fs.readdirSync(DIR).filter(f => f.toLowerCase().endsWith('.csv')).sort((a, b) => fs.statSync(path.join(DIR, b)).size - fs.statSync(path.join(DIR, a)).size)) {
  const r = parseCsv(fs.readFileSync(path.join(DIR, f), 'utf8').replace(/^\uFEFF/, ''));
  const h = r.slice(0, 30).findIndex(x => x.some(c => /^\s*location id\s*$/i.test(c)));
  if (h >= 0) { rows = r.slice(h); file = f; break; }
}
if (!rows) { console.error('no sheet with a "Location ID" column in', DIR); process.exit(1); }
const head = rows[0].map(h => h.trim().replace(/\s+/g, ' '));
log(file + ':', rows.length - 1, 'rows,', head.length, 'columns');
console.log('columns:', head.join(' | '));

const col = re => head.findIndex(h => re.test(h));
const C = {
  loc: col(/^location id$/i), name: col(/^location name$/i), careHome: col(/^care home\??$/i), dormant: col(/^dormant/i),
  type: col(/^location type\/sector$/i), rating: col(/^location latest overall rating$/i), rated: col(/^publication date$/i),
  start: col(/^location hsca start date$/i), city: col(/^location city$/i), pc: col(/^location postal code$/i),
  tel: col(/^location telephone number$/i), web: col(/^location web address$/i), beds: col(/care homes? beds/i),
  prov: col(/^provider id$/i), provName: col(/^provider name$/i), ch: col(/^provider companies house number$/i),
  provTel: col(/^provider telephone number$/i), provWeb: col(/^provider web address$/i), provStart: col(/^provider hsca start date$/i),
};
for (const [k, i] of Object.entries(C)) if (i < 0) log('no column for', k);
if (C.loc < 0 || C.ch < 0) { console.error('the register has no Location ID or Provider Companies House Number column'); process.exit(1); }
// "Service type - Care home service with nursing" / "Service user band - Children 0-18 years": Y when it applies
const TYPES = head.map((h, i) => [h.match(/^service type - (.+)$/i), i]).filter(([m]) => m).map(([m, i]) => [m[1].trim(), i]);
const BANDS = head.map((h, i) => [h.match(/^service user band - (.+)$/i), i]).filter(([m]) => m).map(([m, i]) => [m[1].trim(), i]);
log(TYPES.length, 'service types,', BANDS.length, 'service user bands');

// ---------- tidy values ----------
const v = (r, i) => i >= 0 ? String(r[i] ?? '').trim() : '';
const chNo = s => {
  s = s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^\d{1,8}$/.test(s)) return s.padStart(8, '0');
  const m = s.match(/^([A-Z]{2})(\d{1,6})$/); if (m) return m[1] + m[2].padStart(6, '0');
  return null;
};
const tel = s => { let d = s.replace(/[^\d+]/g, '').replace(/^\+44/, '0').replace(/^0044/, '0'); if (/^44\d{10}$/.test(d)) d = '0' + d.slice(2); return /^0\d{9,10}$/.test(d) ? d : ''; };
// a firm's own site only: not a social network, directory, council or NHS page
const NOT_OWN = /(^|\.)(facebook|instagram|twitter|x|linkedin|youtube|tiktok|google|carehome|homecare|cqc|nhs|gov|yell|thomsonlocal|autismdirectory|carehomes|lottie|wix|blogspot|wordpress)\.(com|co\.uk|org\.uk|uk|org|net)$/i;
const web = s => {
  s = s.trim().replace(/\s+/g, ''); if (!s || !/\./.test(s)) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
  try { const u = new URL(s); const h = u.hostname.toLowerCase().replace(/^www\./, ''); if (!/\.[a-z]{2,}$/.test(h) || NOT_OWN.test(h)) return ''; return u.origin.replace(/^http:/, 'https:').toLowerCase() + '/'; } catch { return ''; }
};
// LibreOffice writes dates month first (its en-US default); a first part over 12 means the register was day first
const date = s => { const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) { const [mo, d] = +m[1] > 12 ? [m[2], m[1]] : [m[1], m[2]]; return `${m[3]}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`; } return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ''; };
const RATE = {'outstanding': 'o', 'good': 'g', 'requires improvement': 'r', 'inadequate': 'i'};
const town = s => s.replace(/\s+/g, ' ').trim().toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());

// ---------- every provider in the register, by Companies House number ----------
const byCh = {};
let withCh = 0;
for (const r of rows.slice(1)) {
  if (!v(r, C.loc) || /^y/i.test(v(r, C.dormant))) continue; // dormant: registered, but not providing care now
  const n = chNo(v(r, C.ch)); if (!n) continue;
  withCh++;
  const p = byCh[n] ||= {p: [], name: v(r, C.provName), tel: tel(v(r, C.provTel)), web: web(v(r, C.provWeb)), since: date(v(r, C.provStart)), l: []};
  if (!p.p.includes(v(r, C.prov))) p.p.push(v(r, C.prov));
  const types = TYPES.filter(([, i]) => /^y/i.test(v(r, i))).map(([t]) => t);
  const bands = BANDS.filter(([, i]) => /^y/i.test(v(r, i))).map(([t]) => t);
  p.l.push({id: v(r, C.loc), name: v(r, C.name), town: town(v(r, C.city)), pc: v(r, C.pc).toUpperCase(), home: /^y/i.test(v(r, C.careHome)) ? 1 : 0,
    beds: +v(r, C.beds) || 0, rate: RATE[v(r, C.rating).toLowerCase()] || '', rated: date(v(r, C.rated)), since: date(v(r, C.start)),
    types, bands, tel: tel(v(r, C.tel)), web: web(v(r, C.web))});
}
log(withCh, 'locations give a company number;', Object.keys(byCh).length, 'companies');

for (const S of await sites(args)) {
  const firms = readJson(path.join(S.data, 'firms.json'), []);
  const ours = new Set(firms.map(f => f.n));
  const out = {}, seeds = readJson(path.join(S.data, 'web-seeds.json'), {});
  const TL = [], BL = [], ti = t => { let i = TL.indexOf(t); if (i < 0) { TL.push(t); i = TL.length - 1; } return i; }, bi = t => { let i = BL.indexOf(t); if (i < 0) { BL.push(t); i = BL.length - 1; } return i; };
  for (const [n, p] of Object.entries(byCh)) {
    if (!ours.has(n)) continue;
    const l = p.l.sort((a, b) => b.beds - a.beds || a.name.localeCompare(b.name));
    // the provider's own number and site, else the one its locations share
    const one = xs => { const c = {}; for (const x of xs) if (x) c[x] = (c[x] || 0) + 1; const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return top && (top[1] === xs.length || top[1] >= 2) ? top[0] : ''; };
    const t = p.tel || one(l.map(x => x.tel)), w = p.web || one(l.map(x => x.web));
    out[n] = {p: p.p, at: TODAY, ...(t ? {tel: t} : {}), ...(w ? {web: w} : {}), ...(p.since ? {since: p.since} : {}),
      // [location id, name, town, postcode, care home 1/0, beds, rating o/g/r/i, rated on, registered since, [service types], [user bands]]
      l: l.map(x => [x.id, x.name, x.town, x.pc, x.home, x.beds, x.rate, x.rated, x.since, x.types.map(ti), x.bands.map(bi)])};
    if (w) seeds[n] = {url: w, src: 'cqc'};
    else if (seeds[n] && seeds[n].src === 'cqc') delete seeds[n];
  }
  for (const n of Object.keys(seeds)) if (seeds[n].src === 'cqc' && !out[n]) delete seeds[n];
  out['~'] = {types: TL, bands: BL, at: TODAY, file};
  writeMap(path.join(S.data, 'cqc.json'), out);
  writeMap(path.join(S.data, 'web-seeds.json'), seeds);
  const firmsN = Object.keys(out).length - 1, locs = Object.values(out).reduce((s, x) => s + (x.l ? x.l.length : 0), 0);
  log(`${S.id}: ${firmsN} firms registered with CQC (${locs} locations), ${Object.values(out).filter(x => x.tel).length} phones, ${Object.values(out).filter(x => x.web).length} websites`);
}
