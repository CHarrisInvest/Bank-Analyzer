import { bankConfig, macroModelConfig, outlookConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  buildMacroModel,
  consensusPath,
  createEngine,
  createMacroState,
  derivedRng,
  forecasterBand,
  money,
  parseSeed,
  pathValue,
  projectPath,
  publicationLag,
  publishedGrowth,
  scenarioPath,
  stepNational,
  updateOutlook,
  FAN_FIGURES,
  type GameState,
  type MacroPath,
  type MacroState,
  type NewGameSetup,
  type RecessionOrder,
} from '../src/index';
import { fixtureAssets, macroFixture } from './macro-fixture';

const model = buildMacroModel(macroModelConfig, outlookConfig);
const { layout } = model;
const { at } = layout;
const initial = macroFixture();

/** Plays the economy and takes the survey each month, as the game does. July 2026 is month 0. */
function play(months: number, options: { seed?: string | null; order?: (month: number) => RecessionOrder | null; state?: MacroState; from?: number; each?: (state: MacroState, month: number) => void } = {}): MacroState {
  const state = options.state ?? createMacroState(model, initial, 'historical');
  const master = options.seed === null || options.seed === undefined ? null : parseSeed(options.seed);
  const from = options.from ?? 0;
  for (let month = from; month < from + months; month++) {
    const monthOfYear = ((6 + month) % 12) + 1;
    stepNational(model, state, { month, monthOfYear, rng: master === null ? null : derivedRng(master, 'macro', 0, month), order: options.order?.(month) ?? null });
    updateOutlook(model, state, { month, monthOfYear, year: 2026 + Math.floor((6 + month) / 12), rng: master === null ? null : derivedRng(master, 'macro', 1, month) });
    options.each?.(state, month);
  }
  return state;
}
const surveyed = (state: MacroState, series: number, monthsAhead: number) => pathValue(model, consensusPath(state.outlook), series, state.outlook.madeIn + monthsAhead);

