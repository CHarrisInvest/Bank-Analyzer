/**
 * Deposit pricing beyond one rate for each product (08_deposits_funding_liquidity.md §3.1):
 * rates by balance tier, a rate for new money alone, a certificate special, a rate added for
 * customers with a relationship, and bankers allowed to match the market for customers who would
 * leave. What each costs is in the rate paid on a product's balances as a whole
 * (`DepositBook.paidAdd`); what each does to the bank's customers is in `segmentTerms`.
 */
import { exp } from '../core/dmath';
import type { Catalog } from './catalog';
import { rateMoney, type DepositBook } from './deposit-book';
import type { FeeEffects } from './fees';

/** The bank's deposit pricing beyond its rates. */
export interface DepositTerms {
  /** By product: for each of its balance tiers, what the tier's rate stands over (or under) the product's; empty for a product with one rate. */
  tierSpreads: number[][];
  /** By product: what is added to the rate for new money alone, and for how many months; 0 for none. */
  promoAdd: number[];
  promoMonths: number[];
  /** The certificate special on offer: its term and its rate; null for none. */
  special: { termMonths: number; rate: number } | null;
  /** Added to the rate on savings and money market balances of customers who came with a relationship. */
  relationshipBonus: number;
  /** True where bankers may match the market's rate for customers who would otherwise leave. */
  exceptionPricing: boolean;
}

/** One rate for each product and nothing else: what a bank opens with, and what a department head keeps. */
export function plainDepositTerms(catalog: Catalog): DepositTerms {
  return { tierSpreads: catalog.deposits.map((p) => (p.tiers ?? []).map(() => 0)), promoAdd: catalog.deposits.map(() => 0), promoMonths: catalog.deposits.map(() => 0), special: null, relationshipBonus: 0, exceptionPricing: false };
}

/** A copy of the terms, key for key as they are laid out (cheaper than a structured clone, which a month's decisions would make every month). */
export function copyDepositTerms(terms: DepositTerms): DepositTerms {
  const copy = {} as Record<string, unknown>;
  for (const [key, value] of Object.entries(terms)) {
    if (key === 'tierSpreads') copy[key] = (value as number[][]).map((spreads) => [...spreads]);
    else if (Array.isArray(value)) copy[key] = [...(value as number[])];
    else copy[key] = value !== null && typeof value === 'object' ? { ...(value as object) } : value;
  }
  return copy as unknown as DepositTerms;
}

/** What a kind of depositor is paid on a product over its rate, for the tiers its balances fall in; never so far under that the rate is less than nothing. */
export function tierAdd(catalog: Catalog, book: DepositBook, terms: DepositTerms, product: number, segment: number): number {
  const tiers = catalog.depositTiers[product] as number;
  if (tiers === 0) return 0;
  const spreads = terms.tierSpreads[product] as number[];
  const at = (catalog.depositTierAt[product] as number) + segment * tiers;
  const rate = book.rate[product] as number;
  let add = 0;
  for (let t = 0; t < tiers; t++) add += (catalog.depositTierShare[at + t] as number) * Math.max(-rate, spreads[t] as number);
  return add;
}

/** True for a product a relationship rate is paid on. */
function relationshipPaid(catalog: Catalog, product: number): boolean {
  const p = catalog.deposits[product];
  return p !== undefined && p.source === 'customers' && catalog.config.depositBehavior.relationship.kinds.includes(p.type);
}

/**
 * Sets what the month's pricing adds to each product's rate over its balances as a whole.
 * `market(product)` is what the banks of the bank's markets pay on the product's kind of
 * account: the rate its bankers match under exception pricing.
 */
export function priceDeposits(catalog: Catalog, book: DepositBook, terms: DepositTerms, market: (product: number) => number): void {
  const S = catalog.depositSegments.length;
  catalog.deposits.forEach((p, i) => {
    book.paidAdd[i] = 0;
    const balance = book.balance[i] as number;
    if (p.type === 'nib' || p.type === 'time' || !(balance > 0)) return;
    const rate = book.rate[i] as number;
    const matching = terms.exceptionPricing ? Math.max(0, market(i)) : 0;
    let add = 0;
    for (let s = 0; s < S; s++) {
      const held = book.segmentBalance[i * S + s] as number;
      if (held === 0) continue;
      const tier = tierAdd(catalog, book, terms, i, s);
      add += held * tier;
      // Its bankers pay the market's rate to the share of customers they may match it for.
      if (matching > rate + tier) add += held * (catalog.exceptionMatched[s] as number) * (matching - rate - tier);
    }
    if (terms.relationshipBonus > 0 && relationshipPaid(catalog, i)) add += (balance - rateMoney(catalog, book, i)) * terms.relationshipBonus;
    add += (book.promoBalance[i] as number) * (book.promoAdd[i] as number);
    book.paidAdd[i] = add / balance;
  });
}

