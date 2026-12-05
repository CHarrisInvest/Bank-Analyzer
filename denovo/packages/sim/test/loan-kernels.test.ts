import { cohortsConfig } from '@denovo/config';
import { SEASONING_BUCKETS } from '@denovo/data-schema';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accrueOnAverage,
  ageSeasoning,
  beginMonth,
  cellIndex,
  createLoanFlows,
  createLoanGrid,
  createLoanProductParams,
  loanTotals,
  originate,
  reprice,
  rollVintages,
  rowIndex,
  runoff,
  scheduledPrincipalShare,
  smmFromCpr,
  type BucketScheme,
  type LoanGrid,
} from '../src/index';

const SEASONING: BucketScheme = { kind: 'seasoning', widthsMonths: [6, 6, 12, 12, 24] };

function sum(a: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] as number;
  return s;
}

function weighted(grid: LoanGrid, field: Float32Array): number {
  let s = 0;
  for (let i = 0; i < grid.cells; i++) s += (grid.balance[i] as number) * (field[i] as number);
  return s;
}

/** One product, one tier: books `amount` as a single origination. */
function book(grid: LoanGrid, amount: number, coupon: number, term: number, spread = 0): void {
  const flows = createLoanFlows(grid);
  originate(grid, Float64Array.of(amount), Float64Array.of(coupon), Float64Array.of(spread), Float64Array.of(term), flows);
}

describe('cohort config', () => {
  it('matches the seasoning buckets the bank seeds were built with', () => {
    const widths = SEASONING_BUCKETS.slice(0, -1).map((b) => ((b.toQuarter as number) - b.fromQuarter + 1) * 3);
    expect(cohortsConfig.aiSeasoningBucketMonths).toEqual(widths);
    expect(SEASONING_BUCKETS[SEASONING_BUCKETS.length - 1]?.toQuarter).toBeNull();
  });
});

describe('level-payment schedule', () => {
  it('keeps the payment constant and repays in exactly the term', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.25, noNaN: true }), fc.integer({ min: 2, max: 360 }), (rate, term) => {
        let balance = 1;
        const first = scheduledPrincipalShare(rate, term) + rate / 12;
        for (let left = term; left >= 1; left--) {
          const principal = balance * scheduledPrincipalShare(rate, left);
          expect(principal + (balance * rate) / 12).toBeCloseTo(first, 9);
          balance -= principal;
        }
        expect(Math.abs(balance)).toBeLessThan(1e-9);
      }),
    );
  });

  it('matches a known mortgage payment', () => {
    // $300,000 at 6% for 360 months pays $1,798.65 a month.
    const payment = 300_000 * (scheduledPrincipalShare(0.06, 360) + 0.06 / 12);
    expect(payment).toBeCloseTo(1798.65, 2);
  });

  it('converts an annual prepayment rate to a monthly one', () => {
    expect(smmFromCpr(0)).toBe(0);
    expect(1 - Math.pow(1 - smmFromCpr(0.2), 12)).toBeCloseTo(0.2, 12);
  });
});

