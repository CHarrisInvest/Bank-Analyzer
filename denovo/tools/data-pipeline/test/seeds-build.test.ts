import { describe, expect, it } from 'vitest';
import { BRANCH_FILE_COLUMNS, LOAN_MARKETS, NATIONAL_LOAN_POOLS, decodeColumns, encodeColumns, loanFeeTamMetaSchema, type LoanFeeTamMeta } from '@denovo/data-schema';
import { buildBankSeeds, type SeedInputs } from '../src/seeds/build';
import { bankSeedsConfigSchema, loadBankSeedsConfig, type BankSeedsConfig } from '../src/seeds/config';
import { History } from '../src/seeds/history';
import { parseY9 } from '../src/seeds/holding';
import { renderSeedsReport } from '../src/seeds/report';
import { loadCallReportMapping, type CallQuarter } from '../src/tam/call-report';
import { loadLoanFeeTamConfig } from '../src/tam/config';

/**
 * Three banks over six quarters, 2025Q1 to 2026Q2. Bank 0 (RSSD 11) files throughout, bank 1
 * (RSSD 12) only in 2026, bank 2 (RSSD 13) never. Amounts are millions of dollars.
 */
const M = 1e6;
const ENDS = ['2025-03-31', '2025-06-30', '2025-09-30', '2025-12-31', '2026-03-31', '2026-06-30'];
const mapping = await loadCallReportMapping();
const ITEMS = Object.values(mapping.sections).flatMap((section) => Object.keys(section.items));
const row = (millions: Record<string, number>, plain: Record<string, number> = {}) => Float64Array.from(ITEMS, (item) => plain[item] ?? (millions[item] ?? 0) * M);

const BALANCES = {
  cashNoninterest: 10, cashInterest: 40, htmSecurities: 100, htmCost: 100, htmFairValue: 90, afsSecurities: 200, afsCost: 220, treasuryHtm: 60, municipalAfs: 50, agencyPassThroughAfs: 120,
  firstLien: 500, ci: 300, creNonOwner: 100, totalLoans: 900, totalLoansConsolidated: 950, loansHeldForInvestment: 940, loansHeldForSale: 10,
  allowance: 20, premises: 30, intangibles: 15, goodwill: 10, totalAssets: 1350,
  domesticDeposits: 1000, noninterestDeposits: 300, transactionAccounts: 250, moneyMarket: 300, otherSavings: 300, timeUnder100: 100, time100to250: 50, timeOver250: 50,
  foreignDeposits: 40, otherBorrowedMoney: 100, fhlbAdvances: 60, subordinatedDebt: 10, totalLiabilities: 1200, commonStock: 20, surplus: 30, retainedEarnings: 110, aoci: -10, totalEquity: 150,
  avgAssets: 1300, avgLoans: 900, avgResidentialLoans: 500, avgCiLoans: 300, avgOtherRealEstateLoans: 100, avgSavings: 500, avgTimeSmall: 150, avgTimeLarge: 50,
  tier1: 130, cet1: 130, leverageAssets: 1300, firstLienPastDue30: 5, totalPastDue30: 14, ciNonaccrual: 6, totalNonaccrual: 6, totalPastDue90: 3,
  firstLienReprice3m: 300, otherLoansReprice15y: 100, debtReprice3y: 30, otherMbsLifeOver3y: 10,
};
/** What bank 0 earns in each quarter; interest on savings rises through 2025. */
const SAVINGS = [2, 3, 4, 5, 5, 5];
const flows = (q: number): Record<string, number> => {
  const savings = SAVINGS[q] ?? 0;
  return {
    loanInterest: 20, residentialLoanInterest: 10, ciLoanInterest: 6, otherRealEstateLoanInterest: 2, securitiesInterest: 4, balancesInterest: 1, totalInterestIncome: 25,
    savingsInterest: savings, timeSmallInterest: 3, totalInterestExpense: savings + 3, provision: 1, serviceCharges: 2, totalNoninterestIncome: 4, securitiesGains: 0.5,
    salaries: 7, premisesExpense: 1, totalNoninterestExpense: 12, incomeTaxes: 2, netIncome: 25 - (savings + 3) - 1 + 4 + 0.5 - 12 - 2, commonDividends: 3, ciChargeOffs: 0.75, totalChargeOffs: 1, totalRecoveries: 0.25,
  };
};
const yearToDate = (q: number): Record<string, number> => {
  const out: Record<string, number> = {};
  for (let k = q - (q % 4); k <= q; k += 1) for (const [item, value] of Object.entries(flows(k))) out[item] = (out[item] ?? 0) + value;
  return out;
};
const NEW_BANK = { cashInterest: 100, totalAssets: 100, domesticDeposits: 80, noninterestDeposits: 80, transactionAccounts: 80, totalLiabilities: 80, retainedEarnings: 20, totalEquity: 20, avgAssets: 100, tier1: 20, cet1: 20, leverageAssets: 100 };

