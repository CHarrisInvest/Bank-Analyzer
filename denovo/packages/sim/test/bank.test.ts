import { bankConfig, loanProducts, tiersConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accrueCashInterest,
  accrueDepositInterest,
  accrueLoanInterest,
  accrueSecuritiesInterest,
  applyDepositFlows,
  uninsuredDeposits,
  balanceSheet,
  beginBankMonth,
  beginDepositMonth,
  beginLoanMonth,
  beginSecuritiesMonth,
  benchmarkRate,
  buildCatalog,
  bulletPrice,
  buySecurities,
  capitalize,
  cashBalance,
  assessLoans,
  runOffLoans,
  LATE_SLOTS,
  LATE,
  chargeOffLoans,
  createLossRates,
  checkBank,
  closePeriod,
  createDepositPlan,
  createLoanPlan,
  createPlayerBank,
  credit,
  debit,
  incomeStatement,
  ledgerBalance,
  loanBalances,
  loanParams,
  marketDepositRate,
  marketRatesFromMacro,
  markSecurities,
  money,
  originateLoans,
  planDeposits,
  planLoans,
  post,
  provideForLoans,
  rampFactor,
  securitiesCost,
  sellSecurities,
  treasuryYield,
  unrealizedGain,
  type MarketRates,
  type PlayerBank,
} from '../src/index';


const catalog = buildCatalog(bankConfig);
const $ = money.fromDollars;

const june2026: MarketRates = marketRatesFromMacro({
  fedFundsEffective: 0.0363,
  interestOnReserves: 0.0365,
  sofr: 0.0363,
  primeRate: 0.0675,
  mortgage30y: 0.0649,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0411,
  treasury5y: 0.0421,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
});
const shifted = (rates: MarketRates, by: number): MarketRates => ({ ...rates, curveYields: rates.curveYields.map((y) => y + by) });

function newBank(): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
}

interface Script {
  rates?: (month: number) => MarketRates;
  /** Added to the market rate on every interest-bearing deposit product. */
  depositPremium?: number;
  pricingLevel?: number;
  standardsLevel?: number;
  /** Share of cash above $2M put into 3-year Treasury notes, available for sale, each month. */
  invest?: number;
}

const loanPlan = createLoanPlan(catalog);
const depositPlan = createDepositPlan(catalog);

/** One month in the engine's phase order, as the month loop will run it. */
function runMonth(bank: PlayerBank, month: number, script: Script = {}): void {
  const rates = script.rates?.(month) ?? june2026;
  const market = { countyDeposits: 2_000_000_000, monthsOpen: month };
  const { ledger, loans, deposits, securities } = bank;
  const params = loanParams(catalog, rates);
  const levels = (level: number) => catalog.loans.map(() => level);

  beginBankMonth(catalog, bank);
  catalog.deposits.forEach((p, i) => (deposits.rate[i] = p.type === 'nib' ? 0 : Math.max(0, marketDepositRate(catalog, rates, i) + (script.depositPremium ?? 0))));
  planDeposits(catalog, deposits, rates, market, depositPlan);
  planLoans(catalog, rates, market, { pricingLevel: levels(script.pricingLevel ?? 3), standardsLevel: levels(script.standardsLevel ?? 3) }, loanPlan);

  beginLoanMonth(catalog, loans, ledger, month, month % 3 === 0, params);
  beginDepositMonth(catalog, deposits, ledger, month, depositPlan.renewalShare);
  beginSecuritiesMonth(catalog, securities, ledger, month);
  applyDepositFlows(catalog, deposits, ledger, month, depositPlan.inflow, depositPlan.outflow);
  originateLoans(catalog, loans, ledger, month, loanPlan.volume, loanPlan.coupon, loanPlan.spread);
  runOffLoans(catalog, loans, ledger, month, params);
  const spare = cashBalance(catalog, bank) - $(2_000_000);
  if (script.invest && spare > 0) {
    buySecurities(catalog, securities, ledger, month, rates, { classIndex: 1, designation: 'afs', maturityMonths: 36, amount: Math.round(spare * script.invest) });
  }
  chargeOffLoans(catalog, loans, ledger, month);
  provideForLoans(catalog, loans, ledger, month);
  markSecurities(catalog, securities, ledger, month, rates);
  accrueLoanInterest(catalog, loans, ledger, month);
  accrueDepositInterest(catalog, deposits, ledger, month);
  accrueSecuritiesInterest(catalog, securities, ledger, month);
  accrueCashInterest(catalog, bank, month, rates.iorb);
  closePeriod(catalog.chart, ledger);
  const failures = checkBank(catalog, bank);
  if (failures.length > 0) throw new Error(`month ${month}:\n${failures.join('\n')}`);
}

