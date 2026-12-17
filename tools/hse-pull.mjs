// Health and Safety Executive enforcement notices (improvement and prohibition notices), from HSE's public register
// of notices in Great Britain, which keeps each notice for five years. Read in full each month, so a notice that has
// left the register leaves our pages too.
//
// The register names the recipient but gives no company number, so a notice is matched to a firm only when all of
// these hold:
//   - the recipient's name is exactly the firm's registered name (LTD and LIMITED counted the same), and no other firm
//     on the site has that name: Companies House doesn't allow two live companies the same name;
//   - the firm is active, was incorporated on or before the notice date, and already had that name on that date.
// Anything less certain is left out: a notice is a serious mark against a firm and must never land on the wrong one.
//
// Writes sites/<id>/data/hse.json: {n: [[notice no, type, date, local authority, main activity]], '~': {at, notices}}
//
//   node tools/hse-pull.mjs                 read the register and match
//   node tools/hse-pull.mjs --pages 3 --dry  first 3 pages, print matches, save nothing

import fs from 'node:fs';
import path from 'node:path';
import { sites, readJson, writeMap } from './sites.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const MAXP = +(opt('--pages') || 0) || Infinity, DRY = args.includes('--dry');
const UA = 'OptixDataBot/1.0 (+https://optixapi.com; HSE public register of notices, monthly)';
const API = 'https://notices.hse.gov.uk/api/GetNotices?noticetype=all&recipient=&noticesummary=&noticeno=&locationname=&dateissuedtype=&dateissuedfrom=&dateissuedto=&localauthority=&industry=&country=&mainactivity=&multiplesites=&fatality=&region=';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJson(url) {
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(url, {headers: {'User-Agent': UA, Accept: 'application/json'}});
      if (r.status === 429 || r.status >= 500) { await sleep(3000 * 2 ** i); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (i === 5) throw e; await sleep(3000 * 2 ** i); }
  }
  throw new Error(`gave up: ${url}`);
}
const iso = s => { const m = String(s || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
const normName = s => ' ' + String(s || '').toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]+/g, ' ').replace(/\bLIMITED\b/g, 'LTD').replace(/\bPUBLIC LIMITED COMPANY\b/g, 'PLC')
  .replace(/\b(THE|COMPANY|CO)\b/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
const isCompany = s => /\b(LTD|LIMITED|PLC|LLP|CIC)\b\.?\s*$/i.test(String(s || '').trim());

// ---------- the register ----------
const first = await getJson(API + '&page=1&includeTotal=1');
const total = first.totalRows || 0, pages = Math.min(MAXP, Math.ceil(total / 10));
log(`${total} notices on the register, ${pages} pages`);
const notices = [...(first.noticeData || [])];
for (let p = 2; p <= pages; p++) {
  const j = await getJson(API + `&page=${p}&includeTotal=0`);
  notices.push(...(j.noticeData || []));
  if (p % 250 === 0) log(`  page ${p}: ${notices.length} read`);
  await sleep(400);
}
log(`${notices.length} notices read`);
if (!DRY && notices.length < total * 0.9) throw new Error(`only ${notices.length} of ${total} notices read: not saving a partial register`);

// ---------- match, site by site ----------
for (const s of await sites()) {
  const firms = readJson(path.join(s.data, 'firms.json'), []);
  const byName = new Map();
  for (const f of firms) { const k = normName(f.name); byName.set(k, byName.has(k) ? null : f); } // null: a name two firms share
  const out = {};
  for (const x of notices) {
    if (!isCompany(x.defendant)) continue; // sole traders and partnerships aren't companies
    const f = byName.get(normName(x.defendant)), d = iso(x.offenceDate || x.noticeIssuedDate);
    if (!f || !d || !/^active/i.test(f.st || '')) continue;
    if (f.inc && f.inc > d) continue; // incorporated after the notice: a different company
    if ((f.prev || []).some(p => p.until && p.until > d)) continue; // it took this name after the notice
    (out[f.n] ||= []).push([String(x.noticeNo), String(x.noticeType || '').replace(/\s+notice$/i, ''), d, x.localAuthority || '', String(x.mainActivity || '').replace(/^\d+\s*-\s*/, '').slice(0, 80)]);
    if (DRY) log('  match', s.id, f.n, f.name, '|', x.noticeType, d);
  }
  for (const n in out) out[n].sort((a, z) => z[2].localeCompare(a[2]));
  log(`${s.id}: ${Object.keys(out).length} firms with notices (${Object.values(out).reduce((t, r) => t + r.length, 0)} notices)`);
  if (!DRY) writeMap(path.join(s.data, 'hse.json'), {...out, '~': {at: new Date().toISOString().slice(0, 10), notices: notices.length}});
}
