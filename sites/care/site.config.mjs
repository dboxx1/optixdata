// SocialCareData: UK residential care providers (children's homes and other residential care), sister site of CareOptix.
import { accreditations, services } from '../_shared.mjs';

const OFSTED = ['Ofsted', 'https://reports.ofsted.gov.uk/', 'Ofsted, which registers and inspects children’s homes in England'];

export default {
  id: 'care', name: 'SocialCareData', slug: 'socialcaredata', url: 'https://socialcaredata.uk', email: 'hello@socialcaredata.uk',
  optix: 'CareOptix', optixUrl: 'https://careoptix.co.uk', color: '#2563EB',
  live: true, // live since 17 Dec 2026: indexable on its own domain (thin firm and town pages stay noindex)
  // public tenders in this industry, by CPV code prefix: social work and care services (853)
  cpv: ['853'],

  // who's in: residential care codes, plus names that say children's home or residential care (with a care code, or none)
  match: {
    sic: ['87900', '87200'],
    name: /\bCHILDREN'?S? (HOMES?|RESIDENTIAL|CARE)\b|\bRESIDENTIAL (CHILD ?CARE|CARE)\b|\bCARE HOMES?\b/,
    nameSic: ['87100', '87200', '87300', '87900', '88100', '88990'],
    nameWords: ['children’s home', 'residential care', 'care home'],
  },
  sic: {'87900': 'Other residential care activities', '87200': 'Residential care for learning difficulties, mental health and substance abuse', '87300': 'Residential care for the elderly and disabled', '87100': 'Residential nursing care', '88100': 'Social work without accommodation for the elderly and disabled', '88990': 'Other social work activities without accommodation'},
  words: {hire: 'choose', yard: 'home', firm: 'residential care provider', firms: 'residential care providers', pro: 'care provider', pros: 'care providers', sector: 'residential care', townslug: 'care-providers-in', nameRefers: 'children’s or residential care', work: 'care services',
    skip: ['care', 'cares', 'home', 'homes', 'children', 'childrens', 'residential', 'services', 'support', 'group', 'healthcare', 'living']},
  nameRe: /\bCHILDREN|\bCARE\b|\bRESIDENTIAL\b/i,
  nameGroups: [['Children’s or young people', /\bCHILDREN|\bYOUNG PEOPLE\b|\bYOUTH\b/i], ['Care', /\bCARE\b/i], ['Homes or living', /\bHOMES?\b|\bLIVING\b/i]],

  // who registers and inspects homes, by nation
  reg: {England: OFSTED, Wales: ['Care Inspectorate Wales', 'https://www.careinspectorate.wales/', 'Care Inspectorate Wales'], Scotland: ['the Care Inspectorate', 'https://www.careinspectorate.com/', 'the Care Inspectorate'], 'Northern Ireland': ['RQIA', 'https://www.rqia.org.uk/', 'RQIA, the Regulation and Quality Improvement Authority']},
  ...accreditations({
    ofsted: ['Ofsted', /\bofsted\b/i], cqc: ['CQC', /\bCQC\b|care quality commission/i], ciw: ['Care Inspectorate Wales', /care inspectorate wales|arolygiaeth gofal/i],
    careinsp: ['Care Inspectorate', /\bcare inspectorate\b(?! wales)/i], rqia: ['RQIA', /\bRQIA\b/i], icha: ['ICHA member', /\bICHA\b|independent children'?s homes association/i],
  }, ['iip', 'iso', 'cyber']),
  keyAcc: ['ofsted', 'Name Ofsted on their site'],
  ...services({
    children: ['Children’s homes', /children'?s homes?|residential child ?care/], emotional: ['Emotional and behavioural needs', /emotional (and|&) behaviou?ral|\bEBD\b|\bSEMH\b/i],
    disabilities: ['Learning disabilities and autism', /learning disabilit|autis/], mental: ['Mental health', /mental health/], solo: ['Solo and dual placements', /solo placements?|single occupancy|dual placements?/],
    supported: ['16+ supported accommodation', /supported accommodation|semi-?independent|16 ?\+|leaving care/], fostering: ['Fostering', /foster/], education: ['Education and schools', /school|education/],
    therapy: ['Therapeutic care', /therap/], adult: ['Adult residential care', /adult (services|residential|care)|supported living/], elderly: ['Older people and dementia', /dementia|elderly|older (people|adults)/],
    nursing: ['Nursing care', /nursing (home|care)/], respite: ['Short breaks and respite', /respite|short breaks?/],
  }),
  naics: null,

  check: {
    lead: 'Care providers have to be registered: in England with Ofsted (children’s homes) or the Care Quality Commission (adult care), in Wales with Care Inspectorate Wales, in Scotland with the Care Inspectorate and in Northern Ireland with RQIA. Companies House doesn’t show registration or inspection ratings.',
    ask: 'Look up each of its homes with <a href="{regUrl}" rel="noopener">{reg} ↗</a> for the latest inspection report and rating, and ask to see the home’s statement of purpose.',
    note: 'SocialCareData will add each home’s registration and latest rating as a check when it adds the regulators’ own data.',
    home: 'Care providers have to be registered with the care regulator in each nation, and Companies House doesn’t show registration or inspection ratings. Before you place anyone, look up the home’s latest inspection report with Ofsted or the CQC (England), Care Inspectorate Wales, the Care Inspectorate (Scotland) or RQIA (Northern Ireland).',
    tips: ['Check the home’s latest inspection report and rating with <a href="{regUrl}" rel="noopener">{reg}</a>.', 'Ask for the home’s statement of purpose and who its registered manager is.', 'Ask how placements are matched, and about staffing, training and education.', 'Visit before agreeing a placement.'],
    qa: 'Check the home’s registration and latest inspection report with {regLong}, and ask for its statement of purpose. The company record here shows who owns the provider and whether its filings are on time.',
  },
  about: {
    limits: 'Companies House doesn’t say whether a provider is registered with a care regulator or how its homes are rated, and a business code is chosen by the firm itself, so SocialCareData never describes a provider as registered, rated or approved. Check each home with Ofsted or the CQC in England, Care Inspectorate Wales, the Care Inspectorate in Scotland or RQIA in Northern Ireland.',
    gapFix: 'Adding the regulators’ own provider lists will fill some of these gaps and show which providers run children’s homes.',
  },
  soon: 'Ofsted and CQC ratings',
  optixTag: 'websites and marketing for care providers',
  optixCard: ['Websites for care providers', 'CareOptix builds websites, SEO and AI search visibility for children’s homes and care providers.', 'Get a website, SEO and AI search for your homes with CareOptix', 'web design, SEO and marketing for children’s homes and care providers'],
  apiQs: ['Which care providers in Leeds changed owner this year?', 'Which children’s home providers in the North West were bought by a group?', 'Which care providers in Wales have the most staff?', 'Which residential care providers were set up in the last year?'],
  borrowEg: 'a bank or specialist lender for the homes themselves, or a landlord for a property or rent deposit',
  crawl: {domainWords: ['care', 'carehomes', 'childcare'], skipWords: ['care', 'homes', 'home', 'children', 'childrens', 'residential', 'services', 'support', 'group', 'healthcare', 'living'], pageWord: /care|children|residential/},
};
