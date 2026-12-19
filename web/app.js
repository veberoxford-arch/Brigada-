/* Мои бригады — логика приложения. Работает в браузере, в артефакте Claude и внутри Android-приложения (window.AndroidBridge). */
(function () {
'use strict';
const $ = i => document.getElementById(i);
const NB = window.AndroidBridge || null;
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = x => Math.round((+x || 0) * 100) / 100;
const fdm = s => s ? s.slice(8, 10) + '.' + s.slice(5, 7) : '';
const today = () => ds(new Date());
const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const safeId = s => String(s).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60) || nid();
const cap = s => s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s;

/* ---------- language ---------- */
const LANGS = ['ru', 'uk', 'sk', 'en'];
const LOC = { ru: 'ru-RU', uk: 'uk-UA', sk: 'sk-SK', en: 'en-GB' };
let L = 'ru', F = {};
function sysLang() {
  const list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en']).map(x => String(x).toLowerCase());
  for (const l of list) {
    const b = l.split('-')[0];
    if (b === 'ru' || b === 'be') return 'ru';
    if (b === 'uk') return 'uk';
    if (b === 'sk' || b === 'cs') return 'sk';
    if (b === 'en') return 'en';
  }
  return 'en';
}
function setLang() {
  const want = S.set.lang;
  L = LANGS.includes(want) ? want : sysLang();
  const loc = LOC[L];
  const mk = (o) => { try { return new Intl.NumberFormat(loc, o); } catch (e) { return new Intl.NumberFormat('en-GB', o); } };
  F = {
    eur: (() => { try { return new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR', currencyDisplay: 'narrowSymbol' }); } catch (e) { return mk({ style: 'currency', currency: 'EUR' }); } })(),
    num: mk({ maximumFractionDigits: 2 }),
    one: mk({ maximumFractionDigits: 1 }),
    pr: new Intl.PluralRules(loc),
    mon: new Intl.DateTimeFormat(loc, { month: 'long' }),
    monS: new Intl.DateTimeFormat(loc, { month: 'short' }),
    wd: new Intl.DateTimeFormat(loc, { weekday: 'short' })
  };
}
const D = () => window.I18N[L] || window.I18N.ru;
function t(k, ...a) {
  let s = D()[k];
  if (s == null) s = window.I18N.ru[k];
  if (s == null) s = k;
  return String(s).replace(/\{(\d)\}/g, (m, i) => a[i] ?? '');
}
function pl(n, key) { const f = (D()._pl || {})[key] || {}; return f[F.pr.select(n)] || f.other || ''; }
const cnt = (n, key) => n + ' ' + pl(n, key);
const eur = x => F.eur.format(r2(x)).replace(/\s/g, '\u00a0');
const neg = x => x > 0 ? '−' + eur(x) : eur(0);
const hf = x => F.num.format(r2(x)) + '\u00a0' + t('h');
const f1 = x => F.one.format(x);
const pct = x => F.num.format(r2(x)) + '%';
const monName = ym => { const [y, m] = ym.split('-').map(Number); return cap(F.mon.format(new Date(y, m - 1, 15))) + ' ' + y; };
const monShort = m => cap(F.monS.format(new Date(2024, m, 15)).replace(/\.$/, ''));
const wdShort = i => cap(F.wd.format(new Date(2024, 0, 1 + i)).replace(/\.$/, '')); /* 2024-01-01 is Monday */

function applyI18n() {
  document.documentElement.lang = L;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll('[data-tp]').forEach(e => { e.placeholder = t(e.dataset.tp); });
  document.querySelectorAll('[data-ta]').forEach(e => { e.setAttribute('aria-label', t(e.dataset.ta)); });
  document.querySelectorAll('[data-tvar]').forEach(e => { e.textContent = t('variant', e.dataset.tvar); });
  $('nStars').setAttribute('aria-label', t('rating'));
  [...$('nStars').children].forEach((b, i) => b.setAttribute('aria-label', t('of5', i + 1)));
}

/* ---------- state ---------- */
const DEF = { rate: 6.5, exempt: true, nczd: true, socFree: 200, socRate: 7, ncLimit: 497.23, taxRate: 19, lang: 'auto', theme: 'auto' };
const LS = 'brigady-v1', LC = 'brigady-calc';
const S = { shifts: {}, months: {}, notes: {}, set: { ...DEF } };
function readStore() {
  try { const raw = NB ? NB.load() : localStorage.getItem(LS); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}
{ const d = readStore(); if (d) { S.shifts = d.shifts || {}; S.months = d.months || {}; S.notes = d.notes || {}; S.set = { ...DEF, ...(d.set || {}) }; } }
function cache() {
  const j = JSON.stringify(S);
  try { if (NB) NB.save(j); else localStorage.setItem(LS, j); } catch (e) { }
}
let wk = monday(new Date()), sm = today().slice(0, 7), aD = today(), aMode = 'm', aFrom = '', aTo = '', tab = 'week';
let edit = null, pid = null, nEdit = null, nStar = 0;

/* ---------- money ---------- */
const mins = s => { if (!s) return 0; const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
const hrs = s => { let d = mins(s.to) - mins(s.from); if (d < 0) d += 1440; d -= (+s.brk || 0); return Math.max(0, d) / 60; };
const gross = s => hrs(s) * (+s.rate || 0);
function calc(ym, extra) {
  const st = S.set;
  let list = Object.values(S.shifts).filter(s => s.date && s.date.startsWith(ym));
  if (extra) list = list.concat([extra]);
  const h = list.reduce((a, s) => a + hrs(s), 0), g = r2(list.reduce((a, s) => a + gross(s), 0));
  const socBase = st.exempt ? Math.max(0, g - (+st.socFree || 0)) : g;
  const soc = r2(socBase * (+st.socRate || 0) / 100), pen = r2(soc * 4 / 7), inv = r2(soc - pen);
  const base = r2(g - soc), taxBase = st.nczd ? Math.max(0, base - (+st.ncLimit || 0)) : base, tax = r2(taxBase * (+st.taxRate || 0) / 100);
  return { list, h, g, soc, pen, inv, tax, net: r2(g - soc - tax), socBase, base, taxBase };
}
const shiftYm = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const paidShare = c => { const pg = c.list.filter(x => x.paid).reduce((a, x) => a + gross(x), 0); return c.g > 0 ? pg / c.g : 0; };
const key = p => String(p || '').trim().toLowerCase();
function rating(place) { const l = Object.values(S.notes).filter(n => key(n.place) === key(place) && +n.stars > 0); return l.length ? { avg: l.reduce((a, n) => a + +n.stars, 0) / l.length, n: l.length } : null; }
const starsH = v => { const r = Math.round(v); return `<span class="stars" aria-label="${esc(t('of5', f1(v)))}">${'★'.repeat(r)}<i>${'★'.repeat(5 - r)}</i></span>`; };
function freq(k) {
  const c = {}, nm = {};
  Object.values(S.shifts).forEach(s => { const v = String(s[k] || '').trim(); if (v) { c[key(v)] = (c[key(v)] || 0) + 1; nm[key(v)] = v; } });
  return Object.keys(c).filter(x => c[x] > 2).sort((a, b) => c[b] - c[a]).map(x => nm[x]);
}
const lastAt = p => Object.values(S.shifts).filter(s => key(s.place) === key(p)).sort((a, b) => (b.date + b.from).localeCompare(a.date + a.from))[0];
let tt; function toast(s) { $('toast').textContent = s; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2200); }

/* ---------- week ---------- */
function renderHeads() { document.querySelectorAll('.mName:not(#aLabel)').forEach(e => e.textContent = monName(sm)); }
function renderWeekHero() {
  const c = calc(sm), sh = paidShare(c), up = c.list.filter(x => !x.paid).length, pn = r2(c.net * sh);
  $('wNet').textContent = eur(c.net);
  $('wSub').textContent = hf(c.h) + ' · ' + cnt(c.list.length, 'shift') + (c.list.length ? ' · ' + (up ? t('unpaid_n', up) : t('all_paid')) : '');
  $('wLeg').innerHTML = `<span>${esc(t('paid_approx', eur(pn)))}</span><span>${esc(t('wait_approx', eur(c.net - pn)))}</span>`;
  $('wBar').style.width = sh * 100 + '%';
}
function shBtn(s) {
  const paid = !!s.paid;
  return `<div class="shc"><button class="sh" data-id="${esc(s.id)}"><div class="t1"><span class="pl">${esc(s.place || t('no_name'))}</span>${s.dept ? ` <span class="dp">${esc(s.dept)}</span>` : ''}</div><div class="t2"><span class="tm">${esc(s.from)}–${esc(s.to)} · ${hf(hrs(s))}${+s.brk ? ' · −' + esc(s.brk) + '\u00a0' + t('min') : ''}</span><span class="n">${eur(gross(s))}</span></div></button><button class="pi${paid ? ' ok' : ''}" data-pay="${esc(s.id)}" aria-label="${esc(paid ? t('aria_paid_edit') : t('aria_mark_paid'))}">${esc(paid ? t('pill_paid', fdm(s.paidOn)) : t('pill_unpaid'))}</button></div>`;
}
function renderWeek() {
  const td = today(), days = []; let h = 0, g = 0;
  for (let i = 0; i < 7; i++) { const d = new Date(wk); d.setDate(d.getDate() + i); days.push(ds(d)); }
  const by = {}; Object.values(S.shifts).forEach(s => { (by[s.date] = by[s.date] || []).push(s); });
  $('days').innerHTML = days.map((d, i) => {
    const l = (by[d] || []).sort((a, b) => a.from.localeCompare(b.from)); l.forEach(s => { h += hrs(s); g += gross(s); });
    return `<div class="day${d === td ? ' today' : ''}${l.length ? '' : ' off'}"><div class="dd"><b>${esc(wdShort(i))}</b><span class="n">${fdm(d)}</span><button class="plus" data-add="${d}" aria-label="${esc(t('aria_add_day', fdm(d)))}">+</button></div>${l.length ? `<div class="shs">${l.map(shBtn).join('')}</div>` : ''}</div>`;
  }).join('');
  $('wTitle').textContent = `${fdm(days[0])} – ${fdm(days[6])}.${days[6].slice(0, 4)}`;
  $('wTot').textContent = t('week_total', hf(h), eur(g));
}
function renderUp() {
  const td = today(), l = Object.values(S.shifts).filter(s => s.date >= td).sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from)).slice(0, 12);
  $('up').innerHTML = l.length ? l.map(s => { const d = pd(s.date); return `<li><button data-id="${esc(s.id)}"><span class="dt n">${fdm(s.date)}<small>${esc(wdShort((d.getDay() + 6) % 7))}</small></span><span class="w"><span class="dot${s.paid ? ' ok' : ''}"></span><b>${esc(s.place || t('no_name'))}</b> ${esc(s.dept || '')}<br><span class="n">${esc(s.from)}–${esc(s.to)} · ${hf(hrs(s))}</span></span><span class="r n">${eur(gross(s))}</span></button></li>`; }).join('') : `<li class="empty">${esc(t('no_upcoming'))}</li>`;
}

/* ---------- earnings ---------- */
function renderEarn() {
  const c = calc(sm), st = S.set, sh = paidShare(c), rate = +st.socRate || 0;
  $('eNet').textContent = eur(c.net);
  $('eSub').textContent = t('earn_sub', eur(c.g), hf(c.h));
  const parts = [[t('leg_net'), c.net, 'var(--green)'], [t('leg_pen'), c.pen, 'currentColor'], [t('leg_inv'), c.inv, '#8a8f98'], [t('leg_tax'), c.tax, 'var(--red)']];
  $('eBar').innerHTML = c.g ? parts.map(([, v, col]) => v > 0 ? `<i style="width:${v / c.g * 100}%;background:${col}"></i>` : '').join('') : '';
  $('eLeg').innerHTML = parts.map(([l, v, col]) => `<span><i style="background:${col}"></i>${esc(l)} ${eur(v)}</span>`).join('');
  const by = {};
  c.list.forEach(s => { const k = (s.place || t('no_name')).trim(), o = by[k] = by[k] || { h: 0, g: 0, n: 0 }; o.h += hrs(s); o.g += gross(s); o.n++; });
  const socP = st.exempt ? (c.g > +st.socFree ? t('s_soc_p_ex', eur(+st.socFree), eur(c.socBase)) : t('s_soc_p_under', eur(+st.socFree))) : t('s_soc_p_noex');
  const ln = (a, b) => `<div class="ln"><span>${esc(a)}</span><span class="n">${b}</span></div>`;
  $('eSteps').innerHTML =
    `<div class="stp"><div class="sh2"><b>${esc(t('s_gross'))}</b><span class="n">${eur(c.g)}</span></div><p>${esc(t('s_gross_p'))}</p>${Object.entries(by).map(([p, v]) => ln(p + ' · ' + cnt(v.n, 'shift') + ' · ' + hf(v.h), eur(v.g))).join('') || ln(t('s_no_shifts'), '')}</div>` +
    `<div class="stp"><div class="sh2"><b>${esc(t('s_soc'))}</b><span class="n">${neg(c.soc)}</span></div><p>${esc(socP)}</p>${ln(t('s_pen', pct(rate * 4 / 7)), neg(c.pen))}${ln(t('s_inv', pct(rate * 3 / 7)), neg(c.inv))}${ln(t('s_zdr'), eur(0))}</div>` +
    `<div class="stp"><div class="sh2"><b>${esc(t('s_tax'))}</b><span class="n">${neg(c.tax)}</span></div><p>${esc(t('s_tax_p'))}</p>${ln(t('s_base'), eur(c.base))}${st.nczd ? ln(t('s_ncz', eur(+st.ncLimit)), neg(Math.min(c.base, +st.ncLimit))) : ''}${ln(t('s_taxed', pct(+st.taxRate)), eur(c.taxBase))}</div>` +
    `<div class="stp tot"><div class="sh2"><b>${esc(t('s_net'))}</b><span class="n">${eur(c.net)}</span></div></div><p class="fine">${esc(t('s_fine'))}</p>`;
  const P = v => r2(v * sh), O = v => r2(v - r2(v * sh)), mm = (v, f) => f ? neg(v) : eur(v);
  const rows = [[t('row_gross'), c.g, 0], [t('row_soc'), c.soc, 1], [t('row_tax'), c.tax, 1], [t('row_net'), c.net, 0]];
  $('eSplit').innerHTML = `<thead><tr><th></th><th>${esc(t('col_paid'))}</th><th>${esc(t('col_owed'))}</th><th>${esc(t('col_total'))}</th></tr></thead><tbody>${rows.map(([l, v, f], i) => `<tr class="${i === 3 ? 'net' : ''}"><td>${esc(l)}</td><td>${mm(P(v), f)}</td><td>${mm(O(v), f)}</td><td>${mm(v, f)}</td></tr>`).join('')}</tbody>`;
}
function renderPay() {
  if ($('pay').contains(document.activeElement)) return;
  const yms = [...new Set(Object.values(S.shifts).map(s => s.date.slice(0, 7)))].sort().reverse();
  $('pay').innerHTML = yms.length ? yms.map(ym => {
    const c = calc(ym), m = S.months[ym] || {}, np = c.list.filter(x => x.paid).length, all = np === c.list.length && np > 0;
    const pds = [...new Set(c.list.filter(x => x.paid && x.paidOn).map(x => x.paidOn))].sort().map(fdm);
    const amt = m.amount != null && m.amount !== '' ? +m.amount : null, diff = amt != null ? r2(amt - c.net) : null;
    const mn = esc(monName(ym));
    return `<tr class="${all ? 'ok' : ''}"><td><b>${mn}</b><div class="cnt">${esc(t('pay_count', np, c.list.length))}${pds.length ? ' · ' + pds.join(', ') : ''}</div></td><td class="n" data-l="${esc(t('th_hours'))}">${hf(c.h)}</td><td class="n" data-l="${esc(t('th_gross'))}">${eur(c.g)}</td><td class="n" data-l="${esc(t('th_net'))}"><b>${eur(c.net)}</b></td><td data-l="${esc(t('th_came'))}"><div class="pd"><input type="checkbox" data-paid="${ym}" ${all ? 'checked' : ''} aria-label="${esc(t('aria_month_paid', monName(ym)))}"><input type="number" step="0.01" min="0" inputmode="decimal" placeholder="${esc(t('pay_amount_ph'))}" data-amt="${ym}" value="${amt ?? ''}" aria-label="${esc(t('aria_month_amt', monName(ym)))}">${diff != null ? `<span class="cnt n">${diff >= 0 ? '+' : '−'}${eur(Math.abs(diff))}</span>` : ''}</div></td></tr>`;
  }).join('') : `<tr><td colspan="5" class="empty">${esc(t('pay_empty'))}</td></tr>`;
}
const SK = [['sRate', 'rate'], ['sFree', 'socFree'], ['sSoc', 'socRate'], ['sLim', 'ncLimit'], ['sTax', 'taxRate']];
function renderSet() {
  const a = document.activeElement;
  SK.forEach(([i, k]) => { if (a !== $(i)) $(i).value = S.set[k]; });
  $('sEx').checked = !!S.set.exempt; $('sNc').checked = !!S.set.nczd;
  $('sLang').value = LANGS.includes(S.set.lang) ? S.set.lang : 'auto';
  $('sTheme').value = ['light', 'dark'].includes(S.set.theme) ? S.set.theme : 'auto';
}

/* ---------- analytics ---------- */
function range() {
  const d = pd(aD), y = d.getFullYear(), m = d.getMonth();
  if (aMode === 'w') { const a = monday(d), b = new Date(a); b.setDate(b.getDate() + 6); return { a: ds(a), b: ds(b), label: fdm(ds(a)) + ' – ' + fdm(ds(b)), by: 'd' }; }
  if (aMode === 'm') return { a: ds(new Date(y, m, 1)), b: ds(new Date(y, m + 1, 0)), label: monName(y + '-' + pad(m + 1)), by: '' };
  if (aMode === 'h') { const s0 = m < 6 ? 0 : 6; return { a: ds(new Date(y, s0, 1)), b: ds(new Date(y, s0 + 6, 0)), label: monShort(s0) + '–' + monShort(s0 + 5) + ' ' + y, by: 'm' }; }
  if (aMode === 'y') return { a: y + '-01-01', b: y + '-12-31', label: String(y), by: 'm' };
  let a = aFrom || ds(new Date(y, m, 1)), b = aTo || today(); if (a > b) [a, b] = [b, a];
  return { a, b, label: '', by: (pd(b) - pd(a)) / 864e5 > 45 ? 'm' : 'd' };
}
function renderStats() {
  const R = range(); $('aLabel').textContent = R.label;
  document.querySelectorAll('[data-am]').forEach(b => b.setAttribute('aria-pressed', b.dataset.am === aMode));
  $('aCust').hidden = aMode !== 'c'; $('aNav').style.visibility = aMode === 'c' ? 'hidden' : '';
  if (aMode === 'c') { if (document.activeElement !== $('aFrom')) $('aFrom').value = R.a; if (document.activeElement !== $('aTo')) $('aTo').value = R.b; }
  const K = {}, kf = ym => { if (!(ym in K)) { const c = calc(ym); K[ym] = c.g ? c.net / c.g : 0; } return K[ym]; };
  const list = Object.values(S.shifts).filter(s => s.date >= R.a && s.date <= R.b);
  const pl_ = {}, T = { g: 0, net: 0, h: 0, n: 0 }, ser = {};
  list.forEach(s => {
    const g = gross(s), nt = g * kf(s.date.slice(0, 7)), h = hrs(s), p = (s.place || t('no_name')).trim(), o = pl_[key(p)] = pl_[key(p)] || { name: p, g: 0, net: 0, h: 0, n: 0 };
    o.g += g; o.net += nt; o.h += h; o.n++; T.g += g; T.net += nt; T.h += h; T.n++;
    const sk = R.by === 'm' ? s.date.slice(0, 7) : s.date; ser[sk] = (ser[sk] || 0) + nt;
  });
  $('aKpi').innerHTML = [[t('k_net'), eur(T.net)], [t('k_gross'), eur(T.g)], [t('k_hours'), hf(T.h)], [t('k_shifts'), T.n], [t('k_rate'), T.h ? eur(T.net / T.h) : '—']].map(([l, v]) => `<div><span>${esc(l)}</span><b class="n">${v}</b></div>`).join('');
  const Ls = Object.values(pl_).sort((a, b) => b.net - a.net), mx = Ls.length ? Ls[0].net || 1 : 1;
  $('aPlaces').innerHTML = Ls.length ? Ls.map(o => { const rt = rating(o.name); return `<div class="br"><div class="bt"><b>${esc(o.name)}</b>${rt ? starsH(rt.avg) : ''}<span class="n">${eur(o.net)}</span></div><div class="bb"><i style="width:${Math.max(0, o.net) / mx * 100}%"></i></div><div class="bs n">${esc(cnt(o.n, 'shift'))} · ${hf(o.h)} · ${esc(t('gross_w'))} ${eur(o.g)} · ${o.h ? eur(o.net / o.h) : '—'}${esc(t('per_h'))}</div></div>`; }).join('') : `<p class="empty">${esc(t('no_period'))}</p>`;
  const keys = [];
  if (R.by === 'm') { let k = R.a.slice(0, 7); while (k <= R.b.slice(0, 7)) { keys.push(k); k = shiftYm(k, 1); } }
  else if (R.by === 'd') { const x = pd(R.a), e = pd(R.b); while (x <= e) { keys.push(ds(x)); x.setDate(x.getDate() + 1); } }
  $('aSerW').hidden = !keys.length; $('aSerT').textContent = R.by === 'm' ? t('by_month') : t('by_day');
  const mm = Math.max(1, ...keys.map(k => ser[k] || 0)), multiY = R.a.slice(0, 4) !== R.b.slice(0, 4);
  $('aSer').innerHTML = keys.map(k => { const v = ser[k] || 0, lb = R.by === 'm' ? monShort(+k.slice(5) - 1) + (multiY ? ' ' + k.slice(2, 4) : '') : wdShort((pd(k).getDay() + 6) % 7) + ' ' + fdm(k); return `<div class="mr"><span>${esc(lb)}</span><div class="bb"><i style="width:${v / mm * 100}%"></i></div><span class="n">${v ? eur(v) : '—'}</span></div>`; }).join('');
}

/* ---------- notes ---------- */
function renderNotes() {
  const P = {}, add = p => { const k = key(p); return k ? (P[k] = P[k] || { name: String(p).trim(), notes: [], n: 0, h: 0, g: 0, last: '' }) : null; };
  Object.values(S.shifts).forEach(s => { const o = add(s.place); if (!o) return; o.n++; o.h += hrs(s); o.g += gross(s); if (s.date > o.last) o.last = s.date; });
  Object.values(S.notes).forEach(n => { const o = add(n.place); if (!o) return; o.notes.push(n); if ((n.date || '') > o.last) o.last = n.date || ''; });
  const Ls = Object.values(P).sort((a, b) => b.last.localeCompare(a.last));
  $('nList').innerHTML = Ls.length ? Ls.map(o => {
    const rt = rating(o.name); o.notes.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return `<article class="pc"><div class="ph"><div><h3>${esc(o.name)}</h3>${rt ? `${starsH(rt.avg)} <span class="n">${f1(rt.avg)}</span> <span class="mute" style="font-size:13px">(${rt.n})</span>` : `<span class="mute" style="font-size:14px">${esc(t('no_rating'))}</span>`}</div><button data-nadd="${esc(o.name)}">${esc(t('add_note'))}</button></div>${o.n ? `<div class="ps n">${esc(cnt(o.n, 'shift'))} · ${hf(o.h)} · ${eur(o.g)} ${esc(t('gross_w'))} · ${o.h ? eur(o.g / o.h) : '—'}${esc(t('per_h'))}</div>` : ''}${o.notes.map(n => `<button class="nt" data-nid="${esc(n.id)}">${+n.stars ? starsH(+n.stars) : ''}<span class="nd n">${fdm(n.date)}.${esc(String(n.date || '').slice(0, 4))}</span>${n.text ? `<p>${esc(n.text)}</p>` : ''}</button>`).join('')}</article>`;
  }).join('') : `<p class="empty">${esc(t('no_notes'))}</p>`;
}

/* ---------- compare ---------- */
const COLS = '<div class="col" tabindex="0" data-ta="hours_aria"></div><b>:</b><div class="col" tabindex="0" data-ta="minutes_aria"></div>';
document.querySelectorAll('.wh').forEach(w => { w.innerHTML = COLS; });
$('cgrid').innerHTML = ['A', 'B'].map(X => `<div class="cp" id="c${X}"><div class="cph"><h2 data-tvar="${X}"></h2><span id="c${X}_rt"></span></div><div class="fg"><label class="full qsw"><span data-t="place"></span><input id="c${X}_place" data-qs="place" data-tp="ph_place" autocomplete="off"></label><label class="full"><span data-t="date"></span><input type="date" id="c${X}_date"></label><div class="tp"><div class="pk"><span data-t="start"></span><div class="wh" data-for="c${X}_from">${COLS}</div></div><div class="pk"><span data-t="end"></span><div class="wh" data-for="c${X}_to">${COLS}</div></div><input type="hidden" id="c${X}_from"><input type="hidden" id="c${X}_to"></div><label><span data-t="brk"></span><input type="number" id="c${X}_brk" min="0" step="5" inputmode="numeric" placeholder="0"></label><label><span data-t="rate"></span><input type="number" id="c${X}_rate" min="0" step="0.01" inputmode="decimal"></label></div><div class="cres" id="c${X}_res"></div><button type="button" class="pri wide" data-cadd="${X}" data-t="c_add"></button></div>`).join('');
const CF = ['place', 'date', 'from', 'to', 'brk', 'rate'];
const calcVal = X => ({ place: $('c' + X + '_place').value.trim(), date: $('c' + X + '_date').value, from: $('c' + X + '_from').value, to: $('c' + X + '_to').value, brk: +$('c' + X + '_brk').value || 0, rate: $('c' + X + '_rate').value === '' ? +S.set.rate : +$('c' + X + '_rate').value });
function saveCalc() { try { const o = {}; ['A', 'B'].forEach(X => { o[X] = {}; CF.forEach(f => o[X][f] = $('c' + X + '_' + f).value); }); localStorage.setItem(LC, JSON.stringify(o)); } catch (e) { } }
function calcRes() {
  const R = {};
  ['A', 'B'].forEach(X => {
    const v = calcVal(X), dt = v.date || today(), h = hrs(v), g = gross(v), ym = dt.slice(0, 7), mnet = r2(calc(ym, { ...v, date: dt }).net - calc(ym).net);
    R[X] = { v, h, g, mnet };
    const rt = v.place ? rating(v.place) : null; $('c' + X + '_rt').innerHTML = rt ? starsH(rt.avg) + ` <span class="n">${f1(rt.avg)}</span>` : '';
    $('c' + X + '_res').innerHTML = [[t('c_hours'), hf(h)], [t('c_gross'), eur(g)], [t('c_net'), eur(mnet)], [t('c_rate'), h ? eur(mnet / h) : '—']].map(([a, b]) => `<div><span>${esc(a)}</span><b class="n">${b}</b></div>`).join('');
  });
  const a = R.A, b = R.B, mx = Math.max(a.mnet, b.mnet, 1);
  $('cmp').innerHTML = ['A', 'B'].map(X => { const o = R[X], rt = o.v.place ? rating(o.v.place) : null; return `<div class="cr"><div class="ct"><b>${X} · ${esc(o.v.place || t('unnamed'))}</b>${rt ? starsH(rt.avg) : ''}<span class="n">${eur(o.mnet)}</span></div><div class="pbar2"><i style="width:${Math.max(0, o.mnet) / mx * 100}%"></i></div></div>`; }).join('') + `<p class="verd">${esc(a.mnet === b.mnet ? t('same') : t('better', a.mnet > b.mnet ? 'A' : 'B', eur(Math.abs(a.mnet - b.mnet))))}</p>`;
  $('cA').classList.toggle('win', a.mnet > b.mnet); $('cB').classList.toggle('win', b.mnet > a.mnet);
}
$('cgrid').addEventListener('input', () => { calcRes(); saveCalc(); });

/* ---------- time wheels with inertia ---------- */
const RH = 44, HRS = [...Array(24)].map((_, i) => pad(i)), MINS = [...Array(12)].map((_, i) => pad(i * 5));
function mkCol(c, vals) { c._v = vals; c._p = c._p || 0; c.innerHTML = '<div class="in">' + vals.map(v => `<div class="it">${v}</div>`).join('') + '</div>'; c._in = c.firstChild; c._its = [...c._in.children]; c._p = Math.min(c._p, (vals.length - 1) * RH); draw(c); }
function draw(c) {
  const p = c._p; c._in.style.transform = `translateY(${RH - p}px)`;
  c._its.forEach((e, i) => { const d = (i * RH - p) / RH, a = Math.abs(d); if (a > 3.2) { e.style.visibility = 'hidden'; return; } e.style.visibility = ''; e.style.opacity = Math.max(.2, 1 - a * .28); e.style.transform = `perspective(260px) rotateX(${-d * 24}deg) scale(${1 - a * .05})`; });
}
const ci = c => Math.max(0, Math.min(c._v.length - 1, Math.round(c._p / RH)));
function anim(c, to, dur, done) { cancelAnimationFrame(c._raf); const from = c._p, t0 = performance.now(); const st = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); c._p = from + (to - from) * e; draw(c); if (k < 1) c._raf = requestAnimationFrame(st); else if (done) done(); }; c._raf = requestAnimationFrame(st); }
function commit(c) { const w = c.closest('.wh'), [h, m] = w.querySelectorAll('.col'), id = w.dataset.for; $(id).value = h._v[ci(h)] + ':' + m._v[ci(m)]; wheelChanged(id); }
function goIdx(c, i, v) { i = Math.max(0, Math.min(c._v.length - 1, i)); const to = i * RH, d = Math.abs(to - c._p); let dur = v ? 3 * d / Math.abs(v) : d * 2.2; dur = Math.max(240, Math.min(2200, dur)); anim(c, to, dur, () => commit(c)); }
function colTo(c, val) { cancelAnimationFrame(c._raf); let i = c._v.indexOf(val); if (i < 0) i = 0; c._p = i * RH; draw(c); }
function wheelSet(id) {
  const w = document.querySelector(`.wh[data-for="${id}"]`), [ch, cm] = w.querySelectorAll('.col');
  let [h, m] = ($(id).value || '09:00').split(':'); h = pad(Math.min(23, +h || 0)); m = pad(Math.min(59, +m || 0));
  const ms = [...MINS]; if (!ms.includes(m)) { ms.push(m); ms.sort(); }
  if (ms.join() !== cm._v.join()) mkCol(cm, ms);
  colTo(ch, h); colTo(cm, m); $(id).value = h + ':' + m;
}
function bindCol(c) {
  let y0 = 0, p0 = 0, smp = [], drag = false, moved = 0;
  c.addEventListener('pointerdown', e => { cancelAnimationFrame(c._raf); drag = true; moved = 0; y0 = e.clientY; p0 = c._p; smp = [[performance.now(), c._p]]; try { c.setPointerCapture(e.pointerId); } catch (_) { } });
  c.addEventListener('pointermove', e => { if (!drag) return; const dy = e.clientY - y0; moved = Math.max(moved, Math.abs(dy)); const mx = (c._v.length - 1) * RH; let p = p0 - dy; if (p < 0) p *= .35; else if (p > mx) p = mx + (p - mx) * .35; c._p = p; draw(c); const now = performance.now(); smp.push([now, p]); while (smp.length > 2 && now - smp[0][0] > 90) smp.shift(); });
  const end = e => {
    if (!drag) return; drag = false;
    if (moved < 6) { const r = c.getBoundingClientRect(); goIdx(c, Math.round((c._p + e.clientY - r.top - RH * 1.5) / RH)); return; }
    const now = performance.now(), [t1, p1] = smp[0], last = smp[smp.length - 1]; let v = now - t1 > 0 ? (c._p - p1) / (now - t1) : 0; if (now - last[0] > 70) v = 0;
    goIdx(c, Math.round((c._p + v * 420) / RH), v);
  };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  c.addEventListener('wheel', e => { e.preventDefault(); goIdx(c, ci(c) + (e.deltaY > 0 ? 1 : -1)); }, { passive: false });
  c.addEventListener('keydown', e => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); goIdx(c, ci(c) + (e.key === 'ArrowDown' ? 1 : -1)); });
}
document.querySelectorAll('.wh').forEach(w => { const [ch, cm] = w.querySelectorAll('.col'); mkCol(ch, HRS); mkCol(cm, [...MINS]); bindCol(ch); bindCol(cm); });
function wheelChanged(id) { if (id[0] === 'f') { prev(); snap(); } else { calcRes(); saveCalc(); } }

