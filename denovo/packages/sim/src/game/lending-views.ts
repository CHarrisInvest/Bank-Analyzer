import { issuingDesk } from '../businesses/card-desks';
import {brokerAvailable} from '../businesses/brokerage-books';
/**
 * Read model of the origination funnel for Lending > Pricing and standards, Tier allocation and
 * Pipeline (19_ui_ux_spec.md §4.3; 07_lending_and_credit.md §3-§4): each product's term sheet
 * and tier limits, last month's applications, approvals and loans taken up by tier, what is in
 * the pipeline, what the bank's lenders can close, and what a loan made today on the bank's
 * terms is expected to earn and lose.
 */
import type { LoanFamily } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { createLoanPlan, noTermEffects, planLoans, termEffects, type LendingDecisions, type LoanPlan } from '../bank/demand';
import { requiredAllowance } from '../bank/loan-book';
import { treasuryYield, type MarketRates } from '../bank/market-rates';
import { pow } from '../core/dmath';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR, type Calendar } from '../core/time';
import { scheduleLeft } from '../credit/model';
import { createLossRates, lossRates, type LossRates } from '../credit/losses';
import { createLoanFlows, createLoanGrid, type LoanFlows, type LoanGrid } from '../kernels/loan-grid';
import { originate } from '../kernels/loan-kernels';
import type { RegionalModel } from '../regional/model';
import { allowanceBasis, createConditionsWork, playerConditions } from './credit';
import type { FranchiseModel } from './franchise';
import { lendingCapacityOf } from './staffing';
import type { GameState } from './state';

const CENTS = 100;
/** The amount of each product lent in the reckoning of a new loan's return: only shares of it are read. */
const SAMPLE = 1e12;

export interface LoanTermView {
  readonly id: string;
  readonly label: string;
  readonly what: string;
  /** The option the player has chosen, and the standard one, which a department head lends on. */
  readonly chosen: string;
  readonly standard: string;
  /** Each option with what it multiplies, and what it does to the loan itself where it does anything: the months payments are worked out over (as a multiple of the product's), a floor so far under the starting rate, the share lent at a floating rate, and how much of a prepayment penalty the loan carries. */
  readonly options: readonly { readonly id: string; readonly label: string; readonly demand: number; readonly approval: number; readonly pd: number; readonly lgd: number; readonly termScale?: number | undefined; readonly floorUnderStart?: number | undefined; readonly floatingShare?: number | undefined; readonly penalty?: number | undefined }[];
}

/** What a loan made today on the bank's terms is expected to earn and lose, at yearly rates on what is owed. */
export interface LoanReturnView {
  /** The rate the bank quotes, averaged over the tiers as it books them, and its fee spread over the loan's life. */
  readonly rate: number;
  readonly fee: number;
  /** Years the average dollar lent stays owed, and what the whole loan is expected to lose of what is lent. */
  readonly lifeYears: number;
  readonly lifetimeLoss: number;
  /** Yearly costs: expected losses, the cost of the money lent (the Treasury yield for as long as the rate is fixed), and servicing. */
  readonly loss: number;
  readonly funding: number;
  readonly servicing: number;
  /** What is left of the rate and the fee after those three. */
  readonly margin: number;
  /** Capital held against a dollar of the loan, and the margin as a yearly return on it, before tax. */
  readonly capital: number;
  readonly returnOnCapital: number;
}

export interface LendingProductView {
  readonly id: string;
  readonly name: string;
  readonly family: LoanFamily;
  readonly offered: boolean;
  readonly terms: readonly LoanTermView[];
  /** By tier, strongest first: the most of the tier's approvable applications the bank will book, and the share of a tier's applicants its standards and terms approve today. */
  readonly tierLimits: readonly number[];
  readonly approvalRates: readonly number[];
  /** Last month by tier, dollars: applications, approvals, and approvals the borrower took up. */
  readonly applications: readonly number[];
  readonly approved: readonly number[];
  readonly booked: readonly number[];
  /** Last month, dollars: loans closed, and loans that waited too long for the bank to close them and went elsewhere. */
  readonly closed: number;
  readonly waitedOut: number;
  /** Dollars approved and not yet closed: those that close in the coming month, the month after and so on; and those that were due and are waiting on the bank's lenders. */
  readonly pipeline: readonly number[];
  readonly waiting: number;
  /** Months from approval to closing. */
  readonly closingMonths: number;
  /** Null for a product the bank does not offer. */
  readonly returns: LoanReturnView | null;
}

