/**
 * Where every source that moves cash stands in the statement of cash flows (06 §4). `cashGroup` names investing and financing, and takes
 * the rest for operating. So that none is operating by neglect, those meant to be are named too, and a source that is named nowhere
 * stops the engine's checks at the month's end and, in the tests, the posting itself (`vitest.setup.ts`). The shipped build asks neither.
 */
import { leafOf } from '../accounting/coa';
import { openPeriod, type Ledger } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';

const loanInvestment = new Set(['community.loan','community.recovered',
  'trust.sale','trust.principal','equipment.invest','loans.matured', 'loans.originated', 'loans.drawn', 'loans.principalRepaid',
  'loans.sold', 'loans.matchedPurchase', 'loans.matchedSale', 'loans.recovered', 'loans.collateralSold', 'loans.poolSold', 'loans.soldInDefault', 'property.sold']);
const investments = new Set(['community.deposit','community.fund',
  'trust.distribution','correspondent.placement', 'securities.purchased', 'securities.sold', 'securities.matured', 'securities.principalRepaid',
  'fedFundsSold.lent', 'fedFundsSold.returned', 'homeLoanBank.joined', 'homeLoanBank.stockBought',
  'homeLoanBank.stockRedeemed', 'reserveBank.stockBought', 'reserveBank.stockRedeemed']);
const facilities = new Set(['premises.bought', 'software.bought', 'premises.sold', 'premises.closed']);
const deposits = new Set(['treasury.sweep', 'deposits.flows', 'deposits.certificatesSold', 'deposits.certificatesPaidOut', 'deposits.certificatesBroken']);
const funding = new Set(['homeLoanBank.advanceTaken', 'homeLoanBank.advancesRepaid', 'parent.borrow']);
const equity = new Set(['common.excise','common.issue','common.retire','common.cost','preferred.issue','preferred.cost','preferred.retire','preferred.premium','preferred.payment','bank.contribution', 'bank.dividendPaid', 'parent.distribution', 'parent.issue', 'parent.issueCosts']);

/** Where an entry's cash stands in the statement of cash flows, by its source. Null where it is operating: whatever is not named here is, and is named as such below. */
export function cashGroup(source: string) {
  if (source === 'loans.matchedService' || source === 'dealer.principal' || loanInvestment.has(source)) return 'loans';
  if (investments.has(source)) return 'securitiesAndPlacements';
  if (facilities.has(source)) return 'premisesAndSoftware';
  if (source === 'parent.invest' || source === 'entity.invest' || source === 'entity.advance') return 'subsidiary';
  if (deposits.has(source)) return 'deposits';
  if (funding.has(source) || source.endsWith('.borrowed') || source.endsWith('.repaid')) return 'borrowings';
  if (equity.has(source) || source === 'entity.equity') return 'capitalAndDistributions';
  return null;
}

