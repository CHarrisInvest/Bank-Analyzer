/**
 * Maturity ladders for many banks at once: balances that sit until a known month and then come
 * due together, such as certificates of deposit and bullet securities.
 *
 * Each product has a ladder of `months[p]` buckets per bank; bucket k comes due k months after
 * this one (bucket 0 this month). Cells are laid out product by product so that all ladders of
 * one length are contiguous: index = offset[p] + bank × months[p] + k.
 */
import { roundHalfAway } from '../core/money';

export interface LadderGrid {
  readonly banks: number;
  readonly products: number;
  /** Ladder length of each product, in months. */
  readonly months: readonly number[];
  readonly offsets: readonly number[];
  readonly cells: number;
  /** True when balances are integer cents (player entities). */
  readonly quantized: boolean;
  readonly balance: Float64Array;
  /** Balance-weighted annual rate, decimal. */
  readonly rate: Float32Array;
}

export function createLadderGrid(banks: number, months: readonly number[], quantized: boolean): LadderGrid {
  if (!Number.isInteger(banks) || banks < 1) throw new RangeError(`ladder grid banks must be a positive integer, got ${banks}`);
  if (months.length === 0) throw new RangeError('ladder grid needs at least one product');
  const offsets: number[] = [];
  let cells = 0;
  for (const m of months) {
    if (!Number.isInteger(m) || m < 1) throw new RangeError(`ladder length must be a positive integer, got ${m}`);
    offsets.push(cells);
    cells += banks * m;
  }
  return {
    banks,
    products: months.length,
    months: [...months],
    offsets,
    cells,
    quantized,
    balance: new Float64Array(cells),
    rate: new Float32Array(cells),
  };
}

/**
 * Start of a month: what is in bucket 0 comes due, and everything else moves one month closer.
 * Writes the amount due, and amount × rate, by bank × product (index = bank × products + product).
 */
export function matureLadders(grid: LadderGrid, outMatured: Float64Array, outMaturedWeighted: Float64Array): void {
  const { banks, products, months, offsets, balance, rate } = grid;
  for (let p = 0; p < products; p++) {
    const length = months[p] as number;
    const start = offsets[p] as number;
    const end = start + banks * length;
    for (let b = 0; b < banks; b++) {
      const i = start + b * length;
      const due = balance[i] as number;
      outMatured[b * products + p] = due;
      outMaturedWeighted[b * products + p] = due * (rate[i] as number);
    }
    // One move shifts every ladder of this product. Each ladder's last bucket then holds its
    // neighbour's old bucket 0, which has just been paid out above, so it is cleared.
    balance.copyWithin(start, start + 1, end);
    rate.copyWithin(start, start + 1, end);
    for (let i = start + length - 1; i < end; i += length) {
      balance[i] = 0;
      rate[i] = 0;
    }
  }
}

/**
 * Adds a balance that comes due `monthsToMaturity` months from now (1 = next month, up to the
 * product's ladder length), blending the rate by balance. Call after `matureLadders`.
 */
export function placeOnLadder(grid: LadderGrid, bank: number, product: number, monthsToMaturity: number, amount: number, annualRate: number): void {
  const length = grid.months[product] as number;
  if (!(monthsToMaturity >= 1 && monthsToMaturity <= length)) {
    throw new RangeError(`months to maturity must be 1-${length} for ladder product ${product}, got ${monthsToMaturity}`);
  }
  if (!(amount > 0)) return;
  const i = (grid.offsets[product] as number) + bank * length + (monthsToMaturity - 1);
  const total = (grid.balance[i] as number) + amount;
  grid.rate[i] = (grid.rate[i] as number) + (annualRate - (grid.rate[i] as number)) * (amount / total);
  grid.balance[i] = total;
}

/**
 * Takes `share` of every bucket of one ladder out before it is due (early withdrawals, sales),
 * and returns the amount removed. Rates are unchanged.
 */
export function withdrawFromLadder(grid: LadderGrid, bank: number, product: number, share: number): number {
  const length = grid.months[product] as number;
  const start = (grid.offsets[product] as number) + bank * length;
  let removed = 0;
  for (let i = start, end = start + length; i < end; i++) {
    const held = grid.balance[i] as number;
    if (held === 0) continue;
    const out = grid.quantized ? roundHalfAway(held * share) : held * share;
    grid.balance[i] = held - out;
    removed += out;
  }
  return removed;
}

/** Balance and balance × rate by bank × product, for accrual on average balances. */
export function ladderTotals(grid: LadderGrid, outBalance: Float64Array, outWeighted: Float64Array): void {
  const { banks, products, months, offsets, balance, rate } = grid;
  for (let p = 0; p < products; p++) {
    const length = months[p] as number;
    let i = offsets[p] as number;
    for (let b = 0; b < banks; b++) {
      let total = 0;
      let weighted = 0;
      for (const end = i + length; i < end; i++) {
        const held = balance[i] as number;
        if (held === 0) continue;
        total += held;
        weighted += held * (rate[i] as number);
      }
      outBalance[b * products + p] = total;
      outWeighted[b * products + p] = weighted;
    }
  }
}
