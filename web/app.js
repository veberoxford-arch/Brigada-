/* Мои бригады — логика приложения. Работает в браузере, в артефакте Claude и внутри Android-приложения (window.AndroidBridge). */
(function () {
'use strict';
const $ = i => document.getElementById(i);
const NB = window.AndroidBridge || null;
const root = document.documentElement;
const RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const VT = !!document.startViewTransition && !RM;
const pad = n => String(n).padStart(2, '0');
const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = x => Math.round((+x || 0) * 100) / 100;
const fdm = s => s ? s.slice(8, 10) + '.' + s.slice(5, 7) : '';
const today = () => ds(new Date());
const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const addDays = (s, k) => { const d = pd(s); d.setDate(d.getDate() + k); return ds(d); };
const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const safeId = s => String(s).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60) || nid();
const cap = s => s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s;
const clone = o => JSON.parse(JSON.stringify(o));
const VERSION = '2.3.0';

/* ---------- tax presets (2026) ---------- */
const TAXP = {
  sk_dbps: { cur: 'EUR', rate: 6.5, soc: { mode: 'above', thr: 200, pct: 7, parts: [['Starobné', 4], ['Invalidné', 3]] }, hea: { mode: 'none', thr: 0, pct: 0 }, tax: { pct: 19, decl: true, allow: 'base', amt: 497.23, deduct: true, wpct: 0, wlim: 0 } },
  sk_dovp: { cur: 'EUR', rate: 6.5, soc: { mode: 'all', thr: 0, pct: 7, parts: [['Starobné', 4], ['Invalidné', 3]] }, hea: { mode: 'all', thr: 0, pct: 5 }, tax: { pct: 19, decl: true, allow: 'base', amt: 497.23, deduct: true, wpct: 0, wlim: 0 } },
  sk_dopc: { cur: 'EUR', rate: 6.5, soc: { mode: 'all', thr: 0, pct: 9.4, parts: [['Starobné', 4], ['Invalidné', 3], ['Nemocenské', 1.4], ['V nezamestnanosti', 1]] }, hea: { mode: 'all', thr: 0, pct: 5 }, tax: { pct: 19, decl: true, allow: 'base', amt: 497.23, deduct: true, wpct: 0, wlim: 0 } },
  cz_dpp: { cur: 'CZK', rate: 180, soc: { mode: 'allif', thr: 12000, pct: 7.1, parts: [['Důchodové', 6.5], ['Nemocenské', 0.6]] }, hea: { mode: 'allif', thr: 12000, pct: 4.5 }, tax: { pct: 15, decl: true, allow: 'credit', amt: 2570, deduct: false, wpct: 15, wlim: 11999 } }
};
/* Slovak yearly tax-free allowance (NČZD): full amount up to `lim` of the yearly base, above it `x − base/3`. */
const SK_NCZD = { 2026: { yr: 5966.73, lim: 26083.13, x: 14661.11 }, 2027: { yr: 6199.62, lim: 27101.20, x: 15233.35 } };
/* Changes that start on a given month, applied on top of a ready-made preset. */
const TAXCH = {
  sk_dbps: [{ from: '2027-01', soc: { thr: 300 }, tax: { amt: 516.64 } }],
  sk_dovp: [{ from: '2027-01', tax: { amt: 516.64 } }],
  sk_dopc: [{ from: '2027-01', tax: { amt: 516.64 } }]
};
['sk_dbps', 'sk_dovp', 'sk_dopc'].forEach(k => { TAXP[k].yr = 'sk'; });
const PRESET_IDS = Object.keys(TAXP);
/* The tax settings that apply to a month: the chosen settings plus any dated change of its preset. */
function taxFor(ym, P) {
  P = P || S.set.tax; const ch = PRESET_IDS.includes(P.pid) ? TAXCH[P.pid] : P.ch;
  if (!ch || !ch.length) return P;
  let o = null;
  ch.forEach(c => { if (ym >= c.from) { o = o || clone(P); if (c.soc) Object.assign(o.soc, c.soc); if (c.hea) Object.assign(o.hea, c.hea); if (c.tax) Object.assign(o.tax, c.tax); } });
  return o || P;
}
/* Tax profiles per workplace. 'def' is the main settings; others are ready-made presets or saved own options. */
function profOf(ref) {
  if (!ref || ref === 'def') return S.set.tax;
  if (TAXP[ref]) return { ...TAXP[ref], pid: ref };
  if (ref.startsWith('my:')) { const m = S.set.myTax.find(x => 'my:' + x.id === ref); if (m) return { ...m.tax, pid: ref, name: m.name }; }
  return S.set.tax;
}
const refOfPlace = place => { const r = (S.set.placeTax || {})[key(place)]; return r && (r === 'def' || TAXP[r] || (r.startsWith('my:') && S.set.myTax.some(x => 'my:' + x.id === r))) ? r : 'def'; };
function profName(ref) { const P = profOf(ref); return PRESET_IDS.includes(P.pid) ? t('p_' + P.pid) : (P.name || t('custom')); }
const yrKind = P => P.yr || (PRESET_IDS.includes(P.pid) ? TAXP[P.pid].yr : null);
function yearAllowance(P, y, base) {
  if (yrKind(P) === 'sk') { const n = SK_NCZD[y] || SK_NCZD[Math.max(...Object.keys(SK_NCZD).map(Number))]; return base <= n.lim ? n.yr : Math.max(0, n.x - base / 3); }
  let a = 0; for (let m = 1; m <= 12; m++) a += +taxFor(y + '-' + pad(m), P).tax.amt || 0; return a;
}

/* ---------- language ---------- */
const LANGS = ['ru', 'uk', 'sk', 'en'];
const LOC = { ru: 'ru-RU', uk: 'uk-UA', sk: 'sk-SK', en: 'en-GB' };
let L = 'ru', F = {};
function sysLang() {
  const list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en']).map(x => String(x).toLowerCase());
  for (const l of list) { const b = l.split('-')[0]; if (b === 'ru' || b === 'be') return 'ru'; if (b === 'uk') return 'uk'; if (b === 'sk' || b === 'cs') return 'sk'; if (b === 'en') return 'en'; }
  return 'en';
}
function setLang() {
  L = LANGS.includes(S.set.lang) ? S.set.lang : sysLang();
  const loc = LOC[L], cur = (S.set.tax && S.set.tax.cur) || 'EUR';
  const mk = o => { try { return new Intl.NumberFormat(loc, o); } catch (e) { return new Intl.NumberFormat('en-GB', o); } };
  let money; try { money = new Intl.NumberFormat(loc, { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }); } catch (e) { money = mk({ style: 'currency', currency: cur }); }
  F = { money, num: mk({ maximumFractionDigits: 2 }), one: mk({ maximumFractionDigits: 1 }), pr: new Intl.PluralRules(loc),
    mon: new Intl.DateTimeFormat(loc, { month: 'long' }), monS: new Intl.DateTimeFormat(loc, { month: 'short' }), wd: new Intl.DateTimeFormat(loc, { weekday: 'short' }) };
  F.sym = (money.formatToParts(1).find(p => p.type === 'currency') || { value: cur }).value;
}
const D = () => window.I18N[L] || window.I18N.ru;
function t(k, ...a) { let s = D()[k]; if (s == null) s = window.I18N.ru[k]; if (s == null) s = k; return String(s).replace(/\{(\d)\}/g, (m, i) => a[i] ?? ''); }
function pl(n, key) { const f = (D()._pl || {})[key] || {}; return f[F.pr.select(n)] || f.other || ''; }
const cnt = (n, key) => n + ' ' + pl(n, key);
const eur = x => F.money.format(r2(x)).replace(/\s/g, '\u00a0');
const neg = x => x > 0 ? '−' + eur(x) : eur(0);
const hf = x => F.num.format(r2(x)) + '\u00a0' + t('h');
const f1 = x => F.one.format(x);
const pct = x => F.num.format(r2(x)) + '\u00a0%';
const monName = ym => { const [y, m] = ym.split('-').map(Number); return cap(F.mon.format(new Date(y, m - 1, 15))) + ' ' + y; };
const monShort = m => cap(F.monS.format(new Date(2024, ((m % 12) + 12) % 12, 15)).replace(/\.$/, ''));
const wdShort = i => cap(F.wd.format(new Date(2024, 0, 1 + i)).replace(/\.$/, ''));
const wdOf = s => (pd(s).getDay() + 6) % 7;
function applyI18n() {
  root.lang = L;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll('[data-tp]').forEach(e => { e.placeholder = t(e.dataset.tp); });
  document.querySelectorAll('[data-ta]').forEach(e => { e.setAttribute('aria-label', t(e.dataset.ta)); });
  document.querySelectorAll('[data-tvar]').forEach(e => { e.textContent = t('variant', e.dataset.tvar); });
  document.querySelectorAll('.rateL').forEach(e => { e.textContent = t('rate_cur', F.sym); });
  $('nStars').setAttribute('aria-label', t('rating'));
  [...$('nStars').children].forEach((b, i) => b.setAttribute('aria-label', t('of5', i + 1)));
  $('verLbl').textContent = t('version', VERSION); $('aboutVer').textContent = t('version', VERSION);
}

/* ---------- state ---------- */
const DEF = { lang: 'auto', theme: 'auto', tax: null, myTax: [], placeTax: {}, placeContract: {}, pay: {}, notif: { offs: ['1h', '1d'], week: true, days: [0, 3], time: '19:00' }, lock: { bio: false, delay: 60000 } };
const LS = 'brigady-v1', LC = 'brigady-calc';
const S = { shifts: {}, months: {}, notes: {}, payroll: {}, set: clone(DEF) };
function normSet(s) {
  const o = { ...clone(DEF), ...(s || {}) };
  if (!o.tax || !o.tax.soc) { /* settings of version 1 */
    const p = clone(TAXP.sk_dbps); p.pid = 'sk_dbps';
    if (s && s.rate != null) p.rate = +s.rate;
    if (s && s.socFree != null) p.soc.thr = +s.socFree;
    if (s && s.socRate != null && +s.socRate !== 7) { p.soc.pct = +s.socRate; delete p.soc.parts; }
    if (s && s.exempt === false) p.soc.mode = 'all';
    if (s && s.nczd === false) p.tax.decl = false;
    if (s && s.ncLimit != null) p.tax.amt = +s.ncLimit;
    if (s && s.taxRate != null) p.tax.pct = +s.taxRate;
    if (p.soc.thr !== 200 || p.tax.amt !== 497.23 || p.tax.pct !== 19 || p.soc.mode !== 'above' || !p.tax.decl || !p.soc.parts) p.pid = 'custom';
    o.tax = p;
  }
  if (!Array.isArray(o.myTax)) o.myTax = [];
  if (!o.placeTax || typeof o.placeTax !== 'object') o.placeTax = {};
  if (!o.placeContract || typeof o.placeContract !== 'object') o.placeContract = {};
  if (!o.pay || typeof o.pay !== 'object') o.pay = {};
  o.notif = { ...DEF.notif, ...(o.notif || {}) }; o.lock = { ...DEF.lock, ...(o.lock || {}) };
  ['rate', 'socFree', 'socRate', 'exempt', 'nczd', 'ncLimit', 'taxRate'].forEach(k => delete o[k]);
  return o;
}
function readStore() { try { const raw = NB ? NB.load() : localStorage.getItem(LS); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
{ const d = readStore(); if (d) { S.shifts = d.shifts || {}; S.months = d.months || {}; S.notes = d.notes || {}; S.payroll = d.payroll || {}; S.set = normSet(d.set); } else S.set = normSet(null); }
function cache() { EC = {}; const j = JSON.stringify(S); try { if (NB) NB.save(j); else localStorage.setItem(LS, j); } catch (e) { } scheduleSoon(); }
let wk = monday(new Date()), sm = today().slice(0, 7), aD = today(), aMode = 'm', aFrom = '', aTo = '', tab = 'week';
let edit = null, pid = null, nEdit = null, nStar = 0;

/* ---------- money ---------- */
const mins = s => { if (!s) return 0; const [a, b] = String(s).split(':').map(Number); return a * 60 + (b || 0); };
const hrs = s => { let d = mins(s.to) - mins(s.from); if (d < 0) d += 1440; d -= (+s.brk || 0); return Math.max(0, d) / 60; };
const gross = s => hrs(s) * (+s.rate || 0);
function contrib(c, g) {
  const r = (+c.pct || 0) / 100, th = +c.thr || 0;
  if (c.mode === 'all') return { base: g, amt: r2(g * r) };
  if (c.mode === 'above') { const b = Math.max(0, g - th); return { base: b, amt: r2(b * r) }; }
  if (c.mode === 'allif') return g >= th ? { base: g, amt: r2(g * r) } : { base: 0, amt: 0 };
  return { base: 0, amt: 0 };
}
function calc(ym, extra, only) {
  let list = Object.values(S.shifts).filter(s => s.date && s.date.startsWith(ym) && (!only || only(s)));
  if (extra) list = list.concat([extra]);
  const G = {};
  list.forEach(s => { const e = employerOf(s.place); (G[e] = G[e] || []).push(s); });
  const emps = Object.keys(G).sort();
  const mk = e => { const ref = refOfPlace(G[e][0].place), P = taxFor(ym, profOf(ref)); return { emp: e, ref, P, names: [...new Set(G[e].map(s => (s.place || t('no_name')).trim()))], c: calcList(G[e], P) }; };
  if (emps.length <= 1) { if (!emps.length) { const P = taxFor(ym); const c = calcList([], P); c.groups = [{ emp: '', ref: 'def', P, names: [], c }]; return c; } const x = mk(emps[0]); x.c.groups = [x]; x.c.list = list; return x.c; }
  const groups = emps.map(mk);
  const sum = k => r2(groups.reduce((a, x) => a + (+x.c[k] || 0), 0));
  return { list, groups, h: list.reduce((a, s) => a + hrs(s), 0), g: sum('g'), soc: sum('soc'), hea: sum('hea'), tax: sum('tax'), base: sum('base'), taxBase: sum('taxBase'), net: sum('net'), wh: groups.every(x => x.c.wh) };
}
function calcList(list, P, gAt) {
  const h = list.reduce((a, s) => a + hrs(s), 0), g = gAt != null ? r2(gAt) : r2(list.reduce((a, s) => a + gross(s), 0));
  const so = contrib(P.soc, g), he = contrib(P.hea, g), T = P.tax;
  const base = r2(g - (T.deduct ? so.amt + he.amt : 0));
  let tax = 0, taxBase = 0, wh = false, credit = 0, raw = 0, allowUsed = 0;
  if (!T.decl && +T.wpct > 0 && g > 0 && g <= +T.wlim) { wh = true; taxBase = g; tax = r2(g * T.wpct / 100); }
  else if (T.decl && T.allow === 'base') { allowUsed = Math.min(Math.max(0, base), +T.amt || 0); taxBase = Math.max(0, base - (+T.amt || 0)); tax = r2(taxBase * T.pct / 100); }
  else if (T.decl && T.allow === 'credit') { taxBase = Math.max(0, base); raw = r2(taxBase * T.pct / 100); credit = Math.min(raw, +T.amt || 0); tax = r2(raw - credit); }
  else { taxBase = Math.max(0, base); tax = r2(taxBase * T.pct / 100); }
  const parts = P.soc.parts && Math.abs(P.soc.parts.reduce((a, p) => a + p[1], 0) - P.soc.pct) < 0.001 ? P.soc.parts.map(([n, p]) => [n, p, r2(so.amt * p / P.soc.pct)]) : null;
  return { list, P, h, g, soc: so.amt, socBase: so.base, hea: he.amt, heaBase: he.base, tax, taxBase, base, wh, credit, raw, allowUsed, parts, net: r2(g - so.amt - he.amt - tax) };
}
const shiftYm = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const paidShare = c => { const pg = c.list.filter(x => x.paid).reduce((a, x) => a + gross(x), 0); return c.g > 0 ? pg / c.g : 0; };
const key = p => String(p || '').trim().toLowerCase();
function rating(place) { const l = Object.values(S.notes).filter(n => key(n.place) === key(place) && +n.stars > 0); return l.length ? { avg: l.reduce((a, n) => a + +n.stars, 0) / l.length, n: l.length } : null; }
const starsH = v => { const r = Math.round(v); return `<span class="stars" aria-label="${esc(t('of5', f1(v)))}">${'★'.repeat(r)}<i>${'★'.repeat(5 - r)}</i></span>`; };
function freq(k) { const c = {}, nm = {}; Object.values(S.shifts).forEach(s => { const v = String(s[k] || '').trim(); if (v) { c[key(v)] = (c[key(v)] || 0) + 1; nm[key(v)] = v; } }); return Object.keys(c).filter(x => c[x] > 2).sort((a, b) => c[b] - c[a]).map(x => nm[x]); }
const lastAt = p => Object.values(S.shifts).filter(s => key(s.place) === key(p)).sort((a, b) => (b.date + b.from).localeCompare(a.date + a.from))[0];
/* Each workplace (or contract) is its own employer. Within a month its shifts are taken in date order and each shift
   carries the deductions that its own earnings add, so the first shifts use the tax-free part (e.g. the first 200 €). */
const employerOf = place => contractOf(place) ? 'c:' + contractOf(place) : 'p:' + key(place);
/* ---------- one engine for shifts, payouts and months ----------
   Each employer (workplace, or contract number) and month is computed on its own. Its shifts are taken in date order;
   every shift carries what its earnings add to the month's contributions and tax (cumulative difference), so the
   first shifts use the tax-free part. Shift nets add up exactly to the month, and payouts are sums of shifts. */
let EC = {};
function engMonth(c) {
  const byId = {}, emps = [];
  c.groups.forEach(({ emp, ref, P, names, c: k }) => {
    const l = k.list.slice().sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from) || String(a.id).localeCompare(String(b.id)));
    let cum = 0, pg = 0, ps = 0, ph = 0, pt = 0; const recs = [];
    l.forEach(s => {
      cum += gross(s); const x = calcList([], P, cum), g2 = r2(cum);
      const r = { s, emp, ref, P, wh: x.wh, g: r2(g2 - pg), soc: r2(x.soc - ps), hea: r2(x.hea - ph), tax: r2(x.tax - pt) };
      r.net = r2(r.g - r.soc - r.hea - r.tax); pg = g2; ps = x.soc; ph = x.hea; pt = x.tax;
      byId[s.id] = r; recs.push(r);
    });
    emps.push({ emp, ref, P, names, c: k, recs });
  });
  return { c, byId, emps };
}
function eng(ym) { return EC[ym] || (EC[ym] = engMonth(calc(ym))); }
/* Pay schedule per employer. week: work Mon–Sun, paid on weekday `dow` (1 = Mon) `lag` weeks later.
   2week / custom: periods of 14 / `n` days from `anchor`, paid `days` after the period ends.
   2month: 1–15 and 16–end, paid `days` after. month: paid on day `dom` of the next month. */
const FREQS = ['week', '2week', '2month', 'month', 'custom'];
const PAYDEF = { freq: 'month', dow: 3, lag: 1, dom: 15, days: 10, anchor: '2026-01-05', n: 14 };
const payOf = emp => ({ ...PAYDEF, ...((S.set.pay || {})[emp] || {}) });
const dayDiff = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
function periodOf(emp, d) {
  const o = payOf(emp), y = +d.slice(0, 4), m = +d.slice(5, 7), dd = +d.slice(8, 10);
  if (o.freq === 'week') { const a = ds(monday(pd(d))); return { a, b: addDays(a, 6), pay: addDays(a, 7 * (+o.lag || 0) + Math.min(7, Math.max(1, +o.dow || 3)) - 1) }; }
  if (o.freq === '2week' || o.freq === 'custom') {
    const n = o.freq === '2week' ? 14 : Math.max(1, Math.round(+o.n || 14)), k = Math.floor(dayDiff(o.anchor || PAYDEF.anchor, d) / n), a = addDays(o.anchor || PAYDEF.anchor, k * n), b = addDays(a, n - 1);
    return { a, b, pay: addDays(b, Math.max(0, Math.round(+o.days || 0))) };
  }
  if (o.freq === '2month') { const a = ds(new Date(y, m - 1, dd <= 15 ? 1 : 16)), b = dd <= 15 ? ds(new Date(y, m - 1, 15)) : ds(new Date(y, m, 0)); return { a, b, pay: addDays(b, Math.max(0, Math.round(+o.days || 0))) }; }
  const last = new Date(y, m + 1, 0).getDate();
  return { a: ds(new Date(y, m - 1, 1)), b: ds(new Date(y, m, 0)), pay: ds(new Date(y, m, Math.min(last, Math.max(1, Math.round(+o.dom || 15))))) };
}
const sumRecs = l => { const o = { g: 0, soc: 0, hea: 0, tax: 0, net: 0, h: 0, n: l.length, paidNet: 0, paidDed: 0 }; l.forEach(r => { o.g += r.g; o.soc += r.soc; o.hea += r.hea; o.tax += r.tax; o.net += r.net; o.h += hrs(r.s); if (r.s.paid) { o.paidNet += r.net; o.paidDed += r.soc + r.hea + r.tax; } }); ['g', 'soc', 'hea', 'tax', 'net', 'paidNet', 'paidDed'].forEach(k => o[k] = r2(o[k])); return o; };
/* Shift records between two dates, grouped into payouts (employer + pay period). */
function recsBetween(a, b) { const out = []; let ym = a.slice(0, 7); while (ym <= b.slice(0, 7)) { eng(ym).emps.forEach(e => e.recs.forEach(r => { if (r.s.date >= a && r.s.date <= b) out.push(r); })); ym = shiftYm(ym, 1); } return out; }
function payoutsOf(recs) {
  const G = {};
  recs.forEach(r => { const p = periodOf(r.emp, r.s.date), k = r.emp + '|' + p.a; (G[k] = G[k] || { emp: r.emp, ref: r.ref, P: r.P, ...p, recs: [] }).recs.push(r); });
  return Object.values(G).map(x => ({ ...x, names: [...new Set(x.recs.map(r => (r.s.place || t('no_name')).trim()))], t: sumRecs(x.recs), wh: x.recs.some(r => r.wh), paid: x.recs.every(r => r.s.paid) })).sort((a, b) => a.pay.localeCompare(b.pay) || a.emp.localeCompare(b.emp));
}
/* What is withheld, in words: by the contract's own rates, only for the parts that actually apply. */
function dedLabel(P, x, wh) {
  const L = [];
  if (x.soc > 0) L.push(t('ded_soc', pct(P.soc.pct)));
  if (x.hea > 0) L.push(t('ded_hea', pct(P.hea.pct)));
  if (x.tax > 0) L.push(t('ded_tax', pct(wh ? P.tax.wpct : P.tax.pct)));
  return L.length ? L.join(' + ') : t('ded_none');
}
function dedAmounts(x) { const L = []; if (x.soc > 0) L.push(t('leg_soc') + ' ' + neg(x.soc)); if (x.hea > 0) L.push(t('leg_hea') + ' ' + neg(x.hea)); if (x.tax > 0) L.push(t('leg_tax') + ' ' + neg(x.tax)); return L.join(' · '); }
function nextPayout() {
  const td = today(), l = payoutsOf(recsBetween(addDays(td, -70), addDays(td, 70))).filter(p => !p.paid && p.pay >= td); if (!l.length) return null;
  const same = l.filter(p => p.pay === l[0].pay);
  return { pay: l[0].pay, names: [...new Set(same.flatMap(p => p.names))], t: { net: r2(same.reduce((a, p) => a + p.t.net, 0)), paidNet: r2(same.reduce((a, p) => a + p.t.paidNet, 0)) } };
}
const recOf = s => eng(s.date.slice(0, 7)).byId[s.id];
const netOfShift = () => s => (recOf(s) || { net: gross(s) }).net;
let tt; function toast(s) { $('toast').textContent = s; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2400); }
function roll(el, v, fmt) {
  const from = el._v == null ? v : el._v; el._v = v; cancelAnimationFrame(el._r);
  if (from === v || RM) { el.textContent = fmt(v); return; }
  const t0 = performance.now(), d = 700;
  const st = n => { const k = Math.min(1, (n - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (v - from) * e); if (k < 1) el._r = requestAnimationFrame(st); };
  el._r = requestAnimationFrame(st);
}
function knob(seg) { const b = seg.querySelector('[aria-pressed=true]'), k = seg.querySelector('.knob'); if (!b || !k || !b.offsetWidth) return; k.style.left = b.offsetLeft + 'px'; k.style.width = b.offsetWidth + 'px'; }

/* ---------- week ---------- */
function renderHeads() { document.querySelectorAll('.mName:not(#aLabel)').forEach(e => e.textContent = monName(sm)); }
function payoutHtml(p, part) {
  const x = part || p.t, P = p.P, lbl = dedLabel(P, x, p.wh), amt = dedAmounts(x);
  const per = p.a === p.b ? fdm(p.a) : fdm(p.a) + '–' + fdm(p.b);
  return `<div class="po"><div class="r1"><b>${esc(p.names.join(', '))}</b><span class="n">${eur(x.net)}</span></div>`
    + `<div class="r2">${esc(t('po_line', eur(x.g), hf(x.h), cnt(x.n, 'shift')))}</div>`
    + `<div class="lb${x.soc + x.hea + x.tax > 0 ? '' : ' ok'}">${esc(lbl)}</div>${amt ? `<div class="r2 n">${esc(amt)}</div>` : ''}`
    + `<div class="r3"><span>${esc(part ? t('po_part', per, wdShort(wdOf(p.pay)) + ' ' + fdm(p.pay)) : t('po_when', per, wdShort(wdOf(p.pay)) + ' ' + fdm(p.pay)))}</span>`
    + (p.paid ? `<span class="done">${esc(t('po_done'))}</span>` : `<button class="gotb" data-got="${esc(p.emp + '|' + p.a)}">${esc(t('po_got'))}</button>`) + `</div></div>`;
}
function renderWeekHero() {
  const a = ds(wk), b = addDays(a, 6), recs = recsBetween(a, b), W = sumRecs(recs);
  $('wkLbl').textContent = t('wk_h', fdm(a) + ' – ' + fdm(b));
  roll($('wNet'), W.net, eur);
  $('wSub').textContent = recs.length ? t('wk_sub', eur(W.g), neg(r2(W.soc + W.hea + W.tax)), cnt(W.n, 'shift'), hf(W.h)) : t('wk_empty');
  // the week's shifts, by payout; a payout that covers more than this week shows this week's part
  const all = payoutsOf(recsBetween(addDays(a, -40), addDays(b, 40)));
  $('wPays').innerHTML = payoutsOf(recs).map(p => { const full = all.find(q => q.emp === p.emp && q.a === p.a); const whole = full && full.recs.length === p.recs.length; return payoutHtml(whole ? full : { ...full, P: p.P }, whole ? null : p.t); }).join('');
  const np = nextPayout();
  $('wNext').innerHTML = np ? `${esc(t('next_pay', wdShort(wdOf(np.pay)) + ' ' + fdm(np.pay)))} <b>${eur(r2(np.t.net - np.t.paidNet))}</b> · ${esc(np.names.join(', '))}` : esc(t('no_next'));
  // month card
  const M = sumRecs(eng(sm).emps.flatMap(e => e.recs)), ded = r2(M.soc + M.hea + M.tax);
  $('mGrid').innerHTML = [[t('mo_gross'), eur(M.g)], [t('mo_net'), eur(M.net)], [t('mo_paid'), eur(M.paidNet)], [t('mo_left'), eur(r2(M.net - M.paidNet))]].map(([l, v]) => `<div><span>${esc(l)}</span><b>${v}</b></div>`).join('');
  $('wLeg').innerHTML = `<span>${esc(t('mo_ded', eur(ded)))}</span><span>${esc(t('mo_ded_v', eur(M.paidDed), eur(r2(ded - M.paidDed))))}</span>`;
  $('wBar').style.width = (M.net > 0 ? M.paidNet / M.net * 100 : 0) + '%';
}
function shBtn(s) {
  const paid = !!s.paid;
  return `<div class="shc"><button class="sh" data-id="${esc(s.id)}"><div class="t1"><span class="pl">${esc(s.place || t('no_name'))}</span>${s.dept ? ` <span class="dp">${esc(s.dept)}</span>` : ''}</div><div class="t2"><span>${esc(s.from)}–${esc(s.to)} · ${hf(hrs(s))}${+s.brk ? ' · −' + esc(s.brk) + '\u00a0' + t('min') : ''}</span><span class="n">${eur((recOf(s) || { net: gross(s) }).net)}</span></div>${(r => r && r.soc + r.hea + r.tax > 0 ? `<div class="t3 n">${esc(t('sh_ded', eur(r.g), neg(r2(r.soc + r.hea + r.tax)), dedLabel(r.P, r, r.wh)))}</div>` : '')(recOf(s))}</button><button class="pi${paid ? ' ok' : ''}" data-pay="${esc(s.id)}" aria-label="${esc(paid ? t('aria_paid_edit') : t('aria_mark_paid'))}">${esc(paid ? t('pill_paid', fdm(s.paidOn)) : t('pill_unpaid'))}</button></div>`;
}
function renderWeek() {
  const td = today(), days = []; let h = 0, g = 0;
  for (let i = 0; i < 7; i++) { const d = new Date(wk); d.setDate(d.getDate() + i); days.push(ds(d)); }
  const by = {}; Object.values(S.shifts).forEach(s => { (by[s.date] = by[s.date] || []).push(s); });
  $('days').innerHTML = days.map((d, i) => {
    const l = (by[d] || []).sort((a, b) => a.from.localeCompare(b.from)); l.forEach(s => { h += hrs(s); g += gross(s); });
    return `<div class="day${d === td ? ' today' : ''}${l.length ? '' : ' off'}"><div class="dd"><b>${esc(wdShort(i))}</b><span class="n">${fdm(d)}</span><button class="plus" data-add="${d}" aria-label="${esc(t('aria_add_day', fdm(d)))}">+</button></div>${l.length ? `<div class="shs">${l.map(shBtn).join('')}</div>` : ''}</div>`;
  }).join('');
  $('wTitle').textContent = `${fdm(days[0])} – ${fdm(days[6])}`;
  $('wTot').textContent = t('week_total', hf(h), eur(g));
}
function renderUp() {
  const td = today(), l = Object.values(S.shifts).filter(s => s.date >= td).sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from)).slice(0, 12);
  $('up').innerHTML = l.length ? l.map(s => `<li><button data-id="${esc(s.id)}"><span class="dt n">${fdm(s.date)}<small>${esc(wdShort(wdOf(s.date)))}</small></span><span class="w"><span class="dot${s.paid ? ' ok' : ''}"></span><b>${esc(s.place || t('no_name'))}</b> ${esc(s.dept || '')}<br><span class="n">${esc(s.from)}–${esc(s.to)} · ${hf(hrs(s))}</span></span><span class="r n">${eur(gross(s))}</span></button></li>`).join('') : `<li class="empty">${esc(t('no_upcoming'))}</li>`;
}