/* ---------- quick select: values used more than twice ---------- */
document.querySelectorAll('[data-qs]').forEach(inp => {
  const box = document.createElement('div'); box.className = 'qs'; box.hidden = true; inp.after(box);
  const show = () => {
    const k = inp.dataset.qs, q = key(inp.value), l = freq(k).filter(v => key(v) !== q && (!q || key(v).includes(q))).slice(0, 6);
    if (!l.length) { box.hidden = true; return; }
    box.innerHTML = l.map(v => { const rt = k === 'place' ? rating(v) : null, la = k === 'place' ? lastAt(v) : null; return `<button type="button" data-v="${esc(v)}"><b>${esc(v)}</b>${rt ? starsH(rt.avg) : ''}${la && la.addr ? `<small>${esc(la.addr)}${la.dept ? ' · ' + esc(la.dept) : ''}</small>` : ''}</button>`; }).join('');
    box.hidden = false;
  };
  inp.addEventListener('focus', show); inp.addEventListener('input', show);
  inp.addEventListener('blur', () => setTimeout(() => { box.hidden = true; }, 150));
  box.addEventListener('pointerdown', e => e.preventDefault());
  box.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; inp.value = b.dataset.v; box.hidden = true; picked(inp); inp.blur(); });
});
function picked(inp) {
  if (inp.dataset.qs !== 'place') return; const l = lastAt(inp.value);
  if (inp.id === 'fPlace' && l) { $('fAddr').value = l.addr || ''; $('fDept').value = l.dept || ''; if (l.rate) $('fRate').value = l.rate; prev(); snap(); }
  const m = inp.id.match(/^c([AB])_place$/);
  if (m) { const X = m[1]; if (l) { if (l.rate) $('c' + X + '_rate').value = l.rate; $('c' + X + '_from').value = l.from; $('c' + X + '_to').value = l.to; $('c' + X + '_brk').value = l.brk || ''; wheelSet('c' + X + '_from'); wheelSet('c' + X + '_to'); } calcRes(); saveCalc(); }
}

