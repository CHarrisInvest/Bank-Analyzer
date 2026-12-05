/**
 * Long-run behaviour of the national model, measured by running it (22_calibration_and_validation.md
 * §1): how often and how long recessions come, how far unemployment and prices move in them, and
 * the ordinary range of rates, inflation and markets. `pnpm sim:calibrate` prints these against
 * their bands and the calibration tests assert them.
 */
import type { EconomicVolatility } from '@denovo/config';
import type { MacroInitialState } from '@denovo/data-schema';
import { derivedRng, parseSeed } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';
import { stepNational } from './national';
import { updateOutlook } from './outlook';
import { createMacroState, type MacroModel, type RecessionOrder } from './state';

export interface RecessionRecord {
  readonly severity: string;
  readonly type: string;
  readonly months: number;
  /** Largest rise in the unemployment rate over its level before the recession, up to a year after it ends. */
  readonly unemploymentRise: number;
  /** Largest falls from the level before the recession, up to three years after its start. */
  readonly equity: number;
  readonly housePrices: number;
  readonly crePrices: number;
  readonly realGdp: number;
  /** Widest BBB spread and highest volatility index. */
  readonly spread: number;
  readonly volatility: number;
  /** True when the curve had been inverted in any of the 18 months before. */
  readonly inversionBefore: boolean;
}

export interface MacroMoments {
  readonly months: number;
  readonly recessionShare: number;
  readonly expansionYears: { readonly mean: number; readonly p10: number; readonly p90: number; readonly count: number };
  readonly recessionMonths: { readonly mean: number; readonly shortest: number; readonly longest: number };
  readonly severityShares: Readonly<Record<string, number>>;
  readonly recessions: readonly RecessionRecord[];
  readonly unemployment: { readonly mean: number; readonly sd: number; readonly lowest: number; readonly highest: number };
  readonly inflation: { readonly mean: number; readonly sd: number; readonly shareOver4: number; readonly yearOnYearCorrelation: number };
  readonly policyRate: { readonly mean: number; readonly sd: number; readonly shareAtFloor: number };
  readonly tenYear: { readonly mean: number; readonly sd: number };
  readonly slope: { readonly mean: number; readonly sd: number; readonly shareInverted: number };
  readonly shareOfRecessionsAfterInversion: number;
  readonly realGrowth: { readonly mean: number; readonly quarterlySd: number };
  readonly equity: { readonly yearlyReturn: number; readonly yearlySd: number; readonly worstDrawdown: number };
  readonly housePrices: { readonly yearlyGrowth: number; readonly shareOfYearsFalling: number };
  readonly crePrices: { readonly yearlyGrowth: number };
  readonly spread: { readonly mean: number; readonly p95: number };
  readonly volatilityIndex: { readonly mean: number; readonly p95: number };
  readonly mortgageSpread: { readonly mean: number };
}

const mean = (values: readonly number[]) => (values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const sd = (values: readonly number[]) => {
  const m = mean(values);
  return Math.sqrt(mean(values.map((v) => (v - m) * (v - m))));
};
const quantile = (values: readonly number[], q: number) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] as number;
};

export interface MomentsRun {
  readonly seeds: number;
  readonly years: number;
  readonly setting: EconomicVolatility;
  /** Seeds are named `${seedPrefix}-${n}`. */
  readonly seedPrefix?: string;
}

interface Path {
  readonly inRecession: Uint8Array;
  readonly series: Readonly<Record<string, Float64Array>>;
  readonly starts: { month: number; severity: string; type: string; months: number }[];
}

const TRACKED = ['unemploymentRate', 'cpiInflation12m', 'fedFundsTargetLower', 'treasury10y', 'treasury3m', 'realGdp', 'equityIndex', 'housePriceIndex', 'crePriceIndex', 'bbbSpread', 'volatilityIndex', 'mortgageSpread'] as const;

/** One long stochastic run from the starting data. The first `burnIn` months are played and left out. */
function runPath(model: MacroModel, initial: MacroInitialState, seed: string, months: number, setting: EconomicVolatility, startMonthOfYear: number, order: (month: number) => RecessionOrder | null = () => null): Path {
  const state = createMacroState(model, initial, setting);
  const master = parseSeed(seed);
  const series = Object.fromEntries(TRACKED.map((name) => [name, new Float64Array(months)])) as Record<(typeof TRACKED)[number], Float64Array>;
  const inRecession = new Uint8Array(months);
  const starts: Path['starts'] = [];
  for (let month = 0; month < months; month++) {
    const was = state.inRecession;
    // One generator a month, so a path does not depend on how many numbers earlier months drew.
    stepNational(model, state, { month, monthOfYear: ((startMonthOfYear - 1 + month) % MONTHS_PER_YEAR) + 1, rng: derivedRng(master, 'macro', 0, month), order: order(month) });
    if (!was && state.recession) starts.push({ month, severity: state.recession.severity, type: state.recession.type, months: state.recession.duration });
    inRecession[month] = state.inRecession ? 1 : 0;
    for (const name of TRACKED) (series[name] as Float64Array)[month] = state.values[model.layout.index[name] as number] as number;
  }
  return { inRecession, series, starts };
}

