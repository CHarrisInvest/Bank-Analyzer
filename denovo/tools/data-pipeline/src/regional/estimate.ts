/**
 * The arithmetic of the regional stage: fitting a county's figure to the nation's, pulling a
 * noisy estimate toward a steadier one, and turning what yearly data says about a term that
 * fades into the monthly term the engine runs.
 */

export interface Fit {
  /** The figure when the national one is at its mean over the years fitted. */
  center: number;
  beta: number;
  /** Sampling variances of `center` and `beta`. */
  centerVariance: number;
  betaVariance: number;
  /** Variance of what the fit leaves, with two degrees of freedom taken out. */
  residualVariance: number;
  residuals: Float64Array;
  n: number;
}

/**
 * Least squares of `y` on `x`, centred on the mean of `x` so the two estimates do not move
 * together. Null when there are too few points or `x` does not vary.
 */
export function fitLine(y: ArrayLike<number>, x: ArrayLike<number>, minPoints = 4): Fit | null {
  const n = Math.min(y.length, x.length);
  if (n < Math.max(3, minPoints)) return null;
  let meanX = 0;
  let meanY = 0;
  for (let i = 0; i < n; i += 1) {
    meanX += (x[i] as number) / n;
    meanY += (y[i] as number) / n;
  }
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = (x[i] as number) - meanX;
    sxx += dx * dx;
    sxy += dx * ((y[i] as number) - meanY);
  }
  if (!(sxx > 0) || !Number.isFinite(sxy) || !Number.isFinite(meanY)) return null;
  const beta = sxy / sxx;
  const residuals = new Float64Array(n);
  let sse = 0;
  for (let i = 0; i < n; i += 1) {
    const r = (y[i] as number) - meanY - beta * ((x[i] as number) - meanX);
    residuals[i] = r;
    sse += r * r;
  }
  const residualVariance = sse / (n - 2);
  return { center: meanY, beta, centerVariance: residualVariance / n, betaVariance: residualVariance / sxx, residualVariance, residuals, n };
}

/**
 * An estimate pulled toward a prior: the weight on the estimate is the share of the two
 * variances that is the prior's, so a noisy estimate moves far and a sharp one hardly at all.
 */
export function shrink(estimate: number, variance: number, prior: number, priorVariance: number): { value: number; weight: number } {
  const total = priorVariance + variance;
  const weight = total > 0 ? priorVariance / total : 1;
  return { value: prior + weight * (estimate - prior), weight };
}

/**
 * How far true values spread around their priors, from estimates that each carry sampling
 * noise: the spread of the estimates around the priors less their average noise, not below `floor`.
 */
export function spreadAroundPriors(estimates: ArrayLike<number>, variances: ArrayLike<number>, priors: ArrayLike<number>, floor: number): number {
  const n = estimates.length;
  if (n === 0) return floor;
  let spread = 0;
  let noise = 0;
  for (let i = 0; i < n; i += 1) {
    const gap = (estimates[i] as number) - (priors[i] as number);
    spread += (gap * gap) / n;
    noise += (variances[i] as number) / n;
  }
  return Math.max(floor, spread - noise);
}

const MONTHS = 12;

/** Variance of a year's average of a monthly term with carry-over `rho`, as a multiple of the term's own variance. */
export function yearlyAverageVariance(rho: number): number {
  let sum = MONTHS;
  let power = 1;
  for (let k = 1; k < MONTHS; k += 1) {
    power *= rho;
    sum += 2 * (MONTHS - k) * power;
  }
  return sum / (MONTHS * MONTHS);
}

/** Correlation between one year's average and the next of a monthly term with carry-over `rho`. */
export function yearlyAverageCorrelation(rho: number): number {
  if (rho <= 0) return 0;
  if (rho >= 1) return 1;
  const run = (1 - rho ** MONTHS) / (1 - rho);
  return (rho * run * run) / (MONTHS * MONTHS) / yearlyAverageVariance(rho);
}

