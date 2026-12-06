/**
 * Read models of the national economy for the Economy screens (04_macro_economy.md §8-§10).
 * Figures are shown as the public has them: each series with its publication lag, GDP with its
 * revisions. The model's own workings appear only as what moved a published figure.
 */
import { pow } from '../core/dmath';
import type { Calendar } from '../core/time';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { consensusPath, forecasterBand, publicationLag, publishedGrowth } from './outlook';
import { past, type MacroModel, type MacroNews, type MacroState } from './state';

/** A calendar month, for the UI to label. Months before play began have negative periods. */
export interface EconomyMonth {
  readonly period: number;
  readonly year: number;
  /** 1 = January. */
  readonly monthOfYear: number;
}

function monthAt(calendar: Calendar, period: number): EconomyMonth {
  const first = 0 as Parameters<Calendar['year']>[0];
  const total = calendar.year(first) * MONTHS_PER_YEAR + (calendar.monthOfYear(first) - 1) + period;
  return { period, year: Math.floor(total / MONTHS_PER_YEAR), monthOfYear: (((total % MONTHS_PER_YEAR) + MONTHS_PER_YEAR) % MONTHS_PER_YEAR) + 1 };
}

/** The last month the economy has played; −1 before the first. */
const latestMonth = (state: MacroState) => state.historyFirstMonth + state.historyRows - 1;

/** How an indicator is read: as it stands, or as its change over twelve months. */
export type IndicatorShow = 'level' | 'yearlyChange';

export interface IndicatorRequest {
  /** A series of the national economy. */
  readonly id: string;
  readonly show: IndicatorShow;
}

export interface IndicatorView {
  readonly id: string;
  readonly show: IndicatorShow;
  /** The latest published figure and the month it is for. */
  readonly value: number;
  readonly asOf: EconomyMonth;
  /** Months after the month it describes that the series is published. */
  readonly lagMonths: number;
  /** The figure a month and a year before; null where the series does not reach back that far. */
  readonly monthBefore: number | null;
  readonly yearBefore: number | null;
  /** The published figures, oldest first, ending with `value`; one a month. */
  readonly history: readonly number[];
  /** The survey's figure for twelve months after the latest month played; null for a series the survey's path does not carry. */
  readonly consensus: number | null;
}

/** What moved a published figure over the month, in its own unit. */
export interface IndicatorDriver {
  readonly id: 'tenYearYield' | 'spread' | 'expectedPolicy' | 'termPremium' | 'policyRate' | 'slack' | 'naturalRate' | 'beyondSlack' | 'surveyNoise' | 'other';
  readonly amount: number;
}

export interface EconomyNews {
  readonly when: EconomyMonth;
  readonly kind: MacroNews['kind'];
  /** Policy rate decisions: the lower bound before and after. */
  readonly from?: number;
  readonly to?: number;
  readonly emergency?: boolean;
  readonly shock?: string;
  /** Turning points: which, and the month it is dated to. */
  readonly point?: 'peak' | 'trough';
  readonly at?: EconomyMonth;
}

export interface GdpView {
  /** The quarter's last month. */
  readonly quarter: EconomyMonth;
  /** Real growth in the quarter at a yearly rate, as published so far. */
  readonly growth: number;
  /** 0 for the first estimate, then each revision; the last is final. */
  readonly estimate: number;
  readonly final: boolean;
}

export interface EconomyView {
  /** The latest month played; the data month before the first. */
  readonly month: EconomyMonth;
  readonly indicators: readonly IndicatorView[];
  /** The latest quarters of GDP as published, newest first. */
  readonly gdp: readonly GdpView[];
  /** The survey's chance of a recession starting within twelve months. */
  readonly recessionProbability: number;
  /** Whether the dating committee's latest announcement leaves the economy in a recession. */
  readonly recessionAnnounced: boolean;
  /** What moved the figures that have a breakdown, over the latest month. */
  readonly drivers: Readonly<Record<string, readonly IndicatorDriver[]>>;
  /** Newest first. */
  readonly news: readonly EconomyNews[];
}

const HISTORY_MONTHS = 60;

