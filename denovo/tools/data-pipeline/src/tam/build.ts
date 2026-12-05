/**
 * Loan and fee-business TAM seeds (02_data_pipeline.md §5): for every county, what is owed in
 * each loan market and how much is lent in a year, and the size of the fee-business pools.
 * National amounts come from the June 2026 call reports of the game's banks, credit union loans
 * and the shares held elsewhere (config); counties get them by HMDA, CRA and county features.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { gameConfig } from '@denovo/config';
import {
  FEE_POOLS,
  IMPUTATION_LEVELS,
  LOAN_MARKETS,
  NATIONAL_LOAN_POOLS,
  SMALL_LOAN_MARKETS,
  decodeColumns,
  encodeColumns,
  loanFeeTamMetaSchema,
  type ColumnTable,
  type ColumnType,
  type LoanFeeTamMeta,
  type LoanMarket,
  type SmallLoanMarket,
} from '@denovo/data-schema';
import type { DepositAssets, Gate } from '../deposits/build';
import { median } from '../deposits/potential';
import type { CountyFeatureAssets } from '../features/build';
import { loadCountyFeaturesConfig } from '../features/config';
import { LEVEL, imputeAmount, imputeAverage, type Scope } from '../features/impute';
import type { GeoContext } from '../geo/context';
import type { InstitutionAssets } from '../institutions/build';
import { loadCallReportMapping, readCallReport } from './call-report';
import type { CreditUnionLoanType, HmdaGroup, LoanFeeTamConfig } from './config';
import { describeDriver, driverShares, splitAmong, sum } from './drivers';
import { renderTamReport } from './report';
import { readCra, readFarm, readHmda, readRetailSales, type CraData, type FarmData, type HmdaCut, type HmdaYear } from './sources';

export interface TamInputs {
  geo: Pick<GeoContext, 'geoIndex' | 'states'>;
  /** Data date, YYYY-MM-DD. */
  asOf: string;
  /** County feature column by name. */
  feature(name: string): Float64Array;
  /** RSSD id of each bank of the game, by InstId. */
  bankRssd: readonly number[];
  /** The office table with adjusted deposits (deposit stage). */
  branches: ColumnTable;
  /** Call report items in dollars, by RSSD id, for every bank that filed. */
  call: ReadonlyMap<number, Readonly<Record<string, number>>>;
  /** Loans of all credit unions of the game by type, dollars. */
  creditUnionLoans: Readonly<Record<CreditUnionLoanType, number>>;
  /** Oldest first. */
  hmda: readonly HmdaYear[];
  cra: CraData;
  /** Null when the optional farm income file was not supplied. */
  farm: FarmData | null;
  /** BEA areas that combine counties: area code -> county codes. */
  combinedAreas: Readonly<Record<string, readonly string[]>>;
  /** Retail and food-service sales over the 12 months to the data date, dollars. */
  retailSales: number;
}

export interface TamSummary {
  counties: number;
  callReport: {
    filers: number;
    banks: number;
    banksMatched: number;
    /** InstIds with no call report. */
    unmatchedBanks: number[];
    filersOutsideGame: { count: number; loans: number };
    totalLoans: number;
    assigned: number;
  };
  loans: {
    id: LoanMarket;
    label: string;
    banks: number;
    creditUnions: number;
    other: number;
    stock: number;
    otherShare: number;
    flow: number;
    turnover: number;
    flowSource: string;
    driver: string;
    /** Median county stock per resident, and the highest county. */
    perCapitaMedian: number;
    top: { county: number; perCapita: number };
  }[];
  nationalPools: { id: string; label: string; banks: number }[];
  hmda: {
    years: number[];
    /** Counties with rows in the latest year. */
    reportedCounties: number;
    /** Counties at each imputation level. */
    levels: number[];
    groups: { group: HmdaGroup; byYear: number[]; national: number }[];
    /** Purpose codes of the latest year in no group. */
    leftOut: { code: number; amount: number }[];
    /** Dollars of the latest year reported for codes that are not counties of the game. */
    unmatched: { codes: number; amount: number };
    /** States whose supplement total was divided among counties the county files lack. */
    stateSplits: { state: string; counties: number; amount: number }[];
    governmentShare: number;
  };
  cra: {
    years: number[];
    counties: number;
    byYear: { year: number; smallBusiness: number; smallFarm: number }[];
    reporterYear: number;
    reporters: number;
    reportersInGame: number;
    unmatched: { codes: number; amount: number };
  };
  smallLoans: { id: SmallLoanMarket; label: string; bankStock: number; reporterStock: number; otherBanks: number; turnover: number; bankFlow: number }[];
  farm: { source: string; years: number[]; levels: number[] };
  fees: { id: string; label: string; unit: 'dollars' | 'count'; national: number; nationalBanks: number | null; switchRate: number; source: string; driver: string }[];
  perCapita: { median: number; maxOverMedian: number; top: { county: number; population: number; loans: number }[] };
  mortgageLoanToValue: number;
  assumptions: { what: string; value: string }[];
  gates: Gate[];
  files: { file: string; bytes: number; gzipBytes: number }[];
}

