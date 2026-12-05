/**
 * Deposit potential (02_data_pipeline.md §4.1): a robust, non-negative linear fit of county
 * deposits on county features.
 */

/** Solve the square system `a x = b` by Gaussian elimination with partial pivoting; null when singular. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i] ?? 0]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(m[row]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = row;
    }
    const top = m[pivot];
    if (!top || Math.abs(top[col] ?? 0) < 1e-12) return null;
    m[pivot] = m[col] ?? [];
    m[col] = top;
    for (let row = 0; row < n; row += 1) {
      const current = m[row];
      if (row === col || !current) continue;
      const factor = (current[col] ?? 0) / (top[col] ?? 1);
      if (factor === 0) continue;
      for (let k = col; k <= n; k += 1) current[k] = (current[k] ?? 0) - factor * (top[k] ?? 0);
    }
  }
  return m.map((row, i) => (row[n] ?? 0) / (row[i] ?? 1));
}

/**
 * Weighted least squares with every coefficient >= 0. With a handful of terms the exact answer
 * is found by trying each subset of terms and keeping the best one whose solution is all positive.
 */
export function nonNegativeLeastSquares(x: readonly (readonly number[])[], y: readonly number[], weights: readonly number[]): number[] {
  const terms = x[0]?.length ?? 0;
  const xtx = Array.from({ length: terms }, () => new Array<number>(terms).fill(0));
  const xty = new Array<number>(terms).fill(0);
  let yty = 0;
  x.forEach((row, i) => {
    const w = weights[i] ?? 0;
    const target = y[i] ?? 0;
    yty += w * target * target;
    for (let a = 0; a < terms; a += 1) {
      xty[a] = (xty[a] ?? 0) + w * (row[a] ?? 0) * target;
      const line = xtx[a];
      if (!line) continue;
      for (let b = 0; b < terms; b += 1) line[b] = (line[b] ?? 0) + w * (row[a] ?? 0) * (row[b] ?? 0);
    }
  });
  let best = new Array<number>(terms).fill(0);
  let bestError = yty;
  for (let mask = 1; mask < 1 << terms; mask += 1) {
    const used = Array.from({ length: terms }, (_, k) => k).filter((k) => (mask >> k) & 1);
    const solution = solve(
      used.map((a) => used.map((b) => xtx[a]?.[b] ?? 0)),
      used.map((a) => xty[a] ?? 0),
    );
    if (!solution || solution.some((value) => !(value > 0))) continue;
    // Sum of squared errors = y'y - b'X'y at a least-squares solution.
    const error = yty - used.reduce((sum, a, k) => sum + (solution[k] ?? 0) * (xty[a] ?? 0), 0);
    if (error < bestError - 1e-12 * yty) {
      bestError = error;
      best = new Array<number>(terms).fill(0);
      used.forEach((a, k) => {
        best[a] = solution[k] ?? 0;
      });
    }
  }
  return best;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length === 0 ? 0 : sorted.length % 2 === 1 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

export interface HuberOptions {
  huberK: number;
  maxIterations: number;
}

export interface HuberFit {
  coefficients: number[];
  /** Rows given less than full weight in the final fit. */
  downweighted: number;
  iterations: number;
}

/**
 * Huber regression through the origin with non-negative coefficients, by iteratively reweighted
 * least squares. `scale[i]` is the expected size of row i's error (rows are compared after
 * dividing by it).
 */
export function fitHuber(x: readonly (readonly number[])[], y: readonly number[], scale: readonly number[], options: HuberOptions): HuberFit {
  const terms = x[0]?.length ?? 0;
  // Put every term on a comparable footing so the normal equations are well conditioned.
  const norms = Array.from({ length: terms }, (_, k) => Math.sqrt(x.reduce((sum, row) => sum + (row[k] ?? 0) ** 2, 0)) || 1);
  const xs = x.map((row, i) => row.map((value, k) => value / (norms[k] ?? 1) / (scale[i] ?? 1)));
  const ys = y.map((value, i) => value / (scale[i] ?? 1));
  let weights = new Array<number>(ys.length).fill(1);
  let coefficients = new Array<number>(terms).fill(0);
  let iterations = 0;
  for (; iterations < options.maxIterations; iterations += 1) {
    const next = nonNegativeLeastSquares(xs, ys, weights);
    const residuals = ys.map((value, i) => value - (xs[i] ?? []).reduce((sum, v, k) => sum + v * (next[k] ?? 0), 0));
    const sigma = median(residuals.map(Math.abs)) / 0.6745;
    const limit = options.huberK * sigma;
    weights = residuals.map((r) => (limit > 0 && Math.abs(r) > limit ? limit / Math.abs(r) : 1));
    const change = next.reduce((most, value, k) => Math.max(most, Math.abs(value - (coefficients[k] ?? 0))), 0);
    const size = next.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    coefficients = next;
    if (change <= 1e-10 * size) break;
  }
  return {
    coefficients: coefficients.map((value, k) => value / (norms[k] ?? 1)),
    downweighted: weights.filter((w) => w < 1).length,
    iterations,
  };
}

/** Pearson correlation of log(a) and log(b) over rows where both are positive. */
export function logCorrelation(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < a.length; i += 1) {
    const u = a[i] ?? 0;
    const v = b[i] ?? 0;
    if (u > 0 && v > 0) {
      xs.push(Math.log(u));
      ys.push(Math.log(v));
    }
  }
  const n = xs.length;
  if (n < 2) return 0;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = (xs[i] ?? 0) - mx;
    const dy = (ys[i] ?? 0) - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
}

/** Value at quantile `q` (0-1) of the values, by linear interpolation; 0 for an empty list. */
export function quantile(values: readonly number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const position = q * (sorted.length - 1);
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return (sorted[low] ?? 0) + ((sorted[high] ?? 0) - (sorted[low] ?? 0)) * (position - low);
}

export { median };
