/**
 * The engine behind `EngineApi`: holds the game and answers the UI. It runs in a worker in the
 * app and directly in tests.
 */
import {
  capitalConfig,
  coaConfig,
  cohortsConfig,
  depositProducts,
  economyUiConfig,
  gameConfig,
  liquidityConfig,
  macroModelConfig,
  outlookConfig, regionalModelConfig, industryConfig, marketStructureConfig, marketDynamicsConfig,
  loanProducts,
  newGameConfig,
  officesConfig, opexConfig,
  playerDefaults,
  securitiesConfig,
  standinConfig,
  taxConfig,
  tiersConfig,
} from '@denovo/config';
import {
  consensusView,
  countyEconomy,
  countyHazards,
  createEngine,
  decisionsView,
  disasterTable,
  economyView,
  fanView,
  fedView,
  forecastView,
  homeView,
  impactBetween,
  money,
  ratesView,
  regionalTable,
  planYears,
  postingsView,
  readSaveHeader,
  SaveError,
  shellView,
  statementView,
  type Engine,
  type EngineAssets,
  type GameState,
  type MonthRef,
  type MonthSummary,
  type NewGameSetup,
} from '@denovo/sim';
import type { EngineApi, ForecastApi, NewGameRequest, RecapPoint, RecapView, Snapshot } from './api';
import { splitCapital } from './split-capital';

const IMPACT_MONTHS = 12;

export interface HostOptions {
  /** Check the accounting invariants every month: on in development and tests. */
  readonly checkInvariants: boolean;
}

export function buildEngine(options: HostOptions & { readonly assets?: EngineAssets }): Engine {
  return createEngine(
    {
      coa: coaConfig,
      cohorts: cohortsConfig,
      loanProducts,
      depositProducts,
      securities: securitiesConfig,
      tiers: tiersConfig,
      standin: standinConfig,
      opex: opexConfig,
      tax: taxConfig,
      capital: capitalConfig,
      liquidity: liquidityConfig,
      player: playerDefaults,
      game: gameConfig,
      newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig,
    },
    { checkInvariants: options.checkInvariants, ...(options.assets ? { assets: options.assets } : {}) },
  );
}

function setupOf(request: NewGameRequest): NewGameSetup {
  const { commonStock, surplus } = splitCapital(request.capital);
  return {
    seed: request.seed,
    bankName: request.bankName,
    homeState: request.homeState,
    countyName: request.countyName,
    countyDeposits: request.countyDeposits,
    ...(request.homeCounty === undefined ? {} : { homeCounty: request.homeCounty }),
    charter: request.charter,
    charterNumber: request.charterNumber,
    businessModel: request.businessModel,
    style: request.style,
    commonStock: money.fromDollars(commonStock),
    surplus: money.fromDollars(surplus),
    preOpeningCosts: money.fromDollars(request.preOpeningCosts),
    volatility: request.volatility,
  };
}