export interface LendingView {
  readonly tiers: readonly { readonly label: string; readonly consumer: string; readonly commercial: string }[];
  readonly products: readonly LendingProductView[];
  /** By kind of loan: what the bank's lenders can close in a month, what they closed last month, and what is waiting on them, dollars. */
  readonly capacity: readonly { readonly family: LoanFamily; readonly perMonth: number; readonly closed: number; readonly waiting: number }[];
  readonly offices: { readonly branches: number; readonly loanOffices: number };
  /** The share of approved loans that close with a lender whose rate is the market's, and how long and at what loss a loan waits when the bank cannot close it. */
  readonly pullThrough: number;
  readonly patienceMonths: number;
  readonly falloutPerMonth: number;
}

/** Years the average dollar of a new loan stays owed: its schedule, any interest-only quarters, a balloon, and prepayment at the product's pace. */
function averageLife(coupon: number, amortMonths: number, interestOnlyQuarters: number, balloonQuarter: number, smm: number): number {
  const stay = pow(1 - smm, MONTHS_PER_QUARTER);
  let share = 1;
  let years = 0;
  // What is left of the schedule at the start of a quarter is what was left at the end of the one before: reckoned once, not twice; and the schedule's whole annuity once for all of them.
  const left = scheduleLeft(coupon, amortMonths);
  let before = left(amortMonths);
  for (let q = 0; q < 160 && share > 1e-6; q++) {
    if (balloonQuarter > 0 && q >= balloonQuarter) break;
    years += share / 4;
    const paying = Math.max(0, q - interestOnlyQuarters) * MONTHS_PER_QUARTER;
    const after = q >= interestOnlyQuarters ? left(amortMonths - paying - MONTHS_PER_QUARTER) : before;
    share *= (before > 0 ? after / before : 0) * stay;
    before = after;
  }
  return years;
}

/** The Treasury yield for as long as a product's rate is fixed: what the money lent costs. */
function fundingRate(catalog: Catalog, rates: MarketRates, product: number, lifeYears: number): number {
  const p = catalog.loans[product];
  if (!p) return 0;
  const months = p.rate.type === 'floating' ? 1 : p.rate.type === 'fixed' ? Math.max(1, Math.round(lifeYears * MONTHS_PER_YEAR)) : (p.rate.fixedMonths ?? 12);
  return treasuryYield(rates, months);
}

/** The arrays a reading of new loans' returns works in, made once for a catalog. Every month's loan plan writes each row of `plan`; the rest are emptied before they are used. */
interface ReturnsScratch {
  readonly plan: LoanPlan;
  readonly samples: readonly number[];
  readonly grid: LoanGrid;
  readonly flows: LoanFlows;
  readonly rates: LossRates;
  readonly lifetime: Float64Array;
  readonly undrawn: Float64Array;
}
const scratches = new WeakMap<Catalog, ReturnsScratch>();

function returnsScratch(catalog: Catalog): ReturnsScratch {
  const known = scratches.get(catalog);
  if (known) {
    // The loss rates need no emptying: `lossRates` writes every cell of them.
    for (const record of [known.grid, known.flows]) for (const value of Object.values(record)) if (ArrayBuffer.isView(value)) (value as Float64Array).fill(0);
    known.lifetime.fill(0);
    known.undrawn.fill(0);
    return known;
  }
  const grid = createLoanGrid({ banks: 1, products: catalog.loans.length, tiers: catalog.tiers, scheme: { kind: 'vintage', quarters: catalog.config.cohorts.playerVintageQuarters }, quantized: false });
  const made: ReturnsScratch = { plan: createLoanPlan(catalog), samples: catalog.loans.map(() => SAMPLE), grid, flows: createLoanFlows(grid), rates: createLossRates(grid), lifetime: new Float64Array(catalog.loans.length), undrawn: new Float64Array(catalog.loans.length) };
  scratches.set(catalog, made);
  return made;
}