/** The monthly carry-over whose yearly averages have the given year-to-year correlation; between 0 and `highest`. */
export function monthlyPersistence(yearlyCorrelation: number, highest = 0.995): number {
  if (!(yearlyCorrelation > 0)) return 0;
  if (yearlyCorrelation >= yearlyAverageCorrelation(highest)) return highest;
  let low = 0;
  let high = highest;
  for (let i = 0; i < 60; i += 1) {
    const mid = (low + high) / 2;
    if (yearlyAverageCorrelation(mid) < yearlyCorrelation) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/**
 * Year-to-year correlation of the growth of a level that departs from its path by a monthly term
 * with carry-over `phi`: −0.5 when the departure is gone in a month, rising as it lingers, and
 * above zero once it hardly fades at all (a wandering level grows in runs).
 */
export function deviationGrowthCorrelation(phi: number): number {
  const r = yearlyAverageCorrelation(phi);
  if (r >= 1) return 0;
  return (2 * r - 1 - r * phi ** MONTHS) / (2 * (1 - r));
}

/** The monthly carry-over of a level's departure whose yearly growth has the given year-to-year correlation. */
export function deviationPersistence(growthCorrelation: number, highest = 0.995): number {
  if (growthCorrelation <= -0.5) return 0;
  if (growthCorrelation >= deviationGrowthCorrelation(highest)) return highest;
  let low = 0;
  let high = highest;
  for (let i = 0; i < 60; i += 1) {
    const mid = (low + high) / 2;
    if (deviationGrowthCorrelation(mid) < growthCorrelation) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** Variance of the yearly growth of such a level, as a multiple of the departure's own variance. */
export function deviationGrowthVariance(phi: number): number {
  return 2 * yearlyAverageVariance(phi) * (1 - yearlyAverageCorrelation(phi));
}

/**
 * Year-to-year correlation pooled over many short series of residuals, each with `fitted`
 * parameters already taken out. Short series understate it; the usual correction
 * (1 + 3r) / n per fitted mean is added back.
 */
export function pooledYearlyCorrelation(series: readonly ArrayLike<number>[]): number {
  let cross = 0;
  let square = 0;
  let years = 0;
  for (const values of series) {
    for (let i = 0; i < values.length; i += 1) {
      const v = values[i] as number;
      square += v * v;
      if (i > 0) cross += v * (values[i - 1] as number);
    }
    years += values.length;
  }
  if (!(square > 0) || series.length === 0) return 0;
  const r = cross / square;
  const n = years / series.length;
  return Math.max(-1, Math.min(1, r + (1 + 3 * r) / n));
}

/** Solve the small symmetric system `a x = b` in place by elimination with pivoting; null when it has no single answer. */
export function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) if (Math.abs((a[row] as number[])[col] as number) > Math.abs((a[pivot] as number[])[col] as number)) pivot = row;
    const lead = (a[pivot] as number[])[col] as number;
    if (!(Math.abs(lead) > 1e-12)) return null;
    [a[col], a[pivot]] = [a[pivot] as number[], a[col] as number[]];
    [b[col], b[pivot]] = [b[pivot] as number, b[col] as number];
    for (let row = col + 1; row < n; row += 1) {
      const factor = ((a[row] as number[])[col] as number) / lead;
      if (factor === 0) continue;
      for (let k = col; k < n; k += 1) (a[row] as number[])[k] = ((a[row] as number[])[k] as number) - factor * ((a[col] as number[])[k] as number);
      b[row] = (b[row] as number) - factor * (b[col] as number);
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row -= 1) {
    let sum = b[row] as number;
    for (let k = row + 1; k < n; k += 1) sum -= ((a[row] as number[])[k] as number) * (x[k] as number);
    x[row] = sum / ((a[row] as number[])[row] as number);
  }
  return x;
}

/** Weighted least squares of `y` on the columns of `x` and a constant; returns the columns' coefficients, or null. */
export function weightedRegression(y: ArrayLike<number>, x: readonly ArrayLike<number>[], weights: ArrayLike<number>): number[] | null {
  const k = x.length + 1;
  const a = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const b = new Array<number>(k).fill(0);
  const row = new Array<number>(k).fill(1);
  for (let i = 0; i < y.length; i += 1) {
    const w = weights[i] as number;
    const value = y[i] as number;
    if (!(w > 0) || !Number.isFinite(value)) continue;
    for (let j = 1; j < k; j += 1) row[j] = (x[j - 1] as ArrayLike<number>)[i] as number;
    for (let p = 0; p < k; p += 1) {
      b[p] = (b[p] as number) + w * (row[p] as number) * value;
      for (let q = 0; q < k; q += 1) (a[p] as number[])[q] = ((a[p] as number[])[q] as number) + w * (row[p] as number) * (row[q] as number);
    }
  }
  const solution = solve(a, b);
  return solution ? solution.slice(1) : null;
}
