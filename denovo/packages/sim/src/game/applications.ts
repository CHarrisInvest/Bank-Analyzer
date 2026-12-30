import { authorizedFiling, consentFor, currentConsent, entryConsent, filingTerms, promised, supportMost } from '../governance/consent';
/**
 * Applications (10_capital_and_regulation.md §5, §7, §11, §13): one engine for everything the
 * bank asks of its regulators and lenders. A branch; an approval to lend under a government
 * guarantee (07 §13); membership of its Federal Home Loan Bank; the FDIC's waiver to take brokered
 * deposits while adequately capitalized; the regulator's non-objection to an amended de novo
 * business plan; a conversion to another charter; Fed formation and FHC notice (06 §1).
 *
 * Each is filed in a month, costs what preparing it does once, and is decided a number of months
 * later on the bank as it then stands. The odds are a logistic sum of the kind's own and what the
 * regulator reads: the last report's composite, the capital category, the rating under the
 * Community Reinvestment Act where the kind reads it, and a memorandum of understanding, which also
 * slows discretionary applications by a month. The law's own gates are hard (the owner's decision 6.P2): an
 * office, a kind of lending, an approval or a plan amended while prompt corrective action, a formal
 * agreement or a consent order bars new activities; a branch, an approval or membership while the
 * bank is short of the capital each needs; a waiver unless the bank is adequately capitalized; a
 * charter conversion from a bank rated 4 or 5. The odds themselves are soft.
 *
 * The game draws from the regulation stream; a forecast draws nothing, and takes an application as
 * granted where its odds are at least the config's `likely`. Membership asked for before the bank
 * opens comes with its charter, decided in its first month as a forecast would.
 */
import { APPLICATION_KINDS, BRANCH_KINDS, CAMELS_COMPONENTS, CHARTERS, ENFORCEMENT_ACTIONS, PCA_CATEGORIES, type ApplicationKind, type BusinessCase, type Charter, type CraRating, type DecisionArea, type EnforcementAction, type PcaCategory } from '@denovo/config';
import { canRespond } from '../corporate/supervision';
import { canFile, qualifies } from '../corporate/organization';
import { fromDollars, roundHalfAway } from '../core/money';
import { createCalendar } from '../core/time';
import { monthIndex } from '../core/ids';
import { homeLoanBankOpen, lendersCategory, windowCredit, type WindowCredit } from '../bank/borrowing';
import { RATING_SLOTS } from '../bank/camels';
import type { Catalog } from '../bank/catalog';
import { craRatingsFrom } from '../bank/cra';
import { totalAssets } from '../bank/measures';
import type { AddedCosts } from '../bank/opex';
import { exp } from '../core/dmath';
import type { Rng } from '../core/rng';
import type { MarketModel } from '../markets/model';
import { charterFees, reserveDividendRate, reserveMember, reserveStockHeld, reserveStockRequired } from './charter';
import { priceLevel } from './compliance';
import { restrictionsOf } from './enforcement';
import { countyLabel } from './network';
import { examinerOf } from './supervision';
import { actualAt, amendPlan, inPlanPeriod, plannedAt } from './plan';
import { APPROVAL } from './programs';
import { fundingStandingOf } from './sales';
import type { PatchStanding, PlayerDecisions } from './decisions';
import type { ChangeEntry, ChangeReason, GameState } from './state';

const CENTS = 100;

/** An application's kind by name, as kept. */
export const KIND_AT = Object.fromEntries(APPLICATION_KINDS.map((kind, i) => [kind, i])) as Readonly<Record<ApplicationKind, number>>;
const kindAt = (at: number): ApplicationKind => APPLICATION_KINDS[at] as ApplicationKind;

/** What an amended de novo plan asks (10 §5). */
export interface PlanAsk {
  /** The plan's assets, loans and deposits for the quarters still to come, times this: 1 asks no more growth. */
  readonly assets: number;
  /** Points of assets added to the plan's share of wholesale funding for a term. */
  readonly wholesale: number;
  /** Loan products, by position, whose kinds of lending join the plan. */
  readonly loans: readonly number[];
  /** True where lending through partners joins the plan. */
  readonly partners: boolean;
}

export interface Application {
  /** Entering a new state requires the original office mandate again before commitment. */
  stateEntry?: true;
  readonly id: number;
  /** Position among `APPLICATION_KINDS`. */
  readonly kind: number;
  /** What it is for: an approval's id, a county's position for a branch, a charter; '' for membership, a waiver and a plan amended. */
  readonly target: string;
  /** The month it was filed and the month it is decided. */
  readonly filed: number;
  readonly decides: number;
  /** What preparing it cost, dollars at opening prices, paid as it was filed. */
  readonly cost: number;
  /** An amended plan: what it asks; null for every other kind. */
  readonly plan: PlanAsk | null;
}