function render() { renderHeads(); renderWeekHero(); renderWeek(); renderUp(); renderEarn(); renderPay(); renderSet(); renderStats(); renderNotes(); calcRes(); }

/* ---------- storage: local file / localStorage, plus Claude db when present ---------- */
const dbP = new Promise(res => {
  if (NB) { res(null); return; }
  const tm = setTimeout(() => res(null), 12000);
  try { const u = window.claude && window.claude.use && window.claude.use('db'); if (!u) { clearTimeout(tm); res(null); return; } u.then(d => { clearTimeout(tm); res(d || null); }, () => { clearTimeout(tm); res(null); }); } catch (e) { clearTimeout(tm); res(null); }
});
let DL = null; try { const u = !NB && window.claude && window.claude.use && window.claude.use('downloads'); if (u) u.then(d => { DL = d; }, () => { }); } catch (e) { }
async function put(col, id, data) { cache(); render(); const d = await dbP; if (!d) return; try { await d.doc(col + '/' + id).set(data); } catch (e) { toast(t('t_save_fail')); } }
async function del(col, id) { cache(); render(); const d = await dbP; if (!d) return; try { await d.doc(col + '/' + id).delete(); } catch (e) { toast(t('t_del_fail')); } }
async function putMany(ops) { cache(); render(); const d = await dbP; if (!d) return; for (const [col, id, data] of ops) { try { await d.doc(col + '/' + id).set(data); } catch (e) { toast(t('t_save_fail')); return; } } }
dbP.then(d => {
  if (!d) return;
  const sub = (col, byDoc) => d.collection(col).onSnapshot(sn => { if (sn.metadata && sn.metadata.fromCache && !sn.docs.length) return; const o = {}; sn.docs.forEach(x => { const v = { ...x.data() }; if (byDoc) o[x.id] = v; else { v.id = v.id || x.id; o[v.id] = v; } }); S[col] = o; cache(); render(); }, () => { });
  sub('shifts'); sub('months', 1); sub('notes');
  d.doc('settings/main').onSnapshot(sn => { if (sn.exists) { const old = S.set.lang + S.set.theme; S.set = { ...DEF, ...sn.data() }; cache(); if (old !== S.set.lang + S.set.theme) applyAll(); else render(); } }, () => { });
});

