import {replaceYield,type Replacement} from "../businesses/demand";
import { band } from '../corporate/scorecard';
/**
 * A month of every AI bank (14_ai_banks_and_competition.md §1, §4.1): each carries on as its
 * filings show it has been doing. Loans run off and are replaced at the bank's own pace of
 * growth, deposits grow at theirs, rates follow the policy rate by the bank's own betas, losses
 * run at its own rates scaled by the cycle, and the rest of its income keeps its share of its
 * assets. Its costs keep their share of its assets too in a replay of the banks' past; in a game
 * they are built from what it filed and follow its size, pay, prices and earnings
 * (`industry/costs.ts`). In a game each keeps its capital with its growth (14 §4.2, §4.5): as its
 * leverage falls under a target of its own it pays out less, and then grows more slowly. Nothing
 * here is random.
 *
 * This is the continuation the market, credit, funding and cost models replace part by part
 * (23_roadmap.md, Phases 3 to 7): banks do not yet compete for one another's customers.
 */
import { ENFORCEMENT_ACTIONS } from '@denovo/config';
import type { CycleEffects } from '../bank/cycle';
import { treasuryYield, type MarketRates } from '../bank/market-rates';
import { bulletPrice } from '../bank/securities-book';
import { moveToward, postureWanted, premiumWanted } from '../agents/funding-rule';
import { log } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import { bunchingCap } from '../bank/thresholds';
import { createLoanFlows, createLoanProductParams } from '../kernels/loan-grid';
import { accrueOnAverage, ageSeasoning, beginMonth, loanTotals, originate, runoff } from '../kernels/loan-kernels';
import { capitalPlan, planHolds, type BankCapital } from './capital';
import { createIndustryBusinesses, FAMILIES, type BusinessReview, type IndustryBusinesses, type IndustryContest } from './businesses';
import { createIndustryCosts, type IndustryCosts, type IndustryEconomy } from './costs';
import { approvedMix, createConcentrationMeasure, createIndustryCredit, standardsAt, type CreditConcentration, type IndustryCreditEnv, type Tightening } from './credit';
import type { LoanMatch } from './loan-bids';
import { traceLoanSources, type DeliveryCheck, type LoanSources } from './loan-delivery';
import { readRetainedClose } from '../bank/retained-runoff';
import { withRetainedRunoff, type IndustrySettlement } from './matched-book';
import { monthlyPrepayment, TIER_SETS, type IndustryModel } from './model';
import { createIndustryRuns, type IndustryFundingParts, type IndustryRuns } from './runs';
import { bookIndex, bookReference, RESULT_AT, RESULT_LINES, RESULT_MONTHS, SPECIAL_AT, titledBooks, validRights, type IndustryState } from './state';

const prepareSettlement = withRetainedRunoff(readRetainedClose);
const DAY_COUNT_BASIS = 365;
const MONTHS_PER_QUARTER = 3;
/** A percentage point, as a rate. */
const POINT = 0.01;

export interface IndustryMonthEnv {
  /** The month's market rates. */
  readonly rates: MarketRates;
  readonly cycle: CycleEffects;
  /** What the banks' credit model reads of the month; ordinary times, and no draws, when left out. */
  readonly credit?: IndustryCreditEnv;
  readonly daysInMonth: number;
  /** True in the last month of a quarter, when dividends are declared. */
  readonly quarterEnd: boolean;
  /**
   * Bank × deposit line: the month's balance over the last, as the deposit markets cleared.
   * Left out, every line grows at the bank's own pace.
   */
  readonly depositLineFactor?: ArrayLike<number>;
  /**
   * Bank × book: what each bank lends this month, as the loan markets cleared. An entry below
   * zero, or leaving this out, has the bank replace what ran off and add its own pace of growth.
   */
  readonly loanOriginations?: ArrayLike<number>;
  readonly fiduciary?:ReadonlyMap<number,Replacement>;
  /** What the month's markets tell the banks' own businesses, which take the place of `fiduciary` in a game. Their clients stay where they are when left out. */
  readonly contest?: IndustryContest;
  /** How far apart lenders' rates usually are: what a bank's pricing posture is counted in. Left out, posture does not move rates. */
  readonly loanRateDispersion?: number;
  /** True while the emergency facility is open (08 §8): the Federal Reserve lends against securities at what they cost. */
  readonly facility?: boolean;
}

/** How a bank's deposit rates and loan pricing answer to its need for funding. */
export interface FundingNeed {
  readonly deposits: { readonly maxPremium: number; readonly perLoanToDepositGap: number; readonly adjustmentPerMonth: number };
  readonly loans: { readonly maxPosture: number; readonly perLoanToDepositGap: number; readonly adjustmentPerMonth: number };
}

/** What left each bank's books in the month before any new lending: bank × book, dollars. Valid until the next month. */
export interface LoanRunoff {
  /** Scheduled payments and prepayments. */
  readonly repaid: Float64Array;
  readonly chargedOff: Float64Array;
}

/** How much each bank's deposits and each of its books changed in the month, for the county markets to follow. */
export interface IndustryFlows {
  /** By bank: deposits at the end of the month over deposits at its start. */
  readonly depositFactor: Float64Array;
  /** Bank × book: the book at the end of the month over the book at its start; 1 for a book the bank does not hold. */
  readonly loanFactor: Float64Array;
}

/** Optional calibration trace. Scalar copies only, before any month-end resolution. */
export interface IndustryAccrual {
  bank: number;
  loans: number;
  securities: number;
  cash: number;
  other: number;
  deposits: number;
  time: number;
  nib: number;
  borrowing: number;
  equity: number;
  loanIncome: number;
  securityIncome: number;
  cashIncome: number;
  otherIncome: number;
  depositCost: number;
  timeCost: number;
  borrowingCost: number;
  maturing: number;
  special: number;
  assets: number;
  earning: number;
  /** Of the fees, each business's (`INDUSTRY_FAMILIES`); of the costs, what those paid away and what their people cost. Left out where the bank runs none. */
  business?: { fees: readonly number[]; paid: number; people: number };
  fees: number;
  expense: number;
  provision: number;
  /** Largest uncapped expectation ratio, on the first observation only. */
  peak?: { book: number; multiple: number };
  nco: number;
  reserveChange: number;
  tax: number;
  dividends: number;
  net: number;
}

/** Dollars on the ordinary funding path. No outstanding receipt or
 * closing result is changed by taking this reading. */
export interface IndustryFunding {
  readonly capital: BankCapital;
  readonly tax: number;
  readonly dividends: number;
  readonly cash: number;
  readonly borrowed: number;
  readonly owed: number;
  readonly capacity: number;
  readonly emergency: number;
}

/** One tick only. Keep this continuation in MonthWork, never in the save. */
export interface OpenIndustryMonth {
  /** Through operating expenses (11), after lending and before settlement. */
  accrue(state: IndustryState): void;
  /**
   * At 11a only, in dollars. Cash includes ordinary receipts and expenses before
   * tax, dividends and funding. It can be negative. The sheet already carries
   * principal and ACL, but its security lines still include the maturing amount.
   * These are a snapshot, before any further reservations or capital checks.
   */
  balances(bank: number): { readonly cash: number; readonly pretax: number; readonly maturing: number };
  /** Every slice sold, in the market's order: replaces what `open` was given, where the market was cleared again on this month's end. */
  rebid(state: IndustryState, matches: readonly LoanMatch[]): void;
  /** Takes back a settlement that cannot be funded, to the last bit, so that another can be tried. */
  unsettle(state: IndustryState): void;
  /** Measure this bank as it would close, before or after settlement. */
  funding(state: IndustryState, bank: number): IndustryFunding;
  /** Re-read current claims on provisional AI sales before funding. */
  deliver(state: IndustryState, claims: IndustrySettlement['claims']): DeliveryCheck;
  /** Post a single batch after accrual. A rejected batch has no effects.
   * Use the returned C2 records for the other side and the audit trail. */
  settle(state: IndustryState, order: IndustrySettlement): Pick<ReturnType<typeof prepareSettlement>, 'issued' | 'serviced' | 'journal' | 'sales' | 'servicing' | 'moves'>;
  /** After settlement, recognize tax and dividends, fund and publish results once. */
  close(state: IndustryState): IndustryFlows;
  /** Release scratch on an interrupted tick. The caller must discard its mutated state too. */
  discard(): void;
}

