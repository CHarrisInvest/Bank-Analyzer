import type {SbaPosition} from '@denovo/config';
/**
 * The player bank's loans: quarterly vintages by product and credit tier, in integer cents
 * (07_lending_and_credit.md §6). Every change to a balance posts to the ledger in the same call,
 * so the cohorts and the ledger cannot drift apart.
 *
 * Month order: beginLoanMonth, advancePipeline, originateLoans, runOffLoans, assessLoans,
 * sellFromPortfolio, holdPropertyTaken, chargeOffLoans, provideForLoans, accrueLoanInterest;
 * closeLoanQuarter at a quarter end.
 *
 * What a rate does over a loan's life (07_lending_and_credit.md §5) happens at the start of a
 * quarter, when the vintages roll: fixed rates that reset and hybrids past their fixed years
 * take the quarter's rate, and balloons come due.
 */
import { credit, debit, openPeriod, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { createBookConditions, ordinaryConditions, type BookConditions } from '../credit/conditions';
import { addLifetimeLosses, createAllowanceForecast, createAllowanceWork, ordinaryForecast, type AllowanceForecast } from '../credit/allowance';
import { collectRecoveries, createDelinquencyFlows, recoveryDue, scheduleRecoveries, stepDelinquency } from '../credit/delinquency';
import type { StruckBook } from '../credit/workout';
import { drawCommitments } from '../credit/draws';
import type { Rng } from '../core/rng';
import type { LedSources } from '../businesses/led-settlement';
import { verifyPrimary } from '../industry/matched-book';
import { retainedBalances } from '../industry/retained-parts';
import { actOnLoans, cellOf, createActionResults, createMaterialBook, loansApart, matureMaterial, moveWithCohorts, participatedOut, PAYING, payingAt, payingCellsRead, serviced, stepMaterial, type ActionResults, type LoanAction, type MaterialBook, type MaterialSettings } from './material';
import { createArrearsMonth, missInterest, type ArrearsMonth } from './arrears';
import { closeDraws, commitmentIn, openDraws, ownDraws, setShare } from './commitments';
import { beginSalesMonth, createSalesBook, noteDiscount, poolPrice, type SaleMarket, type SalesBook } from './sales';
import { createLossRates, growCollateral, lossRates, type LossRates } from '../credit/losses';
import { beginWorkoutMonth, createWorkoutBook, defaultWorkoutSettings, holdProperty, inForeclosure, ordinaryPace, postForeclosures, settleWorkouts, workoutOf, type ForeclosurePace, type PropertyAction, type TakenLoan, type WorkoutBook, type WorkoutSettings } from './workouts';
import { LATE, LATE_SLOTS, lateIn, createLoanFlows, createLoanGrid, createLoanProductParams, type LoanFlows, type LoanGrid, type LoanProductParams, type OriginationTerms, type VintageRules } from '../kernels/loan-grid';
import { accrueOnAverage, beginMonth, loanTotals, matureBalloons, originate, performingWeighted, reprice, rollVintages, runoff, setRatesAgain, type CellPayments } from '../kernels/loan-kernels';
import type { PlayerMatchedBook } from './matched-book';
import type { Catalog } from './catalog';
import { benchmarkRate, type MarketRates } from './market-rates';

const QUARTERS_PER_YEAR = 4;

export interface LoanBook {
  /** Product totals of purchased rights outside the ordinary credit grid. */
  matched?: PlayerMatchedBook;
  equipment?:{investment:number;acl:number;late:number;feeBasis:number;positions:{amount:number;rate:number;months:number;residual:number}[]};
  grid: LoanGrid;
  flows: LoanFlows;
  /** Allowance for credit losses by product, cents. */
  allowance: Float64Array;
  /** Interest earned but not yet collected, by product, cents. */
  accrued: Float64Array;
  /** Unearned origination fees and retained loan discounts, by product, cents. */
  deferredFees: Float64Array;
  /** Paying balance × coupon by product at the start of the month. */
  weightedBegin: Float64Array;
  /** This month's charge-offs (principal taken off the books), provision (for loans and for unfunded commitments together) and interest by product, cents. */
  chargedOff: Float64Array;
  provision: Float64Array;
  interest: Float64Array;
  /** Working arrays, by product. */
  weightedEnd: Float64Array;
  work: Float64Array;
  /** This month, by product, cents: recoveries on loans charged off earlier, cash from collateral sold, interest paid by loans that caught up, and the part of `provision` that is for unfunded commitments. */
  recovered: Float64Array;
  liquidated: Float64Array;
  curedInterest: Float64Array;
  /** What loans behind have missed of their interest, as the month opened, and what it added, collected and gave up (`arrears.ts`). */
  arrears: ArrearsMonth;
  provisionUnfunded: Float64Array;
  /** The allowance by product at the start of the month: with the month's provision, charge-offs and recoveries it gives the allowance at the end. */
  allowanceBegin: Float64Array;
  /** The reserve for expected losses on what borrowers may yet draw on their lines, by product, cents: a liability. */
  unfunded: Float64Array;
  /** What is expected back on loans charged off whole, by product and month due (the first is due next), cents. */
  recoveries: Float64Array;
  /**
   * Each vintage's losses through its life: product × vintage × quarter of age, the share of
   * what was lent in the vintage (all tiers) that had been lost by the end of that quarter.
   * Vintage v is the one made v quarters ago; filled at each quarter end up to its age.
   */
  vintages: Float32Array;
  /** Loans approved and not yet closed (07_lending_and_credit.md §4). */
  pipeline: Pipeline;
  /** This month's funnel by product × tier row, cents: applications, approvals, and approvals taken up. */
  applied: Float64Array;
  approved: Float64Array;
  booked: Float64Array;
  /** This month, by product, cents: loans that waited for the bank to have room to close them and went elsewhere. */
  waitedOut: Float64Array;
  /** This month, by kind of loan in the order of `catalog.families`, cents: what was ready to close, whether or not the bank's lenders had room for it; what lenders are hired for (`game/staffing.ts`). */
  ready: Float64Array;
  /** Per product: what borrowers drew on their commitments this month, cents; below zero where lines were paid down. */
  drawn: Float64Array;
  /** The loans kept one by one (07 §10): records of single loans, each a slice of its cohort in the grid. */
  material: MaterialBook;
  sba?: SbaPosition[];
  /** Within a month: what borrowers of guaranteed loans kept with their cohorts paid on catching up, by cell. Read and removed as their investors are paid (`businesses/sba.ts`); never in a saved game. */
  guaranteedPaid?: Map<number, number>;
  /** Foreclosures under way, property taken in foreclosure, and how often modified loans fail again (07 §8.3, §8.4). */
  workouts: WorkoutBook;
  /** Loans held for sale, the month's sales, and fees paid to partners and not yet expensed (07 §11, §14). */
  sales: SalesBook;
  /** The index the floating part of loans on fixed-rate products follows, as it stood when their rates were last set; -1 before the first month. */
  floatIndex: number;
  /** This month, by product, cents: what borrowers paid for repaying early (07 §3.3). */
  penaltyFees: Float64Array;
}

/**
 * Loans approved and taken up, waiting to close. For each product × tier row, `slots` figures:
 * first the loans due in 0 months, 1 month and so on to the longest closing time, then those
 * that were due and have waited one month, two, to the most a borrower will wait. Rates and
 * terms are those of the month each loan was approved, weighted by volume.
 */
export interface Pipeline {
  volume: Float64Array;
  coupon: Float64Array;
  spread: Float64Array;
  risk: Float64Array;
  severity: Float64Array;
  /** How the loans are written (see `LoanPlan`). */
  amort: Float64Array;
  floor: Float64Array;
  floating: Float64Array;
  penalty: Float64Array;
}

/** The figures a loan carries from its approval to its closing, each weighted by volume. */
const CARRIED = ['coupon', 'spread', 'risk', 'severity', 'amort', 'floor', 'floating', 'penalty'] as const;
type Carried = Readonly<Record<(typeof CARRIED)[number], ArrayLike<number>>>;

/** What closes in a month, per row: what `originateLoans` books. */
export interface Closings {
  readonly volume: Float64Array;
  readonly coupon: Float64Array;
  readonly spread: Float64Array;
  readonly risk: Float64Array;
  readonly severity: Float64Array;
  readonly amort: Float64Array;
  readonly floor: Float64Array;
  readonly floating: Float64Array;
  readonly penalty: Float64Array;
}

export function createClosings(catalog: Catalog): Closings {
  const rows = catalog.loans.length * catalog.tiers;
  const amort = new Float64Array(rows);
  for (let row = 0; row < rows; row++) amort[row] = catalog.loanTermMonths[(row / catalog.tiers) | 0] as number;
  return { volume: new Float64Array(rows), coupon: new Float64Array(rows), spread: new Float64Array(rows), risk: new Float64Array(rows), severity: new Float64Array(rows).fill(1), amort, floor: new Float64Array(rows), floating: new Float64Array(rows), penalty: new Float64Array(rows) };
}

/** Joins `more` cents of loans as a product has them (a partner's, a part bought) to a row of the month's closings: only the rate, the risk and what a default loses are the caller's to blend. */
export function joinAsProduct(catalog: Catalog, closing: Closings, row: number, more: number): void {
  const total = (closing.volume[row] as number) + more;
  if (!(total > 0)) return;
  const w = more / total;
  closing.amort[row] = (closing.amort[row] as number) + ((catalog.loanTermMonths[(row / catalog.tiers) | 0] as number) - (closing.amort[row] as number)) * w;
  closing.floor[row] = (closing.floor[row] as number) * (1 - w);
  closing.floating[row] = (closing.floating[row] as number) * (1 - w);
  closing.penalty[row] = (closing.penalty[row] as number) * (1 - w);
}

export function createLoanBook(catalog: Catalog): LoanBook {
  const products = catalog.loans.length;
  const grid = createLoanGrid({
    banks: 1,
    products,
    tiers: catalog.tiers,
    scheme: { kind: 'vintage', quarters: catalog.config.cohorts.playerVintageQuarters },
    quantized: true,
  });
  const perProduct = () => new Float64Array(products);
  const quarters = catalog.config.cohorts.playerVintageQuarters;
  const rows = products * catalog.tiers;
  const waiting = () => new Float64Array(rows * catalog.pipelineSlots);
  return {
    grid,
    flows: createLoanFlows(grid),
    allowance: perProduct(),
    accrued: perProduct(),
    deferredFees: perProduct(),
    weightedBegin: perProduct(),
    chargedOff: perProduct(),
    provision: perProduct(),
    interest: perProduct(),
    weightedEnd: perProduct(),
    work: perProduct(),
    recovered: perProduct(),
    liquidated: perProduct(),
    curedInterest: perProduct(),
    arrears: createArrearsMonth(products),
    provisionUnfunded: perProduct(),
    allowanceBegin: perProduct(),
    unfunded: perProduct(),
    recoveries: new Float64Array(products * catalog.config.credit.recoveries.toMonth),
    vintages: new Float32Array(products * quarters * quarters),
    pipeline: { volume: waiting(), coupon: waiting(), spread: waiting(), risk: waiting(), severity: waiting(), amort: waiting(), floor: waiting(), floating: waiting(), penalty: waiting() },
    applied: new Float64Array(rows),
    approved: new Float64Array(rows),
    booked: new Float64Array(rows),
    waitedOut: perProduct(),
    ready: new Float64Array(catalog.families.length),
    drawn: perProduct(),
    material: createMaterialBook(products),
    workouts: createWorkoutBook(products),
    sales: createSalesBook(products),
    floatIndex: -1,
    penaltyFees: perProduct(),
  };
}

/** This month's kernel inputs by product, with how each product's rates and terms change over a loan's life. */
export interface BankLoanParams extends LoanProductParams {
  readonly rules: VintageRules;
  /** This month's value of the index the floating part of a loan on a fixed-rate product follows. */
  readonly floatIndex: number;
}

export function loanParams(catalog: Catalog, rates: MarketRates): BankLoanParams {
  const params = createLoanProductParams(catalog.loans.length);
  const rules: VintageRules = { ...catalog.loanRules, resetIndex: new Float64Array(catalog.loans.length) };
  catalog.loans.forEach((p, i) => {
    params.floating[i] = p.rate.type === 'floating' ? 1 : 0;
    params.indexRate[i] = benchmarkRate(rates, p.rate.benchmark);
    params.floorRate[i] = p.rate.floor ?? 0;
    params.smm[i] = catalog.loanSmm[i] as number;
    params.interestOnlyBuckets[i] = catalog.loanInterestOnlyQuarters[i] as number;
    // A hybrid adjusts to its own index; a fixed rate that resets, to the benchmark it was priced off.
    rules.resetIndex[i] = benchmarkRate(rates, p.rate.adjusts?.benchmark ?? p.rate.benchmark);
  });
  return { ...params, rules, floatIndex: benchmarkRate(rates, catalog.loanFloatingIndex) };
}

/** What the bank quotes this month, per product × tier row: the rate a balloon refinanced with it takes. */
export interface LoanQuotes {
  readonly coupon: Float64Array;
  readonly spread: Float64Array;
}

function sum(values: Float64Array): number {
  let total = 0;
  for (let i = 0; i < values.length; i++) total += values[i] as number;
  return total;
}

/**
 * Start of the month: borrowers pay last month's interest and floating rates reset. At a
 * quarter start the vintages roll, rates that have come up for setting are set, and balloons
 * come due: the share refinanced with the bank takes `quotes`, the rest is paid off. Without
 * `quotes` a balloon is paid off whole.
 */
export function beginLoanMonth(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, quarterStart: boolean, params: BankLoanParams, quotes?: LoanQuotes): void {
  const collected = sum(book.accrued);
  post(catalog.chart, ledger, {
    period,
    phase: 'runoff',
    source: 'loans.interestCollected',
    lines: [debit(catalog.roles.cash, cents(collected)), credit(catalog.roles.accruedInterestReceivable, cents(collected))],
  });
  book.accrued.fill(0);
  book.chargedOff.fill(0);
  if (book.matched) {
    if (!book.matched.rights) delete book.matched;
    else for (const m of book.matched.products) m.loss = 0;
  }
  book.provision.fill(0);
  book.interest.fill(0);
  // Roll the calendar before individual workouts schedule new recoveries.
  // Their cash still posts with all other recoveries in the credit phase.
  collectRecoveries(catalog.credit, book.recoveries, book.recovered);
  book.liquidated.fill(0);
  book.curedInterest.fill(0);
  book.provisionUnfunded.fill(0);
  book.penaltyFees.fill(0);
  book.allowanceBegin.set(book.allowance);
  book.material.month = { participated: 0, overLimit: 0, reviews: 0, seriouslyLate: 0, chargedOff: 0, left: 0 };
  beginWorkoutMonth(book.workouts);
  beginSalesMonth(book.sales);
  beginMonth(book.grid, book.flows);
  if (quarterStart) {
    rollVintages(book.grid);
    // Each vintage's record of losses moves with it; the new quarter's starts empty.
    const quarters = book.grid.buckets - 1;
    for (let p = 0; p < book.grid.products; p++) {
      const start = p * quarters * quarters;
      book.vintages.copyWithin(start + quarters, start, start + (quarters - 1) * quarters);
      book.vintages.fill(0, start, start + quarters);
    }
    setRatesAgain(book.grid, params.rules, params, params.floatIndex);
    const rules = quotes ? params.rules : { ...params.rules, refinancedShare: new Float64Array(catalog.loans.length) };
    const draws = openDraws(book.grid, book.material, 1);
    matureBalloons(book.grid, rules, quotes?.coupon ?? book.work, quotes?.spread ?? book.work, book.flows);
    // The loans kept one by one are a quarter older too: those that came due are renewed with the rest, or let go.
    const let_ = matureMaterial(catalog, book.grid, book.material, rules.refinancedShare, new Float64Array(catalog.loans.length));
    for (let i = 0; i < let_.length; i++) book.flows.matured[i] = (book.flows.matured[i] as number) + (let_[i] as number);
    closeDraws(book.grid, book.material, draws);
    const lines: PostingLine[] = [];
    let paidOff = 0;
    catalog.loans.forEach((p, i) => {
      const matured = book.flows.matured[i] as number;
      if (!(matured > 0)) return;
      lines.push(credit(p.ledger.balance, cents(matured), { product: p.id, kind: 'matured' }));
      paidOff += matured;
    });
    if (paidOff > 0) post(catalog.chart, ledger, { period, phase: 'runoff', source: 'loans.matured', lines: [...lines, debit(catalog.roles.cash, cents(paidOff))] });
  }
  // The floating part of loans on fixed-rate products moves by what its index has moved since rates were last set.
  reprice(book.grid, params, book.floatIndex < 0 ? 0 : params.floatIndex - book.floatIndex);
  book.floatIndex = params.floatIndex;
  performingWeighted(book.grid, book.weightedBegin);
  missInterest(book.grid, book.material, book.arrears, true);
}

/**
 * Loans on modified terms are repaid with their cohort, in the same proportion: `before` and
 * `after` are the paying part of each cohort (`payingAt`) on either side of the month's payments. Draws do not add to them.
 */
function repayModified(grid: LoanGrid, cells: readonly number[], before: ArrayLike<number>, after: ArrayLike<number>): void {
  const { modified } = grid;
  if (!modified) return;
  // Neither runoff nor draws introduce new modifications between the reads.
  for (const cell of cells) {
    const eased = modified[cell] as number;
    if (eased === 0) continue;
    const was = before[cell] as number;
    const now = after[cell] as number;
    if (now < was) modified[cell] = was > 0 ? Math.max(0, Math.min(now, Math.floor((eased * now) / was))) : 0;
  }
}

/** Adds `volume` to one slot of a pipeline at the rate and terms `from` has at position `source`, weighing each by volume. */
export function intoPipeline(pipe: Pipeline, at: number, volume: number, from: Carried, source: number): void {
  const total = (pipe.volume[at] as number) + volume;
  if (!(total > 0)) return;
  const w = volume / total;
  for (const key of CARRIED) pipe[key][at] = (pipe[key][at] as number) + ((from[key][source] as number) - (pipe[key][at] as number)) * w;
  pipe.volume[at] = total;
}

function emptySlot(pipe: Pipeline, at: number): void {
  pipe.volume[at] = 0;
  for (const key of CARRIED) pipe[key][at] = 0;
}

/**
 * A month of the pipeline (07_lending_and_credit.md §4). The month's approvals that were taken
 * up (`plan`) join it, to close when their kind of loan closes; loans whose time has come
 * close, into `closing`, as far as the bank's offices can close them. `capacity` is what they
 * can close in a month by kind of loan, cents. Loans that cannot be closed wait, some of them
 * going elsewhere each month, and all of them after the longest a borrower will wait. A loan
 * closes at the rate it was approved at, but for a floating rate, which is the month's.
 */
export function advancePipeline(catalog: Catalog, book: LoanBook, plan: Closings & { readonly applications: Float64Array; readonly approved: Float64Array }, capacity: ArrayLike<number>, params: BankLoanParams, closing: Closings, expiringProduct?: number, delegatedProduct?:number): void {
  const pipe = book.pipeline;
  const { tiers } = catalog;
  const slots = catalog.pipelineSlots;
  const due = catalog.pipelineDue;
  const patience = slots - due;
  const { falloutPerMonth } = catalog.config.funnel.pipeline;
  const rows = catalog.loans.length * tiers;
  book.applied.set(plan.applications);
  book.approved.set(plan.approved);
  book.booked.set(plan.volume);
  book.waitedOut.fill(0);
  const wanted = new Float64Array(catalog.families.length);
  for (let row = 0; row < rows; row++) {
    const p = (row / tiers) | 0;
    const base = row * slots;
    // A month nearer: what was due next month is due now. Nothing is left in the first slot from last month: it closed or began to wait.
    for (let s = 1; s < due; s++) {
      const held = pipe.volume[base + s] as number;
      if (held > 0) intoPipeline(pipe, base + s - 1, held, pipe, base + s);
      emptySlot(pipe, base + s);
    }
    const taken = plan.volume[row] as number;
    if (taken > 0) intoPipeline(pipe, base + (p===delegatedProduct?0:catalog.loanClosingMonths[p] as number), taken, plan, row);
    let ready = pipe.volume[base] as number;
    for (let s = due; s < slots; s++) ready += pipe.volume[base + s] as number;
    const family = catalog.loanFamily[p] as number;
    wanted[family] = (wanted[family] as number) + ready;
  }
  book.ready.set(wanted);
  for (let row = 0; row < rows; row++) {
    const p = (row / tiers) | 0;
    const base = row * slots;
    const family = catalog.loanFamily[p] as number;
    const room = capacity[family] as number;
    const share = (wanted[family] as number) > room ? room / (wanted[family] as number) : 1;
    let volume = 0;
    let coupon = 0;
    let spread = 0;
    let risk = 0;
    let severity = 0;
    let amort = 0;
    let floor = 0;
    let floating = 0;
    let penalty = 0;
    let gone = 0;
    // Those that have waited longest first, so that each can move a month on without meeting the next.
    for (let w = patience; w >= 0; w--) {
      const at = w === 0 ? base : base + due + w - 1;
      const held = pipe.volume[at] as number;
      if (!(held > 0)) continue;
      const closes = share >= 1 ? held : Math.floor(held * share);
      if (closes > 0) {
        volume += closes;
        coupon += closes * (pipe.coupon[at] as number);
        spread += closes * (pipe.spread[at] as number);
        risk += closes * (pipe.risk[at] as number);
        severity += closes * (pipe.severity[at] as number);
        amort += closes * (pipe.amort[at] as number);
        floor += closes * (pipe.floor[at] as number);
        floating += closes * (pipe.floating[at] as number);
        penalty += closes * (pipe.penalty[at] as number);
      }
      const rest = held - closes;
      if (rest > 0) {
        const stays = p!==expiringProduct && w < patience ? roundHalfAway(rest * (1 - falloutPerMonth)) : 0;
        if (stays > 0) intoPipeline(pipe, base + due + w, stays, pipe, at);
        gone += rest - stays;
      }
      emptySlot(pipe, at);
    }
    closing.volume[row] = volume;
    closing.spread[row] = volume > 0 ? spread / volume : 0;
    closing.risk[row] = volume > 0 ? risk / volume : 0;
    closing.severity[row] = volume > 0 ? severity / volume : 1;
    // Whole months, however the loans that close together were written.
    closing.amort[row] = volume > 0 ? Math.round(amort / volume) : (catalog.loanTermMonths[p] as number);
    closing.floor[row] = volume > 0 ? floor / volume : 0;
    closing.floating[row] = volume > 0 ? floating / volume : 0;
    closing.penalty[row] = volume > 0 ? penalty / volume : 0;
    closing.coupon[row] = volume > 0 ? (params.floating[p] === 1 ? Math.max(params.floorRate[p] as number, closing.floor[row] as number, (params.indexRate[p] as number) + (closing.spread[row] as number)) : coupon / volume) : 0;
    book.waitedOut[p] = (book.waitedOut[p] as number) + gone;
  }
}

/**
 * Books new loans. `volume` (cents) and `coupon` are per product × tier row. The upfront fee is
 * taken out of the cash lent and carried as not yet earned: it comes into interest income over
 * the loan's life (06_entities_accounting_reporting.md §2.3). `terms` is what the standards and
 * pricing the loans are made on do to their credit; ordinary standards at the market's rate when
 * left out.
 */
export function originateLoans(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, volume: Float64Array, coupon: Float64Array, spread: Float64Array, terms?: OriginationTerms): void {
  for (let row = 0; row < volume.length; row++) {
    const v = volume[row] as number;
    if (!Number.isSafeInteger(v) || v < 0) throw new RangeError(`loan volume must be a non-negative whole number of cents, got ${v}`);
  }
  // A commitment drawn over months lends its first part the day it closes; a line, what its borrowers draw at once.
  const { useAtClosing, drawMonths } = catalog.credit;
  let lent = volume;
  const closed: { cell: number; commitment: number }[] = [];
  for (let row = 0; row < volume.length; row++) {
    const p = (row / catalog.tiers) | 0;
    if ((drawMonths[p] as number) > 0 && (volume[row] as number) > 0) {
      if (lent === volume) lent = Float64Array.from(volume);
      // The loans kept one by one lend each its own first part, and the rest of the row its own.
      const own = book.material.loans.filter((loan) => loan.committed !== undefined && loan.made === period && loan.product * catalog.tiers + loan.tier === row);
      const agreed = own.reduce((n, loan) => n + (loan.committed as number), 0);
      lent[row] = own.reduce((n, loan) => n + loan.balance, 0) + roundHalfAway(((volume[row] as number) - agreed) * (useAtClosing[p] as number));
      if (own.length > 0) closed.push({ cell: row * book.grid.buckets, commitment: commitmentIn(book.grid, row * book.grid.buckets) + (volume[row] as number) });
    }
  }
  originate(book.grid, lent, coupon, spread, catalog.loanTermMonths, book.flows, terms, useAtClosing);
  for (const { cell, commitment } of closed) setShare(book.grid, cell, commitment);
  const lines: PostingLine[] = [];
  let cashOut = 0;
  catalog.loans.forEach((p, i) => {
    const lent = book.flows.originated[i] as number;
    if (lent === 0) return;
    const fee = roundHalfAway(lent * p.fees.upfront);
    lines.push(debit(p.ledger.balance, cents(lent), { product: p.id }));
    if (fee > 0) lines.push(credit(catalog.roles.deferredLoanFees, cents(fee), { product: p.id, kind: 'originationFee' }));
    book.deferredFees[i] = (book.deferredFees[i] as number) + fee;
    cashOut += lent - fee;
  });
  lines.push(credit(catalog.roles.cash, cents(cashOut)));
  post(catalog.chart, ledger, { period, phase: 'originations', source: 'loans.originated', lines });
}

/**
 * The month's draws on the bank's commitments (07_lending_and_credit.md §5): borrowers draw on
 * their lines, more in a downturn, and commitments drawn over months take their next part.
 * `stress` is how hard lines are drawn on, from 0 in ordinary times to 1. What is drawn is
 * lent in cash; a line paid down comes back in cash.
 */
export function drawOnCommitments(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, stress: number, traced?: ReadonlySet<number>): void {
  const read = payingCellsRead(book.grid, book.material);
  const before = read.length > 0 ? payingAt(book.grid, read, new Float64Array(book.grid.cells)) : null;
  const own = ownDraws(catalog.credit, book.grid, book.material, period);
  drawCommitments(catalog.credit, book.grid, 0, stress, book.drawn, own?.cells);
  if (before) {
    const after = payingAt(book.grid, read, new Float64Array(book.grid.cells));
    moveWithCohorts(book.grid, book.material, period, before, after, traced, own?.cells);
    repayModified(book.grid, read, before, after);
  }
  own?.settle();
  const lines: PostingLine[] = [];
  let cashOut = 0;
  catalog.loans.forEach((p, i) => {
    const drawn = book.drawn[i] as number;
    if (drawn === 0) return;
    lines.push(drawn > 0 ? debit(p.ledger.balance, cents(drawn), { product: p.id, kind: 'drawn' }) : credit(p.ledger.balance, cents(-drawn), { product: p.id, kind: 'paidDown' }));
    cashOut += drawn;
  });
  if (lines.length === 0) return;
  lines.push(cashOut >= 0 ? credit(catalog.roles.cash, cents(cashOut)) : debit(catalog.roles.cash, cents(-cashOut)));
  post(catalog.chart, ledger, { period, phase: 'credit', source: 'loans.drawn', lines });
}

/**
 * What the bank does about the loans it keeps one by one this month (07 §10): the reviews its
 * program calls for and the actions queued. Reviews are paid for; a loan sold brings what a
 * buyer gives for it, the rest of what was owed being a loss on the sale; a borrower who
 * leaves pays the loan off; and what a restructuring writes off a loan is charged off against
 * the allowance (07 §8.4). Returns what is owed, cents, on the loans a review of the month
 * graded special mention or worse, and worse than their files had them.
 */
export function actOnMaterialLoans(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, settings: MaterialSettings, actions: readonly LoanAction[], draws: Rng | null, market?: SaleMarket, reviewing = true): number {
  if (book.material.loans.length === 0) return 0;
  const open = openDraws(book.grid, book.material);
  const done = actOnLoans(catalog, book.grid, book.material, settings, actions, period, draws, createActionResults(catalog.loans.length), market?.stress ?? 1, reviewing);
  closeDraws(book.grid, book.material, open);
  return postLoanActions(catalog, book, ledger, period, done);
}

/**
 * In a matched month (including a projection of existing rights), use
 * this in place of actOnMaterialLoans. Pass readLedOpening after maturity
 * and before actions. The same opening and returned workouts go to the
 * desk at close. Synthetic panels keep the original pooled calendar.
 */
export function actOnRetainedLoans(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number,
  settings: MaterialSettings, actions: readonly LoanAction[], draws: Rng | null,
  opening: LedSources['opening'], market?: SaleMarket, departures?: Map<number, number>) {
  const { material, grid } = book;
  const files = new Map(material.loans.map(file => [file.id, file]));
  const seen = new Set<number>();
  function check(ok: unknown): asserts ok {
    if (!ok) throw new RangeError('Invalid retained loan opening');
  }
  check(period === openPeriod(ledger) && files.size === material.loans.length &&
    (!opening.length || material.agentEvents?.length === 0));
  for (const { loan, begin } of opening) {
    if (loan.placements !== undefined) retainedBalances(catalog, loan);
    else verifyPrimary(catalog, loan);
    const { reading, stage } = begin, { lot } = loan.listing;
    const file = files.get(reading.loan);
    check(loan.month === period - 1 && loan.primary && loan.primary.loan === reading.loan &&
      lot.material === reading.loan && !seen.has(reading.loan) &&
      Number.isInteger(stage) && stage >= PAYING && stage <= LATE.liquidation &&
      reading.paying === (stage === PAYING && reading.balance > 0) &&
      reading.paying === (loan.primary.paying && reading.balance > 0) &&
      (stage === LATE.liquidation) === !!loan.liquidating);
    seen.add(reading.loan);
    if (!file) {
      check(reading.balance === 0 && stage === PAYING && (loan.primary.paying || !loan.primary.balance));
      continue;
    }
    check(file.agent === lot.agent && file.product === lot.product && file.tier === lot.tier &&
      file.made === loan.listing.month && file.borrower === loan.listing.borrower && !file.lead && !file.sbaSold &&
      file.lent === lot.principal - lot.partial && file.participated === lot.partial && file.share === file.lent / lot.principal &&
      cents(file.balance) > 0 && file.balance <= loan.primary.balance && (reading.paying || file.balance === loan.primary.balance) &&
      file.balance === reading.balance && file.stage === stage && file.modified === begin.modified &&
      grid.coupon[cellOf(grid, material, file)] === reading.rate);
  }
  check(material.loans.every(file => file.agent === undefined || seen.has(file.id)));

  // The market owns signed sales and participations. Never execute
  // the old automatic sale for an unfilled or unavailable piece.
  const queue = actions.filter(x => x.action !== 'sell' && x.action !== 'participate');
  const results = createActionResults(catalog.loans.length);
  const open = openDraws(grid, material);
  const done = actOnLoans(catalog, grid, material, settings, queue, period, draws,
    departures ? { ...results, departures } : results, market?.stress ?? 1);
  closeDraws(grid, material, open);
  const applied = done.applied.filter(x => seen.has(x.loan));
  // Only the collectible second note is scheduled separately. Keep
  // gross forgiveness in the ordinary product ledger and the unrelated
  // recoveries pooled. Opening already shifted the ring (03 §2).
  const { fromMonth, toMonth } = catalog.credit.config.recoveries;
  for (const { product, back } of applied) {
    if (!back) continue;
    done.recoverable[product] = Number(done.recoverable[product]) - back;
    for (let age = fromMonth; age <= toMonth; age++) {
      const slot = product * toMonth + age - 1;
      book.recoveries[slot] = cents(Number(book.recoveries[slot]) + recoveryDue(catalog.credit, back, age));
    }
  }
  const downgraded = postLoanActions(catalog, book, ledger, period, done);
  return { downgraded, workouts: applied.map(x => x.loan), applied };
}

/** Missed interest that will never be paid. */
function forgo(book: LoanBook, interest: ArrayLike<number>): void {
  const { forgone } = book.arrears;
  for (let p = 0; p < forgone.length; p++) forgone[p] = (forgone[p] as number) + (interest[p] as number);
}

function postLoanActions(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, done: ActionResults): number {
  const { chart, roles } = catalog;
  forgo(book, done.forgone);
  const cost = roundHalfAway(done.reviews * catalog.config.material.review.cost * 100);
  if (cost > 0) post(chart, ledger, { period, phase: 'originations', source: 'loans.reviewed', lines: [debit(roles.loanReview, cents(cost)), credit(roles.cash, cents(cost))] });
  const off: PostingLine[] = [];
  let forgiven = 0;
  catalog.loans.forEach((p, i) => {
    const written = done.forgiven[i] as number;
    if (!(written > 0)) return;
    off.push(credit(p.ledger.balance, cents(written), { product: p.id, kind: 'forgiven' }));
    book.chargedOff[i] = (book.chargedOff[i] as number) + written;
    book.allowance[i] = (book.allowance[i] as number) - written;
    book.workouts.done.forgiven[i] = (book.workouts.done.forgiven[i] as number) + written;
    forgiven += written;
  });
  if (forgiven > 0) {
    post(chart, ledger, { period, phase: 'originations', source: 'loans.forgiven', lines: [...off, debit(roles.allowance, cents(forgiven))] });
    scheduleRecoveries(catalog.credit, book.recoveries, done, true);
  }
  const lines: PostingLine[] = [];
  let cash = 0;
  let owed = 0;
  catalog.loans.forEach((p, i) => {
    const sold = done.sold[i] as number;
    const left = done.left[i] as number;
    if (sold > 0) lines.push(credit(p.ledger.balance, cents(sold), { product: p.id, kind: 'sold' }));
    if (left > 0) lines.push(credit(p.ledger.balance, cents(left), { product: p.id, kind: 'paidOff' }));
    owed += sold + left;
    cash += (done.proceeds[i] as number) + left;
  });
  if (owed === 0) return done.downgraded;
  lines.push(debit(roles.cash, cents(cash)));
  // What a buyer took off what was owed is a loss on the sale.
  if (owed > cash) lines.push(debit(roles.loanSaleGains, cents(owed - cash)));
  post(chart, ledger, { period, phase: 'originations', source: 'loans.sold', lines });
  return done.downgraded;
}

/** What looking into parts of other banks' loans before buying them cost this month (07 §15), cents: paid as loan reviews are. */
export function payDiligence(catalog: Catalog, ledger: Ledger, period: number, amount: number): void {
  if (!(amount > 0)) return;
  post(catalog.chart, ledger, { period, phase: 'originations', source: 'loans.diligence', lines: [debit(catalog.roles.loanReview, cents(amount)), credit(catalog.roles.cash, cents(amount))] });
}

/** Scheduled payments and prepayments on everything but this month's new loans. `speeds` is the share of each cohort that prepays this month (see `prepaySpeeds`); each product's own pace without it. */
export function runOffLoans(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, params: BankLoanParams, speeds?: ArrayLike<number>,
  trace?: CellPayments & { observe(before: Float64Array, after: Float64Array): void }): void {
  // A loan kept one by one is repaid with its cohort, in the same proportion.
  const read = payingCellsRead(book.grid, book.material);
  const before = read.length > 0 ? payingAt(book.grid, read, new Float64Array(book.grid.cells)) : null;
  const charge = penaltyCharge(catalog, book.grid);
  const open = openDraws(book.grid, book.material);
  runoff(book.grid, params, book.flows, speeds, charge ? { rate: charge, out: book.penaltyFees } : undefined, trace);
  if (before) {
    const after = payingAt(book.grid, read, new Float64Array(book.grid.cells));
    moveWithCohorts(book.grid, book.material, period, before, after);
    closeDraws(book.grid, book.material, open);
    repayModified(book.grid, read, before, after);
    trace?.observe(before, after);
  }
  const lines: PostingLine[] = [];
  let cashIn = 0;
  catalog.loans.forEach((p, i) => {
    const scheduled = book.flows.scheduled[i] as number;
    const prepaid = book.flows.prepaid[i] as number;
    if (scheduled > 0) lines.push(credit(p.ledger.balance, cents(scheduled), { product: p.id, kind: 'scheduled' }));
    if (prepaid > 0) lines.push(credit(p.ledger.balance, cents(prepaid), { product: p.id, kind: 'prepaid' }));
    cashIn += scheduled + prepaid;
  });
  lines.push(debit(catalog.roles.cash, cents(cashIn)));
  post(catalog.chart, ledger, { period, phase: 'runoff', source: 'loans.principalRepaid', lines });
  // What borrowers pay for repaying early is a fee on their loans, earned when it is paid.
  if (!charge) return;
  const fees: PostingLine[] = [];
  let paid = 0;
  catalog.loans.forEach((p, i) => {
    const fee = book.penaltyFees[i] as number;
    if (!(fee > 0)) return;
    fees.push(credit(p.ledger.interestIncome, cents(fee), { product: p.id, kind: 'prepaymentPenalty' }));
    paid += fee;
  });
  if (paid > 0) post(catalog.chart, ledger, { period, phase: 'runoff', source: 'loans.prepaymentPenalties', lines: [...fees, debit(catalog.roles.cash, cents(paid))] });
}

/** The share of what a loan repays early that its borrower pays as a penalty, at an age in quarters: the first year's share, less by an equal step each year, and nothing once its years are up. */
export function penaltyRate(catalog: Catalog, ageQuarters: number): number {
  const { years, firstYear } = catalog.config.prepayment.penalty;
  const year = Math.floor(ageQuarters / QUARTERS_PER_YEAR);
  return year >= years ? 0 : (firstYear * (years - year)) / years;
}

/** By cell: the share of what is repaid early that is paid as a penalty; null where no loan of the bank carries one. The loans older than the vintages kept are past any penalty. */
function penaltyCharge(catalog: Catalog, grid: LoanGrid): Float64Array | null {
  const { penalty, buckets } = grid;
  if (!penalty) return null;
  let charge: Float64Array | null = null;
  for (let cell = 0; cell < penalty.length; cell++) {
    const carried = penalty[cell] as number;
    if (!(carried > 0)) continue;
    const k = cell % buckets;
    if (k === buckets - 1) continue;
    charge ??= new Float64Array(grid.cells);
    charge[cell] = carried * penaltyRate(catalog, k);
  }
  return charge;
}

/**
 * The credit model's month (07_lending_and_credit.md §7): each cohort's collateral takes the
 * month's change in value, and each cohort's probability of default and loss on a default are
 * reckoned into `rates`. `conditions` is what the bank's loans meet this month; ordinary times
 * when null.
 */
export function assessLoans(catalog: Catalog, book: LoanBook, conditions: BookConditions | null, rates: LossRates): void {
  const met = conditions ?? ordinaryConditions(catalog.credit, createBookConditions(catalog.credit));
  growCollateral(catalog.credit, book.grid, 0, met);
  lossRates(catalog.credit, book.grid, 0, met, rates);
}

/** Each cohort's probability of default and loss on a default in ordinary times, as the book stands; for a caller with no economy to assess it in. */
function ordinaryRates(catalog: Catalog, book: LoanBook): LossRates {
  const rates = createLossRates(book.grid);
  lossRates(catalog.credit, book.grid, 0, ordinaryConditions(catalog.credit, createBookConditions(catalog.credit)), rates);
  return rates;
}

/** How the bank works out its loans in trouble this month: its settings, and how fast foreclosures run where its loans are. */
export interface WorkoutPlan {
  readonly settings: WorkoutSettings;
  readonly pace: ForeclosurePace;
  /** What the month's storms do to the loans, where any struck them. */
  readonly struck?: StruckBook;
}

/** The programs and dispositions a bank opens with, and foreclosures at the pace of a state that forecloses by power of sale. */
export function ordinaryPlan(catalog: Catalog): WorkoutPlan {
  return { settings: defaultWorkoutSettings(catalog), pace: ordinaryPace(catalog) };
}

/**
 * The month of the property the bank holds and of its foreclosures under way (07 §8.3), before
 * the month's foreclosures are completed: see `holdProperty`. `conditions` is what the bank's
 * loans meet this month; ordinary times when null.
 */
export function holdPropertyTaken(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, conditions: BookConditions | null, settings: WorkoutSettings = defaultWorkoutSettings(catalog), actions: readonly PropertyAction[] = [], draws: Rng | null = null): void {
  holdProperty(catalog, book.grid, book.workouts, ledger, period, conditions ? conditions.growth : null, settings, actions, draws);
}

/**
 * The month of the loans that are behind (07_lending_and_credit.md §8): performing loans fall
 * 30 days late, late loans catch up or fall further, and loans that fall out of 90 days are
 * charged off against the allowance. Collateral of written-down loans is sold, loans that catch
 * up pay the interest they missed, and what was expected back on loans charged off earlier comes
 * in and is added to the allowance. `rates` is the month's, from `assessLoans`. With `draws`,
 * the loans kept one by one move as single loans, each by a draw (07 §7.1, §10); without, they
 * move with their cohorts and their records are left as they are, but for the pieces kept of
 * credits the bank leads, which stay apart and take only what needs no draw (`stepMaterial`).
 *
 * Loans on real property are foreclosed on, and loans 60 days late are modified, as `plan` has
 * it (07 §8.3, §8.4): the property of a foreclosure completed comes onto the books as other
 * real estate owned, out of its loan.
 */
export function chargeOffLoans(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, rates: LossRates = ordinaryRates(catalog, book), draws: Rng | null = null, plan: WorkoutPlan = ordinaryPlan(catalog)): void {
  const model = catalog.credit;
  const products = catalog.loans.length;
  const flows = { ...createDelinquencyFlows(products), ...(book.sba?.length ? { paidByCell: new Map<number, number>() } : {}) };
  const { workouts } = book;
  const stock = inForeclosure(catalog, book.grid, new Float64Array(products));
  const workout = workoutOf(catalog, workouts, plan.settings, plan.pace, stock, plan.struck);
  // A storm took more, or less, of the collateral of a loan kept one by one than of its cohort's.
  if (plan.struck) for (const loan of book.material.loans) loan.cover *= plan.struck.cover(loan);
  // What restructuring single loans wrote off earlier in the month is kept: the pass writes its own over it.
  const forgiven = Float64Array.from(workouts.done.forgiven);
  const taken: TakenLoan[] = [];
  const guaranteed=book.sba?.length?catalog.loans.findIndex(p=>p.id==='sba_7a'):-1;
  // Nothing is drawn: the loans such a month steps one by one are those others hold parts of, by a credit the bank leads or by title (`stepMaterial`). Any other record is left as it is, and its loan moves with its cohort.
  const open = openDraws(book.grid, book.material);
  const stepped = draws ? book.material.loans : book.material.loans.filter(serviced);
  if (stepped.length > 0) {
    const apart = loansApart(book.grid, draws ? book.material : { ...book.material, loans: stepped }, period, { paying: new Float64Array(book.grid.cells), late: new Float64Array(book.grid.cells * LATE_SLOTS), arrears: new Float64Array(book.grid.cells * LATE_SLOTS) });
    stepDelinquency(model, book.grid, 0, rates, flows, apart, workout,guaranteed);
    stepMaterial(catalog, book.grid, book.material, rates, flows, period, draws, { workout, pace: plan.pace, taken });
  } else stepDelinquency(model, book.grid, 0, rates, flows, undefined, workout,guaranteed);
  for (let p = 0; p < products; p++) workouts.done.forgiven[p] = (workouts.done.forgiven[p] as number) + (forgiven[p] as number);
  closeDraws(book.grid, book.material, open);
  forgo(book, flows.forgone);
  book.arrears.paid.set(flows.arrearsPaid);
  if (flows.paidByCell) book.guaranteedPaid = flows.paidByCell;
  settleWorkouts(catalog, book.grid, workouts, plan.settings, stock, taken, period);
  scheduleRecoveries(model, book.recoveries, flows, true);
  const off: PostingLine[] = [];
  const sold: PostingLine[] = [];
  const caught: PostingLine[] = [];
  const totals = { off: 0, sold: 0, caught: 0, back: 0 };
  catalog.loans.forEach((p, i) => {
    // Specific estate claims never enter the generic recovery schedule.
    const respondent=book.grid.ndfi?.product===i?book.grid.ndfi:book.grid.abl?.product===i?book.grid.abl:book.grid.warehouse?.product===i?book.grid.warehouse:book.grid.interbank;
    const chargedOff = Number(flows.chargedOff[i])+(respondent?.product===i?respondent.charged:0);
    if(respondent?.product===i)book.recovered[i]=respondent.recovered;
    const liquidated = flows.liquidated[i] as number;
    const interest = flows.curedInterest[i] as number;
    const back = book.recovered[i] as number;
    book.chargedOff[i] = (book.chargedOff[i] as number) + chargedOff;
    book.liquidated[i] = liquidated;
    book.curedInterest[i] = interest;
    book.allowance[i] = (book.allowance[i] as number) - chargedOff + back;
    if (chargedOff > 0) off.push(credit(p.ledger.balance, cents(chargedOff), { product: p.id, kind: 'chargedOff' }));
    if (liquidated > 0) sold.push(credit(p.ledger.balance, cents(liquidated), { product: p.id, kind: 'collateralSold' }));
    if (interest > 0) caught.push(credit(p.ledger.interestIncome, cents(interest), { product: p.id, kind: 'paidOnCatchingUp' }));
    totals.off += chargedOff;
    totals.sold += liquidated;
    totals.caught += interest;
    if(respondent?.product===i && back){
      post(catalog.chart,ledger,{period,phase:'credit',source:'loans.recovered',lines:[
        debit(catalog.roles.cash,cents(back),{product:p.id,kind:'receipt'}),credit(catalog.roles.allowance,cents(back))]});
    }else totals.back += back;
  });
  const { chart, roles } = catalog;
  if (totals.off > 0) post(chart, ledger, { period, phase: 'credit', source: 'loans.chargedOff', lines: [...off, debit(roles.allowance, cents(totals.off))] });
  if (totals.back > 0) post(chart, ledger, { period, phase: 'credit', source: 'loans.recovered', lines: [debit(roles.cash, cents(totals.back)), credit(roles.allowance, cents(totals.back))] });
  if (totals.sold > 0) post(chart, ledger, { period, phase: 'credit', source: 'loans.collateralSold', lines: [...sold, debit(roles.cash, cents(totals.sold))] });
  postForeclosures(catalog, workouts, ledger, period);
  if (totals.caught > 0) post(chart, ledger, { period, phase: 'credit', source: 'loans.interestOnCatchingUp', lines: [...caught, debit(roles.cash, cents(totals.caught))] });
}

/** What the allowance is reckoned on: the economic forecasts and their weights, what the bank's concentration multiplies its answer to the economy by, and management's overlay on the whole (0.1 adds 10%). */
export interface AllowanceBasis {
  readonly forecasts: readonly { readonly weight: number; readonly forecast: AllowanceForecast }[];
  readonly amplify: Float64Array;
  readonly overlay: number;
}

/** An economy at rest, no concentration, and the overlay a bank opens with. */
export function ordinaryBasis(catalog: Catalog): AllowanceBasis {
  return {
    forecasts: [{ weight: 1, forecast: ordinaryForecast(catalog.credit, createAllowanceForecast(catalog.credit)) }],
    amplify: new Float64Array(catalog.loans.length).fill(1),
    overlay: catalog.config.player.allowance.overlay,
  };
}

/**
 * What each product should carry (07_lending_and_credit.md §9): expected losses over the rest
 * of the lives of the loans on the books, into `outLoans`, and the part of them that falls on
 * what borrowers have yet to draw on their lines, into `outUnfunded`.
 */
export function requiredAllowance(catalog: Catalog, book: LoanBook, outLoans: Float64Array, outUnfunded: Float64Array, rates: LossRates = ordinaryRates(catalog, book), basis: AllowanceBasis = ordinaryBasis(catalog)): void {
  const lives = { interestOnlyQuarters: catalog.loanInterestOnlyQuarters, balloonQuarter: catalog.loanRules.balloonQuarter, smm: catalog.loanSmm };
  const work = createAllowanceWork(catalog.credit);
  outLoans.fill(0);
  outUnfunded.fill(0);
  for (const { weight, forecast } of basis.forecasts) {
    if (weight > 0) addLifetimeLosses(catalog.credit, book.grid, 0, rates, lives, forecast, basis.amplify, weight, work, outLoans, outUnfunded);
  }
  // Loans on modified terms fail again far more often than loans that never fell behind: what that is expected to lose is added.
  const { modified } = book.grid;
  const perProduct = book.grid.tiers * book.grid.buckets;
  if (modified) {
    for (let p = 0; p < outLoans.length; p++) {
      const again = book.workouts.redefault[p] as number;
      if (!(again > 0)) continue;
      let lost = 0;
      for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) lost += (modified[cell] as number) * (rates.loss[cell] as number);
      outLoans[p] = (outLoans[p] as number) + lost * again;
    }
  }
  // A loan in foreclosure depends on its collateral: where that will bring less than the loan is carried at, the difference is reserved in full.
  const waiting = inForeclosure(catalog, book.grid, new Float64Array(outLoans.length));
  for (let p = 0; p < outLoans.length; p++) {
    outLoans[p] = roundHalfAway((outLoans[p] as number) * (1 + basis.overlay)) + Math.max(0, (waiting[p] as number) - (book.workouts.foreclosing[p] as number));
    const respondent=book.grid.ndfi?.product===p?book.grid.ndfi:book.grid.abl?.product===p?book.grid.abl:book.grid.warehouse?.product===p?book.grid.warehouse:book.grid.interbank;
    if(respondent?.product===p){
      outLoans[p]=roundHalfAway(respondent.acl*(1+basis.overlay));
      // The documented loss on a frozen tender is already 100%. A
      // management estimate can only adjust the surviving exposures.
      outUnfunded[p]=respondent.reserve-respondent.frozen;
    }
    const secured=book.grid.securedLine;
    if(secured?.product===p){
      const l=catalog.loans[p];
      if(!l)throw Error('Missing credit terms');
      outLoans[p] = Number(outLoans[p]) + secured.deficiencies.reduce((n, x) => n + x.amount, 0);
      outUnfunded[p]=secured.unused*l.credit.ttcNco*l.term.months/MONTHS_PER_YEAR;
    }
    outUnfunded[p] = book.grid.issuing?.[p]?0:roundHalfAway((outUnfunded[p] as number) * (1 + basis.overlay));
    if (respondent?.product === p && respondent.frozen) outUnfunded[p] = Number(outUnfunded[p]) + respondent.frozen;
    // Keep the previous matched reserve through phase 8. At 11a the
    // common credit pass supplies its new target including the overlay.
    if (book.matched) outLoans[p] = cents(Number(outLoans[p]) + Number(book.matched.products[p]?.acl));
  }
}

