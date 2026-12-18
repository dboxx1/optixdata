// RecruiterData: UK recruitment and staffing agencies, sister site of AgencyOptix.
import { allNations, accreditations, services } from '../_shared.mjs';

const FWA = ['the Fair Work Agency', 'https://www.gov.uk/government/organisations/fair-work-agency', 'the Fair Work Agency, which enforces the rules for employment agencies'];
const GANGMASTER = 'https://www.gov.uk/government/publications/how-to-check-if-a-labour-provider-has-a-gangmasters-licence/how-to-check-if-a-labour-provider-has-a-gangmasters-licence';

export default {
  id: 'agency', name: 'RecruiterData', slug: 'recruiterdata', url: 'https://recruiterdata.uk', email: 'hello@recruiterdata.uk',
  optix: 'AgencyOptix', optixUrl: 'https://agencyoptix.co.uk', color: '#a855f7',
  live: true, // live since 17 Dec 2026: indexable on its own domain (thin firm and town pages stay noindex)
  // public tenders in this industry, by CPV code prefix: recruitment and supply of staff (796)
  cpv: ['796'],

  // temporary staffing agencies by code, plus recruitment names with an agency or HR code (or none)
  match: {
    sic: ['78200'],
    name: /\bRECRUIT(MENT|ING|ERS?)\b|\bSTAFFING\b|\bPERSONNEL\b|\bRESOURCING\b|\bEMPLOYMENT AGENCY\b/,
    nameSic: ['78101', '78109', '78200', '78300', '70229', '74909', '82990'],
    nameWords: ['recruitment', 'staffing', 'personnel', 'resourcing'],
  },
  sic: {'78200': 'Temporary employment agency activities', '78109': 'Other activities of employment placement agencies', '78300': 'Other human resources provision', '78101': 'Casting activities'},
  words: {hire: 'use', yard: 'branch', yards: 'branches', firm: 'recruitment agency', firms: 'recruitment agencies', pro: 'recruiter', pros: 'recruiters', sector: 'recruitment', townslug: 'recruitment-agencies-in', nameRefers: 'recruitment or staffing', work: 'recruitment',
    skip: ['recruitment', 'recruit', 'staffing', 'personnel', 'resourcing', 'solutions', 'services', 'group', 'agency', 'talent', 'people']},
  nameRe: /\bRECRUIT|\bSTAFFING\b|\bPERSONNEL\b|\bRESOURCING\b/i,
  nameGroups: [['Recruitment', /\bRECRUIT/i], ['Staffing or personnel', /\bSTAFF|\bPERSONNEL\b/i], ['Resourcing or talent', /\bRESOURC|\bTALENT\b/i]],
  notFirm: /\b(ASSOCIATION|SOCIETY|BENEVOLENT|SOFTWARE|INDEMNITY|INSURANCE|FUND|CHARITY|CLUB|FEDERATION|INSTITUTE|CONFEDERATION)\b/i,

  // agencies aren't licensed (except gangmasters); the Fair Work Agency enforces the rules in Great Britain
  reg: {...allNations(FWA), 'Northern Ireland': ['the Department for the Economy', 'https://www.economy-ni.gov.uk/', 'the Department for the Economy’s Employment Agency Inspectorate']},
  ...accreditations({
    rec: ['REC member', /\bREC\b|Recruitment (and|&) Employment Confederation/], apsco: ['APSCo member', /\bAPSCo\b/i],
    gangmaster: ['Gangmaster’s licence', /gangmasters?\b|\bGLAA\b|labour abuse authority/i], alp: ['ALP member', /association of labour providers/i],
  }, ['iip', 'iso', 'cyber', 'safecontractor', 'chas', 'lw']),
  keyAcc: ['rec', 'Name the REC on their site'],
  ...services({
    industrial: ['Industrial and warehouse', /industrial|warehouse|logistics|manufactur/], driving: ['Drivers', /driver|driving|hgv/], construction: ['Construction', /construction/],
    healthcare: ['Healthcare and nursing', /healthcare|nursing|nurses?\b|medical/], social: ['Social care', /social care|care workers?|support workers?/], education: ['Education and teaching', /education|teach|school/],
    it: ['IT and technology', /\bit\b|technology|tech\b|software|digital/], finance: ['Accounting and finance', /accountan|finance|financial/], office: ['Office and admin', /office|admin|secretar/],
    engineering: ['Engineering', /engineer/], hospitality: ['Hospitality and catering', /hospitality|catering|chef/], legal: ['Legal', /\blegal\b/], sales: ['Sales and marketing', /sales|marketing/],
    executive: ['Executive search', /executive search|headhunt/], temporary: ['Temporary staffing', /temporary|temp\b|temps\b|contract staff/], rpo: ['RPO and managed services', /\brpo\b|managed service|msp\b/],
  }),
  naics: {sic: '78200', naics: '561320', description: 'Temporary help services'},

  check: {
    lead: 'Most recruitment agencies don’t need a licence, and Companies House doesn’t say how an agency treats its candidates and workers.',
    ask: `Agencies supplying workers in agriculture, horticulture, shellfish gathering or food processing and packaging need a gangmaster’s licence: <a href="${GANGMASTER}" rel="noopener">check the public register ↗</a>. Ask whether it’s a member of the REC or APSCo, what it charges and how temporary workers are paid.`,
    note: '',
    home: 'Most recruitment agencies don’t need a licence, and Companies House doesn’t say how an agency treats its candidates and workers. Labour providers in farming, food processing and shellfish gathering need a gangmaster’s licence; for the rest, ask whether the agency is a member of the REC or APSCo.',
    tips: ['Ask whether it’s a member of the <a href="https://www.rec.uk.com/" rel="noopener">REC</a> or <a href="https://www.apsco.org/" rel="noopener">APSCo</a>.', 'Agree its fees, rebate period and terms in writing before you take on a candidate.', 'For temporary workers, ask how pay, holiday pay and right to work checks are handled.', `Check the <a href="${GANGMASTER}" rel="noopener">gangmaster’s licence</a> of any labour provider for farming or food work.`],
    qa: 'Ask whether it’s a member of the REC or APSCo and agree its terms in writing. Employment agencies are overseen by {regLong}. The company record here shows who owns the agency and whether its filings are on time.',
  },
  about: {
    limits: 'Most recruitment agencies don’t need a licence, and Companies House doesn’t say how an agency treats candidates and workers. A business code is chosen by the firm itself, so RecruiterData never describes an agency as licensed or approved. Labour providers in farming, food processing and shellfish gathering need a gangmaster’s licence, which you can check on the public register.',
    gapFix: 'Adding the public register of gangmaster’s licences will fill some of these gaps.',
  },
  soon: 'Gangmaster licence data',
  optixTag: 'websites and marketing for recruitment agencies',
  optixCard: ['Websites for recruitment agencies', 'AgencyOptix builds websites, SEO and AI search visibility for recruitment and staffing agencies.', 'Get a website, SEO and AI search for your agency with AgencyOptix', 'web design, SEO and marketing for recruitment and staffing agencies'],
  apiQs: ['Which recruitment agencies in Leeds changed owner this year?', 'Which REC-named agencies in the North West supply drivers?', 'Which recruitment agencies in Wales have the most staff?', 'Which staffing agencies were bought by a company in November?'],
  borrowEg: 'an invoice finance company against money owed by clients, or a landlord for an office or rent deposit',
  crawl: {domainWords: ['recruitment', 'staffing', 'personnel'], skipWords: ['recruitment', 'recruit', 'staffing', 'personnel', 'resourcing', 'solutions', 'services', 'group', 'agency', 'uk'], pageWord: /recruit|staff|personnel|resourc/},
};
