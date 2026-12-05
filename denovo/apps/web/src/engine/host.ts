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
  marketRatesFromMacro,
  money,
  planYears,
  postingsView,
  readSaveHeader,
  SaveError,
  shellView,
  statementView,
  type Engine,
  type GameState,
  type MonthRef,
  type MonthSummary,
  type NewGameSetup,
} from '@denovo/sim';
import type { EngineApi, NewGameRequest, Snapshot } from './api';
import { splitCapital } from './split-capital';

const IMPACT_MONTHS = 12;

export interface HostOptions {
  /** Check the accounting invariants every month: on in development and tests. */
  readonly checkInvariants: boolean;
}

export function buildEngine(options: HostOptions): Engine {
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
      newGame: newGameConfig,
    },
    { checkInvariants: options.checkInvariants },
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
    rates: marketRatesFromMacro(request.macro),
  };
}

export function createHost(options: HostOptions): EngineApi {
  const engine = buildEngine(options);
  const { catalog, calendar } = engine;
  let state: GameState | null = null;
  let revision = 0;
  /** The next twelve months as things stand, kept until the game changes. */
  let baseline: { revision: number; months: MonthSummary[] } | null = null;

  const game = (): GameState => {
    if (!state) throw new Error('no game is open');
    return state;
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
    newGame(request) {
      state = engine.newGame(setupOf(request));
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
      return { ok: true, value: changed() };
    },
    saveGame(savedAt) {
      const bytes = engine.save(game(), savedAt);
      const header = readSaveHeader(bytes);
      return { bytes, bankName: header.bankName, monthIndex: header.monthIndex, month: monthOf(header.monthIndex), status: header.status, stateHash: header.stateHash };
    },
    closeGame() {
      state = null;
      baseline = null;
      revision += 1;
    },
    submitDecisions(patch) {
      const result = engine.submitDecisions(game(), patch);
      return { result, snapshot: result.ok ? changed() : snapshot() };
    },
    previewImpact(patch) {
      const current = game();
      if (current.status !== 'active') return null;
      const copy = structuredClone(current);
      if (!engine.submitDecisions(copy, patch).ok) return null;
      if (baseline?.revision !== revision) baseline = { revision, months: engine.project(current, IMPACT_MONTHS) };
      return impactBetween(baseline.months, engine.project(copy, IMPACT_MONTHS));
    },
    advance(request) {
      const current = game();
      const first = current.meta.monthIndex;
      const recap = engine.advance(current, request);
      const cents = 100;
      const result = {
        months: recap.turns.length,
        from: monthOf(first),
        to: monthOf(recap.end.month),
        stoppedBy: recap.stoppedBy,
        netIncome: recap.turns.reduce((total, turn) => total + turn.summary.netIncome, 0) / cents,
        alerts: recap.turns.flatMap((turn) => turn.alerts.map((a) => ({ ...a, ...(a.amount === undefined ? {} : { amount: a.amount / cents }) }))),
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