function indicator(model: MacroModel, calendar: Calendar, state: MacroState, request: IndicatorRequest): IndicatorView {
  const { layout, outlook } = model;
  const at = layout.index[request.id];
  if (at === undefined) throw new RangeError(`no series "${request.id}" in the national economy`);
  const lag = publicationLag(outlook, request.id);
  const latest = latestMonth(state);
  /** Months of history the series has as observations, counted back from the published month. */
  const observed = latest - lag - (state.observedFrom[at] as number);
  const level = (monthsAgo: number) => past(layout, state, at, lag + monthsAgo);
  const reach = request.show === 'yearlyChange' ? observed - MONTHS_PER_YEAR : observed;
  const figure = (monthsAgo: number): number | null => {
    if (monthsAgo > reach || lag + monthsAgo + (request.show === 'yearlyChange' ? MONTHS_PER_YEAR : 0) > state.historyRows - 1) return null;
    if (request.show === 'level') return level(monthsAgo);
    const before = level(monthsAgo + MONTHS_PER_YEAR);
    return before > 0 ? level(monthsAgo) / before - 1 : null;
  };
  const history: number[] = [];
  for (let back = HISTORY_MONTHS - 1; back >= 0; back--) {
    const value = figure(back);
    if (value !== null) history.push(value);
  }
  const path = consensusPath(state.outlook);
  const ahead = MONTHS_PER_YEAR - 1;
  let consensus: number | null = null;
  if (path.months > ahead && !layout.latent[at]) {
    const then = path.values[ahead * layout.count + at] as number;
    const now = state.values[at] as number;
    consensus = request.show === 'level' ? then : now > 0 ? then / now - 1 : null;
  }
  return {
    id: request.id,
    show: request.show,
    value: figure(0) ?? (request.show === 'level' ? level(0) : 0),
    asOf: monthAt(calendar, latest - lag),
    lagMonths: lag,
    monthBefore: figure(1),
    yearBefore: figure(MONTHS_PER_YEAR),
    history,
    consensus,
  };
}

function news(calendar: Calendar, state: MacroState): EconomyNews[] {
  return state.news
    .map((item): EconomyNews => {
      const when = monthAt(calendar, item.month);
      if (item.kind === 'rateDecision') return { when, kind: item.kind, from: item.from, to: item.to, emergency: item.emergency };
      if (item.kind === 'shock') return { when, kind: item.kind, shock: item.shock };
      if (item.kind === 'turningPoint') return { when, kind: item.kind, point: item.point, at: monthAt(calendar, item.at) };
      return { when, kind: item.kind };
    })
    .reverse();
}

/** What moved a few published figures over the latest month, from the model's own breakdown. */
function drivers(model: MacroModel, state: MacroState): Record<string, IndicatorDriver[]> {
  const { layout, config } = model;
  const { at } = layout;
  if (state.historyRows < 2) return {};
  const change = (series: number) => (state.values[series] as number) - past(layout, state, series, 1);
  const tenYear = change(layout.yieldAt[layout.tenor10y] as number);
  const rest = (total: number, parts: readonly IndicatorDriver[], remainder: IndicatorDriver['id'] = 'other'): IndicatorDriver[] => {
    const other = total - parts.reduce((sum, part) => sum + part.amount, 0);
    return Math.abs(other) > 1e-9 ? [...parts, { id: remainder, amount: other }] : [...parts];
  };
  const slack = -config.real.okun * change(at.outputGap);
  return {
    mortgage30y: rest(change(at.mortgage30y), [{ id: 'tenYearYield', amount: tenYear }, { id: 'spread', amount: change(at.mortgageSpread) }]),
    bbbYield: rest(change(at.bbbYield), [{ id: 'tenYearYield', amount: tenYear }, { id: 'spread', amount: change(at.bbbSpread) }]),
    treasury10y: rest(tenYear, [{ id: 'expectedPolicy', amount: change(at.expectedPolicy10y) }, { id: 'termPremium', amount: change(at.termPremium) }]),
    primeRate: rest(change(at.primeRate), [{ id: 'policyRate', amount: change(at.fedFundsTargetUpper) }]),
    // The figure the public has is a month old; the breakdown is of the latest month all the same.
    unemploymentRate: rest(change(at.unemploymentRate), [{ id: 'slack', amount: slack }, { id: 'naturalRate', amount: change(at.nairu) }, { id: 'beyondSlack', amount: change(at.laborWedge) }], 'surveyNoise'),
  };
}

function gdpReleases(model: MacroModel, calendar: Calendar, state: MacroState): GdpView[] {
  const { gdp } = model.outlook.publication;
  const latest = latestMonth(state);
  const views: GdpView[] = [];
  for (const release of state.outlook.gdpReleases) {
    const growth = publishedGrowth(model.outlook, release, latest);
    if (growth === null) continue;
    const estimate = Math.min(gdp.revisions, latest - release.quarterEnd - gdp.advanceMonths);
    views.push({ quarter: monthAt(calendar, release.quarterEnd), growth, estimate, final: estimate >= gdp.revisions });
  }
  return views.reverse();
}