describe('runoff', () => {
  it('repays a player vintage to exactly zero over its term, in whole cents', () => {
    const grid = createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: { kind: 'vintage', quarters: 40 }, quantized: true });
    const flows = createLoanFlows(grid);
    const params = createLoanProductParams(1);
    const term = 60;
    let repaid = 0;
    for (let month = 0; month <= term; month++) {
      beginMonth(grid, flows);
      if (month > 0 && month % 3 === 0) rollVintages(grid);
      if (month === 0) originate(grid, Float64Array.of(2_500_000_00), Float64Array.of(0.0725), Float64Array.of(0), Float64Array.of(term), flows);
      runoff(grid, params, flows);
      if (month === 0) expect(flows.scheduled[0]).toBe(0); // nothing is due in the month a loan is booked
      expect(Number.isInteger(flows.scheduled[0])).toBe(true);
      repaid += flows.scheduled[0] as number;
      if (month < term) expect(sum(grid.balance)).toBeGreaterThan(0);
    }
    expect(sum(grid.balance)).toBe(0);
    expect(repaid).toBe(2_500_000_00);
  });

  it('conserves principal: begin + originated − scheduled − prepaid = end, by bank and product', () => {
    const shape = fc.record({
      banks: fc.integer({ min: 1, max: 3 }),
      products: fc.integer({ min: 1, max: 3 }),
      tiers: fc.integer({ min: 1, max: 3 }),
      quantized: fc.boolean(),
      seed: fc.integer({ min: 1, max: 1e6 }),
    });
    fc.assert(
      fc.property(shape, ({ banks, products, tiers, quantized, seed }) => {
        const grid = createLoanGrid({ banks, products, tiers, scheme: SEASONING, quantized });
        const flows = createLoanFlows(grid);
        const params = createLoanProductParams(products);
        let x = seed;
        const next = () => (x = (x * 48271) % 2147483647) / 2147483647;
        for (let p = 0; p < products; p++) params.smm[p] = next() * 0.05;
        for (let i = 0; i < grid.cells; i++) {
          if (next() < 0.3) continue;
          grid.balance[i] = quantized ? Math.round(next() * 1e9) : next() * 1e7;
          grid.coupon[i] = next() * 0.12;
          grid.remTerm[i] = 1 + Math.floor(next() * 360);
        }
        const volume = Float64Array.from({ length: grid.rows }, () => (next() < 0.5 ? 0 : quantized ? Math.round(next() * 1e8) : next() * 1e6));
        const rate = new Float64Array(grid.rows).fill(0.07);
        const before = new Float64Array(banks * products);
        const after = new Float64Array(banks * products);
        const w = new Float64Array(banks * products);

        beginMonth(grid, flows);
        loanTotals(grid, before, w);
        originate(grid, volume, rate, rate, new Float64Array(products).fill(60), flows);
        const bucket0 = Array.from({ length: grid.rows }, (_, row) => grid.balance[row * grid.buckets] as number);
        runoff(grid, params, flows);
        ageSeasoning(grid);
        loanTotals(grid, after, w);

        for (let bp = 0; bp < banks * products; bp++) {
          const expected = (before[bp] as number) + (flows.originated[bp] as number) - (flows.scheduled[bp] as number) - (flows.prepaid[bp] as number);
          if (quantized) expect(after[bp]).toBe(expected);
          else expect(Math.abs((after[bp] as number) - expected)).toBeLessThan(1e-6);
        }
        for (let i = 0; i < grid.cells; i++) {
          expect(grid.balance[i]).toBeGreaterThanOrEqual(0);
          if (quantized) expect(Number.isInteger(grid.balance[i])).toBe(true);
        }
        // This month's originations neither pay down nor age.
        for (let row = 0; row < grid.rows; row++) {
          expect(grid.balance[row * grid.buckets]).toBeGreaterThanOrEqual(volume[row] as number);
          expect(grid.balance[row * grid.buckets]).toBeLessThanOrEqual(bucket0[row] as number);
        }
      }),
    );
  });

  it('pays off a cell in its last month and prepays at the monthly rate', () => {
    const grid = createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: SEASONING, quantized: false });
    const flows = createLoanFlows(grid);
    const params = createLoanProductParams(1);
    params.smm[0] = 0.02;
    grid.balance.set([1000, 500]);
    grid.coupon.fill(0.06);
    grid.remTerm.set([1, 120]);
    runoff(grid, params, flows);
    expect(grid.balance[0]).toBe(0);
    const scheduled = 500 * scheduledPrincipalShare(grid.coupon[1] as number, 120);
    expect(grid.balance[1]).toBeCloseTo(500 - scheduled - (500 - scheduled) * 0.02, 9);
    expect(flows.scheduled[0]).toBeCloseTo(1000 + scheduled, 9);
    expect(grid.remTerm[1]).toBe(119);
    expect(grid.remTerm[0]).toBe(1);
  });
});

