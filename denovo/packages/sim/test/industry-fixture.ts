/**
 * A made-up industry for tests: a few banks in the layout of `institutions/seeds.*`. Every
 * figure is a fixture, not game data. Amounts are dollars.
 */
import { LOAN_BOOKS, REPRICING_BUCKETS, SEASONING_BUCKETS, YIELD_GROUPS, bankSeedsMetaSchema, banksFileSchema, decodeColumns, encodeColumns, type ColumnSpec, type ColumnType } from '@denovo/data-schema';
import type { IndustryAssets } from '../src/index';

const M = 1e6;
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const loanColumn = (book: string) => `loan${cap(book)}`;

const YIELD_GROUP_OF: Record<string, (typeof YIELD_GROUPS)[number]> = { mortgage: 'residential', homeEquity: 'residential', ci: 'ci', card: 'card', auto: 'consumer', personal: 'consumer' };
const groupOf = (book: string) => YIELD_GROUP_OF[book] ?? (/^(cre|multifamily|construction|land|farmland)/.test(book) ? 'commercialRealEstate' : 'otherLoans');

const SHEET: readonly (readonly [string, 'asset' | 'contraAsset' | 'liability' | 'equity', string])[] = [
  ['cash', 'asset', 'cash'],
  ['fedFundsSold', 'asset', 'cash'],
  ...(['secTreasuryAgency', 'secMunicipal', 'secAgencyMbs', 'secOtherMbs', 'secOtherDebt', 'equitySecurities', 'tradingAssets'] as const).map((name) => [name, 'asset', 'securities'] as const),
  ...LOAN_BOOKS.map((book) => [loanColumn(book), 'asset', 'loans'] as const),
  ['allowance', 'contraAsset', 'loans'],
  ...(['premises', 'otherRealEstate', 'goodwill', 'otherIntangibles', 'otherAssets'] as const).map((name) => [name, 'asset', 'other'] as const),
  ...(['depNoninterest', 'depInterestChecking', 'depMoneyMarket', 'depSavings', 'depTimeSmall', 'depTimeLarge', 'depForeign'] as const).map((name) => [name, 'liability', 'deposits'] as const),
  ...(['fedFundsPurchased', 'fhlbAdvances', 'otherBorrowings', 'subordinatedDebt'] as const).map((name) => [name, 'liability', 'borrowings'] as const),
  ...(['tradingLiabilities', 'otherLiabilities'] as const).map((name) => [name, 'liability', 'other'] as const),
  ...(['preferredStock', 'commonStock', 'retainedEarnings', 'aoci', 'otherEquity', 'noncontrollingInterests'] as const).map((name) => [name, 'equity', 'equity'] as const),
];
const INCOME: readonly (readonly [string, 1 | -1])[] = [
  ['incLoans', 1], ['incSecurities', 1], ['incBalances', 1], ['incOtherInterest', 1],
  ['expTransaction', -1], ['expSavings', -1], ['expTime', -1], ['expForeignDeposits', -1], ['expFedFunds', -1], ['expBorrowings', -1], ['expOtherInterest', -1],
  ['expProvision', -1], ['incServiceCharges', 1], ['incFiduciary', 1], ['incBrokerageInsurance', 1], ['incMortgageBanking', 1], ['incTrading', 1], ['incOtherNoninterest', 1], ['incOneTime', 1],
  ['expSalaries', -1], ['expPremises', -1], ['expIntangibles', -1], ['expOtherNoninterest', -1], ['expTaxes', -1],
];
const DEPOSIT_DRIFT = [['expTransaction', 'depositDriftTransaction'], ['expSavings', 'depositDriftSavings'], ['expTime', 'depositDriftTime']] as const;
/** Columns that are neither balance sheet nor income lines: dividends declared in the year. */
const MEMO = ['divCommon', 'divPreferred'];
const BETAS = ['betaRising', 'betaFalling', 'betaRisingTransaction', 'betaFallingTransaction', 'betaRisingSavings', 'betaFallingSavings', 'betaRisingTime', 'betaFallingTime'];
const PARAMETERS = ['standardsLevel', 'depositCost', 'yieldPremium', 'loanGrowth', 'depositGrowth', 'payoutRatio', 'efficiencyRatio', 'noninterestIncomeShare', 'marketingToAssets', ...BETAS, ...YIELD_GROUPS.map((group) => `yield${cap(group)}`)];
/** Betas every fixture bank has unless it says otherwise: a tenth of a rise in the policy rate reaches checking accounts, a fifth savings, half time deposits; less on the way down. */
const DEFAULT_PARAMETERS: Readonly<Record<string, number>> = { betaRising: 0.35, betaFalling: 0.2, betaRisingTransaction: 0.1, betaFallingTransaction: 0.05, betaRisingSavings: 0.2, betaFallingSavings: 0.1, betaRisingTime: 0.5, betaFallingTime: 0.4, payoutRatio: 0.4, efficiencyRatio: 0.6, noninterestIncomeShare: 0.1, marketingToAssets: 0.0006 };