/** The national dashboard: the indicators asked for, as published, with what the survey expects of each. */
export function economyView(model: MacroModel, calendar: Calendar, state: MacroState, indicators: readonly IndicatorRequest[]): EconomyView {
  const lastAnnounced = state.announced[state.announced.length - 1];
  return {
    month: monthAt(calendar, latestMonth(state)),
    indicators: indicators.map((request) => indicator(model, calendar, state, request)),
    gdp: gdpReleases(model, calendar, state),
    recessionProbability: state.values[model.layout.at.consensusRecessionProbability] as number,
    recessionAnnounced: lastAnnounced?.kind === 'peak',
    drivers: drivers(model, state),
    news: news(calendar, state),
  };
}

export interface RatesView {
  readonly month: EconomyMonth;
  /** The Treasury curve: maturities in months, and yields now, a month ago and a year ago. */
  readonly curve: { readonly months: readonly number[]; readonly now: readonly number[]; readonly monthAgo: readonly number[]; readonly yearAgo: readonly number[] };
  readonly policy: { readonly lower: number; readonly upper: number; readonly effective: number; readonly reserves: number; readonly discount: number; readonly sofr: number; readonly prime: number };
  readonly mortgage30y: number;
  readonly bbbYield: number;
  /** Spreads over the 10-year Treasury yield. */
  readonly mortgageSpread: number;
  readonly bbbSpread: number;
  /** 10-year less 3-month yield, and the months in a row it has been below zero. */
  readonly slope: number;
  readonly monthsInverted: number;
  /** Monthly history of the main rates, oldest first, and the months they are for. */
  readonly history: { readonly firstMonth: EconomyMonth; readonly series: Readonly<Record<RateSeries, readonly number[]>> };
  /** The survey's path of the same rates for the months ahead. */
  readonly consensus: { readonly firstMonth: EconomyMonth; readonly series: Readonly<Record<RateSeries, readonly number[]>> };
  readonly drivers: Readonly<Record<string, readonly IndicatorDriver[]>>;
}

export const RATE_SERIES = ['policyRate', 'treasury2y', 'treasury10y', 'mortgage30y', 'primeRate', 'bbbYield'] as const;
export type RateSeries = (typeof RATE_SERIES)[number];

/** Rates and the curve. Market prices are known at once: nothing here is lagged. */
export function ratesView(model: MacroModel, calendar: Calendar, state: MacroState, historyMonths = 120, aheadMonths = 24): RatesView {
  const { layout } = model;
  const { at } = layout;
  const v = (series: number) => state.values[series] as number;
  const latest = latestMonth(state);
  const rows = Math.min(historyMonths, state.historyRows);
  const tenYear = layout.yieldAt[layout.tenor10y] as number;
  const threeMonth = layout.yieldAt[layout.tenor3m] as number;
  const seriesAt: Record<RateSeries, number> = {
    // The middle of the target range.
    policyRate: -1,
    treasury2y: layout.yieldAt[layout.tenor2y] as number,
    treasury10y: tenYear,
    mortgage30y: at.mortgage30y,
    primeRate: at.primeRate,
    bbbYield: at.bbbYield,
  };
  const read = (row: (series: number) => number, id: RateSeries) => (id === 'policyRate' ? (row(at.fedFundsTargetLower) + row(at.fedFundsTargetUpper)) / 2 : row(seriesAt[id]));
  const history = Object.fromEntries(RATE_SERIES.map((id) => [id, Array.from({ length: rows }, (_, i) => read((series) => past(layout, state, series, rows - 1 - i), id))])) as Record<RateSeries, number[]>;
  const path = consensusPath(state.outlook);
  const ahead = Math.min(aheadMonths, path.months);
  const consensus = Object.fromEntries(RATE_SERIES.map((id) => [id, Array.from({ length: ahead }, (_, h) => read((series) => path.values[h * layout.count + series] as number, id))])) as Record<RateSeries, number[]>;
  let monthsInverted = 0;
  while (monthsInverted < state.historyRows && past(layout, state, tenYear, monthsInverted) < past(layout, state, threeMonth, monthsInverted)) monthsInverted += 1;
  const all = drivers(model, state);
  return {
    month: monthAt(calendar, latest),
    curve: {
      months: [...layout.tenors],
      now: layout.yieldAt.map((series) => v(series)),
      monthAgo: layout.yieldAt.map((series) => past(layout, state, series, 1)),
      yearAgo: layout.yieldAt.map((series) => past(layout, state, series, MONTHS_PER_YEAR)),
    },
    policy: { lower: v(at.fedFundsTargetLower), upper: v(at.fedFundsTargetUpper), effective: v(at.fedFundsEffective), reserves: v(at.interestOnReserves), discount: v(at.discountRate), sofr: v(at.sofr), prime: v(at.primeRate) },
    mortgage30y: v(at.mortgage30y),
    bbbYield: v(at.bbbYield),
    mortgageSpread: v(at.mortgageSpread),
    bbbSpread: v(at.bbbSpread),
    slope: v(tenYear) - v(threeMonth),
    monthsInverted,
    history: { firstMonth: monthAt(calendar, latest - rows + 1), series: history },
    consensus: { firstMonth: monthAt(calendar, path.start), series: consensus },
    drivers: { treasury10y: all.treasury10y ?? [], mortgage30y: all.mortgage30y ?? [], bbbYield: all.bbbYield ?? [], primeRate: all.primeRate ?? [] },
  };
}