export interface DecidedApplication {
  readonly id: number;
  readonly kind: number;
  readonly target: string;
  readonly filed: number;
  readonly decided: number;
  readonly cost: number;
  /** 1 granted, 0 refused. */
  readonly granted: number;
  /** The odds it was decided on. */
  readonly odds: number;
}

export interface ApplicationsState {
  /** Filed and not yet decided, in the order filed. */
  pending: Application[];
  /** Decided, oldest first. */
  decided: DecidedApplication[];
  nextId: number;
  /** The month the waiver to take brokered deposits lapses in, the first it is no longer held; -1 with none. */
  waiverUntil: number;
  /** 1 where membership of the Home Loan Bank has been granted and the bank has yet to join. */
  membership: number;
  /** Who applied for membership, while it is pending or granted and not yet taken up: the player, or the funding rule with its reason (5.10.5). */
  membershipBy: FiledBy | null;
}

export function createApplicationsState(): ApplicationsState {
  return { pending: [], decided: [], nextId: 1, waiverUntil: -1, membership: 0, membershipBy: null };
}

export function applicationsStateProblem(state: ApplicationsState | undefined): string | null {
  if (!state || !Array.isArray(state.pending) || !Array.isArray(state.decided)) return 'this save keeps no record of the bank’s applications';
  const whole = [state.nextId, state.waiverUntil, state.membership].every((value) => Number.isInteger(value));
  const known = (entry: { readonly id: number; readonly kind: number; readonly target: string; readonly filed: number }) => Number.isInteger(entry?.id) && entry.id < state.nextId && Number.isInteger(entry.kind) && entry.kind >= 0 && entry.kind < APPLICATION_KINDS.length && typeof entry.target === 'string' && Number.isInteger(entry.filed);
  const pending = state.pending.every((entry) => known(entry) && Number.isInteger(entry.decides) && entry.decides >= entry.filed && Number.isFinite(entry.cost) && (entry.plan === null || (Number.isFinite(entry.plan?.assets) && Number.isFinite(entry.plan.wholesale) && Array.isArray(entry.plan.loans))));
  const decided = state.decided.every((entry) => known(entry) && Number.isInteger(entry.decided) && (entry.granted === 0 || entry.granted === 1) && Number.isFinite(entry.odds) && Number.isFinite(entry.cost));
  if (!whole || !pending || !decided || (state.membership !== 0 && state.membership !== 1) || (state.membershipBy !== null && typeof state.membershipBy?.mode !== 'string')) return 'the applications of the save are not valid';
  return null;
}

/** What weighed on an application's odds, logits by what the regulator read. */
export interface OddsParts {
  readonly kind: number;
  readonly composite: number;
  readonly category: number;
  readonly cra: number;
  readonly informal: number;
  readonly plan: number;
}

/** Why an application is refused whatever its odds: barred by prompt corrective action or an action, short of the capital it needs, or rated past the line the regulator entertains it from. */
export type ApplicationBar = 'restricted' | 'capital' | 'composite' | 'organization';

export interface ApplicationOdds {
  readonly odds: number;
  readonly parts: OddsParts;
  readonly barred: ApplicationBar | null;
}

/** The kinds the law treats as new activities: barred while prompt corrective action or an action bars them. */
const ACTIVITIES: readonly ApplicationKind[] = ['branch', 'guaranteedLending', 'planAmendment', 'charter', 'bhc', 'fhc'];

/** The composite of the bank's last report; 0 before the first. */
export const lastComposite = (state: GameState): number => state.supervision.ratings[RATING_SLOTS - 1] as number;

/** True where the bank's capital, as lenders read it, is at least `least`. */
const atLeast = (category: PcaCategory, least: PcaCategory): boolean => PCA_CATEGORIES.indexOf(category) <= PCA_CATEGORIES.indexOf(least);

/** How far the bank's net income since it opened falls short of its plan's, to the last quarter reported: true where it does. */
function earningsShort(state: GameState): boolean {
  const plan = state.plan;
  if (!plan || plan.reported === 0) return false;
  let planned = 0;
  let actual = 0;
  for (let q = 0; q < plan.reported; q++) {
    planned += plannedAt(plan, q, 'netIncome');
    actual += actualAt(plan, q, 'netIncome');
  }
  return actual < planned;
}

/**
 * The odds that an application of `kind` filed or decided now is granted, on the bank as its books,
 * ratings and enforcement stand; `plan` is what an amended plan asks. Zero where a gate of the law
 * bars it.
 */
