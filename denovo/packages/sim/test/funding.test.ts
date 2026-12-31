import { bankConfig, FUNDING_STEPS, LIQUIDITY_LIMITS, PCA_CATEGORIES, type FundingStep } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  activityStockRequired,
  advanceRate,
  advancesOwed,
  applyDepositFlows,
  beginBorrowingMonth,
  borrowedMoney,
  buildCatalog,
  buySecurities,
  capitalize,
  cashBalance,
  checkBank,
  closePeriod,
  collateralPosition,
  createEngine,
  createPlayerBank,
  discountWindowRate,
  windowCredit,
  fedFundsLine,
  fundBank,
  fundingAhead,
  fundingMix,
  fundingRoom,
  holdingsOf,
  houseFundingPlan,
  houseWaterfall,
  joinHomeLoanBank,
  lendingCapacity,
  lendingSources,
  lendingWithinLimits,
  limitsBreached,
  liquidityMeasures,
  loanCollateral,
  marketRatesFromMacro,
  membershipStockRequired,
  money,
  monthChangeList,
  ORDINARY_STANDING,
  payDividend,
  repurchaseRate,
  settleStock,
  takeAdvance,
  termAdvances,
  totalAssets,
  treasuryYield,
  type FundingPlan,
  type FundingStanding,
  type GameState,
  type NewGameSetup,
  type PlayerBank,
  type WaterfallStep,
} from '../src/index';
import { COSTLY } from './costly-config';
import { credit, debit, openPeriod, post } from '../src/accounting/ledger';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';

const $ = money.fromDollars;
const catalog = buildCatalog(bankConfig);
const { borrowing, liquidity } = bankConfig;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const note = catalog.securities.findIndex((c) => c.id === 'ust_note');
const loan = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const deposit = (id: string) => catalog.deposits.findIndex((p) => p.id === id);
const S = catalog.depositSegments.length;
const segment = (id: string) => catalog.depositSegments.findIndex((entry) => entry.id === id);
const weak = (category: FundingStanding['category']): FundingStanding => ({ category, marketStress: 0 });

/** A bank with $28.5M of cash, of which `securities` dollars are put into three-year notes for sale. */
function newBank(securities = 0): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  if (securities > 0) buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(securities) });
  return bank;
}
/** The waterfall with these steps used, in this order; the rest follow, unused. */
const steps = (...used: FundingStep[]): WaterfallStep[] => [...used.map((step) => ({ step, use: true })), ...FUNDING_STEPS.filter((step) => !used.includes(step)).map((step) => ({ step, use: false }))];
/** A plan that leaves the bank `short` dollars under its minimum, with these steps to turn to. */
const shortBy = (bank: PlayerBank, short: number, ...used: FundingStep[]): FundingPlan => ({ ...houseFundingPlan(catalog, cashBalance(catalog, bank) + $(short)), steps: steps(...used) });
/** One month of funding alone. */
function month(bank: PlayerBank, period: number, plan: FundingPlan, standing: FundingStanding = ORDINARY_STANDING, before: () => void = () => {}) {
  beginBorrowingMonth(catalog, bank, period);
  // The month's deposit flows, of which there are none here, say what was sold through brokers in it.
  bank.deposits.inflow.fill(0);
  before();
  settleStock(catalog, bank, period);
  const result = fundBank(catalog, bank, period, rates, standing, plan);
  closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
  return result;
}

describe('other banks’ lines', () => {
  it('lends a sound bank a tenth of its assets, half of it to one that is adequately capitalized, and nothing below that', () => {
    const bank = newBank();
    const assets = totalAssets(catalog, bank.ledger.balances);
    expect(fedFundsLine(catalog, bank, ORDINARY_STANDING)).toBe(Math.round(assets * 0.1));
    expect(fedFundsLine(catalog, bank, weak('adequatelyCapitalized'))).toBe(Math.round(assets * 0.05));
    for (const category of ['undercapitalized', 'significantlyUndercapitalized', 'criticallyUndercapitalized'] as const) expect(fedFundsLine(catalog, bank, weak(category))).toBe(0);
    // In the most stressed markets half of a line is withdrawn.
    expect(fedFundsLine(catalog, bank, { category: 'wellCapitalized', marketStress: 1 })).toBe(Math.round(assets * 0.1 * (1 - borrowing.fedFunds.stressCut)));
  });

  it('never lends more to a weaker bank or in more stressed markets', () => {
    const bank = newBank();
    fc.assert(
      fc.property(fc.integer({ min: 0, max: PCA_CATEGORIES.length - 2 }), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (at, a, b) => {
        const [calm, stressed] = a < b ? [a, b] : [b, a];
        const better = PCA_CATEGORIES[at] as FundingStanding['category'];
        const worse = PCA_CATEGORIES[at + 1] as FundingStanding['category'];
        expect(fedFundsLine(catalog, bank, { category: worse, marketStress: calm })).toBeLessThanOrEqual(fedFundsLine(catalog, bank, { category: better, marketStress: calm }));
        expect(fedFundsLine(catalog, bank, { category: better, marketStress: stressed })).toBeLessThanOrEqual(fedFundsLine(catalog, bank, { category: better, marketStress: calm }));
      }),
    );
  });
});

describe('the Federal Home Loan Bank', () => {
  it('takes a member for stock of a share of its assets, between its least and its most', () => {
    const bank = newBank();
    const paid = joinHomeLoanBank(catalog, bank, 0);
    expect(paid).toBe(Math.ceil(totalAssets(catalog, bank.ledger.balances) * borrowing.homeLoanBank.membershipStock.shareOfAssets) + 0);
    expect(bank.borrowings).toMatchObject({ member: true, membershipStock: paid, activityStock: 0 });
    expect(cashBalance(catalog, bank)).toBe($(28_500_000) - paid);
    // Joining twice buys nothing more.
    expect(joinHomeLoanBank(catalog, bank, 0)).toBe(0);
    expect(membershipStockRequired(catalog, $(1_000_000))).toBe($(borrowing.homeLoanBank.membershipStock.atLeast));
    expect(membershipStockRequired(catalog, $(900_000_000_000))).toBe($(borrowing.homeLoanBank.membershipStock.atMost));
    expect(checkBank(catalog, bank)).toEqual([]);
  });

  it('lends for a term at the Treasury yield and its spread, against stock of 4.5%, and is repaid when the term is up', () => {
    const bank = newBank(20_000_000);
    joinHomeLoanBank(catalog, bank, 0);
    const plan = houseFundingPlan(catalog, 0);
    const rate = advanceRate(catalog, rates, 12);
    expect(rate).toBeCloseTo(treasuryYield(rates, 12) + borrowing.homeLoanBank.termSpread, 12);
    month(bank, 0, plan, ORDINARY_STANDING, () => takeAdvance(catalog, bank, 0, rates, $(5_000_000), 12));
    expect(termAdvances(bank.borrowings).owed).toBe($(5_000_000));
    expect(bank.borrowings.activityStock).toBe($(225_000));
    expect(borrowedMoney(bank)).toBe($(5_000_000));
    let interest = bank.borrowings.month.advancesInterest;
    // Half a month's interest in the month it is taken.
    expect(Math.abs(interest - ($(5_000_000) * rate) / 24)).toBeLessThanOrEqual(1);
    for (let period = 1; period <= 12; period++) {
      month(bank, period, plan);
      interest += bank.borrowings.month.advancesInterest;
      expect(termAdvances(bank.borrowings).owed).toBe(period < 12 ? $(5_000_000) : 0);
    }
    // Twelve months' interest in all, the stock redeemed with the advance, and nothing owed.
    expect(Math.abs(interest - $(5_000_000) * rate)).toBeLessThan(50);
    expect(bank.borrowings.month.advancesRepaid).toBe($(5_000_000));
    expect(bank.borrowings.activityStock).toBe(0);
    expect(borrowedMoney(bank)).toBe(0);
  });

  it('pays a dividend on its stock', () => {
    const bank = newBank();
    joinHomeLoanBank(catalog, bank, 0);
    const stock = bank.borrowings.membershipStock;
    const paid = payDividend(catalog, bank, 0, rates);
    expect(paid).toBe(Math.round((stock * (rates.fedFunds + borrowing.homeLoanBank.dividend.spread) * 3) / 12));
    expect(bank.borrowings.month.dividends).toBe(paid);
  });

  it('refuses an advance of a term it does not lend for', () => {
    const bank = newBank();
    joinHomeLoanBank(catalog, bank, 0);
    expect(() => takeAdvance(catalog, bank, 0, rates, $(1_000_000), 0)).toThrow(/months/);
    expect(() => takeAdvance(catalog, bank, 0, rates, $(1_000_000), borrowing.homeLoanBank.longestMonths + 1)).toThrow(/months/);
    expect(() => takeAdvance(catalog, bank, 0, rates, 1.5, 12)).toThrow(/cents/);
  });
});