export interface TamAssets {
  meta: LoanFeeTamMeta;
  tam: Uint8Array;
  summary: TamSummary;
}

const TAM_FILE = 'loan-fee-tam.bin';
const HMDA_GROUPS: readonly HmdaGroup[] = ['purchase', 'refinance', 'homeEquity'];
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const pct = (value: number) => `${Math.round(value * 1000) / 10}%`;
const nanArray = (count: number) => new Float64Array(count).fill(Number.NaN);
const levelCounts = (flags: Uint8Array) => IMPUTATION_LEVELS.map((_, level) => flags.reduce((total, flag) => total + (flag === level ? 1 : 0), 0));
const amountOf = (cut: HmdaCut, area: string, codes: readonly number[]) => codes.reduce((total, code) => total + (cut.get(area)?.get(code) ?? 0), 0);

export function buildLoanFeeTam(inputs: TamInputs, config: LoanFeeTamConfig): TamAssets {
  const counties = inputs.geo.geoIndex.counties;
  const states = inputs.geo.states.states;
  const n = counties.length;
  const indexOf = new Map(counties.map((county) => [county.fips, county.idx]));
  const scope: Scope = { count: n, cbsa: Int32Array.from(counties, (county) => county.cbsa ?? -1), state: Int32Array.from(counties, (county) => county.state) };
  const f = inputs.feature;
  const population = f('population');

  // ---- 1. Columns derived from county features ----
  const derived = new Map<string, Float64Array>();
  const column = (name: string): Float64Array => derived.get(name) ?? f(name);
  const derive = (name: string, value: (c: number) => number) => derived.set(name, Float64Array.from({ length: n }, (_, c) => Math.max(0, value(c))));
  const households = f('households');
  const ownership = f('homeownershipRate');
  const homeValue = f('medianHomeValue');
  const excludedGdp = config.privateGdpExcluded.map((name) => f(name));
  const large = config.largeEstablishmentColumns.map((name) => f(name));
  const seniors = [f('age65to74'), f('age75Plus')];
  const [gdp, capitalGains, ira, pensions] = [f('gdp'), f('netCapitalGains'), f('iraDistributions'), f('pensionsAnnuities')];
  derive('privateGdp', (c) => (gdp[c] ?? 0) - excludedGdp.reduce((total, values) => total + (values[c] ?? 0), 0));
  derive('establishments20Plus', (c) => large.reduce((total, values) => total + (values[c] ?? 0), 0));
  derive('ownerHomeValue', (c) => (households[c] ?? 0) * (ownership[c] ?? 0) * (homeValue[c] ?? 0));
  derive('renterHouseholds', (c) => (households[c] ?? 0) * (1 - (ownership[c] ?? 0)));
  derive('seniors', (c) => (population[c] ?? 0) * ((seniors[0]?.[c] ?? 0) + (seniors[1]?.[c] ?? 0)));
  derive('capitalGains', (c) => capitalGains[c] ?? 0);
  derive('retirementIncome', (c) => (ira[c] ?? 0) + (pensions[c] ?? 0));
  const ownerHomeValue = column('ownerHomeValue');

  // ---- 2. Mortgage originations (HMDA) ----
  const latest = inputs.hmda.at(-1);
  if (!latest) throw new Error('HMDA: no year supplied');
  const groupOf = new Map(HMDA_GROUPS.flatMap((group) => config.hmda.purposes[group].map((code): [number, HmdaGroup] => [code, group])));
  const hmdaSums = Object.fromEntries(HMDA_GROUPS.map((group) => [group, nanArray(n)])) as Record<HmdaGroup, Float64Array>;
  const hmdaByYear = Object.fromEntries(HMDA_GROUPS.map((group) => [group, inputs.hmda.map(() => 0)])) as Record<HmdaGroup, number[]>;
  const hmdaLeftOut = new Map<number, number>();
  const hmdaUnmatched = { codes: new Set<string>(), amount: 0 };
  let hmdaReported = 0;
  inputs.hmda.forEach((year, y) => {
    for (const [fips, codes] of year.purposes) {
      const c = indexOf.get(fips);
      for (const [code, amount] of codes) {
        const group = groupOf.get(code);
        if (c === undefined) {
          if (year === latest && amount > 0) {
            hmdaUnmatched.codes.add(fips);
            hmdaUnmatched.amount += amount;
          }
        } else if (!group) {
          if (year === latest) hmdaLeftOut.set(code, (hmdaLeftOut.get(code) ?? 0) + amount);
        } else {
          hmdaSums[group][c] = (hmdaSums[group][c] || 0) + amount;
          (hmdaByYear[group] as number[])[y] = (hmdaByYear[group][y] ?? 0) + amount;
        }
      }
      if (c === undefined) continue;
      // A county in the file has a figure for every group, even if that figure is zero.
      for (const group of HMDA_GROUPS) hmdaSums[group][c] ||= 0;
      if (year === latest) hmdaReported += 1;
    }
  });
  const hmdaFlags = new Uint8Array(n);
  const stateOfAbbr = new Map(states.map((state) => [state.abbr, state]));
  const supplementStates = [...new Set(inputs.hmda.flatMap((year) => [...year.statePurposes.keys(), ...year.stateTypes.keys()]))].sort();
  const stateSplits: TamSummary['hmda']['stateSplits'] = [];
  for (const abbr of supplementStates) {
    const state = stateOfAbbr.get(abbr);
    if (!state) throw new Error(`HMDA state supplement: ${abbr} is not a state of the game`);
    const missing = state.counties.filter((c) => !Number.isFinite(hmdaSums.purchase[c]));
    if (missing.length === 0) continue;
    let amount = 0;
    for (const group of HMDA_GROUPS) {
      const total = inputs.hmda.reduce((running, year) => running + amountOf(year.statePurposes, abbr, config.hmda.purposes[group]), 0);
      const reported = state.counties.reduce((running, c) => running + (hmdaSums[group][c] || 0), 0);
      splitAmong(hmdaSums[group], Math.max(0, total - reported), missing, ownerHomeValue);
      amount += Math.max(0, total - reported);
    }
    for (const c of missing) hmdaFlags[c] = LEVEL.split;
    stateSplits.push({ state: abbr, counties: missing.length, amount });
  }
  const hmdaFlow = {} as Record<HmdaGroup, Float64Array>;
  for (const group of HMDA_GROUPS) {
    // Level of the latest year, spread like all supplied years together: one year is noisy in small counties.
    const all = sum(hmdaByYear[group]);
    const scale = all > 0 ? (hmdaByYear[group].at(-1) ?? 0) / all : 0;
    imputeAmount(hmdaSums[group], ownerHomeValue, hmdaFlags, scope, { name: `HMDA ${group} originations`, metroMinDonors: 1 });
    hmdaFlow[group] = hmdaSums[group].map((value) => value * scale);
  }
  derived.set('hmdaMortgage', Float64Array.from({ length: n }, (_, c) => (hmdaFlow.purchase[c] ?? 0) + (hmdaFlow.refinance[c] ?? 0)));
  derived.set('hmdaHomeEquity', hmdaFlow.homeEquity);
  const hmdaMortgage = column('hmdaMortgage');

  const governmentShare = nanArray(n);
  {
    const top = new Float64Array(n);
    const bottom = new Float64Array(n);
    for (const year of inputs.hmda) {
      for (const [fips, codes] of year.types) {
        const c = indexOf.get(fips);
        if (c === undefined) continue;
        for (const [code, amount] of codes) {
          bottom[c] = (bottom[c] ?? 0) + amount;
          if (config.hmda.governmentTypes.includes(code)) top[c] = (top[c] ?? 0) + amount;
        }
      }
    }
    for (let c = 0; c < n; c += 1) if ((bottom[c] ?? 0) > 0) governmentShare[c] = (top[c] ?? 0) / (bottom[c] ?? 1);
    for (const abbr of supplementStates) {
      const all = inputs.hmda.reduce((running, year) => running + sum([...(year.stateTypes.get(abbr)?.values() ?? [])]), 0);
      const government = inputs.hmda.reduce((running, year) => running + amountOf(year.stateTypes, abbr, config.hmda.governmentTypes), 0);
      if (!(all > 0)) continue;
      for (const c of stateOfAbbr.get(abbr)?.counties ?? []) if (hmdaFlags[c] === LEVEL.split) governmentShare[c] = government / all;
    }
    imputeAverage(governmentShare, hmdaMortgage, new Uint8Array(n), scope, { name: 'government share of mortgage originations', metroMinDonors: 1 });
  }
  const mortgageFlowTotal = sum(hmdaMortgage);
  const nationalGovernmentShare = mortgageFlowTotal > 0 ? sum(governmentShare.map((value, c) => value * (hmdaMortgage[c] ?? 0))) / mortgageFlowTotal : 0;

  // ---- 3. Call report totals of the game's banks ----
  const itemTotals: Record<string, number> = {};
  const unmatchedBanks: number[] = [];
  const gameRssd = new Set(inputs.bankRssd);
  inputs.bankRssd.forEach((rssd, inst) => {
    const row = inputs.call.get(rssd);
    if (!row) return void unmatchedBanks.push(inst);
    for (const [item, value] of Object.entries(row)) itemTotals[item] = (itemTotals[item] ?? 0) + value;
  });
  const itemTotal = (item: string): number => {
    const value = itemTotals[item];
    if (value === undefined) throw new Error(`config/loan-fee-tam.json names call report item ${item}, which mappings/call-report-mdrm.json does not define`);
    return value;
  };
  const bankAmount = (items: readonly { item: string; share: number }[], label: string): number => {
    const value = items.reduce((total, entry) => total + itemTotal(entry.item) * entry.share, 0);
    if (value < 0) throw new Error(`${label}: bank loans come to a negative amount`);
    return value;
  };
  const outside = { count: 0, loans: 0 };
  for (const [rssd, row] of inputs.call) {
    if (gameRssd.has(rssd)) continue;
    outside.count += 1;
    outside.loans += config.loanTotalItems.reduce((total, item) => total + (row[item] ?? 0), 0);
  }

  // ---- 4. Small business and small farm loans (CRA and call report) ----
  const offices = inputs.branches;
  const officeColumn = (name: string): ArrayLike<number> => {
    const values = offices.columns[name];
    if (!values) throw new Error(`Office table has no column ${name}`);
    return values;
  };
  const [officeInst, officeCounty, officeAdjusted, officeReported] = [officeColumn('inst'), officeColumn('county'), officeColumn('adjustedDeposits'), officeColumn('deposits')];
  const officesOf: number[][] = inputs.bankRssd.map(() => []);
  for (let b = 0; b < offices.count; b += 1) officesOf[officeInst[b] ?? -1]?.push(b);
  /** Spread a bank's amount over the counties of its offices by adjusted deposits. */
  const spreadByOffices = (target: Float64Array, inst: number, amount: number): void => {
    const own = officesOf[inst] ?? [];
    if (own.length === 0) throw new Error(`Bank ${inst} has no office`);
    const weights = [officeAdjusted, officeReported].map((values) => own.map((b) => Math.max(0, values[b] ?? 0))).find((values) => sum(values) > 0) ?? own.map(() => 1);
    const total = sum(weights);
    own.forEach((b, k) => {
      const c = officeCounty[b] ?? -1;
      target[c] = (target[c] ?? 0) + (amount * (weights[k] ?? 0)) / total;
    });
  };
  const craLatest = inputs.cra.years.at(-1);
  if (!craLatest) throw new Error('CRA: no year supplied');
  const craUnmatched = { codes: new Set<string>(), amount: 0 };
  const small = {} as Record<SmallLoanMarket, { stock: Float64Array; flow: Float64Array; reporterStock: number; otherBanks: number; turnover: number }>;
  for (const entry of config.smallLoans) {
    const sums = new Float64Array(n);
    const byYear = inputs.cra.years.map((year) => {
      let total = 0;
      for (const [fips, amount] of year[entry.id]) {
        const c = indexOf.get(fips);
        if (c === undefined) {
          if (year === craLatest && amount > 0) {
            craUnmatched.codes.add(fips);
            craUnmatched.amount += amount;
          }
          continue;
        }
        sums[c] = (sums[c] ?? 0) + amount;
        total += amount;
      }
      return total;
    });
    const all = sum(byYear);
    const flow = sums.map((value) => (all > 0 ? (value * (byYear.at(-1) ?? 0)) / all : 0));
    const stock = new Float64Array(n);
    const otherBanksStock = new Float64Array(n);
    let reporterStock = 0;
    let otherBanks = 0;
    inputs.bankRssd.forEach((rssd, inst) => {
      const amount = entry.items.reduce((total, item) => total + (inputs.call.get(rssd)?.[item] ?? 0), 0);
      if (!(amount > 0)) return;
      // Reporting banks' loans are where the CRA data says such loans are made; the rest are near the bank's offices.
      if (all > 0 && inputs.cra.reporters.has(rssd)) reporterStock += amount;
      else {
        otherBanks += amount;
        spreadByOffices(otherBanksStock, inst, amount);
      }
    });
    const turnover = reporterStock > 0 ? (byYear.at(-1) ?? 0) / reporterStock : 0;
    for (let c = 0; c < n; c += 1) {
      stock[c] = (all > 0 ? (reporterStock * (sums[c] ?? 0)) / all : 0) + (otherBanksStock[c] ?? 0);
      flow[c] = (flow[c] ?? 0) + (otherBanksStock[c] ?? 0) * turnover;
    }
    small[entry.id] = { stock, flow, reporterStock, otherBanks, turnover };
    derived.set(`${entry.id}BankStock`, stock);
  }
  for (const id of SMALL_LOAN_MARKETS) if (!small[id]) throw new Error(`config/loan-fee-tam.json: smallLoans has no entry for ${id}`);

  // ---- 5. Farm receipts and expenses ----
  const farmBasis = f('gdpAgriculture');
  const farmFlags = new Uint8Array(n);
  const farmColumn = (areas: ReadonlyMap<string, number> | undefined): Float64Array => {
    if (!areas) return Float64Array.from(farmBasis);
    const values = Float64Array.from(counties, (county) => Math.max(0, areas.get(county.fips) ?? Number.NaN));
    for (const [code, members] of Object.entries(inputs.combinedAreas)) {
      const amount = areas.get(code);
      const missing = members.flatMap((fips) => {
        const c = indexOf.get(fips);
        return c !== undefined && !Number.isFinite(values[c]) ? [c] : [];
      });
      if (amount === undefined || missing.length === 0) continue;
      splitAmong(values, Math.max(0, amount), missing, farmBasis);
      for (const c of missing) farmFlags[c] = Math.max(farmFlags[c] ?? 0, LEVEL.split);
    }
    imputeAmount(values, farmBasis, farmFlags, scope, { name: 'farm receipts and expenses', metroMinDonors: 1 });
    return values;
  };
  derived.set('farmCashReceipts', farmColumn(inputs.farm?.cashReceipts));
  derived.set('farmProductionExpenses', farmColumn(inputs.farm?.productionExpenses));
  if (!inputs.farm) farmFlags.fill(LEVEL.assumed);

  // ---- 6. Loan markets ----
  type OutColumn = { name: string; type: ColumnType; unit: LoanFeeTamMeta['columns'][number]['unit']; label: string; values: ArrayLike<number> };
  const out: OutColumn[] = [];
  const dollars = (name: string, label: string, values: Float64Array) => out.push({ name, type: 'f32', unit: 'dollars', label, values });
  const perHead = (values: ArrayLike<number>, c: number) => (values[c] ?? 0) / (population[c] ?? 1);
  const tested = Array.from({ length: n }, (_, c) => c).filter((c) => (population[c] ?? 0) > 0 && (population[c] ?? 0) >= config.gates.perCapitaMinPopulation);
  const allLoans = new Float64Array(n);
  const loanMeta: LoanFeeTamMeta['loans'] = [];
  const loanSummary: TamSummary['loans'] = [];
  for (const id of LOAN_MARKETS) {
    const entry = config.loans.find((loan) => loan.id === id);
    if (!entry) throw new Error(`config/loan-fee-tam.json: loans has no entry for ${id}`);
    const banks = bankAmount(entry.banks, entry.label);
    const creditUnions = entry.creditUnions.reduce((total, part) => total + inputs.creditUnionLoans[part.type] * part.share, 0);
    const national = (banks + creditUnions) / (1 - entry.otherShare);
    const stock = driverShares(entry.driver, column, n, entry.label).map((value) => value * national);
    const stockColumn = `stock${cap(id)}`;
    dollars(stockColumn, `${entry.label}: owed to all lenders`, stock);
    let flowColumn: string | null = null;
    let flow: number;
    if ('hmda' in entry.flow) {
      const groups = entry.flow.hmda;
      const values = Float64Array.from({ length: n }, (_, c) => groups.reduce((total, group) => total + (hmdaFlow[group][c] ?? 0), 0));
      flowColumn = `flow${cap(id)}`;
      dollars(flowColumn, `${entry.label}: lent in a year by all lenders (HMDA ${latest.year})`, values);
      flow = sum(values);
    } else flow = national * entry.flow.turnover;
    for (let c = 0; c < n; c += 1) allLoans[c] = (allLoans[c] ?? 0) + (stock[c] ?? 0);
    const turnover = national > 0 ? flow / national : 0;
    loanMeta.push({
      id,
      label: entry.label,
      products: entry.products,
      stockColumn,
      national: { banks, creditUnions, other: national - banks - creditUnions, stock: national },
      otherShare: entry.otherShare,
      flow: { column: flowColumn, turnover, national: flow },
    });
    const highest = tested.reduce((best, c) => (perHead(stock, c) > perHead(stock, best) ? c : best), tested[0] ?? 0);
    loanSummary.push({
      id,
      label: entry.label,
      banks,
      creditUnions,
      other: national - banks - creditUnions,
      stock: national,
      otherShare: entry.otherShare,
      flow,
      turnover,
      flowSource: flowColumn ? `HMDA ${latest.year}` : 'stock × turnover in config',
      driver: describeDriver(entry.driver),
      perCapitaMedian: median(tested.map((c) => perHead(stock, c))),
      top: { county: highest, perCapita: perHead(stock, highest) },
    });
  }
  dollars('flowMortgagePurchase', `Home purchase mortgages lent in a year (HMDA ${latest.year})`, hmdaFlow.purchase);
  dollars('flowMortgageRefinance', `Mortgage refinancing in a year, including cash-out (HMDA ${latest.year})`, hmdaFlow.refinance);
  out.push({ name: 'mortgageGovernmentShare', type: 'f32', unit: 'share', label: 'Share of mortgage lending with an FHA, VA or USDA guarantee', values: governmentShare });
  out.push({ name: 'mortgageFlowFlag', type: 'u8', unit: 'level', label: 'How the county mortgage and home equity lending figures were obtained', values: hmdaFlags });
  const smallMeta: LoanFeeTamMeta['smallLoans'] = config.smallLoans.map((entry) => {
    const stockColumn = `stock${cap(entry.id)}`;
    const flowColumn = `flow${cap(entry.id)}`;
    dollars(stockColumn, `${entry.label}: owed to banks`, small[entry.id].stock);
    dollars(flowColumn, `${entry.label}: lent by banks in a year`, small[entry.id].flow);
    return { id: entry.id, label: entry.label, partOf: entry.partOf, stockColumn, flowColumn, national: { bankStock: sum(small[entry.id].stock), bankFlow: sum(small[entry.id].flow) } };
  });
  const pools = NATIONAL_LOAN_POOLS.map((id) => {
    const entry = config.nationalPools.find((pool) => pool.id === id);
    if (!entry) throw new Error(`config/loan-fee-tam.json: nationalPools has no entry for ${id}`);
    return { id, label: entry.label, banks: bankAmount(entry.banks, entry.label) };
  });

  // ---- 7. Fee-business pools ----
  const feeSummary: TamSummary['fees'] = [];
  const feeMeta: LoanFeeTamMeta['fees'] = FEE_POOLS.map((id) => {
    const entry = config.fees.find((fee) => fee.id === id);
    if (!entry) throw new Error(`config/loan-fee-tam.json: fees has no entry for ${id}`);
    const pool = entry.pool;
    let national: number;
    let nationalBanks: number | null = null;
    let source: string;
    if (pool.source === 'bankHoldings') {
      nationalBanks = pool.items.reduce((total, item) => total + itemTotal(item), 0);
      national = nationalBanks / (1 - pool.otherShare);
      source = `assets banks hold in trust and investment accounts, with ${pct(pool.otherShare)} of the pool held elsewhere`;
    } else if (pool.source === 'fixed') {
      national = pool.amount;
      source = `config figure: ${pool.basis}`;
    } else if (pool.source === 'retailSales') {
      national = inputs.retailSales * pool.share;
      source = `${pct(pool.share)} of retail and food-service sales over 12 months`;
    } else {
      national = sum(column(pool.column));
      source = `county column ${pool.column}`;
    }
    const values = pool.source === 'column' ? Float64Array.from(column(pool.column)) : driverShares(pool.driver, column, n, entry.label).map((value) => value * national);
    const poolColumn = `pool${cap(id)}`;
    out.push({ name: poolColumn, type: 'f32', unit: entry.unit, label: entry.label, values });
    feeSummary.push({ id, label: entry.label, unit: entry.unit, national, nationalBanks, switchRate: entry.switchRate, source, driver: pool.source === 'column' ? '' : describeDriver(pool.driver) });
    return { id, label: entry.label, unit: entry.unit, poolColumn, national, nationalBanks, switchRate: entry.switchRate };
  });

  // ---- 8. Files ----
  for (const entry of out) {
    for (let c = 0; c < n; c += 1) {
      const value = entry.values[c] ?? Number.NaN;
      if (!Number.isFinite(value) || value < 0 || (entry.unit === 'share' && value > 1 + 1e-9)) throw new Error(`Loan and fee markets: ${entry.name} is invalid for county index ${c}`);
    }
  }
  for (const loan of loanMeta) {
    const counties = sum(out.find((entry) => entry.name === loan.stockColumn)?.values ?? []);
    if (Math.abs(counties - loan.national.stock) > Math.max(1, loan.national.stock * 1e-9)) throw new Error(`${loan.label}: counties add to ${counties}, not the national ${loan.national.stock}`);
  }
  const tamBytes = encodeColumns(n, out.map((entry) => ({ name: entry.name, type: entry.type, values: entry.values })));
  const hmdaNational = Object.fromEntries(HMDA_GROUPS.map((group) => [group, sum(hmdaFlow[group])])) as Record<HmdaGroup, number>;
  const meta = loanFeeTamMetaSchema.parse({
    schemaVersion: 1,
    count: n,
    asOf: inputs.asOf,
    file: TAM_FILE,
    columns: out.map((entry) => ({ name: entry.name, type: entry.type, unit: entry.unit, label: entry.label })),
    loans: loanMeta,
    mortgage: {
      year: latest.year,
      purchaseColumn: 'flowMortgagePurchase',
      refinanceColumn: 'flowMortgageRefinance',
      governmentShareColumn: 'mortgageGovernmentShare',
      flagColumn: 'mortgageFlowFlag',
      national: { purchase: hmdaNational.purchase, refinance: hmdaNational.refinance, governmentShare: nationalGovernmentShare },
    },
    smallLoans: smallMeta,
    levels: [...IMPUTATION_LEVELS],
    nationalPools: pools,
    fees: feeMeta,
  });

  // ---- 9. Validation ----
  const totalLoans = config.loanTotalItems.reduce((total, item) => total + itemTotal(item), 0);
  const assigned = sum(loanMeta.map((loan) => loan.national.banks)) + sum(pools.map((pool) => pool.banks));
  const coverageGap = totalLoans > 0 ? assigned / totalLoans - 1 : Number.POSITIVE_INFINITY;
  const matchedShare = (inputs.bankRssd.length - unmatchedBanks.length) / Math.max(1, inputs.bankRssd.length);
  const mortgageStock = loanMeta.find((loan) => loan.id === 'mortgage')?.national.stock ?? 0;
  const loanToValue = mortgageStock / Math.max(1, sum(ownerHomeValue));
  const perCapitaMedian = median(tested.map((c) => perHead(allLoans, c)));
  const worst = tested.reduce((most, c) => Math.max(most, perHead(allLoans, c)), 0);
  const maxOverMedian = perCapitaMedian > 0 ? worst / perCapitaMedian : Number.POSITIVE_INFINITY;
  const craCounties = [...craLatest.smallBusiness.keys()].filter((fips) => indexOf.has(fips)).length;
  const band = config.gates.mortgageLoanToValue;
  const gates: Gate[] = [
    {
      label: 'Bank loans placed in a market or a national pool, against total loans in the call reports',
      value: `${(coverageGap * 100).toFixed(3)}% apart`,
      limit: `within ${pct(config.gates.callReportCoverage)}`,
      pass: Math.abs(coverageGap) <= config.gates.callReportCoverage,
    },
    {
      label: 'Banks of the game with a call report',
      value: `${inputs.bankRssd.length - unmatchedBanks.length} of ${inputs.bankRssd.length}`,
      limit: `at least ${pct(config.gates.minBanksWithCallReport)}`,
      pass: matchedShare >= config.gates.minBanksWithCallReport,
    },
    { label: `Counties in the HMDA file, ${latest.year}`, value: String(hmdaReported), limit: `at least ${config.gates.hmdaMinCounties}`, pass: hmdaReported >= config.gates.hmdaMinCounties },
    { label: `Counties in the CRA small business table, ${craLatest.year}`, value: String(craCounties), limit: `at least ${config.gates.craMinCounties}`, pass: craCounties >= config.gates.craMinCounties },
    {
      label: 'Mortgage debt as a share of the value of owner-occupied homes',
      value: pct(loanToValue),
      limit: `${pct(band.min)} to ${pct(band.max)}`,
      pass: loanToValue >= band.min && loanToValue <= band.max,
    },
    {
      label: 'Highest county loans per person, as a multiple of the median county',
      value: maxOverMedian.toFixed(1),
      limit: `at most ${config.gates.perCapitaMaxOverMedian}`,
      pass: maxOverMedian <= config.gates.perCapitaMaxOverMedian,
    },
  ];

  const assumptions: TamSummary['assumptions'] = [
    ...config.loans.map((loan) => ({ what: `${loan.label}: share owed to lenders other than banks and credit unions`, value: pct(loan.otherShare) })),
    ...config.loans.flatMap((loan) => ('turnover' in loan.flow ? [{ what: `${loan.label}: lent in a year as a share of what is owed`, value: pct(loan.flow.turnover) }] : [])),
    ...config.loans.flatMap((loan) =>
      loan.banks.filter((part) => part.share !== 1).map((part) => ({ what: `${loan.label}: share of call report item ${part.item}`, value: pct(part.share) })),
    ),
    ...config.loans.flatMap((loan) =>
      loan.creditUnions.filter((part) => part.share !== 1).map((part) => ({ what: `${loan.label}: share of credit union ${part.type} loans`, value: pct(part.share) })),
    ),
    ...config.fees.flatMap((fee) => [
      { what: `${fee.label}: share changing provider in a year`, value: pct(fee.switchRate) },
      ...(fee.pool.source === 'bankHoldings' ? [{ what: `${fee.label}: share held outside banks`, value: pct(fee.pool.otherShare) }] : []),
      ...(fee.pool.source === 'fixed' ? [{ what: `${fee.label}: national amount`, value: `$${(fee.pool.amount / 1e9).toFixed(0)} billion` }] : []),
      ...(fee.pool.source === 'retailSales' ? [{ what: `${fee.label}: share of retail and food-service sales paid by card`, value: pct(fee.pool.share) }] : []),
    ]),
    { what: 'HMDA loan purposes counted as home equity lending (no lien or open-end split in the supplied files)', value: config.hmda.purposes.homeEquity.join(', ') },
  ];
  const metaJson = JSON.stringify(meta);
  const fileInfo = (file: string, bytes: Uint8Array | string) => {
    const buffer = typeof bytes === 'string' ? Buffer.from(bytes) : bytes;
    return { file, bytes: buffer.length, gzipBytes: gzipSync(buffer).length };
  };
  return {
    meta,
    tam: tamBytes,
    summary: {
      counties: n,
      callReport: {
        filers: inputs.call.size,
        banks: inputs.bankRssd.length,
        banksMatched: inputs.bankRssd.length - unmatchedBanks.length,
        unmatchedBanks,
        filersOutsideGame: outside,
        totalLoans,
        assigned,
      },
      loans: loanSummary,
      nationalPools: pools,
      hmda: {
        years: inputs.hmda.map((year) => year.year),
        reportedCounties: hmdaReported,
        levels: levelCounts(hmdaFlags),
        groups: HMDA_GROUPS.map((group) => ({ group, byYear: hmdaByYear[group], national: hmdaNational[group] })),
        leftOut: [...hmdaLeftOut].map(([code, amount]) => ({ code, amount })).sort((a, b) => a.code - b.code),
        unmatched: { codes: hmdaUnmatched.codes.size, amount: hmdaUnmatched.amount },
        stateSplits,
        governmentShare: nationalGovernmentShare,
      },
      cra: {
        years: inputs.cra.years.map((year) => year.year),
        counties: craCounties,
        byYear: inputs.cra.years.map((year) => ({ year: year.year, smallBusiness: sum([...year.smallBusiness.values()]), smallFarm: sum([...year.smallFarm.values()]) })),
        reporterYear: inputs.cra.reporterYear,
        reporters: inputs.cra.reporters.size,
        reportersInGame: [...inputs.cra.reporters].filter((rssd) => gameRssd.has(rssd)).length,
        unmatched: { codes: craUnmatched.codes.size, amount: craUnmatched.amount },
      },
      smallLoans: config.smallLoans.map((entry) => ({
        id: entry.id,
        label: entry.label,
        bankStock: sum(small[entry.id].stock),
        reporterStock: small[entry.id].reporterStock,
        otherBanks: small[entry.id].otherBanks,
        turnover: small[entry.id].turnover,
        bankFlow: sum(small[entry.id].flow),
      })),
      farm: {
        source: inputs.farm ? 'BEA farm income and expenses (CAINC45)' : 'not supplied: farm output (GDP) used in its place',
        years: inputs.farm?.years ?? [],
        levels: levelCounts(farmFlags),
      },
      fees: feeSummary,
      perCapita: {
        median: perCapitaMedian,
        maxOverMedian,
        top: [...tested]
          .sort((a, b) => perHead(allLoans, b) - perHead(allLoans, a) || a - b)
          .slice(0, 25)
          .map((c) => ({ county: c, population: population[c] ?? 0, loans: perHead(allLoans, c) })),
      },
      mortgageLoanToValue: loanToValue,
      assumptions,
      gates,
      files: [fileInfo(`markets/${TAM_FILE}`, tamBytes), fileInfo('markets/loan-fee-tam.json', metaJson)],
    },
  };
}