/** The behaviour of the model over `seeds` runs of `years` each. */
export function measureMacro(model: MacroModel, initial: MacroInitialState, run: MomentsRun, startMonthOfYear = 7): MacroMoments {
  const months = run.years * MONTHS_PER_YEAR;
  const pooled: Record<string, number[]> = { unemployment: [], inflation: [], policy: [], tenYear: [], slope: [], spread: [], volatility: [], mortgageSpread: [], quarterlyGrowth: [], yearlyGrowth: [], equityYear: [], houseYear: [], creYear: [], inflationNow: [], inflationYearAgo: [] };
  const expansions: number[] = [];
  const recessions: RecessionRecord[] = [];
  let recessionMonths = 0;
  let worstDrawdown = 0;
  const floor = model.config.fed.lowestLower;

  for (let s = 0; s < run.seeds; s++) {
    const path = runPath(model, initial, `${run.seedPrefix ?? 'calibration'}-${s}`, months, run.setting, startMonthOfYear);
    const of = (name: (typeof TRACKED)[number]) => path.series[name] as Float64Array;
    const [unemployment, equity, house, cre, gdp, spread, volatility, tenYear, threeMonth] = [of('unemploymentRate'), of('equityIndex'), of('housePriceIndex'), of('crePriceIndex'), of('realGdp'), of('bbbSpread'), of('volatilityIndex'), of('treasury10y'), of('treasury3m')];
    let peak = 0;
    for (let m = 0; m < months; m++) {
      recessionMonths += path.inRecession[m] as number;
      pooled.unemployment?.push(unemployment[m] as number);
      pooled.inflation?.push(of('cpiInflation12m')[m] as number);
      pooled.policy?.push(of('fedFundsTargetLower')[m] as number);
      pooled.tenYear?.push(tenYear[m] as number);
      pooled.slope?.push((tenYear[m] as number) - (threeMonth[m] as number));
      pooled.spread?.push(spread[m] as number);
      pooled.volatility?.push(volatility[m] as number);
      pooled.mortgageSpread?.push(of('mortgageSpread')[m] as number);
      peak = Math.max(peak, equity[m] as number);
      worstDrawdown = Math.min(worstDrawdown, (equity[m] as number) / peak - 1);
      if (m >= 3 && m % 3 === 2) {
        const quarter = (gdp[m] as number) / (gdp[m - 3] as number);
        pooled.quarterlyGrowth?.push(quarter * quarter * quarter * quarter - 1);
      }
      if (m >= MONTHS_PER_YEAR && m % MONTHS_PER_YEAR === MONTHS_PER_YEAR - 1) {
        const year = (values: Float64Array) => (values[m] as number) / (values[m - MONTHS_PER_YEAR] as number) - 1;
        pooled.yearlyGrowth?.push(year(gdp));
        pooled.equityYear?.push(year(equity));
        pooled.houseYear?.push(year(house));
        pooled.creYear?.push(year(cre));
        pooled.inflationNow?.push(of('cpiInflation12m')[m] as number);
        pooled.inflationYearAgo?.push(of('cpiInflation12m')[m - MONTHS_PER_YEAR] as number);
      }
    }
    // Expansions between two recessions of the run, and each recession's marks.
    path.starts.forEach((start, i) => {
      const end = start.month + start.months;
      const next = path.starts[i + 1];
      if (next) expansions.push((next.month - end) / MONTHS_PER_YEAR);
      if (start.month === 0 || end + MONTHS_PER_YEAR >= months) return;
      const before = start.month - 1;
      const range = (values: Float64Array, from: number, to: number, pick: (a: number, b: number) => number) => {
        let found = values[from] as number;
        for (let m = from; m <= Math.min(to, months - 1); m++) found = pick(found, values[m] as number);
        return found;
      };
      const horizon = start.month + 3 * MONTHS_PER_YEAR;
      let inverted = false;
      for (let m = Math.max(0, start.month - 18); m < start.month; m++) if ((tenYear[m] as number) < (threeMonth[m] as number)) inverted = true;
      recessions.push({
        severity: start.severity,
        type: start.type,
        months: start.months,
        unemploymentRise: range(unemployment, before, end + MONTHS_PER_YEAR, Math.max) - (unemployment[before] as number),
        equity: range(equity, before, horizon, Math.min) / (equity[before] as number) - 1,
        housePrices: range(house, before, horizon, Math.min) / (house[before] as number) - 1,
        crePrices: range(cre, before, horizon, Math.min) / (cre[before] as number) - 1,
        realGdp: range(gdp, before, horizon, Math.min) / (gdp[before] as number) - 1,
        spread: range(spread, before, end, Math.max),
        volatility: range(volatility, before, end, Math.max),
        inversionBefore: inverted,
      });
    });
  }

  const total = run.seeds * months;
  const share = (values: readonly number[], test: (v: number) => boolean) => values.filter(test).length / Math.max(1, values.length);
  const correlation = (a: readonly number[], b: readonly number[]) => {
    const [ma, mb] = [mean(a), mean(b)];
    const cov = mean(a.map((x, i) => (x - ma) * ((b[i] as number) - mb)));
    return cov / (sd(a) * sd(b) || 1);
  };
  const all = (name: string) => pooled[name] as number[];
  const severityShares: Record<string, number> = {};
  for (const r of recessions) severityShares[r.severity] = (severityShares[r.severity] ?? 0) + 1 / recessions.length;
  const lengths = recessions.map((r) => r.months);
  return {
    months: total,
    recessionShare: recessionMonths / total,
    expansionYears: { mean: mean(expansions), p10: quantile(expansions, 0.1), p90: quantile(expansions, 0.9), count: expansions.length },
    recessionMonths: { mean: mean(lengths), shortest: Math.min(...lengths), longest: Math.max(...lengths) },
    severityShares,
    recessions,
    unemployment: { mean: mean(all('unemployment')), sd: sd(all('unemployment')), lowest: Math.min(...all('unemployment')), highest: Math.max(...all('unemployment')) },
    inflation: { mean: mean(all('inflation')), sd: sd(all('inflation')), shareOver4: share(all('inflation'), (v) => v > 0.04), yearOnYearCorrelation: correlation(all('inflationNow'), all('inflationYearAgo')) },
    policyRate: { mean: mean(all('policy')), sd: sd(all('policy')), shareAtFloor: share(all('policy'), (v) => v <= floor) },
    tenYear: { mean: mean(all('tenYear')), sd: sd(all('tenYear')) },
    slope: { mean: mean(all('slope')), sd: sd(all('slope')), shareInverted: share(all('slope'), (v) => v < 0) },
    shareOfRecessionsAfterInversion: share(recessions.map((r) => (r.inversionBefore ? 1 : 0)), (v) => v === 1),
    realGrowth: { mean: mean(all('yearlyGrowth')), quarterlySd: sd(all('quarterlyGrowth')) },
    equity: { yearlyReturn: mean(all('equityYear')), yearlySd: sd(all('equityYear')), worstDrawdown },
    housePrices: { yearlyGrowth: mean(all('houseYear')), shareOfYearsFalling: share(all('houseYear'), (v) => v < 0) },
    crePrices: { yearlyGrowth: mean(all('creYear')) },
    spread: { mean: mean(all('spread')), p95: quantile(all('spread'), 0.95) },
    volatilityIndex: { mean: mean(all('volatility')), p95: quantile(all('volatility'), 0.95) },
    mortgageSpread: { mean: mean(all('mortgageSpread')) },
  };
}

