/**
 * Enforcement and prompt corrective action's statutory limits (10_capital_and_regulation.md
 * §4.1, §5, §6.3) for the player's bank.
 *
 * The ladder: a report calls for an action by its composite (a board resolution or memorandum of
 * understanding at 3, a formal agreement at 4, a consent order at 5); a finding left past its
 * deadline raises the action in force a step, and a Bank Secrecy Act finding left past due brings
 * a consent order at once. A report that calls for less lifts the action a step at a time, none
 * while a finding stands past its deadline, and a consent order not while the bank stands under
 * the capital it requires. A consent order comes
 * with a civil money penalty and a capital directive, under which the bank is at best adequately
 * capitalized; a formal agreement and a consent order are public, hold the bank's growth and bar
 * new activities. A report that rates the bank a problem puts it on the problem bank list.
 *
 * The statutory limits follow the capital category as last measured: from undercapitalized down,
 * the bank's assets may not grow past the last quarter's average and new activities, approvals and
 * offices are barred (brokered deposits and the national rate cap follow the category already);
 * from significantly undercapitalized down, deposits are paid no more than the market's rate.
 *
 * Every limit is a hard gate (the owner's decision 6.P2). Growth is held where the bank seeks it:
 * it draws no more new deposit money than its room under the cap leaves, sells no wholesale
 * certificates and lends no borrowed money past what is left of the room (`MonthHold`). The
 * ladder moves in the game alone: a forecast holds the action in force, and keeps its limits.
 */
import { ENFORCEMENT_ACTIONS, PCA_CATEGORIES, type EnforcementAction, type FindingKind, type PcaCategory } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { Ratings } from '../bank/camels';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { FINDING } from './findings';
import { planLimits, wholesaleShare } from './plan';
import type { GameState } from './state';

const CENTS = 100;
const QUARTERS_PER_YEAR = MONTHS_PER_YEAR / MONTHS_PER_QUARTER;

/** Why an action moved: a report called for it, or a finding passed its deadline. */
export const ENFORCEMENT_REASONS = ['report', 'pastDue'] as const;
export type EnforcementReason = (typeof ENFORCEMENT_REASONS)[number];

export interface EnforcementEvent {
  readonly month: number;
  /** Positions among `ENFORCEMENT_ACTIONS` and `ENFORCEMENT_REASONS`. */
  readonly action: number;
  readonly reason: number;
}

export interface EnforcementState {
  /** The action in force (`ENFORCEMENT_ACTIONS`), and the month it was issued or last moved in (-1 with none ever). */
  action: number;
  since: number;
  /** Every move of the action, oldest first. */
  history: EnforcementEvent[];
  /** 1 while the bank is on the problem bank list: its last report rated it a problem. */
  problem: number;
  /** Average total assets of the last full quarter, cents: what growth is held to; 0 before the first quarter end. */
  quarterAssets: number;
  /** The month the bank last fell to undercapitalized or worse, which calls for a capital restoration plan; -1 while it stands above. */
  restoration: number;
  /** 1 once growth has been held, until nothing holds it: the player is told once. */
  held: number;
  /** A civil money penalty that came with a consent order, cents, paid the next month; and those paid, oldest first. */
  penaltyDue: number;
  penalties: { readonly month: number; readonly amount: number }[];
}

export function createEnforcementState(): EnforcementState {
  return { action: 0, since: -1, history: [], problem: 0, quarterAssets: 0, restoration: -1, held: 0, penaltyDue: 0, penalties: [] };
}

export function enforcementStateProblem(state: EnforcementState | undefined): string | null {
  if (!state || !Array.isArray(state.history) || !Array.isArray(state.penalties)) return 'this save keeps no record of enforcement';
  const whole = [state.action, state.since, state.problem, state.restoration, state.held].every((value) => Number.isInteger(value));
  const events = state.history.every((event) => Number.isInteger(event?.month) && Number.isInteger(event.action) && event.action >= 0 && event.action < ENFORCEMENT_ACTIONS.length && Number.isInteger(event.reason) && event.reason >= 0 && event.reason < ENFORCEMENT_REASONS.length);
  if (!whole || !events || state.action < 0 || state.action >= ENFORCEMENT_ACTIONS.length || !Number.isFinite(state.quarterAssets) || !Number.isFinite(state.penaltyDue)) return 'the enforcement of the save is not valid';
  return null;
}

