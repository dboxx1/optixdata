// Fills in accounts the bulk files haven't given us, from the Companies House API (filing history + document API):
// for active firms that file accounts but whose latest year isn't in data/accounts.json yet. Reads each firm's two
// latest electronically filed accounts; each holds this year and last year, so that's three or four years of
// figures. PDF and paper accounts are skipped. Bigger firms first. Figures the bulk files gave us are never replaced.
// Remembers which firms it has checked (data/accounts-api.json), so each firm is looked at once per new filing.
//
//   CH_API_KEY_FIRE=... node tools/accounts-api.mjs --site fire --minutes 30
//   CH_API_KEY_FIRE=... node tools/accounts-api.mjs --site fire --max 20          (testing)
//   CH_API_KEY_FIRE=... node tools/accounts-api.mjs --site fire --reread          read again the accounts of firms that
//     file full accounts (or large firms' reports), for the lines and the energy and carbon figures added to the reader
//     since (ACC_VER); only figures we don't have yet are added. Remembered in data/accounts-reread.json.

import path from 'node:path';
import { sites, readJson } from './sites.mjs';
import { parseIx, ACC_VER } from './accounts-pull.mjs';
import { keyFor, log, client, deadline, saveMap, API } from './ch-api.mjs';

const args = process.argv.slice(2);
const MAX = +(args[args.indexOf('--max') + 1] || 0) || Infinity;
const STOP = deadline(args);
const REREAD = args.includes('--reread');
// full accounts: the profit and loss account is there, so the newer lines may be too
const FULL = ['turn', 'gross', 'op', 'pbt', 'staff', 'admin', 'cos'];
const SIZE = {GROUP:6, FULL:5, MEDIUM:4, SMALL:3, 'AUDITED ABRIDGED':3, 'UNAUDITED ABRIDGED':2, 'TOTAL EXEMPTION FULL':2, 'TOTAL EXEMPTION SMALL':2, 'MICRO ENTITY':1};
const size = f => SIZE[(f.acc?.cat || '').toUpperCase()] || 0;

for (const S of await sites(args)) {
  const key = keyFor(S.id);
  if (!key) { log(S.id + ': no API key, skipping accounts'); continue; }
  const api = client(key);
  const FILE = path.join(S.data, 'accounts.json'), SEEN = path.join(S.data, 'accounts-api.json');
  const accts = readJson(FILE, {}), seen = readJson(SEEN, {});
  const RR = path.join(S.data, 'accounts-reread.json'), rr = readJson(RR, {});
  const big = new Set(Object.keys(readJson(path.join(S.data, 'bigfirm.json'), {n:{}}).n || {}));
  const firms = readJson(path.join(S.data, 'firms.json'), []);
  const due = (REREAD
    ? firms.filter(f => /^Active/.test(f.st) && f.acc?.last && (rr[f.n] || 0) < ACC_VER && (big.has(f.n) || Object.values(accts[f.n] || {}).some(r => FULL.some(k => r[k] != null))))
    : firms.filter(f => /^Active/.test(f.st) && f.acc?.last && !/DORMANT|NO ACCOUNTS/i.test(f.acc.cat || '') && !(accts[f.n] && accts[f.n][f.acc.last]) && seen[f.n] !== f.acc.last))
    .sort((a, z) => size(z) - size(a) || a.n.localeCompare(z.n)).slice(0, MAX);
  log(`${S.id}: ${due.length} firms ${REREAD ? 'whose full accounts to read again' : 'whose latest accounts we don\'t have'}`);

  // the content link redirects to a signed storage address, fetched without our key
  async function doc(meta) {
    const r = await api.raw(meta.replace(/\/$/, '') + '/content', { Accept: 'application/xhtml+xml' });
    if ([301, 302, 307].includes(r.status)) {
      const s = await fetch(r.headers.get('location'));
      return s.ok && /html|xml/.test(s.headers.get('content-type') || '') ? s.text() : null;
    }
    return r.ok && /html|xml/.test(r.headers.get('content-type') || '') ? r.text() : null;
  }
  const merge = (n, got) => { for (const [d, r] of Object.entries(got)) { const m = (accts[n] ||= {}); m[d] = {...r, ...(m[d] || {})}; } };
  const save = () => { saveMap(FILE, Object.fromEntries(Object.entries(accts).map(([n, by]) => [n, Object.fromEntries(Object.entries(by).sort())]))); if (REREAD) saveMap(RR, rr); else saveMap(SEEN, seen); };

  let done = 0, docs = 0, pdf = 0;
  try {
    for (const f of due) {
      if (Date.now() > STOP) { log('time is up: the rest wait for the next run'); break; }
      const j = await api.json(`${API}/company/${f.n}/filing-history?category=accounts&items_per_page=6`);
      const items = ((j && j.items) || []).filter(x => /^AA/.test(x.type || '') && x.links?.document_metadata).slice(0, 2);
      for (const it of items) {
        try { const html = await doc(it.links.document_metadata); if (html) { merge(f.n, parseIx(html)); docs++; } else pdf++; }
        catch (e) { log(f.n, 'document failed:', String(e).slice(0, 80)); }
      }
      if (REREAD) rr[f.n] = ACC_VER; else seen[f.n] = f.acc.last;
      if (++done % 200 === 0) { log(done, 'firms,', docs, 'accounts read,', pdf, 'PDF or paper'); save(); }
    }
  } finally { save(); }
  log(`${S.id}: done, ${done} firms checked, ${docs} accounts read, ${pdf} PDF or paper`);
}
