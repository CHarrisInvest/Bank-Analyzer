/**
 * Wholesale borrowing (08_deposits_funding_liquidity.md §6): federal funds bought on other banks'
 * lines, which shrink with the bank's capital and in stressed markets; membership of the Federal
 * Home Loan Bank, with the stock it requires, its dividends and its advances, overnight and for a
 * term; the Federal Reserve's discount window; securities lent under agreements to repurchase;
 * and federal funds sold. Amounts in integer cents.
 *
 * What is borrowed overnight is rolled from month to month and set again by the month's funding
 * step (`funding.ts`). An advance for a term is a bullet at a fixed rate, laid out on a ladder by
 * the month it comes due, and repaid then. Interest is paid in the month, on the average of what
 * was owed at its start and its end, so an advance pays half a month in the month it is taken and
 * half in the month it is repaid.
 *
 * Month order: beginBorrowingMonth, joinHomeLoanBank and takeAdvance as decided, settleStock;
 * then the funding step, which ends with payAdvanceInterest, settleStock and payDividend.
 */
import { LIQUIDITY_LIMITS, PCA_CATEGORIES, type PcaCategory } from '@denovo/config';
import { credit, debit, post } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { createLadderGrid, ladderTotals, matureLadders, placeOnLadder, type LadderGrid } from '../kernels/ladder-grid';
import type { PlayerBank } from './bank';
import type { Catalog } from './catalog';
import { benchmarkRate, treasuryYield, type MarketRates } from './market-rates';
import { totalAssets } from './measures';

const CENTS = 100;

/** What the month did to the bank's borrowings, cents. */
export interface BorrowingMonth {
  /** Advances for a term taken, and those that came due and were repaid. */
  advancesTaken: number;
  advancesRepaid: number;
  /** Interest paid on federal funds bought, on advances, on repurchase agreements and at the discount window. */
  fedFundsInterest: number;
  advancesInterest: number;
  repurchaseInterest: number;
  discountWindowInterest: number;
  /** Interest earned on federal funds sold, and the dividend on the Home Loan Bank's stock. */
  fedFundsSoldInterest: number;
  dividends: number;
  /** Brokered certificates the funding step sold. */
  certificatesSold: number;
}

export interface BorrowingBook {
  /** True once the bank is a member of its Federal Home Loan Bank. */
  member: boolean;
  /** The Home Loan Bank's stock, at par: what membership requires, and what the bank's advances require. */
  membershipStock: number;
  activityStock: number;
  /** Advances for a term, by the month they come due: one ladder. */
  advances: LadderGrid;
  /** Owed overnight, rolled from month to month: advances, repurchase agreements, the discount window. Federal funds bought are `PlayerBank.borrowed`. */
  overnightAdvances: number;
  repurchase: number;
  discountWindow: number;
  /** Lent to other banks overnight. */
  fedFundsSold: number;
  /** Advances for a term × their rates at the start of the month. */
  weightedBegin: number;
  /** By limit of `LIQUIDITY_LIMITS`: 1 where the bank stood outside it at the last month end. */
  breached: Uint8Array;
  month: BorrowingMonth;
  /** Working arrays. */
  due: Float64Array;
  weighted: Float64Array;
}

const noMonth = (): BorrowingMonth => ({ advancesTaken: 0, advancesRepaid: 0, fedFundsInterest: 0, advancesInterest: 0, repurchaseInterest: 0, discountWindowInterest: 0, fedFundsSoldInterest: 0, dividends: 0, certificatesSold: 0 });

export function createBorrowingBook(catalog: Catalog): BorrowingBook {
  return {
    member: false,
    membershipStock: 0,
    activityStock: 0,
    advances: createLadderGrid(1, [catalog.config.borrowing.homeLoanBank.longestMonths], true),
    overnightAdvances: 0,
    repurchase: 0,
    discountWindow: 0,
    fedFundsSold: 0,
    weightedBegin: 0,
    breached: new Uint8Array(LIQUIDITY_LIMITS.length),
    month: noMonth(),
    due: new Float64Array(1),
    weighted: new Float64Array(1),
  };
}

/** Advances for a term outstanding, and those advances × their rates. */
export function termAdvances(book: BorrowingBook): { owed: number; weighted: number } {
  ladderTotals(book.advances, book.due, book.weighted);
  return { owed: book.due[0] as number, weighted: book.weighted[0] as number };
}

