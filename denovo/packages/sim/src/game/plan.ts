/**
 * The de novo business plan (10_capital_and_regulation.md §5): the three years the regulator
 * approved with the charter, quarter by quarter, as the new game's projection gave them on the
 * consensus economy with the bank's settings as it opened, and the products and lines of
 * business it covers. Each quarter end of the period the bank's own figures are set beside it.
 *
 * A material departure needs the regulator's prior non-objection, which is a hard gate (the
 * owner's decision 6.P2): the bank grows no further than the plan's band over its assets, raises
 * no wholesale funding past the band over the plan's share, and adds no product or line of
 * business the plan does not cover, until the regulator does not object to an amended plan that
 * allows it (`amendPlan`, an application of `applications.ts`). Falling short of the plan cannot be gated: examiners judge management on how far the
 * bank stands from it either way (`planDeviation`).
 */
import { recentIncome } from '../accounting/period';
import { MONTHS_PER_QUARTER } from '../core/time';
import type { Catalog } from '../bank/catalog';
import { grossLoans, netAssets, totalAssets, totalDeposits } from '../bank/measures';
import type { PlayerBank } from '../bank/bank';
import type { GameState } from './state';

/** What the plan keeps of each quarter end: cents, but net income the quarter's, and wholesale funding for a term (`wholesaleShare`) a share of assets. */
export const PLAN_FIGURES = ['assets', 'loans', 'deposits', 'equity', 'netIncome', 'wholesale'] as const;
export type PlanFigure = (typeof PLAN_FIGURES)[number];
const F = PLAN_FIGURES.length;
const AT = Object.fromEntries(PLAN_FIGURES.map((id, i) => [id, i])) as Record<PlanFigure, number>;

export interface BusinessPlan {
  /** Quarter × `PLAN_FIGURES`: what the plan projected at each quarter end of the de novo period. */
  readonly planned: Float64Array;
  /** By quarter: the month of the game it ends in. */
  readonly endsAt: Int32Array;
  /** The same, as the bank's books stood at each quarter end; `reported` quarters have been written. */
  readonly actual: Float64Array;
  reported: number;
  /** By loan product and by deposit product: 1 where the plan covers it; `partners` 1 where it covers lending through partners. */
  readonly loans: Uint8Array;
  readonly deposits: Uint8Array;
  partners: number;
  /** 1 while the bank stood outside the plan's band at the last quarter end: the player is told once. */
  outside: number;
}

/** Quarters of the de novo period. */
export const planQuarters = (catalog: Catalog): number => Math.floor(catalog.config.capital.deNovo.months / MONTHS_PER_QUARTER);

/**
 * Wholesale funding, as the plan's funding mix reads it, as a share of assets: the certificates
 * the bank sells through brokers and rate boards and the Home Loan Bank's advances for a term.
 * What it borrows overnight to cover a day's shortfall is its liquidity, not the mix of its
 * funding, and is left out. Assets, not liabilities: a new bank's liabilities are a small part of
 * what its equity funds, and a share of them swings with every month.
 */
export function wholesaleShare(catalog: Catalog, bank: PlayerBank): number {
  const assets = totalAssets(catalog, bank.ledger.balances);
  let wholesale = bank.finance.issues.reduce((v,i)=>v+(i.terms.entity===1&&i.terms.kind!=='preferred'?i.par:0),0);
  for (const { product } of catalog.certificates) wholesale += bank.deposits.balance[product] as number;
  const { balance } = bank.borrowings.advances;
  for (let k = 0; k < balance.length; k++) wholesale += balance[k] as number;
  return assets > 0 ? wholesale / assets : 0;
}

/** A quarter end's figures from the bank's books; `netIncome` is the quarter's, from the month summaries. */
function figuresOf(catalog: Catalog, state: GameState, netIncome: number, into: Float64Array, at: number): void {
  const balances = state.bank.ledger.balances;
  into[at + AT.assets] = totalAssets(catalog, balances);
  into[at + AT.loans] = grossLoans(catalog, balances);
  into[at + AT.deposits] = totalDeposits(catalog, balances);
  into[at + AT.equity] = netAssets(catalog, balances);
  into[at + AT.netIncome] = netIncome;
  into[at + AT.wholesale] = wholesaleShare(catalog, state.bank);
}

