/**
 * Catalog 20 (12 §3, §4.6; 07 §§10–11): the syndications desk as agent. A credit larger than the
 * bank may or will hold is led: the bank keeps one piece, which stays an ordinary loan in its
 * own book, and places the rest with a panel of participants at closing. From then on the desk
 * services the participants' parts: what the borrower pays is collected for them and remitted
 * the same month, and what is lost is lost in proportion. The borrower pays the servicing fee on
 * top of the loan's rate.
 *
 * The month: orders and the desk's standing are locked on what was known at the open; the
 * panel's room is cleared before a loan is booked; credits are led as the month's loans are
 * made; the desk's costs are paid with the month's expenses; and at 11a, on open books, the
 * placements, the agent fee and the month's servicing are posted once. Nothing here is drawn:
 * a forecast, which makes no loan one at a time, leads nothing and services what there is.
 *
 * The desk also keeps the rule for buying parts of other banks' loans (07 §15; 4.10.1, 9.P1d).
 * While a desk stands the rule proposes terms for what is on offer, each inside its limits, and
 * says where an order the player signed lies outside them. It advises: it orders nothing itself
 * in any mode, and it neither refuses nor changes the player's own order, which is carried out
 * exactly as it is for a bank with no desk.
 */
import {found,upheld,type Finding} from './findings';
import { ANOTHER_MONTH, firstOf, NOT_FILLED_IN, refused } from './refusals';
import { interrupted } from '../shocks/interrupted';
import { purchaseRule, syndicationOrder, syndicationPolicy, type BusinessCase, type PurchaseRule, type SyndicationMandate, type SyndicationOrder, type SyndicationPolicy } from '@denovo/config';
import { judgeOrders, proposeTerms, ruleInForce, type BuyBounds, type BuyFacts, type BuyRule, type JudgedOrder, type KnownOffer, type ProposedTerms } from '../agents/syndication-policy';
import { credit, debit, openPeriod, periodRecord, post, type Ledger } from '../accounting/ledger';
import { leafOf } from '../accounting/coa';
import type { Catalog } from '../bank/catalog';
import { decideMaterial } from '../agents/assemble';
import { stepRun } from '../bank/runs';
import { cellOf, lendingLimits, PAYING, type LeadDesk, type MaterialLoan, type MaterialSettings } from '../bank/material';
import type { InstId } from '../core/ids';
import { cents, roundHalfAway as round } from '../core/money';
import { assumeMatchedLoan } from '../industry/matched-loans';
import { LATE } from '../kernels/loan-grid';
import type { ValidationResult } from '../game/decisions';
import { decisionsOf } from '../game/month/parts';
import { saleMarketOf } from '../game/sales';
import type { GameState } from '../game/state';
import { technologyEffects } from '../game/technology';
import type { PurchaseResults } from '../game/programs';
import { log, suspendedIn } from './lifecycle';
import { recoveryDue } from '../credit/delinquency';
import { executeLed, prepareLedSettlement, validateLedSettlement, type LedSources, type LedSettlement, type LedTape, type LedTitle } from './led-settlement';
import { allocate, alongside, held, others, partnerShare, putOff, service, type AgentEvent, type Credit, type Left, type Serviced } from './syndication-book';

export const CUSTODY = '2377';
export const AGENT_FEES = '7187';

export interface Book {
  credits: Credit[];
  titles?: LedTitle[];
}
type Led = LeadDesk['led'][number];
/**
 * The month's buying beside the rule: the rule in force, what the bank knew as the month opened,
 * the terms proposed for each part on offer, the player's own orders with the limit of the rule
 * each lay outside (for information: every one was carried out as signed), and what was then
 * bought. Cents.
 */
export interface PurchaseOutcome {
  offer: number;
  amount: number;
  diligence: number;
  product: number;
  right: 'part' | 'whole' | 'outside' | 'absent';
  price: number;
  look: { cost: number; declined: boolean } | null;
  principal: number;
  consideration: number;
  overLimit: number;
  unfunded: number;
  title: string;
}
export interface Purchases extends BuyFacts {
  outcomes?: PurchaseOutcome[];
  readonly rule: BuyRule;
  readonly proposed: ProposedTerms[];
  readonly signed: JudgedOrder[];
  /** Paid for parts, spent looking into them, and walked away from after looking. Set as the month's loans are made. */
  bought: number;
  diligence: number;
  declined: number;
}
export interface Assumption { readonly from: InstId; readonly to: InstId | 'outside' }
export interface Plan {
  month: number;
  /** The policy in force this month, after the desk's mode, and the order locked for it. */
  policy: SyndicationPolicy;
  order?: SyndicationOrder;
  expires: number;
  seats: number;
  /** Why the desk leads nothing this month; empty where it may. */
  reason: string;
  finding: boolean;
  /** Credits it may lead this month and may yet administer, and what the panel will take, set at clearing. */
  capacity: number;
  slots: number;
  room: number;
  stress: number;
  payroll: number;
  cost: number;
  /** The legal limit and the bank's own as the month's loans were made, and the credits led then. */
  legal: number;
  house: number;
  led: Led[];
  /** The month's buying under the rule; on the one desk whose rule governs. */
  purchase?: Purchases;
  /** The participants closed after the month settled, in the order they
   * were resolved, and who holds their parts since: the bank that assumed
   * them, or their receiver. The month's book is as it stands after them. */
  assumed?: Assumption[];
  /** Actual quoted terms at lock, separate from the completed looks. */
  quoted?: { offer: number; right: 'part' | 'whole'; price: number; product: number; tier: number;
    cell: number; approved: number; review: 'accepted' | 'declined' | 'unavailable' | 'unaffordable';
    offered: number; lead: string; borrower: string; coupon: number; remaining: number; expires: number }[];
}
export interface Desk {
  id: number;
  paid: number;
  expires: number;
  seats: number;
  policy: SyndicationPolicy;
  /** The player's own purchase rule; the house's stands where none was ever set. */
  rule?: PurchaseRule;
  book: Book;
  pending?: SyndicationOrder | undefined;
  plan?: Plan;
  hire?: number;
  exit?: number;
  completed?: number;
  history: Close[];
}
/** What a close keeps of a month: the plan it ran on, what it read, and what it posted. Cents. */
export type Close = Plan & ReturnType<typeof execute>;

/** A new desk. `rule` is the player's own purchase rule on the desk this one is converted from, where there is one: their figures go with them to the desk that now governs. */
export function syndicationDesk(c: Catalog, b: BusinessCase, paid: number, mode: SyndicationPolicy['mode'], rule?: PurchaseRule): Desk {
  if (!b.terms.syndication) throw Error('Missing participation agreement');
  const q = c.config.syndications;
  return { id: b.id, paid, expires: b.terms.syndication.expires, seats: 0, book: { credits: [] },
    policy: { mode, lead: true, hold: q.hold.standard, fee: q.fees[1] }, ...(rule ? { rule: { ...rule } } : {}), history: [] };
}

