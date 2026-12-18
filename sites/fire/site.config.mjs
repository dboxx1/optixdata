// FireData: UK fire safety companies (alarms, extinguishers, sprinklers, fire doors, passive protection and
// risk assessment), sister site of FireOptix. Fire safety has no business code of its own, so firms are found by name.
import { allNations, accreditations, services } from '../_shared.mjs';

export default {
  id: 'fire', name: 'FireData', slug: 'firedata', url: 'https://firedata.uk', email: 'hello@firedata.uk',
  optix: 'FireOptix', optixUrl: 'https://fireoptix.co.uk', color: '#ea580c',
  live: true, // live since 17 Dec 2026: indexable on its own domain (thin firm and town pages stay noindex)
  // public tenders in this industry, by CPV code prefix: firefighting and safety equipment (3511), fire alarms (3162), servicing firefighting equipment (504132), fire protection consultancy (713171), fire-prevention works (45343), fire alarm installation (453121), fire services (75251)
  cpv: ['3511', '3162', '504132', '713171', '45343', '453121', '75251'],

  match: {
    sic: [],
    name: /\bFIRE\s*(&|AND)?\s*(PROTECTION|SAFETY|SECURITY|ALARMS?|SPRINKLERS?|EXTINGUISHERS?|ENGINEERING|SYSTEMS|SOLUTIONS|SERVICES|DOORS?|STOPPING|RISK|SUPPRESSION|PREVENTION|COMPLIANCE|DETECTION|ASSESSMENTS?|CONSULTANTS?|CONSULTANCY|MAINTENANCE|TECHNOLOGY|TECHNOLOGIES)\b|\bFIRE ?PROOFING\b|\bFIRESTOPPING\b/,
    nameSic: null,
    nameWords: ['fire protection', 'fire safety', 'fire alarms', 'fire and security'],
  },
  sic: {'80200': 'Security systems service activities', '43210': 'Electrical installation', '43290': 'Other construction installation', '33190': 'Repair of other equipment', '84250': 'Fire service activities'},
  words: {yard: 'branch', yards: 'branches', firm: 'fire safety company', firms: 'fire safety companies', pro: 'fire safety contractor', pros: 'fire safety contractors', sector: 'fire safety', townslug: 'fire-safety-companies-in', nameRefers: 'fire safety', work: 'fire safety work',
    skip: ['fire', 'safety', 'protection', 'security', 'alarms', 'services', 'systems', 'solutions', 'group', 'engineering']},
  nameRe: /\bFIRE\b/i,
  nameGroups: [['Fire protection', /\bFIRE (&|AND )?PROTECTION\b/i], ['Fire safety', /\bFIRE (&|AND )?SAFETY\b/i], ['Fire and security', /\bFIRE (&|AND) SECURITY\b/i]],

  // fire safety firms aren't licensed: third-party certification schemes are the check; BAFE keeps a register
  reg: allNations(['BAFE', 'https://www.bafe.org.uk/', 'BAFE, the register of third-party certificated fire safety companies']),
  ...accreditations({
    bafe: ['BAFE registered', /\bBAFE\b/i], firas: ['FIRAS certified', /\bFIRAS\b/i], lpcb: ['LPCB', /\bLPCB\b|loss prevention certification board/i], nsi: ['NSI', /\bNSI\b|national security inspectorate/],
    ssaib: ['SSAIB', /\bSSAIB\b/i], fia: ['FIA member', /\bFIA\b|fire industry association/], asfp: ['ASFP member', /\bASFP\b|association for specialist fire protection/i], ife: ['IFE', /\bIFE\b|institution of fire engineers/],
  }, ['chas', 'safecontractor', 'constructionline', 'iso']),
  keyAcc: ['bafe', 'Name BAFE on their site'],
  ...services({
    alarms: ['Fire alarms', /fire alarm|fire detection/], emergency: ['Emergency lighting', /emergency light/], extinguishers: ['Fire extinguishers', /extinguisher/],
    sprinklers: ['Sprinklers and suppression', /sprinkler|suppression|misting/], risk: ['Fire risk assessments', /risk assess/], doors: ['Fire doors', /fire doors?/],
    passive: ['Passive fire protection', /passive fire/], stopping: ['Fire stopping', /fire ?stopping|penetration seal/], dampers: ['Fire dampers', /damper/],
    aov: ['Smoke vents and AOVs', /\baov\b|smoke (vent|control)/], training: ['Fire safety training', /training/], marshal: ['Fire marshals and wardens', /marshal|warden/],
    security: ['Security systems', /intruder|cctv|access control|security system/], risers: ['Dry and wet risers', /riser/], kitchen: ['Kitchen suppression', /kitchen suppression|ansul/], signs: ['Fire safety signs', /signage|safety signs/],
  }),
  naics: null,

  check: {
    lead: 'Fire safety companies don’t need a licence, and Companies House doesn’t say whether a firm is competent. Whoever is responsible for a building has to make sure fire safety work is done by someone competent.',
    ask: 'Ask whether it’s third-party certificated for the work, through <a href="{regUrl}" rel="noopener">BAFE ↗</a>, FIRAS, LPCB, NSI or SSAIB, and ask for proof of insurance and certificates for the work it hands over.',
    note: 'FireData will add BAFE and FIRAS certification as a check when it adds the schemes’ own registers.',
    home: 'Fire safety companies don’t need a licence, and Companies House doesn’t say whether a firm is competent. Before you hire one, ask whether it’s third-party certificated for the work, through BAFE, FIRAS, LPCB, NSI or SSAIB.',
    tips: ['Ask whether it’s third-party certificated for the work, such as <a href="{regUrl}" rel="noopener">BAFE</a> or FIRAS.', 'Ask for proof of public liability and professional indemnity insurance.', 'Get certificates and records for everything installed, serviced or assessed.', 'For a fire risk assessment, ask about the assessor’s qualifications and professional registration.'],
    qa: 'Ask whether it’s third-party certificated for the work through a scheme such as BAFE, FIRAS, LPCB, NSI or SSAIB, and for proof of insurance. The company record here shows who owns the firm and whether its filings are on time.',
  },
  about: {
    limits: 'Fire safety companies don’t need a licence, and Companies House doesn’t say whether a firm is competent or certificated. FireData never describes a firm as certificated or approved: check with BAFE, FIRAS, LPCB, NSI or SSAIB.',
    gapFix: 'Adding the certification schemes’ registers will find firms whose names don’t say fire.',
  },
  soon: 'BAFE and FIRAS registers',
  optixTag: 'websites and marketing for fire safety companies',
  optixCard: ['Websites for fire safety companies', 'FireOptix builds websites, SEO and AI search visibility for fire safety and fire protection companies.', 'Get a website, SEO and AI search for your firm with FireOptix', 'web design, SEO and marketing for fire safety companies'],
  apiQs: ['Which fire safety companies in Leeds changed owner this year?', 'Which BAFE-named fire safety companies in the North West fit fire doors?', 'Which fire safety companies in Wales have the most staff?', 'Which fire protection companies were bought by a company in November?'],
  borrowEg: 'an asset finance company for vans and equipment, or a landlord for premises or a rent deposit',
  crawl: {domainWords: ['fire', 'firesafety', 'fireprotection'], skipWords: ['fire', 'safety', 'protection', 'security', 'alarms', 'services', 'systems', 'solutions', 'group', 'engineering', 'uk'], pageWord: /fire/},
};
