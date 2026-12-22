import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { instId } from '../src/core/ids';
import {
  buildIndustryModel, createBookConditions, createIndustryMonth, createIndustryState,
  industryCreditParts, industryFailures, LATE_SLOTS, marketRatesFromMacro, NO_CYCLE,
} from '../src/index';
import { industryLots, quarterlyLoanMarket, type BankOrders } from '../src/industry/loan-market';
import { createIndustryRuns } from '../src/industry/runs';
import { FIXTURE_BANKS, industryFixture, type FixtureBank } from './industry-fixture';
import { engine, need } from './syndication-fixture';

const c = engine.catalog, first = need(FIXTURE_BANKS[0]);
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649,
  treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411,
  treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495,
});

// Scale dollar amounts and headcount only. In the mix panels exchange
// mortgages for C&I at par, leaving the balance sheet size unchanged.
function lender(scale: number, community: boolean, weight = scale, index = 0): FixtureBank {
  const values = { ...first.values };
  for (const [key, n] of Object.entries(first.values)) if (Math.abs(n) > 100) values[key] = n * scale;
  values.loanMortgage = weight * 300e6;
  values.loanCi = scale * 500e6 - values.loanMortgage;
  return { name: 'Runoff ' + index, community, values };
}

function panel(rows: FixtureBank[], pooled = true) {
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
    industryFixture({ banks: [...rows, first] }), industryCreditParts(q), pooled);
  const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  const s = createIndustryState(model, rates), month = createIndustryMonth(model);
  const B = model.books.length, width = model.cohortTiers * model.buckets;
  const peer = rows.length, ci = model.books.findIndex((x) => x.id === 'ci');
  const mortgage = model.books.findIndex((x) => x.id === 'mortgage');
  const conditions = createBookConditions(model.credit), loanOriginations = new Float64Array(B * model.count);
  loanOriginations[peer * B + ci] = 6e6;
  function close(i: number) {
    month.decide(s, rates, undefined, { consumer: 0, business: 0, commercialRealEstate: 0 });
    month.resolve(s, { rates, daysInMonth: 30, quarterEnd: i % 3 === 0, cycle: NO_CYCLE, loanOriginations, credit: { conditions } });
    expect(industryFailures(model, s)).toEqual([]);
  }
  function read(bank: number, book: number, state = s) {
    const bp = bank * B + book, start = bp * width;
    const line = bank * model.sheet.count + need(model.books[book]).line;
    const cells = state.loans.balance.subarray(start, start + width);
    return { bp, line, cells, start, stock: need(state.sheet[line]), total: cells.reduce((n, x) => n + x, 0) };
  }
  const review = (i: number, state = s) => quarterlyLoanMarket(c, model, state, runs, i, 'game', 1);
  function deliver(bank: number, book: number, i: number, state = s) {
    const from = i - i % 3;
    const id = need(model.books[book]).id;
    const product = c.loans.findIndex((x) => x.id === need(model.config.books[id]).product);
    const order: BankOrders = { bank: instId(bank), from, expires: from + 3, cash: 0, principal: 0,
      perBorrower: 0, saleRoom: 1, creRoom: 0, orders: [{ book, product, sell: 1, buy: 0, cre: false }] };
    return industryLots(c, model, state, order, book, i, new Map());
  }
  return { s, model, peer, ci, mortgage, runs, close, read, review, deliver };
}

const scales = [512, 750, 1000, 1360, 1410, 1540, 1550, 1600, 1800, 1890, 1930, 2000, 2080, 2100, 2120, 2210,
  2260, 2300, 2410, 2430, 2500, 2540, 2580, 2600, 2680, 2700, 2750, 2760, 2840, 2960, 3000, 3130, 3240, 3290,
  3470, 3600, 3720, 3810, 3940, 4096];
const mix = [1200, 1500, 1700, 1810, 2000, 2100, 2180, 2200, 2360, 2400, 2675, 2710, 2760, 2890, 2900,
  3100, 3120, 3200, 3300, 3360, 3400, 3520, 3600, 3700, 3810, 3990, 4000, 4100, 4200, 4420];

