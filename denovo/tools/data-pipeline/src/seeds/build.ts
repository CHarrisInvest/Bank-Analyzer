/**
 * Bank seeds stage (02_data_pipeline.md §6, 14_ai_banks_and_competition.md §2): every bank
 * starts as a copy of its own filings. From the call reports of 2021Q4 to the as-of quarter it
 * takes the starting balance sheet, a year of income, loan quality and seasoning by book,
 * regulatory capital and the traits its history reveals; from the FR Y-9 files, the holding
 * companies; and from the loan markets, where each bank's loans are.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { gameConfig } from '@denovo/config';
import {
  BUSINESS_FLAGS,
  HC_SOURCES,
  LOAN_MARKETS,
  REPRICING_BUCKETS,
  SEASONING_BUCKETS,
  bankSeedsMetaSchema,
  decodeColumns,
  encodeColumns,
  hcSeedsMetaSchema,
  loanFootprintMetaSchema,
  type Bank,
  type BankSeedsMeta,
  type ColumnTable,
  type ColumnType,
  type HcSeedsMeta,
  type HoldingCompany,
  type LoanFeeTamMeta,
  type LoanFootprintMeta,
} from '@denovo/data-schema';
import type { DepositAssets, Gate } from '../deposits/build';
import { parseCsv } from '../io/csv';
import type { InstitutionAssets } from '../institutions/build';
import { readNic } from '../institutions/nic';
import { quarterEnds } from '../raw/quarters';
import type { TamAssets } from '../tam/build';
import { loadCallReportMapping, readCallQuarter } from '../tam/call-report';
import type { LoanFeeTamConfig } from '../tam/config';
import type { BankSeedsConfig } from './config';
import { buildFootprint } from './footprint';
import { History, quarterLabel } from './history';
import { HC_COLUMNS, buildHcSeed, readY9, type HcColumn, type Y9Inputs } from './holding';
import { renderSeedsReport } from './report';
import { INCOME_LINES, MEMO_COLUMNS, balanceLines, bookColumn, bookDefs, buildIncome, buildSheet, repricing, tieOut } from './sheet';
import { clamp, groupMedians, leastSquares, median, quantile, ranksWithinGroups, seasoningShares } from './stats';

export interface SeedInputs {
  asOf: string;
  banks: readonly Pick<Bank, 'id' | 'name' | 'assets' | 'deposits'>[];
  /** RSSD id of each bank, by InstId. */
  bankRssd: readonly number[];
  holdingCompanies: readonly Pick<HoldingCompany, 'id' | 'name' | 'banks'>[];
  /** For each holding company, its own RSSD id first, then the other companies above its banks. */
  hcFilers: readonly (readonly number[])[];
  /** Call reports, oldest quarter first; the last is the as-of quarter with every section read. */
  history: History;
  /** Average federal funds rate of each quarter (label such as `2023Q4`), as a decimal. */
  fedFunds: ReadonlyMap<string, number>;
  y9: Y9Inputs;
  tamConfig: Pick<LoanFeeTamConfig, 'loans' | 'nationalPools' | 'loanTotalItems'>;
  tamMeta: LoanFeeTamMeta;
  /** `markets/loan-fee-tam.bin`. */
  tam: ColumnTable;
  /** `institutions/branches.bin` with adjusted deposits. */
  branches: ColumnTable;
}

interface Distribution {
  column: string;
  label: string;
  own: number;
  anchored: number;
  p5: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
}

export interface SeedsSummary {
  banks: number;
  filed: number;
  /** InstIds seeded from their deposits alone. */
  notFiled: number[];
  quarters: string[];
  filersByQuarter: number[];
  totals: { assets: number; loans: number; securities: number; deposits: number; equity: number; netIncome: number };
  ratios: { netInterestMargin: number; returnOnAssets: number; efficiency: number; depositCost: number; chargeOffRate: number; leverage: number };
  tieOut: { worstReported: number; worstSeed: number; worstLoanSchedule: number; worstLoanLines: number };
  /** Banks whose catch-all line is below zero by more than the tie-out tolerance. */
  negativeResiduals: { column: string; label: string; banks: number; worst: { inst: number; name: string; amount: number }[] }[];
  incomeQuarters: number[];
  books: { id: string; label: string; banks: number; market: number | null; holders: number; pastDue30: number; noncurrent: number; chargeOffRate: number; seasoning: number[] }[];
  parameters: Distribution[];
  peerGroups: { label: string; banks: number }[];
  businesses: { flag: string; banks: number }[];
  footprint: { id: string; label: string; local: number; remote: number; cappedCounties: number; remoteBanks: number }[];
  footprintPairs: number;
  holdingCompanies: {
    count: number;
    sources: { source: string; count: number; assets: number }[];
    /** Through a company between the holding company and its banks. */
    throughIntermediate: number;
    parentLiabilities: number;
    nonbankAssets: number;
    doubleLeverageOver1: number;
    largestWithoutFiling: { hc: number; name: string; bankAssets: number }[];
  };
  largest: { inst: number; name: string; assets: number; loans: number; deposits: number; equity: number; netIncome: number; standards: number; betaRising: number }[];
  assumptions: { what: string; value: string }[];
  gates: Gate[];
  files: { file: string; bytes: number; gzipBytes: number }[];
}

export interface SeedAssets {
  meta: BankSeedsMeta;
  seeds: Uint8Array;
  footprintMeta: LoanFootprintMeta;
  footprint: Uint8Array;
  hcMeta: HcSeedsMeta;
  hcSeeds: Uint8Array;
  summary: SeedsSummary;
}

const SEEDS_FILE = 'seeds.bin';
const FOOTPRINT_FILE = 'loan-footprint.bin';
const HC_FILE = 'hc-seeds.bin';
const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const pct = (value: number, digits = 1): string => `${(value * 100).toFixed(digits)}%`;
const total = (values: ArrayLike<number>): number => {
  let out = 0;
  for (let i = 0; i < values.length; i += 1) out += values[i] ?? 0;
  return out;
};

type Unit = BankSeedsMeta['columns'][number]['unit'];
interface Column {
  name: string;
  type: ColumnType;
  unit: Unit;
  label: string;
  values: Float64Array;
}

/** Parameters the bank's own filings may fail to give; the position is the bit of the `anchored` column. */
const ANCHORED = [
  ['betaRising', 'Deposit beta, 2022-2023 rate increases: change in the cost of interest-bearing deposits over the change in the federal funds rate'],
  ['betaFalling', 'Deposit beta, 2024-2025 rate cuts'],
  ['betaRisingTransaction', 'Beta of interest-bearing transaction accounts, rate increases'],
  ['betaFallingTransaction', 'Beta of interest-bearing transaction accounts, rate cuts'],
  ['betaRisingSavings', 'Beta of savings and money market accounts, rate increases'],
  ['betaFallingSavings', 'Beta of savings and money market accounts, rate cuts'],
  ['betaRisingTime', 'Beta of time deposits, rate increases'],
  ['betaFallingTime', 'Beta of time deposits, rate cuts'],
  ['depositCost', 'Cost of interest-bearing deposits over the latest year'],
  ['depositCostRank', 'Standing of the deposit cost among peers (0 lowest, 1 highest)'],
  ['yieldPremium', 'Loan yield above the peer median, group by group, weighted by the bank’s own mix'],
  ['yieldPremiumRank', 'Standing of the loan yield premium among peers'],
  ['chargeOffRate', 'Net charge-offs a year over average loans, latest three years'],
  ['noncurrentRate', 'Loans 90 days or more past due or on nonaccrual, over loans'],
  ['standardsLevel', 'Credit standards level, 1 very loose to 5 very tight'],
  ['serviceChargeRate', 'Service charges on deposit accounts over deposits'],
  ['marketingToAssets', 'Advertising and marketing expense over average assets'],
  ['efficiencyRatio', 'Noninterest expense over revenue, without one-time items'],
  ['efficiencyResidual', 'Efficiency ratio above what size and business mix explain'],
  ['compensationToRevenue', 'Salaries and benefits over revenue'],
  ['payoutRatio', 'Dividends over net income, latest two years'],
  ['assetGrowth', 'Yearly growth of assets, latest two years'],
  ['loanGrowth', 'Yearly growth of loans, latest two years'],
  ['depositGrowth', 'Yearly growth of deposits, latest two years'],
  ['depositGrowthVolatility', 'Standard deviation of quarterly deposit growth'],
  ['yieldResidential', 'Yield on loans secured by homes'],
  ['yieldCommercialRealEstate', 'Yield on other real estate loans'],
  ['yieldCi', 'Yield on commercial and industrial loans'],
  ['yieldCard', 'Yield on credit cards'],
  ['yieldConsumer', 'Yield on other consumer loans'],
  ['yieldOtherLoans', 'Yield on all other loans and leases'],
] as const;
type AnchoredName = (typeof ANCHORED)[number][0];
const RATE_PARAMETERS = new Set<string>(['depositCost', 'yieldPremium', 'chargeOffRate', 'assetGrowth', 'loanGrowth', 'depositGrowth']);