/* ---------- theme ---------- */
const root = document.documentElement, origTheme = root.getAttribute('data-theme');
const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function isDark() { const a = root.getAttribute('data-theme'); return a === 'dark' || (a !== 'light' && !!(mq && mq.matches)); }
function applyTheme() {
  const th = S.set.theme;
  if (th === 'light' || th === 'dark') root.setAttribute('data-theme', th);
  else if (origTheme) root.setAttribute('data-theme', origTheme); else root.removeAttribute('data-theme');
  if (NB && NB.setDarkBars) try { NB.setDarkBars(isDark()); } catch (e) { }
}
if (mq) { const f = () => applyTheme(); if (mq.addEventListener) mq.addEventListener('change', f); else if (mq.addListener) mq.addListener(f); }
function applyAll() { setLang(); applyI18n(); applyTheme(); render(); }

/* ---------- dialogs ---------- */
const openD = id => $(id).classList.add('on');
function closeD(id) { $(id).classList.remove('on'); if (id === 'dlg') edit = null; if (id === 'pdlg') pid = null; if (id === 'ndlg') nEdit = null; snap(); }
document.querySelectorAll('.dlg').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) closeD(d.id); }));
addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.dlg.on').forEach(d => closeD(d.id)); });

const FF = ['fDate', 'fPlace', 'fDept', 'fAddr', 'fFrom', 'fTo', 'fBrk', 'fRate', 'fNote'];
const last = () => Object.values(S.shifts).sort((a, b) => (b.ts || 0) - (a.ts || 0))[0];
function pdShow() { $('fPdW').style.display = $('fPaid').checked ? '' : 'none'; }
function openForm(id, date) {
  edit = id || null; const s = id ? S.shifts[id] : null, l = last() || {};
  const v = s || { date: date || today(), place: l.place || '', dept: l.dept || '', addr: l.addr || '', from: l.from || '09:00', to: l.to || '17:00', brk: '', rate: S.set.rate, note: '' };
  $('fDate').value = v.date; $('fPlace').value = v.place || ''; $('fDept').value = v.dept || ''; $('fAddr').value = v.addr || ''; $('fFrom').value = v.from; $('fTo').value = v.to; $('fBrk').value = v.brk || ''; $('fRate').value = v.rate; $('fNote').value = v.note || '';
  $('fPaid').checked = !!v.paid; $('fPd').value = v.paidOn || ''; pdShow();
  $('fT').textContent = id ? t('sh_edit') : t('sh_new');
  $('fDel').style.display = id ? '' : 'none'; $('fDup').style.display = id ? '' : 'none'; $('fDel').textContent = t('del'); $('fDel').dataset.sure = ''; $('dupRow').classList.remove('on');
  openD('dlg'); wheelSet('fFrom'); wheelSet('fTo'); prev(); snap();
}
function formVal() { return { date: $('fDate').value, place: $('fPlace').value.trim(), dept: $('fDept').value.trim(), addr: $('fAddr').value.trim(), from: $('fFrom').value, to: $('fTo').value, brk: $('fBrk').value ? +$('fBrk').value : 0, rate: $('fRate').value === '' ? +S.set.rate : +$('fRate').value, note: $('fNote').value.trim(), paid: $('fPaid').checked, paidOn: $('fPaid').checked ? ($('fPd').value || today()) : '' }; }
function prev() { const v = formVal(); $('pH').textContent = hf(hrs(v)); $('pS').textContent = eur(gross(v)); }
$('fPaid').addEventListener('change', () => { if ($('fPaid').checked && !$('fPd').value) $('fPd').value = today(); pdShow(); });
$('frm').addEventListener('input', () => { prev(); snap(); });
$('frm').addEventListener('submit', e => { e.preventDefault(); const v = formVal(); if (!v.date || !v.from || !v.to) return; const id = edit || nid(), o = { ...v, id, ts: Date.now() }; S.shifts[id] = o; wk = monday(pd(v.date)); sm = v.date.slice(0, 7); closeD('dlg'); put('shifts', id, o); });
$('fDel').onclick = () => { const b = $('fDel'); if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = t('del_sure'); return; } const id = edit; delete S.shifts[id]; closeD('dlg'); del('shifts', id); };
$('fDup').onclick = () => { const d = pd($('fDate').value || today()); d.setDate(d.getDate() + 1); $('fDupD').value = ds(d); $('dupRow').classList.add('on'); };
$('fDupOk').onclick = () => { const v = formVal(), dd = $('fDupD').value; if (!dd) return; const id = nid(), o = { ...v, date: dd, id, paid: false, paidOn: '', ts: Date.now() }; S.shifts[id] = o; wk = monday(pd(dd)); closeD('dlg'); put('shifts', id, o); };