/** Figures the survey publishes (04_macro_economy.md §8). */
export const SURVEY_SERIES = ['realGdp', 'unemploymentRate', 'cpiInflation', 'policyRate', 'treasury10y', 'mortgage30y', 'housePriceIndex', 'crePriceIndex', 'equityIndex'] as const;
export type SurveySeries = (typeof SURVEY_SERIES)[number];

export interface SurveyFigure {
  readonly value: number;
  /** The lowest and highest forecaster. */
  readonly low: number;
  readonly high: number;
}

export interface SurveyRow {
  readonly id: SurveySeries;
  /** `rate`: the level at the period's end. `growth`: change over the period at a yearly rate. `yearEnd`: change over the calendar year. */
  readonly kind: 'rate' | 'growth' | 'yearEnd';
  /** The latest published figure in the same terms, for comparison. */
  readonly latest: number | null;
  readonly quarters: readonly SurveyFigure[];
  readonly years: readonly SurveyFigure[];
}

export interface ConsensusView {
  readonly surveyName: string;
  /** The month the survey was taken after. */
  readonly madeIn: EconomyMonth;
  /** The quarters and calendar years the columns are for, by their last month. */
  readonly quarters: readonly EconomyMonth[];
  readonly years: readonly number[];
  readonly rows: readonly SurveyRow[];
  /** Chance of a recession starting within twelve months, now and over the months before, oldest first. */
  readonly recessionProbability: number;
  readonly recessionHistory: { readonly firstMonth: EconomyMonth; readonly values: readonly number[] };
  /** Recession dates announced so far, newest first. */
  readonly announced: readonly { readonly kind: 'peak' | 'trough'; readonly at: EconomyMonth; readonly announcedIn: EconomyMonth }[];
}

