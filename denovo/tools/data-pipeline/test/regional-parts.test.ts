import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ColumnTable, MacroHistoryMeta } from '@denovo/data-schema';
import { nationalYearly } from '../src/regional/build';
import { loadRegionalConfig } from '../src/regional/config';
import {
  deviationGrowthCorrelation,
  deviationGrowthVariance,
  deviationPersistence,
  fitLine,
  monthlyPersistence,
  pooledYearlyCorrelation,
  shrink,
  solve,
  spreadAroundPriors,
  weightedRegression,
  yearlyAverageCorrelation,
  yearlyAverageVariance,
} from '../src/regional/estimate';

describe('fitting a county to the nation', () => {
  const x = [0.04, 0.05, 0.09, 0.06, 0.04, 0.08];
  it('recovers the response and the level at the national mean', () => {
    const fit = fitLine(x.map((v) => 0.01 + 1.5 * v), x);
    const mean = x.reduce((a, b) => a + b, 0) / x.length;
    expect(fit?.beta).toBeCloseTo(1.5, 10);
    expect(fit?.center).toBeCloseTo(0.01 + 1.5 * mean, 12);
    expect(fit?.residualVariance).toBeCloseTo(0, 20);
    expect(fit?.n).toBe(6);
  });

  it('gives a wider margin to a noisier county', () => {
    const noise = [0.004, -0.003, 0.002, -0.005, 0.003, -0.001];
    const calm = fitLine(x.map((v, i) => v + (noise[i] as number) / 10), x);
    const rough = fitLine(x.map((v, i) => v + (noise[i] as number)), x);
    expect(rough?.betaVariance).toBeGreaterThan((calm?.betaVariance ?? 0) * 50);
    expect(rough?.centerVariance).toBeCloseTo((rough?.residualVariance ?? 0) / 6, 15);
    expect(Array.from(rough?.residuals ?? []).reduce((a, b) => a + b, 0)).toBeCloseTo(0, 12);
  });

  it('does not fit too few years, a national figure that never moves, or a missing value', () => {
    expect(fitLine([1, 2, 3], [1, 2, 3], 4)).toBeNull();
    expect(fitLine([1, 2, 3, 4], [5, 5, 5, 5])).toBeNull();
    expect(fitLine([1, Number.NaN, 3, 4], [1, 2, 3, 4])).toBeNull();
  });
});

describe('pulling an estimate toward its prior', () => {
  it('keeps a sharp estimate, drops a hopeless one, and splits the difference between', () => {
    expect(shrink(2, 0, 1, 0.04)).toEqual({ value: 2, weight: 1 });
    expect(shrink(2, 1e9, 1, 0.04).value).toBeCloseTo(1, 6);
    expect(shrink(2, 0.04, 1, 0.04)).toEqual({ value: 1.5, weight: 0.5 });
  });

  it('measures how far true values spread by taking the noise out of what is seen', () => {
    // Estimates 0.2 either side of their priors, each with noise variance 0.01: true spread 0.04 − 0.01.
    expect(spreadAroundPriors([1.2, 0.8, 1.2, 0.8], [0.01, 0.01, 0.01, 0.01], [1, 1, 1, 1], 0)).toBeCloseTo(0.03, 12);
    // Noise larger than what is seen: nothing left, so the floor.
    expect(spreadAroundPriors([1.05, 0.95], [0.5, 0.5], [1, 1], 0.0025)).toBe(0.0025);
    expect(spreadAroundPriors([], [], [], 0.0025)).toBe(0.0025);
  });
});

describe('a monthly term seen through yearly averages', () => {
  it('averages away a term with no carry-over and keeps one that never fades', () => {
    expect(yearlyAverageVariance(0)).toBeCloseTo(1 / 12, 12);
    expect(yearlyAverageVariance(1)).toBeCloseTo(1, 12);
    expect(yearlyAverageCorrelation(0)).toBe(0);
    expect(yearlyAverageCorrelation(1)).toBe(1);
  });

  it('matches a term simulated month by month', () => {
    const rho = 0.9;
    // Stationary variance 1; deterministic draws from a small generator.
    let seed = 12345;
    const draw = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const u1 = (seed + 1) / 2147483649;
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.sqrt(-2 * Math.log(u1)) * Math.cos((2 * Math.PI * seed) / 2147483648);
    };
    const years = 40_000;
    const means = new Float64Array(years);
    let term = 0;
    for (let year = 0; year < years; year += 1) {
      let sum = 0;
      for (let month = 0; month < 12; month += 1) {
        term = rho * term + Math.sqrt(1 - rho * rho) * draw();
        sum += term;
      }
      means[year] = sum / 12;
    }
    const variance = means.reduce((a, b) => a + b * b, 0) / years;
    let cross = 0;
    for (let year = 1; year < years; year += 1) cross += (means[year] as number) * (means[year - 1] as number);
    expect(variance).toBeCloseTo(yearlyAverageVariance(rho), 1);
    expect(cross / years / variance).toBeCloseTo(yearlyAverageCorrelation(rho), 1);
  });

  it('finds the monthly carry-over behind a yearly correlation', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.02, max: 0.99, noNaN: true }), (rho) => {
        expect(monthlyPersistence(yearlyAverageCorrelation(rho))).toBeCloseTo(rho, 6);
      }),
    );
    expect(monthlyPersistence(-0.2)).toBe(0);
    expect(monthlyPersistence(0)).toBe(0);
    expect(monthlyPersistence(1)).toBe(0.995);
  });

  it('pools the year-to-year correlation of many short series, adding back what short series lose', () => {
    const pairs = [1, 1, -1, -1, 1, 1, -1, -1];
    // Raw: 1/8; corrected by (1 + 3r)/n = 1.375/8.
    expect(pooledYearlyCorrelation([pairs, pairs])).toBeCloseTo(0.125 + 0.171875, 12);
    // Never outside what a correlation can be.
    expect(pooledYearlyCorrelation([[1, -1, 1, -1, 1, -1, 1, -1, 1, -1]])).toBe(-1);
    expect(pooledYearlyCorrelation([[0, 0, 0]])).toBe(0);
    expect(pooledYearlyCorrelation([])).toBe(0);
    const steady = Array.from({ length: 50 }, () => 1);
    expect(pooledYearlyCorrelation([steady])).toBe(1);
  });
});