export function applicationOdds(catalog: Catalog, state: GameState, kind: ApplicationKind, plan: PlanAsk | null = null, month: number = state.meta.monthIndex): ApplicationOdds {
  const config = catalog.config.applications;
  if (kind === 'fhc') {
    const eligible = qualifies(catalog, state, kind, month);
    return { odds: eligible ? 1 : 0, barred: eligible ? null : 'organization',
      parts: { kind: 0, composite: 0, category: 0, cra: 0, informal: 0, plan: 0 } };
  }
  const rule = config.kinds[kind];
  const category = lendersCategory(state.bank.capital);
  // For formation weigh the weaker of management and the composite, using the existing rating scale.
  const composite = kind === 'bhc' ? Math.max(lastComposite(state), state.supervision.ratings[CAMELS_COMPONENTS.indexOf('management')] ?? 0) : lastComposite(state);
  const cra = rule.readsCra ? craRatingsFrom(state.cra.ratings)?.rating : undefined;
  const informal = ENFORCEMENT_ACTIONS[state.enforcement.action] === 'informal';
  let planPart = 0;
  if (kind === 'planAmendment') {
    if (earningsShort(state)) planPart += config.odds.plan.earningsShort;
    if (state.bank.capital?.deNovoLeverageShortfall) planPart += config.odds.plan.leverageShort;
    planPart += config.odds.plan.growthAsked * Math.max(0, (plan?.assets ?? 1) - 1);
  }
  const parts: OddsParts = {
    kind: rule.logit,
    composite: composite >= 1 ? (config.odds.composite[composite - 1] ?? 0) : 0,
    category: config.odds.category[category],
    cra: cra ? config.odds.cra[cra] : 0,
    informal: informal ? config.odds.informal.logit : 0,
    plan: planPart,
  };
  let barred: ApplicationBar | null = null;
  if (ACTIVITIES.includes(kind) && restrictionsOf(catalog, state, month).activitiesBarredBy !== null) barred = 'restricted';
  else if (kind === 'bhc' && !qualifies(catalog, state, kind, month)) barred = 'organization';
  else if (kind === 'branch' && !atLeast(category, catalog.config.offices.branchApplication.lowestCategory)) barred = 'capital';
  else if (kind === 'guaranteedLending' && !atLeast(category, catalog.config.programs.approval.lowestCategory)) barred = 'capital';
  else if (kind === 'homeLoanBank' && !homeLoanBankOpen(catalog, fundingStandingOf(catalog, state))) barred = 'capital';
  else if (kind === 'brokeredWaiver' && category !== 'adequatelyCapitalized') barred = 'capital';
  else if (rule.refusedFromComposite !== null && composite >= rule.refusedFromComposite) barred = 'composite';
  const logit = parts.kind + parts.composite + parts.category + parts.cra + parts.informal + parts.plan;
  return { odds: barred ? 0 : 1 / (1 + exp(-logit)), parts, barred };
}

/** The months an application of `kind` takes from filing to its decision: the kind's own (an approval's agency's), and a month more under a memorandum of understanding. */
export function applicationMonths(catalog: Catalog, state: GameState, kind: ApplicationKind, target: string): number {
  const config = catalog.config.applications;
  if (kind === 'fhc') return 1; // Filing on day one + 31 days always falls in the next month.
  const own = kind === 'guaranteedLending' ? (catalog.config.programs.approvals.find((approval) => approval.id === target)?.leadMonths ?? 1) : config.kinds[kind].months;
  const review = state.organization.parent?.review;
  const extraReview = review?.order && ACTIVITIES.includes(kind);
  return own + (extraReview || ENFORCEMENT_ACTIONS[state.enforcement.action] === 'informal' ? config.odds.informal.months : 0);
}

/** What preparing an application of `kind` costs, dollars at opening prices: an approval's agency's fee, or the kind's own. */
export function applicationCost(catalog: Catalog, kind: ApplicationKind, target: string): number {
  if (kind === 'fhc') return 0;
  if (kind === 'guaranteedLending') return catalog.config.programs.approvals.find((approval) => approval.id === target)?.applicationCost ?? 0;
  return catalog.config.applications.kinds[kind].cost;
}

/** True where an application of `kind` for `target` is pending, or one was refused within the months a bank waits before asking again. */
export function applicationBusy(catalog: Catalog, state: GameState, kind: ApplicationKind, target: string, month: number = state.meta.monthIndex): boolean {
  const at = KIND_AT[kind];
  if (state.applications.pending.some((entry) => entry.kind === at && entry.target === target)) return true;
  const wait = catalog.config.applications.reapplyMonths;
  return state.applications.decided.some((entry) => entry.kind === at && entry.target === target && entry.granted === 0 && entry.decided > month - wait);
}

/** The decision area each kind's lines of the change list belong to. */
const AREA: Readonly<Record<ApplicationKind, DecisionArea | 'corporate'>> = { branch: 'branchNetwork', guaranteedLending: 'loanPricing', homeLoanBank: 'funding', brokeredWaiver: 'funding', planAmendment: 'corporate', charter: 'corporate', bhc: 'corporate', fhc: 'corporate' };

