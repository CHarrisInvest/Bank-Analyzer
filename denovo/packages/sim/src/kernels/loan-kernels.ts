/**
 * Monthly kernels over a loan grid. Each is one tight pass over the cells; none allocates.
 * Order within a month: beginMonth, (rollVintages at a quarter start), reprice, originate,
 * runoff, age; `loanTotals` before and after gives the average-balance interest accrual.
 */
import { expm1, log1p, pow } from '../core/dmath';
import { roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { blendUse, LATE_SLOTS, lateIn, type LoanFlows, type LoanGrid, type LoanProductParams, type OriginationTerms, type VintageRules } from './loan-grid';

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
  flows.matured.fill(0);
}

/**
 * Floating-rate products take this month's index plus each cell's spread, and no less than the
 * product's floor or the cell's own. On a product that comes at a fixed rate, the share of a cell
 * lent at a floating one moves by `floatMove`: what its index has moved since rates were last set.
 */
export function reprice(grid: LoanGrid, params: LoanProductParams, floatMove = 0): void {
  const { banks, products, coupon, spread, balance, floor: floors, floating } = grid;
  const perProduct = grid.tiers * grid.buckets;
  for (let p = 0; p < products; p++) {
    if (params.floating[p] !== 1) {
      if (!floating || floatMove === 0) continue;
      for (let b = 0; b < banks; b++) {
        const start = (b * products + p) * perProduct;
        for (let i = start, end = start + perProduct; i < end; i++) {
          const share = floating[i] as number;
          if (share > 0 && (balance[i] as number) !== 0) coupon[i] = (coupon[i] as number) + share * floatMove;
        }
      }
      continue;
    }
    const index = params.indexRate[p] as number;
    const floor = params.floorRate[p] as number;
    for (let b = 0; b < banks; b++) {
      const start = (b * products + p) * perProduct;
      for (let i = start, end = start + perProduct; i < end; i++) {
        if ((balance[i] as number) !== 0) coupon[i] = Math.max(floor, floors ? (floors[i] as number) : floor, index + (spread[i] as number));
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
  terms?: OriginationTerms,
  /** Per product: the share of a new commitment that is drawn the day it closes, which `volume` then is; 0 for a loan lent whole. */
  useAtClosing?: ArrayLike<number>,
): void {
  const { rows, buckets, tiers, products, balance, coupon, spread, remTerm, fresh, firstCoupon, value, risk, severity, made, used, amort, floor, floating, penalty } = grid;
  for (let row = 0; row < rows; row++) {
    const v = volume[row] as number;
    if (!(v > 0)) continue;
    const i = row * buckets;
    if (made) made[i] = (made[i] as number) + v;
    const bankProduct = (row / tiers) | 0;
    const total = (balance[i] as number) + v;
    const w = v / total;
    // How the loans are written: as their product has them, unless the bank wrote them otherwise.
    const months = terms?.amort ? (terms.amort[row] as number) : (termMonths[bankProduct % products] as number);
    if (amort) amort[i] = (amort[i] as number) + (months - (amort[i] as number)) * w;
    if (floor) floor[i] = (floor[i] as number) + ((terms?.floor ? (terms.floor[row] as number) : 0) - (floor[i] as number)) * w;
    if (floating) floating[i] = (floating[i] as number) + ((terms?.floating ? (terms.floating[row] as number) : 0) - (floating[i] as number)) * w;
    if (penalty) penalty[i] = (penalty[i] as number) + ((terms?.penalty ? (terms.penalty[row] as number) : 0) - (penalty[i] as number)) * w;
    if (used) used[i] = blendUse(used[i] as number, balance[i] as number, useAtClosing ? (useAtClosing[bankProduct % products] as number) : 0, v);
    if (firstCoupon) firstCoupon[i] = (firstCoupon[i] as number) + ((newCoupon[row] as number) - (firstCoupon[i] as number)) * w;
    // A loan made today has collateral worth what it was lent against, and carries the terms it was made on.
    if (value) value[i] = (value[i] as number) + (1 - (value[i] as number)) * w;
    if (risk) risk[i] = (risk[i] as number) + ((terms ? (terms.risk[row] as number) : 0) - (risk[i] as number)) * w;
    if (severity) severity[i] = (severity[i] as number) + ((terms ? (terms.severity[row] as number) : 1) - (severity[i] as number)) * w;
    coupon[i] = (coupon[i] as number) + ((newCoupon[row] as number) - (coupon[i] as number)) * w;
    spread[i] = (spread[i] as number) + ((newSpread[row] as number) - (spread[i] as number)) * w;
    // One month more than the term: this month's runoff pass counts the bucket down by one,
    // and a loan booked this month has made no payment yet.
    remTerm[i] = (remTerm[i] as number) + (months + 1 - (remTerm[i] as number)) * w;
    balance[i] = total;
    fresh[row] = (fresh[row] as number) + v;
    flows.originated[bankProduct] = (flows.originated[bankProduct] as number) + v;
  }
}

/** Optional zeroed scratch for the player bank's split material files.
 * Entries are this cell's actual payments, after any quantization. */
export interface CellPayments {
  readonly scheduled: Float64Array;
  readonly prepaid: Float64Array;
}

/**
 * Scheduled amortization and prepayment on everything except this month's originations and loans
 * that are behind, which pay nothing. With `charge`, each cell's borrowers pay `charge.rate` of
 * what they repay ahead of schedule (a prepayment penalty): the month's total by bank × product
 * is written to `charge.out`.
 */
export function runoff(grid: LoanGrid, params: LoanProductParams, flows: LoanFlows, speeds?: ArrayLike<number>, charge?: { readonly rate: ArrayLike<number>; readonly out: Float64Array }, cells?: CellPayments): void {
  const { banks, products, tiers, buckets, quantized, balance, coupon, remTerm, fresh, late } = grid;
  let i = 0;
  let row = 0;
  for (let b = 0; b < banks; b++) {
    for (let p = 0; p < products; p++) {
      const statement=grid.issuing?.[p];
      const productSmm = params.smm[p] as number;
      const interestOnly = params.interestOnlyBuckets[p] as number;
      let scheduled = 0;
      let prepaid = 0;
      let charged = 0;
      for (let t = 0; t < tiers; t++, row++) {
        for (let k = 0; k < buckets; k++, i++) {
          const held = balance[i] as number;
          if (held === 0) continue;
          const n = remTerm[i] as number;
          const smm = speeds ? (speeds[i] as number) : productSmm;
          const seasoned = (k === 0 ? held - (fresh[row] as number) : held) - (late ? lateIn(late, i) : 0);
          if(grid.securedLine?.product===p && seasoned>0){
            const paid=Math.min(grid.securedLine.repayment,Math.max(0,seasoned-Number(grid.modified?.[i]??0)));
            grid.securedLine.repayment-=paid;
            balance[i]=held-paid;
            scheduled+=paid;
            if (cells) cells.scheduled[i] = paid;
            continue;
          }
          if(statement){
            const j=i-p*tiers*buckets;
            const grace=Number(statement.grace[j]);
            const revolving=seasoned-grace;
            if(revolving<0)throw Error('Grace balance exceeds paying balance');
            const paid=grace+(revolving>0?Math.max(1,roundHalfAway(revolving*statement.payment)):0);
            statement.interest+=roundHalfAway((revolving-(paid-grace)/2)*Number(coupon[i])/12);
            statement.grace[j]=0;
            balance[i]=held-paid;
            scheduled+=paid;
            if (cells) cells.scheduled[i] = paid;
            continue;
          }
          // A loan still in its interest-only years pays no principal by schedule, and its amortization has not begun; it may still prepay.
          if (k < interestOnly) {
            if (seasoned > 0) {
              const pp = quantized ? roundHalfAway(seasoned * smm) : seasoned * smm;
              balance[i] = held - pp;
              prepaid += pp;
              if (cells) cells.prepaid[i] = pp;
              if (charge) charged += pp * (charge.rate[i] as number);
            }
            continue;
          }
          if (seasoned > 0) {
            let s = seasoned * scheduledPrincipalShare(coupon[i] as number, n);
            let pp = (seasoned - s) * smm;
            if (quantized) {
              s = roundHalfAway(s);
              pp = roundHalfAway(pp);
            }
            balance[i] = held - s - pp;
            scheduled += s;
            if (cells) { cells.scheduled[i] = s; cells.prepaid[i] = pp; }
            prepaid += pp;
            if (charge) charged += pp * (charge.rate[i] as number);
          }
          if (n > 1) remTerm[i] = n - 1;
        }
      }
      const bankProduct = b * products + p;
      flows.scheduled[bankProduct] = scheduled;
      flows.prepaid[bankProduct] = prepaid;
      if (charge) charge.out[bankProduct] = quantized ? roundHalfAway(charged) : charged;
    }
  }
}

/** How a cell's loans were written: carried with them wherever they go. */
const WRITTEN = ['amort', 'floor', 'floating', 'penalty'] as const;

function blendInto(grid: LoanGrid, from: number, to: number, amount: number): void {
  const { balance, coupon, spread, remTerm, firstCoupon, value, risk, severity, used, amort, floor, floating, penalty } = grid;
  const total = (balance[to] as number) + amount;
  const w = amount / total;
  // The four are kept together, on vintage grids.
  if (amort && floor && floating && penalty) {
    amort[to] = (amort[to] as number) + ((amort[from] as number) - (amort[to] as number)) * w;
    floor[to] = (floor[to] as number) + ((floor[from] as number) - (floor[to] as number)) * w;
    floating[to] = (floating[to] as number) + ((floating[from] as number) - (floating[to] as number)) * w;
    penalty[to] = (penalty[to] as number) + ((penalty[from] as number) - (penalty[to] as number)) * w;
  }
  if (used) used[to] = blendUse(used[to] as number, balance[to] as number, used[from] as number, amount);
  if (firstCoupon) firstCoupon[to] = (firstCoupon[to] as number) + ((firstCoupon[from] as number) - (firstCoupon[to] as number)) * w;
  if (value) value[to] = (value[to] as number) + ((value[from] as number) - (value[to] as number)) * w;
  if (risk) risk[to] = (risk[to] as number) + ((risk[from] as number) - (risk[to] as number)) * w;
  if (severity) severity[to] = (severity[to] as number) + ((severity[from] as number) - (severity[to] as number)) * w;
  coupon[to] = (coupon[to] as number) + ((coupon[from] as number) - (coupon[to] as number)) * w;
  spread[to] = (spread[to] as number) + ((spread[from] as number) - (spread[to] as number)) * w;
  remTerm[to] = (remTerm[to] as number) + ((remTerm[from] as number) - (remTerm[to] as number)) * w;
  balance[to] = total;
  balance[from] = (balance[from] as number) - amount;
}

/** Everything a cohort carries beyond its balance and rates goes with it into the cohort it joins: what is behind, what was lent and what was lost. */
function joinHistory(grid: LoanGrid, from: number, to: number): void {
  const { late, arrears, made, lost, modified } = grid;
  if (modified) {
    modified[to] = (modified[to] as number) + (modified[from] as number);
    modified[from] = 0;
  }
  if (late) {
    for (let s = 0; s < LATE_SLOTS; s++) {
      late[to * LATE_SLOTS + s] = (late[to * LATE_SLOTS + s] as number) + (late[from * LATE_SLOTS + s] as number);
      late[from * LATE_SLOTS + s] = 0;
      if (arrears) {
        arrears[to * LATE_SLOTS + s] = (arrears[to * LATE_SLOTS + s] as number) + (arrears[from * LATE_SLOTS + s] as number);
        arrears[from * LATE_SLOTS + s] = 0;
      }
    }
  }
  if (made && lost) {
    made[to] = (made[to] as number) + (made[from] as number);
    lost[to] = (lost[to] as number) + (lost[from] as number);
    made[from] = 0;
    lost[from] = 0;
  }
}

/**
 * Rates set again as loans age on a seasoning grid (07_lending_and_credit.md §5): loans fixed
 * for a number of years of a longer term take the rate of the month they reach that age, and
 * again every so many months after.
 */
export interface SeasoningResets {
  /** Per product: the bucket whose loans have their rate set again as they leave it; -1 for a product that does not reset. */
  readonly fromBucket: Int8Array;
  /** Per product: the share of those loans whose rate is set again. */
  readonly share: Float64Array;
  /** Per product: the share of the open-ended last bucket whose rate is set again each month. */
  readonly openShare: Float64Array;
  /** Per row: the coupon and spread a loan takes when its rate is set this month. */
  readonly coupon: Float64Array;
  readonly spread: Float64Array;
}

/**
 * Markov aging for a seasoning grid: each month 1/width of a bucket's balance moves to the next
 * bucket, so loans spend `width` months in it on average. This month's originations stay put.
 * With `resets`, loans leaving a product's reset bucket, and a share of its oldest loans each
 * month, take this month's rate.
 */
export function ageSeasoning(grid: LoanGrid, resets?: SeasoningResets): void {
  if (grid.scheme.kind !== 'seasoning') throw new TypeError('ageSeasoning needs a seasoning grid');
  const widths = grid.scheme.widthsMonths;
  const { rows, buckets, tiers, products, quantized, balance, coupon, spread, fresh } = grid;
  for (let row = 0; row < rows; row++) {
    const base = row * buckets;
    const product = ((row / tiers) | 0) % products;
    const resetFrom = resets ? (resets.fromBucket[product] as number) : -1;
    if (resets && resetFrom >= 0) {
      // The oldest loans come up for their rate in turn, before this month's join them.
      const last = base + buckets - 1;
      const share = resets.openShare[product] as number;
      if (share > 0 && (balance[last] as number) > 0) {
        coupon[last] = (coupon[last] as number) + ((resets.coupon[row] as number) - (coupon[last] as number)) * share;
        spread[last] = (spread[last] as number) + ((resets.spread[row] as number) - (spread[last] as number)) * share;
      }
    }
    // Oldest first, so a loan moves at most one bucket a month.
    for (let k = buckets - 2; k >= 0; k--) {
      const from = base + k;
      const held = k === 0 ? (balance[from] as number) - (fresh[row] as number) : (balance[from] as number);
      if (!(held > 0)) continue;
      let moving = held / (widths[k] as number);
      if (quantized) moving = roundHalfAway(moving);
      if (!(moving > 0)) continue;
      blendInto(grid, from, from + 1, moving);
      if (resets && k === resetFrom) {
        // The loans that moved carried the rate of the bucket they left; the share that resets takes this month's instead.
        const weight = ((resets.share[product] as number) * moving) / (balance[from + 1] as number);
        coupon[from + 1] = (coupon[from + 1] as number) + ((resets.coupon[row] as number) - (coupon[from] as number)) * weight;
        spread[from + 1] = (spread[from + 1] as number) + ((resets.spread[row] as number) - (spread[from] as number)) * weight;
      }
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
  const { rows, buckets, balance, coupon, spread, remTerm, firstCoupon, value, risk, severity, late, arrears, made, lost, used, modified } = grid;
  const last = buckets - 1;
  if (grid.securedLine) {
    for (const call of grid.securedLine.deficiencies) {
      if (call.cell % buckets < last) call.cell++;
    }
  }
  for (let row = 0; row < rows; row++) {
    const base = row * buckets;
    const oldest = base + last - 1;
    const amount = balance[oldest] as number;
    if (amount > 0) blendInto(grid, oldest, base + last, amount);
    joinHistory(grid, oldest, base + last);
    const statement=grid.issuing?.[Math.floor(row/grid.tiers)];
    if(statement)for(const a of [statement.grace,statement.d120,statement.d150]){
      const start=(row%grid.tiers)*buckets;
      const end=start+last;
      a[end]=Number(a[end])+Number(a[end-1]);
      a.copyWithin(start+1,start,end-1);
      a[start]=0;
    }
    if (late) {
      late.copyWithin((base + 1) * LATE_SLOTS, base * LATE_SLOTS, oldest * LATE_SLOTS);
      late.fill(0, base * LATE_SLOTS, (base + 1) * LATE_SLOTS);
    }
    if (arrears) {
      arrears.copyWithin((base + 1) * LATE_SLOTS, base * LATE_SLOTS, oldest * LATE_SLOTS);
      arrears.fill(0, base * LATE_SLOTS, (base + 1) * LATE_SLOTS);
    }
    if (made && lost) {
      made.copyWithin(base + 1, base, oldest);
      lost.copyWithin(base + 1, base, oldest);
      made[base] = 0;
      lost[base] = 0;
    }
    if (used) {
      used.copyWithin(base + 1, base, oldest);
      used[base] = 0;
    }
    if (modified) {
      modified.copyWithin(base + 1, base, oldest);
      modified[base] = 0;
    }
    balance.copyWithin(base + 1, base, oldest);
    coupon.copyWithin(base + 1, base, oldest);
    spread.copyWithin(base + 1, base, oldest);
    remTerm.copyWithin(base + 1, base, oldest);
    balance[base] = 0;
    coupon[base] = 0;
    spread[base] = 0;
    remTerm[base] = 0;
    if (firstCoupon) {
      firstCoupon.copyWithin(base + 1, base, oldest);
      firstCoupon[base] = 0;
    }
    if (value && risk && severity) {
      value.copyWithin(base + 1, base, oldest);
      risk.copyWithin(base + 1, base, oldest);
      severity.copyWithin(base + 1, base, oldest);
      value[base] = 0;
      risk[base] = 0;
      severity[base] = 0;
    }
    for (const key of WRITTEN) {
      const written = grid[key];
      if (!written) continue;
      written.copyWithin(base + 1, base, oldest);
      written[base] = 0;
    }
  }
}

/**
 * Start of a quarter on a vintage grid, after `rollVintages`: loans that have reached the age
 * at which their rate is set again take this quarter's rate (07_lending_and_credit.md §5). A
 * fixed rate that resets keeps its cohort's spread over the index; a hybrid takes its margin,
 * within its caps. The bucket of everything older than the grid tracks holds loans at every
 * point of their cycle, so one cycle's share of it is set each quarter.
 */
export function setRatesAgain(grid: LoanGrid, rules: VintageRules, params: LoanProductParams, floatIndex?: number): void {
  if (grid.scheme.kind !== 'vintage') throw new TypeError('setRatesAgain needs a vintage grid');
  const { rows, buckets, tiers, products, balance, coupon, spread, firstCoupon, floor: floors, floating } = grid;
  const last = buckets - 1;
  for (let row = 0; row < rows; row++) {
    const p = ((row / tiers) | 0) % products;
    const first = rules.firstResetQuarter[p] as number;
    if (first <= 0) continue;
    const every = Math.max(1, rules.resetEveryQuarters[p] as number);
    const base = row * buckets;
    const index = rules.resetIndex[p] as number;
    const floor = params.floorRate[p] as number;
    const periodic = rules.periodicCap[p] as number;
    const lifetime = rules.lifetimeCap[p] as number;
    const set = (i: number, share: number) => {
      const now = coupon[i] as number;
      let target = Math.max(floor, floors ? (floors[i] as number) : floor, index + (rules.keepsSpread[p] === 1 ? (spread[i] as number) : (rules.margin[row % (products * tiers)] as number)));
      // The share lent at a floating rate stands as far from the fixed rate as its index does from the fixed rate's.
      if (floating && floatIndex !== undefined && (floating[i] as number) > 0) target -= (floating[i] as number) * (index - floatIndex);
      target = Math.min(now + periodic, Math.max(now - periodic, target));
      if (firstCoupon) target = Math.min(target, (firstCoupon[i] as number) + lifetime);
      coupon[i] = now + (target - now) * share;
    };
    for (let k = first; k < last; k++) {
      if ((balance[base + k] as number) !== 0 && (k - first) % every === 0) set(base + k, 1);
    }
    if (last >= first && (balance[base + last] as number) !== 0) set(base + last, 1 / every);
  }
}

/**
 * Start of a quarter on a vintage grid, after `rollVintages`: a balloon loan that has reached
 * its maturity comes due. The share refinanced with the bank becomes a loan of this quarter at
 * the rate the bank now quotes (`quoteCoupon` and `quoteSpread`, per row), amortizing over what
 * was left of its schedule; the rest is paid off and counted in `flows.matured`. A loan that is
 * behind when it comes due is neither: it stays where it is until it is charged off, or catches
 * up and comes due the quarter after.
 */
export function matureBalloons(grid: LoanGrid, rules: VintageRules, quoteCoupon: Float64Array, quoteSpread: Float64Array, flows: LoanFlows): void {
  if (grid.scheme.kind !== 'vintage') throw new TypeError('matureBalloons needs a vintage grid');
  const { rows, buckets, tiers, products, quantized, balance, coupon, spread, remTerm, firstCoupon, value, risk, severity, late, made, used, modified } = grid;
  for (let row = 0; row < rows; row++) {
    const bankProduct = (row / tiers) | 0;
    const p = bankProduct % products;
    const at = rules.balloonQuarter[p] as number;
    // Calls were priced at clearing from the opening principal. Do not
    // collect it a second time at a simultaneous contractual maturity.
    if (grid.securedLine?.product === p && grid.securedLine.holdMaturity) continue;
    if (at <= 0 || at >= buckets) continue;
    const base = row * buckets;
    const quoteRow = row % (products * tiers);
    // The quarter's maturities, and behind them any loan that was late when its own quarter came and has since caught up.
    for (let i = base + at, end = base + buckets; i < end; i++) {
      const behind = late ? lateIn(late, i) : 0;
      const due = (balance[i] as number) - behind;
      if (!(due > 0)) continue;
      let kept = due * (rules.refinancedShare[p] as number);
      if (quantized) kept = roundHalfAway(kept);
      flows.matured[bankProduct] = (flows.matured[bankProduct] as number) + (due - kept);
      balance[i] = behind;
      // A modified loan that comes due is paid off or made again like any other: what is renewed is a new loan.
      if (modified) modified[i] = 0;
      if (!(kept > 0)) continue;
      if (made) made[base] = (made[base] as number) + kept;
      const total = (balance[base] as number) + kept;
      const w = kept / total;
      coupon[base] = (coupon[base] as number) + ((quoteCoupon[quoteRow] as number) - (coupon[base] as number)) * w;
      spread[base] = (spread[base] as number) + ((quoteSpread[quoteRow] as number) - (spread[base] as number)) * w;
      remTerm[base] = (remTerm[base] as number) + ((remTerm[i] as number) - (remTerm[base] as number)) * w;
      if (firstCoupon) firstCoupon[base] = (firstCoupon[base] as number) + ((quoteCoupon[quoteRow] as number) - (firstCoupon[base] as number)) * w;
      // The borrower and the collateral are the same as before: what the credit model knows of the loan stays with it.
      if (value) value[base] = (value[base] as number) + ((value[i] as number) - (value[base] as number)) * w;
      if (risk) risk[base] = (risk[base] as number) + ((risk[i] as number) - (risk[base] as number)) * w;
      if (severity) severity[base] = (severity[base] as number) + ((severity[i] as number) - (severity[base] as number)) * w;
      // And it is written as it was: the same schedule, floor, share at a floating rate and penalty.
      for (const key of WRITTEN) {
        const written = grid[key];
        if (written) written[base] = (written[base] as number) + ((written[i] as number) - (written[base] as number)) * w;
      }
      // A line that is renewed is as far drawn as it was.
      if (used) used[base] = blendUse(used[base] as number, balance[base] as number, used[i] as number, kept);
      balance[base] = total;
    }
  }
}

/** Balance × coupon of the loans that are paying, by bank × product: what interest accrues on. A loan that is behind earns nothing until it catches up. */
export function performingWeighted(grid: LoanGrid, out: Float64Array): void {
  const { banks, products, balance, coupon, late } = grid;
  const perProduct = grid.tiers * grid.buckets;
  let i = 0;
  for (let bp = 0, n = banks * products; bp < n; bp++) {
    let weighted = 0;
    for (const end = i + perProduct; i < end; i++) {
      const held = balance[i] as number;
      if (held === 0) continue;
      weighted += (held - (late ? lateIn(late, i) : 0)) * (coupon[i] as number);
    }
    out[bp] = weighted;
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