const quarters = (change: (q: number, millions: Record<string, number>) => Record<string, number> = (_, millions) => millions): CallQuarter[] =>
  ENDS.map((asOf, q) => {
    const rows = new Map([[11, row(change(q, { ...BALANCES, ...yearToDate(q) }), { cblr: 1, employees: 120, accountsOver250: 10, accounts250OrLess: 990, depositsOver250: 4 * M })]]);
    // The new bank earns 2 of interest a quarter and pays 1.5 in salaries, year to date.
    const opened = q - 3;
    if (q >= 4) rows.set(12, row({ ...NEW_BANK, netIncome: q === 4 ? 1 : 3, balancesInterest: 2 * opened, totalInterestIncome: 2 * opened, salaries: 1.5 * opened, totalNoninterestExpense: 1.5 * opened, serviceCharges: 0.5 * opened, totalNoninterestIncome: 0.5 * opened }));
    return { asOf, items: ITEMS, index: new Map(ITEMS.map((item, at) => [item, at])), rows, absent: new Set<string>() };
  });

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const STOCK: Record<string, number[]> = { mortgage: [100, 300, 600], ci: [1000, 1000, 1000] };
const tamMeta: LoanFeeTamMeta = loanFeeTamMetaSchema.parse({
  schemaVersion: 1, count: 3, asOf: '2026-06-30', file: 'loan-fee-tam.bin', columns: [],
  loans: LOAN_MARKETS.map((id) => ({
    id, label: `Market ${id}`, products: ['p'], stockColumn: `stock${cap(id)}`, otherShare: 0, national: { banks: 0, creditUnions: 0, other: 0, stock: 0 }, flow: { column: null, turnover: id === 'mortgage' ? 0.2 : 0.5, national: 0 },
  })),
  mortgage: { year: 2025, purchaseColumn: 'a', refinanceColumn: 'b', governmentShareColumn: 'c', flagColumn: 'd', national: { purchase: 0, refinance: 0, governmentShare: 0 } },
  smallLoans: [], levels: ['reported'], nationalPools: NATIONAL_LOAN_POOLS.map((id) => ({ id, label: `Pool ${id}`, banks: 0 })), fees: [],
});
const tam = decodeColumns(encodeColumns(3, LOAN_MARKETS.map((id) => ({ name: `stock${cap(id)}`, type: 'f32' as const, values: (STOCK[id] ?? [0, 0, 0]).map((value) => value * M) }))));
const OFFICES = [{ inst: 0, county: 0, adjustedDeposits: 100 }, { inst: 0, county: 1, adjustedDeposits: 300 }, { inst: 1, county: 2, adjustedDeposits: 80 }, { inst: 2, county: 2, adjustedDeposits: 0 }];
const branches = decodeColumns(encodeColumns(OFFICES.length, BRANCH_FILE_COLUMNS.map((spec) => ({ name: spec.name, type: spec.type, values: OFFICES.map((office) => (office as Record<string, number>)[spec.name] ?? (spec.name === 'establishedYear' ? 1990 : 0)) }))));

