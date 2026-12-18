// SecurityData: UK security companies (guarding, door supervision, events, patrols), sister site of SecureOptix.
import { allNations, accreditations, services } from '../_shared.mjs';

const SIA_ACS = 'https://www.services.sia.homeoffice.gov.uk/Pages/acs-roac.aspx';
const SIA_LICENCE = 'https://www.gov.uk/check-a-private-security-licence';

export default {
  id: 'secure', name: 'SecurityData', slug: 'securitydata', url: 'https://securitydata.uk', email: 'hello@securitydata.uk',
  optix: 'SecureOptix', optixUrl: 'https://secureoptix.co.uk', color: '#1e3a8a',
  live: true, // live since 17 Dec 2026: indexable on its own domain (thin firm and town pages stay noindex)
  // public tenders in this industry, by CPV code prefix: security and guarding services (7971), repair of security equipment (5061), alarm installation (45312)
  cpv: ['7971', '5061', '45312'],

  // private security by code; guarding names only with a security, staffing or general services code (or none),
  // which keeps out cyber security and IT firms
  match: {
    sic: ['80100'],
    name: /\bSECURITY (SERVICES|SOLUTIONS|GUARDING|GROUP|PATROLS?|MANAGEMENT|PERSONNEL|STAFF)\b|\bGUARDING\b|\bDOOR SUPERVISORS?\b|\bSTEWARDING\b|\bCLOSE PROTECTION\b/,
    nameSic: ['78109', '78200', '80100', '80200', '80300', '74909', '82990', '96090'],
    nameWords: ['security services', 'guarding', 'door supervisors'],
  },
  sic: {'80100': 'Private security activities', '80200': 'Security systems service activities', '80300': 'Investigation activities'},
  words: {yard: 'branch', yards: 'branches', firm: 'security company', firms: 'security companies', pro: 'security company', pros: 'security companies', sector: 'security', townslug: 'security-companies-in', nameRefers: 'security', work: 'security services',
    skip: ['security', 'secure', 'guarding', 'services', 'solutions', 'group', 'protection', 'management', 'patrol', 'patrols']},
  nameRe: /\bSECURITY\b|\bGUARDING\b/i,
  nameGroups: [['Security', /\bSECURITY\b/i], ['Guarding or protection', /\bGUARD|\bPROTECTION\b/i], ['Secure', /\bSECURE\b/i]],

  // the SIA licenses front-line staff across the UK and runs the voluntary Approved Contractor Scheme for companies
  reg: allNations(['the SIA', SIA_ACS, 'the Security Industry Authority (SIA)']),
  card: ['SIA licence', SIA_LICENCE, 'the SIA register of licence holders'],
  ...accreditations({
    acs: ['SIA Approved Contractor', /approved contractor|\bACS\b/], nsi: ['NSI', /\bNSI\b|national security inspectorate/], ssaib: ['SSAIB', /\bSSAIB\b/i],
    bsia: ['BSIA member', /\bBSIA\b|british security industry association/i], bs7858: ['BS 7858 screening', /\bBS ?7858\b/i],
  }, ['iso', 'chas', 'safecontractor', 'constructionline', 'lw']),
  keyAcc: ['acs', 'Name SIA approval on their site'],
  ...services({
    guarding: ['Manned guarding', /manned guarding|security (officers?|guards?)|static guard/], door: ['Door supervision', /door supervis|door staff|bouncer/], events: ['Event security and stewarding', /event|steward|festival/],
    mobile: ['Mobile patrols', /mobile patrol|patrol/], keyholding: ['Keyholding and alarm response', /keyholding|key holding|alarm response/], cctv: ['CCTV monitoring', /cctv|remote monitoring/],
    retail: ['Retail security', /retail|store detective|loss prevention/], construction: ['Construction site security', /construction site|site security/], closeprotection: ['Close protection', /close protection|bodyguard/],
    concierge: ['Concierge and reception', /concierge|reception/], dogs: ['Security dogs', /dog/], vacant: ['Vacant property', /vacant property|void property|empty property/],
    systems: ['Alarms and access control', /intruder alarm|access control/], investigations: ['Investigations', /investigat/], fire: ['Fire marshals', /fire marshal|fire warden/],
  }),
  naics: {sic: '80100', naics: '561612', description: 'Security guards and patrol services'},

  check: {
    lead: 'Security officers, door supervisors and other front-line staff need a licence from the Security Industry Authority (SIA). Companies can choose to join the SIA’s Approved Contractor Scheme, and Companies House doesn’t say whether a firm has.',
    ask: `Check whether it’s on the <a href="{regUrl}" rel="noopener">SIA register of approved contractors ↗</a>, and check the licence of each officer on site on the <a href="${SIA_LICENCE}" rel="noopener">SIA register of licence holders</a>. Ask for proof of public liability insurance and how staff are screened.`,
    note: 'SecurityData will add SIA approved contractor status as a check when it adds the SIA’s register.',
    home: 'Front-line security staff need an SIA licence, and companies can join the SIA’s Approved Contractor Scheme. Companies House doesn’t show either, so before you hire a security company, check the SIA’s registers of approved contractors and licence holders.',
    tips: ['Check the company on the <a href="{regUrl}" rel="noopener">SIA register of approved contractors</a>.', `Check each officer’s licence on the <a href="${SIA_LICENCE}" rel="noopener">SIA register of licence holders</a>.`, 'Ask how staff are screened and trained, and for proof of insurance.', 'Agree assignment instructions, hours and rates in writing.'],
    qa: 'Check the company on the SIA register of approved contractors, and each officer’s licence on the SIA register of licence holders. The company record here shows who owns the firm and whether its filings are on time.',
  },
  about: {
    limits: 'Companies House doesn’t say whether a company is an SIA approved contractor or whether its staff are licensed, and a business code is chosen by the firm itself, so SecurityData never describes a firm as approved or licensed. Check the SIA’s registers of approved contractors and licence holders.',
    gapFix: 'Adding the SIA register of approved contractors will fill some of these gaps.',
  },
  soon: 'SIA approved contractor data',
  optixTag: 'websites and marketing for security companies',
  optixCard: ['Websites for security companies', 'SecureOptix builds websites, SEO and AI search visibility for security and guarding companies.', 'Get a website, SEO and AI search for your firm with SecureOptix', 'web design, SEO and marketing for security companies'],
  apiQs: ['Which security companies in Leeds changed owner this year?', 'Which SIA-approved security companies in the North West do events?', 'Which security companies in Wales have the most staff?', 'Which security companies were bought by a company in November?'],
  borrowEg: 'an invoice finance company against money owed by clients, or a landlord for an office or rent deposit',
  crawl: {domainWords: ['security', 'securityservices', 'guarding'], skipWords: ['security', 'secure', 'guarding', 'services', 'solutions', 'group', 'protection', 'management', 'uk'], pageWord: /secur|guard/},
};
