/** Small statistics used to compare a bank with its peers. Non-finite values are "no figure". */

export function median(values: Iterable<number>): number {
  const sorted = [...values].filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return Number.NaN;
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? (sorted[mid] ?? Number.NaN) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** Value at fraction `p` of the finite values, by linear interpolation; NaN when there are none. */
export function quantile(values: Iterable<number>, p: number): number {
  const sorted = [...values].filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return Number.NaN;
  const at = (sorted.length - 1) * p;
  const low = Math.floor(at);
  const high = Math.min(sorted.length - 1, low + 1);
  return (sorted[low] ?? 0) + ((sorted[high] ?? 0) - (sorted[low] ?? 0)) * (at - low);
}

export const clamp = (value: number, min: number, max: number): number => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : Number.NaN);

/** Median of each group's finite values; a group with fewer than `minCount` takes the median of all. */
export function groupMedians(values: ArrayLike<number>, group: ArrayLike<number>, groups: number, minCount: number): number[] {
  const byGroup: number[][] = Array.from({ length: groups }, () => []);
  const all: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i] ?? Number.NaN;
    if (!Number.isFinite(value)) continue;
    all.push(value);
    byGroup[group[i] ?? 0]?.push(value);
  }
  const overall = median(all);
  return byGroup.map((members) => (members.length >= minCount ? median(members) : overall));
}

/**
 * Each finite value's standing among the finite values of its group, from just above 0 (lowest)
 * to just below 1 (highest); equal values share a standing. NaN stays NaN.
 */
export function ranksWithinGroups(values: ArrayLike<number>, group: ArrayLike<number>, groups: number): Float64Array {
  const out = new Float64Array(values.length).fill(Number.NaN);
  const members: number[][] = Array.from({ length: groups }, () => []);
  for (let i = 0; i < values.length; i += 1) if (Number.isFinite(values[i])) members[group[i] ?? 0]?.push(i);
  for (const list of members) {
    list.sort((a, b) => (values[a] ?? 0) - (values[b] ?? 0) || a - b);
    for (let start = 0; start < list.length; ) {
      let end = start;
      while (end + 1 < list.length && values[list[end + 1] ?? 0] === values[list[start] ?? 0]) end += 1;
      const standing = ((start + end) / 2 + 0.5) / list.length;
      for (let k = start; k <= end; k += 1) out[list[k] ?? 0] = standing;
      start = end + 1;
    }
  }
  return out;
}

/** Least-squares coefficients of `y` on the columns of `x` (include a column of ones for an intercept). */
export function leastSquares(y: readonly number[], x: readonly (readonly number[])[]): number[] {
  const k = x[0]?.length ?? 0;
  const a: number[][] = Array.from({ length: k }, () => new Array<number>(k + 1).fill(0));
  for (let row = 0; row < y.length; row += 1) {
    const xr = x[row] ?? [];
    for (let i = 0; i < k; i += 1) {
      const ai = a[i] ?? [];
      for (let j = 0; j < k; j += 1) ai[j] = (ai[j] ?? 0) + (xr[i] ?? 0) * (xr[j] ?? 0);
      ai[k] = (ai[k] ?? 0) + (xr[i] ?? 0) * (y[row] ?? 0);
    }
  }
  for (let col = 0; col < k; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < k; row += 1) if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = row;
    const top = a[pivot] ?? [];
    a[pivot] = a[col] ?? [];
    a[col] = top;
    const lead = top[col] ?? 0;
    if (Math.abs(lead) < 1e-12) throw new Error('bank seeds: the efficiency regression has no unique solution');
    for (let row = 0; row < k; row += 1) {
      if (row === col) continue;
      const target = a[row] ?? [];
      const factor = (target[col] ?? 0) / lead;
      for (let j = col; j <= k; j += 1) target[j] = (target[j] ?? 0) - factor * (top[j] ?? 0);
    }
  }
  return a.map((row, i) => (row[k] ?? 0) / (row[i] ?? 1));
}

/**
 * Shares of a loan book by quarters since origination (07_lending_and_credit.md §6), from the
 * book's balance at successive quarter ends (oldest first, the last one being today).
 *
 * With a share `runoff` of the balance leaving each year, what a quarter originated is its
 * balance less what survived of the quarter before; growth beyond `maxQuarterlyGrowth` is taken
 * as acquired. Loans older than the history, and acquired loans, are spread over the older
 * buckets the way a book in a steady state would be.
 */
export function seasoningShares(
  balances: readonly number[],
  runoff: number,
  maxQuarterlyGrowth: number,
  buckets: readonly { fromQuarter: number; toQuarter: number | null }[],
): number[] {
  const survive = (1 - runoff) ** 0.25;
  const today = balances.at(-1) ?? 0;
  // An empty book has no history to read: it takes the steady-state shape.
  const n = today > 0 ? balances.length - 1 : 0;
  const byAge = new Array<number>(n).fill(0);
  if (today > 0) {
    for (let t = 1; t <= n; t += 1) {
      const before = Math.max(0, balances[t - 1] ?? 0);
      const now = Math.max(0, balances[t] ?? 0);
      const organic = before > 0 ? Math.min(now, before * (1 + maxQuarterlyGrowth)) : now;
      const age = n - t;
      byAge[age] = Math.max(0, organic - survive * before) * survive ** age;
    }
  }
  const known = byAge.reduce((total, value) => total + value, 0);
  const fit = today > 0 && known > today ? today / known : 1;
  const base = today > 0 ? today : 1;
  const older = today > 0 ? Math.max(0, today - known * fit) : 1;
  return buckets.map((bucket) => {
    let amount = 0;
    for (let age = bucket.fromQuarter; age < n && (bucket.toQuarter === null || age <= bucket.toQuarter); age += 1) amount += (byAge[age] ?? 0) * fit;
    const from = Math.max(bucket.fromQuarter, n);
    if (bucket.toQuarter === null) amount += older * survive ** (from - n);
    else if (from <= bucket.toQuarter) amount += older * (survive ** (from - n) - survive ** (bucket.toQuarter + 1 - n));
    return amount / base;
  });
}
