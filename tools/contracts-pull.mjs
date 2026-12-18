// Public sector contracts each firm has won, from the two official UK notice services, in OCDS:
//   Contracts Finder (England, lower-value contracts, 2015 on):  /Published/Notices/OCDS/Search?stages=award
//   Find a Tender (UK, higher-value contracts, 2021 on):          /api/1.0/ocdsReleasePackages?stages=award
// Neither can be searched by supplier, so this reads every award notice, month by month, and keeps the ones whose
// supplier is one of our firms:
//   - by Companies House number, when the notice gives one (GB-COH-..., or the supplier's identifier), or
//   - by the exact registered name AND the registered office postcode, when it doesn't.
// Nothing looser (no partial names), so a contract never lands on the wrong firm.
//
// Writes sites/<id>/data/contracts.json: {n: [[id, date, buyer, title, value, src, shared], ...]}, newest first
//   src: 'cf' Contracts Finder, 'ft' Find a Tender; shared: how many suppliers the award names (a framework place
//   or a shared lot: its value is for all of them, so the pages don't credit it to one firm)
// and state/contracts.json: how far each source has been read, so the next run carries on from there.
// Open Government Licence v3.0.
//
//   node tools/contracts-pull.mjs                       carry on from where the last run stopped (or start)
//   node tools/contracts-pull.mjs --full                read everything again from the start
//   node tools/contracts-pull.mjs --from 2026-11 --to 2026-12 --dry    one window, print matches, save nothing
// CONTRACTS_MINUTES (default 330) stops it cleanly before a job's time runs out; the next run carries on.

import fs from 'node:fs';
import path from 'node:path';
import { sites, readJson, writeMap, ROOT } from './sites.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const FULL = args.includes('--full'), DRY = args.includes('--dry');
const UNTIL = Date.now() + (+(process.env.CONTRACTS_MINUTES || 330)) * 60e3;
const UA = 'OptixDataBot/1.0 (+https://optixapi.com; public contracts for the UK industry directories)';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const STATE_FILE = path.join(ROOT, 'state', 'contracts.json');
const SRC = {
  cf: {start: '2015-01', url: (from, to) => `https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search?stages=award&limit=100&publishedFrom=${from}T00:00:00&publishedTo=${to}T00:00:00`},
  // Find a Tender's stage filter finds only some award notices (most Procurement Act notices since Feb 2025 aren't
  // matched by it), so it's read whole; releases without awards are passed over
  ft: {start: '2021-01', url: (from, to) => `https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?limit=100&updatedFrom=${from}T00:00:00&updatedTo=${to}T00:00:00`},
};