describe('collateral', () => {
  it('pledges each kind of loan to one lender, and counts no loan 90 days late', () => {
    const bank = newBank();
    const { grid } = bank.loans;
    const per = grid.tiers * grid.buckets;
    const mortgage = loan('res_1st_fixed30') * per;
    const business = loan('ci_term') * per;
    grid.balance[mortgage] = $(10_000_000);
    grid.balance[business] = $(5_000_000);
    const share = (id: string) => borrowing.collateral.loans.byProduct[id]?.lendable ?? borrowing.collateral.loans.byFamily[catalog.loans[loan(id)]?.family ?? 'specialty'].lendable;
    expect(loanCollateral(catalog, bank.loans)).toEqual({ homeLoanBank: Math.floor($(10_000_000) * share('res_1st_fixed30')), discountWindow: Math.floor($(5_000_000) * share('ci_term')) });
    if (grid.late) grid.late[mortgage * LATE_SLOTS + LATE.days90] = $(1_000_000);
    expect(loanCollateral(catalog, bank.loans).homeLoanBank).toBe(Math.floor($(9_000_000) * share('res_1st_fixed30')));
    // Every product is pledged somewhere, at less than what is owed on it.
    catalog.loans.forEach((_, p) => {
      expect(catalog.loanLender[p]).toBeGreaterThanOrEqual(0);
      expect(catalog.loanLendable[p]).toBeGreaterThan(0);
      expect(catalog.loanLendable[p]).toBeLessThan(1);
    });
  });

  it('holds securities for what the bank owes a lender beyond what its loans secure there', () => {
    const bank = newBank(20_000_000);
    const free = collateralPosition(catalog, bank, rates);
    const haircut = borrowing.collateral.securities.homeLoanBank.byClass.ust_note ?? 1;
    expect(free.lendable.homeLoanBank).toBeCloseTo(1 - haircut, 12);
    expect(free.freeToSell).toBe(free.availableForSale);
    expect(free.room.repurchase).toBe(Math.floor(free.availableForSale * (1 - (borrowing.collateral.securities.repurchase.byClass.ust_note ?? 1))));
    const owing = collateralPosition(catalog, bank, rates, { repurchase: 0, advances: $(9_600_000), discountWindow: 0 });
    expect(owing.pledged.advances).toBe(Math.ceil($(9_600_000) / (1 - haircut)));
    expect(owing.freeToSell).toBe(free.availableForSale - owing.pledged.advances);
    expect(owing.spare).toBe(owing.freeToSell);
    // Loans at the lender secure it first.
    const { grid } = bank.loans;
    grid.balance[loan('res_1st_fixed30') * grid.tiers * grid.buckets] = $(20_000_000);
    const secured = collateralPosition(catalog, bank, rates, { repurchase: 0, advances: $(9_600_000), discountWindow: 0 });
    expect(secured.pledged.advances).toBe(0);
    expect(secured.room.advances).toBe(secured.loans.homeLoanBank - $(9_600_000) + Math.floor(secured.spare * secured.lendable.homeLoanBank));
  });

  it('leaves nothing short when a lender is owed all it would lend', () => {
    const bank = newBank(20_000_000);
    const { grid } = bank.loans;
    grid.balance[loan('ci_term') * grid.tiers * grid.buckets] = $(4_000_000);
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (a, b, c) => {
        // Each lender in turn is owed a share of what it would still lend.
        const repurchase = Math.floor(collateralPosition(catalog, bank, rates, { repurchase: 0, advances: 0, discountWindow: 0 }).room.repurchase * a);
        const advances = Math.floor(collateralPosition(catalog, bank, rates, { repurchase, advances: 0, discountWindow: 0 }).room.advances * b);
        const discountWindow = Math.floor(collateralPosition(catalog, bank, rates, { repurchase, advances, discountWindow: 0 }).room.discountWindow * c);
        const position = collateralPosition(catalog, bank, rates, { repurchase, advances, discountWindow });
        expect(position.spare).toBeGreaterThanOrEqual(0);
        expect(position.freeToSell).toBeLessThanOrEqual(position.spare);
        expect(position.pledged.repurchase + position.pledged.advances + position.pledged.discountWindow + position.spare).toBe(position.availableForSale + position.heldToMaturity);
      }),
    );
  });
});