const actionAt = (at: number): EnforcementAction => ENFORCEMENT_ACTIONS[at] as EnforcementAction;
const indexOf = (action: EnforcementAction): number => ENFORCEMENT_ACTIONS.indexOf(action);

/** The terms of an action; null with none. */
export function actionTerms(catalog: Catalog, action: EnforcementAction): Catalog['config']['enforcement']['actions']['formal'] | null {
  return action === 'none' ? null : catalog.config.enforcement.actions[action];
}

/** The action a report's composite calls for. */
export function actionForComposite(catalog: Catalog, composite: number): EnforcementAction {
  const table = catalog.config.enforcement.ladder.byComposite;
  return table[Math.min(table.length, Math.max(1, Math.round(composite))) - 1] as EnforcementAction;
}

/**
 * Where an action stands after a report that calls for `called`: raised to it at once, or lifted
 * toward it no more than `liftSteps` a report. `holdConsent` keeps a consent order in force where
 * it calls for less (the bank stands under the capital the order requires).
 */
export function actionAfterReport(catalog: Catalog, current: number, called: number, holdConsent: boolean): number {
  if (called >= current) return called;
  if (holdConsent && current === indexOf('consent')) return current;
  return Math.max(called, current - catalog.config.enforcement.ladder.liftSteps);
}

/** True where the bank's capital as last measured meets a consent order's levels. */
function meetsOrderCapital(catalog: Catalog, state: GameState): boolean {
  const capital = state.bank.capital;
  if (!capital) return true;
  const required = catalog.config.enforcement.consentOrder.capital;
  return capital.leverageRatio >= required.leverage && (!(capital.riskWeightedAssets > 0) || capital.totalRatio >= required.total);
}

/** What moved: the action before and after, and whether the bank went onto or came off the problem bank list. */
export interface EnforcementMove {
  readonly from: EnforcementAction;
  readonly to: EnforcementAction;
  /** The civil money penalty assessed with a consent order, cents; 0 with none. */
  readonly penalty: number;
}

function moveTo(catalog: Catalog, state: GameState, month: number, next: number, reason: EnforcementReason): EnforcementMove | null {
  const record = state.enforcement;
  const from = record.action;
  if (next === from) return null;
  record.action = next;
  record.since = month;
  record.history.push({ month, action: next, reason: ENFORCEMENT_REASONS.indexOf(reason) });
  const kept = catalog.config.enforcement.historyKept;
  if (record.history.length > kept) record.history.splice(0, record.history.length - kept);
  let penalty = 0;
  if (next === indexOf('consent') && from < next) {
    // A consent order comes with a civil money penalty, paid the next month and not deductible.
    const { fixed, perAssets } = catalog.config.enforcement.consentOrder.penalty;
    const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
    penalty = Math.round((fixed + perAssets * assets) * CENTS);
    record.penaltyDue += penalty;
  }
  return { from: actionAt(from), to: actionAt(next), penalty };
}

/**
 * The report of an exam, in the game: the action its composite calls for, at least the least an
 * action stands at while a finding is past due, and lifting none while one is (an order stands
 * until the bank does what it asks); and the problem bank list. Returns what moved.
 */
export function actOnReport(catalog: Catalog, state: GameState, month: number, rated: Ratings): { readonly move: EnforcementMove | null; readonly listed: boolean; readonly delisted: boolean } {
  const { ladder } = catalog.config.enforcement;
  let called = indexOf(actionForComposite(catalog, rated.composite));
  const pastDue = state.supervision.findings.some((finding) => finding.status === FINDING.pastDue);
  if (pastDue) called = Math.max(called, indexOf(ladder.pastDueAtLeast), state.enforcement.action);
  const move = moveTo(catalog, state, month, actionAfterReport(catalog, state.enforcement.action, called, !meetsOrderCapital(catalog, state)), 'report');
  const problem = rated.composite >= catalog.config.exams.problemFromComposite ? 1 : 0;
  const listed = problem === 1 && state.enforcement.problem === 0;
  const delisted = problem === 0 && state.enforcement.problem === 1;
  state.enforcement.problem = problem;
  return { move, listed, delisted };
}

