import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { instId } from '../src/core/ids';
import {
  buildIndustryModel, createBookConditions, createIndustryMonth, createIndustryResolution, createIndustryState,
  industryCreditParts, industryFailures, LATE_SLOTS, marketRatesFromMacro, NO_CYCLE,
} from '../src/index';
import { industryLots, quarterlyLoanMarket, type BankOrders } from '../src/industry/loan-market';
import { createIndustryRuns } from '../src/industry/runs';
import { industryFixture } from './industry-fixture';
import { engine, need } from './syndication-fixture';

const c = engine.catalog;
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths, industryFixture(), industryCreditParts(q), true);
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649,
  treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411,
  treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495,
});
const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
const ci = model.books.findIndex((book) => book.id === 'ci');

function history(months: number, tightening: number) {
  const s = createIndustryState(model, rates), month = createIndustryMonth(model);
  const loanOriginations = new Float64Array(model.count * model.books.length);
  if (tightening) {
    // Only Alder's C&I volume is fixed. The other books lend at their normal paces.
    loanOriginations.fill(-1);
    loanOriginations[ci] = 6e6;
  }
  const conditions = createBookConditions(model.credit);
  conditions.cycle.fill(tightening);
  for (let i = 0; i < months; i++) {
    month.decide(s, rates, undefined, { consumer: tightening, business: tightening, commercialRealEstate: tightening });
    month.resolve(s, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: i % 3 === 2, loanOriginations, credit: { conditions } });
    expect(industryFailures(model, s)).toEqual([]);
  }
  return s;
}

// One cent requested against an existing C&I mandate, including after runoff.
function mandate(bank: number, from: number): BankOrders {
  const product = c.loans.findIndex((p) => p.id === 'ci_term');
  return { bank: instId(bank), from, expires: from + 3, cash: 0, principal: 0, perBorrower: 0, creRoom: 0, saleRoom: 1,
    orders: [{ product, book: ci, buy: 0, sell: 1, cre: false }] };
}

