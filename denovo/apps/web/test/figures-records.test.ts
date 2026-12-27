import { bankConfig } from '@denovo/config';
import { createEngine, credit, debit, money, post, type DecisionPatch, type GameState } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { setup } from '../../../packages/sim/bin/servicing';
import * as tables from '../src/screens/corporate/record-tables';
import type { ReportTable } from '../src/screens/corporate/report-words';
import { marketAssets } from './business-games';
import { booked, go } from './figure-table';

/**
 * Corporate's record tables: what orders of shares brought, what dividends were paid of and by whom, and how debt was priced, each
 * under its own heading beside the ledger, the orders signed or a sum written here (Stage 35, F1b; the recheck's list of what no test held).
 */
const engine = createEngine(bankConfig, { checkInvariants: true }), { chart, roles } = engine.catalog, dollars = money.fromDollars;
let s: GameState;
const sign = (patch: DecisionPatch) => expect(engine.submitDecisions(s, patch).issues).toEqual([]);
const table = (all: readonly ReportTable[], title: string) => need(all.find((one) => one.title === title)), sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);
const SPECIAL = 10_000_123, QUARTERLY = 1;
beforeAll(() => {
  s = engine.newGame(setup);
  sign({ modes: { securities: 'manual', funding: 'manual' }, minimumCashShareOfDeposits: 0.15 });
  // Earnings to pay dividends out of, as the engine's own tests of dividends have them.
  post(chart, s.bank.ledger, { period: 0, phase: 'accrual', source: 'fixture.revenue', lines: [debit(roles.cash, dollars(10e6)), credit(roles.serviceCharges, dollars(10e6))] });
  go(engine, s, 3);
  sign({ dividend: { action: 'special', entity: 1, authorized: true, amount: SPECIAL, declare: s.meta.monthIndex, lag: 0, seekExcess: false } });
  go(engine, s);
  sign({ dividend: { action: 'policy', entity: 1, authorized: true, lag: 0, seekExcess: false, mode: 'policy', policy: { kind: 'fixed', cents: QUARTERLY }, limit: dollars(100_000) } });
  sign({ common: { action: 'placement', authorized: true, issuer: 1, shares: 500_000, price: need(engine.common(s).prices.find((one) => one.action === 'placement')?.quote).price, minimum: 1, settle: s.meta.monthIndex + 2 } });
  go(engine, s, 14);
}, 60_000);

describe('dividends', () => {
  it('are told by year as the orders paid in it, those of every quarter apart from the special one, beside the year’s own earnings', () => {
    const { rows } = table(tables.holderTables(engine.distributions(s).company), 'What shareholders were paid by year');
    const yearOf = (month: number) => 2026 + Math.floor((month + 6) / 12), years = [2026, 2027];
    let special = 0, ordinary = 0;
    for (const year of years) {
      const mine = s.distributions.orders.filter((one) => one.declared !== null && yearOf(one.declared) === year), of = (action: string) => sum(mine.filter((one) => one.mandate.command.action === action).map((one) => one.amount));
      const earned = sum(s.bank.ledger.periods.flatMap((period) => (period.period >= 0 && yearOf(period.period) === year ? [period.netIncome] : [])));
      const row = need(rows.find((one) => String(one.Year).startsWith(String(year))));
      expect(row).toMatchObject({ Earnings: earned, Ordinary: of('policy'), Special: of('special'), Kept: earned - of('policy') - of('special') });
      expect(row.Paid).toBe(of('policy') + of('special'));
      special += of('special');
      ordinary += of('policy');
    }
    expect([special, ordinary > 0, special === ordinary]).toEqual([SPECIAL, true, false]);
  });
  it('changed from nothing to what is paid a quarter, before under before and since under since', () => {
    const { rows } = table(tables.changeTables(engine.distributions(s).bank.events), 'Changes of the quarterly dividend'), first = need(rows.at(-1));
    expect([Number(first['A share before']), first['A share since']]).toEqual([0, QUARTERLY]);
  });
  it('are limited by what was earned in the last four quarters less what was paid out in them, and what was paid out this quarter is told apart', () => {
    const at = (line: string) => Number(need(table(tables.limitTables(engine.distributions(s).limits), 'What limits it').rows.find((one) => one.Line === line)).Bank), seen = new Set<string>();
    for (let k = 0; k < 4; k++) {
      // The quarters that have closed: a quarter begins every third month from July 2026.
      const now = s.meta.monthIndex, through = now - (now % 3), within = (month: number) => month >= through - 12 && month < through;
      const earned = sum(s.bank.ledger.periods.filter((one) => one.period >= 0 && within(one.period)).map((one) => one.netIncome)), paid = (when: (month: number) => boolean) => sum(s.distributions.orders.filter((one) => one.declared !== null && when(one.declared)).map((one) => one.amount));
      expect([at('Earned in the last four quarters'), at('Paid out in them'), at('Paid out this quarter')]).toEqual([earned, paid(within), paid((month) => month >= through)]);
      expect(at('Left of them, a quarter at the least')).toBe(Math.max(0, earned - paid(within), earned / 4));
      if (paid(within) > 0) seen.add('before');
      if (paid((month) => month >= through) > 0) seen.add('now');
      go(engine, s);
    }
    expect([...seen].toSorted()).toEqual(['before', 'now']);
  });
});