/** Brings each product's allowance, and its reserve for unfunded commitments, to what it should carry, through the provision. */
export function provideForLoans(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, rates: LossRates = ordinaryRates(catalog, book), basis: AllowanceBasis = ordinaryBasis(catalog)): void {
  requiredAllowance(catalog, book, book.provision, book.provisionUnfunded, rates, basis);
  let forLoans = 0;
  let forUnfunded = 0;
  for (let p = 0; p < book.provision.length; p++) {
    const loans = (book.provision[p] as number) - (book.allowance[p] as number);
    const unfunded = (book.provisionUnfunded[p] as number) - (book.unfunded[p] as number);
    book.allowance[p] = book.provision[p] as number;
    book.unfunded[p] = book.provisionUnfunded[p] as number;
    book.provision[p] = loans + unfunded;
    book.provisionUnfunded[p] = unfunded;
    forLoans += loans;
    forUnfunded += unfunded;
  }
  const { roles } = catalog;
  const lines: PostingLine[] = [];
  const total = forLoans + forUnfunded;
  if (total > 0) lines.push(debit(roles.provision, cents(total)));
  if (forLoans < 0) lines.push(debit(roles.allowance, cents(-forLoans)));
  if (forUnfunded < 0) lines.push(debit(roles.unfundedReserve, cents(-forUnfunded)));
  if (total < 0) lines.push(credit(roles.provision, cents(-total)));
  if (forLoans > 0) lines.push(credit(roles.allowance, cents(forLoans)));
  if (forUnfunded > 0) lines.push(credit(roles.unfundedReserve, cents(forUnfunded)));
  if (lines.length > 0) post(catalog.chart, ledger, { period, phase: 'credit', source: 'loans.provision', lines });
}

