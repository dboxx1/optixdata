// CleaningData: UK commercial cleaning companies, sister site of CleanOptix.
import { allNations, accreditations, services } from '../_shared.mjs';

export default {
  id: 'clean', name: 'CleaningData', slug: 'cleaningdata', url: 'https://cleaningdata.uk', email: 'hello@cleaningdata.uk',
  optix: 'CleanOptix', optixUrl: 'https://cleanoptix.co.uk', color: '#06b6d4',
  live: false, // preview: noindex everywhere. Set true (and add the custom domain in Cloudflare) to go live
  // public tenders in this industry, by CPV code prefix: cleaning and sanitation services (909)
  cpv: ['909'],

  // building, window and specialist cleaning codes; "cleaning" names only with a cleaning or general services code (or none),
  // which keeps out dry cleaners and car valeters
  match: {
    sic: ['81210', '81221', '81222', '81229', '81299'],
    name: /\bCLEANING\b|\bCLEANERS\b/,
    nameSic: ['81100', '81210', '81221', '81222', '81229', '81299', '74909', '82990', '96090'],
    not: /\bDRY CLEAN/,
    nameWords: ['cleaning', 'cleaners'],
  },
  sic: {'81210': 'General cleaning of buildings', '81221': 'Window cleaning services', '81222': 'Specialised cleaning services', '81229': 'Other building and industrial cleaning activities', '81299': 'Other cleaning services'},
  words: {yard: 'branch', yards: 'branches', firm: 'cleaning company', firms: 'cleaning companies', pro: 'cleaning company', pros: 'cleaning companies', sector: 'cleaning', townslug: 'cleaning-companies-in', nameRefers: 'cleaning', work: 'cleaning',
    skip: ['cleaning', 'cleaners', 'cleaner', 'clean', 'services', 'group', 'solutions', 'commercial', 'contract', 'facilities', 'hygiene']},
  nameRe: /\bCLEANING\b|\bCLEANERS\b/i,
  nameGroups: [['Cleaning', /\bCLEANING\b/i], ['Cleaners or clean', /\bCLEAN(ERS?)?\b/i], ['Hygiene or facilities', /\bHYGIENE\b|\bFACILIT/i]],

  // cleaning isn't licensed: BICSc is the industry's training and standards body
  reg: allNations(['BICSc', 'https://www.bics.org.uk/', 'BICSc, the British Institute of Cleaning Science']),
  ...accreditations({
    bics: ['BICSc', /\bBICS[c]?\b|british institute of cleaning science/i], cssa: ['CSSA member', /\bCSSA\b|cleaning (and|&) support services association/i],
    fwc: ['Federation of Window Cleaners', /federation of window cleaners/i],
  }, ['chas', 'safecontractor', 'constructionline', 'smas', 'iso', 'lw']),
  keyAcc: ['bics', 'Name BICSc on their site'],
  ...services({
    office: ['Office cleaning', /office clean/], commercial: ['Commercial cleaning', /commercial clean/], schools: ['Schools and education', /school|education|nurser/],
    healthcare: ['Healthcare and medical', /healthcare|medical|dental|surgery|gp\b/], industrial: ['Industrial cleaning', /industrial|factory|warehouse/], builders: ['Builders and post-construction cleans', /builders? clean|after builders|post[ -]construction/],
    windows: ['Window cleaning', /window clean/], carpet: ['Carpet and upholstery', /carpet|upholster/], deep: ['Deep cleaning', /deep clean/], domestic: ['Domestic cleaning', /domestic|home clean|house clean/],
    tenancy: ['End of tenancy cleaning', /end of tenancy/], washroom: ['Washroom services', /washroom|sanitary/], kitchen: ['Kitchen and ductwork', /kitchen|duct/],
    hospitality: ['Hotels and hospitality', /hotel|hospitality|restaurant/], pressure: ['Pressure washing', /pressure wash|jet ?wash/], gutter: ['Gutter cleaning', /gutter/],
  }),
  naics: {sic: '81210', naics: '561720', description: 'Janitorial services'},

  check: {
    lead: 'Cleaning companies aren’t licensed, and Companies House doesn’t say whether a firm is insured, vetted or any good.',
    ask: 'Ask for proof of public and employer’s liability insurance, how its staff are vetted, and whether they’re trained to a recognised standard such as <a href="{regUrl}" rel="noopener">BICSc ↗</a>.',
    note: '',
    home: 'Cleaning companies aren’t licensed, and Companies House doesn’t say whether a firm is insured or vetted. Before you hire a cleaning company, ask for its insurance, how it vets and trains its staff, and for references from current clients.',
    tips: ['Ask for proof of public and employer’s liability insurance.', 'Ask how staff are vetted and trained, for example to <a href="{regUrl}" rel="noopener">BICSc</a> standards.', 'Agree a written specification: what’s cleaned, how often and who supplies materials.', 'Ask for COSHH assessments for the chemicals used on your site.'],
    qa: 'Ask for proof of insurance, how its staff are vetted and trained, and for references from current clients. The company record here shows who owns the firm and whether its filings are on time.',
  },
  about: {
    limits: 'Cleaning companies aren’t licensed, and Companies House doesn’t say whether a firm is insured, vetted or accredited. A business code is chosen by the firm itself, so CleaningData never describes a firm as accredited or approved. Before you hire a cleaning company, ask for proof of insurance and how its staff are vetted and trained.',
    gapFix: '',
  },
  soon: 'BICSc and CSSA membership data',
  optixTag: 'websites and marketing for cleaning companies',
  optixCard: ['Websites for cleaning companies', 'CleanOptix builds websites, SEO and AI search visibility for commercial cleaning companies.', 'Get a website, SEO and AI search for your firm with CleanOptix', 'web design, SEO and marketing for cleaning companies'],
  apiQs: ['Which cleaning companies in Leeds changed owner this year?', 'Which BICSc-named cleaning companies in the North West clean schools?', 'Which cleaning companies in Wales have the most staff?', 'Which cleaning companies were bought by a company in November?'],
  borrowEg: 'an asset finance company for vans and machines, or a landlord for premises or a rent deposit',
  crawl: {domainWords: ['cleaning', 'cleaners', 'clean'], skipWords: ['cleaning', 'cleaners', 'cleaner', 'clean', 'services', 'group', 'solutions', 'commercial', 'contract', 'uk'], pageWord: /clean/},
};