describe('catalog and market rates', () => {
  it('resolves the shipped products', () => {
    // The three products of Phase 1 keep their places; the rest of the catalog follows them (07_lending_and_credit.md §1).
    expect(catalog.loans.slice(0, 3).map((p) => p.id)).toEqual(['auto_direct', 'ci_term', 'res_1st_fixed30']);
    expect(catalog.loans).toHaveLength(39);
    // Every product lends from an account of its own and has its sentence for the player.
    expect(new Set(catalog.loans.map((p) => p.ledger.balance)).size).toBe(39);
    expect(catalog.loans.every((p) => p.description.endsWith('.'))).toBe(true);
    // A guarantee lowers the weight of the share it covers: three quarters of an SBA loan at 20%.
    expect(catalog.loanRiskWeight[catalog.loans.findIndex((p) => p.id === 'sba_7a')]).toBeCloseTo(0.75 * 0.2 + 0.25, 12);
    expect(catalog.loanRiskWeight[catalog.loans.findIndex((p) => p.id === 'land_development')]).toBe(1.5);
    // A ten-year balloon falls due as its vintage leaves the forty quarters the bank keeps; a home equity line draws for all forty.
    expect(catalog.loanRules.balloonQuarter[catalog.loans.findIndex((p) => p.id === 'multifamily')]).toBe(40);
    expect(catalog.loanInterestOnlyQuarters[catalog.loans.findIndex((p) => p.id === 'heloc')]).toBe(40);
    expect(catalog.timeDeposits.map((i) => catalog.deposits[i]?.termMonths)).toEqual([3, 6, 12, 18, 24, 36, 60, 36, 60, 60, 60]);
    // Deposit segments: the markets' seven and one of no county; the share of each kind's money over the insurance limit is appendix B's.
    expect(catalog.depositSegments.map((segment) => segment.id)).toEqual(['consumerTransaction', 'consumerSavings', 'consumerTime', 'smallBusiness', 'commercial', 'publicFunds', 'highBalanceWealth', 'wholesale']);
    expect(catalog.marketSegments).toBe(7);
    const insured = { consumerTransaction: 0.95, consumerSavings: 0.92, consumerTime: 0.85, smallBusiness: 0.7, commercial: 0.2, highBalanceWealth: 0.65, wholesale: 1 };
    catalog.depositSegments.forEach((segment, s) => {
      const target = insured[segment.id as keyof typeof insured];
      if (target !== undefined) expect(1 - (catalog.uninsuredShare[s] as number)).toBeCloseTo(target, 2);
    });
    expect(catalog.uninsuredShare[5]).toBeGreaterThan(0.9);
    // Every product is for some kind of depositor, and its unknown owners are shared among those kinds.
    catalog.deposits.forEach((_, i) => expect(Array.from(catalog.depositSplit.subarray(i * 8, i * 8 + 8)).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12));
    expect(catalog.ladderOf.filter((l) => l < 0).length).toBe(15);
    expect(catalog.loanSmm[0]).toBe(0.018);
    expect(catalog.loanSmm[2]).toBeCloseTo(1 - Math.pow(0.94, 1 / 12), 12);
  });

  it('refuses deposit products and segments that do not fit together', () => {
    const products = bankConfig.depositProducts;
    const withProduct = (change: (p: (typeof products)[number]) => (typeof products)[number]) => ({ ...bankConfig, depositProducts: products.map((p) => (p.id === 'savings' ? change(p) : p)) });
    expect(() => buildCatalog(withProduct((p) => ({ ...p, segments: ['yachtOwners'] })))).toThrow(/savings: customers\/segments.json has no segment "yachtOwners"/);
    expect(() => buildCatalog(withProduct((p) => ({ ...p, offered: { through: 'funding' } })))).toThrow(/a bank cannot open with savings/);
    expect(() => buildCatalog({ ...bankConfig, segments: { ...bankConfig.segments, deposits: bankConfig.segments.deposits.slice(1) } })).toThrow(/must be those of markets\/dynamics.json, in its order/);
    expect(() => buildCatalog({ ...bankConfig, standin: { ...bankConfig.standin, deposits: { ...bankConfig.standin.deposits, mix: { ...bankConfig.standin.deposits.mix, savings: 0.2 } } } })).toThrow(/deposit mix of the products a new bank can open with adds to/);
  });

  it('refuses a product whose account is not in the chart', () => {
    const broken = { ...catalog.config, loanProducts: [{ ...(loanProducts[0] as (typeof loanProducts)[number]), ledger: { balance: '14', interestIncome: '4130' } }] };
    expect(() => buildCatalog(broken)).toThrow(/auto_direct: account 14 is not a postable account/);
  });

  it('reads the Treasury curve between and beyond its points', () => {
    expect(treasuryYield(june2026, 1)).toBe(0.0381);
    expect(treasuryYield(june2026, 24)).toBe(0.0411);
    expect(treasuryYield(june2026, 36)).toBeCloseTo(0.0411 + (0.0421 - 0.0411) / 3, 12);
    expect(treasuryYield(june2026, 480)).toBe(0.0495);
    expect(benchmarkRate(june2026, 'ust3y')).toBe(treasuryYield(june2026, 36));
    expect(benchmarkRate(june2026, 'prime')).toBe(0.0675);
    expect(() => marketRatesFromMacro({ fedFundsEffective: 0.03 })).toThrow(/interestOnReserves is missing/);
  });
});

describe('formulas', () => {
  it('prices a bond at par when its coupon is the market yield, and as its discounted payments otherwise', () => {
    expect(bulletPrice(0.04, 0.04, 36)).toBeCloseTo(1, 12);
    expect(bulletPrice(0.04, 0.05, 36)).toBeLessThan(1);
    expect(bulletPrice(0.04, 0.03, 36)).toBeGreaterThan(1);
    expect(bulletPrice(0.04, 0.09, 0)).toBe(1);
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.15, noNaN: true }), fc.double({ min: 0.0001, max: 0.15, noNaN: true }), fc.integer({ min: 1, max: 120 }), (coupon, y, months) => {
        let value = 0;
        for (let t = 1; t <= months; t++) value += (coupon / 12 + (t === months ? 1 : 0)) / Math.pow(1 + y / 12, t);
        expect(bulletPrice(coupon, y, months)).toBeCloseTo(value, 9);
      }),
    );
  });
});

