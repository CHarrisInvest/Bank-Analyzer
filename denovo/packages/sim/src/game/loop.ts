/**
 * The month loop for the Phase 1 game: the tick phases of 03_time_and_turn_loop.md §2 wired to
 * the bank's books. Phases with nothing to do yet (macro, regulatory calendar, fee businesses,
 * corporate, M&A, strategic agents, events) have no steps.
 */
import type { DecisionArea } from '@denovo/config';
import { workoutCosts } from '../bank/workouts';
import { appetiteOf, assembleDecisions, bandOf, fundingRatio, mortgageRuleOf, returnFloorOf, stepAutomation, type Automation, type PolicySignals } from '../agents/assemble';
import { MORTGAGE_TRIGGER } from '../agents/credit-policy';
import { standardsCalls } from '../agents/lending-policy';
import { policySignals } from './policy';
import type { Band } from '../agents/funding-rule';
import { incomeStatement } from '../accounting/selectors';
import { closePeriod, trimJournal } from '../accounting/ledger';
import { accrueCashInterest, beginBankMonth, cashBalance, checkBank, ledgerBalance } from '../bank/bank';
import { measureCapital } from '../bank/capital';
import { buildCatalog, type BankConfig, type Catalog } from '../bank/catalog';
import { cycleEffects, NO_CYCLE } from '../bank/cycle';
import { createDepositPlan, createLoanPlan, planDeposits, planLoans } from '../bank/demand';
import { accrueDepositInterest, applyDepositFlows, beginDepositMonth } from '../bank/deposit-book';
import { fundBank, lendingCapacity, type FundingResult } from '../bank/funding';
import { formLoans } from '../bank/material';
import { prepaySpeeds } from '../bank/prepayment';
import { createLoanDemand, loanDemand, type LoanDemand } from '../markets/loan-demand';
import { demandInputs } from './credit';
import { accrueLoanInterest, actOnMaterialLoans, advancePipeline, assessLoans, beginLoanMonth, chargeOffLoans, closeLoanQuarter, holdPropertyTaken, createClosings, drawOnCommitments, loanParams, originateLoans, payDiligence, payPartnerFees, provideForLoans, runOffLoans, sellFromPortfolio, settleLoanFees, type BankLoanParams } from '../bank/loan-book';
import { accrueHeldForSale, makeForSale, markHeldForSale, sellHeldForSale } from '../bank/sales';
import { saleMarketOf } from './sales';
import { approvalsAllowed, buyParticipations, createPartnerLending, leadBanks, observePrograms, offerParticipations, offerPartners, partnerLending, programCosts, stepApprovals, stepPartnerActions, type LeadBanks, type PurchaseResults } from './programs';
import { loanSalesView, type LoanSalesView } from './sales-views';
import { participationsView, programsView, type ParticipationsView, type ProgramsView } from './programs-views';
import { grossLoans, netAssets, totalAssets, totalDeposits } from '../bank/measures';
import { accrueDepositInsurance, addCosts, payOperatingExpenses } from '../bank/opex';
import { loanPlatformCosts } from './products';
import { createBookConditions, createDrivers, macroSource, nationalConditions, nationalDrivers, stepCredit } from '../credit/conditions';
import type { IndustryCreditEnv } from '../industry/credit';
import { LATE, LATE_SLOTS } from '../kernels/loan-grid';
import { createLossRates, type LossRates } from '../credit/losses';
import { allowanceBasis, bankConcentration, createConditionsWork, playerConditions } from './credit';
import { creditQualityView, vintagesView, type CreditQualityView, type VintagesView } from './credit-views';
import { lendingView, type LendingView } from './lending-views';
import { materialLoansView, type MaterialLoansView } from './material-views';
import { countyProcesses, playerPace, workoutsView, type WorkoutsView } from './workouts';
import { accrueSecuritiesInterest, beginSecuritiesMonth, buySecurities, markSecurities, securitiesCost, sellSecurities } from '../bank/securities-book';
import { accrueIncomeTax, payIncomeTax, taxRate } from '../bank/tax';
import type { MonthIndex } from '../core/ids';
import type { Invariant } from '../core/invariants';
import { exp } from '../core/dmath';
import { roundHalfAway } from '../core/money';
import { createCalendar, MONTHS_PER_QUARTER, MONTHS_PER_YEAR, type Calendar } from '../core/time';
import { createTickRunner, type PhaseId, type PhaseStep, type PhaseTiming, type TickMode } from '../core/tick';
import { decodeSave, encodeSave, MIGRATIONS, stateHash } from '../save/save';
import { autoAdvance, type AdvanceRequest, type MonthOutcome, type StopCondition } from './advance';
import { applyPatch, type DecisionPatch, type PlayerDecisions, type ValidationResult } from './decisions';
import { stepNational } from '../macro/national';
import { updateOutlook } from '../macro/outlook';
import { followPath, type MacroPath } from '../macro/path';
import { fanPath, scenarioPath, type Scenario } from '../macro/scenarios';
import { parseSeed, type Rng } from '../core/rng';
import { marketRatesOf } from '../macro/rates';
import { buildIndustryModel, industryCreditParts, type IndustryModel } from '../industry/model';
import { createIndustryMonth } from '../industry/month';
import { industryFailures } from '../industry/state';
import { createDepositClearing, createLoanClearing, scoutCounty } from '../markets/clearing';
import { projectGuest } from '../markets/guest';
import { advanceOffices, lendingCapacityOf, officeCosts, officeLimits } from './network';
import { buildFranchiseModel, franchiseCapacity, franchiseDepositPlan, franchiseLoanPlan, franchisePostures, franchiseSegmentRates, reconcileFranchise } from './franchise';
import { buildMarketModel, type MarketModel } from '../markets/model';
import { marketFailures } from '../markets/state';
import { buildRegionalModel, type RegionalModel } from '../regional/model';
import { GROWTH_AT } from '../regional/state';
import { stepRegional } from '../regional/step';
import { newGameState, type Alert, type ChangeEntry, type ChangeReason, type EngineAssets, type GameState, type MonthSummary, type NewGameSetup } from './state';

/** The survey's own generator each month: its draws do not shift the economy's. */
const SURVEY = 1;
/** Entities of the credit stream: the factors the nation's lenders share, and the areas' own. */
const CREDIT_NATION = 0;
const CREDIT_AREAS = 1;
/** The same stream's draws for the loans kept one by one: the loans made, what the month does to each, and what comes of asking a borrower for more. */
const MATERIAL_LOANS = 2;
const MATERIAL_MONTH = 3;
const MATERIAL_ACTIONS = 4;
/** The sales of the properties held one by one. */
const PROPERTY_SALES = 5;
/** Partners' offers, parts of loans on offer, and what looking into a loan finds; then one generator for each program's month, and one for what the bank sees of it. */
const PARTNER_OFFERS = 6;
const PARTICIPATION_OFFERS = 7;
const PARTICIPATION_BUYS = 8;
const PARTNER_MONTH = 10_000;
const PARTNER_RECORD = 20_000_000;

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

export interface ForecastRequest {
  readonly months: number;
  /** The economy to run on. Left out: the consensus. */
  readonly scenario?: Scenario;
}

/** The bank's months ahead on one economy, with nothing random in the bank or the economy. */
export interface Forecast {
  readonly months: readonly MonthSummary[];
  /** The economy the forecast ran on; null in a game whose rates are frozen. */
  readonly economy: MacroPath | null;
  /** Set when the bank is closed before the last month asked for. */
  readonly failure: { readonly month: number; readonly reason: 'liquidity' | 'capital' } | null;
}

/** The spread of outcomes over many random economies: for each month, the 10th, 50th and 90th percentile of each figure. */
export interface Fan {
  readonly paths: number;
  readonly months: readonly number[];
  readonly figures: Readonly<Record<FanFigure, { readonly p10: readonly number[]; readonly p50: readonly number[]; readonly p90: readonly number[] }>>;
  /** Share of the paths on which the bank is closed within the months. */
  readonly shareClosed: number;
}