/** Parameters every filing gives. */
const PLAIN = [
  ['leverageRatio', 'Tier 1 capital over average assets for the leverage ratio'],
  ['noninterestIncomeShare', 'Noninterest income over revenue, without one-time items'],
  ['mortgageBankingShare', 'Loan servicing fees and gains on loan sales over revenue'],
  ['fiduciaryFeeRate', 'Fiduciary income over trust, retirement and investment agency assets'],
] as const;

/** Kinds of deposit whose interest the income statement reports, with the income line of the seeds that holds it. */
const DEPOSIT_DRIFT = [
  { suffix: 'Transaction', expense: 'expTransaction', label: 'Interest-bearing transaction accounts' },
  { suffix: 'Savings', expense: 'expSavings', label: 'Savings and money market accounts' },
  { suffix: 'Time', expense: 'expTime', label: 'Time deposits' },
] as const;

const CAPITAL_COLUMNS = [
  ['capCet1', 'cet1', 'Common equity tier 1 capital'],
  ['capTier1', 'tier1', 'Tier 1 capital'],
  ['capTotal', 'totalCapital', 'Total capital (zero for banks on the community bank leverage ratio)'],
  ['capRiskWeightedAssets', 'riskWeightedAssets', 'Risk-weighted assets (zero for banks on the community bank leverage ratio)'],
  ['capLeverageAssets', 'leverageAssets', 'Average assets for the leverage ratio'],
] as const;

