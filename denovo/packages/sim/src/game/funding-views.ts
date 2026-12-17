import { band } from '../corporate/scorecard';
/**
 * Read model for Treasury > Funding (what the bank borrows), Treasury > Contingency plan (the
 * waterfall, step by step) and Bank > Liquidity (the measures and the board's limits)
 * (08_deposits_funding_liquidity.md §6, §7; 19_ui_ux_spec.md §3). Dollars.
 */
import { LIQUIDITY_FLOORS, LIQUIDITY_LIMITS, type FundingStep, type LiquidityLimit, type PcaCategory, type SpareCashUse } from '@denovo/config';
import { fundingTermsOf, waterfallOf } from '../agents/assemble';
import { cashBalance } from '../bank/bank';
import { advanceLimit, advanceRate, discountWindowOpen, discountWindowRate, windowCredit, type WindowCredit, dividendRate, fedFundsLine, fedFundsRate, fedFundsSoldRate, homeLoanBankOpen, membershipStockRequired, ORDINARY_STANDING, overnightAdvanceRate, repurchaseRate, termAdvances } from '../bank/borrowing';
import type { Catalog } from '../bank/catalog';
import { lendingCapacity } from '../bank/funding';
import { limitMeasure, limitsBreached, liquidityMeasures } from '../bank/liquidity';
import { totalAssets, totalDeposits } from '../bank/measures';
import { collateralPosition } from '../bank/pledging';
import { brokeredAllowed, certificateRate } from '../bank/wholesale';
import { roundHalfAway } from '../core/money';
import { fundingStandingOf } from './sales';
import type { GameState } from './state';

const CENTS = 100;
/** The terms an advance is quoted at. */
const QUOTED_TERMS = [1, 3, 6, 12, 24, 36, 60, 84, 120];

export interface WaterfallStepView {
  readonly id: FundingStep;
  /** Its place in the bank's order, from 1, and whether the bank turns to it. */
  readonly place: number;
  readonly use: boolean;
  /** What is owed there now; nothing for the sale of securities. */
  readonly owed: number;
  /** What it costs today, a year; null for the sale of securities. */
  readonly rate: number | null;
  /** What more it could raise today, the steps before it having raised what they can. */
  readonly room: number;
  /** Why it is closed to the bank: it is not a member, its capital does not allow it, or the catalog has no such product; null where it is open. */
  readonly closed: 'notMember' | 'capital' | 'rating' | 'unavailable' | null;
  /** True where what it can raise counts toward what the bank may lend in a month. */
  readonly fundsLending: boolean;
}

export interface LiquidityLimitView {
  readonly id: LiquidityLimit;
  /** True for a limit the bank means to stay at or above; false for one it means to stay at or under. */
  readonly floor: boolean;
  /** Where the bank stands (days, for the survival horizon); null where the measure is not taken yet. */
  readonly value: number | null;
  readonly limit: number;
  readonly lowest: number;
  readonly highest: number;
  readonly breached: boolean;
}