// ---------- our firms ----------
const all = await sites();
const byNo = new Map(), byNamePc = new Map();
const normNo = s => { s = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^\d{1,8}$/.test(s) ? s.padStart(8, '0') : /^[A-Z]{2}\d{6}$/.test(s) ? s : ''; };
const normName = s => ' ' + String(s || '').toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]+/g, ' ').replace(/\bLIMITED\b/g, 'LTD').replace(/\bPUBLIC LIMITED COMPANY\b/g, 'PLC')
  .replace(/\b(THE|COMPANY|CO)\b/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
const normPc = s => String(s || '').toUpperCase().replace(/\s+/g, '');
for (const s of all) {
  const firms = readJson(path.join(s.data, 'firms.json'), []);
  for (const f of firms) {
    (byNo.get(f.n) || byNo.set(f.n, new Set()).get(f.n)).add(s.id);
    const pc = normPc(f.addr && f.addr[4]);
    if (pc) byNamePc.set(normName(f.name) + '|' + pc, f.n);
  }
}
log(`${byNo.size} firms across ${all.length} sites`);

// ---------- reading ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJson(url) {
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(url, {headers: {'User-Agent': UA, Accept: 'application/json'}});
      if (r.status === 429 || r.status >= 500) { await sleep(Math.min(60e3, 2000 * 2 ** i)); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (i === 5) throw e; await sleep(2000 * 2 ** i); }
  }
  throw new Error(`gave up after repeated errors: ${url}`);
}
const months = (from, to) => { const out = []; let [y, m] = from.split('-').map(Number); const [ty, tm] = to.split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } } return out; };
const nextMonth = ym => { let [y, m] = ym.split('-').map(Number); m++; if (m > 12) { m = 1; y++; } return `${y}-${String(m).padStart(2, '0')}-01`; };
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
// Contracts Finder returns at most 1,200 releases for one search (newest first), so a window that comes back that
// full is read again in two halves, down to single days.
const CAP = 1100;
const skipped = [];
async function readWindow(src, from, to) {
  let url = SRC[src].url(from, to), pages = 0, rels = 0;
  const got = [];
  try {
    while (url) {
      const j = await getJson(url); pages++;
      got.push(...(j.releases || [])); rels += (j.releases || []).length;
      url = j.links && j.links.next && (j.releases || []).length ? j.links.next : null;
      await sleep(250);
    }
  } catch (e) {
    // a page that keeps failing (the service sometimes errors on one odd notice): read the window in smaller
    // pieces, and if a single day still fails, skip that day and say so rather than lose the whole run
    if (days(from, to) > 1) { const mid = addDays(from, Math.floor(days(from, to) / 2)); return (await readWindow(src, from, mid)) + (await readWindow(src, mid, to)); }
    log(`  ${src} ${from}: skipped (${e.message.slice(0, 80)}), ${rels} read before it failed`); skipped.push(`${src} ${from}`);
  }
  // (only Contracts Finder stops at 1,200; Find a Tender pages on to the end)
  if (src === 'cf' && rels >= CAP && days(from, to) > 1) {
    const mid = addDays(from, Math.floor(days(from, to) / 2));
    return (await readWindow(src, from, mid)) + (await readWindow(src, mid, to));
  }
  for (const rel of got) take(rel, src);
  return pages;
}

// a supplier's company number, from whichever field the notice put it in
function supplierNo(p) {
  const ids = [p.identifier, ...(p.additionalIdentifiers || [])].filter(Boolean);
  for (const x of ids) if (/COH/i.test(x.scheme || '') && normNo(x.id)) return normNo(x.id);
  const m = String(p.id || '').match(/GB-COH-([A-Z0-9]+)/i); if (m && normNo(m[1])) return normNo(m[1]);
  // Find a Tender gives the number as the identifier with no scheme: accept it only if it looks like one exactly
  for (const x of ids) if (!x.scheme && /^(\d{8}|[A-Z]{2}\d{6})$/.test(String(x.id || '').trim())) return String(x.id).trim();
  return '';
}

