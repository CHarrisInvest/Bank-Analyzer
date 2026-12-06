/**
 * Regional data for tests: eight invented counties in four areas, laid out as the data pipeline
 * lays out `markets/regional.{json,bin}`. The game itself starts from the pipeline's files; this
 * stands in for them so tests need no data.
 *
 * Counties 0-2 share a metro area, 3-4 another, 5 is a metro area of its own, 6-7 are the rest of
 * a state. County 0 lives on energy, county 6 on farming; county 7 is an island with no data of
 * its own. Labor forces are equal, and the responses average 1 and the intercepts 0, so the
 * counties add up to the nation.
 */
import { IMPUTATION_LEVELS, REGIONAL_HAZARDS, REGIONAL_SECTORS, regionalMetaSchema, type ColumnTable, type RegionalMeta } from '@denovo/data-schema';
import type { EngineAssets, RegionalAssets } from '../src/index';
import { macroFixture, type FixtureOptions } from './macro-fixture';

export const COUNTIES = 8;
export const AREA_OF = [0, 0, 0, 1, 1, 2, 3, 3];
const same = (value: number) => Array.from({ length: COUNTIES }, () => value);

export const UNEMPLOYMENT_BETA = [1.4, 1.0, 0.8, 1.2, 0.9, 0.7, 1.1, 0.9];
/** Intercepts that average 0, as the responses average 1. */
export const UNEMPLOYMENT_ALPHA = [0.004, -0.002, -0.006, 0.006, 0.001, -0.004, 0.003, -0.002];
export const START_UNEMPLOYMENT = [0.07, 0.04, 0.03, 0.06, 0.035, 0.025, 0.05, 0.042];

const SECTOR_SHARES: Record<string, number[]> = {
  energy: [0.6, 0, 0, 0, 0, 0, 0, 0.01],
  agriculture: [0, 0, 0, 0, 0, 0, 0.4, 0.01],
  manufacturing: same(0.1),
  tourism: [0.04, 0.04, 0.04, 0.04, 0.04, 0.3, 0.04, 0.04],
  techFinance: [0.1, 0.5, 0.3, 0.2, 0.2, 0.2, 0.1, 0.25],
  government: same(0.1),
  healthEducation: same(0.09),
};
const NATIONAL_SHARES: Record<string, number> = { energy: 0.013, agriculture: 0.008, manufacturing: 0.1, tourism: 0.042, techFinance: 0.27, government: 0.1, healthEducation: 0.09 };

/** Events a year, yearly loss as a share of building value, and season by hazard; everything not listed is zero. */
const HAZARDS: Record<string, { frequency: number[]; lossRate: number[]; season?: number[] }> = {
  // County 1: two events a year costing 0.1% of building value each on average. County 7: the western Pacific season.
  hurricane: { frequency: [0, 2, 0.3, 0, 0, 0, 0, 0.2], lossRate: [0, 0.002, 0.0009, 0, 0, 0, 0, 0.004], season: [0, 0, 0, 0, 0, 0, 0, 1] },
  // Frequent and nearly harmless: many events a year, almost none of them damaging.
  hail: { frequency: same(10), lossRate: same(0.0002) },
  earthquake: { frequency: [0, 0, 0, 0.05, 0.05, 0, 0, 0.02], lossRate: [0, 0, 0, 0.001, 0.001, 0, 0, 0.0002] },
};

export interface RegionalFixtureOptions {
  /** A different number of counties: the eight are repeated in order to fill it. */
  readonly counties?: number;
  /** Replace columns of the table by name. */
  readonly columns?: Readonly<Record<string, readonly number[]>>;
  /** Leave these columns out, as a broken build would. */
  readonly without?: readonly string[];
  /** Change the description after it is built. */
  readonly meta?: (meta: RegionalMeta) => RegionalMeta;
}

