// BuilderData: UK building contractors, sister site of BuildOptix.
// Starts with commercial building contractors (SIC 41201) plus firms whose names say builders or building
// contractors. Adding 41202 (domestic builders) would roughly multiply the size: see README before widening.
import { allNations, accreditations, services } from '../_shared.mjs';

export default {
  id: 'build', name: 'BuilderData', slug: 'builderdata', url: 'https://builderdata.uk', email: 'hello@builderdata.uk',
  optix: 'BuildOptix', optixUrl: 'https://buildoptix.co.uk', color: '#ff0000',
  live: false, // preview: noindex everywhere. Set true (and add the custom domain in Cloudflare) to go live
  // public tenders in this industry, by CPV code prefix: building construction work (4521), roof and special trade works (4526), building completion work (454)
  cpv: ['4521', '4526', '454'],

  match: {
    sic: ['41201'],
    name: /\bBUILDING CONTRACTORS?\b|\bMAIN CONTRACTORS?\b|\bBUILDERS\b/,
    nameSic: ['41100', '41201', '41202', '42990', '43290', '43390', '43910', '43999'],
    nameWords: ['builders', 'building contractors'],
  },
  sic: {'41201': 'Construction of commercial buildings', '41202': 'Construction of domestic buildings', '41100': 'Development of building projects'},
  words: {yard: 'yard', firm: 'building contractor', firms: 'building contractors', pro: 'builder', pros: 'builders', sector: 'building', townslug: 'builders-in', nameRefers: 'building', work: 'building work',
    skip: ['construction', 'builders', 'builder', 'building', 'build', 'contractors', 'contracting', 'developments', 'services', 'group']},
  nameRe: /\bBUILDERS?\b|\bBUILDING\b|\bCONSTRUCTION\b/i,
  nameGroups: [['Construction', /\bCONSTRUCTION\b/i], ['Builders or building', /\bBUILD(ERS?|ING)\b/i], ['Contractors', /\bCONTRACT(ORS?|ING)\b/i]],

  // builders aren't licensed: the FMB is the trade body members are vetted to join
  reg: allNations(['the FMB', 'https://www.fmb.org.uk/', 'the Federation of Master Builders']),
  ...accreditations({
    fmb: ['FMB member', /\bFMB\b|federation of master builders/i], trustmark: ['TrustMark', /trustmark/i], builduk: ['Build UK member', /build ?uk\b/i],
    considerate: ['Considerate Constructors', /considerate constructors/i], nhbc: ['NHBC registered', /\bNHBC\b/],
  }, ['chas', 'safecontractor', 'constructionline', 'smas', 'acclaim', 'iso']),
  keyAcc: ['constructionline', 'Name Constructionline on their site'],
  ...services({
    residential: ['Residential', /residential|housing|homes\b/], commercial: ['Commercial', /commercial|offices?\b/], newbuild: ['New build', /new[ -]?build/],
    extensions: ['Extensions and loft conversions', /extension|loft/], refurb: ['Refurbishment and fit-out', /refurbish|fit[ -]?out|renovat/],
    education: ['Schools and education', /school|education|universit/], healthcare: ['Healthcare', /healthcare|hospital|\bnhs\b/], industrial: ['Industrial and warehouses', /industrial|warehouse/],
    retail: ['Retail and leisure', /retail|leisure|hotel/], heritage: ['Heritage and listed buildings', /heritage|listed|restoration/], groundworks: ['Groundworks', /groundwork/],
    designbuild: ['Design and build', /design (and|&) build/], social: ['Social housing', /social housing|housing association/], frameworks: ['Public sector frameworks', /framework/],
  }),
  naics: {sic: '41201', naics: '236220', description: 'Commercial and institutional building construction'},

  check: {
    lead: 'Builders aren’t licensed in the UK, and Companies House doesn’t say whether a firm is competent, insured or accredited.',
    ask: 'Ask for proof of public and employer’s liability insurance, its health and safety accreditation (an SSIP scheme such as CHAS or SafeContractor, or Constructionline), references from recent jobs, and whether it’s a member of <a href="{regUrl}" rel="noopener">{regLong} ↗</a>.',
    note: '',
    home: 'Builders aren’t licensed, and Companies House doesn’t say whether a firm is competent or insured. Before you hire a builder, ask for its insurance, its health and safety accreditation and references from recent jobs.',
    tips: ['Ask for proof of public and employer’s liability insurance.', 'Ask for its health and safety accreditation, such as CHAS, SafeContractor or Constructionline.', 'Get a written quote and contract with a payment schedule.', 'Check whether the work needs planning permission or building regulations approval.'],
    qa: 'Ask for proof of insurance, its health and safety accreditation and references from recent jobs, and whether it’s a member of {regLong}. The company record here shows who owns the firm and whether its filings are on time.',
  },
  about: {
    limits: 'Builders aren’t licensed, and Companies House doesn’t say whether a firm is competent, insured or accredited. A business code is chosen by the firm itself, so BuilderData never describes a firm as accredited or approved. Before you hire a builder, ask for proof of insurance, its health and safety accreditation and references.',
    gapFix: '',
  },
  soon: 'Constructionline and CHAS data',
  optixTag: 'websites and marketing for builders',
  optixCard: ['Websites for building contractors', 'BuildOptix builds websites, SEO and AI search visibility for building contractors.', 'Get a website, SEO and AI search for your firm with BuildOptix', 'web design, SEO and marketing for building contractors'],
  apiQs: ['Which building contractors in Leeds changed owner this year?', 'Which Constructionline-named builders in the North West do schools work?', 'Which building contractors in Wales have the most staff?', 'Which building contractors were bought by a company in November?'],
  borrowEg: 'an asset finance company for plant and vans, or a landlord for a yard or rent deposit',
  crawl: {domainWords: ['construction', 'builders', 'building'], skipWords: ['construction', 'builders', 'builder', 'building', 'build', 'contractors', 'contracting', 'developments', 'services', 'group', 'uk'], pageWord: /build|construct|contract/},
};