/** What a fixture bank is given; every column left out is zero, and retained earnings take what makes the bank tie. */
export interface FixtureBank {
  readonly name: string;
  readonly community?: boolean;
  /** By column of the seeds. */
  readonly values: Readonly<Record<string, number>>;
}

/** Bank 0: a community lender with a year of income. Bank 1: a larger bank with tighter standards. Bank 2: opened this spring. Bank 3: a branch with no filing. */
export const FIXTURE_BANKS: readonly FixtureBank[] = [
  {
    name: 'Alder Bank', community: true, values: { filed: 1, incQuarters: 4, peerGroup: 0, standardsLevel: 3, depositCost: 0.02, loanGrowth: 0.06, depositGrowth: 0.03, divCommon: 4 * M,
    cash: 40 * M, secTreasuryAgency: 60 * M, secMunicipal: 40 * M, equitySecurities: 2 * M,
    loanMortgage: 300 * M, loanCi: 200 * M, loanAuto: 100 * M, loanCreOffice: 50 * M, allowance: 8 * M, premises: 10 * M, otherAssets: 6 * M,
    depNoninterest: 150 * M, depInterestChecking: 100 * M, depMoneyMarket: 120 * M, depSavings: 80 * M, depTimeSmall: 150 * M, depTimeLarge: 50 * M, fhlbAdvances: 40 * M, otherLiabilities: 10 * M, commonStock: 20 * M,
    yieldResidential: 0.06, yieldCi: 0.075, yieldConsumer: 0.08, yieldCommercialRealEstate: 0.065, yieldCard: 0.13, yieldOtherLoans: 0.066,
    incLoans: 44 * M, incSecurities: 3 * M, incBalances: 1.5 * M, expTransaction: 1 * M, expSavings: 4 * M, expTime: 7 * M, expBorrowings: 1.6 * M,
    expProvision: 2 * M, incServiceCharges: 3 * M, incOneTime: 1 * M, expSalaries: 14 * M, expOtherNoninterest: 8 * M, expTaxes: 3 * M, incNetIncome: 11.9 * M, incAverageAssets: 780 * M, employees: 120,
    chargeOffMortgage: 0.001, chargeOffCi: 0.006, chargeOffAuto: 0.008,
    seasonMortgageQ0to1: 0.1, seasonMortgageQ2to3: 0.1, seasonMortgageQ4to7: 0.2, seasonMortgageQ8to11: 0.2, seasonMortgageQ12to19: 0.2, seasonMortgageQ20plus: 0.2,
    seasonCiQ0to1: 0.5, seasonCiQ2to3: 0.5, seasonAutoQ0to1: 1,
    secRepriceMonths3: 0.1, secRepriceMonths12: 0.2, secRepriceYears3: 0.3, secRepriceYears5: 0.4,
  } },
  {
    name: 'Birch National Bank', values: { filed: 1, incQuarters: 4, peerGroup: 1, standardsLevel: 4.5, depositCost: 0.025, loanGrowth: 0.02, depositGrowth: 0.05, yieldPremium: -0.002, divCommon: 40 * M,
    cash: 500 * M, secAgencyMbs: 2000 * M, tradingAssets: 100 * M,
    loanMortgage: 2000 * M, loanCi: 3000 * M, loanCard: 500 * M, loanMultifamily: 800 * M, loanFundFinance: 200 * M, allowance: 90 * M, goodwill: 150 * M, otherAssets: 140 * M,
    depNoninterest: 2000 * M, depInterestChecking: 1500 * M, depMoneyMarket: 2500 * M, depSavings: 500 * M, depTimeSmall: 600 * M, depTimeLarge: 400 * M, depForeign: 300 * M, otherBorrowings: 500 * M, subordinatedDebt: 100 * M, otherLiabilities: 100 * M, commonStock: 200 * M, aoci: -80 * M,
    yieldResidential: 0.058, yieldCi: 0.07, yieldConsumer: 0.08, yieldCommercialRealEstate: 0.062, yieldCard: 0.14, yieldOtherLoans: 0.064,
    incLoans: 430 * M, incSecurities: 70 * M, incBalances: 18 * M, expTransaction: 15 * M, expSavings: 60 * M, expTime: 38 * M, expForeignDeposits: 9 * M, expBorrowings: 30 * M,
    expProvision: 40 * M, incServiceCharges: 60 * M, expSalaries: 150 * M, expOtherNoninterest: 110 * M, expTaxes: 26 * M, incNetIncome: 100 * M, incAverageAssets: 9000 * M, employees: 1100,
    chargeOffCard: 0.04, chargeOffCi: 0.004,
    seasonMortgageQ20plus: 1, seasonCiQ4to7: 1, seasonCardQ0to1: 1, seasonMultifamilyQ8to11: 0.5, seasonMultifamilyQ12to19: 0.5,
  } },
  {
    name: 'Cedar Bank', community: true, values: { filed: 1, incQuarters: 0, peerGroup: 0, standardsLevel: 3, depositCost: 0.021,
    cash: 30 * M, secTreasuryAgency: 5 * M, loanCi: 10 * M, allowance: 0.1 * M, otherAssets: 1 * M,
    depNoninterest: 5 * M, depMoneyMarket: 15 * M, depTimeSmall: 6 * M, commonStock: 25 * M,
    yieldResidential: 0.06, yieldCi: 0.075, yieldConsumer: 0.08, yieldCommercialRealEstate: 0.065, yieldCard: 0.13, yieldOtherLoans: 0.066,
    incBalances: 0.4 * M, incSecurities: 2 * M, expSavings: 3 * M, expSalaries: 6 * M, incNetIncome: -6.6 * M, incAverageAssets: 40 * M,
    seasonCiQ0to1: 1, secRepriceYears3: 1,
  } },
  {
    name: 'Dogwood Branch', values: { filed: 0, incQuarters: 0, peerGroup: 0, standardsLevel: 3, depositCost: 0.021,
    cash: 60 * M, depNoninterest: 20 * M, depMoneyMarket: 30 * M, otherLiabilities: 10 * M,
    yieldResidential: 0.06, yieldCi: 0.075, yieldConsumer: 0.08, yieldCommercialRealEstate: 0.065, yieldCard: 0.13, yieldOtherLoans: 0.066, incAverageAssets: 60 * M,
  } },
];

