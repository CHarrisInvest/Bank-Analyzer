import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { dmath } from '../src/index';

const close = (actual: number, expected: number, tolerance = 4e-15) => {
  if (expected === 0) expect(Math.abs(actual)).toBeLessThan(1e-300);
  else expect(Math.abs(actual / expected - 1)).toBeLessThan(tolerance);
};
const real = (min: number, max: number) => fc.double({ min, max, noNaN: true });

describe('engine-independent math', () => {
  it('matches the platform functions to a few units in the last place', () => {
    fc.assert(fc.property(real(-700, 700), (x) => close(dmath.exp(x), Math.exp(x))));
    fc.assert(fc.property(real(1e-300, 1e300), (x) => void expect(Math.abs(dmath.log(x) - Math.log(x))).toBeLessThan(4e-15 * Math.max(1e-2, Math.abs(Math.log(x))))));
    fc.assert(fc.property(real(0.5, 2), (x) => void expect(Math.abs(dmath.log(x) - Math.log(x))).toBeLessThan(3e-16)));
    fc.assert(fc.property(real(-0.99, 50), (x) => void (x === 0 ? expect(dmath.log1p(x)).toBe(x) : close(dmath.log1p(x), Math.log1p(x)))));
    fc.assert(fc.property(real(-1e-3, 1e-3), (x) => void (x === 0 ? expect(dmath.expm1(x)).toBe(x) : close(dmath.expm1(x), Math.expm1(x)))));
    fc.assert(fc.property(real(-30, 30), (x) => void (Math.abs(x) < 1e-300 ? true : close(dmath.expm1(x), Math.expm1(x), 2e-14))));
    fc.assert(fc.property(real(0.01, 100), real(-60, 60), (a, b) => close(dmath.pow(a, b), Math.pow(a, b), 1e-13)));
  });

  it('preserves both exact scaling steps across the complete exp range', () => {
    // Exercise even and odd splits, including the normal/subnormal boundary.
    for (let k = -1075; k <= 1024; k++) {
      const x = k * Math.LN2 + (k === 1024 ? -0.1 : 0.1);
      const remainder = x - k * 6.93147180369123816490e-1 - k * 1.90821492927058770002e-10;
      const low = Math.floor(k / 2);
      const expected = (1 + dmath.expm1(remainder)) * 2 ** low * 2 ** (k - low);
      expect(dmath.exp(x)).toBe(expected);
    }
  });

  it('handles the edges', () => {
    expect(dmath.exp(0)).toBe(1);
    expect(dmath.exp(Infinity)).toBe(Infinity);
    expect(dmath.exp(-Infinity)).toBe(0);
    expect(dmath.exp(710)).toBe(Infinity);
    expect(dmath.exp(-746)).toBe(0);
    expect(dmath.exp(NaN)).toBeNaN();
    close(dmath.exp(709.7), Math.exp(709.7));
    close(dmath.exp(-740), Math.exp(-740), 1e-9); // subnormal: few bits to compare
    expect(dmath.log(1)).toBe(0);
    expect(dmath.log(0)).toBe(-Infinity);
    expect(dmath.log(-1)).toBeNaN();
    expect(dmath.log(Infinity)).toBe(Infinity);
    close(dmath.log(5e-324), Math.log(5e-324));
    close(dmath.log(Number.MAX_VALUE), Math.log(Number.MAX_VALUE));
    expect(dmath.log1p(-1)).toBe(-Infinity);
    expect(dmath.log1p(-2)).toBeNaN();
    expect(dmath.log1p(5e-324)).toBe(5e-324);
    expect(dmath.log1p(-3.5e-323)).toBe(-3.5e-323);
    expect(dmath.pow(2, 0)).toBe(1);
    expect(dmath.pow(1, 1e9)).toBe(1);
    expect(dmath.pow(0, 2)).toBe(0);
    expect(dmath.pow(0, -1)).toBe(Infinity);
    close(dmath.pow(-2, 3), -8);
    close(dmath.pow(-2, 4), 16);
    expect(dmath.pow(-2, 0.5)).toBeNaN();
    close(dmath.pow(2, 10), 1024);
    close(dmath.pow(1.03, 10), 1.03 ** 10);
  });

  it('pins exact results, so a change in the arithmetic is noticed', () => {
    const hex = (x: number) => new DataView(Float64Array.of(x).buffer).getBigUint64(0, true).toString(16);
    expect([dmath.exp(1), dmath.exp(-0.37), dmath.log(10), dmath.log1p(0.0525 / 12), dmath.expm1(360 * dmath.log1p(0.06 / 12)), dmath.pow(0.94, 1 / 12)].map(hex)).toMatchInlineSnapshot(`
      [
        "4005bf0a8b14576a",
        "3fe61a7ee209faff",
        "40026bb1bbb55516",
        "3f71e18393c6945a",
        "4014171df4d97baf",
        "3fefd5de5202b381",
      ]
    `);
  });
});
