/**
 * The national economy's series, laid out once from config (04_macro_economy.md §1). Every series
 * has a place in one vector of numbers, which is what the state holds for the month and what the
 * history keeps a row of for each month.
 *
 * Rates, growth rates and gaps are decimals per year. Levels are in the unit of the starting
 * data (dollars, an index, units a year).
 */
import type { MacroModelConfig } from '@denovo/config';
import { exp } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';

/** Series every model has, whatever its config. `latent` series are the model's own workings, never shown as data. */
const CORE = [
  ['fedFundsTargetLower', 'rate'],
  ['fedFundsTargetUpper', 'rate'],
  ['fedFundsEffective', 'rate'],
  ['interestOnReserves', 'rate'],
  ['discountRate', 'rate'],
  ['sofr', 'rate'],
  ['primeRate', 'rate'],
  ['fedStance', 'rate', 'latent'],
  ['policyRuleRate', 'rate', 'latent'],
  ['neutralRealRate', 'rate', 'latent'],
  ['balanceSheet', 'level', 'latent'],
  ['termPremium', 'rate', 'latent'],
  ['expectedPolicy10y', 'rate', 'latent'],
  ['curvature', 'rate', 'latent'],
  ['bbbSpread', 'rate'],
  ['bbbYield', 'rate'],
  ['bbbResidual', 'rate', 'latent'],
  ['mortgageSpread', 'rate'],
  ['mortgage30y', 'rate'],
  ['mortgageResidual', 'rate', 'latent'],
  ['outputGap', 'rate', 'latent'],
  ['outputGapCore', 'rate', 'latent'],
  ['outputGapNoise', 'rate', 'latent'],
  ['potentialGrowth', 'rate', 'latent'],
  ['realGdp', 'dollars'],
  ['realGdpGrowth', 'rate', 'latent'],
  ['nominalGdp', 'dollars'],
  ['unemploymentRate', 'rate'],
  ['nairu', 'rate', 'latent'],
  ['laborWedge', 'rate', 'latent'],
  ['realDisposableIncome', 'dollars'],
  ['disposableIncome', 'dollars'],
  ['trendInflation', 'rate', 'latent'],
  ['inflationExpectations', 'rate', 'latent'],
  ['credibility', 'level', 'latent'],
  ['supplyPressure', 'rate', 'latent'],
  ['cpiInflation', 'rate'],
  ['consumerPriceIndex', 'index'],
  ['cpiInflation12m', 'rate'],
  ['equityIndex', 'index'],
  ['equityTrend', 'index', 'latent'],
  ['equityReturn', 'rate'],
  ['volatilityIndex', 'level'],
  ['volatilityResidual', 'level', 'latent'],
  ['housePriceIndex', 'index'],
  ['housePriceGrowth', 'rate', 'latent'],
  ['housePriceGrowth12m', 'rate'],
  ['affordability', 'level', 'latent'],
  ['crePriceIndex', 'index'],
  ['creRateAnchor', 'rate', 'latent'],
  ['creditGap', 'rate', 'latent'],
  ['tighteningBusiness', 'share'],
  ['tighteningCommercialRealEstate', 'share'],
  ['tighteningConsumer', 'share'],
  ['applicantShift', 'share'],
  ['recessionHazard', 'rate', 'latent'],
  ['recessionProbability12m', 'share', 'latent'],
  ['consensusRecessionProbability', 'share'],
  ['bankStress', 'level'],
] as const;

export type MacroUnit = 'rate' | 'share' | 'index' | 'dollars' | 'level';
export type CoreSeries = (typeof CORE)[number][0];

export interface MacroLayout {
  /** Every series, in the order of the vector. */
  readonly names: readonly string[];
  readonly units: readonly MacroUnit[];
  /** True for the model's own workings. */
  readonly latent: readonly boolean[];
  readonly index: Readonly<Record<string, number>>;
  readonly count: number;
  /** Position of each core series. */
  readonly at: Readonly<Record<CoreSeries, number>>;
  /** Treasury maturities, months, and where each yield sits. */
  readonly tenors: readonly number[];
  readonly yieldAt: readonly number[];
  /** Nelson-Siegel loadings of each maturity on slope and curvature. */
  readonly slopeLoading: readonly number[];
  readonly curveLoading: readonly number[];
  /** Positions among the tenors of the three anchors of the curve. */
  readonly tenor3m: number;
  readonly tenor2y: number;
  readonly tenor10y: number;
  /** Price index, vacancy and fair value of each commercial property type, in config order. */
  readonly crePriceAt: readonly number[];
  readonly creVacancyAt: readonly number[];
  readonly creFairAt: readonly number[];
  /** Auxiliary series, in config order. */
  readonly auxiliaryAt: readonly number[];
}

/** "treasury3m", "treasury10y": the names the starting data uses. */
export function treasuryName(months: number): string {
  return months % MONTHS_PER_YEAR === 0 ? `treasury${months / MONTHS_PER_YEAR}y` : `treasury${months}m`;
}

const capitalized = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

/** Nelson-Siegel loadings at a maturity: slope (1 − e^−x)/x and curvature slope − e^−x, with x = decay × months. */
export function nelsonSiegel(decayPerMonth: number, months: number): { slope: number; curve: number } {
  const x = decayPerMonth * months;
  const decay = exp(-x);
  const slope = (1 - decay) / x;
  return { slope, curve: slope - decay };
}

export function buildMacroLayout(config: MacroModelConfig): MacroLayout {
  const names: string[] = [];
  const units: MacroUnit[] = [];
  const latent: boolean[] = [];
  const add = (name: string, unit: MacroUnit, hidden = false): number => {
    if (names.includes(name)) throw new RangeError(`macro series "${name}" is defined twice`);
    names.push(name);
    units.push(unit);
    latent.push(hidden);
    return names.length - 1;
  };
  for (const [name, unit, hidden] of CORE) add(name, unit, hidden === 'latent');
  const tenors = [...config.curve.tenorsMonths];
  const yieldAt = tenors.map((months) => add(treasuryName(months), 'rate'));
  const loadings = tenors.map((months) => nelsonSiegel(config.curve.decayPerMonth, months));
  const crePriceAt = config.commercialRealEstate.types.map((type) => add(`crePrice${capitalized(type.id)}`, 'index'));
  const creVacancyAt = config.commercialRealEstate.types.map((type) => add(`creVacancy${capitalized(type.id)}`, 'share'));
  const creFairAt = config.commercialRealEstate.types.map((type) => add(`creFairValue${capitalized(type.id)}`, 'index', true));
  const auxiliaryAt = config.auxiliary.map((series) => add(series.id, series.kind === 'level' ? 'level' : series.additive ? 'rate' : 'level'));
  const index = Object.fromEntries(names.map((name, i) => [name, i]));
  return {
    names,
    units,
    latent,
    index,
    count: names.length,
    at: Object.fromEntries(CORE.map(([name]) => [name, index[name] as number])) as Record<CoreSeries, number>,
    tenors,
    yieldAt,
    slopeLoading: loadings.map((l) => l.slope),
    curveLoading: loadings.map((l) => l.curve),
    tenor3m: tenors.indexOf(3),
    tenor2y: tenors.indexOf(24),
    tenor10y: tenors.indexOf(120),
    crePriceAt,
    creVacancyAt,
    creFairAt,
    auxiliaryAt,
  };
}