/**
 * A quarter end: each vintage's losses so far, as a share of what was lent in it, are added to
 * its record (`LoanBook.vintages`).
 */
export function closeLoanQuarter(book: LoanBook): void {
  const { grid, vintages } = book;
  const { made, lost, tiers, buckets } = grid;
  if (!made || !lost) return;
  const quarters = buckets - 1;
  for (let p = 0; p < grid.products; p++) {
    for (let v = 0; v < quarters; v++) {
      let lent = 0;
      let gone = 0;
      for (let t = 0; t < tiers; t++) {
        const cell = (p * tiers + t) * buckets + v;
        lent += made[cell] as number;
        gone += lost[cell] as number;
      }
      vintages[(p * quarters + v) * quarters + v] = lent > 0 ? gone / lent : 0;
    }
  }
}

/**
 * Interest for the month on the average of the paying balances at its start and end, and the
 * month's share of the fees not yet earned. A loan that is behind accrues nothing: it pays what
 * it missed when it catches up (`chargeOffLoans`).
 */
export function accrueLoanInterest(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, sbaYield = 0): void {
  performingWeighted(book.grid, book.weightedEnd);
  missInterest(book.grid, book.material, book.arrears, false);
  accrueOnAverage(book.weightedBegin, book.weightedEnd, 1, MONTHS_PER_YEAR, true, book.interest);
  const lines: PostingLine[] = [];
  let total = 0;
  catalog.loans.forEach((p, i) => {
    const statement=book.grid.issuing?.[i];
    if(statement)book.interest[i]=statement.interest;
    const interest = book.interest[i] as number;
    book.accrued[i] = (book.accrued[i] as number) + interest;
    if (interest > 0) lines.push(credit(p.ledger.interestIncome, cents(interest), { product: p.id }));
    total += interest;
  });
  lines.push(debit(catalog.roles.accruedInterestReceivable, cents(total)));
  post(catalog.chart, ledger, { period, phase: 'accrual', source: 'loans.interestAccrued', lines });
  earnLoanFees(catalog, book, ledger, period, sbaYield);
}