describe('the funding waterfall', () => {
  it('borrows on its lines, then sells securities, as a bank opens: and stops at what it is short', () => {
    const bank = newBank(20_000_000);
    const line = fedFundsLine(catalog, bank, ORDINARY_STANDING);
    const plan = { ...houseFundingPlan(catalog, cashBalance(catalog, bank) + $(5_000_000)) };
    const result = month(bank, 0, plan);
    expect(result.borrowedChange).toBe(line);
    expect(result.soldProceeds).toBeGreaterThan($(2_000_000));
    expect(result.soldProceeds).toBeLessThan($(2_200_000));
    expect(result).toMatchObject({ advancesChange: 0, repurchaseChange: 0, discountWindowChange: 0, advanceTaken: 0, certificatesSold: 0, linesCut: 0, collateralShort: 0 });
    // Cash is at the minimum, to the dollar.
    expect(result.shortfall).toBeLessThanOrEqual(2);
    expect(result.cash - plan.minimumCash).toBeLessThan(100);
  });

  it('follows the bank’s own order: with repurchase agreements ahead of sales, nothing is sold', () => {
    const bank = newBank(20_000_000);
    const line = fedFundsLine(catalog, bank, ORDINARY_STANDING);
    const plan = shortBy(bank, 5_000_000, 'fedFunds', 'repurchase', 'sellSecurities');
    const result = month(bank, 0, plan);
    expect(result).toMatchObject({ borrowedChange: line, soldProceeds: 0, shortfall: 0 });
    expect(result.repurchaseChange).toBeGreaterThan($(5_000_000) - line);
    expect(result.cash - plan.minimumCash).toBeLessThanOrEqual(1);
    expect(bank.borrowings.repurchase).toBe(result.repurchaseChange);
    // What is lent against is no longer the bank's to sell.
    const position = collateralPosition(catalog, bank, rates);
    expect(position.pledged.repurchase).toBeGreaterThan(result.repurchaseChange);
    expect(position.freeToSell).toBe(position.availableForSale - position.pledged.repurchase);
    // Half a month's interest at the rate of each.
    expect(bank.borrowings.month.repurchaseInterest).toBe(Math.round((result.repurchaseChange * repurchaseRate(catalog, rates)) / 24));
    // Next month it is short of less: the later source is repaid first.
    const next = month(bank, 1, { ...plan, minimumCash: plan.minimumCash - $(4_000_000) });
    expect(bank.borrowings.repurchase).toBe(0);
    expect(next.repurchaseChange).toBe(-result.repurchaseChange);
    expect(bank.borrowed).toBeGreaterThan($(1_000_000));
    expect(bank.borrowed).toBeLessThan(line);
  });

  it('repays a source the bank no longer turns to', () => {
    const bank = newBank(20_000_000);
    month(bank, 0, shortBy(bank, 6_000_000, 'repurchase'));
    expect(bank.borrowings.repurchase).toBeGreaterThan($(6_000_000));
    const result = month(bank, 1, { ...houseFundingPlan(catalog, cashBalance(catalog, bank)), steps: steps('fedFunds', 'sellSecurities') });
    expect(bank.borrowings.repurchase).toBe(0);
    // What it owed is found on its lines and by selling.
    expect(result.borrowedChange).toBeGreaterThan(0);
    expect(result.soldProceeds).toBeGreaterThan(0);
    expect(result.shortfall).toBeLessThanOrEqual(2);
  });

  it('borrows overnight from the Home Loan Bank against stock, and for a term and through brokers in whole lots', () => {
    const bank = newBank(20_000_000);
    joinHomeLoanBank(catalog, bank, 0);
    const overnight = month(bank, 0, shortBy(bank, 4_000_000, 'homeLoanBankOvernight'));
    expect(overnight.advancesChange).toBeGreaterThan($(4_000_000) / (1 - borrowing.homeLoanBank.activityStockShareOfAdvances));
    expect(overnight.shortfall).toBe(0);
    expect(bank.borrowings.activityStock).toBe(activityStockRequired(catalog, overnight.advancesChange));
    expect(bank.borrowings.overnightAdvances).toBe(overnight.advancesChange);
    // For a term: the overnight advance is repaid, and an advance of whole thousands taken at the term set.
    const lot = $(liquidity.waterfall.lot);
    const term = month(bank, 1, { ...shortBy(bank, 0, 'homeLoanBankTerm'), advanceMonths: 6 });
    expect(bank.borrowings.overnightAdvances).toBe(0);
    expect(term.advanceTaken).toBeGreaterThan(0);
    expect(term.advanceTaken % lot).toBe(0);
    expect(term.shortfall).toBe(0);
    expect(term.cash - (cashBalance(catalog, bank) - term.cash)).toBeGreaterThan(0);
    expect(bank.borrowings.advances.balance[5]).toBe(term.advanceTaken);
    expect(bank.borrowings.activityStock).toBe(activityStockRequired(catalog, term.advanceTaken));
    // Through brokers: as far as the market takes the bank's paper in a month, at the term set.
    const brokered = catalog.certificates[catalog.brokeredCertificate]?.product ?? -1;
    const sold = month(bank, 2, { ...shortBy(bank, 9_000_000, 'brokered'), brokeredMonths: 6 });
    expect(sold.certificatesSold).toBe($(5_000_000));
    // The rest it is short of, with the month's interest on its advance.
    expect(sold.shortfall).toBeGreaterThan($(4_000_000));
    expect(sold.shortfall).toBeLessThan($(4_050_000));
    expect(bank.deposits.balance[brokered]).toBe($(5_000_000));
    expect(bank.deposits.ladder.balance[(bank.deposits.ladder.offsets[catalog.ladderOf[brokered] as number] as number) + 5]).toBe($(5_000_000));
    expect(bank.deposits.accrued[brokered]).toBeGreaterThan(0);
  });

  it('is closed where the bank’s capital closes it', () => {
    const bank = newBank(20_000_000);
    joinHomeLoanBank(catalog, bank, 0);
    const all = [...FUNDING_STEPS].filter((step) => step !== 'sellSecurities' && step !== 'repurchase');
    // A critically undercapitalized bank has no line, no advance, no brokered certificate and no discount window.
    bank.capital = { wellCapitalized: false, category: 'criticallyUndercapitalized' } as PlayerBank['capital'];
    const shut = fundingRoom(catalog, bank, rates, weak('criticallyUndercapitalized'), steps(...all));
    expect(shut).toMatchObject({ fedFunds: 0, homeLoanBankOvernight: 0, homeLoanBankTerm: 0, brokered: 0, discountWindow: 0 });
    const result = month(bank, 0, shortBy(bank, 3_000_000, ...all), weak('criticallyUndercapitalized'));
    expect(result.shortfall).toBe($(3_000_000));
    // An undercapitalized one keeps the window on secondary credit, at its higher rate, in no more than two months of any four.
    bank.capital = { wellCapitalized: false, category: 'undercapitalized' } as PlayerBank['capital'];
    const secondary = fundingRoom(catalog, bank, rates, weak('undercapitalized'), steps(...all));
    expect(secondary).toMatchObject({ fedFunds: 0, homeLoanBankOvernight: 0, homeLoanBankTerm: 0, brokered: 0 });
    expect(secondary.discountWindow).toBeGreaterThan($(18_000_000));
    expect(windowCredit(catalog, weak('undercapitalized'))).toBe('secondary');
    expect(discountWindowRate(catalog, rates, weak('undercapitalized')) - discountWindowRate(catalog, rates)).toBeCloseTo(bankConfig.borrowing.discountWindow.secondary.spread, 12);
    expect(windowCredit(catalog, { ...weak('undercapitalized'), windowUse: 0b011 })).toBe('none');
    expect(windowCredit(catalog, { ...weak('undercapitalized'), windowUse: 0b1001 })).toBe('secondary');
    // A sound bank rated 4 borrows on secondary credit too, with no limit on the months.
    expect(windowCredit(catalog, { ...ORDINARY_STANDING, composite: 4, windowUse: 0b111 })).toBe('secondary');
    expect(windowCredit(catalog, { ...ORDINARY_STANDING, composite: 3 })).toBe('primary');
    // An adequately capitalized one keeps the Home Loan Bank and the window, half its lines, and no brokered certificates.
    bank.capital = { wellCapitalized: false, category: 'adequatelyCapitalized' } as PlayerBank['capital'];
    const open = fundingRoom(catalog, bank, rates, weak('adequatelyCapitalized'), steps('fedFunds', 'brokered', 'discountWindow'));
    expect(open.fedFunds).toBe(fedFundsLine(catalog, bank, weak('adequatelyCapitalized')));
    expect(open.brokered).toBe(0);
    expect(open.discountWindow).toBeGreaterThan($(18_000_000));
  });

  it('says what a cut to its lines cost it, and turns to the next step', () => {
    const bank = newBank(20_000_000);
    const ordinary = fedFundsLine(catalog, bank, ORDINARY_STANDING);
    const stressed: FundingStanding = { category: 'wellCapitalized', marketStress: 1 };
    const cut = fedFundsLine(catalog, bank, stressed);
    const result = month(bank, 0, shortBy(bank, 2_500_000, 'fedFunds', 'discountWindow'), stressed);
    expect(result.borrowedChange).toBe(cut);
    expect(result.borrowedChange).toBeLessThan(ordinary);
    expect(result.linesCut).toBeGreaterThan($(1_000_000));
    // What it would have borrowed on its lines as they ordinarily stand: the rest of what it was short of.
    expect(result.linesCut).toBeGreaterThan($(2_500_000) - cut);
    expect(result.linesCut).toBeLessThan($(2_510_000) - cut);
    expect(result.linesCut).toBeLessThanOrEqual(ordinary - cut);
    expect(result.discountWindowChange).toBeGreaterThan($(1_000_000));
    expect(bank.borrowings.month.discountWindowInterest).toBe(Math.round((result.discountWindowChange * discountWindowRate(catalog, rates)) / 24));
    expect(result.shortfall).toBe(0);
  });

  it('lends spare cash overnight and has it back before it borrows; or puts it into Treasury bills', () => {
    const bank = newBank();
    const cash = cashBalance(catalog, bank);
    const lending: FundingPlan = { ...houseFundingPlan(catalog, $(1_000_000)), spareCash: 'fedFundsSold', targetCash: $(8_500_000) };
    const lent = month(bank, 0, lending);
    expect(lent.fedFundsSoldChange).toBe(cash - $(8_500_000));
    expect(bank.borrowings.fedFundsSold).toBe($(20_000_000));
    // A month's interest on it; then, short of cash, it is brought back and nothing is borrowed.
    month(bank, 1, lending);
    expect(Math.abs(bank.borrowings.month.fedFundsSoldInterest - (bank.borrowings.fedFundsSold * (rates.fedFunds - borrowing.fedFundsSold.spreadUnderFedFunds)) / 12)).toBeLessThan($(100));
    const back = month(bank, 2, { ...lending, minimumCash: $(20_000_000), targetCash: $(20_000_000) });
    expect(back.borrowedChange).toBe(0);
    expect(back.fedFundsSoldChange).toBeLessThan(-$(11_000_000));
    expect(back.shortfall).toBe(0);
    // Bills: three months, for sale.
    const other = newBank();
    const bought = month(other, 0, { ...houseFundingPlan(catalog, $(1_000_000)), spareCash: 'bills', targetCash: $(8_500_000) });
    expect(bought.billsBought).toBe($(20_000_000));
    expect(collateralPosition(catalog, other, rates).availableForSale).toBeGreaterThan($(19_990_000));
    const months = liquidity.spareCash.bills.months;
    const ladder = other.securities.ladder;
    expect(ladder.balance[(ladder.offsets[catalog.billClass * 2] as number) + months - 1]).toBe($(20_000_000));
  });

  it('counts toward lending what the steps that fund lending could raise, each once', () => {
    const bank = newBank(20_000_000);
    const cash = cashBalance(catalog, bank);
    const position = collateralPosition(catalog, bank, rates);
    const line = fedFundsLine(catalog, bank, ORDINARY_STANDING);
    // As a bank opens: its cash, its lines and what its securities would fetch. Brokered certificates and the discount window are kept for a shortfall.
    expect(lendingCapacity(catalog, bank, rates, 0)).toBe(cash + line + position.freeToSell);
    // A member counts what the Home Loan Bank would lend; the securities pledged for it are then not sold as well.
    joinHomeLoanBank(catalog, bank, 0);
    const room = fundingRoom(catalog, bank, rates, ORDINARY_STANDING, houseWaterfall(catalog));
    expect(room.homeLoanBankOvernight).toBeGreaterThan($(9_000_000));
    expect(room.homeLoanBankTerm).toBe(0);
    expect(room.sellSecurities).toBeLessThan(position.freeToSell - room.homeLoanBankOvernight);
    expect(lendingCapacity(catalog, bank, rates, 0)).toBe(cashBalance(catalog, bank) + fedFundsLine(catalog, bank, ORDINARY_STANDING) + room.homeLoanBankOvernight + room.sellSecurities);
  });

  it('leaves no pledge short when it sells all that no pledge holds just after an advance has taken all the room there was', () => {
    // A property drew it (2026-12-09): an advance for a term to within a lot of the lender's room, then every security left free sold; each holding's part rounded to the nearest cent sold a cent of what the advance needed.
    const bank = newBank(20_000_000);
    joinHomeLoanBank(catalog, bank, 0);
    const standing: FundingStanding = { category: 'wellCapitalized', marketStress: 0 };
    const order = steps('homeLoanBankTerm', 'sellSecurities').map((entry) => ({ ...entry, use: entry.step === 'homeLoanBankTerm' || entry.step === 'sellSecurities' }));
    for (const [period, short] of [18_282_126, 732_047].entries()) {
      const result = month(bank, period, { ...houseFundingPlan(catalog, cashBalance(catalog, bank) + $(short)), steps: order }, standing);
      expect(result.collateralShort).toBe(0);
      expect(collateralPosition(catalog, bank, rates).spare).toBeGreaterThanOrEqual(0);
    }
    // The second month took the last of the room and sold the last of what was free.
    expect(collateralPosition(catalog, bank, rates).freeToSell).toBe(0);
  });

  it('ties its books whatever the order, and is short only when every step it turns to has run out', () => {
    const order = fc.shuffledSubarray([...FUNDING_STEPS], { minLength: FUNDING_STEPS.length });
    fc.assert(
      fc.property(order, fc.array(fc.boolean(), { minLength: FUNDING_STEPS.length, maxLength: FUNDING_STEPS.length }), fc.boolean(), fc.integer({ min: -2_000_000, max: 45_000_000 }), fc.integer({ min: -3_000_000, max: 20_000_000 }), fc.double({ min: 0, max: 1, noNaN: true }), (sequence, uses, member, first, second, marketStress) => {
        const bank = newBank(20_000_000);
        const { grid } = bank.loans;
        if (member) joinHomeLoanBank(catalog, bank, 0);
        const standing: FundingStanding = { category: 'wellCapitalized', marketStress };
        const waterfall = sequence.map((step, at) => ({ step, use: uses[at] ?? false }));
        for (const [period, short] of [first, second].entries()) {
          const plan: FundingPlan = { ...houseFundingPlan(catalog, Math.max(0, cashBalance(catalog, bank) + $(short))), steps: waterfall };
          // What its lines, the Home Loan Bank's limit and the brokers' market came to as the month's funding began: each grows with what the bank then borrows.
          let line = 0;
          let limit = 0;
          const result = month(bank, period, plan, standing, () => {
            line = fedFundsLine(catalog, bank, standing);
            limit = Math.floor(totalAssets(catalog, bank.ledger.balances) * borrowing.homeLoanBank.maxShareOfAssets);
          });
          expect(result.collateralShort).toBe(0);
          expect(result.cash).toBe(cashBalance(catalog, bank));
          const used = new Set(waterfall.filter((entry) => entry.use).map((entry) => entry.step));
          const lot = $(liquidity.waterfall.lot);
          if (result.shortfall > 2) {
            // Short only with every step it turns to run out.
            const position = collateralPosition(catalog, bank, rates);
            // Its lines are a share of its assets, which the steps before them in its order have moved: at the least, most of what they came to at either end of the month.
            if (used.has('fedFunds')) expect(bank.borrowed).toBeGreaterThanOrEqual(0.9 * Math.min(line, fedFundsLine(catalog, bank, standing)));
            if (used.has('sellSecurities')) expect(position.freeToSell).toBeLessThanOrEqual(2);
            if (used.has('repurchase')) expect(position.room.repurchase).toBeLessThan(lot);
            if (used.has('discountWindow')) expect(position.room.discountWindow).toBeLessThan(lot);
            if (member && (used.has('homeLoanBankOvernight') || used.has('homeLoanBankTerm'))) expect(position.room.advances < lot || advancesOwed(bank.borrowings) > limit - lot).toBe(true);
            if (used.has('brokered')) expect(bank.borrowings.month.certificatesSold).toBeGreaterThanOrEqual($(5_000_000) - lot);
          } else if (borrowedMoney(bank) > 0 && result.advanceTaken === 0 && result.certificatesSold === 0 && termAdvances(bank.borrowings).owed === 0 && result.soldProceeds === 0) {
            // And it borrows overnight no more than it is short of.
            expect(result.cash - plan.minimumCash).toBeLessThan($(10));
          }
          expect(advancesOwed(bank.borrowings) === 0 || bank.borrowings.member).toBe(true);
        }
        expect(grid.balance.every((held) => held === 0)).toBe(true);
      }),
      { numRuns: 150 },
    );
  });
});

