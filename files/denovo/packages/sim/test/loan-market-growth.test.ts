import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { instId } from '../src/core/ids';
import {
  buildIndustryModel, createBookConditions, createIndustryMonth, createIndustryState,
  industryCreditParts, industryFailures, marketRatesFromMacro, NO_CYCLE,
} from '../src/index';
import { industryLots, quarterlyLoanMarket, type BankOrders } from '../src/industry/loan-market';
import { createIndustryRuns } from '../src/industry/runs';
import { FIXTURE_BANKS, industryFixture, type FixtureBank } from './industry-fixture';
import { engine, need } from './syndication-fixture';

const c = engine.catalog;
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649,
  treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411,
  treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495,
});
const first = need(FIXTURE_BANKS[0]);

// Substitute cash for loans at opening. Keep the original yield in the
// solvent case and the original dollar income in the stressed panel.
function lender(column: string, filing: number, yieldHeld: boolean, index: number): FixtureBank {
  const cash = need(first.values.cash) + need(first.values[column]) - filing;
  const income = need(first.values.incBalances);
  const incBalances = yieldHeld ? cash * income / need(first.values.cash) : income;
  return { ...first, name: 'Growth ' + index, values: { ...first.values, [column]: filing, cash, incBalances } };
}

function market(id: string, banks: FixtureBank[], pooled = true) {
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
    industryFixture({ banks }), industryCreditParts(q), pooled);
  const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  const s = createIndustryState(model, rates), month = createIndustryMonth(model);
  const loanOriginations = new Float64Array(model.count * model.books.length);
  const conditions = createBookConditions(model.credit);
  const book = model.books.findIndex((b) => b.id === id);
  const product = c.loans.findIndex((p) => p.id === need(model.config.books[id]).product);
  const width = model.cohortTiers * model.buckets;
  const bp = (bank: number) => bank * model.books.length + book;
  const line = (bank: number) => bank * model.sheet.count + need(model.books[book]).line;
  const grid = (bank: number) => s.loans.balance.subarray(bp(bank) * width, (bp(bank) + 1) * width);
  function close(i: number, production: readonly number[]) {
    production.forEach((dollars, bank) => { loanOriginations[bp(bank)] = dollars; });
    month.decide(s, rates, undefined, { consumer: 0, business: 0, commercialRealEstate: 0 });
    month.resolve(s, { rates, daysInMonth: 30, cycle: NO_CYCLE, quarterEnd: i % 3 === 0, loanOriginations, credit: { conditions } });
    expect(industryFailures(model, s)).toEqual([]);
  }
  const review = (i: number, state = s) => quarterlyLoanMarket(c, model, state, runs, i, 'game', 1);
  function deliver(i: number, bank: number, state = s) {
    const from = i - i % 3;
    const order: BankOrders = { bank: instId(bank), from, expires: from + 3, cash: 0, principal: 0, perBorrower: 0,
      creRoom: 0, saleRoom: 1, orders: [{ product, book, buy: 0, sell: 1, cre: false }] };
    return industryLots(c, model, state, order, book, i, new Map());
  }
  return { s, model, runs, close, review, deliver, line, grid, bp, book };
}