/* ---------- earnings ---------- */
function socText(c, mode, thr, g) {
  if (mode === 'none') return t('sp_none');
  if (mode === 'all') return t('sp_all');
  if (mode === 'above') return g > thr ? t('sp_above', eur(thr), eur(c)) : t('sp_under', eur(thr));
  return g >= thr ? t('sp_allif', eur(thr)) : t('sp_allif_under', eur(thr));
}
function renderEarn() {
  const c = calc(sm), G = c.groups, P0 = G[0].P, sh = paidShare(c);
  roll($('eNet'), c.net, eur);
  $('eSub').textContent = t('earn_sub', eur(c.g), hf(c.h));
  const anySoc = G.some(x => x.P.soc.mode !== 'none'), anyHea = G.some(x => x.P.hea.mode !== 'none');
  const parts = [[t('leg_net'), c.net, 'var(--green)'], [t('leg_soc'), c.soc, 'var(--acc)'], [t('leg_hea'), c.hea, 'var(--acc2)'], [t('leg_tax'), c.tax, 'var(--red)']].filter((p, i) => i === 0 || p[1] > 0 || (i === 1 && anySoc) || (i === 2 && anyHea) || i === 3);
  $('eBar').innerHTML = c.g ? parts.map(([, v, col]) => v > 0 ? `<i style="width:${v / c.g * 100}%;background:${col}"></i>` : '').join('') : '';
  $('eLeg').innerHTML = parts.map(([l, v, col]) => `<span><i style="background:${col}"></i>${esc(l)} ${eur(v)}</span>`).join('');
  const by = {};
  c.list.forEach(s => { const k = (s.place || t('no_name')).trim(), o = by[k] = by[k] || { h: 0, g: 0, n: 0 }; o.h += hrs(s); o.g += gross(s); o.n++; });
  const ln = (a, b) => `<div class="ln"><span>${esc(a)}</span><span class="n">${b}</span></div>`;
  let html = `<div class="stp"><div class="sh2"><b>${esc(t('s_gross'))}</b><span class="n">${eur(c.g)}</span></div><p>${esc(t('s_gross_p'))}</p>${Object.entries(by).map(([p, v]) => ln(p + ' · ' + cnt(v.n, 'shift') + ' · ' + hf(v.h), eur(v.g))).join('') || ln(t('s_no_shifts'), '')}</div>`;
  G.forEach(({ ref, P, names, c: k }) => {
    const T = P.tax;
    if (G.length > 1) html += `<h3 class="grp"><span>${esc(names.join(', '))}<small>${esc(profName(ref))}</small></span><span class="n">${eur(k.g)}</span></h3>`;
    html += `<div class="stp"><div class="sh2"><b>${esc(t('soc_h'))}</b><span class="n">${neg(k.soc)}</span></div><p>${esc(socText(k.socBase, P.soc.mode, +P.soc.thr, k.g))}</p>${k.parts ? k.parts.map(([n, p, a]) => ln(n + ' ' + pct(p), neg(a))).join('') : (P.soc.mode !== 'none' ? ln(t('soc_h') + ' ' + pct(P.soc.pct), neg(k.soc)) : '')}</div>`;
    html += P.hea.mode === 'none' ? `<div class="stp"><div class="sh2"><b>${esc(t('hea_h'))}</b><span class="n">${eur(0)}</span></div><p>${esc(t('hea_none'))}</p></div>`
      : `<div class="stp"><div class="sh2"><b>${esc(t('hea_h'))}</b><span class="n">${neg(k.hea)}</span></div><p>${esc(socText(k.heaBase, P.hea.mode, +P.hea.thr, k.g))}</p>${ln(t('hea_h') + ' ' + pct(P.hea.pct), neg(k.hea))}</div>`;
    let tx = `<div class="stp"><div class="sh2"><b>${esc(t('tax_h'))}</b><span class="n">${neg(k.tax)}</span></div>`;
    if (k.wh) tx += `<p>${esc(t('tax_wh', pct(T.wpct), eur(+T.wlim)))}</p>${ln(t('s_taxed', pct(T.wpct)), eur(k.g))}`;
    else {
      tx += `<p>${esc(T.decl ? t('tax_p') : t('tax_nodecl'))}</p>${ln(T.deduct ? t('s_base') : t('s_base_g'), eur(k.base))}`;
      if (T.decl && T.allow === 'base') tx += ln(t('s_ncz', eur(+T.amt)), neg(k.allowUsed)) + ln(t('s_taxed', pct(T.pct)), eur(k.taxBase));
      else if (T.decl && T.allow === 'credit') tx += ln(t('s_raw', pct(T.pct)), eur(k.raw)) + ln(t('s_credit', eur(+T.amt)), neg(k.credit));
      else tx += ln(t('s_taxed', pct(T.pct)), eur(k.taxBase));
    }
    html += tx + '</div>';
  });
  const dbl = G.filter(x => x.P.tax.decl && x.P.tax.allow !== 'none' && x.c.g > 0).length > 1 || G.filter(x => x.P.soc.mode === 'above' && x.c.g > 0).length > 1;
  html += `<div class="stp tot"><div class="sh2"><b>${esc(t('s_net'))}</b><span class="n">${eur(c.net)}</span></div></div>`;
  html += renderPayMonth();
  html += `<p class="fine">${dbl ? esc(t('two_decl')) + ' ' : ''}${esc(t('profile_used', [...new Set(G.map(x => profName(x.ref)))].join(', ')))} ${esc(t('s_fine'))}</p>`;
  $('eSteps').innerHTML = html;
  const Pp = v => r2(v * sh), O = v => r2(v - r2(v * sh)), mm = (v, f) => f ? neg(v) : eur(v);
  const rows = [[t('row_gross'), c.g, 0], [t('row_soc'), c.soc, 1]].concat(anyHea ? [[t('row_hea'), c.hea, 1]] : []).concat([[t('row_tax'), c.tax, 1], [t('row_net'), c.net, 0]]);
  renderYearTax();
  { const recs = eng(sm).emps.flatMap(e => e.recs), mine = payoutsOf(recs), all = payoutsOf(recsBetween(addDays(sm + '-01', -40), addDays(sm + '-28', 45))), M = sumRecs(recs);
    $('ePays').innerHTML = mine.length ? mine.map(p => { const full = all.find(q => q.emp === p.emp && q.a === p.a), whole = full && full.recs.length === p.recs.length; return payoutHtml(whole ? full : { ...(full || p), P: p.P }, whole ? null : p.t); }).join('') + `<p class="fine">${esc(t('po_sum', eur(M.net)))}</p>` : `<p class="empty">${esc(t('s_no_shifts'))}</p>`; }
  $('eSplit').innerHTML = `<thead><tr><th></th><th>${esc(t('col_paid'))}</th><th>${esc(t('col_owed'))}</th><th>${esc(t('col_total'))}</th></tr></thead><tbody>${rows.map(([l, v, f]) => `<tr><td>${esc(l)}</td><td>${mm(Pp(v), f)}</td><td>${mm(O(v), f)}</td><td>${mm(v, f)}</td></tr>`).join('')}</tbody>`;
}
/* Income tax for the year of the chosen month: withheld each month vs. the tax due for the whole year. */
function yearTax(y) {
  const rows = []; let base = 0, withheld = 0, final = 0, g = 0;
  for (let m = 1; m <= 12; m++) {
    const ym = y + '-' + pad(m), pr = payFor(ym), cov = coveredBy(pr);
    let mt = 0, mf = 0;
    if (pr.length) {
      g += pr.reduce((a, x) => a + x.gross, 0); base += pr.reduce((a, x) => a + x.gross - x.social - (x.health || 0), 0); mt = pr.reduce((a, x) => a + x.tax, 0); withheld += mt;
    }
    const c = calc(ym, null, s => !cov(s.place));
    if (!c.list.length && !pr.length) continue;
    g += c.g;
    c.groups.forEach(({ c: k }) => { if (k.wh) { final += k.tax; mf += k.tax; } else { base += k.base; withheld += k.tax; mt += k.tax; } });
    rows.push({ ym, tax: r2(mt + mf), wh: mf > 0 && !mt, slip: pr.length > 0 });
  }
  const T = taxFor(y + '-12'), Tt = T.tax; base = r2(Math.max(0, base));
  let due = 0, allow = 0;
  if (Tt.allow === 'credit') { allow = r2(12 * (+Tt.amt || 0)); due = Math.max(0, r2(base * Tt.pct / 100) - allow); }
  else if (Tt.allow === 'base') { allow = r2(yearAllowance(T, y, base)); due = r2(Math.max(0, base - allow) * Tt.pct / 100); }
  else due = r2(base * Tt.pct / 100);
  return { rows, g: r2(g), base, allow, withheld: r2(withheld), final: r2(final), due, back: r2(withheld - due), kind: Tt.allow };
}
function renderYearTax() {
  const y = +sm.slice(0, 4), Y = yearTax(y), el = $('eYear');
  if (!Y.rows.length) { el.innerHTML = `<p class="empty">${esc(t('yt_empty', y))}</p>`; return; }
  const ln = (a, b, cls) => `<div class="ln${cls ? ' ' + cls : ''}"><span>${esc(a)}</span><span class="n">${b}</span></div>`;
  const fut = sm.slice(0, 4) >= today().slice(0, 4);
  let h = `<div class="stp"><div class="sh2"><b>${esc(t('yt_withheld'))}</b><span class="n">${eur(Y.withheld)}</span></div>`;
  h += Y.rows.map(r => ln(monName(r.ym) + (r.wh ? ' · ' + t('yt_final') : '') + (r.slip ? ' · ' + t('yt_slip') : ''), eur(r.tax), r.ym > today().slice(0, 7) ? 'fut' : '')).join('') + '</div>';
  h += `<div class="stp"><div class="sh2"><b>${esc(t('yt_due'))}</b><span class="n">${eur(Y.due)}</span></div>`;
  h += ln(t('yt_base'), eur(Y.base));
  if (Y.kind === 'base') h += ln(t('yt_allow'), neg(Math.min(Y.allow, Y.base)));
  if (Y.kind === 'credit') h += ln(t('s_credit', eur(Y.allow)), neg(Math.min(Y.allow, r2(Y.base * taxFor(y + '-12').tax.pct / 100))));
  h += '</div>';
  const back = Y.back;
  h += `<div class="stp tot ${back > 0 ? 'back' : back < 0 ? 'owe' : ''}"><div class="sh2"><b>${esc(back >= 0 ? t('yt_back') : t('yt_owe'))}</b><span class="n">${eur(Math.abs(back))}</span></div><p>${esc(back > 0 ? t('yt_back_p') : back < 0 ? t('yt_owe_p') : t('yt_zero_p'))}</p></div>`;
  h += `<p class="fine">${esc(t('yt_fine'))}${fut ? ' ' + esc(t('yt_plan')) : ''}${Y.final ? ' ' + esc(t('yt_final_p')) : ''}</p>`;
  el.innerHTML = h;
  $('eYearT').textContent = t('yt_h', y);
}
/* Payslips imported from JSON: real monthly figures that replace the estimate in the yearly tax. */
/* Which shifts a month's payslips already cover: a payslip with a contract number linked to a workplace covers that
   workplace; a payslip whose contract is not linked covers every workplace without a linked contract. */