describe('industry inventory after a history of monthly closes', () => {
  it('reviews the other banks after Cedar runs off, with no C&I left to deliver on an earlier order', () => {
    const s = history(57, 0), before = structuredClone(s);
    const line = 2 * model.sheet.count + need(model.books[ci]).line;
    const start = (2 * model.books.length + ci) * model.buckets;
    expect(s.sheet[line]).toBeLessThan(0);
    expect(s.sheet[line]).toBeGreaterThan(-0.01);
    expect(s.loans.balance.subarray(start, start + model.buckets).every((v) => v === 0)).toBe(true);
    const plan = () => quarterlyLoanMarket(c, model, s, runs, 57, 'game', 1);
    const orders = plan();
    expect(orders.length).toBeGreaterThan(0);
    expect(orders.some((p) => p.bank === 2)).toBe(false);
    const lots = () => industryLots(c, model, s, mandate(2, 57), ci, 58, new Map());
    expect(lots()).toEqual([]);
    expect(s).toEqual(before);
    // A negative sheet beside any remaining cohort is not an extinction.
    for (const cell of [0.001, -0.001, Number.NaN, Infinity]) {
      s.loans.balance[start] = cell;
      expect(plan).toThrow();
      expect(lots).toThrow();
    }
    s.loans.balance[start] = 0;
    for (const value of [-0.01, -1, 1, Number.NaN, Infinity]) {
      s.sheet[line] = value;
      expect(plan).toThrow();
      expect(lots).toThrow();
    }
  });

  it.each([
    [306, 0.2, 'creOffice', 468193713],
    [348, 0.4, 'mortgage', 2823804153],
  ] as const)('normalizes the accumulated tier mix at month %i after tightening by %f', (months, level, id, expected) => {
    const s = history(months, level), before = structuredClone(s);
    const book = model.books.findIndex((x) => x.id === id);
    const bank = need(quarterlyLoanMarket(c, model, s, runs, months, 'game', 1).find((p) => p.bank === 0));
    const order = need(bank.orders.find((x) => x.book === book));
    expect(order.sell).toBe(expected);
    const mix = s.tierMix.subarray(book * model.tiers, (book + 1) * model.tiers);
    const sum = mix.reduce((n, x) => n + x, 0);
    expect(Math.abs(sum - 1)).toBeGreaterThan(model.tiers / 16777216);
    const offered = industryLots(c, model, s, bank, book, months, new Map());
    expect(offered.reduce((n, x) => n + x.principal, 0)).toBe(expected);
    // Open the entire book to inspect each slice, leaving only fractional cents and arrears.
    const grid = s.loans.balance.subarray(book * model.buckets, (book + 1) * model.buckets);
    const total = grid.reduce((n, x) => n + x, 0);
    const behind = s.late.subarray(book * LATE_SLOTS, (book + 1) * LATE_SLOTS).reduce((n, x) => n + x, 0);
    const current = Math.min(total, need(s.sheet[need(model.books[book]).line])) - behind;
    const sell = Math.ceil(total * 100);
    const full = { ...bank, saleRoom: sell, orders: [{ ...order, sell }] };
    const lots = industryLots(c, model, s, full, book, months, new Map());
    const face = lots.reduce((n, x) => n + x.principal, 0);
    expect(face).toBeLessThanOrEqual(Math.floor(current * 100));
    expect(current * 100 - face).toBeLessThan(lots.length);
    for (const lot of lots) {
      const share = need(grid[lot.bucket]) / total * need(mix[lot.tier]) / sum;
      expect(lot.principal).toBe(Math.floor(current * 100 * share));
    }
    const reserved = need(lots[0]);
    const claims = new Map([[reserved.cell, new Map([[reserved.tier, reserved.principal]])]]);
    expect(industryLots(c, model, s, full, book, months, claims)).toEqual(lots.slice(1));
    expect(s).toEqual(before);
  });

  it('counts a whole-bank blend even if the failure record has been pruned', () => {
    const s = createIndustryState(model, rates);
    const resolution = createIndustryResolution(model, null, { config: q.resolution, capital: runs.capital, loans: q.loanProducts });
    // Cedar loses all its cash. Alder is the only rated bidder.
    const at = 2 * model.sheet.count;
    const retained = at + model.sheet.retainedEarnings;
    s.sheet[retained] = need(s.sheet[retained]) - need(s.sheet[at + model.sheet.cash]);
    s.sheet[at + model.sheet.cash] = 0;
    s.camels.fill(2, 0, 7);
    const result = resolution.step(s, null, { month: 0, rng: null, alarm: 0, exceptionMonths: 0, exceptionDraw: null,
      fund: false, quarterEnd: false, playerUninsured: 0 });
    expect(result.closed).toMatchObject([{ bank: 2, buyer: 0, kind: 'wholeBank' }]);
    expect(industryFailures(model, s)).toEqual([]);
    s.failures.length = 0;
    const lots = () => industryLots(c, model, s, mandate(0, 0), ci, 1, new Map());
    expect(lots()).toMatchObject([{ principal: 1 }]);
    // Probe the two-write boundary on the acquired book. A third unit of error must fail.
    const mix = s.tierMix.subarray(ci * model.tiers, (ci + 1) * model.tiers);
    mix.set([0.5, 0.5 + 2 / 16777216, 0, 0, 0]);
    expect(lots()).toMatchObject([{ principal: 1 }]);
    mix[1] = 0.5 + 3 / 16777216;
    expect(lots).toThrow('Invalid tier weights');
  });

  it('does not normalize zero, malformed or inconsistent tier weights', () => {
    const s = createIndustryState(model, rates);
    const mix = s.tierMix.subarray(ci * model.tiers, (ci + 1) * model.tiers);
    const lots = () => industryLots(c, model, s, mandate(0, 0), ci, 1, new Map());
    for (const value of [0, -0.25, 0.99, 1.01, Number.NaN, Infinity]) {
      mix.fill(0);
      mix[0] = value;
      expect(lots).toThrow();
    }
    mix[0] = 1;
    expect(lots()).toMatchObject([{ principal: 1 }]);
    s.tierMix = s.tierMix.slice(0, -1);
    expect(lots).toThrow('Invalid tier weights');
  });
});