/** The consensus survey as its table: eight quarters and three years of nine figures, with the range of forecasters. */
export function consensusView(model: MacroModel, calendar: Calendar, state: MacroState): ConsensusView {
  const { layout, outlook } = model;
  const { at, count } = layout;
  const survey = state.outlook;
  const path = consensusPath(survey);
  const made = survey.madeIn;
  const madeAt = monthAt(calendar, made);
  // A value `ahead` months after the survey month (0 is that month); history before it.
  const cell = (series: number, ahead: number): number => (ahead <= 0 ? past(layout, state, series, latestMonth(state) - made - ahead) : (path.values[(Math.min(ahead, path.months) - 1) * count + series] as number));
  const policy = (ahead: number) => (cell(at.fedFundsTargetLower, ahead) + cell(at.fedFundsTargetUpper, ahead)) / 2;
  const tenYear = layout.yieldAt[layout.tenor10y] as number;
  const errorSd = (id: string) => outlook.series.find((series) => series.id === id)?.errorSd ?? 0;
  // The survey's forecasters differ on the series they form a view of; the others follow from those.
  const spreadOf: Record<SurveySeries, number> = {
    realGdp: errorSd('realGdp'),
    unemploymentRate: errorSd('unemploymentRate'),
    cpiInflation: errorSd('trendInflation'),
    policyRate: errorSd('fedFundsTargetLower'),
    treasury10y: errorSd('treasury10y'),
    mortgage30y: Math.sqrt(errorSd('treasury10y') * errorSd('treasury10y') + errorSd('mortgageSpread') * errorSd('mortgageSpread')),
    housePriceIndex: errorSd('housePriceIndex'),
    crePriceIndex: errorSd('crePriceIndex'),
    equityIndex: errorSd('equityIndex'),
  };
  const level: Record<SurveySeries, (ahead: number) => number> = {
    realGdp: (ahead) => cell(at.realGdp, ahead),
    unemploymentRate: (ahead) => cell(at.unemploymentRate, ahead),
    cpiInflation: (ahead) => cell(at.consumerPriceIndex, ahead),
    policyRate: policy,
    treasury10y: (ahead) => cell(tenYear, ahead),
    mortgage30y: (ahead) => cell(at.mortgage30y, ahead),
    housePriceIndex: (ahead) => cell(at.housePriceIndex, ahead),
    crePriceIndex: (ahead) => cell(at.crePriceIndex, ahead),
    equityIndex: (ahead) => cell(at.equityIndex, ahead),
  };
  const kindOf: Record<SurveySeries, SurveyRow['kind']> = { realGdp: 'growth', unemploymentRate: 'rate', cpiInflation: 'growth', policyRate: 'rate', treasury10y: 'rate', mortgage30y: 'rate', housePriceIndex: 'growth', crePriceIndex: 'growth', equityIndex: 'yearEnd' };

  // Quarter ends ahead of the survey month, then calendar year ends.
  const toQuarterEnd = (MONTHS_PER_QUARTER - (madeAt.monthOfYear % MONTHS_PER_QUARTER)) % MONTHS_PER_QUARTER || MONTHS_PER_QUARTER;
  const quarterAhead = Array.from({ length: outlook.quarters }, (_, q) => toQuarterEnd + q * MONTHS_PER_QUARTER).filter((ahead) => ahead <= path.months);
  const toYearEnd = madeAt.monthOfYear === MONTHS_PER_YEAR ? MONTHS_PER_YEAR : MONTHS_PER_YEAR - madeAt.monthOfYear;
  const yearAhead = Array.from({ length: outlook.years }, (_, y) => toYearEnd + y * MONTHS_PER_YEAR).filter((ahead) => ahead <= path.months);

  const figure = (id: SurveySeries, ahead: number, span: number): SurveyFigure => {
    const kind = kindOf[id];
    const read = level[id];
    const band = forecasterBand(outlook, spreadOf[id], ahead);
    if (kind === 'rate') {
      const value = read(ahead);
      return { value, low: value - band, high: value + band };
    }
    // Growth over the span at a yearly rate; forecasters differ on where the level ends up.
    const growth = (end: number) => pow(end / read(ahead - span), MONTHS_PER_YEAR / span) - 1;
    const end = read(ahead);
    return { value: growth(end), low: growth(end * (1 - band)), high: growth(end * (1 + band)) };
  };
  const latestOf = (id: SurveySeries): number | null => {
    const kind = kindOf[id];
    const read = level[id];
    if (kind === 'rate') return read(0);
    const span = kind === 'growth' ? MONTHS_PER_QUARTER : MONTHS_PER_YEAR;
    const before = read(-span);
    return before > 0 ? pow(read(0) / before, MONTHS_PER_YEAR / span) - 1 : null;
  };
  const rows = SURVEY_SERIES.map((id): SurveyRow => ({
    id,
    kind: kindOf[id],
    latest: latestOf(id),
    quarters: quarterAhead.map((ahead) => figure(id, ahead, MONTHS_PER_QUARTER)),
    years: yearAhead.map((ahead) => figure(id, ahead, MONTHS_PER_YEAR)),
  }));

  const kept = Math.min(HISTORY_MONTHS, state.historyRows);
  const probability = at.consensusRecessionProbability;
  return {
    surveyName: outlook.surveyName,
    madeIn: madeAt,
    quarters: quarterAhead.map((ahead) => monthAt(calendar, made + ahead)),
    years: yearAhead.map((ahead) => monthAt(calendar, made + ahead).year),
    rows,
    recessionProbability: state.values[probability] as number,
    recessionHistory: {
      firstMonth: monthAt(calendar, latestMonth(state) - kept + 1),
      // Before play began there was no survey: those months are left out.
      values: Array.from({ length: kept }, (_, i) => kept - 1 - i)
        .filter((back) => latestMonth(state) - back >= (state.observedFrom[probability] as number) && latestMonth(state) - back >= -1)
        .map((back) => past(layout, state, probability, back)),
    },
    announced: state.announced.map((point) => ({ kind: point.kind, at: monthAt(calendar, point.at), announcedIn: monthAt(calendar, point.announcedIn) })).reverse(),
  };
}