describe('the consensus survey', () => {
  it('is taken on the starting data, for the months of play', () => {
    const state = createMacroState(model, initial, 'historical');
    const path = consensusPath(state.outlook);
    expect(path.start).toBe(0);
    expect(path.months).toBe(outlookConfig.pathMonths);
    expect(state.outlook.fed?.years.map((y) => y.year)).toEqual([2026, 2027, 2028]);
    expect(state.outlook.fed?.longerRun.inflation).toBe(macroModelConfig.prices.target);
    // The first month ahead is close to today.
    expect(Math.abs(surveyed(state, at.unemploymentRate, 1) - 0.042)).toBeLessThan(0.002);
    expect(Math.abs(surveyed(state, layout.yieldAt[layout.tenor10y] as number, 1) - 0.0447)).toBeLessThan(0.002);
  });

  it('keeps the rates of its path tied together as the economy\'s are', () => {
    const state = play(30, { seed: 'SURVEY-1' });
    const path = consensusPath(state.outlook);
    for (let h = 0; h < path.months; h++) {
      const value = (series: number) => path.values[h * layout.count + series] as number;
      const tenYear = value(layout.yieldAt[layout.tenor10y] as number);
      expect(value(at.fedFundsTargetUpper)).toBeCloseTo(value(at.fedFundsTargetLower) + macroModelConfig.fed.rangeWidth, 10);
      expect(value(at.primeRate)).toBeCloseTo(value(at.fedFundsTargetLower) + macroModelConfig.fed.rangeWidth + macroModelConfig.fed.primeOverUpper, 10);
      expect(value(at.mortgage30y)).toBeCloseTo(tenYear + value(at.mortgageSpread), 10);
      expect(value(at.bbbYield)).toBeCloseTo(tenYear + value(at.bbbSpread), 10);
      expect(value(at.fedFundsTargetLower)).toBeGreaterThanOrEqual(macroModelConfig.fed.lowestLower - 1e-12);
      for (const series of layout.yieldAt) expect(value(series)).toBeGreaterThanOrEqual(macroModelConfig.curve.lowestYield);
      expect(path.values.subarray(h * layout.count, (h + 1) * layout.count).every((x) => Number.isFinite(x))).toBe(true);
    }
  });

  it('is the model\'s own expectation when forecasters have no error and the data has no trend', () => {
    // A quiet economy left to settle: with nothing to extrapolate, the survey and the model agree.
    const state = play(240);
    const own = projectPath(model, state, { month: 240, monthOfYear: 7 }, 24);
    for (const series of [at.unemploymentRate, at.fedFundsTargetLower, layout.yieldAt[layout.tenor10y] as number, at.mortgage30y]) {
      for (const ahead of [1, 6, 12, 24]) expect(Math.abs(surveyed(state, series, ahead) - pathValue(model, own, series, 239 + ahead))).toBeLessThan(0.0015);
    }
  });

  it('does not see a recession until it has run for a month or more, and never says more than its cap before then', () => {
    const cap = outlookConfig.recessionProbability.cap;
    let sawAt = -1;
    const state = play(40, {
      seed: 'TURN-1',
      order: (month) => (month === 20 ? { severity: 'severe', type: 'demand', months: 15 } : null),
      each: (s, month) => {
        const said = s.values[at.consensusRecessionProbability] as number;
        if (month < 20) expect(s.outlook.perceivedRecession).toBe(false);
        if (s.outlook.perceivedRecession && sawAt < 0) sawAt = month;
        // Until forecasters see the recession the survey never says more than its cap.
        if (sawAt < 0) expect(said).toBeLessThanOrEqual(cap + 1e-12);
        if (month === 20) {
          // The recession's first month: the economy is in one, forecasters do not know, and expect unemployment to stay near where it is.
          expect(s.inRecession).toBe(true);
          expect(s.outlook.perceivedRecession).toBe(false);
          const now = s.values[at.unemploymentRate] as number;
          expect(surveyed(s, at.unemploymentRate, 12)).toBeLessThan(now + 0.012);
        }
      },
    });
    const [shortest, longest] = outlookConfig.perception.recessionLagMonths;
    expect(sawAt).toBeGreaterThanOrEqual(20 + shortest);
    expect(sawAt).toBeLessThanOrEqual(20 + longest);
    // After the recession the survey's probability comes back down.
    expect(state.values[at.consensusRecessionProbability]).toBeLessThan(outlookConfig.recessionProbability.inRecession);
    // Once they see it they expect what the model expects: unemployment several points higher.
    const seen = play(sawAt - 19, { seed: 'TURN-1', order: (month) => (month === 20 ? { severity: 'severe', type: 'demand', months: 15 } : null), state: play(20, { seed: 'TURN-1' }), from: 20 });
    expect(seen.values[at.consensusRecessionProbability]).toBe(outlookConfig.recessionProbability.inRecession);
    expect(surveyed(seen, at.unemploymentRate, 12)).toBeGreaterThan((seen.values[at.unemploymentRate] as number) + 0.02);
  });

  it('carries an error from survey to survey, shared by its forecasters', () => {
    const [a, b] = [play(24, { seed: 'ERR-1' }), play(24, { seed: 'ERR-2' })];
    expect(a.outlook.errors).not.toEqual(b.outlook.errors);
    expect(a.outlook.errors.every((e) => Number.isFinite(e) && e !== 0)).toBe(true);
    expect(play(24).outlook.errors.every((e) => e === 0)).toBe(true);
    expect(forecasterBand(outlookConfig, 0.001, 1)).toBeLessThan(forecasterBand(outlookConfig, 0.001, 24));
    expect(forecasterBand(outlookConfig, 0.001, 24)).toBeCloseTo(outlookConfig.forecasters.bandWidth * 0.001, 12);
  });

  it('publishes GDP a month after the quarter and revises it twice toward the final figure', () => {
    const state = play(9, { seed: 'GDP-1' });
    // The quarter the data ends on (June 2026), then the quarters ending in months 2, 5 and 8.
    expect(state.outlook.gdpReleases.map((r) => r.quarterEnd)).toEqual([-1, 2, 5, 8]);
    const release = state.outlook.gdpReleases[1] as (typeof state.outlook.gdpReleases)[number];
    expect(publishedGrowth(outlookConfig, release, 2)).toBeNull();
    const [advance, second, third] = [3, 4, 5].map((month) => publishedGrowth(outlookConfig, release, month) as number);
    expect(Math.abs((advance as number) - release.growth)).toBeGreaterThan(Math.abs((second as number) - release.growth));
    expect(third).toBe(release.growth);
    expect(publicationLag(outlookConfig, 'unemploymentRate')).toBe(1);
    expect(publicationLag(outlookConfig, 'housePriceIndex')).toBe(2);
    expect(publicationLag(outlookConfig, 'treasury10y')).toBe(0);
  });

  it('gives the Federal Reserve\'s projections in their months only', () => {
    const made: number[] = [];
    play(13, { seed: 'FED-9', each: (s) => (made.includes(s.outlook.fed?.madeIn ?? -9) ? undefined : made.push(s.outlook.fed?.madeIn ?? -9)) });
    // September, December, March, June: months 2, 5, 8, 11.
    expect(made).toEqual([-1, 2, 5, 8, 11]);
  });
});