describe('originate and reprice', () => {
  it('blends coupon and term by balance', () => {
    const grid = createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: SEASONING, quantized: false });
    book(grid, 100, 0.05, 60);
    book(grid, 300, 0.07, 120);
    expect(grid.balance[0]).toBe(400);
    expect(grid.coupon[0]).toBeCloseTo(0.065, 6);
    expect(grid.remTerm[0]).toBeCloseTo((61 + 3 * 121) / 4, 4);
    expect(grid.fresh[0]).toBe(400);
  });

  it('resets floating products to index plus spread and leaves fixed ones alone', () => {
    const grid = createLoanGrid({ banks: 2, products: 2, tiers: 1, scheme: SEASONING, quantized: false });
    const params = createLoanProductParams(2);
    params.floating[1] = 1;
    params.indexRate.set([0.09, 0.0675]);
    for (let b = 0; b < 2; b++) {
      for (let p = 0; p < 2; p++) {
        const i = cellIndex(grid, b, p, 0, 2);
        grid.balance[i] = 100;
        grid.coupon[i] = 0.05;
        grid.spread[i] = 0.005 * (b + 1);
      }
    }
    reprice(grid, params);
    expect(grid.coupon[cellIndex(grid, 0, 0, 0, 2)]).toBeCloseTo(0.05, 7);
    expect(grid.coupon[cellIndex(grid, 1, 0, 0, 2)]).toBeCloseTo(0.05, 7);
    expect(grid.coupon[cellIndex(grid, 0, 1, 0, 2)]).toBeCloseTo(0.0725, 7);
    expect(grid.coupon[cellIndex(grid, 1, 1, 0, 2)]).toBeCloseTo(0.0775, 7);
  });
});

describe('aging', () => {
  it('moves 1/width of each seasoning bucket on, conserving balance and weighted coupon', () => {
    const grid = createLoanGrid({ banks: 1, products: 1, tiers: 2, scheme: SEASONING, quantized: false });
    for (let i = 0; i < grid.cells; i++) {
      grid.balance[i] = 1000 + 37 * i;
      grid.coupon[i] = 0.04 + 0.003 * i;
      grid.remTerm[i] = 300 - 10 * i;
    }
    const before = { balance: sum(grid.balance), coupon: weighted(grid, grid.coupon), term: weighted(grid, grid.remTerm) };
    const first = grid.balance[0] as number;
    ageSeasoning(grid);
    expect(grid.balance[0]).toBeCloseTo(first * (5 / 6), 9);
    expect(sum(grid.balance)).toBeCloseTo(before.balance, 6);
    expect(weighted(grid, grid.coupon) / before.coupon).toBeCloseTo(1, 6);
    expect(weighted(grid, grid.remTerm) / before.term).toBeCloseTo(1, 6);
  });

  it('keeps a cohort in a bucket for its width on average, and never ages new loans', () => {
    const grid = createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: SEASONING, quantized: false });
    book(grid, 1000, 0.06, 360);
    ageSeasoning(grid);
    expect(grid.balance[0]).toBe(1000);
    grid.fresh.fill(0);
    let monthsInBucket0 = 0;
    for (let month = 0; month < 400; month++) {
      monthsInBucket0 += (grid.balance[0] as number) / 1000;
      ageSeasoning(grid);
    }
    expect(monthsInBucket0).toBeCloseTo(6, 6);
    expect(sum(grid.balance)).toBeCloseTo(1000, 9);
    expect(grid.balance[5]).toBeGreaterThan(900);
  });

  it('rolls vintages a quarter, merging the oldest into the seasoned bucket', () => {
    const grid = createLoanGrid({ banks: 1, products: 1, tiers: 2, scheme: { kind: 'vintage', quarters: 3 }, quantized: true });
    // Tier 0: buckets hold 100, 200, 300 and a seasoned 400. Tier 1 stays empty except bucket 0.
    grid.balance.set([100, 200, 300, 400, 50, 0, 0, 0]);
    grid.coupon.set([0.05, 0.06, 0.07, 0.08, 0.09, 0, 0, 0]);
    grid.remTerm.set([60, 57, 54, 20, 12, 0, 0, 0]);
    rollVintages(grid);
    expect([...grid.balance]).toEqual([0, 100, 200, 700, 0, 50, 0, 0]);
    expect(grid.coupon[1]).toBeCloseTo(0.05, 7);
    expect(grid.coupon[2]).toBeCloseTo(0.06, 7);
    expect(grid.coupon[3]).toBeCloseTo((300 * 0.07 + 400 * 0.08) / 700, 7);
    expect(grid.remTerm[3]).toBeCloseTo((300 * 54 + 400 * 20) / 700, 4);
    expect(grid.coupon[5]).toBeCloseTo(0.09, 7);
    expect(grid.remTerm[0]).toBe(0);
  });

  it('refuses the wrong aging for a grid', () => {
    const vintage = createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: { kind: 'vintage', quarters: 4 }, quantized: true });
    const seasoning = createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: SEASONING, quantized: false });
    expect(() => ageSeasoning(vintage)).toThrow(TypeError);
    expect(() => rollVintages(seasoning)).toThrow(TypeError);
  });
});