const contractOf = place => String((S.set.placeContract || {})[key(place)] || '').trim();
function coveredBy(pr) {
  if (!pr.length) return () => false;
  const linked = new Set(Object.values(S.set.placeContract || {}).map(v => String(v).trim()).filter(Boolean));
  const slipC = new Set(pr.map(x => String(x.contract || '').trim())), free = pr.some(x => !linked.has(String(x.contract || '').trim()));
  return place => { const c = contractOf(place); return c ? slipC.has(c) : free; };
}
const payFor = ym => Object.values(S.payroll || {}).filter(x => x.month === ym).sort((a, b) => String(a.contract).localeCompare(String(b.contract)));
function renderPayMonth() {
  const l = payFor(sm); if (!l.length) return '';
  const ln = (a, b) => `<div class="ln"><span>${esc(a)}</span><span class="n">${b}</span></div>`;
  const est = calc(sm, null, (cv => s => cv(s.place))(coveredBy(l))), net = r2(l.reduce((a, x) => a + x.net, 0));
  return `<h3 class="grp"><span>${esc(t('slip_h'))}</span></h3>` + l.map(x => `<div class="stp slip"><div class="sh2"><b>${esc(x.contract ? t('slip_contract', x.contract) : t('slip_h'))}</b><span class="n">${eur(x.net)}</span></div>${ln(t('row_gross'), eur(x.gross))}${ln(t('row_soc'), neg(x.social))}${x.health ? ln(t('row_hea'), neg(x.health)) : ''}${ln(t('row_tax'), neg(x.tax))}<div class="ln"><span>${esc(x.paid ? t('paid') : t('unpaid'))}</span><button class="mini" data-delpay="${esc(x.id)}">${esc(t('del'))}</button></div></div>`).join('')
    + (est.list.length ? `<p class="fine">${esc(t('slip_vs', eur(net), eur(est.net), (net - est.net >= 0 ? '+' : '−') + eur(Math.abs(net - est.net))))}</p>` : '');
}
function renderPay() {
  if ($('pay').contains(document.activeElement)) return;
  const yms = [...new Set(Object.values(S.shifts).map(s => s.date.slice(0, 7)))].sort().reverse();
  $('pay').innerHTML = yms.length ? yms.map(ym => {
    const c = calc(ym), m = S.months[ym] || {}, np = c.list.filter(x => x.paid).length, all = np === c.list.length && np > 0;
    const pds = [...new Set(c.list.filter(x => x.paid && x.paidOn).map(x => x.paidOn))].sort().map(fdm);
    const amt = m.amount != null && m.amount !== '' ? +m.amount : null, diff = amt != null ? r2(amt - c.net) : null;
    return `<tr><td><div class="pm"><div><b>${esc(monName(ym))}</b><div class="cnt">${esc(t('pay_count', np, c.list.length))}${pds.length ? ' · ' + pds.join(', ') : ''} · ${hf(c.h)}</div></div><div class="r n">${eur(c.net)}<div class="cnt">${esc(t('gross_w'))} ${eur(c.g)}</div></div>
      <div class="pd"><label class="sw" style="min-height:40px;gap:10px"><input type="checkbox" data-paid="${ym}" ${all ? 'checked' : ''} aria-label="${esc(t('aria_month_paid', monName(ym)))}"></label><input type="number" step="0.01" min="0" inputmode="decimal" placeholder="${esc(t('pay_amount_ph', F.sym))}" data-amt="${ym}" value="${amt ?? ''}" aria-label="${esc(t('aria_month_amt', monName(ym)))}">${diff != null ? `<span class="cnt n">${diff >= 0 ? '+' : '−'}${eur(Math.abs(diff))}</span>` : ''}</div></div></td></tr>`;
  }).join('') : `<tr><td class="empty">${esc(t('pay_empty'))}</td></tr>`;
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
  knob($('aSeg'));
  $('aCust').hidden = aMode !== 'c'; $('aNav').style.display = aMode === 'c' ? 'none' : '';
  if (aMode === 'c') { if (document.activeElement !== $('aFrom')) $('aFrom').value = R.a; if (document.activeElement !== $('aTo')) $('aTo').value = R.b; }
  const nf = netOfShift(), list = Object.values(S.shifts).filter(s => s.date >= R.a && s.date <= R.b);
  const pls = {}, T = { g: 0, net: 0, h: 0, n: 0 }, ser = {};
  list.forEach(s => {
    const g = gross(s), nt = nf(s), h = hrs(s), p = (s.place || t('no_name')).trim(), o = pls[key(p)] = pls[key(p)] || { name: p, g: 0, net: 0, h: 0, n: 0 };
    o.g += g; o.net += nt; o.h += h; o.n++; T.g += g; T.net += nt; T.h += h; T.n++;
    const sk = R.by === 'm' ? s.date.slice(0, 7) : s.date; ser[sk] = (ser[sk] || 0) + nt;
  });
  if (!$('aKpi').children.length) $('aKpi').innerHTML = [0, 1, 2, 3, 4].map(() => '<div><span></span><b class="n"></b></div>').join('');
  const K = [[t('k_net'), T.net], [t('k_gross'), eur(T.g)], [t('k_hours'), hf(T.h)], [t('k_shifts'), T.n], [t('k_rate'), T.h ? eur(T.net / T.h) : '—']];
  [...$('aKpi').children].forEach((div, i) => { div.firstChild.textContent = K[i][0]; if (i === 0) roll(div.lastChild, K[0][1], eur); else div.lastChild.textContent = K[i][1]; });
  const Ls = Object.values(pls).sort((a, b) => b.net - a.net), mx = Ls.length ? Ls[0].net || 1 : 1;
  $('aPlaces').innerHTML = Ls.length ? Ls.map(o => { const rt = rating(o.name); return `<div class="br"><div class="bt"><b>${esc(o.name)}</b>${rt ? starsH(rt.avg) : ''}<span class="n">${eur(o.net)}</span></div><div class="bb"><i style="width:${Math.max(0, o.net) / mx * 100}%"></i></div><div class="bs n">${esc(cnt(o.n, 'shift'))} · ${hf(o.h)} · ${esc(t('gross_w'))} ${eur(o.g)} · ${o.h ? eur(o.net / o.h) : '—'}${esc(t('per_h'))}</div></div>`; }).join('') : `<p class="empty">${esc(t('no_period'))}</p>`;
  const keys = [];
  if (R.by === 'm') { let k = R.a.slice(0, 7); while (k <= R.b.slice(0, 7)) { keys.push(k); k = shiftYm(k, 1); } }
  else if (R.by === 'd') { const x = pd(R.a), e = pd(R.b); while (x <= e) { keys.push(ds(x)); x.setDate(x.getDate() + 1); } }
  $('aSerW').hidden = !keys.length; $('aSerT').textContent = R.by === 'm' ? t('by_month') : t('by_day');
  const mm = Math.max(1, ...keys.map(k => ser[k] || 0)), multiY = R.a.slice(0, 4) !== R.b.slice(0, 4);
  $('aSer').innerHTML = keys.map(k => { const v = ser[k] || 0, lb = R.by === 'm' ? monShort(+k.slice(5) - 1) + (multiY ? ' ' + k.slice(2, 4) : '') : wdShort(wdOf(k)) + ' ' + fdm(k); return `<div class="mr"><span>${esc(lb)}</span><div class="bb"><i style="width:${v / mm * 100}%"></i></div><span class="n">${v ? eur(v) : '—'}</span></div>`; }).join('');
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
$('cgrid').innerHTML = ['A', 'B'].map(X => `<div class="cp" id="c${X}"><div class="cph"><h2 data-tvar="${X}"></h2><span id="c${X}_rt"></span></div><div class="fg"><label class="fl full qsw"><span data-t="place"></span><input id="c${X}_place" data-qs="place" data-tp="ph_place" autocomplete="off"></label><label class="fl full"><span data-t="date"></span><input type="date" id="c${X}_date"></label><div class="tp"><div class="pk"><span data-t="start"></span><div class="wh" data-for="c${X}_from">${COLS}</div></div><div class="pk"><span data-t="end"></span><div class="wh" data-for="c${X}_to">${COLS}</div></div><input type="hidden" id="c${X}_from"><input type="hidden" id="c${X}_to"></div><label class="fl"><span data-t="brk"></span><input type="number" id="c${X}_brk" min="0" step="5" inputmode="numeric" placeholder="0"></label><label class="fl"><span class="rateL"></span><input type="number" id="c${X}_rate" min="0" step="0.01" inputmode="decimal"></label></div><div class="cres" id="c${X}_res"></div><button type="button" class="pri wide" data-cadd="${X}" data-t="c_add"></button></div>`).join('');
const CF = ['place', 'date', 'from', 'to', 'brk', 'rate'];
const calcVal = X => ({ place: $('c' + X + '_place').value.trim(), date: $('c' + X + '_date').value, from: $('c' + X + '_from').value, to: $('c' + X + '_to').value, brk: +$('c' + X + '_brk').value || 0, rate: $('c' + X + '_rate').value === '' ? +S.set.tax.rate : +$('c' + X + '_rate').value });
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
  $('cmp').innerHTML = ['A', 'B'].map(X => { const o = R[X], rt = o.v.place ? rating(o.v.place) : null; return `<div class="cr"><div class="ct"><b>${X} · ${esc(o.v.place || t('unnamed'))}</b>${rt ? starsH(rt.avg) : ''}<span class="n">${eur(o.mnet)}</span></div><div class="bb"><i style="width:${Math.max(0, o.mnet) / mx * 100}%"></i></div></div>`; }).join('') + `<p class="verd">${esc(a.mnet === b.mnet ? t('same') : t('better', a.mnet > b.mnet ? 'A' : 'B', eur(Math.abs(a.mnet - b.mnet))))}</p>`;
  $('cA').classList.toggle('win', a.mnet > b.mnet); $('cB').classList.toggle('win', b.mnet > a.mnet);
}
$('cgrid').addEventListener('input', () => { calcRes(); saveCalc(); });

