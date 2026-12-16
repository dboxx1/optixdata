// Builds one directory site.
//   node build.mjs --site care              -> sites/care/dist/     (production: clean URLs)
//   node build.mjs --site care --preview    -> sites/care/preview/  (relative links, for a claude.ai preview)
//   node build.mjs --site care --snapshot   -> sites/care/data/snapshots/YYYY-MM.json (this month's Index figures)
//   node build.mjs --config path/to/site.config.mjs [--dir folder]   build a site kept elsewhere (the parity test)
// The engine (engine/site.mjs) is shared: this fills its wording tokens from the site's config, writes the result
// to engine/.gen/<id>/, and runs it from the site's folder, so data/ and dist/ are the site's own.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadSite, fill } from './engine/config.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const id = opt('--site') || process.env.SITE;
const cfgFile = path.resolve(opt('--config') || path.join(ROOT, 'sites', id || '', 'site.config.mjs'));
if (!fs.existsSync(cfgFile)) { console.error(`No site config at ${cfgFile}. Sites: ${fs.readdirSync(path.join(ROOT, 'sites')).join(', ')}`); process.exit(1); }
const siteDir = path.resolve(opt('--dir') || path.dirname(cfgFile));
const site = await loadSite(cfgFile);
site.engineDir = path.join(ROOT, 'engine');
globalThis.__SITE__ = site;

// no data yet (the first Companies House pull hasn't run): publish a holding page so the deploy still works
const firmsFile = path.join(siteDir, 'data', 'firms.json');
const empty = !fs.existsSync(firmsFile) || JSON.parse(fs.readFileSync(firmsFile, 'utf8')).length === 0;
if (empty && args.includes('--snapshot')) { console.log(`${site.id}: no data yet, no snapshot`); process.exit(0); }
if (empty) {
  const out = path.join(siteDir, args.includes('--preview') ? 'preview' : 'dist');
  fs.rmSync(out, {recursive: true, force: true}); fs.mkdirSync(out, {recursive: true});
  const t = site.t;
  fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${site.name}: every UK ${t.firm} on Companies House</title><meta name="robots" content="noindex"><style>body{font:16px/1.6 Inter,system-ui,sans-serif;color:#18181b;margin:0;display:grid;place-items:center;min-height:100vh;background:#fafafa}main{max-width:560px;padding:32px}h1{font-size:28px;letter-spacing:-.02em;margin:0 0 8px}p{color:#52525b}i{display:inline-block;width:12px;height:12px;border-radius:50%;background:${site.color};margin-right:8px}</style></head><body><main><h1><i></i>${site.name}</h1><p>Every UK ${t.firm} on the Companies House register, with owners, accounts and checks. Coming soon.</p><p><a href="mailto:${site.email}">${site.email}</a></p></main></body></html>\n`);
  fs.writeFileSync(path.join(out, '404.html'), fs.readFileSync(path.join(out, 'index.html')));
  console.log(`${site.id}: no data yet, wrote a holding page to ${path.relative(ROOT, out)}/`);
  process.exit(0);
}

const gen = path.join(ROOT, 'engine', '.gen', site.id);
fs.mkdirSync(gen, {recursive: true});
for (const f of ['site.mjs', 'badge.mjs', 'src/search-page.mjs']) fs.writeFileSync(path.join(gen, path.basename(f)), fill(fs.readFileSync(path.join(ROOT, 'engine', f), 'utf8'), site.t, f));
process.chdir(siteDir);
await import(pathToFileURL(path.join(gen, 'site.mjs')).href);
