// The directory engine: one static site per industry, from that site's config (sites/<id>/site.config.mjs) and data.
// Run through build.mjs (node build.mjs --site <id> [--preview] [--snapshot]), which fills the wording tokens in this file
// with the site's wording and runs it from the site's folder. Started as ScaffoldData's build (ported from SolicitorData), restyled to SolicitorData's framed-grid design.
import fs from 'node:fs';
import path from 'node:path';
import { badgeBar, badgeSeal, monogram, BAR, SEAL } from './badge.mjs';
import { Worker } from 'node:worker_threads';
import os from 'node:os';
import { makeLayout } from '../../src/fx-worker.mjs';
import { build as benchBuild } from '../../src/bench.mjs';
import { searchFrom } from './search-page.mjs';
const CFG = globalThis.__SITE__, ENG = CFG.engineDir;
const R = (s, nation) => CFG.fillReg(s, nation);
// firm profile layout (src/fx.js): the same transform runs here over each static firm page and in the browser on the data-driven firm page
const SDFX = (() => { const m = {exports:{}}; new Function('module', 'exports', CFG.fillJs(fs.readFileSync(path.join(ENG, 'src', 'fx.js'), 'utf8')))(m, m.exports); return m.exports; })();

const MODE = process.argv.includes('--preview') ? 'preview' : 'prod';
const OUT = MODE === 'prod' ? 'dist' : 'preview';
const SITE = (process.env.SITE_URL || CFG.url).replace(/\/$/, '');
const NAME = CFG.name, EMAIL = CFG.email;
// until a site's config says live: true, every page is noindex and robots.txt disallows all, so its workers.dev
// preview stays out of search engines (NOINDEX=1 or 0 overrides either way)
const NOINDEX = process.env.NOINDEX ? process.env.NOINDEX === '1' : !CFG.live;
const OPTIX = CFG.optixUrl;
// Links and promos for the sister Optix brand (footer, firm pages, calculator, About). Off unless a site's config sets
// promo: true (Joel, 17 Dec 2026: take them off for the time being).
const PROMO = CFG.promo === true;
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const SRC = read('data/source.json');
const RAW = read('data/firms.json');
const PSC = fs.existsSync('data/psc.json') ? read('data/psc.json') : {};
const ACCTS = fs.existsSync('data/accounts.json') ? read('data/accounts.json') : {};
const WEBD = fs.existsSync('data/web.json') ? read('data/web.json') : {};
const EVENTS = fs.existsSync('data/events.json') ? read('data/events.json') : [];
const FEESD = fs.existsSync('data/fees.json') ? read('data/fees.json') : {};
const CHGD = fs.existsSync('data/charges.json') ? read('data/charges.json') : {};
const OFFD = fs.existsSync('data/officers.json') ? read('data/officers.json') : {};
const INSD = fs.existsSync('data/insolvency.json') ? read('data/insolvency.json') : {};
// the Care Quality Commission's register (SocialCareData only, tools/cqc-pull.mjs): '~' holds the lists the records point into
const CQCD = fs.existsSync('data/cqc.json') ? read('data/cqc.json') : {}, CQCM = CQCD['~'] || null;
// public sector contracts won (tools/contracts-pull.mjs): {n: [[award id, date, buyer, title, value, src cf|ft, suppliers if shared]]}
// operator licences (tools/olic-pull.mjs): {n: [[licence, type, status, vehicles, trailers, vehicles in use, trailers in use, continuation, area, [centre postcodes], transport managers]]}
const OLICD = fs.existsSync('data/olic.json') ? read('data/olic.json') : {}, OLICM = OLICD['~'] || null;
// what larger firms publish (tools/bigfirm-pull.mjs): payment practices, gender pay gap, modern slavery statement
const BIGD = fs.existsSync('data/bigfirm.json') ? read('data/bigfirm.json') : {}, BIGM = BIGD['~'] || null;
// Ofsted-registered children's social care (tools/ofsted-pull.mjs): {n: [[urn, kind, local authority, places, registered, rating o/g/r/i, rated, name or '']]}
const OFSD = fs.existsSync('data/ofsted.json') ? read('data/ofsted.json') : {}, OFSM = OFSD['~'] || null;
// HSE enforcement notices (tools/hse-pull.mjs): {n: [[notice no, type, date, local authority, activity]]}
const HSED = fs.existsSync('data/hse.json') ? read('data/hse.json') : {}, HSEM = HSED['~'] || null;
const EAD = fs.existsSync('data/ea.json') ? read('data/ea.json') : {}, EAM = EAD['~'] || null;
// public tenders in this industry (tools/tenders-pull.mjs): open now, and awarded in the last 90 days
const TEND = fs.existsSync('data/tenders.json') ? read('data/tenders.json') : null;
const CONTD = fs.existsSync('data/contracts.json') ? read('data/contracts.json') : {}, CONT_ON = Object.keys(CONTD).length > 0;
const SNAPS = fs.existsSync('data/snapshots') ? fs.readdirSync('data/snapshots').filter(f => /^\d{4}-\d{2}\.json$/.test(f)).sort().map(f => read('data/snapshots/' + f)) : [];
const NOW = new Date((SRC.companiesPulled || new Date().toISOString()).slice(0, 10) + 'T12:00:00Z');
const ISO = NOW.toISOString().slice(0, 10);
// date labels are cached: Intl formatting is slow and the same dates come up thousands of times
const memo = fn => { const m = new Map(); return d => { let v = m.get(d); if (v === undefined) { v = fn(d); m.set(d, v); } return v; }; };
const longD = memo(d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'}));
const monYr = memo(d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {month:'long', year:'numeric', timeZone:'UTC'}));
const UPD = longD(ISO);
const SNAP = (SRC.companies || '').match(/(\d{4}-\d{2}-\d{2})/)?.[1];
const SYNC = SNAP ? monYr(SNAP) : monYr(ISO);

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEEP = {'3D':'3D', PLC:'PLC', UK:'UK', LLP:'LLP', LTD:'Ltd', 'LTD.':'Ltd.', LLC:'LLC', ABS:'ABS', CIC:'CIC', GB:'GB', 'U.K.':'U.K.', 'L.L.P.':'L.L.P.'};
const TWO = new Set(['OF','AT','IN','ON','TO','BY','CO','MY','GO','DE','LA','LE','ST','DR','NO','UP','US','AN','AS','IS','IT','OR','SO','WE','BE','DO','HE','ME','AM','AL','EL','DA','DI','DU','VAN','OX']);
const word = w => { const m = w.match(/^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9.]*)$/), [, a, core, z] = m, u = core.toUpperCase();
  if (KEEP[u]) return a + KEEP[u] + z; if (/^[A-Z]{2,4}$/.test(u) && !/[AEIOUY]/.test(u)) return a + u + z; if (/^[A-Z]{2}$/.test(u) && !TWO.has(u)) return a + u + z; if (/^([A-Z]\.){2,}$/.test(u)) return a + u + z;
  return w.toLowerCase().replace(/(^|[-'(\u2019/])([a-z0-9])/g, (m, a, b) => a + b.toUpperCase()).replace(/^Mc([a-z])/, (m, a) => 'Mc' + a.toUpperCase()); };
const tc = s => String(s || '').split(' ').map(word).join(' ').replace(/\b(And|Of|The|For|In|At|On|Upon|Under)\b(?!$)/g, (m, w, i) => i === 0 ? m : m.toLowerCase()).replace(/^(.)/, c => c.toUpperCase());
const slugify = s => s.toLowerCase().replace(/&/g, ' and ').replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const gb = n => Number(n).toLocaleString('en-GB');
const plural = (n, a, b = a + 's') => `${gb(n)} ${n === 1 ? a : b}`;
const andList = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const yrsSince = d => { if (!d) return null; const t = new Date(d + 'T12:00:00Z'); let y = NOW.getUTCFullYear() - t.getUTCFullYear(); if (NOW < new Date(Date.UTC(NOW.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()))) y--; return y; };
const ageTxt = d => { const y = yrsSince(d); return y == null ? '' : y < 1 ? 'under a year' : plural(y, 'year'); };
const past = d => d && d < ISO;
const strip = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false));
const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// ---------- firms ----------
const SIC = {...CFG.sic, '43999':'Other specialised construction activities', '43390':'Other building completion and finishing', '43290':'Other construction installation', '43910':'Roofing activities', '43341':'Painting', '43110':'Demolition', '43120':'Site preparation', '41201':'Construction of commercial buildings', '41202':'Construction of domestic buildings', '41100':'Development of building projects', '42990':'Construction of other civil engineering projects', '77320':'Renting and leasing of construction equipment', '77390':'Renting and leasing of other machinery and equipment', '46900':'Non-specialised wholesale trade', '85590':'Other education', '81100':'Combined facilities support activities', '69201':'Accounting and auditing', '70229':'Management consultancy', '70100':'Head office activities', '64209':'Holding company', '64205':'Financial services holding company', '68100':'Buying and selling own real estate', '68209':'Letting and operating of own or leased real estate', '68310':'Real estate agencies', '74909':'Other professional activities', '82990':'Other business support services', '82110':'Combined office administrative services', '96090':'Other service activities', '99999':'Dormant company', '66190':'Other financial services', '66220':'Insurance agents and brokers', '78109':'Employment agencies', '94990':'Other membership organisations', ...CFG.sic};
const TYPE = {'Private Limited Company':'Limited company', 'Limited Liability Partnership':'LLP', 'Public Limited Company':'Public limited company', 'PRI/LBG/NSC (Private, Limited by guarantee, no share capital, use of \'Limited\' exemption)':'Company limited by guarantee', 'PRI/LTD BY GUAR/NSC (Private, limited by guarantee, no share capital)':'Company limited by guarantee', 'Private Unlimited Company':'Unlimited company', 'Community Interest Company':'Community interest company', 'Charitable Incorporated Organisation':'Charitable incorporated organisation', 'Scottish Charitable Incorporated Organisation':'Charitable incorporated organisation'};
const typeOf = r => TYPE[r.cat] || r.cat || 'Company';
const ACC = {'GROUP':['Group accounts', 6], 'FULL':['Full accounts', 5], 'MEDIUM':['Medium company accounts', 4], 'AUDITED ABRIDGED':['Audited abridged accounts', 3], 'SMALL':['Small company accounts', 3], 'UNAUDITED ABRIDGED':['Abridged accounts', 2], 'TOTAL EXEMPTION FULL':['Small company accounts (exempt from audit)', 2], 'TOTAL EXEMPTION SMALL':['Small company accounts (exempt from audit)', 2], 'AUDIT EXEMPTION SUBSIDIARY':['Subsidiary accounts (exempt from audit)', 2], 'FILING EXEMPTION SUBSIDIARY':['Subsidiary (exempt from filing)', 2], 'PARTIAL EXEMPTION':['Partial exemption accounts', 2], 'MICRO ENTITY':['Micro-entity accounts', 1], 'DORMANT':['Dormant accounts', 0], 'NO ACCOUNTS FILED':['No accounts filed yet', 0], 'ACCOUNTS TYPE NOT AVAILABLE':['Accounts type not shown', 1], 'INITIAL':['Initial accounts', 1], 'INTERIM':['Interim accounts', 1]};
const accOf = r => ACC[(r.acc.cat || '').toUpperCase()] || [r.acc.cat ? tc(r.acc.cat) + ' accounts' : 'No accounts filed yet', r.acc.cat ? 1 : 0];
const WALES_PC = /^(CF|SA|NP|LL|LD)\d/;
const nationOf = r => /^(SC|SO|SL|SF|SG|SP|SA|SE|SZ|SR)/.test(r.n) && !/^SE\d/.test(r.n) ? 'Scotland' : /^(NI|NC|NF|NL|NO|NP|NR|NZ|R0)/.test(r.n) ? 'Northern Ireland' : WALES_PC.test((r.addr[4] || '').toUpperCase()) || /^(WALES|CYMRU)$/i.test(r.country || '') ? 'Wales' : 'England';
const NAT = {England:'E', Scotland:'S', Wales:'W', 'Northern Ireland':'N'};
// who to check a firm with: the regulator or trade body for each nation ([short, url, long]), a second scheme (or null),
// and the accreditations the crawler looks for on firms' own websites. All from the site's config.
const REG = CFG.reg, CARD = CFG.card;
const ACCN = CFG.accn;
// regions: England by postcode area (the nine English regions), then Wales, Scotland and Northern Ireland
const REGION_PC = {London:'E EC N NW SE SW W WC BR CR EN HA IG RM SM TW UB', 'South East':'BN CT GU HP ME MK OX PO RG RH SL SO TN DA KT', 'East of England':'AL CB CM CO IP LU NR PE SG SS WD', 'South West':'BA BH BS DT EX GL PL SN SP TA TQ TR', 'West Midlands':'B CV DY HR ST TF WR WS WV SY', 'East Midlands':'DE LE LN NG NN', 'Yorkshire and the Humber':'BD DN HD HG HU HX LS S WF YO', 'North West':'BB BL CA CH CW FY L LA M OL PR SK WA WN', 'North East':'DH DL NE SR TS'};
const PC2REG = {}; for (const [r, v] of Object.entries(REGION_PC)) for (const a of v.split(' ')) PC2REG[a] = r;
const REGIONS = ['London', 'South East', 'East of England', 'South West', 'West Midlands', 'East Midlands', 'Yorkshire and the Humber', 'North West', 'North East', 'Wales', 'Scotland', 'Northern Ireland'];
const regionOf = (nation, pc, town) => nation !== 'England' ? nation : /^london$/i.test(town) ? 'London' : PC2REG[(pc.match(/^[A-Z]{1,2}(?=\d)/) || [''])[0]] || null;
const NATION_PC = {Scotland:'AB DD DG EH FK G HS IV KA KW KY ML PA PH TD ZE', Wales:'CF LD LL NP SA', 'Northern Ireland':'BT'};
const NUTS1 = {UKC:'North East', UKD:'North West', UKE:'Yorkshire and the Humber', UKF:'East Midlands', UKG:'West Midlands', UKH:'East of England', UKI:'London', UKJ:'South East', UKK:'South West', UKL:'Wales', UKM:'Scotland', UKN:'Northern Ireland'};
const tRegion = (pc, txt) => { const a = (String(pc || '').toUpperCase().match(/^[A-Z]{1,2}(?=\d)/) || [''])[0];
  for (const [n, v] of Object.entries(NATION_PC)) if (a && v.split(' ').includes(a)) return n;
  if (a && PC2REG[a]) return PC2REG[a];
  const t = String(txt || '').trim(); const nuts = t.toUpperCase().match(/^UK[C-N]/); if (nuts) return NUTS1[nuts[0]];
  return REGIONS.find(r => r.toLowerCase() === t.toLowerCase()) || null; };
const tCaps = x => /[a-z]/.test(x || '') ? x || '' : tc(x); // notices in capitals: written normally
// text written all in capitals: in sentences
const tSent = x => /[a-z]/.test(x || '') ? x || '' : String(x || '').toLowerCase().replace(/(^|[.!?]\s+|\n)([a-z])/g, (m, a, b) => a + b.toUpperCase());
// buyers' names compared without punctuation, 'the' or 'limited'
const bKey = s => String(s || '').toUpperCase().replace(/&/g, ' AND ').replace(/\b(THE|LIMITED|LTD)\b/g, ' ').replace(/[^A-Z0-9]+/g, '');
// tenders still open and those closed in the last month (their pages stay up, marked closed and kept out of search)
const T_ROWS = TEND ? (TEND.open || []).map(r => ({id:r[0], src:r[1], pub:r[2], closes:r[3], title:tCaps(r[4]), buyer:tCaps(r[5]), value:r[6], region:tRegion(r[7], r[8]), url:r[9], desc:tSent(r[10]), more:r[11] || {}})) : [];
// the same tender published twice (a second notice with the same title, buyer and closing date): the newer one only
const tKey = t => bKey(t.title) + '|' + bKey(t.buyer) + '|' + t.closes.slice(0, 10);
const T_ALL = (() => { const m = new Map(); for (const t of T_ROWS) { const o = m.get(tKey(t)); if (!o || t.pub > o.pub) m.set(tKey(t), t); } return T_ROWS.filter(t => m.get(tKey(t)) === t); })();
const T_OPEN = T_ALL.filter(t => t.closes.slice(0, 10) >= ISO), T_CLOSED = T_ALL.filter(t => t.closes.slice(0, 10) < ISO);
const T_AWD = TEND ? (TEND.awarded || []).map(r => ({id:r[0], src:r[1], date:r[2], title:tCaps(r[3]), buyer:tCaps(r[4]), value:r[5], winner:tCaps(r[6]), n:r[7], others:r[8], url:r[9], more:r[10] || {}})).filter(a => a.date <= ISO) : []; // a few notices give a future date: not an award yet
const T_ON = !!TEND && (T_OPEN.length + T_AWD.length > 0);
// each tender and award has a page: /tenders/<its title>-<a short code from its id>/ and /tenders/awarded/<...>/
const tSlug = (title, id) => { const a = slugify(title || 'tender'), b = a.length > 70 ? a.slice(0, 70).replace(/-[^-]*$/, '') : a; return (b || 'tender') + '-' + hash(String(id)).toString(36); };
const tPath = t => `tenders/${tSlug(t.title, t.id)}/`, aPath = a => `tenders/awarded/${tSlug(a.title, a.id)}/`;
const T_FILES = T_ON ? T_ALL.length + T_AWD.length : 0;
const regPath = r => `regions/${slugify(r)}/`;
const kindOf = k => ({individual:'Person', 'corporate-entity':'Company', 'legal-person':'Legal person', 'super-secure':'Details protected'}[k] || null);
const ctl = s => { const p = s.match(/(\d+)-to-(\d+)-percent/), r = p ? `${p[1]}\u2013${p[2]}%` : '';
  if (/^ownership-of-shares/.test(s)) return `Owns ${r} of shares`; if (/^voting-rights/.test(s)) return `Holds ${r} of voting rights`;
  if (/^right-to-share-surplus-assets/.test(s)) return `Entitled to ${r} of surplus assets`; if (/^right-to-appoint-and-remove-directors/.test(s)) return 'Can appoint and remove directors';
  if (/^right-to-appoint-and-remove-members/.test(s)) return 'Can appoint and remove members'; if (/^right-to-appoint-and-remove-person/.test(s)) return 'Can appoint and remove managers';
  if (/significant-influence-or-control/.test(s)) return 'Significant influence or control'; return s.replace(/-/g, ' '); };
// left out: nominee, trustee and secretarial companies (vehicles, not firms); dormant companies; and, among name matches, bodies that aren't firms in the industry
const SHELL = /\b(NOMINEES?|TRUSTEES?|TRUST CORPORATION|SECRETARIES|SECRETARIAL|REGISTRARS?)\b/i;
const NOT_FIRM = CFG.notFirm;
const LAWNAME = CFG.nameRe; // names that say the trade outright
const NOT_LAW_BODY = CFG.notBody;
const ownerName = o => o.kind === 'individual' ? o.name.replace(/\s+/g, ' ') : tc(o.name);
// officers come as "SURNAME, Forenames": shown "Forenames Surname" (a suffix such as III kept as it is)
const nameCase = w => /^(I{1,3}|IV|VI{0,3}|IX)$/.test(w) ? w : w.toLowerCase().replace(/(^|[-'\u2019])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/^Mc([a-z])/, (m, a) => 'Mc' + a.toUpperCase());
const offName = (s, role) => { if (/^corporate/.test(role) || !s.includes(',')) return tc(s); const i = s.indexOf(','), fix = x => x.split(' ').map(w => w === w.toUpperCase() ? nameCase(w) : w).join(' '); return `${fix(s.slice(i + 1).trim())} ${fix(s.slice(0, i).trim())}`.trim(); };
const ROLE = {director:'Director', secretary:'Secretary', 'llp-member':'LLP member', 'llp-designated-member':'Designated member', 'corporate-director':'Corporate director', 'corporate-secretary':'Corporate secretary', 'corporate-llp-member':'Corporate LLP member', 'corporate-llp-designated-member':'Corporate designated member', 'nominee-director':'Nominee director', 'nominee-secretary':'Nominee secretary', 'corporate-nominee-director':'Corporate nominee director', 'corporate-nominee-secretary':'Corporate nominee secretary', 'judicial-factor':'Judicial factor', 'cic-manager':'CIC manager', member:'Member'};
const roleOf = r => ROLE[r] || (r ? r[0].toUpperCase() + r.slice(1).replace(/-/g, ' ') : 'Officer');
const roleLc = r => roleOf(r).replace(/^(?!LLP|CIC)\S/, c => c.toLowerCase());
const isBoard = r => /director|llp-(designated-)?member/.test(r || '');
// insolvency cases: kind and dates, in words
const INSK = {'creditors-voluntary-liquidation':'Creditors\u2019 voluntary liquidation', 'members-voluntary-liquidation':'Members\u2019 voluntary liquidation (solvent)', 'compulsory-liquidation':'Compulsory liquidation (court order)', 'in-administration':'Administration', 'administration-order':'Administration order', 'corporate-voluntary-arrangement':'Company voluntary arrangement', 'corporate-voluntary-arrangement-moratorium':'Voluntary arrangement moratorium', 'receiver-manager':'Receivership', 'administrative-receiver':'Administrative receivership', 'receivership':'Receivership', 'foreign-insolvency':'Foreign insolvency proceedings', 'moratorium':'Moratorium'};
const INSDT = {'petitioned-on':'Petition presented', 'wound-up-on':'Wound up', 'concluded-winding-up-on':'Winding up concluded', 'due-to-be-dissolved-on':'Due to be dissolved', 'case-end-on':'Case ended', 'administration-started-on':'Administration started', 'administration-ended-on':'Administration ended', 'administration-discharged-on':'Administration discharged', 'voluntary-arrangement-started-on':'Arrangement started', 'voluntary-arrangement-ended-on':'Arrangement ended', 'instrumented-on':'Appointment made', 'declaration-solvent-on':'Declaration of solvency', 'moratorium-started-on':'Moratorium started', 'moratorium-ended-on':'Moratorium ended', 'sworn-on':'Declaration sworn'};
const insKind = k => INSK[k] || (k ? k[0].toUpperCase() + k.slice(1).replace(/-/g, ' ') : 'Insolvency case');
const insDate = k => INSDT[k] || (k ? (k[0].toUpperCase() + k.slice(1)).replace(/-on$/, '').replace(/-/g, ' ') : 'Date');
// charges: lender names tidied for display, and a key that joins spellings of the same lender
const ORG_HOLDER = /\b(bank|banking|plc|p\.l\.c|limited|ltd|llp|l\.l\.p|lp|finance|financial|capital|funding|lending|lender|credit|council|building society|society|group|holdings?|partners|securities|leasing|investments?|fund|corporation|company|co\b|n\.?a\.?|ag|s\.?a\.?|gmbh|inc|b\.?v\.?|association|authority|university|college|church|hmrc|commissioners|secretary of state|lloyds|barclays|natwest|hsbc|santander|investec|allica|nucleus|coutts|handelsbanken|oaknorth|shawbrook|aldermore|cynergy|metro|tsb|clydesdale|yorkshire|virgin|close brothers|ultimate|iwoca|funding circle|svb|rbs|royal bank|ulster|danske|aib|bank of ireland|bank of scotland)\b/i; // organisations only: anyone else is a private person and isn't named
const HOLDER_ROLE = /\b(administrators?|receivers?|liquidators?|executors?|personal representatives?)\b/i;
const LENDER_FIX = [[/\bHsbc\b/g, 'HSBC'], [/\bTsb\b/g, 'TSB'], [/\bAib\b/g, 'AIB'], [/\bAb\b/g, 'AB'], [/\bPubl\b/g, 'publ'], [/\bLlc\b/g, 'LLC'], [/\bDac\b/g, 'DAC'], [/\bSpv\b/g, 'SPV'], [/\bLp\b/g, 'LP'], [/\bSpg\b/g, 'SPG'], [/\bVfs\b/g, 'VFS'], [/\bSps\b/g, 'SPS'], [/\bScrp\b/g, 'SCRP'], [/\bNpif\b/g, 'NPIF'], [/\bMeif\b/g, 'MEIF'], [/\bBz\b/g, 'BZ'], [/\bPlc\b/g, 'plc'], [/\bLlp\b/g, 'LLP'], [/\bUk\b/g, 'UK'], [/\bLtd\b/g, 'Ltd'], [/\bComapny\b/g, 'Company']];
const lenderName = x => { let n = String(x).replace(/\s+/g, ' ').trim()
    .replace(/\s*\((?:trading as|t\/a|company number|crn|registered|as |the funder|on behalf|acting)[^()]*(?:\([^()]*\)[^()]*)*\)?/gi, '')
    .replace(/,?\s+(?:as|acting)\s+(?:security\s+)?(?:agent|trustee|on behalf|by|for)\b.*$/i, '').replace(/\s+t\/a\s+.*$/i, '')
    .replace(/\bp\.?\s?l\.?\s?c\.?(?=\s|$)|\bpublic limited company\b/gi, 'plc').replace(/[.,;:\s]+$/, '');
  n = n.replace(/^the governor and company of the (bank of (?:scotland|ireland))$/i, '$1');
  n = tc(n); for (const [r, t] of LENDER_FIX) n = n.replace(r, t); return n; };
const lenderKey = x => x.toUpperCase().replace(/&/g, ' AND ').replace(/\b(THE|PLC|LIMITED|LTD|LLP|UK|CO|COMPANY|COMAPNY|AND)\b/g, '').replace(/[^A-Z0-9]/g, '');
const CHK = {deb:['Debenture', 'a debenture over the firm\u2019s assets'], prop:['Property', 'a mortgage or legal charge over property'], rent:['Rent deposit', 'a rent deposit for its offices'], debts:['Debts and receivables', 'a charge over money owed to the firm'], cash:['Bank account or deposit', 'a charge over a bank account or deposit'], other:['Other', 'another kind of charge']};
const chStatus = st => st === 's' ? 'Satisfied' : st === 'p' ? 'Part satisfied' : 'Outstanding';
const holderTxt = h => { const n = h.filter(Boolean); return n.length ? n.join(', ') : h.length ? 'A private lender (not named)' : 'Not stated'; };

const F = RAW.map(r => {
  const nm = tc(r.name), town = tc(r.addr[2] || r.addr[3] || ''), pc = (r.addr[4] || '').toUpperCase(), nation = nationOf(r);
  const allOwn = (PSC[r.n] || []).filter(o => kindOf(o.kind) && o.name);
  const own = allOwn.filter(o => !o.ceased), exOwn = allOwn.filter(o => o.ceased);
  // a year end with only one or two balance figures, within a fortnight of a fuller one, is the same balance sheet tagged
  // at an opening date (1 May for a 30 April year end): it isn't a year of its own
  const fin0 = Object.entries(ACCTS[r.n] || {}).filter(([d]) => d <= ISO).sort((a, z) => a[0].localeCompare(z[0])).map(([d, v]) => ({d, ...v}));
  const near = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) <= 14 * 864e5;
  const fin = fin0.filter(x => Object.keys(x).length > 3 || !fin0.some(y => y !== x && Object.keys(y).length > Object.keys(x).length && near(x.d, y.d)));
  const web = WEBD[r.n] && WEBD[r.n].url ? WEBD[r.n] : null;
  const fee = web && FEESD[r.n] && FEESD[r.n].p ? FEESD[r.n] : null;
  const stmt = (PSC[r.n] || []).find(o => o.statement);
  // registered charges, newest first: {d created, s satisfied, st o/s/p, k kind, h holders (organisations; null = a person, not named)}
  const chg = ((CHGD[r.n] || {}).c || []).map(([d, s, st, k, h]) => ({d, s, st, k, h:(h || []).map(x => x && ORG_HOLDER.test(x) && !HOLDER_ROLE.test(x) ? lenderName(x) : null)}));
  const st = r.st === 'Active' ? (past(r.acc.due) || past(r.cs.due) ? 'od' : 'ok') : /strike off/i.test(r.st) ? 'so' : 'ins';
  const [accL, accR] = accOf(r);
  const ck = {
    active: r.st === 'Active',
    acc: !!r.acc.due && !past(r.acc.due),
    cs: !!r.cs.due && !past(r.cs.due),
    trade: accR > 0 && !!r.acc.last,
    age: (yrsSince(r.inc) ?? 0) >= 3,
    own: own.length > 0,
  };
  const out = SHELL.test(r.name) ? 'shell' : NOT_LAW_BODY.test(r.name) ? 'not-firm' : r.why !== 'sic' && NOT_FIRM.test(r.name) ? 'not-firm' : (r.acc.cat || '').toUpperCase() === 'DORMANT' ? 'dormant' : '';
  const emp = [...fin].reverse().find(x => x.emp != null);
  const ofr = OFFD[r.n], offs = ofr ? ofr.o.map(([name, role, from, to]) => ({name:offName(name, role), role, from, to})) : [];
  return {...r, con:CONTD[r.n] || null, olic:OLICD[r.n] || null, big:BIGD[r.n] || null, ofs:OFSD[r.n] || null, hse:HSED[r.n] || null, ea:EAD[r.n] || null, nm, town, pc, nation, region: regionOf(nation, pc, town), own, exOwn, fin, web, fee, chg, emp: emp ? emp.emp : null, empD: emp ? emp.d : null, stmt, dirs:offs.filter(o => !o.to), exDirs:offs.filter(o => o.to).sort((a, z) => z.to.localeCompare(a.to)), exN:ofr ? (ofr.r ?? 0) : 0, offAt:ofr ? ofr.at : null, nDir:ofr ? offs.filter(o => !o.to && isBoard(o.role)).length : null, ins:INSD[r.n] && INSD[r.n].c.length ? INSD[r.n].c : null, cqc:CQCM && CQCD[r.n] && CQCD[r.n].l ? CQCD[r.n] : null, stKey: st, accL, accR, ck, sc: Object.values(ck).filter(Boolean).length, yrs: yrsSince(r.inc), out};
});
// slugs: the firm's name, with the company number added where two names collide
{ const seen = {}; for (const f of F) { const s = slugify(f.nm) || f.n.toLowerCase(); seen[s] = (seen[s] || 0) + 1; }
  for (const f of F) { const s = slugify(f.nm) || f.n.toLowerCase(); f.slug = seen[s] > 1 ? s + '-' + f.n.toLowerCase() : s; } }
const BYN = Object.fromEntries(F.map(f => [f.n, f]));
// ranking: bigger accounts first, then checks passed, then the longest record
const rank = f => f.accR * 100 + f.sc * 10 + Math.min(9, Math.floor((f.yrs || 0) / 5));
const LIVE = F.filter(f => f.stKey !== 'ins' && !f.out);
// firms in liquidation, administration, a voluntary arrangement or receivership: not listed anywhere (directory,
// rankings, towns, explorer, search), but each has a page, reached from Market moves and search engines
const INSV = F.filter(f => f.stKey === 'ins' && !f.out);
const RANKED = [...LIVE].sort((a, z) => rank(z) - rank(a) || (a.inc || '9').localeCompare(z.inc || '9') || a.nm.localeCompare(z.nm));
// The claude.ai preview holds at most 512 files, so it builds pages for the best-documented firms only. Production builds
// every live firm, unless that would pass the host's file limit (CFG.fileCap: Cloudflare Workers allow 20,000 files on
// the free plan, 100,000 on paid; FILE_CAP overrides it). Then the best-documented firms get static pages, the rest
// open in one data-driven firm page (firm/?n=), and the build says how many.
const PREVIEW_FIRMS = 340, PREVIEW_TOWNS = 48;
const BADGE_MIN = 5;
// badges are made for firms whose website we've found: they're the ones that can show one (and it keeps the file count down)
const hasBadge = f => f.sc >= BADGE_MIN && !!f.web;
const docScore = f => rank(f) + (f.web ? 150 : 0) + (f.fin.length ? 40 : 0);
const FILE_CAP = +(process.env.FILE_CAP || CFG.fileCap || 19500);
const pickPaged = () => {
  if (MODE !== 'prod') return RANKED.filter(f => f.stKey === 'ok').map(f => [f, docScore(f)]).sort((a, z) => z[1] - a[1]).slice(0, PREVIEW_FIRMS).map(x => x[0]);
  const cost = f => 1 + (hasBadge(f) ? 2 : 0), budget = FILE_CAP - 2500 - T_FILES; // the rest: towns, regions, editions, datasets, assets, tenders
  const all = LIVE.reduce((s, f) => s + cost(f), 0);
  // insolvent firms get static pages only with room to spare; otherwise the data-driven page draws them
  if (all <= budget) return [...LIVE, ...INSV.slice(0, Math.max(0, budget - all))];
  const out = []; let used = 0;
  for (const f of [...LIVE].sort((a, z) => docScore(z) - docScore(a))) { if (used + cost(f) > budget) break; out.push(f); used += cost(f); }
  return out;
};
const PAGED = new Set(pickPaged());
const hasPage = f => PAGED.has(f);
// Thin pages stay out of search engines. A firm page is offered to them (indexed and in the sitemap) only when it
// says more than a register lookup: accounts figures we've read, plus its website, a second year of figures or a CQC
// registration, plus its directors once those have been read. Thinner pages are still there for people (noindex,
// follow), so a new domain's first crawl finds only substantial pages; firms join as their data fills in.
// A register record counts like a website: CQC or Ofsted registration, an operator licence, or public sector contracts won.
const thinFirm = f => f.stKey === 'ins' || f.sc < 3 || !f.fin.length || !(f.web || f.fin.length >= 2 || f.cqc || f.ofs || f.con || f.olic) || (!!f.offAt && !f.dirs.length);
// a town page is offered to search engines once it lists at least TOWN_MIN firms with full pages
const thinTown = t => TOWNS[t].filter(f => hasPage(f) && !thinFirm(f)).length < TOWN_MIN;
const DYN = MODE === 'preview' || PAGED.size < LIVE.length + INSV.length; // some firms are drawn by the data-driven page
// towns: by registered office post town; spelling variants (Stoke-on-Trent, Stoke on Trent) share the commonest spelling
{ const key = t => t.toLowerCase().replace(/[-\s]+/g, ' '), by = {};
  for (const f of F) if (f.town) ((by[key(f.town)] ||= {})[f.town] = (by[key(f.town)][f.town] || 0) + 1);
  for (const f of F) if (f.town) { const v = by[key(f.town)]; f.town = Object.keys(v).sort((a, z) => v[z] - v[a])[0]; } }
const TOWNS = {};
for (const f of LIVE) if (f.town) (TOWNS[f.town] ||= []).push(f);
const TOWN_LIST = Object.entries(TOWNS).sort((a, z) => z[1].length - a[1].length || a[0].localeCompare(z[0]));
const TOWN_MIN = 3, TOWN_ROWS = 250;
const TOWN_PAGED = new Set((MODE === 'prod' ? TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN) : TOWN_LIST.slice(0, PREVIEW_TOWNS)).map(([t]) => t));
const townSlug = t => slugify(t);
const STL = {ok:['', 'Active'], od:[' warn', 'Filings overdue'], so:[' warn', 'Strike-off proposed'], ins:[' off', 'Not trading']};
const stLabel = f => f.stKey === 'ins' ? f.st : STL[f.stKey][1];
const mono = f => f.nm.replace(/^The /i, '').split(/[\s&]+/).filter(w => /^[A-Za-z0-9]/.test(w) && !/^(Ltd|Limited|LLP|PLC|⟪monoSkip_re⟫|And|Co)$/i.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || f.nm[0].toUpperCase();

// ---------- money, areas, socials, timeline ----------
const money = v => { if (v == null) return ''; const a = Math.abs(v), s = v < 0 ? '\u2212' : ''; return s + '\u00A3' + (a >= 1e9 ? (a / 1e9).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, '') + 'bn' : a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'm' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : gb(a)); };
const shortD = memo(d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}));
// the accounts as statements: [key, label, kind] where kind is '' (a line), 's' (a subtotal), 't' (the bottom line),
// 'c' (a cost: shown in brackets), 'h' (a heading); a label [profit, loss] follows the sign of the latest figure
const ST_PL = [['turn', 'Turnover'], ['cos', 'Cost of sales', 'c'], ['gross', ['Gross profit', 'Gross loss'], 's'], ['dist', 'Distribution costs', 'c'], ['admin', 'Administrative expenses', 'c'], ['ooi', 'Other operating income'], ['op', ['Operating profit', 'Operating loss'], 's'], ['intr', 'Interest receivable and similar income'], ['intp', 'Interest payable and similar expenses', 'c'], ['pbt', ['Profit before taxation', 'Loss before taxation'], 's'], ['tax', 'Tax on profit', 'x'], ['profit', ['Profit for the financial year', 'Loss for the financial year'], 't']];
const ST_BS = [['', 'Fixed assets', 'h'], ['intang', 'Intangible assets'], ['tang', 'Tangible assets'], ['inv', 'Investments'], ['fa', 'Total fixed assets', 's'], ['', 'Current assets', 'h'], ['stock', 'Stocks'], ['debt', 'Debtors'], ['cash', 'Cash at bank and in hand'], ['ca', 'Total current assets', 's'], ['cr1', 'Creditors: amounts falling due within one year', 'c'], ['accr', 'Accruals and deferred income', 'c'], ['nca', ['Net current assets', 'Net current liabilities'], 's'], ['talcl', 'Total assets less current liabilities', 's'], ['cr2', 'Creditors: amounts falling due after more than one year', 'c'], ['prov', 'Provisions for liabilities', 'c'], ['net', ['Net assets', 'Net liabilities'], 't'], ['', 'Capital and reserves', 'h'], ['shc', 'Called up share capital'], ['ret', 'Profit and loss account']];
const ST_OTHER = [['emp', 'Average number of employees', 'n'], ['staff', 'Staff costs'], ['dirpay', 'Directors’ remuneration']];
const stNum = v => (v < 0 ? '(' : '') + gb(Math.abs(Math.round(v))) + (v < 0 ? ')' : '');
function stmt(rows, lines) {
  const cols = rows.slice(0, 4);
  // a heading only shows when a line under it does; a section with fewer than two lines isn't a statement
  const has = k => k && cols.some(r => r[k] != null);
  const used = lines.filter(([k, , t], i) => { if (t !== 'h') return has(k); for (const [k2, , t2] of lines.slice(i + 1)) { if (t2 === 'h') return false; if (has(k2)) return true; } return false; });
  if (used.filter(([, , t]) => t !== 'h').length < (lines === ST_OTHER ? 1 : 2)) return '';
  const val = (r, k, t) => { const v = r[k]; if (v == null) return null; return t === 'c' ? -Math.abs(v) : t === 'x' ? -v : v; };
  const latest = k => { const r = cols.find(x => x[k] != null); return r ? r[k] : 0; };
  const pounds = lines !== ST_OTHER;
  const head = `<tr><th scope="col"><span class="vh">Line</span></th>${cols.map((r, i) => `<th scope="col"${i > 1 ? ` class="c${i + 1}"` : ''}>${esc(shortD(r.d).replace(/^\d+ /, ''))}${pounds ? '<small>£</small>' : ''}</th>`).join('')}</tr>`;
  const body = used.map(([k, l, t]) => {
    if (t === 'h') return `<tr class="st-h"><td colspan="${cols.length + 1}"><span>${esc(l)}</span></td></tr>`;
    const lab = Array.isArray(l) ? l[latest(k) < 0 ? 1 : 0] : k === 'tax' && latest(k) < 0 ? 'Tax credit' : l;
    return `<tr${t === 's' ? ' class="st-s"' : t === 't' ? ' class="st-t"' : ''}><td class="st-l">${esc(lab)}</td>${cols.map((r, i) => { const v = val(r, k, t); return `<td${i > 1 ? ` class="c${i + 1}"` : ''}>${v == null ? '<span class="na">—</span>' : t === 'n' ? gb(v) : pounds ? stNum(v) : '£' + stNum(v)}</td>`; }).join('')}</tr>`;
  }).join('');
  return `<div class="tblw"><table class="tbl lawt fin stmt" data-nocols><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
}
const AREA = CFG.areas; // services the crawler reads from firms' websites: {key: label}
const SOCN = {li:['LinkedIn', 'in'], fb:['Facebook', 'facebook'], x:['X', 'x'], ig:['Instagram', 'instagram'], yt:['YouTube', 'youtube'], tt:['TikTok', 'tiktok']};
// social brand icons, inline (Simple Icons, CC0); LinkedIn as the plain "in" mark
const SOC_SVG = {"facebook": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z\"/></svg>", "x": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z\"/></svg>", "instagram": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077\"/></svg>", "youtube": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z\"/></svg>", "tiktok": "<svg class=\"si\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z\"/></svg>"};
const socIco = k => SOCN[k][1] === 'in' ? '<b class="lin" aria-hidden="true">in</b>' : SOC_SVG[SOCN[k][1]] || `<i class="bi bi-${SOCN[k][1]}" aria-hidden="true"></i>`;
const socHandle = (k, u) => decodeURIComponent(u.replace(/^https?:\/\/(www\.)?[^/]+\//, '').replace(/^(company|school|showcase)\//, '').replace(/\/$/, ''));
// what a social link shows: the handle, or the platform's name where the address is only an id
const socShow = (k, u) => { const h = socHandle(k, u).split(/[?#]/)[0].replace(/^(c|user)\//, ''); return !h || /^(channel|profile\.php|pages?)\b/.test(h) ? SOCN[k][0] + (k === 'yt' ? ' channel' : ' page') : h; };
const EVT = {
  listed: e => 'Added to the register data', delisted: e => 'No longer on the register data', renamed: e => `Renamed from ${tc(e.a)}`, status: e => `Status changed to \u201C${e.b}\u201D`,
  moved: e => `Registered office moved${e.b ? ' to ' + tc(e.b.replace(/ [A-Z0-9]+ [A-Z0-9]+$/, '')) + ' ' + (e.b.match(/[A-Z0-9]+ [A-Z0-9]+$/) || [''])[0] : ''}`, accounts: e => `Filed accounts made up to ${shortD(e.b)}`, 'accounts-type': e => `Accounts type changed to ${(ACC[e.b] || [e.b])[0].toLowerCase()}`,
  statement: e => 'Filed a confirmation statement', sic: e => `Business code changed to ${e.b || 'none'}`, 'owner-added': e => `New owner on record: ${e.b}`, 'owner-removed': e => `${e.a} no longer listed as an owner`,
  'web-found': e => `Website found: ${e.b}`, 'web-moved': e => `Website moved to ${e.b}`, 'office-seen': e => `Office postcode ${e.b} listed on its website`, 'office-gone': e => `Office postcode ${e.a} no longer on its website`,
  'area-added': e => `Website now lists ${(AREA[e.b] || e.b).toLowerCase()}`, 'acc-added': e => `Website now names ${ACCN[e.b] || e.b}`, 'social-added': e => `${(SOCN[e.a] || [e.a])[0]} account linked from its website`,
  'prices-found': e => 'Published prices found on its website', 'charge-new': e => +e.b - +e.a > 1 ? `Registered ${+e.b - +e.a} new charges` : 'Registered a new charge', 'charge-satisfied': e => +e.b - +e.a > 1 ? `${+e.b - +e.a} charges satisfied` : 'A charge was satisfied', 'price-changed': e => { const [k, a] = (e.a || '').split(' '); return `Published ${(PK[k] ? PK[k][0] : 'price').toLowerCase().replace(/, per hour$/, ' hourly rate')} fee changed from \u00A3${gb(+a)} to \u00A3${gb(+e.b)}`; },
};
const EV_BY = {}; for (const e of EVENTS) (EV_BY[e.n] ||= []).push(e);

// ---------- links ----------
const linker = depth => p => {
  const [pq, h] = p.split('#'); const hs = h ? '#' + h : '';
  const [u, q] = pq.split('?'); const qs = q ? '?' + q : '';
  if (MODE === 'prod') return '/' + u + qs + hs;
  return '../'.repeat(depth) + (u === '' || u.endsWith('/') ? u + 'index.html' : u) + qs + hs;
};
const firmPath = f => `firms/${f.slug}/`;
const townPath = t => `⟪townslug⟫/${townSlug(t)}/`;
const chUrl = n => 'https://find-and-update.company-information.service.gov.uk/company/' + n;

// ---------- checks ----------
const CHECKS = [
  ['active', 'Active on the register', f => f.ck.active ? 'Companies House lists it as active.' : `Companies House lists it as \u201C${f.st.toLowerCase()}\u201D.`],
  ['acc', 'Accounts filed on time', f => f.acc.due ? (f.ck.acc ? `Next accounts due by ${longD(f.acc.due)}.` : `Accounts were due by ${longD(f.acc.due)} and are shown as overdue.`) : 'No accounts due date on the register.'],
  ['cs', 'Confirmation statement up to date', f => f.cs.due ? (f.ck.cs ? `Next statement due by ${longD(f.cs.due)}.` : `The statement was due by ${longD(f.cs.due)} and is shown as overdue.`) : 'No confirmation statement date on the register.'],
  ['trade', 'Files trading accounts', f => !f.acc.last ? 'No accounts filed yet.' : f.accR > 0 ? `Last accounts: ${f.accL.toLowerCase()}, made up to ${longD(f.acc.last)}.` : `Last accounts were filed as ${f.accL.toLowerCase()}.`],
  ['age', 'Trading for 3 years or more', f => f.inc ? `Incorporated ${longD(f.inc)}, ${ageTxt(f.inc)} ago.` : 'No incorporation date on the register.'],
  ['own', 'Owners on record', f => f.own.length ? `${plural(f.own.length, 'person or company', 'people or companies')} with significant control named.` : f.stmt ? 'A statement is filed instead of naming owners.' : 'No people with significant control on record.'],
];
const scPill = (sc, long = false) => sc == null ? '<span class="na">\u2014</span>' : `<span class="scp s${sc}" title="${NAME} checks: ${sc} of 6 passed">${long ? `${sc} of 6 passed` : `${sc}/6`}</span>`;
const BADGE_MONTH = NOW.toLocaleDateString('en-GB', {month:'short', year:'numeric', timeZone:'UTC'});
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';

// ---------- icons ----------
const ICO = {
  home:'<path d="M12 3.2 2.6 11a1 1 0 0 0 1.3 1.5l.6-.5V20a1.5 1.5 0 0 0 1.5 1.5h3.5v-6h5v6H18A1.5 1.5 0 0 0 19.5 20v-8l.6.5a1 1 0 0 0 1.3-1.5z"/>',
  grid:'<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  pin:'<path fill-rule="evenodd" d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.3 6.2 11.6 6.9 12.3a.9.9 0 0 0 1.2 0c.7-.7 6.9-7 6.9-12.3A7.5 7.5 0 0 0 12 2zm0 4.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/>',
  info:'<path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1.3 8.5v7h2.6v-7zm1.3-4.3a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z"/>',
  chart:'<path d="M4 20V10.5h3.6V20zm6.2 0V4h3.6v16zm6.2 0v-6.5H20V20z"/>',
  pulse:'<path d="M2 12.5h4.2l2.3-6 4 12.5 3-9.2 1.6 2.7H22v2.2h-5.9l-.9-1.5-3.2 9.8L8.4 10.8 7.6 14.7H2z"/>',
  tag:'<path fill-rule="evenodd" d="M2.5 11.4V4A1.5 1.5 0 0 1 4 2.5h7.4a1.5 1.5 0 0 1 1 .44l8.6 8.6a1.5 1.5 0 0 1 0 2.12l-7.4 7.4a1.5 1.5 0 0 1-2.12 0l-8.6-8.6a1.5 1.5 0 0 1-.44-1.06zM7.5 5.6a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8z"/>',
  map:'<path fill-rule="evenodd" d="M8.6 3.1a1 1 0 0 1 .8 0l5.6 2.4 5.1-2.2A1 1 0 0 1 21.5 4.2v14.1a1 1 0 0 1-.6.9l-5.5 2.4a1 1 0 0 1-.8 0L9 19.2l-5.1 2.2A1 1 0 0 1 2.5 20.5V6.4a1 1 0 0 1 .6-.9zM10 5.6v11.7l4 1.7V7.3z"/>',
  podium:'<path d="M9 7.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V21H9zM2.5 12.5a1 1 0 0 1 1-1H7.5V21h-5zm14 3h4a1 1 0 0 1 1 1V21h-5zM12 1.8l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 3.9l2-.3z"/>',
  doc:'<path fill-rule="evenodd" d="M6.5 2h7.4a1.5 1.5 0 0 1 1.06.44l4.6 4.6A1.5 1.5 0 0 1 20 8.1v12.4a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 5 20.5v-17A1.5 1.5 0 0 1 6.5 2zM8 12v1.9h8V12zm0 4v1.9h5.5V16zm5.5-12v4.5H18z"/>',
  filter:'<path d="M3.2 4h17.6a1 1 0 0 1 .8 1.6L15 14v5.4a1 1 0 0 1-.55.9l-3 1.5A1 1 0 0 1 10 20.9V14L2.4 5.6A1 1 0 0 1 3.2 4z"/>',
  db:'<path d="M12 2.5c4.7 0 8.5 1.6 8.5 3.5S16.7 9.5 12 9.5 3.5 7.9 3.5 6 7.3 2.5 12 2.5zM3.5 8.6C5.2 10 8.4 11 12 11s6.8-1 8.5-2.4V12c0 1.9-3.8 3.5-8.5 3.5S3.5 13.9 3.5 12zm0 6c1.7 1.4 4.9 2.4 8.5 2.4s6.8-1 8.5-2.4V18c0 1.9-3.8 3.5-8.5 3.5S3.5 19.9 3.5 18z"/>',
  cmp:'<path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h5A1.5 1.5 0 0 1 11 4.5v15A1.5 1.5 0 0 1 9.5 21h-5A1.5 1.5 0 0 1 3 19.5zm10 0A1.5 1.5 0 0 1 14.5 3h5A1.5 1.5 0 0 1 21 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-5a1.5 1.5 0 0 1-1.5-1.5z"/>',
  code:'<path d="M8.3 5.9 2.2 12l6.1 6.1 1.6-1.6L5.4 12l4.5-4.5zm7.4 0-1.6 1.6 4.5 4.5-4.5 4.5 1.6 1.6 6.1-6.1z"/>',
  scale:'<path d="M11 3h2v2.1l5.5 1.4 2.4 6.3A3.5 3.5 0 0 1 18 15a3.5 3.5 0 0 1-2.9-2.2l2.1-5.4L13 6.3V19h4v2H7v-2h4V6.3L6.8 7.4l2.1 5.4A3.5 3.5 0 0 1 6 15a3.5 3.5 0 0 1-2.9-2.2l2.4-6.3L11 5.1zM6 8.6l-1.4 3.7h2.8zm12 0-1.4 3.7h2.8z"/>',
};
Object.assign(ICO, {
  list:'<path d="M3 5.5A1.5 1.5 0 0 1 4.5 4h1A1.5 1.5 0 0 1 7 5.5v1A1.5 1.5 0 0 1 5.5 8h-1A1.5 1.5 0 0 1 3 6.5zm6 0A1.5 1.5 0 0 1 10.5 4h9A1.5 1.5 0 0 1 21 5.5v1A1.5 1.5 0 0 1 19.5 8h-9A1.5 1.5 0 0 1 9 6.5zm-6 6A1.5 1.5 0 0 1 4.5 10h1A1.5 1.5 0 0 1 7 11.5v1A1.5 1.5 0 0 1 5.5 14h-1A1.5 1.5 0 0 1 3 12.5zm6 0a1.5 1.5 0 0 1 1.5-1.5h9a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 9 12.5zm-6 6A1.5 1.5 0 0 1 4.5 16h1A1.5 1.5 0 0 1 7 17.5v1A1.5 1.5 0 0 1 5.5 20h-1A1.5 1.5 0 0 1 3 18.5zm6 0a1.5 1.5 0 0 1 1.5-1.5h9a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 9 18.5z"/>',
  flag:'<path d="M5 2.5a1 1 0 0 1 1 1V4h12.6a1 1 0 0 1 .8 1.6L16.6 9.5l2.8 3.9a1 1 0 0 1-.8 1.6H6v6.5a1 1 0 1 1-2 0v-18a1 1 0 0 1 1-1z"/>',
  check:'<path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm4.7 6.3a1 1 0 0 0-1.4 0L10.5 13l-1.8-1.8a1 1 0 1 0-1.4 1.4l2.5 2.5a1 1 0 0 0 1.4 0l5.5-5.4a1 1 0 0 0 0-1.4z"/>',
  shield:'<path fill-rule="evenodd" d="M11.6 2.1a1 1 0 0 1 .8 0l7.5 3a1 1 0 0 1 .6.9v5.2c0 4.8-3.2 8.9-8.2 10.7a1 1 0 0 1-.6 0C6.7 20.1 3.5 16 3.5 11.2V6a1 1 0 0 1 .6-.9zm4.1 7.2a1 1 0 0 0-1.4 0L11 12.6l-1.3-1.3a1 1 0 1 0-1.4 1.4l2 2a1 1 0 0 0 1.4 0l4-4a1 1 0 0 0 0-1.4z"/>',
  building:'<path fill-rule="evenodd" d="M4.5 2h9A1.5 1.5 0 0 1 15 3.5V8h4.5A1.5 1.5 0 0 1 21 9.5V20h1v2H2v-2h1V3.5A1.5 1.5 0 0 1 4.5 2zM6 5v2h2V5zm4 0v2h2V5zM6 9v2h2V9zm4 0v2h2V9zm-4 4v2h2v-2zm4 0v2h2v-2zm6-1v2h2v-2zm0 4v2h2v-2zm-8 1v3h4v-3z"/>',
  case:'<path fill-rule="evenodd" d="M9 3h6a1.5 1.5 0 0 1 1.5 1.5V6h3A1.5 1.5 0 0 1 21 7.5V11H3V7.5A1.5 1.5 0 0 1 4.5 6h3V4.5A1.5 1.5 0 0 1 9 3zm.5 2v1h5V5zM3 12.5h7.5V14h3v-1.5H21v6a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>',
  cal:'<path d="M4.5 4H7V3a1 1 0 0 1 2 0v1h6V3a1 1 0 1 1 2 0v1h2.5A1.5 1.5 0 0 1 21 5.5V8H3V5.5A1.5 1.5 0 0 1 4.5 4zM3 9.5h18v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"/>',
  people:'<path d="M9 3.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM2 19c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5v1a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1zm14.5-15a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm1.3 9.6c2.5.5 4.2 2.3 4.2 4.9V20a1 1 0 0 1-1 1h-3.2c.1-.3.2-.6.2-1v-1c0-2.1-.9-3.9-2.4-5.2.7-.2 1.4-.2 2.2-.2z"/>',
  key:'<path fill-rule="evenodd" d="M15 2a7 7 0 1 1-2.4 13.6L11 17.2V19H9v2H6.5A1.5 1.5 0 0 1 5 19.5v-2.4a1.5 1.5 0 0 1 .44-1.06l3-3A7 7 0 0 1 15 2zm1.5 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/>',
  calc:'<path fill-rule="evenodd" d="M6.5 2h11A1.5 1.5 0 0 1 19 3.5v17a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20.5v-17A1.5 1.5 0 0 1 6.5 2zm1 2.5v4h9v-4zm0 6.5v2h2v-2zm3.5 0v2h2v-2zm3.5 0v2h2v-2zm-7 3.5v2h2v-2zm3.5 0v2h2v-2zm3.5 0v5h2v-5zm-7 3.5v1.5h2V18zm3.5 0v1.5h2V18z"/>',
  web:'<path fill-rule="evenodd" d="M4.5 3h15A1.5 1.5 0 0 1 21 4.5V7H3V4.5A1.5 1.5 0 0 1 4.5 3zm1.5 1.3a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8zm3 0a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8z"/><path d="M3 8.5h18v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"/>'
});
const CHEV = '<svg class="chev" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.3 9.3a1 1 0 0 1 1.4 0L12 13.6l4.3-4.3a1 1 0 1 1 1.4 1.4l-5 5a1 1 0 0 1-1.4 0l-5-5a1 1 0 0 1 0-1.4z"/></svg>';
// a sidebar section: a filled icon, its name and a chevron; collapses. The panel opens the first one.
const acc = (icon, head, inner) => `<details class="sacc"><summary>${ico(icon)}<span>${head}</span>${CHEV}</summary><div class="sab">${inner}</div></details>`;
const ico = k => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICO[k]}</svg>`;
const MODEBTN = `<button class="mode" id="mode" title="Light or dark mode" type="button" aria-label="Switch to dark mode"><svg class="moon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.6 14.3a.9.9 0 0 0-1.2-1A7.5 7.5 0 0 1 10.7 4.6a.9.9 0 0 0-1-1.2A9 9 0 1 0 20.6 14.3z"/></svg><svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>`;
const ICON_ATTR = `alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onload="if(this.naturalWidth<24){this.remove()}else{this.parentNode.classList.add('hf')}" onerror="this.remove()"`;
// a logo's tone, once tools/logo-tone.mjs has read this logo (d dark ink, l white ink, w/k/o its own light/dark/coloured box)
const logoTone = w => w && w.logo && w.ltu === w.logo && w.lt !== 'x' ? w.lt || '' : '';
// the small square icon: the site's own icon, else its logo, but only a logo known to show on the tile's white background
const iconOf = f => f.web && (f.web.icon || (/^[dwko]$/.test(logoTone(f.web)) ? f.web.logo : '')) || '';
const monoSpan = (f, cls = 'mono') => `<span class="${cls}${mono(f).length > 3 ? ' m4' : ''}">${esc(mono(f))}${iconOf(f) ? `<img src="${esc(iconOf(f))}" ${ICON_ATTR}>` : ''}</span>`;

// ---------- layout ----------
const CSS = ['src/base.css', 'src/blog.css', 'src/dash.css', 'src/theme.css', 'src/spacing.css', 'src/shell.css', 'src/pulse.css', 'src/pages.css', 'src/law.css', 'src/ui.css', 'src/firm2.css', 'src/scale.css', 'src/system.css'].map(f => fs.readFileSync(path.join(ENG, f), 'utf8')).join('\n') + (CFG.css || '');
const asset = f => CFG.fillJs(fs.readFileSync(path.join(ENG, 'src', f), 'utf8'));
// the menu: one list, used in the header, the side menu, the mobile menu and the footer
const MENU = [
  ['insights/', 'insights', 'chart', 'Dashboard', 'Market dashboard'],
  ['directory/', 'dir', 'grid', 'Directory', '⟪dirTitle⟫'],
  ...(CFG.calc ? [['calculator/', 'calc', 'calc', 'Cost calculator', '⟪calcMenu⟫']] : []),
  ['regions/', 'regions', 'map', 'Regions', 'Regions and towns'],
  ['rankings/', 'rankings', 'podium', 'Rankings', 'Rankings'],
  ['changes/', 'changes', 'pulse', 'Market moves', 'Market moves'],
  ...(T_ON ? [['tenders/', 'tenders', 'doc', 'Tenders', 'Open tenders']] : []),
  ['index/', 'index', 'doc', 'Index', '⟪indexTitle⟫'],
  ['api/', 'api', 'code', 'API & MCP', 'API and MCP'],
];
const HEAD_MENU = ['insights', 'dir', 'calc', 'regions', 'rankings', 'index', 'api'];
const nav = (L, active) => `<header class="nav"><div class="wrap">
<a class="brand" href="${L('')}" aria-label="${NAME} home">${NAME}</a>
<nav class="links" aria-label="Main">${MENU.filter(m => HEAD_MENU.includes(m[1])).map(([u, k, , l]) => `<a href="${L(u)}"${active === k ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav>
<a class="spons" href="mailto:${EMAIL}?subject=Claim%20a%20listing">Claim your firm</a><button class="mbtn" id="mbtn" type="button" aria-label="Menu" aria-expanded="false" aria-controls="mnav"><svg class="i-open" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="5.5" width="18" height="2.6" rx="1"/><rect x="3" y="10.7" width="18" height="2.6" rx="1"/><rect x="3" y="15.9" width="18" height="2.6" rx="1"/></svg><svg class="i-close" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="2.5" y="10.7" width="19" height="2.6" rx="1" transform="rotate(45 12 12)"/><rect x="2.5" y="10.7" width="19" height="2.6" rx="1" transform="rotate(-45 12 12)"/></svg></button></div>
<nav class="mnav" id="mnav" aria-label="Mobile"><div class="wrap">
${MENU.map(([u, , , , l]) => `<a href="${L(u)}">${esc(l)} <span aria-hidden="true">\u203A</span></a>`).join('')}<a href="${L('about/')}">About the data <span aria-hidden="true">\u203A</span></a>
<p class="nh">Biggest towns</p><div class="cats">${TOWN_LIST.filter(([t]) => TOWN_PAGED.has(t)).slice(0, 8).map(([t]) => `<a href="${L(townPath(t))}">⟪Pros⟫ in ${esc(t)} <span aria-hidden="true">\u203A</span></a>`).join('')}</div>
</div></nav></header>`;
const footer = () => `<footer class="foot"><div class="wrap"><span>© ${NOW.getUTCFullYear()} ${NAME}. Company data from Companies House, licensed under the Open Government Licence v3.0. Facts only: not a recommendation, and not an accreditation register.${PROMO ? ` Sister site of <a href="${OPTIX}">⟪optix⟫</a>.` : ''}</span></div></footer>`;
const ORG_ID = SITE + '/#org', WEB_ID = SITE + '/#website';
const graphLD = ({canon, title, desc, main, crumbs}) => ld => {
  const nodes = ld.map(({['@context']: _, ...n}) => n);
  const site = {'@type':'WebSite', '@id':WEB_ID, name:NAME, url:SITE + '/', inLanguage:'en-GB', publisher:{'@id':ORG_ID}};
  const org = {'@type':'Organization', '@id':ORG_ID, name:NAME, url:SITE + '/', logo:{'@type':'ImageObject', url:SITE + '/assets/icon.svg'}, description:'Directory of UK ⟪firms⟫ built from the Companies House register.'};
  const web = {'@type':'WebPage', '@id':canon + '#webpage', url:canon, name:title, description:desc, inLanguage:'en-GB', isPartOf:{'@id':WEB_ID}, publisher:{'@id':ORG_ID}, dateModified:ISO, ...(crumbs ? {breadcrumb:{'@id':canon + '#breadcrumb'}} : {}), ...(main ? {mainEntity:{'@id':main}, about:{'@id':main}} : {})};
  const out = [];
  for (const n of nodes) {
    if (n['@type'] === 'WebSite') Object.assign(site, n, {'@id':WEB_ID});
    else if (n['@type'] === 'CollectionPage') Object.assign(web, n, {'@type':'CollectionPage', '@id':canon + '#webpage', url:canon});
    else if (n['@type'] === 'BreadcrumbList') out.push({...n, '@id':canon + '#breadcrumb'});
    else out.push(n);
  }
  return {'@context':'https://schema.org', '@graph':JSON.parse(JSON.stringify([org, site, web, ...out]))};
};
const crumbLD = items => ({'@context':'https://schema.org', '@type':'BreadcrumbList', itemListElement:items.map(([n, u], i) => ({'@type':'ListItem', position:i + 1, name:n, item:SITE + '/' + u}))});
// detail pages: Back (to wherever you came from on the site, filters and scroll kept; else the parent page) and the trail
const crumbBar = (L, crumbs) => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${[['Home', ''], ...crumbs].map(([n, u], i, a) => i === a.length - 1 ? `<li aria-current="page"><span>${esc(n)}</span></li>` : `<li><a href="${L(u)}">${esc(n)}</a></li>`).join('')}</ol></nav>`;
const cur = (on, exact) => on ? ` aria-current="${exact ? 'page' : 'true'}"` : '';
const sideNav = (L, active, p) => `<nav class="anav" aria-label="Main"><a href="${L('')}"${cur(active === 'home', true)}>${ico('home')}Home</a>${MENU.map(([u, k, ic, l]) => `<a href="${L(u)}"${cur(active === k, p === u)}>${ico(ic)}${esc(l)}${k === 'dir' ? `<em>${gb(LIVE.length)}</em>` : ''}</a>`).join('')}<a href="${L('about/')}"${cur(active === 'about', true)}>${ico('info')}About the data</a></nav>`;
// the intelligence sidebar: every data view, grouped; a section's own pages open beneath it when you're in it
const dashSide = (L, p) => {
  const on = u => p === u || (u === 'directory/' && (p.startsWith('firms/') || p === 'firm/')) || (u === '⟪townslug⟫/' && p.startsWith('⟪townslug⟫/')) || (u === 'index/' && p.startsWith('index/')) || (u === 'regions/' && p.startsWith('regions/')) || (u === 'data/' && p.startsWith('data/'));
  const a = (u, label, em) => `<a href="${L(u)}"${on(u) ? ` aria-current="${p === u ? 'page' : 'true'}"` : ''}>${esc(label)}${em != null ? `<em>${em}</em>` : ''}</a>`;
  const sub = (show, items) => show ? `<div class="dsub2">${items.map(([u, l, em]) => `<a href="${L(u)}"${cur(p === u, true)}>${esc(l)}${em != null ? `<em>${em}</em>` : ''}</a>`).join('')}</div>` : '';
  return `<a class="dback" href="${L('')}"><span aria-hidden="true">\u2039</span> Home</a>
<nav class="sgrp dg" aria-label="Overview"><div class="sgh">Overview</div>${a('insights/', 'Dashboard', null, 'chart')}${a('regions/', 'Regional intelligence', null, 'map')}${sub(p.startsWith('regions/'), REG_ON.map(r => [regPath(r), r, gb(REGF[r].length)]))}${a('index/', '⟪Sector⟫ Market Index', null, 'doc')}${sub(p.startsWith('index/'), EDITIONS.map(m => [idxPath(m), mLabel(m), idxOf(m)]))}</nav>
<nav class="sgrp dg" aria-label="Directory"><div class="sgh">Directory</div>${a('directory/', '⟪Firms⟫', gb(LIVE.length), 'grid')}${a('⟪townslug⟫/', 'Towns', gb(TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN).length), 'pin')}${a('explorer/', 'Data Explorer', null, 'filter')}</nav>
<nav class="sgrp dg" aria-label="Data intelligence"><div class="sgh">Data intelligence</div>${CFG.calc ? a('calculator/', 'Cost calculator', null, 'calc') : ''}${a('changes/', 'Market trends', null, 'pulse')}${T_ON ? a('tenders/', 'Open tenders', T_OPEN.length ? gb(T_OPEN.length) : null, 'doc') + a('tenders/awarded/', 'Recently awarded', null, 'podium') : ''}${a('rankings/', 'Rankings', null, 'podium')}${a('explorer/?view=compare', 'Compare firms', null, 'cmp')}</nav>
<nav class="sgrp dg" aria-label="Research tools"><div class="sgh">Research tools</div>${a('data/', 'Datasets', String(DATASETS.length), 'db')}${a('api/', 'API & MCP', null, 'code')}${a('about/', 'About the data', null, 'info')}</nav>
<div class="dsoon"><div class="sgh">Coming soon</div><span>Ask ${NAME} AI</span><span>⟪soonData⟫</span><span>Saved research and alerts</span></div>`;
};
// the sister Optix brand, from the same team
const OPTIX_CARD = (src = 'site') => `<a class="mc sp" href="${OPTIX}/?utm_source=⟪slug⟫&amp;utm_medium=referral&amp;utm_campaign=${src}"><span class="k">For ⟪pros⟫</span><h2>⟪optixCardH⟫</h2><p>⟪optixCardP⟫</p><span class="more">See ⟪optix⟫ \u2192</span></a>`;
// collapsible sidebar (icon rail on desktop) and search boxes that work without native form submission (the claude.ai viewer blocks it)
const GCOL = "<button type=\"button\" class=\"gcol\" id=\"gcol\" aria-label=\"Collapse sidebar\" aria-pressed=\"false\" title=\"Collapse sidebar\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M9 4v16\"/><path d=\"M16 10l-2 2 2 2\"/></svg></button>";
const SB_EARLY = ";try{if(localStorage.getItem('⟪slug⟫-sb')==='c')document.documentElement.dataset.sb='c'}catch(e){}";
const SB_JS = "<script data-sb>(()=>{document.querySelectorAll('form.gsearch,form.hsearch').forEach(f=>f.addEventListener('submit',e=>{if(e.defaultPrevented)return;e.preventDefault();const i=f.querySelector('input[name=q]'),v=i?i.value.trim():'';location.href=f.getAttribute('action')+(v?'?q='+encodeURIComponent(v):'')}));const r=document.documentElement,b=document.getElementById('gcol'),s=document.getElementById('side');if(!b||!s)return;const wide=()=>matchMedia('(min-width:981px)').matches,isC=()=>r.dataset.sb==='c';let tip=null;const set=(c,save)=>{if(save){r.classList.add('sbanim');setTimeout(()=>{r.classList.remove('sbanim');dispatchEvent(new Event('resize'))},230)}if(c)r.dataset.sb='c';else delete r.dataset.sb;const t=c?'Expand sidebar':'Collapse sidebar';b.setAttribute('aria-pressed',c);b.setAttribute('aria-label',t);b.title=t;if(tip)tip.classList.remove('on');if(save)try{localStorage.setItem('⟪slug⟫-sb',c?'c':'')}catch(e){}};set(isC());b.addEventListener('click',()=>set(!isC(),true));const lab=el=>{const t=el.matches('form')?el.querySelector('input'):el.querySelector('span');return t?(t.placeholder||t.textContent).trim():''};const item=e=>e.target.closest&&e.target.closest('.snav a,.sacc>summary,.gsearch');s.addEventListener('pointerover',e=>{const el=item(e);if(!el||!isC()||!wide())return;if(!tip){tip=document.createElement('div');tip.className='sbtip';tip.setAttribute('aria-hidden','true');document.body.appendChild(tip)}const q=el.getBoundingClientRect();tip.textContent=lab(el);tip.style.left=(s.getBoundingClientRect().right+8)+'px';tip.style.top=(q.top+q.height/2)+'px';tip.classList.add('on')});s.addEventListener('pointerout',e=>{if(tip&&!(e.relatedTarget&&item({target:e.relatedTarget})))tip.classList.remove('on')});s.addEventListener('scroll',()=>{if(tip)tip.classList.remove('on')},{passive:true});s.addEventListener('click',e=>{if(!isC()||!wide())return;const m=e.target.closest('.sacc>summary');if(m){e.preventDefault();set(false,true);m.parentElement.open=true;return}const q=e.target.closest('.gsearch');if(q){e.preventDefault();set(false,true);const i=q.querySelector('input');if(i)i.focus()}},true);s.addEventListener('focusin',e=>{if(isC()&&wide()&&e.target.matches('.gsearch input'))set(false,true)})})();</script>";
// a card left alone on its row (half or two-thirds width, blank space beside it) stretches to the full width
const FILL_JS = "<script data-fill>(()=>{const run=()=>{for(const g of document.querySelectorAll('.dgrid,.insg,.dsgrid,.tnd,.pcols,.minis')){const K=[...g.children];K.forEach(k=>k.classList.remove('rfill'));const cs=getComputedStyle(g);if(cs.display!=='grid'||cs.gridTemplateColumns.split(' ').length<2)continue;const rows=new Map();for(const k of K){if(k.hidden||!k.offsetParent)continue;const t=Math.round(k.offsetTop);if(!rows.has(t))rows.set(t,[]);rows.get(t).push(k)}const W=g.clientWidth;for(const r of rows.values())if(r.length===1&&r[0].offsetWidth<W*.8)r[0].classList.add('rfill')}};let t;const go=()=>{clearTimeout(t);t=setTimeout(run,80)};run();addEventListener('load',run);addEventListener('resize',go);const d=document.getElementById('dash');if(d)new MutationObserver(go).observe(d,{childList:true,subtree:true})})();</script>";
const HOME_SUBMIT = "<script data-sb>(()=>{document.querySelectorAll('form.gsearch,form.hsearch').forEach(f=>f.addEventListener('submit',e=>{if(e.defaultPrevented)return;e.preventDefault();const i=f.querySelector('input[name=q]'),v=i?i.value.trim():'';location.href=f.getAttribute('action')+(v?'?q='+encodeURIComponent(v):'')}));})();</script>";
const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M10.5 2.5a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 2.7a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6z"/><path d="M15.4 17.3l1.9-1.9 4.3 4.3a1.35 1.35 0 0 1-1.9 1.9z"/></svg>';
// ---------- app shell: sections along the top, the page's own controls down the side ----------
const SECTIONS = [
  ['Overview', [['insights/', 'Dashboard'], ['regions/', 'Regions']]],
  ['Directory', [['directory/', '⟪Firms⟫'], ['⟪townslug⟫/', 'Towns'], ['explorer/', 'Data Explorer'], ['explorer/?view=compare', 'Compare firms']]],
  ['Intelligence', [...(CFG.calc ? [['calculator/', 'Cost calculator']] : []), ['changes/', 'Market moves'], ...(T_ON ? [['tenders/', 'Open tenders'], ['tenders/awarded/', 'Recently awarded']] : []), ['consolidation/', 'Consolidation'], ['borrowing/', 'Borrowing'], ['rankings/', 'Rankings']]],
  ['Research', [['index/', '⟪Sector⟫ Market Index']]],
  ['Data', [['data/', 'Datasets'], ['api/', 'API & MCP'], ['about/', 'About the data']]],
];
const SUB_RX = {'directory/': /^(directory|firms|firm)\//, 'regions/': /^regions\//, 'index/': /^index\//, '⟪townslug⟫/': /^⟪townslug⟫\//, 'data/': /^data\//};
const subOn = (u, p) => u === p || !!(SUB_RX[u] && SUB_RX[u].test(p));
const secOf = p => SECTIONS.find(([, subs]) => subs.some(([u]) => subOn(u, p))) || SECTIONS[0];
const BURGER = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="5.5" width="18" height="2.6" rx="1"/><rect x="3" y="10.7" width="18" height="2.6" rx="1"/><rect x="3" y="15.9" width="18" height="2.6" rx="1"/></svg>';
const subLinks = (L, p, subs) => subs.map(([u, l]) => `<a href="${L(u)}"${subOn(u, p) ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('');
const gtop = (L, p, lab, rail = false) => { const [cur] = p === '' ? [null] : secOf(p);
  return `<header class="gtop" id="gtop">
<button type="button" class="gbtn gmenu" data-open="navd" aria-controls="navd" aria-expanded="false" aria-label="Menu">${BURGER}</button>${rail ? GCOL : ''}
<a class="gbrand" href="${L('insights/')}" aria-label="${NAME} Intelligence dashboard"><b>${NAME}</b><small>Intelligence</small></a>
<nav class="gnav" aria-label="Sections">${SECTIONS.map(([s, subs], i) => `<a href="${L(subs[0][0])}" data-sec="${i}"${s === cur ? ' class="on" aria-current="true"' : ''}>${s}</a>`).join('')}</nav>
<span class="gsp"></span>
${lab ? `<button type="button" class="gbtn gctl" data-open="side" aria-controls="side" aria-expanded="false">${esc(lab)}</button>` : ''}${MODEBTN}
</header>`; };
const navDrawer = (L, p) => `<div class="navd" id="navd" aria-label="Menu"><div class="ah"><a class="sdmark" href="${L('insights/')}"><span>${NAME}<small>Intelligence</small></span></a><button type="button" class="sclose" data-close aria-label="Close menu">×</button></div>
${SIDE_SEARCH(L, 'tq2')}
<a class="dback" href="${L('')}"><span aria-hidden="true">‹</span> Home</a>
${SECTIONS.map(([s, subs]) => `<nav class="slist" aria-label="${s}"><div class="sgh">${s}</div>${subLinks(L, p, subs)}</nav>`).join('')}
<div class="nfoot"><button type="button" class="mode mode2" aria-label="Switch to dark mode">Light or dark mode</button></div></div>`;
const SIDE_SEARCH = (L, id = 'tq') => `<form class="gsearch ssearch" role="search" action="${L('search/')}" method="get">${SEARCH_ICON}<label class="vh" for="${id}">Search ⟪firms⟫</label><input id="${id}" name="q" type="search" placeholder="Search ⟪firms⟫" autocomplete="off"><kbd class="skbd" aria-hidden="true">/</kbd></form>`;
// the section's pages, at the top of the sidebar: the page you're on, with a back button to the others
const SUB_ICO = {'insights/':'chart', 'regions/':'map', 'index/':'pulse', 'directory/':'grid', '⟪townslug⟫/':'home', 'explorer/':'filter', 'pricing/':'tag', 'changes/':'pulse', 'consolidation/':'key', 'borrowing/':'building', 'rankings/':'podium', 'explorer/?view=compare':'cmp', 'data/':'db', 'api/':'code', 'about/':'info'};
const secNav = (L, p) => { const [sec, subs] = secOf(p), cur = subs.find(([u]) => subOn(u, p)) || subs[0];
  const item = ([u, l], on) => `<a href="${L(u)}"${on ? ' aria-current="page"' : ''}>${ico(SUB_ICO[u] || 'list')}<span>${esc(l)}</span></a>`;
  // every page in the section stays visible, the current one marked; the top nav swaps in another section's list on hover/focus
  return `<div class="snav snflat">${SECTIONS.map(([s, ss], i) => `<nav class="snl" id="snl${s === sec ? '' : i}" data-sec="${i}" aria-label="${esc(s)}"${s === sec ? '' : ' hidden'}><div class="snl-h">${esc(s)}</div>${ss.map(x => item(x, x === cur)).join('')}</nav>`).join('')}</div>`; };
// a page's own controls: [label, html] (a bare string is a filter panel), under the section's pages
const sidePanel = (side, top = '', L) => { const [lab, html] = Array.isArray(side) ? side : side ? ['Filters', side] : ['Menu', ''];
  return `<aside class="aside" id="side" aria-label="${esc(lab)}"><div class="ah"><b>${esc(lab)}</b><button type="button" class="sclose" data-close aria-label="Close ${esc(lab.toLowerCase())}">×</button></div><div class="sbody">${top ? SIDE_SEARCH(L) + top : ''}${html.replace('<details class="sacc">', '<details class="sacc" open>')}</div></aside>`; };
const SIDE_ICO = {Regions:'map', Editions:'pulse', Services:'tag', Towns:'home', Datasets:'db', Rankings:'podium', Consolidation:'key', Borrowing:'building', Tools:'calc', 'Market analysis, UK':'chart'};
const sideList = (L, p, head, items) => acc(SIDE_ICO[head] || 'list', esc(head), `<nav class="slist" aria-label="${esc(head)}">${items.map(([u, l, em, at = '']) => `<a href="${/^[#?]/.test(u) ? u : L(u)}"${u === p ? ' aria-current="page"' : ''}${at}>${esc(l)}${em != null ? `<em>${em}</em>` : ''}</a>`).join('')}</nav>`);
const SIDE_REG = (L, p) => ['Regions', sideList(L, p, 'Regions', [['regions/', 'All regions', null], ...REG_ON.map(r => [regPath(r), r, gb(REGF[r].length)])])];
const SIDE_IDX = (L, p) => ['Editions', sideList(L, p, 'Editions', EDITIONS.map(m => [idxPath(m), mLabel(m), idxOf(m)]))];
const SIDE_PRICE = (L, p) => ['Services', sideList(L, p, 'Services', [['pricing/', 'All services', gb(PRICED.length)], ...PSEC_ON.map(sec => [pricePath(sec.s), sec.short, gb(PRICED.filter(f => sec.keys.some(k => pv(f, k) != null)).length)])]) + sideList(L, p, 'Tools', [['pricing/calculator/', 'Fee calculator', null]])];
const SIDE_TOWN = (L, p) => ['Towns', sideList(L, p, 'Towns', [['⟪townslug⟫/', 'All towns', null], ...TOWN_LIST.filter(([t]) => TOWN_PAGED.has(t)).map(([t, l]) => [townPath(t), t, gb(l.length)])])];
const SIDE_DATA = (L, p) => ['Datasets', sideList(L, p, 'Datasets', [['data/', 'All datasets', String(DATASETS.length)], ...DATASETS.map(x => [dataPath(x.s), x.h, null])])];
const shell = (L, active, p, body, crumbs, dash, side = '') => { const lab = side ? (Array.isArray(side) ? side[0] : 'Filters') : '', top = p === '' ? '' : secNav(L, p);
  return `<a class="skip" href="#content">Skip to content</a>
${gtop(L, p, lab, !!(side || top))}
<div class="appx dsh${side || top ? '' : ' noside'}">
${side || top ? sidePanel(side, top, L) : ''}
<div class="amain">
<div class="pgc" id="content">
${crumbs && crumbs.length >= 2 ? `<div class="bcb">${crumbBar(L, crumbs)}</div>` : ''}
${/<main[\s>]/.test(body) ? body : `<main>${body}</main>`}
${footer(L, true)}
</div></div></div>
${navDrawer(L, p)}
<div class="scrim" id="scrim" hidden></div>`; };
const SHELL_JS = `<script>{const $=i=>document.getElementById(i),k=$('scrim');let cur=null,from=null;const ex=(el,v)=>document.querySelectorAll('[aria-controls="'+el.id+'"]').forEach(b=>b.setAttribute('aria-expanded',v));
const hide=()=>{if(!cur)return;cur.classList.remove('open');ex(cur,false);k.hidden=true;document.body.style.overflow='';const f=from;cur=from=null;if(f)f.focus()};
const show=(el,b)=>{if(!el)return;if(cur)hide();cur=el;from=b||null;el.classList.add('open');ex(el,true);k.hidden=false;document.body.style.overflow='hidden';const c=el.querySelector('[data-close]');if(c)c.focus()};
window.sdFilters=v=>v?show($('side')):hide();
{const b=$('bcback');if(b){let same=false;try{same=!!document.referrer&&new URL(document.referrer).origin===location.origin&&document.referrer!==location.href}catch(e){}if(same){b.title='Back to the page you came from';b.addEventListener('click',e=>{if(history.length>1){e.preventDefault();history.back()}})}}}
const accOn=()=>document.querySelectorAll('#side details.sacc:not([open])').forEach(d=>{if(d.querySelector('[aria-current],input[type=checkbox]:checked,input[type=radio]:checked:not([value=""]),[role=tab][aria-selected=true]:not(:first-child)')||[...d.querySelectorAll('input[type=number]')].some(i=>i.value)||[...d.querySelectorAll('select')].some(s=>s.selectedIndex>0))d.open=true});
window.sdAcc=accOn;addEventListener('load',accOn);addEventListener('pageshow',accOn);
document.addEventListener('click',e=>{const o=e.target.closest('[data-open]');if(o){show($(o.dataset.open),o);return}if(e.target.closest('[data-close]')||e.target===k)hide()});
{const a=document.querySelector('#side'),open=(l,b,key)=>{if(!a||!l)return false;a.classList.add('snopen');a.querySelectorAll('.snl').forEach(x=>x.hidden=x!==l);if(b)b.setAttribute('aria-expanded','true');if(window.innerWidth<=980&&window.sdShow)sdShow(a);if(key){const f=l.querySelector('a[aria-current]')||l.querySelector('a');if(f)f.focus()}return true};
const b=document.querySelector('.snback');if(b)b.addEventListener('click',e=>open($('snl'),b,!e.detail));
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();if((e.key==='/'||(e.key==='k'&&(e.metaKey||e.ctrlKey)))&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)){const q=$('tq');if(q&&q.offsetParent){e.preventDefault();q.focus()}}});matchMedia('(min-width:981px)').addEventListener('change',e=>{if(e.matches)hide()})}</script>`;
const page = ({p, depth, title, desc, active, body, ld = [], scripts = '', type = 'website', robots = '', app = false, site = false, crumbs = null, main = null, dash = false, side = ''}) => {
  const L = linker(depth), canon = SITE + '/' + p;
  if (crumbs) ld = [...ld, crumbLD([['Home', ''], ...crumbs.map(([n, u], i) => [n, i === crumbs.length - 1 ? p : u.split('#')[0]])].filter((c, i, a) => a.findIndex(d => d[1] === c[1]) === i))];
  const graph = graphLD({canon, title, desc, main, crumbs: !!crumbs});
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${MODE === 'preview' ? `<meta name="claude:search" content="${esc((NAME + ': ' + title + '. ' + desc).slice(0, 590))}">\n` : ''}<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${NOINDEX ? 'noindex, nofollow' : robots || 'max-image-preview:large'}">
<link rel="canonical" href="${canon}">
<meta property="og:type" content="${type}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canon}"><meta property="og:site_name" content="${NAME}"><meta property="og:locale" content="en_GB">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<script>try{document.documentElement.dataset.mode=localStorage.getItem('⟪slug⟫-mode')||'light'}catch(e){document.documentElement.dataset.mode='light'}${SB_EARLY}</script>
<link rel="icon" href="${L('assets/icon.svg')}" type="image/svg+xml">
<link rel="stylesheet" href="${L('assets/site.css')}">
<script type="application/ld+json">${JSON.stringify(graph(ld)).replace(/</g, '\\u003c')}</script>
</head>
${site ? `<body class="site">
<a class="skip" href="#content">Skip to content</a>
<header class="gtop ghome" id="gtop"><a class="gbrand" href="${L('')}" aria-label="${NAME} home"><b>${NAME}</b><small>Intelligence</small></a><a class="gcta" href="${L('insights/')}">Open dashboard <span aria-hidden="true">\u2192</span></a></header>
<main id="content">${body}</main>
${footer(L, false)}
<div class="scrim" id="scrim" hidden></div>` : `<body class="app${app ? '' : ' shell'}">
${app ? body : shell(L, active, p, body, crumbs, dash, side)}`}
<script>{const r=document.documentElement,B=[...document.querySelectorAll('.mode')];if(B.length){const lab=()=>B.forEach(b=>b.setAttribute('aria-label',r.dataset.mode==='dark'?'Switch to light mode':'Switch to dark mode'));lab();B.forEach(b=>b.addEventListener('click',()=>{r.dataset.mode=r.dataset.mode==='dark'?'light':'dark';lab();try{localStorage.setItem('⟪slug⟫-mode',r.dataset.mode)}catch(e){}}))}}</script>
<script>{const b=document.getElementById('mbtn'),n=document.getElementById('mnav');if(b&&n){const set=o=>{b.setAttribute('aria-expanded',o);b.setAttribute('aria-label',o?'Close menu':'Menu');n.classList.toggle('open',o)};b.addEventListener('click',()=>set(b.getAttribute('aria-expanded')!=='true'));n.addEventListener('click',e=>{if(e.target.closest('a'))set(false)});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&n.classList.contains('open')){set(false);b.focus()}})}}</script>
${SHELL_JS}
${site ? HOME_SUBMIT : SB_JS + FILL_JS}
${scripts}${site || scripts.includes('assets/home.js') ? '' : `<script src="${L('assets/home.js')}" defer></script>`}${/<table/.test(body) ? `\n<script src="${L('assets/cols.js')}" defer></script>` : ''}
</body>
</html>`;
};
const heroTiles = (list, on) => list.slice(0, 160).map((f, i) => `<span${on && on(f) ? ' class="on"' : ''}${i % 19 === 5 ? ' data-p' : ''}>${esc(mono(f))}</span>`).join('');
const statBar = st => `<div class="pbar"><dl class="pstats wrap">${st.map(([v, l]) => `<div><dt>${esc(l)}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`;
const dhead = ({kicker = '', h1, lede = '', stats = [], tools = ''}) => `<div class="wrap dtop"><header class="dhd"><div class="dht"><h1>${h1}</h1>${lede ? `<p class="dl">${lede}</p>` : ''}</div>${tools || `<span class="dsnap">Updated ${esc(UPD)}</span>`}</header>${stats.length ? `<dl class="kpis">${stats.map(([v, l, s]) => `<div class="kpi"><dt>${esc(l)}</dt><dd>${v}</dd>${s ? `<span class="ks">${s}</span>` : ''}</div>`).join('')}</dl>` : ''}</div>`;
const phero = ({kicker = '', h1, lede = '', stats = [], tiles = RANKED, dash = false}) => dash ? dhead({kicker, h1, lede, stats}) : `<header class="phero${stats.length ? ' hb' : ''}"><div class="ptiles" aria-hidden="true"><div>${heroTiles(tiles, f => f.accR >= 4)}</div></div><div class="wrap">
${kicker ? `<p class="pk"><i></i>${esc(kicker)}</p>` : ''}
<h1>${h1}</h1>${lede ? `<p class="pl">${lede}</p>` : ''}
</div>${stats.length ? statBar(stats) : ''}</header>`;
const fmtTel = d => /^02/.test(d) ? d.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1 $2 $3') : /^01(\d1|1)/.test(d) ? d.replace(/^(\d{4})(\d{3})(\d{4})$/, '$1 $2 $3') : /^01/.test(d) ? d.replace(/^(\d{5})(\d+)$/, '$1 $2') : d.replace(/^(\d{4})(\d{3})(\d+)$/, '$1 $2 $3');
const telA = d => `<a href="tel:+44${d.slice(1)}">${fmtTel(d)}</a>`;
const kv = pairs => '<dl class="kv">' + pairs.filter(p => p[1]).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('') + '</dl>';
// CQC register card. Each location: [id, name, town, postcode, care home 1/0, beds, rating o/g/r/i, rated on, since, [types], [bands]]
const CQC_RATE = {o:['Outstanding', 'rt-o'], g:['Good', 'rt-g'], r:['Requires improvement', 'rt-r'], i:['Inadequate', 'rt-i']};
const CQC_TYPE = {'Care home service with nursing':'Care home with nursing', 'Care home service without nursing':'Care home', 'Domiciliary care service':'Home care', 'Supported living service':'Supported living'};
const cqcType = t => CQC_TYPE[t] || String(t || '').replace(/ services?$/i, '');
const cqcRate = k => CQC_RATE[k] ? `<span class="rt ${CQC_RATE[k][1]}">${CQC_RATE[k][0]}</span>` : '<span class="mute">Not rated yet</span>';
const cqcSum = c => { const rc = {}; for (const x of c.l) if (x[6]) rc[x[6]] = (rc[x[6]] || 0) + 1; return {homes:c.l.filter(x => x[4]).length, beds:c.l.reduce((s, x) => s + (x[5] || 0), 0), rates:Object.keys(CQC_RATE).filter(k => rc[k]).map(k => `${gb(rc[k])} ${CQC_RATE[k][0].toLowerCase()}`)}; };
const cqcUrl = id => 'https://www.cqc.org.uk/provider/' + encodeURIComponent(id);
function cqcHtml(f) {
  const c = f.cqc; if (!c) return '';
  const T = CQCM.types || [], B = CQCM.bands || [], {homes, beds, rates} = cqcSum(c), prov = c.p[0];
  const bands = [...new Set(c.l.flatMap(x => (x[10] || []).map(i => B[i])))].filter(Boolean);
  const kind = x => { const t = (x[9] || []).map(i => cqcType(T[i])).filter(Boolean); return t.length ? t[0] + (t.length > 1 ? ` +${t.length - 1}` : '') : x[4] ? 'Care home' : ''; };
  const row = x => `<tr><td><a href="https://www.cqc.org.uk/location/${esc(encodeURIComponent(x[0]))}" rel="nofollow noopener">${esc(x[1])}</a><small>${esc([x[2], x[3]].filter(Boolean).join(', '))}</small></td><td>${esc(kind(x))}</td><td>${x[5] ? gb(x[5]) : '<span class="na">\u2014</span>'}</td><td>${cqcRate(x[6])}${x[7] ? `<small>${esc(shortD(x[7]))}</small>` : ''}</td></tr>`;
  const tbl = xs => `<div class="tblw"><table class="tbl lawt cqct"><thead><tr><th scope="col">Service</th><th scope="col">Kind</th><th scope="col">Beds</th><th scope="col">Latest rating</th></tr></thead><tbody>${xs.map(row).join('')}</tbody></table></div>`;
  const host = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  return `<section class="card" id="cqc"><header><h2 style="font-size:16px">${esc(f.nm)} with the Care Quality Commission</h2><span class="mute" style="font-size:13px">${plural(c.l.length, 'registered service')}</span></header>` + kv([
    ['CQC provider ID', `<a href="${cqcUrl(prov)}" rel="nofollow noopener">${esc(prov)} \u2197</a>${c.p.length > 1 ? ` <span class="mute">\u00B7 and ${gb(c.p.length - 1)} more</span>` : ''}`],
    ['Registered since', c.since ? `${esc(longD(c.since))} <span class="mute">\u00B7 ${esc(ageTxt(c.since))}</span>` : ''],
    ['Services', `${gb(c.l.length)}${homes ? ` <span class="mute">\u00B7 ${plural(homes, 'care home')}</span>` : ''}`],
    ['Care home beds', beds ? gb(beds) : ''],
    ['Latest ratings', rates.length ? esc(rates.join(', ')) : '<span class="mute">None rated yet</span>'],
    ['Phone', c.tel ? `${telA(c.tel)} <span class="mute">\u00B7 from the CQC register</span>` : ''],
    ['Website', !f.web && c.web ? `<a href="${esc(c.web)}" rel="nofollow noopener">${esc(host(c.web))} \u2197</a> <span class="mute">\u00B7 from the CQC register</span>` : ''],
  ]) + (bands.length ? `<div class="chips"><span class="mute" style="font-size:13px;width:100%">Who its services are for</span>${bands.map(b => `<span class="chip">${esc(b)}</span>`).join('')}</div>` : '')
    + tbl(c.l.slice(0, 300))
    + `<p class="note">From the Care Quality Commission\u2019s register of care services in England, read ${esc(shortD(CQCM.at))} and matched by company number. Each rating is CQC\u2019s latest overall rating for that service. Contains CQC information licensed under the Open Government Licence v3.0. <a href="${cqcUrl(prov)}" rel="nofollow noopener">See it on CQC \u2197</a></p></section>`;
}
// Ofsted card: children's homes, fostering agencies, supported accommodation and the like that the firm runs
const OFS_RATE = {o:['Outstanding', 'rt-o'], g:['Good', 'rt-g'], r:['Requires improvement', 'rt-r'], i:['Inadequate', 'rt-i']};
const ofsRate = k => OFS_RATE[k] ? `<span class="rt ${OFS_RATE[k][1]}">${OFS_RATE[k][0]}</span>` : '<span class="mute">Not inspected yet</span>';
const ofsUrl = urn => 'https://reports.ofsted.gov.uk/search?q=' + encodeURIComponent(urn);
const ofsSum = L => { const rc = {}; for (const x of L) if (x[5]) rc[x[5]] = (rc[x[5]] || 0) + 1; return {places:L.reduce((t, x) => t + (x[3] || 0), 0), homes:L.filter(x => /children.s home/i.test(x[1])).length,
  kinds:[...new Set(L.map(x => x[1].replace(/:.*$/, '')))], rates:Object.keys(OFS_RATE).filter(k => rc[k]).map(k => `${rc[k]} ${OFS_RATE[k][0].toLowerCase()}`)}; };
function ofsHtml(f) {
  const L = f.ofs; if (!L || !L.length) return '';
  const S = ofsSum(L);
  const row = x => `<tr><td><a href="${ofsUrl(x[0])}" rel="nofollow noopener">${x[7] ? esc(x[7]) : esc(x[1].replace(/:.*$/, ''))} \u2197</a><small>URN ${esc(x[0])}${x[7] ? '' : ' \u00B7 name withheld by Ofsted'}</small></td><td>${esc(x[2])}</td><td>${x[3] ? gb(x[3]) : '<span class="na">\u2014</span>'}</td><td>${ofsRate(x[5])}${x[6] ? `<small>${esc(shortD(x[6]))}</small>` : ''}</td></tr>`;
  const tbl = xs => `<div class="tblw"><table class="tbl lawt cqct"><thead><tr><th scope="col">Setting</th><th scope="col">Local authority</th><th scope="col">Places</th><th scope="col">Latest judgement</th></tr></thead><tbody>${xs.map(row).join('')}</tbody></table></div>`;
  return `<section class="card" id="ofsted"><header><h2 style="font-size:16px">${esc(f.nm)} with Ofsted</h2><span class="mute" style="font-size:13px">${plural(L.length, 'registered setting')}</span></header>` + kv([
    ['Registered settings', `${gb(L.length)}${S.homes ? ` <span class="mute">\u00B7 ${plural(S.homes, 'children\u2019s home')}</span>` : ''}`],
    ['Kinds of provision', esc(S.kinds.join(', '))],
    ['Places', S.places ? gb(S.places) : ''],
    ['Latest judgements', S.rates.length ? esc(S.rates.join(', ')) : '<span class="mute">None inspected yet</span>'],
    ['Local authorities', esc([...new Set(L.map(x => x[2]))].slice(0, 5).join(', '))],
  ]) + tbl(L.slice(0, 300))
    + `<p class="note">From Ofsted\u2019s data on children\u2019s social care providers in England (${esc(OFSM.at.slice(0, 4))}), matched by the provider\u2019s owning organisation. The judgement shown is the overall experiences and progress of children and young people at the latest full inspection. Ofsted withholds the names and addresses of children\u2019s homes to keep children safe. Contains public sector information licensed under the Open Government Licence v3.0.</p></section>`;
}
// HSE card: improvement and prohibition notices on HSE's public register (kept there for five years)
const hseUrl = no => 'https://notices.hse.gov.uk/details/' + encodeURIComponent(no);
function hseHtml(f) {
  const L = f.hse; if (!L || !L.length) return '';
  const pro = L.filter(x => /prohibition/i.test(x[1])).length;
  const row = x => `<tr><td>${esc(shortD(x[2]))}</td><td>${esc(x[1])}</td><td>${esc(x[3])}</td><td><a href="${hseUrl(x[0])}" rel="nofollow noopener">${esc(x[0])} \u2197</a></td></tr>`;
  return `<section class="card" id="hse"><header><h2 style="font-size:16px">${esc(f.nm)} on HSE\u2019s register of notices</h2><span class="mute" style="font-size:13px">${plural(L.length, 'notice')} in five years</span></header>` + kv([
    ['Notices', `${gb(L.length)}${pro ? ` <span class="mute">\u00B7 ${gb(pro)} prohibition, ${gb(L.length - pro)} improvement</span>` : ''}`],
    ['Latest', esc(longD(L[0][2]))],
  ]) + `<div class="tblw"><table class="tbl lawt cont"><thead><tr><th scope="col">Issued</th><th scope="col">Notice</th><th scope="col">Local authority</th><th scope="col">Notice number</th></tr></thead><tbody>${L.slice(0, 300).map(row).join('')}</tbody></table></div>`
    + `<p class="note">From the Health and Safety Executive\u2019s public register of enforcement notices in Great Britain, read ${esc(shortD(HSEM.at))}. An improvement notice requires a firm to put something right by a deadline; a prohibition notice stops an activity until a risk is dealt with. A notice is not a prosecution or a conviction, and the firm may have appealed it. Matched by the firm\u2019s exact registered name and date; HSE\u2019s register names the recipient but gives no company number. Contains public sector information licensed under the Open Government Licence v3.0.</p></section>`;
}
// Environment Agency card: cautions, prosecutions and enforcement notices on the Agency's public register (England)
const EA_REG = 'https://environment.data.gov.uk/public-register/view/search-enforcement-action';
function eaHtml(f) {
  const L = f.ea; if (!L || !L.length) return '';
  const row = x => `<tr><td>${esc(shortD(x[1]))}</td><td>${esc(x[2])}</td><td>${esc(x[3])}</td><td>${esc(x[4])}</td></tr>`;
  return `<section class="card" id="ea"><header><h2 style="font-size:16px">${esc(f.nm)} on the Environment Agency\u2019s enforcement register</h2><span class="mute" style="font-size:13px">${plural(L.length, 'action')}</span></header>` + kv([
    ['Actions', gb(L.length)],
    ['Latest', `${esc(longD(L[0][1]))} <span class="mute">\u00B7 ${esc(L[0][2].toLowerCase())}</span>`],
  ]) + `<div class="tblw"><table class="tbl lawt cont"><thead><tr><th scope="col">Date</th><th scope="col">Action</th><th scope="col">Under</th><th scope="col">Area</th></tr></thead><tbody>${L.slice(0, 300).map(row).join('')}</tbody></table></div>`
    + `<p class="note">From the Environment Agency\u2019s <a href="${EA_REG}" rel="nofollow noopener">public register of enforcement actions</a> in England, read ${esc(shortD(EAM.at))}: formal cautions, prosecutions and enforcement notices it has taken against companies since 2000. The register names the company and an address but gives no company number, so an action is matched only when the name is exactly the firm\u2019s registered name, the firm already existed on the date, and the address shares its postcode or town. Contains Environment Agency information \u00A9 Environment Agency and/or database right.</p></section>`;
}
// Energy and carbon: the headline figures large firms report in their directors' report (Streamlined Energy and
// Carbon Reporting), read from the text of the filed accounts
function carbonHtml(f) {
  const R = f.fin.filter(r => r.ghg != null || r.kwh != null); if (!R.length) return '';
  const L = R[R.length - 1], P = R.length > 1 ? R[R.length - 2] : null;
  const chg = (k, u) => P && P[k] != null && L[k] != null && P[k] ? ` <span class="mute">\u00B7 ${L[k] >= P[k] ? 'up' : 'down'} ${Math.abs(Math.round((L[k] / P[k] - 1) * 100))}% on the year to ${esc(shortD(P.d))}</span>` : '';
  const t = v => v >= 100 ? gb(Math.round(v)) : String(Math.round(v * 10) / 10);
  const emp = L.emp || null;
  const series = R.filter(r => r.ghg != null).slice(-6).map(r => [shortD(r.d).replace(/^\d+ /, '').replace(/ 20(\d\d)$/, ' \u2019$1'), r.ghg, `<b>${t(r.ghg)} t</b> CO\u2082e, year to ${esc(shortD(r.d))}`]);
  return `<section class="card" id="carbon"><header><h2 style="font-size:16px">${esc(f.nm)} energy and carbon</h2><span class="mute" style="font-size:13px">Year to ${esc(shortD(L.d))}</span></header>` + kv([
    ['Greenhouse gas emissions', L.ghg != null ? `${t(L.ghg)} tonnes CO\u2082e${chg('ghg')}` : ''],
    ['Energy used', L.kwh != null ? `${gb(L.kwh)} kWh${chg('kwh')}` : ''],
    ['Per employee', L.ghg != null && emp ? `${t(L.ghg / emp)} tonnes CO\u2082e <span class="mute">\u00B7 worked out from ${plural(emp, 'employee')}</span>` : ''],
  ]) + (series.length >= 2 ? `<div class="fcharts"><div class="fch"><h3>Emissions, tonnes CO\u2082e</h3>${colChart('Greenhouse gas emissions by year', series, {fmt: v => t(v) + ' t'})}</div></div>` : '')
    + `<p class="note">As ${esc(f.nm)} reported them in the energy and carbon section of its directors\u2019 report (Streamlined Energy and Carbon Reporting), filed with its accounts at Companies House: total gross emissions in tonnes of CO\u2082 equivalent and total energy used. Large companies must report these each year; what each firm counts (scopes, transport, business travel) can differ. <a href="${chUrl(f.n)}/filing-history" rel="nofollow noopener">Filed accounts \u2197</a></p></section>`;
}
// Paying suppliers and staff: what a larger firm must publish (payment practices, gender pay gap, modern slavery)
const pct = v => v == null ? '' : `${Math.round(v * 10) / 10}%`;
function bigHtml(f) {
  const B = f.big; if (!B || !(B.pp || B.gpg || B.ms)) return '';
  const P = B.pp && B.pp[0], G = B.gpg && B.gpg[0];
  const trend = B.pp && B.pp.length > 1 ? B.pp.slice(0, 4).reverse().map(x => `${x[1] ?? '?'} days (${esc(shortD(x[0]))})`).join(' \u2192 ') : '';
  const gap = v => v == null ? '' : v === 0 ? 'none' : v > 0 ? `${pct(v)} lower for women` : `${pct(-v)} higher for women`;
  return `<section class="card" id="pay"><header><h2 style="font-size:16px">How ${esc(f.nm)} pays suppliers and staff</h2><span class="mute" style="font-size:13px">From reports it filed with the government</span></header>` + kv([
    ['Days to pay suppliers', P && P[1] != null ? `${gb(P[1])} days on average <span class="mute">\u00B7 six months to ${esc(longD(P[0]))}</span>` : ''],
    ['Invoices paid within 30 days', P && P[2] != null ? `${pct(P[2])}${P[4] != null ? ` <span class="mute">\u00B7 ${pct(P[4])} took over 60 days</span>` : ''}` : ''],
    ['Paid later than agreed', P && P[5] != null ? pct(P[5]) : ''],
    ['Standard payment terms', P && P[6] != null ? `${gb(P[6])} days${P[7] && P[7] !== P[6] ? ` <span class="mute">\u00B7 up to ${gb(P[7])}</span>` : ''}` : ''],
    ['Trend', trend],
    ['Gender pay gap (median hourly)', G && G[2] != null ? `${gap(G[2])} <span class="mute">\u00B7 ${esc(String(G[0]))} report${G[3] ? `, ${esc(G[3])} staff` : ''}</span>` : ''],
    ['Gender pay gap (mean hourly)', G && G[1] != null ? gap(G[1]) : ''],
    ['Women in the top-paid quarter', G && G[4] != null ? pct(G[4]) : ''],
    ['Modern slavery statement', B.ms ? `${esc(String(B.ms[0]))}${B.ms[1] ? ` <span class="mute">\u00B7 <a href="${esc(B.ms[1])}" rel="nofollow noopener">read it \u2197</a></span>` : ''}` : ''],
  ]) + `<p class="note nl">${[P && P[8] ? `<a href="${esc(P[8])}" rel="nofollow noopener">Payment practices report \u2197</a>` : '', G && G[5] ? `<a href="https://gender-pay-gap.service.gov.uk/employers/${esc(encodeURIComponent(G[5]))}" rel="nofollow noopener">Gender pay gap reports \u2197</a>` : ''].filter(Boolean).join(' \u00B7 ')}${P || G ? '. ' : ''}Large companies must report how quickly they pay suppliers twice a year; employers with 250 or more staff report their gender pay gap each year. Matched by company number. Contains public sector information licensed under the Open Government Licence v3.0.</p></section>`;
}
// Operator licence card: the Traffic Commissioners' register (Great Britain)
const OLIC_TYPE = {'Standard National':'Standard national', 'Standard International':'Standard international', 'Restricted':'Restricted', 'Special Restricted':'Special restricted'};
const olicKind = no => /^P/.test(no) ? 'Passenger (PSV)' : 'Goods vehicles';
function olicHtml(f) {
  const L = f.olic; if (!L || !L.length) return '';
  const va = L.reduce((t, x) => t + x[3], 0), ta = L.reduce((t, x) => t + x[4], 0), vi = L.reduce((t, x) => t + x[5], 0), oc = new Set(L.flatMap(x => x[9])).size;
  const st = x => x[2] === 'Valid' ? '<span class="rt rt-g">Valid</span>' : `<span class="rt rt-r">${esc(x[2])}</span>`;
  const row = x => `<tr><td>${esc(x[0])}<small>${esc(olicKind(x[0]))} \u00B7 ${esc(x[8])}</small></td><td>${esc(OLIC_TYPE[x[1]] || x[1])}</td><td>${gb(x[3])}${x[5] !== x[3] ? `<small>${gb(x[5])} in use</small>` : ''}</td><td>${gb(x[4])}</td><td>${st(x)}${x[7] ? `<small>Continues ${esc(shortD(x[7]))}</small>` : ''}</td></tr>`;
  return `<section class="card" id="licence"><header><h2 style="font-size:16px">${esc(f.nm)}\u2019s operator licence${L.length > 1 ? 's' : ''}</h2><span class="mute" style="font-size:13px">${plural(va, 'vehicle')} authorised</span></header>` + kv([
    ['Licence', L.length === 1 ? `${esc(L[0][0])} <span class="mute">\u00B7 ${esc(OLIC_TYPE[L[0][1]] || L[0][1])}</span>` : `${gb(L.length)} licences`],
    ['Status', L.every(x => x[2] === 'Valid') ? '<span class="rt rt-g">Valid</span>' : esc([...new Set(L.map(x => x[2]))].join(', '))],
    ['Vehicles authorised', `${gb(va)}${vi !== va ? ` <span class="mute">\u00B7 ${gb(vi)} in use</span>` : ''}`],
    ['Trailers authorised', ta ? gb(ta) : ''],
    ['Operating centres', oc ? `${gb(oc)} <span class="mute">\u00B7 ${esc([...new Set(L.flatMap(x => x[9]))].slice(0, 4).join(', '))}${oc > 4 ? ' and more' : ''}</span>` : ''],
    ['Transport manager', L.some(x => x[1].startsWith('Standard')) ? (L.some(x => x[10]) ? 'Named on the licence' : '<span class="mute">None named</span>') : ''],
  ]) + (L.length > 1 ? `<div class="tblw"><table class="tbl lawt cqct"><thead><tr><th scope="col">Licence</th><th scope="col">Type</th><th scope="col">Vehicles</th><th scope="col">Trailers</th><th scope="col">Status</th></tr></thead><tbody>${L.map(row).join('')}</tbody></table></div>` : '')
    + `<p class="note">From the Traffic Commissioners\u2019 register of goods and passenger vehicle operator licences in Great Britain, read ${esc(shortD(OLICM.at))} and matched by company number. A restricted licence lets a firm carry only its own goods; a standard licence lets it carry goods for others. Contains public sector information licensed under the Open Government Licence v3.0. <a href="https://www.vehicle-operator-licensing.service.gov.uk/search/find-lorry-bus-operators/" rel="nofollow noopener">Search the register \u2197</a></p></section>`;
}
// Public sector contracts card. A framework place or a shared lot names several suppliers and its value is for all
// of them, so it's shown as shared and left out of the firm's total.
const conUrl = r => r[5] === 'ft' ? 'https://www.find-tender.service.gov.uk/Notice/' + encodeURIComponent(String(r[0]).replace(/-\d+$/, ''))
  : 'https://www.contractsfinder.service.gov.uk/Notice/' + encodeURIComponent(String(r[0]).replace(/^ocds-[a-z0-9]+-/, '').replace(/-\d+$/, ''));
const conSum = c => {
  const sole = c.filter(r => !r[6] && r[4] > 0), buyers = {};
  for (const r of c) if (r[2]) buyers[r[2]] = (buyers[r[2]] || 0) + 1;
  return {n:c.length, won:sole.reduce((t, r) => t + r[4], 0), shared:c.filter(r => r[6]).length, buyers:Object.entries(buyers).sort((a, z) => z[1] - a[1]).map(x => x[0]),
    first:c.reduce((m, r) => r[1] && r[1] < m ? r[1] : m, '9999'), last:c.reduce((m, r) => r[1] > m ? r[1] : m, ''), top:sole.reduce((m, r) => !m || r[4] > m[4] ? r : m, null)};
};
function conHtml(f) {
  const c = f.con; if (!c || !c.length) return '';
  const S = conSum(c);
  const val = r => r[6] ? `<span class="mute">Shared by ${gb(r[6])} suppliers${r[4] ? ` \u00B7 ${money(r[4])} in all` : ''}</span>` : r[4] ? money(r[4]) : '<span class="na">\u2014</span>';
  const row = r => `<tr><td>${r[1] ? esc(shortD(r[1])) : ''}</td><td>${esc(r[2])}</td><td><a href="${conUrl(r)}" rel="nofollow noopener">${esc(r[3] || 'Contract')} \u2197</a></td><td>${val(r)}</td></tr>`;
  const tbl = rs => `<div class="tblw"><table class="tbl lawt cont"><thead><tr><th scope="col">Awarded</th><th scope="col">Buyer</th><th scope="col">Contract</th><th scope="col">Value</th></tr></thead><tbody>${rs.map(row).join('')}</tbody></table></div>`;
  return `<section class="card" id="contracts"><header><h2 style="font-size:16px">${esc(f.nm)}\u2019s public sector contracts</h2><span class="mute" style="font-size:13px">${plural(S.n, 'contract')} won</span></header>` + kv([
    ['Contracts won', `${gb(S.n)}${S.shared ? ` <span class="mute">\u00B7 ${gb(S.shared)} shared with other suppliers</span>` : ''}`],
    ['Won on its own', S.won ? `${money(S.won)} <span class="mute">\u00B7 total value of the contracts it won alone</span>` : ''],
    ['Biggest contract', S.top ? `${money(S.top[4])} <span class="mute">\u00B7 ${esc(S.top[2])}, ${esc(S.top[1].slice(0, 4))}</span>` : ''],
    ['Buyers', `${gb(S.buyers.length)} <span class="mute">\u00B7 ${esc(S.buyers.slice(0, 3).join(', '))}${S.buyers.length > 3 ? ' and others' : ''}</span>`],
    ['Latest award', S.last ? esc(longD(S.last)) : ''],
    ['First award', S.first !== '9999' && S.first !== S.last ? esc(longD(S.first)) : ''],
  ]) + tbl(c.slice(0, 1000))
    + `<p class="note">From award notices published on Contracts Finder and Find a Tender, matched to ${esc(f.nm)} by its company number or its exact registered name and postcode. Values are as the buyer published them. Contains public sector information licensed under the Open Government Licence v3.0.</p></section>`;
}
const statusPill = f => `<span class="pill"><span class="dot${STL[f.stKey][0]}"></span>${esc(stLabel(f))}</span>`;
// every live firm is clickable: its own page, or in the preview (which can't hold 12,000 pages) one page that draws any firm from data
const LIVESET = new Set(LIVE);
const firmHref = (f, L) => hasPage(f) ? L(firmPath(f)) : DYN && LIVESET.has(f) ? L('firm/') + '?n=' + f.n : null;
const fname = (f, L, cls = 'nm') => firmHref(f, L) ? `<a class="${cls}" href="${firmHref(f, L)}">${esc(f.nm)}</a>` : `<span class="${cls}">${esc(f.nm)}</span>`;

// ---------- a table of firms (town pages) ----------
const firmTable = (list, L) => `<div class="tblw"><table class="tbl lawt twt"><thead><tr><th scope="col">Firm</th><th scope="col">Type</th><th scope="col">Founded</th><th scope="col">Checks</th><th scope="col">Status</th></tr></thead><tbody>${list.map(f => `<tr><td>${fname(f, L, 'bn')}<small>${esc(f.n)}${f.pc ? ' \u00B7 ' + esc(f.pc) : ''}</small></td><td>${esc(f.cat === 'Limited Liability Partnership' ? 'LLP' : 'Company')}</td><td>${f.inc ? esc(f.inc.slice(0, 4)) : '\u2014'}</td><td>${scPill(f.sc)}</td><td>${statusPill(f)}</td></tr>`).join('')}</tbody></table></div>`;

// ---------- directory ----------
const DIR_ICO = {Distance:'pin', Nation:'flag', Region:'pin', Status:'check', checks:'shield', Type:'building', 'Accounts filed':'doc', Service:'case', 'Firm age':'cal'};
const PC_EG = (RANKED.find(f => f.pc && /\d[A-Z]{2}$/.test(f.pc)) || {}).pc || 'M1 1AE';
function directory() {
  const depth = 1, L = linker(depth);
  const n = fn => gb(LIVE.filter(fn).length);
  const opt = (f, v, label, count, type = 'checkbox', checked = false) => `<label class="opt"><input type="${type}" name="${f}" data-f="${f}" value="${v}"${checked ? ' checked' : ''}><span>${esc(label)}</span><em>${count}</em></label>`;
  const llp = LIVE.filter(f => f.cat === 'Limited Liability Partnership').length;
  const side = `<div class="xf xfs dirs" id="dfilt" role="search" aria-label="Filters">
<div class="fg"><p class="nh">Distance</p><select id="fmi" data-f="mi" aria-label="Distance from the town or postcode">${[1, 5, 10, 25, 50].map(m => `<option value="${m}"${m === 5 ? ' selected' : ''}>Within ${m} mile${m > 1 ? 's' : ''}</option>`).join('')}</select><span class="fgl" style="display:block">From the town or postcode you search for above</span></div>
<div class="fg"><p class="nh">Nation</p>${[['', 'All'], ...Object.entries(NAT).map(([k, v]) => [v, k])].map(([v, l]) => opt('nat', v, l, v ? n(f => NAT[f.nation] === v) : gb(LIVE.length), 'radio', !v)).join('')}</div>
<div class="fg"><p class="nh">Region</p><select id="frg" data-f="rg" aria-label="Region"><option value="">Any region</option>${REG_ON.map(r => `<option value="${REGIONS.indexOf(r)}">${esc(r)} (${gb(REGF[r].length)})</option>`).join('')}</select></div>
<div class="fg"><p class="nh">Status</p>${[['ok', 'Active'], ['od', 'Filings overdue'], ['so', 'Strike-off proposed']].map(([k, l]) => opt('st', k, l, n(f => f.stKey === k))).join('')}</div>
<div class="fg"><p class="nh">${NAME} checks</p>${[['', 'Any'], ['4', '4 or more'], ['5', '5 or more'], ['6', 'All 6']].map(([k, l]) => opt('sc', k, l, k ? n(f => f.sc >= +k) : gb(LIVE.length), 'radio', !k)).join('')}<a class="fgl" href="${L('about/#checks')}">How the checks work</a></div>
<div class="fg"><p class="nh">Type</p>${opt('ty', 'C', 'Limited company', n(f => f.cat !== 'Limited Liability Partnership'))}${opt('ty', 'L', 'LLP', gb(llp))}</div>
<div class="fg"><p class="nh">Accounts filed</p>${[['4', 'Medium, full or group'], ['2', 'Small'], ['1', 'Micro-entity'], ['0', 'Dormant or none']].map(([k, l]) => opt('sz', k, l, n(f => k === '4' ? f.accR >= 4 : k === '2' ? f.accR >= 2 && f.accR < 4 : k === '1' ? f.accR === 1 : f.accR === 0))).join('')}</div>
<div class="fg"><p class="nh">Service</p><select id="fpa" data-f="pa" aria-label="Service"><option value="">Any service</option>${Object.entries(AREA).map(([k, l]) => [k, l, LIVE.filter(f => f.web && f.web.areas && f.web.areas.includes(k)).length]).filter(x => x[2]).sort((a, z) => z[2] - a[2]).map(([k, l, c]) => `<option value="${k}">${esc(l)} (${gb(c)})</option>`).join('')}</select>${opt('web', '1', 'Website found', n(f => !!f.web))}${opt('fee', '1', 'Names an accreditation', n(f => !!(f.web && f.web.acc && f.web.acc.length)))}<span class="fgl" style="display:block">From each firm\u2019s own website</span></div>
<div class="fg"><p class="nh">Firm age</p>${[['', 'Any'], ['a3', 'Under 3 years'], ['a10', '3 to 10 years'], ['a25', '10 to 25 years'], ['a99', '25 years or more']].map(([k, l]) => opt('age', k, l, k ? n(f => { const y = f.yrs ?? 0; return k === 'a3' ? y < 3 : k === 'a10' ? y >= 3 && y < 10 : k === 'a25' ? y >= 10 && y < 25 : y >= 25; }) : gb(LIVE.length), 'radio', !k)).join('')}</div>
<div class="xfoot"><button type="button" class="xapply" id="sapply">Show results</button><button type="button" class="xrst" id="reset">Reset filters</button></div>
</div>`.replace(/<div class="fg"><p class="nh">(.*?)<\/p>([\s\S]*?)<\/div>/g, (m, h, inner) => acc(DIR_ICO[h.replace(NAME + ' ', '')] || 'filter', h, `<div class="fg">${inner}</div>`));
  const body = `<main class="hp bpg">${dhead({h1:'Every UK ⟪firm⟫ on Companies House', lede:`${gb(LIVE.length)} ⟪firms⟫ on the register: ⟪inclShort⟫. Search by name, company number, town, postcode or owner.`, stats:[[gb(LIVE.length), '⟪Firms⟫'], CFG.keyAcc ? [gb(LIVE.filter(f => f.web && f.web.acc && f.web.acc.includes(CFG.keyAcc[0])).length), CFG.keyAcc[1]] : [gb(LIVE.filter(f => f.web).length), 'Websites found'], [gb(TOWN_LIST.length), 'Towns'], [n(f => f.sc === 6), 'Pass all 6 checks']]})}
<div class="wrap whw"><section class="whs" aria-labelledby="whh"><h2 id="whh">Find ⟪pros⟫ near you</h2>
<form id="whf" class="whf" role="search" action="" method="get">
<label class="whl"><span>What do you need?</span><select id="whsv" name="pa"><option value="">Any ⟪sector⟫ service</option>${Object.entries(AREA).map(([k, l]) => [k, l, LIVE.filter(f => f.web && f.web.areas && f.web.areas.includes(k)).length]).filter(x => x[2]).sort((a, z) => z[2] - a[2]).map(([k, l, c]) => `<option value="${k}">${esc(l)} (${gb(c)})</option>`).join('')}</select></label>
<label class="whl"><span>Where?</span><input id="whloc" name="loc" type="search" list="whtowns" placeholder="Town or postcode" aria-describedby="wheg" autocomplete="off" enterkeyhint="search"></label>
<button class="whgo" type="submit">Search</button></form>
<p class="wheg" id="wheg">For example ${esc((TOWN_LIST[0] || ['London'])[0])}, or a postcode such as ${esc(PC_EG)}.</p>
<datalist id="whtowns">${TOWN_LIST.slice(0, 600).map(([t]) => `<option value="${esc(t)}">`).join('')}</datalist>
<p class="whmsg" id="whmsg" role="status" hidden></p>
</section></div>
<div class="wrap xp xp1">
<section class="panel xres dirp" id="register" aria-label="Directory">
<div class="tb"><span class="cnt" id="cnt">${gb(LIVE.length)} firms</span><div class="chipsx" id="chips"></div><div class="tbc"><label class="tsel"><span class="tl">Sort</span> <select id="fs"><option value="dist:1">Nearest first</option><option value="rank:1">Biggest first</option><option value="name:1">A to Z</option><option value="t:1">Oldest first</option><option value="t:-1">Newest first</option><option value="sc:-1">Most checks passed</option><option value="town:1">Town</option></select></label></div></div>
<table class="dt lawd"><thead><tr><th class="c-b" scope="col">Firm</th><th class="c-rg" scope="col">Town</th><th class="c-yr" scope="col">Founded</th><th class="c-sz" scope="col">Accounts</th><th class="c-ck" scope="col">Checks</th><th class="c-st" scope="col">Status</th></tr></thead>
<tbody id="rows"><tr><td colspan="6" class="ld">Loading ${gb(LIVE.length)} firms\u2026</td></tr></tbody></table>
<div class="pf"><span id="showing"></span><div class="pager" id="pager"></div><a href="${L('⟪townslug⟫/')}">⟪Pros⟫ by town \u2192</a></div>
</section></div>
<div class="wrap"><p class="whsrc">Distances are to the centre of each firm’s postcode sector, from the ONS Postcode Directory. Contains OS data © Crown copyright and database right 2026; Royal Mail data © Royal Mail copyright and database right 2026; National Statistics data © Crown copyright and database right 2026.</p></div></main>`;
  const ld = [{'@context':'https://schema.org', '@type':'CollectionPage', mainEntity:{'@type':'ItemList', '@id':SITE + '/directory/#list', name:'UK ⟪firms⟫', numberOfItems:LIVE.length, itemListElement:RANKED.filter(hasPage).slice(0, 50).map((f, i) => ({'@type':'ListItem', position:i + 1, url:SITE + '/' + firmPath(f), name:f.nm}))}},
    {'@context':'https://schema.org', '@type':'Dataset', '@id':SITE + '/directory/#dataset', name:'UK ⟪firms⟫ on the Companies House register', description:`${LIVE.length} UK ⟪firms⟫ from the Companies House register: company number, type, status, incorporation date, registered office town and postcode, accounts type and filing dates, and people with significant control.`, url:SITE + '/directory/', creator:{'@id':ORG_ID}, publisher:{'@id':ORG_ID}, isAccessibleForFree:true, inLanguage:'en-GB', dateModified:ISO, spatialCoverage:{'@type':'Place', name:'United Kingdom'}, license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', isBasedOn:['https://download.companieshouse.gov.uk/en_output.html']}];
  return page({dash:true, side, p:'directory/', depth, crumbs:[['⟪Firms⟫']], title:`UK ⟪firm⟫ directory: ${gb(LIVE.length)} ⟪pros⟫ with Companies House records`, desc:`Search ${gb(LIVE.length)} UK ⟪firms⟫ by name, town, postcode or company number. Status, owners, accounts and six checks for each, from Companies House.`, active:'dir', body, ld,
    scripts:`<script>{const a=document.getElementById('sapply');a&&a.addEventListener('click',()=>{if(window.sdFilters)sdFilters(false);document.getElementById('register').scrollIntoView({block:'start'})})}</script>
<script>window.SD={data:'${L('assets/firms.json')}',firm:${JSON.stringify(MODE === 'prod' ? ['/firms/', '/'] : ['../firms/', '/index.html'])},dyn:${JSON.stringify(!DYN ? '' : MODE === 'prod' ? '/firm/?n=' : '../firm/index.html?n=')},areas:${JSON.stringify(AREA)},regions:${JSON.stringify(REGIONS)},name:'${NAME}',geo:'${L('assets/geo.json')}',pcEg:${JSON.stringify(PC_EG)}}</script>\n<script src="${L('assets/dir.js')}"></script>`});
}

// ---------- home ----------
// population by region, thousands: HM Treasury Country and regional analysis, November 2026 (ONS, NRS and NISRA mid-2025 estimates)
const POP = {'North East':2763, 'North West':7773, 'Yorkshire and the Humber':5672, 'East Midlands':5086, 'West Midlands':6206, 'East of England':6614, 'London':9123, 'South East':9692, 'South West':5907, 'Scotland':5546, 'Wales':3175, 'Northern Ireland':1928};
const homeStats = () => [[gb(LIVE.length), '⟪Firms⟫ tracked', 'directory/'], [gb((IDX[CURM] || {inc:[]}).inc.length), `New in ${new Date(ISO).toLocaleDateString('en-GB', {month:'long', timeZone:'UTC'})}`, 'changes/'], [gb(LIVE.filter(f => f.sc === 6).length), 'Pass all 6 checks', 'directory/?sc=6'], [gb(TOWN_LIST.length), 'Towns covered', '⟪townslug⟫/']];
// homepage feature cards: each shows a small live preview of the page it opens, drawn from the real figures
function homeCards(L) {
  const bars = (rows, fmt = gb) => { const m = Math.max(...rows.map(r => r[1]), 1); return `<ul class="mk-bars">${rows.map(([l, v]) => `<li><span>${esc(l)}</span><i><b style="width:${(v / m * 100).toFixed(1)}%"></b></i><em>${fmt(v)}</em></li>`).join('')}</ul>`; };
  const towns = TOWN_LIST.slice(0, 5).map(([t, l]) => [t, l.length]);
  const n = k => LIVE.filter(k).length;
  const chips = [['Active', n(f => f.stKey === 'ok')], ['Filings overdue', n(f => f.stKey === 'od')], ['Strike-off proposed', n(f => f.stKey === 'so')], ['Company-owned', n(f => f.own.some(o => o.kind === 'corporate-entity'))], ['Under 3 years old', n(f => f.yrs != null && f.yrs < 3)], ['LLPs', n(isLLP)], ['With a website', n(f => f.web)]].filter(x => x[1] > 0);
  const big = LIVE.filter(f => f.emp != null).sort((a, z) => z.emp - a.emp).slice(0, 4);
  const rank = big.length >= 3 ? `<ol class="mk-rank">${big.map((f, i) => `<li><span>${i + 1}</span><b>${esc(f.nm)}</b><em>${gb(f.emp)} staff</em></li>`).join('')}</ol>`
    : `<ol class="mk-rank">${[...LIVE].filter(f => f.inc).sort((a, z) => a.inc.localeCompare(z.inc)).slice(0, 4).map((f, i) => `<li><span>${i + 1}</span><b>${esc(f.nm)}</b><em>since ${f.inc.slice(0, 4)}</em></li>`).join('')}</ol>`;
  const Y2 = +ISO.slice(0, 4), yrs = Array.from({length:10}, (_, i) => Y2 - 10 + i).map(y => [y, LIVE.filter(f => f.inc && +f.inc.slice(0, 4) === y).length]);
  const ym = Math.max(...yrs.map(x => x[1]), 1), W = 260, H = 92, px = i => 6 + i * (W - 12) / (yrs.length - 1), py = v => H - 8 - v / ym * (H - 22);
  const line = yrs.map(([, v], i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(''), last = yrs[yrs.length - 1];
  const spark = `<svg class="mk-line" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="g" d="M6,${H - 8}H${W - 6}"/><path class="a" d="${line}L${px(yrs.length - 1)},${H - 8}L6,${H - 8}Z"/><path class="l" d="${line}"/><circle cx="${px(yrs.length - 1)}" cy="${py(last[1])}" r="3.5"/></svg><div class="mk-ax"><span>${yrs[0][0]}</span><span>${last[0]}</span></div>`;
  const per = REGIONS.filter(r => POP[r]).map(r => [r, LIVE.filter(f => f.region === r).length / POP[r] * 100]).sort((a, z) => z[1] - a[1]).slice(0, 5);
  const mons = Array.from({length:12}, (_, i) => addM(LASTM, i - 11)).map(m => [m, idxOf(m) || 0]), mm = Math.max(...mons.map(x => x[1]), 1);
  const cols = `<div class="mk-cols">${mons.map(([m, v], i) => `<i style="height:${(v / mm * 100).toFixed(0)}%"${i === 11 ? ' class="on"' : ''}></i>`).join('')}</div>`;
  const C = [
    ['⟪townslug⟫/', '⟪Pros⟫ by town', `Every town with ⟪firms⟫: the biggest firms, who owns them and how the town compares.`, bars(towns)],
    ['explorer/', 'Data Explorer', `Filter every firm by town, size, age, owners and the six checks, then compare firms or export the list.`, `<div class="mk-chips">${chips.slice(0, 7).map(([l, v]) => `<span>${esc(l)} <b>${gb(v)}</b></span>`).join('')}</div>`],
    ['rankings/', 'Rankings', `The biggest, fastest-growing and longest-established ⟪firms⟫, ranked on filed figures.`, rank],
    ['insights/', 'Market dashboard', `New firms, filing health, size, ownership and market moves, for the UK and every region.`, `<div class="mk-k"><b>${gb(last[1])}</b><span>new ⟪firms⟫ in ${last[0]}</span></div>${spark}`],
    ['regions/', 'Regions', `How every region compares: ⟪firms⟫ per head of population, new entrants, ownership and filing health.`, `<p class="mk-t">⟪Firms⟫ per 100,000 people</p>${bars(per, v => v.toFixed(1))}`],
    ['index/', 'Market Index', `What changed last month: new firms, owner changes, takeovers and renames, against an average month.`, `<div class="mk-k"><b>${idxOf(LASTM) ?? '—'}</b><span>activity index, ${esc(mLabel(LASTM))}</span></div>${cols}`],
  ];
  return `<section class="hcards" aria-label="Explore the UK ⟪sector⟫ market"><div class="wrap"><div class="hcg xfr">${C.map(([u, t, d, mk], i) => `<a class="hcard" href="${L(u)}"><div class="hct"><span class="hcn">0${i + 1} //</span><h3 class="dec">${t}</h3><p>${d}</p><span class="hcm">Open →</span></div><div class="mk" aria-hidden="true">${mk}</div></a>`).join('')}</div></div></section>`;
}
function home() {
  const depth = 0, L = linker(depth);
  // the hero's character field is drawn from real register data: company numbers and registered-office postcodes
  const glyphs = RANKED.slice(0, 240).map(f => f.n + (f.pc ? ' ' + f.pc : '')).join(' ').replace(/[^A-Z0-9 ]/gi, '').toUpperCase();
  const logoFirms = RANKED.filter(f => f.web && /^https:/.test(f.web.logo || '') && /^[dlwk]$/.test(logoTone(f.web)) && firmHref(f, L)).slice(0, 6); // only logos whose tone is known, so each one can be shown right in light and dark mode
  const tryQ = [RANKED[0] && RANKED[0].nm.split(' ')[0], 'Manchester', RANKED[3] && RANKED[3].n, 'LS1', 'Cardiff'].filter(Boolean);
  const body = `<section class="hero2 hfull sc"><div class="h2bg" aria-hidden="true"><canvas class="gly" data-g="${esc(glyphs)}"></canvas><i class="prism p1"></i><i class="prism p2"></i></div><div class="wrap"><div class="h2c">
<p class="eyb"><i class="ld"></i>// Register snapshot ${esc(SYNC)} //</p>
<h1 class="dec" aria-label="Explore the UK ⟪sector⟫ market"><span class="dim" aria-hidden="true">Explore the</span> <span aria-hidden="true">UK ⟪sector⟫ market</span></h1>
<p class="lede">Search ${gb(LIVE.length)} ⟪firms⟫ from Companies House: who owns them, their accounts and borrowing, and how the market around them is moving.</p>
<form class="hsearch" action="${L('search/')}" method="get" role="search" id="hs" data-pgs="${L('assets/pages.json')}" data-root="${MODE === 'prod' ? '/' : ''}" data-ix="${MODE === 'prod' ? '' : 'index.html'}" data-idx="${L('assets/firms.json')}" data-dir="${L('search/')}" data-firm="${MODE === 'prod' ? '/firms/' : 'firms/'}" data-end="${MODE === 'prod' ? '/' : '/index.html'}" data-dyn="${!DYN ? '' : MODE === 'prod' ? '/firm/?n=' : 'firm/index.html?n='}"><label class="search" for="hq">${SEARCH_ICON}<span hidden>Search</span><input id="hq" name="q" type="search" placeholder="Firm name, company number, town or postcode" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="hsug"></label><button class="btn bk" type="submit">Search</button><ul class="hsug" id="hsug" role="listbox" hidden></ul></form>
<div class="try"><span>Try</span>${tryQ.map(t => `<button class="bk" type="button" data-q="${esc(t)}">${esc(t)}</button>`).join('')}</div>
</div>
<dl class="h2stats hst4 xfr">${homeStats().map(([v, t, u]) => `<div><dt>${t}</dt><dd><a href="${L(u)}">${v}</a></dd></div>`).join('')}</dl>
</div></section>
${logoFirms.length >= 4 ? `<section class="hlogos" aria-label="Some of the largest firms on the register"><div class="wrap"><p class="eyb">// Among ${gb(LIVE.length)} firms on the register //</p><div class="hlg xfr">${logoFirms.map(f => `<a href="${firmHref(f, L)}" title="${esc(f.nm)}"><img src="${esc(f.web.logo)}" class="lt-${logoTone(f.web)}" alt="${esc(f.nm)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:this.alt}))"></a>`).join('')}</div></div></section>` : ''}
${tendersStrip(L)}
${homeCards(L)}`;
  const ld = [{'@context':'https://schema.org', '@type':'WebSite', description:'Directory of UK ⟪firms⟫ built from the Companies House register.', potentialAction:{'@type':'SearchAction', target:{'@type':'EntryPoint', urlTemplate:SITE + '/search/?q={search_term_string}'}, 'query-input':'required name=search_term_string'}}];
  return page({p:'', depth, site:true, title:`${NAME}: search every UK ⟪firm⟫ and the ⟪sector⟫ market`, desc:`${gb(LIVE.length)} UK ⟪firms⟫ from Companies House: who owns them, how long they’ve traded, whether filings are on time, and six checks for each.`, active:'home', body, ld, scripts:`<script src="${L('assets/home.js')}"></script>`});
}

// ---------- market moves ----------
// changes seen between pulls, plus firms newly incorporated in the last 90 days
function moves(limit = 400) {
  const cut = new Date(NOW.getTime() - 90 * 864e5).toISOString().slice(0, 10);
  const list = [];
  for (const e of EVENTS) { const f = BYN[e.n]; if (f && EVT[e.t] && !['statement', 'listed'].includes(e.t)) list.push([e.d, f, EVT[e.t](e), e.t]); }
  for (const f of LIVE) if (f.inc && f.inc >= cut) list.push([f.inc, f, `New ${isLLP(f) ? 'LLP' : '⟪firm⟫'} incorporated${f.town ? ' in ' + f.town : ''}`, 'new']);
  for (const f of LIVE) if (f.web && f.web.first && f.web.first >= cut && !EVENTS.some(e => e.n === f.n && e.t === 'web-found')) list.push([f.web.first, f, `Website found: ${f.web.host}`, 'web-found']);
  return list.sort((a, z) => z[0].localeCompare(a[0]) || a[1].nm.localeCompare(z[1].nm)).slice(0, limit);
}
// Everything that changed among ⟪firms⟫, with a date: new firms, owners added and leaving, firms gaining a company
// owner, renames, and (since tracking began) websites and prices found. Owners who are people are counted, not named.
const TR_FROM = '2017-01-01';
// the first read of firms' websites found thousands at once: only websites found after that day count as changes
const WEB0 = LIVE.map(f => f.web && f.web.first).filter(Boolean).sort()[0] || ISO;
function trendsData(L) {
  const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5, idx = new Map(), firms = [], ev = [];
  // a firm's link is stored as its slug (a page), #number (a drawn page, preview only) or '' (no page)
  const fk = f => hasPage(f) ? f.slug : DYN && (LIVESET.has(f) || (f.stKey === 'ins' && !f.out)) ? '#' + f.n : '';
  const fi = f => { if (!idx.has(f)) { idx.set(f, firms.length); firms.push([f.nm, fk(f), f.town || '', f.region ? REGIONS.indexOf(f.region) : -1]); } return idx.get(f); };
  const add = (d, t, f, x = '') => { if (d && d >= TR_FROM && d <= ISO) ev.push([d, t, fi(f), x]); };
  for (const f of LIVE) {
    add(f.inc, 'n', f, isLLP(f) ? 'L' : '');
    for (const o of [...f.own, ...f.exOwn]) {
      const corp = o.kind === 'corporate-entity';
      if (o.since && f.inc && days(f.inc, o.since) > 60 && o.since > '2016-06-30') add(o.since, corp ? 'c' : 'o', f, corp ? ownerName(o) : '');
      if (typeof o.ceased === 'string' && f.inc && days(f.inc, o.ceased) > 60) add(o.ceased, 'x', f, corp ? ownerName(o) : '');
    }
    for (const x of f.prev || []) if (x.until) add(x.until, 'r', f, tc(x.name));
    if (f.web && f.web.first && f.web.first > WEB0) add(f.web.first, 'w', f, f.web.host);
    for (const o of [...f.dirs, ...f.exDirs]) if (isBoard(o.role)) { if (o.from && f.inc && days(f.inc, o.from) > 60) add(o.from, 'd', f); if (o.to) add(o.to, 'e', f); }
  }
  // insolvencies: firms that aren't listed any more, so they have no page; dated from the case's start
  for (const f of F) if (!f.out) for (const [k, ds] of f.ins || []) { const m = Object.fromEntries(ds); add(m['wound-up-on'] || m['administration-started-on'] || m['voluntary-arrangement-started-on'] || m['instrumented-on'] || m['petitioned-on'], 'i', f, insKind(k)); }
  for (const f of LIVE) for (const c of f.chg) { add(c.d, 'g', f, c.h.find(Boolean) || ''); add(c.s, 'q', f); }
  for (const e of EVENTS) { const f = BYN[e.n]; if (!f || !LIVESET.has(f)) continue;
    if (e.t === 'prices-found' && e.d > WEB0) add(e.d, 'p', f);
    else if (!f.chg.length && (e.t === 'charge-new' || e.t === 'charge-satisfied')) for (let i = +e.a; i < +e.b; i++) add(e.d, e.t === 'charge-new' ? 'g' : 'q', f); }
  ev.sort((a, z) => z[0].localeCompare(a[0]) || firms[a[2]][0].localeCompare(firms[z[2]][0]));
  const probe = L(firmPath({slug:'\u0000'})).split('\u0000');
  return {firms, ev, regions:REGIONS, from:TR_FROM, today:ISO, link:[...probe, L('firm/') + '?n=']};
}
const HAS_CHG = F.some(f => f.chg.length) || EVENTS.some(e => /^charge-/.test(e.t));
const HAS_DIR = F.some(f => f.offAt), HAS_INS = F.some(f => f.ins);
const TR_TYPES = [['n', 'New firms'], ['o', 'New owners (people)'], ['c', 'Company owners'], ['x', 'Owners leaving'], ...(HAS_DIR ? [['d', 'New directors'], ['e', 'Directors leaving']] : []), ['r', 'Renames'], ['w', 'Websites found'], ...(HAS_CHG ? [['g', 'New charges'], ['q', 'Charges satisfied']] : []), ...(HAS_INS ? [['i', 'Insolvencies']] : [])];
const trendSide = (pre = 365, types = TR_TYPES.map(t => t[0])) => acc('cal', 'Date range', `<div class="xf xfs cfm trf"><div class="prs" role="group" aria-label="Quick ranges">${[[30, '30 days'], [90, '90 days'], [365, '12 months'], [1095, '3 years'], [0, 'All']].map(([d, l]) => `<button type="button" data-pr="${d}"${d === pre ? ' aria-pressed="true"' : ''}>${l}</button>`).join('')}</div>
<div class="xr2"><label class="xl">From<input type="date" id="tfrom" min="${TR_FROM}" max="${ISO}"></label><label class="xl">To<input type="date" id="tto" min="${TR_FROM}" max="${ISO}"></label></div></div>`)
  + (types.length > 1 ? acc('list', 'Type of change', `<div class="xf xfs cfm trf">${TR_TYPES.filter(([k]) => types.includes(k)).map(([k, l]) => `<label class="xo"><input type="checkbox" data-t="${k}" checked><span>${esc(l)}</span></label>`).join('')}</div>`) : '')
  + acc('pin', 'Region', `<div class="xf xfs cfm trf"><label class="xl"><span class="sr">Region</span><select id="trg"><option value="">All of the UK</option>${REG_ON.map(r => `<option value="${REGIONS.indexOf(r)}">${esc(r)}</option>`).join('')}</select></label>
<div class="xfoot"><button type="button" class="xapply" id="tapply">Show changes</button></div></div>`);
function changesPage() {
  const depth = 1, L = linker(depth), p = 'changes/';
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Market moves', h1:'What\u2019s changing among UK ⟪firms⟫', lede:`New firms, new owners and directors, firms bought by companies, renames, insolvencies and new websites, from the Companies House register and firms\u2019 own sites. Pick any date range, back to ${new Date(TR_FROM).getUTCFullYear()}.`})}
<div class="wrap ins-w">
<div class="csum"><span id="tline">Last 12 months \u00B7 All of the UK</span><button type="button" class="gbtn cchg" data-open="side" aria-controls="side">Change</button></div>
<dl class="kpis" id="tk"></dl>
<article class="ic" id="tchart"><header><h2 id="tct">Changes over time</h2></header><div class="viz" id="tcv"><p class="dload">Loading\u2026</p></div><p class="src" id="tcs"></p></article>
<section class="card" id="tlist"><header><h2 style="font-size:16px">Every change</h2><span class="mute" style="font-size:13px" id="tln"></span></header><div class="tblw"><table class="tbl lawt ctbl"><thead><tr><th scope="col">Date</th><th scope="col">Firm</th><th scope="col">What happened</th><th scope="col">Where</th></tr></thead><tbody id="trows"></tbody></table></div><p class="cmore"><button type="button" id="tmore" hidden>Show more</button></p></section>
<p class="mute">From the Companies House register: incorporations, people with significant control (added and ceased, counted from 60 days after a firm was set up), previous names and registered charges. Owners and directors who are people are counted, not named. Directors count from 60 days after a firm was set up; insolvencies are dated from the start of the case. Websites are counted from when ${NAME} began reading firms\u2019 sites.</p>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  return page({dash:true, side:['Filters', trendSide()], p, depth, title:`UK ⟪sector⟫ market trends: new firms, owners and changes by date`, desc:`New ⟪firms⟫, new owners, company takeovers, renames and new websites across ${gb(LIVE.length)} UK ⟪firms⟫, for any date range and region, from Companies House.`, active:'changes', body, crumbs:[['Market trends']],
    scripts:`<script>window.TR=${JSON.stringify({data:L('assets/trends.json'), types:Object.fromEntries(TR_TYPES)}).replace(/</g, '\\u003c')}</script><script src="${L('assets/trends.js')}"></script><script src="${L('assets/home.js')}"></script>`});
}

// ---------- insights ----------
const pctOf = (a, b) => b ? Math.round(a / b * 100) : 0;
const median = a => { const v = a.filter(x => x != null).sort((x, y) => x - y); return v.length ? (v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
// column chart (one series, one axis), with hover tips and a table for screen readers
function colChart(title, data, {note = '', fmt = gb, every = 1, hiLast = true, unit = ''} = {}) {
  const max = Math.max(...data.map(d => d[1]), 1), step = Math.pow(10, Math.floor(Math.log10(max))) / 2 || 1, top = Math.ceil(max / step) * step;
  const ticks = [top, top * 2 / 3, top / 3, 0].map(t => fmt(Math.round(t)));
  return `<figure class="yc"><figcaption>${esc(title)}</figcaption><div class="ycp" role="img" aria-label="${esc(title)}: ${data.map(([l, v]) => l + ' ' + fmt(v) + unit).join(', ')}"><div class="ygr">${ticks.map(t => `<span>${t}</span>`).join('')}</div><div class="ycols">${data.map(([l, v, tip], i) => `<div class="ycol${hiLast && i === data.length - 1 ? ' now' : ''}" tabindex="0" data-tip="${esc(tip || `<b>${fmt(v)}${unit}</b> ${esc(l)}`)}"><i style="height:${(v / top * 100).toFixed(1)}%">${hiLast && i >= data.length - 1 ? `<em>${fmt(v)}${unit}</em>` : ''}</i><span>${(i % every === 0 && data.length - 1 - i >= Math.ceil(every / 2)) || i === data.length - 1 ? esc(l) : ''}</span></div>`).join('')}</div></div>${note ? `<p class="ynote">${note}</p>` : ''}<table class="vh"><caption>${esc(title)}</caption>${data.map(([l, v]) => `<tr><td>${esc(l)}</td><td>${fmt(v)}${unit}</td></tr>`).join('')}</table></figure>`;
}
// horizontal bars: [label, value, href, shown]
const barRows = (rows, {fmt = gb, unit = '', max} = {}) => { const m = max || Math.max(...rows.map(r => r[1]), 1); return `<ul class="bars ib">${rows.map(([l, v, href, shown]) => `<li>${href ? `<a href="${href}">${esc(l)}</a>` : `<span>${esc(l)}</span>`}<span class="bar" data-tip="<b>${esc(shown || fmt(v) + unit)}</b> ${esc(l)}" tabindex="0"><i style="width:${(v / m * 100).toFixed(1)}%"></i></span><b>${esc(shown || fmt(v) + unit)}</b></li>`).join('')}</ul>`; };
// 100% bar in one hue (shades), labelled with a legend
const SHADES = ['var(--sh1)', 'var(--sh2)', 'var(--sh3)', 'var(--sh4)'];
const shareBar = (parts, total) => `<div class="shr"><div class="seg2" role="img" aria-label="${parts.map(([l, v]) => `${l} ${pctOf(v, total)}%`).join(', ')}">${parts.map(([l, v], i) => `<i style="flex:${v} 0 0;background:${SHADES[i % 4]}" data-tip="<b>${pctOf(v, total)}%</b> ${esc(l)} (${gb(v)})" tabindex="0"></i>`).join('')}</div><ul class="lgd">${parts.map(([l, v], i) => `<li><i style="background:${SHADES[i % 4]}"></i>${esc(l)} <b>${pctOf(v, total)}%</b></li>`).join('')}</ul></div>`;
const ins = (id, k, h, lead, viz, note) => `<article class="ic" id="${id}"><header><h2>${h}</h2></header>${lead ? `<p class="lead">${lead}</p>` : ''}<div class="viz">${viz}</div>${note ? `<p class="src">${note}</p>` : ''}</article>`;

// ---------- examples for the Ask box, from the real data ----------
const ASK_EG = (() => { const t = TOWN_LIST.map(x => x[0]), owner = RANKED.find(f => f.stKey === 'ok' && f.own.length && f.nm.length < 34);
  return [t[0] && `⟪Pros⟫ in ${t[0]}`, 'Biggest ⟪firms⟫ in Wales', owner && `Who owns ${owner.nm.replace(/ (Limited|Ltd\.?|LLP|PLC)$/i, '')}?`, 'New ⟪firms⟫ this year', t[1] && `Oldest ⟪firms⟫ in ${t[1]}`].filter(Boolean); })();
// ---------- site search index: pages, towns and regions (assets/pages.json) ----------
function pagesIndex() {
  const towns = TOWN_LIST.filter(([t]) => TOWN_PAGED.has(t)).map(([t, l]) => [t, townPath(t), l.length]);
  const pages = [
    ['Dashboard', 'Overview', 'insights/', 'dashboard overview market statistics'], ['Regions', 'Overview', 'regions/', 'regions regional'],
    ...REG_ON.map(r => [r, 'Region', regPath(r), 'region ' + r.toLowerCase()]),
    ['⟪Firms⟫', 'Directory', 'directory/', 'directory all firms list'], ['Towns', 'Directory', '⟪townslug⟫/', 'towns town places'], ['Data Explorer', 'Directory', 'explorer/', 'explorer filter export data'], ['Compare firms', 'Directory', 'explorer/?view=compare', 'compare'],
    ...(CFG.calc ? [['Cost calculator', 'Intelligence', 'calculator/', 'calculator cost price quote estimate']] : []),
    ['Market moves', 'Intelligence', 'changes/', 'market moves changes new firms renames'], ['Who’s buying ⟪firms⟫', 'Intelligence', 'consolidation/', 'consolidation acquisitions buyers takeovers mergers groups owners'], ['How ⟪firms⟫ borrow', 'Intelligence', 'borrowing/', 'borrowing charges lenders debt finance loans'],
    ['Rankings', 'Intelligence', 'rankings/', 'rankings top biggest largest oldest fastest growing'],
    ['UK ⟪Sector⟫ Market Index', 'Research', 'index/', 'market index monthly activity monitor trends'],
    ['Datasets', 'Data', 'data/', 'datasets data download csv'], ['API & MCP', 'Data', 'api/', 'api mcp developers'], ['About the data', 'Data', 'about/', 'about method sources checks score'],
  ];
  return {towns, areas:[], prac:[], svc:[], pages};
}
function insightsPage() {
  const depth = 1, L = linker(depth);
  const T = LIVE.length, Y2 = NOW.getUTCFullYear(), dated = LIVE.filter(f => f.inc);
  // 1. formation
  const years = []; for (let y = Y2 - 14; y <= Y2; y++) years.push([String(y), dated.filter(f => +f.inc.slice(0, 4) === y).length]);
  const months = []; for (let i = 23; i >= 0; i--) { const d = new Date(Date.UTC(Y2, NOW.getUTCMonth() - i, 1)), k = d.toISOString().slice(0, 7); months.push([d.toLocaleDateString('en-GB', {month:'short', timeZone:'UTC'}) + ' ’' + String(d.getUTCFullYear()).slice(2), dated.filter(f => f.inc.slice(0, 7) === k).length]); }
  const last12 = months.slice(-12).reduce((s, m) => s + m[1], 0), prev12 = months.slice(0, 12).reduce((s, m) => s + m[1], 0);
  const young = dated.filter(f => (f.yrs ?? 0) < 3).length;
  // 2. structure and size
  const llp = LIVE.filter(isLLP).length;
  const sizes = [['Medium, full or group accounts', LIVE.filter(f => f.accR >= 4).length], ['Small company accounts', LIVE.filter(f => f.accR >= 2 && f.accR < 4).length], ['Micro-entity accounts', LIVE.filter(f => f.accR === 1).length], ['None filed yet', LIVE.filter(f => f.accR === 0).length]];
  // 3. ownership
  const corpOwned = LIVE.filter(f => f.own.some(o => o.kind === 'corporate-entity'));
  const owners = {};
  for (const f of LIVE) for (const o of f.own) if (o.kind === 'corporate-entity') { const key = o.reg ? 'r' + o.reg.replace(/^0+/, '') : 'n' + o.name.toUpperCase().replace(/[^A-Z0-9]/g, ''); (owners[key] ||= {name:ownerName(o), reg:o.reg, firms:new Set()}).firms.add(f); }
  const groups = Object.values(owners).filter(g => g.firms.size >= 2).sort((a, z) => z.firms.size - a.firms.size || a.name.localeCompare(z.name));
  const inGroups = new Set(groups.flatMap(g => [...g.firms])).size;
  const solo = LIVE.filter(f => f.own.length === 1 && f.own[0].kind === 'individual').length;
  // 4. compliance health
  const stc = [['Active, filings on time', LIVE.filter(f => f.stKey === 'ok').length], ['Filings overdue', LIVE.filter(f => f.stKey === 'od').length], ['Strike-off proposed', LIVE.filter(f => f.stKey === 'so').length]];
  const distress = F.filter(f => f.stKey === 'ins' && !f.out).length;
  const checksHist = [0, 1, 2, 3, 4, 5, 6].map(k => [String(k), LIVE.filter(f => f.sc === k).length]);
  // 5. digital presence
  const withWeb = LIVE.filter(f => f.web), W = withWeb.length;
  const soc = Object.entries(SOCN).map(([k, [n]]) => [n, withWeb.filter(f => f.web.soc && f.web.soc[k]).length]).sort((a, z) => z[1] - a[1]);
  const ew = withWeb.filter(f => f.nation === 'England' || f.nation === 'Wales');
  const accK = Object.keys(ACCN).map(k => [ACCN[k], withWeb.filter(f => (f.web.acc || []).includes(k)).length]).sort((a, z) => z[1] - a[1]), anyAcc = withWeb.filter(f => (f.web.acc || []).length).length;
  const offices = [['1 office', withWeb.filter(f => (f.web.pcs || []).length <= 1).length], ['2 or 3', withWeb.filter(f => (f.web.pcs || []).length >= 2 && f.web.pcs.length <= 3).length], ['4 to 9', withWeb.filter(f => (f.web.pcs || []).length >= 4 && f.web.pcs.length <= 9).length], ['10 or more', withWeb.filter(f => (f.web.pcs || []).length >= 10).length]];
  const hiring = withWeb.filter(f => f.web.careers).length;
  // 6. practice areas
  const areaN = Object.keys(AREA).map(k => [k, withWeb.filter(f => (f.web.areas || []).includes(k))]).filter(x => x[1].length >= 20).sort((a, z) => z[1].length - a[1].length);
  const london = areaN.map(([k, l]) => [AREA[k], pctOf(l.filter(f => f.town === 'London').length, l.length), l.length]).sort((a, z) => z[1] - a[1]);
  const londonAll = pctOf(withWeb.filter(f => f.town === 'London').length, W);
  // 7. towns
  const towns = TOWN_LIST.slice(0, 12).map(([t, l]) => ({t, n:l.length, llp:pctOf(l.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, l.length), age:median(l.map(f => f.yrs)), web:pctOf(l.filter(f => f.web).length, l.length), newer:l.filter(f => (f.yrs ?? 99) < 3).length}));
  // 8. names
  const periods = [['Before 2000', 0, 1999], ['2000s', 2000, 2009], ['2010–14', 2010, 2014], ['2015–19', 2015, 2019], ['2020–22', 2020, 2022], [`2023–${String(Y2).slice(2)}`, 2023, Y2]];
  const nameOf = f => (CFG.nameGroups.find(([, re]) => re.test(f.name)) || ['Other'])[0];
  const names = periods.map(([l, a, b]) => { const c = dated.filter(f => +f.inc.slice(0, 4) >= a && +f.inc.slice(0, 4) <= b); return [l, [...CFG.nameGroups.map(g => g[0]), 'Other'].map(k => [k, c.filter(f => nameOf(f) === k).length]), c.length]; });
  const solThen = pctOf(names[0][1][0][1], names[0][2]), solNow = pctOf(names[names.length - 1][1][0][1], names[names.length - 1][2]);
  const lawThen = pctOf(names[0][1][CFG.nameGroups.length][1], names[0][2]), lawNow = pctOf(names[names.length - 1][1][CFG.nameGroups.length][1], names[names.length - 1][2]);
  // 9. accounts
  const fin = LIVE.filter(f => f.emp != null), emps = fin.map(f => f.emp);
  const empBands = [['1', emps.filter(e => e <= 1).length], ['2 to 4', emps.filter(e => e >= 2 && e <= 4).length], ['5 to 9', emps.filter(e => e >= 5 && e <= 9).length], ['10 to 49', emps.filter(e => e >= 10 && e <= 49).length], ['50 or more', emps.filter(e => e >= 50).length]];
  const nets = LIVE.map(f => { const r = [...f.fin].reverse().find(x => x.net != null); return r ? r.net : null; }).filter(x => x != null);
  const negNet = nets.filter(n => n < 0).length;
  const mv = moves(6);

  const cards = [
    ins('formation', 'Formation', last12 >= prev12 ? 'More new ⟪firms⟫ are being set up' : 'Fewer new ⟪firms⟫ are being set up', `${gb(last12)} ⟪firms⟫ were incorporated in the last 12 months, ${last12 >= prev12 ? `up ${pctOf(last12 - prev12, prev12 || 1)}% on` : `down ${pctOf(prev12 - last12, prev12 || 1)}% on`} the 12 months before (${gb(prev12)}). ${pctOf(young, T)}% of today’s firms are under three years old.`, colChart('New ⟪firms⟫ by month, last 24 months', months, {every:6}), 'Firms still on the register, by month incorporated; this month is to date. Firms that were set up and have since closed aren’t counted.'),
    ins('years', 'Formation', '15 years of new firms', `The register holds ${gb(dated.filter(f => +f.inc.slice(0, 4) >= Y2 - 14).length)} ⟪firms⟫ set up since ${Y2 - 14}, against ${gb(dated.filter(f => +f.inc.slice(0, 4) < Y2 - 14).length)} older ones.`, colChart('⟪Firms⟫ still on the register, by year incorporated', years, {every:2}), `${Y2} is the year to date.`),
    ins('owners', 'Consolidation', 'Who owns the most ⟪firms⟫', `${pctOf(corpOwned.length, T)}% of firms are owned at least in part by another company. ${gb(groups.length)} corporate owners control two or more ⟪firms⟫, ${gb(inGroups)} firms in all. ${pctOf(solo, T)}% are owned by a single person.`, barRows(groups.slice(0, 12).map(g => { const x = g.reg && BYN[g.reg.padStart(8, '0')] || (g.reg && BYN[g.reg]); return [g.name, g.firms.size, x && firmHref(x, L) || '', `${g.firms.size} firms`]; })), 'From the register of people with significant control: companies named as a controlling owner of two or more ⟪firms⟫.'),
    ins('size', 'Structure', 'Most firms are small', `${pctOf(sizes[2][1], T)}% of firms file micro-entity accounts and only ${pctOf(sizes[0][1], T)}% file medium, full or group accounts. Larger ⟪bodyNoun⟫ tend to be the ones on full or group accounts.`, shareBar(sizes, T), 'By the type of accounts each firm last filed at Companies House.'),
    ...(fin.length >= 50 ? [ins('people', 'People', 'How many people ⟪firms⟫ employ', `Across ${gb(fin.length)} firms whose filed accounts give a headcount, the median is ${gb(median(emps))} ${median(emps) === 1 ? 'employee' : 'employees'}. ${pctOf(empBands.slice(3).reduce((s, b) => s + b[1], 0), fin.length)}% employ ten or more.${nets.length >= 50 ? ` Median net assets are ${money(median(nets))}; ${pctOf(negNet, nets.length)}% report net liabilities.` : ''}`, colChart('Firms by average employees', empBands, {hiLast:false}), `Average employees from accounts read so far (${gb(fin.length)} firms). This sample grows every night as new accounts are filed.`)] : []),
    ins('digital', 'Digital', 'Where ⟪pros⟫ are on social media', `Of ${gb(W)} firms whose websites we’ve confirmed, ${pctOf(soc[0][1], W)}% link to ${soc[0][0]} and ${pctOf(soc[1][1], W)}% to ${soc[1][0]}. Only ${pctOf((soc.find(x => x[0] === 'TikTok') || [0, 0])[1], W)}% link to TikTok.`, barRows(soc.map(([n, c]) => [n, pctOf(c, W), '', pctOf(c, W) + '%']), {max:100}), 'Share of confirmed firm websites linking to each platform from their own pages.'),
    ...(W ? [ins('trust', 'Accreditations', 'Which accreditations ⟪pros⟫ name', `${pctOf(anyAcc, W)}⟪webAdj⟫ name at least one accreditation or scheme. ${accK[0] && accK[0][1] ? `${esc(accK[0][0])} is the most common, on ${pctOf(accK[0][1], W)}%.` : ''}`, barRows(accK.filter(x => x[1]).map(([n, c]) => [n, pctOf(c, W), '', pctOf(c, W) + '%']), {max:100}), `From ${gb(W)} confirmed websites. Naming a scheme isn’t proof of membership: check with the scheme. “Not found” can mean it’s on a page we didn’t read.`)] : []),
    ...(areaN.length ? [ins('areas', 'Services', 'What firms say they do', `${areaN[0] ? esc(AREA[areaN[0][0]]) + (areaN[1] ? ' and ' + esc(AREA[areaN[1][0]]).toLowerCase() : '') + (areaN[1] ? ' are' : ' is') + ' the most common services named on firm websites.' : ''} ${gb(hiring)} firms (${pctOf(hiring, W)}%) have a careers page.`, barRows(areaN.slice(0, 12).map(([k, l]) => [AREA[k], pctOf(l.length, W), L('directory/?pa=' + k), pctOf(l.length, W) + '%']), {max:Math.max(...areaN.map(([, l]) => pctOf(l.length, W)))}), 'Share of confirmed firm websites whose menus or headings name each service.')] : []),
    ...(london.length ? [ins('london', 'Geography', 'Which specialisms cluster in London', `${londonAll}% of firms with a website are based in London, but ${london[0][1]}% of those offering ${london[0][0].toLowerCase()} are. ${london[london.length - 1][0]} is the least London-heavy at ${london[london.length - 1][1]}%.`, barRows(london.slice(0, 10).map(([l, p, n]) => [l, p, '', p + '%']), {max:100}), `Share of firms naming each service whose registered office is in London. All firms with a website: ${londonAll}%.`)] : []),
    ins('offices', 'Footprint', 'Multi-office firms', `${pctOf(W - offices[0][1], W)}% of firms with a website list more than one office postcode; ${gb(offices[3][1])} list ten or more.`, shareBar(offices, W), 'Distinct UK postcodes listed on each firm’s own website.'),
    ins('names', 'Branding', 'How ⟪firms⟫ name themselves', `${solThen}${'⟪brandInsight⟫'.replace('{now}', solNow)}${lawThen}% then, ${lawNow}% now.`, `<div class="stk">${names.map(([l, parts, n]) => `<div class="stkr"><span>${esc(l)}</span>${shareBar(parts, n).replace(/<ul class="lgd">[\s\S]*<\/ul>/, '')}</div>`).join('')}</div>${shareBar(names[names.length - 1][1], names[names.length - 1][2]).replace(/^[\s\S]*?(<ul class="lgd">)/, '$1').replace(/<\/div>$/, '').replace(/ <b>\d+%<\/b>/g, '')}`, 'Registered names of firms still on the register, grouped by when they were incorporated.'),
    ins('health', 'Health', 'Filing health across the market', `${pctOf(stc[1][1], T)}% of firms have overdue filings and ${gb(stc[2][1])} face a proposal to strike them off. Another ${gb(distress)} are in liquidation or administration. ${pctOf(checksHist[6][1], T)}% pass all six ${NAME} checks.`, colChart('Firms by number of checks passed', checksHist.map(([k, v]) => [k + '/6', v]), {hiLast:true}), `${NAME} checks: active, accounts on time, statement on time, trading accounts, three years or more, owners on record.`),
    ins('towns', 'Geography', '⟪townsH⟫', `${esc(towns[0].t)} has ${gb(towns[0].n)} ⟪firms⟫, ${pctOf(towns[0].n, T)}% of the UK total.`, `<div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Town</th><th scope="col">Firms</th><th scope="col">Company-owned</th><th scope="col">Median age</th><th scope="col">Under 3 years</th><th scope="col">Website found</th></tr></thead><tbody>${towns.map(x => `<tr><td>${TOWN_PAGED.has(x.t) ? `<a href="${L(townPath(x.t))}">${esc(x.t)}</a>` : esc(x.t)}</td><td>${gb(x.n)}</td><td>${x.llp}%</td><td>${x.age != null ? x.age + ' yrs' : '—'}</td><td>${gb(x.newer)}</td><td>${x.web}%</td></tr>`).join('')}</tbody></table></div>`, 'By the post town of each firm’s registered office.'),
    ins('moves', 'Live', 'Latest market moves', '', `<ol class="rk mvh">${mv.map(([d, f, t]) => `<li><span class="mvt">${fname(f, L)}<small>${esc(t)}</small></span><span class="rv">${esc(shortD(d).replace(/ \d{4}$/, ''))}</span></li>`).join('')}</ol><a class="more" href="${L('changes/')}">All market moves →</a>`, ''),
  ];
  const jump = cards.map(c => { const m = c.match(/id="([a-z]+)"[\s\S]*?<h2>([\s\S]*?)<\/h2>/); return ['#' + m[1], m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '\u2019')]; });
  const side = ['Region', acc('pin', 'Region', `<nav class="slist" id="drl" aria-label="Region"><a href="?rg=uk" data-rg="uk" aria-current="true">United Kingdom<em>${gb(T)}</em></a>${REG_ON.map(r => `<a href="?rg=${REGIONS.indexOf(r)}" data-rg="${REGIONS.indexOf(r)}">${esc(r)}<em>${gb(REGF[r].length)}</em></a>`).join('')}</nav>`) + sideList(L, 'insights/', 'Market analysis, UK', jump)];
  const body = `<main class="hp bpg dsb askhero">${dhead({kicker:'Overview · ⟪Sector⟫ market intelligence', h1:'<span id="dname">UK</span> ⟪sector⟫ market', lede:`<span id="dlede">${gb(T)} ⟪firms⟫ across the UK: who owns them, how they file, what they say online and which accreditations they name, with every change logged nightly. Pick a region to redraw every panel.</span>`})}
<div class="wrap askwrap"><section class="ask" aria-labelledby="askh"><p class="askk">${SEARCH_ICON}Ask ${NAME}</p><h2 id="askh">What do you want to find out?</h2><p class="askld">Describe it in your own words and we’ll point you to the right firms, towns or data.</p>
<form id="askf" class="askf" action="${L('search/')}" method="get" role="search"><label class="vh" for="askq">Describe what you’re looking for</label><span class="aski" aria-hidden="true">${SEARCH_ICON}</span><textarea id="askq" name="q" rows="1" placeholder="e.g. ${esc(ASK_EG[0])}" enterkeyhint="go" autocomplete="off"></textarea><button class="askgo" type="submit" aria-label="Show results"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></form><p class="askhint" id="askhint">Type a town, a service, a firm’s name or a question. Answers show as you type.</p>
<div class="try" id="asktry"><span>Try</span>${ASK_EG.map(x => `<a href="${esc(L('search/') + '?q=' + encodeURIComponent(x))}" data-q="${esc(x)}">${esc(x)}</a>`).join('')}</div>
<div class="askr" id="askr" aria-live="polite" hidden></div></section></div>
<div class="wrap"><div id="dash" class="dash" aria-live="polite"><p class="dload">Loading the dashboard…</p></div></div>
<div class="wrap ins-w"><h2 class="dsec">Market analysis, UK</h2>
<div class="insg">${cards.join('')}</div>

<div class="tip" id="tip" role="status" hidden></div>
</div></main>`;
  const ld = [{'@context':'https://schema.org', '@type':'Dataset', '@id':SITE + '/insights/#dataset', name:'UK ⟪sector⟫ market insights', description:`Market statistics on ${T} UK ⟪firms⟫: formation, ownership and consolidation, size, filing health, websites and social media, services, accreditations and geography.`, url:SITE + '/insights/', license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', creator:{'@id':ORG_ID}, publisher:{'@id':ORG_ID}, isAccessibleForFree:true, inLanguage:'en-GB', dateModified:ISO, spatialCoverage:{'@type':'Place', name:'United Kingdom'}}];
  return page({dash:true, side, p:'insights/', depth, title:`UK ⟪sector⟫ market dashboard: firms, owners and change by region`, desc:`A live dashboard of ${gb(T)} UK ⟪firms⟫: new firms, filing health, size, ownership, services, accreditations and market moves, for the UK and each region.`, active:'insights', body, ld, crumbs:[['Dashboard']], scripts:`<script>window.DASH={data:'${L('assets/dash.json')}',pricing:${CFG.calc ? `'${L('calculator/')}'` : 'null'},changes:'${L('changes/')}',explorer:'${L('explorer/')}',regions:'${L('regions/')}',events:${EVENTS.length}}</script><script src="${L('assets/dash.js')}"></script><script src="${L('assets/home.js')}"></script>
<script>window.ASK=${JSON.stringify({pages:L('assets/pages.json'), firms:L('assets/firms.json'), root:MODE === 'prod' ? '/' : '../', ix:MODE === 'prod' ? '' : 'index.html', search:L('search/'), dir:L('directory/'), dyn:!DYN ? '' : MODE === 'prod' ? '/firm/?n=' : '../firm/index.html?n=', areas:AREA})}</script><script>${asset('ask.js')}</script>`});
}

// ---------- preview only: one page that draws any firm from data ----------
const SHARDS = Math.max(48, Math.ceil((LIVE.length - PAGED.size) / 400)); // about 400 firms a file
const shardOf = n => hash(n) % SHARDS;
const dynData = f => strip({
  n:f.n, nm:f.nm, t:typeOf(f), llp:isLLP(f) ? 1 : 0, st:f.st, sk:f.stKey, inc:f.inc, yrs:f.yrs, town:f.town, nat:f.nation, pc:f.pc, mono:mono(f), icon:iconOf(f),
  a:[...[f.addr[0], f.addr[1]].filter(Boolean).map(tc), f.town, tc(f.addr[3] || ''), f.pc].filter(Boolean).join(', '),
  sic:f.sic.map(c => c + (SIC[c] ? ' ' + SIC[c] : '')), acc:[f.accL, f.acc.last, f.acc.due], cs:[f.cs.last, f.cs.due], ch:f.charges || 0,
  prev:(f.prev || []).map(x => [tc(x.name), x.until]), own:f.own.map(o => [ownerName(o), kindOf(o.kind), o.control ? [...new Set(o.control.map(ctl))].slice(0, 2).join(', ') : '', o.since || '']), stmt:f.stmt ? 1 : 0,
  ck:CHECKS.map(([k, , fact]) => [f.ck[k] ? 1 : 0, fact(f)]), sc:f.sc, ov:overview(f), emp:f.emp, empD:f.empD,
  web:f.web ? strip({url:f.web.url, host:f.web.host, by:f.web.by, tel:f.web.tel, acc:f.web.acc, areas:f.web.areas, pcs:f.web.pcs, careers:f.web.careers, soc:f.web.soc, at:f.web.at}) : null,
  fin:f.fin.slice(-6), rg:f.region,
  dirs:f.offAt ? f.dirs.map(o => [o.name, roleOf(o.role), o.from || '']) : null, ex:f.exDirs.slice(0, 40).map(o => [o.name, roleOf(o.role), o.from || '', o.to]), exN:f.exN, nDir:f.nDir, offAt:f.offAt,
  ins:f.ins ? f.ins.map(([k, ds]) => [insKind(k), ds.filter(([, d]) => d).sort((a, z) => a[1].localeCompare(z[1])).map(([t, d]) => [insDate(t), d])]) : null,
  cqcH:f.cqc ? cqcHtml(f) : null,
  olicH:f.olic ? olicHtml(f) : null,
  ofsH:f.ofs ? ofsHtml(f) : null,
  hseH:f.hse ? hseHtml(f) : null,
  eaH:f.ea ? eaHtml(f) : null,
  bigH:f.big ? bigHtml(f) : null,
  conH:f.con ? conHtml(f) : null,
  fee:f.fee ? {at:f.fee.at, pages:f.fee.pages, p:Object.fromEntries(Object.keys(PK).filter(k => f.fee.p[k]).map(k => [k, [f.fee.p[k].lo, f.fee.p[k].hi, f.fee.p[k].pg, f.fee.p[k].b250]]))} : null,
});
function dynFirmPage() {
  const depth = 1, L = linker(depth);
  const body = `<main class="pg hp bpg" id="fdyn"><div class="wrap"><p class="ld" style="padding:60px 0;color:var(--mute)">Loading firm\u2026</p></div></main>`;
  const note = MODE === 'preview' ? `This preview has full pages for ${PREVIEW_FIRMS} firms; the rest are drawn from the same data like this. On the live site every firm has its own page.` : `The ${gb(PAGED.size)} best-documented firms have their own pages; the other ${gb(LIVE.length - PAGED.size)} are drawn from the same data like this.`;
  const cfg = {note, pk:Object.fromEntries(Object.entries(PK).map(([k, v]) => [k, v[0]])), pmed:Object.fromEntries(Object.keys(PK).map(k => [k, pstat(PRICED, k)]).filter(([, x]) => x.n >= MINP).map(([k, x]) => [k, Math.round(x.med)])), pricing:L('pricing/'), fd:L('assets/firm.js').replace('firm.js', 'fd/'), shards:SHARDS, checks:CHECKS.map(c => c[1]), areas:AREA, accn:ACCN, optix:PROMO ? OPTIX : "", promo:PROMO, soc:Object.fromEntries(Object.entries(SOCN).map(([k, v]) => [k, v[0]])), reg:REG, cisrs:CARD, ch:'https://find-and-update.company-information.service.gov.uk/company/', town:Object.fromEntries([...TOWN_PAGED].map(t => [t, L(townPath(t))])), name:NAME, email:EMAIL, about:L('about/'), dir:L('directory/'), badgeMin:BADGE_MIN};
  return page({dash:true, side:['On this page', acc('list', 'On this page', '<div class="slist"><nav class="secnav" id="secnav" aria-label="On this page"></nav></div>')], p:'firm/', depth, title:`⟪Firm⟫ details | ${NAME}`, desc:'Company details, owners, filings and checks for a UK ⟪firm⟫, from Companies House.', active:'dir', body, robots:'noindex', crumbs:[['Directory', 'directory/'], ['Firm']],
    scripts:`<script>window.FD=${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script><script src="${L('assets/firm.js')}"></script><script>document.addEventListener('fd:ready',()=>${SECNAV_JS.replace(/^<script>/, '').replace(/<\/script>$/, '')})</script>`});
}

// ---------- firm pages ----------
const SECL = {score:'Checks', web:'Website', cqc:'CQC', ofsted:'Ofsted', licence:'Licence', contracts:'Contracts', hse:'HSE notices', ea:'Environment Agency', carbon:'Energy and carbon', pay:'Paying suppliers', money:'Accounts', company:'Company', charges:'Borrowing', owners:'Owners', directors:'Directors', insolvency:'Insolvency', history:'Timeline', regulator:'Hiring checks', faq:'Quick answers'};
const secnav = main => {
  const ids = [...main.matchAll(/<section class="card" id="([a-z]+)"/g)].map(m => m[1]).filter((v, i, a) => SECL[v] && a.indexOf(v) === i);
  return `<nav class="secnav" id="secnav" aria-label="On this page"><a href="#overview">Overview</a>${ids.map(id => `<a href="#${id}">${SECL[id]}</a>`).join('')}<a href="#related">Nearby</a></nav>`;
};
const SECNAV_JS = `<script>{const n=document.getElementById('secnav');if(n){const L=[...n.querySelectorAll('a')],T=L.map(a=>document.getElementById(a.hash.slice(1))),now=()=>Date.now(),off=()=>{const s=document.querySelector('.ssub');return(s?s.getBoundingClientRect().bottom:64)+12};let raf=0,cur=-1,lock=0,hold=0,prog=0;
const mark=k=>{if(k===cur)return;cur=k;L.forEach((a,i)=>a.toggleAttribute('aria-current',i===k));const a=L[k];if(!a||n.scrollWidth<=n.clientWidth||now()<hold)return;const l=a.offsetLeft-24,r=a.offsetLeft+a.offsetWidth+24;if(l<n.scrollLeft||r>n.scrollLeft+n.clientWidth){prog=now()+700;n.scrollTo({left:Math.max(0,l),behavior:'smooth'})}};
const set=()=>{raf=0;if(now()<lock)return;const y=off()+4;let k=0;T.forEach((t,i)=>{if(t&&t.getBoundingClientRect().top<=y)k=i});if(innerHeight+scrollY>=document.documentElement.scrollHeight-2)k=L.length-1;mark(k)};
['touchstart','pointerdown','wheel'].forEach(e=>n.addEventListener(e,()=>{hold=now()+1500},{passive:true}));
n.addEventListener('scroll',()=>{if(now()>prog)hold=now()+1500},{passive:true});
L.forEach((a,i)=>a.addEventListener('click',e=>{const t=T[i];if(!t)return;e.preventDefault();if(window.sdFilters)sdFilters(false);lock=now()+1000;hold=0;mark(i);scrollTo({top:Math.max(0,Math.round(t.getBoundingClientRect().top+scrollY-off())),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});history.replaceState(null,'',a.hash)}));
addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(set)},{passive:true});set()}}</script>`;
const COPY_JS = `<script>document.addEventListener('change',e=>{const i=e.target.closest('input[name=bstyle]');if(i)i.closest('.bdg').querySelector('textarea').value=i.dataset.code});document.addEventListener('click',e=>{const b=e.target.closest('[data-copy]');if(!b)return;const t=b.parentNode.querySelector('textarea');t.select();(navigator.clipboard?navigator.clipboard.writeText(t.value):Promise.reject()).catch(()=>document.execCommand('copy')).finally(()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy code',2000)})})</script>`;
const isLLP = f => f.cat === 'Limited Liability Partnership';
const sicMatch = f => f.sic.filter(s => CFG.match.sic.includes(s));
const sicTxt = f => andList(sicMatch(f).map(s => `${(SIC[s] || 'code').toLowerCase()} (SIC code ${s})`));
const why = f => f.why === 'sic' ? '⟪whySic⟫'.replace('{codes}', sicTxt(f))
  : f.why === 'name' ? `⟪whyName⟫ Its registered business code is ${f.sic.length ? f.sic.map(s => `${SIC[s] ? SIC[s].toLowerCase() : 'code'} (${s})`).join(' and ') : 'not shown'}.`
  : '⟪whyLLP⟫';
function overview(f) {
  const p = [];
  p.push(`${f.nm} is ${isLLP(f) ? 'a limited liability partnership' : 'a ' + typeOf(f).toLowerCase()} on the Companies House register under number ${f.n}${f.inc ? `, incorporated on ${longD(f.inc)}` : ''}. ${why(f)}`);
  p.push(`Its registered office is in ${f.town ? f.town + ', ' : ''}${f.nation}${f.pc ? ` (${f.pc})` : ''}.${f.stKey === 'ok' ? ' The register lists it as active.' : f.stKey === 'od' ? ' The register lists it as active, with filings overdue.' : f.stKey === 'so' ? ' Companies House has proposed striking it off the register.' : ` The register shows it as \u201C${f.st.toLowerCase()}\u201D.`}`);
  if (f.acc.last) p.push(`Its last accounts were made up to ${longD(f.acc.last)} and filed as ${f.accL.toLowerCase()}.${f.acc.due ? ` The next accounts are due by ${longD(f.acc.due)}${past(f.acc.due) ? ', and are shown as overdue' : ''}.` : ''}`);
  else if (f.acc.due) p.push(`It hasn\u2019t filed accounts yet. Its first accounts are due by ${longD(f.acc.due)}.`);
  const corp = f.own.filter(o => o.kind === 'corporate-entity').map(o => ownerName(o));
  if (f.own.length) p.push(`${plural(f.own.length, 'person or company', 'people or companies')} with significant control ${f.own.length === 1 ? 'is' : 'are'} on record${corp.length ? `, including ${andList(corp.slice(0, 2))}${corp.length > 2 ? ` and ${corp.length - 2} more` : ''}` : ''}.`);
  else if (f.stmt) p.push('Instead of naming people with significant control, it has filed a statement with Companies House.');
  if (f.emp != null || (f.fin.length && f.fin[f.fin.length - 1].net != null)) { const L1 = f.fin[f.fin.length - 1]; p.push(`Its accounts show ${[f.emp != null && `an average of ${plural(f.emp, 'employee')} in the year to ${longD(f.empD)}`, L1.net != null && `net assets of ${money(L1.net)} at ${longD(L1.d)}`].filter(Boolean).join(' and ')}.`); }
  if (f.web) p.push(`Its website is ${f.web.host}${f.web.acc && f.web.acc.length ? `, which names ${andList(f.web.acc.map(a => ACCN[a] || a))}` : ''}${f.web.areas && f.web.areas.length ? `${f.web.acc && f.web.acc.length ? ',' : ''} and lists ${andList(f.web.areas.slice(0, 5).map(a => (AREA[a] || a).toLowerCase()))}${f.web.areas.length > 5 ? ' among its services' : ''}` : ''}.${f.web.pcs && f.web.pcs.length > 1 ? ` It lists ${f.web.pcs.length} office postcodes.` : ''}`);
  const pass = CHECKS.filter(([k]) => f.ck[k]).map(([, l]) => l.toLowerCase()), miss = CHECKS.filter(([k]) => !f.ck[k]).map(([, l]) => l.toLowerCase());
  p.push(`It passes ${f.sc} of the 6 ${NAME} checks${pass.length ? ': ' + andList(pass) : ''}.${miss.length ? ` Not met: ${andList(miss)}.` : ''}`);
  if (f.prev && f.prev.length) p.push(`It was previously called ${andList(f.prev.slice(0, 3).map(x => tc(x.name) + (x.until ? ` (until ${x.until.slice(0, 4)})` : '')))}.`);
  return p;
}
// firms with a page, by town and by nation (best first), built once: nearby() runs for every firm page
const PAGED_TOWN = new Map(), PAGED_NAT = new Map();
const nearby = f => {
  if (!PAGED_TOWN.size) { for (const [t, l] of Object.entries(TOWNS)) PAGED_TOWN.set(t, l.filter(hasPage)); for (const x of RANKED) if (hasPage(x)) { if (!PAGED_NAT.has(x.nation)) PAGED_NAT.set(x.nation, []); PAGED_NAT.get(x.nation).push(x); } }
  const pool = (PAGED_TOWN.get(f.town) || []).filter(x => x !== f);
  // the four with the lowest hash, without sorting the whole town
  const best = []; for (const x of pool) { const h = hash(f.n + x.n); if (best.length < 4 || h < best[best.length - 1][0]) { best.push([h, x]); best.sort((a, b) => a[0] - b[0]); if (best.length > 4) best.pop(); } }
  const pick = best.map(x => x[1]), more = [];
  if (pick.length < 4) { const inPool = new Set(pool); for (const x of PAGED_NAT.get(f.nation) || []) { if (more.length >= 4 - pick.length) break; if (x !== f && !inPool.has(x)) more.push(x); } }
  return [...pick, ...more];
};
// secured borrowing: the firm's register of charges
function chargesCard(f) {
  const det = f.chg.length, out = det ? f.chg.filter(c => c.st !== 's').length : f.charges || 0, tot = det ? f.chg.length : f.chT || out, sat = tot - out;
  if (!tot) return '';
  const last = f.chg.find(c => c.d);
  const lead = `${f.nm} has registered ${plural(tot, 'charge')} at Companies House${tot > out ? `: ${gb(out)} outstanding and ${gb(sat)} satisfied` : out === 1 ? ', still outstanding' : ', all still outstanding'}.${last ? ` The most recent, created on ${longD(last.d)}, is ${CHK[last.k][1]}${last.h.some(Boolean) ? ` held by ${last.h.filter(Boolean).join(', ')}` : ''}.` : ''}`;
  const tbl = det ? `<div class="tblw"><table class="tbl lawt"><thead><tr><th scope="col">Created</th><th scope="col">Kind</th><th scope="col">Held by</th><th scope="col">Status</th></tr></thead><tbody>${f.chg.slice(0, 300).map(c => `<tr><td>${c.d ? esc(shortD(c.d)) : '—'}</td><td>${esc(CHK[c.k][0])}</td><td>${esc(holderTxt(c.h))}</td><td>${esc(chStatus(c.st))}${c.s ? ` <span class="mute">${esc(shortD(c.s))}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>${f.chg.length > 300 ? `<p class="mute">And ${gb(f.chg.length - 300)} older.</p>` : ''}` : '';
  return `<section class="card" id="charges"><header><h2 style="font-size:16px">${esc(f.nm)} secured borrowing</h2><span class="mute" style="font-size:13px">Register of charges</span></header><p>${esc(lead)}</p>${tbl}<p class="note">A charge is security a firm gives a lender, such as a bank for a loan or overdraft, or a landlord for a rent deposit. It’s a normal part of business finance and doesn’t by itself say anything about a firm’s health. Lenders who are private individuals aren’t named. <a href="${chUrl(f.n)}/charges" rel="nofollow noopener">Charges on Companies House ↗</a></p></section>`;
}
let BY_PC = null; // firms by registered-office postcode, for "same address"
let PL = null, PL_IX = null; // firms with a page, best first, for previous and next
function firmPage(f) {
  const depth = 2, L = linker(depth), reg = REG[f.nation];
  const W = f.web;
  const glance = [...(W ? [['Website', `<a href="${esc(W.url)}" rel="nofollow noopener">${esc(W.host)}</a>`]] : []), ['Company number', `<a href="${chUrl(f.n)}" rel="nofollow noopener">${esc(f.n)}</a>`], ['Type', esc(typeOf(f))], ['Town', esc(f.town || '\u2014')], ...(W && W.acc && W.acc.length ? [['Names', esc(W.acc.slice(0, 3).map(a => (ACCN[a] || a).replace(/ member$/, '')).join(', '))]] : [['Nation', esc(f.nation)]]), ['Accounts', esc(f.accL)], ...(f.prev && f.prev.length && !W ? [['Previous name', esc(tc(f.prev[0].name))]] : [])];
  let main = '';
  // checks
  { const prof = SITE + '/' + firmPath(f), bs = SITE + '/badge/' + f.slug;
    const code = (file, d) => `<a href="${prof}" target="_blank" rel="noopener"><img src="${bs}${file}.svg" width="${d.w}" height="${d.h}" alt="Checked by ${NAME}"></a>`, cBar = code('', BAR), cSeal = code('-seal', SEAL);
    const args = {brand:f.nm, sc:f.sc, min:BADGE_MIN, month:BADGE_MONTH};
    const pic = (svg, file, d, cap) => `<img src="${MODE === 'preview' ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) : L('badge/' + f.slug + file + '.svg')}" width="${d.w}" height="${d.h}" alt="${cap} badge for ${esc(f.nm)}">`;
    main += `<section class="card" id="score"><header><h2 style="font-size:16px">${NAME} checks for ${esc(f.nm)}</h2>${scPill(f.sc, true)}</header>`
      + `<ul class="ckl">${CHECKS.map(([k, label, fact]) => `<li class="${f.ck[k] ? 'cy' : 'cn'}"><i>${f.ck[k] ? TICK : CROSS}</i><div><b>${esc(label)}</b><small>${esc(fact(f))}</small></div><span class="vh">${f.ck[k] ? 'Passed' : 'Not passed'}</span></li>`).join('')}</ul>`
      + `<p class="ckn">Six facts from the Companies House register, checked the same way for every firm. They don\u2019t show whether a firm is competent, insured or accredited. <a href="${L('about/#checks')}">How the checks work</a></p>`
      + (hasBadge(f) ? `<details class="bdg" id="badge"><summary>Run ${esc(f.nm)}? Get the ${NAME} badge for your site</summary><div class="bdb"><p>Pick a style. The badge links to this page and updates by itself if the checks change.</p>`
        + `<div class="bdo" role="radiogroup" aria-label="Badge style"><label class="bdo-bar"><input type="radio" name="bstyle" checked data-code="${esc(cBar)}">${pic(badgeBar(args), '', BAR, 'Bar')}<span>Bar</span></label><label><input type="radio" name="bstyle" data-code="${esc(cSeal)}">${pic(badgeSeal(args), '-seal', SEAL, 'Seal')}<span>Seal</span></label></div>`
        + `<textarea readonly rows="3" aria-label="Badge code" spellcheck="false">${esc(cBar)}</textarea><button type="button" data-copy>Copy code</button></div></details>`
        : f.sc >= BADGE_MIN ? `<p class="ckn">${esc(f.nm)} passes enough checks for the ${NAME} badge. <a href="mailto:${EMAIL}?subject=${encodeURIComponent('Badge: ' + f.nm + ' (' + f.n + ')')}">Tell us its website</a> and we’ll make one.</p>` : `<p class="ckn">Firms that pass ${BADGE_MIN} or more checks can add the ${NAME} badge to their website.</p>`) + `</section>`; }
  // website
  if (W) {
    const soc = Object.entries(W.soc || {}).filter(([k]) => SOCN[k]).sort((a, z) => Object.keys(SOCN).indexOf(a[0]) - Object.keys(SOCN).indexOf(z[0]));
    main += `<section class="card" id="web"><header><h2 style="font-size:16px">${esc(f.nm)}\u2019s website</h2><span class="mute" style="font-size:13px">Read ${esc(shortD(W.at))}</span></header>` + kv([
      ['Website', `<a href="${esc(W.url)}" rel="nofollow noopener">${esc(W.host)} \u2197</a>`],
      ['Phone', W.tel ? `${telA(W.tel)} <span class="mute">\u00B7 from the site</span>` : ''],
      ['Accreditations named', W.acc && W.acc.length ? `${W.acc.map(a => esc(ACCN[a] || a)).join(', ')} <span class="mute">\u00B7 as named on the site</span>` : '<span class="mute">None found on the pages we read</span>'],
      ['Green record', (() => { const g = [W.nz && `Net zero by ${W.nz}`, W.crp && `<a href="${esc(W.crp)}" rel="nofollow noopener">Carbon reduction plan \u2197</a>`, W.sbti && 'Names a science-based target', (W.acc || []).includes('iso14001') && 'ISO 14001'].filter(Boolean); return g.length ? `${g.join(' \u00B7 ')} <span class="mute">\u00B7 as the firm states it</span>` : ''; })()],
      ['Offices listed', W.pcs && W.pcs.length ? `${plural(W.pcs.length, 'postcode')}: ${W.pcs.slice(0, 8).map(esc).join(', ')}${W.pcs.length > 8 ? '\u2026' : ''}` : ''],
      ['Careers page', W.careers ? `<a href="${esc(W.careers)}" rel="nofollow noopener">Open \u2197</a>` : ''],
    ]) + (W.areas && W.areas.length ? `<div class="chips"><span class="mute" style="font-size:13px;width:100%">Services named on the site</span>${W.areas.map(a => `<span class="chip">${esc(AREA[a] || a)}</span>`).join('')}</div>` : '')
      + (soc.length ? `<ul class="socl socb">${soc.map(([k, u]) => `<li><a href="${esc(u)}" rel="nofollow noopener" aria-label="${SOCN[k][0]}: ${esc(socShow(k, u))}" title="${SOCN[k][0]}">${socIco(k)}<span>${esc(socShow(k, u))}</span></a></li>`).join('')}</ul>` : '')
      + `<p class="note">${W.by === 'cqc' ? 'Given as the firm\u2019s website in the Care Quality Commission\u2019s register.' : W.by === 'number' ? `Found because the site shows company number ${esc(f.n)}.` : 'Found because the site shows the firm\u2019s name and registered office postcode.'} Facts read from the firm\u2019s own pages; services are the ones its menus and headings name, and an accreditation named on a site isn\u2019t proof of membership. <a href="${L('about/#crawler')}">How we read websites</a></p></section>`;
  }
  main += cqcHtml(f);
  main += ofsHtml(f);
  main += olicHtml(f);
  main += conHtml(f);
  main += hseHtml(f);
  main += eaHtml(f);
  // accounts figures: a small chart per figure over the years, then the accounts set out as the firm filed them:
  // profit and loss account and balance sheet, line by line, latest year first, costs in brackets
  if (f.fin.length) {
    const rows = [...f.fin].reverse().slice(0, 6);
    const e = f.fin.filter(r => r.emp != null), n = f.fin.filter(r => r.net != null);
    const trend = [e.length > 1 ? (e[e.length - 1].emp === e[e.length - 2].emp ? `Average employees stayed at ${gb(e[e.length - 1].emp)} in the year to ${shortD(e[e.length - 1].d)}.` : `Average employees went from ${gb(e[e.length - 2].emp)} to ${gb(e[e.length - 1].emp)} in the year to ${shortD(e[e.length - 1].d)}.`) : '', n.length > 1 ? `Net assets ${n[n.length - 1].net >= n[n.length - 2].net ? 'rose' : 'fell'} from ${money(n[n.length - 2].net)} to ${money(n[n.length - 1].net)}.` : ''].filter(Boolean).join(' ');
    // charts: figures with two or more years, all zero or above (one axis from zero), most useful first
    const yrs = f.fin.slice(-6), yl = d => shortD(d).replace(/^\d+ /, '').replace(/ 20(\d\d)$/, ' \u2019$1');
    const charts = [['emp', 'Employees', v => gb(v)], ['turn', 'Turnover', money], ['net', 'Net assets', money], ['cash', 'Cash', money], ['debt', 'Owed to the firm', money], ['nca', 'Net current assets', money]]
      .map(([k, l, fm]) => [l, fm, yrs.filter(r => r[k] != null).map(r => [yl(r.d), r[k], `<b>${fm(r[k])}</b> ${esc(l.toLowerCase())}, year to ${esc(shortD(r.d))}`])])
      .filter(([, , d]) => d.length >= 2 && d.every(x => x[1] >= 0)).slice(0, 4);
    const viz = charts.length ? `<div class="fcharts">${charts.map(([l, fm, d]) => `<div class="fch"><h3>${esc(l)}</h3>${colChart(`${l} by year`, d, {fmt:fm})}</div>`).join('')}</div>` : '';
    const stP = stmt(rows, ST_PL), stB = stmt(rows, ST_BS), stO = stmt(rows, ST_OTHER);
    main += `<section class="card" id="money"><header><h2 style="font-size:16px">${esc(f.nm)} accounts</h2><span class="mute" style="font-size:13px">From filed accounts</span></header>${trend ? `<p>${esc(trend)}</p>` : ''}${viz}${stP ? `<h3 class="finh">Profit and loss account</h3>${stP}` : ''}${stB ? `<h3 class="finh">Balance sheet</h3>${stB}` : ''}${stO ? `<h3 class="finh">${stP || stB ? 'Other figures' : 'Figures'}</h3>${stO}` : ''}<p class="note">Read from the accounts ${esc(f.nm)} filed at Companies House, line for line, in pounds; costs and what the firm owes are in brackets. Small firms can file shortened accounts with no profit and loss account, and lines a firm didn’t file are left out. <a href="${chUrl(f.n)}/filing-history" rel="nofollow noopener">Filed accounts ↗</a></p></section>`;
    main += carbonHtml(f);
  }
  main += bigHtml(f);
  // company
  main += `<section class="card" id="company"><header><h2 style="font-size:16px">${esc(f.nm)} on Companies House</h2>${statusPill(f)}</header>` + kv([
    ['Registered name', esc(f.nm)], ['Company number', `<a href="${chUrl(f.n)}" rel="nofollow noopener">${esc(f.n)}</a>`], ['Type', esc(typeOf(f))], ['Status', esc(f.st)],
    ['Incorporated', f.inc ? `${esc(longD(f.inc))} <span class="mute">\u00B7 ${esc(ageTxt(f.inc))}</span>` : ''],
    ['Registered office', esc([f.addr[0], f.addr[1], f.town, tc(f.addr[3] || ''), f.pc].map(x => tc(x) === x ? x : x).filter(Boolean).map((x, i) => i < 2 ? tc(x) : x).join(', '))],
    ['Nature of business', f.sic.length ? f.sic.map(s => `${esc(s)} ${esc(SIC[s] || '')}`).join('<br>') : '<span class="mute">None filed (LLPs don\u2019t file one)</span>'],
    ['Last accounts', f.acc.last ? `Made up to ${esc(longD(f.acc.last))} <span class="mute">\u00B7 ${esc(f.accL)}</span>` : 'None filed yet'],
    ['Next accounts due', f.acc.due ? esc(longD(f.acc.due)) + (past(f.acc.due) ? ' <b style="color:var(--tv)">overdue</b>' : '') : ''],
    ['Confirmation statement', f.cs.due ? `Next due ${esc(longD(f.cs.due))}` + (past(f.cs.due) ? ' <b style="color:var(--tv)">overdue</b>' : '') + (f.cs.last ? ` <span class="mute">\u00B7 last made up to ${esc(longD(f.cs.last))}</span>` : '') : ''],
    ['Charges outstanding', f.charges ? `${gb(f.charges)} <span class="mute">\u00B7 <a href="#charges">secured borrowing</a></span>` : ''],
    [isLLP(f) ? 'Members' : 'Directors', f.nDir != null ? `${gb(f.nDir)} <span class="mute">\u00B7 <a href="#directors">who they are</a></span>` : ''],
    ['Previous names', f.prev && f.prev.length ? f.prev.map(x => esc(tc(x.name)) + (x.until ? ` <span class="mute">until ${esc(x.until.slice(0, 4))}</span>` : '')).join('<br>') : ''],
  ]) + `<p class="note">From the Companies House bulk register, ${esc(SYNC)} snapshot. <a href="${chUrl(f.n)}/filing-history" rel="nofollow noopener">Filing history on Companies House \u2197</a></p></section>`;
  main += chargesCard(f);
  // owners
  if (f.own.length || f.stmt) main += `<section class="card" id="owners"><header><h2 style="font-size:16px">Who owns ${esc(f.nm)}</h2><span class="mute" style="font-size:13px">People with significant control</span></header>${f.own.length ? `<ul class="ppl">${f.own.map(o => { const x = o.kind === 'corporate-entity' && o.reg && BYN[o.reg]; const nm = esc(ownerName(o)); return `<li><span>${x && firmHref(x, L) ? `<a href="${firmHref(x, L)}">${nm}</a>` : nm}</span><small>${esc(kindOf(o.kind))}${o.control ? ' \u00B7 ' + esc([...new Set(o.control.map(ctl))].slice(0, 2).join(', ')) : ''}${o.since ? ` \u00B7 since ${esc(monYr(o.since))}` : ''}</small></li>`; }).join('')}</ul>` : '<p>The firm has filed a statement instead of naming people with significant control.</p>'}<p class="note">From the Companies House register of people with significant control. <a href="${chUrl(f.n)}/persons-with-significant-control" rel="nofollow noopener">See it on Companies House \u2197</a></p></section>`;
  // directors (the register of officers): names, roles and dates only
  if (f.offAt) {
    const li = o => `<li><span>${esc(o.name)}</span><small>${esc([roleOf(o.role), o.from && (o.to ? `${monYr(o.from)} to ${monYr(o.to)}` : `since ${monYr(o.from)}`), !o.to && o.from && (yrsSince(o.from) < 1 ? 'under a year' : plural(yrsSince(o.from), 'year'))].filter(Boolean).join(' \u00B7 '))}</small></li>`;
    const who = isLLP(f) ? ['member', 'members'] : ['director', 'directors'];
    main += `<section class="card" id="directors"><header><h2 style="font-size:16px">Who runs ${esc(f.nm)}</h2><span class="mute" style="font-size:13px">${plural(f.nDir, ...who)}${f.exN ? ` \u00B7 ${gb(f.exN)} past` : ''}</span></header>`
      + (f.dirs.length ? `<ul class="ppl">${f.dirs.map(li).join('')}</ul>` : '<p>No current officers on the register.</p>')
      + (f.exDirs.length ? `<details class="pex"><summary>Past officers (${gb(f.exN || f.exDirs.length)})</summary><ul class="ppl">${f.exDirs.slice(0, 300).map(li).join('')}</ul></details>` : '')
      + `<p class="note">From the Companies House register of officers, read ${esc(shortD(f.offAt))}. Names, roles and dates only. <a href="${chUrl(f.n)}/officers" rel="nofollow noopener">See it on Companies House \u2197</a></p></section>`;
  }
  // insolvency cases
  if (f.ins) main += `<section class="card" id="insolvency"><header><h2 style="font-size:16px">${esc(f.nm)} insolvency</h2>${statusPill(f)}</header>`
    + f.ins.map(([k, ds]) => `<h3 class="insk">${esc(insKind(k))}</h3>` + kv(ds.filter(([, d]) => d).sort((a, z) => a[1].localeCompare(z[1])).map(([t, d]) => [insDate(t), esc(longD(d))]))).join('')
    + `<p class="note">From the Companies House insolvency register. The insolvency practitioners handling the case are named there. <a href="${chUrl(f.n)}/insolvency" rel="nofollow noopener">See it on Companies House \u2197</a></p></section>`;
  // timeline
  { const T = [];
    if (f.inc) T.push([f.inc, 'Incorporated at Companies House']);
    for (const x of f.prev || []) if (x.until) T.push([x.until, `Changed its name from ${tc(x.name)}`]);
    for (const o of f.own) if (o.since) T.push([o.since, `${o.kind === 'individual' ? 'Owner' : 'Corporate owner'} on record: ${ownerName(o)}`]);
    for (const o of f.exOwn) if (typeof o.ceased === 'string') T.push([o.ceased, `${ownerName(o)} stopped being an owner`]);
    for (const o of [...f.dirs, ...f.exDirs]) if (isBoard(o.role)) { if (o.from && o.from > (f.inc || '')) T.push([o.from, `${o.name} joined as ${roleLc(o.role)}`]); if (o.to) T.push([o.to, `${o.name} stepped down as ${roleLc(o.role)}`]); }
    for (const [k, ds] of f.ins || []) for (const [t, d] of ds) if (d) T.push([d, `${insDate(t)}: ${insKind(k).toLowerCase()}`]);
    if (f.cqc && f.cqc.since) T.push([f.cqc.since, 'Registered with the Care Quality Commission']);
    if (f.ofs) for (const x of f.ofs) if (x[4]) T.push([x[4], `Registered a ${x[1].replace(/:.*$/, '').toLowerCase()} with Ofsted`]);
    if (f.hse) for (const x of f.hse.slice(0, 5)) T.push([x[2], `HSE ${x[1].toLowerCase()} notice`]);
    if (f.ea) for (const x of f.ea.slice(0, 5)) T.push([x[1], `Environment Agency: ${x[2].toLowerCase()}`]);
    if (f.con) { const S = conSum(f.con); if (S.first !== '9999') T.push([S.first, `First public sector contract: ${f.con.find(r => r[1] === S.first)[2]}`]); if (S.last && S.last !== S.first) T.push([S.last, `Latest public sector contract: ${f.con.find(r => r[1] === S.last)[2]}`]); }
    const finD = new Set(f.fin.map(r => r.d));
    for (const r of f.fin) T.push([r.d, `Year end: ${[r.emp != null && plural(r.emp, 'employee'), r.net != null && 'net assets ' + money(r.net), r.turn != null && 'turnover ' + money(r.turn)].filter(Boolean).join(', ') || 'accounts filed'}`]);
    if (f.acc.last && !finD.has(f.acc.last)) T.push([f.acc.last, `Accounts made up to this date (${f.accL.toLowerCase()})`]);
    if (W && W.first) T.push([W.first, `${NAME} found its website, ${W.host}`]);
    for (const c of f.chg) { if (c.d) T.push([c.d, `Registered a charge: ${CHK[c.k][1]}${c.h.some(Boolean) ? ', held by ' + c.h.filter(Boolean).join(', ') : ''}`]); if (c.s) T.push([c.s, `A charge from ${monYr(c.d || c.s)} was satisfied`]); }
    for (const e of EV_BY[f.n] || []) if (EVT[e.t] && !['accounts', 'statement', 'listed'].includes(e.t) && !(f.chg.length && /^charge-/.test(e.t))) T.push([e.d, EVT[e.t](e)]);
    T.sort((a, z) => z[0].localeCompare(a[0]));
    if (T.length > 1) main += `<section class="card" id="history"><header><h2 style="font-size:16px">${esc(f.nm)} timeline</h2><span class="mute" style="font-size:13px">${plural(T.length, 'event')}</span></header><ol class="tl">${T.slice(0, 120).map(([d, t]) => `<li><time datetime="${d}">${esc(shortD(d))}</time><span>${esc(t)}</span></li>`).join('')}</ol><p class="note">From the Companies House register, filed accounts and the firm\u2019s website, plus changes ${NAME} has seen since it started tracking in ${esc(monYr(ISO))}.</p></section>`; }
  // regulator
  main += `<section class="card" id="regulator"><header><h2 style="font-size:16px">Checking ${esc(f.nm)} before you ⟪hire⟫ it</h2></header><p>⟪chkLead⟫ ${W && W.acc && W.acc.length ? `${esc(f.nm)}\u2019s website names ${esc(andList(W.acc.map(a => ACCN[a] || a)))}; check with each scheme that the membership is current. ` : ''}${R('⟪chkAsk⟫', f.nation)}</p>${'⟪chkNote⟫' ? `<p class="note">⟪chkNote⟫</p>` : ''}</section>`;
  // quick answers
  const qa = [];
  qa.push([`Who owns ${f.nm}?`, f.own.length ? `Companies House lists ${andList(f.own.slice(0, 4).map(ownerName))}${f.own.length > 4 ? ` and ${f.own.length - 4} more` : ''} as ${f.own.length === 1 ? 'a person' : 'people or companies'} with significant control over ${f.nm}.` : `${f.nm} hasn\u2019t named any people with significant control on the Companies House register.`]);
  { const b = f.dirs.filter(o => isBoard(o.role)); if (b.length) qa.push([`Who are the ${isLLP(f) ? 'members' : 'directors'} of ${f.nm}?`, `Companies House lists ${andList(b.slice(0, 5).map(o => o.name))}${b.length > 5 ? ` and ${b.length - 5} more` : ''} as current ${isLLP(f) ? 'members' : 'directors'} of ${f.nm}.`]); }
  if (f.town) qa.push([`Where is ${f.nm} based?`, `The registered office of ${f.nm} is in ${f.town}, ${f.nation}${f.pc ? `, postcode ${f.pc}` : ''}.`]);
  if (f.inc) qa.push([`When was ${f.nm} set up?`, `${f.nm} was incorporated on ${longD(f.inc)}, ${ageTxt(f.inc)} ago, under company number ${f.n}.`]);
  if (W) qa.push([`What is ${f.nm}\u2019s website?`, `${f.nm}\u2019s website is ${W.host}. ${W.by === 'cqc' ? 'The Care Quality Commission\u2019s register gives it as the firm\u2019s website.' : `${NAME} confirmed it because the site shows the firm\u2019s ${W.by === 'number' ? `company number, ${f.n}` : 'registered office postcode and name'}.`}`]);
  if (f.cqc) { const {homes, rates} = cqcSum(f.cqc); qa.push([`Is ${f.nm} registered with the CQC?`, `Yes. ${f.nm} is registered with the Care Quality Commission as provider ${f.cqc.p[0]}, with ${plural(f.cqc.l.length, 'service')} in England${homes ? `, ${homes === f.cqc.l.length ? (homes === 1 ? 'a care home' : 'all care homes') : `${plural(homes, 'care home')} among them`}` : ''}.${rates.length ? ` Latest CQC ratings: ${andList(rates)}.` : ''}`]); }
  if (f.big && f.big.pp && f.big.pp[0] && f.big.pp[0][1] != null) { const P = f.big.pp[0]; qa.push([`How quickly does ${f.nm} pay its suppliers?`, `${f.nm} took an average of ${P[1]} days to pay its suppliers in the six months to ${longD(P[0])}, according to the payment practices report it filed with the government.${P[2] != null ? ` It paid ${pct(P[2])} of invoices within 30 days` : ''}${P[5] != null ? `${P[2] != null ? ' and' : ' It'} paid ${pct(P[5])} later than the agreed terms` : ''}${P[2] != null || P[5] != null ? '.' : ''}`]); }
  if (f.big && f.big.gpg && f.big.gpg[0] && f.big.gpg[0][2] != null) { const G = f.big.gpg[0]; qa.push([`What is ${f.nm}’s gender pay gap?`, `In its ${G[0]} report, ${f.nm}’s median hourly pay was ${G[2] === 0 ? 'the same for women and men' : G[2] > 0 ? `${pct(G[2])} lower for women than for men` : `${pct(-G[2])} higher for women than for men`}${G[4] != null ? `, and women made up ${pct(G[4])} of its top-paid quarter` : ''}.`]); }
  if (f.ofs) { const S = ofsSum(f.ofs); qa.push([`Is ${f.nm} registered with Ofsted?`, `Yes. ${f.nm} runs ${plural(f.ofs.length, 'Ofsted-registered setting')}${S.homes ? `, ${S.homes === f.ofs.length ? (S.homes === 1 ? 'a children\u2019s home' : 'all children\u2019s homes') : `${plural(S.homes, 'children\u2019s home')} among them`}` : ''}${S.places ? `, with ${plural(S.places, 'place')}` : ''}.${S.rates.length ? ` Latest judgements: ${S.rates.join(', ')}.` : ''}`]); }
  if (f.hse) qa.push([`Has ${f.nm} had a Health and Safety Executive notice?`, `HSE\u2019s public register lists ${plural(f.hse.length, 'enforcement notice')} for ${f.nm} in the last five years, the latest a ${f.hse[0][1].toLowerCase()} notice issued on ${longD(f.hse[0][2])}. A notice requires a firm to put something right or stop an activity; it is not a conviction.`]);
  if (f.ea) qa.push([`Has the Environment Agency taken action against ${f.nm}?`, `The Environment Agency\u2019s public register lists ${plural(f.ea.length, 'enforcement action')} against ${f.nm}, the latest a ${f.ea[0][2].toLowerCase()} on ${longD(f.ea[0][1])} under the ${f.ea[0][3]}.`]);
  if (f.olic) { const L = f.olic, va = L.reduce((t, x) => t + x[3], 0); qa.push([`Does ${f.nm} have an operator licence?`, `Yes. ${f.nm} holds ${L.length === 1 ? `a ${(OLIC_TYPE[L[0][1]] || L[0][1]).toLowerCase()} operator licence (${L[0][0]})` : `${gb(L.length)} operator licences`}, authorised for ${plural(va, 'vehicle')}, according to the Traffic Commissioners’ register. ${L.every(x => x[2] === 'Valid') ? 'The register shows it as valid.' : `The register shows its status as ${[...new Set(L.map(x => x[2].toLowerCase()))].join(' and ')}.`}`]); }
  if (f.con) { const S = conSum(f.con); qa.push([`Has ${f.nm} won public sector contracts?`, `Yes. ${f.nm} has won ${plural(S.n, 'public sector contract')}${S.first !== '9999' ? ` since ${S.first.slice(0, 4)}` : ''}, published on Contracts Finder and Find a Tender${S.won ? `, worth ${money(S.won)} in contracts it won on its own` : ''}. ${S.buyers.length === 1 ? `Its buyer is ${S.buyers[0]}.` : `Its buyers include ${S.buyers.slice(0, 3).join(', ')}.`}${S.shared ? ` ${plural(S.shared, 'other award')} ${S.shared === 1 ? 'is' : 'are'} shared with other suppliers, such as a place on a framework.` : ''}`]); }
  if (f.emp != null) qa.push([`How many people work at ${f.nm}?`, `${f.nm} had an average of ${plural(f.emp, 'employee')} in the year to ${longD(f.empD)}, according to the accounts it filed at Companies House.`]);
  if (W && W.areas && W.areas.length) qa.push([`⟪qaServices⟫ ${f.nm} do?`, `${f.nm}\u2019s website names ${andList(W.areas.map(a => (AREA[a] || a).toLowerCase()))}.`]);
  if (W && W.acc && W.acc.length) qa.push([`Is ${f.nm} accredited?`, `${f.nm}\u2019s website names ${andList(W.acc.map(a => ACCN[a] || a))}. Check with each scheme that the membership is current.`]);
  qa.push([`Is ${f.nm} still trading?`, f.stKey === 'ok' ? `Companies House lists ${f.nm} as active, with its accounts and confirmation statement up to date (${NAME} snapshot ${SYNC}).` : f.stKey === 'od' ? `Companies House lists ${f.nm} as active, but shows ${[past(f.acc.due) && 'its accounts', past(f.cs.due) && 'its confirmation statement'].filter(Boolean).join(' and ')} as overdue.` : f.stKey === 'so' ? `Companies House has proposed striking ${f.nm} off the register.` : `Companies House shows ${f.nm} as \u201C${f.st.toLowerCase()}\u201D.`]);
  main += `<section class="card" id="faq"><header><h2 style="font-size:16px">Quick answers about ${esc(f.nm)}</h2></header><div class="qa">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>`;
  main = `<section class="card" id="overview"><header><h2 style="font-size:16px">About ${esc(f.nm)}</h2><span class="mute" style="font-size:13px">Updated ${esc(monYr(ISO))}</span></header><div class="ovw">${overview(f).map(t => `<p>${esc(t)}</p>`).join('')}</div><p class="ovn">Written from the Companies House register. Facts only, no opinions.</p></section>` + main;
  // the overview and the checks sit beside the side column; every section after them runs full width
  const sAt = main.indexOf('<section class="card" id="score"'), sEnd = main.indexOf('</section>', sAt >= 0 ? sAt : 0) + 10, rest = main.slice(sEnd);
  if (!BY_PC) { BY_PC = new Map(); for (const x of F) if (x.pc) { if (!BY_PC.has(x.pc)) BY_PC.set(x.pc, []); BY_PC.get(x.pc).push(x); } }
  const sameAddr = (f.pc ? BY_PC.get(f.pc) || [] : []).filter(x => x !== f && x.addr[0] === f.addr[0]).slice(0, 6);
  const side = [
    `<section class="card"><header><h2 style="font-size:16px">Before you ⟪hire⟫ ⟪a_pro⟫</h2></header><ul class="tips">${R('⟪tipsFirm⟫', f.nation)}</ul>${CFG.calc ? `<p class="note nl"><a href="${L('calculator/')}">⟪calcCardH⟫</a></p>` : ''}</section>`,
    (() => { const n = f.region ? T_OPEN.filter(t => t.region === f.region).length : 0; return n ? `<section class="card"><header><h2 style="font-size:16px">Open tenders in ${esc(f.region)}</h2></header><p>${plural(n, 'public sector ⟪sector⟫ tender')} ${n === 1 ? 'is' : 'are'} open to bids in ${esc(f.region)} now.</p><p class="note nl"><a href="${L('tenders/')}?r=${encodeURIComponent(f.region)}">See the tenders \u2192</a></p></section>` : ''; })(),
    sameAddr.length ? `<section class="card"><header><h2 style="font-size:16px">Same address</h2></header><p>Other firms registered at this office:</p><div class="chips" style="padding-top:0">${sameAddr.map(x => firmHref(x, L) ? `<a class="chip" href="${firmHref(x, L)}">${esc(x.nm)}</a>` : `<span class="chip">${esc(x.nm)}</span>`).join('')}</div></section>` : '',
    f.town && TOWN_PAGED.has(f.town) ? `<section class="card"><header><h2 style="font-size:16px">⟪Pros⟫ in ${esc(f.town)}</h2></header><p>${gb(TOWNS[f.town].length)} ⟪firms⟫ have a registered office in ${esc(f.town)}. <a href="${L(townPath(f.town))}">See them all</a></p></section>` : '',
    PROMO ? `<section class="card"><header><h2 style="font-size:16px">Run ${esc(f.nm)}?</h2></header><p>⟪optixFirmP⟫, from the team behind ${NAME}. <a href="${OPTIX}/?utm_source=⟪slug⟫&amp;utm_medium=referral&amp;utm_campaign=firm">See ⟪optix⟫ \u2197</a></p></section>` : '',
  ].join('');
  const rel = nearby(f);
  if (!PL) { PL = RANKED.filter(hasPage); PL_IX = new Map(PL.map((x, j) => [x, j])); }
  const pl = PL, i = PL_IX.get(f) ?? -1, pv = pl[(i - 1 + pl.length) % pl.length], nx = pl[(i + 1) % pl.length];
  const mini = x => `<a class="mini" href="${L(firmPath(x))}">${monoSpan(x)}<span><b>${esc(x.nm)}</b><small>${esc([x.town, x.inc && 'since ' + x.inc.slice(0, 4)].filter(Boolean).join(' \u00B7 '))}</small></span></a>`;
  const hst = [f.inc ? [esc(f.inc.slice(0, 4)), 'Founded'] : null, [`${f.sc}/6`, 'Checks passed'], f.emp != null ? [gb(f.emp), 'Employees'] : [String(f.own.length), 'Owners named'], W && W.pcs && W.pcs.length > 1 ? [String(W.pcs.length), 'Offices listed'] : f.yrs != null ? [String(f.yrs), f.yrs === 1 ? 'Year trading' : 'Years trading'] : null].filter(Boolean);
  const skL = {ok:'Active on Companies House', od:'Active, filings overdue', so:'Proposal to strike off', ins:f.st}[f.stKey];
  const kcls = {ok:'ok', od:'od', so:'so', ins:'nm'}[f.stKey];
  const body = `<main class="pg hp bpg"><header class="phero bhero hb" id="top"><div class="bgrid" aria-hidden="true"></div><div class="wrap"><div class="bh">
<div class="bhl"><p class="pk"><i class="k-${kcls}"></i>${esc(skL)}</p><div class="idb">${monoSpan(f)}<div><h1>${esc(f.nm)}</h1><div class="sub">${[isLLP(f) ? 'LLP' : '⟪Firm⟫', f.town, f.inc && 'since ' + f.inc.slice(0, 4)].filter(Boolean).map(esc).join(' \u00B7 ')}</div></div></div>
<p class="abt">${esc(isLLP(f) ? `Limited liability partnership registered in ${f.nation}.` : `${f.why === 'sic' ? '⟪regFor⟫'.replace('{code}', (SIC[sicMatch(f)[0]] || '').toLowerCase()) : '⟪Firm⟫'} at Companies House, based in ${f.town || f.nation}.`)}</p>
<div class="acts">${W ? `<a class="b1" href="${esc(W.url)}" rel="nofollow noopener">Visit ${esc(W.host)} \u2197</a>` : `<a class="b1" href="${chUrl(f.n)}" rel="nofollow noopener">View on Companies House \u2197</a>`}<a class="b2" href="#regulator">How to check ⟪a_pro⟫</a></div></div>
<details class="glance"><summary><h2>At a glance</h2><svg class="gchev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></summary><div class="glg">${glance.map(([k, v]) => `<div><span>${esc(k)}</span><b style="font-weight:500">${v}</b></div>`).join('')}</div></details></div></div>${statBar(hst)}</header><div class="wrap">
<div class="pb"><div class="main">${main.slice(0, main.length - rest.length)}</div><div class="side">${side}</div></div>${rest ? `<div class="pfull">${rest}</div>` : ''}
<section class="rel" id="related"><h2>${f.town && rel.some(x => x.town === f.town) ? 'More ⟪pros⟫ in ' + esc(f.town) : 'More ⟪pros⟫ in ' + esc(f.nation)}</h2><div class="minis">${rel.map(mini).join('')}</div></section>
<nav class="pn" aria-label="Next and previous firms"><a href="${L(firmPath(pv))}">\u2039 <b>${esc(pv.nm)}</b></a><a href="${L(firmPath(nx))}" style="text-align:right"><b>${esc(nx.nm)}</b> \u203A</a></nav>
</div></main>`;
  const canon = SITE + '/' + firmPath(f);
  const org = {'@context':'https://schema.org', '@type':'Organization', '@id':canon + '#org', name:f.nm, legalName:f.nm, ...(f.inc ? {foundingDate:f.inc} : {}),
    address:{'@type':'PostalAddress', streetAddress:[f.addr[0], f.addr[1]].filter(Boolean).map(tc).join(', '), ...(f.town ? {addressLocality:f.town} : {}), ...(f.pc ? {postalCode:f.pc} : {}), addressRegion:f.nation, addressCountry:'GB'},
    identifier:{'@type':'PropertyValue', propertyID:'Companies House company number', value:f.n}, sameAs:[chUrl(f.n), ...(W ? Object.values(W.soc || {}) : [])],
    ...(!(W && W.tel) && f.cqc && f.cqc.tel ? {telephone:'+44 ' + fmtTel(f.cqc.tel).slice(1)} : {}),
    ...(W ? {url:W.url, ...(W.tel ? {telephone:'+44 ' + fmtTel(W.tel).slice(1)} : {}), ...(W.logo ? {logo:W.logo} : {}), ...(W.areas && W.areas.length ? {knowsAbout:W.areas.map(a => AREA[a] || a)} : {})} : {}), ...(CFG.naics && f.sic.includes(CFG.naics.sic) ? {naics:CFG.naics.naics, description:CFG.naics.description} : {}),
    ...(f.emp != null ? {numberOfEmployees:{'@type':'QuantitativeValue', value:f.emp}} : {})};
  const faqLD = {'@context':'https://schema.org', '@type':'FAQPage', '@id':canon + '#faq', mainEntity:qa.map(([q, a]) => ({'@type':'Question', name:q, acceptedAnswer:{'@type':'Answer', text:a}}))};
  const t = `${f.nm}: owners, company details and checks`;
  const p1 = `${f.nm} is ${isLLP(f) ? 'an LLP' : 'a ⟪firm⟫'}${f.town ? ' in ' + f.town : ''}${f.inc ? `, set up in ${monYr(f.inc)}` : ''}.`;
  const d = [`Owners, filings, company number ${f.n} and ${f.sc}/6 ${NAME} checks.`, `Owners, filings and ${f.sc}/6 checks.`, 'Owners and checks.'].map(x => p1 + ' ' + x).find(x => x.length <= 158) || p1;
  const thin = thinFirm(f);
  return page({dash:true, side:['On this page', acc('list', 'On this page', `<div class="slist">${secnav(main)}</div>`)], p:firmPath(f), depth, title:t, desc:d, active:'dir', body, scripts:SECNAV_JS + COPY_JS + (f.fin.length ? `<script src="${L('assets/home.js')}"></script>` : ''), robots:thin ? 'noindex,follow' : '', ld:[org, faqLD], main:canon + '#org',
    crumbs:[['Directory', 'directory/'], ...(f.town && TOWN_PAGED.has(f.town) ? [[`⟪Pros⟫ in ${f.town}`, townPath(f.town)]] : []), [f.nm]]});
}

// ---------- town pages ----------
function townPage(t) {
  const depth = 2, L = linker(depth);
  const list = [...TOWNS[t]].sort((a, z) => rank(z) - rank(a) || a.nm.localeCompare(z.nm));
  const llp = list.filter(isLLP).length, all6 = list.filter(f => f.sc === 6).length;
  const dated = list.filter(f => f.inc).sort((a, z) => a.inc.localeCompare(z.inc));
  const oldest = dated.find(f => LAWNAME.test(f.name) && f.sc >= 4) || dated[0], newest = dated[dated.length - 1], med = dated[dated.length >> 1];
  const nation = list[0].nation, reg = REG[nation];
  const intro = `${gb(list.length)} ⟪firms⟫ have their registered office in ${t}, ${nation}.${oldest ? ` One of the longest established is ${oldest.nm}, incorporated in ${oldest.inc.slice(0, 4)}; half were set up after ${monYr(med.inc)}.` : ''} ${gb(all6)} pass all six ${NAME} checks.`;
  const qa = [[`How many ⟪firms⟫ are there in ${t}?`, `${gb(list.length)} ⟪firms⟫ on the Companies House register have a registered office in ${t} (${SYNC} snapshot). Sole traders and partnerships aren\u2019t on the register, so the real number of ⟪pros⟫ is higher, and firms based elsewhere also work in ${t}.`]];
  if (oldest) qa.push([`What is the oldest ⟪firm⟫ in ${t}?`, `${oldest.nm} has one of the oldest records among ⟪firms⟫ in ${t}: it was incorporated on ${longD(oldest.inc)}. Older firms may have changed structure, so the date shows when the current company or LLP was registered.`]);
  if (newest) qa.push([`What is the newest ⟪firm⟫ in ${t}?`, `${newest.nm}, incorporated on ${longD(newest.inc)}.`]);
  qa.push([`How do I check ⟪a_pro⟫ in ${t}?`, R('⟪qaCheckA⟫', nation).replace('{town}', t)]);
  if (CFG.calc) qa.push([`⟪qaCostQ⟫ ${t}?`, `⟪qaCostA⟫`]);
  const others = TOWN_LIST.filter(([x]) => x !== t && TOWN_PAGED.has(x) && TOWNS[x][0].nation === nation).slice(0, 12);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:`⟪Firms⟫ \u00B7 ${nation}`, h1:`⟪Pros⟫ in ${esc(t)}`, lede:esc(intro), tiles:list, stats:[[gb(list.length), '⟪Firms⟫'], [gb(list.filter(f => f.web).length), 'Websites found'], [dated[0] ? dated[0].inc.slice(0, 4) : '\u2014', 'Earliest record'], [gb(all6), 'Pass all 6 checks']]})}
<div class="wrap"><div class="tfull">
<section class="card" id="firms"><header><h2 style="font-size:16px">⟪Firms⟫ in ${esc(t)}</h2><span class="mute" style="font-size:13px">${list.length > TOWN_ROWS ? `Biggest ${TOWN_ROWS} of ${gb(list.length)}` : 'Biggest first'}</span></header>${firmTable(list.slice(0, TOWN_ROWS), L)}<p class="note">Biggest first, by the type of accounts each firm files, then checks passed. <a href="${L('directory/?q=' + encodeURIComponent(t))}">${list.length > TOWN_ROWS ? `All ${gb(list.length)} in the directory` : 'Filter these in the directory'}</a></p></section></div>
<div class="pb"><div class="main">
<section class="card" id="faq"><header><h2 style="font-size:16px">Quick answers: ⟪pros⟫ in ${esc(t)}</h2></header><div class="qa">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>
</div><div class="side">
<section class="card"><header><h2 style="font-size:16px">Before you ⟪hire⟫ ⟪a_pro⟫</h2></header><ul class="tips">${R('⟪tipsTown⟫', nation)}</ul>${CFG.calc ? `<p class="note nl"><a href="${L('calculator/' + (list[0].region ? '?rg=' + REGIONS.indexOf(list[0].region) : ''))}">⟪calcCardH⟫</a></p>` : ''}</section>
${list[0].region ? `<section class="card"><header><h2 style="font-size:16px">${esc(list[0].region)}</h2></header><p>${esc(t)} is in ${esc(list[0].region)}, which has ${gb(REGF[list[0].region].length)} ⟪firms⟫. <a href="${L(regPath(list[0].region))}">The ${esc(list[0].region)} market</a></p></section>` : ''}
${others.length ? `<section class="card"><header><h2 style="font-size:16px">Other towns in ${esc(nation)}</h2></header><div class="chips" style="padding-top:0">${others.map(([x, l]) => `<a class="chip" href="${L(townPath(x))}">${esc(x)} <span class="mute">${gb(l.length)}</span></a>`).join('')}</div></section>` : ''}
</div></div></div></main>`;
  const faqLD = {'@context':'https://schema.org', '@type':'FAQPage', mainEntity:qa.map(([q, a]) => ({'@type':'Question', name:q, acceptedAnswer:{'@type':'Answer', text:a}}))};
  const listLD = {'@context':'https://schema.org', '@type':'CollectionPage', mainEntity:{'@type':'ItemList', name:`⟪Firms⟫ in ${t}`, numberOfItems:list.length, itemListElement:list.filter(hasPage).slice(0, 50).map((f, i) => ({'@type':'ListItem', position:i + 1, url:SITE + '/' + firmPath(f), name:f.nm}))}};
  return page({dash:true, side:SIDE_TOWN(L, townPath(t)), p:townPath(t), depth, robots:thinTown(t) ? 'noindex,follow' : '', title:`⟪Pros⟫ in ${t}: ${gb(list.length)} ⟪firms⟫ checked`, desc:`${gb(list.length)} ⟪firms⟫ in ${t} from Companies House, biggest first, with owners, filings and six checks for each. ${gb(all6)} pass all six.`.slice(0, 158), active:'towns', body, ld:[listLD, faqLD], crumbs:[['By town', '⟪townslug⟫/'], [`⟪Pros⟫ in ${t}`]]});
}
function townsIndex() {
  const depth = 1, L = linker(depth);
  const byNat = Object.keys(NAT).map(n => [n, TOWN_LIST.filter(([t, l]) => l[0].nation === n && l.length >= TOWN_MIN)]);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Browse', h1:'⟪Pros⟫ by town', lede:`Every UK town with ${TOWN_MIN} or more ⟪firms⟫ on the Companies House register, by the town of each firm\u2019s registered office.`, stats:[[gb(TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN).length), 'Towns'], [gb(LIVE.length), '⟪Firms⟫']]})}
<div class="wrap" style="padding-top:var(--s)">${byNat.filter(([, l]) => l.length).map(([n, l]) => `<section class="card twn"><header><h2 style="font-size:16px">${esc(n)}</h2><span class="mute" style="font-size:13px">${plural(l.length, 'town')}</span></header><ul class="tgrid">${l.map(([t, x]) => `<li>${TOWN_PAGED.has(t) ? `<a href="${L(townPath(t))}">${esc(t)}</a>` : `<a href="${L('directory/?q=' + encodeURIComponent(t))}">${esc(t)}</a>`}<b>${gb(x.length)}</b></li>`).join('')}</ul></section>`).join('')}</div></main>`;
  return page({dash:true, side:SIDE_TOWN(L, '⟪townslug⟫/'), p:'⟪townslug⟫/', depth, title:`⟪Pros⟫ by town: ⟪firms⟫ in ${gb(TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN).length)} UK towns`, desc:`Find ⟪firms⟫ by town across England, Scotland, Wales and Northern Ireland, with owners, filings and checks from Companies House.`, active:'towns', body, crumbs:[['By town']]});
}

// ---------- published prices (not used yet) ----------
// The legal directory reads these from firms' price pages. ⟪Pros⟫ rarely publish prices, so the crawler isn't run and
// every price figure below is empty; the helpers stay so a price reader can be added later. For each kind of work, a firm's figure is
// the lowest fee it publishes, before VAT (VAT-inclusive prices are converted) and without third-party costs.
const PK = {};
const PSEC = [];
const PRICED = LIVE.filter(f => f.fee);
const pv = (f, k) => f.fee && f.fee.p[k] ? f.fee.p[k].lo : null;
const quant = (a, q) => { const v = a.filter(x => x != null).sort((x, y) => x - y); if (!v.length) return null; const i = (v.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return v[lo] + (v[hi] - v[lo]) * (i - lo); };
const pstat = (list, k) => { const v = list.map(f => pv(f, k)).filter(x => x != null); return {n:v.length, lq:quant(v, .25), med:quant(v, .5), uq:quant(v, .75), p95:quant(v, .95), v}; };
const gbp = v => v == null ? '—' : '£' + gb(Math.round(v));
const MINP = 8, MINR = 3;
const PSEC_ON = PSEC.filter(x => pstat(PRICED, x.keys[0]).n >= MINP);
const pricePath = sec => `pricing/${sec}/`;
const EW = f => f.nation === 'England' || f.nation === 'Wales';
const feeTxt = (r, k) => (r.lo === r.hi ? '' : 'From ') + gbp(r.lo) + (k.startsWith('hr.') ? ' an hour' : '');
const pageName = u => { try { const p = decodeURIComponent(new URL(u).pathname).replace(/\/$/, '').split('/').pop().replace(/\.(html?|php|aspx?)$/i, '').replace(/[-_]+/g, ' ').trim(); return p ? p.charAt(0).toUpperCase() + p.slice(1, 40) : 'Price page'; } catch { return 'Price page'; } };
// a range bar: the middle half of published fees, with the median marked
const rangeBar = (st, top) => { const x = v => Math.max(0, Math.min(100, v / top * 100)).toFixed(1); return `<span class="rng" role="img" aria-label="Middle half ${gbp(st.lq)} to ${gbp(st.uq)}, median ${gbp(st.med)}"><i style="left:${x(st.lq)}%;width:${Math.max(1.5, x(st.uq) - x(st.lq))}%"></i><b style="left:${x(st.med)}%"></b></span>`; };
const compactRows = (keys, list) => `<div class="tblw"><table class="tbl lawt ptab"><thead><tr><th scope="col">Work</th><th scope="col">Firms</th><th scope="col">Median</th><th scope="col">Middle half</th></tr></thead><tbody>${keys.map(k => [k, pstat(list, k)]).filter(([, s]) => s.n >= MINR).map(([k, s]) => `<tr><td>${esc(PK[k][0].replace(/, per hour$/, ''))}</td><td>${gb(s.n)}</td><td><b>${gbp(s.med)}</b></td><td>${gbp(s.lq)}\u2013${gbp(s.uq)}</td></tr>`).join('')}</tbody></table></div>`;
const priceRows = (keys, list, L) => `<div class="tblw"><table class="tbl lawt ptab"><thead><tr><th scope="col">Work</th><th scope="col">Firms</th><th scope="col">Lower quarter</th><th scope="col">Median</th><th scope="col">Upper quarter</th><th scope="col" class="c-rng">Spread</th></tr></thead><tbody>${keys.map(k => [k, pstat(list, k)]).filter(([, s]) => s.n >= MINR).map(([k, s]) => `<tr><td>${L && PSEC_ON.some(x => x.s === PK[k][1]) ? `<a href="${L(pricePath(PK[k][1]))}">${esc(PK[k][0])}</a>` : esc(PK[k][0])}</td><td>${gb(s.n)}</td><td>${gbp(s.lq)}</td><td><b>${gbp(s.med)}</b></td><td>${gbp(s.uq)}</td><td class="c-rng">${rangeBar(s, s.p95 * 1.15 || 1)}</td></tr>`).join('')}</tbody></table></div>`;


// ---------- cost calculator (only for sites whose config has one; ⟪name⟫'s scaffold hire calculator) ----------
// A rough guide, not a quote: scaffold area (length of each elevation x height from storeys). Price = a set-up charge
// plus a rate per square metre, covering erecting, dismantling and an included hire period; then a weekly rate
// (a base plus a rate per square metre). Fitted to job prices in published 2026 UK cost guides (Checkatrade,
// MyBuilder, less.co.uk, BestBuilders, Trade2Base): a 2-storey front about £600 to £1,100, a full 2-storey wrap about
// £1,500 to £2,500, extra weeks about £150 to £300 for one side and £350 to £900 for a wrap. Chimney scaffolds and
// conservatory bridges are fixed ranges.
const CALC_CFG = CFG.calc;
const calcEst = (area, i) => CALC_CFG.setup[i] + area * CALC_CFG.rate[i], calcWk = (area, i) => CALC_CFG.extBase[i] + area * CALC_CFG.ext[i];
const CALC_EX = !CALC_CFG ? [] : (() => { const c = CALC_CFG, side = 8 * (2 * c.storey + c.top), r = a => '\u00A3' + gb(Math.round(a / 50) * 50);
  return [['Front of a 2-storey house', `${r(calcEst(side, 0))}\u2013${r(calcEst(side, 1))}`], ['Full wrap, 2-storey house', `${r(calcEst(4 * side, 0))}\u2013${r(calcEst(4 * side, 1))}`], ['Chimney only', `${r(c.fixed.chimney[0])}\u2013${r(c.fixed.chimney[1])}`], ['Each extra week, front only', `${r(calcWk(side, 0))}\u2013${r(calcWk(side, 1))}`]]; })();
function calculatorPage() {
  const depth = 1, L = linker(depth), p = 'calculator/';
  // a few ⟪pros⟫ in each region to ask for quotes: active, best documented, with a website
  const near = Object.fromEntries(REG_ON.map(r => [REGIONS.indexOf(r), RANKED.filter(f => f.region === r && f.stKey === 'ok' && f.web).slice(0, 8).map(f => [f.nm, firmHref(f, L) || '', f.town || '', f.web.host, (f.web.acc || []).map(a => (ACCN[a] || a).replace(/ member$| cards$/, '')).slice(0, 3).join(', ')])]));
  const cfg = {...CALC_CFG, regions:REGIONS, near, dir:L('directory/')};
  const form = `<div class="xf xfs cfm" id="cf">
<label class="xl">What needs scaffolding?<select id="cj">${CALC_CFG.jobs.map(([k, l]) => `<option value="${k}"${k === 'front' ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
<label class="xl" data-sz>Storeys<select id="cs">${[1, 2, 3, 4].map(n => `<option value="${n}"${n === 2 ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
<label class="xl" data-sz>Width of the house (m)<input id="cw" type="number" inputmode="decimal" min="2" max="60" step="0.5" value="8"></label>
<label class="xl" data-sz>Depth of the house (m)<input id="cd" type="number" inputmode="decimal" min="2" max="60" step="0.5" value="8"></label>
<label class="xl">How many weeks?<input id="cwk" type="number" inputmode="numeric" min="1" max="52" step="1" value="6"></label>
<label class="xl">Region<select id="crg"><option value="">All of the UK</option>${REG_ON.map(r => `<option value="${REGIONS.indexOf(r)}">${esc(r)}</option>`).join('')}</select></label>
<label class="xo"><input type="checkbox" id="clic"><span>On a pavement or road (council licence)</span></label>
<div class="xfoot"><button type="button" class="xapply" id="capply">Show estimate</button></div></div>`;
  const side = ['Calculator', acc('calc', 'Your job', form)];
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Costs', h1:'⟪calcMenu⟫', lede:`A rough guide to what scaffolding costs in the UK: pick the job, the size of the house and how long you need it. Prices cover putting the scaffold up, taking it down and the hire, before VAT. Always get written quotes.`, stats:[[CALC_EX[0][1], 'Front of a 2-storey house', `Including ${CALC_CFG.inclWeeks} weeks\u2019 hire`], [CALC_EX[1][1], 'Full wrap, 2 storeys'], [CALC_EX[2][1], 'Chimney only'], [gb(LIVE.length), '⟪Firms⟫ listed']]})}
<div class="wrap ins-w">
<div class="csum" id="csum"><span id="cline">Front or rear elevation \u00B7 2 storeys \u00B7 6 weeks \u00B7 All of the UK</span><button type="button" class="gbtn cchg" data-open="side" aria-controls="side">Change</button></div>
<dl class="kpis" id="ckp"></dl>
<section class="card" id="cbreak"><header><h2 id="cbt">How the estimate is made</h2></header><div id="cbd"></div></section>
<section class="card" id="cfirms"><header><h2 id="cft">⟪Pros⟫ to ask for a quote</h2><span class="mute" id="cfn"></span></header><div class="tblw"><table class="tbl lawt ctbl"><thead><tr><th scope="col">Firm</th><th scope="col">Town</th><th scope="col">Website</th><th scope="col">Names on its site</th></tr></thead><tbody id="crows"><tr><td colspan="4">Loading\u2026</td></tr></tbody></table></div><p class="note">Active firms in the region with a website we\u2019ve confirmed, biggest first. No firm pays to be listed. <a href="${L('directory/')}">All ⟪firms⟫</a></p></section>
<p class="mute">A rough guide built from published UK cost guides (2026), not a quote. Most quotes cover putting the scaffold up, taking it down and a hire period of four to eight weeks, then charge a weekly rate. Access, ground conditions, height, loading bays, sheeting, alarms and temporary roofs all change the price. A scaffold on a pavement or road needs a council licence; fees vary by council. ${NAME} isn\u2019t paid by any firm listed.</p>
${PROMO ? `<a class="ccta" href="${OPTIX}/?utm_source=⟪slug⟫&amp;utm_medium=referral&amp;utm_campaign=calculator"><span><b>Are you ⟪a_pro⟫?</b>Price real jobs from a 3D design and material list with ⟪optix⟫</span><span aria-hidden="true">\u2192</span></a>` : ''}
</div></main>`;
  return page({dash:true, side, p, depth, title:'Scaffolding cost calculator: UK scaffolding prices by job, size and hire length', desc:`How much scaffolding costs in the UK: a rough guide for a house front, full wrap, gable or chimney, by storeys, size, hire weeks and region, plus ⟪pros⟫ to ask for quotes.`, active:'calc', body, crumbs:[['Cost calculator']],
    scripts:`<script>window.FC=${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script><script src="${L('assets/calc.js')}"></script>`});
}

// ---------- regions ----------
const REGF = Object.fromEntries(REGIONS.map(r => [r, LIVE.filter(f => f.region === r)]));
const REG_ON = REGIONS.filter(r => REGF[r].length);
function regionsHub() {
  const depth = 1, L = linker(depth), T = LIVE.length, cut = new Date(NOW.getTime() - 365 * 864e5).toISOString().slice(0, 10);
  const rows = REG_ON.map(r => { const l = REGF[r]; return {r, n:l.length, llp:pctOf(l.filter(isLLP).length, l.length), nw:l.filter(f => f.inc && f.inc >= cut).length, age:median(l.map(f => f.yrs)), web:pctOf(l.filter(f => f.web).length, l.length), corp:pctOf(l.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, l.length), acc:pctOf(l.filter(f => f.web && (f.web.acc || []).length).length, l.filter(f => f.web).length)}; });
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Regions', h1:'The UK ⟪sector⟫ market, region by region', lede:`${gb(T)} ⟪firms⟫ across the nine English regions, Wales, Scotland and Northern Ireland, by the registered office of each firm. Open a region for its biggest firms, towns, services and recent changes.`, stats:[[String(REG_ON.length), 'Regions'], [gb(T), '⟪Firms⟫'], [pctOf(REGF.London.length, T) + '%', 'In London'], [gb(TOWN_LIST.filter(([, l]) => l.length >= TOWN_MIN).length), 'Towns']]})}
<div class="wrap ins-w"><div class="insg">
${ins('size', 'Size', '⟪Firms⟫ by region', `London has ${gb(REGF.London.length)} ⟪firms⟫, ${pctOf(REGF.London.length, T)}% of the UK total. ${esc(rows.filter(x => x.r !== 'London').sort((a, z) => z.n - a.n)[0].r)} is next with ${gb(rows.filter(x => x.r !== 'London').sort((a, z) => z.n - a.n)[0].n)}.`, barRows(rows.slice().sort((a, z) => z.n - a.n).map(x => [x.r, x.n, L(regPath(x.r))])), 'By the region of each firm’s registered office: English regions by postcode area.')}
${ins('growth', 'Formation', 'Where new firms are being set up', `New ⟪firms⟫ incorporated in the last 12 months, as a share of each region’s firms.`, barRows(rows.map(x => [x.r, pctOf(x.nw, x.n), L(regPath(x.r)), `${pctOf(x.nw, x.n)}%`]).sort((a, z) => z[1] - a[1]), {max:Math.max(...rows.map(x => pctOf(x.nw, x.n))) || 1}), 'Firms still on the register, incorporated in the last 12 months.')}
</div>
<section class="card"><header><h2 style="font-size:16px">Every region compared</h2></header><div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Region</th><th scope="col">Firms</th><th scope="col">New, 12 months</th><th scope="col">Median age</th><th scope="col">Company-owned</th><th scope="col">Website found</th><th scope="col">Name an accreditation</th></tr></thead><tbody>${rows.map(x => `<tr><td><a href="${L(regPath(x.r))}">${esc(x.r)}</a></td><td>${gb(x.n)}</td><td>${gb(x.nw)}</td><td>${x.age != null ? x.age + ' yrs' : '—'}</td><td>${x.corp}%</td><td>${x.web}%</td><td>${x.acc}%</td></tr>`).join('')}</tbody></table></div><p class="note">“Name an accreditation” is the share of firms with a confirmed website that name ⟪accRegions⟫ on it. <a href="${L('⟪townslug⟫/')}">All towns</a></p></section>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  return page({dash:true, side:SIDE_REG(L, 'regions/'), p:'regions/', depth, title:`UK ⟪firms⟫ by region: market data for ${REG_ON.length} regions`, desc:`⟪Firms⟫, new firms, ownership, websites and accreditations for each English region, Wales, Scotland and Northern Ireland, from Companies House and firms’ own websites.`, active:'regions', body, crumbs:[['Regions']], scripts:`<script src="${L('assets/home.js')}"></script>`});
}
function regionPage(r) {
  const depth = 2, L = linker(depth), l = REGF[r], T = LIVE.length, cut = new Date(NOW.getTime() - 365 * 864e5).toISOString().slice(0, 10);
  const big = RANKED.filter(f => f.region === r && f.stKey === 'ok').slice(0, 12);
  const towns = TOWN_LIST.filter(([t, x]) => x.filter(f => f.region === r).length >= Math.max(2, x.length / 2)).slice(0, 24);
  const nw = l.filter(f => f.inc && f.inc >= cut), newest = [...l].filter(f => f.inc).sort((a, z) => z.inc.localeCompare(a.inc)).slice(0, 8);
  const lp = l.filter(f => f.fee), pk = ['conv.p', 'conv.s', 'prob.g', 'wills.s', 'hr.p'].map(k => [k, pstat(lp, k), pstat(PRICED, k)]).filter(([, s]) => s.n >= MINR);
  const ww = l.filter(f => f.web), areaN = Object.keys(AREA).map(k => [k, pctOf(ww.filter(f => (f.web.areas || []).includes(k)).length, ww.length), pctOf(LIVE.filter(f => f.web && (f.web.areas || []).includes(k)).length, LIVE.filter(f => f.web).length)]).filter(x => x[1] > 0).sort((a, z) => z[1] - a[1]).slice(0, 8);
  const corp = l.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length;
  const mv = moves(500).filter(m => m[1].region === r).slice(0, 8);
  const li = (f, v) => `<li>${fname(f, L)}<span class="rv">${v}</span></li>`;
  const body = `<main class="hp bpg">${phero({dash:1, kicker:`Region · ${r === 'Wales' || r === 'Scotland' || r === 'Northern Ireland' ? 'Nation' : 'England'}`, h1:`${esc(r)} ⟪sector⟫ market`, lede:`${gb(l.length)} ⟪firms⟫ have their registered office in ${esc(r)}, ${pctOf(l.length, T)}% of the UK total. ${gb(nw.length)} were set up in the last 12 months.`, tiles:l, stats:[[gb(l.length), '⟪Firms⟫'], [gb(nw.length), 'New in 12 months'], [pctOf(l.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, l.length) + '%', 'Company-owned'], [pctOf(ww.length, l.length) + '%', 'Website found']]})}
<div class="wrap ins-w"><div class="insg">
${ins('biggest', 'Size', `Biggest ⟪firms⟫ in ${esc(r)}`, '', `<ol class="rk">${big.map((f, i) => `<li><span class="rn">${i + 1}</span>${fname(f, L)}<span class="rv">${f.emp != null ? gb(f.emp) + ' staff' : r === 'London' || !f.town ? (f.inc ? 'since ' + f.inc.slice(0, 4) : '') : esc(f.town)}</span></li>`).join('')}</ol><a class="more" href="${L('directory/?rg=' + REGIONS.indexOf(r))}">All ${gb(l.length)} in the directory →</a>`, 'By the type of accounts each firm files, then checks passed. Staff numbers from filed accounts.')}
${!CFG.calc ? '' : ins('costs', 'Costs', `What scaffolding costs in ${esc(r)}`, 'A rough guide for a house front, a full wrap or a chimney, at your size and hire length.', `<a class="more" href="${L('calculator/?rg=' + REGIONS.indexOf(r))}">Open the cost calculator →</a>`, '')}
${false && pk.length ? ins('prices', 'Pricing', `What firms in ${esc(r)} charge`, `Medians from ${gb(lp.length)} firms in ${esc(r)} that publish prices, against the UK median.`, `<div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Work</th><th scope="col">${esc(r)}</th><th scope="col">UK</th><th scope="col">Difference</th></tr></thead><tbody>${pk.map(([k, s, u]) => `<tr><td><a href="${L(pricePath(PK[k][1]))}">${esc(PK[k][0].replace(/, per hour$/, ' (hourly)'))}</a></td><td><b>${gbp(s.med)}</b><small>${gb(s.n)} firms</small></td><td>${gbp(u.med)}</td><td>${u.med ? (s.med >= u.med ? '+' : '−') + Math.abs(Math.round((s.med - u.med) / u.med * 100)) + '%' : ''}</td></tr>`).join('')}</tbody></table></div>`, 'Before VAT, from firms’ own websites.') : ''}
${towns.length ? ins('towns', 'Towns', `Towns in ${esc(r)}`, '', `<ul class="bars ib">${towns.slice(0, 12).map(([t, x]) => `<li>${TOWN_PAGED.has(t) ? `<a href="${L(townPath(t))}">${esc(t)}</a>` : `<a href="${L('directory/?q=' + encodeURIComponent(t))}">${esc(t)}</a>`}<span class="bar"><i style="width:${(x.length / towns[0][1].length * 100).toFixed(1)}%"></i></span><b>${gb(x.length)}</b></li>`).join('')}</ul>${towns.length > 12 ? `<div class="chips">${towns.slice(12).map(([t, x]) => `<a class="chip" href="${TOWN_PAGED.has(t) ? L(townPath(t)) : L('directory/?q=' + encodeURIComponent(t))}">${esc(t)} <span class="mute">${gb(x.length)}</span></a>`).join('')}</div>` : ''}`, '⟪Firms⟫ by post town of the registered office.') : ''}
${areaN.length ? ins('areas', 'Services', `What firms in ${esc(r)} do`, `Share of firm websites naming each service, in ${esc(r)} and across the UK.`, `<div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Service</th><th scope="col">${esc(r)}</th><th scope="col">UK</th></tr></thead><tbody>${areaN.map(([k, p, u]) => `<tr><td><a href="${L('directory/?pa=' + k + '&rg=' + REGIONS.indexOf(r))}">${esc(AREA[k])}</a></td><td><b>${p}%</b></td><td>${u}%</td></tr>`).join('')}</tbody></table></div>`, `From ${gb(ww.length)} confirmed firm websites in ${esc(r)}.`) : ''}
${ins('owners', 'Ownership', 'Who owns firms here', `${pctOf(corp, l.length)}% of firms in ${esc(r)} are owned at least in part by another company (UK: ${pctOf(LIVE.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, T)}%).`, shareBar([['Only people', l.filter(f => f.own.length && f.own.every(o => o.kind === 'individual')).length], ['Another company', corp], ['Statement or none', l.filter(f => !f.own.length).length]], l.length), 'From the register of people with significant control.')}
${ins('newest', 'Formation', `Newest firms in ${esc(r)}`, '', `<ol class="rk">${newest.map(f => li(f, esc(shortD(f.inc)))).join('')}</ol>`, '')}
${mv.length ? ins('moves', 'Live', `Market moves in ${esc(r)}`, '', `<ol class="rk mvh">${mv.map(([d, f, t]) => `<li><span class="mvt">${fname(f, L)}<small>${esc(t)}</small></span><span class="rv">${esc(shortD(d).replace(/ \d{4}$/, ''))}</span></li>`).join('')}</ol>`, '') : ''}
</div>
<section class="card"><header><h2 style="font-size:16px">Other regions</h2></header><div class="chips" style="padding-top:0">${REG_ON.filter(x => x !== r).map(x => `<a class="chip" href="${L(regPath(x))}">${esc(x)} <span class="mute">${gb(REGF[x].length)}</span></a>`).join('')}</div></section>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  return page({dash:true, side:SIDE_REG(L, regPath(r)), p:regPath(r), depth, title:`${r} ⟪firms⟫: ${gb(l.length)} ⟪pros⟫, new firms and owners`, desc:`${gb(l.length)} ⟪firms⟫ in ${r}: the biggest firms, towns, new firms, ownership and services, from Companies House and firms’ own websites.`.slice(0, 158), active:'regions', body, crumbs:[['Regions', 'regions/'], [r]], scripts:`<script src="${L('assets/home.js')}"></script>`});
}

// ---------- rankings ----------
function rankingsPage() {
  const depth = 1, L = linker(depth);
  const latest = (f, k) => { const r = [...f.fin].reverse().find(x => x[k] != null); return r ? [r[k], r.d] : null; };
  const byEmp = LIVE.filter(f => f.emp != null).sort((a, z) => z.emp - a.emp);
  const byNet = LIVE.map(f => [f, latest(f, 'net')]).filter(x => x[1]).sort((a, z) => z[1][0] - a[1][0]);
  const growth = LIVE.map(f => { const e = f.fin.filter(x => x.emp != null); return e.length >= 2 ? [f, e[e.length - 2].emp, e[e.length - 1].emp] : null; }).filter(x => x && x[1] >= 5 && x[2] > x[1]).sort((a, z) => (z[2] - z[1]) / z[1] - (a[2] - a[1]) / a[1] || z[2] - a[2]);
  const owners = {}; for (const f of LIVE) for (const o of f.own) if (o.kind === 'corporate-entity') { const key = o.reg ? 'r' + o.reg.replace(/^0+/, '') : 'n' + o.name.toUpperCase().replace(/[^A-Z0-9]/g, ''); (owners[key] ||= {name:ownerName(o), reg:o.reg, firms:new Set()}).firms.add(f); }
  const groups = Object.values(owners).filter(g => g.firms.size >= 2).sort((a, z) => z.firms.size - a.firms.size || a.name.localeCompare(z.name)).slice(0, 15);
  const offices = LIVE.filter(f => f.web && (f.web.pcs || []).length >= 2).sort((a, z) => z.web.pcs.length - a.web.pcs.length || rank(z) - rank(a));
  const oldest = LIVE.filter(f => f.inc && LAWNAME.test(f.name) && f.sc >= 4).sort((a, z) => a.inc.localeCompare(z.inc));
  const leaders = REG_ON.map(r => [r, LIVE.filter(f => f.region === r && f.emp != null).sort((a, z) => z.emp - a.emp)[0] || RANKED.find(f => f.region === r)]).filter(x => x[1]);
  const areasMost = LIVE.filter(f => f.web && (f.web.areas || []).length).sort((a, z) => z.web.areas.length - a.web.areas.length || rank(z) - rank(a));
  // the UK top n, plus the top 10 in each region, in rank order; the regional ones start hidden
  const keep = (arr, nUK, fOf = x => x) => { const per = {}; return arr.map((x, i) => [x, i < nUK]).filter(([x, uk]) => { const r = fOf(x).region; const inR = r && (per[r] = (per[r] || 0) + 1) <= 10; return uk || inR; }); };
  const row = (f, i, v, uk = true) => `<li data-rg="${esc(f.region || '')}"${uk ? ' data-uk' : ' hidden'}><span class="rn">${i + 1}</span><span class="mvt">${fname(f, L)}<small>${esc(f.town || f.nation)}</small></span><span class="rv">${v}</span></li>`;
  const cards = [
    byEmp.length >= 5 ? ins('employees', 'Recent accounts', 'Most employees in recently filed accounts', `Average employees in accounts filed since ${NAME} began reading them: ${gb(LIVE.filter(f => f.emp != null).length)} firms so far. Firms file once a year, so the biggest firms join this list as they file.`, `<ol class="rk" data-n="20">${keep(byEmp, 20).map(([f, uk], i) => row(f, i, gb(f.emp), uk)).join('')}</ol>`, 'From accounts filed at Companies House. Firms that file shortened accounts may not report employees.') : '',
    byNet.length >= 5 ? ins('net-assets', 'Recent accounts', 'Largest net assets in recently filed accounts', '', `<ol class="rk" data-n="20">${keep(byNet, 20, x => x[0]).map(([[f, [v]], uk], i) => row(f, i, money(v), uk)).join('')}</ol>`, 'Net assets at the latest year end in filed accounts.') : '',
    growth.length >= 3 ? ins('growth', 'Recent accounts', 'Fastest-growing headcount', 'Among recently filed accounts: firms with five or more staff, by growth in average employees on the year before.', `<ol class="rk" data-n="15">${keep(growth, 15, x => x[0]).map(([[f, a, b], uk], i) => row(f, i, `+${Math.round((b - a) / a * 100)}% <small>${gb(a)}→${gb(b)}</small>`, uk)).join('')}</ol>`, 'From the last two years of filed accounts.') : '',
    ins('groups', 'Consolidation', 'Biggest ⟪sector⟫ groups', 'Companies named as a controlling owner of the most ⟪firms⟫.', `<ol class="rk">${groups.map((g, i) => { const x = g.reg && (BYN[g.reg.padStart(8, '0')] || BYN[g.reg]); return `<li><span class="rn">${i + 1}</span><span class="mvt">${x && firmHref(x, L) ? `<a class="nm" href="${firmHref(x, L)}">${esc(g.name)}</a>` : `<span class="nm">${esc(g.name)}</span>`}<small>${esc([...g.firms].slice(0, 2).map(f => f.nm).join(', '))}${g.firms.size > 2 ? ` and ${g.firms.size - 2} more` : ''}</small></span><span class="rv">${gb(g.firms.size)} firms</span></li>`; }).join('')}</ol>`, 'From the register of people with significant control.'),
    offices.length >= 5 ? ins('offices', 'Footprint', 'Most offices', 'Distinct UK office postcodes each firm lists on its own website.', `<ol class="rk" data-n="15">${keep(offices, 15).map(([f, uk], i) => row(f, i, f.web.pcs.length >= 25 ? '25+' : gb(f.web.pcs.length), uk)).join('')}</ol>`, 'From firms’ own websites; we record up to 25 postcodes per firm.') : '',
    ins('oldest', 'History', 'Longest-established firms', '⟪Firms⟫ with the oldest incorporation dates on the register that pass four or more checks.', `<ol class="rk" data-n="15">${keep(oldest, 15).map(([f, uk], i) => row(f, i, esc(f.inc.slice(0, 4)), uk)).join('')}</ol>`, 'Older firms may have changed structure: the date is when the current company or LLP was registered.'),
    ins('leaders', 'Regions', 'Largest firm in each region', '', `<ol class="rk">${leaders.map(([r, f]) => `<li><span class="mvt">${fname(f, L)}<small><a href="${L(regPath(r))}">${esc(r)}</a></small></span><span class="rv">${f.emp != null ? gb(f.emp) + ' staff' : ''}</span></li>`).join('')}</ol>`, 'By employees in filed accounts, otherwise by the type of accounts filed.'),
    areasMost.length >= 5 ? ins('breadth', 'Services', 'Widest range of services', 'Firms whose websites name ⟪workKinds⟫.', `<ol class="rk" data-n="10">${keep(areasMost, 10).map(([f, uk], i) => row(f, i, gb(f.web.areas.length) + ' services', uk)).join('')}</ol>`, 'From the menus and headings of firms’ own websites.') : '',
  ].filter(Boolean);
  // the group and regional-leader lists are UK-wide: they hide when a region is picked
  for (let i = 0; i < cards.length; i++) if (/id="(groups|leaders)"/.test(cards[i])) cards[i] = cards[i].replace('<article class="ic"', '<article class="ic" data-ukonly');
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Rankings', h1:'UK ⟪firm⟫ rankings', lede:`The biggest, fastest-growing and longest-established UK ⟪firms⟫, ranked on filed figures and facts, not opinions or paid placement.`, stats:[[String(cards.length), 'Rankings'], [gb(Object.values(owners).filter(g => g.firms.size >= 2).length), 'Corporate groups'], [gb(LIVE.filter(f => f.emp != null).length), 'Accounts read so far'], [gb(LIVE.filter(f => f.web && (f.web.pcs || []).length >= 2).length), 'Multi-office firms']]})}
<div class="wrap ins-w"><div class="insg">${cards.join('')}</div>
<p class="mute" style="font-size:14px;margin:var(--s) 0">Rankings use figures from Companies House and firms’ own websites. Accounts figures cover firms whose electronically filed accounts ${NAME} has read so far, a sample that grows every night. No firm pays to be ranked. <a href="${L('about/')}">About the data</a></p></div></main>`;
  const side = ['Filters', acc('pin', 'Region', `<div class="xf xfs cfm"><label class="xl"><span class="sr">Region</span><select id="rkrg"><option value="">All of the UK</option>${REG_ON.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('')}</select></label><div class="xfoot"><button type="button" class="xapply" id="rkapply">Show rankings</button></div></div>`) + sideList(L, 'rankings/', 'Rankings', cards.map(c => { const m = c.match(/id="([a-z-]+)"[\s\S]*?<h2>([\s\S]*?)<\/h2>/); return ['#' + m[1], m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')]; }))];
  return page({dash:true, side, p:'rankings/', depth, title:'UK ⟪firm⟫ rankings: biggest, fastest-growing and oldest firms', desc:`UK ⟪firms⟫ ranked by employees, net assets, headcount growth, offices, group size and age, from filed accounts and the Companies House register.`, active:'rankings', body, crumbs:[['Rankings']], scripts:`<script src="${L('assets/rk.js')}"></script>`});
}

// ---------- who's buying ⟪firms⟫ ----------
// From the register of people with significant control: each time a company becomes a controlling owner of a scaffolding
// firm that already existed (more than 60 days after it was set up, and after the register began in mid-2016).
function ownershipPage() {
  const depth = 1, L = linker(depth), p = 'consolidation/', days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
  const okey = o => o.reg ? 'r' + o.reg.replace(/^0+/, '') : 'n' + o.name.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const ownerLink = (name, reg) => { const x = reg && (BYN[reg.padStart(8, '0')] || BYN[reg]); return x && firmHref(x, L) ? `<a href="${firmHref(x, L)}">${esc(name)}</a>` : reg ? `<a href="${chUrl(reg.padStart(8, '0'))}" rel="nofollow noopener">${esc(name)}</a>` : esc(name); };
  const ev = [];
  for (const f of LIVE) for (const o of [...f.own, ...f.exOwn]) if (o.kind === 'corporate-entity' && o.since && o.since > '2016-06-30' && o.since <= ISO && f.inc && days(f.inc, o.since) > 60) ev.push({f, o, d:o.since, key:okey(o)});
  ev.sort((a, z) => z.d.localeCompare(a.d) || a.f.nm.localeCompare(z.f.nm));
  const back = n => new Date(Date.parse(ISO) - n * 864e5).toISOString().slice(0, 10);
  const c12 = back(365), c24 = back(730);
  const n12 = new Set(ev.filter(e => e.d > c12).map(e => e.f)).size, p12 = new Set(ev.filter(e => e.d > c24 && e.d <= c12).map(e => e.f)).size;
  // groups: companies that control two or more ⟪firms⟫ now
  const owners = {};
  for (const f of LIVE) for (const o of f.own) if (o.kind === 'corporate-entity') { const g = owners[okey(o)] ||= {name:ownerName(o), reg:o.reg, firms:new Map()}; if (!g.firms.has(f)) g.firms.set(f, o.since || ''); }
  const groups = Object.values(owners).filter(g => g.firms.size >= 2).sort((a, z) => z.firms.size - a.firms.size || a.name.localeCompare(z.name));
  const corpOwned = LIVE.filter(f => f.own.some(o => o.kind === 'corporate-entity'));
  const inGroups = new Set(groups.flatMap(g => [...g.firms.keys()])).size;
  // by year
  const Y2 = +ISO.slice(0, 4), years = [];
  for (let y = 2017; y <= Y2; y++) { const l = ev.filter(e => +e.d.slice(0, 4) === y); years.push([y, new Set(l.map(e => e.f)).size, new Set(l.map(e => e.key)).size]); }
  const top = Math.max(...years.map(y => y[1]), 1), yMax = Math.ceil(top / 30) * 30;
  const chart = `<figure class="yc"><div class="ycp" role="img" aria-label="⟪Firms⟫ gaining a company owner by year: ${years.map(([y, n]) => y + ' ' + n).join(', ')}"><div class="ygr">${[yMax, yMax * 2 / 3, yMax / 3, 0].map(t => `<span>${gb(Math.round(t))}</span>`).join('')}</div><div class="ycols">${years.map(([y, n, b], i) => `<div class="ycol${i === years.length - 1 ? ' now' : ''}" tabindex="0" data-tip="<b>${gb(n)}</b> firms gained a company owner in ${y}${i === years.length - 1 ? ' (to date)' : ''}, ${gb(b)} ${b === 1 ? 'owner' : 'owners'}"><i style="height:${(n / yMax * 100).toFixed(1)}%">${i >= years.length - 2 ? `<em>${gb(n)}</em>` : ''}</i><span>’${String(y).slice(2)}</span></div>`).join('')}</div></div></figure>`;
  // most active owners over the last three years
  const since3 = `${Y2 - 2}-01-01`, act = {};
  for (const e of ev) if (e.d >= since3) { const a = act[e.key] ||= {name:ownerName(e.o), reg:e.o.reg, firms:new Set()}; a.firms.add(e.f); }
  const active = Object.values(act).filter(a => a.firms.size >= 2).sort((a, z) => z.firms.size - a.firms.size || a.name.localeCompare(z.name)).slice(0, 8);
  const regs = REG_ON.map(r => { const l = LIVE.filter(f => f.region === r); return [r, pctOf(l.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, l.length), L(regPath(r))]; }).sort((a, z) => z[1] - a[1]);
  const recent = ev.slice(0, 40);
  const ppl = LIVE.filter(f => f.own.length && f.own.every(o => o.kind === 'individual')).length, stm = LIVE.filter(f => !f.own.length && f.stmt).length;
  const mix = [['Only people', ppl], ['A company', corpOwned.length], ['Statement filed', stm], ['None on record', LIVE.length - ppl - corpOwned.length - stm]].map(([l, n]) => [`${l} \u00B7 ${pctOf(n, LIVE.length)}%`, n, null, gb(n)]);
  const cards = [
    ins('regions', 'Regions', 'Company-owned firms by region', 'Share of each region’s ⟪firms⟫ with a company among their controlling owners.', barRows(regs, {unit:'%', max:Math.max(...regs.map(r => r[1]), 1)}), 'By the region of each firm’s registered office.'),
    ins('mix', 'Owners', 'Who owns UK ⟪firms⟫', `${pctOf(corpOwned.length, LIVE.length)}% of ⟪firms⟫ have a company among their controlling owners; ${gb(inGroups)} sit in a group of two or more firms.`, barRows(mix, {max:LIVE.length}), 'From the register of people with significant control, for all firms on the register.'),
    ins('groups', 'Groups', `Every ⟪sector⟫ group: ${gb(groups.length)} companies`, `Companies named as a controlling owner of two or more ⟪firms⟫ on the register today. Together they control ${gb(inGroups)} firms.`, `<div class="tblw"><table class="tbl lawt"><thead><tr><th scope="col">Company owner</th><th scope="col">⟪Firms⟫</th><th scope="col">Where</th><th scope="col">Latest added</th></tr></thead><tbody>${groups.map(g => { const fl = [...g.firms.keys()].sort((a, z) => (g.firms.get(z) || '').localeCompare(g.firms.get(a) || '')), where = Object.entries(fl.reduce((m, f) => (m[f.region || f.nation] = (m[f.region || f.nation] || 0) + 1, m), {})).sort((a, z) => z[1] - a[1]).map(x => x[0]).filter(Boolean), last = fl.map(f => g.firms.get(f)).filter(Boolean).sort().pop();
      return `<tr><td>${ownerLink(g.name, g.reg)}</td><td><details class="gfl"><summary>${gb(g.firms.size)} firms</summary><ul>${fl.map(f => `<li>${fname(f, L)}</li>`).join('')}</ul></details></td><td>${esc(where.slice(0, 2).join(', '))}${where.length > 2 ? ` +${where.length - 2}` : ''}</td><td>${last ? esc(longD(last)) : '—'}</td></tr>`; }).join('')}</tbody></table></div>`, 'Owners are matched by company number where the register gives one, otherwise by name.'),
  ].filter(Boolean);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'Consolidation', h1:'Who’s buying UK ⟪firms⟫', lede:`Every time a company becomes a controlling owner of a UK ⟪firm⟫ on the Companies House register: who’s buying, how many firms each group owns, where and how fast. Facts from the register, updated nightly.`})}
<div class="wrap ins-w">
<div class="csum"><span id="tline">Last 12 months \u00B7 All of the UK</span><button type="button" class="gbtn cchg" data-open="side" aria-controls="side">Change</button></div>
<dl class="kpis" id="tk"></dl>
<div class="insg">
<article class="ic" id="tchart"><header><h2 id="tct">Firms gaining a company owner</h2></header><div class="viz" id="tcv"><p class="dload">Loading\u2026</p></div><p class="src" id="tcs"></p></article>
<article class="ic" id="buyers"><header><h2>Most active buyers</h2></header><p class="lead">Companies that became a controlling owner of the most ⟪firms⟫ in this date range.</p><div class="viz" id="tbuy"></div><p class="src">From the register of people with significant control.</p></article>
</div>
<section class="card" id="tlist"><header><h2 style="font-size:16px">Deals in this range</h2><span class="mute" style="font-size:13px" id="tln"></span></header><div class="tblw"><table class="tbl lawt ctbl"><thead><tr><th scope="col">Date</th><th scope="col">Firm</th><th scope="col">What happened</th><th scope="col">Where</th></tr></thead><tbody id="trows"></tbody></table></div><p class="cmore"><button type="button" id="tmore" hidden>Show more</button></p></section>
<h2 class="dsec">Ownership today</h2>
<div class="insg">${cards.join('')}</div>
<p class="mute">A company becoming a controlling owner usually means a sale, but it can also be a restructure, such as the same owners putting a firm under a new holding company. The register doesn’t say which. Firms set up by a company from day one are not counted as deals.</p>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  const side = ['Filters', trendSide(365, ['c']) + sideList(L, p, 'Consolidation', [['#tchart', 'Deals over time'], ['#buyers', 'Most active buyers'], ['#tlist', 'Deals in this range'], ...cards.map(c => { const m = c.match(/id="([a-z-]+)"[\s\S]*?<h2>([\s\S]*?)<\/h2>/); return ['#' + m[1], m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/: \d[\d,]* companies$/, '')]; })])];
  return page({dash:true, side, p, depth, title:'Who’s buying UK ⟪firms⟫: ⟪sector⟫ consolidation tracker', desc:`${gb(n12)} UK ⟪firms⟫ gained a company owner in the last 12 months. Every ⟪sector⟫ group, the most active buyers and the latest deals, from the Companies House register.`, active:'rankings', body, crumbs:[['Consolidation']],
    scripts:`<script>window.TR=${JSON.stringify({data:L('assets/trends.json'), types:{c:'Company owners'}, chart:'Firms gaining a company owner', unit:'deals', one:'deal', kpis:[['Firms gaining a company owner', ['c']], ['Different buyers', ['c'], 'buyers'], ['Buyers with 2+ deals', ['c'], 'repeat'], ['Firms owned by a company now', null, null, gb(corpOwned.length), `${pctOf(corpOwned.length, LIVE.length)}% of all firms \u00B7 ${gb(groups.length)} groups`]]}).replace(/</g, '\\u003c')}</script><script src="${L('assets/trends.js')}"></script><script src="${L('assets/home.js')}"></script>`});
}

// ---------- secured borrowing ----------
function borrowingPage() {
  const depth = 1, L = linker(depth), p = 'borrowing/';
  const withC = LIVE.filter(f => f.charges > 0), det = LIVE.filter(f => f.chg.length), all = det.flatMap(f => f.chg.map(c => ({...c, f})));
  const share = l => pctOf(l.filter(f => f.charges > 0).length, l.length);
  const byRows = groups => groups.filter(([, l]) => l.length >= 20).map(([lab, l, href]) => [lab, share(l), href, `${share(l)}%`]);
  const regs = byRows(REG_ON.map(r => [r, LIVE.filter(f => f.region === r), L(regPath(r))])).sort((a, z) => z[1] - a[1]);
  const size = byRows([['Micro-entities', LIVE.filter(f => f.accR <= 1 && f.acc.last)], ['Small companies', LIVE.filter(f => f.accR === 2 || f.accR === 3)], ['Medium companies', LIVE.filter(f => f.accR === 4)], ['Large and groups', LIVE.filter(f => f.accR >= 5)]]);
  const age = byRows([['Under 3 years', LIVE.filter(f => f.yrs != null && f.yrs < 3)], ['3 to 9 years', LIVE.filter(f => f.yrs >= 3 && f.yrs < 10)], ['10 to 19 years', LIVE.filter(f => f.yrs >= 10 && f.yrs < 20)], ['20 years or more', LIVE.filter(f => f.yrs >= 20)]]);
  const form = byRows([['Limited companies', LIVE.filter(f => !isLLP(f))], ['LLPs', LIVE.filter(f => isLLP(f))]]);
  const pmax = r => Math.max(...r.map(x => x[1]), 1);
  const cards = [
    ins('regions', 'Regions', 'Borrowing by region', 'Share of each region\u2019s ⟪firms⟫ with at least one outstanding charge.', barRows(regs, {unit:'%', max:pmax(regs)}), 'By the region of each firm\u2019s registered office.'),
    ins('size', 'Size', 'Borrowing by firm size', 'Share of firms with an outstanding charge, by the type of accounts they file.', barRows(size, {unit:'%', max:pmax(size)}), 'Accounts type is set by turnover, assets and staff.'),
    ins('age', 'Age', 'Borrowing by firm age', 'Share of firms with an outstanding charge, by years since incorporation.', barRows(age, {unit:'%', max:pmax(age)}), 'From incorporation dates on the register.'),
    ins('form', 'Form', 'Companies and LLPs', 'Share of each legal form with an outstanding charge.', barRows(form, {unit:'%', max:pmax(form)}), ''),
  ];
  if (det.length) {
    // lenders: firms with an outstanding charge held by each organisation
    const lend = {};
    for (const f of det) for (const c of f.chg) if (c.st !== 's') for (const h of c.h) if (h) { const g = lend[lenderKey(h)] ||= {names:{}, firms:new Set()}; g.names[h] = (g.names[h] || 0) + 1; g.firms.add(f); }
    const top = Object.values(lend).map(g => [Object.entries(g.names).sort((a, z) => z[1] - a[1])[0][0], g.firms.size]).sort((a, z) => z[1] - a[1] || a[0].localeCompare(z[0])).slice(0, 15);
    const open = all.filter(c => c.st !== 's'), kinds = Object.keys(CHK).map(k => [CHK[k][0], open.filter(c => c.k === k).length]).filter(x => x[1] / open.length >= 0.005).sort((a, z) => z[1] - a[1]);
    cards.unshift(
      ins('lenders', 'Lenders', 'Who lends to ⟪firms⟫', 'Organisations holding outstanding charges over the most ⟪firms⟫, by number of firms.', barRows(top.map(([n, v]) => [n, v, null, gb(v)])), 'Lenders who are private individuals aren\u2019t named or counted here. Spellings of the same lender are joined.'),
      ins('kinds', 'Kinds', 'What the charges are', `The ${gb(open.length)} outstanding charges we\u2019ve read, by kind.`, shareBar(kinds, open.length), 'From the particulars filed with each charge.'));
  }
  const hero = phero({dash:1, kicker:'Borrowing', h1:'How UK ⟪firms⟫ borrow', lede:`Secured borrowing among ${gb(LIVE.length)} UK ⟪firms⟫, from the register of charges at Companies House: who borrows, ${det.length ? 'who lends, ' : ''}by region, size and age. A charge is normal business finance, not a warning sign.`});
  const top = det.length ? `<div class="csum"><span id="tline">Last 12 months \u00B7 All of the UK</span><button type="button" class="gbtn cchg" data-open="side" aria-controls="side">Change</button></div>
<dl class="kpis" id="tk"></dl>
<div class="insg">
<article class="ic" id="tchart"><header><h2 id="tct">New charges</h2></header><div class="viz" id="tcv"><p class="dload">Loading\u2026</p></div><p class="src" id="tcs"></p></article>
<article class="ic" id="buyers"><header><h2>Most active lenders</h2></header><p class="lead">Organisations taking new charges over the most ⟪firms⟫ in this date range.</p><div class="viz" id="tbuy"></div><p class="src">Private individuals aren\u2019t named.</p></article>
</div>
<section class="card" id="tlist"><header><h2 style="font-size:16px">Charges in this range</h2><span class="mute" style="font-size:13px" id="tln"></span></header><div class="tblw"><table class="tbl lawt ctbl"><thead><tr><th scope="col">Date</th><th scope="col">Firm</th><th scope="col">What happened</th><th scope="col">Where</th></tr></thead><tbody id="trows"></tbody></table></div><p class="cmore"><button type="button" id="tmore" hidden>Show more</button></p></section>
<h2 class="dsec">Borrowing today</h2>` : `<dl class="kpis"><div class="kpi"><dt>Firms with an outstanding charge</dt><dd>${gb(withC.length)}</dd><span class="ks">${pctOf(withC.length, LIVE.length)}% of all firms</span></div><div class="kpi"><dt>Outstanding charges</dt><dd>${gb(withC.reduce((s, f) => s + f.charges, 0))}</dd></div><div class="kpi"><dt>Firms with 2 or more</dt><dd>${gb(withC.filter(f => f.charges >= 2).length)}</dd></div><div class="kpi"><dt>Highest region</dt><dd>${regs[0][1]}%</dd><span class="ks">${esc(regs[0][0])}</span></div></dl>`;
  const body = `<main class="hp bpg">${hero}
<div class="wrap ins-w">
${top}
<div class="insg">${cards.join('')}</div>
<p class="mute">A charge is security a firm gives a lender: a bank for a loan or overdraft, ⟪borrowEg⟫. Most businesses that borrow have one, so a charge doesn\u2019t by itself say anything about a firm\u2019s health. When the debt is repaid the charge is marked satisfied. Each firm\u2019s charges are on its page.</p>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  const nav = [...(det.length ? [['#tchart', 'New charges over time'], ['#buyers', 'Most active lenders'], ['#tlist', 'Charges in this range']] : []), ...cards.map(c => { const m = c.match(/id="([a-z-]+)"[\s\S]*?<h2>([\s\S]*?)<\/h2>/); return ['#' + m[1], m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')]; })];
  const side = ['Filters', (det.length ? trendSide(365, ['g', 'q']) : '') + sideList(L, p, 'Borrowing', nav)];
  const desc = `${gb(withC.length)} UK ⟪firms⟫ (${pctOf(withC.length, LIVE.length)}%) have secured borrowing registered at Companies House. ${det.length ? 'Who lends to ⟪firms⟫, ' : 'Borrowing '}by region, size and age.`;
  return page({dash:true, side, p, depth, title:'How UK ⟪firms⟫ borrow: secured charges and lenders', desc, active:'rankings', body, crumbs:[['Borrowing']],
    scripts: det.length ? `<script>window.TR=${JSON.stringify({data:L('assets/trends.json'), types:{g:'New charges', q:'Charges satisfied'}, chart:'Charges', unit:'charges', one:'charge', who:'g', whoUnit:['firm', 'firms'], none:'No new charges in this range.', kpis:[['New charges', ['g']], ['Charges satisfied', ['q']], ['Different lenders', ['g'], 'buyers'], ['Firms with an outstanding charge', null, null, gb(withC.length), `${pctOf(withC.length, LIVE.length)}% of all firms`]]}).replace(/</g, '\\u003c')}</script><script src="${L('assets/trends.js')}"></script><script src="${L('assets/home.js')}"></script>` : `<script src="${L('assets/home.js')}"></script>`});
}

// ---------- public tenders: open now, and recently awarded ----------
const T_SRC = {cf:'Contracts Finder', ft:'Find a Tender'};
const tDays = d => Math.ceil((Date.parse(d.length > 10 ? d + ':00Z' : d + 'T23:59:00Z') - NOW.getTime()) / 864e5);
const tCloses = t => { const n = tDays(t.closes); return `Closes ${shortD(t.closes.slice(0, 10))}${n <= 0 ? ' (today)' : n === 1 ? ' (tomorrow)' : n <= 14 ? ` (${n} days)` : ''}`; };
const T_NOTE = `From the UK government\u2019s two official notice services, read every morning: Contracts Finder (contracts in England worth more than about \u00A312,000) and Find a Tender (higher-value contracts across the UK). Picked by the industry codes (CPV) on each notice. Lower-value contracts in Scotland, Wales and Northern Ireland are on Public Contracts Scotland, Sell2Wales and eTendersNI. Contains public sector information licensed under the Open Government Licence v3.0.`;
// a tender as a card: when it closes, what it is, who's buying, then the same three facts in the same place on every card
const tDue = t => { const n = tDays(t.closes); return n <= 0 ? 'Closes today' : n === 1 ? 'Closes tomorrow' : n <= 60 ? `Closes in ${n} days` : `Closes ${shortD(t.closes.slice(0, 10))}`; };
const tItem = (t, L) => { const m = t.more || {}, d = t.desc && t.desc.trim().toLowerCase() !== (t.title || '').trim().toLowerCase() ? t.desc : '';
  const tags = [m.sme ? 'Suits small firms' : '', m.vcse ? 'Suits charities' : '', (m.lots || []).length > 1 ? `${m.lots.length} lots` : ''].filter(Boolean);
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  return `<li class="tc" data-r="${esc(t.region || 'Other')}"><div class="tc-h"><span class="tc-badge">Open</span><span class="tc-due${tDays(t.closes) <= 7 ? ' soon' : ''}">${tDue(t)}</span></div>
<a class="tnd-t" href="${L(tPath(t))}">${esc(t.title || 'Untitled notice')}</a>
<dl class="tc-m">${row('Buyer', esc(t.buyer || 'Public buyer'))}${row('Value', t.value ? `<b>${money(t.value)}</b>` : '<span class="mute">Not given</span>')}${row('Closes', esc(tWhen(t.closes)))}${row('Region', esc(t.region || 'UK-wide'))}${row('Listed on', `${T_SRC[t.src]} <span class="mute">\u00B7 ${esc(shortD(t.pub))}</span>`)}</dl>${tags.length ? `<p class="tc-tags">${tags.map(x => `<span>${x}</span>`).join('')}</p>` : ''}${d ? `<p class="tnd-d">${esc(d.length > 220 ? d.slice(0, 217).replace(/\s+\S*$/, '') + '\u2026' : d)}</p>` : ''}</li>`; };
function tendersPage() {
  const depth = 1, L = linker(depth), p = 'tenders/';
  const week = T_OPEN.filter(t => tDays(t.closes) <= 7).length, fresh = T_OPEN.filter(t => t.pub >= new Date(NOW.getTime() - 7 * 864e5).toISOString().slice(0, 10)).length;
  const val = T_OPEN.reduce((a, t) => a + (t.value || 0), 0);
  const regs = REGIONS.map(r => [r, T_OPEN.filter(t => t.region === r).length]).filter(x => x[1]);
  const other = T_OPEN.filter(t => !t.region).length;
  const regNav = acc('pin', 'Region', `<nav class="slist" id="tndr" aria-label="Region"><a href="?" data-f="" aria-current="true">All regions<em>${gb(T_OPEN.length)}</em></a>${regs.map(([r, n]) => `<a href="?r=${encodeURIComponent(r)}" data-f="${esc(r)}">${esc(r)}<em>${gb(n)}</em></a>`).join('')}${other ? `<a href="?r=Other" data-f="Other">UK-wide or not given<em>${gb(other)}</em></a>` : ''}</nav>`);
  const hero = phero({dash:1, kicker:'Tenders', h1:'Open UK ⟪sector⟫ tenders', lede:`Public sector contracts for ⟪firms⟫ that are open to bids now, soonest closing first, with a link to apply on the government\u2019s own site. Updated every morning.`,
    stats:[[gb(T_OPEN.length), 'Open now'], [gb(week), 'Closing in 7 days'], [gb(fresh), 'Published in the last 7 days'], ...(val ? [[money(val), 'Combined value, where given']] : [])]});
  const grp = [['Closing in the next 7 days', t => tDays(t.closes) <= 7], ['Closing in 8 to 30 days', t => tDays(t.closes) > 7 && tDays(t.closes) <= 30], ['Closing later', t => tDays(t.closes) > 30]].map(([h, fn]) => [h, T_OPEN.filter(fn)]).filter(g => g[1].length);
  const list = T_OPEN.length ? `${grp.map(([h, ts]) => `<h3 class="tnd-gh">${h} <b>${gb(ts.length)}</b></h3><ol class="tnd">${ts.map(t => tItem(t, L)).join('')}</ol>`).join('')}<p class="tnd-none mute" id="tndn" hidden>No open tenders in this region right now.</p>`
    : `<p class="tnd-empty">No ⟪sector⟫ tenders are open right now. New ones are added every morning; meanwhile, see <a href="${L('tenders/awarded/')}">who won what in the last 90 days</a>.</p>`;
  const body = `<main class="hp bpg">${hero}
<div class="wrap ins-w">
<section class="card tnd-card" id="open"><header><h2 style="font-size:16px">Open to bids<span id="tndrn"></span></h2><span class="mute" style="font-size:13px" id="tndc">${plural(T_OPEN.length, 'tender')}</span></header>${list}<p class="note">${T_NOTE}</p></section>
<section class="card" id="next"><header><h2 style="font-size:16px">Recently awarded</h2></header><p>${plural(T_AWD.length, '⟪sector⟫ contract')} ${T_AWD.length === 1 ? 'was' : 'were'} awarded in the last 90 days. <a href="${L('tenders/awarded/')}">See who won them \u2192</a></p></section>
</div></main>`;
  const side = ['Filters', (T_OPEN.length ? regNav : '') + sideList(L, p, 'Tenders', [['#open', 'Open to bids'], ['tenders/awarded/', 'Recently awarded']])];
  const ld = T_OPEN.length ? [{'@context':'https://schema.org', '@type':'ItemList', name:`Open UK ⟪sector⟫ tenders`, numberOfItems:T_OPEN.length, itemListElement:T_OPEN.slice(0, 50).map((t, i) => ({'@type':'ListItem', position:i + 1, name:t.title, url:SITE + '/' + tPath(t)}))}] : [];
  return page({dash:true, side, p, depth, title:`Open UK ⟪sector⟫ tenders and public contracts`, desc:`${plural(T_OPEN.length, 'open ⟪sector⟫ tender')} from UK councils, the NHS and other public buyers, with closing dates, values and links to apply. Updated every morning.`, active:'tenders', body, ld, crumbs:[['Open tenders']],
    scripts:`<script>(()=>{const f=document.getElementById('tndr'),ls=[...document.querySelectorAll('#open ol.tnd')],n=document.getElementById('tndn'),c=document.getElementById('tndc'),h=document.getElementById('tndrn');if(!f||!ls.length)return;const set=r=>{let t=0;for(const l of ls){let k=0;for(const li of l.children){const on=!r||li.dataset.r===r;li.hidden=!on;if(on){t++;k++}}l.hidden=!k;const g=l.previousElementSibling;if(g&&g.matches('.tnd-gh')){g.hidden=!k;g.querySelector('b').textContent=k}}for(const a of f.querySelectorAll('a[data-f]')){if(a.dataset.f===r)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')}n.hidden=t>0;c.textContent=t+(t===1?' tender':' tenders');h.textContent=r?(r==='Other'?': UK-wide or not given':': '+r):''};f.addEventListener('click',e=>{const a=e.target.closest('a[data-f]');if(!a)return;e.preventDefault();set(a.dataset.f);const u=new URL(location);a.dataset.f?u.searchParams.set('r',a.dataset.f):u.searchParams.delete('r');history.replaceState(null,'',u);if(window.sdFilters)sdFilters(false);document.getElementById('open').scrollIntoView({behavior:'smooth',block:'start'})});const r=new URLSearchParams(location.search).get('r');if(r&&f.querySelector('[data-f="'+CSS.escape(r)+'"]'))set(r)})();</script>`});
}
function awardedPage() {
  const depth = 2, L = linker(depth), p = 'tenders/awarded/';
  const ours = T_AWD.filter(a => a.n && BYN[a.n]);
  const solo = T_AWD.filter(a => !a.others && a.value);
  const val = solo.reduce((t, a) => t + a.value, 0);
  const buyers = Object.entries(T_AWD.reduce((m, a) => (m[a.buyer] = (m[a.buyer] || 0) + 1, m), {})).filter(([b]) => b).sort((a, z) => z[1] - a[1]).slice(0, 10);
  const wins = {}; for (const a of T_AWD) { const k = a.n && BYN[a.n] ? 'n:' + a.n : 'w:' + a.winner.toUpperCase(); (wins[k] ||= {a, c:0}).c++; }
  const top = Object.values(wins).filter(w => w.a.winner).sort((a, z) => z.c - a.c).slice(0, 10);
  const who = a => a.n && BYN[a.n] ? fname(BYN[a.n], L) : esc(a.winner);
  const row = a => `<tr><td>${esc(shortD(a.date))}</td><td><a href="${L(aPath(a))}">${esc(a.title || 'Untitled notice')}</a></td><td>${esc(a.buyer)}</td><td>${who(a)}${a.others ? ` <span class="mute">and ${plural(a.others, 'other')}</span>` : ''}</td><td class="num">${a.value ? money(a.value) + (a.others ? ' <span class="mute">shared</span>' : '') : '<span class="mute">\u2014</span>'}</td></tr>`;
  const hero = phero({dash:1, kicker:'Tenders', h1:'Recently awarded UK ⟪sector⟫ contracts', lede:`Who won what in the last 90 days: public sector ⟪sector⟫ contracts, the buyers, the winners and the values, newest first. Winners link to their page where they\u2019re in the directory.`,
    stats:[[gb(T_AWD.length), 'Contracts awarded'], ...(val ? [[money(val), 'Value won by a single firm']] : []), [gb(new Set(T_AWD.map(a => a.buyer)).size), 'Public buyers'], [gb(new Set(ours.map(a => a.n)).size), 'Winners in the directory']]});
  const cards = [buyers.length ? ins('buyers', 'Buyers', 'Who\u2019s buying', 'Public bodies awarding the most ⟪sector⟫ contracts in the last 90 days.', barRows(buyers.map(([b, c]) => [b, c, null, gb(c)])), '') : '',
    top.length ? ins('winners', 'Winners', 'Who\u2019s winning', 'Suppliers named on the most awards in the last 90 days.', barRows(top.map(w => w.a.n && BYN[w.a.n] ? [BYN[w.a.n].nm, w.c, firmHref(BYN[w.a.n], L), gb(w.c)] : [w.a.winner, w.c, null, gb(w.c)])), 'A framework or shared lot names several suppliers; each is counted.') : ''].filter(Boolean);
  const body = `<main class="hp bpg">${hero}
<div class="wrap ins-w">
${cards.length ? `<div class="insg">${cards.join('')}</div>` : ''}
<section class="card" id="list"><header><h2 style="font-size:16px">Contracts awarded in the last 90 days</h2><span class="mute" style="font-size:13px">${plural(T_AWD.length, 'award')}</span></header>${T_AWD.length ? `<div class="tblw"><table class="tbl lawt cont awt"><thead><tr><th scope="col">Date</th><th scope="col">Contract</th><th scope="col">Buyer</th><th scope="col">Winner</th><th scope="col">Value</th></tr></thead><tbody>${T_AWD.slice(0, 600).map(row).join('')}</tbody></table></div>` : '<p>No awards in the last 90 days.</p>'}<p class="note">${T_NOTE} A value marked shared is for every supplier on that award together.</p></section>
<section class="card"><header><h2 style="font-size:16px">Open to bids now</h2></header><p>${plural(T_OPEN.length, 'open ⟪sector⟫ tender')}. <a href="${L('tenders/')}">See the open tenders \u2192</a></p></section>
</div></main>`;
  const side = ['Filters', sideList(L, p, 'Tenders', [['tenders/', 'Open to bids'], ['#list', 'Recently awarded']])];
  return page({dash:true, side, p, depth, title:`Recently awarded UK ⟪sector⟫ contracts: buyers and winners`, desc:`${plural(T_AWD.length, '⟪sector⟫ contract')} awarded by UK public bodies in the last 90 days: who bought, who won and for how much.`, active:'tenders', body, crumbs:[['Open tenders', 'tenders/'], ['Recently awarded']]});
}
// a strip for the home page: the newest open tenders
const tendersStrip = L => {
  if (!T_OPEN.length) return '';
  const pick = [...T_OPEN].sort((a, z) => z.pub.localeCompare(a.pub) || a.closes.localeCompare(z.closes)).slice(0, 4);
  return `<section class="hsec tnd-home"><div class="wrap"><div class="tnd-hh"><h2>Open ⟪sector⟫ tenders</h2><a href="${L('tenders/')}">All ${gb(T_OPEN.length)} open tenders \u2192</a></div><ol class="tnd tnd-g">${pick.map(t => tItem(t, L)).join('')}</ol></div></section>`;
};
// ---------- a page for each tender and each award ----------
const tParas = s => esc(s).split(/\n{2,}/).map(x => `<p>${x.replace(/\n/g, '<br>')}</p>`).join('');
const tWhen = d => d.length > 10 && !/T(00:00|23:59)/.test(d) ? `${longD(d.slice(0, 10))} at ${d.slice(11, 16)}` : longD(d.slice(0, 10));
const tCodes = m => (m.cpv || []).map(([c, d]) => `${esc(c)}${d ? ` <span class="mute">${esc(tSent(d))}</span>` : ''}`).join('<br>');
const tPeriod = m => m.st && m.en ? `${esc(longD(m.st))} to ${esc(longD(m.en))}` : m.st ? `From ${esc(longD(m.st))}` : m.en ? `Until ${esc(longD(m.en))}` : m.dd ? `${gb(m.dd)} days` : '';
const tValue = (v, m) => m.lo && m.hi && m.lo !== m.hi ? `${money(m.lo)} to ${money(m.hi)}` : v ? money(v) : '';
const tNo = x => { try { return decodeURIComponent(String(x.url || '').split('/').pop()) || x.id; } catch (e) { return x.id; } };
const tH1 = s => s.length > 90 ? `<span class="tnd-long">${esc(s)}</span>` : esc(s);
const tSrcLink = (x, what) => `<a class="btn tnd-go" href="${esc(x.url)}" rel="nofollow noopener" target="_blank">${what} on ${T_SRC[x.src]} \u2197</a>`;
// directory firms that have won contracts from a buyer (from the firms' own contract records), most contracts first
let BUYIX = null;
const buyerFirms = buyer => {
  if (!BUYIX) { BUYIX = new Map(); for (const f of F) if (!f.out && f.con) for (const r of f.con) { const k = bKey(r[2]); if (!k) continue; const m = BUYIX.get(k) || new Map(); BUYIX.set(k, m); const e = m.get(f) || {c:0, won:0, last:''}; m.set(f, e); e.c++; if (!r[6] && r[4] > 0) e.won += r[4]; if (r[1] > e.last) e.last = r[1]; } }
  return [...(BUYIX.get(bKey(buyer)) || new Map())].sort((a, z) => z[1].c - a[1].c || z[1].last.localeCompare(a[1].last));
};
const buyerCard = (buyer, L, skip = null) => {
  const firms = buyerFirms(buyer).slice(0, 12), awd = T_AWD.filter(a => a !== skip && bKey(a.buyer) === bKey(buyer)).slice(0, 8);
  if (!firms.length && !awd.length) return '';
  return `<section class="card" id="buyer"><header><h2 style="font-size:16px">Who has won work from ${esc(buyer)}</h2></header>${firms.length ? `<p>${plural(buyerFirms(buyer).length, '⟪firm⟫')} in the directory ${buyerFirms(buyer).length === 1 ? 'has' : 'have'} won public contracts from ${esc(buyer)} before.</p><div class="tblw"><table class="tbl lawt" data-nocols><thead><tr><th scope="col">Firm</th><th scope="col" class="num">Contracts</th><th scope="col">Latest</th><th scope="col" class="num">Won alone</th></tr></thead><tbody>${firms.map(([f, e]) => `<tr><td>${fname(f, L)}</td><td class="num">${gb(e.c)}</td><td>${e.last ? esc(shortD(e.last)) : ''}</td><td class="num">${e.won ? money(e.won) : '<span class="mute">\u2014</span>'}</td></tr>`).join('')}</tbody></table></div>` : ''}${awd.length ? `<h3 class="tnd-h3">Other ${esc(buyer)} awards in the last 90 days</h3><ul class="tnd-ol">${awd.map(a => `<li><a href="${L(aPath(a))}">${esc(a.title || 'Untitled notice')}</a> <span class="mute">${esc(shortD(a.date))}${a.value ? ' \u00B7 ' + money(a.value) : ''}</span></li>`).join('')}</ul>` : ''}<p class="note">From award notices on Contracts Finder and Find a Tender, matched to firms by company number or exact name and postcode.</p></section>`;
};
function tenderPage(t) {
  const p = tPath(t), depth = 2, L = linker(depth), m = t.more, open = t.closes.slice(0, 10) >= ISO, n = tDays(t.closes);
  const awd = T_AWD.find(a => a.more.oc && a.more.oc === t.id);
  const desc = m.d && m.d.length >= (t.desc || '').length ? tSent(m.d) : t.desc;
  const hero = dhead({kicker:'Tender', h1:tH1(t.title || 'Untitled notice'), lede:`${esc(t.buyer || 'A public buyer')} ${open ? 'is asking for bids' : 'asked for bids'}${t.region ? ` in ${esc(t.region)}` : ''}. ${open ? `Bids close ${esc(tWhen(t.closes))}.` : `Bids closed ${esc(longD(t.closes.slice(0, 10)))}.`}`,
    stats:[[tValue(t.value, m) || '<span class="mute">Not given</span>', 'Value, as published'], [esc(shortD(t.closes.slice(0, 10))), open ? 'Closes' : 'Closed'], [open ? (n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${gb(n)} days`) : 'Closed', 'Time left'], [esc(shortD(t.pub)), 'Published']]});
  const lots = (m.lots || []).length ? `<h3 class="tnd-h3">${plural(m.lots.length, 'lot')}</h3><ol class="tnd-ol">${m.lots.map(([lt, lv]) => `<li>${esc(tSent(lt) || 'Lot')}${lv ? ` <span class="mute">\u00B7 ${money(lv)}</span>` : ''}</li>`).join('')}</ol>` : '';
  const facts = kv([['Buyer', `${esc(t.buyer)}${m.town ? ` <span class="mute">\u00B7 ${esc(tCaps(m.town))}</span>` : ''}`], ['Buyer\u2019s website', m.web ? `<a href="${esc(m.web)}" rel="nofollow noopener" target="_blank">${esc(m.web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : ''], ['Region', esc(t.region || '')],
    [open ? 'Closes' : 'Closed', esc(tWhen(t.closes))], ['Questions by', m.q ? esc(tWhen(m.q)) : ''], ['Published', esc(longD(t.pub))], ['Value', tValue(t.value, m)], ['Contract period', tPeriod(m)], ['Procedure', esc(m.m || '')],
    ['Suitable for', [m.sme ? 'Small and medium-sized firms' : '', m.vcse ? 'Charities and social enterprises' : ''].filter(Boolean).join(', ')], ['Category codes', tCodes(m)], ['Notice', `${T_SRC[t.src]} <span class="mute">\u00B7 ${esc(tNo(t))}</span>`]]);
  const docs = (m.docs || []).length ? `<h3 class="tnd-h3">Documents named on the notice</h3><ul class="tnd-ol">${m.docs.map(([dt, du]) => `<li><a href="${esc(du)}" rel="nofollow noopener" target="_blank">${esc(dt || 'Document')} \u2197</a></li>`).join('')}</ul>` : '';
  const apply = open ? `<p>Bids go to ${esc(t.buyer || 'the buyer')} through the official notice, not through ${NAME}. The notice has the full specification, the documents, any questions and answers, and how to submit.</p>${m.how ? `<p class="tnd-how"><b>How to submit, from the notice:</b> ${esc(m.how)}</p>` : ''}<p>${tSrcLink(t, 'Read the notice and bid')}</p>${docs}`
    : `<p>This tender closed on ${esc(longD(t.closes.slice(0, 10)))}.${awd ? ` It was awarded to ${awd.n && BYN[awd.n] ? fname(BYN[awd.n], L) : esc(awd.winner)}${awd.others ? ` and ${plural(awd.others, 'other supplier')}` : ''} on ${esc(longD(awd.date))}: <a href="${L(aPath(awd))}">see the award</a>.` : ' The award will be listed here once it\u2019s published.'}</p><p>${tSrcLink(t, 'Read the notice')}</p>`;
  const like = T_OPEN.filter(x => x !== t).sort((a, z) => ((z.region && z.region === t.region) - (a.region && a.region === t.region)) || (bKey(z.buyer) === bKey(t.buyer)) - (bKey(a.buyer) === bKey(t.buyer)) || a.closes.localeCompare(z.closes)).slice(0, 5);
  const body = `<main class="hp bpg">${hero}
<div class="wrap ins-w">
${open ? '' : `<p class="tnd-shut">This tender has closed. <a href="${L('tenders/')}">See the ${plural(T_OPEN.length, 'tender')} open now \u2192</a></p>`}
<section class="card" id="about"><header><h2 style="font-size:16px">About this tender</h2></header><div class="tnd-body">${desc ? tParas(desc) : `<p>${esc(t.title)}.</p>`}</div>${lots}</section>
<section class="card" id="details"><header><h2 style="font-size:16px">Key details</h2></header>${facts}</section>
<section class="card" id="apply"><header><h2 style="font-size:16px">${open ? 'How to bid' : 'The outcome'}</h2></header>${apply}</section>
${buyerCard(t.buyer, L)}
${like.length ? `<section class="card tnd-card" id="more"><header><h2 style="font-size:16px">${t.region && like.every(x => x.region === t.region) ? `More open tenders in ${esc(t.region)}` : 'More open tenders'}</h2><a class="mute" style="font-size:13px" href="${L('tenders/')}">All ${gb(T_OPEN.length)} \u2192</a></header><ol class="tnd">${like.map(x => tItem(x, L)).join('')}</ol></section>` : ''}
<p class="note">${T_NOTE}</p>
</div></main>`;
  const side = ['On this page', sideList(L, p, 'Tenders', [['#about', 'About this tender'], ['#details', 'Key details'], ['#apply', open ? 'How to bid' : 'The outcome'], ...(buyerFirms(t.buyer).length || T_AWD.some(a => bKey(a.buyer) === bKey(t.buyer)) ? [['#buyer', 'Who has won work']] : []), ['tenders/', 'All open tenders'], ['tenders/awarded/', 'Recently awarded']])];
  const short = (t.title || 'Tender').length > 62 ? t.title.slice(0, 60).replace(/\s+\S*$/, '') + '\u2026' : t.title || 'Tender';
  return page({dash:true, side, p, depth, title:`${short}: ${open ? 'tender' : 'closed tender'}`, robots:open ? '' : 'noindex,follow', active:'tenders', body, crumbs:[['Open tenders', 'tenders/'], [short]],
    desc:`${t.buyer || 'A public buyer'} ${open ? 'is asking for bids' : 'asked for bids'}: ${t.title}.${t.value ? ` Value ${money(t.value)}.` : ''} ${open ? 'Closes' : 'Closed'} ${longD(t.closes.slice(0, 10))}.${t.region ? ' ' + t.region + '.' : ''}`.slice(0, 158)});
}
// an award page goes to search engines when it says more than the line in the list: a description, a winner in the directory, or the buyer's record
const awardRich = a => (a.more.d || '').length >= 160 || (a.n && BYN[a.n]) || (a.more.sup || []).some(([, n]) => n && BYN[n]) || buyerFirms(a.buyer).length > 0;
function awardPage(a) {
  const p = aPath(a), depth = 3, L = linker(depth), m = a.more;
  const sup = (m.sup && m.sup.length ? m.sup : [[a.winner, a.n]]).map(([nm, n]) => ({nm:tCaps(nm), f:n && BYN[n]}));
  const nSup = m.sup && m.sup.length ? m.sup.length : (a.others || 0) + 1, rest = nSup - sup.length; // older records name one supplier and count the rest
  const who = x => x.f ? fname(x.f, L) : esc(x.nm);
  const tnd = T_ALL.find(t => m.oc && t.id === m.oc);
  const months = m.st && m.en ? Math.max(1, Math.round((Date.parse(m.en) - Date.parse(m.st)) / (30.44 * 864e5))) : 0, reg = tRegion(m.pc, m.rg);
  const hero = dhead({kicker:'Contract awarded', h1:tH1(a.title || 'Untitled notice'), lede:`${esc(a.buyer || 'A public buyer')} awarded this contract to ${who(sup[0])}${nSup > 1 ? ` and ${plural(nSup - 1, 'other supplier')}` : ''} on ${esc(longD(a.date))}.`,
    stats:[[a.value ? money(a.value) : '<span class="mute">Not given</span>', nSup > 1 ? 'Value, shared' : 'Value'], [esc(shortD(a.date)), 'Awarded'], [gb(nSup), nSup === 1 ? 'Supplier' : 'Suppliers'], months ? [plural(months, 'month'), 'Contract length'] : reg ? [esc(reg), 'Region'] : [T_SRC[a.src], 'Published on']]});
  const winners = `<ul class="tnd-ol">${sup.map(x => `<li>${who(x)}${x.f ? ` <span class="mute">\u00B7 ${esc(x.f.town || '')}${x.f.con ? `${x.f.town ? ' \u00B7 ' : ''}${plural(x.f.con.length, 'public contract')} on record` : ''}</span>` : ''}</li>`).join('')}${rest > 0 ? `<li class="mute">and ${plural(rest, 'other supplier')}, named on the notice</li>` : ''}</ul>`;
  const facts = kv([['Buyer', esc(a.buyer)], ['Region', esc(tRegion(m.pc, m.rg) || '')], ['Awarded', esc(longD(a.date))], ['Value', a.value ? money(a.value) + (nSup > 1 ? ' <span class="mute">\u00B7 for every supplier on the award together</span>' : '') : ''], ['Contract period', tPeriod(m)], ['Procedure', esc(m.m || '')], ['Category codes', tCodes(m)], ['Notice', `${T_SRC[a.src]} <span class="mute">\u00B7 ${esc(tNo(a))}</span>`]]);
  const body = `<main class="hp bpg">${hero}
<div class="wrap ins-w">
<section class="card" id="about"><header><h2 style="font-size:16px">About this contract</h2></header><div class="tnd-body">${m.d ? tParas(tSent(m.d)) : `<p>${esc(a.title)}.</p>`}</div>${tnd ? `<p class="note nl">It was advertised as <a href="${L(tPath(tnd))}">${esc(tnd.title)}</a>.</p>` : ''}</section>
<section class="card" id="winners"><header><h2 style="font-size:16px">${nSup === 1 ? 'Who won it' : `The ${gb(nSup)} suppliers`}</h2></header>${winners}${sup.some(x => x.f) ? '' : `<p class="note nl">${nSup === 1 ? 'The winner isn\u2019t' : rest > 0 ? 'The supplier named here isn\u2019t' : 'None of the suppliers is'} in the ${NAME} directory.</p>`}</section>
<section class="card" id="details"><header><h2 style="font-size:16px">Key details</h2></header>${facts}<p>${tSrcLink(a, 'Read the award notice')}</p></section>
${buyerCard(a.buyer, L, a)}
<section class="card"><header><h2 style="font-size:16px">Open to bids now</h2></header><p>${plural(T_OPEN.length, 'open ⟪sector⟫ tender')}. <a href="${L('tenders/')}">See the open tenders \u2192</a></p></section>
<p class="note">${T_NOTE}</p>
</div></main>`;
  const side = ['On this page', sideList(L, p, 'Tenders', [['#about', 'About this contract'], ['#winners', 'Who won it'], ['#details', 'Key details'], ['tenders/awarded/', 'Recently awarded'], ['tenders/', 'Open tenders']])];
  const short = (a.title || 'Contract').length > 56 ? a.title.slice(0, 54).replace(/\s+\S*$/, '') + '\u2026' : a.title || 'Contract';
  return page({dash:true, side, p, depth, title:`${short}: contract awarded`, robots:awardRich(a) ? '' : 'noindex,follow', active:'tenders', body, crumbs:[['Open tenders', 'tenders/'], ['Recently awarded', 'tenders/awarded/'], [short]],
    desc:`${a.buyer || 'A public buyer'} awarded ${a.title} to ${sup[0].nm}${nSup > 1 ? ` and ${nSup - 1} more` : ''} on ${longD(a.date)}${a.value ? `, worth ${money(a.value)}` : ''}.`.slice(0, 158)});
}
// ---------- API & MCP ----------
function apiPage() {
  const depth = 1, L = linker(depth);
  const tools = [['search_firms', 'Find firms by name, town, region, service, accreditation or size'], ['get_firm', 'Everything on one firm: register record, owners, accounts and website facts'], ['market_moves', 'New firms, owner changes, renames and office moves since a date'], ['consolidation', '⟪Sector⟫ groups and the companies buying ⟪firms⟫'], ['market_index', 'The UK ⟪Sector⟫ Market Index for any month']];
  const qs = CFG.apiQs;
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'API & MCP', h1:'Put UK ⟪sector⟫ market data in your own tools', lede:`${NAME}’s data, ${gb(LIVE.length)} firms with owners, accounts, websites, accreditations and a nightly change log, as an API and as an MCP server for AI assistants.`, stats:[[gb(LIVE.length), 'Firms'], [gb(EVENTS.length), 'Changes logged'], [gb(LIVE.filter(f => f.web).length), 'Websites confirmed'], ['Nightly', 'Updates']]})}
<div class="wrap ins-w"><div class="insg">
${ins('mcp', 'MCP server', 'Ask your AI assistant', 'Connect the MCP server to Claude or any assistant that supports the Model Context Protocol, and ask questions in plain English.', `<ul class="apil">${qs.map(q => `<li>“${esc(q)}”</li>`).join('')}</ul>`, '')}
${ins('tools', 'Tools', 'What it can do', '', `<ul class="apil api-t">${tools.map(([t, d]) => `<li><code>${t}</code><span>${esc(d)}</span></li>`).join('')}</ul>`, 'The same queries are available as a REST API returning JSON.')}
${ins('data', 'Data', 'What’s in it', '', kv([['Firms', `${gb(LIVE.length)} UK ⟪firms⟫ from Companies House`], ['Owners', `${gb(LIVE.reduce((s, f) => s + f.own.length, 0))} people and companies with significant control`], ['Accounts', 'Employees, net assets, turnover, profit and cash where filed'], ['Websites', `${gb(LIVE.filter(f => f.web).length)} confirmed sites: socials, accreditations named, services, ⟪yards⟫ and offices`], ['Changes', 'A log of every change since tracking began, updated nightly']]), 'Register data is public sector information licensed under the Open Government Licence v3.0.')}
</div>
<section class="api" id="data-access"><div><span class="k">Early access</span><h2>Register interest</h2><p>The API and MCP server are being built now. Tell us what you’d use them for and we’ll let you know when access opens.</p></div><a class="btn" href="mailto:${EMAIL}?subject=${encodeURIComponent('Data access: API and MCP')}">Register interest</a></section>
</div></main>`;
  return page({dash:true, p:'api/', depth, title:`${NAME} API and MCP server: UK ⟪firm⟫ data for your tools`, desc:`UK ⟪firm⟫ data by API and MCP server: firms, owners, accounts, websites, accreditations and a nightly change log. Register interest for early access.`, active:'api', body, crumbs:[['API & MCP']]});
}

// ---------- UK ⟪Sector⟫ Market Index ----------
// A monthly report rebuilt from the register: new firms, ownership changes (including firms gaining a corporate
// owner) and rebrands, with an activity index against the average month of the year before (= 100).
const addM = (ym, k) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7); };
const mLabel = ym => new Date(ym + '-15T12:00:00Z').toLocaleDateString('en-GB', {month:'long', year:'numeric', timeZone:'UTC'});
const mShort = ym => new Date(ym + '-15T12:00:00Z').toLocaleDateString('en-GB', {month:'short', timeZone:'UTC'}) + ' ’' + ym.slice(2, 4);
const CURM = ISO.slice(0, 7), LASTM = addM(CURM, -1);
const IDX = {};
{ const blank = () => ({inc:[], own:new Set(), corp:new Map(), ren:new Map(), gone:new Set()}), at = m => IDX[m] ||= blank(), days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
  for (const f of F) {
    if (f.out) continue;
    if (f.inc) at(f.inc.slice(0, 7)).inc.push(f);
    for (const o of [...f.own, ...f.exOwn]) {
      if (o.since && f.inc && days(f.inc, o.since) > 60) { const b = at(o.since.slice(0, 7)); b.own.add(f); if (o.kind === 'corporate-entity' && !f.exOwn.includes(o)) b.corp.set(f, ownerName(o)); }
      if (typeof o.ceased === 'string' && f.inc && days(f.inc, o.ceased) > 60) at(o.ceased.slice(0, 7)).own.add(f);
    }
    for (const x of f.prev || []) if (x.until) at(x.until.slice(0, 7)).ren.set(f, x.name);
  } }
const act = m => { const b = IDX[m]; return b ? b.inc.length + b.own.size + b.ren.size : 0; };
const idxOf = m => { let s = 0; for (let i = 1; i <= 12; i++) s += act(addM(m, -i)); return s ? Math.round(act(m) / (s / 12) * 1000) / 10 : null; };
const avg12 = (m, fn) => { let s = 0; for (let i = 1; i <= 12; i++) s += fn(IDX[addM(m, -i)] || {inc:[], own:new Set(), corp:new Map(), ren:new Map()}); return s / 12; };
const EDITIONS = Array.from({length: MODE === 'prod' ? 12 : 6}, (_, i) => addM(CURM, -1 - i));
const idxPath = m => m === LASTM ? 'index/' : `index/${m}/`;
const versus = (v, a) => !a ? '' : v >= a ? `${Math.round((v - a) / a * 100)}% above` : `${Math.round((a - v) / a * 100)}% below`;
function indexPage(m) {
  const hub = m === LASTM, p = idxPath(m), depth = hub ? 1 : 2, L = linker(depth), b = IDX[m] || {inc:[], own:new Set(), corp:new Map(), ren:new Map()};
  const v = idxOf(m), pv1 = idxOf(addM(m, -1));
  const aInc = avg12(m, x => x.inc.length), aOwn = avg12(m, x => x.own.size), aCorp = avg12(m, x => x.corp.size), aRen = avg12(m, x => x.ren.size);
  const series = Array.from({length: 24}, (_, i) => addM(m, i - 23)).map(x => [mShort(x), idxOf(x) || 0, `<b>${idxOf(x) ?? '—'}</b> ${mLabel(x)}`]);
  const regNew = REGIONS.map(r => [r, b.inc.filter(f => f.region === r).length]).filter(x => x[1]).sort((a, z) => z[1] - a[1]);
  const corp = [...b.corp].sort((a, z) => a[0].nm.localeCompare(z[0].nm)), ren = [...b.ren].sort((a, z) => a[0].nm.localeCompare(z[0].nm));
  const ev = EVENTS.filter(e => e.d.slice(0, 7) === m), evc = t => ev.filter(e => e.t === t).length;
  const snap = SNAPS.find(s => s.month === m), snapPrev = SNAPS.find(s => s.month === addM(m, -1));
  const lede = `UK ⟪firm⟫ activity stood at <b>${v ?? '—'}</b> in ${mLabel(m)}, against 100 for the average month of the year before${pv1 != null ? ` and ${pv1} the month before` : ''}. ${gb(b.inc.length)} new ⟪firms⟫ were incorporated (${versus(b.inc.length, aInc)} the monthly average), ${gb(b.own.size)} firms changed owners, ${gb(b.corp.size)} of them gaining a corporate owner, and ${gb(b.ren.size)} firms changed their names.`;
  const table = Array.from({length: 6}, (_, i) => addM(m, -i)).map(x => { const c = IDX[x] || {inc:[], own:new Set(), corp:new Map(), ren:new Map()}; return `<tr${x === m ? ' class="on"' : ''}><td>${x === m ? `<b>${esc(mLabel(x))}</b>` : EDITIONS.includes(x) ? `<a href="${L(idxPath(x))}">${esc(mLabel(x))}</a>` : esc(mLabel(x))}</td><td>${gb(c.inc.length)}</td><td>${gb(c.own.size)}</td><td>${gb(c.corp.size)}</td><td>${gb(c.ren.size)}</td><td><b>${idxOf(x) ?? '—'}</b></td></tr>`; }).join('');
  const i = EDITIONS.indexOf(m), newer = EDITIONS[i - 1], older = EDITIONS[i + 1];
  const curB = IDX[CURM] || {inc:[], own:new Set(), corp:new Map(), ren:new Map()};
  const cards = [
    ins('activity', 'Index', 'Activity index, last 24 months', '', colChart('UK ⟪Sector⟫ Market activity index', series, {every:6}), 'New firms, ownership changes and rebrands in each month, against the average month of the 12 before (= 100).'),
    ins('components', 'Components', 'What moved', '', `<div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Month</th><th scope="col">New</th><th scope="col">Owners</th><th scope="col">Corporate</th><th scope="col">Renamed</th><th scope="col">Index</th></tr></thead><tbody>${table}</tbody></table></div>`, `New firms, firms whose owners changed, firms gaining a corporate owner and renamed firms. 12-month averages: ${gb(Math.round(aInc))} new firms, ${gb(Math.round(aOwn))} owner changes, ${gb(Math.round(aCorp))} corporate owners and ${gb(Math.round(aRen))} renames a month.`),
    regNew.length ? ins('regions', 'Regions', `Where ${mLabel(m)}’s new firms are`, `${regNew[0][0]} accounted for ${pctOf(regNew[0][1], b.inc.length)}% of new ⟪firms⟫.`, barRows(regNew.map(([r, n]) => [r, n, L(regPath(r))])), 'By the region of each new firm’s registered office.') : '',
    corp.length ? ins('consolidation', 'Consolidation', `Firms that gained a corporate owner`, `${gb(corp.length)} existing ⟪firms⟫ named a company as a new person with significant control in ${mLabel(m)}${aCorp ? `, against ${gb(Math.round(aCorp))} in an average month` : ''}.`, `<ol class="rk">${corp.slice(0, 15).map(([f, o]) => `<li><span class="mvt">${fname(f, L)}<small>${esc(o)}</small></span><span class="rv">${esc(f.region || f.nation)}</span></li>`).join('')}</ol>${corp.length > 15 ? `<p class="mute" style="font-size:13px;margin:8px 0 0">And ${gb(corp.length - 15)} more.</p>` : ''}`, 'Notified to Companies House more than 60 days after the firm was incorporated, so new firms’ founding owners aren’t counted.') : '',
    ren.length ? ins('rebrands', 'Branding', 'Renamed firms', '', `<ol class="rk">${ren.slice(0, 12).map(([f, o]) => `<li><span class="mvt">${fname(f, L)}<small>formerly ${esc(tc(o))}</small></span></li>`).join('')}</ol>${ren.length > 12 ? `<p class="mute" style="font-size:13px;margin:8px 0 0">And ${gb(ren.length - 12)} more.</p>` : ''}`, 'From previous names on the Companies House register.') : '',
    ev.length ? ins('tracked', 'Tracked', `What ${NAME} saw on firms’ websites`, '', kv([['Websites found', gb(evc('web-found'))], ['Offices and ⟪yards⟫ added on websites', gb(evc('office-seen'))], ['Offices and ⟪yards⟫ removed from websites', gb(evc('office-gone'))], ['Started naming an accreditation', gb(evc('acc-added'))], ['Registered office moves', gb(evc('moved'))]].filter(x => x[1] !== '0')), `${NAME} began tracking firms’ websites in December 2026.`) : '',
    snap && snap.prices ? ins('prices', 'Pricing', 'Published fees', '', `<div class="tblw"><table class="tbl lawt itab"><thead><tr><th scope="col">Work</th><th scope="col">Median</th><th scope="col">Firms</th>${snapPrev ? '<th scope="col">Month before</th>' : ''}</tr></thead><tbody>${Object.entries(snap.prices).filter(([k]) => PK[k]).map(([k, s]) => `<tr><td>${esc(PK[k][0])}</td><td><b>${gbp(s.med)}</b></td><td>${gb(s.n)}</td>${snapPrev ? `<td>${snapPrev.prices && snapPrev.prices[k] ? gbp(snapPrev.prices[k].med) : '—'}</td>` : ''}</tr>`).join('')}</tbody></table></div>`, 'Medians of fees published on firms’ own websites, before VAT.') : '',
  ].filter(Boolean);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:`UK ⟪Sector⟫ Market Index · ${mLabel(m)}`, h1:hub ? `UK ⟪Sector⟫ Market Index` : `UK ⟪Sector⟫ Market Index: ${esc(mLabel(m))}`, lede:(hub ? `The latest edition: ${esc(mLabel(m))}. ` : '') + lede.replace(/<\/?b>/g, '') + (addM(m, 2) > CURM ? ' This is a first estimate: owner changes and renames can be filed late, so it\u2019s revised as they arrive.' : ''), stats:[[String(v ?? '—'), 'Activity index'], [gb(b.inc.length), 'New firms'], [gb(b.own.size), 'Owner changes'], [gb(b.ren.size), 'Renamed']]})}
<div class="wrap ins-w">
${hub ? `<section class="card idxnow"><header><h2 style="font-size:16px">${esc(mLabel(CURM))} so far</h2><span class="mute" style="font-size:13px">To ${esc(shortD(ISO))}</span></header><p>${gb(curB.inc.length)} new ⟪firms⟫, ${gb(curB.own.size)} owner changes (${gb(curB.corp.size)} corporate) and ${gb(curB.ren.size)} renames. The ${esc(mLabel(CURM))} edition is published when the month closes.</p></section>` : ''}
<div class="insg">${cards.join('')}</div>
<section class="card" id="method"><header><h2 style="font-size:16px">How the index works</h2></header><div class="about" style="padding:0"><p><b>Activity</b> adds up three things for each month: ⟪firms⟫ incorporated, firms whose people with significant control changed (a new owner notified, or an owner ceasing, more than 60 days after the firm was set up), and firms that changed their name. The <b>index</b> divides a month’s activity by the average month of the 12 before it, so 100 is a normal month.</p><p>It’s rebuilt every night from the Companies House register. Companies that have since been dissolved drop out of the register file, so earlier months can slightly understate activity. Owner changes can be notified up to 14 days late and take time to reach the register, so the latest month is a first estimate and rises as late filings arrive. Website changes are tracked by ${NAME} from December 2026.</p><p class="mute">Cite as: ${NAME} UK ⟪Sector⟫ Market Index, ${esc(mLabel(m))}. ${SITE}/${idxPath(m)}</p></div></section>
<nav class="pn" aria-label="Editions">${older ? `<a href="${L(idxPath(older))}">‹ <b>${esc(mLabel(older))}</b></a>` : '<span></span>'}${newer ? `<a href="${L(idxPath(newer))}" style="text-align:right"><b>${esc(mLabel(newer))}</b> ›</a>` : '<span></span>'}</nav>
<section class="card"><header><h2 style="font-size:16px">All editions</h2></header><div class="chips" style="padding-top:0">${EDITIONS.map(x => x === m ? `<span class="chip on">${esc(mLabel(x))}</span>` : `<a class="chip" href="${L(idxPath(x))}">${esc(mLabel(x))}</a>`).join('')}</div></section>
<div class="tip" id="tip" role="status" hidden></div></div></main>`;
  const ld = [{'@context':'https://schema.org', '@type':'Report', '@id':SITE + '/' + p + '#report', name:`UK ⟪Sector⟫ Market Index: ${mLabel(m)}`, datePublished:addM(m, 1) + '-01', inLanguage:'en-GB', publisher:{'@id':ORG_ID}, about:'UK ⟪sector⟫ market activity: new firms, ownership changes and rebrands'}];
  return page({dash:true, side:SIDE_IDX(L, p), p, depth, title:`UK ⟪Sector⟫ Market Index: ${mLabel(m)}${hub ? ' (latest)' : ''}`, desc:`${mLabel(m)}: activity index ${v ?? ''}, ${b.inc.length} new ⟪firms⟫, ${b.own.size} ownership changes (${b.corp.size} corporate) and ${b.ren.size} rebrands across UK ⟪firms⟫.`.slice(0, 158), active:'index', body, ld, crumbs:hub ? [['UK ⟪Sector⟫ Market Index']] : [['UK ⟪Sector⟫ Market Index', 'index/'], [mLabel(m)]], scripts:`<script src="${L('assets/home.js')}"></script>`});
}
// ---------- overview dashboard: the same panels for the UK and for each region, drawn by src/dash.js ----------
function dashData() {
  const L = linker(1), cut12 = new Date(NOW.getTime() - 365 * 864e5).toISOString().slice(0, 10), cut24 = new Date(NOW.getTime() - 730 * 864e5).toISOString().slice(0, 10);
  const Y2 = NOW.getUTCFullYear(), mk = []; for (let i = 23; i >= 0; i--) { const d = new Date(Date.UTC(Y2, NOW.getUTCMonth() - i, 1)); mk.push([d.toISOString().slice(0, 7), d.toLocaleDateString('en-GB', {month:'short', timeZone:'UTC'}) + ' \u2019' + String(d.getUTCFullYear()).slice(2)]); }
  const allMoves = moves(2000);
  const KEYS = ['conv.p', 'conv.s', 'conv.r', 'prob.g', 'wills.s', 'lpa.s', 'settle', 'hr.p', 'hr.s'];
  const uk = {};
  const block = (l, r) => {
    const web = l.filter(f => f.web), corp = l.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, priced = l.filter(f => f.fee);
    const ck = k => pstat(priced, k);
    const d = {
      name:r || 'UK', n:l.length, llp:l.filter(isLLP).length, new12:l.filter(f => f.inc && f.inc >= cut12).length, prev12:l.filter(f => f.inc && f.inc >= cut24 && f.inc < cut12).length,
      corp, web:web.length, priced:priced.length, all6:l.filter(f => f.sc === 6).length,
      offices:new Set(web.flatMap(f => f.web.pcs || [])).size, officeFirms:web.filter(f => (f.web.pcs || []).length).length, precs:priced.reduce((s, f) => s + Object.keys(f.fee.p).filter(k => PK[k]).length, 0),
      conv:[ck('conv.p').med, ck('conv.p').n], hr:[ck('hr.p').med, ck('hr.p').n],
      months:mk.map(([k, lab]) => [lab, l.filter(f => f.inc && f.inc.slice(0, 7) === k).length]),
      status:[['Active, filings on time', l.filter(f => f.stKey === 'ok').length, 'ok'], ['Filings overdue', l.filter(f => f.stKey === 'od').length, 'od'], ['Strike-off proposed', l.filter(f => f.stKey === 'so').length, 'so']],
      sizes:[['Medium, full or group', l.filter(f => f.accR >= 4).length], ['Small', l.filter(f => f.accR >= 2 && f.accR < 4).length], ['Micro-entity', l.filter(f => f.accR === 1).length], ['None filed yet', l.filter(f => f.accR === 0).length]],
      owners:[['Only people', l.filter(f => f.own.length && f.own.every(o => o.kind === 'individual')).length], ['Another company', corp], ['Statement or none', l.filter(f => !f.own.length).length]],
      accs:Object.keys(ACCN).map(k => [ACCN[k], web.filter(f => (f.web.acc || []).includes(k)).length]).filter(x => x[1]).sort((a, z) => z[1] - a[1]).map(([a, c]) => [a, pctOf(c, web.length), c]), anyAcc:web.filter(f => (f.web.acc || []).length).length,
      areas:Object.keys(AREA).map(k => [AREA[k], web.filter(f => (f.web.areas || []).includes(k)).length, L('directory/?pa=' + k + (r ? '&rg=' + REGIONS.indexOf(r) : ''))]).filter(x => x[1]).sort((a, z) => z[1] - a[1]).slice(0, 10).map(([a, c, h]) => [a, pctOf(c, web.length), c, h]),
      towns:(() => { const m = {}; for (const f of l) if (f.town) m[f.town] = (m[f.town] || 0) + 1; return Object.entries(m).sort((a, z) => z[1] - a[1]).slice(0, 10).map(([t, c]) => [t, c, TOWN_PAGED.has(t) ? L(townPath(t)) : L('directory/?q=' + encodeURIComponent(t))]); })(),
      prices:KEYS.map(k => [k, ck(k)]).filter(([, s]) => s.n >= MINR).map(([k, s]) => [PK[k][0].replace(/, per hour$/, ' (hourly)'), s.n, Math.round(s.med), Math.round(s.lq), Math.round(s.uq), uk.prices ? (uk.pm[k] ?? null) : null, PSEC_ON.some(x => x.s === PK[k][1]) ? L(pricePath(PK[k][1])) : L('pricing/')]),
      big:(() => { const ls = new Set(l), out = []; for (const f of RANKED) { if (ls.has(f) && f.stKey === 'ok') out.push(f); if (out.length >= 8) break; } return out; })().map(f => [f.nm, firmHref(f, L), f.town || f.nation, f.emp, mono(f)]),
      moves:allMoves.filter(m => !r || m[1].region === r).slice(0, 8).map(([dt, f, t]) => [shortD(dt).replace(/ \d{4}$/, ''), f.nm, firmHref(f, L), t, mono(f)]),
      regionHref:r ? L(regPath(r)) : L('regions/'), dirHref:L('directory/' + (r ? '?rg=' + REGIONS.indexOf(r) : '')),
    };
    if (!r) d.regions = REG_ON.map(x => [x, REGF[x].length, REGIONS.indexOf(x)]).sort((a, z) => z[1] - a[1]);
    return d;
  };
  Object.assign(uk, block(LIVE, null)); uk.pm = Object.fromEntries(KEYS.map(k => [k, pstat(PRICED, k)]).filter(([, s]) => s.n >= MINR).map(([k, s]) => [k, Math.round(s.med)]));
  uk.prices = KEYS.map(k => [k, pstat(PRICED, k)]).filter(([, s]) => s.n >= MINR).map(([k, s]) => [PK[k][0].replace(/, per hour$/, ' (hourly)'), s.n, Math.round(s.med), Math.round(s.lq), Math.round(s.uq), null, PSEC_ON.some(x => x.s === PK[k][1]) ? L(pricePath(PK[k][1])) : L('pricing/')]);
  uk.idx = Array.from({length: 13}, (_, i) => addM(LASTM, i - 12)).map(m => [mShort(m), idxOf(m) || 0]);
  uk.idxNow = idxOf(LASTM); uk.idxMonth = mLabel(LASTM); uk.idxHref = L('index/');
  const out = {uk:{...uk}}; delete out.uk.pm;
  for (const r of REG_ON) { const b = block(REGF[r], r); b.prices = b.prices.map(x => { const k = KEYS.find(k => PK[k][0].replace(/, per hour$/, ' (hourly)') === x[0]); return [...x.slice(0, 5), uk.pm[k] ?? null, x[6]]; }); out[REGIONS.indexOf(r)] = b; }
  out.uk.ukRef = {n:LIVE.length, llp:uk.llp, new12:uk.new12, corp:uk.corp, web:uk.web, priced:uk.priced, all6:uk.all6, conv:uk.conv, hr:uk.hr, anyAcc:uk.anyAcc};
  return out;
}
// one month's headline figures, saved nightly to data/snapshots so the index can track what the register can't rebuild
function snapshot() {
  const prices = Object.fromEntries(Object.keys(PK).map(k => [k, pstat(PRICED, k)]).filter(([, s]) => s.n >= MINP).map(([k, s]) => [k, {n:s.n, lq:Math.round(s.lq), med:Math.round(s.med), uq:Math.round(s.uq)}]));
  return {month:CURM, asOf:ISO, firms:LIVE.length, llp:LIVE.filter(isLLP).length, byRegion:Object.fromEntries(REG_ON.map(r => [r, REGF[r].length])), status:{ok:LIVE.filter(f => f.stKey === 'ok').length, od:LIVE.filter(f => f.stKey === 'od').length, so:LIVE.filter(f => f.stKey === 'so').length, ins:F.filter(f => f.stKey === 'ins' && !f.out).length}, websites:LIVE.filter(f => f.web).length, corpOwned:LIVE.filter(f => f.own.some(o => o.kind === 'corporate-entity')).length, priced:PRICED.length, prices};
}

// ---------- datasets: one information page per dataset ----------
// Each says what it measures, where it comes from, how fresh it is, how many records, which fields are reported,
// read automatically or derived, how gaps are handled, its limits, and how far to trust it (accuracy and coverage).
const pctHas = (list, fn) => pctOf(list.filter(fn).length, list.length);
const LV = {3:'High', 2:'Medium', 1:'Low'};
const DATASETS = (() => {
  const W = LIVE.filter(f => f.web), byNum = W.filter(f => f.web.by === 'number').length, byCqc = W.filter(f => f.web.by === 'cqc').length, recs = PRICED.reduce((s, f) => s + Object.keys(f.fee.p).filter(k => PK[k]).length, 0);
  const finN = LIVE.filter(f => f.fin.length).length, owners = LIVE.reduce((s, f) => s + f.own.length, 0);
  const d = (x, s = 'Not read yet') => x ? longD(x.slice(0, 10)) : s;
  return [
    {s:'⟪firmsslug⟫', h:'⟪Firms⟫ (Companies House register)', short:'⟪Firms⟫', kind:'Reported', acc:3, cov:2, records:LIVE.length, unit:'firms', updated:d(SRC.companiesPulled), cadence:'Checked nightly; Companies House publishes a new file each month',
      what:`Every UK company and LLP that looks like ⟪a_firm⟫ on the Companies House register: ⟪inclDataset⟫`,
      source:[['Companies House free company data product', 'https://download.companieshouse.gov.uk/en_output.html']], licence:'Open Government Licence v3.0',
      fields:[['Registered name and number', 'As filed', 'Reported', 100], ['Type and status', 'Company or LLP; active, overdue or proposed for strike-off', 'Reported', 100], ['Incorporated', 'Date the current company or LLP was registered', 'Reported', pctHas(LIVE, f => f.inc)], ['Registered office', 'Address, post town and postcode', 'Reported', pctHas(LIVE, f => f.pc)], ['Nature of business', 'SIC codes (LLPs can\u2019t file one)', 'Reported', pctHas(LIVE, f => f.sic.length)], ['Accounts and confirmation statement', 'Type of accounts, last made up to, next due', 'Reported', pctHas(LIVE, f => f.acc.due)], ['Previous names and charges', 'Name history and outstanding secured charges', 'Reported', null], ['Region', 'English region by postcode area, or nation', 'Derived', pctHas(LIVE, f => f.region)], ['Six checks', 'Active, accounts on time, statement on time, trading accounts, 3 years or more, owners named', 'Derived', 100]],
      gaps:'Sole traders and partnerships aren\u2019t on Companies House. ⟪gapMiss⟫ Dissolved companies drop out of the file. Dormant companies, nominee and trustee vehicles and bodies that clearly aren\u2019t ⟪bodyNoun⟫ are left out.',
      limits:'Companies House doesn\u2019t say whether a firm is competent, insured or accredited, and a firm chooses its own SIC code. ⟪name⟫ never describes a firm as accredited.',
      accWhy:'Official register data, shown as filed.', covWhy:'Covers companies and LLPs, but not sole traders or partnerships.'},
    {s:'owners', h:'Owners (people with significant control)', short:'Owners', kind:'Reported', acc:3, cov:3, records:owners, unit:'owners named', updated:d(SRC.pscPulled), cadence:'Weekly snapshot from Companies House',
      what:'The people and companies each firm has named as having significant control: who owns more than 25% of shares or votes, or can appoint the board or members.',
      source:[['Companies House people with significant control snapshot', 'https://download.companieshouse.gov.uk/en_pscdata.html']], licence:'Open Government Licence v3.0',
      fields:[['Owner name and kind', 'Person, company or legal person', 'Reported', pctHas(LIVE, f => f.own.length)], ['Nature of control', 'Shares, votes, right to appoint', 'Reported', null], ['Notified and ceased', 'When the owner was notified and, for former owners, when they stopped', 'Reported', null], ['Company-owned and groups', 'Firms owned by another company; companies controlling two or more firms', 'Derived', null]],
      gaps:'Some firms file a statement instead of naming owners. Dates of birth, home addresses and nationalities are in the source but deliberately not stored.',
      limits:'Owners are notified up to 14 days late, so recent changes appear with a lag.',
      accWhy:'Official register data, shown as filed.', covWhy:`${pctHas(LIVE, f => f.own.length)}% of firms name at least one owner.`},
    {s:'accounts', h:'Accounts figures', short:'Accounts', kind:'Reported', acc:3, cov:1, records:finN, unit:'firms with figures', updated:d(SRC.companiesPulled), cadence:'Nightly, from the accounts Companies House published that day',
      what:'Employees, net assets, turnover, profit and cash, read from the tagged figures in accounts firms file electronically.',
      source:[['Companies House accounts data product', 'https://download.companieshouse.gov.uk/en_accountsdata.html']], licence:'Open Government Licence v3.0',
      fields:[['Average employees', 'For the financial year', 'Reported', pctHas(LIVE, f => f.emp != null)], ['Net assets', 'At the year end', 'Reported', pctHas(LIVE, f => f.fin.some(x => x.net != null))], ['Turnover and profit', 'Usually only in full accounts', 'Reported', pctHas(LIVE, f => f.fin.some(x => x.turn != null))], ['Cash', 'At the year end', 'Reported', pctHas(LIVE, f => f.fin.some(x => x.cash != null))]],
      gaps:'Only accounts filed electronically since tracking began are read, so most firms have no figures yet; a backfill is planned. Small firms can file shortened accounts without turnover or profit.',
      limits:'Firms file once a year, up to nine months after their year end, so figures can be up to 21 months old.',
      accWhy:'Read from the firm\u2019s own tagged filing, figure for figure.', covWhy:`${pctHas(LIVE, f => f.fin.length)}% of firms so far: it grows every night.`},
    {s:'websites', h:'Firm websites', short:'Websites', kind:'Read automatically', acc:2, cov:1, records:W.length, unit:'confirmed websites', updated:d(SRC.webCrawled), cadence:'Weekly crawl',
      what:'Each firm\u2019s own website and the facts it states: logo, social accounts, the accreditations it names ⟪accData⟫, the services in its menus, office and ⟪yard⟫ postcodes and careers page.',
      source:[['Firms\u2019 own websites, read by ⟪bot⟫', null]], licence:'Facts only; no text copied',
      fields:[['Website', `Confirmed by the company number on the site (${gb(byNum)}), by registered postcode and name (${gb(W.length - byNum - byCqc)})${byCqc ? ` or given by the CQC register (${gb(byCqc)})` : ''}`, 'Read automatically', pctHas(LIVE, f => f.web)], ['Accreditations named', 'Schemes named in the text or badges on the site', 'Read automatically', pctHas(W, f => (f.web.acc || []).length)], ['Services', '⟪serviceKinds⟫', 'Read automatically', pctHas(W, f => (f.web.areas || []).length)], ['Office and ⟪yard⟫ postcodes', 'Distinct UK postcodes listed, up to 25', 'Read automatically', pctHas(W, f => (f.web.pcs || []).length)], ['Social accounts', 'LinkedIn, Facebook, X, Instagram, YouTube, TikTok', 'Read automatically', pctHas(W, f => f.web.soc)]],
      gaps:'Sites are found by trying addresses made from the firm\u2019s name, so firms with unrelated domain names are missed. \u201CNot found\u201D can mean it\u2019s on a page we didn\u2019t read.',
      limits:'Read automatically: services reflect what a site names, not what a firm is good at, and naming an accreditation isn\u2019t proof of membership. Postcode matches are less certain than number matches.',
      accWhy:`${pctOf(byNum, W.length)}% confirmed by company number${byCqc ? `, ${pctOf(byCqc, W.length)}% given by the CQC register` : ''}; the rest by postcode and name.`, covWhy:`${pctHas(LIVE, f => f.web)}% of firms so far.`},
    ...(CQCM ? [(() => { const C = LIVE.filter(f => f.cqc), locs = C.reduce((s, f) => s + f.cqc.l.length, 0); return {s:'cqc-register', h:'CQC registrations', short:'CQC', kind:'Reported', acc:3, cov:2, records:locs, unit:'registered services', updated:d(CQCM.at), cadence:'Monthly; CQC publishes a new register on the 1st',
      what:`Each ⟪firm⟫ registered with the Care Quality Commission in England, matched by company number: its CQC provider ID, phone and website, and each registered service with its kind, care home beds and latest overall rating.`,
      source:[['Care Quality Commission: care directory with filters (HSCA active locations)', 'https://www.cqc.org.uk/about-us/transparency/using-cqc-data']], licence:'Open Government Licence v3.0',
      fields:[['Provider ID', 'CQC\u2019s identifier for the registered provider', 'Reported', pctHas(LIVE, f => f.cqc)], ['Services', 'Each registered location: name, town, postcode and kind of service', 'Reported', pctHas(C, f => f.cqc.l.length)], ['Care home beds', 'Beds registered at each care home', 'Reported', pctHas(C, f => f.cqc.l.some(x => x[5]))], ['Latest rating', 'CQC\u2019s latest overall rating for each service', 'Reported', pctHas(C, f => f.cqc.l.some(x => x[6]))], ['Phone and website', 'As the provider gave them to CQC', 'Reported', pctHas(C, f => f.cqc.tel || f.cqc.web)]],
      gaps:'England only: Wales, Scotland and Northern Ireland have their own regulators. Children\u2019s homes in England are registered with Ofsted, not CQC. Providers that didn\u2019t give CQC a company number aren\u2019t matched.',
      limits:'Ratings are CQC\u2019s latest published rating, which can be several years old. Registered managers and other named people are left out.',
      accWhy:'Taken as published by CQC, matched on company number.', covWhy:`${pctHas(LIVE, f => f.cqc)}% of ⟪firms⟫ are registered with CQC.`}; })()] : []),
    ...(OLICM ? [(() => { const C = LIVE.filter(f => f.olic), recs = C.reduce((t, f) => t + f.olic.length, 0); return {s:'operator-licences', h:'Operator licences', short:'Licences', kind:'Reported', acc:3, cov:2, records:recs, unit:'licences', updated:d(OLICM.at), cadence:'Weekly; the register is republished every Sunday',
      what:`Each ⟪firm⟫ holding a goods or passenger vehicle operator licence in Great Britain, matched by company number: licence number and type, status, vehicles and trailers authorised and in use, continuation date, traffic area and operating centre postcodes.`,
      source:[['Traffic Commissioners: goods and public service vehicle operator licence records', 'https://www.data.gov.uk/dataset/traffic-commissioners-goods-and-public-service-vehicle-operator-licence-records']], licence:'Open Government Licence v3.0',
      fields:[['Licence', 'Number, type (standard or restricted) and status', 'Reported', pctHas(LIVE, f => f.olic)], ['Vehicles and trailers', 'How many the licence authorises, and how many are in use', 'Reported', pctHas(C, f => f.olic.some(x => x[3]))], ['Operating centres', 'Postcodes of the sites the vehicles are kept at', 'Reported', pctHas(C, f => f.olic.some(x => x[9].length))]],
      gaps:'Great Britain only: Northern Ireland keeps its own register. Licences that give no company number are matched only by exact registered name and postcode.',
      limits:'The register shows what a licence authorises, not how many vehicles a firm runs on a given day. Transport managers, directors and partners are named people and are left out.',
      accWhy:'Taken as published by the Traffic Commissioners, matched on company number.', covWhy:`${pctHas(LIVE, f => f.olic)}% of ⟪firms⟫ hold an operator licence.`}; })()] : []),
    ...(BIGM ? [(() => { const C = LIVE.filter(f => f.big); return {s:'large-firm-reports', h:'Payment practices and pay gap reports', short:'Pay reports', kind:'Reported', acc:3, cov:1, records:C.length, unit:'firms', updated:d(BIGM.at), cadence:'Monthly',
      what:`What larger ⟪firms⟫ must report to the government, matched by company number: how quickly they pay suppliers (payment practices, every six months), their gender pay gap (employers with 250 or more staff) and their latest modern slavery statement.`,
      source:[['Payment practices: published reports', 'https://check-payment-practices.service.gov.uk/export'], ['Gender pay gap service: download data', 'https://gender-pay-gap.service.gov.uk/viewing/download'], ['Modern slavery statement registry: statement summaries', 'https://modern-slavery-statement-registry.service.gov.uk/download']], licence:'Open Government Licence v3.0',
      fields:[['Days to pay', 'Average days to pay suppliers, and the share paid within 30, 31 to 60 and over 60 days', 'Reported', pctHas(LIVE, f => f.big && f.big.pp)], ['Gender pay gap', 'Mean and median hourly pay gap, and women in the top-paid quarter', 'Reported', pctHas(LIVE, f => f.big && f.big.gpg)], ['Modern slavery statement', 'Year of the latest statement and a link to it', 'Reported', pctHas(LIVE, f => f.big && f.big.ms)]],
      gaps:'Only larger companies have to report, so most ⟪firms⟫ have none of these.',
      limits:'Figures are as each company reported them. Named people and narrative answers are left out; each record links to the full report.',
      accWhy:'Taken as published by each service, matched on company number.', covWhy:`${pctHas(LIVE, f => f.big)}% of ⟪firms⟫ are large enough to report.`}; })()] : []),
    ...(OFSM ? [(() => { const C = LIVE.filter(f => f.ofs), recs = C.reduce((t, f) => t + f.ofs.length, 0); return {s:'ofsted-register', h:'Ofsted registrations', short:'Ofsted', kind:'Reported', acc:3, cov:2, records:recs, unit:'registered settings', updated:d(OFSM.at), cadence:'Yearly; Ofsted publishes provider-level data each year, as at 31 March',
      what:`Children\u2019s homes, fostering agencies, supported accommodation and other children\u2019s social care that each ⟪firm⟫ runs, registered with Ofsted in England: kind of provision, local authority, places and the latest inspection judgement.`,
      source:[['Ofsted: children\u2019s social care in England, underlying provider-level data', 'https://www.gov.uk/government/collections/childrens-social-care-statistics']], licence:'Open Government Licence v3.0',
      fields:[['Settings', 'Each registered setting: URN, kind of provision, local authority', 'Reported', pctHas(LIVE, f => f.ofs)], ['Places', 'Registered places', 'Reported', pctHas(C, f => f.ofs.some(x => x[3]))], ['Latest judgement', 'Overall experiences and progress of children at the latest full inspection', 'Reported', pctHas(C, f => f.ofs.some(x => x[5]))]],
      gaps:'England only. Matched by the owning organisation\u2019s exact registered name, so owners named differently from their Companies House name aren\u2019t matched.',
      limits:'Ofsted withholds the names and addresses of children\u2019s homes, and so do we. The data is as at 31 March each year.',
      accWhy:'Taken as published by Ofsted, matched on exact registered name.', covWhy:`${pctHas(LIVE, f => f.ofs)}% of ⟪firms⟫ run an Ofsted-registered setting.`}; })()] : []),
    ...(HSEM ? [(() => { const C = LIVE.filter(f => f.hse), recs = C.reduce((t, f) => t + f.hse.length, 0); return {s:'hse-notices', h:'HSE enforcement notices', short:'HSE', kind:'Reported', acc:2, cov:1, records:recs, unit:'notices', updated:d(HSEM.at), cadence:'Monthly; HSE keeps each notice on its register for five years',
      what:`Improvement and prohibition notices the Health and Safety Executive has served on each ⟪firm⟫ in the last five years: the date, kind of notice, local authority and a link to the notice on HSE\u2019s register.`,
      source:[['Health and Safety Executive: public register of enforcement notices', 'https://www.hse.gov.uk/enforce/find-an-improvement-or-prohibition-notice.htm']], licence:'Open Government Licence v3.0',
      fields:[['Notice', 'Kind (improvement or prohibition), date and notice number', 'Reported', pctHas(LIVE, f => f.hse)], ['Local authority', 'Where the notice was served', 'Reported', pctHas(C, f => f.hse.some(x => x[3]))]],
      gaps:'HSE\u2019s register gives no company number, so a notice is matched only when the recipient\u2019s name is exactly the firm\u2019s registered name, the firm had that name on the date, and no other firm shares it. Notices served on sole traders, or on a firm under another name, aren\u2019t matched. Notices served by local councils aren\u2019t on HSE\u2019s register.',
      limits:'A notice is not a prosecution or a conviction, and may have been appealed or withdrawn. Notices leave the register after five years, and leave our pages with them.',
      accWhy:'Matched by exact registered name with date checks, not by company number.', covWhy:`${pctHas(LIVE, f => f.hse)}% of ⟪firms⟫ have a notice on the register.`}; })()] : []),
    ...(EAM ? [(() => { const C = LIVE.filter(f => f.ea), recs = C.reduce((t, f) => t + f.ea.length, 0); return {s:'environment-agency-enforcement', h:'Environment Agency enforcement', short:'Environment Agency', kind:'Reported', acc:2, cov:1, records:recs, unit:'actions', updated:d(EAM.at), cadence:'Monthly',
      what:`Formal cautions, prosecutions and enforcement notices the Environment Agency has taken against each ⟪firm⟫ in England since 2000: the date, kind of action, the law it was taken under and the area of the Agency\u2019s work.`,
      source:[['Environment Agency: public register of enforcement actions', EA_REG]], licence:'Environment Agency public register data; contains Environment Agency information \u00A9 Environment Agency and/or database right',
      fields:[['Action', 'Date, kind of action and the law it was taken under', 'Reported', pctHas(LIVE, f => f.ea)]],
      gaps:'England only. The register gives no company number, so an action is matched only when the offender\u2019s name is exactly the firm\u2019s registered name, the firm existed on the date, and the address shares its postcode or town. Actions against sole traders, or a firm under another name, aren\u2019t matched.',
      limits:'The register doesn\u2019t give the outcome or any fine. An enforcement notice is not a conviction.',
      accWhy:'Matched by exact registered name with date and address checks, not by company number.', covWhy:`${pctHas(LIVE, f => f.ea)}% of ⟪firms⟫ have an action on the register.`}; })()] : []),
    ...(CONT_ON ? [(() => { const C = LIVE.filter(f => f.con), recs = C.reduce((t, f) => t + f.con.length, 0), last = C.reduce((m, f) => f.con[0] && f.con[0][1] > m ? f.con[0][1] : m, ''); return {s:'public-contracts', h:'Public sector contracts', short:'Contracts', kind:'Reported', acc:3, cov:1, records:recs, unit:'contract awards', updated:d(last || ISO.slice(0, 10)), cadence:'Monthly, from the award notices published since the last run',
      what:`Public sector contracts each ⟪firm⟫ has won: the buyer, what the contract is for, when it was awarded and its value, from award notices published on Contracts Finder (since 2015) and Find a Tender (since 2021).`,
      source:[['Contracts Finder: OCDS search API', 'https://www.contractsfinder.service.gov.uk/apidocumentation'], ['Find a Tender: OCDS release packages', 'https://www.find-tender.service.gov.uk/apidocumentation']], licence:'Open Government Licence v3.0',
      fields:[['Buyer', 'The public body that awarded the contract', 'Reported', pctHas(C, f => f.con.some(r => r[2]))], ['Contract', 'The title the buyer gave it', 'Reported', pctHas(C, f => f.con.some(r => r[3]))], ['Value', 'As published; shared awards (frameworks, lots with several suppliers) are marked and left out of totals', 'Reported', pctHas(C, f => f.con.some(r => r[4] != null))], ['Awarded', 'The award date given in the notice', 'Reported', pctHas(C, f => f.con.some(r => r[1]))]],
      gaps:'Only contracts published as award notices: many low-value purchases are never published. A notice is matched only by the supplier\u2019s company number or its exact registered name and postcode, so suppliers named loosely aren\u2019t matched.',
      limits:'Values are what the buyer published, sometimes an estimate or a ceiling rather than what was spent. A framework place is not a guarantee of work.',
      accWhy:'Taken as published, matched on company number or exact name and postcode.', covWhy:`${pctHas(LIVE, f => f.con)}% of ⟪firms⟫ have won a published public sector contract.`}; })()] : []),
    {s:'change-log', h:'Change log (market moves)', short:'Change log', kind:'Derived', acc:3, cov:2, records:EVENTS.length, unit:'changes logged', updated:d(SRC.companiesPulled), cadence:'Nightly and weekly, as each source refreshes',
      what:'Every change ⟪name⟫ sees between one pull and the next: new and closed firms, renames, status changes, office moves, owner changes, accounts filed, websites found, offices and ⟪yards⟫ added or removed, new services and accreditations named.',
      source:[['Comparisons of successive register, website and price reads', null]], licence:'Open Government Licence v3.0 for register data',
      fields:[['Date, firm and kind of change', 'When ⟪name⟫ saw it', 'Derived', null], ['Before and after', 'The old and new value', 'Reported', null]],
      gaps:'The log starts in December 2026; history before that comes from dates on the register itself.',
      limits:'A change is dated when ⟪name⟫ saw it, which can be days after it happened.',
      accWhy:'Register changes are exact; website changes inherit the crawler\u2019s limits.', covWhy:'Every firm in the directory, since tracking began.'},
    {s:'⟪sectorslug⟫-market-index', h:'UK ⟪Sector⟫ Market Index', short:'Index', kind:'Derived', acc:2, cov:3, records:EDITIONS.length, unit:'monthly editions', updated:d(SRC.companiesPulled), cadence:'Rebuilt nightly; each month published when it closes',
      what:'A monthly measure of activity among UK ⟪firms⟫: new firms, ownership changes (including firms gaining a corporate owner) and rebrands, against the average month of the year before (100).',
      source:[['Built from the ⟪firm⟫, owner and change log datasets', null]], licence:'Open Government Licence v3.0 for register data',
      fields:[['Activity index', 'Month\u2019s activity against the average of the 12 before', 'Derived', null], ['New firms, owner changes, corporate owners, renames', 'Counts for the month', 'Derived', null]],
      gaps:'Dissolved companies drop out of the register file, so earlier months slightly understate activity.',
      limits:'Late filings revise the latest month upwards: it\u2019s a first estimate.',
      accWhy:'A defined method over register data.', covWhy:'Every firm in the directory.'},
  ];
})();
const dataPath = s => `data/${s}/`;
const confMeter = (label, v, why) => `<div class="conf"><span class="cl">${label}</span><span class="cm c${v}" role="img" aria-label="${label}: ${LV[v]}"><i></i><i></i><i></i></span><b>${LV[v]}</b><small>${esc(why)}</small></div>`;
function dataHub() {
  const depth = 1, L = linker(depth);
  const body = `<main class="hp bpg">${dhead({kicker:'Data', h1:'Datasets', lede:`Everything in ${NAME} comes from ${DATASETS.length} datasets. Each page says what it measures, where it comes from, how fresh it is, what\u2019s missing and how far to trust it.`, stats:[[String(DATASETS.length), 'Datasets'], [gb(LIVE.length), '⟪Firms⟫'], [gb(EVENTS.length), 'Changes logged'], [esc(UPD), 'Last updated']]})}
<div class="wrap ins-w"><div class="dsgrid">${DATASETS.map(x => `<a class="dscard" href="${L(dataPath(x.s))}"><span class="dkind">${esc(x.kind)}</span><h2>${esc(x.h)}</h2><p>${esc(x.what.split(/(?<=\.)\s/)[0])}</p><dl><div><dt>Records</dt><dd>${gb(x.records)} <small>${esc(x.unit)}</small></dd></div><div><dt>Updated</dt><dd>${esc(x.updated)}</dd></div></dl>${confMeter('Accuracy', x.acc, '')}${confMeter('Coverage', x.cov, '')}</a>`).join('')}</div>
<p class="mute" style="font-size:14px;margin-top:var(--s)">Reported: as filed or published by the source. Read automatically: taken from firms\u2019 own websites by our crawler. Derived: calculated by ${NAME} from other datasets.</p></div></main>`;
  return page({dash:true, side:SIDE_DATA(L, 'data/'), p:'data/', depth, title:`${NAME} datasets: sources, coverage and confidence`, desc:`The ${DATASETS.length} datasets behind ${NAME}: ⟪firms⟫, owners, accounts, websites, the change log and the UK ⟪Sector⟫ Market Index, with sources, coverage and limits.`, active:'data', body, crumbs:[['Datasets']]});
}
function dataPage(x) {
  const depth = 2, L = linker(depth);
  const use = {'⟪firmsslug⟫':[['Explore the firms', 'explorer/'], ['Open the directory', 'directory/']], owners:[['Who\u2019s buying ⟪firms⟫', 'consolidation/'], ['Company-owned firms', 'explorer/?own=c']], accounts:[['Firms with headcounts', 'explorer/?sort=emp'], ['Rankings', 'rankings/']], websites:[['Firms with a website', 'explorer/?web=1'], ['Market overview', 'insights/']], 'change-log':[['Market trends', 'changes/']], '⟪sectorslug⟫-market-index':[['Latest edition', 'index/']]}[x.s] || [];
  const body = `<main class="hp bpg">${dhead({kicker:`Dataset \u00B7 ${x.kind}`, h1:esc(x.h), lede:esc(x.what), stats:[[gb(x.records), x.unit.charAt(0).toUpperCase() + x.unit.slice(1)], [esc(x.updated.replace(/ \d{4}$/, '')), 'Last updated'], [LV[x.acc], 'Accuracy'], [LV[x.cov], 'Coverage']]})}
<div class="wrap ins-w"><div class="dsd">
<section class="card"><header><h2 style="font-size:16px">How far to trust it</h2></header><div class="confs">${confMeter('Accuracy', x.acc, x.accWhy)}${confMeter('Coverage', x.cov, x.covWhy)}</div></section>
<section class="card"><header><h2 style="font-size:16px">Fields</h2><span class="mute" style="font-size:13px">Coverage across UK ⟪firms⟫</span></header><div class="tblw"><table class="tbl lawt dsf"><thead><tr><th scope="col">Field</th><th scope="col">What it is</th><th scope="col">Type</th><th scope="col">Coverage</th></tr></thead><tbody>${x.fields.map(([f, w, t, c]) => `<tr><td><b>${esc(f)}</b></td><td>${esc(w)}</td><td><span class="dkind k-${t.split(' ')[0].toLowerCase()}">${esc(t)}</span></td><td>${c == null ? '<span class="na">\u2014</span>' : c + '%'}</td></tr>`).join('')}</tbody></table></div></section>
<section class="card"><header><h2 style="font-size:16px">Source and updates</h2></header>${kv([['Source', x.source.map(([n, u]) => u ? `<a href="${u}" rel="noopener">${esc(n)} \u2197</a>` : esc(n)).join('<br>')], ['Licence', esc(x.licence)], ['Updates', esc(x.cadence)], ['Last updated', esc(x.updated)], ['Records', `${gb(x.records)} ${esc(x.unit)}`]])}</section>
<section class="card"><header><h2 style="font-size:16px">Missing information</h2></header><p class="dsp">${esc(x.gaps)}</p></section>
<section class="card"><header><h2 style="font-size:16px">Limitations</h2></header><p class="dsp">${esc(x.limits)}</p></section>
${use.length ? `<section class="card"><header><h2 style="font-size:16px">Use this data</h2></header><div class="chips" style="padding-top:14px">${use.map(([l, u]) => `<a class="chip" href="${L(u)}">${esc(l)}</a>`).join('')}<a class="chip" href="${L('api/')}">API and MCP</a></div></section>` : ''}
</div>
<section class="card"><header><h2 style="font-size:16px">Other datasets</h2></header><div class="chips" style="padding-top:14px">${DATASETS.filter(y => y !== x).map(y => `<a class="chip" href="${L(dataPath(y.s))}">${esc(y.short)}</a>`).join('')}</div></section></div></main>`;
  return page({dash:true, side:SIDE_DATA(L, dataPath(x.s)), p:dataPath(x.s), depth, title:`${x.h}: dataset sources, coverage and limits | ${NAME}`, desc:`${x.h}: what it measures, where it comes from, ${gb(x.records)} ${x.unit}, updated ${x.updated}, with coverage, gaps and limitations.`.slice(0, 158), active:'data', body, crumbs:[['Datasets', 'data/'], [x.short]],
    ld:[{'@context':'https://schema.org', '@type':'Dataset', name:x.h, description:x.what, url:SITE + '/' + dataPath(x.s), creator:{'@id':ORG_ID}, isAccessibleForFree:true, dateModified:ISO, ...(x.licence.startsWith('Open') ? {license:'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'} : {})}]});
}

// ---------- Data Explorer: build your own dataset from every firm, drawn by src/explore.js ----------
const EXK = [];
function exploreData() {
  const L = linker(1);
  // [number, name, href, town, region, nation, incorporated, status, accounts rank, type, employees, net assets, company-owned, owners, website, matched by, offices, areas, socials, badge, checks, prices, £250k fee, postcode]
  return RANKED.map(f => { const net = [...f.fin].reverse().find(x => x.net != null);
    return [f.n, f.nm, firmHref(f, L) || '', f.town, f.region ? REGIONS.indexOf(f.region) : -1, NAT[f.nation], f.inc || '', f.stKey, f.accR, isLLP(f) ? 'L' : 'C', f.emp, net ? net.net : null, f.own.some(o => o.kind === 'corporate-entity') ? 1 : 0, f.own.length, f.web ? f.web.host : '', f.web ? (f.web.by === 'number' ? 'n' : 'p') : '', f.web ? (f.web.pcs || []).length : 0, f.web && f.web.areas ? f.web.areas.join(',') : '', f.web && f.web.soc ? Object.keys(f.web.soc).length : 0, f.web && f.web.acc ? f.web.acc.length : 0, f.sc, f.fee ? EXK.map(k => f.fee.p[k] ? Math.round(f.fee.p[k].lo) : 0) : 0, f.fee && f.fee.p['conv.p'] && f.fee.p['conv.p'].b250 != null ? Math.round(f.fee.p['conv.p'].b250) : null, f.pc];
  });
}
function explorerPage() {
  const depth = 1, L = linker(depth);
  const opt = (v, l) => `<option value="${v}">${esc(l)}</option>`;
  const ck = (f, v, l) => `<label class="xo"><input type="checkbox" data-f="${f}" value="${v}"><span>${esc(l)}</span></label>`;
  const sr = s => `<span class="sr">${s}</span>`;
  const side = `<div class="xf xfs" id="xf" role="search" aria-label="Filters">
${acc('db', 'Dataset', `<label class="xl">${sr('Dataset')}<select id="xds">${opt('firms', '⟪Firms⟫')}</select></label>`)}
${acc('grid', 'View', `<div class="xl xvl">${sr('View')}<div class="xviews" role="tablist" aria-label="View"><button type="button" role="tab" data-v="table" aria-selected="true">Table</button><button type="button" role="tab" data-v="chart" aria-selected="false">Chart</button><button type="button" role="tab" data-v="compare" aria-selected="false">Compare <span id="xcn"></span></button></div></div>`)}
${acc('pin', 'Geography', `<label class="xl">${sr('Geography')}<select data-f="rg">${opt('', 'All United Kingdom')}${REG_ON.map(r => opt(REGIONS.indexOf(r), r)).join('')}</select></label>`)}
${acc('check', 'Firm status', `<fieldset class="xg"><legend class="sr">Firm status</legend>${ck('st', 'ok', 'Active, filings on time')}${ck('st', 'od', 'Filings overdue')}${ck('st', 'so', 'Strike-off proposed')}</fieldset>`)}
${acc('building', 'Type', `<fieldset class="xg"><legend class="sr">Type</legend>${ck('ty', 'C', 'Limited company')}${ck('ty', 'L', 'LLP')}</fieldset>`)}
${acc('doc', 'Business size', `<fieldset class="xg"><legend class="sr">Business size (accounts filed)</legend>${ck('sz', '4', 'Medium, full or group')}${ck('sz', '2', 'Small')}${ck('sz', '1', 'Micro-entity')}${ck('sz', '0', 'None filed yet')}</fieldset>`)}
${acc('case', 'Service', `<label class="xl">${sr('Service')}<select data-f="pa">${opt('', 'Any')}${Object.entries(AREA).map(([k, l]) => opt(k, l)).join('')}</select></label>`)}
${acc('cal', 'Firm age', `<label class="xl">${sr('Firm age')}<select data-f="age">${opt('', 'Any')}${opt('a3', 'Under 3 years')}${opt('a10', '3 to 10 years')}${opt('a25', '10 to 25 years')}${opt('a99', '25 years or more')}</select></label>`)}
${acc('people', 'Employees', `<div class="xl"><div class="xr2"><input data-f="emin" type="number" min="0" inputmode="numeric" placeholder="Min" aria-label="Fewest employees"><input data-f="emax" type="number" min="0" inputmode="numeric" placeholder="Max" aria-label="Most employees"></div></div>`)}
${acc('key', 'Ownership', `<label class="xl">${sr('Ownership')}<select data-f="own">${opt('', 'Any')}${opt('p', 'Only people')}${opt('c', 'Owned by a company')}${opt('n', 'No owners named')}</select></label>`)}
${acc('shield', 'Checks passed', `<label class="xl">${sr('Checks passed')}<select data-f="sc">${opt('', 'Any')}${opt('4', '4 or more')}${opt('5', '5 or more')}${opt('6', 'All 6')}</select></label>`)}
${acc('web', 'Online', `<fieldset class="xg"><legend class="sr">Online</legend>${ck('web', '1', 'Website found')}${ck('fee', '1', 'Names an accreditation')}</fieldset>`)}
<div class="xfoot"><button type="button" class="xapply" id="xapply">Show results</button><button type="button" class="xrst" id="xreset">Reset filters</button></div>
</div>`;
  const body = `<main class="hp bpg">${dhead({kicker:'Directory \u00B7 Advanced search', h1:'Data Explorer', lede:`Build your own dataset from ${gb(LIVE.length)} UK ⟪firms⟫: filter, then view as a table or chart, compare firms side by side, save the search or download it as CSV.`})}
<div class="wrap xp xp1">
<section class="xres" aria-label="Results">
<div class="xbar"><p class="xcount"><b id="xcount">\u2026</b> <span id="xof">of ${gb(LIVE.length)} firms</span></p>
<div class="xact"><button type="button" id="xsave">Save search</button><button type="button" id="xcsv" class="xpri">Download CSV</button></div></div>
<div class="xsaved" id="xsaved" hidden></div>
<div id="xbody" class="xbody"><p class="dload">Loading ${gb(LIVE.length)} firms\u2026</p></div>
</section></div>
<div class="tip" id="tip" role="status" hidden></div></main>`;
  return page({dash:true, side, p:'explorer/', depth, title:`Data Explorer: filter, chart, compare and export UK ⟪firms⟫ | ${NAME}`, desc:`Filter ${gb(LIVE.length)} UK ⟪firms⟫ by region, size, ownership, services, accreditations and age, then chart, compare and download the results.`, active:'explorer', body, crumbs:[['Data Explorer']],
    scripts:`<script>window.XP=${JSON.stringify({data:L('assets/explore.json'), regions:REGIONS, areas:AREA, pk:Object.fromEntries(EXK.map(k => [k, PK[k][0].replace(/, per hour$/, ' (hourly)')])), keys:EXK, total:LIVE.length, sraTowns:0, name:NAME.toLowerCase()}).replace(/</g, '\\u003c')}</script><script src="${L('assets/explore.js')}"></script><script src="${L('assets/home.js')}"></script>`});
}

// ---------- about ----------
function aboutPage() {
  const depth = 1, L = linker(depth);
  const body = `<main class="hp bpg">${phero({dash:1, kicker:'About', h1:'About the data', lede:`How ${NAME} finds ⟪firms⟫, where the data comes from and what the checks mean.`, stats:[[gb(LIVE.length), '⟪Firms⟫'], [gb(LIVE.reduce((s, f) => s + f.own.length, 0)), 'Owner records'], ['6', 'Checks per firm'], [esc(SYNC), 'Register snapshot']]})}
<div class="wrap"><div class="about">
<h2 id="sources">Where the data comes from</h2>
<p>Every firm comes from the Companies House register. ${NAME} reads the free monthly bulk file of every live company (this edition: ${esc(SYNC)}) and the register of people with significant control, refreshed weekly. The register is public sector information licensed under the Open Government Licence v3.0.</p>
<h2 id="who-is-listed">Which firms are listed</h2>
<ul><li>⟪aboutSic⟫: ${gb(LIVE.filter(f => f.why === 'sic').length)} firms.</li><li>⟪aboutName⟫: ${gb(LIVE.filter(f => f.why === 'name').length)} more.</li><li>LLPs with the same words in their names: ${gb(LIVE.filter(f => f.why === 'llp-name').length)}. LLPs can’t file a business code with Companies House, so the name is the only signal the register gives.</li></ul>
<p>Left out: companies that have been dissolved (they aren’t in the bulk file), firms in liquidation or administration, dormant companies (${gb(F.filter(f => f.out === 'dormant').length)}), nominee and trustee companies (${gb(F.filter(f => f.out === 'shell').length)}), and name matches that clearly aren’t ⟪bodyNoun⟫, such as associations and software companies (${gb(F.filter(f => f.out === 'not-firm').length)}).</p>
<h2 id="limits">What it doesn’t show</h2>
<p>⟪aboutLimits⟫</p>
<p>⟪aboutGaps⟫</p>
<h2 id="accounts">Accounts figures</h2>
<p>Employee numbers, net assets, turnover, profit and cash come from the accounts each firm files at Companies House, read from the free accounts data Companies House publishes every day. Only accounts filed electronically are in that data, and small firms can file shortened accounts, so some figures are missing for some firms.</p>
<h2 id="crawler">How we read firms’ websites</h2>
<p>${NAME} looks for each firm’s own website by trying likely addresses made from its name. An address only counts when the site shows the firm’s Companies House number (every UK company has to show it on its website), or shows its registered office postcode together with its name. We don’t use search engines, social networks or other directories.</p>
<p>From the firm’s own pages we read its website address, logo, links to its social media accounts, the accreditations and schemes it names ⟪accAbout⟫, ⟪crawlKinds⟫, the office and ⟪yard⟫ postcodes it lists and whether it has a careers page. Naming a scheme on a website isn’t proof of membership, so we show it as “named on the site”. We store facts, not copies of text, and we don’t collect anything about individual staff. Our crawler identifies itself as <b>⟪bot⟫</b>, reads only a few pages per site, about once a week, and follows robots.txt: to stop it, add <code>User-agent: ⟪bot⟫</code> and <code>Disallow: /</code>.</p>
${CFG.calc ? `<h2 id="costs">The cost calculator</h2>
<p>The <a href="${L('calculator/')}">cost calculator</a> is a rough guide, not a quote. It works out the area of scaffold from the length of each side and the number of storeys, then prices it as a set-up charge of £${CALC_CFG.setup[0]} to £${CALC_CFG.setup[1]} plus £${CALC_CFG.rate[0]} to £${CALC_CFG.rate[1]} per square metre for putting it up, taking it down and ${CALC_CFG.inclWeeks} weeks’ hire, then a weekly rate after that. Chimney scaffolds and conservatory bridges are priced as single jobs. The rates are fitted to job prices in UK cost guides published in 2026, so a bigger scaffold costs less per square metre, as it does in real quotes.</p>
` : ''}<h2 id="index">The UK ⟪Sector⟫ Market Index</h2>
<p>A monthly report rebuilt every night from the register: new ⟪firms⟫, firms whose owners changed (including those gaining a corporate owner) and firms that changed their names, with an activity index against the average month of the year before (100). <a href="${L('index/')}">Read the latest edition</a></p>
<h2 id="checks">How the checks work</h2>
<p>Each firm gets six yes-or-no checks, worked out the same way for every firm from its Companies House record:</p>
<ol>${CHECKS.map(([, l]) => `<li><b>${esc(l)}</b>${{active:': the register lists the firm as active, not in liquidation, administration or being struck off.', acc:': the next accounts aren’t past their due date.', cs:': the next confirmation statement isn’t past its due date.', trade:': the last accounts filed weren’t dormant accounts.', age:': incorporated three or more years ago.', own:': at least one person or company with significant control is named, rather than a statement.'}[CHECKS.find(c => c[1] === l)[0]]}</li>`).join('')}</ol>
<p>The checks are facts, not a rating of a firm’s work or safety. A new firm can be excellent and fail the three-year check.</p>
<h2 id="score">How the ${NAME} Score works</h2>
<p>Every firm gets a score out of 100 for how complete and up to date its public record is. It is worked out the same way for every firm, from public records only, and no firm can pay to change it.</p>
<ol><li><b>Register health, 45 points</b>: the six checks above, 7.5 points each.</li><li><b>Track record, 25 points</b>: years trading since incorporation, 1.25 points a year up to 20 years.</li><li><b>Website, 15 points</b>: a website we can link to the company, because it shows the company number or the registered office with the firm’s name.</li><li><b>Accreditation named, 15 points</b>: an industry accreditation or membership named on that website.</li></ol>
<p>Scores of 85 and over are shown as Excellent, 70 to 84 as Good, 50 to 69 as Fair and under 50 as Low. Firms are ranked by score within their town and across the UK; ties go to the firm trading longer.</p>
<p>The score isn’t a rating of a firm’s work, its service or its prices. A new firm can do excellent work and still score lower because it hasn’t traded for long. ⟪scoreCheck⟫</p>
<h2 id="corrections">Corrections and listings</h2>
<p>If something is wrong, it’s usually wrong on Companies House too, and updating the register fixes it here at the next refresh. To add your website, services, accreditations or logo, or to ask about anything else, email <a href="mailto:${EMAIL}">${EMAIL}</a>. No firm pays to be listed, and nothing here is a recommendation.</p>
${PROMO ? `<h2 id="optix">⟪optix⟫</h2>
<p>${NAME} is run by the team behind <a href="${OPTIX}">⟪optix⟫</a>, ⟪optixAbout⟫. The directory treats every firm the same, whether or not it uses ⟪optix⟫.</p>` : ''}
</div></div></main>`;
  return page({dash:true, p:'about/', depth, title:`About ${NAME}: where the data comes from`, desc:`How ${NAME} lists UK ⟪firms⟫ from Companies House⟪aboutDesc⟫`, active:'about', body, crumbs:[['About the data']]});
}

// ---------- snapshot mode: save this month's headline figures and stop ----------
if (process.argv.includes('--snapshot')) {
  fs.mkdirSync('data/snapshots', {recursive:true});
  fs.writeFileSync(`data/snapshots/${CURM}.json`, JSON.stringify(snapshot(), null, 1) + '\n');
  console.log(`snapshot: data/snapshots/${CURM}.json`);
  process.exit(0);
}
// ---------- write ----------
fs.rmSync(OUT, {recursive:true, force:true});
const extLinks = html => html.replace(/<a\b([^>]*?)\bhref="(https?:\/\/[^"]+)"([^>]*)>/g, (m, a, h, b) => {
  if (h.startsWith(SITE) || /\btarget=/.test(a + b)) return m;
  let rest = b;
  if (/\brel="/.test(a + b)) { if (!/noopener/.test(a + b)) { a = a.replace(/\brel="([^"]*)"/, (x, r) => `rel="${r} noopener"`); rest = rest.replace(/\brel="([^"]*)"/, (x, r) => `rel="${r} noopener"`); } }
  else rest += ' rel="noopener"';
  return `<a${a}href="${h}"${rest} target="_blank">`;
});
// arrows that iOS draws as emoji get the text-style selector
const noEmoji = s => s.replace(/([\u2197\u2198\u2196\u2199\u2194\u2195\u21A9\u21AA\u2B06\u2B07\u27A1\u2B05])(?![\uFE0E\uFE0F])/g, '$1\uFE0E');
const put = (p, s) => { if (p.endsWith('.html')) s = noEmoji(extLinks(s)); else if (/\.(js)$/.test(p)) s = noEmoji(s); const f = path.join(OUT, p); fs.mkdirSync(path.dirname(f), {recursive:true}); fs.writeFileSync(f, s); };
// ---------- firm profile: lay each static firm page out with src/fx.js (score, ranks, market position, analyst data) ----------
const FXBIND_SRC = (() => { const s = CFG.fillJs(fs.readFileSync(path.join(ENG, 'src', 'fx.js'), 'utf8')); return '(function(){"use strict";' + s.slice(s.indexOf('/*BIND-START*/') + 14, s.indexOf('/*BIND-END*/')) + '})();'; })();
const FX_NAT = {E:'England', S:'Scotland', W:'Wales', N:'Northern Ireland'};
let FXB = null;
const fxIndex = () => { if (FXB) return FXB;
  const byN = new Map(BENCH.F.map(x => [x.n, x])), byTown = new Map();
  const order = (a, b) => b.s - a.s || b.y - a.y || (b.emp || 0) - (a.emp || 0) || a.r[1].localeCompare(b.r[1]);
  for (const x of BENCH.F) { if (!byTown.has(x.town)) byTown.set(x.town, []); byTown.get(x.town).push(x); }
  for (const g of byTown.values()) g.sort(order);
  const bySlug = new Map(BENCH.F.filter(x => x.r[0]).map(x => [x.r[0], x]));
  return FXB = {byN, byTown, bySlug}; };
// Firm page layout, step one (here): everything the layout needs, as plain data. Step two (src/fx-worker.mjs) parses only the
// page's <main>, lays it out and updates the head's title and descriptions and the sidebar's "On this page" list as text.
const FX_SRC = CFG.fillJs(fs.readFileSync(path.join(ENG, 'src', 'fx.js'), 'utf8'));
const fxJob = (html, f) => {
  const p = firmPath(f) + 'index.html', {byN, byTown, bySlug} = fxIndex(), x = byN.get(f.n) || (f.stKey === 'ins' ? {r:rowOf(f), n:f.n, town:f.town || ''} : null);
  const i0 = html.indexOf('<main'), i1 = html.lastIndexOf('</main>');
  if (!x || i0 < 0 || i1 < 0) return {p, html};
  const depth = firmPath(f).split('/').filter(Boolean).length, L = linker(depth), r = x.r, town = r[3] || '';
  const ctx = SDFX.makeCtx({root: MODE === 'prod' ? '/' : '../'.repeat(depth), ix: MODE === 'prod' ? '' : 'index.html', asOf: UPD,
    n: r[2], name: r[1], slug: r[0], url: SITE + '/' + firmPath(f), town, townUrl: town && TOWN_PAGED.has(town) ? L(townPath(town)) : null,
    rgi: r[17], nation: FX_NAT[r[4]] || '', reg: REG[FX_NAT[r[4]]] || REG.England, checks: r[6], inc: r[5], web: !!r[15], fee: !!r[16], acc: r[8], llp: r[9] === 'L',
    areas: String(r[13] || '').split(',').filter(Boolean).map(c => AREA[c] || c)}, BENCH.bench);
  ctx.top = (byTown.get(x.town) || []).filter(y => y !== x).slice(0, 5).map(y => ({r: y.tr, name: y.r[1], href: firmHref(BYN[y.n], L), s: y.s, y: Math.floor(y.y)})).filter(y => y.href);
  const scores = {}; for (const m of html.matchAll(/<a class="mini" href="[^"]*?firms\/([^/"]+)\//g)) { const o = bySlug.get(m[1]); if (o) scores[m[1]] = o.s; }
  const t = f.stKey === 'ins' ? `${r[1]}${town ? ', ' + town : ''}: ${f.st.toLowerCase()}, directors and accounts` : `${r[1]}${town ? ', ' + town : ''}: score ${ctx.score}/100, owners and checks`;
  const d = f.stKey === 'ins' ? `${r[1]}${town ? ' in ' + town : ''} is in ${f.st.toLowerCase().replace(/^in /, '')} at Companies House. Insolvency case dates, directors, owners and filed accounts.` : `${r[1]}${town ? ' in ' + town : ''} scores ${ctx.score}/100 on ${NAME}${ctx.tr && ctx.tn ? `, #${ctx.tr} of ${ctx.tn.toLocaleString('en-GB')} firms in ${town}` : ''}. Owners, accounts, borrowing, website and register checks from Companies House.`;
  return {p, html, i0, i1, ctx, scores, title:esc(t + ' | ' + NAME), desc:esc(d)};
};
// lay out every static firm page: in worker threads (one per CPU; FX_WORKERS sets how many, 0 runs it in this thread)
async function fxPool(firms) {
  const t0 = performance.now(), n = +(process.env.FX_WORKERS ?? (os.availableParallelism ? os.availableParallelism() : os.cpus().length));
  if (!n) { const lay = makeLayout(FX_SRC, FXBIND_SRC); for (const f of firms) { const j = fxJob(firmPage(f), f); put(j.p, j.ctx ? lay(j) : j.html); } return; }
  const ws = Array.from({length:Math.min(n, 8)}, () => new Worker(path.join(ENG, 'src', 'fx-worker.mjs'), {workerData:{fxSrc:FX_SRC, fxbind:FXBIND_SRC}}));
  let next = 0, sent = 0, got = 0;
  await new Promise((res, rej) => {
    const feed = w => { while (next < firms.length) { const f = firms[next++], j = fxJob(firmPage(f), f); if (!j.ctx) { put(j.p, j.html); continue; } sent++; w.postMessage(j); return; } if (got === sent) res(); };
    for (const w of ws) { w.on('message', ({p, out}) => { put(p, out); got++; feed(w); }); w.on('error', rej); feed(w); feed(w); }
  });
  await Promise.all(ws.map(w => w.terminate()));
  if (process.env.FX_PROF) console.log(`firm pages: ${firms.length} in ${((performance.now() - t0) / 1000).toFixed(0)}s with ${ws.length} workers`);
}
put('assets/site.css', CSS);
put('assets/icon.svg', monogram());
put('assets/dir.js', asset('dir.js'));
put('assets/home.js', asset('home.js'));
if (CFG.calc) put('assets/calc.js', asset('calc.js'));
put('assets/rk.js', asset('rk.js'));
put('assets/trends.js', asset('trends.js'));
put('assets/trends.json', JSON.stringify(trendsData(linker(1))));
// directory data: one row per live firm, most useful first
const rowOf = f => [hasPage(f) ? f.slug : '', f.nm, f.n, f.town, NAT[f.nation], f.inc || '', f.sc, f.stKey, f.accR, isLLP(f) ? 'L' : 'C', f.pc,
  [...(f.prev || []).map(x => x.name), ...f.own.map(o => o.name), f.web ? f.web.host : ''].join(' ').toLowerCase(), iconOf(f), f.web && f.web.areas ? f.web.areas.join(',') : '', f.emp ?? '', f.web ? f.web.host : '', f.web && f.web.acc && f.web.acc.length ? 1 : 0, f.region ? REGIONS.indexOf(f.region) : -1, f.web && f.web.tel ? fmtTel(f.web.tel) : f.cqc && f.cqc.tel ? fmtTel(f.cqc.tel) : ''];
// ---------- where firms are: postcode sector centres (ONS Postcode Directory), and each town's middle from its firms ----------
const GEO = JSON.parse(fs.readFileSync(path.join(ENG, 'src', 'geo.json'), 'utf8'));
const pcLL = pc => { const m = String(pc || '').toUpperCase().replace(/\s+/g, '').match(/^([A-Z]{1,2}\d[A-Z\d]?)(\d)[A-Z]{2}$/); return m ? GEO.s[m[1] + ' ' + m[2]] || GEO.o[m[1]] || null : null; };
const midOf = a => { const v = [...a].sort((x, y) => x - y); return v[v.length >> 1]; };
const TOWN_LL = {}; for (const [t, list] of TOWN_LIST) { const p = list.map(f => pcLL(f.pc)).filter(Boolean); if (p.length) TOWN_LL[t] = [midOf(p.map(x => x[0])), midOf(p.map(x => x[1]))]; }
put('assets/geo.json', JSON.stringify({s:GEO.s, o:GEO.o, t:{...GEO.t, ...TOWN_LL}}));
const ROWS = RANKED.map(rowOf);
put('assets/firms.json', JSON.stringify(ROWS));
// the ${NAME} Score, town and UK ranks, and benchmarks (src/bench.mjs)
const BENCH = benchBuild(ROWS, ISO);
put('assets/bench.json', JSON.stringify(BENCH.bench));
put('index.html', home());
{ const dir = directory(); put('directory/index.html', dir); put('search/index.html', searchFrom(dir, {L:linker(1), SITE, MODE, ex:[RANKED[0] && RANKED[0].nm.split(' ')[0], 'Manchester', RANKED[3] && RANKED[3].n, 'Leeds', 'Cardiff'].filter(Boolean)})); }
put('about/index.html', aboutPage());
put('⟪townslug⟫/index.html', townsIndex());
put('changes/index.html', changesPage());
put('insights/index.html', insightsPage());
put('assets/dash.json', JSON.stringify(dashData()));
put('assets/dash.js', asset('dash.js'));
put('regions/index.html', regionsHub());
for (const r of REG_ON) put(regPath(r) + 'index.html', regionPage(r));
put('rankings/index.html', rankingsPage());
put('consolidation/index.html', ownershipPage());
put('borrowing/index.html', borrowingPage());
if (T_ON) { put('tenders/index.html', tendersPage()); put('tenders/awarded/index.html', awardedPage());
  for (const t of T_ALL) put(tPath(t) + 'index.html', tenderPage(t));
  for (const a of T_AWD) put(aPath(a) + 'index.html', awardPage(a)); }
if (CFG.calc) put('calculator/index.html', calculatorPage());
put('api/index.html', apiPage());
for (const m of EDITIONS) put(idxPath(m) + 'index.html', indexPage(m));
put('assets/pages.json', JSON.stringify(pagesIndex()));
put('data/index.html', dataHub());
for (const x of DATASETS) put(dataPath(x.s) + 'index.html', dataPage(x));
put('explorer/index.html', explorerPage());
put('assets/explore.json', JSON.stringify(exploreData()));
put('assets/explore.js', asset('explore.js'));
put('assets/cols.js', asset('cols.js'));
if (DYN) {
  const sh = Array.from({length: SHARDS}, () => ({}));
  for (const f of [...LIVE, ...INSV]) if (!hasPage(f)) sh[shardOf(f.n)][f.n] = dynData(f);
  sh.forEach((m, i) => put(`assets/fd/${i}.json`, JSON.stringify(m)));
  put('firm/index.html', dynFirmPage());
  put('assets/firm.js', asset('fx.js') + '\n' + asset('firm.js'));
}
for (const t of TOWN_PAGED) put(townPath(t) + 'index.html', townPage(t));
{ const ONLY = process.env.FX_ONLY, LIM = +(process.env.FIRM_LIMIT || 0); // for profiling: one firm, or the first N
  let firms = F.filter(f => hasPage(f) && (!ONLY || f.n === ONLY)); if (LIM) firms = firms.slice(0, LIM);
  await fxPool(firms); }
if (MODE === 'prod') {
  for (const f of F) if (hasPage(f) && hasBadge(f)) { const a = {brand:f.nm, sc:f.sc, min:BADGE_MIN, month:BADGE_MONTH}; put('badge/' + f.slug + '.svg', badgeBar(a)); put('badge/' + f.slug + '-seal.svg', badgeSeal(a)); }
  const urls = ['', 'directory/', 'insights/', ...(CFG.calc ? ['calculator/'] : []), 'regions/', ...REG_ON.map(regPath), 'rankings/', 'consolidation/', 'borrowing/', ...(T_ON ? ['tenders/', 'tenders/awarded/', ...T_OPEN.map(tPath), ...T_AWD.filter(awardRich).map(aPath)] : []), ...EDITIONS.map(idxPath), 'api/', 'explorer/', 'data/', ...DATASETS.map(x => dataPath(x.s)), '⟪townslug⟫/', 'changes/', 'about/', ...[...TOWN_PAGED].filter(t => !thinTown(t)).map(townPath), ...RANKED.filter(f => hasPage(f) && !thinFirm(f)).map(firmPath)];
  put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}/${u}</loc><lastmod>${ISO}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  put('robots.txt', NOINDEX ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  put('404.html', page({p:'404.html', depth:0, title:'Page not found', desc:'This page does not exist.', active:'', robots:'noindex', site:true, body:`<section class="gh"><div class="wrap"><h1>Page not found</h1><p class="lede">Try the <a href="/directory/">directory</a> or <a href="/⟪townslug⟫/">⟪pros⟫ by town</a>.</p></div></section>`}));
}
const nPages = fs.readdirSync(OUT, {recursive:true}).filter(f => f.endsWith('.html')).length;
const nFiles = fs.readdirSync(OUT, {recursive:true}).filter(f => fs.statSync(path.join(OUT, f)).isFile()).length;
console.log(`${CFG.id} ${MODE}: wrote ${nPages} pages (${nFiles} files) to ${OUT}/ from ${F.length} firms, ${LIVE.length} live, ${TOWN_PAGED.size} town pages${MODE === 'prod' && DYN ? `; ${gb(LIVE.length - PAGED.size)} firms use the data-driven page (file cap ${gb(FILE_CAP)})` : ''}`);
if (MODE === 'prod' && nFiles > FILE_CAP) console.warn(`warning: ${nFiles} files is over the file cap of ${FILE_CAP}`);