const inputs = (history: History): SeedInputs => ({
  asOf: '2026-06-30',
  banks: [{ id: 0, name: 'Alder Bank', assets: 1350 * M, deposits: 1040 * M }, { id: 1, name: 'Birch Bank', assets: 100 * M, deposits: 80 * M }, { id: 2, name: 'Cedar Branch', assets: 50 * M, deposits: 60 * M }],
  bankRssd: [11, 12, 13],
  holdingCompanies: [{ id: 0, name: 'Alder Bancorp', banks: [0] }, { id: 1, name: 'Birch Holdings', banks: [1] }],
  hcFilers: [[900, 901], [902]],
  history,
  fedFunds: new Map([['2025Q1', 0.01], ['2025Q4', 0.04], ['2026Q2', 0.03]]),
  y9: { latest: parseY9('RSSD9001^BHSP2170^BHSP3210^BHSP3239\n901^200000^160000^150000\n'), yearEnd: null, yearAgo: null },
  tamConfig: TAM_CONFIG,
  tamMeta,
  tam,
  branches,
});
const TAM_CONFIG = await loadLoanFeeTamConfig();
const BASE = await loadBankSeedsConfig();
const CONFIG: BankSeedsConfig = bankSeedsConfigSchema.parse({
  ...BASE,
  peerGroups: [{ label: 'All banks', minAssets: 0 }],
  minPeers: 1,
  betas: { ...BASE.betas, rising: { from: '2025Q1', to: '2025Q4' }, falling: { from: '2025Q4', to: '2026Q2' } },
  growth: { ...BASE.growth, quarters: 4 },
  gates: { ...BASE.gates, minBanksWithCallReport: 0.6, maxMarketGap: 1, minHoldingCompaniesWithFiling: 0.5, netInterestMargin: { min: 0, max: 1 } },
});
const assets = buildBankSeeds(inputs(new History(quarters())), CONFIG);
const table = decodeColumns(assets.seeds);
const at = (name: string, bank = 0): number => {
  const values = table.columns[name];
  if (!values) throw new Error(`no column ${name}`);
  return values[bank] ?? Number.NaN;
};
const net = (bank: number): number => assets.meta.balanceSheet.reduce((sum, line) => sum + (line.side === 'asset' ? 1 : -1) * at(line.column, bank), 0);

