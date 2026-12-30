import { writeFileSync } from 'node:fs';
import { bankConfig, taxConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { totalAssets } from '../src/bank/measures';
import {
  accrueCashInterest,
  accrueDepositInsurance,
  accrueDepositInterest,
  accrueIncomeTax,
  payIncomeTax,
  accrueLoanInterest,
  accrueSecuritiesInterest,
  applyDepositFlows,
  balanceSheet,
  beginBankMonth,
  beginDepositMonth,
  beginLoanMonth,
  beginSecuritiesMonth,
  buildCatalog,
  buySecurities,
  capitalize,
  cashBalance,
  chargeOffLoans,
  checkBank,
  closePeriod,
  createCalendar,
  createDepositPlan,
  createLoanPlan,
  createPlayerBank,
  credit,
  debit,
  incomeStatement,
  ledgerBalance,
  loanParams,
  marketDepositRate,
  marketRatesFromMacro,
  markSecurities,
  measureCapital,
  money,
  monthIndex,
  originateLoans,
  payOperatingExpenses,
  planDeposits,
  planLoans,
  periodRecord,
  post,
  provideForLoans,
  runOffLoans,
  sellSecurities,
  taxRate,
  type MarketRates,
  type PlayerBank,
} from '../src/index';

const catalog = buildCatalog(bankConfig);
const { chart, roles } = catalog;
const $ = money.fromDollars;
const calendar = createCalendar('2026-07-01');
const rates: MarketRates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const standard = taxRate(catalog);
/** A small team's pay a year, dollars, for a bank built here without a game's staff. */
const TEAM = 1_200_000;
/** A new bank's premises and vendors a year, by line: what a game builds from its space, platforms and back office (Phase 7 stage 2), for a bank built without one. */
const RUNS_ON = { premises: 300_000, dataProcessing: 350_000, professional: 200_000, other: 150_000 };

function newBank(): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
}
// Isolate capital classification and deferred postings with full prior support.
function assumeSupport(bank: PlayerBank) {
  for (const evidence of [bank.tax.federalEvidence, bank.tax.stateEvidence]) {
    evidence.loss = evidence.timing = $(50_000_000);
  }
}

const flags = (m: number) => {
  const month = monthIndex(m);
  return { quarterStart: calendar.monthOfYear(month) % 3 === 1, quarterEnd: calendar.isQuarterEnd(month), yearEnd: calendar.isYearEnd(month) };
};
const monthsIntoQuarter = (m: number) => ((calendar.monthOfYear(monthIndex(m)) - 1) % 3) + 1;
const check = (bank: PlayerBank) => expect(checkBank(catalog, bank)).toEqual([]);

/** A month whose only business is a given pre-tax result, then tax and the close. */
function plainMonth(bank: PlayerBank, m: number, pretaxDollars: number, projected: number = $(2_000_000), exempt = 0) {
  const amount = $(Math.abs(pretaxDollars));
  if (flags(m).quarterStart) payIncomeTax(catalog, bank, m);
  post(chart, bank.ledger, { period: m, phase: 'opex', source: 'test.result', lines: pretaxDollars >= 0 ? [debit(roles.cash, amount), credit('7190', amount)] : [debit('8390', amount), credit(roles.cash, amount)] });
  accrueIncomeTax(catalog, bank, m, { ...flags(m), outlook: () => ({ pretax: projected, exempt }) });
  const record = closePeriod(chart, bank.ledger);
  measureCapital(catalog, bank, m, { monthsIntoQuarter: monthsIntoQuarter(m), monthsOpen: m });
  check(bank);
  return record;
}

describe('tax rate', () => {
  it('uses a uniform net state component', () => {
    expect(taxConfig).toMatchObject({ federalRate: 0.21, stateRate: 0.06 });
    expect(standard).toBe(0.27);
  });
});

