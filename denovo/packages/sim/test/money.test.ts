import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { money } from '../src/index';

describe('money', () => {
  it('converts dollars to cents, rounding half away from zero', () => {
    expect(money.fromDollars(1.005)).toBe(100); // 1.005 is 1.00499… in binary
    expect(money.fromDollars(0.125)).toBe(13);
    expect(money.fromDollars(-0.125)).toBe(-13);
    expect(money.fromDollars(30_000_000)).toBe(3_000_000_000);
    expect(money.toDollars(money.cents(12345))).toBe(123.45);
  });

  it('rounds a debit and its credit to the same magnitude', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e13 }), fc.double({ min: 0, max: 0.2, noNaN: true }), (amount, rate) => {
        const a = money.cents(amount);
        expect(money.scale(money.neg(a), rate) + money.scale(a, rate)).toBe(0);
      }),
    );
  });

  it('never produces negative zero', () => {
    expect(Object.is(money.neg(money.ZERO), 0)).toBe(true);
    expect(Object.is(money.scale(money.cents(-1), 0.1), 0)).toBe(true);
    expect(money.allocate(money.cents(-1), [1, 1]).every((p) => !Object.is(p, -0))).toBe(true);
  });

  it('refuses amounts that are not safe integers', () => {
    expect(() => money.cents(0.5)).toThrow(RangeError);
    expect(() => money.cents(2 ** 53)).toThrow(RangeError);
    expect(() => money.fromDollars(Number.NaN)).toThrow(RangeError);
  });

  it('allocates so the parts always add up to the total', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1e14, max: 1e14 }),
        fc.array(fc.double({ min: 0, max: 1e9, noNaN: true }), { minLength: 1, maxLength: 40 }).filter((w) => w.some((x) => x > 0)),
        (total, weights) => {
          const parts = money.allocate(money.cents(total), weights);
          expect(money.sum(parts)).toBe(total);
          const weightSum = weights.reduce((a, b) => a + b, 0);
          parts.forEach((part, i) => {
            const exact = (total * (weights[i] as number)) / weightSum;
            expect(Math.abs(part - exact)).toBeLessThanOrEqual(1 + Math.abs(exact) * 1e-9);
            if (weights[i] === 0) expect(part).toBe(0);
          });
        },
      ),
    );
  });

  it('allocates remainders to the largest fractions, earlier first on ties', () => {
    expect(money.allocate(money.cents(100), [1, 1, 1])).toEqual([34, 33, 33]);
    expect(money.allocate(money.cents(-100), [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(money.allocate(money.cents(10), [0, 3, 1])).toEqual([0, 8, 2]);
    expect(() => money.allocate(money.cents(10), [0, 0])).toThrow(RangeError);
  });
});
