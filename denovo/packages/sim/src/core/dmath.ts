/**
 * Exponentials and logarithms that give the same bits on every JavaScript engine.
 *
 * The language guarantees exact results only for + − × ÷ and square root; `Math.exp`, `Math.log`,
 * `Math.pow` and their relatives may differ in the last bit between engines, which would break
 * the rule that the same seed and decisions give identical results everywhere (CLAUDE.md §2.4).
 * These versions use only the guaranteed operations. They are accurate to a few units in the
 * last place, not correctly rounded. Simulation code uses them in place of the `Math` functions.
 */

const bits = new Float64Array(1);
const words = new Uint32Array(bits.buffer);
/** Position of the word holding the sign and exponent. */
const HIGH = (() => {
  bits[0] = 1;
  return words[1] === 0x3ff00000 ? 1 : 0;
})();

const LN2_HIGH = 6.93147180369123816490e-1;
const LN2_LOW = 1.90821492927058770002e-10;
const INV_LN2 = 1.44269504088896338700;
const SQRT2 = 1.4142135623730951;
const TWO_54 = 18014398509481984;
const SMALLEST_NORMAL = 2.2250738585072014e-308;

/** Exact normal powers, indexed by biased exponent. Build the same
 * binary64 words once instead of twice per exp in every loan cohort. */
const powers = (() => {
  const table = new Float64Array(2047);
  words[1 - HIGH] = 0;
  for (let exponent = 1; exponent < table.length; exponent++) {
    words[HIGH] = exponent << 20;
    table[exponent] = bits[0] as number;
  }
  return table;
})();

function powerOfTwo(k: number): number {
  return powers[k + 1023] as number;
}

/** 2·atanh(s) / s as a series in z = s²: 2(1 + z/3 + z²/5 + …), good for z up to about 0.03. */
function atanhSeries(z: number): number {
  return 2 * (1 + z * (1 / 3 + z * (1 / 5 + z * (1 / 7 + z * (1 / 9 + z * (1 / 11 + z * (1 / 13 + z * (1 / 15 + z * (1 / 17 + z * (1 / 19 + z * (1 / 21 + z * (1 / 23))))))))))));
}

/** Natural logarithm. */
export function log(x: number): number {
  if (x !== x || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  let exponent = 0;
  if (x < SMALLEST_NORMAL) {
    x *= TWO_54;
    exponent = -54;
  }
  bits[0] = x;
  const high = words[HIGH] as number;
  exponent += (high >>> 20) - 1023;
  words[HIGH] = (high & 0x000fffff) | 0x3ff00000;
  let mantissa = bits[0] as number; // in [1, 2)
  if (mantissa > SQRT2) {
    mantissa *= 0.5;
    exponent += 1;
  }
  const s = (mantissa - 1) / (mantissa + 1);
  return exponent * LN2_HIGH + (s * atanhSeries(s * s) + exponent * LN2_LOW);
}

/** log(1 + x), accurate for small x. */
export function log1p(x: number): number {
  // Below this the series is x − x²/2 to full precision, and it also keeps the tiniest numbers exact.
  if (x > -1e-9 && x < 1e-9) return x * (1 - x / 2);
  if (x > -0.25 && x < 0.4) {
    const s = x / (2 + x);
    return s * atanhSeries(s * s);
  }
  return log(1 + x);
}

/** e^r for |r| ≤ 0.35, by its Taylor series. */
function expSmall(r: number): number {
  return 1 + r * (1 + (r / 2) * (1 + (r / 3) * (1 + (r / 4) * (1 + (r / 5) * (1 + (r / 6) * (1 + (r / 7) * (1 + (r / 8) * (1 + (r / 9) * (1 + (r / 10) * (1 + (r / 11) * (1 + (r / 12) * (1 + (r / 13) * (1 + r / 14)))))))))))));
}

/** e^x. */
export function exp(x: number): number {
  if (x !== x) return NaN;
  if (x > 709.782712893384) return Infinity;
  if (x < -745.1332191019412) return 0;
  const k = Math.round(x * INV_LN2);
  const r = x - k * LN2_HIGH - k * LN2_LOW;
  // Two steps, so that results near the ends of the range do not overflow on the way.
  const half = k >> 1;
  return expSmall(r) * powerOfTwo(half) * powerOfTwo(k - half);
}

/** e^x − 1, accurate for small x. */
export function expm1(x: number): number {
  if (x > -0.3 && x < 0.3) {
    return x * (1 + (x / 2) * (1 + (x / 3) * (1 + (x / 4) * (1 + (x / 5) * (1 + (x / 6) * (1 + (x / 7) * (1 + (x / 8) * (1 + (x / 9) * (1 + (x / 10) * (1 + (x / 11) * (1 + (x / 12) * (1 + (x / 13) * (1 + x / 14)))))))))))));
  }
  return exp(x) - 1;
}

/**
 * The share of a standard normal distribution at or below `z` (Abramowitz and Stegun 26.2.17,
 * good to seven places): for shares of a distribution, never for a draw.
 */
export function normalCdf(z: number): number {
  if (z !== z) return NaN;
  const x = Math.abs(z);
  if (x > 40) return z > 0 ? 1 : 0;
  const t = 1 / (1 + 0.2316419 * x);
  const density = exp((-x * x) / 2) * 0.3989422804014327;
  const upper = density * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - upper : upper;
}

/** base^exponent. A negative base needs a whole-number exponent. */
export function pow(base: number, exponent: number): number {
  if (exponent === 0 || base === 1) return 1;
  if (base !== base || exponent !== exponent) return NaN;
  if (base === 0) return exponent > 0 ? 0 : Infinity;
  if (base < 0) {
    if (!Number.isInteger(exponent)) return NaN;
    const magnitude = exp(exponent * log(-base));
    return exponent % 2 === 0 ? magnitude : -magnitude;
  }
  return exp(exponent * log(base));
}
