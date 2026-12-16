// Lays out static firm pages with src/fx.js in a worker thread (see fxPool in site.mjs).
// The layout makes lots of short-lived DOM objects; in the main thread, where the whole site's data lives, collecting
// them meant multi-second pauses. Here the heap is small, and one worker runs on each CPU.
// workerData: {fxSrc: fx.js with the site's wording filled in, fxbind: the browser half of fx.js, as a script}
// Each message: {p, html, i0, i1, ctx, scores: {slug: score} for the nearby firms, title, desc (both HTML-escaped)}
import { parentPort, workerData } from 'node:worker_threads';
import { parseHTML } from 'linkedom';

// the same layout in-process (FX_WORKERS=0), or in a worker
export function makeLayout(fxSrc, fxbind) {
const m = {exports: {}};
new Function('module', 'exports', fxSrc)(m, m.exports);
const SDFX = m.exports, BIND = `<script>${fxbind}</script>`;

return function layoutPage({html, i0, i1, ctx, scores, title, desc}) {
  const {document} = parseHTML('<!DOCTYPE html><html><head></head><body>' + html.slice(i0, i1 + 7) + '<nav id="secnav"></nav></body></html>');
  const main = document.querySelector('main');
  if (!main || !main.querySelector('header.phero')) return html;
  // nearby firms get their score chip
  for (const a of main.querySelectorAll('#related a.mini')) { const x = /firms\/([^/]+)\//.exec(a.getAttribute('href') || ''); if (x && scores[x[1]] != null) a.setAttribute('data-s', String(scores[x[1]])); }
  SDFX.layout(document, main, ctx);
  let head = html.slice(0, i0).replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")[^"]*"/g, (s, p) => p + desc + '"')
    .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*"/g, (s, p) => p + title.replace(/ \| [^|]*$/, '') + '"');
  const sn = document.getElementById('secnav').innerHTML;
  if (sn) head = head.replace(/(<nav class="secnav" id="secnav"[^>]*>)[\s\S]*?(<\/nav>)/, (s, a, b) => a + sn + b);
  let tail = html.slice(i1 + 7);
  const bi = tail.lastIndexOf('</body>');
  tail = bi < 0 ? tail + BIND : tail.slice(0, bi) + BIND + tail.slice(bi);
  return head + main.outerHTML + tail;
};
}

if (parentPort && workerData) { const layoutPage = makeLayout(workerData.fxSrc, workerData.fxbind); parentPort.on('message', job => {
  let out;
  try { out = layoutPage(job); } catch (e) { out = job.html; console.error(`fx: ${job.p}: ${e.message}`); }
  parentPort.postMessage({p: job.p, out});
}); }
