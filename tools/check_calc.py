"""Calculation tests: net of every shift by its contract's own counter, thresholds, several contracts,
one contract number on two workplaces, a shift moved to another contract, tax, 2027 limits and the
yearly refund. Each month also checks that the shift nets add up to the month total."""
import json, asyncio, os
from playwright.async_api import async_playwright
WEB = "file://" + os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "web", "index.html"))
JS = r"""
(() => {
const T = window.__calcTest, S = T.S, out = [];
const ok = (c, m) => out.push([!!c, m]);
const near = (a, b) => Math.abs(a - b) < 0.006;
let n = 0;
const sh = (d, place, from, to, rate, extra) => { const id = 't' + (++n); S.shifts[id] = { id, date: d, place, from, to, brk: 0, rate, paid: false, paidOn: '', ts: n, ...(extra || {}) }; return id; };
const reset = (placeTax, contracts, ctax) => { S.shifts = {}; S.payroll = {}; n = 0; S.set.tax = { ...JSON.parse(JSON.stringify(window.__TAXP.sk_dbps)), pid: 'sk_dbps' }; S.set.placeTax = placeTax || {}; S.set.placeContract = contracts || {}; S.set.contractTax = ctax || {}; T.clear(); };
const rec = id => { T.clear(); const s = S.shifts[id]; return T.eng(s.date.slice(0, 7)).byId[id]; };
function balance(ym, label) {
  T.clear(); const c = T.calc(ym), recs = T.eng(ym).emps.flatMap(x => x.recs), M = T.sumRecs(recs);
  ok(near(M.net, c.net) && near(M.g, c.g), label + ': shift nets add up to the month (' + M.net + ' = ' + c.net + ')');
  return c;
}
// 1. DBPŠ: first shift of 150 € is paid in full, the second carries 7 % of the part over 200 €
reset();
const a1 = sh('2026-12-03', 'BILLA', '08:00', '18:00', 15), a2 = sh('2026-12-10', 'BILLA', '08:00', '18:00', 15), a3 = sh('2026-12-17', 'BILLA', '08:00', '18:00', 15);
ok(near(rec(a1).net, 150), 'first shift 150 € → 150 € net');
ok(near(rec(a2).soc, 7) && near(rec(a2).net, 143), 'second shift: 7 % of 100 € over 200 € → 143 € (' + rec(a2).net + ')');
ok(near(rec(a3).soc, 10.5) && near(rec(a3).net, 139.5), 'third shift: 7 % of all 150 € → 139.50 € (' + rec(a3).net + ')');
ok(T.dedLabel(rec(a1).P, rec(a1)) === window.I18N.ru.ded_none, 'first shift labelled “no deductions”');
balance('2026-12', 'DBPŠ');
// order is by date, not by the order shifts were entered
reset(); const b2 = sh('2026-12-20', 'BILLA', '08:00', '18:00', 15), b1 = sh('2026-12-02', 'BILLA', '08:00', '18:00', 15);
ok(near(rec(b1).net, 150) && near(rec(b2).net, 143), 'counter follows dates, not entry order');
// 2. one counter per type of contract: BILLA and TERNO on DBPŠ share it, Kaufland on an employment contract has its own
reset({ kaufland: 'sk_dopc' });
const c1 = sh('2026-11-03', 'BILLA', '08:00', '18:00', 15), c2 = sh('2026-11-04', 'TERNO', '08:00', '18:00', 15), c3 = sh('2026-11-05', 'Kaufland', '08:00', '13:00', 8.25);
ok(near(rec(c1).net, 150) && near(rec(c2).net, 143), 'BILLA + TERNO (same type): one counter, 7 % over 200 € on the second shift');
ok(near(rec(c3).soc, 3.88) && near(rec(c3).hea, 2.06), 'Kaufland (other type): its own counter, 9.4 % + 5 % (' + rec(c3).soc + ', ' + rec(c3).hea + ')');
balance('2026-11', 'types of contract');
// a workplace set explicitly to the same preset as the main one still shares the counter
reset({ terno: 'sk_dbps' });
const c4 = sh('2026-11-03', 'BILLA', '08:00', '18:00', 15), c4b = sh('2026-11-04', 'TERNO', '08:00', '18:00', 15);
ok(near(rec(c4b).net, 143), 'main option and the same preset chosen by hand are one type');
// 3. one contract number on two workplaces shares one counter
reset({}, { billa: '123', kaufland: '123' });
const d1 = sh('2026-11-03', 'BILLA', '08:00', '18:00', 15), d2 = sh('2026-11-04', 'Kaufland', '08:00', '18:00', 15);
ok(near(rec(d1).net, 150) && near(rec(d2).net, 143), 'shared contract number: one counter');
balance('2026-11', 'shared contract');
// 4. a shift moved to another contract uses that contract's counter and rules
reset({}, {}, { '0063549': 'sk_dopc' });
const e1 = sh('2026-12-05', 'BILLA', '08:00', '18:00', 15), e2 = sh('2026-12-06', 'BILLA', '08:00', '18:00', 15, { ctr: 'c:0063549' });
ok(near(rec(e1).net, 150), 'own contract untouched by the moved shift');
ok(near(rec(e2).soc, 14.1) && near(rec(e2).hea, 7.5), 'moved shift: 9.4 % + 5 % of the employment contract (' + rec(e2).soc + ', ' + rec(e2).hea + ')');
balance('2026-12', 'moved shift');
// 5. income tax: DBPŠ month of 700 €, the shift that passes NČZD carries the tax
reset();
const f = []; for (let d = 1; d <= 7; d++) f.push(sh('2026-10-0' + d, 'BILLA', '08:00', '18:00', 10));
const c5 = balance('2026-10', 'tax month');
ok(near(c5.tax, Math.round((700 - 35 - 497.23) * 0.19 * 100) / 100), 'month tax 19 % over NČZD (' + c5.tax + ')');
ok(near(rec(f[4]).tax, 0) && rec(f[5]).tax > 0 && T.dedLabel(rec(f[5]).P, rec(f[5])).includes('19'), 'tax starts on the shift that passes NČZD, label 7 % + 19 %');
// 6. employment contract: 9.4 % and 5 % from the first euro
reset({ kaufland: 'sk_dopc' });
for (let d = 21; d <= 23; d++) sh('2026-12-' + d, 'Kaufland', '08:00', '13:00', 8.25);
const c6 = balance('2026-12', 'employment contract');
ok(near(c6.soc, 11.63) && near(c6.hea, 6.19), 'pracovný pomer: 9.4 % and 5 % (' + c6.soc + ', ' + c6.hea + ')');
// 7. January 2027 uses 300 €
reset(); const g1 = sh('2027-01-02', 'BILLA', '08:00', '18:00', 28);
ok(near(rec(g1).net, 280), '2027: 280 € stays under the new 300 €');
// 8. yearly refund
reset(); for (let d = 1; d <= 9; d++) sh('2026-07-0' + d, 'BILLA', '08:00', '18:00', 10);
T.clear(); const Y = T.yearTax(2026);
ok(Y.back > 0 && near(Y.back, Y.withheld), 'tax withheld in one big month comes back for the year (' + Y.back + ')');
return out;
})()
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        pg = await b.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.clock.install(time="2026-12-20T10:00:00")
        await pg.add_init_script("localStorage.setItem('brigady-v1', JSON.stringify({shifts:{},set:{lang:'ru'}}))")
        await pg.goto(WEB); await pg.wait_for_timeout(500)
        res = await pg.evaluate(JS)
        bad = 0
        for good, m in res:
            print(("PASS " if good else "FAIL ") + m); bad += 0 if good else 1
        if errs: print("ERRORS", errs); bad += 1
        print("ALL PASS" if not bad else f"{bad} FAILED")
        await b.close()
asyncio.run(main())