export interface FundingView {
  /** On the bank's capital as last measured, and the credit markets as they stand (0 ordinary, 1 at their most stressed). */
  readonly standing: { readonly category: PcaCategory; readonly marketStress: number };
  readonly cash: number;
  readonly minimumCash: number;
  /** What the bank could lend this month and still pay its way. */
  readonly lendingCapacity: number;
  /** Everything borrowed that is not a deposit. */
  readonly borrowed: number;
  readonly waterfall: readonly WaterfallStepView[];
  /** The terms of what the waterfall takes for a term, months. */
  readonly terms: { readonly advanceMonths: number; readonly brokeredMonths: number };
  readonly fedFunds: { readonly owed: number; readonly rate: number; readonly line: number; readonly ordinaryLine: number; readonly interestLastMonth: number };
  readonly homeLoanBank: {
    readonly member: boolean;
    /** True where the bank has decided to join and has not yet. */
    readonly joining: boolean;
    /** False where the bank's capital does not let it join, or take an advance. */
    readonly open: boolean;
    readonly membershipStock: number;
    readonly activityStock: number;
    /** What joining would cost today, in stock; and the stock an advance requires, as a share of it. */
    readonly stockToJoin: number;
    readonly activityStockShare: number;
    readonly dividendRate: number;
    readonly dividendLastMonth: number;
    readonly overnight: number;
    readonly term: number;
    /** What the advances for a term pay on average; and what comes due in each of the coming months, the first being the coming month. */
    readonly termRate: number;
    readonly due: readonly number[];
    /** The most the lender would be owed, and what more it would lend today. */
    readonly limit: number;
    readonly room: number;
    readonly overnightRate: number;
    readonly quotes: readonly { readonly termMonths: number; readonly rate: number }[];
    readonly queued: readonly { readonly amount: number; readonly termMonths: number }[];
    readonly takenLastMonth: number;
    readonly repaidLastMonth: number;
    readonly interestLastMonth: number;
  };
  readonly repurchase: { readonly owed: number; readonly rate: number; readonly room: number; readonly interestLastMonth: number };
  /** `credit`: what the window lends the bank on, primary credit or secondary at a higher rate (none where it is closed to it). */
  readonly discountWindow: { readonly open: boolean; readonly credit: WindowCredit; readonly owed: number; readonly rate: number; readonly room: number; readonly interestLastMonth: number };
  readonly spareCash: { readonly use: SpareCashUse; readonly targetShareOfAssets: number; readonly billsOffered: boolean; readonly lent: number; readonly lentRate: number; readonly earnedLastMonth: number };
  /** Securities at market value: what each pledge holds and what is free; what can be borrowed against the bank's loans at each lender; and what the bank owes beyond its collateral. */
  readonly collateral: {
    readonly securities: number;
    readonly forDeposits: number;
    readonly forRepurchase: number;
    readonly forAdvances: number;
    readonly forDiscountWindow: number;
    readonly free: number;
    readonly freeToSell: number;
    readonly loansAtHomeLoanBank: number;
    readonly loansAtDiscountWindow: number;
    readonly short: number;
  };
  /** The measures of 08 §7.1; a share is null where there is nothing to divide by. */
  readonly measures: {
    readonly totalAssets: number;
    readonly liquidAssets: number;
    readonly liquidityRatio: number | null;
    readonly cashShareOfAssets: number | null;
    readonly loansToDeposits: number | null;
    readonly wholesaleFunding: number;
    readonly wholesaleShare: number | null;
    readonly brokered: number;
    readonly brokeredShare: number | null;
    readonly uninsured: number;
    readonly uninsuredShare: number | null;
    readonly concentration: number | null;
    readonly securedRoom: number;
    /** Estimates, for information. */
    readonly liquidityCoverage: number | null;
    readonly stableFunding: number | null;
  };
  readonly limits: readonly LiquidityLimitView[];
  /** The stress scenario: days the bank would last, whether it outlasts the scenario, what it could draw on and what leaves in the first month. */
  readonly survival: { readonly days: number; readonly outlasts: boolean; readonly sources: number; readonly firstMonthOutflow: number };
}