/** Operating, and meant to be. A number in a source stands for a business. */
export const OPERATING: ReadonlySet<string> = new Set([
  // Interest and dividends, received and paid.
  'bond.interestPaid', 'cash.interestEarned', 'dealer.interest', 'deposits.interestPaid', 'discountWindow.interestPaid', 'fedFundsSold.interestEarned', 'funding.interestPaid', 'homeLoanBank.dividend', 'homeLoanBank.interestPaid',
  'insurer.coupon', 'loans.interest', 'loans.matchedOpening', 'loans.interestCollected', 'loans.interestOnCatchingUp', 'loans.heldForSaleInterest', 'note.interestPaid', 'parent.dividendCollected', 'repurchase.interestPaid', 'reserveBank.dividend', 'securities.interestCollected', 'treasury.interest',
  'trust.coupon', 'trust.interest', 'underwriting.coupon', 'community.interest',
  // Fees and costs, those put off over a loan's life with them.
  'bhc.application', 'bhc.formation', 'business.commit', 'business.officer', 'business.powers', 'compliance.penalty', 'deposits.feesCollected', 'deposits.feesPaid', 'depositInsurance.paid', 'enforcement.penalty', 'entity.commit', 'entity.fee',
  'loans.diligence', 'loans.feesCollected', 'loans.guaranteeFees', 'loans.partnerFeesPaid', 'loans.prepaymentPenalties', 'loans.reviewed', 'loans.servicingFees', 'marketing.paid', 'operations.losses', 'operations.paid', 'operations.storms', 'operations.suppliers', 'opex.paid',
  'parent.paid', 'property.costs', 'property.rent', 'public.services', 'rating.fee', 'staff.paid',
  // The lines of business: their fees, their people and what they owe and are owed by the month.
  'business.abl', 'business.cards', 'business.correspondent', 'business.insurance', 'business.merchant', 'business.ndfi', 'business.programs', 'business.treasury', 'business.warehouse', 'business.wealth', 'community.office', 'equipment.N',
  'insurer.collected', 'insurer.cover', 'insurer.estate', 'insurer.office', 'insurer.premium', 'insurer.settlement', 'merchant.bounty', 'merchant.recovery', 'merchant.residual', 'mortgage.insuranceReceived', 'mortgage.insuranceRemitted', 'mortgage.operations', 'mortgage.share', 'processing.collection', 'processing.deposit', 'processing.paid', 'processing.settled', 'processing.termination', 'sba.N', 'servicing.N', 'swaps.office',
  'syndications.advanced', 'syndications.agentFee', 'syndications.collected', 'syndications.funded', 'syndications.office', 'syndications.passed', 'syndications.remitted', 'title.closings', 'title.mistakes', 'title.office', 'title.remitted', 'treasury.boxes', 'trust.advance', 'trust.collection', 'trust.custody', 'trust.execution', 'trust.failed', 'trust.office', 'trust.service', 'underwriting.office',
  // Loans made to be sold, bonds and swaps dealt in, and hedges with the cash posted on them.
  'hedges.closed', 'hedges.collateralInterest', 'hedges.collateralPosted', 'hedges.collateralReturned', 'hedges.premiumPaid', 'hedges.settled', 'loans.heldForSaleSold', 'loans.madeForSale', 'mortgage.tba', 'swaps.trading', 'underwriting.agency',
  'underwriting.distribution', 'underwriting.execution', 'underwriting.purchase', 'underwriting.sale',
  // Taxes, the holding company paying as the bank's agent.
  'agent.from.authority', 'agent.from.bank', 'agent.to.authority', 'agent.to.bank', 'tax.paid', 'tax.refund',
  // Before the first month, in no statement.
  'opening.capitalRaised', 'opening.preOpeningCosts', 'opening.premises',
]);
/**
 * Shown as operating, where it stands today, and more like lending. Told with the review of Phase 9, 29 and 30 December 2026, and left as
 * it is until it is decided: the guaranteed parts of loans to small businesses, sold; and government-insured home loans bought back out of
 * their pools, what of that is lost, and what the insurer pays for them a month on. The servicing desk's own buybacks are of the same
 * kind, and stand in `servicing.N` among its fees and costs. And what the bank lends its holding company, and collects of it.
 */
export const MISPLACED: ReadonlySet<string> = new Set(['sba.delivery', 'mortgage.buyout', 'mortgage.shortfall', 'mortgage.collection', 'affiliate.advance', 'affiliate.collect']);

/** An entry that a test posts by hand is no source of the engine's: "test.loss", "fixture". */
const byHand = (source: string) => /^(test|fixture)(\.|$)/.test(source);
/** Whether anyone has said where a source stands. */
export const cashPlaced = (source: string) => {
  const name = source.replace(/\d+/g, 'N');
  return cashGroup(source) !== null || OPERATING.has(name) || MISPLACED.has(name);
};
export const unplaced = (source: string) => `"${source}" moves cash and is placed nowhere in the statement of cash flows (corporate/cash-sources.ts)`;
/** For the engine's checks: the sources of the month just closed that moved cash and are placed nowhere, in the books of the bank, its holding company and their companies. */
export function cashSourceFailures(catalog: Catalog, state: GameState): string[] {
  const cash = leafOf(catalog.chart, catalog.roles.cash), found = new Set<string>();
  const ledgers: (Ledger | undefined)[] = [state.bank.ledger, state.organization.parent?.ledger, ...(state.entityBooks?.children ?? []).map((x) => x.ledger)];
  for (const ledger of ledgers) if (ledger) {
    const { journal } = ledger, month = openPeriod(ledger) - 1;
    for (let i = journal.length - 1; i >= 0; i--) {
      const entry = journal[i];
      if (!entry || entry.period < month) break;
      if (entry.lines.some((x) => x.account === cash) && !cashPlaced(entry.source) && !byHand(entry.source)) found.add(entry.source);
    }
  }
  return [...found].map(unplaced);
}