/** The marks of one recession started on purpose in a quiet economy: the shape a severity and type give. */
export function measureRecession(model: MacroModel, initial: MacroInitialState, order: RecessionOrder, startAfterMonths = 24): RecessionRecord & { readonly peakUnemployment: number } {
  const months = startAfterMonths + 6 * MONTHS_PER_YEAR;
  const state = createMacroState(model, initial, 'historical');
  const names = ['unemploymentRate', 'equityIndex', 'housePriceIndex', 'crePriceIndex', 'realGdp', 'bbbSpread', 'volatilityIndex'] as const;
  const series = Object.fromEntries(names.map((name) => [name, new Float64Array(months)])) as Record<(typeof names)[number], Float64Array>;
  let length = 0;
  for (let month = 0; month < months; month++) {
    stepNational(model, state, { month, monthOfYear: ((6 + month) % MONTHS_PER_YEAR) + 1, rng: null, order: month === startAfterMonths ? order : null });
    if (month === startAfterMonths && state.recession) length = state.recession.duration;
    for (const name of names) series[name][month] = state.values[model.layout.index[name] as number] as number;
  }
  const before = startAfterMonths - 1;
  const extreme = (name: (typeof names)[number], pick: (a: number, b: number) => number) => {
    let found = series[name][before] as number;
    for (let m = before; m < months; m++) found = pick(found, series[name][m] as number);
    return found;
  };
  const fall = (name: (typeof names)[number]) => extreme(name, Math.min) / (series[name][before] as number) - 1;
  return {
    severity: order.severity,
    type: order.type,
    months: length,
    unemploymentRise: extreme('unemploymentRate', Math.max) - (series.unemploymentRate[before] as number),
    peakUnemployment: extreme('unemploymentRate', Math.max),
    equity: fall('equityIndex'),
    housePrices: fall('housePriceIndex'),
    crePrices: fall('crePriceIndex'),
    realGdp: fall('realGdp'),
    spread: extreme('bbbSpread', Math.max),
    volatility: extreme('volatilityIndex', Math.max),
    inversionBefore: false,
  };
}