/** What the bank's pricing and customers add to one segment beyond one rate, as the markets' clearing reads it (`GuestTerms`). */
export interface SegmentTerms {
  /** Fractions used in county clearing only, prepared anew for each contest. */
  mandateLost?: number;
  eligible?: number;
  available?: number;
  liquid?: number;
  exiting?: number;
  rateShare: number;
  attrition: number;
  matched: number;
  newMoney: number;
  appeal: number;
  /** What the bank's customers add (`game/customers.ts`): what multiplies how hard a rate gap speeds the leaving of their money, the money they bring this month, dollars, and the bank's balances in the segment across its counties, dollars, that it is shared over. */
  sensitivity: number;
  bring: number;
  bringBase: number;
  /** What the bank's customers' satisfaction multiplies its pull on money that comes for the bank by (`game/satisfaction.ts`). */
  satisfied: number;
}

/**
 * For each segment of the county markets: the share of the bank's balances that came for the
 * rate, how a relationship rate slows the leaving of the rest, the share of a gap its bankers
 * close, and what new money is offered over the rate. `weights` is how strongly each product on
 * offer draws the money of its kind (nothing for one not on offer). `fees` is what the bank's fee
 * schedules and features do to each kind of depositor (`feeEffects`): what it charges draws or
 * turns away new customers, and an opening bonus draws them and its seekers leave sooner (08 §5,
 * 11 §3). Left out, fees move nobody.
 */
export function segmentTerms(catalog: Catalog, book: DepositBook, terms: DepositTerms, weights: ArrayLike<number>, out: SegmentTerms[], fees?: FeeEffects): SegmentTerms[] {
  const S = catalog.depositSegments.length;
  const K = catalog.depositKinds.length;
  const { relationship } = catalog.config.depositBehavior;
  const dispersion = catalog.config.marketDynamics.deposits.minDispersion;
  for (let s = 0; s < catalog.marketSegments; s++) {
    let held = 0;
    let forRate = 0;
    let eligible = 0;
    let newMoney = 0;
    const drawn = new Array<number>(K).fill(0);
    const promoted = new Array<number>(K).fill(0);
    catalog.deposits.forEach((_, i) => {
      if(book.programs?.[catalog.deposits[i]?.id??''])return;
      const balance = book.segmentBalance[i * S + s] as number;
      const rate = book.rateBalance[i * S + s] as number;
      held += balance;
      forRate += rate;
      if (relationshipPaid(catalog, i)) eligible += balance - rate;
      const weight = catalog.depositServes[i * S + s] ? (weights[i] as number) : 0;
      if (!(weight > 0)) return;
      const k = catalog.depositKindOf[i] as number;
      drawn[k] = (drawn[k] as number) + weight;
      promoted[k] = (promoted[k] as number) + weight * (terms.promoAdd[i] as number);
    });
    for (let k = 0; k < K; k++) if ((drawn[k] as number) > 0) newMoney += (catalog.segmentLines[s * K + k] as number) * ((promoted[k] as number) / (drawn[k] as number));
    const entry = (out[s] ??= { rateShare: 0, attrition: 1, matched: 0, newMoney: 0, appeal: 1, sensitivity: 1, bring: 0, bringBase: 0, satisfied: 1 });
    entry.rateShare = held > 0 ? Math.min(1, forRate / held) : 0;
    // The rate is paid on part of what the segment's relationship customers hold: its pull on them is in that proportion.
    entry.attrition = (terms.relationshipBonus > 0 && held > 0 ? exp(-relationship.attritionPerDispersion * (terms.relationshipBonus / dispersion) * (eligible / held)) : 1) * (fees ? (fees.attrition[s] as number) : 1);
    entry.matched = terms.exceptionPricing ? (catalog.exceptionMatched[s] as number) : 0;
    entry.newMoney = newMoney;
    entry.appeal = fees ? (fees.appeal[s] as number) : 1;
    entry.sensitivity = 1;
    entry.bring = 0;
    entry.bringBase = 0;
    entry.satisfied = 1;
  }
  return out;
}