/** What left a product's loans this month other than by a scheduled payment: paid off early, matured, charged off, collateral sold, property taken, and sold. */
function goneFrom(book: LoanBook, product: number): number {
  const { flows, sales } = book;
  return (flows.prepaid[product] as number) + (flows.matured[product] as number) + ((book.chargedOff[product] as number) - (book.matched?.products[product]?.loss ?? 0)) + (book.liquidated[product] as number) + (book.workouts.done.taken[product] as number) + (sales.month.poolSold[product] as number) + (sales.month.noteSold[product] as number);
}

/**
 * Fees come into income with the loans they were taken on (an approximation of the effective
 * yield): each month one month's share of the months the product's loans have left, and
 * with them the fees of every loan paid off early, matured, charged off or sold. A fee taken
 * this month waits a month, as its loan does. A product with no loans left has earned all of its
 * fees. What the bank paid partners for the product's loans is expensed against interest income
 * in the same proportion (07 §14).
 */
function earnLoanFees(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, sbaYield: number): void {
  const { grid, flows, sales } = book;
  const perProduct = grid.tiers * grid.buckets;
  const lines: PostingLine[] = [];
  const costs: PostingLine[] = [];
  let total = 0;
  let expensed = 0;
  catalog.loans.forEach((p, i) => {
    if(grid.ndfi?.product===i)return;
    if(grid.abl?.product===i)return;
    if(grid.warehouse?.product===i)return; // earned on actual parcel days
    const held = book.deferredFees[i] as number;
    const paid = sales.deferredCosts[i] as number;
    if (!(held > 0) && !(paid > 0)) return;
    const lent = flows.originated[i] as number;
    // Retained 7(a) discounts have their own per-position schedules.
    // Exclude both this close's yield and all remaining basis from the
    // generic pool, even when every older loan has just paid off.
    const strips = p.id === 'sba_7a' ? book.sba : undefined;
    const release = strips ? sbaYield : 0;
    const protectedBasis = strips?.reduce((v, x) => v + x.discount, 0) ?? 0;
    const waiting = held - roundHalfAway(lent * p.fees.upfront) - protectedBasis - release;
    if (strips && waiting < 0) throw Error('Unfunded SBA discount');
    const waitingCosts = paid - (sales.month.partnerFees[i] as number);
    if (!release && !(waiting > 0) && !(waitingCosts > 0)) return;
    let balance = 0;
    let months = 0;
    for (let cell = i * perProduct, end = cell + perProduct; cell < end; cell++) {
      balance += grid.balance[cell] as number;
      months += (grid.balance[cell] as number) * (grid.remTerm[cell] as number);
    }
    const gone = goneFrom(book, i);
    // What was owed before the month's repayments, without this month's loans.
    const before = balance - lent + (flows.scheduled[i] as number) + gone;
    const share = balance - lent > 0 && before > 0 && months > 0 ? Math.min(1, balance / months + gone / before) : 1;
    const earned = release + (waiting > 0 ? Math.min(waiting, roundHalfAway(waiting * share)) : 0);
    if (earned > 0) {
      book.deferredFees[i] = held - earned;
      lines.push(credit(p.ledger.interestIncome, cents(earned), { product: p.id, kind: 'feeEarned' }));
      total += earned;
    }
    const spent = waitingCosts > 0 ? Math.min(waitingCosts, roundHalfAway(waitingCosts * share)) : 0;
    if (spent > 0) {
      sales.deferredCosts[i] = paid - spent;
      costs.push(debit(p.ledger.interestIncome, cents(spent), { product: p.id, kind: 'partnerFeeExpensed' }));
      expensed += spent;
    }
  });
  if (total > 0) post(catalog.chart, ledger, { period, phase: 'accrual', source: 'loans.feesEarned', lines: [...lines, debit(catalog.roles.deferredLoanFees, cents(total))] });
  if (expensed > 0) post(catalog.chart, ledger, { period, phase: 'accrual', source: 'loans.partnerFeesExpensed', lines: [...costs, credit(catalog.roles.deferredLoanCosts, cents(expensed))] });
}

