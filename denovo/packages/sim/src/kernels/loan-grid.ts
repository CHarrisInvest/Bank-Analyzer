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
}

export function createLoanProductParams(products: number): LoanProductParams {
  return { floating: new Uint8Array(products), indexRate: new Float64Array(products), floorRate: new Float64Array(products), smm: new Float64Array(products) };
}

/** Month's loan flows by bank × product (index = bank × products + product). */
export interface LoanFlows {
  readonly originated: Float64Array;
  readonly scheduled: Float64Array;
  readonly prepaid: Float64Array;
}

export function createLoanFlows(grid: LoanGridShape): LoanFlows {
  const n = grid.banks * grid.products;
  return { originated: new Float64Array(n), scheduled: new Float64Array(n), prepaid: new Float64Array(n) };
}
