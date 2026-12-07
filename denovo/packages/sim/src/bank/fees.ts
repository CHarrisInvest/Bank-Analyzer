/**
 * Fees on deposit accounts and debit card interchange (08_deposits_funding_liquidity.md §5;
 * appendix B §6). No account is kept one by one: the checking accounts a bank has are those its
 * customers' checking balances come to at the average balance of their kind. Each family of
 * accounts is charged at the fee level the bank has set for it; each account carries debit cards,
 * whose purchases earn interchange (capped for an issuer of $10 billion or more) and cost network
 * fees, processing and fraud. Fee schedules, features and satisfaction are Phase 7's.
 */
import { credit, debit, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { exp } from '../core/dmath';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { Catalog } from './catalog';
import type { DepositBook } from './deposit-book';

const CENTS = 100;

export interface FeeState {
  /** Consumer prices when the bank opened: what a purchase and its fees have risen from. 0 in a game whose economy is frozen. */
  priceReference: number;
  /** True while the cap on debit interchange covers the bank, and its assets at the last December 31, cents. */
  covered: boolean;
  yearEndAssets: number;
  /** This month, cents: service charges by family, what debit cards earned and cost, and what the reciprocal network charged. */
  serviceCharges: Float64Array;
  interchange: number;
  cardCosts: number;
  networkFees: number;
  /** This month: checking accounts by family, active debit cards, and purchases on them. */
  accounts: Float64Array;
  cards: number;
  purchases: number;
}

export function createFeeState(catalog: Catalog): FeeState {
  const families = catalog.config.fees.families.length;
  return { priceReference: 0, covered: false, yearEndAssets: 0, serviceCharges: new Float64Array(families), interchange: 0, cardCosts: 0, networkFees: 0, accounts: new Float64Array(families), cards: 0, purchases: 0 };
}

/**
 * By segment: the checking accounts its balances come to. What the segment's relationship
 * customers keep in checking, over what an account of the kind keeps there: the segment's average
 * balance, thinner or fatter as rates have moved money out of checking or back (`lines`, segment
 * × kind of account, as shifted). Money that came for the rate brings no everyday account.
 */
export function checkingAccounts(catalog: Catalog, book: DepositBook, lines: ArrayLike<number>, out: Float64Array): Float64Array {
  const S = catalog.depositSegments.length;
  const K = catalog.depositKinds.length;
  const checking = catalog.config.fees.checkingKinds.map((kind) => catalog.depositKinds.indexOf(kind));
  out.fill(0);
  for (let s = 0; s < catalog.marketSegments; s++) {
    let before = 0;
    let now = 0;
    for (const k of checking) {
      before += catalog.segmentLines[s * K + k] as number;
      now += lines[s * K + k] as number;
    }
    if (!(before > 0 && now > 0)) continue;
    let held = 0;
    for (let i = 0; i < catalog.deposits.length; i++) {
      if (catalog.depositChecking[i]) held += (book.segmentBalance[i * S + s] as number) - (book.rateBalance[i * S + s] as number);
    }
    out[s] = held / CENTS / ((catalog.depositSegments[s]?.averageBalance ?? 1) * (now / before));
  }
  return out;
}

/** What one account of a family is charged in a year at a fee level, dollars. */
export function feePerAccountPerYear(catalog: Catalog, family: number, level: number): number {
  const entry = catalog.config.fees.families[family]?.levels[level];
  if (!entry) throw new RangeError(`no fee level ${level} for family ${family}`);
  return entry.monthlyFee * MONTHS_PER_YEAR + entry.overdraftFee * entry.overdraftsPerYear;
}

/** What the month's economy does to debit cards: purchases on a card, and how far prices have risen since the bank opened. */
export interface CardEconomy {
  readonly purchasesPerCard: number;
  readonly prices: number;
}

/** Purchases on an active card this month, and prices against the bank's first month; `economy` is the national economy's values, or null where it is frozen. */
export function cardEconomy(catalog: Catalog, fees: FeeState, economy: ArrayLike<number> | null): CardEconomy {
  const card = catalog.config.fees.interchange;
  if (!economy) return { purchasesPerCard: card.purchasesPerCardPerMonth, prices: 1 };
  const { at } = catalog.macro.layout;
  const gap = economy[at.outputGap] as number;
  const index = economy[at.consumerPriceIndex] as number;
  return {
    purchasesPerCard: Math.min(card.purchasesRange.highest, Math.max(card.purchasesRange.lowest, card.purchasesPerCardPerMonth * exp(card.purchasesPerOutputGap * gap))),
    prices: fees.priceReference > 0 && index > 0 ? index / fees.priceReference : 1,
  };
}

/** What an issuer earns on one debit purchase, dollars: the networks' fee, or the cap where it covers the bank. */
export function interchangePerPurchase(catalog: Catalog, covered: boolean, prices: number): number {
  const card = catalog.config.fees.interchange;
  return covered ? card.covered.base + card.covered.shareOfTicket * card.averageTicket * prices + card.covered.fraudAdjustment : card.exemptFee * prices;
}

/** What one debit purchase costs the issuer, dollars: the networks' and the processor's charges, and fraud. */
export function costPerPurchase(catalog: Catalog, prices: number): number {
  const card = catalog.config.fees.interchange;
  return (card.costPerPurchase + card.fraudLossShare * card.averageTicket) * prices;
}

/**
 * The cap on interchange covers a bank from a set month of the year after a December 31 on which
 * its assets were over the threshold, and until the same month after one on which they were not.
 * Call at the start of each month.
 */
export function stepInterchangeCoverage(catalog: Catalog, fees: FeeState, monthOfYear: number): void {
  const rule = catalog.config.fees.interchange.covered;
  if (monthOfYear === rule.fromMonthOfYear) fees.covered = fees.yearEndAssets >= rule.fromAssets * CENTS;
}

/**
 * The month's service charges and interchange, received in cash, and what the cards and the
 * reciprocal network cost, paid in cash. `levels` is the fee level of each family; `lines` where
 * each segment's money is kept as rates have moved it. Call once the month's deposits have moved.
 */
export function collectFees(catalog: Catalog, fees: FeeState, book: DepositBook, ledger: Ledger, period: number, levels: ArrayLike<number>, lines: ArrayLike<number>, economy: CardEconomy): void {
  const { roles, chart } = catalog;
  const config = catalog.config.fees;
  const S = catalog.depositSegments.length;
  const accounts = checkingAccounts(catalog, book, lines, new Float64Array(S));
  fees.accounts.fill(0);
  let cards = 0;
  for (let s = 0; s < S; s++) {
    const family = catalog.feeFamilyOf[s] as number;
    if (family >= 0) fees.accounts[family] = (fees.accounts[family] as number) + (accounts[s] as number);
    cards += (accounts[s] as number) * (catalog.cardsPerAccount[s] as number);
  }
  const income: PostingLine[] = [];
  let received = 0;
  config.families.forEach((family, f) => {
    const charged = Math.max(0, roundHalfAway(((fees.accounts[f] as number) * feePerAccountPerYear(catalog, f, levels[f] as number) * CENTS) / MONTHS_PER_YEAR));
    fees.serviceCharges[f] = charged;
    received += charged;
    if (charged > 0) income.push(credit(roles.serviceCharges, cents(charged), { family: family.id }));
  });
  const purchases = cards * economy.purchasesPerCard;
  fees.cards = cards;
  fees.purchases = purchases;
  fees.interchange = Math.max(0, roundHalfAway(purchases * interchangePerPurchase(catalog, fees.covered, economy.prices) * CENTS));
  received += fees.interchange;
  if (fees.interchange > 0) income.push(credit(roles.interchangeIncome, cents(fees.interchange)));
  if (received > 0) post(chart, ledger, { period, phase: 'feesAndCustomers', source: 'deposits.feesCollected', lines: [debit(roles.cash, cents(received)), ...income] });

  fees.cardCosts = Math.max(0, roundHalfAway(purchases * costPerPurchase(catalog, economy.prices) * CENTS));
  const placed = catalog.reciprocal >= 0 ? (book.balance[catalog.reciprocal] as number) : 0;
  fees.networkFees = Math.max(0, roundHalfAway((placed * catalog.config.wholesale.reciprocal.networkFee) / MONTHS_PER_YEAR));
  const costs: PostingLine[] = [];
  if (fees.cardCosts > 0) costs.push(debit(roles.cardCosts, cents(fees.cardCosts)));
  if (fees.networkFees > 0) costs.push(debit(roles.depositNetworkFees, cents(fees.networkFees)));
  if (costs.length > 0) post(chart, ledger, { period, phase: 'feesAndCustomers', source: 'deposits.feesPaid', lines: [...costs, credit(roles.cash, cents(fees.cardCosts + fees.networkFees))] });
}