describe('demand stand-in', () => {
  it('ramps up from opening', () => {
    expect(rampFactor(0, 18)).toBeCloseTo(1 / 18, 12);
    expect(rampFactor(17, 18)).toBe(1);
    expect(rampFactor(60, 18)).toBe(1);
  });

  it('brings in more deposits, and keeps more of them, when the bank pays above the market', () => {
    const totals = (premium: number) => {
      const bank = newBank();
      for (let m = 0; m < 24; m++) runMonth(bank, m, { depositPremium: premium });
      return balanceSheet(catalog.chart, bank.ledger, 23).totalLiabilities;
    };
    const below = totals(-0.005);
    const atMarket = totals(0);
    const above = totals(0.005);
    expect(below).toBeLessThan(atMarket);
    expect(atMarket).toBeLessThan(above);
  });

  it('lends more at aggressive pricing and loose standards, at lower coupons and to weaker tiers', () => {
    const market = { countyDeposits: 2_000_000_000, monthsOpen: 30 };
    const plan = (pricing: number, standards: number) => {
      const p = createLoanPlan(catalog);
      planLoans(catalog, june2026, market, { pricingLevel: catalog.loans.map(() => pricing), standardsLevel: catalog.loans.map(() => standards) }, p);
      return p;
    };
    const sum = (a: Float64Array) => a.reduce((x, y) => x + y, 0);
    const base = plan(3, 3);
    expect(sum(plan(1, 3).volume)).toBeGreaterThan(sum(base.volume));
    expect(sum(plan(5, 3).volume)).toBeLessThan(sum(base.volume));
    expect(plan(1, 3).coupon[2]).toBeLessThan(base.coupon[2] as number);
    expect(sum(plan(3, 1).volume)).toBeGreaterThan(sum(base.volume));
    const weakShare = (p: { volume: Float64Array }) => (p.volume[4] as number) / (p.volume[0] as number);
    expect(weakShare(plan(3, 1))).toBeGreaterThan(weakShare(base));
    // Auto, middle tier, market pricing: the 3-year Treasury plus the product's spread.
    expect(base.coupon[2]).toBeCloseTo(treasuryYield(june2026, 36) + 0.02, 12);
    expect(base.coupon[4]).toBeCloseTo((base.coupon[2] as number) + 0.055, 12);
    // The stand-in draws applications only for the products it was written for.
    expect(sum(base.volume.subarray(3 * catalog.tiers))).toBe(0);
    expect(() => planLoans(catalog, june2026, market, { pricingLevel: catalog.loans.map((_, i) => (i === 0 ? 0 : 3)), standardsLevel: catalog.loans.map(() => 3) }, createLoanPlan(catalog))).toThrow(RangeError);
  });
});

describe('a bank over ten years', () => {
  it('keeps every book tied to the ledger, to the cent, every month', () => {
    const bank = newBank();
    for (let m = 0; m < 120; m++) runMonth(bank, m, { invest: 0.5 });
    const sheet = balanceSheet(catalog.chart, bank.ledger, 119);
    expect(sheet.totalAssets).toBe(sheet.totalLiabilities + sheet.totalEquity);
    expect(sheet.totalAssets).toBeGreaterThan($(100_000_000));
    expect(cashBalance(catalog, bank)).toBeGreaterThan(0);

    // Loans in the ledger are the cohorts, product by product.
    const balances = new Float64Array(catalog.loans.length);
    loanBalances(bank.loans, balances);
    catalog.loans.forEach((p, i) => expect(ledgerBalance(catalog, bank.ledger, p.ledger.balance)).toBe(balances[i]));
    expect(balances.subarray(0, 3).every((b) => b > 0)).toBe(true);
    // The oldest vintages have merged into the seasoned bucket of the 30-year mortgage.
    const mortgageRow = (2 * catalog.tiers + 2) * bank.loans.grid.buckets;
    expect(bank.loans.grid.balance[mortgageRow + bank.loans.grid.buckets - 2]).toBeGreaterThan(0);

    const year10 = incomeStatement(catalog.chart, bank.ledger, 108, 119).totals;
    expect(year10.interestIncome).toBeGreaterThan(year10.interestExpense);
    expect(year10.provision).toBeGreaterThan(0);
    // Allowance sits between half a percent and three percent of loans.
    const loansTotal = balances.reduce((a, b) => a + b, 0);
    const allowance = -ledgerBalance(catalog, bank.ledger, catalog.roles.allowance);
    expect(allowance / loansTotal).toBeGreaterThan(0.005);
    expect(allowance / loansTotal).toBeLessThan(0.03);
  });

  it('gives the same books from the same script', () => {
    const run = () => {
      const bank = newBank();
      for (let m = 0; m < 36; m++) runMonth(bank, m, { invest: 0.5, depositPremium: 0.002 });
      return bank;
    };
    const a = run();
    const b = run();
    expect(Array.from(a.ledger.balances)).toEqual(Array.from(b.ledger.balances));
    expect(Array.from(a.loans.grid.balance)).toEqual(Array.from(b.loans.grid.balance));
    expect(Array.from(a.loans.grid.coupon)).toEqual(Array.from(b.loans.grid.coupon));
    expect(a.ledger.journal.length).toBe(b.ledger.journal.length);
  });

  it('runs a month well inside the budget', () => {
    const bank = newBank();
    for (let m = 0; m < 12; m++) runMonth(bank, m, { invest: 0.5 });
    const start = performance.now();
    for (let m = 12; m < 132; m++) runMonth(bank, m, { invest: 0.5 });
    expect((performance.now() - start) / 120).toBeLessThan(100);
  });
});