/* ---------- time wheels with inertia ---------- */
const RH = 44, HRS = [...Array(24)].map((_, i) => pad(i)), MINS = [...Array(12)].map((_, i) => pad(i * 5));
function mkCol(c, vals) { c._v = vals; c._p = c._p || 0; c.innerHTML = '<div class="in">' + vals.map(v => `<div class="it">${v}</div>`).join('') + '</div>'; c._in = c.firstChild; c._its = [...c._in.children]; c._p = Math.min(c._p, (vals.length - 1) * RH); draw(c); }
function draw(c) { const p = c._p; c._in.style.transform = `translateY(${RH - p}px)`; c._its.forEach((e, i) => { const d = (i * RH - p) / RH, a = Math.abs(d); if (a > 3.2) { e.style.visibility = 'hidden'; return; } e.style.visibility = ''; e.style.opacity = Math.max(.2, 1 - a * .28); e.style.transform = `perspective(260px) rotateX(${-d * 24}deg) scale(${1 - a * .05})`; }); }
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
    const now = performance.now(), [t1, p1] = smp[0], lastS = smp[smp.length - 1]; let v = now - t1 > 0 ? (c._p - p1) / (now - t1) : 0; if (now - lastS[0] > 70) v = 0;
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
  const box = document.createElement('div'); box.className = 'qs glass'; box.hidden = true; inp.after(box);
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

/* ---------- top bar per tab ---------- */
const TABS = ['week', 'earn', 'stats', 'notes', 'calc'];
function renderTop() {
  $('topTitle').textContent = tab === 'week' ? t('app') : t('nav_' + tab);
  $('topAct').innerHTML = tab === 'week' ? `<button class="pri" data-act="addShift" style="min-height:40px">${esc(t('add_shift'))}</button>` : tab === 'notes' ? `<button class="pri" data-act="addNote" style="min-height:40px">${esc(t('add_note'))}</button>` : '';
}
function render() { EC = {}; renderHeads(); renderWeekHero(); renderWeek(); renderUp(); renderEarn(); renderPay(); renderStats(); renderNotes(); calcRes(); renderTop(); }
function taxName() { const P = S.set.tax; return PRESET_IDS.includes(P.pid) ? t('p_' + P.pid) : (P.name || t('custom')); }

/* ---------- storage: local file / localStorage, plus Claude db when present ---------- */
const dbP = new Promise(res => {
  if (NB) { res(null); return; }
  const tm = setTimeout(() => res(null), 12000);
  try { const u = window.claude && window.claude.use && window.claude.use('db'); if (!u) { clearTimeout(tm); res(null); return; } u.then(d => { clearTimeout(tm); res(d || null); }, () => { clearTimeout(tm); res(null); }); } catch (e) { clearTimeout(tm); res(null); }
});
let DL = null; try { const u = !NB && window.claude && window.claude.use && window.claude.use('downloads'); if (u) u.then(d => { DL = d; renderExport(); }, () => { }); } catch (e) { }
async function put(col, id, data) { cache(); render(); const d = await dbP; if (!d) return; try { await d.doc(col + '/' + id).set(data); } catch (e) { toast(t('t_save_fail')); } }
async function del(col, id) { cache(); render(); const d = await dbP; if (!d) return; try { await d.doc(col + '/' + id).delete(); } catch (e) { toast(t('t_del_fail')); } }
async function putMany(ops) { cache(); render(); const d = await dbP; if (!d) return; for (const [col, id, data] of ops) { try { await d.doc(col + '/' + id).set(data); } catch (e) { toast(t('t_save_fail')); return; } } }
dbP.then(d => {
  if (!d) return;
  const sub = (col, byDoc) => d.collection(col).onSnapshot(sn => { if (sn.metadata && sn.metadata.fromCache && !sn.docs.length) return; const o = {}; sn.docs.forEach(x => { const v = { ...x.data() }; if (byDoc) o[x.id] = v; else { v.id = v.id || x.id; o[v.id] = v; } }); S[col] = o; cache(); render(); }, () => { });
  sub('shifts'); sub('months', 1); sub('notes'); sub('payroll');
  d.doc('settings/main').onSnapshot(sn => { if (sn.exists) { S.set = normSet(sn.data()); cache(); applyAll(); } }, () => { });
});
let stT; const saveSet = () => { clearTimeout(stT); stT = setTimeout(() => put('settings', 'main', clone(S.set)), 500); };

/* ---------- theme ---------- */
const origTheme = root.getAttribute('data-theme');
const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function isDark() { const a = root.getAttribute('data-theme'); return a === 'dark' || (a !== 'light' && !!(mq && mq.matches)); }
function applyTheme() {
  const th = S.set.theme;
  if (th === 'light' || th === 'dark') root.setAttribute('data-theme', th);
  else if (origTheme) root.setAttribute('data-theme', origTheme); else root.removeAttribute('data-theme');
  if (NB && NB.setDarkBars) try { NB.setDarkBars(isDark()); } catch (e) { }
}
if (mq) { const f = () => applyTheme(); if (mq.addEventListener) mq.addEventListener('change', f); else if (mq.addListener) mq.addListener(f); }
function applyAll() { setLang(); applyI18n(); applyTheme(); render(); const p = pageStack[pageStack.length - 1]; if (p) renderPage(p); scheduleSoon(); }

/* ---------- sheets: slide up, or flow out of the card that opened them ---------- */
function openSheet(id, src) {
  const d = $(id), sh = d.querySelector('.sheet');
  if (src && VT && src.isConnected) {
    d._src = src; src.style.viewTransitionName = 'morph'; sh.style.transition = 'none';
    const vt = document.startViewTransition(() => { src.style.viewTransitionName = ''; sh.style.viewTransitionName = 'morph'; d.classList.add('on', 'in'); });
    vt.finished.finally(() => { sh.style.viewTransitionName = ''; sh.style.transition = ''; });
  } else { d._src = null; d.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('in'))); }
}
function closeSheet(id, morph) {
  const d = $(id); if (!d.classList.contains('on')) return;
  const sh = d.querySelector('.sheet'), src = d._src; d._src = null;
  if (morph && src && src.isConnected && VT) {
    sh.style.viewTransitionName = 'morph'; sh.style.transition = 'none';
    const vt = document.startViewTransition(() => { sh.style.viewTransitionName = ''; d.classList.remove('on', 'in'); src.style.viewTransitionName = 'morph'; });
    vt.finished.finally(() => { src.style.viewTransitionName = ''; sh.style.transition = ''; });
  } else { d.classList.remove('in'); setTimeout(() => { if (!d.classList.contains('in')) d.classList.remove('on'); }, 420); }
}
function closeD(id, morph) { closeSheet(id, morph); if (id === 'dlg') edit = null; if (id === 'pdlg') pid = null; if (id === 'ndlg') nEdit = null; snap(); }
document.querySelectorAll('.dlg').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) closeD(d.id, true); }));
addEventListener('keydown', e => { if (e.key === 'Escape') window.appBack(); });