/** The player's own terms: what the desk last ran on by hand, or what was last signed for it. A close keeps the terms in force, which a rule may have drawn in. */
function ownTerms(c: Catalog, d: Pick<Desk, 'policy' | 'history'>): SyndicationPolicy {
  const h = d.history.findLast((x) => x.policy.mode === 'manual' || x.order?.policy);
  const q = c.config.syndications;
  return (h ? (h.policy.mode === 'manual' ? h.policy : h.order?.policy) : d.history.length ? { mode: d.policy.mode, lead: true, hold: q.hold.standard, fee: q.fees[1] } : undefined) ?? d.policy;
}
/** Its terms once `mode` decides (`who-decides.ts`). Taken back by hand it keeps the hold, the fee and a pause in force. */
export function handedTo(c: Catalog, s: GameState, d: Pick<Desk, 'policy' | 'history'>, mode: SyndicationPolicy['mode'], terms?: SyndicationPolicy): SyndicationPolicy {
  const h = d.history.at(-1);
  if (mode !== 'manual') return { ...(terms ?? (d.policy.mode === 'manual' ? ownTerms(c, d) : d.policy)), mode };
  if (!h || (terms ?? d.policy).mode === 'manual') return { ...(terms ?? d.policy), mode };
  return { ...(terms ? policyInForce(c, s, { ...terms, mode: h.policy.mode }) : h.policy), mode };
}
/** What stops its leading at the lock: weak compliance, an incident, or an agreement run out. */
const findingsOf = (c: Catalog, s: GameState, d: Desk) => found({ compliance: !upheld(s.compliance.strength, c.config.service.compliance), interrupted: interrupted(s, d.id) });
const findingOf = (c: Catalog, s: GameState, d: Desk) => findingsOf(c, s, d).length > 0;
export function stopsOf(c: Catalog, s: GameState, id: number): Finding[] {
  const d = s.entityBooks?.syndications?.find((x) => x.id === id);
  return !d || d.completed !== undefined ? [] : [...findingsOf(c, s, d), ...found({ expired: s.meta.monthIndex >= (d.pending?.renew?.expires ?? d.expires) })];
}

function agreement(s: GameState, d: Desk) {
  const b = s.businesses.cases.find((x) => x.id === d.id);
  if (!b?.terms.syndication) throw Error('Missing syndication authority');
  return { b, t: b.terms.syndication };
}
const documented = (t: SyndicationMandate) => t.accepted && t.approved;

const NO_DESK = 'The bank has no syndications desk set up.';
export const SYNDICATION_SIGNED = 'It has an order for this month already. Withdraw that one to sign another.';
export const SYNDICATION_MOVES = 'It is to be closed, handed over or started again this month, and takes no order beside that.';
/** Why a desk may not be given this order, or null where it may. A runoff, conversion or restart signed after it in the same month takes nothing from it. */
export function syndicationBar(c: Catalog, s: GameState, d: Desk, o: SyndicationOrder): string | null {
  return firstOf([
    [() => d.completed !== undefined, 'It has wound down for good.'],
    [() => o.id !== d.id, NO_DESK],
    [() => o.month !== s.meta.monthIndex, ANOTHER_MONTH],
    [() => d.exit !== undefined && !o.policy, 'It is winding down: its agreement and its purchase rule are not changed any more.'],
    [() => o.renew && (o.renew.panel !== agreement(s, d).t.panel || o.renew.expires <= Math.max(d.expires, o.month)), 'It is renewed with the banks it has, and to a later month than it runs to now.'],
    [() => o.rule && (o.rule.grade >= c.tiers || levelOf(c, o.rule.diligence) < 0), 'The purchase rule names a grade or a look there is not.'],
  ]);
}
const acceptable = (c: Catalog, s: GameState, d: Desk, o: SyndicationOrder) => syndicationBar(c, s, d, o) === null;
/** An order for the desk is the player's and of this month: it is kept whole and locked when the month runs. */
export function submitSyndications(c: Catalog, s: GameState, order: SyndicationOrder): ValidationResult | null {
  const parsed = syndicationOrder.safeParse(order), o = parsed.data, d = s.entityBooks?.syndications?.find((x) => x.id === o?.id);
  const why = !o ? NOT_FILLED_IN : !d || !s.entityBooks?.syndications ? NO_DESK : d.pending ? SYNDICATION_SIGNED : agreement(s, d).b.pending ? SYNDICATION_MOVES : syndicationBar(c, s, d, o);
  if (why || !o || !d || !s.entityBooks?.syndications) return refused('syndications', why ?? NO_DESK);
  s.entityBooks = { ...s.entityBooks, syndications: s.entityBooks.syndications.map((x) => (x === d ? { ...d, pending: o } : x)) };
  return null;
}

/**
 * The policy in force under the desk's mode (26 §§1–2). By hand the player's values stand. A
 * policy keeps them inside the house's bounds. A department head uses the house's own hold and
 * fee, and pauses leading while the bank is short of capital or under an order.
 * In every mode lockSyndications also stops new leads during a run or when the bank
 * is below well capitalized. It leaves the player's settings intact.
 */
export function policyInForce(c: Catalog, s: GameState, p: SyndicationPolicy): SyndicationPolicy {
  const q = c.config.syndications;
  if (p.mode === 'manual') return p;
  const [low, base, high] = q.fees;
  if (p.mode === 'policy') return { ...p, hold: Math.min(1, Math.max(q.hold.least, p.hold)), fee: Math.min(high, Math.max(low, p.fee)) };
  const sound = !!s.bank.capital?.wellCapitalized && !s.enforcement.held;
  return { ...p, lead: p.lead && sound, hold: q.hold.standard, fee: base };
}

