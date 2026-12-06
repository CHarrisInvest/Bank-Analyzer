/**
 * The national economy's state, and how it is set up from the starting data
 * (04_macro_economy.md §7): the latest value and recent history of every series the data carries,
 * and the model's own workings inferred so that the first months of play continue the data.
 */
import type { EconomicVolatility, MacroModelConfig, OutlookConfig } from '@denovo/config';
import type { MacroInitialState, RegimeState } from '@denovo/data-schema';
import { exp, log } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import { buildMacroLayout, type CoreSeries, type MacroLayout } from './layout';
import { emptyOutlook, updateOutlook, type OutlookState } from './outlook';

/** Config and layout together: everything about the model that does not change during a game. */
export interface MacroModel {
  readonly config: MacroModelConfig;
  /** How the consensus survey is made, when data is published, and the forecast's scenarios. */
  readonly outlook: OutlookConfig;
  readonly layout: MacroLayout;
}

export function buildMacroModel(config: MacroModelConfig, outlook: OutlookConfig): MacroModel {
  const layout = buildMacroLayout(config);
  for (const series of outlook.series) {
    if (layout.index[series.id] === undefined) throw new RangeError(`macro/outlook.json: no series "${series.id}" in the economy`);
  }
  for (const name of Object.keys(outlook.publication.lagMonths)) {
    if (layout.index[name] === undefined) throw new RangeError(`macro/outlook.json: publication lag for "${name}", which is not a series of the economy`);
  }
  return { config, outlook, layout };
}

/** A recession in progress: what it was drawn as, and what it is heading for. */
export interface RecessionState {
  severity: string;
  type: string;
  /** Months of it played, counting the current one. */
  month: number;
  duration: number;
  /** Rise in unemployment and changes in prices from its start to their extremes, after the type's multiples. */
  unemploymentRise: number;
  equity: number;
  housePrices: number;
  crePrices: number;
  spreadAdd: number;
  volatilityPeak: number;
  frontLoading: number;
  recoverySpeed: number;
  /** The output gap, and unemployment beyond what the gap explains, in the month before it began. */
  startGap: number;
  startWedge: number;
}

/** What a recession is to be, when one is started on purpose (scenarios, tests). */
export interface RecessionOrder {
  readonly severity: string;
  readonly type: string;
  /** Left out, the length is the middle of the severity's range. */
  readonly months?: number;
  /** Replace the severity's own targets. */
  readonly unemploymentRise?: number;
  readonly equity?: number;
  readonly housePrices?: number;
  readonly crePrices?: number;
}

export type MacroNews =
  | { readonly month: number; readonly kind: 'rateDecision'; readonly from: number; readonly to: number; readonly emergency: boolean }
  | { readonly month: number; readonly kind: 'shock'; readonly shock: string }
  | { readonly month: number; readonly kind: 'turningPoint'; readonly point: 'peak' | 'trough'; readonly at: number }
  | { readonly month: number; readonly kind: 'fedLeadership' };

export interface TurningPoint {
  kind: 'peak' | 'trough';
  /** The last month of the expansion (peak) or of the recession (trough). */
  at: number;
}

export interface MacroState {
  setting: EconomicVolatility;
  /** This month's value of every series, in layout order. */
  values: Float64Array;
  /** One row of `values` per month, oldest first. */
  history: Float64Array;
  historyRows: number;
  /** MonthIndex of the first row. */
  historyFirstMonth: number;
  /** MonthIndex from which each series is an observation; before it the history repeats the first one. */
  observedFrom: Int32Array;
  inRecession: boolean;
  /** Months since the last recession ended. */
  expansionAge: number;
  recession: RecessionState | null;
  /** How fast the gap closes after the last recession, against an ordinary recovery. */
  recoverySpeed: number;
  /** Each maturity's yield over the fitted curve. */
  curveResidual: number[];
  /** The fall in house prices a recession sets, in logs, spread over `months` of which `monthsLeft` remain. */
  houseDrag: { total: number; months: number; monthsLeft: number };
  /** Falls in commercial property prices still to come, in logs a month by property type. */
  creDrag: { perMonth: number[]; monthsLeft: number };
  oilDrift: { perMonth: number; monthsLeft: number };
  /** One-month changes waiting to be applied to the oil and farm price series, in logs. */
  oilImpulse: number;
  farmImpulse: number;
  /** Months in a row with inflation over the level that wears down credibility. */
  highInflationMonths: number;
  /** What recent shocks multiply the recession hazard by, fading. */
  hazardBoosts: { multiple: number; months: number; monthsLeft: number }[];
  /** Months left in which the Federal Reserve may act between meetings. */
  crisisMonths: number;
  /** True turning points, and what the dating committee has yet to announce and has announced. */
  turningPoints: TurningPoint[];
  pendingAnnouncements: (TurningPoint & { announceIn: number })[];
  announced: (TurningPoint & { announcedIn: number })[];
  news: MacroNews[];
  /** The consensus survey, the Federal Reserve's projections and GDP as published. */
  outlook: OutlookState;
}