export interface ConsensusMoments {
  readonly recessions: number;
  /** Months a recession ran before the survey's forecasters saw it: mean, shortest and longest. */
  readonly monthsToSee: { readonly mean: number; readonly shortest: number; readonly longest: number };
  /** The highest recession probability the survey gave before forecasters saw a recession. */
  readonly highestProbabilityUnseen: number;
  /** Mean of the survey's probability in the month before a recession began, and in quiet months. */
  readonly probabilityBeforeRecession: number;
  readonly probabilityInQuietMonths: number;
  /**
   * Mean absolute error of the survey's unemployment forecast twelve months ahead: for forecasts
   * made in the six months before a recession began, and for those made in quiet months (two
   * years or more from any recession).
   */
  readonly unemploymentErrorAtTurns: number;
  readonly unemploymentErrorInQuietMonths: number;
}

/** How the consensus survey behaves around turning points, over `seeds` runs of `years` each with the survey taken every month. */
export function measureConsensus(model: MacroModel, initial: MacroInitialState, run: MomentsRun, startMonthOfYear = 7): ConsensusMoments {
  const months = run.years * MONTHS_PER_YEAR;
  const { layout } = model;
  const { at, count } = layout;
  const lags: number[] = [];
  const before: number[] = [];
  const quiet: number[] = [];
  const turnErrors: number[] = [];
  const quietErrors: number[] = [];
  let highestUnseen = 0;
  for (let s = 0; s < run.seeds; s++) {
    const state = createMacroState(model, initial, run.setting);
    const master = parseSeed(`${run.seedPrefix ?? 'consensus'}-${s}`);
    const unemployment = new Float64Array(months);
    const forecast = new Float64Array(months);
    const probability = new Float64Array(months);
    const inRecession = new Uint8Array(months);
    const starts: number[] = [];
    let waiting = -1;
    for (let month = 0; month < months; month++) {
      const monthOfYear = ((startMonthOfYear - 1 + month) % MONTHS_PER_YEAR) + 1;
      const was = state.inRecession;
      stepNational(model, state, { month, monthOfYear, rng: derivedRng(master, 'macro', 0, month) });
      updateOutlook(model, state, { month, monthOfYear, year: Math.floor(month / MONTHS_PER_YEAR), rng: derivedRng(master, 'macro', 1, month) });
      if (!was && state.inRecession) {
        starts.push(month);
        waiting = month;
      }
      if (waiting >= 0 && (state.outlook.perceivedRecession || !state.inRecession)) {
        if (state.outlook.perceivedRecession) lags.push(month - waiting);
        waiting = -1;
      }
      unemployment[month] = state.values[at.unemploymentRate] as number;
      probability[month] = state.values[at.consensusRecessionProbability] as number;
      inRecession[month] = state.inRecession ? 1 : 0;
      forecast[month] = state.outlook.path[(MONTHS_PER_YEAR - 1) * count + at.unemploymentRate] as number;
      if (!state.outlook.perceivedRecession && !(was && !state.inRecession)) highestUnseen = Math.max(highestUnseen, state.inRecession || waiting >= 0 ? (probability[month] as number) : 0);
    }
    const nearest = (month: number) => {
      let distance = Infinity;
      for (let m = Math.max(0, month - 2 * MONTHS_PER_YEAR); m < Math.min(months, month + 2 * MONTHS_PER_YEAR); m++) if (inRecession[m] === 1) distance = Math.min(distance, Math.abs(m - month));
      return distance;
    };
    for (const start of starts) if (start > 0) before.push(probability[start - 1] as number);
    for (let month = 0; month + MONTHS_PER_YEAR < months; month++) {
      const error = Math.abs((forecast[month] as number) - (unemployment[month + MONTHS_PER_YEAR] as number));
      if (starts.some((start) => month < start && month >= start - 6)) turnErrors.push(error);
      else if (nearest(month) === Infinity) {
        quietErrors.push(error);
        quiet.push(probability[month] as number);
      }
    }
  }
  return {
    recessions: lags.length,
    monthsToSee: { mean: mean(lags), shortest: Math.min(...lags), longest: Math.max(...lags) },
    highestProbabilityUnseen: highestUnseen,
    probabilityBeforeRecession: mean(before),
    probabilityInQuietMonths: mean(quiet),
    unemploymentErrorAtTurns: mean(turnErrors),
    unemploymentErrorInQuietMonths: mean(quietErrors),
  };
}
