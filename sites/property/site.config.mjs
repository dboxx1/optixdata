// LettingsData: UK estate and letting agents, sister site of PropertyOptix.
import { accreditations, services } from '../_shared.mjs';

export default {
  id: 'property', name: 'LettingsData', slug: 'lettingsdata', url: 'https://lettingsdata.uk', email: 'hello@lettingsdata.uk',
  optix: 'PropertyOptix', optixUrl: 'https://propertyoptix.co.uk', color: '#0d9488',
  live: true, // preview: noindex everywhere. Set true (and add the custom domain in Cloudflare) to go live
  // public tenders in this industry, by CPV code prefix: real estate services (70)
  cpv: ['70'],

  // real estate agencies by code; lettings and agent names only with an agency or property management code (or none),
  // which keeps out landlord and residents' management companies
  match: {
    sic: ['68310'],
    name: /\bLETTINGS?\b|\bLETTING AGENTS?\b|\bESTATE AGENTS?\b|\bPROPERTY MANAGEMENT\b/,
    nameSic: ['68310', '68320'],
    not: /\b(RESIDENTS?|RTM|FREEHOLD|MANAGEMENT COMPANY|FLATS? MANAGEMENT)\b/,
    nameWords: ['lettings', 'letting agents', 'estate agents'],
  },
  sic: {'68310': 'Real estate agencies', '68320': 'Management of real estate on a fee or contract basis'},
  words: {hire: 'use', yard: 'branch', yards: 'branches', firm: 'estate or letting agent', firms: 'estate and letting agents', pro: 'letting agent', pros: 'letting agents', sector: 'estate and letting agency', Sector: 'Estate and Letting Agency', townslug: 'letting-agents-in', nameRefers: 'lettings or estate agency', work: 'property services',
    skip: ['lettings', 'letting', 'estates', 'estate', 'agents', 'agent', 'property', 'properties', 'management', 'homes', 'residential', 'sales', 'group']},
  t: {a_firm: 'an estate or letting agent', Firms: 'Estate and letting agents', Pros: 'Letting agents'},
  nameRe: /\bLETTINGS?\b|\bESTATE AGENTS?\b|\bESTATES\b/i,
  nameGroups: [['Lettings', /\bLETTINGS?\b|\bLETS\b/i], ['Estates or estate agents', /\bESTATES?\b/i], ['Property', /\bPROPERT(Y|IES)\b/i]],
  notFirm: /\b(ASSOCIATION|SOCIETY|BENEVOLENT|SOFTWARE|INDEMNITY|INSURANCE|FUND|CHARITY|CLUB|FEDERATION|INSTITUTE|RESIDENTS?|RTM)\b/i,

  // estate agents everywhere need a redress scheme; letting agents in Wales need a licence and in Scotland registration
  reg: {
    England: ['The Property Ombudsman', 'https://www.tpos.co.uk/', 'its redress scheme (The Property Ombudsman or the Property Redress Scheme)'],
    Wales: ['Rent Smart Wales', 'https://rentsmart.gov.wales/', 'Rent Smart Wales, which licenses letting agents in Wales'],
    Scotland: ['the Scottish Letting Agent Register', 'https://www.ros.gov.uk/our-registers/scottish-letting-agent-register', 'the Scottish Letting Agent Register'],
    'Northern Ireland': ['Propertymark', 'https://www.propertymark.co.uk/', 'its redress scheme, and Propertymark if it’s a member'],
  },
  ...accreditations({
    propertymark: ['Propertymark', /propertymark|\bARLA\b|\bNAEA\b/i], tpo: ['The Property Ombudsman', /property ombudsman|\bTPOS?\b/], prs: ['Property Redress Scheme', /property redress scheme/i],
    cmp: ['Client money protection', /client money protection|\bCMP\b/], safeagent: ['safeagent', /safe ?agent/i], rics: ['RICS', /\bRICS\b/], rentsmart: ['Rent Smart Wales', /rent smart wales/i], ukala: ['UKALA', /\bUKALA\b/i],
  }, []),
  keyAcc: ['propertymark', 'Name Propertymark on their site'],
  ...services({
    lettings: ['Lettings', /letting|to let|rentals?\b/], management: ['Property management', /property management|fully managed/], sales: ['Sales', /\bsales\b|for sale|selling/],
    hmo: ['HMOs', /\bhmo/], student: ['Student lets', /student/], commercial: ['Commercial property', /commercial/], block: ['Block management', /block management|leasehold management/],
    auctions: ['Auctions', /auction/], newhomes: ['New homes', /new homes|new build/], guaranteed: ['Guaranteed rent', /guaranteed rent|rent to rent/],
    shortlets: ['Short lets and holiday lets', /short[ -]?lets?|holiday lets?|serviced accommodation/], valuations: ['Valuations', /valuation/], mortgages: ['Mortgages', /mortgage/],
    compliance: ['Compliance and safety certificates', /compliance|gas safety|eicr|\bepc\b/], landlords: ['Landlord services', /landlord/],
  }),
  naics: {sic: '68310', naics: '531210', description: 'Offices of real estate agents and brokers'},

  check: {
    lead: 'Estate agents across the UK have to belong to a redress scheme. Letting agents in England must also belong to a client money protection scheme, letting agents in Wales need a Rent Smart Wales licence and letting agents in Scotland must be on the Scottish Letting Agent Register. Companies House doesn’t show any of this.',
    ask: 'Check the agent with <a href="{regUrl}" rel="noopener">{reg} ↗</a>, ask which redress and client money protection schemes it belongs to, and ask for its full list of fees before you sign.',
    note: 'LettingsData will add licences and registrations as checks when it adds Rent Smart Wales and the Scottish register.',
    home: 'Estate and letting agents have to belong to a redress scheme, and letting agents in Wales and Scotland must be licensed or registered. Companies House doesn’t show any of this, so before you use an agent, ask which redress and client money protection schemes it belongs to.',
    tips: ['Check the agent with <a href="{regUrl}" rel="noopener">{reg}</a>.', 'Ask which redress and client money protection schemes it belongs to.', 'Ask for its full list of fees in writing.', 'Ask whether it’s a member of Propertymark or safeagent.'],
    qa: 'Check the agent with {regLong}, and ask which redress and client money protection schemes it belongs to. The company record here shows who owns the agency and whether its filings are on time.',
  },
  about: {
    limits: 'Companies House doesn’t say whether an agent belongs to a redress or client money protection scheme, or is licensed or registered where that’s required. A business code is chosen by the firm itself, so LettingsData never describes an agent as licensed, registered or approved.',
    gapFix: 'Adding Rent Smart Wales and the Scottish Letting Agent Register will fill some of these gaps.',
  },
  soon: 'Redress and licensing data',
  optixTag: 'websites and marketing for letting agents',
  optixCard: ['Websites for letting agents', 'PropertyOptix builds websites, SEO and AI search visibility for estate and letting agents.', 'Get a website, SEO and AI search for your agency with PropertyOptix', 'web design, SEO and marketing for estate and letting agents'],
  apiQs: ['Which letting agents in Leeds changed owner this year?', 'Which Propertymark-named agents in the North West do HMOs?', 'Which estate and letting agents in Wales have the most staff?', 'Which letting agents were bought by a company in November?'],
  borrowEg: 'a bank for an office purchase or overdraft, or a landlord for an office or rent deposit',
  crawl: {domainWords: ['lettings', 'estates', 'property'], skipWords: ['lettings', 'letting', 'estates', 'estate', 'agents', 'agent', 'property', 'properties', 'management', 'homes', 'residential', 'sales', 'group', 'uk'], pageWord: /let|estate|propert/},
};
