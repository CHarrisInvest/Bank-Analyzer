/** Allowances, losses and late loans of a report that takes in the group's companies, beside the loans it counts (06 §4): from the same companies, once each. */
import { describe, expect, it } from 'vitest';
import { credit, debit, post } from '../src/accounting/ledger';
import { grossLoans } from '../src/bank/measures';
import { cents } from '../src/core/money';
import { ask, bench, company, sub, takes } from '../bin/community';
import { companyBench, lineOf, need } from '../bin/company-lines';
import { openDealer } from '../bin/dealer';
import { COMPANIES } from '../bin/every-line';
import * as dealing from '../bin/treasury';
import { engine as leasing, lease, openLease, play as runLeases, route } from '../bin/equipment';
import { companyCreditFailures } from '../src/businesses/held-apart';
import { consensusPath, createEngine, leafOf, periodRecord, type GameState } from '../src/index';
import { group as together, GROUPS } from './every-line-groups';

type Engine = ReturnType<typeof createEngine>;
const row = (e: Engine, s: GameState, request: Parameters<Engine['statements']>[1], id = 'equipment_lease') => need(e.statements(s, request).schedules?.credit.find((p) => p.id === id));
const at = (e: Engine, s: GameState, month: number, code: string) => need(s.entityBooks?.children[0]).ledger.periods.find((p) => p.period === month)?.closing[leafOf(e.catalog.chart, code)] ?? 0;
const lessor = (months: number) => { const s = openLease({ line: 'leasing', lease, route }); runLeases(s, months); return s; };
const LATE = { days30: 0, days60: 1, nonaccrual: 2 } as const;

