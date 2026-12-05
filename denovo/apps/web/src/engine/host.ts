/**
 * The engine behind `EngineApi`: holds the game and answers the UI. It runs in a worker in the
 * app and directly in tests.
 */
import {
  capitalConfig,
  coaConfig,
  cohortsConfig,
  depositProducts,
  gameConfig,
  liquidityConfig,
  macroModelConfig,
  outlookConfig, regionalModelConfig,
  loanProducts,
  newGameConfig,
  opexConfig,
  playerDefaults,
  securitiesConfig,
  standinConfig,
  taxConfig,
  tiersConfig,
} from '@denovo/config';
import {
  createEngine,
  decisionsView,
  homeView,
  impactBetween,
  money,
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
import type { EngineApi, NewGameRequest, RecapPoint, RecapView, Snapshot } from './api';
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
      newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig,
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
  /** The next twelve months as things stand, kept until the game changes. */
  let baseline: { revision: number; months: readonly MonthSummary[] } | null = null;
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
    baseline = null;
    return snapshot();
  };
  const monthOf = (period: number): MonthRef => {
    const m = period as Parameters<typeof calendar.year>[0];
    return { period, year: calendar.year(m), monthOfYear: calendar.monthOfYear(m) };
  };

  return {
    setStartingData(macro) {
      engine = buildEngine({ ...options, assets: { macro } });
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
      baseline = null;
      halted = false;
      revision += 1;
    },
    submitDecisions(patch) {
      const result = engine.submitDecisions(whole(), patch);
      return { result, snapshot: result.ok ? changed() : snapshot() };
    },
    previewImpact(patch) {
      const current = game();
      if (halted || current.status !== 'active') return null;
      const copy = structuredClone(current);
      if (!engine.submitDecisions(copy, patch).ok) return null;
      if (baseline?.revision !== revision) baseline = { revision, months: engine.project(current, IMPACT_MONTHS) };
      return impactBetween(baseline.months, engine.project(copy, IMPACT_MONTHS));
    },
    advance(request) {
      const current = whole();
      const first = current.meta.monthIndex;
      let recap: ReturnType<typeof engine.advance>;
      try {
        recap = engine.advance(current, request);
      } catch (error) {
        // The engine changes the state in place, so a month that throws leaves it half played.
        halted = true;
        baseline = null;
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
  };
}