export interface FedView {
  readonly month: EconomyMonth;
  readonly range: { readonly lower: number; readonly upper: number };
  /**
   * The Federal Reserve's lean: how far its rate sits from what its rule alone would set, as a
   * share of the most it ever leans. −1 is as dovish as it gets, +1 as hawkish.
   */
  readonly tone: number;
  /** The lean itself, in rate terms, and the rate its rule points to. */
  readonly lean: number;
  readonly ruleRate: number;
  /** The next scheduled meeting. */
  readonly nextMeeting: EconomyMonth;
  readonly meetingsPerYear: number;
  /** Its latest projections; null until the first are published. */
  readonly projections: {
    readonly madeIn: EconomyMonth;
    readonly years: readonly { readonly year: number; readonly growth: number; readonly unemployment: number; readonly inflation: number; readonly policyRate: number }[];
    readonly longerRun: { readonly growth: number; readonly unemployment: number; readonly inflation: number; readonly policyRate: number };
  } | null;
  /** The months its projections are published in, 1 = January. */
  readonly projectionMonths: readonly number[];
  /** Rate decisions that changed the range, newest first. */
  readonly decisions: readonly { readonly when: EconomyMonth; readonly from: number; readonly to: number; readonly emergency: boolean }[];
  /** The middle of the target range month by month, oldest first, and the survey's path for it. */
  readonly history: { readonly firstMonth: EconomyMonth; readonly values: readonly number[] };
  readonly consensus: { readonly firstMonth: EconomyMonth; readonly values: readonly number[] };
  /** Inflation over twelve months as published, the target, and the unemployment rate as published. */
  readonly inflation: number;
  readonly inflationTarget: number;
  readonly unemployment: number;
}

/** The Federal Reserve: where its rate stands, which way it leans, and what it projects. */
export function fedView(model: MacroModel, calendar: Calendar, state: MacroState, historyMonths = 120, aheadMonths = 24): FedView {
  const { layout, config, outlook } = model;
  const { at, count } = layout;
  const latest = latestMonth(state);
  const v = (series: number) => state.values[series] as number;
  const meetings = config.fed.meetingMonths;
  let next = latest + 1;
  while (!meetings.includes(monthAt(calendar, next).monthOfYear)) next += 1;
  const rows = Math.min(historyMonths, state.historyRows);
  const middle = (row: (series: number) => number) => (row(at.fedFundsTargetLower) + row(at.fedFundsTargetUpper)) / 2;
  const path = consensusPath(state.outlook);
  const ahead = Math.min(aheadMonths, path.months);
  const fed = state.outlook.fed;
  const published = (name: string, series: number) => past(layout, state, series, publicationLag(outlook, name));
  return {
    month: monthAt(calendar, latest),
    range: { lower: v(at.fedFundsTargetLower), upper: v(at.fedFundsTargetUpper) },
    tone: Math.max(-1, Math.min(1, v(at.fedStance) / config.fed.stance.limit)),
    lean: v(at.fedStance),
    ruleRate: v(at.policyRuleRate),
    nextMeeting: monthAt(calendar, next),
    meetingsPerYear: meetings.length,
    projections: fed ? { madeIn: monthAt(calendar, fed.madeIn), years: fed.years.map((year) => ({ ...year })), longerRun: { ...fed.longerRun } } : null,
    projectionMonths: [...outlook.fedProjections.months],
    decisions: state.news
      .filter((item): item is Extract<MacroNews, { kind: 'rateDecision' }> => item.kind === 'rateDecision' && item.from !== item.to)
      .map((item) => ({ when: monthAt(calendar, item.month), from: item.from, to: item.to, emergency: item.emergency }))
      .reverse(),
    history: { firstMonth: monthAt(calendar, latest - rows + 1), values: Array.from({ length: rows }, (_, i) => middle((series) => past(layout, state, series, rows - 1 - i))) },
    consensus: { firstMonth: monthAt(calendar, path.start), values: Array.from({ length: ahead }, (_, h) => middle((series) => path.values[h * count + series] as number)) },
    inflation: published('cpiInflation12m', at.cpiInflation12m),
    inflationTarget: config.prices.target,
    unemployment: published('unemploymentRate', at.unemploymentRate),
  };
}
