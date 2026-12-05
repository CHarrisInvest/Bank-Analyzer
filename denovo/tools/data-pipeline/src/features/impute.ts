/**
 * Filling values a source does not publish for a county (02_data_pipeline.md §7): from the
 * counties of its metro or micro area, then its state, then the nation. Missing values are NaN
 * on the way in; every filled cell is recorded in `flags`.
 */
import { IMPUTATION_LEVELS, type ImputationLevel } from '@denovo/data-schema';

export const LEVEL = Object.fromEntries(IMPUTATION_LEVELS.map((name, index) => [name, index])) as Record<ImputationLevel, number>;

/** Which group each county belongs to at each level; -1 for a county outside any metro or micro area. */
export interface Scope {
  count: number;
  cbsa: ArrayLike<number>;
  state: ArrayLike<number>;
}

interface Totals {
  top: number;
  bottom: number;
  donors: number;
}

function ratioByGroup(
  scope: Scope,
  group: ArrayLike<number> | null,
  top: (county: number) => number,
  bottom: (county: number) => number,
): Map<number, Totals> {
  const totals = new Map<number, Totals>();
  for (let c = 0; c < scope.count; c += 1) {
    const t = top(c);
    const b = bottom(c);
    if (!Number.isFinite(t) || !Number.isFinite(b) || b < 0) continue;
    const key = group ? (group[c] ?? -1) : 0;
    if (key < 0) continue;
    const entry = totals.get(key) ?? { top: 0, bottom: 0, donors: 0 };
    entry.top += t;
    entry.bottom += b;
    entry.donors += 1;
    totals.set(key, entry);
  }
  return totals;
}

export interface ImputeOptions {
  /** Named in the error when not even a national figure can be formed. */
  name: string;
  /** Counties with a published value needed before a metro area is used as the donor. */
  metroMinDonors: number;
}

function fill(
  values: Float64Array,
  flags: Uint8Array,
  scope: Scope,
  options: ImputeOptions,
  top: (county: number) => number,
  bottom: (county: number) => number,
  apply: (county: number, ratio: number) => number,
): void {
  const levels: [number, ArrayLike<number> | null, number][] = [
    [LEVEL.metro, scope.cbsa, options.metroMinDonors],
    [LEVEL.state, scope.state, 1],
    [LEVEL.national, null, 1],
  ];
  // Donor totals are taken before anything is filled, so an estimate is never a donor.
  const totals = levels.map(([, group]) => ratioByGroup(scope, group, top, bottom));
  for (let c = 0; c < scope.count; c += 1) {
    if (Number.isFinite(values[c])) continue;
    let filled = false;
    for (let l = 0; l < levels.length && !filled; l += 1) {
      const [level, group, minDonors] = levels[l] as [number, ArrayLike<number> | null, number];
      const entry = totals[l]?.get(group ? (group[c] ?? -1) : 0);
      if (!entry || entry.donors < minDonors || !(entry.bottom > 0)) continue;
      const value = apply(c, entry.top / entry.bottom);
      if (!Number.isFinite(value)) continue;
      values[c] = value;
      flags[c] = Math.max(flags[c] ?? 0, level);
      filled = true;
    }
    if (!filled) throw new Error(`County features: no value and no donor for ${options.name} (county index ${c})`);
  }
}

/**
 * Amounts and counts: a missing county gets `basis × (Σ value / Σ basis)` of its donors. The basis
 * (population, households, personal income and so on) must be known for every county.
 */
export function imputeAmount(values: Float64Array, basis: ArrayLike<number>, flags: Uint8Array, scope: Scope, options: ImputeOptions): void {
  fill(values, flags, scope, options, (c) => values[c] ?? Number.NaN, (c) => basis[c] ?? Number.NaN, (c, ratio) => (basis[c] ?? Number.NaN) * ratio);
}

/** Rates, shares, medians and scores: a missing county gets the weighted average of its donors. */
export function imputeAverage(values: Float64Array, weights: ArrayLike<number>, flags: Uint8Array, scope: Scope, options: ImputeOptions): void {
  fill(
    values,
    flags,
    scope,
    options,
    (c) => (values[c] ?? Number.NaN) * (weights[c] ?? Number.NaN),
    (c) => (Number.isFinite(values[c]) ? (weights[c] ?? Number.NaN) : Number.NaN),
    (_c, ratio) => ratio,
  );
}

/** Weakest (highest) level of several flag arrays, county by county. */
export function worstFlags(count: number, ...flags: readonly ArrayLike<number>[]): Uint8Array {
  const out = new Uint8Array(count);
  for (const flag of flags) for (let c = 0; c < count; c += 1) out[c] = Math.max(out[c] ?? 0, flag[c] ?? 0);
  return out;
}
