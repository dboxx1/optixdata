// HaulageData: UK haulage firms (road freight and removals), sister site of FleetOptix.
import { allNations, accreditations, services } from '../_shared.mjs';

const TC = ['the Traffic Commissioners', 'https://www.gov.uk/find-vehicle-operators', 'the Traffic Commissioners, who grant goods vehicle operator licences'];

export default {
  id: 'fleet', name: 'HaulageData', slug: 'haulagedata', url: 'https://haulagedata.uk', email: 'hello@haulagedata.uk',
  optix: 'FleetOptix', optixUrl: 'https://fleetoptix.co.uk', color: '#0437F2',
  live: false, // preview: noindex everywhere. Set true (and add the custom domain in Cloudflare) to go live
  // public tenders in this industry, by CPV code prefix: road transport of goods (60100000 itself, postal and parcel
  // transport 6016, goods vehicles with driver 6018), cargo handling and storage (631), courier services (6412); not taxis
  // or school transport (6012, 6013)
  cpv: ['60100000', '6016', '6018', '631', '6412'],

  match: {
    sic: ['49410', '49420'],
    name: /\bHAULAGE\b|\bHAULIERS?\b|\bROAD TRANSPORT\b|\bTRUCKING\b/,
    nameSic: null,
    nameWords: ['haulage', 'haulier', 'road transport'],
  },
  sic: {'49410': 'Freight transport by road', '49420': 'Removal services', '52290': 'Other transportation support activities', '52103': 'Warehousing and storage for land transport', '53202': 'Unlicensed carrier'},
  words: {yard: 'depot', firm: 'haulage firm', firms: 'haulage firms', pro: 'haulier', pros: 'hauliers', sector: 'road haulage', townslug: 'hauliers-in', nameRefers: 'haulage', work: 'haulage work',
    skip: ['haulage', 'haulier', 'hauliers', 'transport', 'logistics', 'freight', 'services', 'group', 'distribution', 'removals']},
  nameRe: /\bHAULAGE\b|\bHAULIERS?\b|\bTRANSPORT\b/i,
  nameGroups: [['Haulage', /\bHAULAGE\b|\bHAULIERS?\b/i], ['Transport', /\bTRANSPORT\b/i], ['Logistics or freight', /\bLOGISTICS\b|\bFREIGHT\b|\bDISTRIBUTION\b/i]],

  // operator licences: the Traffic Commissioners in Great Britain, the Department for Infrastructure in Northern Ireland
  reg: {...allNations(TC), 'Northern Ireland': ['the Department for Infrastructure', 'https://www.gov.uk/find-vehicle-operators', 'the Department for Infrastructure, which grants goods vehicle operator licences in Northern Ireland']},
  ...accreditations({
    fors: ['FORS', /\bFORS\b|fors-online/i], dvsaer: ['DVSA Earned Recognition', /earned recognition/i], rha: ['RHA member', /\bRHA\b|road haulage association/i],
    logisticsuk: ['Logistics UK member', /logistics ?uk\b|freight transport association/i], clocs: ['CLOCS', /\bCLOCS\b/], bifa: ['BIFA member', /\bBIFA\b/],
  }, ['iso', 'chas', 'safecontractor', 'constructionline']),
  keyAcc: ['fors', 'Name FORS on their site'],
  ...services({
    general: ['General haulage', /general haulage/], pallet: ['Pallet network', /pallet (network|delivery|distribution)|palletline|palletways|pall-?ex|palletforce|united pallet/],
    container: ['Container haulage', /container/], tipper: ['Tippers and bulk', /tipper|bulk (haulage|tipper|powder)|aggregates?/], tanker: ['Tankers', /tanker/],
    fridge: ['Temperature controlled', /temperature[ -]controlled|refrigerated|chilled|frozen|reefer/], abnormal: ['Abnormal and heavy loads', /abnormal|heavy haulage|low ?loader|wide loads?/],
    flatbed: ['Flatbeds and cranes', /flatbed|hiab|crane/], warehousing: ['Warehousing and storage', /warehous|storage/], removals: ['Removals', /removal/],
    european: ['European and international', /europe|international|continental/], adr: ['ADR and dangerous goods', /\badr\b|dangerous goods|hazardous/],
    livestock: ['Livestock', /livestock/], car: ['Vehicle transport', /car transport|vehicle (transport|delivery)|transporter/], courier: ['Same-day and courier', /same[ -]day|courier/],
  }),
  naics: {sic: '49410', naics: '484', description: 'Truck transportation'},

  check: {
    lead: 'Anyone running goods vehicles over 3.5 tonnes for a business needs an operator licence (an O licence), but Companies House doesn’t show licences, vehicle numbers or compliance records.',
    ask: 'Search the firm on the <a href="{regUrl}" rel="noopener">operator licence register ↗</a> to see its licence type, how many vehicles it’s authorised for and its operating centres, and ask for proof of goods in transit insurance.',
    note: 'HaulageData will add operator licences as a check when it adds the licensing data.',
    home: 'Anyone running goods vehicles over 3.5 tonnes for a business needs an operator licence, and Companies House doesn’t show licences or compliance records. Before you use a haulier, search it on the operator licence register on GOV.UK and ask for proof of goods in transit insurance.',
    tips: ['Check its operator licence on the <a href="{regUrl}" rel="noopener">operator licence register</a>.', 'Ask for proof of goods in transit and public liability insurance.', 'Agree the price, collection and delivery times and waiting time charges in writing.', 'Ask whether it holds FORS or DVSA Earned Recognition.'],
    qa: 'Check its operator licence with {reg} (the register is on GOV.UK) and ask for proof of goods in transit insurance. The company record here shows who owns the firm and whether its filings are on time.',
  },
  about: {
    limits: 'Companies House doesn’t say whether a firm holds an operator licence, how many vehicles it runs or how it is rated, and a business code is chosen by the firm itself, so HaulageData never describes a firm as licensed or approved. Check a haulier’s operator licence on the register on GOV.UK.',
    gapFix: 'Adding operator licence data will fill some of these gaps.',
  },
  soon: 'Operator licence data',
  optixTag: 'websites and marketing for hauliers',
  optixCard: ['Websites for haulage firms', 'FleetOptix builds websites, SEO and AI search visibility for hauliers and transport firms.', 'Get a website, SEO and AI search for your haulage firm with FleetOptix', 'web design, SEO and marketing for hauliers and transport firms'],
  apiQs: ['Which haulage firms in Leeds changed owner this year?', 'Which FORS-named hauliers in the North West do temperature-controlled work?', 'Which hauliers in Wales have the most staff?', 'Which haulage firms were bought by a company in November?'],
  borrowEg: 'an asset finance company for lorries and trailers, or a landlord for a yard or rent deposit',
  crawl: {domainWords: ['haulage', 'transport', 'logistics'], skipWords: ['haulage', 'haulier', 'hauliers', 'transport', 'logistics', 'freight', 'services', 'group', 'distribution', 'uk'], pageWord: /haul|transport|logistic|freight/},
};