const levelOf = (c: Catalog, id: string) => c.config.programs.participations.diligence.findIndex((level) => level.id === id);
/** The house's bounds on the purchase rule, with each level of looking by its position among the config's. */
export function purchaseBounds(c: Catalog): BuyBounds {
  const { amount, grade, diligence, concentration } = c.config.syndications.purchase;
  return { amount, grade, concentration, diligence: { standard: levelOf(c, diligence.standard), least: levelOf(c, diligence.least) } };
}
/** The purchase rule in force for a desk under its mode (26 §§1–2): the player's by hand, inside the house's bounds as a policy, the house's own when delegated. */
export function purchaseRuleInForce(c: Catalog, d: Pick<Desk, 'rule' | 'policy'>): BuyRule {
  const own = d.rule ? { ...d.rule, diligence: levelOf(c, d.rule.diligence) } : undefined;
  return ruleInForce(d.policy.mode, own, purchaseBounds(c));
}
const known = (s: GameState, traded = true): KnownOffer[] => s.programs.participations.offers.filter((x) => traded || !('listing' in x || x.lead.startsWith('bank:'))).map(({ id, tier, amount, expires }) => ({ id, tier, amount, expires }));
/** Parts of other banks' loans the bank holds: what the products they are bought into are owed. Cents. */
export function partsOutstanding(c: Catalog, s: GameState): number {
  const { grid } = s.bank.loans, per = grid.tiers * grid.buckets;
  let owed = 0;
  for (const p of new Set(c.participationProduct)) for (let cell = p * per; cell < (p + 1) * per; cell++) owed += Number(grid.balance[cell]);
  // And what was bought of the other banks in the game, held by title.
  return (s.bank.loans.matched?.products ?? []).reduce((sum, m) => sum + m.face, owed);
}
/**
 * What the rule knows as the month opens (C2): the limits on capital as last reported, the
 * parts already held, and whether it proposes anything at all. Keep reported capital even
 * when it is negative. The lending and concentration limits then fall to zero. Proposals stop
 * with the desk's authority, and a department head proposes nothing while depositors are
 * running on the bank, or while it is short of capital or held by an order. The player's own
 * signed order is not the rule's to stop: it goes to the marketplace whatever `open` says.
 */
export function purchaseFacts(c: Catalog, s: GameState, d: Pick<Desk, 'policy'>, status: string, material: MaterialSettings): BuyFacts {
  const capital = s.bank.capital?.totalCapital ?? 0;
  const { legal, house } = lendingLimits(c.config.material, capital, material);
  const sound = !!s.bank.capital?.wellCapitalized && !s.enforcement.held;
  const open = status !== 'effective' ? status : d.policy.mode !== 'delegated' ? '' : s.runs.player.months ? 'Funding interruption' : !sound ? 'Capital' : '';
  return { month: s.meta.monthIndex, legal, house, capital, outstanding: partsOutstanding(c, s), open };
}
/** The desk whose rule governs buying: the one with authority, or failing that the first not yet discharged. */
export function governingDesk(s: GameState): Desk | undefined {
  const live = (s.entityBooks?.syndications ?? []).filter((d) => d.completed === undefined);
  return live.find((d) => s.businesses.cases.some((b) => b.id === d.id && b.status === 'effective')) ?? live[0];
}
/**
 * The terms the rule proposes today for each part on offer, on what is known now: what the next
 * lock records if nothing changes before it. A pending order for the rule is read as the lock
 * will read it.
 */
export function purchaseProposals(c: Catalog, s: GameState, d: Desk): { rule: BuyRule; facts: BuyFacts; proposed: ProposedTerms[]; judged: JudgedOrder[] } {
  const next = { policy: d.pending?.policy ?? d.policy, ...(d.pending?.rule ?? d.rule ? { rule: d.pending?.rule ?? d.rule } : {}) };
  const rule = purchaseRuleInForce(c, next);
  const facts = purchaseFacts(c, s, next, s.businesses.cases.find((b) => b.id === d.id)?.status ?? '', decideMaterial(c, s.settings.modes.materialLoans, s.settings));
  // The orders signed so far for the coming month, each with the limit of the rule it lies outside: information for the player, who alone decides.
  return { rule, facts, proposed: proposeTerms(rule, facts, known(s)), judged: judgeOrders(rule, facts, s.settings.participationOrders ?? [], known(s)) };
}

function monthlyCost(c: Catalog, seats: number, credits: number, live: boolean) {
  const q = c.config.syndications;
  const payroll = seats * q.staff * (live ? 1 : 1 + c.config.profit.leavingMonths);
  const platform = live ? q.platform : seats ? q.platform * c.config.profit.terminationMonths : 0;
  return { payroll, cost: payroll + platform + q.administer * credits + Math.floor(credits / q.span) * q.step };
}

/** Why a desk leads nothing, in every mode alike; empty where it may lead. */
function idleReason(s: GameState, status: string, signed: boolean, seats: number, policy: SyndicationPolicy) {
  return status !== 'effective' ? status : !signed ? 'Documentation' : !seats ? 'Hiring' : !policy.lead ? 'Paused' :
    s.runs.player.months ? 'Funding interruption' : !s.bank.capital?.wellCapitalized ? 'Capital' : '';
}
/** Why it would lead nothing in the coming month, on what is known today: what the next lock says if nothing changes before it. */
export function standstill(c: Catalog, s: GameState, d: Desk) {
  const { b, t } = agreement(s, d), month = s.meta.monthIndex, route = b.terms.route;
  const status = b.status === 'effective' && stopsOf(c, s, d.id).length ? 'suspended' : b.status;
  const joined = d.seats || (status === 'effective' && !(s.settings.modes.staffing !== 'delegated' && s.settings.staffing.hiringFreeze) && month >= (d.hire ?? month + (route.mode === 'partner' ? 0 : c.config.staffing.hiring.producerMonths)) ? 1 : 0);
  // A run is over as the month opens where its score says so already.
  const run = s.runs.player, over = run.months > 0 && stepRun(c.config.runs, run.score, run.months, run.severity, null).ended;
  return idleReason(over ? { ...s, runs: { ...s.runs, player: { ...run, months: 0 } } } : s, status, documented(t), joined, policyInForce(c, s, d.pending?.policy ?? d.policy));
}

