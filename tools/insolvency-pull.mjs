// Reads insolvency cases (liquidation, administration, voluntary arrangements, receivership) from the Companies House
// API for firms whose register status says they're in one. Kept: each case's type and its dates (petitioned, wound up,
// administration started or ended, due to be dissolved, ...). Not kept: the insolvency practitioners, who are named
// people acting in a role (the same rule as the charges holders).
//
// Due: firms in an insolvency status never read, or whose status has changed since, or read over 60 days ago.
//
//   CH_API_KEY_FIRE=... node tools/insolvency-pull.mjs --site fire --minutes 10

import path from 'node:path';
import { sites, readJson } from './sites.mjs';
import { keyFor, log, client, deadline, saveMap, TODAY, API } from './ch-api.mjs';

const args = process.argv.slice(2);
const MAX = +(args[args.indexOf('--max') + 1] || 0) || Infinity;
const STOP = deadline(args);
const old = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
const IN = f => f.st && !/^Active$|^Dissolved|^Closed|^Converted/i.test(f.st) && !/Proposal to Strike off/i.test(f.st);

for (const S of await sites(args)) {
  const key = keyFor(S.id);
  if (!key) { log(S.id + ': no API key, skipping insolvency'); continue; }
  const api = client(key);
  const FILE = path.join(S.data, 'insolvency.json');
  const have = readJson(FILE, {});
  const firms = readJson(path.join(S.data, 'firms.json'), []).filter(IN);
  const due = firms.filter(f => !have[f.n] || have[f.n].st !== f.st || have[f.n].at < old).slice(0, MAX);
  log(`${S.id}: ${firms.length} firms in an insolvency status, ${due.length} to read`);
  let done = 0;
  try {
    for (const f of due) {
      if (Date.now() > STOP) { log('time is up: the rest wait for the next run'); break; }
      const j = await api.json(`${API}/company/${f.n}/insolvency`);
      have[f.n] = { at: TODAY, st: f.st, c: ((j && j.cases) || []).map(c => [c.type || '', (c.dates || []).map(d => [d.type || '', d.date || null])]) };
      if (++done % 200 === 0) { log(done, 'read'); saveMap(FILE, have); }
    }
  } finally { saveMap(FILE, have); }
  log(`${S.id}: done, ${done} firms read, ${Object.keys(have).length} on file`);
}
