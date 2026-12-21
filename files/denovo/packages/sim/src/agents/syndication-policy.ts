/**
 * The rule for buying parts of other banks' loans (07 §15; 4.10.1, 9.P1d; 26 §§1–2, 4, 10). It
 * has four limits: how much of one part, how weak a credit, how hard to look first, and how much
 * the parts bought may come to in all. From them and from what the bank knows as the month
 * opens it proposes terms for each part on offer, every proposal inside its limits, and it says
 * where an order the player has signed lies outside them. It advises and no more (4.10.1: a
 * department head may recommend such a commitment and never make it; 9.P1d: the rule proposes
 * terms and the player authorizes each purchase). It buys nothing, and it neither refuses, cuts
 * nor changes what the player signs, in any mode: a signed order is carried out as it would be
 * for a bank with no rule at all.
 *
 * By hand the player's own figures stand. A policy keeps them inside the house's bounds. A
 * department head uses the house's own figures. The rule reads the seller's file (the grade it
 * gives, the amount on offer, when the offer lapses) and the bank's capital and book as last
 * reported. Whether a part is one the seller would rather not keep is never known to it.
 */
import type { ControlMode } from '@denovo/config';

/** The rule's four limits. `diligence` is the position of the least level of looking among the config's. */
export interface BuyRule {
  /** The most of one part, as a share of the legal lending limit. */
  readonly amount: number;
  /** The weakest credit tier bought; 0 is the strongest. */
  readonly grade: number;
  readonly diligence: number;
  /** The most that parts bought may come to, outstanding, as a share of total capital. */
  readonly concentration: number;
}

/** The house's own figure for each limit, and how far a policy may go. */
export interface BuyBounds {
  readonly amount: { readonly standard: number; readonly most: number };
  readonly grade: { readonly standard: number; readonly most: number };
  readonly diligence: { readonly standard: number; readonly least: number };
  readonly concentration: { readonly standard: number; readonly most: number };
}

export const houseRule = (b: BuyBounds): BuyRule => ({ amount: b.amount.standard, grade: b.grade.standard, diligence: b.diligence.standard, concentration: b.concentration.standard });

/** The rule in force under a mode: the player's own by hand, the player's inside the house's bounds as a policy, the house's when delegated. */
export function ruleInForce(mode: ControlMode, own: BuyRule | undefined, bounds: BuyBounds): BuyRule {
  const house = houseRule(bounds);
  if (mode === 'delegated' || !own) return house;
  if (mode === 'manual') return own;
  return {
    amount: Math.min(bounds.amount.most, own.amount),
    grade: Math.min(bounds.grade.most, own.grade),
    diligence: Math.max(bounds.diligence.least, own.diligence),
    concentration: Math.min(bounds.concentration.most, own.concentration),
  };
}

/** What the seller's file shows of a part on offer. Cents. */
export interface KnownOffer {
  readonly id: number;
  readonly tier: number;
  readonly amount: number;
  /** The last month in which it can be bought. */
  readonly expires: number;
}

/** What the bank knows of itself as the month opens. Cents. */
export interface BuyFacts {
  readonly month: number;
  /** The legal lending limit and the bank's own limit on one borrower. */
  readonly legal: number;
  readonly house: number;
  /** Last reported total capital, in signed cents. An open bank can report negative capital. */
  readonly capital: number;
  /** Unpaid principal on purchased participations, in cents. */
  readonly outstanding: number;
  /** Why the rule proposes nothing this month; empty where it proposes. */
  readonly open: string;
}

/** The terms the rule proposes for one part on offer, or why it proposes none. Cents. */
export interface ProposedTerms {
  readonly offer: number;
  readonly tier: number;
  readonly offered: number;
  /** The most of this part the rule allows, and what its limit on all parts had left when it came to this one. */
  readonly cap: number;
  readonly room: number;
  readonly amount: number;
  readonly diligence: number;
  readonly reason: string;
}

/**
 * An order the player signed, set beside the rule in force. `outside` names the limit of the
 * rule it lies outside, or is empty where it is inside every one. It is information: the order
 * is the player's own and is carried out as signed either way.
 */
export interface JudgedOrder {
  readonly offer: number;
  /** The seller's grade and the amount on offer; -1 and 0 where no such part is on offer this month. */
  readonly tier: number;
  readonly offered: number;
  readonly amount: number;
  readonly diligence: number;
  readonly outside: string;
}

/** The most of one part the rule allows: no more than is on offer, than its share of the legal limit, or than the bank lends one borrower. */
export function capOf(rule: BuyRule, facts: BuyFacts, offered: number): number {
  return Math.max(0, Math.min(offered, Math.floor(facts.legal * rule.amount), facts.house));
}

/** The most that parts bought may come to under the rule. */
export const concentrationLimit = (rule: BuyRule, facts: BuyFacts): number => Math.max(0, Math.floor(facts.capital * rule.concentration));

/**
 * The terms proposed for each part on offer, in the order the offers were made. Each proposal
 * uses up the rule's room for the next, so that every proposal signed together is still inside
 * the rule.
 */
export function proposeTerms(rule: BuyRule, facts: BuyFacts, offers: readonly KnownOffer[]): ProposedTerms[] {
  const limit = concentrationLimit(rule, facts);
  let used = 0;
  return offers
    .filter((offer) => offer.expires >= facts.month)
    .sort((a, b) => a.id - b.id)
    .map((offer) => {
      const cap = capOf(rule, facts, offer.amount);
      const room = Math.max(0, limit - facts.outstanding - used);
      const reason = facts.open || (offer.tier > rule.grade ? 'Grade' : cap <= 0 ? 'Amount' : room <= 0 ? 'Concentration' : '');
      const amount = reason ? 0 : Math.min(cap, room);
      used += amount;
      return { offer: offer.id, tier: offer.tier, offered: offer.amount, cap, room, amount, diligence: rule.diligence, reason };
    });
}

/**
 * Sets the orders the player signed for the month beside the rule, in the order they were
 * signed, and says which limit each lies outside: a credit weaker than the rule's grade, a
 * lighter look than the rule's, more of one part than the rule allows, more in all than its
 * limit leaves, or a month in which the rule proposes nothing. `Offer` marks an order for a part
 * that is not on offer, which the marketplace itself passes over. No order is changed: of a part
 * on offer the marketplace fills what was signed, up to what is on offer, and every such order
 * uses the rule's room for those signed after it, inside the rule or not.
 */
export function judgeOrders(rule: BuyRule, facts: BuyFacts, orders: readonly { readonly offer: number; readonly amount: number; readonly diligence: number }[], offers: readonly KnownOffer[]): JudgedOrder[] {
  const limit = concentrationLimit(rule, facts);
  let used = 0;
  const seen = new Set<number>();
  return orders.map((order) => {
    const offer = offers.find((entry) => entry.id === order.offer);
    const live = offer !== undefined && offer.expires >= facts.month && !seen.has(order.offer) && Number.isSafeInteger(order.amount) && order.amount > 0;
    seen.add(order.offer);
    const room = Math.max(0, limit - facts.outstanding - used);
    const known = live ? offer : undefined;
    const wanted = known ? Math.min(known.amount, order.amount) : 0;
    const outside = !known ? 'Offer' : facts.open || (known.tier > rule.grade ? 'Grade' : order.diligence < rule.diligence ? 'Diligence' : wanted > capOf(rule, facts, known.amount) ? 'Amount' : wanted > room ? 'Concentration' : '');
    used += wanted;
    return { offer: order.offer, tier: known?.tier ?? -1, offered: known?.amount ?? 0, amount: order.amount, diligence: order.diligence, outside };
  });
}