export const FAN_FIGURES = ['netIncome', 'cumulativeNetIncome', 'netInterestIncome', 'provision', 'totalAssets', 'loans', 'deposits', 'equity', 'leverageRatio'] as const;
export type FanFigure = (typeof FAN_FIGURES)[number];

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
  /** The regional economy's fixed parts; null when the engine was given no regional data. */
  readonly regional: RegionalModel | null;
  /** The other banks' fixed parts; null when the engine was given no starting data for them. */
  readonly industry: IndustryModel | null;
  /** The county markets' fixed layout; null when the engine was given no market data, or no banks to put in them. */
  readonly markets: MarketModel | null;
  newGame(setup: NewGameSetup): GameState;
  /** Changes the player's settings for the coming month. Nothing changes unless the whole patch is valid. */
  submitDecisions(state: GameState, patch: DecisionPatch): ValidationResult;
  advanceMonth(state: GameState): TurnResult;
  advance(state: GameState, request: AdvanceRequest): AdvanceRecap;
  /** The consensus forecast's months: `forecast` with the consensus, for callers that want only the bank's figures. */
  project(state: GameState, months: number): readonly MonthSummary[];
  /** Runs a copy of the game forward on a scenario's economy with today's settings; the game itself is untouched. */
  forecast(state: GameState, request: ForecastRequest): Forecast;
  /**
   * A copy of the game holding only what a forecast needs, to hand to another engine (a worker)
   * that forecasts from it: no counties, other banks or markets, and what the bank would face in
   * any county it has queued an office in and not yet entered.
   */
  forecastState(state: GameState): GameState;
  /** Runs a copy of the game forward on many random economies. */
  fan(state: GameState, months: number): Fan;
  /**
   * For test harnesses only, never the game: plays the real month loop, invariants and all, with
   * the economy made to follow `path` instead of being simulated (22_calibration_and_validation.md §3).
   */
  playAlong(state: GameState, path: MacroPath, months: number): TurnResult[];
  /** A save file of the game as it stands; `savedAt` is the host's timestamp for the save list. */
  save(state: GameState, savedAt?: string | null): Uint8Array;
  /** Opens a save file; throws `SaveError` if it cannot be opened. */
  load(bytes: Uint8Array): GameState;
  /** Fingerprint of the whole state: equal for two games exactly when they are identical. */
  hash(state: GameState): string;
  /** Lending > Credit quality: what the bank's loans are losing, what the credit model expects of them, and why. */
  creditQuality(state: GameState): CreditQualityView;
  /** Lending > Portfolio and vintages: each product's loans by credit tier and by the quarter they were made, with each vintage's losses through its life. */
  vintages(state: GameState): VintagesView;
  /** The origination funnel for Lending > Pricing and standards, Tier allocation and Pipeline. */
  lending(state: GameState): LendingView;
  /** Lending > Material loans: the loans kept one by one. */
  materialLoans(state: GameState): MaterialLoansView;
  /** Lending > Workouts and OREO: loans in foreclosure and on modified terms, the property the bank holds, and how each is worked out. */
  workouts(state: GameState): WorkoutsView;
  /** What the policies of lending and credit would read if the coming month were decided now (26 §10). */
  policySignals(state: GameState): PolicySignals;
  /** Lending > Loan sales: mortgages made for sale, and sales out of the portfolio. */
  loanSales(state: GameState): LoanSalesView;
  /** Lending > Programs: approvals for guaranteed lending, and the partners who send loans. */
  programs(state: GameState): ProgramsView;
  /** Lending > Participations: parts of loans sold to other banks, and parts of theirs on offer and bought. */
  participations(state: GameState): ParticipationsView;
}

/** What a month's automated pricing turned on, for the reasons and estimated effects of the delegation digest. */
export interface DigestContext {
  /** Loans as a share of deposits and capital when the month's decisions were made; null before the bank has any funding. */
  readonly ratio: number | null;
  readonly before: Readonly<Automation>;
  readonly after: Readonly<Automation>;
  readonly depositBand: Band;
  readonly loanBand: Band;
  /** Deposit balances by product, cents. */
  readonly depositBalances: ArrayLike<number>;
  /** New lending is multiplied by e to minus this for each dispersion the bank prices dearer. */
  readonly loanPriceSensitivity: number;
  readonly takenOver: { readonly deposits: readonly boolean[]; readonly loans: readonly boolean[] };
  /** What the policies of lending and credit read this month, and the figures they were measured against: absent where they were not read. */
  readonly signals?: PolicySignals;
  readonly appetite?: Parameters<typeof standardsCalls>[0];
  readonly returnFloor?: number;
  readonly mortgageCap?: number;
  readonly mortgageBand?: Band;
}

