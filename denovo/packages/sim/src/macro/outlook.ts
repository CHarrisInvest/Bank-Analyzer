/**
 * The consensus outlook (04_macro_economy.md §8): what the survey's forecasters expect of the
 * months ahead. It is the model's own expected path with no new shock, as seen by forecasters
 * who are slow to see a recession, lean on the latest published figures and their trend, and
 * share an error that persists from survey to survey. It never knows what the random months
 * ahead hold, and it lags turning points.
 *
 * Also here: the Federal Reserve's own projections, and the releases of GDP with their revisions.
 */
import type { OutlookConfig } from '@denovo/config';
import { exp, log, pow } from '../core/dmath';
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR, MONTHS_PER_QUARTER } from '../core/time';
import type { MacroLayout } from './layout';
import { cloneMacro, projectPath, type MacroPath, type PathStart } from './path';
import { past, type MacroModel, type MacroState } from './state';

export interface FedProjections {
  /** The month they were published in. */
  madeIn: number;
  /** The end of each calendar year ahead. */
  years: { year: number; growth: number; unemployment: number; inflation: number; policyRate: number }[];
  longerRun: { growth: number; unemployment: number; inflation: number; policyRate: number };
}

export interface GdpRelease {
  /** The last month of the quarter. */
  quarterEnd: number;
  /** Real growth in the quarter at a yearly rate, as finally measured. */
  growth: number;
  /** How far the first estimate was from it. */
  error: number;
}

export interface OutlookState {
  /** The consensus path: every series for the months after `madeIn`. */
  path: Float64Array;
  pathRecession: Uint8Array;
  pathMonths: number;
  madeIn: number;
  /** Whether forecasters take the economy to be in a recession, and how many months of one it takes them to see it. */
  perceivedRecession: boolean;
  perceptionLag: number;
  /** The forecasters' shared error on each series they form a view of, in config order. */
  errors: number[];
  fed: FedProjections | null;
  gdpReleases: GdpRelease[];
}