describe('the loans of a leasing company', () => {
  it('includes subsidiaries in the company credit schedule and charge-offs', () => {
    const s = lessor(8);
    const h = s.entityBooks?.leases?.[0]?.history.at(-1);
    if (!h) throw Error('Missing lease');
    const group = leasing.statements(s), bank = leasing.statements(s, { scope: 'bank' });
    const row = group.schedules?.credit.find((p) => p.id === 'equipment_lease');
    const charges = group.measures.netChargeOffs - bank.measures.netChargeOffs;
    expect([row?.allowance, row?.provision, row?.chargedOff, charges])
      .toEqual([h.acl, h.provision, h.chargeOff, h.chargeOff - h.recovered]);
    // The review's own figures: $1,485.13 set aside, $209.75 provided and $53.60 written off in the month of index 20.
    expect([h.month, h.acl, h.provision, h.chargeOff]).toEqual([20, 148513, 20975, 5360]);
  });

  it('stand in every month as they stood, whenever it is asked about, and after a reload', () => {
    const s = openLease({ line: 'leasing', lease, route }), then: { month: number; late: number[] }[] = [];
    for (let i = 0; i < 14; i++) {
      runLeases(s);
      then.push({ month: s.meta.monthIndex - 1, late: [0, 1, 2].map((k) => need(s.entityBooks?.leases?.[0]).cohorts.reduce((n, x) => n + Number(x.late[k]), 0)) });
    }
    expect(then.filter((x) => x.late.every((n) => n > 0)).length).toBeGreaterThan(3);
    for (const game of [s, leasing.load(leasing.save(s))]) for (const { month, late } of then) {
      const said = row(leasing, game, { to: month }), h = need(game.entityBooks?.leases?.[0]?.history.find((x) => x.month === month));
      expect([said.days30, said.days60, said.nonaccrual], `month ${month}`).toEqual([late[LATE.days30], late[LATE.days60], late[LATE.nonaccrual]]);
      expect([said.allowance, said.provision, said.chargedOff, said.recovered]).toEqual([0 - at(leasing, game, month, '1490'), h.provision, h.chargeOff, h.recovered]);
      // What was set aside moved by what was provided, less what was lost.
      expect(said.allowance + at(leasing, game, month - 1, '1490')).toBe(said.provision - said.net);
      const { measures: x, balance } = leasing.statements(game, { to: month });
      const loans = need(leasing.statements(game, { to: month }).schedules).loansByAccount.reduce((n, y) => n + y.amount, 0), all = need(leasing.statements(game, { to: month }).schedules).credit;
      expect(x.allowanceToLoans).toBe(all.reduce((n, p) => n + p.allowance, 0) / loans);
      expect(x.noncurrentShare).toBe(all.reduce((n, p) => n + p.nonaccrual + p.days90, 0) / loans);
      expect(x.nonperformingShare).toBeGreaterThanOrEqual(need(x.noncurrentShare));
      expect(balance.totalAssets).toBe(balance.totalLiabilities + balance.totalEquity);
    }
  });

  it('add up over a year to date, and leave the bank’s own report as it was', () => {
    const s = lessor(11), to = s.meta.monthIndex - 1, year = leasing.statements(s, { span: 'ytd' });
    expect([year.months, to]).toEqual([to - year.from + 1, 23]);
    const months = need(s.entityBooks?.leases?.[0]).history.filter((h) => h.month >= year.from), sum = (f: (h: (typeof months)[number]) => number) => months.reduce((n, h) => n + f(h), 0);
    const said = need(year.schedules?.credit.find((p) => p.id === 'equipment_lease'));
    expect([said.provision, said.chargedOff, said.recovered]).toEqual([sum((h) => h.provision), sum((h) => h.chargeOff), sum((h) => h.recovered)]);
    expect(said.chargedOff).toBeGreaterThan(0);
    const total = need(year.schedules);
    expect(total.credit.reduce((n, p) => n + p.provision, 0)).toBe(year.income.totals.provision);
    expect(total.credit.reduce((n, p) => n + p.net, 0)).toBe(year.measures.netChargeOffs);
    // The bank itself holds no lease, and none of its company's.
    for (const span of ['month', 'ytd'] as const) {
      const own = leasing.statements(s, { scope: 'bank', span }), closes = s.closes.slice(own.from);
      expect(need(own.schedules).credit.map((p) => [p.id, p.allowance, p.nonaccrual, p.days30])).toEqual(need(closes.at(-1)).bank.credit.map((p) => [p.id, p.allowance, p.nonaccrual, p.days30]));
      expect(own.measures.netChargeOffs).toBe(closes.flatMap((c) => c.bank.credit).reduce((n, p) => n + p.chargedOff - p.recovered, 0));
      expect(row(leasing, s, { scope: 'bank', span })).toMatchObject({ allowance: 0, provision: 0, chargedOff: 0, recovered: 0, days30: 0, days60: 0, nonaccrual: 0 });
    }
  });

  it('are told, and stop no report, where no schedule counts them; the engine’s checks do stop', () => {
    const s = lessor(8), month = s.meta.monthIndex - 1, held = leasing.statements(s);
    const x = structuredClone(s), desk = need(x.entityBooks?.leases?.[0]);
    need(desk.history.at(-1)).stock -= 700;
    need(desk.history.at(-1)).acl -= 30;
    const told = leasing.statements(x);
    expect(need(told.schedules)).toMatchObject({ uncounted: { loans: 700, allowance: 30 } });
    expect(told.balance).toEqual(held.balance);
    expect('uncounted' in need(held.schedules) || 'uncounted' in need(leasing.statements(x, { scope: 'bank' }).schedules)).toBe(false);
    expect([companyCreditFailures(leasing.catalog, s, month), companyCreditFailures(leasing.catalog, x, month).length]).toEqual([[], 1]);
    // With the checks on, a month closed so stops the game; as the web build plays, it goes on.
    const lost = (engine: Engine) => {
      const y = engine.load(engine.save(s)), { chart, roles } = engine.catalog;
      post(chart, need(y.entityBooks?.children[0]).ledger, { period: month + 1, phase: 'opex', source: 'test.loan', lines: [debit('1420', cents(500)), credit(roles.cash, cents(500))] });
      return () => { engine.advanceMonth(y); return y; };
    };
    expect(lost(leasing)).toThrow('in no credit schedule');
    const web = createEngine(leasing.catalog.config, { checkInvariants: false }), y = lost(web)();
    expect(need(web.statements(y).schedules)).toMatchObject({ uncounted: { loans: 500, allowance: 0 } });
  });

  it('count once where the bank leases on its own books', () => {
    const s = openLease();
    runLeases(s, 8);
    const h = need(s.entityBooks?.leases?.[0]?.history.at(-1));
    for (const scope of ['company', 'bank'] as const) expect(row(leasing, s, { scope })).toMatchObject({ allowance: h.acl, provision: h.provision, chargedOff: h.chargeOff, recovered: h.recovered });
  });
});