const FF = ['fDate', 'fPlace', 'fDept', 'fAddr', 'fFrom', 'fTo', 'fBrk', 'fRate', 'fNote'];
const last = () => Object.values(S.shifts).sort((a, b) => (b.ts || 0) - (a.ts || 0))[0];
function pdShow() { $('fPdW').style.display = $('fPaid').checked ? '' : 'none'; }
function openForm(id, date, src) {
  edit = id || null; const s = id ? S.shifts[id] : null, l = last() || {};
  const v = s || { date: date || today(), place: l.place || '', dept: l.dept || '', addr: l.addr || '', from: l.from || '09:00', to: l.to || '17:00', brk: '', rate: S.set.tax.rate, note: '' };
  $('fDate').value = v.date; $('fPlace').value = v.place || ''; $('fDept').value = v.dept || ''; $('fAddr').value = v.addr || ''; $('fFrom').value = v.from; $('fTo').value = v.to; $('fBrk').value = v.brk || ''; $('fRate').value = v.rate; $('fNote').value = v.note || '';
  $('fPaid').checked = !!v.paid; $('fPd').value = v.paidOn || ''; pdShow();
  $('fT').textContent = id ? t('sh_edit') : t('sh_new');
  $('fDel').style.display = id ? '' : 'none'; $('fDup').style.display = id ? '' : 'none'; $('fDel').textContent = t('del'); $('fDel').dataset.sure = ''; $('dupRow').classList.remove('on');
  $('frm').scrollTop = 0;
  openSheet('dlg', src); wheelSet('fFrom'); wheelSet('fTo'); prev(); snap();
}
function formVal() { return { date: $('fDate').value, place: $('fPlace').value.trim(), dept: $('fDept').value.trim(), addr: $('fAddr').value.trim(), from: $('fFrom').value, to: $('fTo').value, brk: $('fBrk').value ? +$('fBrk').value : 0, rate: $('fRate').value === '' ? +S.set.tax.rate : +$('fRate').value, note: $('fNote').value.trim(), paid: $('fPaid').checked, paidOn: $('fPaid').checked ? ($('fPd').value || today()) : '' }; }
function prev() {
  const v = formVal(); $('pH').textContent = hf(hrs(v)); $('pS').textContent = eur(gross(v));
  if (!v.date) { $('fCalc').innerHTML = ''; return; }
  const id = edit || '__new', ym = v.date.slice(0, 7), r = engMonth(calc(ym, { ...v, id }, s => s.id !== edit)).byId[id];
  if (!r) { $('fCalc').innerHTML = ''; return; }
  const p = periodOf(r.emp, v.date), ln = (a, b) => `<div class="ln"><span>${esc(a)}</span><span class="n">${b}</span></div>`;
  $('fCalc').innerHTML = `<div class="brk">${ln(t('row_gross'), eur(r.g))}${r.soc ? ln(t('row_soc'), neg(r.soc)) : ''}${r.hea ? ln(t('row_hea'), neg(r.hea)) : ''}${r.tax ? ln(t('row_tax'), neg(r.tax)) : ''}${ln(t('row_net'), '<b>' + eur(r.net) + '</b>')}<div class="st">${esc(dedLabel(r.P, r, r.wh))}</div><div class="fine" style="margin:4px 0 0">${esc(t('sh_calc_p', profName(r.ref), wdShort(wdOf(p.pay)) + ' ' + fdm(p.pay)))}</div></div>`;
}
$('fPaid').addEventListener('change', () => { if ($('fPaid').checked && !$('fPd').value) $('fPd').value = today(); pdShow(); });
$('frm').addEventListener('input', () => { prev(); snap(); });
$('frm').addEventListener('submit', e => { e.preventDefault(); const v = formVal(); if (!v.date || !v.from || !v.to) return; const id = edit || nid(), o = { ...v, id, ts: Date.now() }; S.shifts[id] = o; wk = monday(pd(v.date)); sm = v.date.slice(0, 7); closeD('dlg'); put('shifts', id, o); });
$('fDel').onclick = () => { const b = $('fDel'); if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = t('del_sure'); return; } const id = edit; delete S.shifts[id]; closeD('dlg'); del('shifts', id); };
$('fDup').onclick = () => { $('fDupD').value = addDays($('fDate').value || today(), 1); $('dupRow').classList.add('on'); };
$('fDupOk').onclick = () => { const v = formVal(), dd = $('fDupD').value; if (!dd) return; const id = nid(), o = { ...v, date: dd, id, paid: false, paidOn: '', ts: Date.now() }; S.shifts[id] = o; wk = monday(pd(dd)); closeD('dlg'); put('shifts', id, o); };

const pSet = (paid, on) => { const s = S.shifts[pid]; if (!s) return closeD('pdlg'); const o = { ...s, paid, paidOn: on }; S.shifts[s.id] = o; closeD('pdlg'); put('shifts', s.id, o); };
$('pOk').onclick = () => pSet(true, $('pDate').value || today());
$('pUn').onclick = () => pSet(false, '');

$('nStars').innerHTML = [1, 2, 3, 4, 5].map(i => `<button type="button" role="radio" data-star="${i}">★</button>`).join('');
const drawStars = () => [...$('nStars').children].forEach((b, i) => { b.classList.toggle('on', i < nStar); b.setAttribute('aria-checked', i + 1 === nStar); });
$('nStars').onclick = e => { const b = e.target.closest('[data-star]'); if (b) { const v = +b.dataset.star; nStar = v === nStar ? 0 : v; drawStars(); } };
function openNote(id, place, src) { nEdit = id || null; const n = id ? S.notes[id] : null; $('nPlace').value = n ? n.place : (place || ''); $('nText').value = n ? n.text || '' : ''; nStar = n ? +n.stars || 0 : 0; drawStars(); $('nT').textContent = n ? t('note_edit') : t('note_new'); $('nDel').style.display = n ? '' : 'none'; $('nDel').textContent = t('del'); $('nDel').dataset.sure = ''; openSheet('ndlg', src); }
$('nfrm').addEventListener('submit', e => { e.preventDefault(); const p = $('nPlace').value.trim(); if (!p) return; const old = nEdit && S.notes[nEdit], id = nEdit || nid(), o = { id, place: p, stars: nStar, text: $('nText').value.trim(), date: old ? old.date : today() }; S.notes[id] = o; closeD('ndlg'); put('notes', id, o); });
$('nDel').onclick = () => { const b = $('nDel'); if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = t('del_sure'); return; } const id = nEdit; delete S.notes[id]; closeD('ndlg'); del('notes', id); };

/* ---------- drawer and pages ---------- */
const pageStack = [];
const openDrawer = () => { document.body.classList.add('dr'); };
const closeDrawer = () => { document.body.classList.remove('dr'); };
$('menuBtn').onclick = openDrawer;
$('shield').onclick = closeDrawer;
{ let x0 = null; document.addEventListener('touchstart', e => { x0 = document.body.classList.contains('dr') ? e.touches[0].clientX : null; }, { passive: true });
  document.addEventListener('touchend', e => { if (x0 != null && e.changedTouches[0].clientX - x0 < -50) closeDrawer(); x0 = null; }, { passive: true }); }
function openPage(n) {
  const p = $('p-' + n); if (!p) return;
  renderPage(n); p.querySelector('.pbody').scrollTop = 0;
  document.body.classList.remove('dr'); document.body.classList.add('pg'); p.classList.add('on'); pageStack.push(n);
  requestAnimationFrame(() => p.querySelectorAll('.seg').forEach(knob));
}
function closePage() { const n = pageStack.pop(); if (!n) return; $('p-' + n).classList.remove('on'); if (!pageStack.length) document.body.classList.remove('pg'); }
document.querySelectorAll('[data-page]').forEach(b => b.addEventListener('click', () => openPage(b.dataset.page)));
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', closePage));
function renderPage(n) { ({ tax: renderTaxPage, notif: renderNotifPage, pin: renderPinPage, export: renderExport, look: renderLook })[n]?.(); }