/** What changed between two months' decisions. With `context`, automated pricing changes carry their reason and estimated effect. */
export function diffDecisions(catalog: Catalog, previous: PlayerDecisions | null, next: PlayerDecisions, context?: DigestContext): ChangeEntry[] {
  if (!previous) return [];
  const changes: ChangeEntry[] = [];
  const { month, modes } = next;
  const funding = (band: Band): ChangeReason => {
    const ratio = context?.ratio ?? null;
    const code = ratio === null ? 'fundingInBand' : ratio > band.high ? 'fundingShort' : ratio < band.low ? 'fundingAmple' : 'fundingInBand';
    return { code, ...(ratio === null ? {} : { ratio }), low: band.low, high: band.high };
  };
  /** True where the area was handed to a policy or a department head, or between them, this month. */
  const tookCharge = (area: DecisionArea): boolean => modes[area] !== 'manual' && previous.modes[area] !== modes[area];
  /** A change of the area's that is the policy's or the department head's only in the month it took charge; otherwise the player's own. */
  const handed = (area: DecisionArea, control: string, from: number | boolean | string, to: number | boolean | string, unit: ChangeEntry['unit']) => {
    if (from === to) return;
    const charge = tookCharge(area);
    changes.push({ month, area, mode: charge ? modes[area] : 'manual', kind: 'setting', control, from, to, unit, ...(charge ? { reason: { code: 'tookCharge' as const } } : {}) });
  };
  for (const area of Object.keys(modes).sort() as (keyof typeof modes)[]) {
    if (previous.modes[area] !== modes[area]) changes.push({ month, area, mode: modes[area], kind: 'mode', control: `mode.${area}`, from: previous.modes[area], to: modes[area], unit: 'text' });
  }
  const setting = (area: ChangeEntry['area'], control: string, from: number | boolean | string, to: number | boolean | string, unit: ChangeEntry['unit']) => {
    if (from !== to) changes.push({ month, area, mode: area === 'corporate' ? 'manual' : modes[area], kind: 'setting', control, from, to, unit });
  };
  catalog.deposits.forEach((p, i) => {
    const from = previous.depositRates[i] as number;
    const to = next.depositRates[i] as number;
    if (from === to) return;
    const control = `depositRate.${p.id}`;
    if (!context || modes.depositPricing === 'manual' || context.takenOver.deposits[i]) {
      changes.push({ month, area: 'depositPricing', mode: 'manual', kind: 'setting', control, from, to, unit: 'rate' });
      return;
    }
    // The rate moved with the market, or with the bank's own need for funding, whichever moved it more.
    const premium = context.after.depositPremium - context.before.depositPremium;
    const reason: ChangeReason = Math.abs(premium) > Math.abs(to - from - premium) ? funding(context.depositBand) : { code: 'followedMarket' };
    changes.push({ month, area: 'depositPricing', mode: modes.depositPricing, kind: 'setting', control, from, to, unit: 'rate', reason, effect: { kind: 'annualInterestCost', amount: roundHalfAway((to - from) * (context.depositBalances[i] as number)) } });
  });
  catalog.loans.forEach((p, i) => {
    const from = previous.loanPricingLevel[i] as number;
    const to = next.loanPricingLevel[i] as number;
    const control = `loanPricingLevel.${p.id}`;
    // A level the bank's funding moved is the policy's or the department head's doing; any other change is the player's own.
    const floored = context !== undefined && (context.after.floorMoves[i] ?? 0) !== (context.before.floorMoves[i] ?? 0);
    const automated = context && modes.loanPricing !== 'manual' && !context.takenOver.loans[i] && (context.after.loanPosture !== context.before.loanPosture || floored);
    if (from !== to && context && automated) {
      const levels = catalog.config.tiers.pricingLevels;
      const dearer = (levels[to - 1]?.dispersions ?? 0) - (levels[from - 1]?.dispersions ?? 0);
      // The floor on return moved it, or the bank's funding did.
      const reason: ChangeReason = floored ? { code: to > from ? 'returnBelowFloor' : 'returnAboveFloor', ...(typeof context.signals?.returns[i] === 'number' ? { value: context.signals.returns[i] as number } : {}), limit: context.returnFloor ?? 0 } : funding(context.loanBand);
      changes.push({ month, area: 'loanPricing', mode: modes.loanPricing, kind: 'setting', control, from, to, unit: 'level', reason, effect: { kind: 'newLendingShare', amount: exp(-context.loanPriceSensitivity * dearer) - 1 } });
    } else if (from !== to) {
      changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'setting', control, from, to, unit: 'level' });
    }
    // Credit standards: tightened or eased by the policy or the department head where what the kind of loan carries moved; any other change is the player's own.
    const family = catalog.loanFamily[i] as number;
    const lending = modes.loanPricing !== 'manual' && context !== undefined && !context.takenOver.loans[i];
    const charge = lending && tookCharge('loanPricing');
    const standards = [previous.loanStandardsLevel[i] as number, next.loanStandardsLevel[i] as number] as const;
    if (standards[0] !== standards[1]) {
      const carried = context ? [context.before.standardsHeld[family] ?? 0, context.after.standardsHeld[family] ?? 0] : [0, 0];
      if (lending && context && (carried[0] !== carried[1] || charge)) {
        const table = catalog.config.tiers.standards;
        const mix = catalog.config.tiers[p.credit.tiers].applicantMix;
        const approves = (level: number) => mix.reduce((sum, share, t) => sum + share * (table[level - 1]?.approval[t] ?? 0), 0);
        const signals = context.signals;
        const reference = catalog.config.policies.lending.delinquencyReference[p.family];
        const calls = signals && context.appetite ? standardsCalls(context.appetite, { tightening: signals.tightening[family] ?? 0, delinquency: signals.delinquency[family] ?? 0, reference }) : null;
        const reason: ChangeReason = carried[0] === carried[1] || !calls || !signals ? { code: 'tookCharge' } : standards[1] < standards[0] ? { code: 'creditEased', value: signals.delinquency[family] ?? 0, limit: reference } : calls.own >= calls.lenders ? { code: 'loansFallingBehind', value: signals.delinquency[family] ?? 0, limit: reference } : { code: 'lendersTightening', value: signals.tightening[family] ?? 0 };
        const before = approves(standards[0]);
        changes.push({ month, area: 'loanPricing', mode: modes.loanPricing, kind: 'setting', control: `loanStandardsLevel.${p.id}`, from: standards[0], to: standards[1], unit: 'level', reason, ...(before > 0 ? { effect: { kind: 'newLendingShare' as const, amount: approves(standards[1]) / before - 1 } } : {}) });
      } else changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'setting', control: `loanStandardsLevel.${p.id}`, from: standards[0], to: standards[1], unit: 'level' });
    }
    // The term sheet is the player's own, except where a department head has taken the area and lends on the standard terms.
    catalog.terms.forEach((term, k) => {
      const at = i * catalog.terms.length + k;
      const options = catalog.config.funnel.terms[k]?.options ?? [];
      const was = previous.loanTerms[at] as number;
      const now = next.loanTerms[at] as number;
      if (was !== now) changes.push({ month, area: 'loanPricing', mode: charge ? modes.loanPricing : 'manual', kind: 'setting', control: `loanTerm.${p.id}.${term.id}`, from: options[was]?.label ?? '', to: options[now]?.label ?? '', unit: 'text', ...(charge ? { reason: { code: 'tookCharge' as const } } : {}) });
    });
    // Tier limits: a department head gives the weaker tiers up while the pipeline is full; any other change is the player's own.
    const squeezed = context ? [context.before.tierSqueeze[family] ?? 0, context.after.tierSqueeze[family] ?? 0] : [0, 0];
    for (let t = 0; t < catalog.tiers; t++) {
      const was = previous.loanTierLimits[i * catalog.tiers + t] as number;
      const now = next.loanTierLimits[i * catalog.tiers + t] as number;
      if (was === now) continue;
      const control = `loanTierLimit.${p.id}.${catalog.config.tiers.labels[t]}`;
      const moved = lending && squeezed[0] !== squeezed[1];
      if (moved || charge) changes.push({ month, area: 'loanPricing', mode: modes.loanPricing, kind: 'setting', control, from: was, to: now, unit: 'share', reason: moved ? { code: now < was ? 'pipelineFull' : 'pipelineCleared', value: context?.signals?.waitingMonths[family] ?? 0, limit: catalog.config.policies.lending.capacity.waitingMonths } : { code: 'tookCharge' } });
      else changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'setting', control, from: was, to: now, unit: 'share' });
    }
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
  // The review program and the bank's own limit are the player's except when a department head has the loans kept one by one.
  handed('materialLoans', 'material.program', catalog.config.material.review.programs[previous.material.program]?.label ?? '', catalog.config.material.review.programs[next.material.program]?.label ?? '', 'text');
  handed('materialLoans', 'material.houseLimitShare', previous.material.houseLimitShare, next.material.houseLimitShare, 'share');
  handed('materialLoans', 'material.participate', previous.material.participate, next.material.participate, 'flag');
  // Workouts follow the stance: a change of stance is the player's own, taking charge the policy's or the department head's.
  const { programs, dispositions } = catalog.config.workouts;
  catalog.loans.forEach((p, i) => {
    handed('creditAdministration', `workouts.program.${p.id}`, programs[previous.workouts.program[i] as number]?.label ?? '', programs[next.workouts.program[i] as number]?.label ?? '', 'text');
    handed('creditAdministration', `workouts.disposition.${p.id}`, dispositions[previous.workouts.disposition[i] as number]?.label ?? '', dispositions[next.workouts.disposition[i] as number]?.label ?? '', 'text');
  });
  // Mortgages made to be sold: the rule's doing where what it turns on changed.
  const trigger = context ? [context.before.mortgageTrigger, context.after.mortgageTrigger] : [0, 0];
  catalog.loans.forEach((p, i) => {
    if (!catalog.loanSale[i]) return;
    const was = previous.loanSales.mortgageShare[i] as number;
    const now = next.loanSales.mortgageShare[i] as number;
    if (was === now) return;
    const control = `loanSales.mortgageShare.${p.id}`;
    if (context && modes.mortgageSales !== 'manual' && trigger[0] !== trigger[1]) {
      const held = context.signals?.mortgagesHeld ?? 0;
      const reason: ChangeReason = trigger[1] === MORTGAGE_TRIGGER.fundingShort ? funding(context.mortgageBand ?? context.loanBand) : { code: trigger[1] === MORTGAGE_TRIGGER.overCap ? 'mortgagesOverCap' : 'mortgagesUnderCap', value: held, limit: context.mortgageCap ?? 1 };
      changes.push({ month, area: 'mortgageSales', mode: modes.mortgageSales, kind: 'setting', control, from: was, to: now, unit: 'share', reason });
    } else handed('mortgageSales', control, was, now, 'share');
  });
  const levels = catalog.config.programs.partners.development;
  setting('loanPricing', 'partners.development', levels[previous.partners.development]?.label ?? '', levels[next.partners.development]?.label ?? '', 'text');
  // The allowance: what its rule adds moves with the bank's late loans; any other change is the player's own, or the rule's in the month it took charge.
  const overlaid = context !== undefined && modes.allowance !== 'manual' && context.before.allowanceOverlay !== context.after.allowanceOverlay;
  if (overlaid && previous.allowance.overlay !== next.allowance.overlay) {
    const reference = catalog.config.policies.allowance.delinquencyReference;
    changes.push({ month, area: 'allowance', mode: modes.allowance, kind: 'setting', control: 'allowance.overlay', from: previous.allowance.overlay, to: next.allowance.overlay, unit: 'share', reason: { code: next.allowance.overlay > previous.allowance.overlay ? 'loansFallingBehind' : 'creditEased', value: context.signals?.delinquencyAll ?? 0, limit: reference } });
  } else handed('allowance', 'allowance.overlay', previous.allowance.overlay, next.allowance.overlay, 'share');
  handed('allowance', 'allowance.adverseWeight', previous.allowance.adverseWeight, next.allowance.adverseWeight, 'share');
  handed('allowance', 'allowance.severelyAdverseWeight', previous.allowance.severelyAdverseWeight, next.allowance.severelyAdverseWeight, 'share');
  return changes;
}