it('of a community development corporation stand beside the products as before, once', () => {
  const b = bench(), s = b.working(sub, 200000000);
  b.sign(s, b.order(s, takes(...ask(s, [{ amount: 50000000 }]))));
  b.play(s, 3);
  const h = need(s.entityBooks?.communities?.[0]?.history.at(-1)), company = need(b.engine.statements(s).schedules), own = need(b.engine.statements(s, { scope: 'bank' }).schedules);
  expect(h.reserve).toBeGreaterThan(0);
  expect(company).toMatchObject({ community: { allowance: h.reserve, provision: h.provision } });
  expect(own.community?.allowance ?? 0).toBe(0);
  expect(company.credit).toEqual(own.credit);
});

/** Loans of the group's companies, by the ledger of each at the close of `month`. */
const lent = (e: Engine, s: GameState, month = s.meta.monthIndex - 1) => need(s.entityBooks).children.map((x) => (x.since > month ? 0 : grossLoans(e.catalog, periodRecord(x.ledger, month).closing)));
/** The allowance and the losses of a report beside the ledgers of the bank and its companies. */
function ties(e: Engine, s: GameState) {
  const { catalog } = e, month = s.meta.monthIndex - 1;
  for (const scope of ['company', ...(s.organization.parent ? ['consolidated'] as const : [])] as const) {
    const { schedules, measures, balance, income } = e.statements(s, { scope }), { credit, community, loansByAccount } = need(schedules);
    const reserve = [s.bank.ledger, ...need(s.entityBooks).children.map((x) => x.ledger)].reduce((n, l) => n - Number(periodRecord(l, month).closing[leafOf(catalog.chart, catalog.roles.allowance)]), 0);
    expect('uncounted' in need(schedules)).toBe(false);
    expect(credit.reduce((n, p) => n + p.allowance, 0) + (community?.allowance ?? 0)).toBe(reserve);
    expect(credit.reduce((n, p) => n + p.net, 0) + (community ? community.chargedOff - community.recovered : 0)).toBe(measures.netChargeOffs);
    expect(credit.reduce((n, p) => n + p.provision, 0) + (community?.provision ?? 0)).toBe(income.totals.provision);
    expect(loansByAccount.reduce((n, y) => n + y.amount, 0)).toBe(grossLoans(catalog, periodRecord(s.bank.ledger, month).closing) + lent(e, s).reduce((n, y) => n + y, 0));
    expect(balance.totalAssets).toBeGreaterThan(0);
  }
}

