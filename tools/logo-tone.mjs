// Reads each firm's logo once and records what kind of image it is, so the pages can show every logo in both
// light and dark mode (data/web.json: lt, and ltu, the logo address it was read for; a new logo is read again):
//   d  dark ink on a transparent background         l  light (white or pale) ink on a transparent background
//   m  mixed: dark parts and white parts that sit straight on the background (made for a dark header)
//   w  drawn on its own light background (a box)    k  drawn on its own dark background
//   o  drawn on its own coloured background         x  couldn't be read (an .ico, a broken link, a page)
// ltv is the version of these rules a logo was read with: logos read before 'm' existed are read again.
// The logo is fetched from the firm's site, shrunk and measured, and nothing of it is kept.
//
//   npm i --no-save sharp && WEB_FILE=sites/care/data/web.json node tools/logo-tone.mjs   (the website job runs it per site)
//   node tools/logo-tone.mjs --max 20 --dry                       (testing: print, don't save)

import fs from 'node:fs';
import sharp from 'sharp';

const args = process.argv.slice(2);
const MAX = +(args[args.indexOf('--max') + 1] || 0) || Infinity, DRY = args.includes('--dry');
const FILE = process.env.WEB_FILE || 'data/web.json';
const UA = 'Mozilla/5.0 (compatible; directory-logo-check)';
const LTV = 2; // version of the rules below: raise it to read again the logos an older version called d
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);

export async function toneOf(buf) {
  const {data, info} = await sharp(buf, {density: 96, animated: false, failOn: 'none'})
    .resize(120, 120, {fit: 'inside'}).ensureAlpha().raw().toBuffer({resolveWithObject: true});
  const {width: w, height: h} = info, n = w * h;
  let clear = 0, ink = 0, white = 0, lumSum = 0, rim = 0, rimWhite = 0;
  const lumAt = i => (0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) / 255;
  const see = i => data[i * 4 + 3] >= 128;
  for (let i = 0; i < n; i++) {
    if (!see(i)) { clear++; continue; }
    const lum = lumAt(i), x = i % w, y = (i / w) | 0;
    ink++; lumSum += lum; if (lum > 0.86) white++;
    // ink that touches the transparent background: what you actually see against the page
    if ((x > 0 && !see(i - 1)) || (x < w - 1 && !see(i + 1)) || (y > 0 && !see(i - w)) || (y < h - 1 && !see(i + w))) { rim++; if (lum > 0.86) rimWhite++; }
  }
  if (!ink) return 'x';
  // mostly transparent: the ink decides. White (or pale) ink is a logo made for dark headers; white parts that sit
  // straight on the background next to dark parts make a mixed logo. White filling enclosed by dark ink is fine.
  if (clear / n >= 0.1) {
    const onBg = rim ? rimWhite / rim : 0;
    if (white / ink > 0.5 || lumSum / ink > 0.62 || onBg > 0.6) return 'l';
    return onBg > 0.15 ? 'm' : 'd';
  }
  // opaque: the colour round the edge is its background
  let edge = 0, el = 0;
  for (let x = 0; x < w; x++) for (const y of [0, 1, h - 2, h - 1]) { const i = (y * w + x) * 4; el += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255; edge++; }
  for (let y = 2; y < h - 2; y++) for (const x of [0, 1, w - 2, w - 1]) { const i = (y * w + x) * 4; el += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255; edge++; }
  const bg = el / edge;
  return bg >= 0.8 ? 'w' : bg <= 0.3 ? 'k' : 'o';
}

async function fetchImage(url) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetch(url, {headers: {'User-Agent': UA, Accept: 'image/avif,image/webp,image/svg+xml,image/*;q=0.8,*/*;q=0.5'}, signal: ac.signal, redirect: 'follow'});
    if (!r.ok) return null;
    const len = +r.headers.get('content-length') || 0; if (len > 4e6) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length > 4e6 ? null : buf;
  } catch { return null; } finally { clearTimeout(t); }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const web = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const due = Object.entries(web).filter(([, r]) => r.logo && /^https?:\/\//.test(r.logo) && (r.ltu !== r.logo || (r.lt === 'd' && (r.ltv || 1) < LTV))).slice(0, MAX);
  log(`${due.length} logos to read`);
  const count = {}; let next = 0;
  await Promise.all(Array.from({length: 12}, async () => {
    while (next < due.length) {
      const [n, r] = due[next++];
      const buf = await fetchImage(r.logo);
      let lt = 'x'; if (buf) { try { lt = await toneOf(buf); } catch { lt = 'x'; } }
      count[lt] = (count[lt] || 0) + 1;
      if (DRY) console.log(lt, r.logo); else { r.lt = lt; r.ltu = r.logo; r.ltv = LTV; }
    }
  }));
  log('done:', JSON.stringify(count));
  if (!DRY) fs.writeFileSync(FILE, '{\n' + Object.keys(web).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(web[k])).join(',\n') + '\n}\n');
}
