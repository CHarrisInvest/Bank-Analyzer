/**
 * The month loop for the Phase 1 game: the tick phases of 03_time_and_turn_loop.md §2 wired to
 * the bank's books. Phases with nothing to do yet (macro, regulatory calendar, fee businesses,
 * corporate, M&A, strategic agents, events) have no steps.
 */
import { assembleDecisions } from '../agents/assemble';
import { incomeStatement } from '../accounting/selectors';
import { closePeriod, trimJournal } from '../accounting/ledger';
import { accrueCashInterest, beginBankMonth, cashBalance, checkBank, ledgerBalance } from '../bank/bank';
import { measureCapital } from '../bank/capital';
import { buildCatalog, type BankConfig, type Catalog } from '../bank/catalog';
import { cycleEffects, NO_CYCLE } from '../bank/cycle';
import { createDepositPlan, createLoanPlan, planDeposits, planLoans } from '../bank/demand';
import { accrueDepositInterest, applyDepositFlows, beginDepositMonth } from '../bank/deposit-book';
import { fundBank, type FundingResult } from '../bank/funding';
import { accrueLoanInterest, beginLoanMonth, chargeOffLoans, loanParams, originateLoans, provideForLoans, runOffLoans } from '../bank/loan-book';
import { grossLoans, netAssets, totalAssets, totalDeposits } from '../bank/measures';
import { accrueDepositInsurance, payOperatingExpenses } from '../bank/opex';
import { accrueSecuritiesInterest, beginSecuritiesMonth, buySecurities, markSecurities, securitiesCost, sellSecurities } from '../bank/securities-book';
import { accrueIncomeTax, payIncomeTax, taxRate } from '../bank/tax';
import type { MonthIndex } from '../core/ids';
import type { Invariant } from '../core/invariants';
import { roundHalfAway } from '../core/money';
import { createCalendar, MONTHS_PER_QUARTER, type Calendar } from '../core/time';
import { createTickRunner, type PhaseId, type PhaseStep, type PhaseTiming, type TickMode } from '../core/tick';
import type { LoanProductParams } from '../kernels/loan-grid';
import { decodeSave, encodeSave, MIGRATIONS, stateHash } from '../save/save';
import { autoAdvance, type AdvanceRequest, type MonthOutcome, type StopCondition } from './advance';
import { applyPatch, type DecisionPatch, type PlayerDecisions, type ValidationResult } from './decisions';
import { stepNational } from '../macro/national';
import { marketRatesOf } from '../macro/rates';
import { newGameState, type Alert, type ChangeEntry, type EngineAssets, type GameState, type MonthSummary, type NewGameSetup } from './state';

export interface TurnResult extends MonthOutcome {
  readonly alerts: readonly Alert[];
  readonly changes: readonly ChangeEntry[];
  readonly summary: MonthSummary;
  readonly timings: readonly PhaseTiming[];
}

export interface AdvanceRecap {
  readonly turns: readonly TurnResult[];
  readonly stoppedBy: StopCondition | 'failure' | null;
  /** The month end before the run (null at the start of a game) and the last one in it. */
  readonly start: MonthSummary | null;
  readonly end: MonthSummary;
  readonly alerts: number;
  /** Changes made by policies and department heads during the run. */
  readonly automatedChanges: number;
}

export interface EngineOptions {
  /** Assert every invariant at each month end: on in dev and test builds. */
  readonly checkInvariants: boolean;
  readonly clock?: () => number;
  /**
   * The starting data. With it, new games have a simulated economy; without it their rates are
   * frozen at the ones they are given.
   */
  readonly assets?: EngineAssets;
}

export interface Engine {
  readonly catalog: Catalog;
  readonly calendar: Calendar;
  newGame(setup: NewGameSetup): GameState;
  /** Changes the player's settings for the coming month. Nothing changes unless the whole patch is valid. */
  submitDecisions(state: GameState, patch: DecisionPatch): ValidationResult;
  advanceMonth(state: GameState): TurnResult;
  advance(state: GameState, request: AdvanceRequest): AdvanceRecap;
  /** Runs a copy of the game forward in expectation mode with today's settings; the game itself is untouched. */
  project(state: GameState, months: number): MonthSummary[];
  /** A save file of the game as it stands; `savedAt` is the host's timestamp for the save list. */
  save(state: GameState, savedAt?: string | null): Uint8Array;
  /** Opens a save file; throws `SaveError` if it cannot be opened. */
  load(bytes: Uint8Array): GameState;
  /** Fingerprint of the whole state: equal for two games exactly when they are identical. */
  hash(state: GameState): string;
}