describe('income tax', () => {
  it('keeps the reserve through a profitable first stub year', () => {
    const bank = newBank();
    for (let m = 0; m < 6; m++) plainMonth(bank, m, 600_000);
    expect(bank.tax.valuationAllowanceInPlace).toBe(true);
  });

  it('reports a loss after payment as a receivable, settling separately next spring', () => {
    const bank = newBank();
    for (let m = 0; m < 3; m++) plainMonth(bank, m, 1_000_000);
    const paid = $(1_500_000 * standard);
    expect(bank.tax.payable).toBe(paid);
    const cash = cashBalance(catalog, bank);
    plainMonth(bank, 3, -2_000_000);
    expect(cashBalance(catalog, bank)).toBe(cash - paid - $(2_000_000));
    expect(bank.tax.currentExpense).toBe(-paid);
    expect(bank.tax.payable).toBe(0);
    expect(bank.tax).toMatchObject({ receivable: paid });
    expect(ledgerBalance(catalog, bank.ledger, roles.taxesReceivable)).toBe(paid);
    expect(ledgerBalance(catalog, bank.ledger, roles.taxesPayable)).toBe(0);
    for (let m = 4; m <= 8; m++) plainMonth(bank, m, m < 6 ? 0 : 1_000_000);
    const due = $(2_500_000 * standard);
    expect(bank.tax.payable).toBe(due);
    const march = cashBalance(catalog, bank);
    plainMonth(bank, 9, 0);
    expect(cashBalance(catalog, bank) - march).toBe(paid - due);
    expect(bank.tax).toMatchObject({ payable: 0, receivable: 0, currentExpense: 0 });
  });

  it('reserves the federal loss on a profitable municipal book even after state recovery', () => {
    const bank = newBank();
    // $300k municipal income less $200k funding each month. $7.2M federal operating loss.
    for (let m = 0; m < 36; m++) {
      post(chart, bank.ledger, { period: m, phase: 'accrual', source: 'test.exempt', lines: [
        credit(roles.municipalLoanInterest, $(300_000)), debit(roles.cash, $(300_000)),
      ] });
      plainMonth(bank, m, -200_000, $(1_200_000), $(3_600_000));
    }
    expect(bank.tax.nol).toBe($(8_700_000));
    expect(bank.tax.stateNol).toBe(0);
    expect(bank.tax.valuationAllowance).toBe($(1_827_000));
    expect(bank.capital?.deductedLossCarryforwardDta).toBe(0);
  });

  it('limits release to unused capacity, consumes it once and retests a deteriorating outlook', () => {
    const bank = newBank();
    for (let m = 0; m < 36; m++) plainMonth(bank, m, 1_000, $(100_000));
    const recognized = () => bank.tax.dtaLossCarryforward - bank.tax.valuationAllowance;
    expect(recognized()).toBe($(21_600));
    plainMonth(bank, 36, 10_000);
    expect(recognized()).toBe($(19_440));
    plainMonth(bank, 37, 0);
    plainMonth(bank, 38, 0, -1);
    expect(recognized()).toBe(0);
    expect(bank.tax.deferredExpense).toBe($(19_440));
  });

  it('shares capacity between timing deductions and losses on each return, including year-end', () => {
    const bank = newBank();
    for (let m = 0; m < 41; m++) plainMonth(bank, m, 1_000);
    const volume = new Float64Array(catalog.loans.length * catalog.tiers);
    volume[2] = $(5_000_000);
    beginLoanMonth(catalog, bank.loans, bank.ledger, 41, true, loanParams(catalog, rates));
    originateLoans(catalog, bank.loans, bank.ledger, 41, volume, new Float64Array(volume.length).fill(0.07), new Float64Array(volume.length));
    provideForLoans(catalog, bank.loans, bank.ledger, 41);
    const timing = bank.loans.allowance[0] as number;
    expect(timing).toBeGreaterThan(0);
    // Federal has no projected taxable margin, state can reverse the ACL and use $80k.
    plainMonth(bank, 41, timing / 100 + 1_000, timing + $(100_000), timing + $(100_000));
    expect(bank.tax.stateEvidence).toMatchObject({ timing, loss: $(80_000) });
    expect(bank.tax.federalEvidence).toMatchObject({ timing: 0, loss: 0 });
    expect(bank.tax.recognizedTiming).toBe(Math.round(timing * 0.06));
    expect(bank.capital?.deductedLossCarryforwardDta).toBe($(4_800));
    plainMonth(bank, 42, 100_000);
    expect(bank.tax.recognizedLoss).toBe(0);
    plainMonth(bank, 43, -100_000);
    expect(bank.tax.recognizedLoss).toBe(0); // restored NOL waits for review
    plainMonth(bank, 44, 100_000);
    expect(bank.tax.recognizedLoss).toBeGreaterThan(0);
  });

  it('requires the full operating history and a forward profit, then deducts recognized NOL assets', () => {
    const bank = newBank();
    // $1.5M opening cost is deductible but is not a month of operations.
    for (let m = 0; m < 30; m++) plainMonth(bank, m, -10_000);
    for (let m = 30; m < 35; m++) plainMonth(bank, m, 100_000);
    expect(bank.tax.valuationAllowanceInPlace).toBe(true);
    plainMonth(bank, 35, 100_000, 0);
    expect(bank.tax.valuationAllowanceInPlace).toBe(true);
    plainMonth(bank, 36, 100_000);
    plainMonth(bank, 37, 100_000);
    const release = plainMonth(bank, 38, 100_000);
    const recognized = $(1_080_000 * standard);
    expect(bank.tax.valuationAllowanceInPlace).toBe(false);
    expect(bank.tax.nol).toBe($(1_080_000));
    expect(bank.tax.deferredExpense).toBe(-recognized);
    expect(release.netIncome).toBe($(100_000 - 20_000 * standard) + recognized);
    expect(bank.capital?.deductedLossCarryforwardDta).toBe(recognized);
    expect(bank.capital?.cet1).toBe((bank.capital?.tangibleEquity ?? 0) - recognized);
    plainMonth(bank, 39, 100_000);
    expect(bank.tax.deferredExpense).toBe($(80_000 * standard));
  });

  it('keeps municipal, Treasury and fully taxable interest distinct, including penalties', () => {
    const bank = newBank();
    const muni = catalog.loans.find(p => p.id === 'municipal_loans')?.ledger.interestIncome;
    const treasury = catalog.securities.find(c => c.id === 'ust_note')?.interestIncome;
    const agency = catalog.securities.find(c => c.id === 'agency_debt')?.interestIncome;
    if (!muni || !treasury || !agency) throw new Error('missing product');
    post(chart, bank.ledger, { period: 0, phase: 'accrual', source: 'test.mix', lines: [
      credit(muni, $(100_000)), credit(treasury, $(60_000)), credit(agency, $(40_000)),
      credit('4140', $(1_800_000)), debit('8390', $(10_000)), debit(roles.cash, $(1_990_000)),
    ] });
    accrueIncomeTax(catalog, bank, 0, { ...flags(0), nondeductible: $(10_000) });
    // $2M ordinary less $1.5M opening, then $100K federally exempt with Treasury income taxable on both.
    expect(bank.tax.ytdTaxableIncome).toBe($(400_000));
    expect(bank.tax).toMatchObject({ stateYtdTaxableIncome: $(500_000), currentExpense: $(114_000) });
    expect(closePeriod(chart, bank.ledger).netIncome).toBe($(1_876_000));
    plainMonth(bank, 1, 0);
    expect(bank.tax.currentExpense).toBe(0);
    expect(bank.tax.ytdCurrentTax).toBe($(114_000));
  });

  it.each([['muni_go_bq', 0.2], ['muni_go', 1]] as const)('allocates carry on %s even in a sale month, and releases OCI', (id, share) => {
    const classIndex = catalog.securities.findIndex(c => c.id === id);
    for (const shock of [-0.01, 0.01]) {
      const bank = newBank();
      const { ledger, securities } = bank;
      const moved = { ...rates, curveYields: rates.curveYields.map(y => y + shock) };
      for (let m = 0; m <= 1; m++) {
        beginSecuritiesMonth(catalog, securities, ledger, m);
        if (m === 0) buySecurities(catalog, securities, ledger, m, rates, { classIndex, designation: 'afs', maturityMonths: 120, amount: $(5_000_000) });
        else sellSecurities(catalog, securities, ledger, m, moved, classIndex, 1);
        markSecurities(catalog, securities, ledger, m, moved);
        accrueSecuritiesInterest(catalog, securities, ledger, m);
        post(chart, ledger, { period: m, phase: 'accrual', source: 'test.cost', lines: [debit('5110', $(20_000)), credit(roles.cash, $(20_000))] });
        const interest = securities.month.exemptQualified + securities.month.exemptOther;
        const gain = securities.month.realized;
        const assets = (totalAssets(catalog, periodRecord(ledger, m - 1).closing) + totalAssets(catalog, ledger.balances)) / 2;
        const carry = Math.round($(20_000) * $(2_500_000) * share / assets);
        accrueIncomeTax(catalog, bank, m, { ...flags(m) });
        const record = closePeriod(chart, ledger);
        measureCapital(catalog, bank, m, { monthsIntoQuarter: m + 1, monthsOpen: m });
        expect(bank.tax.taxableIncome).toBe(gain - $(20_000) + carry);
        expect(bank.tax.stateTaxableIncome).toBe(gain - $(20_000) + interest);
        expect(record.netIncome).toBe(gain + interest - $(20_000));
        if (m === 0) expect(Math.sign(record.otherComprehensiveIncome)).toBe(-Math.sign(shock));
        else {
          expect(Math.sign(gain)).toBe(-Math.sign(shock));
          expect(incomeStatement(chart, ledger, 1, 1).totals.securitiesGains).toBe(gain);
          expect(bank.tax.dtaUnrealizedLosses + bank.tax.dtlUnrealizedGains).toBe(0);
          expect(bank.capital?.accumulatedOci).toBe(0);
          expect(bank.capital?.cet1).toBe($(28_500_000) + incomeStatement(chart, ledger, 0, 1).totals.netIncome);
        }
        check(bank);
      }
    }
  });

  it('does not offset a state liability against a federal refund on exempt income', () => {
    const bank = newBank();
    for (let m = 0; m < 3; m++) plainMonth(bank, m, 1_000_000);
    post(chart, bank.ledger, { period: 3, phase: 'accrual', source: 'test.exempt', lines: [
      credit(roles.municipalLoanInterest, $(600_000)), debit(roles.cash, $(600_000)),
    ] });
    plainMonth(bank, 3, -500_000);
    expect(bank.tax.currentExpense).toBe($(-99_000));
    expect(bank.tax.payable).toBe($(6_000));
    expect(bank.tax.receivable).toBe($(105_000));
    for (let m = 4; m <= 5; m++) plainMonth(bank, m, 0);
    const before = cashBalance(catalog, bank);
    plainMonth(bank, 6, 0);
    expect(cashBalance(catalog, bank)).toBe(before - $(6_000));
    expect(bank.tax.refundDue).toBe($(105_000));
  });

  it.each([[10, 0], [30, 50_000], [50, 100_000], [60, 100_000]])('phases out only federal deductibility of FDIC premiums at $%iB', (billions, addback) => {
    const bank = newBank();
    bank.fees.yearEndAssets = $(billions * 1e9);
    post(chart, bank.ledger, { period: 0, phase: 'opex', source: 'test.premium', lines: [
      debit(roles.depositInsurance, $(100_000)), credit(roles.cash, $(100_000)),
    ] });
    plainMonth(bank, 0, 2_000_000);
    expect(bank.tax.disallowedPremium).toBe($(addback));
    expect(bank.tax.currentExpense).toBe($(108_000 + addback * 0.21));
  });

  it('carries separate losses, uses the annual limit, then restores the loss on reversal', () => {
    const bank = newBank();
    post(chart, bank.ledger, { period: 0, phase: 'accrual', source: 'test.state', lines: [
      credit(roles.municipalLoanInterest, $(500_000)), debit(roles.cash, $(500_000)),
    ] });
    for (let m = 0; m < 6; m++) plainMonth(bank, m, 0);
    expect(bank.tax.nolAtYearStart).toBe($(1_500_000));
    expect(bank.tax.stateNolAtYearStart).toBe($(1_000_000));
    expect(bank.tax.dtaLossCarryforward).toBe($(375_000));
    plainMonth(bank, 6, 1_500_000);
    expect(bank.tax.currentExpense).toBe($(93_000));
    expect(bank.tax.nol).toBe($(300_000));
    plainMonth(bank, 7, -1_500_000);
    expect(bank.tax.currentExpense).toBe($(-93_000));
    expect(bank.tax.dtaLossCarryforward).toBe($(375_000));
    expect(bank.tax.payable).toBe(0);
  });

  it('releases at exactly 36 positive operating observations, excluding opening costs', () => {
    const bank = newBank();
    for (let m = 0; m < 35; m++) plainMonth(bank, m, 1_000);
    expect(bank.tax.trailingPretax).toBeNull();
    expect(bank.tax.valuationAllowanceInPlace).toBe(true);
    plainMonth(bank, 35, 1_000);
    expect(bank.tax.trailingPretax).toBe($(36_000));
    expect(bank.tax.deferredExpense).toBe(-bank.tax.dtaLossCarryforward);
    expect(bank.tax.valuationAllowance).toBe(0);
    expect(bank.tax.deferredExpense).toBeLessThan(0);
  });

  it('ties cumulative tax expense and cash to both sides of settlement through two year ends', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: -500_000, max: 1_500_000 }), { minLength: 21, maxLength: 21 }), results => {
      const bank = newBank();
      const opening = cashBalance(catalog, bank);
      let pretax = 0;
      let current = 0;
      let earnings = 0;
      results.forEach((dollars, m) => {
        const record = plainMonth(bank, m, dollars);
        pretax += $(dollars);
        current += bank.tax.currentExpense;
        earnings += record.netIncome;
        // No deferred benefit before 36 months, no income accrued outside cash here.
        expect(earnings).toBe(pretax - current);
        expect(cashBalance(catalog, bank) + bank.tax.receivable - bank.tax.payable).toBe(opening + earnings);
        expect(bank.ledger.balances[chart.retainedEarnings]).toBe($(1_500_000) - earnings);
      });
    }), { numRuns: 20 });
  });

  it('books no tax on early losses, carries them forward, and reserves the deferred tax asset in full', () => {
    const bank = newBank();
    for (let m = 0; m <= 5; m++) expect(plainMonth(bank, m, -200_000).netIncome).toBe($(-200_000));
    // 2026: 1.5M of pre-opening costs and 1.2M of operating losses.
    expect(bank.tax.nolAtYearStart).toBe($(2_700_000));
    expect(bank.tax.ytdTaxableIncome).toBe(0);
    expect(bank.tax.dtaLossCarryforward).toBe($(729_000));
    expect(bank.tax.valuationAllowance).toBe($(729_000));
    expect(bank.tax.valuationAllowanceInPlace).toBe(true);
    const sheet = balanceSheet(chart, bank.ledger, 5);
    expect(sheet.assets.find((l) => l.code === '1620')?.amount).toBe($(729_000));
    expect(sheet.assets.find((l) => l.code === '1625')?.amount).toBe($(-729_000));
    expect(sheet.totalEquity).toBe($(27_300_000));
    expect(incomeStatement(chart, bank.ledger, 0, 5).totals.incomeTax).toBe(0);
  });

  it('lets carryforwards offset only 80% of taxable income, pays quarterly, and keeps the reserve until the minimum history', () => {
    const bank = newBank();
    for (let m = 0; m <= 5; m++) plainMonth(bank, m, -200_000);

    // 2027: 150K a month. A fifth of it is taxed even with losses to use.
    plainMonth(bank, 6, 150_000);
    expect(bank.tax.currentExpense).toBe($(8_100));
    expect(bank.tax.nol).toBe($(2_700_000 - 120_000));
    plainMonth(bank, 7, 150_000);
    plainMonth(bank, 8, 150_000);
    expect(bank.tax.payable).toBe($(24_300));
    const cash = cashBalance(catalog, bank);
    plainMonth(bank, 9, 150_000);
    // April: the first quarter's tax is paid.
    expect(cashBalance(catalog, bank) - cash).toBe($(150_000 - 24_300));
    expect(bank.tax.payable).toBe($(8_100));
    for (let m = 10; m <= 17; m++) plainMonth(bank, m, 150_000);
    expect(incomeStatement(chart, bank.ledger, 6, 17).totals.incomeTax).toBe($(97_200));
    expect(bank.tax.nolAtYearStart).toBe($(1_260_000));
    expect(bank.tax.valuationAllowanceInPlace).toBe(true); // three-year result is still a loss

    // June 2028 used to release the allowance after only 24 months.
    for (let m = 18; m <= 22; m++) plainMonth(bank, m, 250_000);
    const june = plainMonth(bank, 23, 250_000);
    expect(bank.tax.valuationAllowanceInPlace).toBe(true);
    expect(bank.tax.nol).toBe($(60_000));
    expect(bank.tax.valuationAllowance).toBe($(60_000 * standard));
    expect(bank.tax.deferredExpense).toBe(0);
    expect(june.netIncome).toBe($(250_000 - 50_000 * standard));
    expect(bank.capital?.deductedLossCarryforwardDta).toBe(0);
    expect(bank.capital?.cet1).toBe(bank.capital?.tangibleEquity);

    // July uses the rest of the carryforward. Gross DTA and reserve fall together.
    plainMonth(bank, 24, 250_000);
    expect(bank.tax.nol).toBe(0);
    expect(bank.tax.deferredExpense).toBe(0);
    expect(bank.tax.ytdCurrentTax).toBe($(490_000 * standard));
    expect(ledgerBalance(catalog, bank.ledger, roles.deferredTaxAsset)).toBe(0);
  });

  it('reverses the year\'s accrual when later months lose money, and restores the reserve after sustained losses', () => {
    const bank = newBank();
    for (let m = 0; m <= 41; m++) plainMonth(bank, m, 600_000); // a full positive window, through December 2029
    expect(bank.tax.nolAtYearStart).toBe(0);
    expect(bank.tax.valuationAllowanceInPlace).toBe(false);
    plainMonth(bank, 42, 400_000);
    expect(bank.tax.currentExpense).toBe($(108_000));
    plainMonth(bank, 43, -300_000);
    expect(bank.tax.currentExpense).toBe($(-81_000));
    plainMonth(bank, 44, -500_000);
    // The year is now a loss: nothing is owed for it and the loss becomes a carryforward.
    expect(bank.tax.ytdCurrentTax).toBe(0);
    expect(bank.tax.payable).toBe(0);
    expect(bank.tax.nol).toBe($(400_000));
    expect(bank.tax.dtaLossCarryforward).toBe($(108_000));
    expect(bank.tax.valuationAllowance).toBe(0);
    for (let m = 45; m <= 68; m++) plainMonth(bank, m, -400_000);
    expect(bank.tax.valuationAllowanceInPlace).toBe(true);
    expect(bank.tax.valuationAllowance).toBe(bank.tax.dtaLossCarryforward);
  });

  it('defers the deduction for loan losses until they are charged off', () => {
    const bank = newBank();
    assumeSupport(bank);
    const volume = new Float64Array(catalog.loans.length * catalog.tiers);
    volume[2] = $(5_000_000);
    beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, loanParams(catalog, rates));
    originateLoans(catalog, bank.loans, bank.ledger, 0, volume, new Float64Array(volume.length).fill(0.07), new Float64Array(volume.length));
    provideForLoans(catalog, bank.loans, bank.ledger, 0);
    const allowance = bank.loans.allowance[0] as number;
    accrueIncomeTax(catalog, bank, 0, { ...flags(0) });
    // The provision is the only result, and it is not deductible yet.
    expect(bank.tax.taxableIncome).toBe(0);
    expect(bank.tax.dtaTimingDifferences).toBe(Math.round(allowance * standard));
    const record = closePeriod(chart, bank.ledger);
    const pre = -allowance;
    const openingBenefit = Math.round($(1_500_000) * standard);
    expect(record.netIncome).toBe(pre + bank.tax.dtaTimingDifferences + openingBenefit);
    check(bank);
  });

  it('carries the tax on unrealized securities losses in OCI', () => {
    const bank = newBank();
    const up = { ...rates, curveYields: rates.curveYields.map((y) => y + 0.01) };
    beginSecuritiesMonth(catalog, bank.securities, bank.ledger, 0);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: 1, designation: 'afs', maturityMonths: 60, amount: $(10_000_000) });
    markSecurities(catalog, bank.securities, bank.ledger, 0, up);
    accrueIncomeTax(catalog, bank, 0, { ...flags(0) });
    const loss = -bank.securities.unrealized;
    expect(bank.tax.dtaUnrealizedLosses).toBe(Math.round(loss * standard));
    const record = closePeriod(chart, bank.ledger);
    expect(record.otherComprehensiveIncome).toBe(-loss + bank.tax.dtaUnrealizedLosses);
    measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 0 });
    // Accumulated OCI is left out of regulatory capital.
    expect(bank.capital?.accumulatedOci).toBe(record.otherComprehensiveIncome);
    expect(bank.capital?.cet1).toBe($(28_500_000));
    check(bank);
    // Rates fall back: the loss and its tax reverse.
    beginSecuritiesMonth(catalog, bank.securities, bank.ledger, 1);
    markSecurities(catalog, bank.securities, bank.ledger, 1, { ...rates, curveYields: rates.curveYields.map((y) => y - 0.01) });
    accrueIncomeTax(catalog, bank, 1, { ...flags(1) });
    expect(bank.tax.dtaUnrealizedLosses).toBe(0);
    expect(bank.tax.dtlUnrealizedGains).toBe(Math.round(bank.securities.unrealized * standard));
    closePeriod(chart, bank.ledger);
    check(bank);
  });
});