/** Every company of the catalog that lends, at work and with money lent. One that lends and is not here fails the test after these. */
const LENDERS: Record<string, () => { readonly e: Engine; readonly s: GameState }> = {
  leasing: () => ({ e: leasing, s: lessor(8) }),
  leasingCompany: () => {
    // The stand-in market of the leasing example, which has borrowers for leases.
    const b = companyBench(leasing.catalog.config), s = b.opening(), [id = 0] = b.authorize(s, lineOf('leasingCompany'));
    b.form(s, id);
    b.open(s, id);
    b.sign(s, { lease: { month: s.meta.monthIndex, id, policy: { review: true, utilization: 1, modify: true } }, modes: { loanPricing: 'manual' } });
    b.play(s, 10);
    return { e: b.engine, s };
  },
  brokerDealer: () => { const s = openDealer(); dealing.play(s, 14); return { e: dealing.engine, s }; },
  cdc: () => funds(sub, 200000000),
  cdcCompany: () => funds(company, 250000000),
};
function funds(terms: typeof sub, capital: number) {
  const b = bench(), s = b.working(terms, capital);
  b.sign(s, b.order(s, takes(...ask(s, [{ amount: 50000000 }]))));
  b.play(s, 3);
  return { e: b.engine, s };
}
describe('every company that lends', () => {
  it.each(Object.keys(LENDERS))('with money lent: %s', (line) => {
    const { e, s } = need(LENDERS[line])();
    expect(s.businesses.cases.map((x) => x.terms.line)).toContain(line);
    expect(Math.max(...lent(e, s))).toBeGreaterThan(0);
    ties(e, s);
    const again = e.load(e.save(s));
    expect(e.statements(again)).toEqual(e.statements(s));
    e.advanceMonth(again);
    ties(e, again);
  }, 60_000);

  it('of a dealer: written off with no allowance, and what comes back, in the month of each and over the year', () => {
    const { e, s } = need(LENDERS['brokerDealer'])(), id = need(e.catalog.loans.find((p) => p.ledger.balance === '1472')).id;
    const { layout } = e.catalog.macro, path = consensusPath(need(s.macro).outlook), values = path.values.slice();
    values[(s.meta.monthIndex - path.start) * layout.count + layout.at.equityReturn] = -1;
    e.playAlong(s, { ...path, values }, 1);
    const desk = () => need(need(s.entityBooks?.services).desks[0]?.history.at(-1)), hit = need(desk().dealer), month = s.meta.monthIndex;
    expect(hit.charged).toBeGreaterThan(0);
    const nothing = { allowance: 0, days30: 0, days60: 0, days90: 0, nonaccrual: 0 };
    expect(row(e, s, {}, id)).toMatchObject({ ...nothing, chargedOff: hit.charged, recovered: 0, provision: hit.charged });
    ties(e, s);
    dealing.sign(s, { service: { month, lines: [{ id: 1, policy: desk().policy, receipt: { paid: 100, chargedMonth: month - 1, cleared: true, verified: true } }] } });
    e.advanceMonth(s);
    expect(row(e, s, {}, id)).toMatchObject({ ...nothing, chargedOff: 0, recovered: 100, provision: -100 });
    ties(e, s);
    expect(row(e, s, { span: 'trailing' }, id)).toMatchObject({ chargedOff: hit.charged, recovered: 100, net: hit.charged - 100 });
    // As the month before stood, when it is asked about now; and none of it is the bank's.
    expect(row(e, s, { to: month - 1 }, id)).toMatchObject({ chargedOff: hit.charged, recovered: 0 });
    expect(row(e, s, { scope: 'bank', span: 'trailing' }, id)).toMatchObject({ chargedOff: 0, recovered: 0, provision: 0 });
  }, 60_000);

  const seen = new Set<string>();
  // Two companies share a board’s limit with others of the first groups.
  it.each([...GROUPS, ['the merchants’ and agents’ companies left', ['merchantCompany', 'limitedAgency'], 'cdc'] as const])('ties every company’s loans to its ledger, a year and a half on: %s', (_, ids, unfunded) => {
    const b = companyBench(), s = together(b, ids, unfunded);
    for (let k = 0; k < 18; k++) {
      b.play(s);
      need(s.entityBooks).children.forEach((x, i) => { const { line } = b.caseOf(s, x.scope).terms; seen.add(line); if (lent(b.engine, s)[i]) expect(Object.keys(LENDERS)).toContain(line); });
    }
    ties(b.engine, s);
  }, 60_000);
  it('and no company of the catalog was left out', () => {
    expect(COMPANIES.filter((line) => !seen.has(line) && !(line in LENDERS))).toEqual([]);
  });
});