/**
 * What a loan of every product made today is expected to earn and lose, in the economy as it
 * stands: on the pricing in force (last month's decisions) and the player's standards, terms
 * and tier limits, or on `lending` where it is given. Null for a product the bank does not offer.
 */
export function newLoanReturns(catalog: Catalog, calendar: Calendar, regional: RegionalModel | null, franchise: FranchiseModel | null, state: GameState, lending?: LendingDecisions): (LoanReturnView | null)[] {
  const { settings, bank } = state;
  const book = bank.loans;
  const { funnel } = catalog.config;
  const T = catalog.tiers;
  // A loan of every product made today on the bank's terms, in the economy as it stands, and what it is expected to lose over its life.
  const terms = lending ?? { pricingLevel: (state.decisions ?? settings).loanPricingLevel, standardsLevel: settings.loanStandardsLevel, offered: settings.loanOffered, terms: settings.loanTerms, tierLimits: settings.loanTierLimits };
  // Read every month of a forecast by the lending policy: its loans are made on the same arrays each time, emptied first.
  const { plan, samples, grid, flows, rates, lifetime, undrawn } = returnsScratch(catalog);
  const economy = state.macro?.values ?? null;
  planLoans(catalog, state.rates, { countyDeposits: 0, monthsOpen: 0 }, terms, plan, samples, economy);
  originate(grid, plan.volume, plan.coupon, plan.spread, catalog.loanTermMonths, flows, plan);
  const work = createConditionsWork(catalog);
  const conditions = playerConditions(catalog, regional, franchise, state, work, false);
  lossRates(catalog.credit, grid, 0, conditions, rates);
  const month = state.meta.monthIndex - 1;
  const basis = allowanceBasis(catalog, state, conditions, null, month, calendar.monthOfYear(state.meta.monthIndex), work);
  requiredAllowance(catalog, { ...book, grid }, lifetime, undrawn, rates, { ...basis, overlay: 0 });
  return catalog.loans.map((p, i) => {
    let lent = 0;
    let paid = 0;
    for (let t = 0; t < T; t++) {
      lent += plan.volume[i * T + t] as number;
      paid += (plan.volume[i * T + t] as number) * (plan.coupon[i * T + t] as number);
    }
    if (terms.offered?.[i] !== true || !(lent > 0)) return null;
    const rate = paid / lent;
    const lifeYears = averageLife(rate, p.term.amortMonths, catalog.loanInterestOnlyQuarters[i] as number, catalog.loanRules.balloonQuarter[i] as number, catalog.loanSmm[i] as number);
    const lifetimeLoss = ((lifetime[i] as number) + (undrawn[i] as number)) / lent;
    const loss = lifeYears > 0 ? lifetimeLoss / lifeYears : 0;
    const fee = lifeYears > 0 ? p.fees.upfront / lifeYears : 0;
    const funding = fundingRate(catalog, state.rates, i, lifeYears);
    const servicing = funnel.returns.servicingCost[p.family];
    const margin = rate + fee - loss - funding - servicing;
    const capital = (catalog.loanRiskWeight[i] as number) * funnel.returns.capitalShareOfRiskWeightedAssets;
    return { rate, fee, lifeYears, lifetimeLoss, loss, funding, servicing, margin, capital, returnOnCapital: capital > 0 ? margin / capital : 0 };
  });
}