describe('measures of liquidity', () => {
  const measured = (bank: PlayerBank, waterfall = houseWaterfall(catalog)) => liquidityMeasures(catalog, bank, rates, ORDINARY_STANDING, waterfall);
  /** Deposits of `dollars` from one kind of depositor, in a money market account. */
  const funded = (bank: PlayerBank, kind: string, dollars: number): void => {
    const inflow = new Float64Array(catalog.deposits.length * S);
    inflow[deposit('mmda') * S + segment(kind)] = $(dollars);
    applyDepositFlows(catalog, bank.deposits, bank.ledger, 0, inflow, new Float64Array(catalog.deposits.length * S));
  };

  it('counts cash, what is lent overnight and unpledged securities as liquid, and holds a new bank to no limit on its mix of funding', () => {
    const bank = newBank(20_000_000);
    const measures = measured(bank);
    expect(measures.liquidityRatio).toBeGreaterThan(0.99);
    expect(measures.liquidAssets).toBe(measures.cash + measures.liquidSecurities);
    expect(measures).toMatchObject({ loansToDeposits: null, wholesaleShare: null, brokeredShare: null, concentration: null, mixJudged: false, survivalCapped: true, borrowings: 0 });
    expect(measures.survivalDays).toBe(liquidity.stress.horizonMonths * 30);
    const limits = Object.fromEntries(LIQUIDITY_LIMITS.map((limit) => [limit, liquidity.limits[limit].house])) as Parameters<typeof limitsBreached>[1];
    expect(limitsBreached(measures, limits)).toEqual(LIQUIDITY_LIMITS.map(() => false));
    // Securities pledged to a lender are not liquid.
    month(bank, 0, shortBy(bank, 6_000_000, 'repurchase'));
    const pledged = measured(bank);
    expect(pledged.liquidSecurities).toBeLessThan(measures.liquidSecurities - $(6_000_000));
    expect(pledged.borrowings).toBe(bank.borrowings.repurchase);
    expect(pledged.wholesaleFunding).toBe(pledged.borrowings);
  });

  it('lasts fewer days of stress the more of its deposits are uninsured, and says which limits it is outside', () => {
    const insured = newBank();
    funded(insured, 'consumerSavings', 400_000_000);
    const large = newBank();
    funded(large, 'commercial', 400_000_000);
    // Most of it in notes held to maturity, which are not sold: neither has much to meet a run with unless it borrows against them.
    for (const bank of [insured, large]) buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'htm', maturityMonths: 120, amount: $(380_000_000) });
    const waterfall = steps('fedFunds', 'sellSecurities');
    const [a, b] = [measured(insured, waterfall), measured(large, waterfall)];
    expect(b.uninsuredShare).toBeGreaterThan(0.7);
    expect(a.uninsuredShare).toBeLessThan(0.15);
    expect(b.survivalCapped).toBe(false);
    expect(b.survivalDays).toBeLessThan(30);
    // The scenario opens with a run (08 §8), which takes a little of what is insured too: the bank with insured depositors lasts twice as long, and not the quarter.
    expect(a.survivalDays).toBeGreaterThan(45);
    expect(a.survivalDays).toBeGreaterThan(2 * b.survivalDays);
    expect(b.stressFirstMonth).toBeGreaterThan(b.stressSources);
    expect(b.concentration).toBe(1);
    expect(a.concentration).toBe(0);
    expect(b.mixJudged).toBe(true);
    const limits = Object.fromEntries(LIQUIDITY_LIMITS.map((limit) => [limit, liquidity.limits[limit].house])) as Parameters<typeof limitsBreached>[1];
    const outside = limitsBreached(b, limits);
    expect(outside[LIQUIDITY_LIMITS.indexOf('concentration')]).toBe(true);
    expect(outside[LIQUIDITY_LIMITS.indexOf('survivalDays')]).toBe(b.survivalDays < limits.survivalDays);
    expect(outside[LIQUIDITY_LIMITS.indexOf('brokered')]).toBe(false);
    // With the discount window to turn to it lasts longer, but not the first month: a run takes its money in days, and only a part of what its notes would secure can be pledged in time (08 §8).
    const withWindow = measured(large, steps('fedFunds', 'sellSecurities', 'discountWindow'));
    expect(withWindow.survivalDays).toBeGreaterThan(b.survivalDays);
    expect(withWindow.survivalDays).toBeLessThan(30);
    expect(withWindow.stressSources).toBeGreaterThan(withWindow.stressFirstMonth);
    expect(b.liquidityCoverage).toBeLessThan(a.liquidityCoverage ?? 0);
    expect(b.stableFunding).toBeLessThan(a.stableFunding ?? 0);
  });
});

