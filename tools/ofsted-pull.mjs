// Ofsted-registered children's social care providers (children's homes, fostering agencies, supported accommodation
// and the like), from Ofsted's yearly "Children's social care in England" provider-level data. Open Government Licence.
//
// Matched to SocialCareData's firms by the company number of the provider's responsible body where the data gives
// one, otherwise by its exact registered name: Companies House doesn't allow two live companies the same name, so an
// exact match on the full name (LTD and LIMITED counted the same) to one active firm is the same company. A name
// shared by more than one of our firms is left unmatched.
//
// Kept for each setting, as Ofsted publishes it: URN, kind of provision, sector, local authority, registered places,
// registration date, latest overall effectiveness and its date. Children's homes' addresses are never published (Ofsted
// withholds them to keep children safe), and nothing here adds them.
//
// Writes sites/care/data/ofsted.json: {n: [[urn, kind, local authority, places, registered, rating, rated, setting name or '']], '~': {at, file}}
//
//   node tools/ofsted-pull.mjs --site care --csv-dir ofsted            match and save
//   node tools/ofsted-pull.mjs --site care --csv-dir ofsted --probe    print each sheet's header and first rows

import fs from 'node:fs';
import path from 'node:path';
import { sites, readJson, writeMap } from './sites.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const DIR = opt('--csv-dir') || 'ofsted', PROBE = args.includes('--probe');
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const files = fs.readdirSync(DIR).filter(f => /\.csv$/i.test(f));
if (!files.length) throw new Error(`no CSV files in ${DIR}/ (was the spreadsheet converted?)`);
const sheets = files.map(f => {
  const rows = parseCsv(fs.readFileSync(path.join(DIR, f), 'utf8').replace(/^\uFEFF/, ''));
  const h = rows.findIndex(r => r.some(c => /^\s*urn\s*$/i.test(c)) || r.some(c => /unique reference number/i.test(c)));
  return {f, rows, h};
});
if (PROBE) {
  for (const s of sheets) {
    log(`== ${s.f}: ${s.rows.length} rows, header row ${s.h}`);
    const h = Math.max(0, s.h);
    for (const r of s.rows.slice(Math.max(0, h - 1), h + 3)) console.log('   ', JSON.stringify(r.slice(0, 40)).slice(0, 1500));
  }
  process.exit(0);
}

// the provider-level sheet: has a URN column and a provider type column, with the most rows
const cand = sheets.filter(s => s.h >= 0 && s.rows[s.h].some(c => /provi(der|sion) type/i.test(c)) && s.rows[s.h].some(c => /latest full inspection date|overall/i.test(c)))
  .sort((a, z) => (/provider_level_at/i.test(z.f) - /provider_level_at/i.test(a.f)) || z.rows.length - a.rows.length);
if (!cand.length) throw new Error('no provider-level sheet (URN + provider type) found');
const S = cand[0], H = S.rows[S.h].map(c => c.trim());
const col = (...res) => { for (const re of res) { const i = H.findIndex(h => re.test(h)); if (i >= 0) return i; } return -1; };
const C = {
  urn: col(/^urn$/i, /unique reference number/i),
  type: col(/^provision type$/i, /^provider type$/i, /provi(der|sion) type/i),
  sub: col(/provider subtype/i, /sub.?type/i),
  sector: col(/^sector$/i, /sector/i),
  name: col(/^name$/i, /^setting name$/i, /setting name/i, /provider name/i),
  la: col(/^local authority$/i, /local authority/i),
  places: col(/number of registered places/i, /registered places/i, /^places$/i, /places/i),
  reg: col(/registration date/i, /date registered/i),
  status: col(/registration status/i),
  rated: col(/latest full inspection date/i, /inspection date/i, /date of (latest|last)/i),
  rating: col(/overall experiences/i, /overall effectiveness/i, /overall/i),
  org: col(/responsible body$/i, /responsible body name/i, /organisation which owns/i, /^organisation$/i, /organisation name/i, /owner/i),
  coNo: col(/company (registration )?(number|no)/i, /companies house/i, /registered number/i),
};
log(`sheet ${S.f}: ${S.rows.length - S.h - 1} rows; columns`, JSON.stringify(Object.fromEntries(Object.entries(C).map(([k, i]) => [k, i >= 0 ? H[i] : null]))));
if (C.urn < 0 || (C.org < 0 && C.coNo < 0)) throw new Error('no URN, or no responsible body / company number column to match on');

const normNo = s => { s = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^\d{1,8}$/.test(s) && +s ? s.padStart(8, '0') : /^[A-Z]{2}\d{6}$/.test(s) ? s : ''; };
const normName = s => ' ' + String(s || '').toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]+/g, ' ').replace(/\bLIMITED\b/g, 'LTD').replace(/\bPUBLIC LIMITED COMPANY\b/g, 'PLC')
  .replace(/\b(THE|COMPANY|CO)\b/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
const date = s => { s = String(s || '').trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) { const [mo, d] = +m[1] > 12 ? [m[2], m[1]] : [m[1], m[2]]; return `${m[3]}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`; } return ''; };
const RATE = s => /outstanding/i.test(s) ? 'o' : /good/i.test(s) ? 'g' : /requires improvement/i.test(s) ? 'r' : /inadequate/i.test(s) ? 'i' : '';
const get = (r, k) => C[k] >= 0 ? String(r[C[k]] ?? '').trim() : '';

const [site] = await sites(args.includes('--site') ? args : ['--site', 'care']);
const firms = readJson(path.join(site.data, 'firms.json'), []);
const ns = new Set(firms.map(f => f.n)), byName = new Map();
for (const f of firms) if (/^active/i.test(f.st || '')) { const k = normName(f.name); byName.set(k, byName.has(k) ? null : f.n); } // null: two firms share it

const out = {}; let rows = 0, hit = 0;
for (const r of S.rows.slice(S.h + 1)) {
  const urn = get(r, 'urn'); if (!urn) continue;
  if (C.status >= 0 && /cancel|resign|closed|suspend/i.test(get(r, 'status'))) continue;
  rows++;
  let n = normNo(get(r, 'coNo')); if (n && !ns.has(n)) n = '';
  if (!n && C.org >= 0) n = byName.get(normName(get(r, 'org'))) || '';
  if (!n) continue;
  hit++;
  const kind = [get(r, 'type'), get(r, 'sub')].filter(Boolean).join(': ');
  const nm = get(r, 'name'); // children's homes' names and addresses are withheld (REDACTED) by Ofsted
  (out[n] ||= []).push([urn, kind, get(r, 'la'), +get(r, 'places') || 0, date(get(r, 'reg')), RATE(get(r, 'rating')), date(get(r, 'rated')), /redacted/i.test(nm) ? '' : nm.slice(0, 100)]);
}
log(`${rows} registered settings, ${hit} matched to ${Object.keys(out).length} firms`);
writeMap(path.join(site.data, 'ofsted.json'), {...out, '~': {at: new Date().toISOString().slice(0, 10), file: opt('--source') || ''}});