/** Read the inputs, build, write the assets and the validation report, then apply the gates. */
export async function runLoanFeeTamStage(
  rawDir: string,
  processedDir: string,
  geo: GeoContext,
  institutions: InstitutionAssets,
  features: CountyFeatureAssets,
  deposits: DepositAssets,
  config: LoanFeeTamConfig,
): Promise<{ assets: TamAssets; files: string[] }> {
  const asOf = gameConfig.dataAsOf;
  const mapping = await loadCallReportMapping();
  const [call, hmda, cra, farm, retailSales, featuresConfig] = await Promise.all([
    readCallReport(rawDir, asOf, mapping, ['loans', 'smallLoans', 'fiduciary']),
    readHmda(rawDir),
    readCra(rawDir),
    readFarm(rawDir, config.farm.averageYears),
    readRetailSales(rawDir, asOf),
    loadCountyFeaturesConfig(),
  ]);
  const creditUnionLoans = { auto: 0, mortgage: 0, card: 0, otherConsumer: 0, memberBusiness: 0 };
  for (const cu of deposits.creditUnions.creditUnions) {
    for (const type of Object.keys(creditUnionLoans) as CreditUnionLoanType[]) creditUnionLoans[type] += cu.loans[type];
  }
  const assets = buildLoanFeeTam(
    {
      geo,
      asOf,
      feature: (name) => features.table.get(name),
      bankRssd: institutions.banks.banks.map((bank) => institutions.crosswalk.banks[bank.id]?.rssd ?? 0),
      branches: decodeColumns(deposits.branches),
      call,
      creditUnionLoans,
      hmda,
      cra,
      farm,
      combinedAreas: featuresConfig.beaCombinedAreas,
      retailSales,
    },
    config,
  );
  const marketsDir = path.join(processedDir, 'markets');
  const reportDir = path.join(processedDir, 'reports');
  await mkdir(marketsDir, { recursive: true });
  await mkdir(reportDir, { recursive: true });
  const outputs: [string, string | Uint8Array][] = [
    [path.join(marketsDir, 'loan-fee-tam.json'), JSON.stringify(assets.meta)],
    [path.join(marketsDir, TAM_FILE), assets.tam],
    [path.join(reportDir, 'loan-fee-tam.html'), renderTamReport(assets, geo)],
  ];
  for (const [file, content] of outputs) await writeFile(file, content);
  const failed = assets.summary.gates.filter((gate) => !gate.pass);
  if (failed.length > 0) {
    throw new Error(
      `Loan and fee market checks failed (see reports/loan-fee-tam.html):\n  ${failed.map((gate) => `${gate.label}: ${gate.value} (required: ${gate.limit})`).join('\n  ')}`,
    );
  }
  return { assets, files: outputs.map(([file]) => file) };
}