/** The control a kind's line of the change list names: guaranteed lending keeps its approval's own (`approval.applied.sbaLender`). */
function control(kind: ApplicationKind, what: 'applied' | 'granted' | 'refused', target: string): string {
  return kind === 'guaranteedLending' ? `approval.${what}.${target}` : `application.${what}.${kind}`;
}

/** Who filed: the player, or the funding rule (membership of the Home Loan Bank, 5.10.5), with why. */
export interface FiledBy {
  readonly mode: ChangeEntry['mode'];
  readonly reason?: ChangeReason | null;
}

/**
 * Files an application in `month`: it is decided `months` later (the kind's own, a memorandum's, and
 * for a state bank's first branch in a state the host state's notice). Returns it.
 */
export function fileApplication(catalog: Catalog, state: GameState, kind: ApplicationKind, target: string, month: number, changes: ChangeEntry[], options: { readonly extraMonths?: number; readonly plan?: PlanAsk | null; readonly by?: FiledBy; readonly decides?: number } = {}): Application {
  const book = state.applications;
  const months = applicationMonths(catalog, state, kind, target) + (options.extraMonths ?? 0);
  const application: Application = { id: book.nextId, kind: KIND_AT[kind], target, filed: month, decides: options.decides ?? month + months, cost: applicationCost(catalog, kind, target), plan: options.plan ?? null };
  if (kind === 'bhc' || kind === 'fhc') {
    if (target || !canFile(catalog, state, kind, month) || options.by || options.decides !== undefined || options.extraMonths || options.plan)
      throw new Error('Invalid Federal Reserve filing');
    const { noticeDays } = catalog.config.applications.organization;
    // Filed on day one. The 31st elapsed day falls on day 1–4 of the next month.
    const day = kind === 'bhc' ? 1 : 1 + noticeDays - createCalendar(catalog.config.game.startDate).daysInMonth(monthIndex(month));
    state.organization.cases.push({ id: application.id, kind, filed: month, decides: application.decides,
      status: 'pending', odds: null, effective: application.decides + (kind === 'bhc' ? 1 : 0), day,
      filingCents: fromDollars(application.cost * priceLevel(catalog, month)), closingCents: 0 });
  }
  book.pending.push(application);
  book.nextId += 1;
  const by = options.by ?? { mode: 'manual' };
  changes.push({ month, area: AREA[kind], mode: by.mode, kind: 'action', control: control(kind, 'applied', target), to: application.decides - month, unit: 'months', ...(by.reason && by.mode !== 'manual' ? { reason: by.reason } : {}) });
  if (kind === 'guaranteedLending') {
    const at = catalog.config.programs.approvals.findIndex((approval) => approval.id === target);
    if (at >= 0) {
      state.programs.approvals.status[at] = APPROVAL.applied;
      state.programs.approvals.decides[at] = application.decides;
    }
  }
  return application;
}

/** What came of an application decided this month. */
export interface ApplicationOutcome {
  readonly application: Application;
  readonly granted: boolean;
  readonly odds: number;
}

/** What a grant or a refusal does to the game. */
function settle(catalog: Catalog, state: GameState, application: Application, granted: boolean, month: number): void {
  const kind = kindAt(application.kind);
  switch (kind) {
    case 'branch': {
      const opening = state.franchise?.opening ?? [];
      // Any office that takes deposits at a counter is a branch to the regulator: a full-service branch, one in a store or limited, one moved or converted.
      const at = opening.findIndex((office) => BRANCH_KINDS.includes(office.kind) && office.county === Number(application.target) && office.started === application.filed && office.approved < 0);
      if (at < 0) return;
      if (granted && application.stateEntry) {
        const mandate = entryConsent(state, application.filed);
        const office = opening[at];
        const terms = JSON.parse(mandate?.proposal.terms ?? '[]') as { county: number; kind: string; tenure?: string }[];
        const same = terms.some(t => t.county === office?.county && t.kind === office.kind && (t.tenure ?? 'lease') === office.tenure);
        // A single vote may cover multiple offices in one filing batch.
        if (!mandate || !same || month >= mandate.expires || !currentConsent(catalog, state, { ...mandate, effective: null }, mandate.proposal)) {
          opening.splice(at, 1);
          state.alerts.push({ kind: 'organization', month, severity: 'red', policy: 'Board consent for state entry lapsed before commitment.' });
          return;
        }
        mandate.effective = state.meta.monthIndex;
      }
      if (granted) (opening[at] as (typeof opening)[number]).approved = month;
      else opening.splice(at, 1);
      return;
    }
    case 'guaranteedLending': {
      const at = catalog.config.programs.approvals.findIndex((approval) => approval.id === application.target);
      if (at < 0) return;
      state.programs.approvals.status[at] = granted ? APPROVAL.held : APPROVAL.none;
      state.programs.approvals.decides[at] = -1;
      return;
    }
    case 'homeLoanBank':
      if (granted) state.applications.membership = 1;
      else {
        state.applications.membershipBy = null;
        if (!state.bank.borrowings.member) state.settings.homeLoanBank = false;
      }
      return;
    case 'brokeredWaiver':
      if (granted) state.applications.waiverUntil = month + catalog.config.applications.waiverMonths;
      return;
    case 'planAmendment':
      if (granted && state.plan && application.plan) amendPlan(state.plan, application.plan, month);
      return;
    case 'charter':
      if (granted && (CHARTERS as readonly string[]).includes(application.target)) {
        const terms = filingTerms({ kind: 'charter', charter: application.target });
        const m = consentFor(state, { kind: 'charter', terms }, application.filed);
        if (m && month < m.expires && authorizedFiling(catalog, state, 'charter', application.filed, terms)) {
          m.effective = state.meta.monthIndex;
          state.setup.charter = application.target as Charter;
        } else state.alerts.push({ kind: 'organization', month, severity: 'red', policy: 'Charter consent expired or withdrawn.' });
      }
      return;
  }
}