describe('operating expenses and deposit insurance', () => {
  it('pays each expense line from its fixed amount, its balance drivers and what is added to it, growing each year', () => {
    const bank = newBank();
    const added = { annual: { premises: 240_000 }, oneTime: { professional: 5_000 } };
    payOperatingExpenses(catalog, bank, 0, added);
    closePeriod(chart, bank.ledger);
    const first = incomeStatement(chart, bank.ledger, 0, 0);
    const line = (id: string) => bankConfig.opex.lines.find((entry) => entry.id === id) ?? { annualFixed: NaN, perDollar: {} as { deposits?: number } };
    const paid = (code: string) => first.noninterestExpense.find((l) => l.code === code)?.amount;
    // No line keeps an amount of its own since Phase 7 stage 5: each is built in a game from staff, premises, vendors and marketing's budget.
    for (const id of ['salaries', 'premises', 'dataProcessing', 'marketing', 'professional', 'other']) expect([id, line(id).annualFixed, Object.keys(line(id).perDollar).length]).toEqual([id, 0, 0]);
    expect(paid('8320')).toBe(0);
    // What is added: a twelfth of a year, and what is spent once in full.
    expect(paid('8210')).toBe($(240_000 / 12));
    expect(paid('8330')).toBe($(5_000));
    expect(paid('8110')).toBe(0);
    for (let m = 1; m <= 12; m++) {
      payOperatingExpenses(catalog, bank, m, added);
      closePeriod(chart, bank.ledger);
    }
    // A year on, the fixed amounts and what is added have grown by a year's growth.
    const later = incomeStatement(chart, bank.ledger, 12, 12).noninterestExpense;
    expect(later.find((l) => l.code === '8210')?.amount).toBe(Math.round(($(240_000) * (1 + bankConfig.opex.annualGrowth)) / 12));
  });

  it('accrues deposit insurance monthly on assets less equity at the rate it was priced at, and pays it the next quarter', () => {
    const bank = newBank();
    const inflow = new Float64Array(catalog.deposits.length);
    inflow[0] = $(100_000_000);
    const none = new Float64Array(catalog.deposits.length);
    beginDepositMonth(catalog, bank.deposits, bank.ledger, 0, none);
    applyDepositFlows(catalog, bank.deposits, bank.ledger, 0, inflow, none);
    accrueDepositInsurance(catalog, bank, 0, 0.0009, true);
    // Base is the average of nothing and 100M of deposits; 9 basis points a year.
    expect(bank.assessmentAccrued).toBe($(50_000_000 * 0.0009 / 12));
    closePeriod(chart, bank.ledger);
    for (let m = 1; m <= 2; m++) {
      accrueDepositInsurance(catalog, bank, m, 0.0009, false);
      closePeriod(chart, bank.ledger);
    }
    const owed = bank.assessmentAccrued;
    // Each accrual is an expense, so equity slips and the base creeps up by a few dollars.
    expect(owed).toBeGreaterThan($(3_750 + 7_500 + 7_500));
    expect(owed).toBeLessThan($(3_750 + 7_500 + 7_500 + 5));
    const cash = cashBalance(catalog, bank);
    accrueDepositInsurance(catalog, bank, 3, 0.0009, true);
    expect(cash - cashBalance(catalog, bank)).toBe(owed);
    const afterPayment = bank.assessmentAccrued;
    expect(Math.abs(afterPayment - $(7_500))).toBeLessThan($(2));
    // At the rate the FDIC priced it at: five basis points, as a sound established bank pays.
    accrueDepositInsurance(catalog, bank, 3, 0.0005, false);
    expect(Math.abs(bank.assessmentAccrued - afterPayment - $(100_000_000 * 0.0005 / 12))).toBeLessThan($(2));
    check(bank);
  });
});

