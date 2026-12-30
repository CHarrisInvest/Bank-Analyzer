import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  accrueIncomeTax, accrueLoanInterest, beginLoanMonth, buildCatalog, buildIndustryModel,
  capitalize, cashBalance, checkBank, closePeriod, createIndustryMonth, createIndustryState,
  createPlayerBank, industryCreditParts, ledgerBalance, loanBalances, loanParams, measureCapital,
  NO_CYCLE, originateLoans, pastDueByProduct, provideForLoans, type PlayerBank,
} from '../src/index';
import { payPartnerFees } from '../src/bank/loan-book';
import { settlePlayerPurchases, type MatchedCredit } from '../src/bank/matched-book';
import { cents } from '../src/core/money';
import { instId } from '../src/core/ids';
import { industryLots, type BankOrders } from '../src/industry/loan-market';
import type { IndustrySettlement } from '../src/industry/matched-book';
import type { MatchedMonth } from '../src/industry/matched-loans';
import { industryFailures } from '../src/industry/state';
import { industryFixture } from './industry-fixture';

const c = buildCatalog(q), product = c.loans.findIndex(p => p.id === 'ci_term');
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const face = 5_000_000, cash = 100_000_000;
const balance = (bank: PlayerBank, account: string) => ledgerBalance(c, bank.ledger, account);
const held = (bank: PlayerBank) => {
  const out = new Float64Array(c.loans.length);
  loanBalances(bank.loans, out);
  return out[product];
};

function player(funds = cash) {
  const bank = createPlayerBank(c, 'Purchaser');
  capitalize(c, bank, { commonStock: cents(funds), surplus: cents(0), preOpeningCosts: cents(0) });
  return bank;
}

function ordinary(bank: PlayerBank, month: number, lend = false, accrue = true) {
  const { loans, ledger } = bank;
  beginLoanMonth(c, loans, ledger, month, month % 3 === 0, loanParams(c, rates));
  if (lend) {
    const volume = new Float64Array(c.loans.length * c.tiers);
    volume[product * c.tiers + 2] = 10_000_000;
    originateLoans(c, loans, ledger, month, volume, new Float64Array(volume.length).fill(0.06), new Float64Array(volume.length));
    const fees = new Float64Array(c.loans.length);
    fees[product] = 30_000;
    payPartnerFees(c, loans, ledger, month, fees);
  }
  provideForLoans(c, loans, ledger, month);
  if (accrue) accrueLoanInterest(c, loans, ledger, month);
}

function close(bank: PlayerBank, month: number) {
  accrueIncomeTax(c, bank, month, { quarterEnd: month % 3 === 2, yearEnd: false });
  closePeriod(c.chart, bank.ledger);
  const position = measureCapital(c, bank, month, { monthsIntoQuarter: 1 + month % 3, monthsOpen: month + 1 });
  expect(checkBank(c, bank)).toEqual([]);
  return position.items;
}

function panel() {
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
    industryFixture(), industryCreditParts(q), true);
  const state = createIndustryState(model, rates);
  const runner = createIndustryMonth(model);
  const book = model.books.findIndex(b => b.id === 'ci');
  const limit = Number.MAX_SAFE_INTEGER;
  const plan: BankOrders = { bank: instId(0), from: 0, expires: 3, saleRoom: limit, principal: 0,
    perBorrower: 0, cash: 0, creRoom: 0, orders: [{ book, product, sell: limit, buy: 0, cre: false }] };
  const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
    loanOriginations: new Float64Array(model.count * model.books.length) };

  // C3 receives final, funded deliveries. The tests inject the shared
  // credit events and the buyer's corresponding closing CECL target.
  function settle(receipts: readonly MatchedMonth[] = [], right?: 'whole' | 'part', price = 1, begun?: { interest: number; skim: number }) {
    const month = state.creditMonths;
    runner.runOff(state, env);
    const tick = runner.open(state, env);
    tick.accrue(state);
    const opening = state.matched?.rights ?? [];
    const deliveries: IndustrySettlement['deliveries'][number][] = [];
    if (right) {
      const lot = industryLots(c, model, state, plan, book, 0, new Map()).find(l => l.bucket === 1 && l.partial >= face * 2);
      if (!lot) throw Error('Missing C&I inventory');
      deliveries.push({ match: { listing: { month, borrower: 'Oak', right, monthlyLoss: 0, outside: false,
        lot: { ...lot, principal: face, partial: right === 'part' ? face : 0 } },
      fills: [{ buyer: 'player', principal: face, price, consideration: Math.round(price * face) }], unfilled: 0 },
      stock: right === 'part' ? 2 * face : face, remaining: lot.remaining, ...(begun && { opening: begun }) });
    }
    const result = tick.settle(state, { catalog: c, month, deliveries, receipts, claims: new Map() });
    const loan = result.issued[0]?.loans[0] ?? result.serviced[0]?.loan;
    function post(bank: PlayerBank, reviews: MatchedCredit[] = []) {
      settlePlayerPurchases(c, bank, opening, result, reviews);
    }
    tick.close(state);
    expect(industryFailures(model, state)).toEqual([]);
    return { result, post, id: loan?.id ?? '', term: loan?.remaining ?? 0 };
  }
  return settle;
}