describe('totals and accrual', () => {
  it('totals balance and balance × coupon by bank and product', () => {
    const grid = createLoanGrid({ banks: 2, products: 2, tiers: 2, scheme: SEASONING, quantized: false });
    grid.balance[cellIndex(grid, 1, 0, 0, 0)] = 100;
    grid.coupon[cellIndex(grid, 1, 0, 0, 0)] = 0.05;
    grid.balance[cellIndex(grid, 1, 0, 1, 5)] = 300;
    grid.coupon[cellIndex(grid, 1, 0, 1, 5)] = 0.07;
    const balance = new Float64Array(4);
    const w = new Float64Array(4);
    loanTotals(grid, balance, w);
    expect([...balance]).toEqual([0, 0, 400, 0]);
    expect(w[2]).toBeCloseTo(26, 5);
    expect(rowIndex(grid, 1, 0, 1)).toBe(5);
  });

  it('accrues on the average of the opening and closing balance', () => {
    const out = new Float64Array(2);
    // $1,000,000 at 6% all month, and a balance that doubles from $500,000 at 4%.
    accrueOnAverage(Float64Array.of(60_000, 20_000), Float64Array.of(60_000, 40_000), 31, 365, false, out);
    expect(out[0]).toBeCloseTo((1_000_000 * 0.06 * 31) / 365, 9);
    expect(out[1]).toBeCloseTo((750_000 * 0.04 * 31) / 365, 9);
    accrueOnAverage(Float64Array.of(60_000_00, 0), Float64Array.of(60_000_00, 0), 31, 365, true, out);
    expect(out[0]).toBe(509589);
  });
});

describe('grid construction', () => {
  it('sizes the arrays from the shape and rejects bad shapes', () => {
    const grid = createLoanGrid({ banks: 3, products: 4, tiers: 5, scheme: SEASONING, quantized: false });
    expect(grid.buckets).toBe(6);
    expect(grid.rows).toBe(60);
    expect(grid.balance.length).toBe(360);
    expect(createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: { kind: 'vintage', quarters: cohortsConfig.playerVintageQuarters }, quantized: true }).buckets).toBe(41);
    expect(() => createLoanGrid({ banks: 0, products: 1, tiers: 1, scheme: SEASONING, quantized: false })).toThrow(RangeError);
    expect(() => createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: { kind: 'seasoning', widthsMonths: [] }, quantized: false })).toThrow(RangeError);
    expect(() => createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: { kind: 'vintage', quarters: 0 }, quantized: true })).toThrow(RangeError);
  });
});