/**
 * Findings that passed their deadline this month end, in the game: each month any does, the
 * action is raised a step (to no less than `pastDueAtLeast`), and to a consent order where one is
 * on a program of `pastDueConsent`.
 */
export function actOnPastDue(catalog: Catalog, state: GameState, month: number, pastDue: readonly FindingKind[]): EnforcementMove | null {
  if (pastDue.length === 0) return null;
  const { ladder } = catalog.config.enforcement;
  const consent = indexOf('consent');
  let next = Math.max(indexOf(ladder.pastDueAtLeast), Math.min(consent, state.enforcement.action + 1));
  if (pastDue.some((kind) => (ladder.pastDueConsent as readonly string[]).includes(kind))) next = consent;
  return moveTo(catalog, state, month, Math.max(next, state.enforcement.action), 'pastDue');
}

/** What holds the bank's growth. */
export type GrowthHolder = 'pca' | 'formal' | 'consent' | 'plan';

export interface Restrictions {
  /** The capital category as last measured, and the action in force. */
  readonly category: PcaCategory;
  readonly action: EnforcementAction;
  /** The most the bank's assets may come to at a month end, cents, and what sets it; null where nothing holds growth. */
  readonly growthCap: number | null;
  readonly growthBy: GrowthHolder | null;
  /** The most wholesale funding for a term may be of assets (the de novo plan's band); null where nothing holds it. */
  readonly wholesaleCap: number | null;
  /** What bars new products, lines of business, approvals and offices; null where nothing does. The de novo plan's own coverage is read apart (`planCoverage`). */
  readonly activitiesBarredBy: 'pca' | 'formal' | 'consent' | null;
  /** Deposits are paid no more than the market's rate (significantly undercapitalized). */
  readonly prevailingRates: boolean;
  /** Under an order to keep a set level of capital: at best adequately capitalized. */
  readonly capitalDirective: boolean;
}

/** True where an action's terms hold the bank to a set level of capital. */
export function underCapitalDirective(catalog: Catalog, state: GameState): boolean {
  return actionTerms(catalog, actionAt(state.enforcement.action))?.capitalDirective === true;
}

/** What limits the bank in `month`, on its capital as last measured and the action in force. A bank not yet measured has just been capitalized. */
export function restrictionsOf(catalog: Catalog, state: GameState, month: number): Restrictions {
  const { enforcement: rules } = catalog.config;
  const category: PcaCategory = state.bank.capital?.category ?? 'wellCapitalized';
  const action = actionAt(state.enforcement.action);
  const terms = actionTerms(catalog, action);
  const restricted = PCA_CATEGORIES.indexOf(category) >= PCA_CATEGORIES.indexOf(rules.pca.restrictedFrom);
  const last = state.summaries[state.summaries.length - 1]?.totalAssets ?? 0;
  const base = state.enforcement.quarterAssets > 0 ? state.enforcement.quarterAssets : last;
  let growthCap: number | null = null;
  let growthBy: GrowthHolder | null = null;
  const hold = (cap: number, by: GrowthHolder) => {
    if (growthCap === null || cap < growthCap) {
      growthCap = cap;
      growthBy = by;
    }
  };
  if (base > 0) {
    if (restricted) hold(Math.round(base * (1 + rules.pca.growthPerYear / QUARTERS_PER_YEAR)), 'pca');
    if (terms && terms.growthPerYear !== null && (action === 'formal' || action === 'consent')) hold(Math.round(base * (1 + terms.growthPerYear / QUARTERS_PER_YEAR)), action);
  }
  const plan = planLimits(catalog, state, month);
  if (plan) hold(plan.assets, 'plan');
  const activitiesBarredBy = restricted ? 'pca' : terms?.activitiesBarred && (action === 'formal' || action === 'consent') ? action : null;
  return {
    category,
    action,
    growthCap,
    growthBy,
    wholesaleCap: plan ? plan.wholesale : null,
    activitiesBarredBy,
    prevailingRates: PCA_CATEGORIES.indexOf(category) >= PCA_CATEGORIES.indexOf(rules.pca.prevailingRatesFrom),
    capitalDirective: terms?.capitalDirective === true,
  };
}

