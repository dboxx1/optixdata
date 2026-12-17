// Searches Google (through the Serper API, serper.dev) for established firms whose website the name-based crawl
// didn't find. The result addresses that could be the firm's own site (not a directory, social network, job board or
// government page) are kept as seeds in data/web-seeds.json; the crawler (tools/web-crawl.mjs) then accepts one only
// when its pages show the firm's company number, or its registered postcode and name. Searching costs a credit a
// firm, so each firm is searched once (data/web-search.json records it) and the biggest firms go first.
//
// Which firms: active, not dormant, at least two years old, filing more than micro-entity accounts, no website yet.
//
//   SERPER_API_KEY=... node tools/web-search.mjs --site secure --max 250     search the next 250 firms of one site
//   SERPER_API_KEY=... node tools/web-search.mjs --site secure --firm 01234567 --dry   try one firm, save nothing

import path from 'node:path';
import { sites, readJson, writeMap } from './sites.mjs';
import { log, sleep, TODAY } from './ch-api.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const MAX = +(opt('--max') || 0) || 250, DRY = args.includes('--dry'), KEY = process.env.SERPER_API_KEY;
if (!KEY) { console.error('SERPER_API_KEY is not set'); process.exit(1); }

// not a firm's own site: registers, directories, social networks, job boards, review and listing sites, public bodies
const NOT_OWN = new RegExp('(^|\\.)(' + [
  'companieshouse', 'find-and-update\\.company-information\\.service', 'opencorporates', 'endole', 'companycheck', 'checkcompany', 'company-check', 'bizdb', 'companiesintheuk',
  'company-information', 'dnb', 'zoominfo', 'yell', 'thomsonlocal', 'cylex', 'cylex-uk', 'freeindex', 'scoot', '192', 'yelp', 'trustpilot', 'checkatrade', 'mybuilder', 'ratedpeople',
  'trustatrader', 'which', 'bark', 'linkedin', 'facebook', 'instagram', 'twitter', 'x', 'youtube', 'tiktok', 'pinterest', 'wikipedia', 'indeed', 'glassdoor', 'reed', 'totaljobs',
  'cv-library', 'jobsite', 'adzuna', 'monster', 'ziprecruiter', 'carehome', 'homecare', 'cqc', 'autotrader', 'rightmove', 'zoopla', 'onthemarket', 'google', 'apple', 'bing',
  'amazon', 'ebay', 'medium', 'crunchbase', 'bloomberg', 'pitchbook', 'tracxn', 'northdata', 'ukcompany', 'businessmagnet', 'hotfrog', 'brownbook', 'yably', 'misterwhat',
  'bizify', 'tuugo', 'kompass', 'europages', 'ukindex', 'cybo', 'thegazette', 'globaldatabase', 'lusha', 'rocketreach', 'apollo', 'signalhire', 'contactout', 'cognism', 'owler',
  'craft', 'companieslist', 'opengovuk', 'companydatashop', 'nimblefins', 'creditsafe', 'experian', 'equifax', 'duedil', 'fame', 'bvdinfo', 'manta', 'chamberofcommerce',
  'uk-companies', 'companies-uk', 'ukbizdb', 'search-company', 'companyhub', 'bizstats', 'appointments', 'officers', 'theyworkforyou', 'gov', 'nhs', 'police', 'ac', 'sch',
  'parliament', 'bbc', 'dailymail', 'theguardian', 'telegraph', 'independent', 'thetimes', 'reuters', 'ft', 'wikimapia', 'mapquest', 'waze', 'tripadvisor', 'booking',
].join('|') + ')\\.(com|co\\.uk|org\\.uk|uk|org|net|io|gov\\.uk|nhs\\.uk|police\\.uk|ac\\.uk|sch\\.uk|eu|info|biz)$', 'i');
const hostOf = u => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
const own = h => h && /\.[a-z]{2,}$/.test(h) && !NOT_OWN.test(h) && !/(^|\.)(gov|nhs|police|ac|sch|mod)\.uk$/.test(h);

const SUFFIX = /\b(LIMITED|LTD|LLP|PLC|L\.L\.P\.?|P\.L\.C\.?|CIC|C\.I\.C\.?)\.?$/i;
const cleanName = s => s.replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim().replace(SUFFIX, '').replace(SUFFIX, '').trim();
const tc = s => s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());