describe('bank-wide loan runoff', () => {
  it.each([
    { name: 'community', rows: [lender(5520, true)], pooled: true, failures: 3 },
    { name: 'noncommunity', rows: [lender(5520, false)], pooled: true, failures: 3 },
    { name: 'scaled', rows: scales.map((v, i) => lender(v, false, v, i)), pooled: true, failures: 1 },
    ...[true, false].map((pooled) => ({ name: pooled ? 'pooled mix' : 'tiered mix', pooled,
      rows: mix.map((v, i) => lender(3000, false, v, i)), failures: 0 })),
  ])('keeps the producing peer through 600 closes in the $name panel', ({ rows, pooled, failures }) => {
    const { s, model, peer, ci, mortgage, runs, close, read, review, deliver } = panel(rows, pooled);
    expect(industryFailures(model, s)).toEqual([]);
    expect(deliver(0, mortgage, 0)).toMatchObject([{ principal: 1 }]);
    review(0);
    let quarters = 0, crossed = 0, sales = 0;
    for (let i = 1; i <= 600; i++) {
      close(i);
      if (i % 3) continue;
      const snapshot = [345, 348, 351, 600].includes(i) ? structuredClone(s) : null;
      const orders = review(i);
      quarters++;
      for (let b = 0; b < peer; b++) {
        const { stock, total, bp } = read(b, mortgage);
        if (stock < 0 || i === 600) expect(deliver(b, mortgage, i)).toEqual([]);
        if (stock >= 0 || total === 0 || (total - stock) * model.books.length < 0.01) continue;
        crossed++;
        expect(s.allowance[bp]).toBe(0);
        expect(runs.capital.measure(s, b).category).toBe('wellCapitalized');
        let combined = 0;
        for (let book = 0; book < model.books.length; book++) {
          const row = read(b, book);
          if (row.stock <= 0 || row.total === 0) combined += Math.abs(row.stock - row.total);
        }
        expect(combined).toBeLessThan(0.01);
        if (i === 345) {
          expect(total - stock).toBe(b === 0 ? 0.0006313858015392711 : 0.0004040841476110854);
          expect(combined).toBeGreaterThan(total - stock);
        }
      }
      const plan = orders.find((p) => p.bank === peer);
      if (i >= 345) {
        const bank = need(plan), sale = need(bank.orders.find((o) => o.book === ci));
        expect(sale.sell).toBeGreaterThan(0);
        expect(sale.sell).toBeLessThanOrEqual(bank.saleRoom);
        const lots = industryLots(c, model, s, bank, ci, i, new Map());
        expect(lots.reduce((n, x) => n + x.principal, 0)).toBe(sale.sell);
        if ((failures === 3 && i <= 351) || (failures === 1 && i === 345)) {
          expect(sale.sell).toBe([3126940907, 3126945814, 3126950322][(i - 345) / 3]);
        }
        sales++;
      }
      if (snapshot) {
        expect(s).toEqual(snapshot);
        snapshot.marketed.fill(i, 0, peer);
        expect(review(i, snapshot)).toEqual([plan]);
      }
    }
    expect({ quarters, crossed, sales }).toEqual({ quarters: 200, crossed: failures, sales: 86 });
  });

  it('adds empty and surviving gaps without netting, separately for each bank', () => {
    const { s, model, peer, ci, mortgage, close, read, review, deliver } = panel([lender(5520, false)]);
    for (let i = 1; i <= 345; i++) close(i);
    const expectedPeer = need(review(345).find((o) => o.bank === peer));
    // Isolate two books on copies. Either filing alone supports the test
    // amounts at this scale. Only the combined monetary check binds.
    function sample(stock: number, cell: number, empty: number) {
      const copy = structuredClone(s);
      model.books.forEach((_, book) => {
        const row = read(0, book, copy);
        const value = book === mortgage ? stock : book === ci ? empty : 0;
        copy.sheet[model.sheet.cash] = need(copy.sheet[model.sheet.cash]) + row.stock - value - need(copy.allowance[row.bp]);
        copy.sheet[row.line] = value;
        row.cells.fill(0);
        if (book === mortgage) row.cells[0] = cell;
        copy.late.fill(0, row.bp * LATE_SLOTS, (row.bp + 1) * LATE_SLOTS);
        copy.allowance[row.bp] = 0;
      });
      copy.sheet[model.sheet.allowance] = 0;
      return copy;
    }
    function rejected(copy: typeof s) {
      expect(() => review(345, copy)).toThrow();
      for (const book of [ci, mortgage]) expect(() => deliver(0, book, 345, copy)).toThrow();
      expect(deliver(peer, ci, 345, copy)).toMatchObject([{ principal: 1 }]);
    }
    for (const sign of [-1, 1]) {
      const below = sample(-0.0025, 0.0025, sign * (0.005 - Number.EPSILON));
      expect(industryFailures(model, below)).toEqual([]);
      const before = structuredClone(below);
      expect(review(345, below)).toEqual([expectedPeer]);
      for (const book of [ci, mortgage]) expect(deliver(0, book, 345, below)).toEqual([]);
      expect(below).toEqual(before);
      rejected(sample(-0.0025, 0.0025, sign * 0.005));
      rejected(sample(-0.0025, 0.0025, sign * (0.005 + Number.EPSILON)));
      rejected(sample(-0.005, 0, sign * 0.005));
      rejected(sample(0, 0, sign * 0.01));
    }
    // Delivery at 11a can see this month's completed credit pass.
    expect(deliver(0, mortgage, 344)).toEqual([]);
    expect(() => deliver(0, mortgage, 343)).toThrow();
    const row = read(0, mortgage);
    for (const invalid of [0, -1, Number.NaN, Infinity, 362]) {
      const copy = structuredClone(s);
      copy.loans.remTerm[row.start] = invalid;
      rejected(copy);
    }
    for (const invalid of [1, -1, Number.NaN, Infinity]) {
      const copy = structuredClone(s);
      copy.allowance[row.bp] = invalid;
      rejected(copy);
    }
    for (const invalid of [-Number.MIN_VALUE, Number.NaN, Infinity, 1]) rejected(sample(-0.0025, invalid, 0));
    rejected(sample(-0.0025, 0.0025, Number.NaN));
  });

  it('checks the scale of empty books even when their combined gap is below one cent', () => {
    const { s, ci, read, close, review, deliver } = panel([first]);
    for (let i = 1; i <= 60; i++) close(i);
    const row = read(0, ci);
    for (const n of [-0.001, 0.001]) {
      const copy = structuredClone(s);
      copy.sheet[row.line] = n;
      copy.loans.balance.fill(0, row.start, row.start + row.cells.length);
      copy.allowance[row.bp] = 0;
      expect(() => review(60, copy)).toThrow();
      expect(() => deliver(0, ci, 60, copy)).toThrow();
    }
  });
});