/* ---------- tax page ---------- */
const MODES = ['none', 'all', 'above', 'allif'], ALLOWS = ['base', 'credit', 'none'];
function renderPlaceTax() {
  const pl = {}; Object.values(S.shifts).forEach(s => { const k = key(s.place); if (k && (!pl[k] || s.date > pl[k].d)) pl[k] = { name: String(s.place).trim(), d: s.date }; });
  const L2 = Object.entries(pl).sort((a, b) => b[1].d.localeCompare(a[1].d));
  if (!L2.length) { $('taxPlaces').innerHTML = `<p class="mute" style="margin:0 4px">${esc(t('place_tax_none'))}</p>`; return; }
  const opts = [['def', t('prof_def', taxName())]].concat(PRESET_IDS.map(id => [id, t('p_' + id)])).concat(S.set.myTax.map(m => ['my:' + m.id, m.name]));
  $('taxPlaces').innerHTML = L2.map(([k, v]) => { const cur = refOfPlace(v.name); const po = payOf(employerOf(v.name)), ek = esc(employerOf(v.name)), num = (f, val, mn, mx) => `<input type="number" data-pe="${ek}" data-pf="${f}" min="${mn}" max="${mx}" inputmode="numeric" value="${esc(val)}">`;
    const sel = (f, list, val) => `<select data-pe="${ek}" data-pf="${f}">${list.map(([v2, n]) => `<option value="${esc(v2)}"${String(v2) === String(val) ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    const fl = (lab, inner) => `<label class="fl"><span>${esc(lab)}</span>${inner}</label>`;
    let extra = '';
    if (po.freq === 'week') extra = `<div class="g2">${fl(t('f_dow'), sel('dow', [1, 2, 3, 4, 5, 6, 7].map(i => [i, wdShort(i - 1)]), po.dow))}${fl(t('f_lag'), sel('lag', [0, 1, 2, 3].map(i => [i, t('lag_' + i)]), po.lag))}</div>`;
    else if (po.freq === 'month') extra = fl(t('f_dom'), num('dom', po.dom, 1, 31));
    else if (po.freq === '2month') extra = fl(t('f_days'), num('days', po.days, 0, 60));
    else extra = `<div class="g2">${fl(t('f_anchor'), `<input type="date" data-pe="${ek}" data-pf="anchor" value="${esc(po.anchor)}">`)}${po.freq === 'custom' ? fl(t('f_n'), num('n', po.n, 1, 92)) : fl(t('f_days'), num('days', po.days, 0, 60))}</div>${po.freq === 'custom' ? fl(t('f_days'), num('days', po.days, 0, 60)) : ''}`;
    const payUi = `<div class="g2">${fl(t('pay_freq'), sel('freq', FREQS.map(f => [f, t('f_' + f)]), po.freq))}<div></div></div>${extra}`;
    return `<div class="pt"><b>${esc(v.name)}</b><div class="g2"><label class="fl"><span>${esc(t('place_prof'))}</span><select data-ptax="${esc(k)}">${opts.map(([r, n]) => `<option value="${esc(r)}"${r === cur ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label><label class="fl"><span>${esc(t('place_contract'))}</span><input data-pcon="${esc(k)}" inputmode="numeric" autocomplete="off" value="${esc(contractOf(v.name))}" placeholder="0063549"></label></div>${payUi}</div>`; }).join('');
}
function renderTaxPage() {
  renderPlaceTax();
  const P = S.set.tax;
  $('taxPresets').innerHTML = PRESET_IDS.map(id => `<button class="opt${P.pid === id ? ' sel' : ''}" data-preset="${id}"><span><b>${esc(t('p_' + id))}</b><small>${esc(t('p_' + id + '_d'))}</small></span><i class="rad"></i></button>`).join('');
  $('taxMine').innerHTML = S.set.myTax.length ? `<h2 style="margin:18px 4px 10px">${esc(t('my_presets'))}</h2>` + S.set.myTax.map(m => `<div class="row" style="margin-bottom:8px"><button class="opt${P.pid === 'my:' + m.id ? ' sel' : ''}" style="margin:0;flex:1" data-mine="${esc(m.id)}"><span><b>${esc(m.name)}</b><small>${esc(m.tax.cur)} · ${esc(pct(m.tax.tax.pct))}</small></span><i class="rad"></i></button><button data-delvar="${esc(m.id)}" aria-label="${esc(t('del_var'))}" style="width:46px;padding:0">✕</button></div>`).join('') : '';
  const opt = (list, pre) => list.map(v => `<option value="${v}">${esc(t(pre + v))}</option>`).join('');
  $('tx_soc_mode').innerHTML = opt(MODES, 'mode_'); $('tx_hea_mode').innerHTML = opt(MODES, 'mode_'); $('tx_allow').innerHTML = opt(ALLOWS, 'allow_');
  const a = document.activeElement, setv = (i, v) => { if (a !== $(i)) $(i).value = v; };
  setv('tx_name', taxName()); $('tx_cur').value = P.cur; setv('tx_rate', P.rate);
  $('tx_soc_mode').value = P.soc.mode; setv('tx_soc_pct', P.soc.pct); setv('tx_soc_thr', P.soc.thr);
  $('tx_hea_mode').value = P.hea.mode; setv('tx_hea_pct', P.hea.pct); setv('tx_hea_thr', P.hea.thr);
  setv('tx_tax_pct', P.tax.pct); $('tx_decl').checked = !!P.tax.decl; $('tx_allow').value = P.tax.allow; setv('tx_amt', P.tax.amt); $('tx_deduct').checked = !!P.tax.deduct; setv('tx_wpct', P.tax.wpct); setv('tx_wlim', P.tax.wlim);
  $('tx_rateL').textContent = t('rate_cur', F.sym);
  document.querySelectorAll('.thrL').forEach(e => e.textContent = t('t_thr', F.sym));
  $('tx_amtL').textContent = t('allow_amt', F.sym); $('tx_wlimL').textContent = t('t_wlimit', F.sym);
  $('tx_soc_parts').textContent = P.soc.parts ? P.soc.parts.map(([n, p]) => n + ' ' + pct(p)).join(' · ') : '';
  ['soc', 'hea'].forEach(k => { const m = P[k].mode; $('tx_' + k + '_thr').disabled = m === 'none' || m === 'all'; $('tx_' + k + '_pct').disabled = m === 'none'; });
  $('tx_amt').disabled = P.tax.allow === 'none' || !P.tax.decl; $('tx_allow').disabled = !P.tax.decl; $('tx_wlim').disabled = !(+P.tax.wpct > 0);
}
function taxChanged(nameOnly) { const P = S.set.tax; if (!nameOnly && PRESET_IDS.includes(P.pid)) { if (TAXCH[P.pid]) P.ch = clone(TAXCH[P.pid]); if (TAXP[P.pid].yr) P.yr = TAXP[P.pid].yr; P.pid = 'custom'; } if (!nameOnly && P.pid && P.pid.startsWith('my:')) P.pid = 'custom'; setLang(); applyI18n(); cache(); render(); renderTaxPage(); saveSet(); }
$('p-tax').addEventListener('click', e => {
  const pr = e.target.closest('[data-preset]'), mi = e.target.closest('[data-mine]'), dv = e.target.closest('[data-delvar]');
  if (pr) { const id = pr.dataset.preset, keepRate = S.set.tax.cur === TAXP[id].cur ? S.set.tax.rate : null; S.set.tax = { ...clone(TAXP[id]), pid: id, name: '' }; if (keepRate != null) S.set.tax.rate = keepRate; taxChanged(true); toast(t('applied', t('p_' + id))); }
  if (mi) { const m = S.set.myTax.find(x => x.id === mi.dataset.mine); if (m) { S.set.tax = { ...clone(m.tax), pid: 'my:' + m.id, name: m.name }; taxChanged(true); toast(t('applied', m.name)); } }
  if (dv) { S.set.myTax = S.set.myTax.filter(x => x.id !== dv.dataset.delvar); Object.keys(S.set.placeTax).forEach(k => { if (S.set.placeTax[k] === 'my:' + dv.dataset.delvar) delete S.set.placeTax[k]; }); taxChanged(true); }
});
const TXNUM = { tx_rate: ['rate'], tx_soc_pct: ['soc', 'pct'], tx_soc_thr: ['soc', 'thr'], tx_hea_pct: ['hea', 'pct'], tx_hea_thr: ['hea', 'thr'], tx_tax_pct: ['tax', 'pct'], tx_amt: ['tax', 'amt'], tx_wpct: ['tax', 'wpct'], tx_wlim: ['tax', 'wlim'] };
Object.entries(TXNUM).forEach(([id, path]) => $(id).addEventListener('input', () => { if ($(id).value === '') return; const P = S.set.tax, v = +$(id).value; if (path.length === 1) P[path[0]] = v; else P[path[0]][path[1]] = v; if (id === 'tx_soc_pct') delete P.soc.parts; taxChanged(id === 'tx_rate'); }));
$('taxPlaces').addEventListener('change', e => { const sel = e.target.closest('[data-ptax]'); if (!sel) return; const m = { ...(S.set.placeTax || {}) }; if (sel.value === 'def') delete m[sel.dataset.ptax]; else m[sel.dataset.ptax] = sel.value; S.set.placeTax = m; cache(); render(); saveSet(); toast(t('applied', sel.options[sel.selectedIndex].text)); });
function setPay(e) { const el = e.target.closest('[data-pe]'); if (!el) return false; const emp = el.dataset.pe, f = el.dataset.pf; if (el.type !== 'date' && el.tagName !== 'SELECT' && el.value === '') return true; const m = { ...(S.set.pay || {}) }, o = { ...(m[emp] || {}) }; o[f] = f === 'freq' || f === 'anchor' ? el.value : +el.value; m[emp] = o; S.set.pay = m; cache(); render(); saveSet(); if (f === 'freq') renderPlaceTax(); return true; }
$('taxPlaces').addEventListener('change', e => { setPay(e); }, true);
$('taxPlaces').addEventListener('input', e => { const inp = e.target.closest('[data-pcon]'); if (!inp) return; const m = { ...(S.set.placeContract || {}) }, v = inp.value.trim().slice(0, 40); if (v) m[inp.dataset.pcon] = v; else delete m[inp.dataset.pcon]; S.set.placeContract = m; cache(); render(); saveSet(); });
$('tx_name').addEventListener('input', () => { S.set.tax.name = $('tx_name').value; if (PRESET_IDS.includes(S.set.tax.pid)) S.set.tax.pid = 'custom'; cache(); saveSet(); });
$('tx_cur').onchange = () => { S.set.tax.cur = $('tx_cur').value; taxChanged(false); };
$('tx_soc_mode').onchange = () => { S.set.tax.soc.mode = $('tx_soc_mode').value; taxChanged(false); };
$('tx_hea_mode').onchange = () => { S.set.tax.hea.mode = $('tx_hea_mode').value; taxChanged(false); };
$('tx_allow').onchange = () => { S.set.tax.tax.allow = $('tx_allow').value; taxChanged(false); };
$('tx_decl').onchange = () => { S.set.tax.tax.decl = $('tx_decl').checked; taxChanged(false); };
$('tx_deduct').onchange = () => { S.set.tax.tax.deduct = $('tx_deduct').checked; taxChanged(false); };
$('tx_save').onclick = () => { const name = $('tx_saveName').value.trim() || taxName(); const id = nid(); S.set.myTax.push({ id, name, tax: clone({ ...S.set.tax, pid: undefined, name: undefined }) }); S.set.tax.pid = 'my:' + id; S.set.tax.name = name; $('tx_saveName').value = ''; taxChanged(true); toast(t('saved_var')); };

/* ---------- notifications ---------- */
const OFFS = { '30m': 30 * 60e3, '1h': 60 * 60e3, '3h': 3 * 3600e3, '1d': 864e5, '3d': 3 * 864e5 };
function renderNotifPage() {
  $('nWeb').hidden = !!NB; $('nApp').hidden = !NB; if (!NB) return;
  const N = S.set.notif;
  $('nOffs').innerHTML = Object.keys(OFFS).map(k => `<button class="chip" data-off="${k}" aria-pressed="${N.offs.includes(k)}">${esc(t('off_' + k))}</button>`).join('');
  $('nDays').innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i => `<button class="chip" data-wd="${i}" aria-pressed="${N.days.includes(i)}">${esc(wdShort(i))}</button>`).join('');
  $('nWeek').checked = !!N.week; if (document.activeElement !== $('nTime')) $('nTime').value = N.time;
  let st = 'granted'; try { st = NB.notifState ? NB.notifState() : 'granted'; } catch (e) { }
  $('nPermBox').hidden = st === 'granted'; $('nPermTxt').textContent = st === 'denied' ? t('n_denied') : t('n_ask'); $('nPerm').textContent = st === 'denied' ? t('n_open') : t('n_perm'); $('nPerm').dataset.st = st;
  let ex = true; try { ex = NB.canExact ? NB.canExact() : true; } catch (e) { }
  $('nExactBox').hidden = ex;
}
function askNotifIfNeeded() { if (!NB || !NB.notifState) return; try { if (NB.notifState() === 'ask') NB.requestNotif(); } catch (e) { } }
$('p-notif').addEventListener('click', e => {
  const N = S.set.notif, o = e.target.closest('[data-off]'), w = e.target.closest('[data-wd]');
  if (o) { const k = o.dataset.off; N.offs = N.offs.includes(k) ? N.offs.filter(x => x !== k) : N.offs.concat(k); askNotifIfNeeded(); }
  else if (w) { const i = +w.dataset.wd; N.days = N.days.includes(i) ? N.days.filter(x => x !== i) : N.days.concat(i).sort(); askNotifIfNeeded(); }
  else return;
  cache(); saveSet(); renderNotifPage();
});
$('nWeek').onchange = () => { S.set.notif.week = $('nWeek').checked; if (S.set.notif.week) askNotifIfNeeded(); cache(); saveSet(); };
$('nTime').onchange = () => { if ($('nTime').value) { S.set.notif.time = $('nTime').value; cache(); saveSet(); } };
$('nPerm').onclick = () => { try { if ($('nPerm').dataset.st === 'denied') NB.openNotifSettings(); else NB.requestNotif(); } catch (e) { } };
$('nExact').onclick = () => { try { NB.openExactSettings(); } catch (e) { } };
$('nTest').onclick = () => { askNotifIfNeeded(); try { NB.testNotif(t('app'), t('n_test_text')); } catch (e) { } };
function buildNotifs() {
  const N = S.set.notif, now = Date.now(), out = [], end = now + 62 * 864e5;
  if (N.offs.length) Object.values(S.shifts).forEach(s => {
    const [y, m, d] = s.date.split('-').map(Number), [hh, mi] = s.from.split(':').map(Number), at0 = new Date(y, m - 1, d, hh, mi).getTime();
    if (at0 < now || at0 > end) return;
    N.offs.forEach(k => { const at = at0 - OFFS[k]; if (at > now + 30e3) out.push({ id: 's:' + s.id + ':' + k, at, title: (s.place || t('no_name')) + ' · ' + s.from + '–' + s.to, text: [t('n_in', t('in_' + k)), wdShort(wdOf(s.date)) + ' ' + fdm(s.date), s.addr].filter(Boolean).join(' · ') }); });
  });
  if (N.week && N.days.length) { const msgs = D().w_msgs || window.I18N.ru.w_msgs, [hh, mi] = N.time.split(':').map(Number); for (let i = 0; i < 56; i++) { const ds_ = addDays(today(), i); if (!N.days.includes(wdOf(ds_))) continue; const [y, m, d] = ds_.split('-').map(Number), at = new Date(y, m - 1, d, hh, mi).getTime(); if (at > now + 30e3) out.push({ id: 'w:' + ds_, at, title: t('app'), text: msgs[(d + m) % msgs.length] }); } }
  return out.sort((a, b) => a.at - b.at).slice(0, 300);
}
let schT; function scheduleSoon() { if (!NB || !NB.scheduleNotifications) return; clearTimeout(schT); schT = setTimeout(() => { try { NB.scheduleNotifications(JSON.stringify(buildNotifs())); } catch (e) { } }, 800); }

/* ---------- code lock ---------- */
let lockMode = null, lockBuf = '', lockFirst = '', lockFails = 0, lockUntil = 0, pausedAt = 0, lockThen = null;
const hasPin = () => { try { return !!(NB && NB.hasPin && NB.hasPin()); } catch (e) { return false; } };
const bioOk = () => { try { return !!(NB && NB.bioAvailable && NB.bioAvailable()); } catch (e) { return false; } };
function padHtml() {
  const left = lockMode === 'unlock' ? (S.set.lock.bio && bioOk() ? `<button class="ghost" data-k="bio" aria-label="${esc(t('pin_bio'))}"><svg viewBox="0 0 24 24"><path d="M12 11v3a6 6 0 0 1-1 3.5M8.5 8.5A5 5 0 0 1 17 12v1M7 12a5 5 0 0 1 .4-2M16.8 16.5c.2-.8.2-1.7.2-2.5M5 15.5c.5-1 .8-2.3.8-3.5a6.2 6.2 0 0 1 11-4M12 21c-1-1.5-1.5-3-1.5-5"/></svg></button>` : '<span></span>') : `<button class="ghost" data-k="cancel">${esc(t('cancel'))}</button>`;
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button class="glass" data-k="${n}">${n}</button>`).join('') + left + `<button class="glass" data-k="0">0</button><button class="ghost" data-k="del" aria-label="${esc(t('del_key'))}"><svg viewBox="0 0 24 24"><path d="M9 6h11v12H9l-6-6z"/><path d="M13 10l4 4M17 10l-4 4"/></svg></button>`;
}
function lockTitle() { return { unlock: t('pin_enter'), verify: t('pin_enter'), set: t('pin_new'), repeat: t('pin_repeat') }[lockMode] || ''; }
function openLock(mode, then) {
  lockMode = mode; lockBuf = ''; lockThen = then || null; const lk = $('lock');
  lk.classList.remove('out'); lk.classList.add('on'); $('lockT').textContent = lockTitle(); $('pad').innerHTML = padHtml(); dots();
  $('lockForgot').hidden = mode !== 'unlock';
  if (mode === 'unlock' && S.set.lock.bio && bioOk()) setTimeout(() => { try { NB.bioAuth(t('bio_prompt'), t('cancel')); } catch (e) { } }, 250);
}
function dots(err) { [...$('lockDots').children].forEach((d, i) => d.classList.toggle('f', i < lockBuf.length)); const el = $('lockDots'); if (err) { el.classList.remove('err'); void el.offsetWidth; el.classList.add('err'); if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) { } } }
function closeLock(ok) { const lk = $('lock'); if (ok && !RM) { lk.classList.add('out'); setTimeout(() => lk.classList.remove('on', 'out'), 540); } else lk.classList.remove('on'); lockMode = null; }
function lockKey(k) {
  if (!lockMode) return;
  if (k === 'cancel') { closeLock(false); renderPinPage(); return; }
  if (k === 'bio') { try { NB.bioAuth(t('bio_prompt'), t('cancel')); } catch (e) { } return; }
  if (k === 'del') { lockBuf = lockBuf.slice(0, -1); dots(); return; }
  if (Date.now() < lockUntil) { $('lockT').textContent = t('pin_wait', Math.ceil((lockUntil - Date.now()) / 1000)); return; }
  if (lockBuf.length >= 4) return; lockBuf += k; dots();
  if (lockBuf.length < 4) return;
  const code = lockBuf;
  setTimeout(() => {
    if (lockMode === 'unlock' || lockMode === 'verify') {
      let ok = false; try { ok = NB.pinCheck(code); } catch (e) { }
      if (ok) { lockFails = 0; const then = lockThen; if (lockMode === 'unlock') closeLock(true); else { lockBuf = ''; if (then) then(); } return; }
      lockFails++; lockBuf = ''; dots(true); $('lockT').textContent = t('pin_wrong');
      if (lockFails >= 5) { lockUntil = Date.now() + 30000; lockFails = 0; $('lockT').textContent = t('pin_wait', 30); }
    } else if (lockMode === 'set') { lockFirst = code; lockMode = 'repeat'; lockBuf = ''; dots(); $('lockT').textContent = lockTitle(); }
    else if (lockMode === 'repeat') {
      if (code === lockFirst) { try { NB.pinSet(code); } catch (e) { } closeLock(true); toast(t('pin_saved')); renderPinPage(); }
      else { lockMode = 'set'; lockBuf = ''; dots(true); $('lockT').textContent = t('pin_mismatch'); setTimeout(() => { if (lockMode === 'set') $('lockT').textContent = lockTitle(); }, 1400); }
    }
  }, 120);
}
$('pad').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) lockKey(b.dataset.k); });
addEventListener('keydown', e => { if (!lockMode) return; if (/^\d$/.test(e.key)) lockKey(e.key); else if (e.key === 'Backspace') lockKey('del'); });
$('lockForgot').onclick = () => openSheet('wdlg');
$('wipeOk').onclick = () => { try { NB.wipeAll(); } catch (e) { } location.reload(); };
function renderPinPage() {
  $('pinWeb').hidden = !!NB; $('pinApp').hidden = !NB; if (!NB) return;
  const on = hasPin();
  $('pinState').textContent = on ? t('pin_on') : t('pin_off');
  $('pinBtns').innerHTML = on ? `<button class="pri" data-pin="change">${esc(t('pin_change'))}</button><button class="danger" data-pin="off">${esc(t('pin_disable'))}</button>` : `<button class="pri" data-pin="set">${esc(t('pin_set'))}</button>`;
  $('pinOpts').hidden = !on; $('bioRow').hidden = !bioOk(); $('pinBio').checked = !!S.set.lock.bio;
  document.querySelectorAll('#pinDelay [data-d]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.d === +S.set.lock.delay)); requestAnimationFrame(() => knob($('pinDelay')));
}
$('pinBtns').addEventListener('click', e => {
  const b = e.target.closest('[data-pin]'); if (!b) return; const a = b.dataset.pin;
  if (a === 'set') openLock('set');
  if (a === 'change') openLock('verify', () => { lockMode = 'set'; lockBuf = ''; dots(); $('lockT').textContent = lockTitle(); });
  if (a === 'off') openLock('verify', () => { try { NB.pinClear(); } catch (e) { } closeLock(true); toast(t('pin_removed')); renderPinPage(); });
});
$('pinBio').onchange = () => { S.set.lock.bio = $('pinBio').checked; cache(); saveSet(); };
$('pinDelay').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; S.set.lock.delay = +b.dataset.d; cache(); saveSet(); renderPinPage(); });