export function createEngine(config: BankConfig, options: EngineOptions): Engine {
  const catalog = buildCatalog(config);
  const calendar = createCalendar(config.game.startDate);
  const { chart } = catalog;
  const regional = options.assets?.regional ? buildRegionalModel(config.regional, options.assets.regional, catalog.macro) : null;
  const industry = options.assets?.industry ? buildIndustryModel(config.industry, config.tiers, config.cohorts.aiSeasoningBucketMonths, options.assets.industry, industryCreditParts(config), config.cohorts.aiTiersMerged) : null;
  const markets = industry && options.assets?.markets ? buildMarketModel(config.markets, config.marketDynamics, industry, options.assets.markets) : null;
  const industryMonth = industry ? createIndustryMonth(industry) : null;
  const depositClearing = industry && markets ? createDepositClearing(config.marketDynamics, markets, industry) : null;
  const loanClearing = industry && markets ? createLoanClearing(config.marketDynamics, markets, industry) : null;
  const fundingNeed = { deposits: config.marketDynamics.deposits.fundingNeed, loans: config.marketDynamics.loans.fundingNeed };
  const franchise = markets ? buildFranchiseModel(catalog, markets) : null;
  /** How lenders foreclose in each county's state. */
  const processes = countyProcesses(catalog, markets);
  /** The banks that sell parts of their loans, by the home state of the bank they are offered to. */
  const sellers = new Map<string, LeadBanks>();
  const sellersFor = (homeState: string): LeadBanks => {
    let found = sellers.get(homeState);
    if (!found) sellers.set(homeState, (found = leadBanks(catalog, industry, markets, homeState)));
    return found;
  };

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
      id: 'regional.every-county-has-its-figures',
      check: (state) => {
        const counties = state.regional;
        if (!counties || !regional) return [];
        const [low, high] = regional.config.unemploymentRange;
        const failures: string[] = [];
        for (let c = 0; c < regional.count && failures.length < 5; c++) {
          const rate = counties.unemployment[c] as number;
          if (!(rate >= low && rate <= high)) failures.push(`county ${c}: unemployment is ${rate}`);
          for (const [name, values] of [['population', counties.population], ['personal income', counties.personalIncome], ['house prices', counties.housePriceIndex], ['commercial property prices', counties.crePriceIndex], ['deposits', counties.depositIndex]] as const) {
            const value = values[c] as number;
            if (!Number.isFinite(value) || value < 0) failures.push(`county ${c}: ${name} is ${value}`);
          }
        }
        return failures;
      },
    },
    {
      id: 'industry.every-bank-ties',
      check: (state) => (state.industry && industry ? industryFailures(industry, state.industry) : []),
    },
    {
      id: 'markets.holders-add-up-and-tie-to-the-banks',
      check: (state) => (state.markets && state.industry && markets && industry ? marketFailures(markets, industry, state.markets, state.industry, undefined, state.franchise) : []),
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
    let params: BankLoanParams | null = null;
    let funding: FundingResult | null = null;
    let cycle = NO_CYCLE;
    // The credit model's month: what the bank's loans meet, and what each cohort is expected to lose.
    const conditionsWork = createConditionsWork(catalog);
    let lossRates: LossRates | null = null;
    /** Bank × deposit line: how the month's clearing moved each line; null in a month without clearing. */
    let depositFactors: Float64Array | null = null;
    /** Bank × book: what the month's clearing has each bank lend; null in a month without clearing. */
    let loanOriginations: Float64Array | null = null;
    const segmentRates = new Float64Array(franchise ? franchise.segments.length : 0);
    /** When set, the economy follows this path instead of being simulated. */
    let driven: MacroPath | null = null;
    /** The month's approvals as they close, after the pipeline. */
    const closing = createClosings(catalog);
    /** What the bank's partners send this month. */
    const partnerWork = createPartnerLending(catalog);
  let speeds = new Float64Array(0);
  // The other banks' credit: the nation's conditions as their model reads them, the area each bank's head office is in, and its draws.
  const bankConditions = industry ? createBookConditions(industry.credit) : null;
  const bankDrivers = industry ? createDrivers(industry.credit) : null;
  const bankArea = industry && regional ? Int32Array.from(industry.banks, (bank) => regional.areaOf[bank.hqCounty] ?? -1) : null;
  const bankAreaFactor = industry ? new Float64Array(industry.count) : null;
  function industryCreditEnv(state: GameState, ctx: { readonly mode: string; rngFor(stream: 'agents', entity: number): Rng }): IndustryCreditEnv {
    if (!industry || !state.macro || !bankConditions || !bankDrivers || !bankAreaFactor) return {};
    const source = macroSource(industry.credit, catalog.macro, state.macro);
    const conditions = nationalConditions(industry.credit, nationalDrivers(industry.credit, source, bankDrivers), state.credit.factor, bankConditions);
    const area = state.credit.area;
    if (area && bankArea) for (let b = 0; b < industry.count; b++) bankAreaFactor[b] = (bankArea[b] as number) >= 0 ? (area[bankArea[b] as number] as number) : 0;
    // A run made to follow a given economy draws nothing, as the credit model's own factors do not.
    const drawn = ctx.mode === 'stochastic' && !driven;
    return { conditions, source, historyMonths: state.macro.historyRows - 1, ...(area && bankArea ? { areaFactor: bankAreaFactor } : {}), ...(drawn ? { rng: (bank: number) => ctx.rngFor('agents', bank) } : {}) };
  }
  const marketIds = markets ? markets.loanMarkets.map((market) => market.id) : [];
  let loanDemandWork: LoanDemand | null = null;
    const lendingOf = (decisions: PlayerDecisions) => ({ pricingLevel: decisions.loanPricingLevel, standardsLevel: decisions.loanStandardsLevel, offered: decisions.loanOffered, terms: decisions.loanTerms, tierLimits: decisions.loanTierLimits });
    const decisionsOf = (state: GameState): PlayerDecisions => {
      if (!state.decisions) throw new Error('decisions are locked before any other phase');
      return state.decisions;
    };
    const quarterStart = (month: MonthIndex) => (calendar.monthOfYear(month) - 1) % MONTHS_PER_QUARTER === 0;
    const action = (state: GameState, area: 'securities' | 'funding', control: string, amount: number, automated: boolean, reason?: ChangeReason['code']) => {
      const mode = automated ? decisionsOf(state).modes[area] : 'manual';
      state.changes.push({ month: state.meta.monthIndex, area, mode, kind: 'action', control, to: amount, unit: 'cents', ...(reason && mode !== 'manual' ? { reason: { code: reason } } : {}) });
    };

    const steps: Partial<Record<PhaseId, PhaseStep<GameState, BankConfig>[]>> = {
      lockDecisions: [
        (state, ctx) => {
          // The other banks decide on what they knew at the end of last month, as the player does.
          // Where deposits are cleared among banks, a bank's rates also answer to its need for funding.
          if (state.industry && industryMonth) {
            const read = (name: string) => (state.macro ? ((state.macro.values[catalog.macro.layout.index[name] ?? -1] as number | undefined) ?? 0) : 0);
            const tightening = state.macro ? { consumer: read('tighteningConsumer'), business: read('tighteningBusiness'), commercialRealEstate: read('tighteningCommercialRealEstate') } : null;
            industryMonth.decide(state.industry, state.rates, state.markets && markets ? fundingNeed : undefined, tightening);
          }
          depositFactors = null;
          loanOriginations = null;
          // Automated pricing moves with the bank's funding as last month left it.
          // A loan product the bank has been adding is offered from the month its lead time ends.
          const opened: number[] = [];
          state.settings.loanOpens.forEach((opens, i) => {
            if (opens < 0 || opens > ctx.month) return;
            state.settings.loanOffered[i] = true;
            state.settings.loanOpens[i] = -1;
            opened.push(i);
          });
          const ratio = fundingRatio(catalog, state.bank);
          const before = state.automation;
          // What the policies of lending and credit read: the bank as last month left it.
          const signals = policySignals(catalog, calendar, regional, franchise, state, ctx.month);
          state.automation = stepAutomation(catalog, state.settings, before, ratio, signals);
          const next = assembleDecisions(catalog, state.settings, state.rates, ctx.month, state.franchise?.survey ?? null, state.automation, signals.material);
          state.changes = diffDecisions(catalog, state.decisions, next, {
            signals,
            appetite: appetiteOf(catalog, state.settings.modes.loanPricing, state.settings),
            returnFloor: returnFloorOf(catalog, state.settings.modes.loanPricing, state.settings),
            mortgageCap: mortgageRuleOf(catalog, state.settings.modes.mortgageSales, state.settings).holdCap,
            mortgageBand: bandOf(catalog, state.settings.modes.mortgageSales, state.settings),
            ratio,
            before,
            after: state.automation,
            depositBand: bandOf(catalog, state.settings.modes.depositPricing, state.settings),
            loanBand: bandOf(catalog, state.settings.modes.loanPricing, state.settings),
            depositBalances: state.bank.deposits.balance,
            loanPriceSensitivity: state.franchise ? config.marketDynamics.loans.priceSensitivity : config.standin.loans.priceSensitivity,
            takenOver: state.settings.takenOver,
          });
          // Loan products added and dropped are the player's own doing in every mode: begun this month, opened this month, or stopped.
          const lead = config.player.loanProductLaunch.leadMonths;
          catalog.loans.forEach((p, i) => {
            const note = (what: string, to: number | boolean, unit: 'months' | 'flag') => state.changes.push({ month: ctx.month, area: 'loanPricing', mode: 'manual', kind: 'action', control: `product.${what}.${p.id}`, to, unit });
            if (opened.includes(i)) note('opened', true, 'flag');
            else if (state.settings.loanOpens[i] === ctx.month + lead) note('started', lead, 'months');
            else if (state.decisions?.loanOffered[i] === true && next.loanOffered[i] !== true) note('stopped', false, 'flag');
          });
          state.alerts = [];
          state.decisions = next;
          // Settings follow what was decided, so an area switched back to Manual starts from here.
          state.settings.depositRates = [...next.depositRates];
          state.settings.orders = [];
          state.settings.loanActions = [];
          state.settings.propertyActions = [];
          state.settings.poolSales = [];
          state.settings.applications = [];
          state.settings.partnerActions = [];
          state.settings.participationOrders = [];
          // Approvals whose day has come are decided on the bank's capital as last measured, and this month's applications begin (07 §13).
          const decided = stepApprovals(catalog, state.programs, next.applications, ctx.month, approvalsAllowed(catalog, state), state.changes);
          if (decided.granted.length > 0) state.alerts.push({ kind: 'approvalGranted', severity: 'amber', month: ctx.month, ratio: decided.granted.length });
          if (decided.refused.length > 0) state.alerts.push({ kind: 'approvalRefused', severity: 'amber', month: ctx.month, ratio: decided.refused.length });
          // What was asked of partners: offers accepted, programs changed and ended (07 §14).
          stepPartnerActions(catalog, state.programs, next.partnerActions, ctx.month, state.changes);
          state.programs.participations.month = { diligence: 0, declined: 0 };
          // Offices: those whose day has come open, and those decided for this month are started.
          if (markets) advanceOffices(catalog, markets, state, next.offices, ctx.month, state.changes);
          state.settings.offices = [];
          state.bank.cblrElected = next.cblrElected;
          funding = null;
        },
      ],
      macro: [
        (state, ctx) => {
          // A frozen economy has nothing to advance: its rates stay as the game was given them.
          if (!state.macro) return;
          if (driven) {
            followPath(catalog.macro, state.macro, driven, ctx.month);
          } else {
            const monthOfYear = calendar.monthOfYear(ctx.month);
            stepNational(catalog.macro, state.macro, { month: ctx.month, monthOfYear, rng: ctx.mode === 'stochastic' ? ctx.rng('macro') : null });
            // The survey is taken on the month just played. A projection runs on a survey already taken.
            if (ctx.mode === 'stochastic') updateOutlook(catalog.macro, state.macro, { month: ctx.month, monthOfYear, year: calendar.year(ctx.month), rng: ctx.rngFor('macro', SURVEY) });
          }
          state.rates = marketRatesOf(catalog.macro, state.macro);
          // The counties follow the nation's month. A projection carries no counties (see `along`).
          if (state.regional && regional) stepRegional(regional, catalog.macro, state.regional, state.macro, ctx.mode === 'stochastic' ? ctx.rng('regional') : null);
          // What lenders share beyond the economy's drivers of default; in a projection it only fades.
          stepCredit(catalog.credit, state.credit, ctx.mode === 'stochastic' && !driven ? { nation: ctx.rngFor('credit', CREDIT_NATION), areas: ctx.rngFor('credit', CREDIT_AREAS) } : null, ctx.mode !== 'stochastic');
        },
      ],
      marketSizing: [
        (state, ctx) => {
          const decisions = decisionsOf(state);
          cycle = cycleEffects(catalog, state.macro);
          const market = { countyDeposits: state.setup.countyDeposits, monthsOpen: ctx.month, loanDemandMultiple: cycle.demandMultiple };
          for (let i = 0; i < decisions.depositRates.length; i++) state.bank.deposits.rate[i] = decisions.depositRates[i] as number;
          params = loanParams(catalog, state.rates);
          // A bank in the county markets has its month's business from them, once they clear; one that is not is given a share of its home county's.
          if (state.franchise && franchise) return;
          planDeposits(catalog, state.bank.deposits, state.rates, market, depositPlan, decisions.depositOffered);
          planLoans(catalog, state.rates, market, lendingOf(decisions), loanPlan, undefined, state.macro?.values ?? null);
        },
      ],
      clearing: [
        // Deposits: every county's money in motion is split among its holders, all at once, on the rates of the month before.
        (state) => {
          if (!state.industry || !state.markets || !markets || !depositClearing) return;
          const counties = state.regional && regional && regional.count === markets.counties ? state.regional.growth.subarray(GROWTH_AT.deposits * regional.count, (GROWTH_AT.deposits + 1) * regional.count) : null;
          const visitor = state.franchise && franchise ? { guest: state.franchise, rates: franchiseSegmentRates(catalog, franchise, state.franchise, state.bank.deposits, state.rates, decisionsOf(state).depositOffered, segmentRates) } : undefined;
          depositFactors = depositClearing.clear(state.markets, state.industry, counties, visitor);
        },
        // Loans: what each county's lenders were repaid this month, with the county's growth, is lent again and split among them.
        (state, ctx) => {
          if (!state.industry || !state.markets || !markets || !industryMonth || !loanClearing) return;
          const { repaid, chargedOff } = industryMonth.runOff(state.industry, { rates: state.rates, cycle, credit: industryCreditEnv(state, ctx) });
          const counties = state.regional && regional && regional.count === markets.counties ? state.regional.growth.subarray(GROWTH_AT.income * regional.count, (GROWTH_AT.income + 1) * regional.count) : null;
          const decisions = decisionsOf(state);
          const postures = franchise ? franchisePostures(catalog, franchise, lendingOf(decisions)) : [];
          const visitor = state.franchise && franchise ? { guest: state.franchise, postures, capacity: franchiseCapacity(catalog, franchise, state.franchise, postures) } : undefined;
          // Each loan market's demand answers to the economy as it bears on that kind of loan, and to the time of year.
          const swing = config.industry.behavior.growth.cycleSwing;
          const demand = state.macro ? loanDemand(config.marketDynamics, marketIds, demandInputs(catalog, state.macro), swing, calendar.monthOfYear(ctx.month), (loanDemandWork ??= createLoanDemand(marketIds.length))) : swing * (cycle.demandMultiple - 1);
          loanOriginations = loanClearing.clear(state.markets, state.industry, repaid, chargedOff, counties, demand, visitor);
        },
        // The player's bank: its month's deposits and loan applications are what the markets cleared for it.
        (state) => {
          if (!state.franchise || !franchise) return;
          const decisions = decisionsOf(state);
          const lending = lendingOf(decisions);
          // With no other banks to clear against (a projection), each county is taken as it last cleared.
          if (!state.markets) {
            projectGuest(config.marketDynamics, franchise.segments, franchise.loanMarkets, state.franchise, franchiseSegmentRates(catalog, franchise, state.franchise, state.bank.deposits, state.rates, decisions.depositOffered, segmentRates), franchisePostures(catalog, franchise, lending), franchiseCapacity(catalog, franchise, state.franchise, franchisePostures(catalog, franchise, lending)));
          }
          franchiseDepositPlan(catalog, franchise, state.franchise, state.bank.deposits, state.rates, depositPlan, decisions.depositOffered);
          franchiseLoanPlan(catalog, franchise, state.franchise, state.rates, lending, loanPlan, state.macro?.values ?? null);
        },
      ],
      originations: [
        // The other banks' month: their deposits and their lending as the markets cleared them, and the rest of each bank's own doing.
        (state, ctx) => {
          if (!state.industry || !industry || !industryMonth) return;
          industryMonth.resolve(state.industry, {
            rates: state.rates,
            cycle,
            credit: industryCreditEnv(state, ctx),
            daysInMonth: calendar.daysInMonth(ctx.month),
            quarterEnd: calendar.isQuarterEnd(ctx.month),
            ...(depositFactors ? { depositLineFactor: depositFactors } : {}),
            ...(loanOriginations ? { loanOriginations, loanRateDispersion: config.marketDynamics.loans.rateDispersion } : {}),
          });
        },
        (state, ctx) => {
          const { bank } = state;
          beginBankMonth(catalog, bank);
          // A balloon refinanced with the bank takes the rate the bank quotes this month.
          beginLoanMonth(catalog, bank.loans, bank.ledger, ctx.month, quarterStart(ctx.month), params as BankLoanParams, loanPlan);
          beginDepositMonth(catalog, bank.deposits, bank.ledger, ctx.month, depositPlan.renewalShare);
          beginSecuritiesMonth(catalog, bank.securities, bank.ledger, ctx.month);
          applyDepositFlows(catalog, bank.deposits, bank.ledger, ctx.month, depositPlan.inflow, depositPlan.outflow);
          // The mortgages made for sale last month are sold, at this month's price (07 §11).
          const market = saleMarketOf(catalog, state.macro);
          sellHeldForSale(catalog, bank.loans.sales, bank.ledger, ctx.month, state.rates, market);
          // The bank makes the loans it has the money for: beyond what its cash, its lines and its saleable securities cover, borrowers are turned away, every product alike.
          // The loans kept one by one: the reviews due, and what the player decided about this loan or that.
          const drawn = ctx.mode === 'stochastic' && !driven;
          const chosen = decisionsOf(state);
          chosen.loanActions.forEach((entry, at) => {
            const loan = bank.loans.material.loans.find((held) => held.id === entry.loan);
            // The last of them are the rule's: the grade on the loan's file called for them.
            const ruled = at >= chosen.loanActions.length - (chosen.ruledLoanActions ?? 0);
            if (loan) state.changes.push({ month: ctx.month, area: 'materialLoans', mode: ruled ? chosen.modes.materialLoans : 'manual', kind: 'action', control: `loan.${entry.action}`, to: loan.borrower, unit: 'text', ...(ruled ? { reason: { code: 'loanGrade' as const, value: loan.rating } } : {}) });
          });
          const downgraded = actOnMaterialLoans(catalog, bank.loans, bank.ledger, ctx.month, chosen.material, chosen.loanActions, drawn ? ctx.rngFor('credit', MATERIAL_ACTIONS) : null, market);
          // A review that puts a large loan among the criticized, and a borrower who takes a loan elsewhere when asked for more collateral, are news of their own.
          if (downgraded > 0) state.alerts.push({ kind: 'largeLoanDowngraded', severity: 'amber', month: ctx.month, amount: downgraded });
          if (bank.loans.material.month.left > 0) state.alerts.push({ kind: 'largeLoanLeft', severity: 'amber', month: ctx.month, amount: bank.loans.material.month.left });
          // A run that draws nothing (a forecast, or an economy made to follow a path) has no loan fall behind on its own: from here every loan is a loan of its cohort like any other.
          if (!drawn) bank.loans.material.loans = [];
          // Something is kept back for the month's own bills, which come due after its loans are made.
          const bills = roundHalfAway((state.summaries.at(-1)?.noninterestExpense ?? 0) * config.liquidity.lendingReserveExpenseMonths);
          const room = Math.max(0, lendingCapacity(catalog, bank, state.rates, roundHalfAway(totalDeposits(catalog, bank.ledger.balances) * decisionsOf(state).minimumCashShareOfDeposits)) - bills);
          // The month's approvals join the pipeline, and what is due closes, as far as the bank's offices can close it.
          advancePipeline(catalog, bank.loans, loanPlan, lendingCapacityOf(catalog, state.franchise), params as BankLoanParams, closing);
          let waited = 0;
          for (let p = 0; p < bank.loans.waitedOut.length; p++) waited += bank.loans.waitedOut[p] as number;
          if (waited > 0) state.alerts.push({ kind: 'lendersAtCapacity', severity: 'amber', month: ctx.month, amount: waited });
          // What the bank's partners send joins the month's closings (07 §14): their loans come at the partner's rate and risk, and take none of the bank's own lenders' time.
          const sent = partnerLending(catalog, state.programs, ctx.month, state.rates, cycle.demandMultiple, drawn ? (program) => ctx.rngFor('credit', PARTNER_MONTH + program) : null, partnerWork);
          for (let row = 0; row < closing.volume.length; row++) {
            const more = sent.volume[row] as number;
            if (!(more > 0)) continue;
            const total = (closing.volume[row] as number) + more;
            const w = more / total;
            closing.coupon[row] = (closing.coupon[row] as number) + ((sent.coupon[row] as number) - (closing.coupon[row] as number)) * w;
            closing.spread[row] = (closing.spread[row] as number) + ((sent.spread[row] as number) - (closing.spread[row] as number)) * w;
            closing.risk[row] = (closing.risk[row] as number) + ((sent.risk[row] as number) - (closing.risk[row] as number)) * w;
            closing.severity[row] = (closing.severity[row] as number) + (1 - (closing.severity[row] as number)) * w;
            closing.volume[row] = total;
          }
          let wanted = 0;
          for (let row = 0; row < closing.volume.length; row++) wanted += closing.volume[row] as number;
          let turnedAway = 0;
          let closes = wanted;
          if (wanted > room) {
            closes = 0;
            for (let row = 0; row < closing.volume.length; row++) {
              closing.volume[row] = Math.floor(((closing.volume[row] as number) * room) / wanted);
              closes += closing.volume[row] as number;
            }
            turnedAway = wanted - closes;
          }
          // Each partner is paid on what the bank took of its loans.
          const funded = wanted > room ? room / wanted : 1;
          const partnerFees = new Float64Array(catalog.loans.length);
          for (const program of state.programs.partners.programs) program.lastMonth = 0;
          for (const { program, byTier } of sent.sent) {
            let took = 0;
            for (const amount of byTier) took += Math.floor(amount * funded);
            program.lastMonth = took;
            program.lent += took;
            partnerFees[program.product] = (partnerFees[program.product] as number) + roundHalfAway(took * program.fee);
            bank.loans.sales.month.partnerLent[program.product] = (bank.loans.sales.month.partnerLent[program.product] as number) + took;
          }
          // Capital as last measured; before the first month end, what the bank's owners have in it.
          const capital = bank.capital?.totalCapital ?? Math.max(0, netAssets(catalog, bank.ledger.balances));
          // Parts of other banks' loans the bank decided to buy (07 §15): looked into first, and bought within its limit on one borrower and the cash it has.
          const purchases: PurchaseResults = { bought: 0, byProduct: bank.loans.sales.month.bought, diligence: 0, declined: 0, overLimit: 0, unfunded: 0 };
          let spare = room - closes;
          if (chosen.participationOrders.length > 0) {
            spare = buyParticipations(catalog, state.programs, bank.loans.material, chosen.participationOrders, closing, state.rates, capital, chosen.material, spare, ctx.month, drawn ? ctx.rngFor('credit', PARTICIPATION_BUYS) : null, state.changes, purchases);
            payDiligence(catalog, bank.ledger, ctx.month, purchases.diligence);
            state.programs.participations.month = { diligence: purchases.diligence, declined: purchases.declined };
            if (purchases.declined > 0) state.alerts.push({ kind: 'participationDeclined', severity: 'amber', month: ctx.month, amount: purchases.declined });
            turnedAway += purchases.unfunded;
          }
          if (turnedAway > 0) state.alerts.push({ kind: 'loansTurnedAway', severity: 'amber', month: ctx.month, amount: turnedAway });
          // Commercial loans are made one at a time: the month's closings of each kind become whole loans, the largest of them kept one by one.
          if (drawn) {
            const guest = state.franchise;
            const where = guest ? { counties: guest.counties, weights: guest.counties.map((_, k) => (guest.branches[k] as number) + (guest.loanOffices[k] as number)) } : { counties: state.setup.homeCounty === null ? [] : [state.setup.homeCounty], weights: [1] };
            formLoans(catalog, bank.loans.material, closing, capital, chosen.material, chosen.loanTerms, where, spare, ctx.month, ctx.rngFor('credit', MATERIAL_LOANS));
          }
          const overLimit = bank.loans.material.month.overLimit + purchases.overLimit;
          if (overLimit > 0) state.alerts.push({ kind: 'overLendingLimit', severity: 'amber', month: ctx.month, amount: overLimit });
          // The share of the month's mortgages that is made to be sold is held for sale, and the rest goes on the books (07 §11).
          makeForSale(catalog, bank.loans.sales, bank.ledger, ctx.month, closing, chosen.loanSales.mortgageShare);
          originateLoans(catalog, bank.loans, bank.ledger, ctx.month, closing.volume, closing.coupon, closing.spread, closing);
          payPartnerFees(catalog, bank.loans, bank.ledger, ctx.month, partnerFees);
        },
      ],
      runoff: [
        (state, ctx) => {
          const { grid } = state.bank.loans;
          if (speeds.length !== grid.balance.length) speeds = new Float64Array(grid.balance.length);
          // Each cohort prepays as its rate stands against the market's this month.
          prepaySpeeds(catalog, grid, state.rates, state.macro?.values ?? null, calendar.monthOfYear(ctx.month), speeds);
          runOffLoans(catalog, state.bank.loans, state.bank.ledger, ctx.month, params as BankLoanParams, speeds);
        },
      ],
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
          lossRates ??= createLossRates(state.bank.loans.grid);
          const conditions = playerConditions(catalog, regional, franchise, state, conditionsWork, ctx.mode === 'stochastic');
          // Borrowers draw on their lines, harder in a downturn, and construction loans take the month's part.
          drawOnCommitments(catalog, state.bank.loans, state.bank.ledger, ctx.month, conditions.stress);
          assessLoans(catalog, state.bank.loans, conditions, lossRates);
          // Loans the bank decided to sell out of its portfolio go at what the month's market pays for them (07 §11).
          const sales = decisionsOf(state).poolSales;
          if (sales.length > 0) {
            const book = state.bank.loans.sales.month;
            sellFromPortfolio(catalog, state.bank.loans, state.bank.ledger, ctx.month, sales, lossRates, state.rates, saleMarketOf(catalog, state.macro));
            catalog.loans.forEach((p, i) => {
              const note = (what: string, amount: number) => (amount > 0 ? state.changes.push({ month: ctx.month, area: 'loanPricing', mode: 'manual', kind: 'action', control: `sale.${what}.${p.id}`, to: amount, unit: 'cents' }) : 0);
              note('paying', book.poolSold[i] as number);
              note('defaulted', book.noteSold[i] as number);
            });
          }
          // Past the supervisors' guidance on commercial real estate, the bank's property loans answer more sharply to the economy (07 §7.4): the player is told while it lasts.
          const concentration = bankConcentration(catalog, state);
          if (concentration.multiple > 1) {
            const guidance = catalog.config.credit.concentration;
            const times = Math.max(concentration.commercialRealEstate / guidance.commercialRealEstate.ofCapital, concentration.construction / guidance.construction.ofCapital);
            state.alerts.push({ kind: 'propertyConcentration', severity: 'amber', month: ctx.month, ratio: times });
          }
          // Workouts (07 §8.3, §8.4): the property the bank holds is carried, written down and sold; then the month's foreclosures and modifications, with its charge-offs.
          const drawn = ctx.mode === 'stochastic' && !driven;
          const chosen = decisionsOf(state);
          const { workouts } = state.bank.loans;
          for (const entry of chosen.propertyActions) {
            const property = workouts.properties.find((held) => held.id === entry.property);
            if (property) state.changes.push({ month: ctx.month, area: 'creditAdministration', mode: 'manual', kind: 'action', control: `property.${entry.disposition === -1 ? 'asProduct' : (config.workouts.dispositions[entry.disposition]?.id ?? '')}`, to: property.name, unit: 'text' });
          }
          holdPropertyTaken(catalog, state.bank.loans, state.bank.ledger, ctx.month, conditions, chosen.workouts, chosen.propertyActions, drawn ? ctx.rngFor('credit', PROPERTY_SALES) : null);
          chargeOffLoans(catalog, state.bank.loans, state.bank.ledger, ctx.month, lossRates, drawn ? ctx.rngFor('credit', MATERIAL_MONTH) : null, { settings: chosen.workouts, pace: playerPace(catalog, processes, franchise, state) });
          // A property taken from a large borrower, or sold, is news of its own.
          if (workouts.news.taken > 0) state.alerts.push({ kind: 'propertyTaken', severity: 'amber', month: ctx.month, amount: workouts.news.taken });
          if (workouts.news.sold > 0) state.alerts.push({ kind: 'propertySold', severity: 'amber', month: ctx.month, amount: workouts.news.sold });
          // A large loan that went 90 days late, or was charged off, is news of its own.
          const single = state.bank.loans.material.month;
          if (single.seriouslyLate > 0) state.alerts.push({ kind: 'largeLoanBehind', severity: 'amber', month: ctx.month, amount: single.seriouslyLate });
          if (single.chargedOff > 0) state.alerts.push({ kind: 'largeLoanChargedOff', severity: 'amber', month: ctx.month, amount: single.chargedOff });
          // Loans 90 days late or not accruing, against all loans: the player is told while they are many.
          const { grid } = state.bank.loans;
          if (grid.late) {
            let owed = 0;
            let bad = 0;
            for (let cell = 0; cell < grid.cells; cell++) {
              const held = grid.balance[cell] as number;
              if (held === 0) continue;
              owed += held;
              bad += (grid.late[cell * LATE_SLOTS + LATE.days90] as number) + (grid.late[cell * LATE_SLOTS + LATE.liquidation] as number);
            }
            if (owed > 0 && bad / owed > config.player.allowance.nonperformingAlertShare) state.alerts.push({ kind: 'nonperformingLoans', severity: 'amber', month: ctx.month, ratio: bad / owed, amount: bad });
          }
          provideForLoans(catalog, state.bank.loans, state.bank.ledger, ctx.month, lossRates, allowanceBasis(catalog, state, conditions, driven, ctx.month, (calendar.monthOfYear(ctx.month) % MONTHS_PER_YEAR) + 1, conditionsWork));
        },
      ],
      accrual: [
        (state, ctx) => {
          const { bank } = state;
          accrueLoanInterest(catalog, bank.loans, bank.ledger, ctx.month);
          // Loans held for sale earn their interest and are carried at no more than they would bring; guarantors are paid, and the banks the bank services loans for pay it.
          accrueHeldForSale(catalog, bank.loans.sales, bank.ledger, ctx.month);
          markHeldForSale(catalog, bank.loans.sales, bank.ledger, ctx.month, state.rates, saleMarketOf(catalog, state.macro));
          settleLoanFees(catalog, bank.loans, bank.ledger, ctx.month);
          if (calendar.isQuarterEnd(ctx.month)) closeLoanQuarter(bank.loans);
          accrueDepositInterest(catalog, bank.deposits, bank.ledger, ctx.month);
          // Securities interest is accrued in the funding step, once its trades are done.
        },
      ],
      opex: [
        (state, ctx) => {
          payOperatingExpenses(catalog, state.bank, ctx.month, addCosts(addCosts(markets ? officeCosts(catalog, markets, state, ctx.month) : undefined, loanPlatformCosts(catalog, state)), addCosts(programCosts(catalog, state.programs, decisionsOf(state).partners.development, ctx.month), workoutCosts(catalog, state.bank.loans.workouts, decisionsOf(state).workouts))));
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
          if (funding.borrowedChange > 0) action(state, 'funding', 'funding.borrowed', funding.borrowedChange, true, 'cashBelowMinimum');
          if (funding.borrowedChange < 0) action(state, 'funding', 'funding.repaid', -funding.borrowedChange, true, 'cashToSpare');
          if (funding.soldProceeds > 0) action(state, 'funding', 'funding.securitiesSold', funding.soldProceeds, true, 'cashBelowMinimum');
          if (funding.invested > 0) action(state, 'securities', 'securities.invested', funding.invested, true, 'cashAboveTarget');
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
      events: [
        (state, ctx) => {
          // Offers come only in the game itself: a forecast, or an economy made to follow a path, draws nothing.
          if (ctx.mode !== 'stochastic' || driven || state.status !== 'active') return;
          if (calendar.isQuarterEnd(ctx.month)) {
            // A partner whose loans are seen to default well over the record it gave is news: the player decides whether to keep its program.
            const worse = observePrograms(catalog, state.programs, (program) => ctx.rngFor('credit', PARTNER_RECORD + program));
            if (worse > 0) state.alerts.push({ kind: 'partnerRecordWorse', severity: 'amber', month: ctx.month, ratio: worse });
            const offers = offerPartners(catalog, state.programs, decisionsOf(state).partners.development, ctx.month, ctx.rngFor('credit', PARTNER_OFFERS));
            if (offers > 0) state.alerts.push({ kind: 'partnerOffers', severity: 'amber', month: ctx.month, ratio: offers });
          }
          offerParticipations(catalog, state.programs, ctx.month, ctx.rngFor('credit', PARTICIPATION_OFFERS));
        },
      ],
      reports: [
        (state, ctx) => {
          // The bank's place in each county's markets, read back from its books now that the month is closed.
          if (state.franchise && franchise) reconcileFranchise(catalog, franchise, state.franchise, state.bank.deposits, state.bank.loans, state.markets);
          state.summaries.push(summarize(state, ctx.month));
          const keep = catalog.config.player.summaryMonths;
          if (state.summaries.length > keep) state.summaries.splice(0, state.summaries.length - keep);
          trimJournal(state.bank.ledger, ctx.month + 1 - catalog.config.player.journalMonths);
        },
      ],
    };
    const runner = createTickRunner<GameState, BankConfig>({ calendar, config, steps, invariants, checkInvariants, mode, ...(options.clock ? { clock: options.clock } : {}) });
    return {
      advanceMonth: (state: GameState) => runner.advanceMonth(state),
      /** Makes the economy follow `path` for the months that follow, or simulates it again when null. */
      drive(path: MacroPath | null) {
        driven = path;
      },
    };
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

  const startOf = (state: GameState) => ({ month: state.meta.monthIndex, monthOfYear: calendar.monthOfYear(state.meta.monthIndex) });
  const checkedMonths = (state: GameState, months: number): number => {
    if (!Number.isInteger(months) || months < 1) throw new RangeError(`months to project must be a positive whole number, got ${months}`);
    const longest = config.outlook.pathMonths;
    if (state.macro && months > longest) throw new RangeError(`a forecast runs at most ${longest} months ahead, got ${months}`);
    return months;
  };
  /** A county's yearly growth of deposits and of lending, as the regional economy last had it. */
  const countyGrowth = (state: GameState, county: number) => {
    const known = state.regional && regional && markets && regional.count === markets.counties;
    return {
      deposits: known && state.regional ? (state.regional.growth[GROWTH_AT.deposits * (regional?.count ?? 0) + county] as number) : config.marketDynamics.deposits.fallbackGrowth,
      loans: known && state.regional ? (state.regional.growth[GROWTH_AT.income * (regional?.count ?? 0) + county] as number) : config.marketDynamics.loans.fallbackGrowth,
    };
  };
  /** A copy of the game played forward on a given economy, with nothing random. */
  function forecastState(state: GameState): GameState {
    // A projection plays the bank against its counties as they last cleared, and carries no counties, other banks or markets: they are most of the state.
    // What the bank's counties add to its credit conditions, their areas' factors with it, is already in `credit.local`.
    const copy = structuredClone({ ...state, regional: null, industry: null, markets: null, credit: { ...state.credit, area: null } });
    // A county the bank is about to enter has not been cleared with it in: what it would face there is taken from the markets as they stand.
    if (copy.franchise && markets && industry && state.markets && state.industry) {
      for (const order of state.settings.offices) {
        if (copy.franchise.counties.includes(order.county)) continue;
        scoutCounty(config.marketDynamics, markets, industry, state.markets, state.industry, copy.franchise, order.county, countyGrowth(state, order.county));
      }
    }
    return copy;
  }
  function along(state: GameState, economy: MacroPath | null, months: number): Forecast {
    const copy = forecastState(state);
    const projected: MonthSummary[] = [];
    projector.drive(economy);
    try {
      for (let i = 0; i < months && copy.status === 'active'; i++) projected.push(turn(projector, copy).summary);
    } finally {
      projector.drive(null);
    }
    return { months: projected, economy, failure: copy.failure };
  }
  /**
   * How many months of an economy a projection of `months` reads: the allowance of its last
   * month looks a forecast's length further. The consensus is only as long as the survey.
   */
  const pathMonths = (state: GameState, months: number, scenario: Scenario): number => {
    const reach = months + config.credit.allowance.forecastQuarters * MONTHS_PER_QUARTER;
    return scenario === 'consensus' && state.macro ? Math.max(months, Math.min(reach, state.macro.outlook.pathMonths)) : reach;
  };
  /** A path's first `months`. */
  const firstMonths = (path: MacroPath, months: number): MacroPath => (months >= path.months ? path : { start: path.start, months, values: path.values.subarray(0, months * catalog.macro.layout.count), inRecession: path.inRecession.subarray(0, months) });
  function forecast(state: GameState, request: ForecastRequest): Forecast {
    const months = checkedMonths(state, request.months);
    const scenario = request.scenario ?? 'consensus';
    const economy = state.macro ? scenarioPath(catalog.macro, state.macro, startOf(state), pathMonths(state, months, scenario), scenario) : null;
    const projected = along(state, economy, months);
    return economy ? { ...projected, economy: firstMonths(economy, months) } : projected;
  }

  return {
    catalog,
    calendar,
    regional,
    industry,
    markets,
    newGame: (setup) => newGameState(catalog, setup, options.assets ?? null, regional, industry, markets),
    submitDecisions(state, patch) {
      const { partners, participations, approvals } = state.programs;
      const { settings, result } = applyPatch(catalog, state.settings, patch, officeLimits(catalog, markets, state), state.meta.monthIndex, {
        approvals: approvals.status,
        approvalsAllowed: approvalsAllowed(catalog, state),
        partnerOffers: partners.offers.filter((offer) => offer.expires >= state.meta.monthIndex).map((offer) => offer.id),
        partnerPrograms: partners.programs.map((program) => program.id),
        partnerRoom: config.programs.partners.mostPrograms - partners.programs.length,
        participations: new Map(participations.offers.filter((offer) => offer.expires >= state.meta.monthIndex).map((offer) => [offer.id, offer.amount])),
      });
      if (!result.ok) return result;
      // Taking loan pricing, or one product of it, back into one's own hands starts from the level last decided for it, not from where the policy began.
      const decided = state.decisions?.loanPricingLevel;
      if (decided && state.settings.modes.loanPricing !== 'manual') {
        catalog.loans.forEach((product, i) => {
          const wasOwn = state.settings.takenOver.loans[i] === true;
          const nowOwn = settings.modes.loanPricing === 'manual' || settings.takenOver.loans[i] === true;
          if (!wasOwn && nowOwn && patch.loanPricingLevel?.[product.id] === undefined) settings.loanPricingLevel[i] = decided[i] as number;
          // So do its credit standards, its term sheet and its tier limits.
          const last = state.decisions;
          if (!last || wasOwn || !nowOwn) return;
          if (patch.loanStandardsLevel?.[product.id] === undefined) settings.loanStandardsLevel[i] = last.loanStandardsLevel[i] as number;
          const K = catalog.terms.length;
          catalog.terms.forEach((term, k) => {
            if (patch.loanTerms?.[product.id]?.[term.id] === undefined) settings.loanTerms[i * K + k] = last.loanTerms[i * K + k] as number;
          });
          if (patch.loanTierLimits?.[product.id] === undefined) for (let t = 0; t < catalog.tiers; t++) settings.loanTierLimits[i * catalog.tiers + t] = last.loanTierLimits[i * catalog.tiers + t] as number;
        });
      }
      // The other areas of lending and credit start from what was last decided for them in the same way (26 §1: no reset).
      const last = state.decisions;
      const taken = (area: DecisionArea) => last !== null && state.settings.modes[area] !== 'manual' && settings.modes[area] === 'manual';
      if (last && taken('creditAdministration')) {
        catalog.loans.forEach((product, i) => {
          if (patch.workouts?.program?.[product.id] === undefined) settings.workouts.program[i] = last.workouts.program[i] as number;
          if (patch.workouts?.disposition?.[product.id] === undefined) settings.workouts.disposition[i] = last.workouts.disposition[i] as number;
        });
      }
      if (last && taken('materialLoans')) settings.material = { program: patch.material?.program === undefined ? last.material.program : settings.material.program, houseLimitShare: patch.material?.houseLimitShare === undefined ? last.material.houseLimitShare : settings.material.houseLimitShare, participate: patch.material?.participate === undefined ? last.material.participate : settings.material.participate };
      if (last && taken('mortgageSales')) {
        catalog.loans.forEach((product, i) => {
          if (patch.loanSales?.mortgageShare?.[product.id] === undefined) settings.loanSales.mortgageShare[i] = last.loanSales.mortgageShare[i] as number;
        });
      }
      if (last && taken('allowance')) settings.allowance = { overlay: patch.allowance?.overlay === undefined ? last.allowance.overlay : settings.allowance.overlay, adverseWeight: patch.allowance?.adverseWeight === undefined ? last.allowance.adverseWeight : settings.allowance.adverseWeight, severelyAdverseWeight: patch.allowance?.severelyAdverseWeight === undefined ? last.allowance.severelyAdverseWeight : settings.allowance.severelyAdverseWeight };
      state.settings = settings;
      return result;
    },
    policySignals: (state) => policySignals(catalog, calendar, regional, franchise, state, state.meta.monthIndex),
    creditQuality: (state) => creditQualityView(catalog, regional, franchise, state),
    vintages: (state) => vintagesView(catalog, calendar, state),
    lending: (state) => lendingView(catalog, calendar, regional, franchise, state),
    materialLoans: (state) => materialLoansView(catalog, calendar, markets, state, sellersFor(state.setup.homeState)),
    workouts: (state) => workoutsView(catalog, calendar, markets, processes, franchise, state),
    loanSales: (state) => loanSalesView(catalog, regional, franchise, state),
    programs: (state) => programsView(catalog, state),
    participations: (state) => participationsView(catalog, sellersFor(state.setup.homeState), state),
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
    load: (bytes) => decodeSave(catalog, bytes, MIGRATIONS, options.assets ?? null, regional, industry, markets),
    hash: (state) => stateHash(state),
    project: (state, months) => forecast(state, { months }).months,
    forecast,
    forecastState,
    fan(state, months) {
      const paths = config.outlook.fan.paths;
      const runs: (readonly MonthSummary[])[] = [];
      const master = parseSeed(state.meta.seed);
      for (let k = 0; k < paths; k++) {
        const economy = state.macro ? fanPath(catalog.macro, state.macro, startOf(state), checkedMonths(state, months), master, k) : null;
        runs.push(along(state, economy, months).months);
      }
      const monthsAhead = Array.from({ length: months }, (_, i) => state.meta.monthIndex + i);
      const at = (run: readonly MonthSummary[], i: number, figure: FanFigure): number | null => {
        if (figure === 'cumulativeNetIncome') return run.length > i ? run.slice(0, i + 1).reduce((sum, s) => sum + s.netIncome, 0) : null;
        return run[i]?.[figure] ?? null;
      };
      const figures = Object.fromEntries(
        FAN_FIGURES.map((figure) => {
          const band = { p10: [] as number[], p50: [] as number[], p90: [] as number[] };
          for (let i = 0; i < months; i++) {
            // A bank that has been closed has no figure for the month; the band is over the banks still open.
            const found = runs.map((run) => at(run, i, figure)).filter((v): v is number => v !== null).sort((a, b) => a - b);
            const pick = (q: number) => (found.length > 0 ? (found[Math.min(found.length - 1, Math.floor(q * found.length))] as number) : 0);
            band.p10.push(pick(0.1));
            band.p50.push(pick(0.5));
            band.p90.push(pick(0.9));
          }
          return [figure, band];
        }),
      ) as unknown as Fan['figures'];
      return { paths, months: monthsAhead, figures, shareClosed: runs.filter((run) => run.length < months).length / paths };
    },
    playAlong(state, path, months) {
      runner.drive(path);
      try {
        return Array.from({ length: months }, () => turn(runner, state));
      } finally {
        runner.drive(null);
      }
    },
  };
}