/**
 * How the month holds the bank's growth (a value of the month, `MonthWork.hold`): `room` under the
 * growth cap as the month opens, cents (null where nothing holds growth), the most new deposit money
 * it takes; and what it may still raise in wholesale funding and borrow to lend, cents (infinite
 * where nothing holds it), what is left of the room once its deposits are planned, spent as the
 * month raises and lends.
 */
export interface MonthHold {
  room: number | null;
  borrowRoom: number;
  /** True where the hold binds: the bank drew more new money last month than its room leaves, or its wholesale funding stands past the plan's band. */
  binds: boolean;
  /** What it may still raise in wholesale funding for a term (certificates through brokers and rate boards, term advances), cents, where the de novo plan's band on its funding mix holds it; infinite otherwise. */
  termRoom: number;
  /** True where wholesale funding for a term already stands past the plan's band. */
  fundingOutside: boolean;
  /** What holds it, where anything does: the growth cap's holder, or the plan's band on wholesale funding. */
  by: GrowthHolder | 'planFunding' | null;
}

export const noHold = (): MonthHold => ({ room: null, borrowRoom: Number.POSITIVE_INFINITY, binds: false, termRoom: Number.POSITIVE_INFINITY, fundingOutside: false, by: null });

/**
 * The month's hold, from what limits the bank and its books as the last month left them: the room
 * under its growth cap, which its new deposit money takes first and what it borrows and raises then
 * shares. `expected` is the new deposit money the bank drew last month, cents: where it is more than
 * the room, the hold binds.
 */
export function monthHold(catalog: Catalog, state: GameState, limits: Restrictions, expected: number, into: MonthHold = noHold()): MonthHold {
  Object.assign(into, noHold());
  if (limits.growthCap !== null) {
    const assets = state.summaries[state.summaries.length - 1]?.totalAssets ?? 0;
    const room = limits.growthCap - assets;
    into.room = room;
    into.borrowRoom = Math.max(0, room);
    into.binds = room <= 0 || expected > room;
    into.by = limits.growthBy;
  }
  if (limits.wholesaleCap !== null) {
    // Wholesale funding for a term as a share of assets once `x` more is raised is (w + x) / (a + x).
    const share = wholesaleShare(catalog, state.bank);
    const cap = limits.wholesaleCap;
    if (share >= cap) {
      into.termRoom = 0;
      into.fundingOutside = true;
      into.binds = true;
      into.by ??= 'planFunding';
    } else if (cap < 1) {
      const assets = state.summaries[state.summaries.length - 1]?.totalAssets ?? 0;
      into.termRoom = Math.max(0, ((cap - share) * assets) / (1 - cap));
    }
  }
  return into;
}

/** True where the month's hold binds: the bank drew more new money last month than its room leaves, or its wholesale funding stands past the plan's band. */
export const holdBinds = (hold: MonthHold): boolean => hold.binds;

/** Month end: at a quarter end, the quarter's average assets, which the next quarter's growth is held to. */
export function recordQuarterAssets(state: GameState): void {
  const quarter = state.summaries.slice(-MONTHS_PER_QUARTER);
  if (quarter.length > 0) state.enforcement.quarterAssets = Math.round(quarter.reduce((sum, s) => sum + s.totalAssets, 0) / quarter.length);
}