/**
 * Decides the applications whose month has come, on the bank as the last month left it: with `rng`
 * a draw for each, in the order filed; without one (a forecast, and what comes with the charter)
 * as the odds make likely. Returns what was decided.
 */
export function decideApplications(catalog: Catalog, state: GameState, month: number, rng: Rng | null, changes: ChangeEntry[]): ApplicationOutcome[] {
  const book = state.applications;
  const due = book.pending.filter((entry) => entry.decides <= month);
  if (due.length === 0) return [];
  const { likely } = catalog.config.applications.odds;
  const outcomes: ApplicationOutcome[] = [];
  for (const application of due) {
    const kind = kindAt(application.kind);
    const { odds } = applicationOdds(catalog, state, kind, application.plan, month);
    // One draw per discretionary application, none for a statutory notice.
    const granted = kind === 'fhc' ? odds === 1 : (rng ? rng.uniform() < odds : odds > 0 && odds >= likely);
    if (kind === 'bhc' || kind === 'fhc') {
      const fed = state.organization.cases.at(-1);
      if (!fed || fed.status !== 'pending' || fed.id !== application.id || month !== fed.decides) throw new Error('Invalid Fed decision');
      fed.status = granted ? 'approved' : 'denied';
      fed.odds = odds;
    }
    settle(catalog, state, application, granted, month);
    book.pending = book.pending.filter((entry) => entry.id !== application.id);
    book.decided.push({ id: application.id, kind: application.kind, target: application.target, filed: application.filed, decided: month, cost: application.cost, granted: granted ? 1 : 0, odds });
    changes.push({ month, area: AREA[kind], mode: 'manual', kind: 'action', control: control(kind, granted ? 'granted' : 'refused', application.target), to: granted, unit: 'flag' });
    outcomes.push({ application, granted, odds });
  }
  const kept = catalog.config.applications.historyKept;
  if (book.decided.length > kept) book.decided.splice(0, book.decided.length - kept);
  return outcomes;
}

/** What a month end withdrew: approvals to lend under a guarantee by id, and the waiver to take brokered deposits. */
export interface Withdrawn {
  readonly approvals: readonly string[];
  readonly waiver: boolean;
}

/**
 * Month end, in the game and in forecasts: an approval to lend under a guarantee is withdrawn from a
 * bank in the config's category or worse, or under one of its actions, and the products it opened are
 * no longer offered (4.9.6); the waiver to take brokered deposits lapses at its term, as the bank's
 * category moves from adequately capitalized, or under a consent order. Returns what was withdrawn
 * from a bank that needed it (a waiver lapsing because the bank is well capitalized again is not).
 */
export function reviewApplications(catalog: Catalog, state: GameState, month: number, changes: ChangeEntry[]): Withdrawn {
  const config = catalog.config.applications;
  const category = lendersCategory(state.bank.capital);
  const action = ENFORCEMENT_ACTIONS[state.enforcement.action] as (typeof ENFORCEMENT_ACTIONS)[number];
  const losing = PCA_CATEGORIES.indexOf(category) >= PCA_CATEGORIES.indexOf(config.lost.fromCategory) || config.lost.actions.includes(action);
  const approvals: string[] = [];
  if (losing) {
    const { status } = state.programs.approvals;
    catalog.config.programs.approvals.forEach((approval, at) => {
      if (status[at] !== APPROVAL.held) return;
      status[at] = APPROVAL.none;
      approvals.push(approval.id);
      catalog.loans.forEach((_, i) => {
        if (catalog.loanApproval[i] !== at) return;
        state.settings.loanOffered[i] = false;
        state.settings.loanOpens[i] = -1;
      });
      changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'action', control: `approval.lost.${approval.id}`, to: false, unit: 'flag' });
    });
  }
  let waiver = false;
  const book = state.applications;
  if (book.waiverUntil >= 0 && (month + 1 >= book.waiverUntil || category !== 'adequatelyCapitalized' || action === 'consent')) {
    waiver = category !== 'wellCapitalized';
    book.waiverUntil = -1;
    changes.push({ month, area: 'funding', mode: 'manual', kind: 'action', control: 'application.lapsed.brokeredWaiver', to: false, unit: 'flag' });
  }
  return { approvals, waiver };
}