/** A sale from the portfolio queued for the month: a share of a product's paying loans, or of its loans in default. */
export interface PoolSale {
  readonly product: number;
  readonly share: number;
  readonly kind: 'paying' | 'defaulted';
}

/**
 * Sells loans out of the portfolio (07 §11). Paying loans go as a pool, cohort by cohort, at
 * `poolPrice`: what they bring over or under what was owed is a gain or a loss on the sale, and
 * the allowance they carried is released by the month's provision. Loans in default (90 days
 * late, or written down and waiting for their collateral) go for a share of what they should
 * still bring, and the rest of what was owed is charged off. Loans kept one by one and loans
 * on modified terms are not sold this way. `loss` is the month's, from `assessLoans`.
 */
export function sellFromPortfolio(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, orders: readonly PoolSale[], loss: LossRates, rates: MarketRates, market: SaleMarket): void {
  if (orders.length === 0) return;
  const { grid, sales, workouts } = book;
  const { balance, fresh, late, arrears, modified, lost, tiers, buckets } = grid;
  if (!late) throw new TypeError('selling loans needs a grid that keeps what is behind');
  const perProduct = tiers * buckets;
  const apart = book.material.loans.length > 0 ? loansApart(grid, book.material, period, { paying: new Float64Array(grid.cells), late: new Float64Array(grid.cells * LATE_SLOTS), arrears: new Float64Array(grid.cells * LATE_SLOTS) }) : null;
  const part = (owed: number, share: number) => (share >= 1 ? owed : Math.floor(owed * share));
  const { chart, roles } = catalog;
  const open = openDraws(grid, book.material);
  const pools: PostingLine[] = [];
  const notes: PostingLine[] = [];
  const totals = { sold: 0, proceeds: 0, notes: 0, noteProceeds: 0 };
  const discount = noteDiscount(catalog, market);
  for (const order of orders) {
    const p = order.product;
    const product = catalog.loans[p];
    const share = Math.min(1, Math.max(0, order.share));
    if (!product || !(share > 0)) continue;
    let sold = 0;
    let proceeds = 0;
    if (order.kind === 'paying') {
      for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) {
        const k = cell % buckets;
        const paying = (balance[cell] as number) - lateIn(late, cell) - (k === 0 ? (fresh[(cell - k) / buckets] as number) : 0) - (apart ? (apart.paying[cell] as number) : 0) - (modified ? (modified[cell] as number) : 0);
        const amount = paying > 0 ? part(paying, share) : 0;
        if (!(amount > 0)) continue;
        proceeds += roundHalfAway(amount * poolPrice(catalog, grid, cell, loss, rates, market));
        balance[cell] = (balance[cell] as number) - amount;
        sold += amount;
      }
      if (!(sold > 0)) continue;
      sales.month.poolSold[p] = (sales.month.poolSold[p] as number) + sold;
      sales.month.poolProceeds[p] = (sales.month.poolProceeds[p] as number) + proceeds;
      pools.push(credit(product.ledger.balance, cents(sold), { product: product.id, kind: 'sold' }));
      totals.sold += sold;
      totals.proceeds += proceeds;
      continue;
    }
    // Loans in default: what is 90 days late brings a share of what a default leaves; what is written down already, a share of what its collateral should bring.
    const forecloses = Boolean(catalog.loanProperty[p]);
    let waiting = 0;
    if (forecloses) for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) waiting += late[cell * LATE_SLOTS + LATE.liquidation] as number;
    const worth = forecloses && waiting > 0 ? Math.min(1, (workouts.foreclosing[p] as number) / waiting) : 1;
    let gone = 0;
    for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) {
      const slot = cell * LATE_SLOTS;
      const own = (stage: number) => (apart ? (apart.late[slot + stage] as number) : 0);
      const overdue = part(Math.max(0, (late[slot + LATE.days90] as number) - own(LATE.days90)), share);
      const written = part(Math.max(0, (late[slot + LATE.liquidation] as number) - own(LATE.liquidation)), share);
      if (!(overdue + written > 0)) continue;
      if (arrears && overdue > 0) {
        // The interest they had missed goes with them.
        const at = slot + LATE.days90, owed = (arrears[at] as number) - (apart ? (apart.arrears?.[at] as number) : 0);
        const gone = Math.min(owed, roundHalfAway((owed * overdue) / ((late[at] as number) - own(LATE.days90))));
        arrears[at] = (arrears[at] as number) - gone;
        book.arrears.forgone[p] = (book.arrears.forgone[p] as number) + gone;
      }
      const brought = roundHalfAway(overdue * Math.max(0, 1 - (loss.loss[cell] as number)) * (1 - discount)) + roundHalfAway(written * worth * (1 - discount));
      late[slot + LATE.days90] = (late[slot + LATE.days90] as number) - overdue;
      late[slot + LATE.liquidation] = (late[slot + LATE.liquidation] as number) - written;
      balance[cell] = (balance[cell] as number) - overdue - written;
      if (lost) lost[cell] = (lost[cell] as number) + overdue + written - brought;
      sold += overdue + written;
      proceeds += brought;
      gone += written;
    }
    if (!(sold > 0)) continue;
    // The collateral reckoned behind the loans in foreclosure goes with the loans sold.
    if (forecloses) workouts.foreclosing[p] = gone >= waiting ? 0 : Math.max(0, roundHalfAway((workouts.foreclosing[p] as number) * (1 - gone / waiting)));
    const off = sold - proceeds;
    book.chargedOff[p] = (book.chargedOff[p] as number) + off;
    book.allowance[p] = (book.allowance[p] as number) - off;
    sales.month.noteSold[p] = (sales.month.noteSold[p] as number) + sold;
    sales.month.noteProceeds[p] = (sales.month.noteProceeds[p] as number) + proceeds;
    notes.push(credit(product.ledger.balance, cents(sold), { product: product.id, kind: 'soldInDefault' }));
    totals.notes += sold;
    totals.noteProceeds += proceeds;
  }
  closeDraws(grid, book.material, open);
  if (totals.sold > 0) {
    const lines: PostingLine[] = [...pools];
    if (totals.proceeds > 0) lines.push(debit(roles.cash, cents(totals.proceeds)));
    const gain = totals.proceeds - totals.sold;
    if (gain > 0) lines.push(credit(roles.loanSaleGains, cents(gain)));
    if (gain < 0) lines.push(debit(roles.loanSaleGains, cents(-gain)));
    post(chart, ledger, { period, phase: 'credit', source: 'loans.poolSold', lines });
  }
  if (totals.notes > 0) {
    const lines: PostingLine[] = [...notes];
    if (totals.noteProceeds > 0) lines.push(debit(roles.cash, cents(totals.noteProceeds)));
    const off = totals.notes - totals.noteProceeds;
    if (off > 0) lines.push(debit(roles.allowance, cents(off)));
    post(chart, ledger, { period, phase: 'credit', source: 'loans.soldInDefault', lines });
  }
}

