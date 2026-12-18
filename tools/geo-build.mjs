// Builds engine/src/geo.json: postcode sector and district centre points and place names, from the ONS Postcode
// Directory and OS Open Names (OGL v3) as bundled in the npm package uk-address-lookup@0.1.0 (data/uk-address.json.gz).
//   npm pack uk-address-lookup@0.1.0 (in an empty folder), untar, then:
//   node --max-old-space-size=6000 tools/geo-build.mjs <that folder>/package/data/uk-address.json.gz engine/src/geo.json
import fs from 'node:fs';
import zlib from 'node:zlib';
const [src, ...outs] = process.argv.slice(2);
const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(src)).toString('utf8'));
console.log('keys', Object.keys(raw), 'postcodes', raw.postcodes.length, 'sample', JSON.stringify(raw.postcodes[0]), 'generated', raw.generated);
const acc = (m, k, lat, lng) => { const e = m.get(k) || [0, 0, 0, 0, 0]; e[0] += lat; e[1] += lng; e[2]++; e[3] += lat * lat; e[4] += lng * lng; m.set(k, e); };
const sd = e => Math.sqrt(Math.max(0, e[3] / e[2] - (e[0] / e[2]) ** 2) + Math.max(0, e[4] / e[2] - (e[1] / e[2]) ** 2) * 0.36); // degrees, longitude scaled for the UK
const S = new Map(), O = new Map();
for (const [pc, lat, lng] of raw.postcodes) {
  if (typeof lat !== 'number' || typeof lng !== 'number' || !lat || lat > 61 || lat < 49) continue; // no location or outside the UK grid
  const p = String(pc).toUpperCase().replace(/\s+/g, ' ').trim(); const m = p.match(/^([A-Z]{1,2}\d[A-Z\d]?) (\d)[A-Z]{2}$/); if (!m) continue;
  acc(S, m[1] + ' ' + m[2], lat, lng); acc(O, m[1], lat, lng);
}
// places: each town or district name from OS Open Names, at the middle of the postcodes on its streets (the biggest of
// any that share a name), kept when it has 25 or more postcodes
const T = new Map();
for (const [pc, lat, lng, sids] of raw.postcodes) {
  if (typeof lat !== 'number' || !lat || lat > 61 || lat < 49 || !Array.isArray(sids)) continue;
  const seen = new Set();
  for (const sid of sids) { const st = raw.streets[sid]; if (!st) continue; const ti = st[1]; if (ti >= 0 && !seen.has(ti)) { seen.add(ti); acc(T, ti, lat, lng); } }
}
const P = new Map();
for (const [ti, e] of T) { const name = String(raw.towns[ti] || '').trim(); if (!name || e[2] < 25 || sd(e) > 0.06) continue; /* names shared by places far apart (Newport, Preston) are left to the firms' own towns */ const k = name.toLowerCase(); const o = P.get(k); if (!o || o[1][2] < e[2]) P.set(k, [name, e]); }
const fix = m => Object.fromEntries([...m].sort((a, z) => a[0].localeCompare(z[0])).map(([k, [a, b, n]]) => [k, [+(a / n).toFixed(3), +(b / n).toFixed(3)]]));
const out = {v: 1, src: 'ONS Postcode Directory and OS Open Names ' + (raw.generated || ''), o: fix(O), s: fix(S), t: Object.fromEntries([...P.values()].sort((a, z) => a[0].localeCompare(z[0])).map(([n, [a, b, c]]) => [n, [+(a / c).toFixed(3), +(b / c).toFixed(3)]]))};
const txt = JSON.stringify(out);
for (const f of outs) fs.writeFileSync(f, txt);
console.log('places', Object.keys(out.t).length, 'Preston', out.t.Preston, 'Fulwood', out.t.Fulwood, 'Newport', out.t.Newport, 'London', out.t.London, 'Leeds', out.t.Leeds, 'districts', O.size, 'sectors', S.size, 'bytes', txt.length, 'PR1', out.o.PR1, 'PR1 1', out.s['PR1 1'], 'SW20 8', out.s['SW20 8'], 'BT1', out.o.BT1, 'ZE1', out.o.ZE1);
