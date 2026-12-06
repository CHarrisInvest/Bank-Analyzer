/**
 * The economy against its calibration bands (22_calibration_and_validation.md §1): every figure
 * a band names, measured by running the model, and whether it falls inside.
 */
import type { CalibrationBand, CalibrationConfig, EconomicVolatility } from '@denovo/config';
import type { MacroInitialState } from '@denovo/data-schema';
import { measureConsensus, measureMacro, measureRecession } from './moments';
import type { MacroModel } from './state';

export interface CalibrationRow extends CalibrationBand {
  readonly value: number;
  readonly pass: boolean;
}

/** Every measured figure by band id. The severity figures are of a demand-led recession with nothing random. */
export function macroMeasures(model: MacroModel, initial: MacroInitialState, run: CalibrationConfig['run'], setting: EconomicVolatility = 'historical'): Record<string, number> {
  const m = measureMacro(model, initial, { seeds: run.seeds, years: run.years, setting });
  const c = measureConsensus(model, initial, { seeds: run.consensusSeeds, years: run.years, setting });
  const shape = (severity: string) => measureRecession(model, initial, { severity, type: 'demand' });
  const [mild, moderate, severe, extreme] = [shape('mild'), shape('moderate'), shape('severe'), shape('extreme')];
  const share = (id: string) => m.severityShares[id] ?? 0;
  return {
    recessionShare: m.recessionShare,
    expansionYears: m.expansionYears.mean,
    expansionYearsP10: m.expansionYears.p10,
    expansionYearsP90: m.expansionYears.p90,
    recessionMonths: m.recessionMonths.mean,
    shareMild: share('mild'),
    shareModerate: share('moderate'),
    shareSevereOrWorse: share('severe') + share('extreme'),
    recessionsAfterInversion: m.shareOfRecessionsAfterInversion,
    unemploymentMean: m.unemployment.mean,
    inflationMean: m.inflation.mean,
    inflationSd: m.inflation.sd,
    inflationPersistence: m.inflation.yearOnYearCorrelation,
    policyRateMean: m.policyRate.mean,
    policyAtFloor: m.policyRate.shareAtFloor,
    slopeMean: m.slope.mean,
    slopeInverted: m.slope.shareInverted,
    growthMean: m.realGrowth.mean,
    growthQuarterlySd: m.realGrowth.quarterlySd,
    equityReturn: m.equity.yearlyReturn,
    equitySd: m.equity.yearlySd,
    housePriceGrowth: m.housePrices.yearlyGrowth,
    crePriceGrowth: m.crePrices.yearlyGrowth,
    spreadMean: m.spread.mean,
    volatilityMean: m.volatilityIndex.mean,
    mildUnemploymentRise: mild.unemploymentRise,
    moderateUnemploymentRise: moderate.unemploymentRise,
    severeUnemploymentRise: severe.unemploymentRise,
    extremeUnemploymentRise: extreme.unemploymentRise,
    severeRealGdp: severe.realGdp,
    severeHousePrices: severe.housePrices,
    severeCrePrices: severe.crePrices,
    severeEquity: severe.equity,
    consensusMonthsToSee: c.monthsToSee.mean,
    consensusHighestUnseen: c.highestProbabilityUnseen,
    consensusProbabilityRise: c.probabilityInQuietMonths > 0 ? c.probabilityBeforeRecession / c.probabilityInQuietMonths : 0,
    consensusErrorAtTurns: c.unemploymentErrorInQuietMonths > 0 ? c.unemploymentErrorAtTurns / c.unemploymentErrorInQuietMonths : 0,
  };
}

/** Each band with its measured figure. A band with no figure measured for it fails, so a renamed band cannot pass by default. */
export function againstBands(measures: Readonly<Record<string, number>>, bands: readonly CalibrationBand[]): CalibrationRow[] {
  return bands.map((band) => {
    const value = measures[band.id];
    const known = value !== undefined && Number.isFinite(value);
    return { ...band, value: known ? value : Number.NaN, pass: known && value >= band.low && value <= band.high };
  });
}
