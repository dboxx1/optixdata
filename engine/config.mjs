// Loads a site's config and fills in everything it doesn't set: the wording tokens the engine uses (⟪key⟫ in
// engine/site.mjs, engine/badge.mjs and engine/src/*.js), built from a few nouns in the config, plus defaults.
// A config can override any token in `t`.
import { pathToFileURL } from 'node:url';

const q = s => `\u201C${s}\u201D`;
const orList = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1];
const andList = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const article = s => (/^[aeiou]/i.test(s) && !/^(uk|uni|eu)/i.test(s) ? 'an ' : 'a ') + s;

// the default wording, from the config's nouns. Every sentence here has to read right for any industry,
// so anything specific (who regulates it, what to ask a firm) comes from the config's own `check` and `about`.
export function defaultTerms(c) {
  const w = c.words, sicTxt = c.match.sic.map(s => `${(c.sic[s] || s).toLowerCase()} (SIC code ${s})`);
  const sicShort = c.match.sic.map(s => (c.sic[s] || s).toLowerCase());
  const names = c.match.nameWords.map(q);
  const accNames = Object.values(c.accn).map(a => a.replace(/ (member|cards|certified|registered|licence|approved)$/i, ''));
  const accShort = orList([...accNames.slice(0, 6), 'similar'].length > 7 ? [...accNames.slice(0, 6), 'similar'] : [...accNames, 'similar']);
  const noSic = !c.match.sic.length;
  const t = {
    name: c.name, NAMEUP: c.name.toUpperCase(), slug: c.slug, bot: c.name + 'Bot', optix: c.optix, optixUrl: c.optixUrl,
    firm: w.firm, firms: w.firms, Firm: cap(w.firm), Firms: cap(w.firms), a_firm: article(w.firm),
    pro: w.pro, pros: w.pros, Pros: cap(w.pros), a_pro: article(w.pro),
    sector: w.sector, Sector: w.Sector || w.sector.replace(/(^|\s)([a-z])/g, (m, a, b) => a + b.toUpperCase()), sectorslug: w.sector.replace(/[^a-z0-9]+/gi, '-').toLowerCase(), firmsslug: w.firms.replace(/[^a-z0-9]+/gi, '-').toLowerCase(),
    townslug: w.townslug,
    monoSkip_re: w.skip.map(x => cap(x)).join('|'), skip_re: w.skip.join('|'),
    optixTag: c.optixTag, optixCardH: c.optixCard[0], optixCardP: c.optixCard[1], optixFirmP: c.optixCard[2], optixAbout: c.optixCard[3],
    soonData: c.soon,
    inclShort: noSic ? `companies and LLPs with ${orList(names)} or similar words in their name` : `companies that list their business as ${orList(sicShort)}, and firms with ${orList(names)} in their name`,
    inclHome: noSic ? `has ${orList(names)} or similar words in its name (${w.sector} has no business code of its own)` : `lists its business as ${orList(sicTxt)} or has ${orList(names)} in its name`,
    inclDataset: noSic ? `companies and LLPs with ${orList(names)} or similar words in their name (${w.sector} has no business code of its own).` : `companies giving ${orList(sicTxt.map(s => s.replace(/^(.*) \(SIC code (\d+)\)$/, 'SIC code $2 ($1)')))}, and companies and LLPs with ${orList(names)} in their name.`,
    aboutSic: noSic ? `Companies listed by business code (none here: ${w.sector} has no code of its own)` : `Companies that list their business as ${orList(sicTxt)}`,
    aboutName: `Companies with ${orList(names)}${noSic ? ' or similar words' : ''} in their name, whatever code they file`,
    whySic: noSic ? '' : 'It lists its business with Companies House as {codes}.',
    hire: w.hire || 'hire', bodyNoun: w.pros, yard: w.yard || 'branch', yards: w.yards || (w.yard ? w.yard + 's' : 'branches'),
    whyName: `Its name refers to ${w.nameRefers}.`,
    whyLLP: `LLPs don\u2019t file a business code, so it is listed here because its name refers to ${w.nameRefers}.`,
    regFor: noSic ? cap(w.firm) : 'Registered for {code}',
    accCardP: `Firms whose own websites name ${accShort}.`,
    accRegions: accShort.replace(/ or similar$/, ' or similar'),
    accData: `(${accNames.join(', ')})`,
    accAbout: `(${andList(accNames)})`,
    webAdj: `% of confirmed ${w.sector} websites`,
    brandInsight: `% of firms set up before 2000 have ${q(c.nameGroups[0][0].toLowerCase())} in their name; {now}% of firms set up since 2023 do. Names with none of ${orList(c.nameGroups.map(g => q(g[0].toLowerCase())))} (listed by their business code): `,
    townsH: `The biggest ${w.sector} towns`,
    qaServices: `What services does`,
    workKinds: `the most kinds of ${w.work}`,
    serviceKinds: `Kinds of ${w.work} named in menus and headings`,
    crawlKinds: `the kinds of ${w.work} its menus name`,
    borrowEg: c.borrowEg || 'an asset finance company for vehicles and equipment, or a landlord for premises or a rent deposit',
    gapMiss: `${cap(w.firms)} that file a general business code and don\u2019t say ${orList(names)} in their name are missed.`,
    aboutGaps: `Sole traders and partnerships aren\u2019t on Companies House, and ${w.firms} that file a general business code without ${orList(names)} in their name are missed.${c.about.gapFix ? ' ' + c.about.gapFix : ''}`,
    // checking a firm: the config's own wording, with {reg} {regUrl} {regLong} filled from the firm's nation
    chkLead: c.check.lead,
    chkAsk: c.check.ask,
    chkAskJs: c.check.ask.replace(/rel="noopener">/g, 'rel="noopener" target="_blank">'),
    chkNote: c.check.note || '',
    homeCheck: c.check.home,
    stopWords: [...new Set([w.pro, w.pros, w.firm, w.firms].join(' ').toLowerCase().split(/[^a-z]+/).filter(Boolean))].join(' '),
    stop_re: [...new Set([w.pro, w.pros, w.firm, w.firms].join(' ').toLowerCase().split(/[^a-z]+/).filter(x => x.length > 2))].join('|'),
    scoreCheck: c.check.score || `Always check ${article(w.pro)} before you ${w.hire || 'hire'} it.`,
    tipsFirm: c.check.tips.map(x => `<li>${x}</li>`).join(''),
    tipsTown: c.check.tips.slice(0, 3).map(x => `<li>${x}</li>`).join(''),
    tipsJs: c.check.tips.slice(0, 3).map(x => `<li>${x.replace(/rel="noopener">/g, 'rel="noopener" target="_blank">')}</li>`).join(''),
    qaCheckA: c.check.qa,
    aboutLimits: c.about.limits,
    aboutDesc: ', what the six checks mean and what the register doesn\u2019t show.',
    calcMenu: 'Cost calculator', calcCardH: 'What it costs', calcCardP: '', calcTile: '', qaCostQ: '', qaCostA: '',
    monoLetter: c.name[0].toUpperCase(), color: c.color,
    dirTitle: `${cap(w.firm)} directory`, indexTitle: `UK ${w.Sector || cap(w.sector)} Market Index`, areaFirms: w.firms,
  };
  return t;
}

