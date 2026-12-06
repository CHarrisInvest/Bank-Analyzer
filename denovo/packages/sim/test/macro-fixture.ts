/**
 * Starting data for tests: the national figures of June 2026 as published, with five years of
 * history drawn as straight lines to them. The game itself starts from the data pipeline's
 * `macro/initial-state.json`; this stands in for it so tests need no data files.
 */
import { macroInitialStateSchema, type MacroInitialState } from '@denovo/data-schema';
import { pow } from '../src/core/dmath';
import type { EngineAssets } from '../src/index';

const LATEST: Readonly<Record<string, number>> = {
  fedFundsEffective: 0.0363,
  fedFundsTargetUpper: 0.0375,
  fedFundsTargetLower: 0.035,
  interestOnReserves: 0.0365,
  sofr: 0.03628,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0411,
  treasury5y: 0.0421,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
  mortgage30y: 0.0649,
  primeRate: 0.0675,
  bbbYield: 0.05427,
  volatilityIndex: 17.9,
  realGdp: 24_408_011_000_000,
  nominalGdp: 32_563_030_000_000,
  realDisposableIncome: 18_335_300_000_000,
  disposableIncome: 24_037_500_000_000,
  consumerSpending: 22_095_500_000_000,
  savingRate: 0.042,
  unemploymentRate: 0.042,
  retailSales: 732_898_000_000,
  consumerPriceIndex: 332.568,
  usedVehiclePriceIndex: 179.591,
  oilPrice: 84.81,
  farmPriceIndex: 242.702,
  housingStarts: 1_439_000,
  buildingPermits: 1_374_000,
  newHomeSales: 680_000,
  existingHomeSales: 4_130_000,
  vehicleSales: 17_217_000,
  housePriceIndex: 332.34,
  bankDeposits: 19_334_623_975_000,
  consumerCredit: 5_170_754_930_000,
  retailMoneyFunds: 3_022_080_000_000,
  sloosCiLarge: 0.081,
  sloosCiSmall: 0.066,
  sloosCard: 0.02,
  sloosAuto: -0.02,
  sloosCreConstruction: 0.049,
  sloosCreNonresidential: -0.033,
  sloosCreMultifamily: 0,
  equityIndex: 69_057.1,
  crePriceIndex: 315.105,
  realGdpGrowth: 0.0222,
  cpiInflation1m: 0.025,
  cpiInflation3m: 0.0278,
  cpiInflation12m: 0.0346,
  housePriceGrowth12m: 0.0162,
};

/** Yearly growth of the series whose history is drawn as a rising line; the rest are level. */
const GROWTH: Readonly<Record<string, number>> = {
  consumerPriceIndex: 0.0346,
  equityIndex: 0.1,
  housePriceIndex: 0.0162,
  realGdp: 0.022,
  nominalGdp: 0.055,
  realDisposableIncome: 0.014,
  disposableIncome: 0.049,
  crePriceIndex: 0.03,
};

export interface FixtureOptions {
  readonly months?: number;
  /** Replace or add starting values. */
  readonly values?: Readonly<Record<string, number>>;
  /** Leave these series out, as a build missing an input would. */
  readonly without?: readonly string[];
  readonly regime?: Partial<MacroInitialState['regime']>;
}

export function macroFixture(options: FixtureOptions = {}): MacroInitialState {
  const months = options.months ?? 60;
  const latest = Object.fromEntries(Object.entries({ ...LATEST, ...options.values }).filter(([name]) => !options.without?.includes(name)));
  const series = Object.fromEntries(
    Object.entries(latest).map(([name, value]) => {
      const growth = GROWTH[name] ?? 0;
      // The engine's own power function: the ** operator differs in the last bit between machines, and this history is what a pinned game starts from.
      return [name, Array.from({ length: months }, (_, row) => value * pow(1 + growth, (row - (months - 1)) / 12))];
    }),
  );
  return macroInitialStateSchema.parse({
    schemaVersion: 1,
    asOf: '2026-06-30',
    month: '2026-06',
    values: Object.fromEntries(Object.entries(latest).map(([name, value]) => [name, { value, estimated: false }])),
    recent: { start: '2021-07', months, series },
    regime: {
      state: 'expansion_late',
      inRecession: false,
      lastPeak: '2020-02',
      lastTrough: '2020-04',
      ageMonths: 74,
      indicators: {
        unemploymentRise: 0.001,
        termSpread: 0.0081,
        curveInversionMonths: 0,
        curveInversionWindowMonths: 36,
        realPolicyRate: 0.0017,
        oilPriceChange12m: 0.1,
        equityDrawdown: 0,
        creditToGdpGap: 0.01,
        creditToGdpGapYears: 10,
      },
      ...options.regime,
    },
  });
}

export const fixtureAssets = (options: FixtureOptions = {}): EngineAssets => ({ macro: macroFixture(options) });