export function buildBankSeeds(inputs: SeedInputs, config: BankSeedsConfig): SeedAssets {
  const { history } = inputs;
  const n = inputs.banks.length;
  const latest = history.latest;
  if (history.labels[latest] !== quarterLabel(inputs.asOf)) throw new Error(`bank seeds: the latest call report quarter is ${history.labels[latest]}, not ${inputs.asOf}`);
  const books = bookDefs(inputs.tamConfig, config.foreignOfficeLabel);
  const lines = balanceLines(books);

  // ---- Columns ----
  const columns: Column[] = [];
  const byName = new Map<string, Column>();
  const add = (name: string, type: ColumnType, unit: Unit, label: string, fill = 0): Float64Array => {
    if (byName.has(name)) throw new Error(`bank seeds: column ${name} defined twice`);
    const column = { name, type, unit, label, values: new Float64Array(n).fill(fill) };
    columns.push(column);
    byName.set(name, column);
    return column.values;
  };
  const col = (name: string): Float64Array => {
    const column = byName.get(name);
    if (!column) throw new Error(`bank seeds: no column ${name}`);
    return column.values;
  };
  const filed = add('filed', 'u8', 'flags', 'Has a call report for the as-of quarter');
  const peerGroup = add('peerGroup', 'u8', 'level', 'Peer group by total assets');
  for (const entry of lines) add(entry.column, 'f64', 'dollars', entry.label);
  for (const memo of MEMO_COLUMNS) add(memo.name, 'f64', memo.unit, memo.label);
  for (const [name, , text] of CAPITAL_COLUMNS) add(name, 'f64', 'dollars', text);
  const cblr = add('capCommunityBankLeverage', 'u8', 'flags', 'Uses the community bank leverage ratio framework');
  for (const entry of INCOME_LINES) add(entry.column, 'f64', 'dollarsPerYear', entry.label);
  add('incNetIncome', 'f64', 'dollarsPerYear', 'Net income as reported');
  add('divCommon', 'f64', 'dollarsPerYear', 'Dividends declared on common stock');
  add('divPreferred', 'f64', 'dollarsPerYear', 'Dividends declared on preferred stock');
  const incomeQuarters = add('incQuarters', 'u8', 'quarters', 'Quarters of filings behind the yearly income lines');
  const averageAssets = add('incAverageAssets', 'f64', 'dollars', 'Average total assets over those quarters');
  const bookColumns = books.map((book) => ({
    balance: col(bookColumn(book.id)),
    pastDue30: add(`pastDue30${cap(book.id)}`, 'f32', 'share', `${book.label}: share 30 to 89 days past due`),
    pastDue90: add(`pastDue90${cap(book.id)}`, 'f32', 'share', `${book.label}: share 90 days or more past due and accruing`),
    nonaccrual: add(`nonaccrual${cap(book.id)}`, 'f32', 'share', `${book.label}: share on nonaccrual`),
    chargeOff: add(`chargeOff${cap(book.id)}`, 'f32', 'rate', `${book.label}: net charge-offs a year over the average balance`),
    seasoning: SEASONING_BUCKETS.map((bucket) => add(`season${cap(book.id)}${cap(bucket.id)}`, 'f32', 'share', `${book.label}: share originated ${bucket.toQuarter === null ? `${bucket.fromQuarter} or more` : `${bucket.fromQuarter} to ${bucket.toQuarter}`} quarters ago`)),
  }));
  const loanReprice = REPRICING_BUCKETS.map((bucket) => add(`loanReprice${cap(bucket)}`, 'f32', 'share', `Share of loans maturing or repricing: ${bucket}`));
  const securitiesReprice = REPRICING_BUCKETS.map((bucket) => add(`secReprice${cap(bucket)}`, 'f32', 'share', `Share of debt securities maturing or repricing: ${bucket}`));
  const anchoredColumns = Object.fromEntries(
    ANCHORED.map(([name, text]) => [name, add(name, 'f32', name.endsWith('Rank') || name === 'standardsLevel' ? 'level' : RATE_PARAMETERS.has(name) || name.startsWith('yield') ? 'rate' : 'ratio', text, Number.NaN)]),
  ) as Record<AnchoredName, Float64Array>;
  const plainColumns = Object.fromEntries(PLAIN.map(([name, text]) => [name, add(name, 'f32', 'ratio', text)])) as Record<(typeof PLAIN)[number][0], Float64Array>;
  /** How far each group's yield over the latest quarters stands from its yield over the latest year; nothing where the filings cannot say. */
  const yieldDrift = config.yieldGroups.map((group) => add(`yieldDrift${cap(group.id)}`, 'f32', 'rate', `${group.label}: yield over the latest ${config.recent.quarters} quarters less the yield over the latest year`));
  for (const entry of DEPOSIT_DRIFT) add(`depositDrift${entry.suffix}`, 'f32', 'rate', `${entry.label}: cost over the latest ${config.recent.quarters} quarters less the cost over the latest year`);
  const anchored = add('anchored', 'u32', 'flags', 'Parameters taken from the peer group median (one bit each)');
  const businesses = add('businesses', 'u8', 'flags', 'Business lines the bank is in (one bit each)');
  const P = anchoredColumns;

  // ---- Peer groups ----
  const groups = config.peerGroups.length;
  const assetsOf = (b: number): number => {
    const rssd = inputs.bankRssd[b] ?? 0;
    // A bank with no call report is sized as it is seeded: by its assets, or its deposits where the deposit file gives no asset figure.
    return history.filed(rssd, latest) ? history.value(rssd, 'totalAssets') : Math.max(inputs.banks[b]?.assets ?? 0, inputs.banks[b]?.deposits ?? 0);
  };
  for (let b = 0; b < n; b += 1) {
    let group = 0;
    config.peerGroups.forEach((entry, g) => {
      if (assetsOf(b) >= entry.minAssets) group = g;
    });
    peerGroup[b] = group;
  }

  // ---- Call report items by quality group ----
  const qualityOfItem = new Map<string, number>();
  config.qualityGroups.forEach((group, g) => {
    for (const item of group.loans) {
      if (qualityOfItem.has(item)) throw new Error(`config/bank-seeds.json: loan line ${item} is in two quality groups`);
      qualityOfItem.set(item, g);
    }
  });
  const OTHER = config.qualityGroups.length;
  const yieldGroupOfBook = new Map<string, string>();
  for (const group of config.yieldGroups) {
    for (const book of group.books) {
      if (yieldGroupOfBook.has(book)) throw new Error(`config/bank-seeds.json: book ${book} is in two yield groups`);
      yieldGroupOfBook.set(book, group.id);
    }
  }
  const unplaced = books.filter((book) => !yieldGroupOfBook.has(book.id)).map((book) => book.id);
  if (unplaced.length > 0) throw new Error(`config/bank-seeds.json: no yield group for ${unplaced.join(', ')}`);
  const runoffOf = (book: string): number => {
    const market = inputs.tamMeta.loans.find((loan) => loan.id === book);
    const rate = market ? market.flow.turnover : (config.seasoning.runoff as Record<string, number | undefined>)[book];
    if (rate === undefined) throw new Error(`config/bank-seeds.json: no seasoning runoff for ${book}`);
    return Math.min(config.seasoning.maxRunoff, Math.max(0.01, rate));
  };
  const runoff = books.map((book) => runoffOf(book.id));

  // ---- Per bank ----
  const worst = { reported: 0, seed: 0, loanSchedule: 0, loanLines: 0 };
  const revenue = new Float64Array(n).fill(Number.NaN);
  const loanShare = new Float64Array(n);
  const marketingCap = new Float64Array(n).fill(Number.NaN);
  /** Banks with a call report and less than a full run of quarters behind their income. */
  const shortHistory: number[] = [];
  const yieldRaw = config.yieldGroups.map(() => new Float64Array(n).fill(Number.NaN));
  const yieldWeight = config.yieldGroups.map(() => new Float64Array(n));
  const decemberQuarter = history.labels.map((label, q) => (label.endsWith('Q4') ? q : -1)).filter((q) => q >= 0).at(-1) ?? -1;
  const notFiled: number[] = [];
  const filedMix = { deposits: 0, lines: new Map<string, number>() };
  const depositLines = lines.filter((entry) => entry.group === 'deposits' && entry.column !== 'depForeign');

  const betaOf = (rssd: number, interest: readonly string[], average: readonly string[], window: { from: string; to: string }): number => {
    const from = history.at(window.from);
    const to = history.at(window.to);
    const move = (inputs.fedFunds.get(window.to) ?? Number.NaN) - (inputs.fedFunds.get(window.from) ?? Number.NaN);
    if (from < 0 || to < 0 || !Number.isFinite(move) || move === 0) return Number.NaN;
    const cost = (q: number): number => {
      if (!history.hasFlow(rssd, q)) return Number.NaN;
      const balance = average.reduce((sum, item) => sum + history.value(rssd, item, q), 0);
      if (balance < config.betas.minBalanceShare * history.value(rssd, 'avgAssets', q) || balance <= 0) return Number.NaN;
      return (4 * interest.reduce((sum, item) => sum + history.flow(rssd, item, q), 0)) / balance;
    };
    return clamp((cost(to) - cost(from)) / move, config.betas.min, config.betas.max);
  };
  const cutsSeen = history.at(config.betas.falling.from) >= 0 && history.at(config.betas.falling.to) >= 0;
  const DEPOSIT_TYPES = [
    { suffix: '', interest: ['transactionInterest', 'savingsInterest', 'timeSmallInterest', 'timeLargeInterest'], average: ['avgTransaction', 'avgSavings', 'avgTimeSmall', 'avgTimeLarge'] },
    { suffix: 'Transaction', interest: ['transactionInterest'], average: ['avgTransaction'] },
    { suffix: 'Savings', interest: ['savingsInterest'], average: ['avgSavings'] },
    { suffix: 'Time', interest: ['timeSmallInterest', 'timeLargeInterest'], average: ['avgTimeSmall', 'avgTimeLarge'] },
  ] as const;

  for (let b = 0; b < n; b += 1) {
    const rssd = inputs.bankRssd[b] ?? 0;
    if (!history.filed(rssd, latest)) {
      notFiled.push(b);
      continue;
    }
    filed[b] = 1;
    const v = (item: string): number => history.value(rssd, item);
    const sheet = buildSheet(v, books, inputs.tamConfig.loanTotalItems);
    for (const [name, value] of Object.entries(sheet.values)) col(name)[b] = value;
    worst.reported = Math.max(worst.reported, Math.abs(sheet.reportedGap));
    worst.loanSchedule = Math.max(worst.loanSchedule, Math.abs(sheet.loanScheduleGap));
    worst.loanLines = Math.max(worst.loanLines, Math.abs(sheet.loanLinesGap));
    for (const entry of depositLines) filedMix.lines.set(entry.column, (filedMix.lines.get(entry.column) ?? 0) + (sheet.values[entry.column] ?? 0));
    filedMix.deposits += v('domesticDeposits');
    for (const [name, item] of CAPITAL_COLUMNS) col(name)[b] = v(item);
    cblr[b] = v('cblr') > 0 ? 1 : 0;

    // Income over the latest quarters; a bank filing for the first time gives its year to date at a yearly rate.
    const quarters = history.flowQuarters(rssd, config.runRateQuarters);
    // A bank with less than a full run of quarters has no run-rate of its own (02_data_pipeline.md §6): its opening months,
    // start-up costs included, would be carried forward as its business. Figures that rest on its income are left to its peers.
    const established = quarters.length >= config.runRateQuarters;
    if (!established) shortHistory.push(b);
    const yearly = (item: string): number => (quarters.length > 0 ? history.yearly(rssd, item, quarters) : v(item) * 4);
    const income = buildIncome(yearly);
    for (const [name, value] of Object.entries(income)) col(name)[b] = value;
    incomeQuarters[b] = quarters.length;
    const avgAssets = quarters.length > 0 ? history.mean(rssd, 'avgAssets', quarters) : v('avgAssets');
    averageAssets[b] = avgAssets;
    const interestIncome = (income.incLoans ?? 0) + (income.incSecurities ?? 0) + (income.incBalances ?? 0) + (income.incOtherInterest ?? 0);
    const interestExpense = ['expTransaction', 'expSavings', 'expTime', 'expForeignDeposits', 'expFedFunds', 'expBorrowings', 'expOtherInterest'].reduce((sum, name) => sum + (income[name] ?? 0), 0);
    const fees = ['incServiceCharges', 'incFiduciary', 'incBrokerageInsurance', 'incMortgageBanking', 'incTrading', 'incOtherNoninterest'].reduce((sum, name) => sum + (income[name] ?? 0), 0);
    const bankRevenue = interestIncome - interestExpense + fees;
    const expense = (income.expSalaries ?? 0) + (income.expPremises ?? 0) + (income.expOtherNoninterest ?? 0);
    const assets = v('totalAssets');
    const loans = v('totalLoansConsolidated');
    const deposits = v('domesticDeposits') + v('foreignDeposits');
    loanShare[b] = assets > 0 ? loans / assets : 0;
    if (bankRevenue > 0 && established) {
      revenue[b] = bankRevenue;
      P.efficiencyRatio[b] = clamp(expense / bankRevenue, config.efficiency.min, config.efficiency.max);
      P.compensationToRevenue[b] = clamp((income.expSalaries ?? 0) / bankRevenue, 0, config.efficiency.max);
      plainColumns.noninterestIncomeShare[b] = clamp(fees / bankRevenue, -1, 1);
      plainColumns.mortgageBankingShare[b] = clamp((income.incMortgageBanking ?? 0) / bankRevenue, -1, 1);
    }
    if (deposits > 0 && established) P.serviceChargeRate[b] = Math.max(0, (income.incServiceCharges ?? 0) / deposits);
    if ((sheet.values.fiduciaryAssets ?? 0) > 0) plainColumns.fiduciaryFeeRate[b] = Math.max(0, (income.incFiduciary ?? 0) / (sheet.values.fiduciaryAssets ?? 1));
    if (v('leverageAssets') > 0) plainColumns.leverageRatio[b] = v('tier1') / v('leverageAssets');

    // Marketing is itemised only above a threshold, and by most banks only in December.
    marketingCap[b] = avgAssets > 0 ? Math.max(config.marketing.reportingFloor, config.marketing.reportingShare * (income.expOtherNoninterest ?? 0)) / avgAssets : Number.NaN;
    if (established && decemberQuarter >= 0 && history.filed(rssd, decemberQuarter)) {
      const year = [decemberQuarter - 3, decemberQuarter - 2, decemberQuarter - 1, decemberQuarter].filter((q) => q >= 0 && history.filed(rssd, q));
      const spent = history.value(rssd, 'marketingExpense', decemberQuarter);
      const base = history.mean(rssd, 'avgAssets', year);
      if (spent > 0 && base > 0) P.marketingToAssets[b] = spent / base;
    }

    // Deposit cost and betas.
    const all = DEPOSIT_TYPES[0];
    const depositBase = quarters.length > 0 ? all.average.reduce((sum, item) => sum + history.mean(rssd, item, quarters), 0) : all.average.reduce((sum, item) => sum + v(item), 0);
    if (depositBase > 0 && established) P.depositCost[b] = clamp(all.interest.reduce((sum, item) => sum + yearly(item), 0) / depositBase, 0, config.yields.max);
    for (const type of DEPOSIT_TYPES) {
      P[`betaRising${type.suffix}`][b] = betaOf(rssd, type.interest, type.average, config.betas.rising);
      // Seeds as of a date before the cuts cannot show how a bank followed them: it is taken to follow rates down a set share as far as up.
      P[`betaFalling${type.suffix}`][b] = cutsSeen ? betaOf(rssd, type.interest, type.average, config.betas.falling) : (P[`betaRising${type.suffix}`][b] ?? Number.NaN) * config.betas.fallingShareOfRising;
    }

    // Loan yields by the groups the income statement reports.
    const mean = (item: string): number => (quarters.length > 0 ? history.mean(rssd, item, quarters) : v(item));
    let namedInterest = 0;
    let namedBalance = 0;
    config.yieldGroups.forEach((group, g) => {
      const interest = group.interest === null ? yearly('loanInterest') + yearly('leaseIncome') - namedInterest : yearly(group.interest);
      const balance = group.average === null ? mean('avgLoans') + mean('avgLeases') - namedBalance : mean(group.average);
      if (group.interest !== null) namedInterest += interest;
      if (group.average !== null) namedBalance += balance;
      if (established && balance > 0 && balance >= config.yields.minBalanceShare * avgAssets) {
        (yieldRaw[g] ?? new Float64Array(0))[b] = clamp(interest / balance, config.yields.min, config.yields.max);
        (yieldWeight[g] ?? new Float64Array(0))[b] = balance;
      }
    });
    // Where each group's yield stands now: the same over the latest quarters alone, held near the year's.
    const recent = history.flowQuarters(rssd, config.recent.quarters);
    if (established && recent.length === config.recent.quarters) {
      // Deposit costs likewise, by the kinds of deposit the income statement reports.
      for (const type of DEPOSIT_TYPES) {
        if (type.suffix === '') continue;
        const costOver = (over: readonly number[]): number => {
          const balance = type.average.reduce((sum, item) => sum + history.mean(rssd, item, over), 0);
          return balance > 0 && balance >= config.betas.minBalanceShare * avgAssets ? type.interest.reduce((sum, item) => sum + history.yearly(rssd, item, over), 0) / balance : Number.NaN;
        };
        const moved = costOver(recent) - costOver(quarters);
        if (Number.isFinite(moved)) col(`depositDrift${type.suffix}`)[b] = clamp(moved, -config.recent.maxDrift, config.recent.maxDrift);
      }
      let recentInterest = 0;
      let recentBalance = 0;
      config.yieldGroups.forEach((group, g) => {
        const interest = group.interest === null ? history.yearly(rssd, 'loanInterest', recent) + history.yearly(rssd, 'leaseIncome', recent) - recentInterest : history.yearly(rssd, group.interest, recent);
        const balance = group.average === null ? history.mean(rssd, 'avgLoans', recent) + history.mean(rssd, 'avgLeases', recent) - recentBalance : history.mean(rssd, group.average, recent);
        if (group.interest !== null) recentInterest += interest;
        if (group.average !== null) recentBalance += balance;
        const year = yieldRaw[g]?.[b] ?? Number.NaN;
        if (Number.isFinite(year) && balance > 0 && balance >= config.yields.minBalanceShare * avgAssets) {
          (yieldDrift[g] ?? new Float64Array(0))[b] = clamp(clamp(interest / balance, config.yields.min, config.yields.max) - year, -config.recent.maxDrift, config.recent.maxDrift);
        }
      });
    }

    // Loan quality by the groups of the past-due and charge-off schedules.
    const lossQuarters = history.flowQuarters(rssd, config.chargeOffs.quarters);
    const groupBalance = (g: number, q: number): number => {
      const named = (group: number) => (config.qualityGroups[group]?.loans ?? []).reduce((sum, item) => sum + history.value(rssd, item, q), 0);
      if (g < OTHER) return named(g);
      let rest = history.value(rssd, 'totalLoansConsolidated', q);
      for (let group = 0; group < OTHER; group += 1) rest -= named(group);
      return Math.max(0, rest);
    };
    const groupItem = (g: number, suffix: string, read: (item: string) => number): number => {
      if (g < OTHER) return read(`${config.qualityGroups[g]?.id}${suffix}`);
      let rest = read(`total${suffix}`);
      for (const group of config.qualityGroups) rest -= read(`${group.id}${suffix}`);
      return suffix === 'ChargeOffs' || suffix === 'Recoveries' ? rest : Math.max(0, rest);
    };
    const rates = Array.from({ length: OTHER + 1 }, (_, g) => {
      const balance = groupBalance(g, latest);
      const share = (suffix: string): number => (balance > 0 ? Math.min(1, Math.max(0, groupItem(g, suffix, v)) / balance) : 0);
      const lossBase = lossQuarters.length > 0 ? lossQuarters.reduce((sum, q) => sum + groupBalance(g, q), 0) / lossQuarters.length : 0;
      const losses = groupItem(g, 'ChargeOffs', (item) => history.yearly(rssd, item, lossQuarters)) - groupItem(g, 'Recoveries', (item) => history.yearly(rssd, item, lossQuarters));
      return {
        pastDue30: share('PastDue30'),
        pastDue90: share('PastDue90'),
        nonaccrual: share('Nonaccrual'),
        chargeOff: lossBase >= config.chargeOffs.minBalance && lossBase > 0 ? clamp(losses / lossBase, config.chargeOffs.minRate, config.chargeOffs.maxRate) : 0,
      };
    });
    books.forEach((book, k) => {
      const target = bookColumns[k];
      if (!target) return;
      const weights = book.parts.length === 0 ? [{ g: OTHER, amount: 1 }] : book.parts.map((part) => ({ g: qualityOfItem.get(part.item) ?? OTHER, amount: part.share * v(part.item) }));
      const base = weights.reduce((sum, weight) => sum + weight.amount, 0);
      for (const key of ['pastDue30', 'pastDue90', 'nonaccrual', 'chargeOff'] as const) {
        const blended = base > 0 ? weights.reduce((sum, weight) => sum + weight.amount * (rates[weight.g]?.[key] ?? 0), 0) / base : 0;
        target[key][b] = key === 'chargeOff' ? clamp(blended, config.chargeOffs.minRate, config.chargeOffs.maxRate) : Math.min(1, Math.max(0, blended));
      }
      // Seasoning from the book's balance over the quarters the bank filed and the form carried its lines.
      const balances: number[] = [];
      for (let q = latest; q >= 0 && history.filed(rssd, q) && book.parts.every((part) => history.carries(part.item, q)); q -= 1) {
        const balance =
          book.parts.length === 0
            ? history.value(rssd, 'totalLoansConsolidated', q) - history.value(rssd, 'totalLoans', q)
            : book.parts.reduce((sum, part) => sum + part.share * history.value(rssd, part.item, q), 0);
        balances.unshift(Math.max(0, balance));
      }
      seasoningShares(balances, runoff[k] ?? 0.5, config.seasoning.maxQuarterlyGrowth, SEASONING_BUCKETS).forEach((share, bucket) => ((target.seasoning[bucket] ?? new Float64Array(0))[b] = share));
    });
    if (loans > 0) {
      P.noncurrentRate[b] = Math.min(1, (v('totalPastDue90') + v('totalNonaccrual')) / loans);
      const lossBase = history.mean(rssd, 'totalLoansConsolidated', lossQuarters);
      if (lossBase > 0 && established) P.chargeOffRate[b] = clamp((history.yearly(rssd, 'totalChargeOffs', lossQuarters) - history.yearly(rssd, 'totalRecoveries', lossQuarters)) / lossBase, config.chargeOffs.minRate, config.chargeOffs.maxRate);
    }

    const reprice = repricing(v, config.securities);
    reprice.loans.forEach((share, i) => ((loanReprice[i] ?? new Float64Array(0))[b] = Number.isFinite(share) ? share : 0));
    reprice.securities.forEach((share, i) => ((securitiesReprice[i] ?? new Float64Array(0))[b] = Number.isFinite(share) ? share : 0));

    // Payout and growth.
    const payoutQuarters = history.flowQuarters(rssd, config.payout.quarters);
    const earned = history.yearly(rssd, 'netIncome', payoutQuarters);
    if (earned > 0 && established) P.payoutRatio[b] = clamp((history.yearly(rssd, 'commonDividends', payoutQuarters) + history.yearly(rssd, 'preferredDividends', payoutQuarters)) / earned, 0, config.payout.max);
    const start = latest - config.growth.quarters;
    const grown = (now: number, then: number): number => (then > 0 && now > 0 ? clamp((now / then) ** (4 / config.growth.quarters) - 1, config.growth.min, config.growth.max) : Number.NaN);
    const depositsAt = (q: number): number => history.value(rssd, 'domesticDeposits', q) + history.value(rssd, 'foreignDeposits', q);
    if (start >= 0 && history.filed(rssd, start)) {
      P.assetGrowth[b] = grown(assets, history.value(rssd, 'totalAssets', start));
      P.loanGrowth[b] = grown(loans, history.value(rssd, 'totalLoansConsolidated', start));
      P.depositGrowth[b] = grown(deposits, depositsAt(start));
    }
    const moves: number[] = [];
    for (let q = 1; q <= latest; q += 1) if (history.filed(rssd, q) && history.filed(rssd, q - 1) && depositsAt(q - 1) > 0) moves.push(depositsAt(q) / depositsAt(q - 1) - 1);
    if (moves.length >= config.growth.minVolatilityQuarters) {
      const average = total(moves) / moves.length;
      P.depositGrowthVolatility[b] = Math.min(config.growth.maxVolatility, Math.sqrt(total(moves.map((move) => (move - average) ** 2)) / (moves.length - 1)));
    }

    let flags = 0;
    const flag = (name: (typeof BUSINESS_FLAGS)[number], on: boolean) => {
      if (on) flags |= 1 << BUSINESS_FLAGS.indexOf(name);
    };
    flag('trust', (income.incFiduciary ?? 0) > 0 || (sheet.values.fiduciaryAssets ?? 0) > 0);
    flag('brokerageInsurance', (income.incBrokerageInsurance ?? 0) > 0);
    flag('mortgageBanking', bankRevenue > 0 && (income.incMortgageBanking ?? 0) > config.businesses.mortgageBankingRevenueShare * bankRevenue);
    flag('card', loans > 0 && (sheet.values[bookColumn('card')] ?? 0) > config.businesses.cardLoanShare * loans);
    flag('trading', assets > 0 && (sheet.values.tradingAssets ?? 0) > config.businesses.tradingAssetShare * assets);
    businesses[b] = flags;
  }

  // A bank with no call report (an insured branch of a foreign bank) starts from its office deposits: cash funded by them and by its head office.
  for (const b of notFiled) {
    const bank = inputs.banks[b];
    if (!bank) continue;
    const assets = Math.max(bank.assets, bank.deposits);
    col('cash')[b] = assets;
    for (const entry of depositLines) col(entry.column)[b] = filedMix.deposits > 0 ? (bank.deposits * (filedMix.lines.get(entry.column) ?? 0)) / filedMix.deposits : 0;
    if (filedMix.deposits <= 0) col('depNoninterest')[b] = bank.deposits;
    col('otherLiabilities')[b] = assets - total(depositLines.map((entry) => col(entry.column)[b] ?? 0));
    averageAssets[b] = assets;
    for (const target of bookColumns) target.seasoning.forEach((values, bucket) => (values[b] = seasoningShares([], 0.5, config.seasoning.maxQuarterlyGrowth, SEASONING_BUCKETS)[bucket] ?? 0));
  }

  // ---- Parameters that compare a bank with its peers ----
  const yieldMedians = yieldRaw.map((values) => groupMedians(values, peerGroup, groups, config.minPeers));
  for (let b = 0; b < n; b += 1) {
    let weighted = 0;
    let weight = 0;
    config.yieldGroups.forEach((group, g) => {
      const own = yieldRaw[g]?.[b] ?? Number.NaN;
      const peer = yieldMedians[g]?.[peerGroup[b] ?? 0] ?? Number.NaN;
      if (group.interest === null || !Number.isFinite(own) || !Number.isFinite(peer)) return;
      weighted += (yieldWeight[g]?.[b] ?? 0) * (own - peer);
      weight += yieldWeight[g]?.[b] ?? 0;
    });
    if (weight > 0) P.yieldPremium[b] = weighted / weight;
  }
  config.yieldGroups.forEach((group, g) => P[`yield${cap(group.id)}` as AnchoredName].set(yieldRaw[g] ?? []));
  P.yieldPremiumRank.set(ranksWithinGroups(P.yieldPremium, peerGroup, groups));
  P.depositCostRank.set(ranksWithinGroups(P.depositCost, peerGroup, groups));
  const lossRank = ranksWithinGroups(P.chargeOffRate, peerGroup, groups);
  const noncurrentRank = ranksWithinGroups(P.noncurrentRate, peerGroup, groups);
  for (let b = 0; b < n; b += 1) {
    const parts: [number, number][] = [
      [config.standards.weights.yieldPremium, P.yieldPremiumRank[b] ?? Number.NaN],
      [config.standards.weights.chargeOffs, lossRank[b] ?? Number.NaN],
      [config.standards.weights.noncurrent, noncurrentRank[b] ?? Number.NaN],
    ];
    const known = parts.filter(([weight, rank]) => weight > 0 && Number.isFinite(rank));
    const weight = total(known.map(([w]) => w));
    // A bank high on yield, losses and problem loans lends loosely: a low level.
    if (weight > 0) P.standardsLevel[b] = clamp(config.standards.center + (0.5 - total(known.map(([w, rank]) => w * rank)) / weight) * config.standards.spread, 1, 5);
  }
  // Efficiency beyond what size and mix explain (14 §2.2, "residual after size and mix").
  const fitRows: number[] = [];
  for (let b = 0; b < n; b += 1) if (Number.isFinite(P.efficiencyRatio[b]) && assetsOf(b) > 0) fitRows.push(b);
  const regressors = (b: number): number[] => [1, Math.log(assetsOf(b)), plainColumns.noninterestIncomeShare[b] ?? 0, loanShare[b] ?? 0];
  const efficiencyFit = fitRows.length > 4 ? leastSquares(fitRows.map((b) => P.efficiencyRatio[b] ?? 0), fitRows.map(regressors)) : null;
  if (efficiencyFit) for (const b of fitRows) P.efficiencyResidual[b] = (P.efficiencyRatio[b] ?? 0) - total(regressors(b).map((x, i) => x * (efficiencyFit[i] ?? 0)));

  // ---- Peer anchoring: a figure the bank's filings cannot give takes its peer group's median ----
  const distributions: Distribution[] = [];
  const medians = new Map<string, number>();
  ANCHORED.forEach(([name, text], bit) => {
    const values = P[name];
    const own = Array.from(values).filter(Number.isFinite);
    medians.set(name, own.length > 0 ? median(own) : 0);
    const peers = groupMedians(values, peerGroup, groups, config.minPeers);
    let filled = 0;
    for (let b = 0; b < n; b += 1) {
      if (Number.isFinite(values[b])) continue;
      const peer = peers[peerGroup[b] ?? 0] ?? Number.NaN;
      let value = Number.isFinite(peer) ? peer : name.endsWith('Rank') ? 0.5 : name === 'standardsLevel' ? config.standards.center : 0;
      // A bank that did not itemise marketing spent less than the reporting threshold.
      if (name === 'marketingToAssets' && Number.isFinite(marketingCap[b])) value = Math.min(value, marketingCap[b] ?? value);
      values[b] = value;
      anchored[b] = ((anchored[b] ?? 0) | (1 << bit)) >>> 0;
      filled += 1;
    }
    distributions.push({ column: name, label: text, own: own.length, anchored: filled, p5: quantile(own, 0.05), p25: quantile(own, 0.25), p50: quantile(own, 0.5), p75: quantile(own, 0.75), p95: quantile(own, 0.95) });
  });
  // The two income shares every filing gives are no better than the rest for a bank with a short history: it takes its peers' median.
  const short = new Set(shortHistory);
  for (const name of ['noninterestIncomeShare', 'mortgageBankingShare'] as const) {
    const values = plainColumns[name];
    const peers = groupMedians(Float64Array.from(values, (value, b) => (filed[b] === 1 && !short.has(b) ? value : Number.NaN)), peerGroup, groups, config.minPeers);
    for (const b of shortHistory) {
      const peer = peers[peerGroup[b] ?? 0] ?? Number.NaN;
      values[b] = Number.isFinite(peer) ? peer : 0;
    }
  }
  for (const [name, text] of PLAIN) {
    const own = notFiled.length === n ? [] : Array.from(plainColumns[name]).filter((_, b) => filed[b] === 1);
    medians.set(name, own.length > 0 ? median(own) : 0);
    distributions.push({ column: name, label: text, own: own.length, anchored: 0, p5: quantile(own, 0.05), p25: quantile(own, 0.25), p50: quantile(own, 0.5), p75: quantile(own, 0.75), p95: quantile(own, 0.95) });
  }

  // ---- Tie-out of the lines as written ----
  const negativeResiduals: SeedsSummary['negativeResiduals'] = [];
  for (let b = 0; b < n; b += 1) worst.seed = Math.max(worst.seed, Math.abs(tieOut(lines, (name) => col(name)[b] ?? 0)));
  for (const name of ['otherAssets', 'otherLiabilities', 'depInterestChecking']) {
    const values = col(name);
    const below = Array.from(values, (amount, inst) => ({ inst, name: inputs.banks[inst]?.name ?? '', amount })).filter((entry) => entry.amount < -config.gates.tieOutDollars);
    negativeResiduals.push({ column: name, label: byName.get(name)?.label ?? name, banks: below.length, worst: below.sort((a, b) => a.amount - b.amount || a.inst - b.inst).slice(0, 10) });
  }

  // ---- Where each bank's loans are ----
  const officeInst = inputs.branches.columns['inst'];
  const officeCounty = inputs.branches.columns['county'];
  const officeDeposits = inputs.branches.columns['adjustedDeposits'];
  if (!officeInst || !officeCounty || !officeDeposits) throw new Error('bank seeds: institutions/branches.bin lacks inst, county or adjustedDeposits');
  const counties = inputs.tam.count;
  const weightOfPair = new Map<number, number>();
  for (let o = 0; o < inputs.branches.count; o += 1) {
    const key = (officeInst[o] ?? 0) * counties + (officeCounty[o] ?? 0);
    weightOfPair.set(key, (weightOfPair.get(key) ?? 0) + Math.max(0, officeDeposits[o] ?? 0));
  }
  const pairs = [...weightOfPair].filter(([, weight]) => weight > 0).sort((a, b) => a[0] - b[0]).map(([key, weight]) => ({ inst: Math.floor(key / counties), county: key % counties, weight }));
  const footprintColumns: { name: string; type: ColumnType; values: ArrayLike<number> }[] = [
    { name: 'inst', type: 'u16', values: pairs.map((pair) => pair.inst) },
    { name: 'county', type: 'u16', values: pairs.map((pair) => pair.county) },
  ];
  const footprintMarkets: LoanFootprintMeta['markets'] = [];
  const footprintSummary: SeedsSummary['footprint'] = [];
  const marketGaps: { id: string; gap: number }[] = [];
  for (const id of LOAN_MARKETS) {
    const market = inputs.tamMeta.loans.find((loan) => loan.id === id);
    const stock = market ? inputs.tam.columns[market.stockColumn] : undefined;
    if (!market || !stock) throw new Error(`bank seeds: markets/loan-fee-tam has no stock for ${id}`);
    const book = col(bookColumn(id));
    const placed = buildFootprint({ banks: n, counties, pairs, book, stock });
    const remoteColumn = `remote${cap(id)}`;
    add(remoteColumn, 'f64', 'dollars', `${market.label}: lent outside the counties of the bank's offices`).set(placed.remote);
    footprintColumns.push({ name: id, type: 'f32', values: placed.local });
    const local = total(placed.local);
    const remote = total(placed.remote);
    footprintMarkets.push({ id, column: id, remoteColumn, bankShare: Math.min(1, placed.bankShare), national: { local, remote } });
    footprintSummary.push({ id, label: market.label, local, remote, cappedCounties: placed.cappedCounties, remoteBanks: placed.remote.reduce((count, amount) => count + (amount > 1 ? 1 : 0), 0) });
    marketGaps.push({ id, gap: market.national.banks > 0 ? total(book) / market.national.banks - 1 : total(book) > 0 ? 1 : 0 });
  }

  // ---- Holding companies ----
  const hcCount = inputs.holdingCompanies.length;
  const hcValues = Object.fromEntries(HC_COLUMNS.map((column) => [column.name, new Float64Array(hcCount)])) as Record<HcColumn, Float64Array>;
  const equityLines = lines.filter((entry) => entry.side === 'equity');
  inputs.holdingCompanies.forEach((hc, h) => {
    const banks = { assets: 0, equity: 0, netIncome: 0 };
    for (const b of hc.banks) {
      banks.assets += assetsOf(b);
      banks.equity += total(equityLines.map((entry) => col(entry.column)[b] ?? 0));
      banks.netIncome += col('incNetIncome')[b] ?? 0;
    }
    const seed = buildHcSeed(inputs.hcFilers[h] ?? [], banks, inputs.y9, inputs.asOf);
    for (const column of HC_COLUMNS) hcValues[column.name][h] = seed[column.name];
  });

  // ---- Assemble ----
  const seedsBytes = encodeColumns(n, columns.map((column) => ({ name: column.name, type: column.type, values: column.values })));
  const footprintBytes = encodeColumns(pairs.length, footprintColumns);
  const hcBytes = encodeColumns(hcCount, HC_COLUMNS.map((column) => ({ name: column.name, type: column.type, values: hcValues[column.name] })));
  const peerCounts = config.peerGroups.map((_, g) => peerGroup.reduce((count, group) => count + (group === g ? 1 : 0), 0));
  const meta: BankSeedsMeta = bankSeedsMetaSchema.parse({
    schemaVersion: 1,
    count: n,
    asOf: inputs.asOf,
    file: SEEDS_FILE,
    quarters: history.labels,
    columns: columns.map(({ name, type, unit, label }) => ({ name, type, unit, label })),
    balanceSheet: lines,
    income: INCOME_LINES,
    netIncomeColumn: 'incNetIncome',
    books: books.map((book, k) => ({
      id: book.id,
      label: book.label,
      column: bookColumn(book.id),
      pastDue30Column: `pastDue30${cap(book.id)}`,
      pastDue90Column: `pastDue90${cap(book.id)}`,
      nonaccrualColumn: `nonaccrual${cap(book.id)}`,
      chargeOffColumn: `chargeOff${cap(book.id)}`,
      seasoningColumns: SEASONING_BUCKETS.map((bucket) => `season${cap(book.id)}${cap(bucket.id)}`),
      yieldGroup: yieldGroupOfBook.get(book.id),
      runoff: runoff[k],
      national: total(col(bookColumn(book.id))),
    })),
    seasoningBuckets: SEASONING_BUCKETS,
    yieldGroups: config.yieldGroups.map((group) => ({ id: group.id, label: group.label, column: `yield${cap(group.id)}`, driftColumn: `yieldDrift${cap(group.id)}` })),
    depositDrift: DEPOSIT_DRIFT.map((entry) => ({ expenseColumn: entry.expense, column: `depositDrift${entry.suffix}` })),
    repricing: { buckets: REPRICING_BUCKETS, loanColumns: REPRICING_BUCKETS.map((bucket) => `loanReprice${cap(bucket)}`), securitiesColumns: REPRICING_BUCKETS.map((bucket) => `secReprice${cap(bucket)}`) },
    parameters: [
      ...ANCHORED.map(([name, text], bit) => ({ column: name, label: text, anchorBit: bit, median: medians.get(name) ?? 0 })),
      ...PLAIN.map(([name, text]) => ({ column: name, label: text, anchorBit: null, median: medians.get(name) ?? 0 })),
    ],
    anchoredColumn: 'anchored',
    peerGroups: config.peerGroups.map((group, g) => ({ label: group.label, minAssets: group.minAssets, banks: peerCounts[g] ?? 0 })),
    peerGroupColumn: 'peerGroup',
    businesses: { column: 'businesses', flags: BUSINESS_FLAGS },
    filedColumn: 'filed',
  });
  const footprintMeta = loanFootprintMetaSchema.parse({ schemaVersion: 1, count: pairs.length, file: FOOTPRINT_FILE, instColumn: 'inst', countyColumn: 'county', markets: footprintMarkets });
  const hcMeta = hcSeedsMetaSchema.parse({ schemaVersion: 1, count: hcCount, asOf: inputs.asOf, file: HC_FILE, columns: HC_COLUMNS, sourceColumn: 'source', sources: HC_SOURCES });

  // ---- Summary and gates ----
  const sumOf = (name: string): number => total(col(name));
  const sumLines = (pick: (entry: (typeof lines)[number]) => boolean): number => total(lines.filter(pick).map((entry) => (entry.side === 'contraAsset' ? -1 : 1) * sumOf(entry.column)));
  const loansTotal = total(books.map((book) => sumOf(bookColumn(book.id))));
  const depositsTotal = sumLines((entry) => entry.group === 'deposits');
  const interestIncome = sumOf('incLoans') + sumOf('incSecurities') + sumOf('incBalances') + sumOf('incOtherInterest');
  const interestExpense = total(INCOME_LINES.filter((entry) => entry.column.startsWith('exp') && /Transaction|Savings|Time|Foreign|FedFunds|Borrowings|OtherInterest/.test(entry.column)).map((entry) => sumOf(entry.column)));
  const feeIncome = total(['incServiceCharges', 'incFiduciary', 'incBrokerageInsurance', 'incMortgageBanking', 'incTrading', 'incOtherNoninterest'].map(sumOf));
  const avgAssetsTotal = total(averageAssets);
  const nim = avgAssetsTotal > 0 ? (interestIncome - interestExpense) / avgAssetsTotal : 0;
  const weighted = (values: ArrayLike<number>, weights: ArrayLike<number>): number => {
    let top = 0;
    let bottom = 0;
    for (let b = 0; b < n; b += 1) {
      if (filed[b] !== 1) continue;
      top += (values[b] ?? 0) * (weights[b] ?? 0);
      bottom += weights[b] ?? 0;
    }
    return bottom > 0 ? top / bottom : 0;
  };
  const hcWithFiling = hcValues.source.reduce((count, source) => count + (source > 0 ? 1 : 0), 0);
  const worstMarket = marketGaps.reduce((a, b) => (Math.abs(b.gap) > Math.abs(a.gap) ? b : a), { id: '', gap: 0 });
  const worstNetIncome = Math.max(0, ...Array.from({ length: n }, (_, b) => Math.abs((col('incNetIncome')[b] ?? 0) - total(INCOME_LINES.map((entry) => entry.sign * (col(entry.column)[b] ?? 0))))));
  // The balance sheet lines tie out by construction, so a wrong code in the mapping shows up only here:
  // a filer with tier 1 capital always reports common equity tier 1 (which can be negative, but not blank).
  let banksWithoutCet1 = 0;
  for (let b = 0; b < n; b += 1) if (filed[b] === 1 && (col('capTier1')[b] ?? 0) > 0 && (col('capCet1')[b] ?? 0) === 0) banksWithoutCet1 += 1;
  let hcWithoutCet1 = 0;
  for (let h = 0; h < hcCount; h += 1) if ((hcValues.tier1[h] ?? 0) > 0 && (hcValues.cet1[h] ?? 0) === 0) hcWithoutCet1 += 1;
  const gates: Gate[] = [
    {
      label: 'Largest gap between assets and liabilities plus equity, as reported by any bank',
      value: `$${Math.round(worst.reported).toLocaleString('en-US')}`,
      limit: `at most $${config.gates.tieOutDollars.toLocaleString('en-US')}`,
      pass: worst.reported <= config.gates.tieOutDollars,
    },
    {
      label: 'Largest gap between assets and liabilities plus equity in any bank seed',
      value: `$${worst.seed.toFixed(2)}`,
      limit: `at most $${config.gates.tieOutDollars.toLocaleString('en-US')}`,
      pass: worst.seed <= config.gates.tieOutDollars,
    },
    {
      label: 'Largest gap between the income lines and net income in any bank seed',
      value: `$${worstNetIncome.toFixed(2)}`,
      limit: `at most $${config.gates.tieOutDollars.toLocaleString('en-US')}`,
      pass: worstNetIncome <= config.gates.tieOutDollars,
    },
    {
      label: 'Banks of the game with a call report',
      value: `${n - notFiled.length} of ${n}`,
      limit: `at least ${pct(config.gates.minBanksWithCallReport, 0)}`,
      pass: n - notFiled.length >= config.gates.minBanksWithCallReport * n,
    },
    {
      label: 'Largest gap between the banks’ loans in a market and the market’s bank-held stock',
      value: `${pct(worstMarket.gap, 4)}${worstMarket.id ? ` (${worstMarket.id})` : ''}`,
      limit: `within ${pct(config.gates.maxMarketGap, 2)}`,
      pass: Math.abs(worstMarket.gap) <= config.gates.maxMarketGap,
    },
    {
      label: 'Holding companies with a parent company filing',
      value: `${hcWithFiling} of ${hcCount}`,
      limit: `at least ${pct(config.gates.minHoldingCompaniesWithFiling, 0)}`,
      pass: hcWithFiling >= config.gates.minHoldingCompaniesWithFiling * hcCount,
    },
    {
      label: 'Net interest income of all banks over their average assets',
      value: pct(nim, 2),
      limit: `${pct(config.gates.netInterestMargin.min, 1)} to ${pct(config.gates.netInterestMargin.max, 1)}`,
      pass: nim >= config.gates.netInterestMargin.min && nim <= config.gates.netInterestMargin.max,
    },
    {
      label: 'Banks and holding companies reporting tier 1 capital but no common equity tier 1',
      value: `${banksWithoutCet1} banks, ${hcWithoutCet1} holding companies`,
      limit: 'none',
      pass: banksWithoutCet1 === 0 && hcWithoutCet1 === 0,
    },
  ];
  const metaJson = JSON.stringify(meta);
  const fileInfo = (file: string, bytes: Uint8Array | string) => {
    const buffer = typeof bytes === 'string' ? Buffer.from(bytes) : bytes;
    return { file, bytes: buffer.length, gzipBytes: gzipSync(buffer).length };
  };
  const order = Array.from({ length: n }, (_, b) => b).sort((a, b) => assetsOf(b) - assetsOf(a) || a - b);
  const equityOf = (b: number): number => total(equityLines.map((entry) => col(entry.column)[b] ?? 0));
  const summary: SeedsSummary = {
    banks: n,
    filed: n - notFiled.length,
    notFiled,
    quarters: history.labels,
    filersByQuarter: history.quarters.map((quarter) => inputs.bankRssd.reduce((count, rssd) => count + (quarter.rows.has(rssd) ? 1 : 0), 0)),
    totals: {
      assets: sumLines((entry) => entry.side === 'asset' || entry.side === 'contraAsset'),
      loans: loansTotal,
      securities: total(['secTreasuryAgency', 'secMunicipal', 'secAgencyMbs', 'secOtherMbs', 'secOtherDebt'].map(sumOf)),
      deposits: depositsTotal,
      equity: sumLines((entry) => entry.side === 'equity'),
      netIncome: sumOf('incNetIncome'),
    },
    ratios: {
      netInterestMargin: nim,
      returnOnAssets: avgAssetsTotal > 0 ? sumOf('incNetIncome') / avgAssetsTotal : 0,
      efficiency: interestIncome - interestExpense + feeIncome > 0 ? (sumOf('expSalaries') + sumOf('expPremises') + sumOf('expOtherNoninterest')) / (interestIncome - interestExpense + feeIncome) : 0,
      depositCost: weighted(P.depositCost, Array.from({ length: n }, (_, b) => (col('depInterestChecking')[b] ?? 0) + (col('depMoneyMarket')[b] ?? 0) + (col('depSavings')[b] ?? 0) + (col('depTimeSmall')[b] ?? 0) + (col('depTimeLarge')[b] ?? 0))),
      chargeOffRate: weighted(P.chargeOffRate, Array.from({ length: n }, (_, b) => total(bookColumns.map((target) => target.balance[b] ?? 0)))),
      leverage: sumOf('capLeverageAssets') > 0 ? sumOf('capTier1') / sumOf('capLeverageAssets') : 0,
    },
    tieOut: { worstReported: worst.reported, worstSeed: worst.seed, worstLoanSchedule: worst.loanSchedule, worstLoanLines: worst.loanLines },
    negativeResiduals,
    incomeQuarters: Array.from({ length: config.runRateQuarters + 1 }, (_, count) => incomeQuarters.reduce((banks, quarters, b) => banks + (filed[b] === 1 && quarters === count ? 1 : 0), 0)),
    books: books.map((book, k) => {
      const target = bookColumns[k];
      const market = inputs.tamMeta.loans.find((loan) => loan.id === book.id);
      const pool = inputs.tamMeta.nationalPools.find((entry) => entry.id === book.id);
      const balance = target?.balance ?? new Float64Array(n);
      return {
        id: book.id,
        label: book.label,
        banks: total(balance),
        market: market?.national.banks ?? pool?.banks ?? null,
        holders: balance.reduce((count, amount) => count + (amount > 0 ? 1 : 0), 0),
        pastDue30: weighted(target?.pastDue30 ?? [], balance),
        noncurrent: weighted(target?.pastDue90 ?? [], balance) + weighted(target?.nonaccrual ?? [], balance),
        chargeOffRate: weighted(target?.chargeOff ?? [], balance),
        seasoning: SEASONING_BUCKETS.map((_, bucket) => weighted(target?.seasoning[bucket] ?? [], balance)),
      };
    }),
    parameters: distributions,
    peerGroups: config.peerGroups.map((group, g) => ({ label: group.label, banks: peerCounts[g] ?? 0 })),
    businesses: BUSINESS_FLAGS.map((flag, bit) => ({ flag, banks: businesses.reduce((count, flags) => count + ((flags >> bit) & 1), 0) })),
    footprint: footprintSummary,
    footprintPairs: pairs.length,
    holdingCompanies: {
      count: hcCount,
      sources: HC_SOURCES.map((source, s) => ({
        source,
        count: hcValues.source.reduce((count, value) => count + (value === s ? 1 : 0), 0),
        assets: hcValues.consolidatedAssets.reduce((sum, assets, h) => sum + (hcValues.source[h] === s ? assets : 0), 0),
      })),
      throughIntermediate: inputs.hcFilers.reduce((count, candidates, h) => count + ((hcValues.source[h] ?? 0) > 0 && !inputs.y9.latest.has(candidates[0] ?? 0) ? 1 : 0), 0),
      largestWithoutFiling: inputs.holdingCompanies
        .filter((hc) => hcValues.source[hc.id] === 0)
        .map((hc) => ({ hc: hc.id, name: hc.name, bankAssets: hcValues.bankAssets[hc.id] ?? 0 }))
        .sort((a, b) => b.bankAssets - a.bankAssets || a.hc - b.hc)
        .slice(0, 15),
      parentLiabilities: total(hcValues.parentLiabilities),
      nonbankAssets: total(hcValues.nonbankAssets),
      doubleLeverageOver1: hcValues.doubleLeverage.reduce((count, ratio) => count + (ratio > 1 ? 1 : 0), 0),
    },
    largest: order.slice(0, 25).map((b) => ({
      inst: b,
      name: inputs.banks[b]?.name ?? '',
      assets: assetsOf(b),
      loans: total(bookColumns.map((target) => target.balance[b] ?? 0)),
      deposits: total(lines.filter((entry) => entry.group === 'deposits').map((entry) => col(entry.column)[b] ?? 0)),
      equity: equityOf(b),
      netIncome: col('incNetIncome')[b] ?? 0,
      standards: P.standardsLevel[b] ?? 0,
      betaRising: P.betaRising[b] ?? 0,
    })),
    assumptions: [
      { what: 'Quarters of income behind the run-rates', value: String(config.runRateQuarters) },
      { what: 'Quarters of charge-offs behind the loss rates', value: String(config.chargeOffs.quarters) },
      { what: 'Deposit beta windows', value: `${config.betas.rising.from} to ${config.betas.rising.to} (increases), ${config.betas.falling.from} to ${config.betas.falling.to} (cuts)` },
      { what: 'Deposit betas kept within', value: `${config.betas.min} to ${config.betas.max}` },
      { what: 'Beta for cuts where the filings do not reach them, as a share of the beta for increases', value: `${pct(config.betas.fallingShareOfRising, 0)}${cutsSeen ? ' (not used: the cuts are in the filings read)' : ' (used for every bank)'}` },
      { what: 'Where yields and deposit costs stand now: quarters averaged, and the most they may stand from the year’s', value: `${config.recent.quarters}, ${pct(config.recent.maxDrift, 0)}` },
      { what: 'Credit standards level: weights of loan yield premium, charge-offs and problem loans', value: `${config.standards.weights.yieldPremium}, ${config.standards.weights.chargeOffs}, ${config.standards.weights.noncurrent}; centre ${config.standards.center}, spread ${config.standards.spread}` },
      { what: 'Growth in one quarter beyond which a book is taken as acquired', value: pct(config.seasoning.maxQuarterlyGrowth, 0) },
      { what: 'Highest yearly runoff used to date loans', value: pct(config.seasoning.maxRunoff, 0) },
      ...Object.entries(config.seasoning.runoff).map(([book, rate]) => ({ what: `Yearly runoff of ${book} (no market turnover to use)`, value: pct(rate ?? 0, 0) })),
      { what: 'Mortgage securities split only at three years: buckets given to the short and long parts', value: `${config.securities.otherMbsShortBucket}, ${config.securities.otherMbsLongBucket}` },
      { what: 'Business line thresholds: mortgage banking share of revenue, card share of loans, trading share of assets', value: `${pct(config.businesses.mortgageBankingRevenueShare, 0)}, ${pct(config.businesses.cardLoanShare, 0)}, ${pct(config.businesses.tradingAssetShare, 1)}` },
      { what: 'Smallest peer group that gives its own median', value: `${config.minPeers} banks` },
    ],
    gates,
    files: [
      fileInfo(`institutions/${SEEDS_FILE}`, seedsBytes),
      fileInfo('institutions/seeds.json', metaJson),
      fileInfo(`institutions/${FOOTPRINT_FILE}`, footprintBytes),
      fileInfo('institutions/loan-footprint.json', JSON.stringify(footprintMeta)),
      fileInfo(`institutions/${HC_FILE}`, hcBytes),
      fileInfo('institutions/hc-seeds.json', JSON.stringify(hcMeta)),
    ],
  };
  return { meta, seeds: seedsBytes, footprintMeta, footprint: footprintBytes, hcMeta, hcSeeds: hcBytes, summary };
}

