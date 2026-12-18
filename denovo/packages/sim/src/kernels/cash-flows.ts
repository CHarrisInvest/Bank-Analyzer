/**
 * How a balance runs down on the terms it stands on, and what its payments are worth
 * (09_securities_alm_irr.md §4, §5). One description serves a loan, a bond, a certificate, an
 * advance and a deposit without a term:
 *
 * - for `quiet` months it pays interest only;
 * - then it is repaid by `payments` level payments at its coupon (Infinity: no payments, as a
 *   bond or a deposit);
 * - `smm` of what is still owed is repaid ahead of schedule each month (a loan prepaid, a
 *   deposit withdrawn);
 * - and whatever is left `until` months from now is repaid, or priced again, then.
 *
 * The first payment is a month away. Nothing here allocates but where it says so.
 */
import { exp, expm1, log1p } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';

/**
 * 1 + x + … + x^(n−1), for x given as its distance from 1 (`d` = x − 1), so that a ratio a hair
 * from 1 loses nothing to rounding: (x^n − 1) / (x − 1), through expm1 and log1p.
 */
export function geometric(d: number, n: number): number {
  if (!(n > 0)) return 0;
  if (!(d > -1)) return 1;
  // So near 1 that the next term of the series is all that is left of it.
  if (Math.abs(d) * n < 1e-9) return n * (1 + ((n - 1) * d) / 2);
  return expm1(n * log1p(d)) / d;
}

/** A monthly coupon so small that a schedule of level payments is a straight line. */
const NO_INTEREST = 1e-8;

/**
 * The share of what is owed today that is still owed, on its present terms, after each of the
 * months 0 to `months`, into `out` (which must hold `months + 1` figures). From `until` on,
 * nothing is.
 */
export function runoffCurve(coupon: number, payments: number, quiet: number, smm: number, until: number, months: number, out: Float64Array, offset = 0): Float64Array {
  const i = coupon / MONTHS_PER_YEAR;
  const scheduled = Number.isFinite(payments);
  const straight = scheduled && Math.abs(i) * payments < NO_INTEREST;
  // 1 / (1 + i)^payments, taken up a month at a time once payments begin: what is left of the schedule after u payments is (1 − a^(payments − u)) / (1 − a^payments).
  let left = scheduled && !straight ? exp(-payments * log1p(i)) : 0;
  const paid = 1 - left;
  let staying = 1;
  for (let t = 0; t <= months; t++) {
    if (t >= until) {
      out[offset + t] = 0;
      continue;
    }
    const u = t - quiet;
    let schedule = 1;
    if (scheduled && u > 0) {
      if (u >= payments) schedule = 0;
      else if (straight) schedule = (payments - u) / payments;
      else {
        left *= 1 + i;
        schedule = Math.max(0, (1 - left) / paid);
      }
    }
    out[offset + t] = staying * schedule;
    staying *= 1 - smm;
  }
  return out;
}

/**
 * What a balance is worth, per unit owed, at a market yield: 1 where its coupon is the yield.
 * Whatever is left at `until` is repaid, or priced again at the market's rate, and so is worth
 * what is owed then.
 *
 * A balance earning `c` a month where the market pays `y` is worth what is owed and the worth of
 * the difference on what is owed month by month: 1 + (c − y)/(1 + y) × Σ v^t × owed(t), over the
 * months t = 0 … until − 1. What is owed after t months is (1 − smm)^t of the scheduled balance,
 * so the sum is of geometric series.
 */
export function worth(coupon: number, marketYield: number, payments: number, quiet: number, smm: number, until: number): number {
  if (!(until > 0)) return 1;
  const c = coupon / MONTHS_PER_YEAR;
  const y = marketYield / MONTHS_PER_YEAR;
  // The month's discounting and repayment ahead of schedule together, as a distance from 1: (1 − smm) / (1 + y) − 1.
  const d = -(smm + y) / (1 + y);
  const scheduled = Number.isFinite(payments);
  // The months of interest only, or all of them where there is no schedule.
  const first = scheduled ? Math.min(until, Math.max(0, quiet)) : until;
  let owed = geometric(d, first);
  const paying = scheduled ? Math.min(until - first, payments) : 0;
  if (paying > 0) {
    const before = first > 0 ? (d > -1 ? exp(first * log1p(d)) : 0) : 1;
    let run: number;
    if (Math.abs(c) * payments < NO_INTEREST) {
      // No interest to speak of: the schedule is a straight line, (payments − u) / payments, added up month by month.
      run = 0;
      let weight = 1;
      for (let u = 0; u < paying; u++) {
        run += (weight * (payments - u)) / payments;
        weight *= 1 + d;
      }
    } else {
      // The scheduled balance after u payments is (1 − a^(payments − u)) / (1 − a^payments), with a = 1 / (1 + c).
      const paid = -expm1(-payments * log1p(c));
      // (1 − smm)(1 + c) / (1 + y) − 1, from the small quantities themselves.
      const d2 = (c - y - smm * (1 + c)) / (1 + y);
      run = (geometric(d, paying) - (1 - paid) * geometric(d2, paying)) / paid;
    }
    owed += before * run;
  }
  return 1 + ((c - y) / (1 + y)) * owed;
}