describe('scenarios', () => {
  const state = play(18, { seed: 'SCEN-2' });
  const start = { month: 18, monthOfYear: 1 };
  const run = (scenario: Parameters<typeof scenarioPath>[4]) => scenarioPath(model, state, start, 36, scenario);
  const tenYear = layout.yieldAt[layout.tenor10y] as number;

  it('are the consensus, the model, rates moved, two recessions, or shocks of the player\'s own', () => {
    const consensus = run('consensus');
    expect(consensus.values).toEqual(consensusPath(state.outlook).values.subarray(0, 36 * layout.count));
    const up = run('ratesUp');
    const down = run('ratesDown');
    for (let h = 0; h < 36; h++) {
      const of = (path: typeof up, series: number) => path.values[h * layout.count + series] as number;
      expect(of(up, tenYear) - of(consensus, tenYear)).toBeCloseTo(outlookConfig.scenarios.ratesShift, 12);
      expect(of(up, at.primeRate) - of(consensus, at.primeRate)).toBeCloseTo(outlookConfig.scenarios.ratesShift, 12);
      expect(of(up, at.unemploymentRate)).toBe(of(consensus, at.unemploymentRate));
      expect(of(down, tenYear)).toBeCloseTo(Math.max(0, of(consensus, tenYear) - outlookConfig.scenarios.ratesShift), 12);
      expect(of(down, at.fedFundsTargetLower)).toBeGreaterThanOrEqual(0);
    }
  });

  it('give a severely adverse economy the shape the spec names', () => {
    const severe = run('severelyAdverse');
    const peak = (path: typeof severe, series: number, pick: (a: number, b: number) => number) => {
      let found = path.values[series] as number;
      for (let h = 0; h < path.months; h++) found = pick(found, path.values[h * layout.count + series] as number);
      return found;
    };
    const before = (series: number) => state.values[series] as number;
    // Unemployment to about 10%, house prices down about 30%, commercial property about 39%, equities about 45%.
    expect(peak(severe, at.unemploymentRate, Math.max)).toBeGreaterThan(before(at.unemploymentRate) + 0.05);
    expect(peak(severe, at.unemploymentRate, Math.max)).toBeLessThan(before(at.unemploymentRate) + 0.068);
    expect(peak(severe, at.housePriceIndex, Math.min) / before(at.housePriceIndex) - 1).toBeLessThan(-0.26);
    expect(peak(severe, at.housePriceIndex, Math.min) / before(at.housePriceIndex) - 1).toBeGreaterThan(-0.34);
    expect(peak(severe, at.crePriceIndex, Math.min) / before(at.crePriceIndex) - 1).toBeLessThan(-0.33);
    expect(peak(severe, at.equityIndex, Math.min) / before(at.equityIndex) - 1).toBeLessThan(-0.4);
    const adverse = run('adverse');
    expect(peak(adverse, at.unemploymentRate, Math.max)).toBeLessThan(peak(severe, at.unemploymentRate, Math.max) - 0.02);
    expect(peak(adverse, at.unemploymentRate, Math.max)).toBeGreaterThan(before(at.unemploymentRate) + 0.018);
    // Neither touches the economy it starts from.
    expect(state.inRecession).toBe(false);
    // In a recession already, an adverse scenario is a further one from where things stand.
    const slump = play(6, { state: structuredClone(state), from: 18, order: (month) => (month === 18 ? { severity: 'mild', type: 'demand', months: 12 } : null) });
    const deeper = scenarioPath(model, slump, { month: 24, monthOfYear: 7 }, 36, 'severelyAdverse');
    expect(peak(deeper, at.unemploymentRate, Math.max)).toBeGreaterThan((slump.values[at.unemploymentRate] as number) + 0.05);
    expect(slump.recession?.severity).toBe('mild');
  });

  it('lay custom shocks over the consensus, at once or as a ramp', () => {
    const consensus = run('consensus');
    const shocked = run({ custom: [{ series: 'unemploymentRate', change: 0.02, shape: 'ramp', rampMonths: 10 }, { series: 'housePriceIndex', change: -0.1, shape: 'instant' }] });
    const of = (path: typeof shocked, series: number, h: number) => path.values[h * layout.count + series] as number;
    expect(of(shocked, at.unemploymentRate, 0) - of(consensus, at.unemploymentRate, 0)).toBeCloseTo(0.002, 12);
    expect(of(shocked, at.unemploymentRate, 9) - of(consensus, at.unemploymentRate, 9)).toBeCloseTo(0.02, 12);
    expect(of(shocked, at.unemploymentRate, 30) - of(consensus, at.unemploymentRate, 30)).toBeCloseTo(0.02, 12);
    expect(of(shocked, at.housePriceIndex, 0) / of(consensus, at.housePriceIndex, 0)).toBeCloseTo(0.9, 12);
    expect(() => run({ custom: [{ series: 'noSuchSeries', change: 1, shape: 'instant' }] })).toThrow(/no series/);
    expect(() => run({ custom: [{ series: 'housePriceIndex', change: -1, shape: 'instant' }] })).toThrow(/cannot fall/);
    expect(() => scenarioPath(model, state, start, outlookConfig.pathMonths + 1, 'consensus')).toThrow(/runs 60 months ahead/);
  });
});

