// FacilitiesData: UK facilities management companies, sister site of FacilityOptix.
import { allNations, accreditations, services } from '../_shared.mjs';

export default {
  id: 'facility', name: 'FacilitiesData', slug: 'facilitiesdata', url: 'https://facilitiesdata.uk', email: 'hello@facilitiesdata.uk',
  optix: 'FacilityOptix', optixUrl: 'https://facilityoptix.co.uk', color: '#b45309',
  live: true, // live since 17 Dec 2026: indexable on its own domain (thin firm and town pages stay noindex)
  // public tenders in this industry, by CPV code prefix: building and facilities management (79993), repair and maintenance of building installations (507)
  cpv: ['79993', '507'],

  match: {
    sic: ['81100'],
    name: /\bFACILIT(Y|IES) (MANAGEMENT|SERVICES|SOLUTIONS|MAINTENANCE|SUPPORT)\b|\bFM (SERVICES|SOLUTIONS|GROUP)\b/,
    nameSic: null,
    nameWords: ['facilities management', 'facility services', 'FM services'],
  },
  sic: {'81100': 'Combined facilities support activities', '43210': 'Electrical installation', '43220': 'Plumbing, heat and air-conditioning installation'},
  words: {yard: 'branch', yards: 'branches', firm: 'facilities management company', firms: 'facilities management companies', pro: 'FM provider', pros: 'FM providers', sector: 'facilities management', townslug: 'facilities-management-in', nameRefers: 'facilities management', work: 'FM services',
    skip: ['facilities', 'facility', 'management', 'fm', 'services', 'group', 'solutions', 'maintenance', 'property']},
  t: {a_pro: 'an FM provider'},
  nameRe: /\bFACILIT(Y|IES)\b|\bFM\b/i,
  nameGroups: [['Facilities or facility', /\bFACILIT(Y|IES)\b/i], ['FM', /\bFM\b/i], ['Maintenance', /\bMAINTENANCE\b/i]],

  // FM isn't licensed: IWFM is the professional body
  reg: allNations(['IWFM', 'https://www.iwfm.org.uk/', 'IWFM, the Institute of Workplace and Facilities Management']),
  ...accreditations({
    iwfm: ['IWFM', /\bIWFM\b|\bBIFM\b|institute of workplace (and|&) facilities management/i], iso41001: ['ISO 41001', /\bISO ?41001\b/i],
    gassafe: ['Gas Safe registered', /gas safe/i], niceic: ['NICEIC', /\bNICEIC\b/i], bafe: ['BAFE', /\bBAFE\b/i], sfg20: ['SFG20', /\bSFG ?20\b/i],
  }, ['iso', 'chas', 'safecontractor', 'constructionline', 'smas', 'lw']),
  keyAcc: ['chas', 'Name CHAS on their site'],
  ...services({
    hard: ['Hard FM', /hard (fm|services)/], soft: ['Soft FM', /soft (fm|services)/], planned: ['Planned maintenance', /planned (preventative )?maintenance|\bppm\b/], reactive: ['Reactive maintenance', /reactive/],
    mande: ['Mechanical and electrical', /mechanical (and|&) electrical|\bm ?& ?e\b/], hvac: ['Heating, ventilation and air conditioning', /hvac|air conditioning|ventilation|heating/],
    cleaning: ['Cleaning', /cleaning/], security: ['Security', /security/], grounds: ['Grounds maintenance', /grounds|landscap/], fire: ['Fire safety', /fire (safety|alarm|protection)/],
    water: ['Water hygiene and legionella', /legionella|water hygiene|water treatment/], helpdesk: ['Helpdesk and CAFM', /helpdesk|cafm/], energy: ['Energy management', /energy (management|efficiency)/],
    pest: ['Pest control', /pest control/], waste: ['Waste management', /waste/], projects: ['Projects and fit-out', /fit[ -]?out|refurbish|projects/],
  }),
  naics: {sic: '81100', naics: '561210', description: 'Facilities support services'},

  check: {
    lead: 'Facilities management companies aren’t licensed, and Companies House doesn’t say whether a firm is competent or insured. Much of the work they manage, like gas, electrics and fire systems, has to be done by qualified engineers.',
    ask: 'Ask for proof of insurance, its health and safety accreditation (such as CHAS, SafeContractor or Constructionline), who carries out gas, electrical and fire safety work and how they’re certified, and whether its managers belong to <a href="{regUrl}" rel="noopener">IWFM ↗</a>.',
    note: '',
    home: 'Facilities management companies aren’t licensed, and Companies House doesn’t say whether a firm is competent or insured. Before you sign a contract, ask for its insurance, its health and safety accreditation and who carries out gas, electrical and fire safety work.',
    tips: ['Ask for proof of public and employer’s liability insurance.', 'Ask for its health and safety accreditation, such as CHAS, SafeContractor or Constructionline.', 'Check that gas work is done by Gas Safe registered engineers.', 'Agree the scope, response times and reporting in a written contract.'],
    qa: 'Ask for proof of insurance, its health and safety accreditation and who carries out gas, electrical and fire safety work. The company record here shows who owns the firm and whether its filings are on time.',
  },
  about: {
    limits: 'Facilities management companies aren’t licensed, and Companies House doesn’t say whether a firm is competent, insured or accredited. A business code is chosen by the firm itself, so FacilitiesData never describes a firm as accredited or approved.',
    gapFix: '',
  },
  soon: 'Accreditation data',
  optixTag: 'websites and marketing for FM companies',
  optixCard: ['Websites for FM companies', 'FacilityOptix builds websites, SEO and AI search visibility for facilities management and maintenance companies.', 'Get a website, SEO and AI search for your firm with FacilityOptix', 'web design, SEO and marketing for facilities management companies'],
  apiQs: ['Which FM companies in Leeds changed owner this year?', 'Which CHAS-named FM providers in the North West do hard FM?', 'Which FM providers in Wales have the most staff?', 'Which facilities management companies were bought by a company in November?'],
  borrowEg: 'an asset finance company for vans and equipment, or a landlord for an office or rent deposit',
  crawl: {domainWords: ['fm', 'facilities', 'facilitiesmanagement'], skipWords: ['facilities', 'facility', 'management', 'fm', 'services', 'group', 'solutions', 'maintenance', 'uk'], pageWord: /facilit|maintenance|\bfm\b/},
};