/** Locks the month for each desk on what was known as it opened (C2): its order, its people, its standing and what it costs. */
export function lockSyndications(c: Catalog, s: GameState, traded = true) {
  const month = s.meta.monthIndex, q = c.config.syndications;
  const desks = s.entityBooks?.syndications ?? [];
  for (const d of desks) {
    if (d.completed !== undefined) continue;
    const o = d.pending;
    // The rule is the player's own figures, kept whole; what is in force follows the desk's mode.
    if (o?.rule) d.rule = o.rule;
  }
  const governs = governingDesk(s);
  for (const d of desks) {
    if (d.completed !== undefined) continue;
    const { b, t } = agreement(s, d), route = b.terms.route, prior = d.history.at(-1), o = d.pending;
    delete d.pending;
    if (o?.renew) d.expires = o.renew.expires;
    if (o?.policy) d.policy = o.policy;
    const policy = policyInForce(c, s, d.policy);
    const finding = findingOf(c, s, d);
    if (b.status === 'effective' && (finding || month >= d.expires)) {
      b.status = 'suspended';
      log(s, b, 'Leading suspended. Servicing continues. Renew the agreement and clear findings before an explicit restart.', true);
    }
    if (!d.seats && b.status === 'effective' && !decisionsOf(s).staffing.hiringFreeze) {
      d.hire ??= month + (route.mode === 'partner' ? 0 : c.config.staffing.hiring.producerMonths);
      if (month >= d.hire) d.seats = 'producers' in route ? route.producers : 1;
    }
    const seats = d.seats, credits = d.book.credits.length;
    const ramp = 'rampMonths' in route ? Math.min(1, (month - d.paid) / route.rampMonths) : 1;
    const family = Number(c.loanFamily[c.loans.findIndex((l) => l.id === q.products[0])]);
    const tech = Number(technologyEffects(c, s.technology).lenders[family]);
    const reason = idleReason(s, b.status, documented(t), seats, policy);
    const capacity = reason ? 0 : Math.floor(seats * q.capacity * tech * ramp);
    const slots = reason ? 0 : Math.max(0, Math.min(capacity, seats * q.span - credits));
    const live = d.exit === undefined || credits > 0;
    d.plan = { month, policy, ...(o ? { order: o } : {}), expires: d.expires, seats, reason, finding, capacity, slots, room: 0, stress: 1,
      ...monthlyCost(c, seats, credits, live), legal: 0, house: 0, led: [] };
    if (!live) d.seats = 0;
    if (o || prior?.reason !== reason || prior?.policy.mode !== policy.mode || prior?.capacity !== capacity)
      s.changes.push({ month, area: 'corporate', mode: d.policy.mode, kind: 'action', control: 'business.syndications.' + d.id,
        to: (reason || 'Leading') + ', hold ' + policy.hold + ' of the legal limit, fee ' + policy.fee + ', ' + slots + ' credits this month', unit: 'text' });
    if (d === governs) lockPurchases(c, s, d, b, prior?.purchase, traded);
  }
  // The pieces the desks keep report what happens to them this month.
  if (desks.some((d) => d.plan)) s.bank.loans.material.agentEvents = [];
}

/**
 * Locks the month's buying on what was known as it opened: the rule in force, the terms it
 * proposes, and the player's signed orders set beside it. What the rule proposed, and where a
 * signed order lay outside it and was carried out all the same, goes to the month's change list
 * and the business log (cause and effect). Where the banks do not trade this month (a given
 * economy, a forecast) no one can deliver a part one of them has listed: an order for it
 * finds nothing on offer and costs nothing (`buyParticipations`). A proposal is never an order, and the rule stops none.
 */
function lockPurchases(c: Catalog, s: GameState, d: Desk, b: BusinessCase, prior: Purchases | undefined, traded: boolean) {
  const p = d.plan;
  if (!p) return;
  const month = s.meta.monthIndex;
  const rule = purchaseRuleInForce(c, d), facts = purchaseFacts(c, s, d, b.status, decisionsOf(s).material);
  const proposed = proposeTerms(rule, facts, known(s));
  const signed = judgeOrders(rule, facts, decisionsOf(s).participationOrders, known(s, traded));
  p.purchase = { ...facts, rule, proposed, signed, bought: 0, diligence: 0, declined: 0 };
  const level = c.config.programs.participations.diligence[rule.diligence]?.id ?? '';
  const offered = proposed.filter((x) => !x.reason);
  if (signed.length || p.order?.rule || !sameTerms(prior, p.purchase))
    s.changes.push({ month, area: 'corporate', mode: d.policy.mode, kind: 'action', control: 'business.syndications.' + d.id + '.purchases',
      to: (facts.open ? 'The rule proposes nothing: ' + facts.open : 'Rule: ' + rule.amount + ' of the legal limit a part, tier ' + rule.grade + ' or stronger, ' + level + ' look, ' + rule.concentration + ' of capital in all') +
        '. Proposes ' + offered.length + ' of ' + proposed.length + ' parts on offer for ' + offered.reduce((n, x) => n + x.amount, 0) + ' cents. The player signed ' + signed.length + ', of which ' + signed.filter((x) => x.outside && x.outside !== 'Offer').length +
        ' outside the rule. The rule advises: nothing is bought without the player’s order, and the player’s order is carried out as signed.', unit: 'text' });
  for (const x of signed) if (x.outside && x.outside !== 'Offer')
    log(s, b, 'The player’s order for part ' + x.offer + ' (' + x.amount + ' cents) lies outside the purchase rule in force: ' + x.outside + '. It is the player’s own and is carried out as signed.');
}
const sameTerms = (a: Purchases | undefined, b: Purchases) => !!a && JSON.stringify([a.rule, a.open, a.proposed.map((x) => [x.offer, x.amount, x.reason])]) === JSON.stringify([b.rule, b.open, b.proposed.map((x) => [x.offer, x.amount, x.reason])]);

/** Records what the month's buying came to on the governing desk, and says so in the business log. */
export function recordPurchases(s: GameState, out: PurchaseResults, outcomes?: PurchaseOutcome[]) {
  const d = s.entityBooks?.syndications?.find((x) => x.plan?.purchase), p = d?.plan?.purchase;
  if (!d || !p) return;
  if (outcomes) {
    if (p.outcomes) throw new RangeError('Duplicate purchase results');
    p.outcomes = structuredClone(outcomes);
  }
  p.bought = out.bought;
  p.diligence = out.diligence;
  p.declined = out.declined;
  const b = s.businesses.cases.find((x) => x.id === d.id);
  if (b && outcomes) {
    for (const row of outcomes) if (row.right !== 'absent') {
      const reason = row.look?.declined ? 'Declined' : !row.look ? row.unfunded ? 'Review unaffordable' : 'No available bid'
        : row.overLimit ? 'Borrower limit' : row.unfunded ? 'Insufficient funds' : row.principal < row.amount ? 'Unavailable remainder' : 'Filled';
      log(s, b, 'Order ' + row.offer + ' for ' + row.amount + ' cents. ' + reason + '. Review ' +
        (row.look ? row.look.cost + ' cents' : 'skipped') + '. Bought ' + row.principal + ' cents for ' + row.consideration + ' cents.', !!row.look?.declined);
    }
  } else if (b && (out.bought || out.diligence || out.declined))
    log(s, b, 'Bought ' + out.bought + ' cents of parts the player signed for, after looking for ' + out.diligence + '. Walked away from ' + out.declined + '.', out.declined > 0);
}

/** Clears the panel before any loan is booked: what it will take this month, less in strained credit markets. */
export function clearSyndications(c: Catalog, s: GameState, priorStress?: number) {
  const { panel } = c.config.syndications;
  const stress = priorStress ?? Math.max(1, saleMarketOf(c, s.macro).stress);
  if (!(stress >= 1 && Number.isFinite(stress))) throw Error('Invalid syndication stress');
  for (const d of s.entityBooks?.syndications ?? []) {
    if (!d.plan) continue;
    d.plan.stress = stress;
    d.plan.room = d.plan.reason ? 0 : Math.min(panel.members * panel.ticket, Math.floor(panel.monthly / stress));
  }
}

