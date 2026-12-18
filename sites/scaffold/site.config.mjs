// ScaffoldData: UK scaffolding firms, sister site of ScaffoldOptix. Moved here from its own repo (dboxx1/scaffolddata)
// on 17 Dec 2026 so it shares the engine, the Companies House API fill and the new design with the other sites.
// Scaffolding has its own business code (43991, scaffold erection), so the match is narrow and the list small.
import { allNations, accreditations, services } from '../_shared.mjs';

const NASC = ['NASC', 'https://nasc.org.uk/', 'NASC, the scaffolding trade body'];
const CISRS = ['CISRS cards', 'https://cisrs.org.uk/', 'CISRS, the scaffolder card scheme'];

export default {
  id: 'scaffold', name: 'ScaffoldData', slug: 'scaffolddata', url: 'https://scaffolddata.uk', email: 'hello@scaffolddata.uk',
  optix: 'ScaffoldOptix', optixUrl: 'https://scaffoldoptix.co.uk', color: '#ff5c00',
  live: true, // live since it moved here: indexable on its own domain (thin firm and town pages stay noindex)
  // public tenders in this industry, by CPV code prefix: scaffolding work (452621) and scaffolding (4421231)
  cpv: ['452621', '4421231'],

  match: {
    sic: ['43991'],
    name: /\bSCAFFOLD(S|ING|ERS?)?\b/,
    nameWords: ['scaffold', 'scaffolding', 'scaffolders'],
  },
  sic: {'43991': 'Scaffold erection'},
  words: {yard: 'yard', firm: 'scaffolding firm', firms: 'scaffolding firms', pro: 'scaffolder', pros: 'scaffolders', sector: 'scaffolding', townslug: 'scaffolders-in', nameRefers: 'scaffolding', work: 'scaffolding work',
    skip: ['scaffold', 'scaffolds', 'scaffolding', 'scaffolders?', 'access', 'services']},
  nameRe: /\bSCAFFOLD(S|ING|ERS?)?\b/i,
  nameGroups: [['Scaffolding', /\bSCAFFOLDING\b/i], ['Scaffold or scaffolders', /\bSCAFFOLD(S|ERS?)?\b/i], ['Access', /\bACCESS\b/i]],
  notFirm: /\b(ASSOCIATION|SOCIETY|BENEVOLENT|SOFTWARE|INDEMNITY|INSURANCE|FUND|CHARITY|CLUB|RECRUITMENT|DESIGNS? SOFTWARE)\b/i,

  // scaffolders aren't licensed: NASC is the trade body, CISRS the card scheme for the people on site
  reg: allNations(NASC),
  card: CISRS,
  ...accreditations({
    nasc: ['NASC member', /\bNASC\b|nasc\.org\.uk|national access (and|&) scaffolding confederation/i],
    cisrs: ['CISRS cards', /\bCISRS\b|cisrs\.org\.uk/i],
    pasma: ['PASMA', /\bPASMA\b/i],
  }, ['chas', 'safecontractor', 'constructionline', 'smas', 'acclaim', 'iso']),
  keyAcc: ['nasc', 'Name NASC on their site'],
  ...services({
    residential: ['Residential', /residential|domestic|house(holds?)?\b|homeowners?|extensions?\b|loft/],
    commercial: ['Commercial', /commercial (scaffold|projects|work|sector)|commercial\b|retail|offices/],
    industrial: ['Industrial', /industrial|petrochem|power station|refiner|factor(y|ies)|plant\b/],
    newbuild: ['New build and housing', /new ?build|housebuild|house build|developments?\b/],
    roofs: ['Temporary roofs', /temporary roof|temp(orary)? roofs?|roof covers?|weather protection|tin hats?/],
    wrap: ['Shrink wrap and sheeting', /shrink ?wrap|sheeting|encapsulation|monaflex|debris netting/],
    system: ['System scaffolding', /system scaffold|layher|haki|cuplok|kwikstage|plettac|ringlock|allround/],
    tube: ['Tube and fitting', /tube and fitting|tube & fitting|tube & fittings|tube and fittings|traditional scaffold/],
    suspended: ['Suspended and cantilever', /suspended scaffold|cantilever|birdcage|hanging scaffold|truss out/],
    stairs: ['Stair towers', /stair ?towers?|staircase|access stairs/],
    hoists: ['Hoists and loading bays', /hoists?\b|loading bays?|gin wheel/],
    edge: ['Edge protection', /edge protection|guardrail|roof edge/],
    towers: ['Mobile towers', /mobile towers?|aluminium towers?|tower hire|scaffold towers?|\bpasma\b/],
    design: ['Scaffold design', /scaffold design|design (and|&) calculation|\btg ?20\b|engineered scaffold|design services/],
    events: ['Events and staging', /\bevents?\b|staging|grandstand|temporary structures?/],
    heritage: ['Heritage and listed buildings', /heritage|listed building|church(es)?\b|historic/],
    chimney: ['Chimney scaffolds', /chimney/],
    bridge: ['Bridges, rail and civils', /bridge scaffold|civil engineering|rail\b|railway|network rail|infrastructure/],
    propping: ['Propping and fa\u00E7ade retention', /propping|shoring|facade retention|fa[cç]ade retention|needling/],
    hire: ['Scaffold hire and sales', /scaffold(ing)? hire|hire (and|&) sales|scaffolding sales|equipment hire/],
    inspection: ['Scaffold inspection', /scaffold inspection|inspections?\b|surveys?\b/],
    alarms: ['Scaffold alarms', /scaffold alarms?|alarm systems?|security alarm/],
    signage: ['Banners and signage', /banners?\b|signage|advertising wraps?|printed (scaffold )?(wrap|sheeting)/],
  }),
  naics: {sic: '43991', naics: '238990', description: 'Scaffold erection contractor'},

  // the scaffold hire cost calculator (calculator/): rough UK prices from published 2026 cost guides
  calc: {
    jobs: [
      ['front', 'Front or rear elevation', 1, 'One side of the house'],
      ['two', 'Front and rear', 2, 'Two long sides'],
      ['three', 'Three sides', 3, 'Front, rear and one gable'],
      ['wrap', 'Full wrap', 4, 'All four sides'],
      ['gable', 'Gable end only', 0, 'The short side of the house'],
      ['chimney', 'Chimney only', -1, 'A small scaffold to reach the chimney'],
      ['bridge', 'Conservatory bridge', -1, 'Spans a conservatory or extension roof'],
    ],
    fixed: {chimney: [450, 900], bridge: [400, 900]},
    setup: [300, 650], rate: [5.5, 8.5], extBase: [85, 100], ext: [1.2, 3.6], extFixed: [75, 150], storey: 2.7, top: 1.5, inclWeeks: 6,
    region: {London: 1.07, 'Northern Ireland': 0.98}, licence: 140,
  },

  check: {
    lead: 'Scaffolding firms aren’t licensed, and Companies House doesn’t say whether a firm is competent or insured.',
    ask: 'Ask any scaffolder for proof of public liability insurance, the <a href="https://cisrs.org.uk/" rel="noopener">CISRS cards</a> of the scaffolders who’ll be on site, and whether it’s a member of <a href="{regUrl}" rel="noopener">NASC ↗</a>. Scaffolding on a pavement or road needs a licence from the council, which the scaffolder usually applies for.',
    note: 'ScaffoldData will add NASC membership as a check when it adds NASC’s own member data.',
    home: 'Scaffolding has no licensing register, and Companies House doesn’t say whether a firm is competent or insured. Before you hire a scaffolder, ask for its insurance, its scaffolders’ <a href="https://cisrs.org.uk/" rel="noopener">CISRS cards</a> and whether it’s a member of <a href="https://nasc.org.uk/" rel="noopener">NASC</a>.',
    tips: ['Ask for proof of public liability insurance and whether it’s a member of <a href="https://nasc.org.uk/" rel="noopener">NASC</a>.', 'Ask for the <a href="https://cisrs.org.uk/" rel="noopener">CISRS cards</a> of the team on site.', 'Get the price in writing: what’s included, the hire period and the weekly rate after it.', 'Don’t use the scaffold until it’s been handed over and inspected.'],
    qa: 'Ask for proof of public liability insurance, the CISRS cards of the scaffolders on site and whether the firm is a member of NASC, the scaffolding trade body. The company record here shows who owns the firm and whether its filings are on time. Scaffolding on a pavement or road needs a licence from the council.',
  },
  about: {
    limits: 'Scaffolding firms aren’t licensed, and Companies House doesn’t say whether a firm is competent, insured or accredited. A business code is chosen by the firm itself, so ScaffoldData never describes a firm as accredited or approved. Before you hire a scaffolder, ask for proof of public liability insurance and the <a href="https://cisrs.org.uk/" rel="noopener">CISRS cards</a> of the team on site, and check whether it’s a member of <a href="https://nasc.org.uk/" rel="noopener">NASC</a>, the scaffolding trade body.',
    gapFix: 'Adding NASC’s member list will fill some of these gaps.',
  },
  soon: 'NASC membership data',
  optixTag: '3D scaffold design',
  optixCard: ['Design and quote scaffolds in 3D', 'ScaffoldOptix turns a site into a 3D scaffold design, a material list and a quote in minutes. One annual licence, unlimited users and projects.', 'Design scaffolds in 3D and turn them into material lists and quotes with ScaffoldOptix', '3D scaffold design and estimating software for scaffolding firms'],
  apiQs: ['Which scaffolding firms in Leeds changed owner this year?', 'Which NASC-named scaffolders in the North West do temporary roofs?', 'Which scaffolders in Wales have the most staff?', 'Which scaffolding firms were bought by a company in November?'],
  borrowEg: 'an asset finance company for lorries and scaffold stock, or a landlord for a yard or rent deposit',
  crawl: {domainWords: ['scaffolding', 'scaffold', 'access'], skipWords: ['scaffold', 'scaffolds', 'scaffolding', 'scaffolders', 'scaffolder', 'access', 'services', 'group', 'uk'], pageWord: /scaffold/},

  // ScaffoldData's own wording where the defaults read less well for scaffolding
  t: {
    calcMenu: 'Scaffolding cost calculator',
    calcCardH: 'What scaffolding costs',
    calcCardP: 'A rough guide to UK scaffolding prices for a house, a chimney or a full wrap, at your size and hire length.',
    calcTile: 'What scaffolding costs, by job, size and hire length',
    qaCostQ: 'How much does scaffolding cost in',
    qaCostA: 'It depends on the size of the job and how long you need it. For a rough guide by job, size and hire length, use the ScaffoldData cost calculator, then get written quotes from two or three firms.',
    gapMiss: 'Scaffolding firms that file a general construction code and don’t say scaffold in their name are missed.',
    aboutGaps: 'Sole traders and partnerships aren’t on Companies House, and firms that file a general construction code without “scaffold” in their name are missed. Adding NASC’s member list will fill some of these gaps.',
    bodyNoun: 'contractors',
    dirTitle: 'Scaffolding firm directory',
  },
};
