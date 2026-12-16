import { bankConfig, groupConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { example, exampleRunner, groupExample, schedule, unrestricted } from '../bin/group-example';
import { leafOf } from '../src/accounting/coa';
import { checkLedger } from '../src/accounting/invariants';
import { closePeriod, credit, debit, periodRecord, post, trimJournal } from '../src/accounting/ledger';
import { cashBalance, ledgerBalance } from '../src/bank/bank';
import { monthIndex } from '../src/core/ids';
import { cents } from '../src/core/money';
import { createCalendar } from '../src/core/time';
import { PHASES } from '../src/core/tick';
import { closeParent, groupCatalog, groupStatements } from '../src/corporate/books';
import { operateParent } from '../src/corporate/operations';
import { earningsRoom, settle, type Instruction } from '../src/corporate/settlement';

const catalog = groupCatalog(bankConfig);
const { roles, chart } = catalog;
const calendar = createCalendar(bankConfig.game.startDate);
const context = (m: number) => ({ month: monthIndex(m), phase: 'corporate', config: catalog, calendar } as const);
const dates = { authorized: 0, approved: 0, execute: 0 };
const debt: Instruction = { ...dates, kind: 'debt', amount: cents(200_000) };
const support: Instruction = { ...dates, kind: 'downstream', amount: debt.amount };
const dividend = { ...dates, kind: 'dividend', amount: cents(40_000), nonObjection: true, pay: 0, excessApproved: true } as const;
const issue = { ...dates, kind: 'issue', amount: cents(100_000), shares: 250, fees: cents(3000) } as const;

describe('H4 legal books and consolidation', () => {
  it('settles before funding and tax, closes before failure and reports only afterwards', () => {
    const order = ['regulatoryCalendar', 'opex', 'corporate', 'funding', 'tax', 'postingAndCapital', 'riskChecks', 'events', 'reports'];
    expect(PHASES.filter(p => order.includes(p))).toEqual(order);
  });

  it('ties both entities and eliminates an unpaid dividend, then pays shareholders from collected cash', () => {
    const views = groupExample();
    const [first, declared, paid, tax] = views;
    expect(first?.bank).toMatchObject({ cash: 1_300_000, liabilities: 27_000, equity: 1_273_000, netIncome: 73_000 });
    expect(first?.bankCet1).toBe(1_273_000);
    expect(first?.parent).toMatchObject({ cash: 0, assets: 1_273_000, liabilities: 200_000, equity: 1_073_000, netIncome: 73_000 });
    expect(first?.consolidated).toMatchObject({ assets: 1_300_000, liabilities: 227_000, equity: 1_073_000, netIncome: 73_000 });
    expect(first?.doubleLeverage).toBe(1_273_000 / 1_073_000);
    expect(first?.debtToEquity).toBe(200_000 / 1_073_000);
    expect(declared).toMatchObject({ due: 40_000, investment: 1_233_000, bankCet1: 1_233_000,
      bank: { cash: 1_300_000, liabilities: 67_000 }, parent: { cash: 0, assets: 1_273_000 },
      consolidated: { cash: 1_300_000, liabilities: 227_000, equity: 1_073_000, netIncome: 0 } });
    expect(paid).toMatchObject({ due: 0, shares: 1250, bankCet1: 1_233_000,
      bank: { cash: 1_260_000 }, parent: { cash: 107_000, equity: 1_140_000 },
      consolidated: { cash: 1_367_000, equity: 1_140_000, netIncome: 0 } });
    expect(tax).toMatchObject({ parent: { cash: 107_000 }, bank: { cash: 1_233_000 },
      consolidated: { cash: 1_340_000, liabilities: 200_000, equity: 1_140_000, netIncome: 0 } });
    for (const row of views) {
      for (const b of [row.bank, row.parent, row.consolidated]) expect(b.assets).toBe(b.liabilities + b.equity);
    }
  });

  it('rolls OCI and parent costs separately, retaining only one bank result after journal trimming', () => {
    const s = example(catalog);
    settle(s, context(0), [issue], unrestricted);
    post(chart, s.parent.ledger, { period: 0, phase: 'opex', source: 'parent.cost',
      lines: [debit(roles.operationalLosses, cents(400)), credit(roles.cash, cents(400))] });
    post(chart, s.bank.ledger, { period: 0, phase: 'securities', source: 'mark',
      lines: [debit('9510', cents(600)), credit('1690', cents(600))] });
    closePeriod(chart, s.bank.ledger);
    const view = closeParent(catalog, s.bank.ledger, s.parent);
    expect(view.consolidated).toMatchObject({ equity: 1_096_000, netIncome: -400, otherComprehensiveIncome: -600 });
    expect(view.investment).toBe(999_400);
    for (const ledger of [s.bank.ledger, s.parent.ledger]) {
      expect(checkLedger(chart, 'entity', ledger)).toEqual([]);
      trimJournal(ledger, 1);
    }
    expect(groupStatements(catalog, s.bank.ledger, s.parent.ledger, 0)).toEqual(view);
  });

  it('pays only from settled external cash and carries the exact unpaid charge', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 900_000 }), available => {
      const s = example(catalog);
      settle(s, context(0), [{ ...debt, amount: cents(available) }], unrestricted);
      const { unpaid } = operateParent(catalog, s.parent, 0);
      closePeriod(chart, s.bank.ledger);
      const result = closeParent(catalog, s.bank.ledger, s.parent);
      const expense = -result.parent.netIncome;
      expect(expense).toBe(400_000);
      expect(unpaid).toBe(Math.max(0, expense - available));
      expect(result.parent.cash).toBe(Math.max(0, available - expense));
      expect(result.parent.liabilities).toBe(available + unpaid);
      expect(result.bank.cash).toBe(1_000_000);
      expect(result.consolidated.equity).toBe(result.bank.equity - expense);
    }));
  });

  it('rejects mismatched reciprocal accounts even on a balanced trial balance', () => {
    const s = example(catalog);
    const runner = exampleRunner(catalog, schedule, [100_000]);
    runner.advanceMonth(s);
    runner.advanceMonth(s);
    const closing = periodRecord(s.parent.ledger, 1).closing;
    const due = leafOf(chart, groupConfig.dividendDue.code);
    const cash = leafOf(chart, roles.cash);
    closing[due] = (closing[due] as number) - 1;
    closing[cash] = 1;
    expect(() => groupStatements(catalog, s.bank.ledger, s.parent.ledger, 1)).toThrow(/Unmatched/);
  });

  it('charges fees against contributed capital and dilutes once, without earnings or bank cash', () => {
    const s = example(catalog);
    expect(settle(s, context(0), [issue], unrestricted)).toMatchObject({ issued: 250, dilution: 0.2 });
    expect(ledgerBalance(catalog, s.parent.ledger, roles.surplus)).toBe(-97_000);
    expect(cashBalance(catalog, s.bank)).toBe(1_000_000);
    expect(() => settle(s, context(0), [issue], unrestricted)).toThrow(/window/);
    expect(s.parent.shares).toBe(1250);
  });

  it('conserves cash and equity for arbitrary combinations of debt, common issuance and downstream capital', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 999_999 }), fc.integer({ min: 1, max: 97_000 }), (borrowed, extra) => {
      const s = example(catalog);
      settle(s, context(0), [issue, { ...debt, amount: cents(borrowed) }, { ...support, amount: cents(borrowed + extra) }], unrestricted);
      closePeriod(chart, s.bank.ledger);
      const view = closeParent(catalog, s.bank.ledger, s.parent);
      expect(view.consolidated).toMatchObject({ equity: 1_097_000, liabilities: borrowed, cash: 1_097_000 + borrowed });
      expect(view.parent.cash).toBe(97_000 - extra);
      expect(view.bank.equity).toBe(1_000_000 + borrowed + extra);
    }));
  });
});