const found = {}; // site -> n -> Map(id -> row)
let seen = 0, kept = 0;
function take(rel, src) {
  const parties = rel.parties || [], P = new Map(parties.map(p => [p.id, p]));
  // (a few Find a Tender notices give names as lists or objects: always a plain string here)
  const str = v => Array.isArray(v) ? v.map(str).join(' ') : v && typeof v === 'object' ? String(v.name || v.text || v.en || Object.values(v)[0] || '') : String(v ?? '');
  const buyer = str((rel.buyer && rel.buyer.name) || (parties.find(p => (p.roles || []).includes('buyer')) || {}).name || '');
  const title = str((rel.tender && rel.tender.title) || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  for (const a of rel.awards || []) {
    if (a.status && /cancelled|unsuccessful/i.test(a.status)) continue;
    const sups = a.suppliers || []; seen++;
    const con = (rel.contracts || []).filter(c => c.awardID === a.id);
    const value = (a.value && a.value.amount) ?? (con.length ? con.reduce((s, c) => s + ((c.value && c.value.amount) || 0), 0) || null : null) ?? (sups.length === 1 && rel.tender && rel.tender.value ? rel.tender.value.amount : null);
    const date = String(a.date || (con[0] && (con[0].dateSigned || con[0].date)) || rel.date || '').slice(0, 10);
    for (const s of sups) {
      const p = P.get(s.id) || s;
      let n = supplierNo(p);
      if (!n || !byNo.has(n)) {
        const pc = normPc(p.address && p.address.postalCode);
        n = pc ? byNamePc.get(normName((p.identifier && p.identifier.legalName) || p.name || s.name) + '|' + pc) || '' : '';
      }
      if (!n || !byNo.has(n)) continue;
      // titles sometimes carry a person's name (car lease notices: "Driver Name: ..."), which is cut off
      const t = str(a.title || title).replace(/\s+/g, ' ').replace(/\s*[-:|,]?\s*(driver|employee|staff|user)( name)?\s*:.*$/i, '').trim().slice(0, 200);
      const row = [a.id, date, buyer.slice(0, 120), t, value == null || value <= 1 ? null : Math.round(value), src, sups.length > 1 ? sups.length : 0];
      for (const site of byNo.get(n)) { ((found[site] ||= {})[n] ||= new Map()).set(a.id, row); }
      kept++;
      if (DRY) log('  match', n, src, date, value, buyer.slice(0, 40), '|', row[3].slice(0, 60));
    }
  }
}

const state = FULL ? {} : readJson(STATE_FILE, {});
const nowYm = new Date().toISOString().slice(0, 7);
let stopped = false;
for (const [src, S] of Object.entries(SRC)) {
  // carry on from the last month read in full (read it again, notices are added late), else from the start
  const from = opt('--from') || (state[src] ? state[src].slice(0, 7) : S.start), to = opt('--to') || nowYm;
  for (const ym of months(from, to)) {
    if (Date.now() > UNTIL) { stopped = true; break; }
    let pages = 0;
    for (let d = ym + '-01', end = nextMonth(ym); d < end; d = addDays(d, 7)) { const e = addDays(d, 7) < end ? addDays(d, 7) : end; pages += await readWindow(src, d, e); }
    log(`${src} ${ym}: ${pages} pages, ${seen} awards read, ${kept} matched so far`);
    if (!DRY && ym < nowYm) state[src] = ym; // a finished month; the current one is read again next time
  }
  if (stopped) break;
}

if (DRY) { log('dry run: nothing saved'); process.exit(0); }
// merge with what each site already has, newest first; the same contract published on both services is kept once
const key = r => [String(r[2] ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30), r[4] ?? '', String(r[3] ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40)].join('|');
for (const s of all) {
  const file = path.join(s.data, 'contracts.json');
  const had = FULL ? {} : readJson(file, {});
  const add = found[s.id] || {};
  const out = {};
  for (const n of new Set([...Object.keys(had), ...Object.keys(add)])) {
    if (!byNo.has(n) || !byNo.get(n).has(s.id)) continue; // a firm no longer on this site
    const m = new Map((had[n] || []).map(r => [r[0], r]));
    for (const [id, r] of add[n] || []) m.set(id, r);
    const seenK = new Set(), rows = [...m.values()].sort((a, z) => z[1].localeCompare(a[1]) || (a[5] === 'ft' ? -1 : 1))
      .filter(r => { const k = key(r); if (seenK.has(k)) return false; seenK.add(k); return true; });
    if (rows.length) out[n] = rows;
  }
  writeMap(file, out);
  log(`${s.id}: ${Object.keys(out).length} firms with contracts (${Object.values(out).reduce((t, r) => t + r.length, 0)} awards)`);
}
fs.mkdirSync(path.dirname(STATE_FILE), {recursive: true});
fs.writeFileSync(STATE_FILE, JSON.stringify({...state, at: new Date().toISOString().slice(0, 10), skipped: [...new Set([...(state.skipped || []), ...skipped])].slice(-200)}, null, 1) + '\n');
log(stopped ? 'stopped for time: run again to carry on' : 'done');