describe('loans', () => {
  it('books a loan net of its fee, then collects principal and interest', () => {
    const bank = newBank();
    const params = loanParams(catalog, june2026);
    const volume = new Float64Array(catalog.loans.length * catalog.tiers);
    const coupon = new Float64Array(volume.length);
    const mortgage = 2 * catalog.tiers + 2;
    volume[mortgage] = $(1_000_000);
    coupon[mortgage] = 0.06;
    const cash = () => cashBalance(catalog, bank);
    const opening = cash();

    beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, params);
    originateLoans(catalog, bank.loans, bank.ledger, 0, volume, coupon, new Float64Array(volume.length));
    // 0.75% origination fee is kept back from the cash lent, and is not income yet.
    expect(opening - cash()).toBe($(992_500));
    expect(bank.loans.deferredFees[2]).toBe($(7_500));
    expect(-ledgerBalance(catalog, bank.ledger, catalog.roles.deferredLoanFees)).toBe($(7_500));
    runOffLoans(catalog, bank.loans, bank.ledger, 0, params);
    expect(opening - cash()).toBe($(992_500)); // no payment in the month a loan is booked
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 0);
    // Half a month of interest on a loan booked during the month: 1,000,000 × 6% / 12 / 2.
    expect(bank.loans.accrued[2]).toBe($(2_500));
    closePeriod(catalog.chart, bank.ledger);
    // A fee waits a month, as its loan does.
    expect(incomeStatement(catalog.chart, bank.ledger, 0, 0).totals.interestIncome).toBe($(2_500));

    const before = cash();
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    expect(cash() - before).toBe($(2_500)); // last month's interest arrives
    runOffLoans(catalog, bank.loans, bank.ledger, 1, params);
    const scheduled = bank.loans.flows.scheduled[2] as number;
    const prepaid = bank.loans.flows.prepaid[2] as number;
    // First payment of a 30-year loan at 6%: 5,995.51 less 5,000.00 of interest.
    expect(scheduled).toBe($(995.51));
    expect(prepaid).toBe(Math.round(($(1_000_000) - scheduled) * (catalog.loanSmm[2] as number)));
    expect(ledgerBalance(catalog, bank.ledger, '1410')).toBe($(1_000_000) - scheduled - prepaid);
    expect(checkBank(catalog, bank)).toEqual([]);
    // The fee is earned with the loan: a month's share of the 360 months it has left, and the fee of what was paid off early.
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 1);
    const owed = $(1_000_000) - scheduled - prepaid;
    const earned = Math.round($(7_500) * (owed / (owed * 359) + prepaid / $(1_000_000)));
    expect($(7_500) - (bank.loans.deferredFees[2] as number)).toBe(earned);
    expect(earned).toBeGreaterThan($(7_500 / 360));
    expect(checkBank(catalog, bank)).toEqual([]);
    // A loan paid off whole brings the rest of its fee into income.
    bank.loans.grid.balance.fill(0);
    post(catalog.chart, bank.ledger, { period: 1, phase: 'runoff', source: 'test.paidOff', lines: [credit('1410', money.cents(owed)), debit(catalog.roles.cash, money.cents(owed))] });
    bank.loans.flows.prepaid[2] = owed;
    closePeriod(catalog.chart, bank.ledger);
    beginLoanMonth(catalog, bank.loans, bank.ledger, 2, false, params);
    bank.loans.flows.prepaid[2] = owed;
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 2);
    expect(bank.loans.deferredFees[2]).toBe(0);
    expect(checkBank(catalog, bank)).toEqual([]);
  });

  it('follows loans from a missed payment to a charge-off, against an allowance for their whole lives', () => {
    const bank = newBank();
    const params = loanParams(catalog, june2026);
    const volume = new Float64Array(catalog.loans.length * catalog.tiers);
    const coupon = new Float64Array(volume.length).fill(0.08);
    const lent = $(2_000_000);
    volume[4] = lent; // auto, weakest tier
    beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, params);
    originateLoans(catalog, bank.loans, bank.ledger, 0, volume, coupon, new Float64Array(volume.length));
    chargeOffLoans(catalog, bank.loans, bank.ledger, 0);
    // A loan made this month has had no time to miss a payment.
    expect(bank.loans.chargedOff[0]).toBe(0);
    expect(Array.from(bank.loans.grid.late ?? []).every((amount) => amount === 0)).toBe(true);
    provideForLoans(catalog, bank.loans, bank.ledger, 0);
    const day1 = bank.loans.allowance[0] as number;
    // The day it is made, a loan is provided for over its whole life: about 0.6% a year at six times the odds for the tier, for the two years or so the average dollar stays.
    expect(day1 / lent).toBeGreaterThan(0.03);
    expect(day1 / lent).toBeLessThan(0.12);
    expect(bank.loans.provision[0]).toBe(day1);
    expect(bank.loans.unfunded[0]).toBe(0);
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 0);
    closePeriod(catalog.chart, bank.ledger);

    const cell = 4 * bank.loans.grid.buckets;
    const late = (slot: number) => (bank.loans.grid.late ?? [])[cell * LATE_SLOTS + slot] as number;
    const rates = createLossRates(bank.loans.grid);
    let chargedOff = 0;
    let sold = 0;
    let caughtUp = 0;
    for (let month = 1; month <= 8; month++) {
      beginLoanMonth(catalog, bank.loans, bank.ledger, month, false, params);
      runOffLoans(catalog, bank.loans, bank.ledger, month, params);
      assessLoans(catalog, bank.loans, null, rates);
      const owed = bank.loans.grid.balance[cell] as number;
      const behind = [0, 1, 2, 3, 4].reduce((sum, slot) => sum + late(slot), 0);
      const before = bank.loans.allowance[0] as number;
      chargeOffLoans(catalog, bank.loans, bank.ledger, month, rates);
      if (month === 1) {
        // The first month some fall 30 days late: those in trouble, enough of them that the ones finally charged off are the month's defaults, and those who only missed a payment.
        const reaches = catalog.credit.reaches[0] as number;
        const troubled = Math.round((owed * (rates.hazard[cell] as number)) / reaches);
        expect(late(LATE.troubled)).toBe(troubled);
        expect(late(LATE.missed)).toBe(Math.round((owed - troubled) * (catalog.credit.late[0] as number)));
        expect(rates.probability[cell]).toBeGreaterThan(0.01);
        expect(rates.probability[cell]).toBeLessThan(0.08);
        expect(rates.lossGivenDefault[cell]).toBeGreaterThan(0.5); // a new loan's car covers it least
        expect(behind).toBe(0);
      }
      // Nothing can be charged off before it has been 30, 60 and 90 days late.
      if (month < 4) expect(bank.loans.chargedOff[0]).toBe(0);
      expect(bank.loans.allowance[0]).toBe(before - (bank.loans.chargedOff[0] as number));
      chargedOff += bank.loans.chargedOff[0] as number;
      sold += bank.loans.liquidated[0] as number;
      caughtUp += bank.loans.curedInterest[0] as number;
      provideForLoans(catalog, bank.loans, bank.ledger, month, rates);
      accrueLoanInterest(catalog, bank.loans, bank.ledger, month);
      closePeriod(catalog.chart, bank.ledger);
      expect(checkBank(catalog, bank)).toEqual([]);
    }
    // By now loans have been written down to what their cars will bring, cars have been sold, and borrowers who caught up have paid what they missed.
    expect(chargedOff).toBeGreaterThan(0);
    expect(sold).toBeGreaterThan(0);
    expect(caughtUp).toBeGreaterThan(0);
    expect((bank.loans.grid.lost ?? [])[cell]).toBe(chargedOff);
    expect((bank.loans.grid.made ?? [])[cell]).toBe(lent);
    expect(late(LATE.days60)).toBeGreaterThan(0);
    // Every dollar provided is in the allowance or has been charged off.
    const income = incomeStatement(catalog.chart, bank.ledger, 0, 8).totals;
    expect(income.provision).toBe((bank.loans.allowance[0] as number) + chargedOff);
    // A loan that is behind earns nothing: the month's interest is on the paying balance alone.
    const paying = (bank.loans.grid.balance[cell] as number) - [0, 1, 2, 3, 4].reduce((sum, slot) => sum + late(slot), 0);
    expect(bank.loans.interest[0]).toBeLessThan(((bank.loans.grid.balance[cell] as number) * 0.08) / 12);
    expect(bank.loans.interest[0]).toBeGreaterThan((paying * 0.08) / 12 - 2);
  });

});

