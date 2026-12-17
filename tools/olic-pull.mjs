// Goods and passenger vehicle operator licences, from the Traffic Commissioners' weekly register (Great Britain), on
// data.gov.uk: one CSV per traffic area, refreshed every Sunday. Open Government Licence v3.0.
// A firm is matched by the company number on the licence, or, when the licence gives none, by its exact registered
// name and postcode. Kept for each licence: number, type, status, vehicles and trailers authorised and in use,
// continuation date, traffic area, operating centre postcodes and whether it names a transport manager.
// Not kept: the names of transport managers, directors and partners (people), or full addresses.
//
// Writes sites/<id>/data/olic.json for every site: {n: [[licence, type, status, vehAuth, trlAuth, vehIn, trlIn,
//   continuation, area, [operating centre postcodes], transport managers], ...], '~': {at}}
//
//   node tools/olic-pull.mjs --csv-dir olic        reads every CSV in olic/

import fs from 'node:fs';
import path from 'node:path';
import { sites, readJson, writeMap } from './sites.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const DIR = opt('--csv-dir') || 'olic';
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

const normNo = s => { s = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^\d{1,8}$/.test(s) && +s ? s.padStart(8, '0') : /^[A-Z]{2}\d{6}$/.test(s) ? s : ''; };
const normName = s => ' ' + String(s || '').toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]+/g, ' ').replace(/\bLIMITED\b/g, 'LTD').replace(/\bPUBLIC LIMITED COMPANY\b/g, 'PLC')
  .replace(/\b(THE|COMPANY|CO)\b/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
const PC = /\b([A-PR-UWYZ][A-HK-Y]?\d[A-Z\d]?) ?(\d[ABD-HJLNP-UW-Z]{2})\b/;
const pcOf = s => { const m = String(s || '').toUpperCase().match(PC); return m ? m[1] + ' ' + m[2] : ''; };
const STATUS = {lsts_valid: 'Valid', lsts_curtailed: 'Curtailed', lsts_suspended: 'Suspended', lsts_revoked: 'Revoked', lsts_surrendered: 'Surrendered', lsts_terminated: 'Terminated', lsts_cns: 'Continuation not sought', lsts_consideration: 'Under consideration', lsts_granted: 'Granted'};

// ---------- the register, grouped by licence ----------
const files = fs.readdirSync(DIR).filter(f => /\.csv$/i.test(f));
if (!files.length) throw new Error(`no CSV files in ${DIR}/`);
const lic = new Map();
for (const file of files) {
  const rows = parseCsv(fs.readFileSync(path.join(DIR, file), 'utf8').replace(/^\uFEFF/, ''));
  const H = rows[0].map(h => h.trim()), col = n => H.indexOf(n);
  const C = Object.fromEntries(['GeographicRegion', 'LicenceNumber', 'LicenceType', 'OperatorName', 'OperatorType', 'CorrespondenceAddress', 'OCAddress', 'TransportManager', 'NumberOfVehiclesAuthorised',
    'NumberOfTrailersAuthorised', 'VehiclesSpecified', 'TrailersSpecified', 'LicenceStatus', 'ContinuationDate', 'CompanyRegNumber'].map(k => [k, col(k)]));
  if (C.LicenceNumber < 0) throw new Error(`${file}: no LicenceNumber column (${H.join(', ')})`);
  let n = 0;
  for (const r of rows.slice(1)) {
    const no = (r[C.LicenceNumber] || '').trim(); if (!no) continue;
    let L = lic.get(no);
    if (!L) lic.set(no, L = {no, type: (r[C.LicenceType] || '').trim(), status: STATUS[(r[C.LicenceStatus] || '').trim()] || (r[C.LicenceStatus] || '').replace(/^lsts_/, '').trim(),
      name: (r[C.OperatorName] || '').trim(), kind: (r[C.OperatorType] || '').trim(), coNo: normNo(r[C.CompanyRegNumber]), pc: pcOf(r[C.CorrespondenceAddress]),
      va: 0, ta: 0, vi: 0, ti: 0, cont: (r[C.ContinuationDate] || '').trim().slice(0, 10), area: (r[C.GeographicRegion] || '').trim(), oc: new Set(), tm: new Set()});
    L.va = Math.max(L.va, +r[C.NumberOfVehiclesAuthorised] || 0); L.ta = Math.max(L.ta, +r[C.NumberOfTrailersAuthorised] || 0);
    L.vi = Math.max(L.vi, +r[C.VehiclesSpecified] || 0); L.ti = Math.max(L.ti, +r[C.TrailersSpecified] || 0);
    const oc = pcOf(r[C.OCAddress]); if (oc) L.oc.add(oc);
    const tm = (r[C.TransportManager] || '').trim(); if (tm && !/^no transport manager$/i.test(tm)) L.tm.add(tm);
    n++;
  }
  log(`${file}: ${n} rows`);
}
log(`${lic.size} licences`);

// ---------- match to each site's firms ----------
const all = await sites();
const AT = new Date().toISOString().slice(0, 10);
for (const s of all) {
  const firms = readJson(path.join(s.data, 'firms.json'), []);
  const ns = new Set(firms.map(f => f.n)), byNamePc = new Map();
  for (const f of firms) { const pc = pcOf(f.addr && f.addr[4]); if (pc) byNamePc.set(normName(f.name) + '|' + pc, f.n); }
  const out = {};
  for (const L of lic.values()) {
    let n = L.coNo && ns.has(L.coNo) ? L.coNo : '';
    if (!n && !L.coNo && /company|llp|plc/i.test(L.kind) && L.pc) n = byNamePc.get(normName(L.name) + '|' + L.pc) || '';
    if (!n) continue;
    (out[n] ||= []).push([L.no, L.type, L.status, L.va, L.ta, L.vi, L.ti, L.cont, L.area, [...L.oc].slice(0, 30), L.tm.size]);
  }
  for (const n in out) out[n].sort((a, z) => z[3] - a[3]);
  const count = Object.keys(out).length;
  if (!count && !fs.existsSync(path.join(s.data, 'olic.json'))) { log(`${s.id}: no licences`); continue; }
  writeMap(path.join(s.data, 'olic.json'), {...out, '~': {at: AT}});
  log(`${s.id}: ${count} firms with an operator licence`);
}