describe('H4 authority, capacity and deadlines', () => {
  it.each([
    [null, 'missing approval'], [1, 'future approval'], [-1, 'approval before authorization'],
  ] as const)('rejects approval %s (%s) without retaining earlier proceeds', (approved, _reason) => {
    const s = example(catalog);
    expect(() => settle(s, context(0), [issue, { ...support, approved }], unrestricted)).toThrow(/unapproved/);
    expect(s.parent.shares).toBe(1000);
    expect(ledgerBalance(catalog, s.parent.ledger, roles.cash)).toBe(0);
  });

  it('cannot distribute or invest an unpaid dividend, or spend tomorrow’s issue', () => {
    const s = example(catalog);
    const distribution = { ...dates, kind: 'distribution', amount: cents(1) } as const;
    for (const orders of [[{ ...dividend, pay: 1 }, distribution], [support, debt], [distribution, issue]]) {
      expect(() => settle(s, context(0), orders, unrestricted)).toThrow(/parent cash/);
      expect(s.parent.dividendMonth).toBeNull();
      expect(ledgerBalance(catalog, s.bank.ledger, groupConfig.dividendPayable)).toBe(0);
    }
    expect(() => settle(s, context(0), [debt, distribution], { ...unrestricted, parentRoom: cents(0) })).toThrow(/Parent payout/);
    expect(() => settle(s, context(0), [{ ...debt, amount: cents(1_000_000) }, distribution], unrestricted)).toThrow(/debt limit/);
  });

  it('does not confuse extra earnings approval with non-objection, an order or the post-declaration capital test', () => {
    const s = example(catalog);
    expect(() => settle(s, context(0), [{ ...dividend, excessApproved: false }], unrestricted)).toThrow(/retained/);
    expect(() => settle(s, context(0), [{ ...dividend, nonObjection: false }], unrestricted)).toThrow(/Non-objection/);
    for (const action of ['formal', 'consent'] as const) {
      expect(() => settle(s, context(0), [dividend], { ...unrestricted, action })).toThrow(/Enforcement/);
    }
    expect(() => settle(s, context(0), [{ ...dividend, amount: cents(950_000), pay: 1 }], unrestricted)).toThrow(/capital/);
    expect(() => settle(s, context(0), [{ ...dividend, amount: cents(1_000_001) }], unrestricted)).toThrow(/bank cash/);
  });

  it('applies the buffer to remaining eligible income and charges declarations once', () => {
    const s = example(catalog);
    exampleRunner(catalog, [], [100_000]).advanceMonth(s);
    const ctx = context(1);
    expect(earningsRoom(s.bank.ledger, ctx)).toBe(73_000);
    if (!s.bank.capital) throw new Error('Missing capital');
    s.bank.capital = { ...s.bank.capital, maxPayoutShare: 0.4 };
    const pay = { ...dividend, execute: 1, pay: 2, excessApproved: false };
    expect(() => settle(s, ctx, [pay], { ...unrestricted, distributed: cents(1) })).toThrow(/buffer/);
    settle(s, ctx, [pay], unrestricted);
    closePeriod(chart, s.bank.ledger);
    expect(earningsRoom(s.bank.ledger, context(2))).toBe(33_000);
  });

  it('drops the oldest retained income in January and keeps the two previous years', () => {
    const s = example(catalog);
    // July 2026 profit and January 2027 profit. Use the real July calendar.
    const runner = exampleRunner(catalog, [], [100_000, 0, 0, 0, 0, 0, 50_000]);
    for (let m = 0; m < 30; m++) runner.advanceMonth(s);
    expect(earningsRoom(s.bank.ledger, context(29))).toBe(109_500);
    expect(earningsRoom(s.bank.ledger, context(30))).toBe(36_500);
  });

  it('leaves a liquidity failure final even with cash at the parent and positive bank capital', () => {
    const s = example(catalog);
    post(chart, s.bank.ledger, { period: 0, phase: 'opex', source: 'example.premises',
      lines: [debit(roles.premisesCost, cents(1_000_001)), credit(roles.cash, cents(1_000_001))] });
    exampleRunner(catalog, [debt], []).advanceMonth(s);
    expect(s.failure).toEqual({ month: 0, reason: 'liquidity' });
    expect(s.bank.capital?.cet1).toBe(1_000_000);
    expect(() => settle(s, context(1), [{ ...support, execute: 1 }], unrestricted)).toThrow(/window/);
  });

  it('includes actual cash support before failure and refuses even approved support after the deadline', () => {
    const timely = example(catalog);
    exampleRunner(catalog, [debt, support], [-1_100_000]).advanceMonth(timely);
    expect(timely.status).toBe('active');
    expect(timely.bank.capital?.cet1).toBe(100_000);
    const late = example(catalog);
    const runner = exampleRunner(catalog, [debt, { ...support, execute: 1 }], [-1_100_000]);
    runner.advanceMonth(late);
    expect(late.failure).toEqual({ month: 0, reason: 'capital' });
    expect(late.bank.capital?.cet1).toBe(-100_000);
    expect(ledgerBalance(catalog, late.parent.ledger, roles.cash)).toBe(200_000);
    expect(() => runner.advanceMonth(late)).toThrow(/window/);
    expect(cashBalance(catalog, late.bank)).toBe(-100_000);
    const s = example(catalog);
    for (const phase of ['funding', 'tax', 'riskChecks', 'events'] as const) {
      expect(() => settle(s, { ...context(0), phase }, [debt, support], unrestricted)).toThrow(/window/);
    }
  });
});