describe('inventory after production far above the filing', () => {
  it('continues the reported two-bank history through 600 closes and 200 quarter reviews', () => {
    const { s, runs, line, grid, close, review, deliver } =
      market('mortgage', [lender('loanMortgage', 1000, true, 0), first]);
    let reviews = 0;
    review(0);
    for (let i = 1; i <= 600; i++) {
      close(i, [i <= 12 ? 200000 : 0]);
      if (i === 12) {
        expect(s.sheet[line(0)]).toBe(2192763.1514277533);
        expect(deliver(i, 0)).toMatchObject([{ principal: 1 }]);
      }
      const before = i === 369 || i === 600 ? structuredClone(s) : null;
      if (i === 369) {
        const cap = runs.capital.measure(s, 0);
        expect(s.closed[0]).toBe(-1);
        expect(cap.totalCapital).toBeGreaterThan(0);
        expect(cap.category).toBe('significantlyUndercapitalized');
        const sheet = need(s.sheet[line(0)]), total = grid(0).reduce((a, n) => a + n, 0);
        expect(sheet).toBe(-2.159863749846445e-10);
        expect(total).toBe(1.3445034457899987e-26);
        expect(total - sheet).toBeGreaterThan(1000 * 369 * Number.EPSILON);
      }
      if (i >= 369) expect(deliver(i, 0)).toEqual([]);
      if (i % 3 === 0) {
        const orders = review(i);
        if (i >= 369) expect(orders.some((o) => o.bank === 0)).toBe(false);
        reviews++;
      }
      if (before) expect(s).toEqual(before);
    }
    expect(reviews).toBe(200);
  });

  it.each([
    [12, 369, 0], [36, 387, 1], [60, 408, 8], [96, 441, 3],
  ])('runs off twelve lenders after %i months of production, including close %i', (months, failed, bank) => {
    const sizes = [2, 3, 4, 5, 6, 7, 8, 10, 15, 20, 25, 30].map((x) => x * 100000);
    const { s, grid, line, close, review, deliver } =
      market('mortgage', sizes.map((_, i) => lender('loanMortgage', 1000, false, i)));
    const none = sizes.map(() => 0);
    for (let i = 1; i <= 600; i++) {
      close(i, i <= months ? sizes : none);
      if (i % 3) continue;
      if (i === failed) {
        const sheet = need(s.sheet[line(bank)]), total = grid(bank).reduce((a, n) => a + n, 0);
        expect(sheet).toBeLessThan(0);
        expect(total).toBeGreaterThan(0);
        expect(total - sheet).toBeGreaterThan(1000 * i * Number.EPSILON);
      }
      review(i);
      if (i >= failed) expect(deliver(i, bank)).toEqual([]);
      if (i === 600) for (let b = 0; b < sizes.length; b++) expect(deliver(i, b)).toEqual([]);
    }
  });

  it.each([true, false])('leaves a producing peer unchanged through short C&I runoff (pooled %s)', (pooled) => {
    const { s, close, review, deliver, line, book } = market('ci', [lender('loanCi', 100, true, 0), first], pooled);
    let peerSales = 0;
    for (let i = 1; i <= 600; i++) {
      close(i, [i <= 36 && i % 4 ? i * 100000 : 0, 6000000]);
      if (i % 3) continue;
      const before = i === 96 || i === 600 ? structuredClone(s) : null;
      const plans = review(i);
      if (i === 36) expect(need(s.sheet[line(0)])).toBeGreaterThan(1e6);
      if (i > 96) expect(deliver(i, 0)).toEqual([]);
      if (i >= 96 && plans.find((p) => p.bank === 1)?.orders.some((o) => o.book === book && o.sell > 0)) {
        expect(deliver(i, 1)).toMatchObject([{ principal: 1 }]);
        peerSales++;
      }
      if (before) {
        expect(s).toEqual(before);
        // Exclude the exhausted lender in a separate control review.
        before.marketed[0] = i;
        expect(plans.filter((p) => p.bank === 1)).toEqual(review(i, before));
      }
    }
    expect(peerSales).toBeGreaterThan(0);
  });

  it('requires surviving later terms, extinguished ACL and both numerical limits after growth', () => {
    const { s, model, bp, line, grid, close, review, deliver } = market('mortgage', [lender('loanMortgage', 1000, true, 0), first]);
    for (let i = 1; i <= 369; i++) close(i, [i <= 12 ? 200000 : 0]);
    const start = grid(0).byteOffset / Float64Array.BYTES_PER_ELEMENT;
    // Keep a single surviving later bucket. Stale terms on empty cells
    // cannot establish later production. All alterations are on copies.
    const sample = structuredClone(s);
    sample.loans.balance.fill(0, start, start + 2);
    expect(review(369, sample)).toEqual(review(369));
    expect(deliver(369, 0, sample)).toEqual([]);
    function rejected(change: (copy: typeof s) => void) {
      const copy = structuredClone(sample);
      change(copy);
      expect(() => review(369, copy)).toThrow();
      expect(() => deliver(369, 0, copy)).toThrow();
    }
    for (const n of [0, -1, Infinity, Number.NaN, 1000]) rejected((copy) => { copy.loans.remTerm[start + 2] = n; });
    rejected((copy) => { copy.allowance[bp(0)] = 1; });
    rejected((copy) => { copy.creditMonths = 3; });
    rejected((copy) => { copy.loans.balance[start] = -Number.MIN_VALUE; });
    rejected((copy) => { copy.sheet[line(0)] = -0.01 / model.books.length; });
    rejected((copy) => { copy.sheet[line(0)] = -1; });
    // Within the bank-wide cap, but beyond even three roundings a month
    // on every dollar of the bank's gross assets.
    const gross = model.sheet.assetSign.reduce((sum, side, i) => sum + (side === 1 ? need(s.sheet[i]) : 0), 0);
    const above = (3 * 369 + 1) * gross / (Number.MAX_SAFE_INTEGER + 1);
    expect(above * model.books.length).toBeLessThan(0.01);
    rejected((copy) => { copy.sheet[line(0)] = -above; });
  });
});