/** The quarter's net income: the last three month summaries. */
const quarterIncome = (state: GameState): number => recentIncome(state.summaries, MONTHS_PER_QUARTER).total;

/**
 * Builds the plan from a projection of the bank as it opens: `project` plays a copy forward
 * `months` months and calls back with the copy after each. The plan covers the kinds of lending
 * the bank opens offering, and lending through partners where it opens looking for partners; a
 * bank opened with no business model (headless runs and tests) offers every product, and its plan
 * covers partners too. What the bank decides before its first month is in the plan: the engine
 * builds it again as each change is made.
 */
export function buildPlan(catalog: Catalog, state: GameState, isQuarterEnd: (month: number) => boolean, project: (months: number, observe: (copy: GameState, month: number) => void) => void): BusinessPlan {
  const quarters = planQuarters(catalog);
  const planned = new Float64Array(quarters * F);
  const endsAt = new Int32Array(quarters);
  let q = 0;
  for (let month = state.meta.monthIndex; q < quarters; month++) if (isQuarterEnd(month)) endsAt[q++] = month;
  q = 0;
  project((endsAt[quarters - 1] as number) + 1 - state.meta.monthIndex, (copy, month) => {
    if (!isQuarterEnd(month) || q >= quarters) return;
    figuresOf(catalog, copy, quarterIncome(copy), planned, q * F);
    q += 1;
  });
  // A projection cut short (the bank closed in it) carries its last quarter on.
  for (let k = Math.max(1, q); k < quarters; k++) planned.copyWithin(k * F, (k - 1) * F, k * F);
  const { settings } = state;
  return {
    planned,
    endsAt,
    actual: new Float64Array(quarters * F),
    reported: 0,
    loans: Uint8Array.from(catalog.loans, (_, i) => (settings.loanOffered[i] === true || (settings.loanOpens[i] as number) >= 0 ? 1 : 0)),
    deposits: Uint8Array.from(catalog.deposits, (_, i) => (settings.depositOffered[i] === true ? 1 : 0)),
    partners: state.setup.businessModel === null || catalog.config.programs.partners.development[settings.partners.development]?.id !== 'none' ? 1 : 0,
    outside: 0,
  };
}

export function planProblem(catalog: Catalog, plan: BusinessPlan | null | undefined): string | null {
  if (plan === null) return null;
  const quarters = planQuarters(catalog);
  const whole = plan && plan.planned instanceof Float64Array && plan.planned.length === quarters * F && plan.endsAt instanceof Int32Array && plan.endsAt.length === quarters && plan.actual instanceof Float64Array && plan.actual.length === quarters * F && plan.loans instanceof Uint8Array && plan.loans.length === catalog.loans.length && plan.deposits instanceof Uint8Array && plan.deposits.length === catalog.deposits.length;
  if (!whole) return 'this save was made with a different business plan';
  if (!Number.isInteger(plan.reported) || plan.reported < 0 || plan.reported > quarters || ![plan.partners, plan.outside].every((flag) => flag === 0 || flag === 1)) return 'the business plan of the save is not valid';
  return null;
}

/** The plan's figure for a quarter. */
export const plannedAt = (plan: BusinessPlan, quarter: number, figure: PlanFigure): number => plan.planned[quarter * F + AT[figure]] as number;
export const actualAt = (plan: BusinessPlan, quarter: number, figure: PlanFigure): number => plan.actual[quarter * F + AT[figure]] as number;

/**
 * The regulator's non-objection to an amended plan, granted in `month` (10 §5): the assets, loans and
 * deposits of the quarters still to end times what was asked, the share of wholesale funding for a
 * term raised by it, and the kinds of lending and partners asked for covered from now.
 */