export function fundingView(catalog: Catalog, state: Pick<GameState, 'bank' | 'settings' | 'rates' | 'macro' | 'runs'>): FundingView {
  const { bank, settings, rates } = state;
  const book = bank.borrowings;
  const { borrowing, liquidity } = catalog.config;
  const standing = fundingStandingOf(catalog, state);
  // The plan in force for the coming month: the player's own by hand and under a policy, the house's under a department head.
  const mode = settings.modes.funding;
  const steps = waterfallOf(catalog, mode, settings);
  const measures = liquidityMeasures(catalog, bank, rates, standing, steps);
  const position = collateralPosition(catalog, bank, rates);
  const assets = totalAssets(catalog, bank.ledger.balances);
  const minimumCash = roundHalfAway(totalDeposits(catalog, bank.ledger.balances) * (mode === 'delegated' ? catalog.config.player.minimumCashShareOfDeposits : settings.minimumCashShareOfDeposits));
  const term = termAdvances(book);
  const bankOpen = homeLoanBankOpen(catalog, standing);
  const windowOpen = discountWindowOpen(catalog, standing);
  const c = catalog.brokeredCertificate;
  const certificate = catalog.certificates[c];
  const funds = new Map(liquidity.waterfall.steps.map((entry) => [entry.id, entry.fundsLending]));
  const waterfall = steps.map(({ step, use }, at): WaterfallStepView => {
    const base = { id: step, place: at + 1, use, room: measures.room[step] / CENTS, fundsLending: funds.get(step) ?? false };
    switch (step) {
      case 'fedFunds':
        return { ...base, owed: bank.borrowed / CENTS, rate: fedFundsRate(catalog, rates, bank.borrowings.grade), closed: borrowing.fedFunds.byCategory[standing.category] === 0 ? 'capital' : band(bank.borrowings.grade)[2] === 0 ? 'rating' : null };
      case 'homeLoanBankOvernight':
        return { ...base, owed: book.overnightAdvances / CENTS, rate: overnightAdvanceRate(catalog, rates), closed: !book.member ? 'notMember' : bankOpen ? null : 'capital' };
      case 'homeLoanBankTerm':
        return { ...base, owed: term.owed / CENTS, rate: advanceRate(catalog, rates, fundingTermsOf(catalog, mode, settings).advanceMonths), closed: !book.member ? 'notMember' : bankOpen ? null : 'capital' };
      case 'repurchase':
        return { ...base, owed: book.repurchase / CENTS, rate: repurchaseRate(catalog, rates), closed: null };
      case 'sellSecurities':
        return { ...base, owed: 0, rate: null, closed: null };
      case 'brokered':
        return { ...base, owed: certificate ? (bank.deposits.balance[certificate.product] as number) / CENTS : 0, rate: certificate ? certificateRate(catalog, rates, c, fundingTermsOf(catalog, mode, settings).brokeredMonths) : null, closed: !certificate ? 'unavailable' : brokeredAllowed(catalog, bank.capital, standing.waiver) ? null : 'capital' };
      case 'discountWindow':
        return { ...base, owed: book.discountWindow / CENTS, rate: discountWindowRate(catalog, rates, standing), closed: windowOpen ? null : 'capital' };
    }
  });
  const due: number[] = [];
  let last = -1;
  for (let k = 0; k < book.advances.balance.length; k++) {
    due.push((book.advances.balance[k] as number) / CENTS);
    if ((book.advances.balance[k] as number) > 0) last = k;
  }
  due.length = last + 1;
  const breached = limitsBreached(measures, settings.liquidityLimits);
  return {
    standing,
    cash: cashBalance(catalog, bank) / CENTS,
    minimumCash: minimumCash / CENTS,
    lendingCapacity: lendingCapacity(catalog, bank, rates, minimumCash, standing, steps) / CENTS,
    borrowed: measures.borrowings / CENTS,
    waterfall,
    terms: { ...fundingTermsOf(catalog, mode, settings) },
    fedFunds: { owed: bank.borrowed / CENTS, rate: fedFundsRate(catalog, rates, bank.borrowings.grade), line: fedFundsLine(catalog, bank, standing) / CENTS, ordinaryLine: fedFundsLine(catalog, bank, ORDINARY_STANDING) / CENTS, interestLastMonth: book.month.fedFundsInterest / CENTS },
    homeLoanBank: {
      member: book.member,
      joining: settings.homeLoanBank && !book.member,
      open: bankOpen,
      membershipStock: book.membershipStock / CENTS,
      activityStock: book.activityStock / CENTS,
      stockToJoin: book.member ? 0 : membershipStockRequired(catalog, assets) / CENTS,
      activityStockShare: borrowing.homeLoanBank.activityStockShareOfAdvances,
      dividendRate: dividendRate(catalog, rates),
      dividendLastMonth: book.month.dividends / CENTS,
      overnight: book.overnightAdvances / CENTS,
      term: term.owed / CENTS,
      termRate: term.owed > 0 ? term.weighted / term.owed : 0,
      due,
      limit: advanceLimit(catalog, bank) / CENTS,
      room: Math.max(measures.room.homeLoanBankOvernight, measures.room.homeLoanBankTerm, book.member && bankOpen ? Math.min(Math.max(0, advanceLimit(catalog, bank) - term.owed - book.overnightAdvances), position.room.advances) : 0) / CENTS,
      overnightRate: overnightAdvanceRate(catalog, rates),
      quotes: QUOTED_TERMS.filter((months) => months >= borrowing.homeLoanBank.shortestMonths && months <= borrowing.homeLoanBank.longestMonths).map((termMonths) => ({ termMonths, rate: advanceRate(catalog, rates, termMonths) })),
      queued: settings.advanceOrders.map((order) => ({ amount: order.amount / CENTS, termMonths: order.termMonths })),
      takenLastMonth: book.month.advancesTaken / CENTS,
      repaidLastMonth: book.month.advancesRepaid / CENTS,
      interestLastMonth: book.month.advancesInterest / CENTS,
    },
    repurchase: { owed: book.repurchase / CENTS, rate: repurchaseRate(catalog, rates), room: position.room.repurchase / CENTS, interestLastMonth: book.month.repurchaseInterest / CENTS },
    discountWindow: { open: windowOpen, credit: windowCredit(catalog, standing), owed: book.discountWindow / CENTS, rate: discountWindowRate(catalog, rates, standing), room: (windowOpen ? position.room.discountWindow : 0) / CENTS, interestLastMonth: book.month.discountWindowInterest / CENTS },
    spareCash: { use: settings.spareCash, targetShareOfAssets: (settings.modes.securities === 'delegated' ? catalog.config.player.securitiesPolicy : settings.securitiesPolicy).targetCashShareOfAssets, billsOffered: catalog.billClass >= 0, lent: book.fedFundsSold / CENTS, lentRate: fedFundsSoldRate(catalog, rates), earnedLastMonth: book.month.fedFundsSoldInterest / CENTS },
    collateral: {
      securities: (position.availableForSale + position.heldToMaturity) / CENTS,
      forDeposits: position.required / CENTS,
      forRepurchase: position.pledged.repurchase / CENTS,
      forAdvances: position.pledged.advances / CENTS,
      forDiscountWindow: position.pledged.discountWindow / CENTS,
      free: Math.max(0, position.spare) / CENTS,
      freeToSell: position.freeToSell / CENTS,
      loansAtHomeLoanBank: position.loans.homeLoanBank / CENTS,
      loansAtDiscountWindow: position.loans.discountWindow / CENTS,
      short: Math.max(0, -position.spare) / CENTS,
    },
    measures: {
      totalAssets: measures.totalAssets / CENTS,
      liquidAssets: measures.liquidAssets / CENTS,
      liquidityRatio: measures.liquidityRatio,
      cashShareOfAssets: measures.totalAssets > 0 ? measures.cash / measures.totalAssets : null,
      loansToDeposits: measures.loansToDeposits,
      wholesaleFunding: measures.wholesaleFunding / CENTS,
      wholesaleShare: measures.wholesaleShare,
      brokered: measures.brokered / CENTS,
      brokeredShare: measures.brokeredShare,
      uninsured: measures.uninsured / CENTS,
      uninsuredShare: measures.uninsuredShare,
      concentration: measures.concentration,
      securedRoom: measures.securedRoom / CENTS,
      liquidityCoverage: measures.liquidityCoverage,
      stableFunding: measures.stableFunding,
    },
    limits: LIQUIDITY_LIMITS.map((id, at) => ({ id, floor: LIQUIDITY_FLOORS.includes(id), value: limitMeasure(measures, id), limit: settings.liquidityLimits[id], lowest: liquidity.limits[id].lowest, highest: liquidity.limits[id].highest, breached: breached[at] ?? false })),
    survival: { days: measures.survivalDays, outlasts: measures.survivalCapped, sources: measures.stressSources / CENTS, firstMonthOutflow: measures.stressFirstMonth / CENTS },
  };
}
