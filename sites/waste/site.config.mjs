// WasteData: UK waste and recycling firms, sister site of WasteOptix.
import { accreditations, services } from '../_shared.mjs';

export default {
  id: 'waste', name: 'WasteData', slug: 'wastedata', url: 'https://wastedata.uk', email: 'hello@wastedata.uk',
  optix: 'WasteOptix', optixUrl: 'https://wasteoptix.co.uk', color: '#00c200',
  live: true, // live since 17 Dec 2026: indexable on its own domain (thin firm and town pages stay noindex)
  // public tenders in this industry, by CPV code prefix: refuse and waste services (905)
  cpv: ['905'],

  match: {
    sic: ['38110', '38120', '38210', '38220', '38320', '39000'],
    name: /\bWASTE\b|\bRECYCLING\b|\bSKIP HIRE\b|\bSKIPS\b/,
    nameSic: null,
    nameWords: ['waste', 'recycling', 'skips'],
  },
  sic: {'38110': 'Collection of non-hazardous waste', '38120': 'Collection of hazardous waste', '38210': 'Treatment and disposal of non-hazardous waste', '38220': 'Treatment and disposal of hazardous waste', '38320': 'Recovery of sorted materials', '39000': 'Remediation and other waste management services', '38310': 'Dismantling of wrecks'},
  words: {yard: 'site', firm: 'waste firm', firms: 'waste firms', pro: 'waste carrier', pros: 'waste carriers', sector: 'waste', townslug: 'waste-firms-in', nameRefers: 'waste or recycling', work: 'waste services',
    skip: ['waste', 'recycling', 'skips', 'skip', 'hire', 'management', 'services', 'group', 'environmental', 'clearance']},
  nameRe: /\bWASTE\b|\bRECYCLING\b|\bSKIPS?\b/i,
  nameGroups: [['Waste', /\bWASTE\b/i], ['Recycling', /\bRECYCLING\b/i], ['Skips', /\bSKIPS?\b/i]],

  // waste carrier, broker and dealer registration, by nation
  reg: {
    England: ['the Environment Agency', 'https://environment.data.gov.uk/public-register/view/search-waste-carriers-brokers', 'the Environment Agency'],
    Wales: ['Natural Resources Wales', 'https://naturalresources.wales/publicregister?lang=en', 'Natural Resources Wales'],
    Scotland: ['SEPA', 'https://www.sepa.org.uk/wastecarriers', 'SEPA, the Scottish Environment Protection Agency'],
    'Northern Ireland': ['NIEA', 'https://www.daera-ni.gov.uk/', 'the Northern Ireland Environment Agency'],
  },
  ...accreditations({
    carrier: ['Waste carrier number shown', /\bCB[DU][LU]?\d{4,}\b|waste carriers? (licen[cs]e|registration) (no|number)/i],
    wamitab: ['WAMITAB', /\bWAMITAB\b/i], esa: ['ESA member', /environmental services association/i], ciwm: ['CIWM', /\bCIWM\b/],
    fors: ['FORS', /\bFORS\b/],
  }, ['iso14001', 'iso', 'chas', 'safecontractor', 'constructionline']),
  keyAcc: ['carrier', 'Show a waste carrier number on their site'],
  ...services({
    skips: ['Skip hire', /skip hire|\bskips?\b/], commercial: ['Commercial waste', /commercial waste|trade waste|business waste/], household: ['House clearance and household waste', /house clearance|household waste|rubbish (removal|clearance)/],
    construction: ['Construction and demolition waste', /construction waste|demolition|muck away|inert/], hazardous: ['Hazardous waste', /hazardous/], clinical: ['Clinical waste', /clinical|sanitary|medical waste/],
    shredding: ['Confidential shredding', /shredding|confidential waste/], grab: ['Grab hire', /grab hire|grab lorr/], recycling: ['Recycling', /recycling/], metals: ['Scrap metal', /scrap metal|metal recycling/],
    weee: ['WEEE and electricals', /\bweee\b|electrical waste|e-?waste/], food: ['Food waste', /food waste/], liquid: ['Liquid waste and tankers', /liquid waste|tanker|septic|cesspit|drainage/],
    roro: ['RoRo containers', /\broro\b|roll[ -]on roll[ -]off/], green: ['Green waste and compost', /green waste|compost|garden waste/],
  }),
  naics: {sic: '38110', naics: '562111', description: 'Solid waste collection'},

  check: {
    lead: 'Anyone who carries, brokers or deals in waste as a business has to be registered with the environmental regulator, but Companies House doesn’t show registrations or permits.',
    ask: 'Ask for its waste carrier registration number and check it on the <a href="{regUrl}" rel="noopener">{reg} public register ↗</a>. If your waste ends up fly-tipped, you can be fined for using an unregistered carrier.',
    note: 'WasteData will add waste carrier registrations as a check when it adds the regulators’ registers.',
    home: 'Waste carriers, brokers and dealers have to be registered, and Companies House doesn’t show registrations or permits. Before you hand over waste, ask for the firm’s registration number and check it on the Environment Agency, Natural Resources Wales, SEPA or NIEA register.',
    tips: ['Check its waste carrier registration on the <a href="{regUrl}" rel="noopener">{reg} register</a>.', 'Ask where your waste will be taken and how much of it is recycled.', 'Get a waste transfer note or receipt for every collection.', 'Ask for proof of public liability insurance.'],
    qa: 'Ask for its waste carrier registration number and check it with {regLong}. The company record here shows who owns the firm and whether its filings are on time.',
  },
  about: {
    limits: 'Companies House doesn’t say whether a firm is registered to carry waste or holds an environmental permit, and a business code is chosen by the firm itself, so WasteData never describes a firm as registered or approved. Check a firm’s registration with the Environment Agency, Natural Resources Wales, SEPA or NIEA.',
    gapFix: 'Adding the regulators’ registers of waste carriers will fill some of these gaps.',
  },
  soon: 'Waste carrier registrations',
  optixTag: 'websites and marketing for waste firms',
  optixCard: ['Websites for waste firms', 'WasteOptix builds websites, SEO and AI search visibility for waste, skip hire and recycling firms.', 'Get a website, SEO and AI search for your firm with WasteOptix', 'web design, SEO and marketing for waste and recycling firms'],
  apiQs: ['Which waste firms in Leeds changed owner this year?', 'Which skip hire firms in the North West were bought by a group?', 'Which waste carriers in Wales have the most staff?', 'Which waste firms were set up in the last year?'],
  borrowEg: 'an asset finance company for lorries, skips and plant, or a landlord for a yard or rent deposit',
  crawl: {domainWords: ['waste', 'skiphire', 'recycling'], skipWords: ['waste', 'recycling', 'skips', 'skip', 'hire', 'management', 'services', 'group', 'environmental', 'uk'], pageWord: /waste|recycl|skip/},
};