/** Stage of the business cycle (04_macro_economy.md §2.1). */
export function regimeOf(model: MacroModel, state: MacroState): RegimeState {
  const { regime } = model.config;
  if (state.inRecession) return 'recession';
  if (state.expansionAge < regime.recoveryMonths) return 'recovery';
  if (state.expansionAge < regime.earlyMonths) return 'expansion_early';
  return state.expansionAge < regime.midMonths ? 'expansion_mid' : 'expansion_late';
}

/** A series' value `monthsAgo` months back (0 is the latest month in the history); the oldest value kept when the history is shorter. */
export function past(layout: MacroLayout, state: MacroState, series: number, monthsAgo: number): number {
  const row = Math.max(0, state.historyRows - 1 - monthsAgo);
  return state.history[row * layout.count + series] as number;
}

/** Appends this month's values to the history, dropping the oldest month once it is full. */
export function recordMonth(model: MacroModel, state: MacroState): void {
  const { count } = model.layout;
  const capacity = state.history.length / count;
  if (state.historyRows === capacity) {
    state.history.copyWithin(0, count);
    state.historyRows -= 1;
    state.historyFirstMonth += 1;
  }
  state.history.set(state.values, state.historyRows * count);
  state.historyRows += 1;
}

/** Level-payment factor of a mortgage: the yearly payment per dollar borrowed. */
export function paymentFactor(annualRate: number, termMonths: number): number {
  const i = annualRate / MONTHS_PER_YEAR;
  if (Math.abs(i) < 1e-9) return MONTHS_PER_YEAR / termMonths;
  return (MONTHS_PER_YEAR * i) / (1 - exp(-termMonths * log(1 + i)));
}

