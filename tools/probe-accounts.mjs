// One-off probe: which tags big firms' iXBRL accounts actually use, for the energy and carbon (SECR) figures and the
// profit and loss lines. Reads the latest electronically filed accounts of up to --max large firms across all sites
// and prints every concept seen, how many filings use it, its units and any dimensions.
//
//   CH_API_KEY=... node tools/probe-accounts.mjs --max 160 > probe.txt

import fs from 'node:fs';
import path from 'node:path';
import { sites, readJson } from './sites.mjs';
import { client, log, API } from './ch-api.mjs';

const args = process.argv.slice(2);
const MAX = +(args[args.indexOf('--max') + 1] || 160);
const key = process.env.CH_API_KEY_PROBE || process.env.CH_API_KEY || '';
if (!key) { console.error('no key'); process.exit(1); }
const api = client(key);

// large firms first: ones that file payment practices reports (only large firms must), then the biggest turnovers
const pick = new Map();
for (const S of await sites([])) {
  const big = readJson(path.join(S.data, 'bigfirm.json'), {n:{}}).n || {};
  const acc = readJson(path.join(S.data, 'accounts.json'), {});
  for (const n of Object.keys(big)) pick.set(n, Infinity);
  for (const [n, ys] of Object.entries(acc)) { const t = Math.max(0, ...Object.values(ys).map(r => r.turn || 0)); if (t > 20e6 && !pick.has(n)) pick.set(n, t); }
}
const only = args.indexOf('--firms') >= 0 ? args[args.indexOf('--firms') + 1].split(',') : null;
const firms = only || [...pick.keys()].sort(() => Math.random() - .5).slice(0, MAX);
log(firms.length, 'firms to read of', pick.size);

const seen = new Map(); // concept -> {n, units:Set, dims:Set, sample}
let read = 0, pdf = 0, withSecr = 0, textSecr = 0;
const SECR = /emission|greenhouse|energy|scope\s?[123]|intensity|carbon|co2|kwh|tonne/i;
for (const n of firms) {
  try {
    const j = await api.json(`${API}/company/${n}/filing-history?category=accounts&items_per_page=4`);
    const it = ((j && j.items) || []).find(x => /^AA/.test(x.type || '') && x.links?.document_metadata);
    if (!it) continue;
    const r = await api.raw(it.links.document_metadata.replace(/\/$/, '') + '/content', { Accept: 'application/xhtml+xml' });
    let html = null;
    if ([301, 302, 307].includes(r.status)) { const s = await fetch(r.headers.get('location')); if (s.ok && /html|xml/.test(s.headers.get('content-type') || '')) html = await s.text(); }
    else if (r.ok && /html|xml/.test(r.headers.get('content-type') || '')) html = await r.text();
    if (!html) { pdf++; continue; }
    read++;
    const ctx = {};
    for (const m of html.matchAll(/<(?:[\w-]+:)?context\b[^>]*\bid\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?context>/gi))
      ctx[m[1]] = [...m[2].matchAll(/<(?:[\w-]+:)?explicitMember\b[^>]*\bdimension\s*=\s*"([^"]+)"[^>]*>\s*([^<\s]+)\s*</gi)].map(d => d[1].split(':').pop() + '=' + d[2].split(':').pop()).join('&');
    const names = new Set(); let secr = false;
    for (const m of html.matchAll(/<ix:(nonFraction|nonNumeric)\b([^>]*)>([\s\S]*?)<\/ix:\1>/gi)) {
      const name = ((m[2].match(/\bname\s*=\s*"([^"]+)"/i) || [])[1] || '');
      const short = name.split(':').pop(), cref = (m[2].match(/\bcontextRef\s*=\s*"([^"]+)"/i) || [])[1], unit = (m[2].match(/\bunitRef\s*=\s*"([^"]+)"/i) || [])[1];
      const isSecr = SECR.test(short);
      if (m[1].toLowerCase() === 'nonnumeric' && !isSecr) continue;
      if (isSecr) secr = true;
      const k = (isSecr ? 'SECR ' : '') + name;
      const e = seen.get(k) || {n:0, units:new Set(), dims:new Set(), sample:''};
      if (!names.has(k)) { e.n++; names.add(k); }
      if (unit) e.units.add(unit); if (ctx[cref]) e.dims.add(ctx[cref]);
      if (!e.sample) e.sample = m[3].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) + ' [' + n + ']';
      seen.set(k, e);
    }
    if (secr) withSecr++;
    const plain = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
    const at = plain.search(/streamlined energy|energy and carbon|greenhouse gas emissions|tCO2e|tCO₂e/i);
    if (at >= 0) { textSecr++; if (textSecr <= 25) console.log('TEXT', n, plain.slice(Math.max(0, at - 100), at + 1400)); }
  } catch (e) { log(n, String(e).slice(0, 100)); }
}
console.log(`read ${read} iXBRL accounts, ${pdf} PDF or paper, ${withSecr} with energy or carbon tags, ${textSecr} with an energy and carbon section in the text`);
for (const [k, e] of [...seen].sort((a, z) => (z[0].startsWith('SECR') - a[0].startsWith('SECR')) || z[1].n - a[1].n))
  if (k.startsWith('SECR') || e.n >= (only ? 1 : 3)) console.log(String(e.n).padStart(4), k, '|', [...e.units].join(','), '|', [...e.dims].slice(0, only ? 12 : 4).join(' ; '), '|', e.sample);