describe('growth of a level that departs from its path and returns', () => {
  it('reverses from year to year: by half when the departure is gone in a month, less as it lingers', () => {
    expect(deviationGrowthCorrelation(0)).toBeCloseTo(-0.5, 12);
    expect(deviationGrowthCorrelation(0.5)).toBeGreaterThan(-0.5);
    expect(deviationGrowthCorrelation(0.9)).toBeLessThan(0);
    // A departure that hardly fades is a wandering level, whose yearly averages grow in runs, not reversals.
    expect(deviationGrowthCorrelation(0.99)).toBeGreaterThan(0);
    expect(deviationGrowthCorrelation(0.99)).toBeLessThan(0.25);
    // Yearly averages of unrelated months: growth is the difference of two of them.
    expect(deviationGrowthVariance(0)).toBeCloseTo(2 / 12, 12);
  });

  it('finds the monthly carry-over behind a yearly reversal', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.05, max: 0.99, noNaN: true }), (phi) => {
        expect(deviationPersistence(deviationGrowthCorrelation(phi))).toBeCloseTo(phi, 5);
      }),
    );
    expect(deviationPersistence(-0.7)).toBe(0);
    expect(deviationGrowthCorrelation(deviationPersistence(0))).toBeCloseTo(0, 9);
    expect(deviationPersistence(0.9)).toBe(0.995);
  });
});

describe('regression across counties', () => {
  it('solves a small system, and says when there is no single answer', () => {
    expect(solve([[2, 1], [1, 3]], [5, 10])).toEqual([1, 3]);
    expect(solve([[1, 2], [2, 4]], [1, 2])).toBeNull();
  });

  it('recovers each sector\'s effect, whatever the weights, and ignores counties with no weight', () => {
    const a = [0.1, -0.2, 0.3, 0, -0.1, 0.25, 0.4];
    const b = [0.05, 0.1, -0.3, 0.2, 0, -0.15, 0.4];
    const y = a.map((v, i) => 0.01 + 2 * v - 0.5 * (b[i] as number));
    y[6] = 99;
    const found = weightedRegression(y, [a, b], [1, 5, 2, 9, 3, 4, 0]);
    expect(found?.[0]).toBeCloseTo(2, 10);
    expect(found?.[1]).toBeCloseTo(-0.5, 10);
    expect(weightedRegression([1, 2], [[1, 1]], [1, 1])).toBeNull();
  });
});

describe('yearly averages of a national series', () => {
  const rows = 48;
  const column = (firstRow: number, lastRow: number, name: string): MacroHistoryMeta['columns'][number] => ({ name, label: name, unit: 'rate', frequency: 'monthly', firstRow, lastRow, estimatedFromRow: null, filledRows: [], source: 'test' });
  const meta: MacroHistoryMeta = { schemaVersion: 1, file: 'history.bin', count: rows, start: '2022-07', end: '2026-06', monthIndexOfLastRow: -1, columns: [column(0, rows - 1, 'full'), column(8, rows - 1, 'late')] };
  // Row r is month 2022-07 + r; the value is the row number.
  const macro: ColumnTable = { count: rows, columns: { full: Float64Array.from({ length: rows }, (_, r) => r), late: Float64Array.from({ length: rows }, (_, r) => r) }, types: { full: 'f64', late: 'f64' } };

  it('averages the twelve months of each year the series covers in full', () => {
    // 2023 is rows 6 to 17, 2024 rows 18 to 29; 2022 and 2026 are part years.
    expect(Array.from(nationalYearly(macro, meta, 'full', [2022, 2023, 2024, 2026]))).toEqual([Number.NaN, 11.5, 23.5, Number.NaN]);
    // A series that starts in March 2023 has no figure for 2023.
    expect(Array.from(nationalYearly(macro, meta, 'late', [2023, 2024]))).toEqual([Number.NaN, 23.5]);
  });

  it('names a series the history does not have', () => {
    expect(() => nationalYearly(macro, meta, 'absent', [2023])).toThrow(/no series "absent"/);
  });
});

describe('the regional config file', () => {
  it('parses, with every season adding to a whole year and one entry for each market', async () => {
    const config = await loadRegionalConfig();
    for (const season of config.hazards.seasons) for (const profile of season.profiles) expect(profile.months.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(new Set(config.freelyAssociated.map((entry) => entry.fips)).size).toBe(config.freelyAssociated.length);
    // Only the first season of a hazard may be without states: it is the default.
    for (const season of config.hazards.seasons) expect(season.profiles.slice(1).every((profile) => (profile.states?.length ?? 0) > 0)).toBe(true);
  });
});