export interface IndustryMonth {
  /**
   * Before the month: each bank sets what it offers and its pace of growth from what it knew at
   * the end of the month before. `rates` are that month end's. With `fundingNeed`, a bank whose
   * loans have outgrown its deposits offers more on deposits and prices its loans up, and one
   * flush with deposits does the reverse. With `slowing`, a bank just under a threshold the month
   * was built with slows its growth (10 §9), a bank turning around cuts its costs (14 §4.5), a
   * bank under its capital target holds its payout and then its growth, and where the month was
   * built with the costs' config every bank's costs are built (`industry/costs.ts`) on `economy`
   * (prices holding and no raise where it is left out); a replay of the banks' past passes false.
   * With `review`, each January, a game's banks choose which businesses to start and close.
   */
  decide(state: IndustryState, rates: MarketRates, fundingNeed?: FundingNeed, tightening?: Tightening | null, slowing?: boolean, economy?: IndustryEconomy, review?: BusinessReview): void;
  /**
   * The first part of the month: floating loans reset, every cohort pays down and is charged
   * off. `resolve` does this itself when it has not been done.
   */
  runOff(state: IndustryState, env: Pick<IndustryMonthEnv, 'rates' | 'cycle' | 'credit'>): LoanRunoff;
  /** Book the month's cleared lending at 5. Only one month can own the working arrays. */
  open(state: IndustryState, env: IndustryMonthEnv, sources?: LoanSources): OpenIndustryMonth;
  /** The month itself. The flows returned are valid until the next call. */
  resolve(state: IndustryState, env: IndustryMonthEnv): IndustryFlows;
  /** The banks' run scores and runs (08 §8); null where the month was built without the config for them, and no bank is then run on or held to what it could borrow. */
  readonly runs: IndustryRuns | null;
  /**
   * By bank, set by `decide`: the share of its deposits that leaves this month as brokered deposits
   * come due, which a bank below well capitalized at the last month end may not renew (10 §10;
   * 12 U.S.C. 1831f). All nothing where the month was built without the resolution config.
   */
  readonly brokeredLeaving: Float64Array;
  /** By bank, set by `decide`: the share of its payout as filed its capital plan lets it pay this month; 1 where it is not held, or the month was built without the banks' capital. */
  readonly payoutHeld: Float64Array;
  /** How the banks' costs are built in a game; null where the month was built without the costs' config, and every bank's costs then keep their share of its assets as filed. */
  readonly costs: IndustryCosts | null;
  /** What the credit pass reads a bank's concentration with, for the pass over the loans it traded (`matched-credit.ts`). */
  readonly concentration: CreditConcentration | null;
  /** Where the banks' fee income comes from in a game; null where the month was built without it, and every bank's fees then keep their share of its assets as filed. */
  readonly businesses: IndustryBusinesses | null;
}

/**
 * With `funding`, a bank's deposits can be run on, and what it borrows beyond its lines and its
 * collateral is emergency borrowing. Without it every bank borrows whatever it is short, as
 * before runs were built: the tools that replay the banks' own past are built so.
 */
/**
 * Where the level of the policy rate puts each bank's rate offered, bank × deposit line: the rate it
 * started at plus its beta for a rise times how far the policy rate has moved since the start
 * (`state.depositReference`), held between nothing and the most a bank offers. A cut leaves a rate
 * above it for a while, which `behavior.deposits.lagUnwindPerMonth` closes.
 */
export function depositAnchors(model: IndustryModel, state: IndustryState, policyRate: number, out: Float32Array = new Float32Array(model.depositRate.length)): Float32Array {
  const since = policyRate - state.depositReference;
  const most = model.config.rates.maxDepositRate;
  for (let i = 0; i < out.length; i++) out[i] = Math.min(most, Math.max(0, (model.depositRate[i] as number) + (model.betaRising[i] as number) * since));
  return out;
}