/** The desk that leads as the month's loans are made, or none. Its room and slots are spent in place. */
export function leadingDesk(c: Catalog, s: GameState, totalCapital: number): LeadDesk | undefined {
  const d = s.entityBooks?.syndications?.find((x) => x.plan && !x.plan.reason && x.plan.slots > 0 && x.plan.room > 0);
  const p = d?.plan;
  if (!d || !p) return undefined;
  const q = c.config.syndications;
  const limits = lendingLimits(c.config.material, totalCapital, decisionsOf(s).material);
  p.legal = limits.legal;
  p.house = limits.house;
  const lead: LeadDesk = { desk: d.id, products: new Set(q.products.map((id) => c.loans.findIndex((l) => l.id === id))), hold: p.policy.hold, skin: q.skin, room: p.room, slots: p.slots, led: p.led };
  return lead;
}

function journal(c: Catalog, l: Ledger, id: number, m: number, phase: 'opex' | 'corporate', source: string, items: [string, number][]) {
  if (!items.some((x) => x[1])) return;
  post(c.chart, l, { period: m, phase, source,
    lines: items.filter((x) => x[1]).map(([code, n]) => (n > 0 ? debit : credit)(code, cents(Math.abs(n)), { line: 'business.' + id })) });
}

/** The desk's people, platform and administration are paid with the month's costs. */
export function costSyndications(c: Catalog, s: GameState) {
  for (const d of s.entityBooks?.syndications ?? []) {
    const p = d.plan;
    if (!p) continue;
    journal(c, s.bank.ledger, d.id, p.month, 'opex', 'syndications.office', [
      ['8110', p.payroll], [c.config.authority.books.expense, p.cost - p.payroll], [c.roles.cash, -p.cost]]);
  }
}

interface Reading {
  readonly loan: number;
  readonly balance: number;
  readonly paying: boolean;
  readonly rate: number;
}
/** What the close reads of the bank's books: each retained piece, and the pieces of the credits led this month. */
export interface Tape {
  readonly primary?: LedTape;
  readonly readings: Reading[];
  readonly events: AgentEvent[];
  readonly opened: { readonly loan: number; readonly borrower: string; readonly product: number; readonly tier: number; readonly rate: number }[];
  readonly servicingFee: number;
  readonly share: number;
}

/**
 * The desk's month from its plan and what it read, with nothing drawn and nothing posted: the
 * credits led are opened with their parts, each older credit is serviced, and the totals the
 * journal takes are added up. A saved close is checked by running this again.
 */
function executePanel(c: Catalog, p: Plan, tape: Tape, opening: Book) {
  const q = c.config.syndications;
  const rows: Serviced[] = [];
  const credits: Credit[] = [];
  // What comes due this month of an amount written off in a workout: the schedule the bank's own share is collected on.
  const collections = { month: p.month, due: (amount: number, age: number) => recoveryDue(c.credit, amount, age) };
  for (const old of opening.credits) {
    const seen = tape.readings.find((r) => r.loan === old.loan);
    const row = service(old, tape.events.filter((e) => e.loan === old.loan), seen ?? { balance: 0, paying: false, rate: old.rate }, tape.servicingFee, collections);
    rows.push(row);
    // A credit is serviced until its piece is gone and nothing written off it is still to be collected.
    if (!(row.balance > 0) && !row.notes.length) continue;
    const now: Credit = { ...old, balance: row.balance, paying: row.paying, rate: row.rate, notes: row.notes };
    if (!row.notes.length) delete now.notes;
    credits.push(now);
  }
  let placed = 0, fee = 0;
  const opened: Credit[] = [];
  for (const l of p.led) {
    const file = tape.opened.find((x) => x.loan === l.loan);
    if (!file) throw Error('A led credit has no retained piece');
    const made: Credit = { loan: l.loan, borrower: file.borrower, product: file.product, tier: file.tier, opened: p.month, asked: l.asked, retained: l.retained, placed: l.placed,
      parts: allocate(l.placed, q.panel), balance: l.retained, paying: true, rate: file.rate };
    opened.push(made);
    placed += l.placed;
    // Earned once, on what was placed with others. The piece kept earns no fee.
    fee += round(l.placed * p.policy.fee);
  }
  return { credits: [...credits, ...opened], opened, rows, placed, fee, passed: 0, left: [] as Left[], titles: undefined, resold: 0 };
}

function assume(titles: LedTitle[] | undefined, { from, to }: Assumption) {
  return titles?.map(t => t.loan.shares.some(x => x.owner === from) ? { ...t, loan: assumeMatchedLoan(t.loan, from, to) } : t);
}

/** At the resolution of other banks, once their titles have moved. The
 * desk's own copy follows, and the close keeps why it changed. */
export function assumeSyndications(s: GameState, moves: readonly Assumption[]) {
  for (const d of s.entityBooks?.syndications ?? []) {
    const h = d.history.at(-1);
    for (const move of moves) {
      if (!h || !d.book.titles?.some(t => t.loan.shares.some(x => x.owner === move.from))) continue;
      const titles = assume(d.book.titles, move);
      d.book = { ...d.book, ...(titles && { titles }) };
      h.book = d.book;
      h.assumed = [...h.assumed ?? [], move];
    }
  }
}

export function execute(c: Catalog, p: Plan, tape: Tape, opening: Book, result?: LedSettlement['result']) {
  if (!tape.primary && (opening.titles || result)) throw Error('Missing primary syndication tape');
  const out = tape.primary ? executeLed(c, p, tape, opening, result) : executePanel(c, p, tape, opening);
  const { credits, opened, rows, placed, fee, passed, left, resold } = out;
  const titles = (p.assumed ?? []).reduce(assume, out.titles);
  // A partner has its share of what is left of the fee once the banks are made whole.
  const partner = partnerShare(fee - passed, tape.share), deferred = passed ? putOff(left, tape.share) : [];
  const sum = (f: (r: Serviced) => number) => rows.reduce((n, r) => n + f(r), 0);
  const collected = sum((r) => r.principal + r.interest + r.proceeds + r.recovered), skim = sum((r) => r.skim);
  const book: Book = { credits, ...(titles?.length ? { titles } : {}) };
  return { tape, book, rows, opened: opened.map((x) => x.loan), ...(resold && { resold }), placed, fee, ...(passed && { passed }), ...(deferred.length && { deferred }), partner, collected, skim, remitted: collected - skim,
    principal: sum((r) => r.principal), interest: sum((r) => r.interest), proceeds: sum((r) => r.proceeds),
    // What a workout wrote off for good is a loss with the rest; what it wrote off and still expects is a claim until it is collected.
    loss: sum((r) => r.loss + r.forgiven), inKind: sum((r) => r.inKind), recovered: sum((r) => r.recovered), claims: sum((r) => r.claims),
    stock: book.credits.reduce((n, x) => n + others(x, x.balance), 0), retained: book.credits.reduce((n, x) => n + x.balance, 0),
    // A bank desk pays its costs in cash each month and services every credit it leads: nothing waits and nothing is owed.
    queue: 0, unpaid: 0, revenue: fee - passed - partner - putOffIn({ deferred }) + skim };
}

