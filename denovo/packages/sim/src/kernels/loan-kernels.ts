/**
 * Monthly kernels over a loan grid. Each is one tight pass over the cells; none allocates.
 * Order within a month: beginMonth, (rollVintages at a quarter start), reprice, originate,
 * runoff, age; `loanTotals` before and after gives the average-balance interest accrual.
 */
import { expm1, log1p, pow } from '../core/dmath';
import { roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { LoanFlows, LoanGrid, LoanProductParams } from './loan-grid';

/** Single monthly mortality for an annual conditional prepayment rate. */
export function smmFromCpr(cpr: number): number {
  return 1 - pow(1 - cpr, 1 / MONTHS_PER_YEAR);
}

/**
 * Scheduled principal this month on a level-payment loan, as a share of its balance:
 * payment − interest = balance × i / ((1 + i)^n − 1) for monthly rate i and n payments left.
 */
export function scheduledPrincipalShare(annualRate: number, monthsLeft: number): number {
  if (monthsLeft <= 1) return 1;
  const i = annualRate / MONTHS_PER_YEAR;
  if (i === 0) return 1 / monthsLeft;
  // (1 + i)^n − 1 through expm1/log1p, which stays accurate when the rate is close to zero.
  return i / expm1(monthsLeft * log1p(i));
}

/** Start of a month: last month's originations become ordinary balance, and the flow totals clear. */
export function beginMonth(grid: LoanGrid, flows: LoanFlows): void {
  grid.fresh.fill(0);
  flows.originated.fill(0);
  flows.scheduled.fill(0);
  flows.prepaid.fill(0);
}

/** Floating-rate products take this month's index plus each cell's spread, and no less than the product's floor. */
export function reprice(grid: LoanGrid, params: LoanProductParams): void {
  const { banks, products, coupon, spread, balance } = grid;
  const perProduct = grid.tiers * grid.buckets;
  for (let p = 0; p < products; p++) {
    if (params.floating[p] !== 1) continue;
    const index = params.indexRate[p] as number;
    const floor = params.floorRate[p] as number;
    for (let b = 0; b < banks; b++) {
      const start = (b * products + p) * perProduct;
      for (let i = start, end = start + perProduct; i < end; i++) {
        if ((balance[i] as number) !== 0) coupon[i] = Math.max(floor, index + (spread[i] as number));
      }
    }
  }
}

/**
 * Books new loans into bucket 0 of each row, blending coupon, spread and term by balance.
 * `volume`, `newCoupon` and `newSpread` are per row; `termMonths` is per product.
 */
export function originate(
  grid: LoanGrid,
  volume: Float64Array,
  newCoupon: Float64Array,
  newSpread: Float64Array,
  termMonths: Float64Array,
  flows: LoanFlows,
): void {
  const { rows, buckets, tiers, products, balance, coupon, spread, remTerm, fresh } = grid;
  for (let row = 0; row < rows; row++) {
    const v = volume[row] as number;
    if (!(v > 0)) continue;
    const i = row * buckets;
    const bankProduct = (row / tiers) | 0;
    const total = (balance[i] as number) + v;
    const w = v / total;
    coupon[i] = (coupon[i] as number) + ((newCoupon[row] as number) - (coupon[i] as number)) * w;
    spread[i] = (spread[i] as number) + ((newSpread[row] as number) - (spread[i] as number)) * w;
    // One month more than the term: this month's runoff pass counts the bucket down by one,
    // and a loan booked this month has made no payment yet.
    remTerm[i] = (remTerm[i] as number) + ((termMonths[bankProduct % products] as number) + 1 - (remTerm[i] as number)) * w;
    balance[i] = total;
    fresh[row] = (fresh[row] as number) + v;
    flows.originated[bankProduct] = (flows.originated[bankProduct] as number) + v;
  }
}

/** Scheduled amortization and prepayment on everything except this month's originations. */
export function runoff(grid: LoanGrid, params: LoanProductParams, flows: LoanFlows): void {
  const { banks, products, tiers, buckets, quantized, balance, coupon, remTerm, fresh } = grid;
  let i = 0;
  let row = 0;
  for (let b = 0; b < banks; b++) {
    for (let p = 0; p < products; p++) {
      const smm = params.smm[p] as number;
      let scheduled = 0;
      let prepaid = 0;
      for (let t = 0; t < tiers; t++, row++) {
        for (let k = 0; k < buckets; k++, i++) {
          const held = balance[i] as number;
          if (held === 0) continue;
          const n = remTerm[i] as number;
          const seasoned = k === 0 ? held - (fresh[row] as number) : held;
          if (seasoned > 0) {
            let s = seasoned * scheduledPrincipalShare(coupon[i] as number, n);
            let pp = (seasoned - s) * smm;
            if (quantized) {
              s = roundHalfAway(s);
              pp = roundHalfAway(pp);
            }
            balance[i] = held - s - pp;
            scheduled += s;
            prepaid += pp;
          }
          if (n > 1) remTerm[i] = n - 1;
        }
      }
      const bankProduct = b * products + p;
      flows.scheduled[bankProduct] = scheduled;
      flows.prepaid[bankProduct] = prepaid;
    }
  }
}

function blendInto(grid: LoanGrid, from: number, to: number, amount: number): void {
  const { balance, coupon, spread, remTerm } = grid;
  const total = (balance[to] as number) + amount;
  const w = amount / total;
  coupon[to] = (coupon[to] as number) + ((coupon[from] as number) - (coupon[to] as number)) * w;
  spread[to] = (spread[to] as number) + ((spread[from] as number) - (spread[to] as number)) * w;
  remTerm[to] = (remTerm[to] as number) + ((remTerm[from] as number) - (remTerm[to] as number)) * w;
  balance[to] = total;
  balance[from] = (balance[from] as number) - amount;
}

/**
 * Markov aging for a seasoning grid: each month 1/width of a bucket's balance moves to the next
 * bucket, so loans spend `width` months in it on average. This month's originations stay put.
 */
export function ageSeasoning(grid: LoanGrid): void {
  if (grid.scheme.kind !== 'seasoning') throw new TypeError('ageSeasoning needs a seasoning grid');
  const widths = grid.scheme.widthsMonths;
  const { rows, buckets, quantized, balance, fresh } = grid;
  for (let row = 0; row < rows; row++) {
    const base = row * buckets;
    // Oldest first, so a loan moves at most one bucket a month.
    for (let k = buckets - 2; k >= 0; k--) {
      const from = base + k;
      const held = k === 0 ? (balance[from] as number) - (fresh[row] as number) : (balance[from] as number);
      if (!(held > 0)) continue;
      let moving = held / (widths[k] as number);
      if (quantized) moving = roundHalfAway(moving);
      if (moving > 0) blendInto(grid, from, from + 1, moving);
    }
  }
}

/**
 * Start of a quarter on a vintage grid: every vintage is one quarter older. The oldest tracked
 * vintage merges into the seasoned bucket and bucket 0 is left empty for the new quarter.
 * Call after `beginMonth` and before `originate`.
 */
export function rollVintages(grid: LoanGrid): void {
  if (grid.scheme.kind !== 'vintage') throw new TypeError('rollVintages needs a vintage grid');
  const { rows, buckets, balance, coupon, spread, remTerm } = grid;
  const last = buckets - 1;
  for (let row = 0; row < rows; row++) {
    const base = row * buckets;
    const oldest = base + last - 1;
    const amount = balance[oldest] as number;
    if (amount > 0) blendInto(grid, oldest, base + last, amount);
    balance.copyWithin(base + 1, base, oldest);
    coupon.copyWithin(base + 1, base, oldest);
    spread.copyWithin(base + 1, base, oldest);
    remTerm.copyWithin(base + 1, base, oldest);
    balance[base] = 0;
    coupon[base] = 0;
    spread[base] = 0;
    remTerm[base] = 0;
  }
}

/**
 * Balance and balance × coupon by bank × product. Taken at the start and end of a month these
 * give the accrual on average balances (03_time_and_turn_loop.md §2, phase 10).
 */
export function loanTotals(grid: LoanGrid, outBalance: Float64Array, outWeighted: Float64Array): void {
  const { banks, products, balance, coupon } = grid;
  const perProduct = grid.tiers * grid.buckets;
  let i = 0;
  for (let bp = 0, n = banks * products; bp < n; bp++) {
    let total = 0;
    let weighted = 0;
    for (const end = i + perProduct; i < end; i++) {
      const held = balance[i] as number;
      if (held === 0) continue;
      total += held;
      weighted += held * (coupon[i] as number);
    }
    outBalance[bp] = total;
    outWeighted[bp] = weighted;
  }
}

/**
 * Interest for the month on average balances: the mean of balance × rate at the start and end,
 * for `days` out of a `basis`-day year. Rounded to whole units when `quantized`.
 */
export function accrueOnAverage(
  weightedBegin: Float64Array,
  weightedEnd: Float64Array,
  days: number,
  basis: number,
  quantized: boolean,
  out: Float64Array,
): void {
  const factor = days / basis / 2;
  for (let i = 0; i < out.length; i++) {
    const interest = ((weightedBegin[i] as number) + (weightedEnd[i] as number)) * factor;
    out[i] = quantized ? roundHalfAway(interest) : interest;
  }
}