export interface OutlookContext {
  /** The month just resolved; the outlook is for the months after it. */
  readonly month: number;
  readonly monthOfYear: number;
  readonly year: number;
  /** Null when nothing is random: forecasters make no new error and see a recession after the middle lag. */
  readonly rng: Rng | null;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The consensus path as a path. */
export function consensusPath(outlook: OutlookState): MacroPath {
  return { start: outlook.madeIn + 1, months: outlook.pathMonths, values: outlook.path, inRecession: outlook.pathRecession };
}

/** The consensus for the months from `start` on the economy as it stands: the survey in hand, or, after a month that followed a given economy and took none, one with the forecasters' views and errors of the last. Nothing of the state is touched. */
export function consensusFrom(model: MacroModel, state: MacroState, start: PathStart): MacroPath {
  const path = consensusPath(state.outlook);
  if (path.start === start.month) return path;
  if (path.start > start.month) throw new RangeError(`the consensus in hand is for month ${path.start} on, not ${start.month}`);
  return withViews(model, state, projectPath(model, perceivedEconomy(state), start, model.outlook.pathMonths), state.outlook.errors);
}

/** Months after the month it describes that a series is published. Market prices are known at once. */
export function publicationLag(outlook: OutlookConfig, name: string): number {
  if (name === 'realGdp' || name === 'nominalGdp') return outlook.publication.gdp.advanceMonths + MONTHS_PER_QUARTER - 1;
  return outlook.publication.lagMonths[name] ?? 0;
}

/** The economy as forecasters take it to be: the true one, except that a recession they have not yet seen is not in it. */
function perceived(state: MacroState, sees: boolean): MacroState {
  if (!state.inRecession || sees) return state;
  const copy = cloneMacro(state);
  copy.inRecession = false;
  copy.recession = null;
  copy.houseDrag.monthsLeft = 0;
  copy.creDrag.monthsLeft = 0;
  copy.oilDrift.monthsLeft = 0;
  copy.crisisMonths = 0;
  return copy;
}

/** The economy as the survey's forecasters take it to be today. */
export function perceivedEconomy(state: MacroState): MacroState {
  return perceived(state, state.outlook.perceivedRecession);
}

interface View {
  readonly at: number;
  readonly index: boolean;
  /** Added to the model's expectation for each month ahead, in the series' unit or in logs. */
  readonly adjustment: Float64Array;
}

/** What forecasters add to the model's expectation of each series they form a view of. */
function views(model: MacroModel, state: MacroState, base: MacroPath, errors: readonly number[]): Map<string, View> {
  const { outlook, layout } = model;
  const { extrapolation, forecasters } = outlook;
  const out = new Map<string, View>();
  outlook.series.forEach((series, i) => {
    const at = layout.index[series.id];
    if (at === undefined) throw new RangeError(`macro/outlook.json: no series "${series.id}" in the economy`);
    const index = series.kind === 'index';
    const read = (value: number) => (index ? log(value) : value);
    const lag = publicationLag(outlook, series.id);
    const latest = read(past(layout, state, at, lag));
    const trend = (latest - read(past(layout, state, at, lag + extrapolation.trendMonths))) / extrapolation.trendMonths;
    const adjustment = new Float64Array(base.months);
    for (let h = 0; h < base.months; h++) {
      const ahead = h + 1;
      const extrapolated = latest + trend * Math.min(ahead + lag, extrapolation.trendFadeMonths);
      const weight = extrapolation.weightAtStart * pow(0.5, ahead / extrapolation.halfLifeMonths);
      const expected = read(base.values[h * layout.count + at] as number);
      adjustment[h] = weight * (extrapolated - expected) + (errors[i] ?? 0) * Math.min(1, ahead / forecasters.fullErrorAtMonths);
    }
    out.set(series.id, { at, index, adjustment });
  });
  return out;
}

/** How much of a change in the policy rate, against a change in the 10-year yield, a maturity takes. */
function policyShare(layout: MacroLayout, tenor: number): number {
  if ((layout.tenors[tenor] as number) >= (layout.tenors[layout.tenor10y] as number)) return 0;
  const ten = layout.slopeLoading[layout.tenor10y] as number;
  return clamp(((layout.slopeLoading[tenor] as number) - ten) / (1 - ten), 0, 1);
}

/** The model's expected path with the forecasters' views laid over it, and every series that follows from them brought into line. */
function withViews(model: MacroModel, state: MacroState, base: MacroPath, errors: readonly number[]): MacroPath {
  const { config, layout } = model;
  const { at, count } = layout;
  const view = views(model, state, base, errors);
  const add = (id: string, h: number) => view.get(id)?.adjustment[h] ?? 0;
  const values = base.values.slice();
  const shares = layout.tenors.map((_, t) => policyShare(layout, t));
  const policyLinked = [at.fedFundsTargetLower, at.fedFundsTargetUpper, at.fedFundsEffective, at.interestOnReserves, at.discountRate, at.primeRate, at.sofr];
  const moneyFund = layout.index.moneyFundYield;
  const tenYear = layout.yieldAt[layout.tenor10y] as number;
  let prices = 0;
  for (let h = 0; h < base.months; h++) {
    const row = values.subarray(h * count, (h + 1) * count);
    const bump = (series: number, amount: number) => {
      row[series] = (row[series] as number) + amount;
    };
    const scale = (series: number, logChange: number) => {
      row[series] = (row[series] as number) * exp(logChange);
    };
    bump(at.unemploymentRate, add('unemploymentRate', h));
    const inflation = add('trendInflation', h);
    bump(at.trendInflation, inflation);
    bump(at.cpiInflation, inflation);
    prices += inflation / MONTHS_PER_YEAR;
    scale(at.consumerPriceIndex, prices);
    // The policy rate cannot be forecast below its floor.
    const policy = Math.max(add('fedFundsTargetLower', h), config.fed.lowestLower - (row[at.fedFundsTargetLower] as number));
    for (const series of policyLinked) bump(series, policy);
    if (moneyFund !== undefined) row[moneyFund] = Math.max(0, (row[moneyFund] as number) + policy);
    const long = add('treasury10y', h);
    layout.yieldAt.forEach((series, t) => {
      row[series] = Math.max(config.curve.lowestYield, (row[series] as number) + (shares[t] as number) * policy + (1 - (shares[t] as number)) * long);
    });
    const mortgage = config.spreads.mortgage;
    row[at.mortgageSpread] = clamp((row[at.mortgageSpread] as number) + add('mortgageSpread', h), mortgage.lowest, mortgage.highest);
    row[at.mortgage30y] = (row[tenYear] as number) + (row[at.mortgageSpread] as number);
    row[at.bbbSpread] = Math.max(config.spreads.bbb.lowest, (row[at.bbbSpread] as number) + add('bbbSpread', h));
    row[at.bbbYield] = (row[tenYear] as number) + (row[at.bbbSpread] as number);
    const output = add('realGdp', h);
    scale(at.realGdp, output);
    scale(at.nominalGdp, output + prices);
    scale(at.housePriceIndex, add('housePriceIndex', h));
    const property = add('crePriceIndex', h);
    scale(at.crePriceIndex, property);
    for (const series of layout.crePriceAt) scale(series, property);
    scale(at.equityIndex, add('equityIndex', h));
  }
  // Growth rates and yearly changes, from the levels as they now stand.
  const level = (series: number, h: number): number => (h >= 0 ? (values[h * count + series] as number) : past(layout, state, series, -1 - h));
  for (let h = 0; h < base.months; h++) {
    const row = values.subarray(h * count, (h + 1) * count);
    row[at.realGdpGrowth] = MONTHS_PER_YEAR * log(level(at.realGdp, h) / level(at.realGdp, h - 1));
    row[at.equityReturn] = log(level(at.equityIndex, h) / level(at.equityIndex, h - 1));
    row[at.housePriceGrowth] = MONTHS_PER_YEAR * log(level(at.housePriceIndex, h) / level(at.housePriceIndex, h - 1));
    row[at.housePriceGrowth12m] = level(at.housePriceIndex, h) / level(at.housePriceIndex, h - MONTHS_PER_YEAR) - 1;
    row[at.cpiInflation12m] = level(at.consumerPriceIndex, h) / level(at.consumerPriceIndex, h - MONTHS_PER_YEAR) - 1;
  }
  return { ...base, values };
}

/** The Federal Reserve's projections for the calendar years ahead, from its own expectation of the economy. */
function fedProjections(model: MacroModel, state: MacroState, path: MacroPath, ctx: OutlookContext): FedProjections {
  const { config, outlook, layout } = model;
  const { at, count } = layout;
  const cell = (series: number, monthsAhead: number): number => (monthsAhead <= 0 ? past(layout, state, series, -monthsAhead) : (path.values[(monthsAhead - 1) * count + series] as number));
  // In December the year is over: the first year projected is the next one.
  const toYearEnd = ctx.monthOfYear === MONTHS_PER_YEAR ? MONTHS_PER_YEAR : MONTHS_PER_YEAR - ctx.monthOfYear;
  const firstYear = ctx.monthOfYear === MONTHS_PER_YEAR ? ctx.year + 1 : ctx.year;
  const years: FedProjections['years'] = [];
  for (let y = 0; y < outlook.fedProjections.years; y++) {
    const ahead = toYearEnd + y * MONTHS_PER_YEAR;
    if (ahead > path.months) break;
    years.push({
      year: firstYear + y,
      growth: cell(at.realGdp, ahead) / cell(at.realGdp, ahead - MONTHS_PER_YEAR) - 1,
      unemployment: cell(at.unemploymentRate, ahead),
      inflation: cell(at.cpiInflation12m, ahead),
      policyRate: cell(at.fedFundsTargetLower, ahead) + config.fed.rangeWidth / 2,
    });
  }
  const v = state.values;
  return {
    madeIn: ctx.month,
    years,
    longerRun: {
      growth: v[at.potentialGrowth] as number,
      unemployment: v[at.nairu] as number,
      inflation: config.prices.target,
      policyRate: (v[at.neutralRealRate] as number) + config.prices.target,
    },
  };
}

/** The survey's chance of a recession starting within a year: the model's own, read late, scaled and capped until forecasters see one. */
function surveyedProbability(model: MacroModel, state: MacroState, sees: boolean): number {
  const { recessionProbability: p } = model.outlook;
  const { at } = model.layout;
  if (sees) return p.inRecession;
  const reading = past(model.layout, state, at.recessionProbability12m, p.indicatorLagMonths);
  // A reading taken inside a recession nobody has seen yet is the last one from before it.
  const before = reading >= 1 ? lastBelowOne(model, state) : reading;
  const target = Math.min(p.cap, p.floor + p.scale * before);
  const previous = state.values[at.consensusRecessionProbability] as number;
  return previous + p.smoothing * (target - previous);
}

function lastBelowOne(model: MacroModel, state: MacroState): number {
  const { at } = model.layout;
  for (let ago = 0; ago < state.historyRows; ago++) {
    const value = past(model.layout, state, at.recessionProbability12m, ago);
    if (value < 1) return value;
  }
  return 0;
}

/** An outlook with nothing in it yet; `updateOutlook` fills it. */
export function emptyOutlook(model: MacroModel): OutlookState {
  return { path: new Float64Array(0), pathRecession: new Uint8Array(0), pathMonths: 0, madeIn: -1, perceivedRecession: false, perceptionLag: 0, errors: model.outlook.series.map(() => 0), fed: null, gdpReleases: [] };
}

/**
 * Brings the outlook up to date after a month of the economy: forecasters' perception and error,
 * the consensus path, the survey's recession probability, and in their months the Federal
 * Reserve's projections and the quarter's GDP.
 */
export function updateOutlook(model: MacroModel, state: MacroState, ctx: OutlookContext): void {
  const { outlook: config, layout } = model;
  const { at } = layout;
  const outlook = state.outlook;
  const { rng } = ctx;

  // Forecasters see a recession once it has run for their lag; they see its end at once.
  if (!state.inRecession) {
    outlook.perceivedRecession = false;
    outlook.perceptionLag = 0;
  } else if (state.recession) {
    if (outlook.perceptionLag === 0) {
      const [shortest, longest] = config.perception.recessionLagMonths;
      outlook.perceptionLag = rng ? shortest + rng.int(longest - shortest + 1) : Math.round((shortest + longest) / 2);
    }
    if (state.recession.month > outlook.perceptionLag) outlook.perceivedRecession = true;
  }
  const sees = outlook.perceivedRecession;

  if (rng) {
    const persistence = config.forecasters.errorPersistence;
    const fresh = Math.sqrt(1 - persistence * persistence);
    outlook.errors = config.series.map((series, i) => persistence * (outlook.errors[i] ?? 0) + rng.normal() * series.errorSd * fresh);
  }

  const start = { month: ctx.month + 1, monthOfYear: (ctx.monthOfYear % MONTHS_PER_YEAR) + 1 };
  const base = projectPath(model, perceived(state, sees), start, config.pathMonths);
  const consensus = withViews(model, state, base, outlook.errors);
  outlook.path = consensus.values;
  outlook.pathRecession = consensus.inRecession;
  outlook.pathMonths = consensus.months;
  outlook.madeIn = ctx.month;

  state.values[at.consensusRecessionProbability] = surveyedProbability(model, state, sees);
  // The month's row of history was written before the survey was taken: put its figure in it.
  state.history[(state.historyRows - 1) * layout.count + at.consensusRecessionProbability] = state.values[at.consensusRecessionProbability] as number;

  if (config.fedProjections.months.includes(ctx.monthOfYear) || outlook.fed === null) {
    // The Federal Reserve projects from the economy as it is, seen recession or not.
    const own = state.inRecession && !sees ? projectPath(model, state, start, config.pathMonths) : base;
    outlook.fed = fedProjections(model, state, own, ctx);
  }

  if (ctx.monthOfYear % MONTHS_PER_QUARTER === 0 && state.historyRows > MONTHS_PER_QUARTER) {
    const quarter = (state.values[at.realGdp] as number) / past(layout, state, at.realGdp, MONTHS_PER_QUARTER);
    outlook.gdpReleases.push({ quarterEnd: ctx.month, growth: quarter * quarter * quarter * quarter - 1, error: rng ? rng.normal() * config.publication.gdp.advanceErrorSd : 0 });
    const extra = outlook.gdpReleases.length - config.publication.gdp.kept;
    if (extra > 0) outlook.gdpReleases.splice(0, extra);
  }
}

/** Real GDP growth of a quarter as published by `month`: null before its first estimate; the estimates close on the final figure. */
export function publishedGrowth(config: OutlookConfig, release: GdpRelease, month: number): number | null {
  const { gdp } = config.publication;
  const round = month - release.quarterEnd - gdp.advanceMonths;
  if (round < 0) return null;
  return release.growth + (round >= gdp.revisions ? 0 : release.error * pow(gdp.revisionShrink, round));
}

/** The high and low forecasters around a consensus figure `ahead` months out, as distances from it. */
export function forecasterBand(config: OutlookConfig, errorSd: number, ahead: number): number {
  const { bandWidth, bandStartShare, bandGrowthMonths } = config.forecasters;
  return bandWidth * errorSd * (bandStartShare + (1 - bandStartShare) * Math.min(1, ahead / bandGrowthMonths));
}