/* ---------- PDF export ---------- */
let xMode = 'm', xD = today(), libsP = null;
function xRange() {
  const d = pd(xD), y = d.getFullYear(), m = d.getMonth();
  if (xMode === 'w') { const a = monday(d), b = new Date(a); b.setDate(b.getDate() + 6); return { a: ds(a), b: ds(b), label: fdm(ds(a)) + ' – ' + fdm(ds(b)) + '.' + b.getFullYear() }; }
  if (xMode === 'm') return { a: ds(new Date(y, m, 1)), b: ds(new Date(y, m + 1, 0)), label: monName(y + '-' + pad(m + 1)) };
  if (xMode === 'q') { const a = new Date(y, m - 2, 1); return { a: ds(a), b: ds(new Date(y, m + 1, 0)), label: monShort(a.getMonth()) + (a.getFullYear() !== y ? ' ' + a.getFullYear() : '') + ' – ' + monShort(m) + ' ' + y }; }
  return { a: y + '-01-01', b: y + '-12-31', label: String(y) };
}
const xShifts = R => Object.values(S.shifts).filter(s => s.date >= R.a && s.date <= R.b).sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from));
function renderExport() {
  document.querySelectorAll('#xSeg [data-x]').forEach(b => b.setAttribute('aria-pressed', b.dataset.x === xMode)); knob($('xSeg'));
  const R = xRange(), l = xShifts(R), nf = netOfShift(), h = l.reduce((a, s) => a + hrs(s), 0), net = l.reduce((a, s) => a + nf(s), 0);
  $('xLabel').textContent = R.label;
  $('xPrev').innerHTML = [[t('sum_shifts'), l.length], [t('sum_hours'), hf(h)], [t('sum_net'), eur(net)]].map(([a, b]) => `<div><span>${esc(a)}</span><b class="n">${b}</b></div>`).join('');
  $('xSave').disabled = !l.length; $('xShare').hidden = !(NB && NB.shareFile); $('xShare').disabled = !l.length;
}
$('xSeg').addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (b) { xMode = b.dataset.x; renderExport(); } });
$('p-export').addEventListener('click', e => { const b = e.target.closest('[data-xk]'); if (!b) return; const k = +b.dataset.xk; if (xMode === 'w') xD = addDays(xD, 7 * k); else xD = shiftYm(xD.slice(0, 7), k * ({ m: 1, q: 3, y: 12 }[xMode])) + '-01'; renderExport(); });
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
function loadLibs() { if (!libsP) libsP = loadScript('lib/jspdf.umd.min.js').then(() => loadScript('lib/jspdf.plugin.autotable.min.js')).then(() => loadScript('lib/pdf-fonts.js')).catch(e => { libsP = null; throw e; }); return libsP; }
async function makePdf() {
  await loadLibs();
  const R = xRange(), list = xShifts(R), { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.addFileToVFS('Inter-Regular.ttf', window.PDF_FONTS.regular); doc.addFont('Inter-Regular.ttf', 'Inter', 'normal');
  doc.addFileToVFS('Inter-Bold.ttf', window.PDF_FONTS.bold); doc.addFont('Inter-Bold.ttf', 'Inter', 'bold');
  const RT = v => ({ content: v, styles: { halign: 'right' } });
  const W = doc.internal.pageSize.getWidth(), M = 36, INK = [10, 15, 28], MUTE = [110, 116, 130], ACC = [47, 98, 240], ACC2 = [122, 77, 242];
  // header band
  doc.setFillColor(...INK); doc.rect(0, 0, W, 104, 'F');
  doc.setFillColor(...ACC); doc.roundedRect(M, 30, 44, 44, 11, 11, 'F'); doc.setFillColor(...ACC2); doc.roundedRect(M + 22, 30, 22, 44, 11, 11, 'F'); doc.rect(M + 22, 30, 11, 44, 'F');
  doc.setDrawColor(255, 255, 255); doc.setLineWidth(3); doc.setLineCap('round'); doc.setLineJoin('round'); doc.lines([[6, 6], [12, -12]], M + 13, 53);
  doc.setTextColor(255, 255, 255); doc.setFont('Inter', 'bold'); doc.setFontSize(22); doc.text(t('app'), M + 58, 50);
  doc.setFont('Inter', 'normal'); doc.setFontSize(11); doc.setTextColor(200, 206, 220); doc.text(t('pdf_title') + ' · ' + R.label, M + 58, 68);
  doc.setFontSize(9); doc.text(t('pdf_made', fdm(today()) + '.' + today().slice(0, 4)), W - M, 50, { align: 'right' }); doc.text(t('profile_used', taxName()).replace(/\.$/, ''), W - M, 64, { align: 'right' });
  // summary
  const yms = [...new Set(list.map(s => s.date.slice(0, 7)))].sort(), months = yms.map(ym => ({ ym, c: calc(ym) }));
  const nf = netOfShift(); let G = 0, H = 0, NET = 0, PAID = 0;
  list.forEach(s => { const g = gross(s), n = nf(s); G += g; H += hrs(s); NET += n; if (s.paid) PAID += n; });
  const sums = [[t('sum_shifts'), String(list.length)], [t('sum_hours'), hf(H)], [t('sum_gross'), eur(G)], [t('sum_ded'), eur(G - NET)], [t('sum_net'), eur(NET)], [t('sum_paid'), eur(PAID)]];
  const bw = (W - 2 * M - 5 * 8) / 6;
  sums.forEach(([lb, v], i) => { const x = M + i * (bw + 8), y = 120; doc.setFillColor(i === 4 ? 232 : 243, i === 4 ? 239 : 246, i === 4 ? 255 : 252); doc.roundedRect(x, y, bw, 50, 8, 8, 'F'); doc.setTextColor(...MUTE); doc.setFont('Inter', 'normal'); doc.setFontSize(7.5); doc.text(lb, x + 8, y + 16, { maxWidth: bw - 12 }); doc.setTextColor(...(i === 4 ? ACC : INK)); doc.setFont('Inter', 'bold'); doc.setFontSize(11); doc.text(v, x + 8, y + 38, { maxWidth: bw - 12 }); });
  // shifts table
  const body = []; let curM = null, mH = 0, mG = 0;
  const SUB = [232, 238, 253];
  const flush = () => { if (curM && yms.length > 1) body.push([{ content: t('pdf_month_total', monName(curM)), colSpan: 4, styles: { fontStyle: 'bold', fillColor: SUB } }, { content: hf(mH), styles: { fontStyle: 'bold', fillColor: SUB, halign: 'right' } }, { content: '', styles: { fillColor: SUB } }, { content: eur(mG), styles: { fontStyle: 'bold', fillColor: SUB, halign: 'right' } }, { content: '', styles: { fillColor: SUB } }]); mH = 0; mG = 0; };
  list.forEach(s => {
    const ym = s.date.slice(0, 7); if (ym !== curM) { flush(); curM = ym; }
    mH += hrs(s); mG += gross(s);
    body.push([fdm(s.date) + '.' + s.date.slice(2, 4), wdShort(wdOf(s.date)), (s.place || t('no_name')) + (s.dept ? ' · ' + s.dept : ''), s.from + '–' + s.to + (+s.brk ? ' (−' + s.brk + ')' : ''), hf(hrs(s)), eur(+s.rate), eur(gross(s)), s.paid ? { content: fdm(s.paidOn) + '.' + String(s.paidOn || '').slice(2, 4), styles: { textColor: [18, 140, 90] } } : { content: t('pdf_unpaid'), styles: { textColor: [210, 60, 60] } }]);
  });
  flush();
  const tbl = { theme: 'plain', styles: { font: 'Inter', fontSize: 8.5, cellPadding: { top: 5, bottom: 5, left: 5, right: 5 }, textColor: INK, lineColor: [227, 231, 240], lineWidth: { bottom: 0.6 } }, headStyles: { font: 'Inter', fontStyle: 'bold', fillColor: ACC, textColor: [255, 255, 255], lineWidth: 0 }, footStyles: { font: 'Inter', fontStyle: 'bold', fillColor: INK, textColor: [255, 255, 255] }, alternateRowStyles: { fillColor: [247, 249, 253] }, margin: { left: M, right: M, bottom: 46 } };
  doc.autoTable({ ...tbl, startY: 186, head: [[t('col_date'), t('col_day'), t('col_place'), t('col_time'), RT(t('col_h')), RT(t('col_rate')), RT(t('col_gross')), t('col_status')]], body,
    foot: [[{ content: t('pdf_total'), colSpan: 4 }, { content: hf(H), styles: { halign: 'right' } }, '', { content: eur(G), styles: { halign: 'right' } }, '']],
    columnStyles: { 0: { cellWidth: 48 }, 1: { cellWidth: 36 }, 4: { halign: 'right', cellWidth: 50 }, 5: { halign: 'right', cellWidth: 52 }, 6: { halign: 'right', cellWidth: 62 }, 7: { cellWidth: 62 } } });
  // tax by month
  let y = doc.lastAutoTable.finalY + 26; if (y > doc.internal.pageSize.getHeight() - 140) { doc.addPage(); y = 50; }
  doc.setFont('Inter', 'bold'); doc.setFontSize(13); doc.setTextColor(...INK); doc.text(t('pdf_tax_h'), M, y);
  const P = taxFor(R.b.slice(0, 7)), withHea = P.hea.mode !== 'none' || taxFor(R.a.slice(0, 7)).hea.mode !== 'none', tot = { g: 0, s: 0, h: 0, x: 0, n: 0 };
  const tb = months.map(({ ym, c }) => { tot.g += c.g; tot.s += c.soc; tot.h += c.hea; tot.x += c.tax; tot.n += c.net; return [monName(ym), eur(c.g), neg(c.soc)].concat(withHea ? [neg(c.hea)] : []).concat([neg(c.tax), eur(c.net)]).map((v, i) => i ? RT(v) : v); });
  const right = {}; for (let i = 1; i <= (withHea ? 5 : 4); i++) right[i] = { halign: 'right' };
  doc.autoTable({ ...tbl, startY: y + 10, head: [[t('th_month'), t('col_gross'), t('col_soc')].concat(withHea ? [t('col_hea')] : []).concat([t('col_tax'), t('col_net')]).map((v, i) => i ? RT(v) : v)], body: tb,
    foot: [[t('pdf_total'), eur(tot.g), neg(tot.s)].concat(withHea ? [neg(tot.h)] : []).concat([neg(tot.x), eur(tot.n)]).map((v, i) => i ? RT(v) : v)], columnStyles: right, headStyles: { ...tbl.headStyles, fillColor: ACC2 } });
  // footer on each page
  const pages = doc.internal.getNumberOfPages(), Hh = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pages; i++) { doc.setPage(i); doc.setFont('Inter', 'normal'); doc.setFontSize(8); doc.setTextColor(...MUTE); doc.text(t('pdf_foot'), M, Hh - 22); doc.text(t('pdf_page', i, pages), W - M, Hh - 22, { align: 'right' }); }
  return { doc, name: 'brigady-' + R.a + '_' + R.b + '.pdf' };
}
async function exportPdf(share) {
  const btn = share ? $('xShare') : $('xSave'), old = btn.textContent; btn.disabled = true; btn.textContent = t('exp_making');
  try {
    const { doc, name } = await makePdf();
    if (NB) { const b64 = doc.output('datauristring').split(',')[1]; if (share) NB.shareFile(name, 'application/pdf', b64); else NB.saveFile(name, 'application/pdf', b64); }
    else if (DL) { try { await DL.save({ filename: name, data: doc.output('blob') }); toast(t('exp_ready')); } catch (e) { if (!e || e.code !== 'declined') toast(t('exp_fail')); } }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(doc.output('blob')); a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast(t('exp_ready')); }
  } catch (e) { toast(t('exp_fail')); }
  btn.textContent = old; btn.disabled = false;
}
$('xSave').onclick = () => exportPdf(false);
$('xShare').onclick = () => exportPdf(true);
window.__makePdf = makePdf;
/* For the calculation tests in tools/check_calc.py. */
window.__TAXP = TAXP;
window.__calcTest = { S, calc, eng: ym => eng(ym), clear: () => { EC = {}; }, recsBetween, payoutsOf, sumRecs, yearTax, periodOf, dedLabel, setLang: () => setLang() };

/* ---------- look page ---------- */
function renderLook() {
  const lg = LANGS.includes(S.set.lang) ? S.set.lang : 'auto', th = ['light', 'dark'].includes(S.set.theme) ? S.set.theme : 'auto';
  const names = { auto: t('lang_auto'), ru: 'Русский', uk: 'Українська', sk: 'Slovenčina', en: 'English' };
  $('lookLang').innerHTML = ['auto'].concat(LANGS).map(k => `<button class="opt${lg === k ? ' sel' : ''}" data-lang="${k}"><span><b>${esc(names[k])}</b></span><i class="rad"></i></button>`).join('');
  $('lookTheme').innerHTML = ['auto', 'dark', 'light'].map(k => `<button class="opt${th === k ? ' sel' : ''}" data-theme-opt="${k}"><span><b>${esc(t({ auto: 'th_sys', dark: 'th_dark', light: 'th_light' }[k]))}</b></span><i class="rad"></i></button>`).join('');
}
$('p-look').addEventListener('click', e => {
  const l = e.target.closest('[data-lang]'), th = e.target.closest('[data-theme-opt]');
  if (l) { S.set.lang = l.dataset.lang; cache(); applyAll(); saveSet(); }
  if (th) { S.set.theme = th.dataset.themeOpt; cache(); applyTheme(); renderLook(); saveSet(); }
});

