/** Allowances, losses and late loans of a report that takes in the group's companies, beside the loans it counts (06 §4): from the same companies, once each. */
import { describe, expect, it } from 'vitest';
import { ask, bench, sub, takes } from '../bin/community';
import { companyBench, need } from '../bin/company-lines';
import { engine as leasing, lease, openLease, play as runLeases, route } from '../bin/equipment';
import { companyCredit } from '../src/businesses/held-apart';
import { leafOf, periodRecord, type createEngine, type GameState } from '../src/index';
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

  it('are told of where no schedule counts them', () => {
    const s = lessor(8);
    need(s.entityBooks).leases = [];
    expect(() => companyCredit(leasing.catalog, s, s.meta.monthIndex - 1)).toThrow('in no credit schedule');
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

it.each(GROUPS)('ties every company’s loans to its ledger: %s', (_, ids, unfunded) => {
  const b = companyBench(), s = together(b, ids, unfunded), { catalog } = b.engine;
  b.play(s, 6);
  for (const scope of ['company', 'consolidated'] as const) {
    const { schedules, measures, balance } = b.engine.statements(s, { scope }), { credit, community } = need(schedules), month = s.meta.monthIndex - 1;
    const reserve = [s.bank.ledger, ...need(s.entityBooks).children.map((x) => x.ledger)].reduce((n, l) => n - Number(periodRecord(l, month).closing[leafOf(catalog.chart, catalog.roles.allowance)]), 0);
    expect(credit.reduce((n, p) => n + p.allowance, 0) + (community?.allowance ?? 0)).toBe(reserve);
    expect(credit.reduce((n, p) => n + p.net, 0) + (community ? community.chargedOff - community.recovered : 0)).toBe(measures.netChargeOffs);
    expect(balance.totalAssets).toBeGreaterThan(0);
  }
}, 60_000);