/** Everything the bank owes the Home Loan Bank. */
export function advancesOwed(book: BorrowingBook): number {
  return termAdvances(book).owed + book.overnightAdvances;
}

/** Everything the bank has borrowed that is not a deposit. */
export function borrowedMoney(bank: PlayerBank): number {
  return bank.borrowed + advancesOwed(bank.borrowings) + bank.borrowings.repurchase + bank.borrowings.discountWindow;
}

/** Where the bank stands with those who lend to it. */
export interface FundingStanding {
  /** Its capital category as last measured; a bank not yet measured has just been capitalized. */
  readonly category: PcaCategory;
  /** How stressed credit markets are: 0 in ordinary markets to 1 at their worst. */
  readonly marketStress: number;
  /** True while the bank's own depositors are running (08 §8): those who lend without collateral, and brokers, then stand back, as in the stress scenario its survival is reckoned on. */
  readonly run?: boolean;
  /** True while the emergency facility is open: the Federal Reserve lends against securities at what they cost, without a haircut. */
  readonly facility?: boolean;
  /** The share of what its collateral would secure at the discount window that the bank can raise this month: all of it, but in the month a run on it begins, when collateral cannot be pledged as fast as money leaves. */
  readonly windowInTime?: number;
}

export const ORDINARY_STANDING: FundingStanding = { category: 'wellCapitalized', marketStress: 0 };

/** `marketStress` is the stress of the market loans are sold into (`SaleMarket.stress`), which runs from 1. `panic` says whether the bank is being run on and whether the emergency facility is open. */
export function fundingStanding(catalog: Catalog, bank: PlayerBank, saleStress: number, panic: { readonly run: boolean; readonly facility: boolean; readonly windowInTime?: number } = { run: false, facility: false }): FundingStanding {
  const capital = bank.capital;
  // The community bank leverage ratio framework has no category of its own: a bank that does not meet it is judged by the risk-based one, and at best adequately capitalized.
  const category: PcaCategory = !capital || capital.wellCapitalized ? 'wellCapitalized' : capital.category === 'wellCapitalized' ? 'adequatelyCapitalized' : capital.category;
  const highest = catalog.config.sales.market.highestStress;
  return { category, marketStress: highest > 1 ? Math.min(1, Math.max(0, (saleStress - 1) / (highest - 1))) : 0, run: panic.run, facility: panic.facility, windowInTime: panic.windowInTime ?? 1 };
}

/** True where a category is at least as good as `least`. */
export function categoryAtLeast(category: PcaCategory, least: PcaCategory): boolean {
  return PCA_CATEGORIES.indexOf(category) <= PCA_CATEGORIES.indexOf(least);
}

/** What other banks will lend the bank overnight, unsecured: a share of its assets, less for a bank short of capital and in stressed markets. */
export function fedFundsLine(catalog: Catalog, bank: PlayerBank, standing: FundingStanding): number {
  const lines = catalog.config.borrowing.fedFunds;
  const kept = lines.byCategory[standing.category] * (1 - lines.stressCut * standing.marketStress);
  return Math.max(0, roundHalfAway(totalAssets(catalog, bank.ledger.balances) * lines.maxShareOfAssets * kept));
}

export const fedFundsRate = (catalog: Catalog, rates: MarketRates): number => Math.max(0, rates.fedFunds + catalog.config.borrowing.fedFunds.spreadOverFedFunds);
export const fedFundsSoldRate = (catalog: Catalog, rates: MarketRates): number => Math.max(0, rates.fedFunds - catalog.config.borrowing.fedFundsSold.spreadUnderFedFunds);
const quoted = (rates: MarketRates, quote: { readonly benchmark: Parameters<typeof benchmarkRate>[1]; readonly spread: number }): number => Math.max(0, benchmarkRate(rates, quote.benchmark) + quote.spread);
export const overnightAdvanceRate = (catalog: Catalog, rates: MarketRates): number => quoted(rates, catalog.config.borrowing.homeLoanBank.overnight);
export const repurchaseRate = (catalog: Catalog, rates: MarketRates): number => quoted(rates, catalog.config.borrowing.repurchase.rate);
export const discountWindowRate = (catalog: Catalog, rates: MarketRates): number => quoted(rates, catalog.config.borrowing.discountWindow.rate);
export const dividendRate = (catalog: Catalog, rates: MarketRates): number => quoted(rates, catalog.config.borrowing.homeLoanBank.dividend);