const pSet = (paid, on) => { const s = S.shifts[pid]; if (!s) return closeD('pdlg'); const o = { ...s, paid, paidOn: on }; S.shifts[s.id] = o; closeD('pdlg'); put('shifts', s.id, o); };
$('pOk').onclick = () => pSet(true, $('pDate').value || today());
$('pUn').onclick = () => pSet(false, '');

$('nStars').innerHTML = [1, 2, 3, 4, 5].map(i => `<button type="button" role="radio" data-star="${i}">★</button>`).join('');
const drawStars = () => [...$('nStars').children].forEach((b, i) => { b.classList.toggle('on', i < nStar); b.setAttribute('aria-checked', i + 1 === nStar); });
$('nStars').onclick = e => { const b = e.target.closest('[data-star]'); if (b) { const v = +b.dataset.star; nStar = v === nStar ? 0 : v; drawStars(); } };
function openNote(id, place) { nEdit = id || null; const n = id ? S.notes[id] : null; $('nPlace').value = n ? n.place : (place || ''); $('nText').value = n ? n.text || '' : ''; nStar = n ? +n.stars || 0 : 0; drawStars(); $('nT').textContent = n ? t('note_edit') : t('note_new'); $('nDel').style.display = n ? '' : 'none'; $('nDel').textContent = t('del'); $('nDel').dataset.sure = ''; openD('ndlg'); }
$('nfrm').addEventListener('submit', e => { e.preventDefault(); const p = $('nPlace').value.trim(); if (!p) return; const old = nEdit && S.notes[nEdit], id = nEdit || nid(), o = { id, place: p, stars: nStar, text: $('nText').value.trim(), date: old ? old.date : today() }; S.notes[id] = o; closeD('ndlg'); put('notes', id, o); });
$('nDel').onclick = () => { const b = $('nDel'); if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = t('del_sure'); return; } const id = nEdit; delete S.notes[id]; closeD('ndlg'); del('notes', id); };
$('nNew').onclick = () => openNote();