describe('regulatory capital', () => {
  function sized(depositsDollars: number, lossDollars: number, loansDollars = 0, reserved = true): PlayerBank {
    const bank = newBank();
    const inflow = new Float64Array(catalog.deposits.length);
    inflow[0] = $(depositsDollars);
    const none = new Float64Array(catalog.deposits.length);
    beginDepositMonth(catalog, bank.deposits, bank.ledger, 0, none);
    applyDepositFlows(catalog, bank.deposits, bank.ledger, 0, inflow, none);
    if (loansDollars > 0) {
      const volume = new Float64Array(catalog.loans.length * catalog.tiers);
      volume[catalog.tiers + 2] = $(loansDollars / 2); // commercial, 100% weight
      volume[2 * catalog.tiers + 2] = $(loansDollars / 2); // mortgages, 50% weight
      beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, loanParams(catalog, rates));
      originateLoans(catalog, bank.loans, bank.ledger, 0, volume, new Float64Array(volume.length).fill(0.07), new Float64Array(volume.length));
      provideForLoans(catalog, bank.loans, bank.ledger, 0);
    }
    if (!reserved) assumeSupport(bank);
    if (lossDollars > 0) post(chart, bank.ledger, { period: 0, phase: 'opex', source: 'test.loss', lines: [debit('8390', $(lossDollars)), credit(roles.cash, $(lossDollars))] });
    accrueIncomeTax(catalog, bank, 0, { ...flags(0) });
    closePeriod(chart, bank.ledger);
    return bank;
  }

  it('measures a new bank holding only cash as well capitalized on its leverage ratio', () => {
    const bank = sized(0, 0);
    const capital = measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 0 });
    expect(capital.cet1).toBe($(28_500_000));
    expect(capital.riskWeightedAssets).toBe(0);
    expect(capital.leverageRatio).toBe(1);
    expect(capital.category).toBe('wellCapitalized');
    expect(capital.deNovoLeverageShortfall).toBe(false);
    check(bank);
  });

  it('deducts NOL assets first, then timing assets over 25% and risk weights the balance', () => {
    const bank = sized(200_000_000, 26_000_000, 160_000_000, false);
    const capital = measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 0 });
    const loss = $(27_500_000 * 0.27);
    expect(capital.deductedLossCarryforwardDta).toBe(loss);
    const before = capital.tangibleEquity - loss;
    const kept = Math.round(before * 0.25);
    expect(capital.deductedTimingDta).toBeGreaterThan(0);
    expect(capital.deductedTimingDta).toBe(bank.tax.dtaTimingDifferences - kept);
    expect(capital.items.find(i => i.id === 'deferredTaxAssets')).toMatchObject({ exposure: kept, weight: 2.5 });
    expect(capital.cet1).toBe(before - capital.deductedTimingDta);
    expect(capital.leverageAssets).toBe(capital.totalAssets - loss - capital.deductedTimingDta);
    check(bank);
  });

  it('weights assets by risk and counts the allowance as Tier 2 up to its cap', () => {
    const bank = sized(200_000_000, 0, 160_000_000);
    const capital = measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 0 });
    const item = (id: string) => capital.items.find((i) => i.id === id);
    // A loan is carried net of the fee taken on it and not yet earned: 0.5% on the business loans, 0.75% on the mortgages.
    expect(item('loan:ci_term')).toEqual({ id: 'loan:ci_term', exposure: $(80_000_000 - 400_000), weight: 1 });
    expect(item('loan:res_1st_fixed30')).toEqual({ id: 'loan:res_1st_fixed30', exposure: $(80_000_000 - 600_000), weight: 0.5 });
    expect(item('cash')?.weight).toBe(0);
    expect(capital.riskWeightedAssets).toBe($(79_600_000 + 39_700_000));
    const allowance = -ledgerBalance(catalog, bank.ledger, roles.allowance);
    // The allowance is larger than 1.25% of risk-weighted assets, so only that much counts.
    expect(allowance).toBeGreaterThan($(1_500_000));
    expect(capital.tier2).toBe(Math.round($(119_300_000) * 0.0125));
    // The fees are not income until they are earned, so they are no part of capital yet.
    expect(capital.cet1).toBe($(28_500_000) - allowance);
    expect(capital.cet1Ratio).toBeCloseTo(capital.cet1 / $(119_300_000), 12);
    expect(capital.totalRatio).toBeGreaterThan(capital.tier1Ratio);
    expect(capital.leverageRatio).toBeCloseTo(capital.tier1 / capital.totalAssets, 12);
    expect(capital.category).toBe('wellCapitalized');
    check(bank);
  });

  it('walks down the prompt corrective action categories as capital falls', () => {
    const category = (loss: number) => measureCapital(catalog, sized(400_000_000, loss, 300_000_000), 0, { monthsIntoQuarter: 1, monthsOpen: 40 }).category;
    expect(category(0)).toBe('wellCapitalized'); // leverage about 5.5%, after the day's provision for the loans' whole lives
    expect(category(4_000_000)).toBe('adequatelyCapitalized'); // leverage under 5%
    expect(category(9_000_000)).toBe('undercapitalized'); // leverage under 4%
    expect(category(13_500_000)).toBe('significantlyUndercapitalized'); // leverage under 3%
    expect(category(20_000_000)).toBe('criticallyUndercapitalized'); // tangible equity under 2% of assets
  });

  it('flags a leverage ratio under 8% during the first three years only', () => {
    const bank = sized(400_000_000, 0, 300_000_000);
    expect(measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 35 }).deNovoLeverageShortfall).toBe(true);
    expect(measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 36 }).deNovoLeverageShortfall).toBe(false);
    expect(measureCapital(catalog, sized(200_000_000, 0), 0, { monthsIntoQuarter: 1, monthsOpen: 5 }).deNovoLeverageShortfall).toBe(false);
  });

  it('applies the community bank leverage ratio framework with its grace period', () => {
    const atQuarterEnd = (bank: PlayerBank) => {
      closePeriod(chart, bank.ledger);
      closePeriod(chart, bank.ledger);
      return bank;
    };
    const strong = atQuarterEnd(sized(200_000_000, 0, 150_000_000));
    expect(measureCapital(catalog, strong, 2, { monthsIntoQuarter: 3, monthsOpen: 40 }).cblr).toBe('notElected');
    strong.cblrElected = true;
    expect(measureCapital(catalog, strong, 2, { monthsIntoQuarter: 3, monthsOpen: 40 }).cblr).toBe('qualifying');

    // About 7.6%: inside the grace range for four quarter ends, then out.
    const slipping = atQuarterEnd(sized(320_000_000, 0, 250_000_000));
    // The framework held it at the close before (2026-12-29, the owner's decision 9.R.1).
    slipping.capital = { ...measureCapital(catalog, slipping, 2, { monthsIntoQuarter: 3, monthsOpen: 40 }), cblr: 'qualifying' };
    slipping.cblrElected = true;
    for (let quarter = 0; quarter < 4; quarter++) {
      const capital = measureCapital(catalog, slipping, 2, { monthsIntoQuarter: 3, monthsOpen: 40 });
      expect(capital.leverageRatio).toBeGreaterThan(0.07);
      expect(capital.leverageRatio).toBeLessThan(0.08);
      expect(capital.cblr).toBe('grace');
      expect(capital.wellCapitalized).toBe(true);
    }
    expect(slipping.cblrGraceQuartersUsed).toBe(4);
    expect(measureCapital(catalog, slipping, 2, { monthsIntoQuarter: 3, monthsOpen: 40 }).cblr).toBe('notQualifying');
    check(slipping);

    const weak = atQuarterEnd(sized(450_000_000, 0, 300_000_000));
    weak.cblrElected = true;
    expect(measureCapital(catalog, weak, 2, { monthsIntoQuarter: 3, monthsOpen: 40 }).cblr).toBe('notQualifying');
  });

  it('averages assets over the quarter for the leverage ratio', () => {
    const bank = sized(0, 0);
    const inflow = new Float64Array(catalog.deposits.length);
    inflow[0] = $(60_000_000);
    const none = new Float64Array(catalog.deposits.length);
    beginDepositMonth(catalog, bank.deposits, bank.ledger, 1, none);
    applyDepositFlows(catalog, bank.deposits, bank.ledger, 1, inflow, none);
    closePeriod(chart, bank.ledger);
    const capital = measureCapital(catalog, bank, 1, { monthsIntoQuarter: 2, monthsOpen: 1 });
    expect(capital.totalAssets).toBe($(88_500_000));
    expect(capital.leverageAssets).toBe($(58_500_000));
    expect(capital.leverageRatio).toBeCloseTo(28.5 / 58.5, 12);
  });

  it('catches a stored ratio that does not follow from its components', () => {
    const bank = sized(200_000_000, 0, 160_000_000);
    const capital = measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 0 });
    check(bank);
    bank.capital = { ...capital, cet1Ratio: capital.cet1Ratio + 0.01 };
    expect(checkBank(catalog, bank).join('\n')).toContain('stored cet1Ratio');
    bank.capital = { ...capital, items: capital.items.slice(1) };
    expect(checkBank(catalog, bank).join('\n')).toMatch(/riskWeightedAssets|exposures add to/);
  });
});