/** What an advance for a term costs today: the Treasury yield for the term and the Home Loan Bank's spread. */
export function advanceRate(catalog: Catalog, rates: MarketRates, termMonths: number): number {
  return Math.max(0, treasuryYield(rates, termMonths) + catalog.config.borrowing.homeLoanBank.termSpread);
}

/** True where the bank, on its capital, may join the Home Loan Bank, and take or renew an advance. */
export function homeLoanBankOpen(catalog: Catalog, standing: FundingStanding): boolean {
  return categoryAtLeast(standing.category, catalog.config.borrowing.homeLoanBank.leastCategory);
}

/** What the discount window lends this month of what the bank's collateral would secure there: less in the month a run begins. */
export function windowInTime(standing: FundingStanding, room: number): number {
  const share = standing.windowInTime ?? 1;
  return share >= 1 ? room : Math.max(0, Math.floor(room * share));
}

/** True where the bank, on its capital, may borrow at the discount window. */
export function discountWindowOpen(catalog: Catalog, standing: FundingStanding): boolean {
  return categoryAtLeast(standing.category, catalog.config.borrowing.discountWindow.leastCategory);
}

/** The stock membership requires of a bank with these assets. */
export function membershipStockRequired(catalog: Catalog, assets: number): number {
  const rule = catalog.config.borrowing.homeLoanBank.membershipStock;
  return Math.min(Math.round(rule.atMost * CENTS), Math.max(Math.round(rule.atLeast * CENTS), Math.ceil(Math.max(0, assets) * rule.shareOfAssets)));
}

/** The stock these advances require. */
export function activityStockRequired(catalog: Catalog, advances: number): number {
  return Math.ceil(Math.max(0, advances) * catalog.config.borrowing.homeLoanBank.activityStockShareOfAdvances);
}

/** The most the Home Loan Bank lends a member with these assets, whatever its collateral. */
export function advanceLimit(catalog: Catalog, bank: PlayerBank): number {
  return Math.max(0, Math.floor(totalAssets(catalog, bank.ledger.balances) * catalog.config.borrowing.homeLoanBank.maxShareOfAssets));
}

function moveStock(catalog: Catalog, bank: PlayerBank, period: number, change: number, source: string): void {
  if (change === 0) return;
  const { roles, chart } = catalog;
  const amount = cents(Math.abs(change));
  post(chart, bank.ledger, { period, phase: 'funding', source, lines: change > 0 ? [debit(roles.homeLoanBankStock, amount), credit(roles.cash, amount)] : [debit(roles.cash, amount), credit(roles.homeLoanBankStock, amount)] });
}

/** The bank becomes a member: it buys the stock membership requires. Returns what it paid. */
export function joinHomeLoanBank(catalog: Catalog, bank: PlayerBank, period: number): number {
  const book = bank.borrowings;
  if (book.member) return 0;
  book.member = true;
  book.membershipStock = membershipStockRequired(catalog, totalAssets(catalog, bank.ledger.balances));
  moveStock(catalog, bank, period, book.membershipStock, 'homeLoanBank.joined');
  return book.membershipStock;
}

/** Start of the month: advances that come due are repaid. Returns what was repaid. */
export function beginBorrowingMonth(catalog: Catalog, bank: PlayerBank, period: number): number {
  const book = bank.borrowings;
  book.month = noMonth();
  // What was owed as the month opened, advances about to be repaid included.
  book.weightedBegin = termAdvances(book).weighted;
  matureLadders(book.advances, book.due, book.weighted);
  const repaid = book.due[0] as number;
  if (repaid > 0) {
    post(catalog.chart, bank.ledger, { period, phase: 'funding', source: 'homeLoanBank.advancesRepaid', lines: [debit(catalog.roles.homeLoanBankAdvances, cents(repaid)), credit(catalog.roles.cash, cents(repaid))] });
    book.month.advancesRepaid = repaid;
  }
  return repaid;
}

