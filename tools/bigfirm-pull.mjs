// What larger firms must publish to the government, matched by company number:
//   payment practices  how quickly they pay suppliers (Department for Business and Trade, check-payment-practices)
//   gender pay gap     the gap between men's and women's hourly pay (employers with 250 or more staff)
//   modern slavery     the latest modern slavery statement on the government registry
// All three are open data (Open Government Licence v3.0). Not kept: named people (responsible persons, signatories)
// and narrative answers, which stay on the source page each record links to.
//
// Writes sites/<id>/data/bigfirm.json: {n: {pp: [[end, days, %30, %31-60, %60+, %late, standard terms, longest terms, url], ...newest
//   first, up to 6], gpg: [[year, mean gap, median gap, size band, women in top quarter %, employer id], ...newest first],
//   ms: [year, url]}, '~': {at}}
//
//   node tools/bigfirm-pull.mjs --dir bigfirm      reads payments.csv, gpg-YYYY.csv and msr-YYYY.csv in bigfirm/

import fs from 'node:fs';
import path from 'node:path';
import { sites, readJson, writeMap } from './sites.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const DIR = opt('--dir') || 'bigfirm';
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
const csv = file => { const rows = parseCsv(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); const H = rows[0].map(h => h.trim());
  return rows.slice(1).filter(r => r.length > 1).map(r => Object.fromEntries(H.map((h, i) => [h, (r[i] ?? '').trim()]))); };
const normNo = s => { s = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^\d{1,8}$/.test(s) && +s ? s.padStart(8, '0') : /^[A-Z]{2}\d{6}$/.test(s) ? s : ''; };
const num = s => s === '' || s == null || isNaN(+s) ? null : +s;
const day = s => { const m = String(s || '').match(/(\d{4})[-/](\d{2})[-/](\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };
const files = fs.existsSync(DIR) ? fs.readdirSync(DIR) : [];
const out = {}; // n -> record
const rec = n => out[n] ||= {};

// ---------- payment practices ----------
if (files.includes('payments.csv')) {
  const rows = csv(path.join(DIR, 'payments.csv'));
  for (const r of rows) {
    const n = normNo(r['Company number']); if (!n) continue;
    const pp = rec(n).pp ||= [];
    pp.push([day(r['End date']), num(r['Average time to pay']), num(r['% Invoices paid within 30 days']), num(r['% Invoices paid between 31 and 60 days']), num(r['% Invoices paid later than 60 days']),
      num(r['% Invoices not paid within agreed terms']), num(r['Shortest (or only) standard payment period']), num(r['Maximum contractual payment period']) ?? num(r['Longest standard payment period']), r.URL || '']);
  }
  for (const n in out) if (out[n].pp) out[n].pp = out[n].pp.filter(x => x[0]).sort((a, z) => z[0].localeCompare(a[0])).slice(0, 6);
  log(`payment practices: ${rows.length} reports`);
}

// ---------- gender pay gap ----------
for (const f of files.filter(f => /^gpg-\d{4}\.csv$/.test(f)).sort()) {
  const year = +f.slice(4, 8), rows = csv(path.join(DIR, f));
  for (const r of rows) {
    const n = normNo(r.CompanyNumber); if (!n) continue;
    const g = rec(n).gpg ||= [];
    if (g.some(x => x[0] === year)) continue;
    g.push([year, num(r.DiffMeanHourlyPercent), num(r.DiffMedianHourlyPercent), r.EmployerSize || '', num(r.FemaleTopQuartile), r.EmployerId || '']);
  }
  log(`gender pay gap ${year}: ${rows.length} employers`);
}
for (const n in out) if (out[n].gpg) out[n].gpg.sort((a, z) => z[0] - a[0]).splice(5);

// ---------- modern slavery statements ----------
for (const f of files.filter(f => /^msr-\d{4}\.csv$/.test(f)).sort()) {
  const year = +f.slice(4, 8), rows = csv(path.join(DIR, f));
  const H = rows.length ? Object.keys(rows[0]) : [], col = re => H.find(h => re.test(h));
  const cNo = col(/company.?(number|no)/i), cUrl = col(/statement.?url|^url$/i) || col(/url/i);
  if (!cNo) { log(`${f}: no company number column (${H.slice(0, 12).join(', ')})`); continue; }
  for (const r of rows) {
    const n = normNo(r[cNo]); if (!n) continue;
    const m = rec(n).ms;
    if (!m || m[0] < year) rec(n).ms = [year, cUrl ? r[cUrl] : ''];
  }
  log(`modern slavery ${year}: ${rows.length} statements`);
}
log(`${Object.keys(out).length} companies in all`);

// ---------- each site ----------
const AT = new Date().toISOString().slice(0, 10);
for (const s of await sites()) {
  const ns = new Set(readJson(path.join(s.data, 'firms.json'), []).map(f => f.n));
  const mine = Object.fromEntries(Object.entries(out).filter(([n]) => ns.has(n)));
  writeMap(path.join(s.data, 'bigfirm.json'), {...mine, '~': {at: AT}});
  const c = k => Object.values(mine).filter(x => x[k]).length;
  log(`${s.id}: ${Object.keys(mine).length} firms (payments ${c('pp')}, pay gap ${c('gpg')}, modern slavery ${c('ms')})`);
}