/** Month end: whether the bank has fallen to undercapitalized or worse, which calls for a capital restoration plan. True in the month it first does. */
export function recordRestoration(catalog: Catalog, state: GameState, month: number): boolean {
  const category = state.bank.capital?.category ?? 'wellCapitalized';
  const below = PCA_CATEGORIES.indexOf(category) >= PCA_CATEGORIES.indexOf(catalog.config.enforcement.pca.restrictedFrom);
  const first = below && state.enforcement.restoration < 0;
  state.enforcement.restoration = below ? (first ? month : state.enforcement.restoration) : -1;
  return first;
}

/** Read model for Risk > Regulatory status and Exams and findings, and Industry: enforcement actions made public. Dollars. */
export interface EnforcementView {
  /** The action in force and the month it was issued or last moved in; null with none. */
  readonly action: EnforcementAction;
  readonly since: number | null;
  readonly terms: { readonly growthPerYear: number | null; readonly activitiesBarred: boolean; readonly public: boolean; readonly capitalDirective: boolean } | null;
  /** A consent order's capital levels and whether the bank meets them; null under any other action. */
  readonly orderCapital: { readonly leverage: number; readonly total: number; readonly met: boolean } | null;
  readonly problemBank: boolean;
  readonly history: readonly { readonly month: number; readonly action: EnforcementAction; readonly reason: EnforcementReason }[];
  /** What limits the bank in the coming month. */
  readonly restrictions: {
    readonly category: PcaCategory;
    readonly growthCap: number | null;
    readonly growthBy: GrowthHolder | null;
    readonly wholesaleCap: number | null;
    readonly activitiesBarredBy: 'pca' | 'formal' | 'consent' | null;
    readonly prevailingRates: boolean;
    readonly capitalDirective: boolean;
    /** The month a capital restoration plan was first called for; null while the bank stands above undercapitalized. */
    readonly restorationSince: number | null;
    /** What the bank's assets came to at the last month end, against the cap. */
    readonly assets: number;
  };
  /** Civil money penalties that came with a consent order: the one due, and those paid. */
  readonly penaltyDue: number;
  readonly penalties: readonly { readonly month: number; readonly amount: number }[];
  /** The other banks: how many stand under each action, and those made public (formal agreements and consent orders) with their assets; null in a game without them. */
  readonly industry: { readonly byAction: Readonly<Record<EnforcementAction, number>>; readonly public: readonly { readonly bank: number; readonly name: string; readonly action: EnforcementAction; readonly since: number; readonly assets: number }[] } | null;
}

export function enforcementView(catalog: Catalog, state: GameState, industry: EnforcementView['industry']): EnforcementView {
  const record = state.enforcement;
  const month = state.meta.monthIndex;
  const action = actionAt(record.action);
  const terms = actionTerms(catalog, action);
  const limits = restrictionsOf(catalog, state, month);
  const required = catalog.config.enforcement.consentOrder.capital;
  return {
    action,
    since: action === 'none' || record.since < 0 ? null : record.since,
    terms: terms ? { growthPerYear: terms.growthPerYear, activitiesBarred: terms.activitiesBarred, public: terms.public, capitalDirective: terms.capitalDirective } : null,
    orderCapital: action === 'consent' ? { leverage: required.leverage, total: required.total, met: meetsOrderCapital(catalog, state) } : null,
    problemBank: record.problem === 1,
    history: record.history.map((event) => ({ month: event.month, action: actionAt(event.action), reason: ENFORCEMENT_REASONS[event.reason] as EnforcementReason })),
    restrictions: {
      category: limits.category,
      growthCap: limits.growthCap === null ? null : limits.growthCap / CENTS,
      growthBy: limits.growthBy,
      wholesaleCap: limits.wholesaleCap,
      activitiesBarredBy: limits.activitiesBarredBy,
      prevailingRates: limits.prevailingRates,
      capitalDirective: limits.capitalDirective,
      restorationSince: record.restoration >= 0 ? record.restoration : null,
      assets: (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS,
    },
    penaltyDue: record.penaltyDue / CENTS,
    penalties: record.penalties.map((entry) => ({ month: entry.month, amount: entry.amount / CENTS })),
    industry,
  };
}