describe('deposits', () => {
  const index = (id: string) => catalog.deposits.findIndex((p) => p.id === id);
  const flows = () => ({ inflow: new Float64Array(catalog.deposits.length), outflow: new Float64Array(catalog.deposits.length), renew: new Float64Array(catalog.deposits.length) });

  it('pays savings interest into the account and certificate interest in cash, and renews or repays at maturity', () => {
    const bank = newBank();
    const { deposits, ledger } = bank;
    const savings = index('savings');
    const cd = index('cd_3m');
    deposits.rate[savings] = 0.012;
    deposits.rate[cd] = 0.036;
    const f = flows();
    f.inflow[savings] = $(1_000_000);
    f.inflow[cd] = $(600_000);
    f.renew[cd] = 0.75;

    beginDepositMonth(catalog, deposits, ledger, 0, f.renew);
    applyDepositFlows(catalog, deposits, ledger, 0, f.inflow, f.outflow);
    accrueDepositInterest(catalog, deposits, ledger, 0);
    // Half a month on money that arrived during the month.
    expect(deposits.accrued[savings]).toBe($(500));
    expect(deposits.accrued[cd]).toBe($(900));
    closePeriod(catalog.chart, ledger);

    const none = flows();
    for (let m = 1; m <= 2; m++) {
      const cash = cashBalance(catalog, bank);
      beginDepositMonth(catalog, deposits, ledger, m, f.renew);
      expect(cash - cashBalance(catalog, bank)).toBe(m === 1 ? $(900) : $(1_800));
      applyDepositFlows(catalog, deposits, ledger, m, none.inflow, none.outflow);
      accrueDepositInterest(catalog, deposits, ledger, m);
      closePeriod(catalog.chart, ledger);
      expect(checkBank(catalog, bank)).toEqual([]);
    }
    expect(deposits.balance[savings]).toBe($(1_000_000 + 500 + 1_000.5));
    expect(deposits.balance[cd]).toBe($(600_000));

    // Month 3: the certificate comes due; three quarters renew at the new rate.
    deposits.rate[cd] = 0.03;
    const cash = cashBalance(catalog, bank);
    beginDepositMonth(catalog, deposits, ledger, 3, f.renew);
    expect(deposits.matured[cd]).toBe($(600_000));
    expect(deposits.renewed[cd]).toBe($(450_000));
    expect(deposits.balance[cd]).toBe($(450_000));
    expect(cash - cashBalance(catalog, bank)).toBe($(150_000 + 1_800));
    accrueDepositInterest(catalog, deposits, ledger, 3);
    // Half a month on the certificate that came due, at its own rate, and half on what renewed, at the new one:
    // the certificate that opened in month 0 has now been paid its three months.
    expect(deposits.accrued[cd]).toBe($((600_000 * 0.036 + 450_000 * 0.03) / 2 / 12));
    closePeriod(catalog.chart, ledger);
    expect(checkBank(catalog, bank)).toEqual([]);
  });

  it('keeps each product’s balance by kind of depositor through interest, withdrawals and certificates coming due', () => {
    const bank = newBank();
    const { deposits, ledger } = bank;
    const S = catalog.depositSegments.length;
    const seg = (id: string) => catalog.depositSegments.findIndex((entry) => entry.id === id);
    const mmda = index('mmda');
    const cd = index('cd_3m');
    const of = (product: number, segment: string) => deposits.segmentBalance[product * S + seg(segment)] as number;
    deposits.rate[mmda] = 0.024;
    deposits.rate[cd] = 0.036;
    // By product and segment: whose money it is.
    const inflow = new Float64Array(catalog.deposits.length * S);
    const outflow = new Float64Array(catalog.deposits.length * S);
    inflow[mmda * S + seg('consumerSavings')] = $(300_000);
    inflow[mmda * S + seg('commercial')] = $(700_000);
    inflow[cd * S + seg('consumerTime')] = $(450_000);
    inflow[cd * S + seg('highBalanceWealth')] = $(150_000);
    const renew = new Float64Array(catalog.deposits.length);
    renew[cd] = 0.5;
    beginDepositMonth(catalog, deposits, ledger, 0, renew);
    applyDepositFlows(catalog, deposits, ledger, 0, inflow, outflow);
    accrueDepositInterest(catalog, deposits, ledger, 0);
    closePeriod(catalog.chart, ledger);
    expect(deposits.balance[mmda]).toBe($(1_000_000));
    expect(of(mmda, 'commercial')).toBe($(700_000));
    expect(checkBank(catalog, bank)).toEqual([]);
    // Interest is credited to each kind by what it holds; a withdrawal stops at what the kind has.
    inflow.fill(0);
    outflow[mmda * S + seg('consumerSavings')] = $(500_000);
    outflow[mmda * S + seg('commercial')] = $(100_000);
    beginDepositMonth(catalog, deposits, ledger, 1, renew);
    expect(of(mmda, 'consumerSavings')).toBe($(300_000 + 300));
    expect(of(mmda, 'commercial')).toBe($(700_000 + 700));
    applyDepositFlows(catalog, deposits, ledger, 1, inflow, outflow);
    expect(of(mmda, 'consumerSavings')).toBe(0);
    expect(of(mmda, 'commercial')).toBe($(600_700));
    expect(deposits.outflow[mmda]).toBe($(300_300 + 100_000));
    accrueDepositInterest(catalog, deposits, ledger, 1);
    closePeriod(catalog.chart, ledger);
    expect(checkBank(catalog, bank)).toEqual([]);
    // Certificates coming due are paid out of each kind's share.
    outflow.fill(0);
    for (let m = 2; m <= 3; m++) {
      beginDepositMonth(catalog, deposits, ledger, m, renew);
      applyDepositFlows(catalog, deposits, ledger, m, inflow, outflow);
      accrueDepositInterest(catalog, deposits, ledger, m);
      closePeriod(catalog.chart, ledger);
    }
    expect(deposits.balance[cd]).toBe($(300_000));
    expect(of(cd, 'consumerTime')).toBe($(225_000));
    expect(of(cd, 'highBalanceWealth')).toBe($(75_000));
    expect(checkBank(catalog, bank)).toEqual([]);
    // What is over the insurance limit, by each kind's share of large accounts.
    const expected = [...catalog.depositSegments.keys()].reduce((sum, s) => sum + Math.round(((deposits.segmentBalance[mmda * S + s] as number) + (deposits.segmentBalance[cd * S + s] as number)) * (catalog.uninsuredShare[s] as number)), 0);
    expect(Math.abs(uninsuredDeposits(catalog, deposits) - expected)).toBeLessThanOrEqual(S);
    // Money cannot arrive for a kind of depositor the product is not for; and the books say so if it is put there.
    inflow[index('dda_consumer') * S + seg('commercial')] = $(1);
    expect(() => applyDepositFlows(catalog, deposits, ledger, 4, inflow, outflow)).toThrow(/dda_consumer is not a product for commercial/);
    expect(() => applyDepositFlows(catalog, deposits, ledger, 4, new Float64Array(3), outflow)).toThrow(/by product, or by product and segment/);
    deposits.segmentBalance[mmda * S + seg('commercial')] = (deposits.segmentBalance[mmda * S + seg('commercial')] as number) - 1;
    expect(checkBank(catalog, bank).join(' ')).toMatch(/mmda balance \d+ differs from its depositors/);
  });

  it('takes new money given by product alone as belonging to the kinds of depositor the product is for', () => {
    const bank = newBank();
    const { deposits, ledger } = bank;
    const S = catalog.depositSegments.length;
    const mmda = index('mmda');
    const f = flows();
    f.inflow[mmda] = $(1_000_000.01);
    beginDepositMonth(catalog, deposits, ledger, 0, f.renew);
    applyDepositFlows(catalog, deposits, ledger, 0, f.inflow, f.outflow);
    const row = Array.from(deposits.segmentBalance.subarray(mmda * S, (mmda + 1) * S));
    expect(row.reduce((a, b) => a + b, 0)).toBe($(1_000_000.01));
    row.forEach((part, s) => expect(Math.abs(part - $(1_000_000.01) * (catalog.depositSplit[mmda * S + s] as number))).toBeLessThanOrEqual(1));
    // Money market accounts are for savers, businesses and the wealthy, and for no one's checking; a local government's money is in public funds accounts.
    expect(row[catalog.depositSegments.findIndex((entry) => entry.id === 'consumerTransaction')]).toBe(0);
    expect(row[catalog.depositSegments.findIndex((entry) => entry.id === 'publicFunds')]).toBe(0);
    expect(row.filter((part) => part > 0)).toHaveLength(4);
    accrueDepositInterest(catalog, deposits, ledger, 0);
    closePeriod(catalog.chart, ledger);
    expect(checkBank(catalog, bank)).toEqual([]);
  });

  it('refuses a negative deposit rate', () => {
    const bank = newBank();
    bank.deposits.rate[index('savings')] = -0.001;
    expect(() => beginDepositMonth(catalog, bank.deposits, bank.ledger, 0, flows().renew)).toThrow(/savings: offered rate/);
  });

  it('stops withdrawals at the balance and pays nothing on noninterest-bearing accounts', () => {
    const bank = newBank();
    const { deposits, ledger } = bank;
    const dda = index('dda_consumer');
    deposits.rate[dda] = 0.05; // ignored
    const f = flows();
    f.inflow[dda] = $(100_000);
    beginDepositMonth(catalog, deposits, ledger, 0, f.renew);
    applyDepositFlows(catalog, deposits, ledger, 0, f.inflow, f.outflow);
    accrueDepositInterest(catalog, deposits, ledger, 0);
    closePeriod(catalog.chart, ledger);
    const out = flows();
    out.outflow[dda] = $(250_000);
    beginDepositMonth(catalog, deposits, ledger, 1, out.renew);
    applyDepositFlows(catalog, deposits, ledger, 1, out.inflow, out.outflow);
    expect(deposits.outflow[dda]).toBe($(100_000));
    expect(deposits.balance[dda]).toBe(0);
    accrueDepositInterest(catalog, deposits, ledger, 1);
    closePeriod(catalog.chart, ledger);
    expect(incomeStatement(catalog.chart, ledger, 0, 1).totals.interestExpense).toBe(0);
    expect(checkBank(catalog, bank)).toEqual([]);
  });
});