/** What changed between two months' decisions. */
export function diffDecisions(catalog: Catalog, previous: PlayerDecisions | null, next: PlayerDecisions): ChangeEntry[] {
  if (!previous) return [];
  const changes: ChangeEntry[] = [];
  const { month, modes } = next;
  for (const area of Object.keys(modes).sort() as (keyof typeof modes)[]) {
    if (previous.modes[area] !== modes[area]) changes.push({ month, area, mode: modes[area], kind: 'mode', control: `mode.${area}`, from: previous.modes[area], to: modes[area], unit: 'text' });
  }
  const setting = (area: ChangeEntry['area'], control: string, from: number | boolean | string, to: number | boolean | string, unit: ChangeEntry['unit']) => {
    if (from !== to) changes.push({ month, area, mode: area === 'corporate' ? 'manual' : modes[area], kind: 'setting', control, from, to, unit });
  };
  catalog.deposits.forEach((p, i) => setting('depositPricing', `depositRate.${p.id}`, previous.depositRates[i] as number, next.depositRates[i] as number, 'rate'));
  catalog.loans.forEach((p, i) => {
    setting('loanPricing', `loanPricingLevel.${p.id}`, previous.loanPricingLevel[i] as number, next.loanPricingLevel[i] as number, 'level');
    setting('loanPricing', `loanStandardsLevel.${p.id}`, previous.loanStandardsLevel[i] as number, next.loanStandardsLevel[i] as number, 'level');
  });
  const was = previous.autoInvest;
  const now = next.autoInvest;
  setting('securities', 'autoInvest', was !== null, now !== null, 'flag');
  if (was && now) {
    setting('securities', 'autoInvest.targetCashShareOfAssets', was.targetCashShareOfAssets, now.targetCashShareOfAssets, 'share');
    setting('securities', 'autoInvest.class', catalog.securities[was.classIndex]?.id ?? '', catalog.securities[now.classIndex]?.id ?? '', 'text');
    setting('securities', 'autoInvest.maturityMonths', was.maturityMonths, now.maturityMonths, 'months');
    setting('securities', 'autoInvest.designation', was.designation, now.designation, 'text');
  }
  setting('funding', 'minimumCashShareOfDeposits', previous.minimumCashShareOfDeposits, next.minimumCashShareOfDeposits, 'share');
  setting('corporate', 'cblrElected', previous.cblrElected, next.cblrElected, 'flag');
  return changes;
}