/** Solves level and curvature of the fitted curve from the short rate and the 2- and 10-year yields. */
export function fitCurve(layout: MacroLayout, short: number, twoYear: number, tenYear: number): { level: number; slope: number; curvature: number } {
  const [s2, c2] = [layout.slopeLoading[layout.tenor2y] as number, layout.curveLoading[layout.tenor2y] as number];
  const [s10, c10] = [layout.slopeLoading[layout.tenor10y] as number, layout.curveLoading[layout.tenor10y] as number];
  // yield = level × (1 − slopeLoading) + short × slopeLoading + curvature × curveLoading at each of the two maturities.
  const [a1, b1, r1] = [1 - s2, c2, twoYear - short * s2];
  const [a2, b2, r2] = [1 - s10, c10, tenYear - short * s10];
  const determinant = a1 * b2 - a2 * b1;
  const level = (r1 * b2 - r2 * b1) / determinant;
  const curvature = (a1 * r2 - a2 * r1) / determinant;
  return { level, slope: short - level, curvature };
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * The economy as the starting data leaves it. Throws, naming the series, when the data lacks one
 * the model cannot start without.
 */
export function createMacroState(model: MacroModel, initial: MacroInitialState, setting: EconomicVolatility): MacroState {
  const { config, layout } = model;
  const { at } = layout;
  const need = (name: string): number => {
    const entry = initial.values[name];
    if (!entry || !Number.isFinite(entry.value)) throw new RangeError(`the starting data (macro/initial-state.json) has no value for ${name}`);
    return entry.value;
  };
  const optional = (name: string): number | null => {
    const entry = initial.values[name];
    return entry && Number.isFinite(entry.value) ? entry.value : null;
  };

  const values = new Float64Array(layout.count);
  const set = (name: CoreSeries, value: number) => {
    values[at[name]] = value;
  };

  // ---- Rates the data gives ----
  const lower = need('fedFundsTargetLower');
  const upper = need('fedFundsTargetUpper');
  const effective = need('fedFundsEffective');
  set('fedFundsTargetLower', lower);
  set('fedFundsTargetUpper', upper);
  set('fedFundsEffective', effective);
  set('interestOnReserves', need('interestOnReserves'));
  set('discountRate', upper + config.fed.discountOverUpper);
  set('sofr', need('sofr'));
  set('primeRate', need('primeRate'));

  const short = effective;
  const tenYear = need('treasury10y');
  const twoYear = need('treasury2y');
  const fit = fitCurve(layout, short, twoYear, tenYear);
  const fitted = (t: number) => fit.level + fit.slope * (layout.slopeLoading[t] as number) + fit.curvature * (layout.curveLoading[t] as number);
  // A maturity the data carries keeps its gap to the fitted curve; one it lacks takes the gap of its neighbours.
  const known = layout.tenors.map((months, t) => {
    const value = optional(layout.names[layout.yieldAt[t] as number] as string);
    return value === null ? null : { months, residual: value - fitted(t) };
  });
  const curveResidual = layout.tenors.map((months, t) => {
    const own = known[t];
    if (own) return own.residual;
    const before = known.slice(0, t).reverse().find((k) => k !== null && k !== undefined) ?? null;
    const after = known.slice(t + 1).find((k) => k !== null && k !== undefined) ?? null;
    if (before && after) return before.residual + ((after.residual - before.residual) * (months - before.months)) / (after.months - before.months);
    return (before ?? after)?.residual ?? 0;
  });
  layout.tenors.forEach((_, t) => {
    values[layout.yieldAt[t] as number] = fitted(t) + (curveResidual[t] as number);
  });
  set('curvature', fit.curvature);

  // ---- The real economy ----
  const unemployment = need('unemploymentRate');
  const gap = config.initial.outputGap;
  const nairu = clamp(unemployment + config.real.okun * gap, config.real.nairu.min, config.real.nairu.max);
  set('outputGap', gap);
  set('outputGapCore', gap);
  set('outputGapNoise', 0);
  set('potentialGrowth', config.real.potentialGrowth.mean);
  set('unemploymentRate', unemployment);
  set('nairu', nairu);
  set('laborWedge', unemployment - (nairu - config.real.okun * gap));
  set('realGdp', need('realGdp'));
  set('nominalGdp', need('nominalGdp'));
  set('realGdpGrowth', optional('realGdpGrowth') ?? config.real.potentialGrowth.mean);
  set('realDisposableIncome', need('realDisposableIncome'));
  set('disposableIncome', need('disposableIncome'));

  // ---- Prices ----
  const inflation12m = need('cpiInflation12m');
  const inflation3m = optional('cpiInflation3m') ?? inflation12m;
  const trend = clamp((inflation12m + inflation3m) / 2, config.prices.minTrend, config.prices.maxTrend);
  set('trendInflation', trend);
  set('inflationExpectations', config.prices.target);
  set('credibility', 1);
  set('supplyPressure', config.initial.supply);
  set('cpiInflation', optional('cpiInflation1m') ?? trend);
  set('consumerPriceIndex', need('consumerPriceIndex'));
  set('cpiInflation12m', inflation12m);

  // ---- The Federal Reserve: its lean is whatever makes the rule give today's rate ----
  const neutral = config.fed.neutralReal.mean;
  const middle = lower + config.fed.rangeWidth / 2;
  const ruleWithoutStance = neutral + config.prices.target + config.fed.inflationWeight * ((trend + inflation12m) / 2 - config.prices.target) + config.fed.gapWeight * gap;
  const stance = clamp(middle - ruleWithoutStance, -config.fed.stance.limit, config.fed.stance.limit);
  set('neutralRealRate', neutral);
  set('fedStance', stance);
  set('policyRuleRate', ruleWithoutStance + stance);
  set('balanceSheet', config.fed.balanceSheet.runoffLevel);

  // ---- Term premium: what the 10-year yield holds beyond the expected path of the policy rate ----
  const weights = config.curve.expectedPolicyWeights;
  const expected = weights.policy * middle + weights.target * (ruleWithoutStance + stance) + weights.longRun * (neutral + config.prices.target);
  set('expectedPolicy10y', expected);
  set('termPremium', tenYear - expected);

  // ---- Markets ----
  const volatility = need('volatilityIndex');
  set('volatilityIndex', volatility);
  set('volatilityResidual', volatility - config.volatility.mean);
  const equity = need('equityIndex');
  set('equityIndex', equity);
  set('equityTrend', equity / exp(config.initial.equityOvervaluation));
  set('equityReturn', 0);
  const bbbYield = optional('bbbYield') ?? need('bbbIndexYield');
  const bbbSpread = bbbYield - tenYear;
  set('bbbYield', bbbYield);
  set('bbbSpread', bbbSpread);
  set('bbbResidual', bbbSpread - config.spreads.bbb.base - config.spreads.bbb.perVolatilityPoint * (volatility - config.volatility.mean));
  const mortgage = need('mortgage30y');
  set('mortgage30y', mortgage);
  set('mortgageSpread', mortgage - tenYear);
  set('mortgageResidual', mortgage - tenYear - config.spreads.mortgage.mean - config.spreads.mortgage.perVolatilityPoint * (volatility - config.volatility.mean));

  // ---- Property ----
  const houseGrowth12m = optional('housePriceGrowth12m') ?? 0;
  set('housePriceIndex', need('housePriceIndex'));
  set('housePriceGrowth', houseGrowth12m);
  set('housePriceGrowth12m', houseGrowth12m);
  set('affordability', config.initial.affordabilityStress);
  set('crePriceIndex', need('crePriceIndex'));
  set('creRateAnchor', tenYear + config.commercialRealEstate.spreadWeight * bbbSpread);
  config.commercialRealEstate.types.forEach((type, i) => {
    values[layout.crePriceAt[i] as number] = 100;
    values[layout.creFairAt[i] as number] = 100;
    values[layout.creVacancyAt[i] as number] = type.vacancy;
  });

  // ---- Credit ----
  const average = (names: readonly string[], fallback: number) => {
    const found = names.map(optional).filter((v): v is number => v !== null);
    return found.length > 0 ? found.reduce((a, b) => a + b, 0) / found.length : fallback;
  };
  const { tightening, creditGap } = config.creditCycle;
  set('creditGap', clamp(initial.regime.indicators.creditToGdpGap, -creditGap.limit, creditGap.limit));
  set('tighteningBusiness', average(['sloosCiLarge', 'sloosCiSmall'], tightening.base));
  set('tighteningCommercialRealEstate', average(['sloosCreConstruction', 'sloosCreNonresidential', 'sloosCreMultifamily'], tightening.base));
  set('tighteningConsumer', average(['sloosCard', 'sloosAuto'], tightening.base));
  set('applicantShift', 0);
  set('bankStress', 0);

  // ---- Auxiliary series: from the data where it has them ----
  config.auxiliary.forEach((series, i) => {
    values[layout.auxiliaryAt[i] as number] = optional(series.dataSeries ?? series.id) ?? series.start;
  });

  // ---- History: the data's recent months, and today's value repeated where it has none ----
  const { recent } = initial;
  const rows = recent.months;
  const capacity = Math.max(config.historyMonths, rows);
  const history = new Float64Array(capacity * layout.count);
  const observedFrom = new Int32Array(layout.count);
  const sourceOf = new Map<number, string>();
  layout.names.forEach((name, i) => sourceOf.set(i, name));
  config.auxiliary.forEach((series, i) => sourceOf.set(layout.auxiliaryAt[i] as number, series.dataSeries ?? series.id));
  const column = (name: string): (number | null)[] | null => recent.series[name] ?? null;
  for (let i = 0; i < layout.count; i++) {
    const source = column(sourceOf.get(i) as string);
    const first = source ? source.findIndex((v) => v !== null) : -1;
    // A series with no observation in the data is first observed in the first month of play.
    observedFrom[i] = source && first >= 0 ? first - rows : 0;
    let carried = source && first >= 0 ? (source[first] as number) : (values[i] as number);
    for (let row = 0; row < rows; row++) {
      const observed = source ? source[row] : null;
      if (observed !== null && observed !== undefined) carried = observed;
      history[row * layout.count + i] = source && first >= 0 ? carried : (values[i] as number);
    }
  }
  // Series the data gives only in pieces: spreads from their two rates, and yearly changes from their index.
  const derive = (target: CoreSeries, from: (row: number) => number | null) => {
    const i = at[target];
    let firstRow = -1;
    for (let row = 0; row < rows; row++) {
      const value = from(row);
      if (value === null) continue;
      if (firstRow < 0) firstRow = row;
      history[row * layout.count + i] = value;
    }
    if (firstRow < 0) return;
    for (let row = 0; row < firstRow; row++) history[row * layout.count + i] = history[firstRow * layout.count + i] as number;
    observedFrom[i] = firstRow - rows;
  };
  const cell = (name: string, row: number): number | null => column(name)?.[row] ?? null;
  const difference = (a: string, b: string) => (row: number) => {
    const [x, y] = [cell(a, row), cell(b, row)];
    return x === null || y === null ? null : x - y;
  };
  const yearly = (name: string) => (row: number) => {
    const [now, before] = [cell(name, row), row >= MONTHS_PER_YEAR ? cell(name, row - MONTHS_PER_YEAR) : null];
    return now === null || before === null || !(before > 0) ? null : now / before - 1;
  };
  derive('bbbSpread', difference('bbbYield', 'treasury10y'));
  derive('mortgageSpread', difference('mortgage30y', 'treasury10y'));
  derive('cpiInflation12m', yearly('consumerPriceIndex'));
  derive('housePriceGrowth12m', yearly('housePriceIndex'));
  derive('equityReturn', (row) => {
    const [now, before] = [cell('equityIndex', row), row >= 1 ? cell('equityIndex', row - 1) : null];
    return now === null || before === null || !(before > 0) ? null : log(now / before);
  });
  // The last row is today, exactly as set above.
  history.set(values, (rows - 1) * layout.count);

  set('consensusRecessionProbability', 0);
  const [dataYear, dataMonth] = initial.month.split('-').map(Number) as [number, number];
  const state: MacroState = {
    setting,
    values,
    history,
    historyRows: rows,
    historyFirstMonth: -rows,
    observedFrom,
    inRecession: initial.regime.inRecession,
    expansionAge: initial.regime.inRecession ? 0 : initial.regime.ageMonths,
    // The data does not say what kind of recession is under way: it is taken as a mild, ordinary one, part played.
    recession: initial.regime.inRecession ? startingRecession(config, initial.regime.ageMonths, gap, values[at.laborWedge] as number) : null,
    recoverySpeed: 1,
    curveResidual,
    houseDrag: { total: 0, months: 1, monthsLeft: 0 },
    creDrag: { perMonth: config.commercialRealEstate.types.map(() => 0), monthsLeft: 0 },
    oilDrift: { perMonth: 0, monthsLeft: 0 },
    oilImpulse: 0,
    farmImpulse: 0,
    highInflationMonths: 0,
    hazardBoosts: [],
    crisisMonths: 0,
    turningPoints: [],
    pendingAnnouncements: [],
    announced: [],
    news: [],
    outlook: emptyOutlook(model),
  };
  // The first survey: taken on the starting data, for the months of play.
  state.values[at.consensusRecessionProbability] = model.outlook.recessionProbability.floor;
  updateOutlook(model, state, { month: -1, monthOfYear: dataMonth, year: dataYear, rng: null });
  return state;
}

function startingRecession(config: MacroModelConfig, monthsIn: number, gap: number, wedge: number): RecessionState {
  const severity = config.regime.severities[0] as MacroModelConfig['regime']['severities'][number];
  const type = config.regime.types[0] as MacroModelConfig['regime']['types'][number];
  const duration = Math.max(monthsIn + 1, Math.round((severity.months[0] + severity.months[1]) / 2));
  return {
    severity: severity.id,
    type: type.id,
    month: monthsIn,
    duration,
    unemploymentRise: severity.unemploymentRise,
    equity: severity.equity * type.equity,
    housePrices: severity.housePrices * type.housePrices,
    crePrices: severity.crePrices * type.crePrices,
    spreadAdd: severity.spreadAdd * type.spread,
    volatilityPeak: severity.volatilityPeak,
    frontLoading: type.frontLoading,
    recoverySpeed: type.recoverySpeed,
    startGap: gap,
    startWedge: wedge,
  };
}