export function amendPlan(plan: BusinessPlan, ask: { readonly assets: number; readonly wholesale: number; readonly loans: readonly number[]; readonly partners: boolean }, month: number): void {
  plan.endsAt.forEach((end, q) => {
    if (end < month) return;
    for (const figure of ['assets', 'loans', 'deposits'] as const) plan.planned[q * F + AT[figure]] = (plan.planned[q * F + AT[figure]] as number) * ask.assets;
    plan.planned[q * F + AT.wholesale] = (plan.planned[q * F + AT.wholesale] as number) + ask.wholesale;
  });
  for (const i of ask.loans) if (i >= 0 && i < plan.loans.length) plan.loans[i] = 1;
  if (ask.partners) plan.partners = 1;
}

/** True inside the de novo period, where the bank has a plan: `month` is the month about to be played or being played. */
export const inPlanPeriod = (catalog: Catalog, state: GameState, month: number): boolean => state.plan !== null && month < catalog.config.capital.deNovo.months;

/** How far a quarter's figures stand from the plan's: assets over the plan's less one, and wholesale funding's share over the plan's, in points. */
export function departureAt(plan: BusinessPlan, quarter: number): { readonly assets: number; readonly wholesale: number } {
  const planned = plannedAt(plan, quarter, 'assets');
  return {
    assets: planned > 0 ? actualAt(plan, quarter, 'assets') / planned - 1 : 0,
    wholesale: actualAt(plan, quarter, 'wholesale') - plannedAt(plan, quarter, 'wholesale'),
  };
}

/** Whether a departure stands outside the plan's band. */
export function outsideBand(catalog: Catalog, departure: { readonly assets: number; readonly wholesale: number }): boolean {
  const band = catalog.config.enforcement.deNovoPlan;
  return Math.abs(departure.assets) > band.assetBand || departure.wholesale > band.fundingBand;
}

/**
 * At a quarter end of the de novo period: the bank's figures are set beside the plan's. Returns
 * the departure where the bank now first stands outside the band (the player is told), else null.
 */
export function recordPlanQuarter(catalog: Catalog, state: GameState): { readonly assets: number; readonly wholesale: number } | null {
  const plan = state.plan;
  if (!plan || plan.reported >= planQuarters(catalog)) return null;
  const quarter = plan.reported;
  figuresOf(catalog, state, quarterIncome(state), plan.actual, quarter * F);
  plan.reported += 1;
  const departure = departureAt(plan, quarter);
  const outside = outsideBand(catalog, departure);
  const told = outside && plan.outside === 0;
  plan.outside = outside ? 1 : 0;
  return told ? departure : null;
}

/**
 * What examiners read of the plan (management's plan deviation): the larger of how far the bank's
 * assets stood from the plan's at the last quarter end and how far its wholesale funding stood
 * over the plan's share; null outside the de novo period, without a plan, or before a quarter end.
 */
export function planDeviation(catalog: Catalog, state: GameState, month: number): number | null {
  const plan = state.plan;
  if (!plan || !inPlanPeriod(catalog, state, month) || plan.reported === 0) return null;
  const departure = departureAt(plan, plan.reported - 1);
  return Math.max(Math.abs(departure.assets), Math.max(0, departure.wholesale));
}

/**
 * What the plan holds the bank to in the quarter of `month`: the most its assets may come to,
 * cents, and the most wholesale funding for a term may be of its assets; null outside the period.
 */
export function planLimits(catalog: Catalog, state: GameState, month: number): { readonly assets: number; readonly wholesale: number } | null {
  const plan = state.plan;
  if (!plan || !inPlanPeriod(catalog, state, month)) return null;
  // The quarter under way: the first whose end is still to come.
  let quarter = plan.endsAt.findIndex((end) => end >= month);
  if (quarter < 0) quarter = planQuarters(catalog) - 1;
  const band = catalog.config.enforcement.deNovoPlan;
  return { assets: Math.round(plannedAt(plan, quarter, 'assets') * (1 + band.assetBand)), wholesale: plannedAt(plan, quarter, 'wholesale') + band.fundingBand };
}

/**
 * What the plan covers, for a patch that adds a product or a line of business; null outside the
 * de novo period, and before the bank's first month, when what it adds joins the plan. A loan product is covered where the plan lends in its kind of lending (another
 * mortgage for a bank that makes mortgages is no new line); a deposit product always is (no new
 * product of significant risk, 10 §5).
 */