/** What a month put off of its fees, to be earned with the pieces the bank kept. Cents. */
export const putOffIn = (h: { readonly deferred?: readonly { readonly amount: number }[] }) => (h.deferred ?? []).reduce((n, x) => n + x.amount, 0);

const read = (s: GameState, loan: MaterialLoan): Reading => {
  const { grid, material } = s.bank.loans;
  return { loan: loan.id, balance: loan.balance, paying: loan.stage === PAYING, rate: Number(grid.coupon[cellOf(grid, material, loan)]) };
};

/**
 * 11a, on open books (C2): the month's placements are funded by the participants and advanced
 * to the borrower through the agent, the agent fee is taken once, less what of it makes up to the
 * participants what their parts are worth under face, and what was collected for
 * the participants is remitted less the servicing fee. Where the participants were paid some of
 * the fee, the same rate on the bank's own piece joins the fees not yet earned on its product, and
 * is earned into that product's interest with them from the next month (`earnLoanFees`). The custody account ends every month at
 * nothing: the agent holds no one's money overnight.
 */
export function settleSyndications(c: Catalog, s: GameState, actual?: LedSettlement) {
  postDesks(c, s, actual && validateLedSettlement(c, s, actual), actual?.result);
}

/** Only a detached projection of actual rights can service from the desk
 * copy alone. No loan may be issued here, including on an empty book. */
export function projectSyndications(c: Catalog, s: GameState, service: Pick<LedSources, 'opening' | 'workouts' | 'observed'>) {
  const desks = s.entityBooks?.syndications ?? [];
  if (s.industry || s.markets || !desks.some(d => d.history.at(-1)?.tape.primary) ||
    desks.some(d => {
      const prior = d.history.at(-1);
      return d.plan?.led.length || (d.book.credits.length && !prior?.tape.primary) ||
        (prior?.tape.primary && (!same(prior.book, d.book) ||
          (d.completed === undefined && (prior.month !== s.meta.monthIndex - 1 || !d.plan))));
    }) ||
    s.bank.loans.material.loans.some(f => f.agent !== undefined && f.made >= s.meta.monthIndex))
    throw Error('Expected detached syndication service');
  const { tapes } = prepareLedSettlement(c, s, { opening: service.opening, workouts: service.workouts, funded: [],
    ...(service.observed && { observed: service.observed }) });
  postDesks(c, s, tapes);
}

function postDesks(c: Catalog, s: GameState, proofs?: ReadonlyMap<number, LedTape>, result?: LedSettlement['result']) {
  const desks = s.entityBooks?.syndications;
  if (!desks) return;
  const { material } = s.bank.loans;
  const events = material.agentEvents ?? [];
  // Validate every close before consuming any plan or touching the ledger.
  const pending = desks.flatMap(d => {
    const p = d.plan;
    if (!p) return [];
    const primary = proofs?.get(d.id);
    if (!primary && d.history.at(-1)?.tape.primary) throw Error('Missing actual syndication settlement');
    const { b } = agreement(s, d);
    const mine = material.loans.filter((l) => l.agent === d.id);
    const tape: Tape = {
      ...(primary && { primary }),
      readings: primary ? primary.service.map(x => x.close.reading) : mine.filter((l) => d.book.credits.some((x) => x.loan === l.id)).map((l) => read(s, l)),
      events: events.filter((e) => d.book.credits.some((x) => x.loan === e.loan)),
      opened: p.led.map((x) => {
        const l = mine.find((y) => y.id === x.loan);
        if (!l) throw Error('A led credit has no retained piece');
        return { loan: l.id, borrower: l.borrower, product: l.product, tier: l.tier, rate: read(s, l).rate };
      }),
      servicingFee: c.config.sales.participations.servicingFee,
      share: b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1,
    };
    // The month's credits were committed under the authority in force as it locked. Where the regulators suspend
    // the desk later in that month they close as agreed, and no other is led.
    const held = p.led.length > 0 && !p.reason && p.month === s.meta.monthIndex && suspendedIn(s, b, p.month);
    if (proofs && (!primary || (p.led.length && ((b.status !== 'effective' && !held) || !documented(agreement(s, d).t) ||
      d.exit !== undefined || d.expires !== p.expires || d.seats !== p.seats)))) throw Error('Missing funded desk authority');
    const h: Close = { ...p, ...execute(c, p, tape, d.book, result) };
    return [{ d, b, p, held, h: proofs ? structuredClone(h) : h }];
  });
  delete material.agentEvents;
  for (const { d, b, p, held, h } of pending) {
    delete d.plan;
    d.history.push(h);
    d.book = h.book;
    const l = s.bank.ledger, cash = c.roles.cash;
    const post2 = (source: string, items: [string, number][]) => journal(c, l, d.id, p.month, 'corporate', source, items);
    post2('syndications.funded', [[cash, h.placed], [CUSTODY, -h.placed]]);
    post2('syndications.advanced', [[CUSTODY, h.placed], [cash, -h.placed]]);
    const passed = h.passed ?? 0;
    post2('syndications.agentFee', [[cash, h.fee - h.partner], [AGENT_FEES, -h.fee], [AGENT_FEES, h.partner]]);
    post2('syndications.passed', [[AGENT_FEES, passed], [cash, -passed]]);
    const deferred = putOffIn(h), { deferredFees } = s.bank.loans;
    post2('syndications.putOff', [[AGENT_FEES, deferred], [c.roles.deferredLoanFees, -deferred]]);
    for (const x of h.deferred ?? []) deferredFees[x.product] = Number(deferredFees[x.product]) + x.amount;
    post2('syndications.collected', [[cash, h.collected], [CUSTODY, -h.collected]]);
    post2('syndications.remitted', [[CUSTODY, h.remitted], [cash, -h.remitted]]);
    post2('syndications.servicing', [[CUSTODY, h.skim], [c.roles.loanServicingFees, -h.skim]]);
    if (h.placed || h.loss || h.inKind)
      log(s, b, 'Led ' + h.opened.length + ' credits, placed ' + h.placed + ' cents for a fee of ' + (h.fee - passed - h.partner - deferred) + '. Participants lost ' + h.loss + ' and took ' + h.inKind + ' in kind.', h.loss > 0);
    if (passed) log(s, b, 'Paid ' + passed + ' cents of the arrangement fee to participants that found their parts worth less than face.');
    if (deferred) log(s, b, 'Put off ' + deferred + ' cents of the arrangement fee. It is earned with the pieces kept, as they are repaid.');
    if (held) log(s, b, 'What it had committed to lead before the suspension closed as agreed. It leads no other until it is restarted.', true);
    const noted = h.rows.reduce((n, r) => n + r.noted, 0);
    if (noted) log(s, b, 'A workout wrote ' + noted + ' cents off the participants’ parts that is still to be collected. Their share of each collection is remitted as it comes in.', true);
    if (d.exit !== undefined && !d.book.credits.length && !h.cost) d.completed = p.month;
  }
}