export function lendingView(catalog: Catalog, calendar: Calendar, regional: RegionalModel | null, franchise: FranchiseModel | null, state: GameState): LendingView {
  const { settings, bank } = state;
  const book = bank.loans;
  const { tiers, funnel } = catalog.config;
  const T = catalog.tiers;
  const slots = catalog.pipelineSlots;
  const due = catalog.pipelineDue;
  const economy = state.macro?.values ?? null;
  const returnsOf = newLoanReturns(catalog, calendar, regional, franchise, state);

  const waitingByFamily = new Float64Array(catalog.families.length);
  const closedByFamily = new Float64Array(catalog.families.length);
  const effects = noTermEffects();
  const products = catalog.loans.map((p, i): LendingProductView => {
    const issued=p.id.startsWith('credit_card_')?issuingDesk(state.entityBooks?.services?.desks)?.history.at(-1):undefined;
    const statement=issued?.issuing?.books.find(b=>b.id===p.id);
    const offered = settings.loanOffered[i] === true||(p.id==='securities_based'&&brokerAvailable(state,'credit'))||!!(issued?.authority&&statement&&state.businesses.cases.some(b=>b.status==='effective'&&b.terms.issuing&&(p.id==='credit_card_business'?b.terms.issuing.businessShare>0:b.terms.issuing.businessShare<1)));
    const rows = (values: ArrayLike<number>) => Array.from({ length: T }, (_, t) => (values[i * T + t] as number) / CENTS);
    // At a month end nothing is left in the slot of loans due at once: the next slot closes in the coming month.
    const pipeline = new Array<number>(due - 1).fill(0);
    let waiting = 0;
    for (let t = 0; t < T; t++) {
      const base = (i * T + t) * slots;
      for (let s = 1; s < due; s++) pipeline[s - 1] = (pipeline[s - 1] as number) + (book.pipeline.volume[base + s] as number) / CENTS;
      for (let s = due; s < slots; s++) waiting += (book.pipeline.volume[base + s] as number) / CENTS;
    }
    const family = catalog.loanFamily[i] as number;
    const closed = (book.flows.originated[i] as number) / CENTS;
    waitingByFamily[family] = (waitingByFamily[family] as number) + waiting;
    closedByFamily[family] = (closedByFamily[family] as number) + closed;

    // What the standards and the terms approve of each tier today.
    termEffects(catalog, i, settings.loanTerms, effects);
    const standards = tiers.standards[(settings.loanStandardsLevel[i] as number) - 1];
    const tightening = economy ? (economy[catalog.loanTighteningAt[i] as number] as number) : 0;
    const approving = Math.max(0, 1 - funnel.tightening.effect * tightening) * effects.approval;
    const approvalRates = Array.from({ length: T }, (_, t) => Math.min(1, (standards?.approval[t] ?? 0) * approving));

    const returns = returnsOf[i] ?? null;
    return {
      id: p.id,
      name: p.name,
      family: p.family,
      offered,
      terms: catalog.terms.flatMap((term, k) => {
        const spec = funnel.terms[k];
        if (!term.applies[i] || !spec) return [];
        return [{ id: spec.id, label: spec.label, what: spec.what, chosen: spec.options[settings.loanTerms[i * catalog.terms.length + k] as number]?.id ?? spec.default, standard: spec.default, options: spec.options.map((option) => ({ ...option })) }];
      }),
      tierLimits: Array.from({ length: T }, (_, t) => settings.loanTierLimits[i * T + t] as number),
      approvalRates:issued?.issuing?catalog.config.issuing.approve.map((rate,k)=>k<(issued.issuing?.policy.tier??0)?rate:0):approvalRates,
      applications: rows(book.applied),
      approved: rows(book.approved),
      booked: rows(book.booked),
      closed,
      waitedOut: (book.waitedOut[i] as number) / CENTS,
      pipeline,
      waiting,
      closingMonths: catalog.loanClosingMonths[i] as number,
      returns,
    };
  });
  const perMonth = lendingCapacityOf(catalog, state);
  const guest = state.franchise;
  return {
    tiers: tiers.labels.map((label, t) => ({ label, consumer: tiers.consumer.names[t] ?? '', commercial: tiers.commercial.names[t] ?? '' })),
    products,
    capacity: catalog.families.map((family, f) => ({ family, perMonth: (perMonth[f] as number) / CENTS, closed: closedByFamily[f] as number, waiting: waitingByFamily[f] as number })),
    offices: { branches: guest ? guest.branches.reduce((a, b) => a + b, 0) : 1, loanOffices: guest ? guest.loanOffices.reduce((a, b) => a + b, 0) : 0 },
    pullThrough: funnel.pullThrough,
    patienceMonths: funnel.pipeline.patienceMonths,
    falloutPerMonth: funnel.pipeline.falloutPerMonth,
  };
}