describe('H4 agency and continuation', () => {
  it('keeps the exempt federal base separate from the state base through loss use and remittance', () => {
    const s = example(catalog);
    const runner = exampleRunner(catalog, [], [-100_000, 0, 0, 0, 0, 0, 50_000]);
    for (let i = 0; i < 6; i++) runner.advanceMonth(s);
    post(chart, s.bank.ledger, { period: 6, phase: 'accrual', source: 'example.municipal',
      lines: [debit(roles.cash, cents(50_000)), credit(roles.municipalLoanInterest, cents(50_000))] });
    runner.advanceMonth(s);
    expect(s.bank.tax).toMatchObject({ federalCurrent: 2100, stateCurrent: 1200, nol: 60_000, stateNol: 20_000,
      valuationAllowance: 13_800, recognizedLoss: 0 });
    for (let i = 7; i <= 9; i++) runner.advanceMonth(s);
    expect(groupStatements(catalog, s.bank.ledger, s.parent.ledger, 9).consolidated.cash).toBe(996_700);
  });

  it('remits once, refunds the bank in April and uses each return’s losses only once', () => {
    const s = example(catalog);
    // July profit, October reversal, new-year profit. December loss 100k per return.
    const runner = exampleRunner(catalog, [], [100_000, 0, 0, -200_000, 0, 0, 50_000]);
    for (let i = 0; i < 6; i++) runner.advanceMonth(s);
    expect(s.bank.tax).toMatchObject({ refundDue: 27_000, nolAtYearStart: 100_000, stateNolAtYearStart: 100_000,
      recognizedLoss: 0, valuationAllowance: 27_000 });
    runner.advanceMonth(s);
    expect(s.bank.tax).toMatchObject({ payable: 2700, receivable: 27_000, nol: 60_000, stateNol: 60_000,
      federalCurrent: 2100, stateCurrent: 600, recognizedLoss: 0, valuationAllowance: 16_200 });
    expect(periodRecord(s.parent.ledger, 6).netIncome).toBe(47_300);
    const copy = structuredClone(s);
    for (let i = 7; i <= 9; i++) {
      runner.advanceMonth(s);
      runner.advanceMonth(copy);
    }
    expect(copy).toEqual(s);
    expect(s.parent.ledger.journal.filter(e => e.source.startsWith('agent.')).map(e => [e.period, e.source, e.lines[0]?.amount])).toEqual([
      [3, 'agent.from.bank', 27_000], [3, 'agent.to.authority', 27_000],
      [9, 'agent.from.authority', 27_000], [9, 'agent.to.bank', 27_000],
      [9, 'agent.from.bank', 2700], [9, 'agent.to.authority', 2700],
    ]);
    expect(s.bank.tax).toMatchObject({ receivable: 0, payable: 0, nol: 60_000, stateNol: 60_000 });
    const view = groupStatements(catalog, s.bank.ledger, s.parent.ledger, 9);
    expect(view.parent).toMatchObject({ cash: 0, liabilities: 0, netIncome: 0 });
    expect(view.consolidated).toMatchObject({ cash: 947_300, equity: 947_300, netIncome: 0 });
  });

  it('continues from a pending declaration exactly once on an independent copy', () => {
    const s = example(catalog);
    const runner = exampleRunner(catalog, schedule, [100_000]);
    runner.advanceMonth(s);
    runner.advanceMonth(s);
    const copy = structuredClone(s);
    runner.advanceMonth(s);
    expect(copy.parent.dividendMonth).toBe(2);
    exampleRunner(catalog, schedule, [100_000]).advanceMonth(copy);
    expect(copy).toEqual(s);
    expect(copy.parent.dividendMonth).toBeNull();
  });
});
