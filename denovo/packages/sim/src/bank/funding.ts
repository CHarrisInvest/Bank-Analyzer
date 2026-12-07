/**
 * The month's funding step (08_deposits_funding_liquidity.md §7.3): after every other cash flow,
 * bring cash back to the operating minimum through the contingency waterfall, or put spare cash
 * to work. Phase 1 has two sources: overnight federal funds purchased, then sales of
 * available-for-sale securities. If both run out and cash is negative, the bank has failed.
 * Securities pledged for deposits (`pledging.ts`) are not sold.
 */
import { credit, debit, post } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { cashBalance, type PlayerBank } from './bank';
import type { Catalog, SecurityDesignation } from './catalog';
import type { MarketRates } from './market-rates';
import { totalAssets } from './measures';
import { collateralPosition } from './pledging';
import { buySecurities, markSecurities, securitiesCost, sellSecurities } from './securities-book';

export interface AutoInvest {
  /** Cash to keep, cents; anything above it is invested. */
  readonly targetCash: number;
  readonly classIndex: number;
  readonly designation: SecurityDesignation;
  readonly maturityMonths: number;
}

export interface FundingResult {
  /** Change in overnight borrowing, cents: positive when more was borrowed. */
  readonly borrowedChange: number;
  /** Cash raised by selling securities, and the gain or loss realized on them, cents. */
  readonly soldProceeds: number;
  readonly soldGain: number;
  /** Spare cash invested, cents. */
  readonly invested: number;
  /** How far cash still is below the operating minimum, cents. */
  readonly shortfall: number;
  readonly cash: number;
}

/**
 * What the bank can lend now and still pay its way, cents: its cash above the operating minimum,
 * what its overnight lines still allow, and what its available-for-sale securities would fetch,
 * but for those pledged. A bank does not make a loan it has no money to fund: applications beyond
 * this are turned away (07_lending_and_credit.md §4, where demand beyond what a bank can do is
 * not booked).
 */
export function lendingCapacity(catalog: Catalog, bank: PlayerBank, rates: MarketRates, minimumCash: number): number {
  const lines = catalog.config.liquidity.fedFundsPurchased;
  const limit = Math.max(0, roundHalfAway(totalAssets(catalog, bank.ledger.balances) * lines.maxShareOfAssets));
  const sellable = collateralPosition(catalog, bank, rates).freeToSell;
  return Math.max(0, Math.floor(cashBalance(catalog, bank) - minimumCash + Math.max(0, limit - bank.borrowed) + sellable));
}

export function fundBank(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates, minimumCash: number, autoInvest: AutoInvest | null): FundingResult {
  const { roles, chart } = catalog;
  const lines = catalog.config.liquidity.fedFundsPurchased;
  const { ledger } = bank;

  // 1. Overnight borrowing: repay what is not needed, borrow what is, up to the lines available.
  // Interest is paid on the average of the month's opening and closing borrowing, so the amount
  // borrowed has to cover its own interest as well as the cash that is short.
  const before = bank.borrowed;
  const withoutBorrowing = cashBalance(catalog, bank) - before;
  const limit = Math.max(0, roundHalfAway(totalAssets(catalog, ledger.balances) * lines.maxShareOfAssets));
  const borrowingRate = Math.max(0, rates.fedFunds + lines.spreadOverFedFunds);
  const interestShare = borrowingRate / (2 * MONTHS_PER_YEAR);
  const needed = Math.ceil((minimumCash - withoutBorrowing + before * interestShare) / (1 - interestShare));
  const borrowed = Math.min(limit, Math.max(0, needed));
  const borrowedChange = borrowed - before;
  const amount = cents(Math.abs(borrowedChange));
  post(chart, ledger, {
    period,
    phase: 'funding',
    source: borrowedChange >= 0 ? 'funding.borrowed' : 'funding.repaid',
    lines: borrowedChange >= 0 ? [debit(roles.cash, amount), credit(roles.fedFundsPurchased, amount)] : [debit(roles.fedFundsPurchased, amount), credit(roles.cash, amount)],
  });
  bank.borrowed = borrowed;
  const interest = cents(roundHalfAway((before + borrowed) * interestShare));
  post(chart, ledger, { period, phase: 'funding', source: 'funding.interestPaid', lines: [debit(roles.fedFundsInterestExpense, interest), credit(roles.cash, interest)] });

  // 2. Sell available-for-sale securities, the same share of each class, for what is still missing: those no pledge holds.
  let soldProceeds = 0;
  let soldGain = 0;
  const missing = minimumCash - cashBalance(catalog, bank);
  if (missing > 0) {
    const cost = securitiesCost(catalog, bank.securities).afs;
    const collateral = collateralPosition(catalog, bank, rates);
    const fairValue = collateral.availableForSale;
    if (fairValue > 0 && collateral.freeToSell > 0) {
      const share = Math.min(1, Math.min(missing, collateral.freeToSell) / fairValue);
      catalog.securities.forEach((_, classIndex) => {
        soldProceeds += sellSecurities(catalog, bank.securities, ledger, period, rates, classIndex, share);
      });
      soldGain = soldProceeds - (cost - securitiesCost(catalog, bank.securities).afs);
    }
  }

  // 3. Or invest what is spare, once nothing is borrowed.
  let invested = 0;
  if (autoInvest && bank.borrowed === 0) {
    const spare = cashBalance(catalog, bank) - Math.max(autoInvest.targetCash, minimumCash);
    if (spare > 0) {
      invested = Math.floor(spare);
      buySecurities(catalog, bank.securities, ledger, period, rates, { classIndex: autoInvest.classIndex, designation: autoInvest.designation, maturityMonths: autoInvest.maturityMonths, amount: invested });
    }
  }
  // Holdings changed after this month's mark, so mark again.
  if (soldProceeds > 0 || invested > 0) markSecurities(catalog, bank.securities, ledger, period, rates);
  const cash = cashBalance(catalog, bank);
  return { borrowedChange, soldProceeds, soldGain, invested, shortfall: Math.max(0, minimumCash - cash), cash };
}