export interface FixtureOptions {
  readonly banks?: readonly FixtureBank[];
  /** Columns to leave out of the table, to test what the model refuses. */
  readonly without?: readonly string[];
}

export function industryFixture(options: FixtureOptions = {}): IndustryAssets {
  const banks = options.banks ?? FIXTURE_BANKS;
  const n = banks.length;
  const columns: { name: string; type: ColumnType; unit: string; label: string }[] = [];
  const add = (name: string, type: ColumnType, unit: string) => columns.push({ name, type, unit, label: name });
  add('filed', 'u8', 'flags');
  add('peerGroup', 'u8', 'level');
  add('incQuarters', 'u8', 'quarters');
  add('incAverageAssets', 'f64', 'dollars');
  add('incNetIncome', 'f64', 'dollarsPerYear');
  for (const [name] of SHEET) add(name, 'f64', 'dollars');
  for (const [name] of INCOME) add(name, 'f64', 'dollarsPerYear');
  for (const name of MEMO) add(name, 'f64', 'dollarsPerYear');
  for (const book of LOAN_BOOKS) {
    for (const prefix of ['pastDue30', 'pastDue90', 'nonaccrual']) add(`${prefix}${cap(book)}`, 'f32', 'share');
    add(`chargeOff${cap(book)}`, 'f32', 'rate');
    for (const bucket of SEASONING_BUCKETS) add(`season${cap(book)}${cap(bucket.id)}`, 'f32', 'share');
  }
  for (const bucket of REPRICING_BUCKETS) {
    add(`loanReprice${cap(bucket)}`, 'f32', 'share');
    add(`secReprice${cap(bucket)}`, 'f32', 'share');
  }
  for (const name of PARAMETERS) add(name, 'f32', name === 'standardsLevel' ? 'level' : 'rate');
  // How far the yields and deposit costs of the latest quarters stand from the year's: nothing, unless a bank says otherwise.
  for (const group of YIELD_GROUPS) add(`yieldDrift${cap(group)}`, 'f32', 'rate');
  for (const [, column] of DEPOSIT_DRIFT) add(column, 'f32', 'rate');
  // What the filings say of deposits beyond their lines: nothing, unless a bank says otherwise.
  for (const name of ['depUninsured', 'depBrokered', 'depReciprocal', 'depListing', 'depPublic']) add(name, 'f64', 'dollars');
  add('depAccounts', 'f64', 'count');
  add('employees', 'f64', 'count');
  // And of their securities: at cost, none held to maturity, unless a bank says otherwise.
  for (const name of ['secUnrealizedGain', 'secHeldToMaturity']) add(name, 'f64', 'dollars');
  // And of their capital: tier 1 is their equity and their leverage is measured on their assets; none filed risk-weighted assets, which the weights then give.
  for (const name of ['capCet1', 'capTier1', 'capTotal', 'capRiskWeightedAssets', 'capLeverageAssets']) add(name, 'f64', 'dollars');
  add('capCommunityBankLeverage', 'u8', 'flags');

  // Retained earnings take whatever makes each bank's balance sheet tie.
  const valueOf = (bank: FixtureBank, name: string): number => {
    if (bank.values[name] !== undefined) return bank.values[name] as number;
    if (name === 'capCet1' || name === 'capTier1') return SHEET.reduce((equity, [line, , group]) => (group === 'equity' ? equity + valueOf(bank, line) : equity), 0);
    if (name === 'capLeverageAssets') return SHEET.reduce((sum, [line, side]) => sum + (side === 'asset' ? 1 : side === 'contraAsset' ? -1 : 0) * (bank.values[line] ?? 0), 0);
    if (name !== 'retainedEarnings') return DEFAULT_PARAMETERS[name] ?? 0;
    return SHEET.reduce((net, [line, side]) => (line === 'retainedEarnings' ? net : net + (side === 'asset' ? 1 : -1) * (bank.values[line] ?? 0)), 0);
  };
  const kept = columns.filter((column) => !options.without?.includes(column.name));
  const specs: ColumnSpec[] = kept.map((column) => ({ name: column.name, type: column.type, values: banks.map((bank) => valueOf(bank, column.name)) }));
  const meta = bankSeedsMetaSchema.parse({
    schemaVersion: 1,
    count: n,
    asOf: '2026-06-30',
    file: 'seeds.bin',
    quarters: ['2025Q3', '2025Q4', '2026Q1', '2026Q2'],
    columns,
    balanceSheet: SHEET.map(([column, side, group]) => ({ column, label: column, side, group })),
    income: INCOME.map(([column, sign]) => ({ column, label: column, sign })),
    netIncomeColumn: 'incNetIncome',
    books: LOAN_BOOKS.map((book) => ({
      id: book,
      label: `Book ${book}`,
      column: loanColumn(book),
      pastDue30Column: `pastDue30${cap(book)}`,
      pastDue90Column: `pastDue90${cap(book)}`,
      nonaccrualColumn: `nonaccrual${cap(book)}`,
      chargeOffColumn: `chargeOff${cap(book)}`,
      seasoningColumns: SEASONING_BUCKETS.map((bucket) => `season${cap(book)}${cap(bucket.id)}`),
      yieldGroup: groupOf(book),
      runoff: 0.2,
      national: 0,
    })),
    seasoningBuckets: SEASONING_BUCKETS.map((bucket) => ({ ...bucket })),
    yieldGroups: YIELD_GROUPS.map((id) => ({ id, label: id, column: `yield${cap(id)}`, driftColumn: `yieldDrift${cap(id)}` })),
    depositDrift: DEPOSIT_DRIFT.map(([expenseColumn, column]) => ({ expenseColumn, column })),
    repricing: { buckets: [...REPRICING_BUCKETS], loanColumns: REPRICING_BUCKETS.map((bucket) => `loanReprice${cap(bucket)}`), securitiesColumns: REPRICING_BUCKETS.map((bucket) => `secReprice${cap(bucket)}`) },
    parameters: PARAMETERS.map((column) => ({ column, label: column, anchorBit: null, median: 0 })),
    anchoredColumn: 'filed',
    peerGroups: [{ label: 'Under $1 billion', minAssets: 0, banks: 3 }, { label: '$1 billion and over', minAssets: 1e9, banks: 1 }],
    peerGroupColumn: 'peerGroup',
    businesses: { column: 'filed', flags: [] },
    filedColumn: 'filed',
  });
  const file = banksFileSchema.parse({
    schemaVersion: 1,
    banks: banks.map((bank, id) => ({
      id,
      name: bank.name,
      bkClass: 'NM',
      regulator: 'FDIC',
      charter: 'state',
      hc: null,
      hqCounty: id,
      established: '1990-01-01',
      specGroup: 4,
      listing: 'private',
      exchange: null,
      offices: 1,
      assets: SHEET.reduce((sum, [line, side]) => sum + (side === 'asset' ? 1 : side === 'contraAsset' ? -1 : 0) * (bank.values[line] ?? 0), 0),
      deposits: SHEET.reduce((sum, [line, , group]) => sum + (group === 'deposits' ? (bank.values[line] ?? 0) : 0), 0),
      flags: { communityBank: Boolean(bank.community), mutual: false, industrial: false, sCorp: false, deNovo: false, trustPowers: false },
    })),
  });
  return { banks: file, seeds: { meta, table: decodeColumns(encodeColumns(n, specs)) } };
}