export function planCoverage(catalog: Catalog, state: GameState): { readonly loans: readonly boolean[]; readonly partners: boolean } | null {
  const plan = state.plan;
  // Before the bank's first month what it adds joins the plan, which is projected again with it.
  if (!plan || state.decisions === null || !inPlanPeriod(catalog, state, state.meta.monthIndex)) return null;
  const families = new Set(catalog.loans.filter((_, i) => plan.loans[i] === 1).map((p) => p.family));
  return { loans: catalog.loans.map((p) => families.has(p.family)), partners: plan.partners === 1 };
}

/** Read model for New game > the business plan, and Home: how the bank stands against its plan. Dollars. */
export interface BusinessPlanView {
  readonly businessGrants: readonly { id: number; line: string }[];
  /** False where the game has no plan (a game started outside the engine's new game). */
  readonly approved: boolean;
  /** Months of the de novo period left, counting the coming one; 0 once it is over. */
  readonly monthsLeft: number;
  /** Each quarter of the period: what the plan projected, and the bank's own figures once the quarter has ended (null before). */
  readonly quarters: readonly {
    readonly endsAt: number;
    readonly planned: Readonly<Record<PlanFigure, number>>;
    readonly actual: Readonly<Record<PlanFigure, number>> | null;
    /** Assets over the plan's less one, and wholesale funding's share of assets over the plan's, where reported. */
    readonly departure: { readonly assets: number; readonly wholesale: number } | null;
    readonly outside: boolean;
  }[];
  /** The bands a departure needs the regulator's non-objection beyond. */
  readonly assetBand: number;
  readonly fundingBand: number;
  /** What the plan holds the bank to in the coming month; null outside the period. */
  readonly limits: { readonly assets: number; readonly wholesale: number } | null;
  /** The products and lines of business the plan covers, by id. */
  readonly loanProducts: readonly string[];
  readonly depositProducts: readonly string[];
  readonly partners: boolean;
  /** What examiners would read of the plan today. */
  readonly deviation: number | null;
}

export function businessPlanView(catalog: Catalog, state: GameState): BusinessPlanView {
  const plan = state.plan;
  const month = state.meta.monthIndex;
  const band = catalog.config.enforcement.deNovoPlan;
  const dollars = (figure: PlanFigure, value: number) => (figure === 'wholesale' ? value : value / 100);
  const record = (from: Float64Array, quarter: number) => Object.fromEntries(PLAN_FIGURES.map((id, f) => [id, dollars(id, from[quarter * F + f] as number)])) as Record<PlanFigure, number>;
  const limits = planLimits(catalog, state, month);
  return {
    approved: plan !== null,
    businessGrants: state.businesses.cases.filter(c => c.status !== "cancelled" && c.status !== "refused" && c.reviews.some(r => r.kind === "plan" && r.granted)).map(c => ({ id: c.id, line: c.terms.line })),
    monthsLeft: plan ? Math.max(0, catalog.config.capital.deNovo.months - month) : 0,
    quarters: plan
      ? Array.from({ length: planQuarters(catalog) }, (_, q) => {
          const reported = q < plan.reported;
          const departure = reported ? departureAt(plan, q) : null;
          return { endsAt: plan.endsAt[q] as number, planned: record(plan.planned, q), actual: reported ? record(plan.actual, q) : null, departure, outside: departure !== null && outsideBand(catalog, departure) };
        })
      : [],
    assetBand: band.assetBand,
    fundingBand: band.fundingBand,
    limits: limits ? { assets: limits.assets / 100, wholesale: limits.wholesale } : null,
    loanProducts: plan ? catalog.loans.filter((_, i) => plan.loans[i] === 1).map((p) => p.id) : [],
    depositProducts: plan ? catalog.deposits.filter((_, i) => plan.deposits[i] === 1).map((p) => p.id) : [],
    partners: plan?.partners === 1,
    deviation: planDeviation(catalog, state, month),
  };
}

/** A general amendment or approval for a loan product never covers a new
 * business. The grant belongs to the signed scope, including its route.
 * Add-ons within an effective line share its coverage (9.P1c, 6.4.6). */
export function needsBusinessReview(catalog: Catalog, month: number, addon: boolean): boolean {
  return !addon && month < catalog.config.capital.deNovo.months;
}
