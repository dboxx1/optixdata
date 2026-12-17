// Puts what the API fill read (api-fill.yml: one artifact folder per site, fill-<site>/) into each site's data/.
// Charges, officers and insolvency replace the site's file: only the fill reads them. Accounts are merged: a year
// the nightly bulk files gave us in the meantime is kept, and the API adds the years we didn't have.
//
//   node tools/fill-merge.mjs <folder with fill-<site> folders>

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJson, writeMap } from './sites.mjs';

const dir = process.argv[2];
if (!dir || !fs.existsSync(dir)) { console.error('fill-merge: nothing to merge'); process.exit(0); }
for (const d of fs.readdirSync(dir).filter(d => d.startsWith('fill-'))) {
  const site = d.slice(5), src = path.join(dir, d), data = path.join(ROOT, 'sites', site, 'data');
  if (!fs.existsSync(data)) continue;
  const got = [];
  for (const f of ['charges.json', 'officers.json', 'insolvency.json']) {
    if (fs.existsSync(path.join(src, f))) { fs.copyFileSync(path.join(src, f), path.join(data, f)); got.push(f.replace('.json', '')); }
  }
  if (fs.existsSync(path.join(src, 'accounts.json'))) {
    const main = readJson(path.join(data, 'accounts.json'), {}), add = readJson(path.join(src, 'accounts.json'), {});
    let years = 0;
    for (const [n, by] of Object.entries(add)) for (const [y, row] of Object.entries(by)) {
      const m = (main[n] ||= {});
      if (!m[y]) years++;
      m[y] = {...row, ...(m[y] || {})};
    }
    writeMap(path.join(data, 'accounts.json'), Object.fromEntries(Object.entries(main).map(([n, by]) => [n, Object.fromEntries(Object.entries(by).sort())])));
    const seen = {...readJson(path.join(data, 'accounts-api.json'), {}), ...readJson(path.join(src, 'accounts-api.json'), {})};
    writeMap(path.join(data, 'accounts-api.json'), seen);
    if (fs.existsSync(path.join(src, 'accounts-reread.json'))) writeMap(path.join(data, 'accounts-reread.json'), {...readJson(path.join(data, 'accounts-reread.json'), {}), ...readJson(path.join(src, 'accounts-reread.json'), {})});
    got.push(`accounts (+${years} years)`);
  }
  console.error(`${site}: ${got.join(', ') || 'nothing'}`);
}