describe('forecasts of the bank', () => {
  const config = bankConfig;
  const $ = money.fromDollars;
  const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'PLAN-1', bankName: 'Harbor Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), ...over });
  const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
  const played = (months: number): GameState => {
    const state = engine.newGame(setup());
    if (months > 0) engine.advance(state, { target: { months }, stopOn: [] });
    return state;
  };

  it('match what happens, month for month, when the economy follows the consensus', () => {
    // 23_roadmap.md, Phase 2: the forecast in expectation mode against the realized path, with the
    // economy made to follow the consensus. Nothing in the bank is random yet, so they agree to the cent.
    // Its interest-rate risk is run by hand: a forecast holds the bank's hedges as they stand, where the
    // game's rule reviews the position each quarter and may write a swap (Phase 5 stage 10; `treasury-policies.test.ts`).
    for (const months of [0, 14]) {
      const state = played(months);
      expect(engine.submitDecisions(state, { modes: { rateRisk: 'manual' } }).ok).toBe(true);
      const forecast = engine.forecast(state, { months: 24 });
      expect(forecast.failure).toBeNull();
      const consensus = consensusPath((state.macro as NonNullable<GameState['macro']>).outlook);
      const realized = engine.playAlong(state, consensus, 24);
      expect(realized.map((turn) => turn.summary)).toEqual(forecast.months);
      expect(state.meta.monthIndex).toBe(months + 24);
    }
  });

  it('run from a game whose last month followed a given economy, on a consensus taken from where that left it', () => {
    const state = played(12), given = consensusPath((state.macro as NonNullable<GameState['macro']>).outlook);
    // A shock to the policy rate that no survey had seen.
    const { fedFundsEffective: at, fedFundsTargetLower, fedFundsTargetUpper } = engine.catalog.macro.layout.at, values = given.values.slice(), count = values.length / given.months;
    for (let m = 0; m < given.months; m++) for (const series of [at, fedFundsTargetLower, fedFundsTargetUpper]) values[m * count + series] = (values[m * count + series] as number) + 0.02;
    const rateOf = (path: MacroPath | null, month: number) => (path as MacroPath).values[month * count + at] as number, old = given.values.slice();
    for (const months of [1, 3]) engine.playAlong(state, { ...given, start: state.meta.monthIndex, values: values.subarray((state.meta.monthIndex - given.start) * count), inRecession: given.inRecession.subarray(state.meta.monthIndex - given.start), months: given.months - (state.meta.monthIndex - given.start) }, months);
    const hash = engine.hash(state), now = (state.macro as NonNullable<GameState['macro']>).values[at] as number;
    for (const scenario of ['consensus', 'ratesUp', 'severelyAdverse'] as const) expect(engine.forecast(state, { months: 24, scenario }).months).toHaveLength(24);
    const ahead = engine.forecast(state, { months: 24 });
    expect(ahead.failure).toBeNull();
    // From the rate as it stands, and not from the survey's of four months ago.
    expect(Math.abs(rateOf(ahead.economy, 0) - now)).toBeLessThan(0.005);
    expect(rateOf(ahead.economy, 0) - (old[4 * count + at] as number)).toBeGreaterThan(0.01);
    expect(engine.hash(state)).toBe(hash);
    expect(engine.forecast(engine.loadForecast(engine.forecastPacket(state)), { months: 24 })).toEqual(ahead);
    // A month of its own later the survey is the game's own again.
    engine.advanceMonth(state);
    expect((state.macro as NonNullable<GameState['macro']>).outlook.madeIn).toBe(state.meta.monthIndex - 1);
    expect(engine.forecast(state, { months: 12 }).months).toHaveLength(12);
  });

  it('leave the game untouched and differ by scenario', () => {
    const state = played(12);
    const hash = engine.hash(state);
    const consensus = engine.forecast(state, { months: 36 });
    const severe = engine.forecast(state, { months: 36, scenario: 'severelyAdverse' });
    const up = engine.forecast(state, { months: 36, scenario: 'ratesUp' });
    expect(engine.hash(state)).toBe(hash);
    expect(engine.project(state, 36)).toEqual(consensus.months);
    const total = (f: typeof consensus, pick: (s: (typeof f.months)[number]) => number) => f.months.reduce((sum, s) => sum + pick(s), 0);
    // A severe recession costs the bank provisions and loans; higher rates change its interest income.
    expect(total(severe, (s) => s.provision)).toBeGreaterThan(1.3 * total(consensus, (s) => s.provision));
    expect(severe.months.at(-1)?.loans).toBeLessThan(consensus.months.at(-1)?.loans ?? 0);
    expect(total(up, (s) => s.netInterestIncome)).not.toBe(total(consensus, (s) => s.netInterestIncome));
    expect(severe.economy?.inRecession[0]).toBe(1);
    expect(() => engine.forecast(state, { months: 61 })).toThrow(/at most 60 months/);
  });

  it('draw a fan from random economies without using the game\'s own random months', () => {
    const state = played(12);
    const hash = engine.hash(state);
    const fan = engine.fan(state, 24);
    expect(engine.hash(state)).toBe(hash);
    expect(fan.paths).toBe(outlookConfig.fan.paths);
    expect(fan.months).toHaveLength(24);
    expect(fan.shareClosed).toBe(0);
    expect(fan.failures).toEqual([]);
    expect(fan.survivors).toEqual(Array(24).fill(fan.paths));
    for (const figure of FAN_FIGURES) {
      const band = fan.figures[figure];
      band.p10.forEach((low, i) => {
        expect(low).toBeLessThanOrEqual(band.p50[i] as number);
        expect(band.p50[i]).toBeLessThanOrEqual(band.p90[i] as number);
      });
    }
    // The fan widens with the horizon.
    const width = (i: number) => (fan.figures.equity.p90[i] as number) - (fan.figures.equity.p10[i] as number);
    expect(width(23)).toBeGreaterThan(width(2));
    expect(engine.fan(state, 24)).toEqual(fan);
    // What then happens is one more draw: it need not be any line of the fan.
    engine.advance(state, { target: { months: 24 }, stopOn: [] });
    expect(state.status).toBe('active');
    // Two fans of fifty economies each: 2,400 months of the bank, every invariant checked.
  }, 20_000);

  // How quickly a forecast and a preview run (01_architecture.md §6: a 24-month forecast under 150 ms, a preview of a change under
  // 300 ms) is measured alone, by the chain's ten-year game (`pnpm sim:run --budgets`, game.json's budgets), not here: a unit test
  // runs beside the calibrations and, on GitHub, at half a cloud session's pace, and timed there measured the machine (the owner,
  // 2026-12-12; the log, "How the work is run: speed at a stage and at acceptance").
});
