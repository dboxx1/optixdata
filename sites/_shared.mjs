// Shared bits for the site configs: one regulator for all four nations, and the accreditations that turn up in
// many industries (with the patterns the crawler uses to spot them on a firm's own website).
export const allNations = r => ({England: r, Wales: r, Scotland: r, 'Northern Ireland': r});

export const ACC = {
  chas: ['CHAS', /\bCHAS\b|chas\.co\.uk/i],
  safecontractor: ['SafeContractor', /safe-?contractor/i],
  constructionline: ['Constructionline', /constructionline/i],
  smas: ['SMAS Worksafe', /\bSMAS\b|smas worksafe/i],
  acclaim: ['Acclaim', /acclaim accreditation/i],
  iso: ['ISO certified', /\bISO ?(9001|14001|45001|27001|41001)\b/i],
  iso14001: ['ISO 14001', /\bISO ?14001\b/i],
  iip: ['Investors in People', /investors in people/i],
  cyber: ['Cyber Essentials', /cyber essentials/i],
  lw: ['Living Wage employer', /living wage (employer|foundation)|accredited living wage/i],
};
// pick shared accreditations by key and add the site's own: returns {accn: {key: label}, accRe: {key: RegExp}}
export const accreditations = (own, shared = []) => {
  const all = {...Object.fromEntries(Object.entries(own)), ...Object.fromEntries(shared.map(k => [k, ACC[k]]))};
  return {accn: Object.fromEntries(Object.entries(all).map(([k, [l]]) => [k, l])), accRe: Object.fromEntries(Object.entries(all).map(([k, [, re]]) => [k, re]))};
};
// services: {key: [label, RegExp]} -> {areas: {key: label}, areaRe: {key: RegExp}}
export const services = s => ({areas: Object.fromEntries(Object.entries(s).map(([k, [l]]) => [k, l])), areaRe: Object.fromEntries(Object.entries(s).map(([k, [, re]]) => [k, re]))});