/* ---------- taps ---------- */
document.addEventListener('click', e => {
  const tg = e.target; if (tg.closest('.dlg') || tg.closest('.page') || tg.closest('#drawer') || tg.closest('#lock')) return;
  const act = tg.closest('[data-act]');
  if (act) { if (act.dataset.act === 'addShift') { const td = today(), en = addDays(ds(wk), 6); openForm(null, td >= ds(wk) && td <= en ? td : ds(wk), act); } else openNote(null, '', act); return; }
  const p = tg.closest('[data-pay]');
  if (p) { const s = S.shifts[p.dataset.pay]; if (!s) return;
    if (!s.paid) { const o = { ...s, paid: true, paidOn: today() }; S.shifts[s.id] = o; put('shifts', s.id, o); toast(t('t_paid', fdm(today()))); }
    else { pid = s.id; $('pDate').value = s.paidOn || today(); $('pT').textContent = t('payout_for', fdm(s.date)); openSheet('pdlg', p); }
    return; }
  const ca = tg.closest('[data-cadd]');
  if (ca) { const X = ca.dataset.cadd, v = calcVal(X); if (!v.date) { toast(t('t_pick_date')); $('c' + X + '_date').focus(); return; }
    const l = lastAt(v.place) || {}, id = nid(), o = { id, date: v.date, place: v.place, addr: l.addr || '', dept: l.dept || '', from: v.from, to: v.to, brk: v.brk, rate: v.rate, note: '', paid: false, paidOn: '', ts: Date.now() };
    S.shifts[id] = o; wk = monday(pd(v.date)); sm = v.date.slice(0, 7); go('week'); put('shifts', id, o); toast(t('t_added')); return; }
  const wb = tg.closest('[data-wk]'); if (wb) { goWeek(+wb.dataset.wk); return; }
  const gb = tg.closest('[data-got]');
  if (gb) { const [emp, a] = gb.dataset.got.split('|'), ops = [], td = today();
    recsBetween(addDays(a, -1), addDays(a, 400)).filter(r => r.emp === emp && periodOf(emp, r.s.date).a === a && !r.s.paid).forEach(r => { const o = { ...r.s, paid: true, paidOn: td }; S.shifts[o.id] = o; ops.push(['shifts', o.id, o]); });
    putMany(ops); toast(t('t_paid', fdm(td))); return; }
  const dp = tg.closest('[data-delpay]');
  if (dp) { if (!dp.dataset.sure) { dp.dataset.sure = '1'; dp.textContent = t('del_sure'); return; } const id = dp.dataset.delpay; delete S.payroll[id]; del('payroll', id); return; }
  const na = tg.closest('[data-nadd]'); if (na) { openNote(null, na.dataset.nadd, na); return; }
  const nn = tg.closest('[data-nid]'); if (nn) { openNote(nn.dataset.nid, '', nn); return; }
  const b = tg.closest('[data-id]'); if (b) { openForm(b.dataset.id, null, b); return; }
  const a = tg.closest('[data-add]'); if (a) { openForm(null, a.dataset.add, a); return; }
  const mn = tg.closest('[data-mn]'); if (mn) { sm = shiftYm(sm, +mn.dataset.mn); render(); snap(); return; }
  const ak = tg.closest('[data-ak]'); if (ak) { const k = +ak.dataset.ak; if (aMode === 'w') aD = addDays(aD, 7 * k); else aD = shiftYm(aD.slice(0, 7), k * (aMode === 'm' ? 1 : aMode === 'h' ? 6 : 12)) + '-01'; renderStats(); snap(); return; }
  const am = tg.closest('[data-am]'); if (am) { aMode = am.dataset.am; renderStats(); snap(); }
});
['aFrom', 'aTo'].forEach(i => $(i).addEventListener('change', () => { aFrom = $('aFrom').value; aTo = $('aTo').value; renderStats(); snap(); }));
function syncSm() { const th = new Date(wk); th.setDate(th.getDate() + 3); sm = ds(th).slice(0, 7); }
function goWeek(k) { wk.setDate(wk.getDate() + 7 * k); syncSm(); render(); snap(); const d = $('days'); d.classList.remove('sl', 'sr'); void d.offsetWidth; d.classList.add(k > 0 ? 'sl' : 'sr'); }
$('wPrev').onclick = () => goWeek(-1); $('wNext').onclick = () => goWeek(1);
$('wToday').onclick = () => { wk = monday(new Date()); syncSm(); render(); snap(); };

/* swipe between weeks; taps that were really swipes or scrolls are ignored */
let lastSwipe = 0, tMv = false, tx0 = 0, ty0 = 0;
{ let x0 = null, y0 = 0, done = false; const el = $('t-week');
  el.addEventListener('touchstart', e => { if (e.touches.length !== 1) { x0 = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; done = false; }, { passive: true });
  el.addEventListener('touchmove', e => { if (x0 == null || done) return; const c = e.touches[0], dx = c.clientX - x0, dy = c.clientY - y0, ax = Math.abs(dx), ay = Math.abs(dy);
    if (ax > 12 && ax > ay * 1.3 && e.cancelable) e.preventDefault();
    if (ax > 55 && ax > ay * 1.5) { done = true; lastSwipe = Date.now(); goWeek(dx < 0 ? 1 : -1); } }, { passive: false });
  const end = () => { x0 = null; }; el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
}
document.addEventListener('touchstart', e => { tMv = false; tx0 = e.touches[0].clientX; ty0 = e.touches[0].clientY; }, { passive: true, capture: true });
document.addEventListener('touchmove', e => { const c = e.touches[0]; if (Math.abs(c.clientX - tx0) > 10 || Math.abs(c.clientY - ty0) > 10) tMv = true; }, { passive: true, capture: true });
document.addEventListener('click', e => { if (e.target.closest('.dlg') || e.target.closest('#lock')) return; if (Date.now() - lastSwipe < 500 || tMv) { e.stopPropagation(); e.preventDefault(); tMv = false; } }, true);

/* ---------- payouts ---------- */
function setMonth(ym, v) { const ops = []; Object.values(S.shifts).filter(s => s.date.startsWith(ym) && !!s.paid !== v).forEach(s => { const o = { ...s, paid: v, paidOn: v ? today() : '' }; S.shifts[s.id] = o; ops.push(['shifts', s.id, o]); }); putMany(ops); }
$('pay').addEventListener('change', e => {
  const tg = e.target, ym = tg.dataset.paid || tg.dataset.amt; if (!ym) return; const m = { ...(S.months[ym] || {}) };
  if (tg.dataset.paid) { tg.blur(); setMonth(ym, tg.checked); return; }
  m.amount = tg.value === '' ? null : +tg.value; S.months[ym] = m; tg.blur(); put('months', ym, m); if (tg.value !== '') setMonth(ym, true);
});

/* ---------- backup ---------- */
const backupJson = () => JSON.stringify({ app: 'brigady', v: 3, at: new Date().toISOString(), shifts: S.shifts, months: S.months, notes: S.notes, payroll: Object.values(S.payroll).sort((a, b) => (a.month + a.contract).localeCompare(b.month + b.contract)), set: S.set }, null, 1);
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
  if (Array.isArray(d) && d.length && d.every(x => x && typeof x === 'object' && 'month' in x)) d = { payroll: d };
  if (!d || typeof d !== 'object' || (!d.shifts && !d.notes && !d.payroll)) { toast(t('t_bad')); return; }
  const ops = []; let ns = 0, nn = 0, np = 0;
  const num = v => { const x = typeof v === 'string' ? +v.replace(',', '.').replace(/\s/g, '') : +v; return isFinite(x) ? r2(x) : 0; };
  Object.values(d.payroll || {}).forEach(x => {
    if (!x || typeof x !== 'object' || !/^\d{4}-\d{2}$/.test(String(x.month || ''))) return;
    const contract = String(x.contract ?? '').slice(0, 40), id = safeId(x.id || ('payroll_' + x.month.replace('-', '_') + (contract ? '_' + contract : '')));
    const o = { id, month: x.month, contract, gross: num(x.gross), social: num(x.social), health: num(x.health), tax: num(x.tax), paid: !!x.paid };
    o.net = x.net != null && x.net !== '' ? num(x.net) : r2(o.gross - o.social - o.health - o.tax);
    S.payroll[id] = o; ops.push(['payroll', id, o]); np++;
  });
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
  if (d.set && typeof d.set === 'object') { const n = normSet(d.set); S.set = { ...S.set, lang: n.lang, theme: n.theme, tax: n.tax, myTax: n.myTax, placeTax: n.placeTax, placeContract: n.placeContract, pay: n.pay, notif: n.notif, lock: { ...S.set.lock, delay: n.lock.delay } }; ops.push(['settings', 'main', clone(S.set)]); }
  $('bPaste').value = '';
  applyAll(); putMany(ops);
  toast(t('t_imported', cnt(ns, 'shift'), cnt(nn, 'note')) + (np ? ', ' + cnt(np, 'slip') : ''));
}

/* ---------- tabs with a flowing indicator ---------- */
let blobAt = null;
function moveBlob(instant, to) {
  const a = document.querySelector(`#nav a[data-t-nav="${to || tab}"]`), b = $('blob'); if (!a || !a.offsetWidth) return;
  const L2 = a.offsetLeft + 4, W2 = a.offsetWidth - 8;
  if (instant || !blobAt || RM) { b.style.transition = 'none'; b.style.left = L2 + 'px'; b.style.width = W2 + 'px'; void b.offsetWidth; b.style.transition = ''; }
  else { const l = Math.min(blobAt.l, L2), r = Math.max(blobAt.l + blobAt.w, L2 + W2); b.style.left = l + 'px'; b.style.width = (r - l) + 'px'; clearTimeout(b._t); b._t = setTimeout(() => { b.style.left = L2 + 'px'; b.style.width = W2 + 'px'; }, 170); }
  blobAt = { l: L2, w: W2 };
}
function show(x) { if (!TABS.includes(x)) x = 'week'; tab = x; document.querySelectorAll('.tab').forEach(e => e.classList.toggle('on', e.id === 't-' + x)); document.querySelectorAll('#nav a').forEach(a => a.setAttribute('aria-current', a.dataset.tNav === x ? 'page' : 'false')); renderTop(); if (x === 'stats') requestAnimationFrame(() => knob($('aSeg'))); snap(); }
function switchTab(x) {
  if (!TABS.includes(x)) x = 'week'; if (x === tab) { $('scroll').scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const fwd = TABS.indexOf(x) > TABS.indexOf(tab);
  if (VT) { root.classList.add(fwd ? 'vt-f' : 'vt-b'); const vt = document.startViewTransition(() => { show(x); $('scroll').scrollTop = 0; }); vt.finished.finally(() => root.classList.remove('vt-f', 'vt-b')); }
  else { show(x); $('scroll').scrollTop = 0; }
  moveBlob(false, x);
}
function go(x) { if (location.hash !== '#' + x) location.hash = x; else switchTab(x); }
addEventListener('hashchange', () => switchTab(location.hash.slice(1)));
addEventListener('resize', () => { moveBlob(true); document.querySelectorAll('.seg').forEach(knob); });

/* ---------- hooks for the Android app ---------- */
window.appBack = function () {
  if (lockMode === 'unlock') return false;
  if (lockMode) { closeLock(false); renderPinPage(); return true; }
  const qs = document.querySelector('.qs:not([hidden])'); if (qs) { qs.hidden = true; if (document.activeElement) document.activeElement.blur(); return true; }
  const o = [...document.querySelectorAll('.dlg.on')]; if (o.length) { closeD(o[o.length - 1].id, true); return true; }
  if (pageStack.length) { closePage(); return true; }
  if (document.body.classList.contains('dr')) { closeDrawer(); return true; }
  if (tab !== 'week') { go('week'); return true; }
  return false;
};
window.setInsets = function (top, bottom) { root.style.setProperty('--it', (+top || 0) + 'px'); root.style.setProperty('--ib', (+bottom || 0) + 'px'); };
window.onNative = function (ev, ok) {
  if (ev === 'exported') toast(ok ? t('t_exported') : t('t_save_fail'));
  if (ev === 'saved') toast(ok ? t('exp_ready') : t('exp_fail'));
  if (ev === 'notif') { renderNotifPage(); scheduleSoon(); }
  if (ev === 'bio' && ok && lockMode === 'unlock') closeLock(true);
};
window.appPaused = function () { pausedAt = Date.now(); if (hasPin() && +S.set.lock.delay === 0 && !lockMode) openLock('unlock'); };
window.appResumed = function (ms) { const away = ms != null ? +ms : (pausedAt ? Date.now() - pausedAt : 0); if (hasPin() && !lockMode && pausedAt && away >= +S.set.lock.delay) openLock('unlock'); pausedAt = 0; renderNotifPage(); scheduleSoon(); };

/* ---------- start ---------- */
function snap() { try { window.claude && window.claude.hot && window.claude.hot.snapshot && window.claude.hot.snapshot(() => ({ tab, wk: ds(wk), sm, aD, aMode, aFrom, aTo, open: $('dlg').classList.contains('on'), edit, form: FF.map(i => $(i).value), fp: $('fPaid').checked, pd: $('fPd').value })); } catch (e) { } }
function start(h) {
  h = h || {};
  setLang();
  if (hasPin()) openLock('unlock');
  if (h.wk) { wk = pd(h.wk); sm = h.sm || sm; aD = h.aD || aD; aMode = h.aMode || aMode; aFrom = h.aFrom || ''; aTo = h.aTo || ''; }
  applyI18n(); applyTheme();
  if (lockMode) { $('lockT').textContent = lockTitle(); $('pad').innerHTML = padHtml(); }
  let cs = {}; try { cs = JSON.parse(localStorage.getItem(LC) || '{}') || {}; } catch (e) { }
  ['A', 'B'].forEach(X => { const o = cs[X] || {}; $('c' + X + '_place').value = o.place || ''; $('c' + X + '_date').value = o.date || today(); $('c' + X + '_from').value = o.from || '09:00'; $('c' + X + '_to').value = o.to || '17:00'; $('c' + X + '_brk').value = o.brk || ''; $('c' + X + '_rate').value = o.rate || S.set.tax.rate; wheelSet('c' + X + '_from'); wheelSet('c' + X + '_to'); });
  show(location.hash.slice(1) || h.tab || 'week');
  render(); requestAnimationFrame(() => { moveBlob(true); knob($('aSeg')); });
  if (h.open) { openForm(h.edit && S.shifts[h.edit] ? h.edit : null); FF.forEach((i, k) => { if (h.form && h.form[k] != null) $(i).value = h.form[k]; }); $('fPaid').checked = !!h.fp; $('fPd').value = h.pd || ''; pdShow(); wheelSet('fFrom'); wheelSet('fTo'); prev(); }
  scheduleSoon(); snap();
  if (NB && NB.ready) try { NB.ready(); } catch (e) { }
}
const hot = window.claude && window.claude.hot;
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