/** Pays the partners who sent the month's loans (07 §14): `fees` is cents by product. What is paid is carried against the loans and expensed over their lives. */
export function payPartnerFees(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, fees: ArrayLike<number>): void {
  let total = 0;
  for (let p = 0; p < book.sales.deferredCosts.length; p++) {
    const fee = fees[p] as number;
    if (!(fee > 0)) continue;
    if (!Number.isSafeInteger(fee)) throw new RangeError(`a partner's fee must be a whole number of cents, got ${fee}`);
    book.sales.deferredCosts[p] = (book.sales.deferredCosts[p] as number) + fee;
    book.sales.month.partnerFees[p] = (book.sales.month.partnerFees[p] as number) + fee;
    total += fee;
  }
  if (total > 0) post(catalog.chart, ledger, { period, phase: 'originations', source: 'loans.partnerFeesPaid', lines: [debit(catalog.roles.deferredLoanCosts, cents(total)), credit(catalog.roles.cash, cents(total))] });
}

/**
 * The month's fees on loans the bank does not hold alone: what the guarantors charge on the
 * guaranteed part of each product's loans (07 §13), paid by the bank, and what other banks pay
 * for the servicing of the parts of loans the bank sold them (07 §11).
 */
export function settleLoanFees(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number): void {
  const { grid, sales } = book;
  const perProduct = grid.tiers * grid.buckets;
  const { chart, roles } = catalog;
  let guarantee = 0;
  for (let p = 0; p < catalog.loans.length; p++) {
    const rate = catalog.loanGuaranteeFee[p] as number;
    if (!(rate > 0)) continue;
    let owed = 0;
    for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) owed += grid.balance[cell] as number;
    const guaranteed=catalog.loans[p]?.id==='sba_7a'&&book.sba?book.sba.reduce((v,x)=>v+x.guarantee+x.sold,0):undefined;
    const fee = roundHalfAway((guaranteed===undefined?owed * rate:guaranteed*(catalog.config.programs.guarantees.sba_7a?.annualFee??0)) / MONTHS_PER_YEAR);
    sales.month.guaranteeFees[p] = fee;
    guarantee += fee;
  }
  if (guarantee > 0) post(chart, ledger, { period, phase: 'accrual', source: 'loans.guaranteeFees', lines: [debit(roles.loanGuaranteeFees, cents(guarantee)), credit(roles.cash, cents(guarantee))] });
  let servicing = 0;
  if (book.material.loans.length > 0) {
    const out = participatedOut(book.material, new Float64Array(catalog.loans.length));
    for (let p = 0; p < out.length; p++) {
      const fee = roundHalfAway(((out[p] as number) * catalog.config.sales.participations.servicingFee) / MONTHS_PER_YEAR);
      sales.month.servicingFees[p] = fee;
      servicing += fee;
    }
  }
  if (servicing > 0) post(chart, ledger, { period, phase: 'accrual', source: 'loans.servicingFees', lines: [debit(roles.cash, cents(servicing)), credit(roles.loanServicingFees, cents(servicing))] });
}

const NO_TITLES = { owed: 0, late: 0 };
/** Loans of a product held by title, off the grid (`matched-book.ts`), cents: what is owed, and what of it is 90 days late or not
 * accruing. A title is one or the other: none is read as earlier behind. Whatever adds up the grid for the bank's loans adds these. */
export function titledLoans(book: { readonly matched?: LoanBook['matched'] | undefined }, product: number): { readonly owed: number; readonly late: number } {
  const m = book.matched?.products[product];
  return m ? { owed: m.face, late: m.pastDue } : NO_TITLES;
}

/** Outstanding principal by product, cents. */
export function loanBalances(book: LoanBook, out: Float64Array): void {
  loanTotals(book.grid, out, book.weightedEnd);
  if(book.grid.ndfi)out[book.grid.ndfi.product]=book.grid.ndfi.balance;
  if(book.grid.abl)out[book.grid.abl.product]=book.grid.abl.balance;
  if(book.grid.warehouse)out[book.grid.warehouse.product]=book.grid.warehouse.balance;
  if(book.grid.interbank)out[book.grid.interbank.product]=book.grid.interbank.balance;
  if (book.matched) for (let i = 0; i < out.length; i++) out[i] = cents(Number(out[i]) + titledLoans(book, i).owed);
}
