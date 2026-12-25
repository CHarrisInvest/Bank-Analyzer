/** Leases, loans behind a securitization kept on the books, and loans to another bank, in every total of the bank's loans, of those behind and of the
 * allowance: beside the ledger and the desks' own registers (12 §4, 19 §3). `community-totals.test.ts` does the same with the other desks. */
import { bankConfig, type BusinessTerms } from '@denovo/config';
import { expect, it } from 'vitest';
import { terms as respondents } from '../bin/correspondent';
import { engine, lease, play, route, sign } from '../bin/equipment';
import { arranger, reserves, ticket } from '../bin/securitization';
import { setup } from '../bin/servicing';
import { exposure } from '../src/businesses/powers';
import { playerAssessmentFigures, playerPricing } from '../src/game/assessments';
import { lateShares } from '../src/game/policy';
import { playerExamFigures } from '../src/game/supervision';
import { homeView } from '../src/game/views';
import { createCalendar } from '../src/core/time';
import { leafOf, type GameState } from '../src/index';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';

const need = <T>(x: T | null | undefined): T => { if (x === null || x === undefined) throw Error('Missing fixture'); return x; };
const c = engine.catalog, calendar = createCalendar(bankConfig.game.startDate);

/** One bank that leases equipment, lends to other banks, and borrows against car loans through a trust that stays on its books. */
function group() {
  const s = engine.newGame({ ...setup, surplus: need(setup.surplus) * 4 as typeof setup.surplus });
  sign(s, { ...reserves, modes: { ...reserves.modes, loanPricing: 'manual' } });
  play(s);
  s.supervision.nextExam = 200; s.supervision.reportDue = -1;
  for (const terms of [{ line: 'equipment', lease, route }, respondents, { line: 'securitization', arranger, route: { mode: 'build', producers: 1, rampMonths: 2, platformCents: 1000000 } }] as BusinessTerms[]) {
    sign(s, { business: { id: s.businesses.next, month: s.meta.monthIndex, action: 'launch', terms } });
    play(s);
  }
  const books = () => s.entityBooks, open = (id: number) => [...(books()?.leases ?? []), ...(books()?.trusts ?? []), ...(books()?.services?.desks ?? [])].some((d) => d.id === id);
  for (let k = 0; k < 20 && !s.businesses.cases.every((b) => open(b.id)); k++) {
    for (const b of s.businesses.cases) if (b.status === 'expired') sign(s, { business: { id: b.id, month: s.meta.monthIndex, action: 'renew' } });
    const now = s.businesses.cases.filter((b) => b.status === 'effective' && !open(b.id) && need(b.effective) < s.meta.monthIndex);
    if (now.length) sign(s, { entityOrders: now.map((b) => ({ id: b.id, month: s.meta.monthIndex, action: 'commit' as const, amount: exposure(b.terms.route) })) });
    play(s);
  }
  sign(s, { lease: { month: s.meta.monthIndex, id: 1, policy: { review: true, utilization: 1, modify: true } } });
  play(s, 7);
  return s;
}

