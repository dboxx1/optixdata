// Environment Agency enforcement actions: the public register of formal cautions, prosecutions and enforcement
// notices the Agency has taken against companies in England (2000 onwards), from its Public Registers service.
// Contains Environment Agency information © Environment Agency and/or database right.
//
// The register gives the offender's name and an address, not a company number, so a firm is only matched when all of
// these hold: the same registered name (LTD and LIMITED counted the same), the firm already existed on the date of the
// action, and the address on the action shares a postcode with the firm's registered office or one of the offices
// its own website lists, or names the town of its registered office. People (sole traders) are never matched.
//
// Writes sites/<id>/data/ea.json for every site: {n: [[action number, date, action type, legislation, area], ...],
//   '~': {at}}
//
//   node tools/ea-pull.mjs --csv ea.csv

import fs from 'node:fs';
import path from 'node:path';
import { sites, readJson, writeMap } from './sites.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const FILE = opt('--csv') || 'ea.csv';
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
const normName = s => ' ' + String(s || '').toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]+/g, ' ').replace(/\bLIMITED\b/g, 'LTD').replace(/\bPUBLIC LIMITED COMPANY\b/g, 'PLC')
  .replace(/\b(THE|COMPANY|CO)\b/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
const PC = /\b([A-PR-UWYZ][A-HK-Y]?\d[A-Z\d]?) ?(\d[ABD-HJLNP-UW-Z]{2})\b/g;
const pcsOf = s => [...String(s || '').toUpperCase().matchAll(PC)].map(m => m[1] + ' ' + m[2]);
const COMPANY = /\b(LTD|LIMITED|PLC|LLP|CYF|CYFYNGEDIG)\b/i;
const tc = s => String(s || '').toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase()).replace(/\b(And|Of|The|For|In|On|To|Or)\b/g, w => w.toLowerCase()).replace(/\(E & W\)/i, '(E&W)');

// ---------- the register ----------
const rows = parseCsv(fs.readFileSync(FILE, 'utf8').replace(/^\uFEFF/, ''));
const H = rows[0].map(h => h.trim().toLowerCase()), col = n => H.indexOf(n);
const C = {no: col('action number'), name: col('offender'), addr: col('address'), date: col('action date'), law: col('relevant legislation'), type: col('action type'), fn: col('agency function')};
if (C.name < 0 || C.date < 0) throw new Error(`unexpected columns: ${rows[0].join(', ')}`);
const byName = new Map(), seenNo = new Set(); let n = 0;
for (const r of rows.slice(1)) {
  const name = (r[C.name] || '').trim(), date = (r[C.date] || '').trim().slice(0, 10);
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !COMPANY.test(name)) continue;
  const key = (r[C.no] || '') + '|' + name; if (seenNo.has(key)) continue; seenNo.add(key);
  const a = {no: (r[C.no] || '').trim(), date, addr: (r[C.addr] || '').toUpperCase(), law: tc(r[C.law]), type: (r[C.type] || '').trim(), fn: (r[C.fn] || '').trim()};
  const k = normName(name); (byName.get(k) || byName.set(k, []).get(k)).push(a); n++;
}
log(`${rows.length - 1} actions on the register, ${n} against companies, ${byName.size} company names`);

// ---------- match to each site's firms ----------
const AT = new Date().toISOString().slice(0, 10);
for (const s of await sites()) {
  const firms = readJson(path.join(s.data, 'firms.json'), []);
  const web = readJson(path.join(s.data, 'web.json'), {});
  const out = {};
  for (const f of firms) {
    const acts = byName.get(normName(f.name)); if (!acts) continue;
    const addr = (f.addr || []).map(x => String(x).toUpperCase());
    const pcs = new Set([...pcsOf(addr.join(' ')), ...((web[f.n] || {}).pcs || [])]);
    const towns = addr.slice(1, 4).filter(x => x && !/\d/.test(x)).map(x => x.replace(/[^A-Z ]/g, '').trim()).filter(x => x.length > 3);
    const hit = acts.filter(a => (!f.inc || f.inc <= a.date) && (pcsOf(a.addr).some(p => pcs.has(p)) || towns.some(t => new RegExp('\\b' + t + '\\b').test(a.addr))));
    if (hit.length) out[f.n] = hit.sort((a, z) => z.date.localeCompare(a.date)).map(a => [a.no, a.date, a.type, a.law, a.fn]);
  }
  const count = Object.keys(out).length;
  if (!count && !fs.existsSync(path.join(s.data, 'ea.json'))) { log(`${s.id}: none`); continue; }
  writeMap(path.join(s.data, 'ea.json'), {...out, '~': {at: AT}});
  log(`${s.id}: ${count} firms with Environment Agency enforcement actions (${Object.values(out).reduce((t, a) => t + a.length, 0)} actions)`);
}