describe('player holdings from the industry settlement', () => {
  it('takes no interest as it buys: the settlement refuses any on another bank’s loan, so that `loans.matchedOpening` is never posted', () => {
    expect(() => panel()([], 'part', 1, { interest: 60_000, skim: 5_000 })).toThrow('Invalid industry loan settlement');
  });

  it('pays the premium, accrues net of skim and carries one reserve through default and the final odd cent', () => {
    const settle = panel(), bank = player(), { loans } = bank;
    ordinary(bank, 0);
    const issued = settle([], 'part', 1.05);
    const { id, term } = issued;
    const target = { id, acl: 120_000, pastDue: false };
    issued.post(bank, [target]);
    expect(issued.result.journal).toMatchObject([{ cash: 5_250_000, fees: 250_000 }]);
    expect(cashBalance(c, bank)).toBe(cash - 5_250_000);
    expect(held(bank)).toBe(face);
    expect(balance(bank, '1420')).toBe(face);
    expect(balance(bank, '4120')).toBe(0);
    expect(balance(bank, c.roles.deferredLoanCosts)).toBe(250_000);
    expect(balance(bank, c.roles.allowance)).toBe(-120_000);
    expect(balance(bank, c.roles.provision)).toBe(120_000);
    expect(loans.flows.originated[product]).toBe(0);
    expect(loans.grid.balance.every(v => !v)).toBe(true);
    expect(close(bank, 0)).toContainEqual({ id: 'loan:ci_term', exposure: 5_250_000, weight: 1 });
    expect(bank.tax.taxableIncome).toBe(0);

    ordinary(bank, 1);
    expect(loans.provision[product]).toBe(0);
    const paid = settle([{ id, month: 1, paying: true, interest: 120_000, skim: 10_000,
      movements: [{ kind: 'scheduled', before: 2 * face, face: 1_000_000 }] }]);
    paid.post(bank, [{ ...target, acl: 90_000 }]);
    const amortized = Math.round(250_000 / Math.ceil(term));
    expect(paid.result.journal).toMatchObject([{ cash: 570_000, fees: 10_000 }]);
    expect(cashBalance(c, bank)).toBe(cash - 5_250_000 + 550_000);
    expect(balance(bank, '4120')).toBe(amortized - 50_000);
    expect(loans.accrued[product]).toBe(0);
    expect(loans.interest[product]).toBe(50_000 - amortized);
    expect(balance(bank, c.roles.loanServicingFees)).toBe(0);
    expect(balance(bank, c.roles.deferredLoanCosts)).toBe(250_000 - amortized);
    expect(loans.provision[product]).toBe(-30_000);
    close(bank, 1);
    expect(bank.tax.taxableIncome).toBe(50_000 - amortized);

    ordinary(bank, 2);
    const late = { id, month: 2, paying: false, interest: 0, skim: 0, movements: [] };
    settle([late]).post(bank, [{ ...target, pastDue: true, acl: 400_000 }]);
    const carrying = 4_750_000 - amortized;
    expect(pastDueByProduct(c, bank)[product]).toBe(4_500_000);
    expect(close(bank, 2)).toContainEqual({ id: 'pastDue:ci_term', exposure: carrying, weight: 1.5 });
    ordinary(bank, 3);
    const loss = settle([{ ...late, month: 3,
      movements: [{ kind: 'charged', before: 9_000_000, face: 9_000_000, back: 1918 }] }]);
    loss.post(bank);
    expect(held(bank)).toBe(0);
    expect(loans.chargedOff[product]).toBe(carrying);
    expect(loans.allowance[product]).toBe(0);
    expect(loans.provision[product]).toBe(carrying - 400_000);
    expect(balance(bank, c.roles.deferredLoanCosts)).toBe(0);
    expect(loans.recoveries.every(n => !n)).toBe(true);
    close(bank, 3);
    expect(bank.tax.taxableIncome).toBe(-carrying);
    const before = cashBalance(c, bank);
    for (let age = 1; age <= 24; age++) {
      const month = 3 + age;
      ordinary(bank, month);
      const step = settle([{ ...late, month }]);
      step.post(bank);
      if (age === 24) expect(() => step.post(bank)).toThrow();
      const due = age < 6 ? 0 : age < 24 ? 50 : 59;
      expect(step.result.journal).toMatchObject([{ cash: due }]);
      expect(loans.recovered[product]).toBe(due);
      expect(loans.provision[product]).toBe(0 - due);
      expect(loans.allowance[product]).toBe(0);
      expect(loans.matched?.rights).toBe(age === 24 ? 0 : 1);
      close(bank, month);
    }
    expect(cashBalance(c, bank)).toBe(before + 959);
    ordinary(bank, 28);
    settle().post(bank);
    expect(loans).not.toHaveProperty('matched');
    close(bank, 28);
  });

  it.each(['prepaid', 'performing', 'default'] as const)('releases the discounted whole once on %s disposition', kind => {
    const settle = panel(), bank = player();
    ordinary(bank, 0);
    const issued = settle([], 'whole', 0.95), { id } = issued;
    issued.post(bank, [{ id, pastDue: false, acl: 20_000 }]);
    expect(balance(bank, c.roles.deferredLoanFees)).toBe(-250_000);
    expect(bank.loans.deferredFees[product]).toBe(0);
    expect(close(bank, 0)).toContainEqual({ id: 'loan:ci_term', exposure: 4_750_000, weight: 1 });
    ordinary(bank, 1);
    const value = kind === 'prepaid' ? face : kind === 'performing' ? 4_800_000 : 4_700_000;
    const step = settle([{ id, month: 1, paying: kind === 'prepaid', interest: 0, skim: 0,
      movements: [kind === 'prepaid' ? { kind: 'prepaid', before: face, face } : { kind: 'sold', before: face, face, value }] }]);
    step.post(bank, kind === 'prepaid' ? [] : [{ id, pastDue: false, sale: kind, acl: 0 }]);
    expect(balance(bank, c.roles.deferredLoanFees)).toBe(0);
    expect(cashBalance(c, bank)).toBe(cash - 4_750_000 + value);
    expect(balance(bank, c.roles.loanSaleGains)).toBe(kind === 'performing' ? -50_000 : 0);
    expect(balance(bank, '4120')).toBe(kind === 'prepaid' ? -250_000 : 0);
    expect(bank.loans.chargedOff[product]).toBe(kind === 'default' ? 50_000 : 0);
    expect(bank.loans.provision[product]).toBe(kind === 'default' ? 30_000 : -20_000);
    expect(held(bank)).toBe(0);
    close(bank, 1);
  });

  it('refuses unfunded, stale, corrupt or duplicate deliveries without mutating the buyer', () => {
    const settle = panel();
    const buy = settle([], 'whole'), target = { id: buy.id, pastDue: false, acl: 100 };
    const bank = player(face), short = player(face - 1);
    for (const b of [bank, short]) ordinary(b, 0);
    const prior = structuredClone(short);
    expect(() => buy.post(short, [target])).toThrow();
    expect(short).toStrictEqual(prior);
    const start = structuredClone(bank);
    for (const reviews of [[], [target, target], [{ ...target, acl: 0.5 }],
      [{ ...target, acl: Number.MAX_SAFE_INTEGER + 1 }], [{ ...target, id: 'wrong' }]]) {
      expect(() => buy.post(bank, reviews)).toThrow();
      expect(bank).toStrictEqual(start);
    }
    buy.post(bank, [target]);
    expect(cashBalance(c, bank)).toBe(0);
    const booked = structuredClone(bank);
    expect(() => buy.post(bank, [target])).toThrow();
    expect(bank).toStrictEqual(booked);
    close(bank, 0);
    const m = bank.loans.matched?.products[product];
    if (!m) throw Error('Missing position');
    m.discount++;
    expect(checkBank(c, bank).some(x => x.includes('loan fees'))).toBe(true);
    m.discount--;
    ordinary(bank, 1);
    const next = structuredClone(bank);
    expect(() => buy.post(bank, [target])).toThrow();
    expect(bank).toStrictEqual(next);
    const receipt = settle([{ month: 1, id: buy.id, paying: true, interest: 600, skim: 0, movements: [] }]);
    const row = receipt.result.serviced[0]?.rows[0];
    if (!row) throw Error('Missing receipt');
    row.cash++;
    expect(() => receipt.post(bank, [target])).toThrow();
    expect(bank).toStrictEqual(next);
  });

  it('leaves ordinary principal, accrual, fee and cost amortization and the no-trade bank alone', () => {
    const bank = player(), twin = player(), settle = panel();
    for (const b of [bank, twin]) ordinary(b, 0, true);
    panel()().post(twin);
    expect(twin).toStrictEqual(bank);
    const buy = settle([], 'whole', 1.05);
    buy.post(bank, [{ id: buy.id, pastDue: false, acl: 1234 }]);
    for (const b of [bank, twin]) close(b, 0);
    // Deliberately accrue after this charge to stress the fee calculation.
    for (const b of [bank, twin]) ordinary(b, 1, false, false);
    settle([{ id: buy.id, month: 1, paying: false, interest: 0, skim: 0,
      movements: [{ kind: 'charged', before: face, face, back: 0 }] }]).post(bank);
    for (const b of [bank, twin]) accrueLoanInterest(c, b.loans, b.ledger, 1);
    expect(bank.loans.deferredFees[product]).toBeGreaterThan(0);
    expect(bank.loans.sales.deferredCosts[product]).toBeGreaterThan(0);
    expect(bank.loans.deferredFees).toEqual(twin.loans.deferredFees);
    expect(bank.loans.sales.deferredCosts).toEqual(twin.loans.sales.deferredCosts);
    expect(bank.loans.allowance).toEqual(twin.loans.allowance);
    expect(bank.loans.accrued).toEqual(twin.loans.accrued);
    expect(bank.loans.grid.balance).toEqual(twin.loans.grid.balance);
    expect(balance(bank, '4120')).toBe(balance(twin, '4120'));
    for (const b of [bank, twin]) close(b, 1);
  });
});