it('are the ledger’s and the registers’, month by month', () => {
  const s = group(), seen = { leases: 0, leasesLate: 0, leasesBad: 0, trust: 0, trustLate: 0, trustLost: 0, bank: 0, bankBad: 0, released: 0 };
  const at = (code: string) => need(s.bank.ledger.balances[leafOf(c.chart, code)]);
  let allowance = -at('1490');
  for (let i = 0; i < 18; i++) {
    const month = s.meta.monthIndex;
    // A trust the bank controls is no sale: the car loans, and then some leases, stay on its books and back its debt.
    if (i === 0 || i === 3) sign(s, { securitization: { id: 3, month, issue: { ...ticket(s, i ? 'equipment_lease' : 'auto_direct'), ...(i ? { picks: ticket(s, 'equipment_lease').picks.slice(0, 1) } : {}), control: true, fundInstead: true } } });
    // A bank it lends to misses its payments for four months, and then pays.
    const desk = need(s.entityBooks?.services?.desks[0]);
    if (i === 2 || i === 7) sign(s, { service: { month, lines: [{ id: 2, policy: desk.policy, interbank: { recall: false, notices: [{ id: 1, status: i === 2 ? 'missed' : 'current' }] } }] } });
    play(s);
    const label = `month ${month}`, { bank } = s, g = bank.loans.grid;
    const accounts = [...new Set(c.loans.map((p) => p.ledger.balance))], all = accounts.reduce((n, code) => n + at(code), 0);
    const stage = (k: number) => { let n = 0; for (let cell = 0; cell < g.cells; cell++) n += need(g.late?.[cell * LATE_SLOTS + k]); return n; };
    const leased = (k: number) => need(s.entityBooks?.leases?.[0]).cohorts.reduce((n, x) => n + need(x.late[k]), 0);
    const trusts = need(s.entityBooks?.trusts?.[0]), pools = trusts.deals.map((d) => d.pool), lent = need(need(desk0(s)).interbank).banks;
    expect(pools.every((p) => !p.sale)).toBe(true);
    const secured = pools.reduce((n, p) => n + p.stock + p.due - p.fees + p.costs, 0), poolLate = pools.reduce((n, p) => n + p.late, 0);
    const banks = (f: (x: (typeof lent)[number]) => boolean) => lent.reduce((n, x) => n + (f(x) ? x.drawn : 0), 0);
    const bad = stage(LATE.days90) + stage(LATE.liquidation) + leased(2) + banks((x) => x.nonaccrual);
    const days30 = stage(LATE.missed) + stage(LATE.troubled) + leased(0) + poolLate + banks((x) => !x.nonaccrual && x.late === 1);
    const days60 = stage(LATE.days60) + leased(1) + banks((x) => !x.nonaccrual && x.late === 2);
    const is = (name: string, dollars: number, cents: number) => expect(Math.abs(100 * dollars - cents), `${name}, ${label}: ${100 * dollars} for ${cents}`).toBeLessThan(2);

    const home = homeView(c, calendar, s), credit = engine.creditQuality(s), works = engine.workouts(s).totals, one = engine.materialLoans(s);
    is('home', need(home.history.at(-1)).loans, all);
    is('credit quality', credit.loans, all);
    is('concentrations', credit.byKind.reduce((n, x) => n + x.balance, 0), all);
    is('credit quality, its products', credit.products.reduce((n, x) => n + x.balance, 0), all);
    is('workouts', works.loans, all);
    if (one.total) expect(one.shareOfLoans, label).toBeCloseTo((100 * one.total) / all, 9);
    is('30 days', credit.days30, days30);
    is('60 days', credit.days60, days60);
    is('90 days', credit.days90 + credit.nonaccrual, bad);
    is('workouts, nonperforming', works.nonperformingLoans, bad);
    is('statement, noncurrent', (need(need(engine.statements(s, { scope: 'bank', span: 'month' }).measures).noncurrentShare) * all) / 100, bad);
    expect(lateShares(c, s).all, label).toBeCloseTo((days30 + days60 + bad) / all, 9);

    // The allowance rolls from the last month's in the ledger to this one's, by what was provided, lost and recovered.
    const { begin, provision, chargedOff, recovered, end } = credit.allowance;
    is('allowance, begun', begin, allowance);
    allowance = -at('1490');
    is('allowance, now', end, allowance);
    is('allowance, its products', credit.products.reduce((n, x) => n + x.allowance, 0), allowance);
    is('allowance, rolled', begin + provision - chargedOff + recovered, allowance);
    is('home, charge-offs', home.credit.netChargeOffs, 100 * (chargedOff - recovered));
    is('home, recovered', home.credit.recovered, 100 * recovered);
    const row = need(s.closes.at(-1)).bank.credit;
    is('statement, charge-offs', row.reduce((n, x) => n + x.chargedOff - x.recovered, 0) / 100, 100 * (chargedOff - recovered));

    const taken = Math.max(0, at(c.roles.otherRealEstateOwned)), capital = need(bank.capital);
    const exam = need(playerExamFigures(c, s, s.meta.monthIndex)), insured = playerAssessmentFigures(c, s, playerPricing(c, s, s.meta.monthIndex));
    is('examiners', (Number(exam.classified) * (capital.tier1 + allowance)) / 100, bad + taken);
    const assets = bank.ledger.balances.reduce((n, y, k) => n + (c.chart.leaves[k]?.class === 'asset' ? y : 0), 0);
    is('insurance', (insured.nonperforming * (assets + allowance)) / 100, bad + taken);
    // What the loans of each kind are expected to lose through the cycle, and the insurer's rate for each kind, read the same loans.
    const held = new Map(credit.products.map((x) => [x.id, x.balance * 100]));
    expect(insured.loanMix, label).toBeCloseTo(c.loans.reduce((n, p, k) => n + (held.get(p.id) ?? 0) * need(c.loanMixRate[k]), 0) / assets, 9);
    const year = s.summaries.slice(-12), expected = c.loans.reduce((n, p) => n + (held.get(p.id) ?? 0) * p.credit.ttcNco, 0);
    expect(exam.chargeOffs, label).toBeCloseTo(((year.reduce((n, x) => n + x.netChargeOffs, 0) / year.length) * 12) / expected, 6);

    seen.leases += need(bank.loans.equipment).investment ? 1 : 0; seen.leasesLate += leased(0) + leased(1) ? 1 : 0; seen.leasesBad += leased(2) ? 1 : 0;
    seen.trust += secured ? 1 : 0; seen.trustLate += poolLate ? 1 : 0; seen.trustLost += need(trusts.history.at(-1)).receipts.some((r) => r.flow.f.defaults) ? 1 : 0;
    seen.bank += banks(() => true) ? 1 : 0; seen.bankBad += banks((x) => x.nonaccrual) ? 1 : 0; seen.released += pools.length > 1 ? 1 : 0;
    engine.load(engine.save(s));
  }
  expect(Object.entries(seen).filter(([, n]) => !n)).toEqual([]);
});
it('are what the alert on late loans is told by, as the last month left them', () => {
  const s = group();
  sign(s, { securitization: { id: 3, month: s.meta.monthIndex, issue: { ...ticket(s, 'auto_direct'), control: true, fundInstead: true } } });
  play(s, 6);
  // One figure put up before the month is played, and told by the share of late loans that the month then finds.
  const told = (change: (x: GameState) => void) => { const x = engine.load(engine.save(s)); change(x); engine.advanceMonth(x); return x.governance.late; };
  const more = 1_000_000, as = told(() => undefined), leases = (x: GameState) => need(x.bank.loans.equipment);
  const late = told((x) => { leases(x).late += more; }), owed = more / (late - as);
  // What a million cents more of late leases adds says how many loans there are; as many more leases, or pooled loans, thin the share by as much.
  const grid = s.bank.loans.grid, all = grid.balance.reduce((n, y) => n + y, 0) + leases(s).investment + need(s.bank.trustPositions).reduce((n, x) => n + x.loan, 0) + need(need(desk0(s)).interbank).drawn;
  expect(Math.abs(owed / all - 1)).toBeLessThan(0.05);
  expect(told((x) => { leases(x).investment += 50 * more; }) / as).toBeCloseTo(owed / (owed + 50 * more), 6);
  expect(told((x) => { need(x.bank.trustPositions?.[0]).loan += 50 * more; }) / as).toBeCloseTo(owed / (owed + 50 * more), 6);
});
const desk0 = (s: GameState) => s.entityBooks?.services?.desks[0]?.history.at(-1);