/* ---------- taps ---------- */
document.addEventListener('click', e => {
  const tg = e.target; if (tg.closest('.dlg')) return;
  const p = tg.closest('[data-pay]');
  if (p) { const s = S.shifts[p.dataset.pay]; if (!s) return;
    if (!s.paid) { const o = { ...s, paid: true, paidOn: today() }; S.shifts[s.id] = o; put('shifts', s.id, o); toast(t('t_paid', fdm(today()))); }
    else { pid = s.id; $('pDate').value = s.paidOn || today(); $('pT').textContent = t('payout_for', fdm(s.date)); openD('pdlg'); }
    return; }
  const ca = tg.closest('[data-cadd]');
  if (ca) { const X = ca.dataset.cadd, v = calcVal(X); if (!v.date) { toast(t('t_pick_date')); $('c' + X + '_date').focus(); return; }
    const l = lastAt(v.place) || {}, id = nid(), o = { id, date: v.date, place: v.place, addr: l.addr || '', dept: l.dept || '', from: v.from, to: v.to, brk: v.brk, rate: v.rate, note: '', paid: false, paidOn: '', ts: Date.now() };
    S.shifts[id] = o; wk = monday(pd(v.date)); sm = v.date.slice(0, 7); go('week'); put('shifts', id, o); toast(t('t_added')); return; }
  const na = tg.closest('[data-nadd]'); if (na) { openNote(null, na.dataset.nadd); return; }
  const nn = tg.closest('[data-nid]'); if (nn) { openNote(nn.dataset.nid); return; }
  const b = tg.closest('[data-id]'); if (b) { openForm(b.dataset.id); return; }
  const a = tg.closest('[data-add]'); if (a) { openForm(null, a.dataset.add); return; }
  const mn = tg.closest('[data-mn]'); if (mn) { sm = shiftYm(sm, +mn.dataset.mn); render(); snap(); return; }
  const ak = tg.closest('[data-ak]'); if (ak) { const k = +ak.dataset.ak; if (aMode === 'w') { const d = pd(aD); d.setDate(d.getDate() + 7 * k); aD = ds(d); } else { aD = shiftYm(aD.slice(0, 7), k * (aMode === 'm' ? 1 : aMode === 'h' ? 6 : 12)) + '-01'; } renderStats(); snap(); return; }
  const am = tg.closest('[data-am]'); if (am) { aMode = am.dataset.am; renderStats(); snap(); }
});
['aFrom', 'aTo'].forEach(i => $(i).addEventListener('change', () => { aFrom = $('aFrom').value; aTo = $('aTo').value; renderStats(); snap(); }));
function syncSm() { const th = new Date(wk); th.setDate(th.getDate() + 3); sm = ds(th).slice(0, 7); }
function goWeek(k) { wk.setDate(wk.getDate() + 7 * k); syncSm(); render(); snap(); const d = $('days'); d.classList.remove('sl', 'sr'); void d.offsetWidth; d.classList.add(k > 0 ? 'sl' : 'sr'); }
$('wPrev').onclick = () => goWeek(-1); $('wNext').onclick = () => goWeek(1);
$('wToday').onclick = () => { wk = monday(new Date()); syncSm(); render(); snap(); };
$('wAdd').onclick = () => { const td = today(), e = new Date(wk); e.setDate(e.getDate() + 6); openForm(null, (td >= ds(wk) && td <= ds(e)) ? td : ds(wk)); };

