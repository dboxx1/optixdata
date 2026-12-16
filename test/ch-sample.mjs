// Writes a small fake Companies House company file and owners file, with companies that each site should and
// shouldn't keep, then runs tools/ch-pull.mjs on them into a temp folder and checks who landed where.
//   node test/ch-sample.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'chs-'));
const cols = ['CompanyName', ' CompanyNumber', 'RegAddress.CareOf', 'RegAddress.POBox', 'RegAddress.AddressLine1', ' RegAddress.AddressLine2', 'RegAddress.PostTown', 'RegAddress.County', 'RegAddress.Country', 'RegAddress.PostCode', 'CompanyCategory', 'CompanyStatus', 'CountryOfOrigin', 'DissolutionDate', 'IncorporationDate', 'Accounts.AccountRefDay', 'Accounts.AccountRefMonth', 'Accounts.NextDueDate', 'Accounts.LastMadeUpDate', 'Accounts.AccountCategory', 'Returns.NextDueDate', 'Returns.LastMadeUpDate', 'Mortgages.NumMortCharges', 'Mortgages.NumMortOutstanding', 'Mortgages.NumMortPartSatisfied', 'Mortgages.NumMortSatisfied', 'SICCode.SicText_1', 'SICCode.SicText_2', 'SICCode.SicText_3', 'SICCode.SicText_4', 'LimitedPartnerships.NumGenPartners', 'LimitedPartnerships.NumLimPartners', 'URI', 'PreviousName_1.CONDATE', ' PreviousName_1.CompanyName', 'ConfStmtNextDueDate', ' ConfStmtLastMadeUpDate'];
const LTD = 'Private Limited Company', LLP = 'Limited Liability Partnership';
// [name, number, category, sic codes, expected sites]
const rows = [
  ['OAKWOOD CHILDREN\'S HOMES LTD', '10000001', LTD, ['87900 - Other residential care activities n.e.c.'], ['care']],
  ['BRIGHT FUTURES CARE LTD', '10000002', LTD, ['87200 - Residential care activities for learning difficulties, mental health and substance abuse'], ['care']],
  ['SUNNYSIDE CARE HOMES LIMITED', '10000003', LTD, ['87300 - Residential care activities for the elderly and disabled'], ['care']],
  ['CARE HOMES SOFTWARE LTD', '10000004', LTD, ['62012 - Business and domestic software development'], []],
  ['SMITH HAULAGE LTD', '10000010', LTD, ['49410 - Freight transport by road'], ['fleet']],
  ['NORTHERN HAULIERS LLP', 'OC000011', LLP, [], ['fleet']],
  ['QUICK MOVES REMOVALS LTD', '10000012', LTD, ['49420 - Removal services'], ['fleet']],
  ['APEX BUILDING CONTRACTORS LTD', '10000020', LTD, ['41202 - Construction of domestic buildings'], ['build']],
  ['CITY CONSTRUCTION LTD', '10000021', LTD, ['41201 - Construction of commercial buildings'], ['build']],
  ['BUILDERS MERCHANTS SUPPLY LTD', '10000022', LTD, ['46730 - Wholesale of wood, construction materials and sanitary equipment'], []],
  ['GREEN SKIPS LTD', '10000030', LTD, ['38110 - Collection of non-hazardous waste'], ['waste']],
  ['ZERO WASTE RECYCLING LTD', '10000031', LTD, ['46770 - Wholesale of waste and scrap'], ['waste']],
  ['PEOPLE FIRST RECRUITMENT LTD', '10000040', LTD, ['78109 - Other activities of employment placement agencies'], ['agency']],
  ['TEMPS DIRECT LTD', '10000041', LTD, ['78200 - Temporary employment agency activities'], ['agency']],
  ['RECRUITMENT SOFTWARE CO LTD', '10000042', LTD, ['62012 - Business and domestic software development'], []],
  ['SPARKLE CLEANING SERVICES LTD', '10000050', LTD, ['81210 - General cleaning of buildings'], ['clean']],
  ['QUICK DRY CLEANING LTD', '10000051', LTD, ['96010 - Washing and (dry-)cleaning of textile and fur products'], []],
  ['ACME CLEANING LTD', '10000052', LTD, [], ['clean']],
  ['PRIME FACILITIES MANAGEMENT LTD', '10000060', LTD, ['82990 - Other business support service activities n.e.c.'], ['facility']],
  ['TOTAL FM LTD', '10000061', LTD, ['81100 - Combined facilities support activities'], ['facility']],
  ['SAFEGUARD FIRE PROTECTION LTD', '10000070', LTD, ['43290 - Other construction installation'], ['fire']],
  ['REDLINE FIRE & SECURITY LTD', '10000071', LTD, ['80200 - Security systems service activities'], ['fire']],
  ['FIREPLACE WORLD LTD', '10000072', LTD, ['47599 - Retail of furniture, lighting, and similar (not musical instruments or scores) in specialised stores'], []],
  ['HOMELY LETTINGS LTD', '10000080', LTD, ['68310 - Real estate agencies'], ['property']],
  ['KINGS LETTINGS LTD', '10000081', LTD, ['68209 - Other letting and operating of own or leased real estate'], []],
  ['ELM COURT RESIDENTS MANAGEMENT COMPANY LTD', '10000082', LTD, ['68320 - Management of real estate on a fee or contract basis'], []],
  ['SENTINEL SECURITY SERVICES LTD', '10000090', LTD, ['80100 - Private security activities'], ['secure']],
  ['CYBER SECURITY SOLUTIONS LTD', '10000091', LTD, ['62020 - Information technology consultancy activities'], []],
  ['NIGHTWATCH GUARDING LTD', '10000092', LTD, [], ['secure']],
];
const q = v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
const csv = [cols.join(','), ...rows.map(([name, n, cat, sic]) => { const r = Object.fromEntries(cols.map(c => [c.trim(), ''])); Object.assign(r, {CompanyName: name, CompanyNumber: n, CompanyCategory: cat, CompanyStatus: 'Active', IncorporationDate: '01/02/2015', 'RegAddress.AddressLine1': '1 HIGH STREET', 'RegAddress.PostTown': 'LEEDS', 'RegAddress.PostCode': 'LS1 1AA', 'Accounts.AccountCategory': 'MICRO ENTITY', 'Accounts.NextDueDate': '30/09/2027', 'Accounts.LastMadeUpDate': '31/12/2025', ConfStmtNextDueDate: '01/03/2027', ConfStmtLastMadeUpDate: '15/02/2026', 'Mortgages.NumMortCharges': '0', 'Mortgages.NumMortOutstanding': '0'}); sic.forEach((s, i) => r['SICCode.SicText_' + (i + 1)] = s); return cols.map(c => q(r[c.trim()])).join(','); })].join('\n') + '\n';
fs.writeFileSync(path.join(T, 'companies.csv'), csv);
fs.writeFileSync(path.join(T, 'psc.jsonl'), rows.map(([, n]) => JSON.stringify({company_number: n, data: {kind: 'individual-person-with-significant-control', name: 'Mr Test Owner', natures_of_control: ['ownership-of-shares-75-to-100-percent'], notified_on: '2016-04-06'}})).join('\n') + '\n');
execFileSync('node', [path.join(ROOT, 'tools/ch-pull.mjs'), '--companies', path.join(T, 'companies.csv'), '--psc', path.join(T, 'psc.jsonl')], {env: {...process.env, DATA_ROOT: path.join(T, 'out')}, stdio: ['ignore', 'ignore', 'inherit']});
let bad = 0;
const got = {};
for (const id of fs.readdirSync(path.join(T, 'out'))) for (const f of JSON.parse(fs.readFileSync(path.join(T, 'out', id, 'data', 'firms.json'), 'utf8'))) (got[f.n] ||= []).push(id);
for (const [name, n, , , want] of rows) {
  const have = (got[n] || []).sort().join(',') , exp = [...want].sort().join(',');
  if (have !== exp) { bad++; console.log(`WRONG ${name}: in [${have}], expected [${exp}]`); }
}
const psc = JSON.parse(fs.readFileSync(path.join(T, 'out', 'care', 'data', 'psc.json'), 'utf8'));
if (Object.keys(psc).length !== 3) { bad++; console.log('care owners:', Object.keys(psc)); }
console.log(bad ? `${bad} wrong` : `all ${rows.length} companies sorted correctly into ${fs.readdirSync(path.join(T, 'out')).length} sites`);
fs.rmSync(T, {recursive: true, force: true});
process.exit(bad ? 1 : 0);