export function regionalFixture(options: RegionalFixtureOptions = {}): RegionalAssets {
  const columns: Record<string, Float64Array> = {};
  const add = (name: string, values: readonly number[]) => {
    columns[name] = Float64Array.from(values);
  };
  add('area', AREA_OF);
  add('unemploymentAlpha', UNEMPLOYMENT_ALPHA);
  add('unemploymentBeta', UNEMPLOYMENT_BETA);
  add('unemploymentSd', [0.012, 0.008, 0.006, 0.01, 0.008, 0.006, 0.009, 0.008]);
  add('unemploymentWeight', [0.9, 0.8, 0.8, 0.7, 0.8, 0.9, 0.5, 0]);
  add('unemploymentLevel', [0, 0, 0, 0, 0, 0, 0, 4]);
  add('incomeAlpha', [0.002, 0, -0.002, 0.001, -0.001, 0, 0.001, -0.001]);
  add('incomeBeta', [1.2, 1.1, 0.9, 1.0, 0.9, 0.8, 1.1, 1.0]);
  add('incomeSd', [0.06, 0.02, 0.02, 0.03, 0.03, 0.025, 0.08, 0.03]);
  add('incomeWeight', same(0.1));
  add('incomeLevel', [0, 0, 0, 0, 0, 0, 0, 4]);
  add('housePricesAlpha', [0.004, 0, -0.004, 0.002, -0.002, 0, 0.001, -0.001]);
  add('housePricesBeta', [0.6, 1.6, 1.2, 1.0, 0.8, 1.4, 0.5, 0.9]);
  add('housePricesSd', same(0.045));
  add('housePricesWeight', same(0.15));
  add('housePricesLevel', [0, 0, 0, 0, 0, 0, 3, 4]);
  add('startUnemploymentRate', START_UNEMPLOYMENT);
  add('startUnemploymentChange1y', [0.004, 0, -0.002, 0.003, 0, 0, 0.001, 0]);
  add('housePriceChange1y', [0.01, 0.05, 0.03, 0.02, 0.01, 0.06, 0, 0.016]);
  add('personalIncomeGrowth', [0.06, 0.05, 0.04, 0.045, 0.04, 0.05, 0.03, 0.045]);
  add('laborForce', same(50_000));
  add('population', [100_000, 120_000, 90_000, 110_000, 100_000, 95_000, 105_000, 40_000]);
  add('populationGrowth', [0.01, 0.015, 0.005, 0, -0.005, 0.02, -0.01, 0.002]);
  add('personalIncome', [6e9, 9e9, 5e9, 6e9, 5e9, 6e9, 4.5e9, 1e9]);
  for (const sector of REGIONAL_SECTORS) add(`sector${sector.charAt(0).toUpperCase()}${sector.slice(1)}`, SECTOR_SHARES[sector] as number[]);
  for (const hazard of REGIONAL_HAZARDS) {
    add(`${hazard}Frequency`, HAZARDS[hazard]?.frequency ?? same(0));
    add(`${hazard}LossRate`, HAZARDS[hazard]?.lossRate ?? same(0));
    add(`${hazard}Season`, HAZARDS[hazard]?.season ?? same(0));
  }
  add('hazardLevel', [0, 0, 0, 0, 0, 0, 0, 5]);
  for (const [name, values] of Object.entries(options.columns ?? {})) add(name, values);
  const total = options.counties ?? COUNTIES;
  const kept = Object.fromEntries(
    Object.entries(columns)
      .filter(([name]) => !options.without?.includes(name))
      .map(([name, values]) => [name, values.length === total ? values : Float64Array.from({ length: total }, (_, c) => values[c % COUNTIES] as number)]),
  );

  const variable = (id: 'unemployment' | 'income' | 'housePrices', label: string, form: 'level' | 'growth', national: string, nationalMean: number, area: RegionalMeta['variables'][number]['area'], county: RegionalMeta['variables'][number]['county']): RegionalMeta['variables'][number] => ({
    id, label, form, national, nationalMean, years: { from: 2001, to: 2025, count: 25 },
    columns: { alpha: `${id}Alpha`, beta: `${id}Beta`, sd: `${id}Sd`, weight: `${id}Weight`, level: `${id}Level` },
    area, county,
  });
  const meta = regionalMetaSchema.parse({
    schemaVersion: 1,
    file: 'regional.bin',
    count: options.counties ?? COUNTIES,
    asOf: '2026-06',
    levels: [...IMPUTATION_LEVELS],
    areas: {
      count: 4,
      kind: ['cbsa', 'cbsa', 'cbsa', 'restOfState'],
      ref: [0, 1, 2, 0],
      sd: { unemployment: [0.008, 0.009, 0.006, 0.0085], income: [0.03, 0.03, 0.025, 0.05], housePrices: same(0.045).slice(0, 4) },
    },
    start: { unemploymentRate: 'startUnemploymentRate', unemploymentChange1y: 'startUnemploymentChange1y', housePriceChange1y: 'housePriceChange1y', personalIncomeGrowth: 'personalIncomeGrowth', laborForce: 'laborForce', population: 'population', populationGrowth: 'populationGrowth', personalIncome: 'personalIncome' },
    variables: [
      variable('unemployment', 'Unemployment rate', 'level', 'unemploymentRate', 0.056, { share: 0.68, yearlyCorrelation: 0.7, persistence: 0.955, sdFactor: 0.88 }, { kind: 'term', yearlyCorrelation: 0.73, persistence: 0.959, sdFactor: 0.6 }),
      variable('income', 'Personal income growth', 'growth', 'disposableIncome', 0.045, { share: 0.27, yearlyCorrelation: 0.17, persistence: 0.73, sdFactor: 0.9 }, { kind: 'deviation', yearlyCorrelation: -0.11, persistence: 0.93, sdFactor: 1.6 }),
      variable('housePrices', 'House price growth', 'growth', 'housePriceIndex', 0.046, { share: 0.82, yearlyCorrelation: 0.7, persistence: 0.955, sdFactor: 0.98 }, { kind: 'deviation', yearlyCorrelation: -0.22, persistence: 0.9, sdFactor: 0.7 }),
    ],
    sectors: REGIONAL_SECTORS.map((id) => ({ id, label: id, column: `sector${id.charAt(0).toUpperCase()}${id.slice(1)}`, nationalShare: NATIONAL_SHARES[id] as number })),
    hazards: REGIONAL_HAZARDS.map((id) => ({
      id,
      label: id,
      columns: { frequency: `${id}Frequency`, lossRate: `${id}LossRate`, season: `${id}Season` },
      seasons:
        id === 'hurricane'
          ? [
              { id: 'atlantic', label: 'Atlantic and Gulf, June to November', months: [0, 0, 0, 0, 0, 0.06, 0.09, 0.26, 0.37, 0.2, 0.02, 0] },
              { id: 'westernPacific', label: 'Western Pacific, all year', months: [0.02, 0.01, 0.02, 0.03, 0.05, 0.07, 0.12, 0.16, 0.15, 0.16, 0.13, 0.08] },
            ]
          : [{ id: 'anyMonth', label: 'No season', months: [0.0833, 0.0833, 0.0833, 0.0833, 0.0834, 0.0834, 0.0834, 0.0834, 0.0833, 0.0833, 0.0833, 0.0833] }],
    })),
    hazardLevel: 'hazardLevel',
  });
  const table: ColumnTable = { count: total, columns: kept, types: Object.fromEntries(Object.keys(kept).map((name) => [name, 'f64' as const])) };
  return { meta: options.meta ? options.meta(meta) : meta, table };
}

/** Starting data with a regional economy. */
export const regionalAssets = (macro: FixtureOptions = {}, regional: RegionalFixtureOptions = {}): EngineAssets => ({ macro: macroFixture(macro), regional: regionalFixture(regional) });
