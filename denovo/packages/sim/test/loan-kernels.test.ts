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
  createVintageRules,
  loanTotals,
  matureBalloons,
  originate,
  reprice,
  rollVintages,
  rowIndex,
  runoff,
  scheduledPrincipalShare,
  setRatesAgain,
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

describe('rates and terms over a loan’s life', () => {
  const VINTAGE: BucketScheme = { kind: 'vintage', quarters: 12 };
  /** Puts a cohort in a cell and returns the cell. */
  const put = (grid: LoanGrid, product: number, bucket: number, balance: number, coupon: number, spread = 0, term = 120): number => {
    const i = cellIndex(grid, 0, product, 0, bucket);
    grid.balance[i] = balance;
    grid.coupon[i] = coupon;
    grid.spread[i] = spread;
    grid.remTerm[i] = term;
    if (grid.firstCoupon) grid.firstCoupon[i] = coupon;
    return i;
  };

  it('sets the rate again on loans leaving a product’s reset bucket, and on a share of its oldest each month', () => {
    const grid = createLoanGrid({ banks: 1, products: 2, tiers: 1, scheme: SEASONING, quantized: false });
    // Product 0 resets five years on, as loans leave the bucket that ends there, and every five years after; product 1 never.
    const cells = [0, 1].map((p) => [put(grid, p, 4, 2400, 0.04, 0.01), put(grid, p, 5, 2400, 0.04, 0.01)] as const);
    const resets = { fromBucket: Int8Array.of(4, -1), share: Float64Array.of(1, 1), openShare: Float64Array.of(1 / 60, 1 / 60), coupon: Float64Array.of(0.07, 0.07), spread: Float64Array.of(0.04, 0.04) };
    ageSeasoning(grid, resets);
    // A sixtieth of the oldest came up for their rate; then the 100 that turned five joined them at the new rate.
    const oldest = 0.04 + 0.03 / 60;
    expect(grid.balance[cells[0]?.[1] as number]).toBeCloseTo(2500, 9);
    expect(grid.coupon[cells[0]?.[1] as number]).toBeCloseTo((2400 * oldest + 100 * 0.07) / 2500, 6);
    expect(grid.spread[cells[0]?.[1] as number]).toBeCloseTo((2400 * (0.01 + 0.03 / 60) + 100 * 0.04) / 2500, 6);
    // Loans short of the age keep their rate, and so does every loan of a product that does not reset.
    expect(grid.coupon[cells[0]?.[0] as number]).toBeCloseTo(0.04, 6);
    expect(grid.coupon[cells[1]?.[1] as number]).toBeCloseTo(0.04, 6);
    expect(grid.spread[cells[1]?.[1] as number]).toBeCloseTo(0.01, 6);

    // Where half the loans reset, the loans turning five take the new rate by half.
    const half = createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: SEASONING, quantized: false });
    put(half, 0, 4, 2400, 0.04);
    ageSeasoning(half, { fromBucket: Int8Array.of(4), share: Float64Array.of(0.5), openShare: Float64Array.of(0), coupon: Float64Array.of(0.07), spread: Float64Array.of(0) });
    expect(half.coupon[cellIndex(half, 0, 0, 0, 5)]).toBeCloseTo(0.055, 6);
  });

  it('sets a fixed rate again at its cohort’s own spread, and a hybrid at its margin within its caps', () => {
    const grid = createLoanGrid({ banks: 1, products: 2, tiers: 1, scheme: VINTAGE, quantized: true });
    const rules = createVintageRules(grid);
    // Product 0 is fixed for two years at a time. Product 1 is fixed for a year, then set each year at its index plus 2.5%,
    // by no more than two points at a time and never more than five over the rate it was made at.
    rules.firstResetQuarter.set([8, 4]);
    rules.resetEveryQuarters.set([8, 4]);
    rules.keepsSpread.set([1, 0]);
    rules.margin.set([0, 0.025]);
    rules.periodicCap[1] = 0.02;
    rules.lifetimeCap[1] = 0.05;
    rules.resetIndex.set([0.05, 0.06]);
    const params = createLoanProductParams(2);
    const due = put(grid, 0, 8, 100_000, 0.04, 0.02);
    const notYet = put(grid, 0, 7, 100_000, 0.04, 0.02);
    const seasoned = put(grid, 0, 12, 100_000, 0.04, 0.02);
    const first = put(grid, 1, 4, 100_000, 0.05);
    const between = put(grid, 1, 5, 100_000, 0.05);
    const second = put(grid, 1, 8, 100_000, 0.05);
    const old = put(grid, 1, 12, 100_000, 0.05);
    setRatesAgain(grid, rules, params);
    // The fixed rate that resets: the 5% index plus the 2% its cohort was made at over it.
    expect(grid.coupon[due]).toBeCloseTo(0.07, 6);
    expect(grid.coupon[notYet]).toBeCloseTo(0.04, 6);
    // The loans older than the grid tracks stand at every point of their two years: an eighth of them come up each quarter.
    expect(grid.coupon[seasoned]).toBeCloseTo(0.04 + 0.03 / 8, 6);
    // The hybrid would go to 8.5%, and may move two points.
    expect(grid.coupon[first]).toBeCloseTo(0.07, 6);
    expect(grid.coupon[second]).toBeCloseTo(0.07, 6);
    expect(grid.coupon[between]).toBeCloseTo(0.05, 6);
    expect(grid.coupon[old]).toBeCloseTo(0.05 + 0.02 / 4, 6);
    // A year on it reaches 8.5%; then the index jumps and the lifetime cap holds it at five points over where it began.
    setRatesAgain(grid, rules, params);
    expect(grid.coupon[first]).toBeCloseTo(0.085, 6);
    rules.resetIndex[1] = 0.12;
    setRatesAgain(grid, rules, params);
    expect(grid.coupon[first]).toBeCloseTo(0.1, 6);
    // And down by no more than two points at a time, to no less than the product's floor.
    rules.resetIndex[1] = 0.01;
    params.floorRate[1] = 0.07;
    setRatesAgain(grid, rules, params);
    expect(grid.coupon[first]).toBeCloseTo(0.08, 6);
    setRatesAgain(grid, rules, params);
    expect(grid.coupon[first]).toBeCloseTo(0.07, 6);
    // Nothing here moves a balance.
    expect(sum(grid.balance)).toBe(700_000);
    expect(() => setRatesAgain(createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: SEASONING, quantized: false }), rules, params)).toThrow(/vintage grid/);
  });

  it('pays off a balloon at its maturity, but for the share refinanced at the bank’s quote', () => {
    const grid = createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: VINTAGE, quantized: true });
    const rules = createVintageRules(grid);
    rules.balloonQuarter[0] = 8;
    rules.refinancedShare[0] = 0.6;
    const due = put(grid, 0, 8, 1_000_001, 0.04, 0.01, 216);
    const younger = put(grid, 0, 7, 500_000, 0.045, 0.01, 219);
    const flows = createLoanFlows(grid);
    matureBalloons(grid, rules, Float64Array.of(0.075), Float64Array.of(0.03), flows);
    // Whole cents: 600,001 stay, as a loan of this quarter at the quote, amortizing over what was left of the schedule.
    expect(flows.matured[0]).toBe(400_000);
    expect(grid.balance[due]).toBe(0);
    const made = cellIndex(grid, 0, 0, 0, 0);
    expect(grid.balance[made]).toBe(600_001);
    expect(grid.coupon[made]).toBeCloseTo(0.075, 6);
    expect(grid.spread[made]).toBeCloseTo(0.03, 6);
    expect(grid.remTerm[made]).toBe(216);
    expect(grid.firstCoupon?.[made]).toBeCloseTo(0.075, 6);
    // A loan short of its maturity is left alone, and nothing is lost.
    expect(grid.balance[younger]).toBe(500_000);
    expect(sum(grid.balance) + (flows.matured[0] as number)).toBe(1_500_001);
  });

  it('collects no scheduled principal in the interest-only years, and starts the amortization after them', () => {
    const grid = createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: { kind: 'vintage', quarters: 8 }, quantized: false });
    const params = createLoanProductParams(1);
    params.interestOnlyBuckets[0] = 4;
    params.smm[0] = 0.01;
    const drawing = put(grid, 0, 2, 1000, 0.06);
    const repaying = put(grid, 0, 5, 1000, 0.06);
    const flows = createLoanFlows(grid);
    runoff(grid, params, flows);
    // Still interest only: a prepayment, and nothing by schedule; the months to amortize over have not begun to count down.
    expect(grid.balance[drawing]).toBeCloseTo(990, 9);
    expect(grid.remTerm[drawing]).toBe(120);
    const scheduled = 1000 * scheduledPrincipalShare(0.06, 120);
    // (The coupon is kept in single precision.)
    expect(grid.balance[repaying]).toBeCloseTo(1000 - scheduled - (1000 - scheduled) * 0.01, 6);
    expect(grid.remTerm[repaying]).toBe(119);
    expect(flows.scheduled[0]).toBeCloseTo(scheduled, 6);
  });

  it('keeps the rate each vintage was made at, on a vintage grid only', () => {
    const grid = createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: { kind: 'vintage', quarters: 3 }, quantized: true });
    book(grid, 300_000, 0.05, 60);
    book(grid, 100_000, 0.07, 60);
    expect(grid.firstCoupon?.[0]).toBeCloseTo(0.055, 6);
    // A rate set again leaves it; a roll carries it along with the cohort.
    grid.coupon[0] = 0.09;
    rollVintages(grid);
    expect(grid.firstCoupon?.[1]).toBeCloseTo(0.055, 6);
    expect(grid.firstCoupon?.[0]).toBe(0);
    expect(createLoanGrid({ banks: 1, products: 1, tiers: 1, scheme: SEASONING, quantized: false }).firstCoupon).toBeUndefined();
  });
});