/**
 * What filings made together in a month cost, cents: their fees, in dollars at opening prices, at the month's prices. The sum is
 * rounded once, as it is paid, and is divided over the filings so that they add up to it. Quotes, payments and lists all read it here.
 */
export function filingCents(catalog: Catalog, fees: readonly number[], month: number): number[] {
  const prices = priceLevel(catalog, month);
  let sum = 0, told = 0;
  return fees.map((fee) => {
    sum += fee;
    const through = roundHalfAway(sum * CENTS * prices), own = through - told;
    told = through;
    return own;
  });
}
/** What a business's own filings cost, one by one, in the month they were made; as in the coming month for one not filed yet. */
export const reviewCents = (catalog: Catalog, state: Pick<GameState, 'meta'>, { reviews, filed }: Pick<BusinessCase, 'reviews' | 'filed'>): number[] =>
  filingCents(catalog, reviews.map((review) => review.cost), filed ?? state.meta.monthIndex);

/** Opening dollars paid through ordinary opex. BHC fees post separately at corporate settlement. */
export function applicationCosts(catalog: Catalog, state: GameState, month: number): AddedCosts | undefined {
  // A business plan filing is paid once, even on refusal or later withdrawal.
  let cost = 0;
  for (const c of state.businesses.cases) {
    if (c.filed === month&&!c.terms.trust&&!c.terms.wealth?.dealer) for (const r of c.reviews) cost += r.cost;
    for(const r of c.relicensing??[]) if(r.filed===month)cost+=r.cost;
  }
  for (const entry of state.applications.pending) if (entry.filed === month && entry.kind !== KIND_AT.bhc) cost += entry.cost;
  for (const entry of state.applications.decided) if (entry.filed === month && entry.kind !== KIND_AT.bhc) cost += entry.cost;
  return cost > 0 ? { annual: {}, oneTime: { [catalog.config.applications.line]: cost } } : undefined;
}

/** The regulation stream's entity whose generator decides the player's applications each month (the examiners are 0, the other banks 1 and on, penalties `1 << 30` and the one after). */
export const APPLICATION_DRAWS = (1 << 30) + 2;

/**
 * The applications of the month's decisions, filed in `month` after those due are decided: approvals
 * to lend under a guarantee, membership of the Home Loan Bank where the bank has decided to join and
 * holds no grant yet, and the waiver, charter conversion and amended plan asked for. Offices are
 * filed as they are started (`network.ts`). Membership asked for before the bank's first month
 * (`opening`) is decided in that month, with the charter.
 */
export function fileMonthApplications(catalog: Catalog, state: GameState, decisions: PlayerDecisions, month: number, opening: boolean, changes: ChangeEntry[]): void {
  const { approvals } = catalog.config.programs;
  for (const at of decisions.applications) {
    const approval = approvals[at];
    if (!approval || state.programs.approvals.status[at] !== APPROVAL.none || applicationBusy(catalog, state, 'guaranteedLending', approval.id, month)) continue;
    if (applicationOdds(catalog, state, 'guaranteedLending', null, month).barred) continue;
    fileApplication(catalog, state, 'guaranteedLending', approval.id, month, changes);
  }
  const book = state.applications;
  if (decisions.homeLoanBank && !state.bank.borrowings.member && book.membership === 0 && !applicationBusy(catalog, state, 'homeLoanBank', '', month) && !applicationOdds(catalog, state, 'homeLoanBank', null, month).barred) {
    const by: FiledBy = decisions.ruledJoin ? { mode: decisions.modes.funding, reason: decisions.ruledFundingReason } : { mode: 'manual' };
    book.membershipBy = by;
    fileApplication(catalog, state, 'homeLoanBank', '', month, changes, { by, ...(opening ? { decides: month } : {}) });
  }
  for (const filing of decisions.filings) {
    if (filing.kind === 'support') continue; // separate Fed response and settlement
    if (filing.kind === 'charter') fileApplication(catalog, state, 'charter', filing.charter, month, changes);
    else if (filing.kind === 'planAmendment') fileApplication(catalog, state, 'planAmendment', '', month, changes, { plan: filing.plan });
    else fileApplication(catalog, state, filing.kind, '', month, changes);
  }
}