describe('a bank over ten years, with expenses, tax and capital', () => {
  const loanPlan = createLoanPlan(catalog);
  const depositPlan = createDepositPlan(catalog);

  function fullMonth(bank: PlayerBank, m: number): void {
    const market = { countyDeposits: 2_000_000_000, monthsOpen: m };
    const { ledger, loans, deposits, securities } = bank;
    const params = loanParams(catalog, rates);
    const f = flags(m);
    beginBankMonth(catalog, bank);
    catalog.deposits.forEach((p, i) => (deposits.rate[i] = p.type === 'nib' ? 0 : marketDepositRate(catalog, rates, i)));
    planDeposits(catalog, deposits, rates, market, depositPlan);
    planLoans(catalog, rates, market, { pricingLevel: catalog.loans.map(() => 3), standardsLevel: catalog.loans.map(() => 3) }, loanPlan);
    beginLoanMonth(catalog, loans, ledger, m, f.quarterStart, params);
    beginDepositMonth(catalog, deposits, ledger, m, depositPlan.renewalShare);
    beginSecuritiesMonth(catalog, securities, ledger, m);
    applyDepositFlows(catalog, deposits, ledger, m, depositPlan.inflow, depositPlan.outflow);
    originateLoans(catalog, loans, ledger, m, loanPlan.volume, loanPlan.coupon, loanPlan.spread);
    runOffLoans(catalog, loans, ledger, m, params);
    const spare = cashBalance(catalog, bank) - $(2_000_000);
    if (spare > 0) buySecurities(catalog, securities, ledger, m, rates, { classIndex: 1, designation: 'afs', maturityMonths: 36, amount: Math.round(spare / 2) });
    chargeOffLoans(catalog, loans, ledger, m);
    provideForLoans(catalog, loans, ledger, m);
    markSecurities(catalog, securities, ledger, m, rates);
    accrueLoanInterest(catalog, loans, ledger, m);
    accrueDepositInterest(catalog, deposits, ledger, m);
    accrueSecuritiesInterest(catalog, securities, ledger, m);
    // Salaries are built from staff, and premises and vendors from what the bank runs on, in a game (`game/staffing.ts`, `game/operations.ts`): this bank pays a small team's year and a new bank's premises and vendors as fixed amounts on the lines.
    payOperatingExpenses(catalog, bank, m, { annual: { salaries: TEAM, ...RUNS_ON }, oneTime: {} });
    accrueDepositInsurance(catalog, bank, m, m < 60 ? 0.0009 : 0.0005, f.quarterStart);
    if (f.quarterStart) payIncomeTax(catalog, bank, m);
    accrueCashInterest(catalog, bank, m, rates.iorb);
    accrueIncomeTax(catalog, bank, m, { ...f });
    closePeriod(chart, ledger);
    measureCapital(catalog, bank, m, { monthsIntoQuarter: monthsIntoQuarter(m), monthsOpen: m });
    const failures = checkBank(catalog, bank);
    if (failures.length > 0) throw new Error(`month ${m}:\n${failures.join('\n')}`);
  }

  it('ties every month, loses money early, and stays well capitalized', () => {
    const bank = newBank();
    const lines: string[] = [];
    for (let m = 0; m < 120; m++) {
      fullMonth(bank, m);
      if ((m + 1) % 12 === 0) {
        const t = incomeStatement(chart, bank.ledger, m - 11, m).totals;
        const c = bank.capital;
        const f = (x: number) => (x / 1e8).toFixed(2);
        lines.push(`y${(m + 1) / 12} assets ${f(c?.totalAssets ?? 0)} pretax ${f(t.pretaxIncome)} tax ${f(t.incomeTax)} NI ${f(t.netIncome)} opex ${f(t.noninterestExpense)} lev ${((c?.leverageRatio ?? 0) * 100).toFixed(1)} cet1 ${((c?.cet1Ratio ?? 0) * 100).toFixed(1)} nol ${f(bank.tax.nol)} va ${bank.tax.valuationAllowanceInPlace}`);
      }
    }
    if (process.env.DENOVO_PRINT) writeFileSync(process.env.DENOVO_PRINT, lines.join('\n'));
    const first = incomeStatement(chart, bank.ledger, 0, 11).totals;
    expect(first.netIncome).toBeLessThan(0);
    expect(first.incomeTax).toBe(0);
    // Every fixed amount is paid in the first year, before what balances add.
    expect(first.noninterestExpense).toBeGreaterThan($(bankConfig.opex.lines.reduce((sum, entry) => sum + entry.annualFixed, 0) + TEAM + Object.values(RUNS_ON).reduce((sum, amount) => sum + amount, 0)));
    expect(bank.capital?.wellCapitalized).toBe(true);
    expect(bank.capital?.deNovoLeverageShortfall).toBe(false);
    expect(cashBalance(catalog, bank)).toBeGreaterThan(0);
    const sheet = balanceSheet(chart, bank.ledger, 119);
    expect(sheet.totalAssets).toBe(sheet.totalLiabilities + sheet.totalEquity);
  });
});