it('an order of shares brought what was sold at its price, less its fees and its tax, and that is what its owners paid in', () => {
  const { rows } = table(tables.orderTables(engine.common(s)), 'Terms and proceeds of common orders'), row = need(rows.find((one) => Number(one.Gross) > 0)), order = need(s.common.orders.find((one) => one.id === row.Order));
  const q = need(order.final), paid = need(s.bank.ledger.periods.find((one) => one.period === order.terms.settle));
  expect(row).toMatchObject({ Price: order.terms.price, Shares: 500_000, Fees: q.fees, Tax: q.tax, Net: q.net });
  expect(row.Gross).toBe(Number(row.Filled) * order.terms.price);
  expect([Number(row.Fees) > 0, Number(row.Fees) === Number(row.Tax)]).toEqual([true, false]);
  expect(row.Net).toBe(Number(row.Gross) - Number(row.Fees) + Number(row.Tax));
  expect(paid).toBeDefined();
});

it('debt is priced at a benchmark and a spread over it that come to its coupon, and brings its face less its fees', async () => {
  const b = companyBench(bankConfig, true, await marketAssets()), g = b.opening();
  b.sign(g, { instrument: { action: 'issue', entity: 2, authorized: true, kind: 'sub', rate: 'hybrid', months: 120, amount: 200_000_000, callable: false, minimum: 100 } } as never);
  b.play(g, 4);
  const note = need(g.bank.finance.issues[0]), { rows } = table(tables.issueTables(b.engine.instruments(g).issues), 'How each contract was priced'), row = need(rows[0]), { parent } = g.organization;
  expect(row).toMatchObject({ Issued: note.start, 'Asked for': 200_000_000, Benchmark: note.quote.benchmark, Spread: note.quote.spread, Coupon: note.quote.coupon });
  expect(note.quote.benchmark).not.toBe(note.quote.spread);
  expect(Number(row.Benchmark) + Number(row.Spread)).toBeCloseTo(Number(row.Coupon), 3);
  // What it owes on it is in its own books at its face, and what the note brought is less its fees.
  expect(row.Raised).toBe(0 - Number(need(parent).ledger.balances[need(b.engine.catalog.chart.leaves.find((one) => one.code === '2240')).leaf]));
  expect(row.Net).toBe(Number(row.Raised) - Number(row.Fees));
  // The plan has the bank's equity and the group's apart, each by its own books, and the debt beside them.
  const { current } = need(b.engine.capitalPlanning(g, 12)), bridge = table(tables.bridgeTables(need(current)), 'Behind the ratios').rows, at = (line: string) => Number(need(bridge.find((one) => one.Line === line)).Amount), own = (balances: ArrayLike<number>) => 0 - booked(b.engine, balances, '3');
  expect([at('Common equity the ratios count'), at('The group’s common equity'), at('The holding company’s debt')]).toEqual([own(g.bank.ledger.balances), own(need(parent).ledger.balances), 200_000_000]);
  expect(at('Common equity the ratios count')).not.toBe(at('The group’s common equity'));
}, 60_000);

it('the capital plan begins at the bank’s own books: its assets and its equity, each under its name', () => {
  const { current } = need(engine.capitalPlanning(s, 12)), first = tables.bridgeTables(need(current)), at = (line: string) => Number(need(table(first, 'Behind the ratios').rows.find((one) => one.Line === line)).Amount);
  expect(at('Assets')).toBe(booked(engine, s.bank.ledger.balances, '1'));
  expect(at('Common equity the ratios count')).toBe(0 - booked(engine, s.bank.ledger.balances, '3'));
});
