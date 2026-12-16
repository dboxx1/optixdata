// ScaffoldData, expressed as an engine config. Used by test/parity.sh to prove the shared engine reproduces
// ScaffoldData's own build exactly (same data in, same site out). Its wording comes verbatim from ScaffoldData's
// build.mjs (scaffold.terms.json), so it doesn't use the default wording in engine/config.mjs.
import fs from 'node:fs';
import calc from './scaffold.calc.mjs';
import areas from './scaffold.areas.mjs';

const terms = JSON.parse(fs.readFileSync(new URL('./scaffold.terms.json', import.meta.url), 'utf8'));
const NASC = ['NASC', 'https://nasc.org.uk/', 'NASC, the scaffolding trade body'];
const CISRS = ['CISRS', 'https://cisrs.org.uk/', 'CISRS, the scaffolder card scheme'];

export default {
  id: 'scaffold', name: 'ScaffoldData', slug: 'scaffolddata', url: 'https://scaffolddata.co.uk', email: 'hello@scaffolddata.co.uk',
  optix: 'ScaffoldOptix', optixUrl: 'https://scaffoldoptix.co.uk', color: '#EA580C',
  match: {sic: ['43991'], name: /\bSCAFFOLD(S|ING|ERS?)?\b/},
  sic: {'43991': 'Scaffold erection'},
  reg: {England: NASC, Wales: NASC, Scotland: NASC, 'Northern Ireland': NASC},
  card: CISRS,
  accn: {nasc: 'NASC member', cisrs: 'CISRS cards', chas: 'CHAS', safecontractor: 'SafeContractor', constructionline: 'Constructionline', smas: 'SMAS Worksafe', acclaim: 'Acclaim', pasma: 'PASMA', iso: 'ISO certified'},
  keyAcc: ['nasc', 'Name NASC on their site'],
  notFirm: /\b(ASSOCIATION|SOCIETY|BENEVOLENT|SOFTWARE|INDEMNITY|INSURANCE|FUND|CHARITY|CLUB|RECRUITMENT|DESIGNS? SOFTWARE)\b/i,
  nameRe: /\bSCAFFOLD(S|ING|ERS?)?\b/i,
  notBody: /\b(CONFEDERATION|FEDERATION|TRADE ASSOCIATION)\b/i,
  nameGroups: [['Scaffolding', /\bSCAFFOLDING\b/i], ['Scaffold or scaffolders', /\bSCAFFOLD(S|ERS?)?\b/i], ['Access', /\bACCESS\b/i]],
  areas,
  naics: {sic: '43991', naics: '238990', description: 'Scaffold erection contractor'},
  calc,
  pageCap: 1e9, live: true,
  apiQs: ['Which scaffolding firms in Leeds changed owner this year?', 'Which NASC-named scaffolders in the North West do temporary roofs?', 'Which scaffolders in Wales have the most staff?', 'Which scaffolding firms were bought by a company in November?'],
  t: terms,
};
