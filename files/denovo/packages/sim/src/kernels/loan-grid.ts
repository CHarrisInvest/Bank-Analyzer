import type {ndfiPosition} from '../businesses/ndfi';
import type {ablPosition} from '../businesses/abl';
import type {warehousePosition} from '../businesses/warehouse';
import type {position} from '../businesses/correspondent';
/**
 * Loan cohorts for many banks at once, as structure-of-arrays (01_architecture.md §2, §4.1).
 *
 * A cell is one (bank, product, tier, bucket). The player bank and the AI banks use the same
 * grid and the same kernels; they differ only in the bucket scheme (07_lending_and_credit.md §6):
 * quarterly vintages for the player, a few seasoning buckets with Markov aging for AI banks.
 *
 * Cell index = ((bank × products + product) × tiers + tier) × buckets + bucket, so one bank's
 * cells are contiguous and a product's buckets sit side by side.
 */

export type BucketScheme =
  /** Bucket k holds loans for `widthsMonths[k]` months on average, then they move on; one final open-ended bucket follows. */
  | { readonly kind: 'seasoning'; readonly widthsMonths: readonly number[] }
  /** Bucket k holds the loans originated k quarters ago; one final bucket holds everything older. */
  | { readonly kind: 'vintage'; readonly quarters: number };

export interface LoanGridShape {
  readonly banks: number;
  readonly products: number;
  readonly tiers: number;
  readonly scheme: BucketScheme;
  /**
   * True when balances are integer cents (player entities): every flow is rounded to a whole
   * unit, so sums are exact. False for AI banks, whose balances are dollars.
   */
  readonly quantized: boolean;
}

export interface LoanGrid extends LoanGridShape {
  readonly buckets: number;
  /** banks × products × tiers. */
  readonly rows: number;
  /** rows × buckets. */
  readonly cells: number;
  // A failed call remains a subset of ordinary grid arrears until
  // charge-off. Cell offsets are local to the secured product.
  ndfi?:ReturnType<typeof ndfiPosition>;
  abl?:ReturnType<typeof ablPosition>;
  warehouse?:ReturnType<typeof warehousePosition>;
  interbank?:ReturnType<typeof position>;
  securedLine?: {
    product: number;
    unused: number;
    limit: number;
    qualified: boolean;
    repayment: number;
    availableSale: number;
    called: number;
    holdMaturity: boolean;
    deficiencies: { cell: number; stage: number; amount: number }[];
  };
  /** Open-end billing and 120/150 DPD subsets of days90, local to product. */
  issuing?: Record<number,{payment:number;unused:number;interest:number;grace:number[];d120:number[];d150:number[]}>;
  /** Outstanding principal. */
  readonly balance: Float64Array;
  /** Balance-weighted annual coupon, decimal. */
  readonly coupon: Float32Array;
  /** Balance-weighted spread over the product's index; read only for floating-rate products. */
  readonly spread: Float32Array;
  /** Balance-weighted months of amortization left. */
  readonly remTerm: Float32Array;
  /** Per row: principal originated this month. It sits in bucket 0 and does not run off or age until next month. */
  readonly fresh: Float64Array;
  /**
   * Balance-weighted coupon the cell's loans were made at: what a lifetime cap on a rate that
   * adjusts is counted from. Kept on vintage grids only.
   */
  readonly firstCoupon?: Float32Array;
  /**
   * What the credit model keeps of how a cell's loans were made (07_lending_and_credit.md §7),
   * each weighted by balance; on vintage grids only. `value`: what the collateral is worth
   * against the day the loans were made (1 on that day). `risk`: what the standards and the
   * pricing the loans were made on add to the logit of their default probability. `severity`:
   * what those standards multiply the loss on a default by.
   */
  readonly value?: Float32Array;
  readonly risk?: Float32Array;
  readonly severity?: Float32Array;
  /**
   * Loans that are behind (07_lending_and_credit.md §8), on vintage grids only: for each cell,
   * the part of `balance` in each slot of `LATE`. What is not in any of them is performing.
   */
  readonly late?: Float64Array;
  /** In step with `late`: the interest those loans have missed and will pay when they catch up (`bank/arrears.ts`). Nothing stands against `liquidation`. */
  readonly arrears?: Float64Array;
  /** Per cell, on vintage grids only: everything ever lent in the cohort, and what it has lost so far (net of what is expected back), for following a vintage through its life. */
  readonly made?: Float64Array;
  readonly lost?: Float64Array;
  /**
   * Per cell, on vintage grids only: the share of the cohort's commitment that is drawn
   * (07_lending_and_credit.md §5), for a line of credit or a loan drawn over months. `balance`
   * is what is drawn; `balance / used` what is committed. 0 for a cohort with nothing left to
   * draw, which is every loan lent whole.
   */
  readonly used?: Float64Array;
  /**
   * Per cell, on vintage grids only: paying loans that were behind and are paying again on
   * modified terms (07_lending_and_credit.md §8.4). Part of `balance` and of no slot of `late`.
   */
  readonly modified?: Float64Array;
  /**
   * How a cell's loans were written (07_lending_and_credit.md §3.3), each weighted by balance; on
   * vintage grids only. `amort`: the months their payments were worked out over when they were
   * made. `floor`: the lowest their rate may fall, where it floats (0: no floor of their own).
   * `floating`: the share of them, on a product that comes at a fixed rate, lent at a floating
   * one. `penalty`: how much of a prepayment penalty they carry, from none (0) to all of it (1).
   */
  readonly amort?: Float32Array;
  readonly floor?: Float32Array;
  readonly floating?: Float32Array;
  readonly penalty?: Float32Array;
}