export function createHost(options: HostOptions): EngineApi {
  // The engine is built again when the starting data arrives or changes; the catalog and calendar do not depend on it.
  let engine = buildEngine(options);
  const { catalog, calendar } = engine;
  let state: GameState | null = null;
  let revision = 0;
  /**
   * Set when a month stopped part-way through. The state is then neither the month before nor
   * the month after, so it is not played on or saved; opening a save or a new game clears it.
   */
  let halted = false;

  const game = (): GameState => {
    if (!state) throw new Error('no game is open');
    return state;
  };
  const whole = (): GameState => {
    if (halted) throw new Error('The last month stopped part-way through. Load a save to go on.');
    return game();
  };
  const snapshot = (): Snapshot => ({ shell: shellView(catalog, calendar, game()), revision });
  const changed = (): Snapshot => {
    revision += 1;
    return snapshot();
  };
  const indicators = economyUiConfig.indicators.map(({ id, show }) => ({ id, show }));
  const economyOf = <T>(view: (macro: NonNullable<GameState['macro']>) => T): T | null => {
    const { macro } = game();
    return macro ? view(macro) : null;
  };
  const countiesOf = <T>(view: (model: NonNullable<Engine['regional']>, counties: NonNullable<GameState['regional']>, macro: NonNullable<GameState['macro']>) => T): T | null => {
    const { regional, macro } = game();
    return regional && macro && engine.regional ? view(engine.regional, regional, macro) : null;
  };
  const monthOf = (period: number): MonthRef => {
    const m = period as Parameters<typeof calendar.year>[0];
    return { period, year: calendar.year(m), monthOfYear: calendar.monthOfYear(m) };
  };

  return {
    setStartingData(macro, regional, industry, markets) {
      engine = buildEngine({ ...options, assets: { macro, ...(regional ? { regional } : {}), ...(industry ? { industry } : {}), ...(industry && markets ? { markets } : {}) } });
    },
    newGame(request) {
      state = engine.newGame(setupOf(request));
      halted = false;
      return changed();
    },
    businessPlan(request) {
      return planYears(calendar, engine.project(engine.newGame(setupOf(request)), newGameConfig.planMonths));
    },
    loadGame(bytes) {
      try {
        state = engine.load(bytes);
      } catch (error) {
        if (error instanceof SaveError) return { ok: false, code: error.code };
        throw error;
      }
      halted = false;
      return { ok: true, value: changed() };
    },
    saveGame(savedAt) {
      const bytes = engine.save(whole(), savedAt);
      const header = readSaveHeader(bytes);
      return { bytes, bankName: header.bankName, monthIndex: header.monthIndex, month: monthOf(header.monthIndex), status: header.status, stateHash: header.stateHash };
    },
    closeGame() {
      state = null;
      halted = false;
      revision += 1;
    },
    submitDecisions(patch) {
      const result = engine.submitDecisions(whole(), patch);
      return { result, snapshot: result.ok ? changed() : snapshot() };
    },
    // The counties are most of a save and no forecast reads them.
    forecastSnapshot: () => engine.save(engine.forecastState(whole())),
    advance(request) {
      const current = whole();
      const first = current.meta.monthIndex;
      let recap: ReturnType<typeof engine.advance>;
      try {
        recap = engine.advance(current, request);
      } catch (error) {
        // The engine changes the state in place, so a month that throws leaves it half played.
        halted = true;
        revision += 1;
        throw error;
      }
      const cents = 100;
      const point = (s: MonthSummary): RecapPoint => ({ totalAssets: s.totalAssets / cents, loans: s.loans / cents, deposits: s.deposits / cents, equity: s.equity / cents, leverageRatio: s.leverageRatio });
      const result: RecapView = {
        months: recap.turns.length,
        from: monthOf(first),
        to: monthOf(recap.end.month),
        stoppedBy: recap.stoppedBy,
        netIncome: recap.turns.reduce((total, turn) => total + turn.summary.netIncome, 0) / cents,
        start: recap.start ? point(recap.start) : null,
        end: point(recap.end),
        alerts: recap.turns.flatMap((turn) => turn.alerts.map((a) => ({ ...a, ...(a.amount === undefined ? {} : { amount: a.amount / cents }), when: monthOf(a.month) }))),
        automatedChanges: recap.automatedChanges,
      };
      return { recap: result, snapshot: changed() };
    },
    home: () => homeView(catalog, calendar, game()),
    statement: (kind, grouping, count) => statementView(catalog, calendar, game(), kind, grouping, count),
    postings: (code, from, to) => postingsView(catalog, calendar, game(), code, from, to),
    decisions: () => decisionsView(catalog, game()),
    economy: () => economyOf((macro) => economyView(catalog.macro, calendar, macro, indicators)),
    rates: () => economyOf((macro) => ratesView(catalog.macro, calendar, macro)),
    consensus: () => economyOf((macro) => consensusView(catalog.macro, calendar, macro)),
    fed: () => economyOf((macro) => fedView(catalog.macro, calendar, macro)),
    regional: () => countiesOf((model, counties) => regionalTable(model, counties)),
    county: (index) => countiesOf((model, counties, macro) => countyEconomy(model, catalog.macro, counties, macro, index)),
    disasters: (monthOfYear) => (engine.regional && state ? disasterTable(engine.regional, monthOfYear ?? calendar.monthOfYear(game().meta.monthIndex)) : null),
    countyHazards: (index) => (engine.regional && state ? countyHazards(engine.regional, index) : null),
  };
}

/**
 * The forecast worker's side: an engine of its own that holds a copy of the game and plays it
 * forward. The copy carries its economy with it, and no other banks; the worker is handed the
 * banks and county markets the game started with only to know the bank's place in them.
 */
export function createForecastHost(): ForecastApi {
  // Invariants are the game's business; a projection that broke one would already have failed there.
  let engine = buildEngine({ checkInvariants: false });
  const { catalog, calendar } = engine;
  let held: { state: GameState; revision: number } | null = null;
  /** The next twelve months as things stand, kept until the game changes. */
  let baseline: readonly MonthSummary[] | null = null;
  const game = (): GameState => {
    if (!held) throw new Error('the forecast worker has no game');
    return held.state;
  };
  return {
    setStartingData(macro, industry, markets) {
      engine = buildEngine({ checkInvariants: false, assets: { macro, industry, markets } });
      held = null;
      baseline = null;
    },
    setGame(bytes, revision) {
      held = { state: engine.load(bytes), revision };
      baseline = null;
    },
    clearGame() {
      held = null;
      baseline = null;
    },
    revision: () => held?.revision ?? null,
    forecast: (request) => forecastView(catalog, calendar, game(), engine.forecast(game(), { months: request.months, scenario: request.scenario })),
    fan: (months) => fanView(calendar, engine.fan(game(), months)),
    previewImpact(patch) {
      const current = game();
      if (current.status !== 'active') return null;
      const copy = structuredClone(current);
      if (!engine.submitDecisions(copy, patch).ok) return null;
      baseline ??= engine.project(current, IMPACT_MONTHS);
      return impactBetween(baseline, engine.project(copy, IMPACT_MONTHS));
    },
  };
}