describe('lending inside the board’s limits', () => {
  const at = (id: string) => catalog.securities.findIndex((c) => c.id === id);
  type Held = readonly [id: string, designation: 'afs' | 'htm', months: number, dollars: number];
  /** Cash paid out on loans, which are no collateral until they are on the books; below zero, loans repaid. */
  const lend = (bank: PlayerBank, amount: number): void => {
    const [to, from] = amount > 0 ? ['1690', catalog.roles.cash] : [catalog.roles.cash, '1690'], sum = money.cents(Math.abs(amount));
    if (sum > 0) post(catalog.chart, bank.ledger, { period: openPeriod(bank.ledger), phase: 'originations', source: 'test.lent', lines: [debit(to, sum), credit(from, sum)] });
  };
  const fund = (bank: PlayerBank, minimum: number, waterfall: readonly WaterfallStep[]) => fundBank(catalog, bank, openPeriod(bank.ledger), rates, ORDINARY_STANDING, { ...houseFundingPlan(catalog, minimum), steps: waterfall });
  /** A bank with $30M of deposits, $58.5M of cash or so, some of it in securities and in mortgages, which are pledged to the Home Loan Bank. */
  const made = (member: boolean, mortgages: number, held: readonly Held[]): PlayerBank => {
    const bank = newBank();
    const inflow = new Float64Array(catalog.deposits.length * S);
    inflow[deposit('mmda') * S + segment('consumerSavings')] = $(35_000_000);
    applyDepositFlows(catalog, bank.deposits, bank.ledger, 0, inflow, new Float64Array(catalog.deposits.length * S));
    bank.deposits.inflow.fill(0);
    if (member) joinHomeLoanBank(catalog, bank, 0);
    for (const [id, designation, maturityMonths, dollars] of held) if (dollars > 0) buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: at(id), designation, maturityMonths, amount: $(dollars) });
    lend(bank, $(mortgages));
    const { grid } = bank.loans;
    grid.balance[loan('res_1st_fixed30') * grid.tiers * grid.buckets] = $(mortgages);
    return bank;
  };
  /** What the bank may lend; and by how much it is inside each limit, cents, once it has lent an amount and the month's funding has run. */
  const judge = (bank: PlayerBank, limits: { liquidity: number; wholesale: number }, minimum: number, waterfall: readonly WaterfallStep[]) => {
    const before = collateralPosition(catalog, bank, rates), mix = fundingMix(catalog, bank, rates, before);
    const sources = lendingSources(catalog, bank, rates, minimum, ORDINARY_STANDING, waterfall, before);
    const { capacity, held } = lendingWithinLimits(mix, limits, sources.cash, sources.borrowed, fundingAhead(catalog, bank, rates, minimum, ORDINARY_STANDING, waterfall, holdingsOf(catalog, bank, rates)));
    const after = (amount: number) => {
      const copy = structuredClone(bank);
      lend(copy, amount);
      const { certificatesSold, shortfall } = fund(copy, minimum, waterfall), end = fundingMix(catalog, copy, rates, collateralPosition(catalog, copy, rates));
      return {
        floor: end.liquidAssets - limits.liquidity * end.totalAssets,
        cap: end.mixJudged ? limits.wholesale * end.liabilities - end.wholesaleFunding : Infinity,
        pledged: copy.borrowings.overnightAdvances + termAdvances(copy.borrowings).owed + copy.borrowings.repurchase > 0,
        // What comes of the last resorts is no money to lend: brokered certificates and the window.
        spent: certificatesSold + copy.borrowings.discountWindow + shortfall > 0,
      };
    };
    // Whole lots, and the parts a sale is reckoned in: a dollar in ten thousand of assets.
    return { capacity, held, mix, after, money: sources.cash + sources.borrowed, near: Math.ceil(1e-4 * mix.totalAssets) + 2 * $(liquidity.waterfall.lot) };
  };
  const house = houseWaterfall(catalog);

  it('counts what is pledged, the lender’s stock and what is repaid overnight, at a member and at a bank that is none', () => {
    for (const member of [true, false]) {
      for (const floor of [0.15, 0.3, 0.45, 0.6]) {
        const run = judge(made(member, 0, [['ust_note', 'afs', 36, 24_000_000], ['agency_mbs_30', 'afs', 360, 14_000_000]]), { liquidity: floor, wholesale: 1 }, 0, house);
        const end = run.after(run.capacity);
        expect(run.capacity).toBeGreaterThan(0);
        // Notes count in full, and mortgage pools after a haircut of 15%.
        expect(run.mix.liquidAssets / run.mix.totalAssets).toBeCloseTo(1 - (0.15 * $(14_000_000)) / run.mix.totalAssets, 2);
        expect(run.held).toBe('liquidity');
        expect(end.floor).toBeGreaterThan(-run.near);
        // Over it by no more than the floor's share of the month's interest, which leaves assets that much smaller.
        expect(end.floor).toBeLessThan(2 * run.near);
      }
    }
  });

  it('follows a sale of securities unlike those it holds to maturity, and the certificates of a bank that turns to brokers first', () => {
    // Notes for sale, and municipal bonds held to maturity that count for half: each note sold leaves the pledges resting on the bonds.
    for (const floor of [0.1, 0.12, 0.14, 0.16, 0.18, 0.2]) {
      const run = judge(made(true, 0, [['ust_note', 'afs', 36, 30_000_000], ['muni_go', 'htm', 60, 24_000_000]]), { liquidity: floor, wholesale: 1 }, 0, house);
      expect(run.held).toBe('liquidity');
      expect(run.after(run.capacity).floor, String(floor)).toBeGreaterThan(-run.near);
    }
    // $5M of certificates are sold before a line is drawn on, and count as wholesale funding.
    const brokers = judge(made(false, 40_000_000, []), { liquidity: 0, wholesale: 0.12 }, 0, steps('brokered', 'fedFunds'));
    expect(brokers.held).toBe('wholesale');
    expect(Math.abs(brokers.after(brokers.capacity).cap)).toBeLessThan(brokers.near);
  });

  it('holds a bank to nothing but its money where no limit is near', () => {
    // With the house's waterfall; and with advances alone, whose stock it then pays for out of its operating minimum.
    for (const waterfall of [house, steps('homeLoanBankOvernight')]) {
      const run = judge(made(true, 0, [['ust_note', 'afs', 36, 40_000_000]]), { liquidity: 0, wholesale: 1 }, 0, waterfall);
      expect(run).toMatchObject({ held: null, capacity: run.money });
    }
  });

  it('starts from a bank that has repaid what it owed overnight', () => {
    // $9M borrowed on its lines last month, and as much come back since: the month's funding repays it before anything is lent, and liquid assets fall by it.
    const bank = made(false, 0, []);
    lend(bank, cashBalance(catalog, bank) + $(5_000_000));
    fund(bank, 0, house);
    expect(bank.borrowed).toBeGreaterThan($(4_900_000));
    lend(bank, -$(15_000_000));
    const run = judge(bank, { liquidity: 0.1, wholesale: 1 }, 0, house), end = run.after(run.capacity);
    expect(run.held).toBe('liquidity');
    expect(Math.abs(end.floor)).toBeLessThan(run.near);
    // It stood 23% liquid, and would have been let lend as though it stayed there.
    expect(run.capacity).toBeLessThan(run.mix.liquidAssets - 0.1 * run.mix.totalAssets - $(4_000_000));
  });

  it('ends inside both limits once the month’s funding has run, and is let lend all that does', () => {
    const dollars = (most: number) => fc.integer({ min: 0, max: most }), seen = { floor: 0, cap: 0, pledged: 0, owing: 0 };
    let gap = 0;
    fc.assert(
      fc.property(
        fc.record({ member: fc.boolean(), mortgages: dollars(12_000_000), notes: dollars(16_000_000), toMaturity: dollars(8_000_000), pools: dollars(9_000_000), municipal: dollars(5_000_000), minimum: dollars(3_000_000), wound: dollars(8_000_000), back: dollars(15_000_000), owing: fc.boolean(), floor: fc.integer({ min: 0, max: 45 }), cap: fc.integer({ min: 0, max: 45 }), ownOrder: fc.boolean(), order: fc.shuffledSubarray<FundingStep>(['fedFunds', 'homeLoanBankOvernight', 'repurchase', 'sellSecurities', 'homeLoanBankTerm', 'brokered'], { minLength: 1 }) }),
        (x) => {
          const waterfall = x.ownOrder ? steps(...x.order, 'discountWindow') : house, limits = { liquidity: x.floor / 100, wholesale: x.cap / 100 };
          const bank = made(x.member, x.mortgages, [['ust_note', 'afs', 36, x.notes], ['ust_note', 'htm', 60, x.toMaturity], ['agency_mbs_30', 'afs', 360, x.pools], ['muni_go', 'htm', 60, x.municipal]]);
          if (x.owing) {
            // Last month it lent more than its cash and borrowed; since then some of it has come back.
            lend(bank, Math.max(0, cashBalance(catalog, bank)) + $(x.wound));
            fund(bank, 0, waterfall.filter((entry) => entry.step !== 'brokered' && entry.step !== 'homeLoanBankTerm' && entry.step !== 'discountWindow'));
            closePeriod(catalog.chart, bank.ledger);
            lend(bank, -$(x.back));
            beginBorrowingMonth(catalog, bank, openPeriod(bank.ledger));
            if (borrowedMoney(bank) > 0) seen.owing += 1;
          }
          const run = judge(bank, limits, $(x.minimum), waterfall), idle = run.after(0), end = run.after(run.capacity);
          const { near } = run;
          if (run.capacity > 0) {
            if (idle.floor >= 0) expect(end.floor).toBeGreaterThan(-near);
            if (idle.cap >= 0) expect(end.cap).toBeGreaterThan(-near);
            if (run.held) seen[run.held === 'liquidity' ? 'floor' : 'cap'] += 1;
            if (end.pledged) seen.pledged += 1;
          }
          // The most that stays inside both, by search: what is allowed is never short of it by a thousandth of assets.
          const inside = (amount: number) => { const one = run.after(amount); return one.floor >= 0 && one.cap >= 0 && !one.spent; };
          if (run.held && idle.floor >= 0 && idle.cap >= 0 && !idle.spent && inside(Math.max(0, run.capacity - near))) {
            let low = Math.max(0, run.capacity - near), high = Math.max(low, Math.floor(run.money));
            for (let k = 0; k < 14; k++) { const middle = Math.floor((low + high) / 2); if (inside(middle)) low = middle; else high = middle; }
            gap = Math.max(gap, (low - run.capacity) / run.mix.totalAssets);
          }
        },
      ),
      { numRuns: 150 },
    );
    expect(gap).toBeLessThan(1e-3);
    for (const [what, many] of Object.entries(seen)) expect(many, what).toBeGreaterThan(10);
  }, 20_000);

  it('foresees all that the month’s funding would raise, whoever will lend to the bank and in whatever order', () => {
    // Asked for more than it could ever raise, the funding step takes every step as far as it goes: the walk must come to the same, source by source.
    const dollars = (most: number) => fc.integer({ min: 0, max: most }), some = <T>(...of: T[]) => fc.constantFrom(...of);
    const seen = { run: 0, late: 0, shut: 0, facility: 0, barred: 0, soldAlready: 0, weakMember: 0, atLimit: 0, lentOut: 0, owing: 0, lentAll: 0 };
    const brokered = catalog.certificates[catalog.brokeredCertificate]?.product ?? -1;
    fc.assert(
      fc.property(
        fc.record({
          order: fc.shuffledSubarray([...FUNDING_STEPS], { minLength: 1 }), member: fc.boolean(), mortgages: some(0, 5_000_000, 60_000_000), notes: dollars(16_000_000), toMaturity: dollars(8_000_000), pools: dollars(9_000_000), bonds: some(0, 0, 4_000_000), bondsHeld: some(0, 0, 9_000_000), minimum: dollars(3_000_000),
          category: some<FundingStanding['category']>('wellCapitalized', 'wellCapitalized', 'adequatelyCapitalized', 'undercapitalized', 'criticallyUndercapitalized'), marketStress: some(0, 0.5, 1), run: some(false, false, true), windowInTime: some(1, 0.25), facility: fc.boolean(),
          barred: fc.boolean(), soldAlready: some(0, 1_000_000, 4_000_000), lentOut: some(0, 6_000_000), wound: dollars(20_000_000), back: dollars(10_000_000), owing: fc.boolean(),
        }),
        (x) => {
          const standing: FundingStanding = { category: x.category, marketStress: x.marketStress, run: x.run, windowInTime: x.windowInTime, facility: x.facility }, waterfall = steps(...x.order), uses = (step: FundingStep) => x.order.includes(step);
          const bank = made(x.member, 0, [['ust_note', 'afs', 36, x.notes], ['ust_note', 'htm', 60, x.toMaturity], ['agency_mbs_30', 'afs', 360, x.pools], ['corp_ig', 'afs', 60, x.bonds], ['corp_ig', 'htm', 60, x.bondsHeld]]), { grid } = bank.loans, book = bank.borrowings;
          grid.balance[loan('res_1st_fixed30') * grid.tiers * grid.buckets] = $(x.mortgages);
          if (x.owing) {
            lend(bank, cashBalance(catalog, bank) + $(x.wound));
            fund(bank, 0, steps('fedFunds', 'homeLoanBankOvernight', 'repurchase', 'discountWindow'));
            closePeriod(catalog.chart, bank.ledger);
            lend(bank, -$(x.back));
          }
          const period = openPeriod(bank.ledger);
          beginBorrowingMonth(catalog, bank, period);
          bank.deposits.inflow.fill(0);
          bank.deposits.inflow[brokered] = $(x.soldAlready);
          const lentOut = money.cents(Math.min(Math.max(0, cashBalance(catalog, bank)), $(x.lentOut)));
          if (lentOut > 0) post(catalog.chart, bank.ledger, { period, phase: 'funding', source: 'test.lentOut', lines: [debit(catalog.roles.fedFundsSold, lentOut), credit(catalog.roles.cash, lentOut)] });
          book.fedFundsSold = lentOut;
          // Capital that bars it from brokers, or none reported yet.
          if (x.barred) bank.capital = { category: 'undercapitalized', wellCapitalized: false } as unknown as PlayerBank['capital'];
          const owed = bank.borrowed, term = termAdvances(book).owed, assets = totalAssets(catalog, bank.ledger.balances), asked = $(500_000_000);
          // A bank that lends all it is told it may, no limit of the board's in the way, ends the month's funding with its cash at the minimum: as near as the parts its
          // capacity leaves out, which are the stock the Home Loan Bank has a borrower buy, the month's interest, and a lot of an advance for a term.
          const told = lendingCapacity(catalog, bank, rates, $(x.minimum), standing, waterfall);
          if (told > 0) {
            const lender = structuredClone(bank), before = bank.borrowed + book.overnightAdvances + book.repurchase + book.discountWindow;
            lend(lender, told);
            const { shortfall } = fundBank(catalog, lender, period, rates, standing, { ...houseFundingPlan(catalog, $(x.minimum)), steps: waterfall }), end = lender.borrowings, advances = end.overnightAdvances + termAdvances(end).owed;
            const interest = ((before + lender.borrowed + advances + end.repurchase + end.discountWindow + term) * 0.1) / 24;
            expect(shortfall, `told ${String(told)}`).toBeLessThanOrEqual(bankConfig.borrowing.homeLoanBank.activityStockShareOfAdvances * advances + interest + $(liquidity.waterfall.lot));
            seen.lentAll += 1;
          }
          const { inHand, draws } = fundingAhead(catalog, bank, rates, $(x.minimum), standing, waterfall, holdingsOf(catalog, bank, rates, x.facility));
          lend(bank, asked);
          const result = fundBank(catalog, bank, period, rates, standing, { ...houseFundingPlan(catalog, $(x.minimum)), steps: waterfall });
          // Whole lots, and the month's interest, which leaves the assets a line is a share of that much smaller.
          const total = (of: (draw: (typeof draws)[number]) => number) => draws.reduce((sum, draw) => sum + of(draw), 0), near = 1e-3 * assets;
          const borrowed = bank.borrowed + book.overnightAdvances + termAdvances(book).owed - term + book.repurchase + book.discountWindow + result.certificatesSold;
          expect(Math.abs(total((draw) => draw.adds) - borrowed), 'borrowed').toBeLessThan(near);
          expect(Math.abs(total((draw) => (draw.adds === 0 ? draw.raises : 0)) - result.soldProceeds), 'sold').toBeLessThan(near);
          expect(Math.abs(asked - inHand - total((draw) => draw.raises) - result.shortfall), 'left short').toBeLessThan(near);
          const window = uses('discountWindow') && x.notes + x.toMaturity + x.pools + x.bonds + x.bondsHeld > 0, brokers = uses('brokered') && !x.run, lender = x.member && (uses('homeLoanBankOvernight') || uses('homeLoanBankTerm'));
          const weak = x.category !== 'wellCapitalized' && x.category !== 'adequatelyCapitalized';
          const cases = { run: x.run && (uses('fedFunds') || uses('brokered')), late: window && x.windowInTime < 1 && !weak, shut: window && x.category === 'criticallyUndercapitalized', facility: window && x.facility && !weak, barred: brokers && x.barred, soldAlready: brokers && !x.barred && x.soldAlready > 0, weakMember: lender && weak, atLimit: lender && !weak && x.mortgages === 60_000_000, lentOut: lentOut > 0, owing: owed > 0 && uses('fedFunds') };
          for (const [what, met] of Object.entries(cases)) if (met) seen[what as keyof typeof seen] += 1;
        },
      ),
      { numRuns: 400 },
    );
    for (const [what, many] of Object.entries(seen)) expect(many, what).toBeGreaterThan(10);
  }, 20_000);
});