const jsEsc = v => String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/\n/g, '\\n');
export const fill = (src, t, where = 'engine') => src.replace(/⟪(\w+)⟫/g, (m, k) => {
  if (!(k in t) || t[k] == null) throw new Error(`${where}: no wording for token ${k}`);
  return k.endsWith('_re') ? t[k] : jsEsc(t[k]);
});

export async function loadSite(file) {
  const c = (await import(pathToFileURL(file).href)).default;
  for (const k of ['id', 'name', 'slug', 'url', 'email', 'optix', 'optixUrl', 'match', 'reg', 'accn', 'areas', 'nameRe', 'nameGroups'])
    if (c[k] == null) throw new Error(`${file}: missing ${k}`);
  const site = {
    card: null, keyAcc: null, calc: null, naics: null, css: '', sic: {}, pageCap: 18000,
    notFirm: /\b(ASSOCIATION|SOCIETY|BENEVOLENT|SOFTWARE|INDEMNITY|INSURANCE|FUND|CHARITY|CLUB|FEDERATION|INSTITUTE)\b/i,
    notBody: /\b(CONFEDERATION|FEDERATION|TRADE ASSOCIATION)\b/i,
    ...c,
  };
  site.t = {...(c.words ? defaultTerms(site) : {}), ...(c.t || {})};
  site.t.promoOn = site.promo === true ? '1' : '0'; // the sister-brand promos (engine/site.mjs PROMO)
  const REG = site.reg;
  site.css = brandCss(site.color) + (site.css || ''); // the site's colour first, so a site's own css can still override it
  site.fillReg = (s, nation) => { const r = REG[nation] || REG.England; return String(s).replace(/\{reg\}/g, r[0]).replace(/\{regUrl\}/g, r[1]).replace(/\{regLong\}/g, r[2]); };
  site.fillJs = s => fill(s, site.t, 'client script');
  return site;
}

// The site's colour as CSS variables: --blo (accent on light backgrounds), --bhi (accent on dark ones), --brgb (--bhi as
// "r g b" for glows) and --g0..--g3, a light four-stop gradient fanning out from the brand hue for buttons and bars.
export function brandCss(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  let h = !d ? 0 : mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  const cl = (v, a, z) => Math.min(z, Math.max(a, v));
  const rgb = (H, S, L) => { H = (H % 360 + 360) % 360; const c = (1 - Math.abs(2 * L - 1)) * S, x = c * (1 - Math.abs((H / 60) % 2 - 1)), m = L - c / 2;
    const [a, bb, cc] = H < 60 ? [c, x, 0] : H < 120 ? [x, c, 0] : H < 180 ? [0, c, x] : H < 240 ? [0, x, c] : H < 300 ? [x, 0, c] : [c, 0, x];
    return [a, bb, cc].map(v => Math.round((v + m) * 255)); };
  const hx = a => '#' + a.map(v => v.toString(16).padStart(2, '0')).join('');
  const lum = a => { const [R, G, B] = a.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * R + .7152 * G + .0722 * B; };
  const con = (a, z) => { const x = lum(a), y = lum(z); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const S = cl(s, .45, .9), WHITE = [255, 255, 255], DARK = [27, 27, 30];
  let Llo = cl(l, .3, .42); while (Llo > .15 && con(rgb(h, S, Llo), WHITE) < 4.5) Llo -= .01;
  let Lhi = cl(l, .58, .66); while (Lhi < .85 && con(rgb(h, S, Lhi), DARK) < 5) Lhi += .01;
  const lo = rgb(h, S, Llo), hi = rgb(h, S, Lhi);
  const gr = [[-24, .9, .6], [-8, .85, .66], [10, .7, .72], [28, .6, .78]].map(([dh, ds, L]) => hx(rgb(h + dh, cl(S * ds, .35, .85), L)));
  return `:root{--blo:${hx(lo)};--bhi:${hx(hi)};--brgb:${hi.join(' ')};--g0:${gr[0]};--g1:${gr[1]};--g2:${gr[2]};--g3:${gr[3]}}`;
}
