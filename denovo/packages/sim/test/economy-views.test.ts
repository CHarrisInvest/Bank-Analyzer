import { capitalConfig, coaConfig, cohortsConfig, depositProducts, economyUiConfig, gameConfig, liquidityConfig, loanProducts, macroModelConfig, newGameConfig, officesConfig, opexConfig, outlookConfig, playerDefaults, regionalModelConfig, industryConfig, marketStructureConfig, marketDynamicsConfig, securitiesConfig, standinConfig, taxConfig, creditConfig, funnelConfig, prepaymentConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { consensusView, createEngine, economyView, FAN_FIGURES, fanView, fedView, FORECAST_ECONOMY, forecastView, money, RATE_SERIES, ratesView, SURVEY_SERIES, type BankConfig, type GameState, type NewGameSetup } from '../src/index';
import { fixtureAssets } from './macro-fixture';

const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
const $ = money.fromDollars;
const setup: NewGameSetup = { seed: 'VIEWS-1', bankName: 'Tidewater Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) };
const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
const { catalog, calendar } = engine;
const model = catalog.macro;
const indicators = economyUiConfig.indicators.map(({ id, show }) => ({ id, show }));
const played = (months: number, seed = 'VIEWS-1'): GameState => {
  const state = engine.newGame({ ...setup, seed });
  for (let month = 0; month < months; month++) engine.advanceMonth(state);
  return state;
};
const macroOf = (state: GameState) => {
  if (!state.macro) throw new Error('the game has an economy');
  return state.macro;
};

describe('the economy screens\' text', () => {
  it('names only series the economy has, each in a group that exists', () => {
    const groups = new Set(economyUiConfig.groups.map((group) => group.id));
    for (const indicator of economyUiConfig.indicators) {
      expect(model.layout.index[indicator.id], indicator.id).toBeDefined();
      expect(model.layout.latent[model.layout.index[indicator.id] as number], `${indicator.id} is one of the model's own workings`).toBe(false);
      expect(groups.has(indicator.group), indicator.group).toBe(true);
    }
  });

  it('has a line for every shock the economy can produce', () => {
    for (const shock of macroModelConfig.shocks) expect(economyUiConfig.shocks[shock.id], shock.id).toBeTruthy();
  });
});

describe('the national dashboard', () => {
  it('shows each figure as the public has it: lagged where it is published late', () => {
    const state = played(8);
    const view = economyView(model, calendar, macroOf(state), indicators);
    expect(view.month).toEqual({ period: 7, year: 2027, monthOfYear: 2 });
    const unemployment = view.indicators.find((row) => row.id === 'unemploymentRate');
    const tenYear = view.indicators.find((row) => row.id === 'treasury10y');
    // Unemployment is published a month late; a market price is known at once.
    expect(unemployment?.lagMonths).toBe(1);
    expect(unemployment?.asOf.period).toBe(6);
    expect(tenYear?.asOf.period).toBe(7);
    const { layout } = model;
    const macro = macroOf(state);
    const row = (back: number, series: number) => macro.history[(macro.historyRows - 1 - back) * layout.count + series] as number;
    expect(unemployment?.value).toBe(row(1, layout.at.unemploymentRate));
    expect(unemployment?.monthBefore).toBe(row(2, layout.at.unemploymentRate));
    expect(tenYear?.value).toBe(macro.values[layout.index['treasury10y'] as number]);
    expect(unemployment?.history.at(-1)).toBe(unemployment?.value);
    expect(unemployment?.history).toHaveLength(60);
  });

  it('reads an index as its change over twelve months, and leaves out what the data does not reach', () => {
    const start = economyView(model, calendar, macroOf(played(0)), indicators);
    const house = start.indicators.find((row) => row.id === 'housePriceIndex');
    // The fixture's house prices rise 1.62% a year.
    expect(house?.show).toBe('yearlyChange');
    expect(house?.value).toBeCloseTo(0.0162, 4);
    // Five years of history give four years of yearly changes, less the two months it is published late.
    expect(house?.history.length).toBe(60 - 12 - 2);
    // A series the data does not carry starts from config: there is a figure, and no history behind it yet.
    const sentiment = start.indicators.find((row) => row.id === 'consumerSentiment');
    expect(sentiment?.value).toBe(70);
    expect(sentiment?.yearBefore).toBeNull();
    expect(sentiment?.history).toHaveLength(0);
    expect(economyView(model, calendar, macroOf(played(3)), indicators).indicators.find((row) => row.id === 'consumerSentiment')?.history).toHaveLength(3);
    expect(start.month.period).toBe(-1);
    expect(start.month).toMatchObject({ year: 2026, monthOfYear: 6 });
  });

  it('gives the survey\'s figure a year ahead, and what moved the figures that have a breakdown', () => {
    const state = played(14);
    const view = economyView(model, calendar, macroOf(state), indicators);
    const mortgage = view.indicators.find((row) => row.id === 'mortgage30y');
    expect(mortgage?.consensus).toBeGreaterThan(0.02);
    const { layout } = model;
    const macro = macroOf(state);
    const change = (series: number) => (macro.values[series] as number) - (macro.history[(macro.historyRows - 2) * layout.count + series] as number);
    for (const [id, series] of [['mortgage30y', layout.at.mortgage30y], ['bbbYield', layout.at.bbbYield], ['treasury10y', layout.yieldAt[layout.tenor10y] as number], ['unemploymentRate', layout.at.unemploymentRate]] as const) {
      const parts = view.drivers[id] ?? [];
      expect(parts.length).toBeGreaterThan(0);
      expect(parts.reduce((sum, part) => sum + part.amount, 0)).toBeCloseTo(change(series), 12);
    }
    expect(view.drivers['mortgage30y']?.map((part) => part.id).slice(0, 2)).toEqual(['tenYearYield', 'spread']);
    // What is left of a move in unemployment is the survey's own noise, and is named as that.
    expect(view.drivers['unemploymentRate']?.every((part) => part.id !== 'other')).toBe(true);
  });

  it('publishes GDP a month after the quarter and reports the news, newest first', () => {
    // September closes the first quarter of play; until its first estimate comes with October, the latest is the quarter before play.
    const before = economyView(model, calendar, macroOf(played(3)), indicators).gdp;
    expect(before.map((release) => release.quarter.monthOfYear)).toEqual([6]);
    const first = economyView(model, calendar, macroOf(played(4)), indicators).gdp;
    expect(first).toHaveLength(2);
    expect(first[0]).toMatchObject({ quarter: { year: 2026, monthOfYear: 9 }, estimate: 0, final: false });
    const later = economyView(model, calendar, macroOf(played(6)), indicators).gdp;
    expect(later[0]).toMatchObject({ quarter: { year: 2026, monthOfYear: 9 }, estimate: 2, final: true });
    const long = economyView(model, calendar, macroOf(played(60)), indicators);
    expect(long.news.length).toBeGreaterThan(0);
    for (let i = 1; i < long.news.length; i++) expect((long.news[i - 1]?.when.period ?? 0) >= (long.news[i]?.when.period ?? 0)).toBe(true);
    expect(long.recessionProbability).toBeGreaterThan(0);
    expect(() => economyView(model, calendar, macroOf(played(0)), [{ id: 'notASeries', show: 'level' }])).toThrow(/no series "notASeries"/);
  });
});

describe('rates and the curve', () => {
  const state = played(18);
  const view = ratesView(model, calendar, macroOf(state));

  it('gives the curve now, a month ago and a year ago, and the rates tied to the policy rate', () => {
    expect(view.curve.months).toEqual([...model.layout.tenors]);
    for (const list of [view.curve.now, view.curve.monthAgo, view.curve.yearAgo]) expect(list).toHaveLength(model.layout.tenors.length);
    expect(view.policy.upper - view.policy.lower).toBeCloseTo(macroModelConfig.fed.rangeWidth, 12);
    expect(view.policy.prime).toBeCloseTo(view.policy.upper + macroModelConfig.fed.primeOverUpper, 12);
    expect(view.mortgageSpread).toBeCloseTo(view.mortgage30y - (view.curve.now[model.layout.tenor10y] as number), 12);
    expect(view.slope).toBeCloseTo((view.curve.now[model.layout.tenor10y] as number) - (view.curve.now[model.layout.tenor3m] as number), 12);
    expect(view.monthsInverted).toBeGreaterThanOrEqual(0);
  });

  it('carries the history of each rate and the survey\'s path for it', () => {
    for (const id of RATE_SERIES) {
      expect(view.history.series[id]).toHaveLength(60 + 18);
      expect(view.consensus.series[id]).toHaveLength(24);
    }
    expect(view.history.series.policyRate.at(-1)).toBeCloseTo((view.policy.lower + view.policy.upper) / 2, 12);
    expect(view.history.firstMonth.period).toBe(17 - (60 + 18) + 1);
    expect(view.consensus.firstMonth.period).toBe(18);
  });
});

describe('the consensus survey as a table', () => {
  const state = played(10);
  const view = consensusView(model, calendar, macroOf(state));

  it('has eight quarters and three years of nine figures, each with its range of forecasters', () => {
    expect(view.surveyName).toBe(outlookConfig.surveyName);
    expect(view.madeIn.period).toBe(9);
    expect(view.rows.map((row) => row.id)).toEqual([...SURVEY_SERIES]);
    expect(view.quarters).toHaveLength(8);
    expect(view.years).toHaveLength(3);
    // Taken after April 2027: the first quarter to end is June, the first year 2027.
    expect(view.quarters[0]).toMatchObject({ year: 2027, monthOfYear: 6 });
    expect(view.quarters[1]).toMatchObject({ year: 2027, monthOfYear: 9 });
    expect(view.years).toEqual([2027, 2028, 2029]);
    for (const row of view.rows) {
      expect(row.quarters).toHaveLength(8);
      for (const figure of [...row.quarters, ...row.years]) {
        expect(figure.low).toBeLessThanOrEqual(figure.value);
        expect(figure.high).toBeGreaterThanOrEqual(figure.value);
      }
      // Forecasters disagree more the further out they look.
      expect((row.quarters[7]?.high ?? 0) - (row.quarters[7]?.low ?? 0)).toBeGreaterThan((row.quarters[0]?.high ?? 0) - (row.quarters[0]?.low ?? 0));
    }
  });

  it('reads rates as they stand and everything else as growth at a yearly rate', () => {
    const unemployment = view.rows.find((row) => row.id === 'unemploymentRate');
    expect(unemployment?.kind).toBe('rate');
    expect(unemployment?.latest).toBe(macroOf(state).values[model.layout.at.unemploymentRate]);
    expect(view.rows.find((row) => row.id === 'realGdp')?.kind).toBe('growth');
    expect(Math.abs(view.rows.find((row) => row.id === 'realGdp')?.quarters[3]?.value ?? 1)).toBeLessThan(0.15);
    expect(view.recessionProbability).toBe(macroOf(state).values[model.layout.at.consensusRecessionProbability]);
    // One figure for each month played.
    expect(view.recessionHistory.values).toHaveLength(10);
    expect(view.recessionHistory.values.at(-1)).toBe(view.recessionProbability);
  });
});

describe('the Federal Reserve', () => {
  it('says where its rate stands, which way it leans and when it next meets', () => {
    const state = played(7);
    const view = fedView(model, calendar, macroOf(state));
    expect(view.month).toMatchObject({ year: 2027, monthOfYear: 1 });
    // Meetings are in January, March, April...: after January comes March.
    expect(view.nextMeeting).toMatchObject({ year: 2027, monthOfYear: 3 });
    expect(view.meetingsPerYear).toBe(8);
    expect(view.tone).toBeGreaterThanOrEqual(-1);
    expect(view.tone).toBeLessThanOrEqual(1);
    expect(view.tone).toBeCloseTo(view.lean / macroModelConfig.fed.stance.limit, 12);
    expect(view.history.values.at(-1)).toBeCloseTo((view.range.lower + view.range.upper) / 2, 12);
    expect(view.consensus.values).toHaveLength(24);
    expect(view.inflationTarget).toBe(macroModelConfig.prices.target);
  });

  it('publishes projections in their months only, and lists the changes it has made to its range', () => {
    // The starting data is June's, one of its months: the game opens with projections, and August does not replace them.
    expect(fedView(model, calendar, macroOf(played(2))).projections?.madeIn).toMatchObject({ year: 2026, monthOfYear: 6 });
    const view = fedView(model, calendar, macroOf(played(3)));
    expect(view.projections?.madeIn).toMatchObject({ year: 2026, monthOfYear: 9 });
    expect(view.projections?.years.map((year) => year.year)).toEqual([2026, 2027, 2028]);
    expect(view.projectionMonths).toEqual([3, 6, 9, 12]);
    const long = fedView(model, calendar, macroOf(played(60)));
    for (const decision of long.decisions) expect(decision.to).not.toBe(decision.from);
    for (let i = 1; i < long.decisions.length; i++) expect((long.decisions[i - 1]?.when.period ?? 0) >= (long.decisions[i]?.when.period ?? 0)).toBe(true);
  });
});

describe('a forecast as the Plan screen shows it', () => {
  const state = played(5);

  it('is the bank\'s months ahead in dollars, with the economy they ran on', () => {
    const forecast = engine.forecast(state, { months: 24, scenario: 'consensus' });
    const view = forecastView(catalog, calendar, state, forecast);
    expect(view.months).toHaveLength(24);
    expect(view.start?.month.period).toBe(4);
    expect(view.months[0]?.month.period).toBe(5);
    expect(view.months[0]?.netIncome).toBe((forecast.months[0]?.netIncome ?? 0) / 100);
    expect(view.failure).toBeNull();
    for (const series of FORECAST_ECONOMY) expect(view.economy?.[series]).toHaveLength(24);
    // Prices are shown as their change from today: small in the first month.
    expect(Math.abs(view.economy?.housePrices[0] ?? 1)).toBeLessThan(0.02);
  });

  it('differs by scenario in the economy and so in the bank', () => {
    const view = (scenario: 'consensus' | 'ratesUp' | 'severelyAdverse') => forecastView(catalog, calendar, state, engine.forecast(state, { months: 24, scenario }));
    const [base, up, severe] = [view('consensus'), view('ratesUp'), view('severelyAdverse')];
    expect((up.economy?.policyRate[11] ?? 0) - (base.economy?.policyRate[11] ?? 0)).toBeCloseTo(outlookConfig.scenarios.ratesShift, 6);
    expect(severe.economy?.unemploymentRate[18]).toBeGreaterThan((base.economy?.unemploymentRate[18] ?? 1) + 0.03);
    expect(severe.economy?.housePrices[23]).toBeLessThan(-0.1);
    expect(severe.months[23]?.provision).toBeGreaterThan(base.months[23]?.provision ?? Infinity);
  });

  it('has no starting point at the opening, and none of an economy when rates are frozen', () => {
    const opening = engine.newGame(setup);
    expect(forecastView(catalog, calendar, opening, engine.forecast(opening, { months: 12 })).start).toBeNull();
    const frozen = createEngine(config, { checkInvariants: true });
    const game = frozen.newGame({ ...setup, rates: state.rates });
    expect(forecastView(frozen.catalog, frozen.calendar, game, frozen.forecast(game, { months: 12 })).economy).toBeNull();
  });

  it('gives the fan in dollars, month by month', () => {
    const fan = engine.fan(state, 12);
    const view = fanView(calendar, fan);
    expect(view.paths).toBe(outlookConfig.fan.paths);
    expect(view.months.map((month) => month.period)).toEqual(Array.from({ length: 12 }, (_, i) => 5 + i));
    for (const figure of FAN_FIGURES) {
      expect(view.figures[figure].p50).toHaveLength(12);
      for (let i = 0; i < 12; i++) expect(view.figures[figure].p10[i]).toBeLessThanOrEqual(view.figures[figure].p90[i] as number);
    }
    expect(view.figures.totalAssets.p50[0]).toBe((fan.figures.totalAssets.p50[0] ?? 0) / 100);
    expect(view.figures.leverageRatio.p50[0]).toBe(fan.figures.leverageRatio.p50[0]);
  });
});
