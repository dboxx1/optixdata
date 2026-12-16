// Pulls every site's firms out of the free Companies House bulk files in one pass.
//
// Companies: the monthly "Basic Company Data" file (about 5.5 million companies). Each site's config says who it keeps
// (match in sites/<id>/site.config.mjs):
//   - companies giving one of its SIC codes, or
//   - companies whose name matches its name pattern (if match.nameSic is set, only when the company's codes include
//     one of those, or it gives none), unless the name matches match.not, or
//   - LLPs (which can't file SIC codes) whose name matches.
// A company can be in more than one site.
// Owners: the "People with significant control" snapshot, cut down to those firms, current and ceased (for history).
//   Kept: kind, name, nature of control, date notified, date ceased. Not kept: dates of birth, nationality, addresses.
// Charges: how many secured charges each firm has registered, outstanding and satisfied (details: tools/charges-pull.mjs).
// Changes: each pull is compared with the last one and the differences are added to the site's data/events.json.
//
// Writes sites/<id>/data/firms.json, psc.json and source.json for each site.
//
//   node tools/ch-pull.mjs                         download whatever is new, for every site
//   node tools/ch-pull.mjs --site care,fire        only these sites
//   node tools/ch-pull.mjs --force                 download both files again
//   node tools/ch-pull.mjs --companies f.csv --psc f.jsonl   use local files (testing)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn, execFileSync } from 'node:child_process';
import { parse } from 'csv-parse';
import { sites, writeList, writeMap, readJson } from './sites.mjs';

const BASE = 'https://download.companieshouse.gov.uk/';
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const FORCE = args.includes('--force') || process.env.FORCE === '1';
const LOCAL_CO = opt('--companies'), LOCAL_PSC = opt('--psc');
const SITES = await sites(args);
for (const S of SITES) { fs.mkdirSync(S.data, {recursive: true}); S.src = readJson(path.join(S.data, 'source.json'), {}); S.firms = readJson(path.join(S.data, 'firms.json'), null); S.events = []; }
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ch-'));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function latest(page, re) {
  const res = await fetch(BASE + page);
  if (!res.ok) throw new Error(`${page}: HTTP ${res.status}`);
  const html = await res.text();
  const found = [...new Set([...html.matchAll(re)].map(m => m[0]))].sort();
  if (!found.length) throw new Error(`no matching file linked from ${page}`);
  return found.at(-1);
}

function download(file) {
  const dest = path.join(TMP, file);
  log('downloading', file);
  execFileSync('curl', ['-fsSL', '--retry', '4', '--retry-delay', '20', '-o', dest, BASE + file], { stdio: 'inherit' });
  log('downloaded', (fs.statSync(dest).size / 1e6).toFixed(0) + ' MB');
  return dest;
}

// a readable stream of the (single) file inside a zip, or of a plain file
function open(file) {
  if (!file.endsWith('.zip')) return fs.createReadStream(file);
  const p = spawn('unzip', ['-p', file], { stdio: ['ignore', 'pipe', 'inherit'] });
  p.on('exit', code => { if (code) { console.error('unzip exited', code); process.exit(1); } });
  return p.stdout;
}

const iso = d => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const clean = s => (s || '').replace(/\s+/g, ' ').trim();
const LLP = 'Limited Liability Partnership';

// why a company is in a site (sic, name or llp-name), or null if it isn't
function why(m, name, cat, sics) {
  if (sics.some(s => m.sic.includes(s))) return 'sic';
  if (!m.name.test(name) || (m.not && m.not.test(name))) return null;
  if (cat === LLP) return 'llp-name';
  if (m.nameSic && sics.length && !sics.some(s => m.nameSic.includes(s))) return null;
  return 'name';
}

