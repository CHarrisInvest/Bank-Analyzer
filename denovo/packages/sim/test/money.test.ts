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

  it('apportions whole cents in place, in proportion, and never takes more than a balance', () => {
    const out = [0, 0, 0, 10];
    expect(money.apportion(100, [1, 1, 1], 0, 3, out, 0)).toBe(0);
    expect(out).toEqual([34, 33, 33, 10]);
    // From the second cell on, taken off, with the balances as the cap.
    const held = [0, 5, 0, 3, 2];
    expect(money.apportion(9, held, 1, 4, held, 1, -1, true)).toBe(0);
    expect(held).toEqual([0, 1, 0, 0, 0]);
    // Nothing to share it among, and more than there is.
    expect(money.apportion(7, [0, 0], 0, 2, [0, 0], 0)).toBe(7);
    const all = [4, 6];
    expect(money.apportion(15, all, 0, 2, all, 0, -1, true)).toBe(5);
    expect(all).toEqual([0, 0]);
    expect(money.apportion(0, [1], 0, 1, [0], 0)).toBe(0);
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 1e13 }), { minLength: 1, maxLength: 9 }), fc.double({ min: 0, max: 1, noNaN: true }), fc.boolean(), (balances, share, capped) => {
        const total = balances.reduce((a, b) => a + b, 0);
        const amount = Math.floor(total * share);
        const parts = balances.map(() => 0);
        const left = money.apportion(amount, balances, 0, balances.length, parts, 0, 1, capped);
        expect(left).toBe(total > 0 ? 0 : amount);
        if (total === 0) return;
        expect(parts.reduce((a, b) => a + b, 0)).toBe(amount);
        parts.forEach((part, i) => {
          expect(Number.isSafeInteger(part) && part >= 0).toBe(true);
          expect(Math.abs(part - amount * ((balances[i] as number) / total))).toBeLessThanOrEqual(1.01);
          if (capped) expect(part).toBeLessThanOrEqual(balances[i] as number);
          if (balances[i] === 0) expect(part).toBe(0);
        });
      }),
    );
  });
});
