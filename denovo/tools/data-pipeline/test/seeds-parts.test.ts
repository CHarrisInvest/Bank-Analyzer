import { describe, expect, it } from 'vitest';
import { SEASONING_BUCKETS } from '@denovo/data-schema';
import { quarterlyAverages } from '../src/seeds/build';
import { buildFootprint } from '../src/seeds/footprint';
import { History, quarterLabel } from '../src/seeds/history';
import { buildHcSeed, chooseFiler, parseY9 } from '../src/seeds/holding';
import { INCOME_LINES, balanceLines, bookDefs, buildIncome, buildSheet, tieOut } from '../src/seeds/sheet';
import { groupMedians, leastSquares, median, quantile, ranksWithinGroups, seasoningShares } from '../src/seeds/stats';
import { loadCallReportMapping, resolveQuarter, type CallQuarter } from '../src/tam/call-report';
import { loadLoanFeeTamConfig } from '../src/tam/config';

const quarter = (asOf: string, rows: Record<number, Record<string, number>>, absent: string[] = []): CallQuarter => {
  const items = [...new Set(Object.values(rows).flatMap((row) => Object.keys(row)))];
  return { asOf, items, index: new Map(items.map((item, at) => [item, at])), rows: new Map(Object.entries(rows).map(([rssd, row]) => [Number(rssd), Float64Array.from(items, (item) => row[item] ?? 0)])), absent: new Set(absent) };
};

describe('call report quarters', () => {
  it('reads counts as plain numbers and lists lines the form did not have', async () => {
    const mapping = await loadCallReportMapping();
    const cells = new Map([[7, new Map([['RIAD4150', 12], ['RIAD4340', 5], ['RCON2170', 900]])]]);
    const read = resolveQuarter('2026-06-30', cells, new Set(['RIAD4150', 'RIAD4340', 'RCON2170']), mapping, ['income', 'staff', 'balanceSheet']);
    const value = (item: string) => read.rows.get(7)?.[read.index.get(item) ?? -1];
    expect(value('employees')).toBe(12);
    expect(value('netIncome')).toBe(5000);
    expect(value('totalAssets')).toBe(900_000);
    expect(read.absent.has('provision')).toBe(true);
    expect(read.absent.has('netIncome')).toBe(false);
  });
});

describe('filing history', () => {
  const history = new History([
    quarter('2025-09-30', { 1: { ni: 30, assets: 100 } }),
    quarter('2025-12-31', { 1: { ni: 45, assets: 110 }, 2: { ni: 8, assets: 50 } }),
    quarter('2026-03-31', { 1: { ni: 10, assets: 120 }, 2: { ni: 3, assets: 60 } }),
    quarter('2026-06-30', { 1: { ni: 24, assets: 130 }, 2: { ni: 7, assets: 70 } }, ['gone']),
  ]);

  it('labels quarters and refuses a gap', () => {
    expect(quarterLabel('2026-06-30')).toBe('2026Q2');
    expect(history.labels).toEqual(['2025Q3', '2025Q4', '2026Q1', '2026Q2']);
    expect(() => new History([quarter('2025-09-30', {}), quarter('2026-03-31', {})])).toThrow(/not consecutive/);
  });

  it('turns year-to-date figures into quarterly flows', () => {
    expect(history.flow(1, 'ni', 1)).toBe(15);
    expect(history.flow(1, 'ni', 2)).toBe(10);
    expect(history.flow(1, 'ni', 3)).toBe(14);
    // No earlier quarter of the same year to subtract: the first quarter read, and a bank's first filing.
    expect(history.flow(1, 'ni', 0)).toBeNaN();
    expect(history.flow(2, 'ni', 1)).toBeNaN();
    expect(history.flowQuarters(1, 4)).toEqual([1, 2, 3]);
    expect(history.flowQuarters(2, 4)).toEqual([2, 3]);
    expect(history.yearly(1, 'ni', [1, 2, 3])).toBeCloseTo((39 * 4) / 3, 12);
    expect(history.yearly(2, 'ni', [])).toBe(0);
    expect(history.mean(1, 'assets', [2, 3])).toBe(125);
  });

  it('tells a bank that did not file from a line the form lacked', () => {
    expect(history.value(2, 'assets', 0)).toBeNaN();
    expect(history.value(1, 'unknown', 0)).toBe(0);
    expect(() => history.value(1, 'unknown')).toThrow(/was not read/);
    expect(history.carries('ni', 3)).toBe(true);
    expect(history.carries('gone', 3)).toBe(false);
    expect(history.carries('unknown', 0)).toBe(false);
  });
});