async function companies(file) {
  const parser = open(file).pipe(parse({ columns: h => h.map(c => c.trim()), relax_column_count: true, relax_quotes: true, bom: true }));
  const lists = Object.fromEntries(SITES.map(S => [S.id, []]));
  let rows = 0, checked = false;
  for await (const r of parser) {
    if (!checked) {
      const need = ['CompanyName', 'CompanyNumber', 'CompanyCategory', 'CompanyStatus', 'IncorporationDate', 'SICCode.SicText_1', 'RegAddress.PostCode'];
      const miss = need.filter(k => !(k in r));
      if (miss.length) throw new Error('bulk file is missing columns: ' + miss.join(', '));
      checked = true;
    }
    if (++rows % 1e6 === 0) log(rows / 1e6 + 'm rows,', SITES.map(S => `${S.id} ${lists[S.id].length}`).join(', '));
    const name = clean(r.CompanyName).toUpperCase();
    const cat = clean(r.CompanyCategory);
    const sics = [1, 2, 3, 4].map(i => clean(r['SICCode.SicText_' + i]).match(/^(\d{5})\b/)?.[1]).filter(Boolean);
    const hits = SITES.map(S => [S, why(S.cfg.match, name, cat, sics)]).filter(([, w]) => w);
    if (!hits.length) continue;
    const prev = [];
    for (let i = 1; i <= 10; i++) {
      const pn = clean(r[`PreviousName_${i}.CompanyName`]);
      if (pn) prev.push({ name: pn, until: iso(clean(r[`PreviousName_${i}.CONDATE`])) });
    }
    const rec = {
      n: clean(r.CompanyNumber),
      name: clean(r.CompanyName),
      why: null,
      cat,
      st: clean(r.CompanyStatus),
      inc: iso(clean(r.IncorporationDate)),
      addr: ['RegAddress.AddressLine1', 'RegAddress.AddressLine2', 'RegAddress.PostTown', 'RegAddress.County', 'RegAddress.PostCode'].map(k => clean(r[k])),
      country: clean(r['RegAddress.Country']) || null,
      sic: sics,
      acc: { cat: clean(r['Accounts.AccountCategory']) || null, last: iso(clean(r['Accounts.LastMadeUpDate'])), due: iso(clean(r['Accounts.NextDueDate'])) },
      cs: { last: iso(clean(r.ConfStmtLastMadeUpDate)), due: iso(clean(r.ConfStmtNextDueDate)) },
      charges: +clean(r['Mortgages.NumMortOutstanding']) || 0,
      chT: +clean(r['Mortgages.NumMortCharges']) || 0,
      chS: (+clean(r['Mortgages.NumMortSatisfied']) || 0) + (+clean(r['Mortgages.NumMortPartSatisfied']) || 0),
      ...(prev.length ? { prev } : {}),
    };
    for (const [S, w] of hits) lists[S.id].push({...rec, why: w});
  }
  log(rows, 'rows read; kept', SITES.map(S => `${S.id} ${lists[S.id].length}`).join(', '));
  for (const k in lists) lists[k].sort((a, b) => a.n.localeCompare(b.n));
  return lists;
}

