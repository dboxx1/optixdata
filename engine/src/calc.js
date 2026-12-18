// Scaffolding cost calculator: a rough guide from scaffold area: a set-up charge plus a rate per square metre that
// covers putting the scaffold up, taking it down and the included hire weeks, then a weekly rate after that. Config from build.mjs (CALC_CFG).
(() => {
  const C = window.FC, $ = i => document.getElementById(i);
  if (!C) return;
  const gb = n => Math.round(n).toLocaleString('en-GB');
  const gbp = n => '£' + gb(n);
  const r10 = n => Math.round(n / 10) * 10, r50 = n => Math.round(n / 50) * 50;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'})[c]);
  const J = Object.fromEntries(C.jobs.map(([k, l, sides, d]) => [k, {l, sides, d}]));
  const job = $('cj'), st = $('cs'), wd = $('cw'), dp = $('cd'), wk = $('cwk'), rg = $('crg'), lic = $('clic');
  const num = (el, lo, hi, dflt) => { const v = +el.value; return v >= lo && v <= hi ? v : dflt; };

  // which size fields apply to the job
  const fields = () => {
    const k = job.value, fixed = J[k].sides < 0;
    for (const el of document.querySelectorAll('#cf [data-sz]')) {
      const inp = el.querySelector('input,select');
      const need = !fixed && (inp === st || (inp === wd && k !== 'gable') || (inp === dp && ['three', 'wrap', 'gable'].includes(k)));
      el.hidden = !need;
    }
  };
  const load = () => {
    const u = new URLSearchParams(location.search);
    if (u.get('j') && J[u.get('j')]) job.value = u.get('j');
    if (['1', '2', '3', '4'].includes(u.get('s'))) st.value = u.get('s');
    if (+u.get('w') > 0) wd.value = +u.get('w');
    if (+u.get('d') > 0) dp.value = +u.get('d');
    if (+u.get('wk') > 0) wk.value = +u.get('wk');
    if (u.get('rg') != null && [...rg.options].some(o => o.value === u.get('rg'))) rg.value = u.get('rg');
    lic.checked = u.get('lic') === '1';
    fields();
  };

  const run = () => {
    const k = job.value, j = J[k], n = +st.value, W = num(wd, 2, 60, 8), D = num(dp, 2, 60, 8), weeks = Math.round(num(wk, 1, 52, 6)), R = rg.value;
    const place = R === '' ? 'the UK' : C.regions[+R], f = R === '' ? 1 : (C.region[C.regions[+R]] || 1);
    const h = n * C.storey + C.top;
    const runs = {front:[W], two:[W, W], three:[W, W, D], wrap:[W, W, D, D], gable:[D]}[k] || [];
    const area = runs.reduce((a, b) => a + b, 0) * h;
    const fixed = j.sides < 0;
    let base, wkly;
    if (fixed) { base = C.fixed[k]; wkly = C.extFixed; }
    else {
      base = [C.setup[0] + area * C.rate[0], C.setup[1] + area * C.rate[1]];
      wkly = [C.extBase[0] + area * C.ext[0], C.extBase[1] + area * C.ext[1]];
    }
    base = base.map(v => v * f); wkly = wkly.map(v => v * f);
    const extra = Math.max(0, weeks - C.inclWeeks);
    const months = Math.ceil(weeks / 4.33), licence = lic.checked ? C.licence * months : 0;
    const tot = [base[0] + wkly[0] * extra + licence, base[1] + wkly[1] * extra + licence].map(r50);

    $('cline').textContent = [j.l, fixed ? null : `${n} ${n === 1 ? 'storey' : 'storeys'}`, `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`, R === '' ? 'All of the UK' : place].filter(Boolean).join(' · ');
    const kpi = (v, l, s) => `<div class="kpi"><dt>${esc(l)}</dt><dd>${v}</dd>${s ? `<span class="ks">${esc(s)}</span>` : ''}</div>`;
    $('ckp').innerHTML = [
      kpi(`${gbp(tot[0])}–${gbp(tot[1])}`, 'Rough total', `Before VAT · ${weeks} ${weeks === 1 ? 'week' : 'weeks'}`),
      kpi(`${gbp(r50(base[0]))}–${gbp(r50(base[1]))}`, 'Up, down and hire', `Includes ${C.inclWeeks} weeks’ hire`),
      kpi(`${gbp(r10(wkly[0]))}–${gbp(r10(wkly[1]))}`, 'Each extra week', extra ? `${extra} extra ${extra === 1 ? 'week' : 'weeks'} in this estimate` : `After week ${C.inclWeeks}`),
      kpi(fixed ? '—' : `${gb(area)} m²`, 'Scaffold area', fixed ? 'Priced as a single job' : `${runs.length === 1 ? '1 side' : runs.length + ' sides'}, about ${h.toFixed(1)} m high`),
    ].join('');

    const rows = [
      ['What it covers', esc(j.d)],
      ...(fixed ? [] : [['Scaffold area', `${runs.map(x => x + ' m').join(' + ')} long × ${h.toFixed(1)} m high (${n} ${n === 1 ? 'storey' : 'storeys'} at ${C.storey} m plus ${C.top} m above the eaves) = <b>${gb(area)} m²</b>`]]),
      ['Up, down and first ' + C.inclWeeks + ' weeks', fixed ? `${gbp(base[0])} to ${gbp(base[1])} for this kind of job` : `Set-up ${gbp(C.setup[0])} to ${gbp(C.setup[1])}, plus ${gb(area)} m² at £${C.rate[0]} to £${C.rate[1]} per m²: <b>${gbp(r50(base[0]))} to ${gbp(r50(base[1]))}</b>`],
      ['Extra weeks', extra ? `${extra} × ${gbp(r10(wkly[0]))} to ${gbp(r10(wkly[1]))} = <b>${gbp(r10(wkly[0] * extra))} to ${gbp(r10(wkly[1] * extra))}</b>` : `None: ${weeks} ${weeks === 1 ? 'week is' : 'weeks are'} within the usual included hire`],
      ...(lic.checked ? [['Council licence', `About ${gbp(C.licence)} a month × ${months} = <b>${gbp(licence)}</b>. Fees vary by council.`]] : []),
      ...(f !== 1 ? [['Region', `${esc(place)} prices run about ${Math.round(Math.abs(f - 1) * 100)}% ${f > 1 ? 'above' : 'below'} the UK average`]] : []),
      ['Not included', 'VAT, sheeting or netting, loading bays, alarms, temporary roofs, difficult access and anything a design engineer has to sign off'],
    ];
    $('cbd').innerHTML = `<dl class="kv">${rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${b}</dd>`).join('')}</dl>`;

    const near = R === '' ? Object.values(C.near).flat().slice(0, 8) : (C.near[R] || []);
    $('cft').textContent = `⟪Pros⟫ to ask for a quote${R === '' ? '' : ' in ' + place}`;
    $('cfn').textContent = R === '' ? 'Pick a region to see firms near you' : `${gb(near.length)} shown`;
    const name = x => x[1] ? `<a class="bn" href="${esc(x[1])}">${esc(x[0])}</a>` : `<span class="bn">${esc(x[0])}</span>`;
    $('crows').innerHTML = near.length ? near.map(x => `<tr><td>${name(x)}<small class="cm">${esc(x[2])}</small></td><td>${esc(x[2] || '—')}</td><td><a href="https://${esc(x[3])}/" rel="nofollow noopener" target="_blank">${esc(x[3])}\u2060<span class="xa" aria-hidden="true"></span></a></td><td>${esc(x[4] || '—')}</td></tr>`).join('')
      : `<tr><td colspan="4">No firm with a confirmed website in ${esc(place)} yet. <a href="${esc(C.dir)}">Browse the directory</a></td></tr>`;

    const u = new URLSearchParams(); u.set('j', k); if (!fixed) { u.set('s', n); u.set('w', W); if (['three', 'wrap', 'gable'].includes(k)) u.set('d', D); } u.set('wk', weeks); if (R !== '') u.set('rg', R); if (lic.checked) u.set('lic', '1');
    history.replaceState(null, '', location.pathname + '?' + u);
  };

  load(); run(); if (window.sdAcc) sdAcc();
  job.addEventListener('change', () => { fields(); run(); });
  for (const el of [st, rg, lic]) el.addEventListener('change', run);
  for (const el of [wd, dp, wk]) el.addEventListener('input', () => { clearTimeout(el._t); el._t = setTimeout(run, 250); });
  $('capply').addEventListener('click', () => { if (window.sdFilters) sdFilters(false); $('ckp').scrollIntoView({block:'start'}); });
})();
