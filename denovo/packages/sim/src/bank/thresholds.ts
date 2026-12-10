/**
 * Size thresholds and their step costs (10_capital_and_regulation.md §9; 13_costs_staffing_operations.md
 * §5): the lines a bank crosses as it grows, each stood over by the bank's assets at the last
 * December 31, at each of its last four quarter ends, or on their average; what each costs once, as
 * it is first crossed, and every year while the bank stands over it, both rising within the tier
 * from the first figure at the threshold to the second at its `scaleTo`; and how far under one the
 * other banks slow their growth. The Community Reinvestment Act's sizes are thresholds of the same
 * kind, on assets at the last December 31.
 *
 * Pure: the player's bank keeps its record in `game/thresholds.ts`, the other banks theirs in
 * `industry/assessments.ts`. Which thresholds a bank stands over is kept as bits, one a threshold
 * in the order of `thresholdLines`.
 */
import type { CraConfig, StaffedFunction, ThresholdBasis, ThresholdsConfig } from '@denovo/config';

/** Thresholds a bank’s record can hold: one bit each. */
export const MOST_THRESHOLDS = 16;
/** Quarter ends a basis reads. */
export const BASIS_QUARTERS = 4;

export interface ThresholdLine {
  /** The config's id, or `craIntermediate` and `craLarge` for the act's sizes. */
  readonly id: string;
  /** Dollars of assets. */
  readonly assets: number;
  readonly basis: ThresholdBasis;
  /** Dollars at opening prices: once, and a year, at the threshold and at `scaleTo`. */
  readonly oneTime: readonly [number, number];
  readonly yearly: readonly [number, number];
  readonly scaleTo: number;
  /** The operating cost line the costs fall on; the share of the yearly cost that is people of a function. */
  readonly line: string;
  readonly staff?: { readonly function: StaffedFunction; readonly share: number } | undefined;
  readonly bunching: { readonly below: number; readonly growthAtMost: number } | null;
}

/** Every threshold, the act's sizes among them, from the smallest. Throws where one falls on no operating cost line, or there are more than a record can hold. */
export function thresholdLines(thresholds: ThresholdsConfig, craSizes: CraConfig['sizes'], opexLines: readonly string[]): readonly ThresholdLine[] {
  const cra = (id: 'craIntermediate' | 'craLarge', assets: number, step: ThresholdsConfig['cra']['intermediate']): ThresholdLine => ({ id, assets, basis: 'yearEnd', oneTime: step.oneTime, yearly: step.yearly, scaleTo: step.scaleTo, line: step.line, ...(step.staff ? { staff: step.staff } : {}), bunching: null });
  const lines = [...thresholds.thresholds, cra('craIntermediate', craSizes.intermediateFrom, thresholds.cra.intermediate), cra('craLarge', craSizes.largeFrom, thresholds.cra.large)].sort((a, b) => a.assets - b.assets || (a.id < b.id ? -1 : 1));
  if (lines.length > MOST_THRESHOLDS) throw new RangeError(`regulation/thresholds.json: ${lines.length} thresholds with the act's sizes, more than the ${MOST_THRESHOLDS} a bank's record holds`);
  for (const line of lines) {
    if (!opexLines.includes(line.line)) throw new RangeError(`regulation/thresholds.json: ${line.id} costs fall on "${line.line}", which is no operating cost line of costs/opex.json`);
    if (!(line.scaleTo > line.assets)) throw new RangeError(`regulation/thresholds.json: ${line.id} costs rise to their second figure at ${line.scaleTo}, which is not above its threshold`);
  }
  return lines;
}

/** One of a threshold's costs at a bank of `assets` dollars: from its first figure at the threshold to its second at `scaleTo`, held at either end. Dollars at opening prices. */
export function stepCost(range: readonly [number, number], line: ThresholdLine, assets: number): number {
  const within = Math.min(1, Math.max(0, (assets - line.assets) / (line.scaleTo - line.assets)));
  return range[0] + (range[1] - range[0]) * within;
}

/** True where bit `i` of a record is set. */
export const hasBit = (bits: number, i: number): boolean => ((bits >>> i) & 1) === 1;

/**
 * The thresholds a bank stands over, as bits: `quarterEnds` its assets at its latest quarter ends,
 * the latest first, of which `known` are known; `yearEnd` its assets at the last December 31
 * (nothing before the first). Dollars.
 */
export function coveredBits(lines: readonly ThresholdLine[], quarterEnds: ArrayLike<number>, known: number, yearEnd: number): number {
  const full = known >= BASIS_QUARTERS;
  let least = Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let q = 0; q < Math.min(known, BASIS_QUARTERS); q++) {
    least = Math.min(least, quarterEnds[q] as number);
    sum += quarterEnds[q] as number;
  }
  let bits = 0;
  lines.forEach((line, i) => {
    const over = line.basis === 'yearEnd' ? yearEnd >= line.assets : line.basis === 'fourQuarters' ? full && least >= line.assets : full && sum / BASIS_QUARTERS >= line.assets;
    if (over) bits |= 1 << i;
  });
  return bits;
}

/** What a bank of `assets` dollars spends a year on the thresholds of `bits`, dollars at opening prices. */
export function yearlyStepCost(lines: readonly ThresholdLine[], bits: number, assets: number): number {
  let total = 0;
  lines.forEach((line, i) => {
    if (hasBit(bits, i)) total += stepCost(line.yearly, line, assets);
  });
  return total;
}

/** What a bank of `assets` dollars spends once on the thresholds of `bits` as it first crosses them, dollars at opening prices. */
export function oneTimeStepCost(lines: readonly ThresholdLine[], bits: number, assets: number): number {
  let total = 0;
  lines.forEach((line, i) => {
    if (hasBit(bits, i)) total += stepCost(line.oneTime, line, assets);
  });
  return total;
}

/** The pace a year an other bank of `assets` dollars holds its growth to, where it stands within a threshold's band under it; null where it stands in none. */
export function bunchingCap(lines: readonly ThresholdLine[], assets: number): number | null {
  for (const line of lines) {
    if (line.bunching && assets < line.assets && assets >= line.assets * (1 - line.bunching.below)) return line.bunching.growthAtMost;
  }
  return null;
}