describe('balance sheet and income lines', async () => {
  const tam = await loadLoanFeeTamConfig();
  const books = bookDefs(tam, 'Abroad');
  const lines = balanceLines(books);
  const reader = (values: Record<string, number>) => (item: string) => values[item] ?? 0;

  it('ties out whatever the filing says, as long as the filing does', () => {
    const filing = {
      cashInterest: 40, htmSecurities: 100, afsSecurities: 200, treasuryHtm: 60, municipalAfs: 50, agencyPassThroughAfs: 120,
      firstLien: 500, ci: 300, creNonOwner: 100, unearnedIncome: 9, totalLoans: 891, totalLoansConsolidated: 941,
      allowance: 20, premises: 30, intangibles: 15, goodwill: 10, totalAssets: 1400,
      domesticDeposits: 1000, noninterestDeposits: 300, transactionAccounts: 250, moneyMarket: 300, otherSavings: 300, timeUnder100: 100, time100to250: 50, timeOver250: 50,
      foreignDeposits: 40, otherBorrowedMoney: 100, fhlbAdvances: 60, totalLiabilities: 1230, commonStock: 20, surplus: 30, retainedEarnings: 110, aoci: -10, totalEquity: 170,
    };
    const sheet = buildSheet(reader(filing), books, tam.loanTotalItems);
    const v = sheet.values;
    expect(tieOut(lines, (column) => v[column] ?? 0)).toBeCloseTo(0, 9);
    expect(sheet.reportedGap).toBe(0);
    // The loan lines are scaled to the schedule total, which is net of unearned income.
    expect(v.loanMortgage).toBeCloseTo((500 * 891) / 900, 9);
    expect(v.loanCreOffice).toBeCloseTo((100 * 0.2 * 891) / 900, 9);
    expect(v.loanForeignOffice).toBe(50);
    expect(sheet.books.reduce((sum, value) => sum + value, 0)).toBeCloseTo(941, 9);
    expect(sheet.loanLinesGap).toBeCloseTo(0, 9);
    expect([v.secTreasuryAgency, v.secMunicipal, v.secAgencyMbs, v.secOtherDebt]).toEqual([60, 50, 120, 70]);
    expect([v.goodwill, v.otherIntangibles]).toEqual([10, 5]);
    // More noninterest-bearing deposits than transaction accounts: money market and savings give way.
    expect([v.depNoninterest, v.depInterestChecking, v.depMoneyMarket, v.depSavings, v.depTimeSmall, v.depTimeLarge]).toEqual([300, 0, 250, 250, 150, 50]);
    expect([v.fhlbAdvances, v.otherBorrowings, v.otherEquity]).toEqual([60, 40, 20]);
  });

  it('keeps every deposit line at or above zero', () => {
    const v = buildSheet(reader({ domesticDeposits: 100, noninterestDeposits: 130, transactionAccounts: 20, moneyMarket: 50, timeOver250: 90, totalLiabilities: 100, totalAssets: 100 }), books, tam.loanTotalItems).values;
    expect([v.depNoninterest, v.depInterestChecking, v.depMoneyMarket, v.depSavings, v.depTimeSmall, v.depTimeLarge]).toEqual([100, 0, 0, 0, 0, 0]);
    const usual = buildSheet(reader({ domesticDeposits: 100, noninterestDeposits: 30, transactionAccounts: 45, moneyMarket: 25, otherSavings: 10, timeUnder100: 20 }), books, tam.loanTotalItems).values;
    expect([usual.depNoninterest, usual.depInterestChecking, usual.depMoneyMarket, usual.depSavings, usual.depTimeSmall]).toEqual([30, 15, 25, 10, 20]);
  });

  it('prefers the reported uninsured estimate and otherwise derives one from large accounts', () => {
    const derived = buildSheet(reader({ domesticDeposits: 5_000_000, depositsOver250: 1_000_000, accountsOver250: 2 }), books, tam.loanTotalItems).values;
    expect(derived.depUninsured).toBe(500_000);
    expect(buildSheet(reader({ domesticDeposits: 5_000_000, depositsOver250: 1_000_000, accountsOver250: 2, uninsuredEstimate: 700_000 }), books, tam.loanTotalItems).values.depUninsured).toBe(700_000);
  });

  it('makes the income lines add up to net income', () => {
    const income = buildIncome(
      reader({
        loanInterest: 80, leaseIncome: 2, securitiesInterest: 16, balancesInterest: 4, totalInterestIncome: 105, savingsInterest: 20, timeSmallInterest: 12, totalInterestExpense: 35,
        provision: 4, serviceCharges: 8, loanSaleGains: 3, otherAssetGains: 1, totalNoninterestIncome: 16, securitiesGains: 2, salaries: 28, premisesExpense: 4, goodwillImpairment: 5,
        totalNoninterestExpense: 50, incomeTaxes: 7, netIncome: 27,
      }),
    );
    expect(INCOME_LINES.reduce((sum, entry) => sum + entry.sign * (income[entry.column] ?? 0), 0)).toBeCloseTo(27, 9);
    expect(income).toMatchObject({ incLoans: 82, incOtherInterest: 3, expOtherInterest: 3, incMortgageBanking: 3, incOtherNoninterest: 4, expIntangibles: 5, expOtherNoninterest: 13 });
    // Gains on securities (2) and on other assets (1).
    expect(income.incOneTime).toBeCloseTo(3, 9);
  });
});