describe('securities', () => {
  const note = 1;

  function holdNotes(designation: 'afs' | 'htm'): PlayerBank {
    const bank = newBank();
    beginSecuritiesMonth(catalog, bank.securities, bank.ledger, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, june2026, { classIndex: note, designation, maturityMonths: 60, amount: $(10_000_000) });
    return bank;
  }
  const endMonth = (bank: PlayerBank, month: number, rates: MarketRates) => {
    markSecurities(catalog, bank.securities, bank.ledger, month, rates);
    accrueSecuritiesInterest(catalog, bank.securities, bank.ledger, month);
    const record = closePeriod(catalog.chart, bank.ledger);
    expect(checkBank(catalog, bank)).toEqual([]);
    return record;
  };

  it('marks available-for-sale holdings through OCI when rates move, and leaves held-to-maturity at cost', () => {
    const up = shifted(june2026, 0.01);
    const afs = holdNotes('afs');
    const first = endMonth(afs, 0, up);
    // Five-year note, yields up one point: a loss of about 4.4% of par, outside net income.
    expect(first.otherComprehensiveIncome).toBeLessThan($(-400_000));
    expect(first.otherComprehensiveIncome).toBeGreaterThan($(-480_000));
    expect(first.netIncome).toBe($(10_000_000 * 0.0421 / 12 / 2));
    expect(afs.securities.unrealized).toBe(first.otherComprehensiveIncome);
    const sheet = balanceSheet(catalog.chart, afs.ledger, 0);
    expect(sheet.equity.find((l) => l.code === '3310')?.amount).toBe(first.otherComprehensiveIncome);

    const htm = holdNotes('htm');
    const record = endMonth(htm, 0, up);
    expect(record.otherComprehensiveIncome).toBe(0);
    expect(securitiesCost(catalog, htm.securities)).toEqual({ afs: 0, htm: $(10_000_000) });
    expect(() => buySecurities(catalog, htm.securities, htm.ledger, 1, june2026, { classIndex: 0, designation: 'afs', maturityMonths: 24, amount: $(1) })).toThrow(/1 to 12 months/);
  });

  it('pulls the loss back to zero as the note approaches maturity, and repays par', () => {
    const up = shifted(june2026, 0.01);
    const bank = holdNotes('afs');
    let earned: number = endMonth(bank, 0, up).netIncome;
    let previous = bank.securities.unrealized;
    for (let m = 1; m < 60; m++) {
      beginSecuritiesMonth(catalog, bank.securities, bank.ledger, m);
      earned += endMonth(bank, m, up).netIncome;
      if (m > 6) expect(bank.securities.unrealized).toBeGreaterThanOrEqual(previous);
      previous = bank.securities.unrealized;
    }
    expect(bank.securities.unrealized).toBe(0);
    const cash = cashBalance(catalog, bank);
    beginSecuritiesMonth(catalog, bank.securities, bank.ledger, 60);
    expect(cashBalance(catalog, bank) - cash).toBe($(10_000_000) + bank.securities.interest.reduce((a, b) => a + b, 0) + $(10_000_000 * 0.0421 / 12));
    expect(securitiesCost(catalog, bank.securities).afs).toBe(0);
    // Half a month's coupon in the month the note is repaid, as in the month it was bought.
    const record = endMonth(bank, 60, up);
    expect(record.netIncome).toBe($(10_000_000 * 0.0421 / 12 / 2));
    // A 60-month note earns 60 months of coupon, to within the rounding of each month's accrual.
    expect(Math.abs(earned + record.netIncome - $(10_000_000 * 0.0421 * 5))).toBeLessThan(60);
    expect(ledgerBalance(catalog, bank.ledger, '3310')).toBe(0);
  });

  it('realizes the loss in income when holdings are sold, releasing it from accumulated OCI', () => {
    const up = shifted(june2026, 0.01);
    const bank = holdNotes('afs');
    endMonth(bank, 0, up);
    const marked = bank.securities.unrealized;
    beginSecuritiesMonth(catalog, bank.securities, bank.ledger, 1);
    const expected = unrealizedGain(catalog, bank.securities, up) / 2;
    const proceeds = sellSecurities(catalog, bank.securities, bank.ledger, 1, up, note, 0.5);
    expect(proceeds).toBe($(5_000_000) + Math.round(expected));
    const record = endMonth(bank, 1, up);
    const income = incomeStatement(catalog.chart, bank.ledger, 1, 1).totals;
    expect(income.securitiesGains).toBe(proceeds - $(5_000_000));
    expect(income.securitiesGains).toBeLessThan(0);
    // Half the earlier loss leaves accumulated OCI as it is realized.
    expect(record.otherComprehensiveIncome).toBeGreaterThan(0);
    expect(bank.securities.unrealized).toBeGreaterThan(marked / 2 - $(10_000));
    expect(securitiesCost(catalog, bank.securities).afs).toBe($(5_000_000));
  });
});

