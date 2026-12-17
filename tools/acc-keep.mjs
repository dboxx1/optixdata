// Keeps what this job read: adds every year and figure in <from> that <into> lacks (never replaces a figure).
// Used by the fill workflow before a reader takes the latest data/accounts.json from main.
//   node tools/acc-keep.mjs /tmp/mine.json sites/fire/data/accounts.json
import fs from 'node:fs';
import { saveMap } from './ch-api.mjs';
const [from, into] = process.argv.slice(2);
const a = JSON.parse(fs.readFileSync(from, 'utf8')), b = fs.existsSync(into) ? JSON.parse(fs.readFileSync(into, 'utf8')) : {};
let added = 0;
for (const [n, by] of Object.entries(a)) for (const [d, r] of Object.entries(by)) {
  const m = ((b[n] ||= {})[d] ||= {});
  for (const [k, v] of Object.entries(r)) if (m[k] === undefined) { m[k] = v; added++; }
}
saveMap(into, Object.fromEntries(Object.entries(b).map(([n, by]) => [n, Object.fromEntries(Object.entries(by).sort())])));
console.error(`kept ${added} figures this job read`);