/** Average of a monthly FRED rate series (percent) over each calendar quarter, as a decimal. */
export function quarterlyAverages(content: Buffer | string, source: string, series: string): Map<string, number> {
  const months = new Map<string, number[]>();
  for (const row of parseCsv(content, source, ['date', series])) {
    const value = Number(row[series]);
    const date = row['date'] ?? '';
    if (!Number.isFinite(value) || !/^\d{4}-\d{2}/.test(date)) continue;
    const label = quarterLabel(date);
    months.set(label, [...(months.get(label) ?? []), value]);
  }
  return new Map([...months].filter(([, values]) => values.length === 3).map(([label, values]) => [label, total(values) / values.length / 100]));
}

/** Read the inputs, build, write the assets and the validation report, then apply the gates. */
/**
 * Reads what the seeds are built from, for the banks of the game as of `asOf`: their call
 * reports up to that quarter, and the holding company filings and structure of that date. The
 * backtest reads an earlier date than the game's (22_calibration_and_validation.md §3).
 */
export async function readSeedInputs(
  rawDir: string,
  institutions: InstitutionAssets,
  deposits: DepositAssets,
  tam: TamAssets,
  tamConfig: LoanFeeTamConfig,
  config: BankSeedsConfig,
  asOf: string,
  /** False for a quarter whose form lacks items the latest form has: they are read as absent, not as an error. */
  strict = true,
): Promise<SeedInputs> {
  const mapping = await loadCallReportMapping();
  const ends = quarterEnds(config.history.first, quarterLabel(asOf));
  const quarters = await Promise.all(
    ends.map((end, i) => {
      const last = i === ends.length - 1;
      return readCallQuarter(rawDir, `${end.yyyy}-${end.mm}-${end.dd}`, mapping, last ? Object.keys(mapping.sections) : config.history.sections, last && strict);
    }),
  );
  const [y9, fedFunds, nic] = await Promise.all([readY9(rawDir, asOf), readFile(path.join(rawDir, 'macro', 'fred', 'FEDFUNDS.csv')), readNic(rawDir, Number(asOf.replaceAll('-', '')))]);
  const bankRssd = institutions.banks.banks.map((bank) => institutions.crosswalk.banks[bank.id]?.rssd ?? 0);
  const parents = new Map<number, number[]>();
  for (const link of nic.controlLinks) parents.set(link.child, [...(parents.get(link.child) ?? []), link.parent]);
  const hcFilers = institutions.holdingCompanies.holdingCompanies.map((hc) => {
    const own = institutions.crosswalk.holdingCompanies[hc.id]?.rssd ?? 0;
    const above = new Set<number>();
    const queue = hc.banks.flatMap((bank) => parents.get(bankRssd[bank] ?? 0) ?? []);
    for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
      if (above.has(next)) continue;
      above.add(next);
      queue.push(...(parents.get(next) ?? []));
    }
    above.delete(own);
    return [own, ...[...above].sort((a, b) => a - b)];
  });
  return {
    asOf,
    banks: institutions.banks.banks,
    bankRssd,
    holdingCompanies: institutions.holdingCompanies.holdingCompanies,
    hcFilers,
    history: new History(quarters),
    fedFunds: quarterlyAverages(fedFunds, 'FEDFUNDS.csv', 'FEDFUNDS'),
    y9,
    tamConfig,
    tamMeta: tam.meta,
    tam: decodeColumns(tam.tam),
    branches: decodeColumns(deposits.branches),
  };
}