async function owners(file, numbers) {
  const want = new Set(numbers);
  const out = {};
  let lines = 0, kept = 0;
  const rl = readline.createInterface({ input: open(file), crlfDelay: Infinity });
  for await (const line of rl) {
    if (++lines % 2e6 === 0) log(lines / 1e6 + 'm owner lines,', kept, 'kept');
    const m = /^\{"company_number":"([A-Z0-9]+)"/.exec(line);
    if (!m || !want.has(m[1])) continue;
    let d;
    try { d = JSON.parse(line).data; } catch { continue; }
    if (!d) continue;
    const kind = String(d.kind || '').replace(/-person-with-significant-control$/, '').replace(/^persons-with-significant-control-/, '');
    const o = { kind };
    if (d.name) o.name = clean(d.name);
    if (d.statement) o.statement = d.statement;
    if (d.natures_of_control?.length) o.control = d.natures_of_control;
    if (d.notified_on) o.since = d.notified_on;
    if (d.identification?.registration_number) o.reg = clean(d.identification.registration_number);
    if (d.ceased_on) o.ceased = d.ceased_on; else if (d.ceased) o.ceased = true;
    (out[m[1]] ||= []).push(o);
    kept++;
  }
  log(lines, 'owner lines read,', kept, 'kept for', Object.keys(out).length, 'firms');
  return out;
}

// ---------- change log ----------
// one event per change: {d: date seen, n: company number, t: type, a: before, b: after}
const TODAY = new Date().toISOString().slice(0, 10);
let EVENTS = [];
const ev = (n, t, a, b) => EVENTS.push(Object.fromEntries(Object.entries({d: TODAY, n, t, a, b}).filter(([, v]) => v !== undefined && v !== null && v !== '')));
function diffFirms(prev, next) {
  const P = new Map(prev.map(f => [f.n, f]));
  const N = new Map(next.map(f => [f.n, f]));
  for (const [n, f] of N) {
    const o = P.get(n);
    if (!o) { ev(n, 'listed', undefined, f.name); continue; }
    if (o.name !== f.name) ev(n, 'renamed', o.name, f.name);
    if (o.st !== f.st) ev(n, 'status', o.st, f.st);
    if ((o.addr[4] || '') !== (f.addr[4] || '') || (o.addr[0] || '') !== (f.addr[0] || '')) ev(n, 'moved', [o.addr[2], o.addr[4]].filter(Boolean).join(' '), [f.addr[2], f.addr[4]].filter(Boolean).join(' '));
    if (o.acc.last !== f.acc.last && f.acc.last) ev(n, 'accounts', o.acc.last, f.acc.last);
    if (o.acc.cat !== f.acc.cat && f.acc.cat && o.acc.cat) ev(n, 'accounts-type', o.acc.cat, f.acc.cat);
    if (o.cs.last !== f.cs.last && f.cs.last) ev(n, 'statement', o.cs.last, f.cs.last);
    // charges: only once both pulls carry the totals (older pulls had the outstanding count only)
    if (o.chT != null && f.chT > o.chT) ev(n, 'charge-new', String(o.chT), String(f.chT));
    if (o.chS != null && f.chS > o.chS) ev(n, 'charge-satisfied', String(o.chS), String(f.chS));
    if ((o.sic || []).join() !== (f.sic || []).join()) ev(n, 'sic', (o.sic || []).join(' '), (f.sic || []).join(' '));
  }
  for (const [n, o] of P) if (!N.has(n)) ev(n, 'delisted', o.st, o.name);
  log('compared with the last pull:', EVENTS.length, 'changes so far');
}
function diffOwners(prev, next) {
  const key = o => (o.kind || '') + '|' + (o.name || o.statement || '');
  const cur = list => new Set((list || []).filter(o => !o.ceased).map(key));
  for (const n of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    const a = cur(prev[n]), b = cur(next[n]);
    for (const k of b) if (!a.has(k)) ev(n, 'owner-added', undefined, k.split('|')[1]);
    for (const k of a) if (!b.has(k)) ev(n, 'owner-removed', k.split('|')[1]);
  }
}


const coFile = LOCAL_CO ? path.basename(LOCAL_CO) : await latest('en_output.html', /BasicCompanyDataAsOneFile-\d{4}-\d{2}-\d{2}\.zip/g);
const coDue = SITES.filter(S => FORCE || LOCAL_CO || coFile !== S.src.companies || !S.firms);
if (coDue.length) {
  const lists = await companies(LOCAL_CO || download(coFile));
  for (const S of coDue) {
    const fresh = lists[S.id];
    if (S.firms && fresh.length < S.firms.length * 0.5) { log(`${S.id}: only ${fresh.length} firms, down from ${S.firms.length}: not saving`); continue; }
    EVENTS = S.events; if (S.firms) diffFirms(S.firms, fresh);
    S.firms = fresh; S.coChanged = true;
    writeList(path.join(S.data, 'firms.json'), fresh);
    Object.assign(S.src, { companies: coFile, companiesPulled: new Date().toISOString(), firms: fresh.length });
    const mb = fs.statSync(path.join(S.data, 'firms.json')).size / 1e6;
    if (mb > 80) log(`warning: ${S.id}/data/firms.json is ${mb.toFixed(0)} MB, close to GitHub's 100 MB file limit: narrow its match rules`);
  }
} else log('companies file unchanged:', coFile);

const pscDue = SITES.filter(S => S.firms && (FORCE || LOCAL_PSC || S.coChanged || !S.src.pscPulled || (Date.now() - Date.parse(S.src.pscPulled)) / 864e5 > 6.5));
if (pscDue.length) {
  const pscFile = LOCAL_PSC ? path.basename(LOCAL_PSC) : await latest('en_pscdata.html', /persons-with-significant-control-snapshot-\d{4}-\d{2}-\d{2}\.zip/g);
  const map = await owners(LOCAL_PSC || download(pscFile), pscDue.flatMap(S => S.firms.map(f => f.n)));
  for (const S of pscDue) {
    const mine = Object.fromEntries(S.firms.filter(f => map[f.n]).map(f => [f.n, map[f.n]]));
    const file = path.join(S.data, 'psc.json');
    EVENTS = S.events; if (fs.existsSync(file)) diffOwners(JSON.parse(fs.readFileSync(file, 'utf8')), mine);
    writeMap(file, mine);
    Object.assign(S.src, { psc: pscFile, pscPulled: new Date().toISOString(), firmsWithOwners: Object.keys(mine).length });
  }
} else log('owners pulled in the last week for every site: skipping');

for (const S of SITES) {
  if (S.events.length) {
    const file = path.join(S.data, 'events.json');
    writeList(file, [...readJson(file, []), ...S.events]);
    log(S.id + ':', S.events.length, 'changes logged');
  }
  if (S.firms) fs.writeFileSync(path.join(S.data, 'source.json'), JSON.stringify(S.src, null, 2) + '\n');
}
fs.rmSync(TMP, { recursive: true, force: true });
log('done', SITES.map(S => `${S.id}: ${S.firms ? S.firms.length : 0} firms`).join(', '));