export function createIndustryMonth(model: IndustryModel, funding?: IndustryFundingParts, observe?: (line: IndustryAccrual) => void): IndustryMonth {
  const runs = funding ? createIndustryRuns(model, funding) : null;
  const emergencySpread = funding ? funding.runs.otherBanks.emergencySpread : 0;
  const { count: n, sheet, books, cohortTiers: T, buckets: K, config } = model;
  const merged = T === 1;
  const { behavior } = config;
  const L = sheet.count;
  const B = books.length;
  const D = sheet.deposits.length;
  const S = TIER_SETS.length;
  const R = RESULT_LINES.length;
  const Q = model.securitiesBuckets.length;
  if (behavior.securities.bucketMonths.length !== Q || behavior.securities.reinvestAtMonths.length !== Q) throw new RangeError(`industry/books.json gives ${behavior.securities.bucketMonths.length} securities buckets and the seeds ${Q}`);

  // ---- Fixed inputs ----
  const termMonths = Float64Array.from(books, (book) => book.termMonths);
  const params = createLoanProductParams(B);
  books.forEach((book, p) => {
    params.floating[p] = book.floating ? 1 : 0;
    params.smm[p] = monthlyPrepayment(book);
  });
  const community = Uint8Array.from(model.banks, (bank) => (bank.flags.communityBank ? 1 : 0));
  // Rates set again as loans age: the loans leaving a book's reset bucket, and each month one cycle's share of its oldest loans.
  const resets = {
    fromBucket: Int8Array.from(books, (book) => book.resetBucket),
    share: Float64Array.from(books, (book) => book.resetShare),
    openShare: Float64Array.from(books, (book) => (book.resetMonths > 0 ? book.resetShare / book.resetMonths : 0)),
    coupon: new Float64Array(n * B * T),
    spread: new Float64Array(n * B * T),
  };
  /** By book, for a large bank and for a community bank: what the floating part is carried against, and what the fixed part of a rate set this month is priced off. */
  const indexOf = [new Float64Array(B), new Float64Array(B)] as const;
  const referenceOf = [new Float64Array(B), new Float64Array(B)] as const;
  const payout = Float64Array.from(model.column(config.parameters.payoutRatio), (ratio) => Math.min(behavior.dividends.maxPayout, Math.max(0, ratio)));
  /** By bank: the most of a quarter's earnings the buffer lets it pay out, set as a quarter's last month opens. */
  const payoutCap = new Float64Array(n).fill(1);
  const isTime = sheet.deposits.map((entry) => entry.type === 'time');
  const paysInterest = sheet.deposits.map((entry) => entry.type !== 'nib');
  const oreoLine = sheet.columns.indexOf('otherRealEstate');
  const otherAssets = sheet.otherEarningAssets.filter((line) => line !== sheet.cash);
  // What a bank buys when it has cash to invest: the spread of maturities it started with, or the industry's where it started with none.
  const mix = new Float64Array(n * Q);
  const typical = new Float64Array(Q);
  const debtColumns = sheet.debtSecurities.map((line) => model.column(sheet.columns[line] as string));
  for (let b = 0; b < n; b++) {
    let held = 0;
    for (const values of debtColumns) held += values[b] as number;
    for (let q = 0; q < Q; q++) typical[q] = (typical[q] as number) + held * (model.securitiesBuckets[q]?.[b] as number);
  }
  const typicalTotal = typical.reduce((sum, value) => sum + value, 0);
  for (let b = 0; b < n; b++) {
    let own = 0;
    for (let q = 0; q < Q; q++) own += model.securitiesBuckets[q]?.[b] as number;
    for (let q = 0; q < Q; q++) mix[b * Q + q] = own > 0 ? (model.securitiesBuckets[q]?.[b] as number) / own : typicalTotal > 0 ? (typical[q] as number) / typicalTotal : 1 / Q;
  }

  // ---- Working values of the month, reused ----
  const flows = createLoanFlows({ banks: n, products: B, tiers: T, scheme: { kind: 'seasoning', widthsMonths: model.seasoningWidths }, quantized: false });
  const volume = new Float64Array(n * B * T);
  const newCoupon = new Float64Array(n * B * T);
  const newSpread = new Float64Array(n * B * T);
  /** Scratch for the kernels' book totals; only the rate-weighted totals are read. */
  const bookTotals = new Float64Array(n * B);
  const weighted0 = new Float64Array(n * B);
  const weighted1 = new Float64Array(n * B);
  const loanInterest = new Float64Array(n * B);
  const depositFactor = new Float64Array(n);
  const loanFactor = new Float64Array(n * B);
  const purchaseYield = new Float64Array(Q);
  const bucketMove = new Float64Array(Q);
  const shiftStep = new Float64Array(model.shifts.length);
  /** By bank: the month's provision, exact (the results kept for display are single precision). */
  const provisionOf = new Float64Array(n);
  // Keep unrounded charge-offs through 11a, even without an observer.
  const creditClose = new Float64Array(n * 2);
  /** By bank × deposit line: where the level of the policy rate puts its rate offered this month. */
  const anchors = new Float32Array(n * D);
  const repaid = new Float64Array(n * B);
  const chargedOff = new Float64Array(n * B);
  // Keep full precision between accrual and close. The results ring is only Float32.
  const income = new Float64Array(n);
  const expense = new Float64Array(n);
  const feeIncome = new Float64Array(n);
  const costsOf = new Float64Array(n);
  const securitiesBefore = new Float64Array(n);
  const maturing = new Float64Array(n);
  const earningOther = new Float64Array(n);
  const detail = observe ? new Array<Pick<IndustryAccrual, 'deposits' | 'loanIncome' | 'securityIncome' | 'cashIncome' | 'otherIncome' | 'depositCost' | 'timeCost' | 'special' | 'business'>>(n) : null;
  let ranOff: IndustryState | null = null;
  let runoffSlot = -1;
  let pending: OpenIndustryMonth | null = null;
  const concentration: CreditConcentration | null = runs && funding?.concentration ? { totalCapital: (state, b) => runs.capital.measure(state, b).totalCapital, measure: createConcentrationMeasure(model, funding.concentration.guidance, funding.concentration.books) } : null;
  const credit = createIndustryCredit(model, concentration);
  /** What a bank under an enforcement action does to turn around (14 §4.5); none where the month was built without the enforcement config. */
  const turnaround = funding?.enforcement ? { from: ENFORCEMENT_ACTIONS.indexOf(funding.enforcement.otherBanks.turnaroundFrom), standardsTighter: funding.enforcement.otherBanks.standardsTighter, growthAtMost: funding.enforcement.otherBanks.growthAtMost, costsPerMonth: funding.enforcement.otherBanks.costsTowardPeersMonths > 0 ? 1 / funding.enforcement.otherBanks.costsTowardPeersMonths : 0 } : null;
  const turned = (state: IndustryState, b: number): boolean => turnaround !== null && (state.enforcement[b] as number) >= turnaround.from;
  /** How the banks' costs are built in a game (`industry/costs.ts`); none where the month was built without their config. */
  const costs = funding?.costs ? createIndustryCosts(model, funding.costs) : null;
  /** By bank: its costs a year over its assets as filed, which a replay of the banks' past keeps. */
  const filedRate = costs ? costs.filedRate : Float32Array.from(model.rates.noninterestExpense);
  /** True where this month's `decide` built the banks' costs: a game, with the costs' config. */
  let built = false;
  /** The banks' own businesses (`industry/businesses.ts`), run where their costs are built; none where the month was built without them, or built with them switched off. */
  const businesses = costs && funding?.businesses?.config.on ? createIndustryBusinesses(model, funding.businesses) : null;
  const familyFees = new Float64Array(FAMILIES);
  const turnedBank = (state: IndustryState) => (b: number) => turned(state, b);
  const newMix = new Float64Array(model.tiers);
  const startLevel = model.column(config.parameters.standardsLevel);
  /** The size thresholds a bank just under slows its growth at (10 §9); none where the month was built without them. */
  const thresholds = funding?.thresholds?.some((line) => line.bunching !== null) ? funding.thresholds : null;
  /** A bank short of capital renews no brokered deposits: they come due over these months; none where the month was built without the resolution config. */
  const brokeredMonths = funding?.resolution?.brokered.monthsToRunOff ?? 0;
  const brokeredLeaving = new Float64Array(n);
  /** Months of the discount window's use kept, as bits. */
  const windowBits = funding ? (1 << funding.borrowing.discountWindow.secondary.inMonths) - 1 : 0;
  /** Equity that is not tangible, by line, for the assessment base. */
  const intangible = sheet.columns.flatMap((column, line) => (column === 'goodwill' || column === 'otherIntangibles' ? [line] : []));
  /** Each bank's capital plan (14 §4.2, §4.5); none where the month was built without the banks' capital. */
  const plan = runs ? capitalPlan(model, runs.capital) : null;
  /** By bank, set by `decide`: the share of its payout as filed its capital plan lets it pay this month; 1 where it is not held. */
  const payoutHeld = new Float64Array(n).fill(1);

  function decide(state: IndustryState, rates: MarketRates, fundingNeed?: FundingNeed, tightening: Tightening | null = null, slowing = true, economy: IndustryEconomy = { priceIndex: 0, raise: 0 }, review?: BusinessReview): void {
    if (pending || ranOff === state) throw new Error('Industry month already in progress');
    // A replacement state can start again after an interruption during clearing.
    ranOff = null;
    // Brokered deposits a bank short of capital at the last month end may not renew come due a share a month; the window's months move on.
    for (let b = 0; b < n; b++) {
      brokeredLeaving[b] = brokeredMonths > 0 && (state.category[b] as number) > 0 && (state.closed[b] as number) < 0 ? Math.min(1, Math.max(0, state.brokered[b] as number) / brokeredMonths) : 0;
      state.windowMonths[b] = ((state.windowMonths[b] as number) << 1) & windowBits;
    }
    // A bank under an enforcement action turns around (14 §4.5): its standards tighter, its growth held, and no dividends.
    credit.decide(state, tightening, turnaround ? (b) => (turned(state, b) ? turnaround.standardsTighter : 0) : null);
    if (fundingNeed) {
      const { deposits: need, loans: lending } = fundingNeed;
      for (let b = 0; b < n; b++) {
        const start = model.loansToDeposits[b] as number;
        let loans = 0;
        for (const book of books) loans += state.sheet[b * L + book.line] as number;
        let deposits = 0;
        for (const entry of sheet.deposits) deposits += state.sheet[b * L + entry.line] as number;
        if (!(start > 0) || !(deposits > 0)) continue;
        // Loans over deposits against where the bank started: each point of deposits the loans have outgrown them by raises what it offers.
        const gap = loans / deposits - start;
        state.depositPremium[b] = moveToward(state.depositPremium[b] as number, premiumWanted(need, gap), need.adjustmentPerMonth);
        // The same gap moves what it asks on loans: dearer when funding is short, so that it lends less.
        state.loanPosture[b] = moveToward(state.loanPosture[b] as number, postureWanted(lending, gap), lending.adjustmentPerMonth);
      }
    }
    const moved = rates.fedFunds - state.policyRate;
    if (moved !== 0) {
      const betas = moved > 0 ? model.betaRising : model.betaFalling;
      for (let i = 0; i < n * D; i++) state.depositOffered[i] = Math.min(config.rates.maxDepositRate, Math.max(0, (state.depositOffered[i] as number) + (betas[i] as number) * moved));
      // These lines have symmetric pass-through and no renewal lag. A floor
      // limits this month's rate, not the spread when policy recovers (P75.6).
      const passed = behavior.borrowings.passThrough * (rates.fedFunds - state.depositReference);
      for (let b = 0; b < n; b++) {
        state.borrowingRate[b] = Math.max(0, (model.rates.borrowings[b] as number) + passed);
        state.otherAssetYield[b] = Math.max(0, (model.rates.otherAssets[b] as number) + passed);
      }
      state.policyRate = rates.fedFunds;
    }
    // What a cut left undone unwinds: each rate offered moves toward where the level of the policy rate puts it, the rate it started at
    // plus its beta for a rise times how far the policy rate has moved since, so that a rise and a fall back leave it where it was.
    const unwind = behavior.deposits.lagUnwindPerMonth;
    if (unwind > 0) {
      depositAnchors(model, state, rates.fedFunds, anchors);
      for (let i = 0; i < n * D; i++) state.depositOffered[i] = (state.depositOffered[i] as number) + unwind * ((anchors[i] as number) - (state.depositOffered[i] as number));
    }
    // A bank's own pace of growth fades toward the pace of the whole.
    const fade = behavior.growth.fadePerYear / MONTHS_PER_YEAR;
    for (let b = 0; b < n; b++) {
      state.loanGrowth[b] = (state.loanGrowth[b] as number) + (behavior.growth.longRun - (state.loanGrowth[b] as number)) * fade;
      state.depositGrowth[b] = (state.depositGrowth[b] as number) + (behavior.growth.longRun - (state.depositGrowth[b] as number)) * fade;
      if (turnaround && turned(state, b)) {
        state.loanGrowth[b] = Math.min(state.loanGrowth[b] as number, turnaround.growthAtMost);
        state.depositGrowth[b] = Math.min(state.depositGrowth[b] as number, turnaround.growthAtMost);
      }
      // Its capital plan, on its leverage at the last month end: under its target it pays out less, and further under it grows more slowly.
      // A replay of the banks' past leaves what they paid and how they grew as filed.
      payoutHeld[b] = 1;
      if (plan && slowing && (plan.target[b] as number) > 0 && (state.closed[b] as number) < 0) {
        const { payout: share, pace } = planHolds(plan, b, (runs as IndustryRuns).capital.measure(state, b).leverageRatio);
        payoutHeld[b] = share;
        if (pace < 1) {
          state.loanGrowth[b] = Math.min(state.loanGrowth[b] as number, plan.growthAtMost + ((state.loanGrowth[b] as number) - plan.growthAtMost) * pace);
          state.depositGrowth[b] = Math.min(state.depositGrowth[b] as number, plan.growthAtMost + ((state.depositGrowth[b] as number) - plan.growthAtMost) * pace);
        }
      }
      // A bank just under a costly threshold slows its growth rather than cross it (10 §9), on its assets at the last month end.
      if (thresholds && slowing) {
        const cap = bunchingCap(thresholds, state.results[((((state.resultsAt - 1) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS) * n * R + b * R + RESULT_AT.assets] as number);
        if (cap !== null) {
          state.loanGrowth[b] = Math.min(state.loanGrowth[b] as number, cap);
          state.depositGrowth[b] = Math.min(state.depositGrowth[b] as number, cap);
        }
      }
    }
    // In a game every bank's costs follow its size, pay, prices and earnings, and a bank turning around cuts its own toward its peers' (14 §4.5);
    // a replay of the banks' past leaves them as filed.
    built = costs !== null && slowing;
    if (costs && slowing) costs.decide(state, economy, turnaround ? turnedBank(state) : null, turnaround?.costsPerMonth ?? 0);
    if (built && review) businesses?.review(state, review);
  }

  function runOff(state: IndustryState, env: Pick<IndustryMonthEnv, 'rates' | 'cycle' | 'credit'>): LoanRunoff {
    if (pending || ranOff) throw new Error('Industry month already in progress');
    if (state.matched && !validRights(model, state)) throw new RangeError('Invalid matched loan book');
    const grid = state.loans;
    const { balance } = grid;
    const perBook = T * K;
    books.forEach((book, p) => {
      for (const side of [0, 1] as const) {
        indexOf[side][p] = bookIndex(book, env.rates, side === 1);
        referenceOf[side][p] = bookReference(book, env.rates, side === 1);
      }
    });
    beginMonth(grid, flows);
    // The floating part of every loan resets: the share of its index that the book follows at each bank, plus each cohort's spread.
    books.forEach((book, p) => {
      if (!book.floating) return;
      const floor = params.floorRate[p] as number;
      for (let b = 0; b < n; b++) {
        const index = indexOf[community[b] as 0 | 1][p] as number;
        for (let i = (b * B + p) * perBook, end = i + perBook; i < end; i++) if ((balance[i] as number) !== 0) grid.coupon[i] = Math.max(floor, index + (grid.spread[i] as number));
      }
    });
    // The month opens on the balances it found at the rates floating loans now pay.
    loanTotals(grid, bookTotals, weighted0);
    runoff(grid, params, flows);
    for (let bp = 0; bp < n * B; bp++) repaid[bp] = (flows.scheduled[bp] as number) + (flows.prepaid[bp] as number);
    // Loans fall behind, catch up and are charged off by the credit model, book by book.
    credit.step(state, env.credit ?? {}, repaid, chargedOff);
    ranOff = state;
    runoffSlot = state.resultsAt;
    return { repaid, chargedOff };
  }

  function lend(state: IndustryState, env: IndustryMonthEnv): void {
    const { cycle } = env;
    const grid = state.loans;
    const results = state.results;
    const slot = state.resultsAt;
    const titled = titledBooks(model, state);
    // What each bank's conservation buffer lets it pay out this quarter, on its capital as the month opened. With no funding parts there is no capital to read, and no limit.
    // A bank turning around pays none.
    if (env.quarterEnd) for (let b = 0; b < n; b++) payoutCap[b] = (state.closed[b] as number) >= 0 || (turnaround && turned(state, b)) ? 0 : runs ? runs.capital.measure(state, b).maxPayoutShare : 1;

    // ---- Loans: new loans replace what was repaid and charged off, as the markets cleared or at the bank's own pace ----

    for (let b = 0; b < n; b++) {
      let provision = 0;
      let lostByBank = 0;
      let reserved = 0;
      // A closed bank's books are its buyer's or its receiver's: it lends nothing.
      if ((state.closed[b] as number) >= 0) {
        for (let p = 0; p < B; p++) loanFactor[b * B + p] = 1;
        volume.fill(0, b * B * T, (b + 1) * B * T);
        provisionOf[b] = 0;
        results[(slot * n + b) * R + RESULT_AT.provision] = 0;
        results[(slot * n + b) * R + RESULT_AT.chargeOffs] = 0;
        continue;
      }
      // Where the bank has moved its pricing: every new loan pays that much more, or less, than it otherwise would.
      const dearer = env.loanRateDispersion === undefined ? 0 : (state.loanPosture[b] as number) * env.loanRateDispersion;
      // What its standards now make of a new loan against the standards it started with: the odds of default, and which tiers it lends to.
      const level = state.standards[b] as number;
      const moved = level !== (startLevel[b] as number);
      const riskNow = moved ? log(standardsAt(model, level, (entry) => entry.pdMultiplier) / standardsAt(model, startLevel[b] as number, (entry) => entry.pdMultiplier)) : 0;
      let mixOf = -1;
      for (let p = 0; p < B; p++) {
        const bp = b * B + p;
        const book = books[p] as (typeof books)[number];
        const line = b * L + book.line;
        // Matched rights have their own credit pass. Neither replacement
        // lending nor earnings on the ordinary grid include those rights.
        const position = titled[bp];
        const before = position?.ordinary ?? Number(state.sheet[line]);
        loanFactor[bp] = 1;
        if (!(before > 0)) {
          volume.fill(0, bp * T, (bp + 1) * T);
          // An empty ordinary pool cannot originate. A matched position
          // still carries funded ACL until payoff or write-off.
          if (position?.face) {
            const held = Number(state.allowance[bp]);
            const provided = bookProvision(held, 0, position.face / 100, Number(state.allowanceRate[bp]),
              Number(credit.outlook[p]), behavior.credit);
            state.allowance[bp] = held + provided;
            provision += provided;
          }
          continue;
        }
        const lost = chargedOff[bp] as number;
        const paid = repaid[bp] as number;
        const cleared = env.loanOriginations ? (env.loanOriginations[bp] as number) : -1;
        // Without a market to say, new loans replace what left and add the bank's own pace of growth, which the cycle quickens or slows.
        const pace = (state.loanGrowth[b] as number) + behavior.growth.cycleSwing * (cycle.demandMultiple - 1);
        const wanted = cleared >= 0 ? cleared : Math.max(0, paid + lost + (before * pace) / MONTHS_PER_YEAR) * (state.appetite[b] as number);
        // The tiers its standards approve today, and how much more or less than the book's own rate they pay.
        let shift = 0;
        if (mixOf !== book.tierSet) {
          if (moved) approvedMix(model, book.tierSet, level, newMix);
          else for (let t = 0; t < model.tiers; t++) newMix[t] = model.tierShare[(b * S + book.tierSet) * model.tiers + t] as number;
          mixOf = book.tierSet;
        }
        if (moved) for (let t = 0; t < model.tiers; t++) shift += (newMix[t] as number) * (model.tierRateAdd[(b * S + book.tierSet) * model.tiers + t] as number);
        // A rate set this month: the bank's own margin on the book, over the floating part's index and the fixed part's benchmark as they stand.
        const side = community[b] as 0 | 1;
        const index = indexOf[side][p] as number;
        const own = (referenceOf[side][p] as number) + (state.bookSpread[bp] as number);
        for (let t = 0; t < T; t++) {
          const row = bp * T + t;
          const at = (b * S + book.tierSet) * model.tiers + t;
          // One set of cohorts holds every tier, at the book's own rate: the tiers' adds average to nothing.
          const add = merged ? 0 : (model.tierRateAdd[at] as number);
          volume[row] = wanted * (merged ? 1 : (newMix[t] as number));
          // A new loan also pays for where the bank has moved its pricing; a loan whose rate is set again by its terms does not.
          newCoupon[row] = Math.min(config.rates.maxLoanCoupon, Math.max(0, index + own + add + dearer + (merged ? shift : 0)));
          newSpread[row] = (newCoupon[row] as number) - index;
          resets.coupon[row] = Math.min(config.rates.maxLoanCoupon, Math.max(0, index + own + add));
          resets.spread[row] = (resets.coupon[row] as number) - index;
        }
        const after = before + wanted - paid - lost;
        // The book takes on the tiers and the terms of what was lent this month, by how much of it that is.
        if (wanted > 0 && after > 0 && (moved || state.risk[bp] !== 0)) {
          const share = Math.min(1, wanted / after);
          state.risk[bp] = (state.risk[bp] as number) + (riskNow - (state.risk[bp] as number)) * share;
          for (let t = 0; t < model.tiers; t++) {
            const at = bp * model.tiers + t;
            state.tierMix[at] = (state.tierMix[at] as number) + ((newMix[t] as number) - (state.tierMix[at] as number)) * share;
          }
        }
        if (position) position.ordinary = after;
        state.sheet[line] = position ? after + (position.face + position.basis) / 100 : after;
        state.sheet[b * L + sheet.cash] = (state.sheet[b * L + sheet.cash] as number) + paid - wanted;
        loanFactor[bp] = after / before;
        // The allowance takes the charge-off, and the provision restores it and moves it toward what the book's loss rate calls for.
        const held = state.allowance[bp] as number;
        const provided = bookProvision(held, lost, position ? Math.max(0, after) + position.face / 100 : after, state.allowanceRate[bp] as number, credit.outlook[p] as number, behavior.credit);
        state.allowance[bp] = held - lost + provided;
        provision += provided;
        lostByBank += lost;
      }
      for (let p = 0; p < B; p++) reserved += state.allowance[b * B + p] as number;
      creditClose[b] = lostByBank;
      if (observe) creditClose[n + b] = reserved - (state.sheet[b * L + sheet.allowance] as number);
      state.sheet[b * L + sheet.allowance] = reserved;
      provisionOf[b] = provision;
      results[(slot * n + b) * R + RESULT_AT.provision] = provision;
      results[(slot * n + b) * R + RESULT_AT.chargeOffs] = lostByBank;
    }
    originate(grid, volume, newCoupon, newSpread, termMonths, flows);
    ageSeasoning(grid, resets);
    // The month's new loans were kept apart only so that they would not pay down or age in their first month; a save has no use for them.
    grid.fresh.fill(0);
    loanTotals(grid, bookTotals, weighted1);
    accrueOnAverage(weighted0, weighted1, env.daysInMonth, DAY_COUNT_BASIS, false, loanInterest);
  }

  const depositLine = Int32Array.from(sheet.deposits, ({ line }) => line);
  function accrue(state: IndustryState, env: IndustryMonthEnv): void {
    const { rates } = env;
    const year = env.daysInMonth / DAY_COUNT_BASIS;
    const results = state.results;
    const slot = state.resultsAt;
    for (let q = 0; q < Q; q++) purchaseYield[q] = Math.max(0, treasuryYield(rates, behavior.securities.reinvestAtMonths[q] as number) + behavior.securities.spread);
    // What a month's move in yields does to a dollar of each bucket: a bond paying last month's yield, priced at this month's.
    for (let q = 0; q < Q; q++) {
      bucketMove[q] = bulletPrice(state.securitiesMarkYield[q] as number, purchaseYield[q] as number, behavior.securities.reinvestAtMonths[q] as number) - 1;
      state.securitiesMarkYield[q] = purchaseYield[q] as number;
    }
    const pass = behavior.deposits.passThroughPerMonth;
    const roll = behavior.deposits.timeRollPerMonth;
    // Money moving between kinds of deposit line as rates move: how far each shift goes this month, at every bank alike.
    model.shifts.forEach((shift, j) => {
      const target = (shift.perPoint * (rates.fedFunds - state.depositReference)) / POINT;
      const gap = target - (state.depositShifted[j] as number);
      shiftStep[j] = (gap > 0 ? gap : gap * model.shiftPace.reverseSpeed) / model.shiftPace.adjustmentMonths;
      state.depositShifted[j] = (state.depositShifted[j] as number) + (shiftStep[j] as number);
    });
    // The special assessment that recovers what the systemic risk exception cost, a year on each bank's base, while it lasts (10 §10).
    const specialRate = (state.special[SPECIAL_AT.quartersLeft] as number) > 0 ? (state.special[SPECIAL_AT.rate] as number) : 0;
    // Property taken on loans held by title (`propertySale`): this month's part of it is sold, and the rest moves a month nearer.
    const { titledProperty: property } = state;
    const months = property ? property.length / n : 0;
    let unsold = false;
    // A game's first month is the opening: its fees and costs are the filed ones, and at its end each stands where it belongs.
    const lines = built ? businesses : null;
    const opening = lines !== null && state.businesses === undefined;
    if (lines && opening) state.businesses = lines.create();
    else lines?.compete(state, env.contest ?? null);
    for (let b = 0; b < n; b++) {
      const at = b * L;
      const cashAt = at + sheet.cash;
      if ((state.closed[b] as number) >= 0) {
        depositFactor[b] = 1;
        state.assessed[b] = 0;
        for (let r = 0; r < R; r++) results[(slot * n + b) * R + r] = 0;
        continue;
      }
      let cash = state.sheet[cashAt] as number;
      let assets = 0;
      for (let line = 0; line < L; line++) assets += (sheet.assetSign[line] as number) * (state.sheet[at + line] as number);
      let lostOnProperty = 0;
      if (property) {
        const from = b * months;
        const sold = Math.min(Math.max(0, state.sheet[at + oreoLine] as number), (property[from] as number) / 100);
        property.copyWithin(from, from + 1, from + months);
        property[from + months - 1] = 0;
        for (let k = from; k < from + months; k++) if ((property[k] as number) > 0) unsold = true;
        if (sold > 0) {
          state.sheet[at + oreoLine] = (state.sheet[at + oreoLine] as number) - sold;
          // Cash for what it was carried at here, and what the sale fell short of that out of cash and income together at the close.
          cash += sold;
          lostOnProperty = sold * (funding?.property?.discount ?? 0);
        }
      }
      // Assets as the month opened: the loans' and the allowance's moves above did not change their sum with cash, but for provisions.
      let interestIncome = 0;
      for (let p = 0; p < B; p++) interestIncome += loanInterest[b * B + p] as number;

      // Securities: a share of each maturity bucket moves to the next shorter one, and of the shortest comes due.
      let debtBefore = 0;
      let earnedBefore = 0;
      for (let q = 0; q < Q; q++) {
        debtBefore += state.securities[b * Q + q] as number;
        earnedBefore += (state.securities[b * Q + q] as number) * (state.securitiesYield[b * Q + q] as number);
      }
      let due = 0;
      if (debtBefore > 0) {
        due = (state.securities[b * Q] as number) / (behavior.securities.bucketMonths[0] as number);
        state.securities[b * Q] = (state.securities[b * Q] as number) - due;
        cash += due;
        for (let q = 1; q < Q; q++) {
          const from = b * Q + q;
          const moving = (state.securities[from] as number) / (behavior.securities.bucketMonths[q] as number);
          if (!(moving > 0)) continue;
          const into = (state.securities[from - 1] as number) + moving;
          state.securitiesYield[from - 1] = ((state.securities[from - 1] as number) * (state.securitiesYield[from - 1] as number) + moving * (state.securitiesYield[from] as number)) / into;
          state.securities[from - 1] = into;
          state.securities[from] = (state.securities[from] as number) - moving;
        }
      }

      // The mark on its securities (09 §3): pulled toward nothing as they come due, and moved by the month's yields, bucket by bucket.
      let heldNow = 0;
      let life = 0;
      let moved = 0;
      for (let q = 0; q < Q; q++) {
        const cost = state.securities[b * Q + q] as number;
        heldNow += cost;
        life += cost * (behavior.securities.reinvestAtMonths[q] as number);
        moved += cost * (bucketMove[q] as number);
      }
      state.securitiesGain[b] = heldNow > 0 && life > 0 ? (state.securitiesGain[b] as number) * (1 - Math.min(1, heldNow / life)) + moved : 0;

      // Deposits: every line grows at the bank's pace; rates move toward what the bank offers.
      const grown = 1 + (state.depositGrowth[b] as number) / MONTHS_PER_YEAR;
      const premium = state.depositPremium[b] as number;
      // A run (08 §8): where the county markets did not take the month's share of its deposits, it leaves the balance sheet here.
      const running = runs !== null && (state.runRate[b] as number) > 0;
      const exposed = running && runs ? runs.runnableShare(state, b) : 0;
      const leaving = running && runs && !((state.runFled[b] as number) > 0) ? runs.leavingShare(state, b) : 0;
      // Brokered deposits not renewed: where no market cleared them, they leave the balance sheet here.
      const unrenewed = env.depositLineFactor ? 0 : (brokeredLeaving[b] as number);
      let interestExpense = 0;
      let timeCost = 0;
      let depositsBefore = 0;
      let depositsAfter = 0;
      let domesticBefore = 0;
      let fled = 0;
      for (let d = 0; d < D; d++) {
        const line = at + (sheet.deposits[d]?.line ?? 0);
        const before = state.sheet[line] as number;
        const rateBefore = state.depositRate[b * D + d] as number;
        const offered = paysInterest[d] ? Math.max(0, (state.depositOffered[b * D + d] as number) + premium) : 0;
        const rateAfter = rateBefore + (offered - rateBefore) * (isTime[d] ? roll : pass);
        state.depositRate[b * D + d] = rateAfter;
        const domestic = sheet.deposits[d]?.type !== 'foreign';
        const taken = domestic && leaving + unrenewed > 0 ? Math.max(0, before) * Math.min(1, leaving + unrenewed) : 0;
        const after = (before - taken) * (env.depositLineFactor ? (env.depositLineFactor[b * D + d] as number) : grown);
        state.sheet[line] = after;
        cash += after - before;
        depositsBefore += before;
        depositsAfter += after;
        if (domestic) domesticBefore += Math.max(0, before);
        fled += taken;
        const accrued = ((before * rateBefore + after * (state.depositRate[b * D + d] as number)) / 2) * year;
        interestExpense += accrued;
        if (observe && isTime[d]) timeCost += accrued;
      }
      depositFactor[b] = depositsBefore > 0 ? depositsAfter / depositsBefore : 1;
      // What is still brokered, as a share of what is left.
      const comingDue = brokeredLeaving[b] as number;
      if (comingDue > 0) state.brokered[b] = comingDue < 1 ? Math.max(0, ((state.brokered[b] as number) - comingDue) / (1 - comingDue)) : 0;
      if (running) {
        if (fled > 0) state.runFled[b] = fled;
        // What is over the limit and secured by nothing leaves at the run's rate; the rest moves with the deposits that stayed.
        const took = Math.min(depositsBefore, state.runFled[b] as number);
        const stayed = depositsBefore - took;
        state.uninsured[b] = stayed > 0 ? Math.max(0, (state.uninsured[b] as number) - Math.min(took, (state.runRate[b] as number) * exposed * domesticBefore)) * (depositsAfter / stayed) : 0;
      } else {
        // What is over the insurance limit moves with the bank's deposits.
        state.uninsured[b] = (state.uninsured[b] as number) * (depositFactor[b] as number);
      }
      // Its depositors move money between its lines as rates have moved: no cash moves, and the bank's deposits are what they were.
      for (let j = 0; j < model.shifts.length; j++) {
        const step = shiftStep[j] as number;
        if (step === 0) continue;
        const shift = model.shifts[j] as (typeof model.shifts)[number];
        if (step > 0) {
          let moving = 0;
          for (const d of shift.from) {
            const out = Math.max(0, state.sheet[at + (depositLine[d] as number)] as number) * Math.min(1, step);
            // Never below nothing by what rounding leaves.
            state.sheet[at + (depositLine[d] as number)] = Math.max(0, (state.sheet[at + (depositLine[d] as number)] as number) - out);
            moving += out;
          }
          if (!(moving > 0)) continue;
          // To each kind by its share; among the lines of a kind, by what each holds.
          for (const kind of shift.to) {
            let held = 0;
            for (const d of kind.lines) held += Math.max(0, state.sheet[at + (depositLine[d] as number)] as number);
            for (const d of kind.lines) state.sheet[at + (depositLine[d] as number)] = (state.sheet[at + (depositLine[d] as number)] as number) + moving * kind.share * (held > 0 ? Math.max(0, state.sheet[at + (depositLine[d] as number)] as number) / held : 1 / kind.lines.length);
          }
        } else {
          // The way back: out of the lines without a term the money went to, into those it left.
          let base = 0;
          for (const d of shift.from) base += Math.max(0, state.sheet[at + (depositLine[d] as number)] as number);
          let sources = 0;
          for (const kind of shift.to) for (const d of kind.lines) if (!isTime[d]) sources += Math.max(0, state.sheet[at + (depositLine[d] as number)] as number);
          const back = Math.min(sources, base * Math.min(1, -step));
          if (!(back > 0)) continue;
          for (const kind of shift.to) for (const d of kind.lines) if (!isTime[d]) state.sheet[at + (depositLine[d] as number)] = Math.max(0, (state.sheet[at + (depositLine[d] as number)] as number) - back * (Math.max(0, state.sheet[at + (depositLine[d] as number)] as number) / sources));
          for (const d of shift.from) state.sheet[at + (depositLine[d] as number)] = (state.sheet[at + (depositLine[d] as number)] as number) + back * (base > 0 ? Math.max(0, state.sheet[at + (depositLine[d] as number)] as number) / base : 1 / shift.from.length);
        }
      }

      // Interest on securities, cash and the other earning assets; interest on borrowed money.
      let earnedAfter = 0;
      for (let q = 0; q < Q; q++) earnedAfter += (state.securities[b * Q + q] as number) * (state.securitiesYield[b * Q + q] as number);
      const loanIncome = interestIncome;
      const depositCost = interestExpense;
      const securityIncome = ((earnedBefore + earnedAfter) / 2) * year;
      const cashIncome = Math.max(0, state.sheet[cashAt] as number) * rates.iorb * (state.cashYieldShare[b] as number) * year;
      interestIncome += securityIncome;
      interestIncome += cashIncome;
      let other = 0;
      for (const line of otherAssets) other += state.sheet[at + line] as number;
      const otherIncome = other * (state.otherAssetYield[b] as number) * year;
      interestIncome += otherIncome;
      let borrowed = 0;
      for (const line of sheet.borrowings) borrowed += state.sheet[at + line] as number;
      interestExpense += borrowed * (state.borrowingRate[b] as number) * year;
      // Existing filing costs include service retainers. Price only
      // ordinary borrowing up to the unsecured line proxy.
      if(state.agency?.grade[b]){
        const row=band(state.agency.grade[b]);
        const unsecured=Math.max(0,Math.min(borrowed-(state.emergency[b] as number),assets*(funding?.borrowing.fedFunds.maxShareOfAssets??0)*row[2]));
        interestExpense+=unsecured*row[3]/10000*year;
      }
      // What it has borrowed beyond what anyone would lend it costs more.
      interestExpense += (state.emergency[b] as number) * emergencySpread * year;

      // The rest of the income statement keeps its share of assets.
      const annual=(model.rates.noninterestIncome[b] as number)*assets;
      const slice=lines?undefined:env.fiduciary?.get(b);
      const own=lines!==null&&!opening;
      const fees=own?lines.earn(state,b,familyFees)+(lines.rest[b] as number)*assets/MONTHS_PER_YEAR
        :(slice?replaceYield(annual,assets,slice.rate,slice.income):annual) / MONTHS_PER_YEAR;
      if (!built) businesses?.follow(state, b);
      // Its costs as built in a game, or at their share of its assets as filed in a replay of the banks' past, and what deposit insurance and the
      // size thresholds it crosses add to what its filings held (10 §8-§9).
      // Deposit insurance on its assets less its tangible equity as the month opened: the fund takes the whole, its costs move by the rate's change since the start.
      const rate = state.assessmentRate[b] as number;
      const start = state.assessmentStart[b] as number;
      let assessed = 0;
      let insurance = 0;
      if (rate !== 0 || start !== 0) {
        let tangible = 0;
        for (const line of sheet.equity) tangible += state.sheet[at + line] as number;
        for (const line of intangible) tangible -= state.sheet[at + line] as number;
        const base = Math.max(0, assets - tangible);
        assessed = (rate * base) / MONTHS_PER_YEAR;
        insurance = ((rate - start) * base) / MONTHS_PER_YEAR;
      }
      const special = (specialRate * (state.specialBase[b] as number)) / MONTHS_PER_YEAR;
      state.assessed[b] = assessed + special;
      const steps = (state.stepYearly[b] as number) / MONTHS_PER_YEAR + (state.stepDue[b] as number);
      state.stepDue[b] = 0;
      const yearly = built && costs ? costs.yearly(state, b, assets) : (filedRate[b] as number) * assets;
      const family = own ? lines.spend(state, b, familyFees, env.quarterEnd) : null;
      const spent = family ? yearly / MONTHS_PER_YEAR + family.paid + family.people + insurance + special + steps : yearly / MONTHS_PER_YEAR + insurance + special + steps;
      if (lines && opening) lines.open(state, b, assets, yearly - (state.marketingRate[b] as number) * assets);
      // Carry cash after principal, maturities and deposit movements. Apply
      // ordinary earnings net of tax together at close, as in historical replay.
      state.sheet[cashAt] = cash;
      securitiesBefore[b] = debtBefore;
      maturing[b] = due;
      earningOther[b] = other;
      income[b] = interestIncome;
      expense[b] = interestExpense;
      feeIncome[b] = lostOnProperty > 0 ? fees - lostOnProperty : fees;
      costsOf[b] = spent;
      if (detail) detail[b] = { deposits: depositsAfter, loanIncome, securityIncome, cashIncome, otherIncome, depositCost, timeCost, special, ...(family && { business: { fees: Array.from(familyFees), paid: family.paid, people: family.people } }) };
    }
    if (lines && opening) lines.settle(state, env.contest ?? null);
    if (property && !unsold) delete state.titledProperty;
  }

  // Both actual close and 11a pro formas apply exactly this tax, payout
  // and funding waterfall. Only close may publish or call the observer.
  function fundBank(state: IndustryState, env: IndustryMonthEnv, b: number) {
    const results = state.results;
    const slot = state.resultsAt;
    const at = b * L;
    const cashAt = at + sheet.cash;
    let cash = state.sheet[cashAt] as number;
    const debtBefore = securitiesBefore[b] as number;
    const due = maturing[b] as number;
    const interestIncome = income[b] as number;
    const interestExpense = expense[b] as number;
    const fees = feeIncome[b] as number;
    const spent = costsOf[b] as number;
    const provision = provisionOf[b] as number;
    const pretax = interestIncome - interestExpense - provision + fees - spent;
    const tax = pretax * (model.rates.tax[b] as number);
    const net = pretax - tax;
    cash += interestIncome - interestExpense + fees - spent - tax;
    let retained = (state.sheet[at + sheet.retainedEarnings] as number) + net;

    // Dividends at the end of a quarter, from the quarter's earnings: no more than the conservation buffer allows (10 §4.2).
    let dividends = 0;
    if (env.quarterEnd) {
      let quarter = net;
      for (let back = 1; back < MONTHS_PER_QUARTER; back++) quarter += results[((((slot - back) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS) * n * R + b * R + RESULT_AT.netIncome] as number;
      dividends = Math.max(0, quarter) * Math.min((payout[b] as number) * (payoutHeld[b] as number), payoutCap[b] as number);
      cash -= dividends;
      retained -= dividends;
    }
    state.sheet[at + sheet.retainedEarnings] = retained;

    // Funding: spare cash repays borrowing and then buys securities; a bank short of cash borrows.
    state.sheet[cashAt] = cash;
    // The securities lines still hold what came due this month, which is already in cash.
    let assetsNow = -due;
    for (let line = 0; line < L; line++) assetsNow += (sheet.assetSign[line] as number) * (state.sheet[at + line] as number);
    const floor = behavior.cash.floorShareOfAssets * assetsNow;
    const target = Math.max(floor, (model.cashShare[b] as number) * assetsNow);
    const plug = at + sheet.plugBorrowing;
    let borrowed = 0;
    if (cash > target) {
      const repaid = Math.min(state.sheet[plug] as number, cash - target);
      state.sheet[plug] = (state.sheet[plug] as number) - repaid;
      cash -= repaid;
      // Emergency borrowing is repaid first.
      if ((state.emergency[b] as number) > 0) state.emergency[b] = Math.max(0, Math.min((state.emergency[b] as number) - repaid, state.sheet[plug] as number));
      const invested = cash - target;
      if (invested > 0) {
        for (let q = 0; q < Q; q++) {
          const bought = invested * (mix[b * Q + q] as number);
          if (!(bought > 0)) continue;
          const into = (state.securities[b * Q + q] as number) + bought;
          state.securitiesYield[b * Q + q] = ((state.securities[b * Q + q] as number) * (state.securitiesYield[b * Q + q] as number) + bought * (purchaseYield[q] as number)) / into;
          state.securities[b * Q + q] = into;
        }
        cash = target;
      }
    } else if (cash < floor) {
      // Borrowed cash adds to assets too: enough is borrowed that cash is the floor share of the larger total.
      borrowed = (floor - cash) / (1 - behavior.cash.floorShareOfAssets);
      state.sheet[plug] = (state.sheet[plug] as number) + borrowed;
      cash += borrowed;
    }
    // Its waterfall (08 §7.3): what it owes beyond what its lines and its collateral would raise is emergency borrowing. Reckoned for a bank that has just borrowed, already owes some,
    // or was short of capital at the last month end and owes on its borrowing line: a month it owes at the window on secondary credit counts against the most it may (6.6.6).
    if (runs && (cash - (state.sheet[cashAt] as number) > 0 || (state.emergency[b] as number) > 0 || ((state.category[b] as number) > 0 && (state.sheet[plug] as number) > 0))) {
      let owed = 0;
      for (const line of sheet.borrowings) owed += Math.max(0, state.sheet[at + line] as number);
      const room = runs.room(state, b, assetsNow + (cash - (state.sheet[cashAt] as number)), env.facility === true);
      const beyond = Math.max(0, owed - room.room);
      state.emergency[b] = Math.min(beyond, state.sheet[plug] as number);
      if (room.limited && owed > room.lines) state.windowMonths[b] = (state.windowMonths[b] as number) | 1;
    }
    state.sheet[cashAt] = cash;

    // The debt security lines keep their mix and take the buckets' total.
    let debtAfter = 0;
    for (let q = 0; q < Q; q++) debtAfter += state.securities[b * Q + q] as number;
    if (debtBefore > 0) {
      const factor = debtAfter / debtBefore;
      for (const line of sheet.debtSecurities) state.sheet[at + line] = (state.sheet[at + line] as number) * factor;
    } else if (debtAfter > 0) state.sheet[at + (sheet.debtSecurities[0] as number)] = debtAfter;
    // What rounding left between the lines and the buckets goes to the largest line.
    let lines = 0;
    let largest = sheet.debtSecurities[0] as number;
    for (const line of sheet.debtSecurities) {
      lines += state.sheet[at + line] as number;
      if ((state.sheet[at + line] as number) > (state.sheet[at + largest] as number)) largest = line;
    }
    state.sheet[at + largest] = (state.sheet[at + largest] as number) + (debtAfter - lines);

    return { interestIncome, interestExpense, fees, spent, provision, tax, dividends, net, cash, debtAfter, due, borrowed };
  }

  function projectFunding(state: IndustryState, env: IndustryMonthEnv, b: number): IndustryFunding {
    if (!runs) throw new Error('Industry funding requires regulatory inputs');
    // Temporary working space is one bank, independent of panel size.
    const at = b * L, start = b * Q;
    const lines = state.sheet.slice(at, at + L);
    const securities = state.securities.slice(start, start + Q);
    const yields = state.securitiesYield.slice(start, start + Q);
    const emergency = Number(state.emergency[b]), months = Number(state.windowMonths[b]);
    try {
      const { tax, dividends, cash, borrowed } = fundBank(state, env, b);
      const capital = runs.capital.measure(state, b);
      const owed = sheet.borrowings.reduce((sum, line) => sum + Math.max(0, Number(state.sheet[at + line])), 0);
      // Read pledged room on the actual closing mix, after maturities.
      const capacity = runs.capacity(state, b, capital.totalAssets, env.facility === true);
      return { capital, tax, dividends, cash, borrowed, owed, capacity, emergency: Number(state.emergency[b]) };
    } finally {
      state.sheet.set(lines, at);
      state.securities.set(securities, start);
      state.securitiesYield.set(yields, start);
      state.emergency[b] = emergency;
      state.windowMonths[b] = months;
    }
  }

  function close(state: IndustryState, env: IndustryMonthEnv): IndustryFlows {
    let reportedPeak = false;
    const results = state.results;
    const slot = state.resultsAt;
    for (let b = 0; b < n; b++) {
      if ((state.closed[b] as number) >= 0) continue;
      const at = b * L;
      const other = earningOther[b] as number;
      const { interestIncome, interestExpense, fees, spent, provision, tax, dividends, net, cash, debtAfter, due } =
        fundBank(state, env, b);
      // The month's results.
      let earning = other + debtAfter + cash;
      for (const book of books) earning += state.sheet[at + book.line] as number;
      let assetsEnd = 0;
      for (let line = 0; line < L; line++) assetsEnd += (sheet.assetSign[line] as number) * (state.sheet[at + line] as number);
      const out = (slot * n + b) * R;
      results[out + RESULT_AT.interestIncome] = interestIncome;
      results[out + RESULT_AT.interestExpense] = interestExpense;
      results[out + RESULT_AT.noninterestIncome] = fees;
      results[out + RESULT_AT.noninterestExpense] = spent;
      results[out + RESULT_AT.incomeTax] = tax;
      results[out + RESULT_AT.netIncome] = net;
      results[out + RESULT_AT.dividends] = dividends;
      results[out + RESULT_AT.assets] = assetsEnd;
      results[out + RESULT_AT.earningAssets] = earning;
      const trace = detail?.[b];
      if (observe && trace) {
        const { deposits, loanIncome, securityIncome, cashIncome, otherIncome, depositCost, timeCost, special, business } = trace;
        let time = 0;
        let nib = 0;
        let equity = 0;
        let borrowing = 0;
        for (const entry of sheet.deposits) {
          if (entry.type === 'time') time += state.sheet[at + entry.line] as number;
          if (entry.type === 'nib') nib += state.sheet[at + entry.line] as number;
        }
        for (const line of sheet.equity) equity += state.sheet[at + line] as number;
        for (const line of sheet.borrowings) borrowing += state.sheet[at + line] as number;
        const multiple = reportedPeak ? 0 : Math.max(...credit.outlook);
        observe({ ...(!reportedPeak && { peak: { book: credit.outlook.indexOf(multiple), multiple } }),
          bank: b, nco: creditClose[b] as number, reserveChange: creditClose[n + b] as number, loans: earning - other - debtAfter - cash, securities: debtAfter, cash, other,
          deposits, time, nib, equity, borrowing, loanIncome, securityIncome, cashIncome,
          otherIncome, depositCost, timeCost, borrowingCost: interestExpense - depositCost, maturing: due, special,
          assets: assetsEnd, earning, fees, ...(business && { business }), expense: spent, provision, tax, dividends, net });
        reportedPeak = true;
      }
    }
    state.resultsAt = (slot + 1) % RESULT_MONTHS;
    return { depositFactor, loanFactor };
  }

  function begin(state: IndustryState, env: IndustryMonthEnv, openingAcl?: Float64Array, sources?: LoanSources): OpenIndustryMonth {
    if (pending) throw new Error('Industry month already in progress');
    if (!ranOff) runOff(state, env);
    const slot = state.resultsAt;
    if (ranOff !== state || runoffSlot !== slot) throw new Error('Industry runoff belongs to another month');
    ranOff = null;
    const before = sources && traceLoanSources(model, state, sources);
    lend(state, env);
    const traced = before?.(volume);
    const fundingOf = (bank: number) => tick.funding(state, bank);

    let settled = false;
    // What the settlement wrote over, in order: where, and what was there.
    let undo: (() => void)[] = [];
    let written: { [at: number]: number }[] = [], places: number[] = [], priors: number[] = [];
    function put(array: { [at: number]: number }, at: number, value: number) {
      written.push(array);
      places.push(at);
      priors.push(Number(array[at]));
      array[at] = value;
    }
    function forget() {
      undo = [];
      written = [];
      places = [];
      priors = [];
    }
    let phase: 'lent' | 'busy' | 'accrued' = 'lent';
    function check(current: IndustryState, expected: 'lent' | 'accrued') {
      if (pending !== tick || state !== current || state.resultsAt !== slot || phase !== expected) throw new Error('Invalid industry month continuation');
    }
    const tick: OpenIndustryMonth = {
      accrue(current) {
        check(current, 'lent');
        phase = 'busy';
        try {
          accrue(current, env);
          phase = 'accrued';
        } catch (error) {
          pending = null;
          throw error;
        }
      },
      balances(bank) {
        check(state, 'accrued');
        if (!Number.isInteger(bank) || bank < 0 || bank >= n || (state.closed[bank] as number) >= 0) throw new RangeError('Invalid open bank');
        const margin = (income[bank] as number) - (expense[bank] as number);
        const fees = feeIncome[bank] as number;
        const spent = costsOf[bank] as number;
        const cash = (state.sheet[bank * L + sheet.cash] as number) + (margin + fees - spent);
        const pretax = margin - (provisionOf[bank] as number) + fees - spent;
        return { cash, pretax, maturing: maturing[bank] as number };
      },
      funding(current, bank) {
        check(current, 'accrued');
        if (!Number.isInteger(bank) || bank < 0 || bank >= n || current.closed[bank] !== -1)
          throw new RangeError('Invalid open bank');
        phase = 'busy';
        try {
          return projectFunding(current, env, bank);
        } finally {
          phase = 'accrued';
        }
      },
      deliver(current, claims) {
        check(current, 'accrued');
        if (settled || !traced) throw new Error('Missing cleared loan sources');
        return traced.deliver(claims, fundingOf);
      },
      rebid(current, matches) {
        check(current, 'accrued');
        if (settled || !traced) throw new Error('Missing cleared loan sources');
        traced.replace(matches);
      },
      unsettle(current) {
        check(current, 'accrued');
        if (!settled) throw new Error('No industry settlement to take back');
        for (let i = written.length - 1; i >= 0; i--) (written[i] as { [at: number]: number })[places[i] as number] = priors[i] as number;
        for (const back of undo.reverse()) back();
        forget();
        settled = false;
      },
      settle(current, order) {
        check(current, 'accrued');
        if (settled || !openingAcl) throw new Error('Industry loans already settled');
        const { reductions, transfers, journal, matched, issued, serviced, sales, servicing, moves } = prepareSettlement(model, state,
          order, volume, (bank) => tick.balances(bank).cash, true, traced?.verify(order, fundingOf));
        // Recompute one month's ACL target from the opening allowance,
        // never a second month's adjustment on the new ownership.
        const reserves = journal.map(({ bp, gross, book }) => {
          const held = Number(openingAcl[bp]);
          const after = held + bookProvision(held, 0, Math.max(0, gross), Number(state.allowanceRate[bp]),
            Number(credit.outlook[book]), behavior.credit);
          if (!(after >= 0 && Number.isFinite(after))) throw new RangeError('Invalid matched allowance');
          return after;
        });
        const held = state.matched;
        forget();
        undo.push(() => {
          if (held) state.matched = held;
          else delete state.matched;
        });
        for (const { at, after } of transfers) put(state.sheet, at, after);
        const span = funding?.property?.months;
        if (span && transfers.length) {
          if (!state.titledProperty) undo.push(() => { delete state.titledProperty; });
          const property = state.titledProperty ??= new Float64Array(n * span);
          // In equal parts over the months to come, to the cent.
          for (const { bank, value } of transfers) for (let k = 0, gone = 0; k < span; k++) {
            const by = Math.floor((value * (k + 1)) / span);
            put(property, bank * span + k, Number(property[bank * span + k]) + by - gone);
            gone = by;
          }
        }
        for (const { cell, after } of reductions) put(state.loans.balance, cell, after);
        journal.forEach(({ bank, book, bp, line, carrying, nco, interest, fees, cash }, i) => {
          const at = bank * L, out = (slot * n + bank) * R;
          const reserve = Number(reserves[i]), change = reserve - Number(state.allowance[bp]);
          put(state.sheet, line, carrying);
          put(state.allowance, bp, reserve);
          put(state.sheet, at + sheet.allowance, Number(state.sheet[at + sheet.allowance]) + change);
          put(provisionOf, bank, Number(provisionOf[bank]) + change + nco / 100);
          put(state.results, out + RESULT_AT.provision, Number(provisionOf[bank]));
          put(state.bookChargeOffs, book, Number(state.bookChargeOffs[book]) + nco / 100);
          const lost = Number(creditClose[bank]) + nco / 100;
          put(state.results, out + RESULT_AT.chargeOffs, lost);
          put(creditClose, bank, lost);
          if (observe) put(creditClose, n + bank, Number(creditClose[n + bank]) + change);
          const trace = detail?.[bank];
          if (trace) {
            const { loanIncome } = trace;
            undo.push(() => { trace.loanIncome = loanIncome; });
            trace.loanIncome += interest / 100;
          }
          put(income, bank, Number(income[bank]) + interest / 100);
          put(feeIncome, bank, Number(feeIncome[bank]) + fees / 100);
          // balances and close add both income lines. Exclude them here
          // so a realization or noncash accretion never creates extra cash.
          put(state.sheet, at + sheet.cash, Number(state.sheet[at + sheet.cash]) + (cash - interest - fees) / 100);
        });
        if (matched.rights.length) state.matched = matched;
        else if (state.matched) delete state.matched;
        settled = true;
        return { issued, serviced, journal, ...(sales && { sales }), ...(servicing && { servicing }), ...(moves && { moves }) };
      },
      close(current) {
        check(current, 'accrued');
        if (state.matched && !settled) throw new Error('Outstanding industry receipts');
        phase = 'busy';
        try {
          return close(current, env);
        } finally {
          pending = null;
        }
      },
      discard() {
        if (pending !== tick || phase === 'busy') throw new Error('Invalid industry month continuation');
        pending = null;
      },
    };
    pending = tick;
    return tick;
  }

  function open(state: IndustryState, env: IndustryMonthEnv, sources?: LoanSources): OpenIndustryMonth {
    // Freeze the inputs needed after originations. Clearing reuses its arrays.
    const { rates, depositLineFactor, fiduciary } = env;
    const replacements = new Map<number, Replacement>();
    if (fiduciary) for (let b = 0; b < n; b++) {
      const row = fiduciary.get(b);
      if (row) replacements.set(b, { ...row });
    }
    return begin(state, {
      ...env, rates: { ...rates, curveMonths: [...rates.curveMonths], curveYields: [...rates.curveYields] },
      ...(depositLineFactor && { depositLineFactor: Float64Array.from(depositLineFactor) }),
      ...(fiduciary && { fiduciary: replacements }),
    }, state.allowance.slice(), sources);
  }

  function resolve(state: IndustryState, env: IndustryMonthEnv): IndustryFlows {
    if (state.matched) throw new Error('Outstanding industry loans require open books');
    const tick = begin(state, env);
    tick.accrue(state);
    return tick.close(state);
  }

  return { decide, runOff, open, resolve, runs, brokeredLeaving, payoutHeld, costs, concentration, businesses };
}

/** The filed coverage follows a share of the capped outlook (6.13.6).
 * A gradual adjustment cannot leave more funded ACL than remaining
 * principal. Release even the last dollar when the book runs off. */
export function bookProvision(held: number, lost: number, after: number, rate: number, outlook: number,
  settings: IndustryModel['config']['behavior']['credit']): number {
  const target = rate * after * Math.max(0, 1 + settings.allowanceShare * (Math.min(settings.allowanceOutlookMost, outlook) - 1));
  const provided = lost + settings.allowanceAdjustmentPerMonth * (target - held);
  return Math.max(lost - held, Math.min(provided, lost - held + after));
}
