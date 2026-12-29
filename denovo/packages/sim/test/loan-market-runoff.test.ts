import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { instId } from '../src/core/ids';
import {
  buildIndustryModel, createBookConditions, createIndustryMonth, createIndustryResolution, createIndustryState,
  industryCreditParts, industryFailures, LATE_SLOTS, marketRatesFromMacro, NO_CYCLE,
} from '../src/index';
import { industryLots, quarterlyLoanMarket, type BankOrders } from '../src/industry/loan-market';
import { createIndustryRuns } from '../src/industry/runs';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need } from './syndication-fixture';

const c = engine.catalog;
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649,
  treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411,
  treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495,
});

function market(id = 'mortgage', banks = FIXTURE_BANKS) {
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
    industryFixture({ banks }), industryCreditParts(q), true);
  const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  const s = createIndustryState(model, rates), month = createIndustryMonth(model);
  const loanOriginations = new Float64Array(model.count * model.books.length);
  const conditions = createBookConditions(model.credit);
  conditions.cycle.fill(0);
  function close(i: number) {
    month.decide(s, rates, undefined, { consumer: 0, business: 0, commercialRealEstate: 0 });
    month.resolve(s, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: i % 3 === 0, loanOriginations, credit: { conditions } });
    expect(industryFailures(model, s)).toEqual([]);
  }
  const book = model.books.findIndex((b) => b.id === id);
  const line = need(model.books[book]).line;
  const grid = s.loans.balance.subarray(book * model.buckets, (book + 1) * model.buckets);
  const product = c.loans.findIndex((p) => p.id === need(model.config.books[id]).product);
  const plan = (i: number) => quarterlyLoanMarket(c, model, s, runs, i, 'game', 1);
  // Probe delivery independently of whether the quarter produced a sale.
  function deliver(from: number) {
    const mandate: BankOrders = { bank: instId(0), from, expires: from + 3, cash: 0, principal: 0,
      perBorrower: 0, creRoom: 0, saleRoom: 1, orders: [{ product, book, buy: 0, sell: 1, cre: false }] };
    return industryLots(c, model, s, mandate, book, from, new Map());
  }
  // Only for the controlled boundary tests below.
  function residual(sheet: number, cell: number) {
    s.sheet[model.sheet.cash] = need(s.sheet[model.sheet.cash]) + need(s.sheet[line]) - sheet;
    s.sheet[line] = sheet;
    grid.fill(0);
    grid[0] = cell;
    s.late.fill(0, book * LATE_SLOTS, (book + 1) * LATE_SLOTS);
  }
  return { model, runs, s, close, line, grid, plan, deliver, residual };
}

describe('quarterly loan market through runoff', () => {
  it('reviews all 200 quarters with no new lending and delivers no mortgage cents from close 351 onward', () => {
    const { s, close, line, grid, plan, deliver } = market();
    let reviews = 0;
    for (let i = 1; i <= 600; i++) {
      close(i);
      if (i % 3) continue;
      const before = i === 57 || i === 351 || i === 600 ? structuredClone(s) : null;
      if (i === 351) {
        // Observed on the unmodified pooled industry history, in dollars.
        expect(s.sheet[line]).toBe(-2.6114543337017298e-9);
        expect(grid.reduce((a, x) => a + x, 0)).toBe(2.0731865890656534e-9);
        expect(grid.every((x) => x > 0)).toBe(true);
      }
      const orders = plan(i);
      reviews++;
      if (i === 57) expect(orders.map((p) => p.bank)).toEqual([0, 1]);
      if (i >= 351) {
        expect(orders.some((p) => p.bank === 0)).toBe(false);
        expect(deliver(i)).toEqual([]);
      }
      if (before) expect(s).toEqual(before);
    }
    expect(reviews).toBe(200);
  });

  it('keeps peer orders and checks both signs, the cells and the original tie before returning zero', () => {
    const { s, model, close, plan, deliver, residual, grid } = market();
    for (let i = 1; i <= 3; i++) close(i);
    const peer = need(plan(3).find((p) => p.bank === 1));
    // Six rounded subtractions in three months at the $300M opening scale.
    const unit = 300e6 / (Number.MAX_SAFE_INTEGER + 1);
    residual(-unit, 5 * unit);
    const before = structuredClone(s);
    expect(plan(3).find((p) => p.bank === 1)).toEqual(peer);
    expect(deliver(3)).toEqual([]);
    expect(s).toEqual(before);
    function rejected(reason = 'Invalid industry loan amount') {
      expect(() => plan(3)).toThrow(reason);
      expect(() => deliver(3)).toThrow(reason);
    }
    residual(-unit, 6 * unit);
    rejected();
    residual(-6 * unit, unit);
    rejected();
    residual(-unit, 2 * unit);
    grid[1] = -unit;
    rejected();
    for (const cell of [Number.NaN, Infinity, 0.001, 0.01]) {
      residual(-unit, cell);
      rejected();
    }
    for (const stock of [-0.001, -0.01]) {
      residual(stock, unit);
      rejected();
    }
    residual(0, 1);
    rejected('Loan inventory differs from book');
    residual(Number.NaN, unit);
    rejected('Loan inventory differs from book');
    // Even an arbitrarily long history cannot use up a cent across the books.
    s.creditMonths = 30000;
    const half = 0.005 / model.books.length;
    residual(-half, half);
    rejected();
    residual(-unit, 0.001);
    rejected();
  });

  it('allows for an assumed book after the failure log is pruned, even with no opening filing in it', () => {
    const alder = need(FIXTURE_BANKS[0]);
    const banks = [{ ...alder, values: { ...alder.values, loanCi: 0, loanAuto: 300e6 } }, ...FIXTURE_BANKS.slice(1)];
    const { model, s, runs, line, close, plan, deliver, residual } = market('ci', banks);
    expect(s.sheet[line]).toBe(0);
    // Alder buys Cedar's $10M of C&I in a whole-bank assumption.
    const resolution = createIndustryResolution(model, null, { config: q.resolution, capital: runs.capital, loans: q.loanProducts });
    const at = 2 * model.sheet.count;
    const retained = at + model.sheet.retainedEarnings;
    s.sheet[retained] = need(s.sheet[retained]) - need(s.sheet[at + model.sheet.cash]);
    s.sheet[at + model.sheet.cash] = 0;
    s.camels.fill(2, 0, 7);
    const result = resolution.step(s, null, { month: 0, rng: null, alarm: 0, exceptionMonths: 0, exceptionDraw: null,
      fund: false, quarterEnd: false, playerUninsured: 0 });
    expect(result.closed).toMatchObject([{ bank: 2, buyer: 0, kind: 'wholeBank' }]);
    expect(s.sheet[line]).toBe(10e6);
    s.failures.length = 0;
    for (let i = 1; i <= 3; i++) close(i);
    expect(deliver(3)).toMatchObject([{ principal: 1 }]);
    const unit = 10e6 / (Number.MAX_SAFE_INTEGER + 1);
    residual(-unit, unit);
    expect(() => plan(3)).not.toThrow();
    expect(deliver(3)).toEqual([]);
    residual(-unit, 6 * unit);
    expect(() => plan(3)).toThrow('Invalid industry loan amount');
    expect(() => deliver(3)).toThrow('Invalid industry loan amount');
  });
});