describe('rates and terms over a loan’s life', () => {
  // Three made-up products on the commercial term loan's accounts: commercial real estate fixed for a year at a time that comes
  // due after two, a mortgage fixed for a year and adjusting after it, and a floating line that pays interest only for its first year.
  // A business term loan, at a pace of prepayment that does not answer to rates: these tests are of rates and maturities.
  const base = { ...(loanProducts.find((p) => p.id === 'ci_term') as (typeof loanProducts)[number]), prepayment: { model: 'constantCpr' as const, cpr: 0.1 } };
  // Each on an account of its own, which the three products the test catalog keeps leave free.
  const three = loanProducts.slice(0, 3);
  const on = (balance: string) => ({ balance, interestIncome: base.ledger.interestIncome });
  const balloon = { ...base, ledger: on('1453'), id: 'test_balloon', rate: { type: 'reset' as const, benchmark: 'ust5y' as const, spread: 0.025, fixedMonths: 12 }, term: { months: 24, amortMonths: 240, balloon: true, refinancedShare: 0.5 } };
  const hybrid = { ...base, ledger: on('1412'), id: 'test_hybrid', rate: { type: 'hybrid' as const, benchmark: 'ust5y' as const, spread: 0.02, fixedMonths: 12, adjusts: { benchmark: 'ust1y' as const, margin: 0.0275, everyMonths: 12, caps: { periodic: 0.005, lifetime: 0.05 } } }, term: { months: 360, amortMonths: 360, balloon: false } };
  const line = { ...base, ledger: on('1421'), id: 'test_line', rate: { type: 'floating' as const, benchmark: 'prime' as const, spread: 0.005, floor: 0.06 }, term: { months: 120, amortMonths: 120, ioMonths: 12, balloon: false } };
  const wide = buildCatalog({ ...bankConfig, loanProducts: [...three, balloon, hybrid, line], newGame: { ...bankConfig.newGame, businessModels: { consumer: { ...bankConfig.newGame.businessModels.consumer, loans: ['auto_direct'] }, commercial: { ...bankConfig.newGame.businessModels.commercial, loans: ['ci_term'] } } } });
  const T = wide.tiers;
  const [B, H, L] = [3, 4, 5];
  const row = (product: number) => product * T + 2;
  const up = { ...shifted(june2026, 0.01), prime: june2026.prime + 0.01 };

  it('works out each product’s rules in quarters, and refuses a balloon beyond the vintages the bank keeps', () => {
    expect(Array.from(wide.loanRules.firstResetQuarter)).toEqual([0, 0, 0, 4, 4, 0]);
    expect(Array.from(wide.loanRules.resetEveryQuarters)).toEqual([0, 0, 0, 4, 4, 0]);
    expect(Array.from(wide.loanRules.keepsSpread)).toEqual([0, 0, 0, 1, 0, 0]);
    expect(Array.from(wide.loanRules.balloonQuarter)).toEqual([0, 0, 0, 8, 0, 0]);
    expect(Array.from(wide.loanInterestOnlyQuarters)).toEqual([0, 0, 0, 0, 0, 4]);
    expect(wide.loanRules.margin[row(H)]).toBeCloseTo(0.0275 + (tiersConfig.commercial.rateAdd[2] as number), 12);
    const late = { ...balloon, term: { ...balloon.term, months: 180 } };
    expect(() => buildCatalog({ ...wide.config, loanProducts: [...three, late, hybrid, line] })).toThrow(/test_balloon: a balloon at 180 months is beyond/);
    // Two products on one account could not be tied to the ledger one by one.
    expect(() => buildCatalog({ ...wide.config, loanProducts: [...three, balloon, { ...hybrid, ledger: balloon.ledger }, line] })).toThrow(/each needs its own/);
  });

  it('resets, adjusts, begins to amortize and comes due on schedule, with every book tied to the ledger', () => {
    const bank = createPlayerBank(wide, 'Test Bank');
    capitalize(wide, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
    const volume = new Float64Array(wide.loans.length * T);
    const coupon = new Float64Array(volume.length);
    const spread = new Float64Array(volume.length);
    const five = benchmarkRate(june2026, 'ust5y');
    for (const [product, rate, over] of [[B, five + 0.025, 0.025], [H, five + 0.02, 0.02], [L, june2026.prime + 0.005, 0.005]] as const) {
      volume[row(product)] = $(1_000_000);
      coupon[row(product)] = rate;
      spread[row(product)] = over;
    }
    // What the bank quotes a borrower who refinances a balloon with it.
    const quotes = { coupon: new Float64Array(volume.length).fill(0.08), spread: new Float64Array(volume.length).fill(0.03) };
    const none = new Float64Array(volume.length);
    const scheduled: number[] = [];
    const month = (m: number, rates: MarketRates) => {
      const params = loanParams(wide, rates);
      beginLoanMonth(wide, bank.loans, bank.ledger, m, m % 3 === 0, params, quotes);
      originateLoans(wide, bank.loans, bank.ledger, m, m === 0 ? volume : none, coupon, spread);
      runOffLoans(wide, bank.loans, bank.ledger, m, params);
      scheduled.push(bank.loans.flows.scheduled[L] as number);
      accrueLoanInterest(wide, bank.loans, bank.ledger, m);
      closePeriod(wide.chart, bank.ledger);
      expect(checkBank(wide, bank)).toEqual([]);
    };
    const cell = (product: number, bucket: number) => (product * T + 2) * bank.loans.grid.buckets + bucket;
    const rate = (product: number, bucket: number) => bank.loans.grid.coupon[cell(product, bucket)] as number;

    for (let m = 0; m < 12; m++) month(m, m < 6 ? june2026 : up);
    // In their first year the fixed rates hold while the line follows prime, month by month.
    expect(rate(B, 3)).toBeCloseTo(five + 0.025, 6);
    expect(rate(H, 3)).toBeCloseTo(five + 0.02, 6);
    expect(rate(L, 3)).toBeCloseTo(up.prime + 0.005, 6);
    // The line has paid interest only: no principal by schedule in its first year.
    expect(scheduled.slice(0, 12).every((paid) => paid === 0)).toBe(true);

    month(12, up);
    // A year on: the reset takes the five-year rate as it now stands plus its own spread; the hybrid would take the one-year rate
    // plus its margin (7.66%) and may move half a point; the line starts to repay.
    expect(rate(B, 4)).toBeCloseTo(five + 0.01 + 0.025, 6);
    expect(rate(H, 4)).toBeCloseTo(five + 0.02 + 0.005, 6);
    expect(scheduled[12] as number).toBeGreaterThan(0);
    // The line's rate never falls below its floor.
    for (let m = 13; m < 24; m++) month(m, { ...june2026, prime: 0.03 });
    expect(rate(L, 7)).toBeCloseTo(0.06, 6);

    // Two years on the balloon comes due: half is paid off in cash, and half becomes a loan of this quarter at the bank's quote.
    const owed = bank.loans.grid.balance[cell(B, 7)] as number;
    const cash = cashBalance(wide, bank);
    const accrued = bank.loans.accrued.reduce((sum, value) => sum + value, 0);
    const params = loanParams(wide, june2026);
    beginLoanMonth(wide, bank.loans, bank.ledger, 24, true, params, quotes);
    const kept = Math.round(owed * 0.5);
    expect(bank.loans.flows.matured[B]).toBe(owed - kept);
    expect(cashBalance(wide, bank) - cash).toBe(owed - kept + accrued);
    expect(bank.loans.grid.balance[cell(B, 8)]).toBe(0);
    expect(bank.loans.grid.balance[cell(B, 0)]).toBe(kept);
    expect(rate(B, 0)).toBeCloseTo(0.08, 6);
    expect(checkBank(wide, bank)).toEqual([]);
  });
});