/** The share drawn of two cohorts' commitments taken together: what both have drawn over what both are committed for. 0 stands for nothing left to draw. */
export function blendUse(a: number, amountA: number, b: number, amountB: number): number {
  if (!(amountA > 0)) return b >= 1 ? 0 : b;
  if (!(amountB > 0)) return a;
  const committed = amountA / (a > 0 ? a : 1) + amountB / (b > 0 ? b : 1);
  const use = (amountA + amountB) / committed;
  return use >= 1 ? 0 : use;
}

/**
 * Where a loan that is behind stands. `missed` and `troubled` are both 30 to 59 days past due:
 * the first has only missed a payment, the second is on its way to 60. `liquidation` is what is
 * left of a loan written down to its collateral, while the collateral is sold or, where it is
 * real property the bank forecloses on, until the foreclosure is done.
 */
export const LATE = { missed: 0, troubled: 1, days60: 2, days90: 3, liquidation: 4 } as const;
export const LATE_SLOTS = 5;

/** What of a cell's balance is behind, in every slot together. */
export function lateIn(late: Float64Array, cell: number): number {
  const at = cell * LATE_SLOTS;
  return (late[at] as number) + (late[at + 1] as number) + (late[at + 2] as number) + (late[at + 3] as number) + (late[at + 4] as number);
}

/**
 * How a month's new loans were made, per row: see `LoanGrid.risk` and `LoanGrid.severity`; and how
 * they are written, where a bank varies that (`LoanGrid.amort`, `floor`, `floating`, `penalty`):
 * left out, each loan is as its product has it.
 */
export interface OriginationTerms {
  readonly risk: Float64Array;
  readonly severity: Float64Array;
  readonly amort?: Float64Array;
  readonly floor?: Float64Array;
  readonly floating?: Float64Array;
  readonly penalty?: Float64Array;
}

export function bucketCount(scheme: BucketScheme): number {
  return scheme.kind === 'seasoning' ? scheme.widthsMonths.length + 1 : scheme.quarters + 1;
}

export function createLoanGrid(shape: LoanGridShape): LoanGrid {
  for (const [name, n] of [['banks', shape.banks], ['products', shape.products], ['tiers', shape.tiers]] as const) {
    if (!Number.isInteger(n) || n < 1) throw new RangeError(`loan grid ${name} must be a positive integer, got ${n}`);
  }
  if (shape.scheme.kind === 'seasoning') {
    if (shape.scheme.widthsMonths.length < 1 || shape.scheme.widthsMonths.some((w) => !(w >= 1))) {
      throw new RangeError('seasoning bucket widths must each be at least one month');
    }
  } else if (!Number.isInteger(shape.scheme.quarters) || shape.scheme.quarters < 1) {
    throw new RangeError(`vintage scheme needs at least one quarter, got ${shape.scheme.quarters}`);
  }
  const buckets = bucketCount(shape.scheme);
  const rows = shape.banks * shape.products * shape.tiers;
  const cells = rows * buckets;
  return {
    ...shape,
    buckets,
    rows,
    cells,
    balance: new Float64Array(cells),
    coupon: new Float32Array(cells),
    spread: new Float32Array(cells),
    remTerm: new Float32Array(cells),
    fresh: new Float64Array(rows),
    ...(shape.scheme.kind === 'vintage' ? { firstCoupon: new Float32Array(cells), value: new Float32Array(cells), risk: new Float32Array(cells), severity: new Float32Array(cells), late: new Float64Array(cells * LATE_SLOTS), arrears: new Float64Array(cells * LATE_SLOTS), made: new Float64Array(cells), lost: new Float64Array(cells), used: new Float64Array(cells), modified: new Float64Array(cells), amort: new Float32Array(cells), floor: new Float32Array(cells), floating: new Float32Array(cells), penalty: new Float32Array(cells) } : {}),
  };
}