async function search(q) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch('https://google.serper.dev/search', {method: 'POST', headers: {'X-API-KEY': KEY, 'Content-Type': 'application/json'},
      body: JSON.stringify({q, gl: 'gb', hl: 'en', num: 10})}).catch(e => ({ok: false, status: 0, e}));
    if (r.ok) return r.json();
    if (r.status === 401 || r.status === 402 || r.status === 403) throw new Error('Serper refused the key or the credits are used up (HTTP ' + r.status + ')');
    await sleep(2000 * (i + 1));
  }
  return null;
}
function hostsFrom(res) {
  const out = [], add = u => { const h = hostOf(u); if (own(h) && !out.includes(h)) out.push(h); };
  if (res.knowledgeGraph && res.knowledgeGraph.website) add(res.knowledgeGraph.website);
  for (const o of res.organic || []) add(o.link);
  return out.slice(0, 4);
}

const ACC_RANK = c => { c = (c || '').toUpperCase(); return /GROUP|FULL$|^FULL|MEDIUM|AUDITED/.test(c) && !/EXEMPTION/.test(c) ? 4 : /SMALL/.test(c) ? 3 : /TOTAL EXEMPTION FULL/.test(c) ? 2 : /ABRIDGED/.test(c) ? 1 : 0; };
const SHELL = /\b(NOMINEES?|TRUSTEES?|TRUST CORPORATION|SECRETARIES|SECRETARIAL|REGISTRARS?)\b/i;
const twoYearsAgo = new Date(Date.now() - 2 * 365.25 * 864e5).toISOString().slice(0, 10);

for (const S of await sites(args)) {
  const firms = readJson(path.join(S.data, 'firms.json'), []);
  const web = readJson(path.join(S.data, 'web.json'), {}), done = readJson(path.join(S.data, 'web-search.json'), {}), seeds = readJson(path.join(S.data, 'web-seeds.json'), {});
  const acc = readJson(path.join(S.data, 'accounts.json'), {});
  const emp = n => { let e = -1; for (const y of Object.values(acc[n] || {})) if (y && y.emp != null) e = y.emp; return e; };
  let todo;
  if (opt('--firm')) todo = firms.filter(f => f.n === opt('--firm'));
  else todo = firms.filter(f => f.st === 'Active' && !SHELL.test(f.name) && f.inc && f.inc <= twoYearsAgo && !(web[f.n] && web[f.n].url) && !done[f.n] && !(seeds[f.n] && seeds[f.n].src === 'cqc')
      && f.acc && !/DORMANT|MICRO|NO ACCOUNTS/i.test(f.acc.cat || '') && f.acc.cat)
    .map(f => [f, emp(f.n), ACC_RANK(f.acc.cat)]).sort((a, z) => z[1] - a[1] || z[2] - a[2] || a[0].inc.localeCompare(z[0].inc)).slice(0, MAX).map(x => x[0]);
  log(`${S.id}: searching ${todo.length} firms`);
  let found = 0, i = 0, stop = null;
  await Promise.all(Array.from({length: 5}, async () => {
    while (i < todo.length && !stop) {
      const f = todo[i++], town = tc(f.addr[2] || f.addr[3] || ''), q = `${cleanName(f.name)} ${town}`.trim();
      let res; try { res = await search(q); } catch (e) { stop = e; break; }
      if (!res) continue;
      const hs = hostsFrom(res);
      done[f.n] = {at: TODAY, h: hs};
      if (hs.length) { found++; if (!(seeds[f.n] && seeds[f.n].src === 'cqc')) seeds[f.n] = {src: 'search', urls: hs.map(h => 'https://' + h + '/')}; }
      if (DRY) console.log(q, JSON.stringify(hs), res.knowledgeGraph ? 'kg:' + (res.knowledgeGraph.website || '-') : '');
    }
  }));
  if (stop) log('stopped:', stop.message);
  log(`${S.id}: ${Object.keys(done).length} firms searched so far; ${found} of this run's gave possible sites`);
  if (!DRY) { writeMap(path.join(S.data, 'web-search.json'), done); writeMap(path.join(S.data, 'web-seeds.json'), seeds); }
  if (stop) process.exit(2);
}