/** Where the bank stands for each application filed on its own, for a patch (`PatchStanding.filings`). */
export function filingStanding(catalog: Catalog, state: GameState): NonNullable<PatchStanding['filings']> {
  const month = state.meta.monthIndex;
  // A kind filed on its own is busy while one is pending, or one was refused within the wait, whatever it was for.
  const wait = catalog.config.applications.reapplyMonths;
  const busy = APPLICATION_KINDS.filter((kind) => state.applications.pending.some((entry) => entry.kind === KIND_AT[kind]) || state.applications.decided.some((entry) => entry.kind === KIND_AT[kind] && entry.granted === 0 && entry.decided > month - wait));
  const category = lendersCategory(state.bank.capital);
  const waiver = category === 'wellCapitalized' ? 'notNeeded' : category !== 'adequatelyCapitalized' ? 'undercapitalized' : waiverHeld(state, month) ? 'held' : busy.includes('brokeredWaiver') ? 'busy' : 'open';
  const review = state.organization.parent?.review;
  const support = review?.request && canRespond(review.request) ? Math.min(Math.max(supportMost(catalog, state, 'answer'), promised(state).answer), review.request.need) : null;
  return { busy, waiver, support, bhc: canFile(catalog, state, 'bhc', month), fhc: canFile(catalog, state, 'fhc', month), charter: state.setup.charter, planOpen: planAmendable(catalog, state), restricted: restrictionsOf(catalog, state, month).activitiesBarredBy !== null };
}

/** True where the bank holds the waiver to take brokered deposits in `month`. */
export const waiverHeld = (state: GameState, month: number = state.meta.monthIndex): boolean => state.applications.waiverUntil > month;

/** True inside the de novo period, after the bank's first month and with a plan, when an amended plan may be asked for. */
export const planAmendable = (catalog: Catalog, state: GameState): boolean => state.plan !== null && state.decisions !== null && inPlanPeriod(catalog, state, state.meta.monthIndex);

/** Read model for Risk > Applications (19 §3): what the regulator reads of the bank, what is pending and decided, what each kind would take today, the waiver, membership, the charter and the discount window. Dollars of the month. */
export interface ApplicationsView {
  /** Dated filings for signed business terms, including those outside the rolling window. */
  readonly business: readonly {
    id: number; caseId: number; line: string; filed: number; due: number;
    kind: 'powers' | 'plan' | 'notice' | 'finra' | 'license' | 'gse' | 'ginnie' | 'usda' | 'servicer' | 'governmentServicer'; cost: number; odds: number | null;
    outcome: 'pending' | 'granted' | 'refused' | 'withdrawn';
  }[];
  /** What the regulator reads: the last report's composite (null before the first), the capital category lenders read, the rating under the act (null before the first evaluation) and the action in force. */
  readonly standing: { readonly composite: number | null; readonly category: PcaCategory; readonly cra: CraRating | null; readonly action: EnforcementAction };
  readonly pending: readonly { readonly id: number; readonly kind: ApplicationKind; readonly target: string; readonly label: string; readonly filed: number; readonly decides: number; readonly cost: number; readonly odds: number; readonly barred: ApplicationBar | null }[];
  readonly decided: readonly { readonly id: number; readonly kind: ApplicationKind; readonly target: string; readonly label: string; readonly filed: number; readonly decided: number; readonly granted: boolean; readonly odds: number; readonly cost: number }[];
  /** What each kind would take filed today: the months to its decision, what preparing it costs, its odds and what weighed on them, and what bars it. Guaranteed lending is the agency's most usual (the first approval's). */
  readonly kinds: Readonly<Record<ApplicationKind, { readonly months: number; readonly cost: number; readonly odds: number; readonly parts: OddsParts; readonly barred: ApplicationBar | null }>>;
  /** The waiver to take brokered deposits: held until (the first month it is not), and where the bank stands to ask for one. */
  readonly waiver: { readonly until: number | null; readonly standing: NonNullable<PatchStanding['filings']>['waiver'] };
  /** Membership of the Home Loan Bank: a member; granted and to be taken up this month. */
  readonly membership: { readonly member: boolean; readonly granted: boolean };
  /** The charter: who examines the bank next, what its supervisor assesses a year at today's assets and how much of that is beyond the operating cost lines, and its Reserve Bank stock (null for a bank that is not a member of the Federal Reserve). */
  readonly charter: { readonly charter: Charter; readonly examiner: ReturnType<typeof examinerOf>; readonly fees: number; readonly beyondLines: number; readonly reserveStock: { readonly held: number; readonly required: number; readonly dividendRate: number } | null };
  /** What the discount window lends the bank on. */
  readonly window: WindowCredit;
  /** Whether an amended de novo plan may be asked for now. */
  readonly planAmendable: boolean;
}