describe('funding in a game', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true });
  /** A bank that burns its cash, for the tests of what it turns to when cash runs short. */
  const costly = createEngine(COSTLY, { checkInvariants: true });
  const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'FUND-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, ...over });
  const refused = (game: GameState, patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);
  const played = (months: number, over: Partial<NewGameSetup> = {}): GameState => {
    const game = engine.newGame(setup(over));
    if (months > 0) engine.advance(game, { target: { months }, stopOn: [] });
    return game;
  };

  it('opens outside the Home Loan Bank, with the house’s waterfall, limits and use of spare cash', () => {
    const game = engine.newGame(setup());
    expect(game.settings).toMatchObject({ homeLoanBank: false, spareCash: liquidity.spareCash.house, advanceOrders: [], fundingTerms: { advanceMonths: 3, brokeredMonths: 3 } });
    expect(game.settings.waterfall).toEqual(liquidity.waterfall.steps.map((entry) => ({ step: entry.id, use: entry.use })));
    expect(game.settings.liquidityLimits).toEqual(Object.fromEntries(LIQUIDITY_LIMITS.map((limit) => [limit, liquidity.limits[limit].house])));
    const view = engine.funding(game);
    expect(view.homeLoanBank).toMatchObject({ member: false, joining: false, open: true, term: 0, overnight: 0 });
    expect(view.waterfall.map((step) => step.id)).toEqual(liquidity.waterfall.steps.map((entry) => entry.id));
    expect(view.waterfall.find((step) => step.id === 'homeLoanBankOvernight')).toMatchObject({ closed: 'notMember', room: 0 });
    expect(view.limits.every((limit) => !limit.breached)).toBe(true);
  });

  it('shows the plan in force for the coming month: the player’s own by hand, the bank’s usual one under a department head', () => {
    const game = played(1);
    const reversed = [...houseWaterfall(catalog)].reverse();
    expect(refused(game, { modes: { funding: 'manual' }, waterfall: reversed, fundingTerms: { advanceMonths: 12 }, minimumCashShareOfDeposits: 0.1 })).toEqual([]);
    const own = engine.funding(game);
    expect(own.waterfall.map((step) => step.id)).toEqual(reversed.map((entry) => entry.step));
    expect(own.terms.advanceMonths).toBe(12);
    // Handed to the treasurer, the screens show what the treasurer runs; the player's own plan is kept in the settings.
    expect(refused(game, { modes: { funding: 'delegated' } })).toEqual([]);
    const handed = engine.funding(game);
    expect(handed.waterfall.map((step) => step.id)).toEqual(houseWaterfall(catalog).map((entry) => entry.step));
    expect(handed.terms.advanceMonths).toBe(liquidity.waterfall.advanceMonths);
    expect(handed.minimumCash).toBeLessThan(own.minimumCash);
    expect(game.settings.waterfall).toEqual(reversed);
  });

  it('checks a change to funding', () => {
    const game = played(1);
    expect(refused(game, { waterfall: [{ step: 'fedFunds', use: true }] })).toEqual(['waterfall: unknown']);
    expect(refused(game, { waterfall: houseWaterfall(catalog).map((entry) => ({ ...entry, step: 'fedFunds' as const })) })).toEqual(['waterfall: unknown']);
    expect(refused(game, { advanceOrders: [{ amount: $(1_000_000), termMonths: 12 }] })).toEqual(['advanceOrders.0: notAllowed']);
    expect(refused(game, { homeLoanBank: true, advanceOrders: [{ amount: $(1_000_000), termMonths: 0 }, { amount: 0.5, termMonths: 12 }] })).toEqual(['advanceOrders.0.termMonths: outOfRange', 'advanceOrders.1.amount: notWholeNumber']);
    expect(refused(game, { fundingTerms: { advanceMonths: 500, brokeredMonths: 1 } })).toEqual(['fundingTerms.advanceMonths: outOfRange', 'fundingTerms.brokeredMonths: outOfRange']);
    expect(refused(game, { spareCash: 'mattress' as never })).toEqual(['spareCash: unknown']);
    expect(refused(game, { liquidityLimits: { liquidity: 0.9, survivalDays: 45, nothing: 1 } as never })).toEqual(['liquidityLimits.liquidity: outOfRange', 'liquidityLimits.nothing: unknown']);
    // Nothing of a refused patch is kept.
    expect(game.settings.liquidityLimits.survivalDays).toBe(liquidity.limits.survivalDays.house);
    // A bank short of capital does not join; a member does not leave.
    const sound = game.bank.capital as NonNullable<PlayerBank['capital']>;
    game.bank.capital = { ...sound, wellCapitalized: false, category: 'undercapitalized' };
    expect(refused(game, { homeLoanBank: true })).toEqual(['homeLoanBank: undercapitalized']);
    game.bank.capital = sound;
    expect(refused(game, { homeLoanBank: true, waterfall: [...houseWaterfall(catalog)].reverse(), spareCash: 'fedFundsSold', liquidityLimits: { survivalDays: 45 }, fundingTerms: { advanceMonths: 12 } })).toEqual([]);
    // Membership is an application, decided in its months (10 §7).
    const filed = engine.advanceMonth(game);
    expect(game.bank.borrowings.member).toBe(false);
    expect(filed.changes.filter((change) => change.area === 'funding' && change.kind === 'setting').map((change) => change.control).sort()).toEqual(['homeLoanBank', 'liquidityLimit.survivalDays', 'spareCash', 'waterfall.advanceMonths', 'waterfall.order']);
    expect(filed.changes.find((change) => change.control === 'application.applied.homeLoanBank')).toMatchObject({ kind: 'action', mode: 'manual', to: bankConfig.applications.kinds.homeLoanBank.months });
    engine.advance(game, { target: { months: bankConfig.applications.kinds.homeLoanBank.months }, stopOn: [] });
    expect(game.bank.borrowings.member).toBe(true);
    expect(refused(game, { homeLoanBank: false })).toEqual(['homeLoanBank: notAllowed']);
    expect(monthChangeList(game).find((change) => change.control === 'funding.joinedHomeLoanBank')).toMatchObject({ kind: 'action', mode: 'manual', to: game.bank.borrowings.membershipStock });
  });

  it('takes the advances a member asks for, as far as its collateral goes', () => {
    // A new bank has nothing to pledge: its first order is refused whole.
    const game = engine.newGame(setup());
    expect(refused(game, { homeLoanBank: true, advanceOrders: [{ amount: $(5_000_000), termMonths: 24 }] })).toEqual([]);
    const first = engine.advanceMonth(game);
    expect(first.alerts.find((alert) => alert.kind === 'advanceRefused')).toMatchObject({ amount: $(5_000_000) });
    expect(game.settings.advanceOrders).toEqual([]);
    engine.advance(game, { target: { months: 23 }, stopOn: [] });
    const room = engine.funding(game).homeLoanBank.room;
    expect(room).toBeGreaterThan(2_000_000);
    expect(refused(game, { advanceOrders: [{ amount: $(2_000_000), termMonths: 24 }] })).toEqual([]);
    expect(engine.funding(game).homeLoanBank.queued).toEqual([{ amount: 2_000_000, termMonths: 24 }]);
    const turn = engine.advanceMonth(game);
    expect(turn.alerts.map((alert) => alert.kind)).not.toContain('advanceRefused');
    expect(turn.changes.find((change) => change.control === 'funding.advanceTaken')).toMatchObject({ mode: 'manual', to: $(2_000_000) });
    const view = engine.funding(game);
    expect(view.homeLoanBank).toMatchObject({ member: true, term: 2_000_000, takenLastMonth: 2_000_000 });
    // Due in twenty-four months: the last of the months listed.
    expect(view.homeLoanBank.due).toHaveLength(24);
    expect(view.homeLoanBank.due[23]).toBe(2_000_000);
    expect(view.homeLoanBank.activityStock).toBeGreaterThanOrEqual(90_000);
    expect(turn.summary.borrowed).toBeGreaterThanOrEqual($(2_000_000));
    expect(view.borrowed).toBe(turn.summary.borrowed / 100);
    // The game saves and opens as it is, and can be played and forecast from there.
    const loaded = engine.load(engine.save(game));
    expect(loaded).toEqual(game);
    expect(engine.forecast(loaded, { months: 12 }).months).toHaveLength(12);
    engine.advance(game, { target: { months: 30 }, stopOn: [] });
    engine.advance(loaded, { target: { months: 30 }, stopOn: [] });
    expect(engine.hash(loaded)).toBe(engine.hash(game));
    expect(engine.funding(game).homeLoanBank.term).toBe(0);
  });

  it('borrows against securities held to maturity where it once failed for want of cash', () => {
    const game = costly.newGame(setup({ style: 'handsOn', countyDeposits: 50_000_000 }));
    // With its lines and the discount window to turn to; as a bank opens, brokered certificates come before the window.
    expect(costly.submitDecisions(game, { orders: [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 120, amount: $(28_400_000) }], waterfall: steps('fedFunds', 'discountWindow') }).issues).toEqual([]);
    const recap = costly.advance(game, { target: { months: 36 }, stopOn: [] });
    expect(game.status).toBe('active');
    const kinds = new Set(recap.turns.flatMap((turn) => turn.alerts.map((alert) => alert.kind)));
    expect(kinds.has('discountWindowUsed')).toBe(true);
    expect(kinds.has('securitiesSoldForCash')).toBe(false);
    const view = costly.funding(game);
    expect(view.discountWindow.owed).toBeGreaterThan(1_000_000);
    expect(recap.end.borrowed).toBeGreaterThanOrEqual($(view.discountWindow.owed));
    expect(view.collateral.short).toBe(0);
    expect(view.collateral.forDiscountWindow).toBeGreaterThan(view.discountWindow.owed);
  });

  it('tells of a limit in the month the bank goes outside it, and not again while it stays there', () => {
    const game = engine.newGame(setup());
    // Run by hand, so that it goes outside: by policy the bank lends no further than the limit leaves, and since the review of Phase 9 that keeps it inside.
    expect(refused(game, { modes: { funding: 'manual' }, liquidityLimits: { liquidity: 0.6 } })).toEqual([]);
    let told = 0;
    let entered = 0;
    let monthsOutside = 0;
    let outside = false;
    for (let m = 0; m < 48; m++) {
      const turn = engine.advanceMonth(game);
      const now = engine.funding(game).limits.find((limit) => limit.id === 'liquidity')?.breached ?? false;
      const alerts = turn.alerts.filter((alert) => alert.kind === 'liquidityLimitBreached' && alert.limit === 'liquidity');
      told += alerts.length;
      if (now && !outside) {
        entered += 1;
        expect(alerts[0]?.ratio).toBeLessThan(0.6);
      }
      if (now) monthsOutside += 1;
      outside = now;
    }
    expect(entered).toBeGreaterThan(0);
    expect(told).toBe(entered);
    // It stayed outside for months it was not told of again.
    expect(monthsOutside).toBeGreaterThan(entered);
  });
});