export function createEngine(config: BankConfig, options: EngineOptions): Engine {
  const catalog = buildCatalog(config);
  const calendar = createCalendar(config.game.startDate);
  const { chart } = catalog;

  const invariants: Invariant<GameState>[] = [
    { id: 'bank.books-tie-to-ledger', check: (state) => checkBank(catalog, state.bank) },
    {
      id: 'macro.every-series-is-a-number',
      check: (state) => {
        if (!state.macro) return [];
        const bad = catalog.macro.layout.names.filter((_, i) => !Number.isFinite(state.macro?.values[i]));
        return bad.length > 0 ? [`the economy has no number for ${bad.join(', ')}`] : [];
      },
    },
    {
      id: 'bank.cash-not-negative',
      check: (state) => (state.status === 'active' && cashBalance(catalog, state.bank) < 0 ? [`${state.bank.name}: cash is ${cashBalance(catalog, state.bank)} cents at month end`] : []),
    },
  ];

  function buildRunner(mode: TickMode, checkInvariants: boolean) {
    // Working values of the month in progress; rebuilt every month, never part of the state.
    const loanPlan = createLoanPlan(catalog);
    const depositPlan = createDepositPlan(catalog);
    let params: LoanProductParams | null = null;
    let funding: FundingResult | null = null;
    let cycle = NO_CYCLE;
    const decisionsOf = (state: GameState): PlayerDecisions => {
      if (!state.decisions) throw new Error('decisions are locked before any other phase');
      return state.decisions;
    };
    const quarterStart = (month: MonthIndex) => (calendar.monthOfYear(month) - 1) % MONTHS_PER_QUARTER === 0;
    const action = (state: GameState, area: 'securities' | 'funding', control: string, amount: number, automated: boolean) => {
      state.changes.push({ month: state.meta.monthIndex, area, mode: automated ? decisionsOf(state).modes[area] : 'manual', kind: 'action', control, to: amount, unit: 'cents' });
    };

    const steps: Partial<Record<PhaseId, PhaseStep<GameState, BankConfig>[]>> = {
      lockDecisions: [
        (state, ctx) => {
          const next = assembleDecisions(catalog, state.settings, state.rates, ctx.month);
          state.changes = diffDecisions(catalog, state.decisions, next);
          state.alerts = [];
          state.decisions = next;
          // Settings follow what was decided, so an area switched back to Manual starts from here.
          state.settings.depositRates = [...next.depositRates];
          state.settings.orders = [];
          state.bank.cblrElected = next.cblrElected;
          funding = null;
        },
      ],
      macro: [
        (state, ctx) => {
          // A frozen economy has nothing to advance: its rates stay as the game was given them.
          if (!state.macro) return;
          stepNational(catalog.macro, state.macro, { month: ctx.month, monthOfYear: calendar.monthOfYear(ctx.month), rng: ctx.mode === 'stochastic' ? ctx.rng('macro') : null });
          state.rates = marketRatesOf(catalog.macro, state.macro);
        },
      ],
      marketSizing: [
        (state, ctx) => {
          const decisions = decisionsOf(state);
          cycle = cycleEffects(catalog, state.macro);
          const market = { countyDeposits: state.setup.countyDeposits, monthsOpen: ctx.month, loanDemandMultiple: cycle.demandMultiple };
          for (let i = 0; i < decisions.depositRates.length; i++) state.bank.deposits.rate[i] = decisions.depositRates[i] as number;
          planDeposits(catalog, state.bank.deposits, state.rates, market, depositPlan, decisions.depositOffered);
          planLoans(catalog, state.rates, market, { pricingLevel: decisions.loanPricingLevel, standardsLevel: decisions.loanStandardsLevel, offered: decisions.loanOffered }, loanPlan);
          params = loanParams(catalog, state.rates);
        },
      ],
      originations: [
        (state, ctx) => {
          const { bank } = state;
          beginBankMonth(catalog, bank);
          beginLoanMonth(catalog, bank.loans, bank.ledger, ctx.month, quarterStart(ctx.month), params as LoanProductParams);
          beginDepositMonth(catalog, bank.deposits, bank.ledger, ctx.month, depositPlan.renewalShare);
          beginSecuritiesMonth(catalog, bank.securities, bank.ledger, ctx.month);
          applyDepositFlows(catalog, bank.deposits, bank.ledger, ctx.month, depositPlan.inflow, depositPlan.outflow);
          originateLoans(catalog, bank.loans, bank.ledger, ctx.month, loanPlan.volume, loanPlan.coupon, loanPlan.spread);
        },
      ],
      runoff: [(state, ctx) => runOffLoans(catalog, state.bank.loans, state.bank.ledger, ctx.month, params as LoanProductParams)],
      securities: [
        (state, ctx) => {
          const { bank } = state;
          for (const order of decisionsOf(state).orders) {
            const id = catalog.securities[order.classIndex]?.id ?? '';
            if (order.kind === 'buy') {
              buySecurities(catalog, bank.securities, bank.ledger, ctx.month, state.rates, order);
              action(state, 'securities', `securities.bought.${id}`, order.amount, false);
            } else {
              action(state, 'securities', `securities.sold.${id}`, sellSecurities(catalog, bank.securities, bank.ledger, ctx.month, state.rates, order.classIndex, order.share), false);
            }
          }
          markSecurities(catalog, bank.securities, bank.ledger, ctx.month, state.rates);
        },
      ],
      credit: [
        (state, ctx) => {
          chargeOffLoans(catalog, state.bank.loans, state.bank.ledger, ctx.month, cycle.lossMultiple);
          provideForLoans(catalog, state.bank.loans, state.bank.ledger, ctx.month, cycle.allowanceMultiple);
        },
      ],
      accrual: [
        (state, ctx) => {
          const { bank } = state;
          accrueLoanInterest(catalog, bank.loans, bank.ledger, ctx.month);
          accrueDepositInterest(catalog, bank.deposits, bank.ledger, ctx.month);
          // Securities interest is accrued in the funding step, once its trades are done.
        },
      ],
      opex: [
        (state, ctx) => {
          payOperatingExpenses(catalog, state.bank, ctx.month);
          accrueDepositInsurance(catalog, state.bank, ctx.month, ctx.month, quarterStart(ctx.month));
          // Paid here, ahead of funding, so the funding step finds the cash for it.
          if (quarterStart(ctx.month)) payIncomeTax(catalog, state.bank, ctx.month);
        },
      ],
      funding: [
        (state, ctx) => {
          const { bank } = state;
          const decisions = decisionsOf(state);
          const balances = bank.ledger.balances;
          const minimumCash = roundHalfAway(totalDeposits(catalog, balances) * decisions.minimumCashShareOfDeposits);
          const policy = decisions.autoInvest;
          const autoInvest = policy ? { ...policy, targetCash: roundHalfAway(totalAssets(catalog, balances) * policy.targetCashShareOfAssets) } : null;
          funding = fundBank(catalog, bank, ctx.month, state.rates, minimumCash, autoInvest);
          if (funding.borrowedChange > 0) action(state, 'funding', 'funding.borrowed', funding.borrowedChange, true);
          if (funding.borrowedChange < 0) action(state, 'funding', 'funding.repaid', -funding.borrowedChange, true);
          if (funding.soldProceeds > 0) action(state, 'funding', 'funding.securitiesSold', funding.soldProceeds, true);
          if (funding.invested > 0) action(state, 'securities', 'securities.invested', funding.invested, true);
          // Holdings are final for the month only now: purchases and sales made here earn half a month, like any other.
          accrueSecuritiesInterest(catalog, bank.securities, bank.ledger, ctx.month);
          accrueCashInterest(catalog, bank, ctx.month, state.rates.iorb);
        },
      ],
      tax: [
        (state, ctx) => {
          accrueIncomeTax(catalog, state.bank, ctx.month, {
            rate: taxRate(catalog, { [state.setup.homeState]: 1 }),
            quarterEnd: calendar.isQuarterEnd(ctx.month),
            yearEnd: calendar.isYearEnd(ctx.month),
          });
        },
      ],
      postingAndCapital: [
        (state, ctx) => {
          closePeriod(chart, state.bank.ledger);
          measureCapital(catalog, state.bank, ctx.month, { monthsIntoQuarter: ((calendar.monthOfYear(ctx.month) - 1) % MONTHS_PER_QUARTER) + 1, monthsOpen: ctx.month });
        },
      ],
      riskChecks: [
        (state, ctx) => {
          const { bank } = state;
          const month = ctx.month;
          const capital = bank.capital;
          const result = funding;
          if (!capital || !result) throw new Error('risk checks run after funding and capital');
          const alert = (a: Omit<Alert, 'month'>) => state.alerts.push({ ...a, month });
          if (bank.borrowed > 0) alert({ kind: 'borrowedFunds', severity: 'amber', amount: bank.borrowed });
          if (result.soldProceeds > 0) alert({ kind: 'securitiesSoldForCash', severity: 'amber', amount: result.soldProceeds });
          const cash = cashBalance(catalog, bank);
          if (cash < 0) alert({ kind: 'liquidityFailure', severity: 'red', amount: cash });
          else if (result.shortfall > 0) alert({ kind: 'cashBelowMinimum', severity: 'amber', amount: result.shortfall });
          if (capital.deNovoLeverageShortfall) alert({ kind: 'deNovoLeverageShortfall', severity: 'red', ratio: capital.leverageRatio });
          const critical = capital.category === 'criticallyUndercapitalized';
          state.criticalMonths = critical ? state.criticalMonths + 1 : 0;
          if (critical) alert({ kind: 'criticallyUndercapitalized', severity: 'red', ratio: capital.tangibleEquityRatio });
          else if (!capital.wellCapitalized) alert({ kind: 'notWellCapitalized', severity: capital.category === 'adequatelyCapitalized' ? 'amber' : 'red', ratio: capital.leverageRatio });
          // Failure (10_capital_and_regulation.md §10).
          const capitalFailure = capital.tangibleEquity <= 0 || state.criticalMonths >= catalog.config.player.failure.criticallyUndercapitalizedMonths;
          if (capitalFailure) alert({ kind: 'capitalFailure', severity: 'red', ratio: capital.tangibleEquityRatio });
          if (cash < 0 || capitalFailure) {
            state.status = 'failed';
            // A bank with no capital left is insolvent, whatever its cash.
            state.failure = { month, reason: capitalFailure ? 'capital' : 'liquidity' };
          }
        },
      ],
      reports: [
        (state, ctx) => {
          state.summaries.push(summarize(state, ctx.month));
          const keep = catalog.config.player.summaryMonths;
          if (state.summaries.length > keep) state.summaries.splice(0, state.summaries.length - keep);
          trimJournal(state.bank.ledger, ctx.month + 1 - catalog.config.player.journalMonths);
        },
      ],
    };
    return createTickRunner<GameState, BankConfig>({ calendar, config, steps, invariants, checkInvariants, mode, ...(options.clock ? { clock: options.clock } : {}) });
  }

  function summarize(state: GameState, month: MonthIndex): MonthSummary {
    const { bank } = state;
    const closing = bank.ledger.balances;
    const income = incomeStatement(chart, bank.ledger, month, month).totals;
    const securities = securitiesCost(catalog, bank.securities);
    const capital = bank.capital;
    if (!capital) throw new Error('the month summary is written after capital is measured');
    return {
      month,
      totalAssets: totalAssets(catalog, closing),
      cash: ledgerBalance(catalog, bank.ledger, catalog.roles.cash),
      loans: grossLoans(catalog, closing),
      securities: securities.afs + securities.htm + bank.securities.unrealized,
      deposits: totalDeposits(catalog, closing),
      borrowed: bank.borrowed,
      equity: netAssets(catalog, closing),
      netInterestIncome: income.netInterestIncome,
      provision: income.provision,
      noninterestExpense: income.noninterestExpense,
      pretaxIncome: income.pretaxIncome,
      netIncome: income.netIncome,
      leverageRatio: capital.leverageRatio,
      category: capital.category,
      wellCapitalized: capital.wellCapitalized,
    };
  }

  const runner = buildRunner('stochastic', options.checkInvariants);
  const projector = buildRunner('expectation', false);

  function turn(run: typeof runner, state: GameState): TurnResult {
    if (state.status !== 'active') throw new Error(`${state.bank.name} failed in month ${state.failure?.month}; the game is over`);
    const report = run.advanceMonth(state);
    const summary = state.summaries[state.summaries.length - 1] as MonthSummary;
    return {
      month: report.month,
      alerts: state.alerts,
      changes: state.changes,
      summary,
      timings: report.timings,
      quarterEnd: calendar.isQuarterEnd(report.month),
      yearEnd: calendar.isYearEnd(report.month),
      failed: (state.status as GameState['status']) === 'failed',
    };
  }

  return {
    catalog,
    calendar,
    newGame: (setup) => newGameState(catalog, setup, options.assets ?? null),
    submitDecisions(state, patch) {
      const { settings, result } = applyPatch(catalog, state.settings, patch);
      if (result.ok) state.settings = settings;
      return result;
    },
    advanceMonth: (state) => turn(runner, state),
    advance(state, request) {
      const start = state.summaries[state.summaries.length - 1] ?? null;
      const { outcomes, stoppedBy } = autoAdvance(() => {
        const result = turn(runner, state);
        // The state's lists are replaced next month, so each turn keeps its own copy.
        return { ...result, alerts: [...result.alerts], changes: [...result.changes] };
      }, request);
      return {
        turns: outcomes,
        stoppedBy,
        start,
        end: (outcomes[outcomes.length - 1] as TurnResult).summary,
        alerts: outcomes.reduce((n, t) => n + t.alerts.length, 0),
        automatedChanges: outcomes.reduce((n, t) => n + t.changes.filter((c) => c.mode !== 'manual').length, 0),
      };
    },
    save: (state, savedAt = null) => encodeSave(catalog, state, savedAt),
    load: (bytes) => decodeSave(catalog, bytes, MIGRATIONS, options.assets ?? null),
    hash: (state) => stateHash(state),
    project(state, months) {
      if (!Number.isInteger(months) || months < 1) throw new RangeError(`months to project must be a positive whole number, got ${months}`);
      const copy = structuredClone(state);
      const projected: MonthSummary[] = [];
      for (let i = 0; i < months && copy.status === 'active'; i++) projected.push(turn(projector, copy).summary);
      return projected;
    },
  };
}
