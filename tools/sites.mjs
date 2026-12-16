// Which sites the data tools work on: every folder in sites/ with a site.config.mjs, or just the ones named with
// --site (comma-separated, or repeated). Each entry: {id, dir, data, cfg}.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSite } from '../engine/config.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const siteIds = () => fs.readdirSync(path.join(ROOT, 'sites')).filter(d => fs.existsSync(path.join(ROOT, 'sites', d, 'site.config.mjs'))).sort();

export async function sites(argv = process.argv.slice(2)) {
  const picked = argv.flatMap((a, i) => a === '--site' ? String(argv[i + 1] || '').split(',') : a.startsWith('--site=') ? a.slice(7).split(',') : []).filter(Boolean);
  const ids = picked.length ? picked : (process.env.SITES ? process.env.SITES.split(',') : siteIds());
  for (const id of ids) if (!siteIds().includes(id)) throw new Error(`no site "${id}" (sites: ${siteIds().join(', ')})`);
  return Promise.all(ids.map(async id => {
    const dir = path.join(ROOT, 'sites', id);
    // DATA_ROOT puts every site's data/ under another folder (tests): DATA_ROOT/<id>/data
    const data = process.env.DATA_ROOT ? path.join(path.resolve(process.env.DATA_ROOT), id, 'data') : path.join(dir, 'data');
    return {id, dir, data, cfg: await loadSite(path.join(dir, 'site.config.mjs'))};
  }));
}

// one record per line, so git diffs stay readable
export const writeList = (file, list) => fs.writeFileSync(file, '[\n' + list.map(x => JSON.stringify(x)).join(',\n') + (list.length ? '\n' : '') + ']\n');
export const writeMap = (file, map) => fs.writeFileSync(file, '{\n' + Object.keys(map).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(map[k])).join(',\n') + (Object.keys(map).length ? '\n' : '') + '}\n');
export const readJson = (file, fallback) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