describe('statistics', () => {
  it('finds medians, quantiles and standings within groups', () => {
    expect(median([3, Number.NaN, 1, 2])).toBe(2);
    expect(median([])).toBeNaN();
    expect(quantile([10, 20, 30, 40, 50], 0.25)).toBe(20);
    expect(groupMedians([1, 2, 3, 10, Number.NaN], [0, 0, 0, 1, 1], 2, 2)).toEqual([2, 2.5]);
    expect(Array.from(ranksWithinGroups([5, 1, 5, Number.NaN, 9], [0, 0, 0, 0, 1], 2))).toEqual([2 / 3, 1 / 6, 2 / 3, Number.NaN, 0.5]);
  });

  it('fits a line', () => {
    const x = [1, 2, 3, 4, 5];
    const fit = leastSquares(x.map((value) => 2 + 3 * value), x.map((value) => [1, value]));
    expect(fit[0]).toBeCloseTo(2, 9);
    expect(fit[1]).toBeCloseTo(3, 9);
    expect(() => leastSquares([1, 2], [[1, 1], [1, 1]])).toThrow(/no unique solution/);
  });
});

describe('loan seasoning', () => {
  const s = 0.8 ** 0.25;
  const shares = (balances: number[], growth = 0.25) => seasoningShares(balances, 0.2, growth, SEASONING_BUCKETS);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

  it('gives a level book the steady-state shape', () => {
    for (const balances of [[], [100], [100, 100], Array.from({ length: 19 }, () => 100)]) {
      const result = shares(balances);
      expect(sum(result)).toBeCloseTo(1, 12);
      expect(result[0]).toBeCloseTo(1 - s ** 2, 12);
      expect(result[5]).toBeCloseTo(s ** 20, 12);
    }
  });

  it('dates growth as new loans and a jump as acquired ones', () => {
    const grown = shares([100, 100, 120]);
    // The latest quarter originated 120 less what survived of 100; the one before, 100 less the same.
    expect(grown[0]).toBeCloseTo((120 - 100 * s + (100 - 100 * s) * s) / 120, 12);
    expect(sum(grown)).toBeCloseTo(1, 12);
    const acquired = shares([100, 200]);
    const originated = 125 - 100 * s;
    expect(acquired[0]).toBeCloseTo((originated + (200 - originated) * (1 - s)) / 200, 12);
    expect(shares([0, 50])[0]).toBeCloseTo(1, 12);
    expect(shares([100, 0])).toEqual(shares([]));
  });
});

