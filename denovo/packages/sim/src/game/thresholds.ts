/**
 * The size thresholds the player's bank crosses as it grows (10_capital_and_regulation.md §9;
 * 13_costs_staffing_operations.md §5): at each quarter end its assets join its record, and the
 * thresholds it stands over are read by each one's basis (its assets at the last December 31, at
 * each of its last four quarter ends, or their average). A threshold first crossed costs it once,
 * in the coming month; every threshold it stands over costs it every year, both rising within the
 * tier with its assets. What each crossing brings beside its cost is read where it acts: the cap on
 * debit interchange (`bank/fees.ts`), the large bank's deposit insurance (`assessments.ts`), the
 * end of the community bank leverage ratio (`bank/capital.ts`), the exam cycle (`bank/camels.ts`)
 * and the act's tests (`cra.ts`).
 */
import { hasBit, BASIS_QUARTERS, coveredBits, stepCost, type ThresholdLine } from '../bank/thresholds';
import type { Catalog } from '../bank/catalog';
import type { AddedCosts } from '../bank/opex';
import type { GameState } from './state';

const CENTS = 100;
/** Quarter ends of assets kept: four years and one more, for the four-year growth deposit insurance reads. */
export const QUARTERS_KEPT = 17;

export interface ThresholdsState {
  /** Assets at each quarter end, dollars, the latest first; how many have been recorded. */
  quarterAssets: Float64Array;
  quarters: number;
  /** By threshold, as bits in the order of the catalog's thresholds: those the bank stands over, those it has crossed and built for, and those whose one-time cost falls in the coming month. */
  covered: number;
  built: number;
  due: number;
}

export function createThresholdsState(): ThresholdsState {
  return { quarterAssets: new Float64Array(QUARTERS_KEPT), quarters: 0, covered: 0, built: 0, due: 0 };
}

export function thresholdsStateProblem(state: ThresholdsState | undefined): string | null {
  if (!state || !(state.quarterAssets instanceof Float64Array) || state.quarterAssets.length !== QUARTERS_KEPT) return 'this save keeps no record of the bank’s size against the thresholds';
  const whole = [state.quarters, state.covered, state.built, state.due].every((value) => Number.isInteger(value) && value >= 0);
  if (!whole || state.quarters > QUARTERS_KEPT || !state.quarterAssets.every((value) => Number.isFinite(value))) return 'the bank’s record against the thresholds is not valid';
  return null;
}

/**
 * Quarter end: the quarter's assets join the record, and the thresholds the bank stands over are
 * read; one it first crosses falls due. Returns the thresholds first crossed.
 */
export function recordThresholds(catalog: Catalog, state: GameState): readonly ThresholdLine[] {
  const record = state.thresholds;
  const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
  record.quarterAssets.copyWithin(1, 0, QUARTERS_KEPT - 1);
  record.quarterAssets[0] = assets;
  record.quarters = Math.min(QUARTERS_KEPT, record.quarters + 1);
  const lines = catalog.thresholds;
  const covered = coveredBits(lines, record.quarterAssets, record.quarters, state.bank.fees.yearEndAssets / CENTS);
  const crossed = covered & ~record.built;
  record.covered = covered;
  record.built |= covered;
  record.due |= crossed;
  return lines.filter((_, i) => hasBit(crossed, i));
}

/** What the thresholds cost the bank this month in vendors: a year's for each it stands over, but for its staff share, which is people (`operations.ts`, `operationsStaff`), and once for each that has fallen due, on its assets as the last month ended. Dollars at opening prices. */
export function thresholdCosts(catalog: Catalog, state: GameState): AddedCosts | undefined {
  const { covered, due } = state.thresholds;
  if (covered === 0 && due === 0) return undefined;
  const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
  const annual: Record<string, number> = {};
  const oneTime: Record<string, number> = {};
  catalog.thresholds.forEach((line, i) => {
    if (hasBit(covered, i)) annual[line.line] = (annual[line.line] ?? 0) + (1 - (line.staff?.share ?? 0)) * stepCost(line.yearly, line, assets);
    if (hasBit(due, i)) oneTime[line.line] = (oneTime[line.line] ?? 0) + stepCost(line.oneTime, line, assets);
  });
  return { annual, oneTime };
}

/** Read model for Risk > Regulatory status and the Industry screens (19 §3): each threshold, where the bank stands against it and what it costs. Dollars at today's prices. */
export interface ThresholdsView {
  /** The bank's assets at its last quarter end, and the average of the last four. */
  readonly assets: number;
  readonly averageAssets: number | null;
  readonly thresholds: readonly {
    readonly id: string;
    readonly assets: number;
    readonly basis: ThresholdLine['basis'];
    /** The bank stands over it now; it has crossed it before. */
    readonly over: boolean;
    readonly crossed: boolean;
    /** What it costs once and a year at the bank's size today, or at the threshold for one it is under. */
    readonly oneTime: number;
    readonly yearly: number;
    /** How far the bank's assets stand under it, a share of it; null for one it stands over. */
    readonly below: number | null;
  }[];
  /** What the thresholds the bank stands over cost it a year. */
  readonly yearly: number;
  /** Open banks by effective size band, without inferring parent ownership. */
  readonly industry: { resolutionPlans: number; iv: number; iii: number; ii: number } | null;
  /** The other banks just under a threshold where they slow their growth, by threshold; null in a game without them. */
  readonly bunching: readonly { readonly id: string; readonly banks: number }[] | null;
}

export function thresholdsView(catalog: Catalog, state: GameState, prices: number, bunching: readonly { readonly id: string; readonly banks: number }[] | null): ThresholdsView {
  const record = state.thresholds;
  const assets = record.quarters > 0 ? (record.quarterAssets[0] as number) : (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
  let sum = 0;
  for (let q = 0; q < Math.min(BASIS_QUARTERS, record.quarters); q++) sum += record.quarterAssets[q] as number;
  let yearly = 0;
  const thresholds = catalog.thresholds.map((line, i) => {
    const over = hasBit(record.covered, i);
    const at = Math.max(assets, line.assets);
    const cost = stepCost(line.yearly, line, at) * prices;
    if (over) yearly += cost;
    return { id: line.id, assets: line.assets, basis: line.basis, over, crossed: hasBit(record.built, i), oneTime: stepCost(line.oneTime, line, at) * prices, yearly: cost, below: over ? null : Math.max(0, 1 - assets / line.assets) };
  });
  const banks = state.industry;
  const industry = banks ? { resolutionPlans: 0, iv: 0, iii: 0, ii: 0 } : null;
  if (banks && industry) {
    const at = (id: string) => catalog.thresholds.findIndex(t => t.id === id);
    const resolution = at('resolutionPlan'), iv = at('categoryFour'), iii = at('categoryThree'), ii = at('categoryTwo');
    for (let b = 0; b < banks.stepCovered.length; b++) {
      if ((banks.closed[b] as number) >= 0) continue;
      const bits = banks.stepCovered[b] as number;
      if (hasBit(bits,resolution)) industry.resolutionPlans++;
      if (hasBit(bits,ii)) industry.ii++;
      else if (hasBit(bits,iii)) industry.iii++;
      else if (hasBit(bits,iv)) industry.iv++;
    }
  }
  return { industry, assets, averageAssets: record.quarters >= BASIS_QUARTERS ? sum / BASIS_QUARTERS : null, thresholds, yearly, bunching };
}