/* swipe between weeks; taps that were really swipes or scrolls are ignored */
let lastSwipe = 0, tMv = false, tx0 = 0, ty0 = 0;
{ let x0 = null, y0 = 0, done = false; const el = $('t-week');
  el.addEventListener('touchstart', e => { if (e.touches.length !== 1 || e.target.closest('.dlg')) { x0 = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; done = false; }, { passive: true });
  el.addEventListener('touchmove', e => { if (x0 == null || done) return; const c = e.touches[0], dx = c.clientX - x0, dy = c.clientY - y0, ax = Math.abs(dx), ay = Math.abs(dy);
    if (ax > 12 && ax > ay * 1.3 && e.cancelable) e.preventDefault();
    if (ax > 55 && ax > ay * 1.5) { done = true; lastSwipe = Date.now(); goWeek(dx < 0 ? 1 : -1); } }, { passive: false });
  const end = () => { x0 = null; }; el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
}
document.addEventListener('touchstart', e => { tMv = false; tx0 = e.touches[0].clientX; ty0 = e.touches[0].clientY; }, { passive: true, capture: true });
document.addEventListener('touchmove', e => { const c = e.touches[0]; if (Math.abs(c.clientX - tx0) > 10 || Math.abs(c.clientY - ty0) > 10) tMv = true; }, { passive: true, capture: true });
document.addEventListener('click', e => { if (e.target.closest('.dlg')) return; if (Date.now() - lastSwipe < 500 || tMv) { e.stopPropagation(); e.preventDefault(); tMv = false; } }, true);

/* ---------- payments + settings ---------- */
function setMonth(ym, v) { const ops = []; Object.values(S.shifts).filter(s => s.date.startsWith(ym) && !!s.paid !== v).forEach(s => { const o = { ...s, paid: v, paidOn: v ? today() : '' }; S.shifts[s.id] = o; ops.push(['shifts', s.id, o]); }); putMany(ops); }
$('pay').addEventListener('change', e => {
  const tg = e.target, ym = tg.dataset.paid || tg.dataset.amt; if (!ym) return; const m = { ...(S.months[ym] || {}) };
  if (tg.dataset.paid) { tg.blur(); setMonth(ym, tg.checked); return; }
  m.amount = tg.value === '' ? null : +tg.value; S.months[ym] = m; tg.blur(); put('months', ym, m); if (tg.value !== '') setMonth(ym, true);
});
let stT; const saveSet = () => { clearTimeout(stT); stT = setTimeout(() => put('settings', 'main', { ...S.set }), 500); };
SK.forEach(([i, k]) => $(i).addEventListener('input', () => { if ($(i).value === '') return; S.set[k] = +$(i).value; cache(); renderWeekHero(); renderEarn(); renderStats(); calcRes(); saveSet(); }));
$('sEx').onchange = () => { S.set.exempt = $('sEx').checked; cache(); render(); saveSet(); };
$('sNc').onchange = () => { S.set.nczd = $('sNc').checked; cache(); render(); saveSet(); };
$('sLang').onchange = () => { S.set.lang = $('sLang').value; cache(); applyAll(); saveSet(); };
$('sTheme').onchange = () => { S.set.theme = $('sTheme').value; cache(); applyTheme(); saveSet(); };

/* ---------- backup ---------- */
const backupJson = () => JSON.stringify({ app: 'brigady', v: 1, at: new Date().toISOString(), shifts: S.shifts, months: S.months, notes: S.notes, set: S.set });
$('bExp').onclick = async () => {
  const j = backupJson(), name = 'brigady-' + today() + '.json';
  if (NB && NB.exportFile) { NB.exportFile(name, j); return; }
  if (DL) { try { await DL.save({ filename: name, data: j }); toast(t('t_exported')); return; } catch (e) { } }
  try { await navigator.clipboard.writeText(j); toast(t('t_copied')); } catch (e) { $('bPaste').value = j; $('bPaste').select(); }
};
$('bImp').onclick = () => $('bFile').click();
$('bFile').onchange = () => { const f = $('bFile').files && $('bFile').files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { importData(String(r.result || '')); $('bFile').value = ''; }; r.onerror = () => toast(t('t_bad')); r.readAsText(f); };
$('bLoad').onclick = () => importData($('bPaste').value);
const TIME = /^\d{1,2}:\d{2}$/, DATE = /^\d{4}-\d{2}-\d{2}$/;
const normT = x => { const [h, m] = String(x).split(':'); return pad(Math.min(23, +h || 0)) + ':' + pad(Math.min(59, +m || 0)); };
function importData(txt) {
  let d; try { d = JSON.parse(String(txt).trim()); } catch (e) { toast(t('t_bad')); return; }
  if (!d || typeof d !== 'object' || (!d.shifts && !d.notes)) { toast(t('t_bad')); return; }
  const ops = []; let ns = 0, nn = 0;
  Object.values(d.shifts || {}).forEach(s => {
    if (!s || typeof s !== 'object' || !DATE.test(s.date || '') || !TIME.test(s.from || '') || !TIME.test(s.to || '')) return;
    const id = safeId(s.id || nid());
    const o = { id, date: s.date, place: String(s.place || ''), dept: String(s.dept || ''), addr: String(s.addr || ''), from: normT(s.from), to: normT(s.to), brk: Math.max(0, +s.brk || 0), rate: Math.max(0, +s.rate || 0), note: String(s.note || ''), paid: !!s.paid, paidOn: DATE.test(s.paidOn || '') ? s.paidOn : '', ts: +s.ts || Date.now() };
    S.shifts[id] = o; ops.push(['shifts', id, o]); ns++;
  });
  Object.values(d.notes || {}).forEach(n => {
    if (!n || typeof n !== 'object' || !n.place) return;
    const id = safeId(n.id || nid()), o = { id, place: String(n.place), stars: Math.max(0, Math.min(5, Math.round(+n.stars || 0))), text: String(n.text || ''), date: DATE.test(n.date || '') ? n.date : today() };
    S.notes[id] = o; ops.push(['notes', id, o]); nn++;
  });
  Object.entries(d.months || {}).forEach(([ym, m]) => { if (!/^\d{4}-\d{2}$/.test(ym) || !m || typeof m !== 'object') return; const o = { amount: m.amount == null || m.amount === '' ? null : +m.amount, paid: !!m.paid }; S.months[ym] = o; ops.push(['months', ym, o]); });
  if (d.set && typeof d.set === 'object') { const n = {}; Object.keys(DEF).forEach(k => { if (k in d.set && typeof d.set[k] === typeof DEF[k]) n[k] = d.set[k]; }); S.set = { ...S.set, ...n }; ops.push(['settings', 'main', { ...S.set }]); }
  $('bPaste').value = '';
  applyAll(); putMany(ops);
  toast(t('t_imported', cnt(ns, 'shift'), cnt(nn, 'note')));
}

/* ---------- tabs ---------- */
const TABS = ['week', 'earn', 'stats', 'notes', 'calc'];
function show(x) { if (!TABS.includes(x)) x = 'week'; tab = x; document.querySelectorAll('.tab').forEach(e => e.classList.toggle('on', e.id === 't-' + x)); document.querySelectorAll('#nav a').forEach(a => a.setAttribute('aria-current', a.dataset.tNav === x ? 'page' : 'false')); snap(); }
function go(x) { if (location.hash !== '#' + x) location.hash = x; else show(x); scrollTo(0, 0); }
addEventListener('hashchange', () => { show(location.hash.slice(1)); scrollTo(0, 0); });

/* ---------- hooks for the Android app ---------- */
window.appBack = function () {
  const qs = document.querySelector('.qs:not([hidden])'); if (qs) { qs.hidden = true; if (document.activeElement) document.activeElement.blur(); return true; }
  const o = [...document.querySelectorAll('.dlg.on')]; if (o.length) { closeD(o[o.length - 1].id); return true; }
  if (tab !== 'week') { go('week'); return true; }
  return false;
};
window.setInsets = function (top, bottom) { root.style.setProperty('--it', (+top || 0) + 'px'); root.style.setProperty('--ib', (+bottom || 0) + 'px'); };
window.onNative = function (ev, ok) { if (ev === 'exported') toast(ok ? t('t_exported') : t('t_save_fail')); };

/* ---------- start ---------- */
function snap() { try { window.claude && window.claude.hot && window.claude.hot.snapshot && window.claude.hot.snapshot(() => ({ tab, wk: ds(wk), sm, aD, aMode, aFrom, aTo, open: $('dlg').classList.contains('on'), edit, form: FF.map(i => $(i).value), fp: $('fPaid').checked, pd: $('fPd').value })); } catch (e) { } }
function start(h) {
  h = h || {};
  if (h.wk) { wk = pd(h.wk); sm = h.sm || sm; aD = h.aD || aD; aMode = h.aMode || aMode; aFrom = h.aFrom || ''; aTo = h.aTo || ''; }
  setLang(); applyI18n(); applyTheme();
  let cs = {}; try { cs = JSON.parse(localStorage.getItem(LC) || '{}') || {}; } catch (e) { }
  ['A', 'B'].forEach(X => { const o = cs[X] || {}; $('c' + X + '_place').value = o.place || ''; $('c' + X + '_date').value = o.date || today(); $('c' + X + '_from').value = o.from || '09:00'; $('c' + X + '_to').value = o.to || '17:00'; $('c' + X + '_brk').value = o.brk || ''; $('c' + X + '_rate').value = o.rate || S.set.rate; wheelSet('c' + X + '_from'); wheelSet('c' + X + '_to'); });
  show(location.hash.slice(1) || h.tab || 'week');
  render();
  if (h.open) { openForm(h.edit && S.shifts[h.edit] ? h.edit : null); FF.forEach((i, k) => { if (h.form && h.form[k] != null) $(i).value = h.form[k]; }); $('fPaid').checked = !!h.fp; $('fPd').value = h.pd || ''; pdShow(); wheelSet('fFrom'); wheelSet('fTo'); prev(); }
  snap();
  if (NB && NB.ready) try { NB.ready(); } catch (e) { }
}
const hot = window.claude && window.claude.hot;
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