export async function runBankSeedsStage(
  rawDir: string,
  processedDir: string,
  institutions: InstitutionAssets,
  deposits: DepositAssets,
  tam: TamAssets,
  tamConfig: LoanFeeTamConfig,
  config: BankSeedsConfig,
): Promise<{ assets: SeedAssets; files: string[] }> {
  const assets = buildBankSeeds(await readSeedInputs(rawDir, institutions, deposits, tam, tamConfig, config, gameConfig.dataAsOf), config);
  const institutionsDir = path.join(processedDir, 'institutions');
  const reportDir = path.join(processedDir, 'reports');
  await mkdir(institutionsDir, { recursive: true });
  await mkdir(reportDir, { recursive: true });
  const outputs: [string, string | Uint8Array][] = [
    [path.join(institutionsDir, 'seeds.json'), JSON.stringify(assets.meta)],
    [path.join(institutionsDir, SEEDS_FILE), assets.seeds],
    [path.join(institutionsDir, 'loan-footprint.json'), JSON.stringify(assets.footprintMeta)],
    [path.join(institutionsDir, FOOTPRINT_FILE), assets.footprint],
    [path.join(institutionsDir, 'hc-seeds.json'), JSON.stringify(assets.hcMeta)],
    [path.join(institutionsDir, HC_FILE), assets.hcSeeds],
    [path.join(reportDir, 'bank-seeds.html'), renderSeedsReport(assets)],
  ];
  for (const [file, content] of outputs) await writeFile(file, content);
  const failed = assets.summary.gates.filter((gate) => !gate.pass);
  if (failed.length > 0) {
    throw new Error(`Bank seed checks failed (see reports/bank-seeds.html):\n  ${failed.map((gate) => `${gate.label}: ${gate.value} (required: ${gate.limit})`).join('\n  ')}`);
  }
  return { assets, files: outputs.map(([file]) => file) };
}