/** Takes an advance for a term, at today's rate for it. The stock it requires is bought by `settleStock`. */
export function takeAdvance(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates, amount: number, termMonths: number): void {
  const { shortestMonths, longestMonths } = catalog.config.borrowing.homeLoanBank;
  if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError(`an advance must be a non-negative whole number of cents, got ${amount}`);
  if (!Number.isInteger(termMonths) || termMonths < shortestMonths || termMonths > longestMonths) throw new RangeError(`an advance runs ${shortestMonths} to ${longestMonths} months, got ${termMonths}`);
  if (amount === 0) return;
  const book = bank.borrowings;
  placeOnLadder(book.advances, 0, 0, termMonths, amount, advanceRate(catalog, rates, termMonths));
  post(catalog.chart, bank.ledger, { period, phase: 'funding', source: 'homeLoanBank.advanceTaken', lines: [debit(catalog.roles.cash, cents(amount)), credit(catalog.roles.homeLoanBankAdvances, cents(amount), { maturityMonths: termMonths })] });
  book.month.advancesTaken += amount;
}

/**
 * Brings the stock the bank holds for its advances to what they require, bought and redeemed at
 * par; with `membership`, the stock held for membership to what its assets now require (each year
 * end). Returns the cash paid; below zero where stock was redeemed.
 */
export function settleStock(catalog: Catalog, bank: PlayerBank, period: number, membership = false): number {
  const book = bank.borrowings;
  if (!book.member) return 0;
  const activity = activityStockRequired(catalog, advancesOwed(book));
  const held = membership ? membershipStockRequired(catalog, totalAssets(catalog, bank.ledger.balances)) : book.membershipStock;
  const change = activity - book.activityStock + held - book.membershipStock;
  book.activityStock = activity;
  book.membershipStock = held;
  moveStock(catalog, bank, period, change, change > 0 ? 'homeLoanBank.stockBought' : 'homeLoanBank.stockRedeemed');
  return change;
}

/** The month's interest on advances for a term as they now stand: on the average of what was owed at its start and now. */
export function advanceInterestDue(book: BorrowingBook, weightedNow: number): number {
  return roundHalfAway((book.weightedBegin + weightedNow) / (2 * MONTHS_PER_YEAR));
}

/** Pays the month's interest on advances for a term. Call once the month's last advance is taken. */
export function payAdvanceInterest(catalog: Catalog, bank: PlayerBank, period: number): number {
  const book = bank.borrowings;
  const interest = advanceInterestDue(book, termAdvances(book).weighted);
  if (interest > 0) post(catalog.chart, bank.ledger, { period, phase: 'funding', source: 'homeLoanBank.interestPaid', lines: [debit(catalog.roles.homeLoanBankInterestExpense, cents(interest)), credit(catalog.roles.cash, cents(interest))] });
  book.month.advancesInterest += interest;
  return interest;
}

/** The dividend on the Home Loan Bank's stock for the months since the last one, on the stock held now. */
export function payDividend(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates): number {
  const book = bank.borrowings;
  const stock = book.membershipStock + book.activityStock;
  const dividend = roundHalfAway((stock * dividendRate(catalog, rates) * catalog.config.borrowing.homeLoanBank.dividend.everyMonths) / MONTHS_PER_YEAR);
  if (dividend > 0) post(catalog.chart, bank.ledger, { period, phase: 'funding', source: 'homeLoanBank.dividend', lines: [debit(catalog.roles.cash, cents(dividend)), credit(catalog.roles.homeLoanBankDividends, cents(dividend))] });
  book.month.dividends = dividend;
  return dividend;
}

/** Why nothing ties: a message for each way the book disagrees with itself; the ledger ties are `checkBank`'s. */
export function borrowingProblems(catalog: Catalog, book: BorrowingBook): string[] {
  const problems: string[] = [];
  const whole = (what: string, value: number) => {
    if (value < 0 || !Number.isSafeInteger(value)) problems.push(`${what} is ${value} cents`);
  };
  whole('stock held for membership of the Home Loan Bank', book.membershipStock);
  whole('stock held for advances', book.activityStock);
  whole('what is owed the Home Loan Bank overnight', book.overnightAdvances);
  whole('what is owed under repurchase agreements', book.repurchase);
  whole('what is owed at the discount window', book.discountWindow);
  whole('federal funds sold', book.fedFundsSold);
  for (let k = 0; k < book.advances.balance.length; k++) whole('an advance', book.advances.balance[k] as number);
  const owed = advancesOwed(book);
  if (!book.member && (owed > 0 || book.membershipStock + book.activityStock > 0)) problems.push('the bank owes the Home Loan Bank, or holds its stock, and is not a member');
  if (book.member && book.activityStock !== activityStockRequired(catalog, owed)) problems.push(`stock of ${book.activityStock} cents is held for advances of ${owed}, which require ${activityStockRequired(catalog, owed)}`);
  return problems;
}