/** The piece the bank kept of each credit a desk leads, with its share of its product's allowance and risk-weighted assets and its use of the legal limit. Cents. */
export function retainedPieces(c: Catalog, s: GameState, id: number) {
  const { material, grid, allowance } = s.bank.loans;
  const perProduct = grid.tiers * grid.buckets;
  const total = (p: number) => {
    let owed = 0;
    for (let cell = p * perProduct; cell < (p + 1) * perProduct; cell++) owed += Number(grid.balance[cell]);
    return owed;
  };
  const legal = lendingLimits(c.config.material, s.bank.capital?.totalCapital ?? 0, decisionsOf(s).material).legal;
  const before = new Map<number, number>();
  return material.loans.filter((l) => l.agent === id).map((l) => {
    const owed = total(l.product), reserve = Number(allowance[l.product]) - (s.bank.loans.matched?.products[l.product]?.acl ?? 0);
    // Cumulative shares, so that the pieces of a product and the rest of it add up to its allowance exactly.
    const upTo = (before.get(l.product) ?? 0) + l.balance;
    const acl = owed > 0 ? round((reserve * upTo) / owed) - round((reserve * (upTo - l.balance)) / owed) : 0;
    before.set(l.product, upTo);
    // Ninety days late or being liquidated weighs as past due (10 §3), as in the bank's own capital.
    const late = l.stage === LATE.days90 || l.stage === LATE.liquidation;
    const weight = Number(late ? c.loanPastDueWeight[l.product] : c.loanRiskWeight[l.product]);
    return { loan: l.id, borrower: l.borrower, product: l.product, balance: l.balance, stage: l.stage, acl, weight, rwa: l.balance * weight,
      legal, use: legal > 0 ? l.balance / legal : 0, placed: l.participated, kept: l.lent };
  });
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/**
 * True where a month's buying does not follow from its rule and what was known: the proposals,
 * and where each signed order stood beside the rule, are worked out again, and what was looked
 * into and bought must be the signed orders for parts then on offer and no others: the rule
 * added none and took none away.
 */
export function invalidPurchases(c: Catalog, h: Pick<Plan, 'month' | 'purchase' | 'quoted'>): boolean {
  const p = h.purchase;
  if (!p) return h.quoted !== undefined;
  const levels = c.config.programs.participations.diligence, r = p.rule;
  const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;
  // bank/capital.ts can report negative total capital for an open bank.
  // Only the reported figure is signed. Both lending limits must be zero at or below zero capital.
  if (p.month !== h.month || ![p.legal, p.house, p.outstanding, p.bought, p.diligence, p.declined].every(whole) || !Number.isSafeInteger(p.capital) || (p.capital <= 0 && p.legal + p.house > 0) || typeof p.open !== 'string' ||
    !(r.amount > 0 && r.amount <= 1) || !Number.isInteger(r.grade) || r.grade < 0 || r.grade >= c.tiers || !levels[r.diligence] || !(r.concentration >= 0)) return true;
  const facts: BuyFacts = { month: p.month, legal: p.legal, house: p.house, capital: p.capital, outstanding: p.outstanding, open: p.open };
  const offers = (rows: readonly { offer: number; tier: number; offered: number }[]): KnownOffer[] => rows.filter((x) => x.tier >= 0).map((x) => ({ id: x.offer, tier: x.tier, amount: x.offered, expires: p.month }));
  if (!same(p.proposed, proposeTerms(r, facts, offers(p.proposed))) || !same(p.signed, judgeOrders(r, facts, p.signed, offers(p.signed)))) return true;
  if (h.quoted !== undefined || p.outcomes !== undefined) {
    if (!Array.isArray(h.quoted) || !h.quoted.length || !Array.isArray(p.outcomes) ||
      p.outcomes.length !== p.signed.length || new Set(p.signed.map(x => x.offer)).size !== p.signed.length) return true;
    let bought = 0, declined = 0, cost = 0, at = 0;
    const titles = new Set<string>();
    for (const [i, x] of p.signed.entries()) {
      const y = p.outcomes[i], level = levels[x.diligence];
      if (!y || !level || !whole(x.offer) || !x.offer || !whole(x.amount) || !x.amount || x.offer !== y.offer || x.amount !== y.amount || x.diligence !== y.diligence ||
        ![y.principal, y.consideration, y.overLimit, y.unfunded].every(whole) ||
        y.principal + y.overLimit + y.unfunded > x.amount || (y.principal > 0) !== (y.consideration > 0) ||
        y.consideration !== round(y.principal * y.price)) return true;
      const offer = p.proposed.find(z => z.offer === x.offer);
      if (x.outside === 'Offer') {
        if (offer || y.right !== 'absent' || y.look !== null || y.product !== -1 || y.price || y.title || y.principal || y.overLimit || y.unfunded) return true;
        continue;
      }
      if (!offer || offer.tier !== x.tier || offer.offered !== x.offered || x.amount > x.offered ||
        !c.loans[y.product] || !Number.isFinite(y.price) || y.price <= 0 || y.principal > p.house) return true;
      if (y.right === 'outside') {
        if (!y.look || y.price !== 1 || y.title !== '' || !c.participationProduct.includes(y.product)) return true;
      } else {
        const quote = h.quoted[at++];
        if (!quote || (y.right !== 'part' && y.right !== 'whole') || quote.offer !== x.offer || quote.right !== y.right ||
          quote.tier !== x.tier || quote.offered !== x.offered || quote.product !== y.product || quote.price !== y.price ||
          quote.approved !== y.principal || quote.review !== (y.look ? y.look.declined ? 'declined' : 'accepted' :
            y.unfunded ? 'unaffordable' : 'unavailable') ||
          !quote.borrower || typeof quote.lead !== 'string' || !quote.lead.startsWith('bank:') || !Number.isFinite(quote.coupon) || !Number.isFinite(quote.remaining) || !(quote.remaining > 0) ||
          !whole(quote.expires) || quote.expires < p.month || typeof y.title !== 'string' ||
          !whole(quote.cell) || !whole(x.tier) || x.tier >= c.tiers ||
          (y.principal ? y.title !== p.month + ':lot:' + quote.lead.slice(5) + ':' + quote.cell + ':' + x.tier +
            (y.right === 'part' ? ':part' : ':whole:player') || titles.has(y.title) : y.title !== '')) return true;
        if (y.title) titles.add(y.title);
      }
      if (y.look === null) {
        if (y.principal || y.overLimit || (y.unfunded && !level.cost)) return true;
      } else {
        if (!y.look || y.look.cost !== round(level.cost * 100) || typeof y.look.declined !== 'boolean') return true;
        cost += y.look.cost;
        if (y.look.declined) {
          if (y.principal || y.overLimit || y.unfunded) return true;
          declined += x.amount;
        }
      }
      bought += y.principal;
    }
    return at !== h.quoted.length || p.diligence !== cost || p.bought !== bought || p.declined !== declined;
  }
  const carried = p.signed.filter((x) => x.outside !== 'Offer');
  const looked = carried.reduce((n, x) => n + round((levels[x.diligence]?.cost ?? 0) * 100), 0);
  return p.diligence !== looked || p.bought + p.declined > carried.reduce((n, x) => n + Math.min(x.amount, x.offered), 0);
}
const EMPTY: Book = { credits: [] };

/** Why the desks cannot be as they are saved: true where a close does not follow from its plan and its tape, or the books disagree. */
export function invalidSyndications(c: Catalog, s: GameState, packet: boolean, tick: boolean) {
  const ds = s.entityBooks?.syndications;
  const { material } = s.bank.loans;
  if (material.agentEvents) return true;
  const agents = material.loans.filter((l) => l.agent !== undefined);
  if (!ds || !s.entityBooks) return agents.length > 0;
  const l = s.bank.ledger, next = openPeriod(l);
  if (!ds.length || new Set(ds.map((x) => x.id)).size !== ds.length) return true;
  const sums = new Map<number, number>();
  const led = new Set<number>();
  for (const d of ds) {
    const b = s.businesses.cases.find((x) => x.id === d.id), t = b?.terms.syndication;
    if (!b || !t) return true;
    const most = 'producers' in b.terms.route ? b.terms.route.producers : 1;
    if (!Number.isSafeInteger(d.seats) || d.seats < 0 || d.seats > most) return true;
    if (d.plan || !documented(t) || b.effective === null || d.paid <= b.effective || d.paid >= next ||
      !syndicationPolicy.safeParse(d.policy).success || (!packet && d.history.length !== (d.completed ?? next - 1) - d.paid) ||
      (d.rule !== undefined && (!purchaseRule.safeParse(d.rule).success || d.rule.grade >= c.tiers || levelOf(c, d.rule.diligence) < 0)) ||
      (d.exit !== undefined) !== (b.status === 'runoff') ||
      (d.completed !== undefined && (d.exit === undefined || d.completed >= next || d.book.credits.length > 0)) ||
      (d.pending && (!syndicationOrder.safeParse(d.pending).success || !acceptable(c, s, d, d.pending))))
      return true;
    for (const x of d.book.credits) {
      const loan = agents.find((y) => y.id === x.loan);
      if (led.has(x.loan) || x.asked !== x.retained + x.placed || x.parts.reduce((n, y) => n + y.original, 0) !== x.placed || !Number.isSafeInteger(x.balance) || x.balance > x.retained || x.balance < 0 ||
        held(x, x.balance).some((v) => v < 0)) return true;
      // Each credit is serviced by its own retained piece, as the books hold it now. One whose piece is gone is on the book only while something written off it is still to be collected.
      if (x.balance > 0 ? !loan || loan.agent !== d.id || loan.balance !== x.balance || loan.lent !== x.retained || loan.participated !== x.placed : !!loan || !x.notes) return true;
      if (x.primary && loan && (loan.stage !== d.book.titles?.find(t => t.loan.primary?.loan === loan.id)?.stage ||
        x.borrower !== loan.borrower || x.product !== loan.product || x.tier !== loan.tier || x.opened !== loan.made ||
        x.rate !== read(s, loan).rate || x.paying !== (loan.stage === PAYING))) return true;
      if (x.notes && (!x.notes.length || x.notes.some((n) => ![n.month, n.back, n.collected].every((v) => Number.isSafeInteger(v) && v >= 0) || n.month < x.opened || n.month >= next || n.back > x.retained || n.collected >= n.back ||
        alongside(x, n.back) > (x.placements ?? []).reduce((sum, y) => sum + y.placed, x.placed)))) return true;
      led.add(x.loan);
    }
    const rows = tick ? d.history.slice(-2) : d.history;
    for (const [i, h] of rows.entries()) {
      const m = h.month, prev = rows[i - 1];
      if (m !== (d.completed ?? next - 1) + i + 1 - rows.length || !syndicationPolicy.safeParse(h.policy).success ||
        (h.order && (!syndicationOrder.safeParse(h.order).success || h.order.id !== d.id || h.order.month !== m)) ||
        h.slots > h.capacity || h.capacity < 0 || h.room < 0 || h.led.length > h.slots || h.placed > h.room || invalidPurchases(c, h)) return true;
      if (prev?.tape.primary && !h.tape.primary) return true;
      if (prev || m === d.paid + 1) {
        const credits = prev?.book.credits.length ?? 0;
        const live = d.exit === undefined || m < d.exit || credits > 0;
        const { payroll, cost } = monthlyCost(c, h.seats, credits, live);
        if (h.payroll !== payroll || h.cost !== cost || h.expires !== (h.order?.renew?.expires ?? prev?.expires ?? t.expires)) return true;
        if (h.tape.primary && (h.tape.primary.desk !== d.id ||
          h.tape.share !== (b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1))) return true;
        try {
          if (!same(h, { ...h, ...execute(c, h, h.tape, prev?.book ?? EMPTY) })) return true;
        } catch {
          return true;
        }
        // Nothing above the limit is ever kept, and a fee is earned only on what was placed.
        for (const x of h.led) if (x.retained > Math.min(h.legal, h.house) || x.retained + x.placed !== x.asked || x.placed <= 0) return true;
      }
      sums.set(m, (sums.get(m) ?? 0) + h.fee - (h.passed ?? 0) - h.partner - putOffIn(h));
    }
    const last = d.history.at(-1);
    if (!same(d.book, last?.book ?? EMPTY) || d.expires !== (last?.expires ?? t.expires)) return true;
    // The team leaves once its last credit is discharged and its notice is paid.
    if (last && d.seats !== (d.exit !== undefined && last.seats > 0 && last.payroll === last.seats * c.config.syndications.staff * (1 + c.config.profit.leavingMonths) ? 0 : last.seats)) return true;
  }
  if (agents.some((x) => !led.has(x.id))) return true;
  if (!packet) for (const [m, earned] of sums) {
    if (m < (l.firstPeriod ?? 0) || (tick && m !== next - 1)) continue;
    const r = periodRecord(l, m);
    // Agent fees in the books are the desks' and no one else's, and the agent holds nobody's money at a close.
    if (r.activity[leafOf(c.chart, AGENT_FEES)] !== -earned || r.closing[leafOf(c.chart, CUSTODY)] !== 0) return true;
  }
  return false;
}