export function rowIndex(grid: LoanGridShape, bank: number, product: number, tier: number): number {
  return (bank * grid.products + product) * grid.tiers + tier;
}

export function cellIndex(grid: LoanGrid, bank: number, product: number, tier: number, bucket: number): number {
  return rowIndex(grid, bank, product, tier) * grid.buckets + bucket;
}

/** Per-product inputs the kernels read each month. Set by the caller from product config and the macro state. */
export interface LoanProductParams {
  /** 1 when the coupon resets every month to index + spread. */
  readonly floating: Uint8Array;
  /** This month's value of each product's benchmark, decimal annual. */
  readonly indexRate: Float64Array;
  /** The lowest coupon a floating-rate loan of each product resets to; zero where the product has no floor. */
  readonly floorRate: Float64Array;
  /** Share of the balance left after scheduled principal that prepays this month. */
  readonly smm: Float64Array;
  /** Leading buckets of a vintage grid whose loans pay interest only: no scheduled principal, and their amortization has not begun. Zero on a seasoning grid. */
  readonly interestOnlyBuckets: Int32Array;
}

export function createLoanProductParams(products: number): LoanProductParams {
  return { floating: new Uint8Array(products), indexRate: new Float64Array(products), floorRate: new Float64Array(products), smm: new Float64Array(products), interestOnlyBuckets: new Int32Array(products) };
}

/**
 * How the rates and the terms of a product's loans change over their life on a vintage grid
 * (07_lending_and_credit.md §5), by product. A quarter of 0 means the product has no such event.
 */
export interface VintageRules {
  /** Quarters of a loan's life after which its rate is first set again, and the quarters between settings after that. */
  readonly firstResetQuarter: Int32Array;
  readonly resetEveryQuarters: Int32Array;
  /** This month's value of the index a rate set again is priced off. */
  readonly resetIndex: Float64Array;
  /** 1 where a rate set again keeps the cohort's own spread over the index (a fixed rate that resets); 0 where it takes `margin` (a hybrid, once it adjusts). */
  readonly keepsSpread: Uint8Array;
  /** Per row: what a hybrid's rate is set at over the index once it adjusts. */
  readonly margin: Float64Array;
  /** The most a rate may move at one setting, and the most it may ever stand above the rate the loans were made at; Infinity for no cap. */
  readonly periodicCap: Float64Array;
  readonly lifetimeCap: Float64Array;
  /** The quarter of a loan's life at which what is left of it comes due, and the share then refinanced with the bank. */
  readonly balloonQuarter: Int32Array;
  readonly refinancedShare: Float64Array;
}

export function createVintageRules(grid: Pick<LoanGridShape, 'products' | 'tiers'>): VintageRules {
  const n = grid.products;
  return {
    firstResetQuarter: new Int32Array(n),
    resetEveryQuarters: new Int32Array(n),
    resetIndex: new Float64Array(n),
    keepsSpread: new Uint8Array(n),
    margin: new Float64Array(n * grid.tiers),
    periodicCap: new Float64Array(n).fill(Number.POSITIVE_INFINITY),
    lifetimeCap: new Float64Array(n).fill(Number.POSITIVE_INFINITY),
    balloonQuarter: new Int32Array(n),
    refinancedShare: new Float64Array(n),
  };
}

/** Month's loan flows by bank × product (index = bank × products + product). */
export interface LoanFlows {
  readonly originated: Float64Array;
  readonly scheduled: Float64Array;
  readonly prepaid: Float64Array;
  /** Balloons that came due and were paid off, not refinanced with the bank. */
  readonly matured: Float64Array;
}

export function createLoanFlows(grid: LoanGridShape): LoanFlows {
  const n = grid.banks * grid.products;
  return { originated: new Float64Array(n), scheduled: new Float64Array(n), prepaid: new Float64Array(n), matured: new Float64Array(n) };
}