describe('bank seeds build', () => {
  it('passes its checks and writes every column the description names', () => {
    expect(assets.summary.gates.filter((gate) => !gate.pass)).toEqual([]);
    expect(Object.keys(table.columns).sort()).toEqual(assets.meta.columns.map((column) => column.name).sort());
    expect(assets.meta.quarters).toEqual(['2025Q1', '2025Q2', '2025Q3', '2025Q4', '2026Q1', '2026Q2']);
    expect(assets.summary).toMatchObject({ banks: 3, filed: 2, notFiled: [2] });
    for (const book of assets.meta.books) for (const column of [book.column, book.pastDue30Column, book.chargeOffColumn, ...book.seasoningColumns]) expect(table.columns[column]).toBeDefined();
  });

  it('gives every bank a balance sheet that ties out', () => {
    for (const bank of [0, 1, 2]) expect(Math.abs(net(bank))).toBeLessThan(0.01);
    expect([at('cash'), at('secOtherDebt'), at('loanMortgage'), at('loanCreOffice'), at('loanForeignOffice'), at('otherAssets')]).toEqual([50 * M, 70 * M, 500 * M, 20 * M, 50 * M, 25 * M]);
    expect([at('depNoninterest'), at('depMoneyMarket'), at('depSavings'), at('depTimeSmall'), at('depTimeLarge'), at('depForeign')]).toEqual([300 * M, 250 * M, 250 * M, 150 * M, 50 * M, 40 * M]);
    expect([at('fhlbAdvances'), at('otherBorrowings'), at('otherLiabilities'), at('commonStock'), at('otherEquity')]).toEqual([60 * M, 40 * M, 50 * M, 50 * M, 0]);
    expect([at('secUnrealizedGain'), at('depUninsured'), at('depAccounts'), at('employees'), at('capTier1'), at('capCommunityBankLeverage')]).toEqual([-30 * M, 1.5 * M, 1000, 120, 130 * M, 1]);
    expect(at('leverageRatio')).toBeCloseTo(0.1, 6);
  });

  it('turns year-to-date income into a year of income that adds up to net income', () => {
    // The latest four quarters: savings interest of 4, 5, 5 and 5.
    expect(at('incLoans')).toBe(80 * M);
    expect(at('expSavings')).toBe(19 * M);
    expect(at('incOneTime')).toBeCloseTo(2 * M, 3);
    expect(at('incNetIncome')).toBeCloseTo((4 * 14.5 - 19 - 12) * M, 3);
    expect(at('divCommon')).toBe(12 * M);
    expect([at('incQuarters', 0), at('incQuarters', 1)]).toEqual([4, 2]);
    // The new bank earned 1 and then 2 in its two quarters.
    expect(at('incNetIncome', 1)).toBe(6 * M);
    for (const bank of [0, 1, 2]) {
      const lines = assets.meta.income.reduce((sum, line) => sum + line.sign * at(line.column, bank), 0);
      expect(lines).toBeCloseTo(at(assets.meta.netIncomeColumn, bank), 3);
    }
  });

  it('measures betas, yields and loan quality from the filings', () => {
    expect(at('betaRisingSavings')).toBeCloseTo((0.04 - 0.016) / 0.03, 6);
    expect(at('betaRising')).toBeCloseTo((32 / 700 - 20 / 700) / 0.03, 6);
    expect(at('betaFalling')).toBe(0);
    expect(at('depositCost')).toBeCloseTo(31 / 700, 6);
    expect([at('yieldResidential'), at('yieldCi'), at('yieldCommercialRealEstate')].map((value) => Math.round(value * 1e6) / 1e6)).toEqual([0.08, 0.08, 0.08]);
    // Loans outside the named groups earn what is left: 80 - 72 on 900 - 900 of balance, so no figure of their own.
    expect(assets.summary.parameters.find((entry) => entry.column === 'yieldOtherLoans')).toMatchObject({ own: 0, anchored: 3 });
    expect(at('pastDue30Mortgage')).toBeCloseTo(0.01, 6);
    expect(at('nonaccrualCi')).toBeCloseTo(0.02, 6);
    expect(at('chargeOffCi')).toBeCloseTo(3 / 300, 6);
    // What the named lines leave of the totals belongs to the other loans: 9 past due on the 50 booked abroad, capped at all of them.
    expect(at('pastDue30ForeignOffice')).toBeCloseTo(9 / 50, 6);
    expect(at('noncurrentRate')).toBeCloseTo(9 / 950, 6);
    expect(at('chargeOffRate')).toBeCloseTo(3 / 950, 6);
    expect(at('efficiencyRatio')).toBeCloseTo(48 / (100 - 31 + 16), 6);
    // Dividends of 3 a quarter on the 45 earned over the six quarters filed.
    expect(at('payoutRatio')).toBeCloseTo(18 / 45, 6);
    expect(at('assetGrowth')).toBe(0);
    expect([at('loanRepriceMonths3'), at('loanRepriceYears15'), at('secRepriceYears3'), at('secRepriceYears15')]).toEqual([0.75, 0.25, 0.75, 0.25]);
  });

  it('says where yields and deposit costs stand now, against the year', () => {
    // Savings cost 4, 5, 5 and 5 over the year on 500 of balances, and 5 in each of the latest two quarters.
    expect(at('depositDriftSavings')).toBeCloseTo(20 / 500 - 19 / 500, 6);
    expect(at('depositDriftTime')).toBe(0);
    expect([at('yieldDriftResidential'), at('yieldDriftCi')]).toEqual([0, 0]);
    expect(assets.meta.yieldGroups.map((group) => group.driftColumn)).toEqual(assets.meta.yieldGroups.map((group) => group.column.replace('yield', 'yieldDrift')));
    expect(assets.meta.depositDrift).toEqual([{ expenseColumn: 'expTransaction', column: 'depositDriftTransaction' }, { expenseColumn: 'expSavings', column: 'depositDriftSavings' }, { expenseColumn: 'expTime', column: 'depositDriftTime' }]);
    // Business loans that earn 7.5 a quarter in 2026 where they earned 6: 10% lately on 300, against 9% over the year.
    const rising = buildBankSeeds(inputs(new History(quarters((q, millions) => (q >= 4 ? { ...millions, ciLoanInterest: 7.5 * (q - 3), loanInterest: (millions.loanInterest ?? 0) + 1.5 * (q - 3) } : millions)))), CONFIG);
    const risen = decodeColumns(rising.seeds).columns;
    expect(risen.yieldCi?.[0]).toBeCloseTo(0.09, 6);
    expect(risen.yieldDriftCi?.[0]).toBeCloseTo(0.01, 6);
    // A wild quarter is held near the year's figure.
    const wild = buildBankSeeds(inputs(new History(quarters((q, millions) => (q >= 4 ? { ...millions, ciLoanInterest: 30 * (q - 3), loanInterest: (millions.loanInterest ?? 0) + 24 * (q - 3) } : millions)))), CONFIG);
    expect(decodeColumns(wild.seeds).columns.yieldDriftCi?.[0]).toBeCloseTo(CONFIG.recent.maxDrift, 6);
    // The new bank has no year of income to stand against.
    expect(at('depositDriftSavings', 1)).toBe(0);
  });

  it('takes a bank to follow rates down a set share as far as up, where the filings read stop before the cuts', () => {
    // Seeds as of a date before the cuts: the window for them is not among the quarters read.
    const before = bankSeedsConfigSchema.parse({ ...CONFIG, betas: { ...CONFIG.betas, falling: { from: '2026Q3', to: '2027Q4' } } });
    const early = decodeColumns(buildBankSeeds(inputs(new History(quarters())), before).seeds).columns;
    expect(early.betaFallingSavings?.[0]).toBeCloseTo(((0.04 - 0.016) / 0.03) * CONFIG.betas.fallingShareOfRising, 6);
    expect(early.betaFalling?.[0]).toBeCloseTo((early.betaRising?.[0] as number) * CONFIG.betas.fallingShareOfRising, 6);
    // With the cuts in the filings, a bank's own beta for them is used, as above.
    expect(at('betaFalling')).toBe(0);
  });

  it('flags what a bank cannot show and fills it from its peers', () => {
    const bit = (name: string) => assets.meta.parameters.find((entry) => entry.column === name)?.anchorBit ?? -1;
    const flagged = (name: string, bank: number) => ((at('anchored', bank) >>> bit(name)) & 1) === 1;
    expect([flagged('betaRising', 0), flagged('betaRising', 1), flagged('betaRising', 2)]).toEqual([false, true, true]);
    expect(at('betaRising', 1)).toBeCloseTo(at('betaRising', 0), 6);
    expect(flagged('assetGrowth', 1)).toBe(true);
    expect(flagged('efficiencyRatio', 1)).toBe(true);
    expect([at('filed', 2), at('cash', 2), at('otherLiabilities', 2)]).toEqual([0, 60 * M, 0]);
    expect(assets.meta.balanceSheet.filter((line) => line.group === 'deposits').reduce((sum, line) => sum + at(line.column, 2), 0)).toBeCloseTo(60 * M, 3);
    expect(at('standardsLevel')).toBeGreaterThanOrEqual(1);
    expect(at('standardsLevel')).toBeLessThanOrEqual(5);
  });

  it('leaves a bank with less than a full run of quarters to its peers for everything that rests on income', () => {
    const bit = (name: string) => assets.meta.parameters.find((entry) => entry.column === name)?.anchorBit ?? -1;
    const flagged = (name: string, bank: number) => ((at('anchored', bank) >>> bit(name)) & 1) === 1;
    // Its own two quarters would give 3 of salaries on 5 of revenue; it takes the established bank's ratios instead.
    for (const name of ['efficiencyRatio', 'compensationToRevenue', 'serviceChargeRate', 'depositCost', 'chargeOffRate', 'payoutRatio']) {
      expect([name, flagged(name, 1)]).toEqual([name, true]);
      expect(at(name, 1)).toBeCloseTo(at(name, 0), 6);
    }
    expect(at('noninterestIncomeShare', 1)).toBeCloseTo(at('noninterestIncomeShare', 0), 6);
    // Its yearly lines stay as filed.
    expect([at('incBalances', 1), at('expSalaries', 1), at('incServiceCharges', 1)]).toEqual([8 * M, 6 * M, 2 * M]);
    // With a run of two quarters asked for, the same bank speaks for itself.
    const own = decodeColumns(buildBankSeeds(inputs(new History(quarters())), { ...CONFIG, runRateQuarters: 2 }).seeds);
    const value = (name: string) => own.columns[name]?.[1] ?? Number.NaN;
    expect(((value('anchored') >>> bit('efficiencyRatio')) & 1) === 1).toBe(false);
    expect(value('efficiencyRatio')).toBeCloseTo(6 / 10, 6);
    expect(value('noninterestIncomeShare')).toBeCloseTo(2 / 10, 6);
  });

  it('dates each book from its history', () => {
    const mortgage = assets.meta.books.find((book) => book.id === 'mortgage');
    const survive = 0.8 ** 0.25;
    expect(mortgage?.runoff).toBe(0.2);
    expect(at(mortgage?.seasoningColumns[0] ?? '')).toBeCloseTo(1 - survive ** 2, 6);
    for (const book of assets.meta.books) for (const bank of [0, 1, 2]) expect(book.seasoningColumns.reduce((sum, column) => sum + at(column, bank), 0)).toBeCloseTo(1, 5);
  });

  it('places loans in counties and leaves nothing out', () => {
    const footprint = decodeColumns(assets.footprint);
    expect(Array.from(footprint.columns['inst'] ?? [])).toEqual([0, 0, 1]);
    expect(Array.from(footprint.columns['county'] ?? [])).toEqual([0, 1, 2]);
    // Banks hold half the mortgage stock: room for 50 and 150 where bank 0 wants 125 and 375.
    expect(Array.from(footprint.columns['mortgage'] ?? [])).toEqual([50 * M, 150 * M, 0]);
    expect(at('remoteMortgage')).toBe(300 * M);
    // Banks hold a tenth of the business loan stock: room for 100 a county where bank 0 wants 75 and 225.
    expect(Array.from(footprint.columns['ci'] ?? [])).toEqual([75 * M, 100 * M, 0]);
    expect(at('remoteCi')).toBe(125 * M);
    for (const market of assets.footprintMeta.markets) expect(market.national.local + market.national.remote).toBeCloseTo(assets.meta.books.find((book) => book.id === market.id)?.national ?? -1, 3);
  });

  it('seeds holding companies from the filing of whichever company above the banks files', () => {
    const hc = decodeColumns(assets.hcSeeds);
    expect(Array.from(hc.columns['source'] ?? [])).toEqual([1, 0]);
    expect([hc.columns['parentLiabilities']?.[0], hc.columns['bankEquity']?.[0], hc.columns['parentEquity']?.[1], hc.columns['netIncome']?.[1]]).toEqual([40 * M, 150 * M, 20 * M, 6 * M]);
    expect(assets.summary.holdingCompanies).toMatchObject({ throughIntermediate: 1, largestWithoutFiling: [{ hc: 1, name: 'Birch Holdings', bankAssets: 100 * M }] });
  });

  it('fails its check when a filing does not tie out', () => {
    const off = buildBankSeeds(inputs(new History(quarters((q, millions) => (q === 5 ? { ...millions, totalAssets: 1351 } : millions)))), CONFIG);
    // The seed takes its totals from the filing, so it is off by the same amount.
    expect(off.summary.gates.slice(0, 2).map((gate) => gate.pass)).toEqual([false, false]);
    expect(off.summary.tieOut).toMatchObject({ worstReported: M, worstSeed: M });
  });

  it('stops when the latest quarter is not the as-of quarter or a book has no yield group', () => {
    expect(() => buildBankSeeds({ ...inputs(new History(quarters().slice(0, 5))) }, CONFIG)).toThrow(/latest call report quarter is 2026Q1/);
    const bad = { ...CONFIG, yieldGroups: CONFIG.yieldGroups.map((group) => ({ ...group, books: group.books.filter((book) => book !== 'auto') })) };
    expect(() => buildBankSeeds(inputs(new History(quarters())), bad)).toThrow(/no yield group for auto/);
  });

  it('renders the validation report', () => {
    const html = renderSeedsReport(assets);
    expect(html).toContain('Alder Bank');
    expect(html).toContain('Birch Holdings');
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
});
