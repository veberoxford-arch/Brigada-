"""Calculation tests: thresholds, several employers, one contract on two workplaces, weekly payouts,
paid amounts, a week across two months, tax and the yearly refund. Every case also checks that
shift nets, payouts and the month total add up to the same amount."""
import json, asyncio, os
from playwright.async_api import async_playwright
WEB = "file://" + os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "web", "index.html"))
JS = r"""
(() => {
const T = window.__calcTest, S = T.S, out = [];
const ok = (c, m) => out.push([!!c, m]);
const near = (a, b) => Math.abs(a - b) < 0.006;
let n = 0;
const sh = (d, place, from, to, rate, paid) => { const id = 't' + (++n); S.shifts[id] = { id, date: d, place, from, to, brk: 0, rate, paid: !!paid, paidOn: paid ? d : '', ts: n }; return id; };
const reset = (placeTax, contracts, pay) => { S.shifts = {}; S.payroll = {}; n = 0; S.set.tax = { ...JSON.parse(JSON.stringify(window.__TAXP.sk_dbps)), pid: 'sk_dbps' }; S.set.placeTax = placeTax || {}; S.set.placeContract = contracts || {}; S.set.pay = pay || {}; T.clear(); };
const weekly = { freq: 'week', dow: 3, lag: 1 };
function balance(ym, label) {
  T.clear(); const c = T.calc(ym), e = T.eng(ym), recs = e.emps.flatMap(x => x.recs), M = T.sumRecs(recs);
  ok(near(M.net, c.net) && near(M.g, c.g), label + ': shift nets add up to the month (' + M.net + ' = ' + c.net + ')');
  const ps = T.payoutsOf(recs), sum = ps.reduce((a, p) => a + p.t.net, 0);
  ok(near(sum, c.net), label + ': payouts add up to the month (' + sum.toFixed(2) + ')');
  return { c, ps, M };
}
// 1. DBPŠ, weekly pay: first week under 200 €, second week crosses it
reset({}, {}, { 'p:billa': weekly });
sh('2026-12-05', 'BILLA', '08:00', '18:30', 9.142); sh('2026-12-06', 'BILLA', '08:00', '18:30', 9.142);   // 191.98
sh('2026-12-12', 'BILLA', '08:00', '14:00', 9.142);                                                      // 54.85
let r = balance('2026-12', 'DBPŠ weekly');
ok(r.ps.length === 2, 'two weekly payouts');
ok(near(r.ps[0].t.net, r.ps[0].t.g) && T.dedLabel(r.ps[0].P, r.ps[0].t) === window.I18N.ru.ded_none, 'first week: 100 % gross, label “no deductions”');
ok(r.ps[0].pay === '2026-12-09', 'first week paid on Wednesday of the next week (' + r.ps[0].pay + ')');
ok(near(r.ps[1].t.soc, (191.98 + 54.85 - 200) * 0.07), 'second week carries 7 % of the part over 200 € (' + r.ps[1].t.soc + ')');
ok(T.dedLabel(r.ps[1].P, r.ps[1].t).includes('7'), 'second week label shows 7 %');
// 2. two employers each under 200 € pay no contributions
reset({}, {});
sh('2026-11-03', 'BILLA', '08:00', '18:00', 15); sh('2026-11-04', 'TERNO', '08:00', '18:00', 15);
r = balance('2026-11', 'two employers');
ok(near(r.c.soc, 0), 'each employer keeps its own 200 €');
// 3. one contract on two workplaces shares the base
reset({}, { billa: '123', kaufland: '123' });
sh('2026-11-03', 'BILLA', '08:00', '18:00', 15); sh('2026-11-04', 'Kaufland', '08:00', '18:00', 15);
r = balance('2026-11', 'one contract');
ok(near(r.c.soc, 7), 'shared contract: 7 % of 100 € (' + r.c.soc + ')');
// 4. paid shifts are not counted twice
reset({}, {}, { 'p:billa': weekly });
sh('2026-12-01', 'BILLA', '08:00', '18:00', 15, true); sh('2026-12-08', 'BILLA', '08:00', '18:00', 15);
r = balance('2026-12', 'paid and pending');
ok(near(r.M.paidNet, 150) && near(r.M.net - r.M.paidNet, 150 - 7), 'paid 150 €, still to come 143 €');
// 5. income tax: DBPŠ month of 700 €
reset({}, {}, { 'p:billa': weekly });
for (let d = 1; d <= 7; d++) sh('2026-10-0' + d, 'BILLA', '08:00', '18:00', 10);
r = balance('2026-10', 'tax month');
ok(near(r.c.tax, Math.round((700 - 35 - 497.23) * 0.19 * 100) / 100), 'tax 19 % over NČZD (' + r.c.tax + ')');
ok(r.ps.some(p => T.dedLabel(p.P, p.t).includes('19')), 'a payout shows 7 % + 19 %');
// 6. employment contract: 9.4 % + 5 % from the first euro
reset({ kaufland: 'sk_dopc' }, {}, { 'p:kaufland': weekly });
sh('2026-12-21', 'Kaufland', '08:00', '13:00', 8.25); sh('2026-12-22', 'Kaufland', '08:00', '13:00', 8.25); sh('2026-12-23', 'Kaufland', '08:00', '13:00', 8.25);
r = balance('2026-12', 'employment contract');
ok(near(r.c.soc, 11.63) && near(r.c.hea, 6.19), 'pracovný pomer: 9.4 % and 5 % (' + r.c.soc + ', ' + r.c.hea + ')');
// 7. a week across two months: each month by its own rules, the payout is the sum
reset({}, {}, { 'p:billa': weekly });
sh('2026-12-30', 'BILLA', '08:00', '18:00', 25); sh('2027-01-02', 'BILLA', '08:00', '18:00', 25);
const d1 = balance('2026-12', 'week across months, Dec'), d2 = balance('2027-01', 'week across months, Jan');
ok(near(d1.c.soc, 3.5) && near(d2.c.soc, 0), 'Dec over 200 € pays, Jan stays under the new 300 €');
const all = T.payoutsOf(T.recsBetween('2026-12-28', '2027-01-03'));
ok(all.length === 1 && near(all[0].t.net, d1.c.net + d2.c.net), 'one payout for the week, equal to both parts');
// 8. changing the pay schedule regroups, the month stays the same
reset({}, {}, { 'p:billa': { freq: 'month', dom: 15 } });
sh('2026-12-05', 'BILLA', '08:00', '18:00', 15); sh('2026-12-12', 'BILLA', '08:00', '18:00', 15);
r = balance('2026-12', 'monthly pay');
ok(r.ps.length === 1 && r.ps[0].pay === '2027-01-15', 'monthly: one payout on 15 January');
// 9. yearly refund
reset({}, {});
for (let d = 1; d <= 9; d++) sh('2026-07-0' + d, 'BILLA', '08:00', '18:00', 10);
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