export function applicationsView(catalog: Catalog, markets: MarketModel | null, state: GameState): ApplicationsView {
  const month = state.meta.monthIndex;
  const prices = priceLevel(catalog, month);
  const approvals = catalog.config.programs.approvals;
  const label = (kind: ApplicationKind, target: string): string => {
    if (kind === 'branch' && markets) {
      const county = Number(target);
      return Number.isInteger(county) && county >= 0 && county < markets.counties ? countyLabel(markets, county) : target;
    }
    if (kind === 'guaranteedLending') return approvals.find((approval) => approval.id === target)?.label ?? target;
    return target;
  };
  const sample = (kind: ApplicationKind): string => (kind === 'guaranteedLending' ? (approvals[0]?.id ?? '') : '');
  const kinds = Object.fromEntries(
    APPLICATION_KINDS.map((kind) => {
      const odds = applicationOdds(catalog, state, kind);
      return [kind, { months: applicationMonths(catalog, state, kind, sample(kind)), cost: applicationCost(catalog, kind, sample(kind)) * prices, odds: odds.odds, parts: odds.parts, barred: odds.barred }];
    }),
  ) as ApplicationsView['kinds'];
  const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? totalAssets(catalog, state.bank.ledger.balances)) / CENTS;
  const fees = charterFees(catalog, state.setup.charter, assets);
  const member = reserveMember(catalog, state.setup.charter);
  const book = state.applications;
  const sup = state.supervision;
  return {
    business: state.businesses.cases.flatMap(c => [...reviewCents(catalog, state, c).flatMap((paid,i)=>{const r=c.reviews[i];return r?[{...r,filed:c.signed,paid}]:[];}),...(c.relicensing??[]).flatMap(r=>r.id===null?[]:filingCents(catalog,[r.cost],r.filed).map(paid=>({...r,id:Number(r.id),kind:'license' as const,paid})))].map(r => ({
      id: r.id, caseId: c.id, line: c.terms.line, filed: r.filed, due: r.due, kind: r.kind,
      cost: r.paid / CENTS, odds: r.odds,
      outcome: r.granted === null ? (c.status === 'refused' || c.status === 'cancelled' ? 'withdrawn' : 'pending')
        : r.granted ? 'granted' : 'refused',
    }))),
    standing: { composite: lastComposite(state) >= 1 ? lastComposite(state) : null, category: lendersCategory(state.bank.capital), cra: craRatingsFrom(state.cra.ratings)?.rating ?? null, action: ENFORCEMENT_ACTIONS[state.enforcement.action] as EnforcementAction },
    pending: book.pending.map((entry) => {
      const kind = kindAt(entry.kind);
      const odds = applicationOdds(catalog, state, kind, entry.plan);
      return { id: entry.id, kind, target: entry.target, label: label(kind, entry.target), filed: entry.filed, decides: entry.decides, cost: entry.cost * priceLevel(catalog, entry.filed), odds: odds.odds, barred: odds.barred };
    }),
    decided: book.decided.map((entry) => {
      const kind = kindAt(entry.kind);
      return { id: entry.id, kind, target: entry.target, label: label(kind, entry.target), filed: entry.filed, decided: entry.decided, granted: entry.granted === 1, odds: entry.odds, cost: entry.cost * priceLevel(catalog, entry.filed) };
    }),
    kinds,
    waiver: { until: waiverHeld(state, month) ? book.waiverUntil : null, standing: filingStanding(catalog, state).waiver },
    membership: { member: state.bank.borrowings.member, granted: book.membership === 1 },
    charter: {
      charter: state.setup.charter,
      examiner: examinerOf(state.setup.charter, sup.history.length + (sup.reportDue >= 0 ? 1 : 0)),
      fees,
      beyondLines: fees - charterFees(catalog, catalog.config.charters.standard, assets),
      reserveStock: member ? { held: reserveStockHeld(catalog, state.bank) / CENTS, required: reserveStockRequired(catalog, state.bank, state.setup.charter) / CENTS, dividendRate: reserveDividendRate(catalog, state.rates, assets * CENTS) } : null,
    },
    window: windowCredit(catalog, fundingStandingOf(catalog, state)),
    planAmendable: planAmendable(catalog, state),
  };
}

/** Business filings keep their outcomes with their mandate beyond the
 * rolling applications window. Use the common supervisory odds and fee
 * path. Notice and license reviews use the agency scale, without granting
 * any lending approval. */
export function businessOdds(catalog: Catalog, state: GameState, kind: 'powers' | 'plan' | 'notice' | 'finra' | 'license' | 'gse' | 'ginnie' | 'usda' | 'servicer' | 'governmentServicer') {
  return applicationOdds(catalog, state, kind === 'plan' ? 'planAmendment' : 'guaranteedLending').odds;
}