describe('loan footprint', () => {
  it('cuts local banks back to the county stock and sends the rest elsewhere', () => {
    const placed = buildFootprint({
      banks: 3,
      counties: 3,
      pairs: [{ inst: 0, county: 0, weight: 100 }, { inst: 0, county: 1, weight: 300 }, { inst: 1, county: 1, weight: 5 }],
      book: [500, 30, 70],
      stock: [100, 300, 800],
    });
    expect(placed.bankShare).toBe(0.5);
    // County 0 has room for 50 and bank 0 wants 125; county 1 has room for 150 and the two want 405.
    expect(Array.from(placed.local)).toEqual([50, (375 * 150) / 405, (30 * 150) / 405]);
    expect(placed.cappedCounties).toBe(2);
    expect(placed.remote[2]).toBe(70);
    const local = Array.from(placed.local).reduce((sum, value) => sum + value, 0);
    expect(local + Array.from(placed.remote).reduce((sum, value) => sum + value, 0)).toBeCloseTo(600, 9);
  });
});

describe('holding companies', () => {
  const file = (rows: Record<number, Record<string, number>>) => parseY9([`RSSD9001^${['BHCK2170', 'BHCK3210', 'BHCK4340', 'BHCK4460', 'BHCP2170', 'BHCP3210', 'BHCP3239', 'BHCP4073', 'BHSP2170', 'BHSP3210', 'BHSP3239', 'BHSP8519'].join('^')}`,
    ...Object.entries(rows).map(([rssd, row]) => [rssd, ...['BHCK2170', 'BHCK3210', 'BHCK4340', 'BHCK4460', 'BHCP2170', 'BHCP3210', 'BHCP3239', 'BHCP4073', 'BHSP2170', 'BHSP3210', 'BHSP3239', 'BHSP8519'].map((code) => row[code] ?? '')].join('^'))].join('\n'));
  const latest = file({ 20: { BHSP2170: 200, BHSP3210: 160, BHSP3239: 150, BHSP8519: 2000 }, 30: { BHCK2170: 9000, BHCK3210: 800, BHCK4340: 60, BHCK4460: 20, BHCP2170: 1000, BHCP3210: 800, BHCP3239: 900, BHCP4073: 6 }, 31: { BHSP2170: 5 } });
  const y9 = { latest, yearEnd: file({ 30: { BHCK4340: 100, BHCP4073: 10 } }), yearAgo: file({ 30: { BHCK4340: 40, BHCP4073: 4 } }) };
  const banks = { assets: 1_500_000, equity: 140_000, netIncome: 9_000 };

  it('reads amounts in dollars and picks the company that files', () => {
    expect(latest.get(20)?.get('BHSP2170')).toBe(200_000);
    expect(chooseFiler([20, 30], latest)).toBe(20);
    expect(chooseFiler([10, 31, 30], latest)).toBe(30);
    expect(chooseFiler([10, 11], latest)).toBe(10);
  });

  it('builds a seed from each kind of filing and from none', () => {
    const small = buildHcSeed([20], banks, y9, '2026-06-30');
    expect(small).toMatchObject({ source: 1, parentAssets: 200_000, parentEquity: 160_000, parentLiabilities: 40_000, parentInvestmentInBanks: 150_000, consolidatedAssets: 2_000_000, nonbankAssets: 500_000 });
    expect(small.doubleLeverage).toBeCloseTo(150 / 160, 12);
    const large = buildHcSeed([30], banks, y9, '2026-06-30');
    // Income over twelve months: this year to date, plus last year, less last year to the same date.
    expect(large).toMatchObject({ source: 3, consolidatedAssets: 9_000_000, consolidatedEquity: 800_000, netIncome: 120_000, parentInterestExpense: 12_000, parentLiabilities: 200_000 });
    // No earlier files for this line: the half year is doubled.
    expect(large.commonDividends).toBe(40_000);
    expect(buildHcSeed([99], banks, y9, '2026-06-30')).toMatchObject({ source: 0, parentAssets: 140_000, parentEquity: 140_000, parentLiabilities: 0, consolidatedAssets: 1_500_000, netIncome: 9_000, doubleLeverage: 1 });
  });
});

describe('federal funds rate', () => {
  it('averages whole quarters only', () => {
    const rates = quarterlyAverages('date,FEDFUNDS\n2025-10-01,4.0\n2025-11-01,4.3\n2025-12-01,4.6\n2026-01-01,5.0\n2026-02-01,5.0\n', 'FEDFUNDS.csv', 'FEDFUNDS');
    expect([...rates.keys()]).toEqual(['2025Q4']);
    expect(rates.get('2025Q4')).toBeCloseTo(0.043, 12);
  });
});
