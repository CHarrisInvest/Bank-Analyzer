/**
 * Deposit TAM and credit unions stage (02_data_pipeline.md §4): deposit potential per county, each
 * bank's deposits moved from where they are booked to where the customers are, credit union
 * shares by county, the unbanked pool, and the county deposit market by segment.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { gameConfig, nameBank, type NameBank } from '@denovo/config';
import {
  BRANCH_FILE_COLUMNS,
  DEPOSIT_CHANNELS,
  DEPOSIT_MODELS,
  DEPOSIT_SEGMENTS,
  creditUnionsFileSchema,
  decodeColumns,
  depositModelsFileSchema,
  depositTamMetaSchema,
  encodeColumns,
  type BanksFile,
  type ColumnTable,
  type CreditUnionsFile,
  type DepositChannel,
  type DepositModel,
  type DepositModelsFile,
  type DepositSegment,
  type DepositTamMeta,
} from '@denovo/data-schema';
import type { CountyFeatureAssets } from '../features/build';
import type { GeoContext } from '../geo/context';
import type { InstitutionAssets } from '../institutions/build';
import { findRealNames, normalizeName } from '../institutions/names';
import { parseCsv } from '../io/csv';
import { classifyBanks, reallocateDeposits, type BankFacts, type Classification } from './banks';
import type { DepositsConfig } from './config';
import { buildCreditUnions, type CreditUnionAssets, type CreditUnionSummary } from './credit-unions';
import { readNcua, readUnbanked, readZipCounties, type NcuaData, type ZipCounty } from './ncua';
import { fitHuber, logCorrelation, median } from './potential';
import { renderDepositsReport } from './report';
import { nationalSegmentShares, readRce, splitSegments, type RceTotals } from './segments';

export interface DepositInputs {
  geo: Pick<GeoContext, 'geoIndex' | 'states'>;
  /** Data date, YYYY-MM-DD. */
  asOf: string;
  banks: BanksFile;
  /** Real names by InstId, read at build time only. */
  bankNames: readonly { realName: string; hcRealName: string }[];
  /** The office table of the institutions stage. */
  branches: ColumnTable;
  /** County feature column by name. */
  feature(name: string): Float64Array;
  modelOverrides: ReadonlyMap<number, DepositModel>;
  ncua: NcuaData;
  zipCounties: ReadonlyMap<string, readonly ZipCounty[]>;
  unbanked: { year: number; rates: ReadonlyMap<string, number> };
  rce: RceTotals;
  /** Names of banks and holding companies already assigned. */
  shippedNames: readonly string[];
  realNames: ReadonlySet<string>;
  nameBank: NameBank;
}

export interface Gate {
  label: string;
  value: string;
  limit: string;
  pass: boolean;
}

export interface DepositsSummary {
  counties: number;
  totals: {
    sod: number;
    branch: number;
    channels: Record<DepositChannel, number>;
    creditUnions: number;
    unbanked: number;
    tam: number;
  };
  potential: {
    terms: { id: string; label: string; coefficient: number; nationalAmount: number }[];
    fitCounties: number;
    excludedCounties: number;
    downweighted: number;
    iterations: number;
    logCorrelationBefore: number;
    logCorrelationAfter: number;
  };
  models: Record<string, { banks: number; deposits: number; keptAtOffices: number; pooled: number }>;
  /** Every bank not classed as branch retail. */
  classified: { inst: number; model: DepositModel; rule: string; offices: number; deposits: number; pooled: number; states: number | null }[];
  tierCaps: { tier: string; cap: number }[];
  /** Branch banks whose head-office excess moved to their other offices. */
  branchBanksMoved: { banks: number; amount: number };
  largestMoves: { inst: number; model: DepositModel; deposits: number; moved: number }[];
  perCapita: {
    medianBefore: number;
    medianAfter: number;
    maxOverMedianAfter: number;
    top: { county: number; population: number; before: number; after: number; allowed: boolean }[];
  };
  countiesWithoutOffice: number;
  creditUnions: CreditUnionSummary;
  unbanked: { year: number; nationalRate: number; statesAtNationalRate: string[] };
  segments: { segment: DepositSegment; nationalShare: number; fittedShare: number; bankAmount: number; tamAmount: number }[];
  rce: { filers: number; consumerReporters: number; totalDeposits: number };
  assumptions: { what: string; value: string }[];
  gates: Gate[];
  files: { file: string; bytes: number; gzipBytes: number }[];
}

export interface DepositAssets {
  branches: Uint8Array;
  depositModels: DepositModelsFile;
  tamMeta: DepositTamMeta;
  tam: Uint8Array;
  creditUnions: CreditUnionsFile;
  /** Never shipped. */
  creditUnionCrosswalk: CreditUnionAssets['crosswalk'];
  /** Normalized real credit union names, for scanning shipped assets. Never shipped. */
  creditUnionRealNames: ReadonlySet<string>;
  summary: DepositsSummary;
}

const TAM_FILE = 'deposit-tam.bin';
const SIZE_CLASS_COLUMNS = [
  'establishments1to4', 'establishments5to9', 'establishments10to19', 'establishments20to49',
  'establishments50to99', 'establishments100to249', 'establishments250to499', 'establishments500Plus',
] as const;
const UNDER_55 = ['ageUnder18', 'age18to24', 'age25to34', 'age35to44', 'age45to54'] as const;
const SEGMENT_LABELS: Record<DepositSegment, string> = {
  consumerTransaction: 'Consumer checking',
  consumerSavings: 'Consumer savings and money market',
  consumerTime: 'Consumer time deposits',
  smallBusiness: 'Small business',
  commercial: 'Commercial',
  publicFunds: 'Public funds',
  highBalanceWealth: 'High-balance wealth',
};
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const sum = (values: ArrayLike<number>): number => {
  let total = 0;
  for (let i = 0; i < values.length; i += 1) total += values[i] ?? 0;
  return total;
};
const money = (value: number) => `$${(value / 1e9).toFixed(1)} billion`;

export function buildDeposits(inputs: DepositInputs, config: DepositsConfig): DepositAssets {
  const { geo, banks, branches } = inputs;
  const counties = geo.geoIndex.counties;
  const n = counties.length;
  const column = (name: string): ArrayLike<number> => {
    const values = branches.columns[name];
    if (!values) throw new Error(`Office table has no column ${name}`);
    return values;
  };
  const offices = { inst: column('inst'), county: column('county'), serviceType: column('serviceType'), main: column('main'), deposits: column('deposits') };
  const officeCount = branches.count;
  const f = inputs.feature;
  const population = f('population');
  const personalIncome = f('personalIncome');
  const countyState = counties.map((county) => county.state);

  // 1. Deposit models.
  const facts: BankFacts[] = banks.banks.map((bank) => ({
    id: bank.id,
    offices: bank.offices,
    deposits: bank.deposits,
    specGroup: bank.specGroup,
    industrial: bank.flags.industrial,
    realName: inputs.bankNames[bank.id]?.realName ?? '',
    hcRealName: inputs.bankNames[bank.id]?.hcRealName ?? '',
  }));
  const classes: Classification[] = classifyBanks(facts, offices, config.classification, inputs.modelOverrides);
  const models = classes.map((entry) => entry.model);

  // 2. Deposit potential.
  const sod = new Float64Array(n);
  const excluded = new Float64Array(n);
  for (let b = 0; b < officeCount; b += 1) {
    const county = offices.county[b] ?? -1;
    sod[county] = (sod[county] ?? 0) + (offices.deposits[b] ?? 0);
    if (config.potential.excludedModels.includes(models[offices.inst[b] ?? -1] ?? 'branch_retail')) {
      excluded[county] = (excluded[county] ?? 0) + (offices.deposits[b] ?? 0);
    }
  }
  const sizeClasses = SIZE_CLASS_COLUMNS.map((name) => f(name));
  const weightedEstablishments = Float64Array.from({ length: n }, (_, c) =>
    sizeClasses.reduce((total, values, k) => total + (values[c] ?? 0) * (config.potential.sizeClassWeights[k] ?? 0), 0),
  );
  const interest = f('taxableInterest');
  const dividends = f('ordinaryDividends');
  const payroll = f('businessPayroll');
  const termDefs = [
    { id: 'personalIncome', label: 'Personal income', values: personalIncome },
    { id: 'interestAndDividends', label: 'Taxable interest and dividends', values: Float64Array.from({ length: n }, (_, c) => (interest[c] ?? 0) + (dividends[c] ?? 0)) },
    { id: 'businessPayroll', label: 'Business payroll', values: payroll },
    { id: 'weightedEstablishments', label: 'Establishments weighted by size', values: weightedEstablishments },
  ];
  const fitRows: number[] = [];
  let excludedCounties = 0;
  for (let c = 0; c < n; c += 1) {
    if (!((sod[c] ?? 0) > 0) || !((personalIncome[c] ?? 0) > 0)) continue;
    if ((excluded[c] ?? 0) / (sod[c] ?? 1) > config.potential.maxExcludedShare) excludedCounties += 1;
    else fitRows.push(c);
  }
  if (fitRows.length < termDefs.length * 10) throw new Error(`Deposit potential: only ${fitRows.length} counties to fit on`);
  const fit = fitHuber(
    fitRows.map((c) => termDefs.map((term) => term.values[c] ?? 0)),
    fitRows.map((c) => sod[c] ?? 0),
    fitRows.map((c) => (personalIncome[c] ?? 0) ** config.potential.scaleExponent),
    config.potential,
  );
  const potential = Float64Array.from({ length: n }, (_, c) => termDefs.reduce((total, term, k) => total + (term.values[c] ?? 0) * (fit.coefficients[k] ?? 0), 0));
  if (!(sum(potential) > 0)) throw new Error('Deposit potential: the fit found no positive coefficient');

  // 3. Channel weights.
  const households = f('households');
  const medianIncome = f('medianHouseholdIncome');
  const nationalIncome = sum(Float64Array.from({ length: n }, (_, c) => (medianIncome[c] ?? 0) * (households[c] ?? 0))) / Math.max(1, sum(households));
  const broadband = f('broadbandShare');
  const under55 = UNDER_55.map((name) => f(name));
  const capitalGains = f('netCapitalGains');
  const excludedGdp = config.reallocation.corporateGdpExcluded.map((name) => f(name));
  const weights: Record<DepositChannel, Float64Array> = {
    corporate: Float64Array.from(f('gdp'), (value, c) => Math.max(0, value - excludedGdp.reduce((total, values) => total + (values[c] ?? 0), 0))),
    digital: Float64Array.from({ length: n }, (_, c) => {
      const young = under55.reduce((total, values) => total + (values[c] ?? 0), 0);
      const income = nationalIncome > 0 ? ((medianIncome[c] ?? 0) / nationalIncome) ** config.reallocation.digitalIncomeExponent : 1;
      return (potential[c] ?? 0) * (broadband[c] ?? 0) * young * income;
    }),
    custodial: Float64Array.from({ length: n }, (_, c) => Math.max(0, (dividends[c] ?? 0) + (capitalGains[c] ?? 0))),
  };

  // 4. Split and reallocate.
  const moved = reallocateDeposits({ models, offices, potential, population, countyState, weights }, config);
  const branchByCounty = new Float64Array(n);
  const officeTotal = new Float64Array(banks.banks.length);
  const adjustedTotal = new Float64Array(banks.banks.length);
  for (let b = 0; b < officeCount; b += 1) {
    const inst = offices.inst[b] ?? -1;
    branchByCounty[offices.county[b] ?? -1] = (branchByCounty[offices.county[b] ?? -1] ?? 0) + (moved.adjusted[b] ?? 0);
    officeTotal[inst] = (officeTotal[inst] ?? 0) + (offices.deposits[b] ?? 0);
    adjustedTotal[inst] = (adjustedTotal[inst] ?? 0) + (moved.adjusted[b] ?? 0);
  }
  // Conservation (§4.8): each bank's offices plus its pool equal its reported deposits.
  for (const bank of banks.banks) {
    const gap = (adjustedTotal[bank.id] ?? 0) + (moved.pooled[bank.id] ?? 0) - (officeTotal[bank.id] ?? 0);
    if (Math.abs(gap) > config.gates.conservationTolerance || Math.abs((officeTotal[bank.id] ?? 0) - bank.deposits) > config.gates.conservationTolerance) {
      throw new Error(`Deposit conservation failed for bank ${bank.id}: off by $${gap.toFixed(2)}`);
    }
  }
  const virtual = Float64Array.from({ length: n }, (_, c) => DEPOSIT_CHANNELS.reduce((total, channel) => total + (moved.countyVirtual[channel][c] ?? 0), 0));
  const bankDeposits = Float64Array.from({ length: n }, (_, c) => (branchByCounty[c] ?? 0) + (virtual[c] ?? 0));
  const sodTotal = sum(sod);
  if (Math.abs(sum(bankDeposits) - sodTotal) > Math.max(config.gates.conservationTolerance, sodTotal * 1e-12)) {
    throw new Error(`Deposit conservation failed nationally: adjusted ${sum(bankDeposits)} against reported ${sodTotal}`);
  }

  // 5. Credit unions.
  const cu = buildCreditUnions(
    {
      ncua: inputs.ncua,
      zipCounties: inputs.zipCounties,
      geo,
      potential,
      takenNames: new Set(inputs.shippedNames.map(normalizeName)),
      realNames: inputs.realNames,
      nameBank: inputs.nameBank,
    },
    config.creditUnions,
  );
  const creditUnions = creditUnionsFileSchema.parse({ schemaVersion: 1, creditUnions: cu.creditUnions });
  const leaked = findRealNames(creditUnions, new Set([...inputs.realNames, ...cu.realNames]), new Set(['charter', 'membershipCode']));
  if (leaked.length > 0) throw new Error(`Real institution names would be shipped: ${[...new Set(leaked)].slice(0, 20).join('; ')}`);

  // 6. Unbanked pool.
  const nationalRate = inputs.unbanked.rates.get('All') ?? 0;
  const atNational: string[] = [];
  const stateRate = geo.states.states.map((state) => {
    const rate = inputs.unbanked.rates.get(state.abbr);
    if (rate === undefined) atNational.push(state.abbr);
    return rate ?? nationalRate;
  });
  const unbanked = Float64Array.from({ length: n }, (_, c) => (households[c] ?? 0) * (stateRate[countyState[c] ?? -1] ?? nationalRate) * config.unbanked.potentialBalance);

  // 7. Segments.
  const shares = nationalSegmentShares(inputs.rce, config.segments);
  const small = config.segments.smallBusinessMaxSizeClass;
  const employment = (c: number, from: number, to: number) =>
    sizeClasses.slice(from, to).reduce((total, values, k) => total + (values[c] ?? 0) * (config.potential.sizeClassWeights[from + k] ?? 0), 0);
  const earnings = f('netEarnings');
  const transfers = f('transferReceipts');
  const seniors = [f('age65to74'), f('age75Plus')];
  const drivers: Record<DepositSegment, Float64Array> = {
    consumerTransaction: Float64Array.from({ length: n }, (_, c) => Math.max(0, (earnings[c] ?? 0) + (transfers[c] ?? 0))),
    consumerSavings: Float64Array.from(personalIncome),
    consumerTime: Float64Array.from({ length: n }, (_, c) => (personalIncome[c] ?? 0) * ((seniors[0]?.[c] ?? 0) + (seniors[1]?.[c] ?? 0))),
    smallBusiness: Float64Array.from({ length: n }, (_, c) => employment(c, 0, small + 1)),
    commercial: Float64Array.from({ length: n }, (_, c) => {
      const all = employment(c, 0, sizeClasses.length);
      return all > 0 ? ((payroll[c] ?? 0) * employment(c, small + 1, sizeClasses.length)) / all : 0;
    }),
    publicFunds: Float64Array.from(population),
    highBalanceWealth: Float64Array.from({ length: n }, (_, c) => Math.max(0, (interest[c] ?? 0) + (dividends[c] ?? 0) + (capitalGains[c] ?? 0))),
  };
  const bankSegments = splitSegments(bankDeposits, shares, drivers, config.segments.iterations);
  const cuSegment: Partial<Record<DepositSegment, Float64Array>> = {
    consumerTransaction: cu.countyByType.drafts,
    consumerSavings: cu.countyByType.savings,
    consumerTime: cu.countyByType.certificates,
  };
  const tamSegments = Object.fromEntries(
    DEPOSIT_SEGMENTS.map((segment) => [segment, Float64Array.from({ length: n }, (_, c) => (bankSegments[segment][c] ?? 0) + (cuSegment[segment]?.[c] ?? 0))]),
  ) as Record<DepositSegment, Float64Array>;
  const tam = Float64Array.from({ length: n }, (_, c) => (bankDeposits[c] ?? 0) + (cu.countyShares[c] ?? 0) + (unbanked[c] ?? 0));

  // 8. Files.
  const channelWeights = Object.fromEntries(DEPOSIT_CHANNELS.map((channel) => [channel, `weight${cap(channel)}`])) as Record<DepositChannel, string>;
  const tamColumns: { name: string; unit: 'dollars' | 'weight'; label: string; values: Float64Array }[] = [
    { name: 'depositPotential', unit: 'dollars', label: 'Deposit potential: deposits a county of this size and wealth would be expected to hold', values: potential },
    { name: 'reportedBankDeposits', unit: 'dollars', label: 'Bank deposits as reported by office', values: sod },
    { name: 'bankBranchDeposits', unit: 'dollars', label: 'Bank deposits held through branches, adjusted', values: branchByCounty },
    ...DEPOSIT_CHANNELS.map((channel) => ({
      name: `bank${cap(channel)}Deposits`,
      unit: 'dollars' as const,
      label: `Bank deposits held through the ${channel} channel`,
      values: moved.countyVirtual[channel],
    })),
    { name: 'bankDeposits', unit: 'dollars', label: 'Bank deposits, adjusted', values: bankDeposits },
    { name: 'creditUnionDeposits', unit: 'dollars', label: 'Credit union shares and deposits', values: cu.countyShares },
    { name: 'unbankedPotential', unit: 'dollars', label: 'Balances households without a bank account could bring', values: unbanked },
    { name: 'tamDeposits', unit: 'dollars', label: 'Deposit market: banks, credit unions and unbanked potential', values: tam },
    ...DEPOSIT_SEGMENTS.map((segment) => ({
      name: `tam${cap(segment)}`,
      unit: 'dollars' as const,
      label: `${SEGMENT_LABELS[segment]}: banks and credit unions`,
      values: tamSegments[segment],
    })),
    ...DEPOSIT_CHANNELS.map((channel) => ({
      name: channelWeights[channel] ?? '',
      unit: 'weight' as const,
      label: `County weight for spreading ${channel} deposit pools`,
      values: weights[channel],
    })),
  ];
  for (const entry of tamColumns) {
    for (let c = 0; c < n; c += 1) {
      if (!Number.isFinite(entry.values[c] ?? Number.NaN) || (entry.values[c] ?? 0) < 0) throw new Error(`Deposit market: ${entry.name} is invalid for county index ${c}`);
    }
  }
  const tamBytes = encodeColumns(n, tamColumns.map((entry) => ({ name: entry.name, type: 'f64', values: entry.values })));
  const tamMeta = depositTamMetaSchema.parse({
    schemaVersion: 1,
    count: n,
    asOf: inputs.asOf,
    file: TAM_FILE,
    columns: tamColumns.map((entry) => ({ name: entry.name, type: 'f64', unit: entry.unit, label: entry.label })),
    segments: [...DEPOSIT_SEGMENTS],
    channelWeights,
    potential: { terms: termDefs.map((term, k) => ({ id: term.id, label: term.label, coefficient: fit.coefficients[k] ?? 0 })), fitCounties: fitRows.length },
    nationalSegmentShares: shares,
    unbanked: { potentialBalance: config.unbanked.potentialBalance, nationalRate },
  });
  const depositModels = depositModelsFileSchema.parse({
    schemaVersion: 1,
    models: [...DEPOSIT_MODELS],
    bankModel: models.map((model) => DEPOSIT_MODELS.indexOf(model)),
    pools: moved.pools,
  });
  const branchBytes = encodeColumns(
    officeCount,
    BRANCH_FILE_COLUMNS.map((spec) => ({ name: spec.name, type: spec.type, values: spec.name === 'adjustedDeposits' ? moved.adjusted : column(spec.name) })),
  );

  // 9. Validation (§4.8).
  const perHead = (values: ArrayLike<number>, c: number) => (values[c] ?? 0) / (population[c] ?? 1);
  const tested = Array.from({ length: n }, (_, c) => c).filter((c) => (population[c] ?? 0) > 0 && (population[c] ?? 0) >= config.gates.perCapitaMinPopulation);
  const medianBefore = median(tested.map((c) => perHead(sod, c)));
  const medianAfter = median(tested.map((c) => perHead(bankDeposits, c)));
  const allowed = new Set(config.gates.perCapitaAllow.map((entry) => entry.fips));
  const isAllowed = (c: number) => allowed.has(counties[c]?.fips ?? '');
  const worst = tested.filter((c) => !isAllowed(c)).reduce((most, c) => Math.max(most, perHead(bankDeposits, c)), 0);
  const maxOverMedian = medianAfter > 0 ? worst / medianAfter : Number.POSITIVE_INFINITY;
  const correlationAfter = logCorrelation(bankDeposits, potential);
  const domesticOffices = cu.summary.offices.rows - cu.summary.offices.abroad;
  const unresolvedShare = domesticOffices > 0 ? cu.summary.offices.unresolved.length / domesticOffices : 0;
  const target = config.gates.creditUnionShares;
  const gates: Gate[] = [
    {
      label: 'Highest county deposits per person, as a multiple of the median county',
      value: maxOverMedian.toFixed(1),
      limit: `at most ${config.gates.perCapitaMaxOverMedian}`,
      pass: maxOverMedian <= config.gates.perCapitaMaxOverMedian,
    },
    {
      label: 'Correlation of adjusted county deposits with deposit potential (logs)',
      value: correlationAfter.toFixed(3),
      limit: `at least ${config.gates.minLogCorrelation}`,
      pass: correlationAfter >= config.gates.minLogCorrelation,
    },
    {
      label: 'Credit union shares and deposits',
      value: money(cu.summary.shares),
      limit: `${money(target.target)} within ${(target.tolerance * 100).toFixed(0)}%`,
      pass: Math.abs(cu.summary.shares / target.target - 1) <= target.tolerance,
    },
    {
      label: 'Credit union offices with no county',
      value: `${cu.summary.offices.unresolved.length} of ${domesticOffices}`,
      limit: `at most ${(config.gates.maxUnresolvedOfficeShare * 100).toFixed(2)}%`,
      pass: unresolvedShare <= config.gates.maxUnresolvedOfficeShare,
    },
  ];

  const modelSummary: DepositsSummary['models'] = {};
  for (const bank of banks.banks) {
    const entry = (modelSummary[models[bank.id] ?? ''] ??= { banks: 0, deposits: 0, keptAtOffices: 0, pooled: 0 });
    entry.banks += 1;
    entry.deposits += bank.deposits;
    entry.keptAtOffices += adjustedTotal[bank.id] ?? 0;
    entry.pooled += moved.pooled[bank.id] ?? 0;
  }
  const poolOf = new Map(moved.pools.map((pool) => [pool.inst, pool]));
  const movedOf = (inst: number) => (moved.pooled[inst] ?? 0) + (moved.movedWithinBank[inst] ?? 0);
  const tierLabels = [...config.split.populationTiers.map((limit) => `under ${limit.toLocaleString('en-US')} people`), 'larger'];
  const fileInfo = (file: string, bytes: Uint8Array | string) => {
    const buffer = typeof bytes === 'string' ? Buffer.from(bytes) : bytes;
    return { file, bytes: buffer.length, gzipBytes: gzipSync(buffer).length };
  };
  const fitted = sum(bankDeposits);
  return {
    branches: branchBytes,
    depositModels,
    tamMeta,
    tam: tamBytes,
    creditUnions,
    creditUnionCrosswalk: cu.crosswalk,
    creditUnionRealNames: cu.realNames,
    summary: {
      counties: n,
      totals: {
        sod: sodTotal,
        branch: sum(branchByCounty),
        channels: Object.fromEntries(DEPOSIT_CHANNELS.map((channel) => [channel, sum(moved.countyVirtual[channel])])) as Record<DepositChannel, number>,
        creditUnions: sum(cu.countyShares),
        unbanked: sum(unbanked),
        tam: sum(tam),
      },
      potential: {
        terms: termDefs.map((term, k) => ({ id: term.id, label: term.label, coefficient: fit.coefficients[k] ?? 0, nationalAmount: (fit.coefficients[k] ?? 0) * sum(term.values) })),
        fitCounties: fitRows.length,
        excludedCounties,
        downweighted: fit.downweighted,
        iterations: fit.iterations,
        logCorrelationBefore: logCorrelation(sod, potential),
        logCorrelationAfter: correlationAfter,
      },
      models: Object.fromEntries(DEPOSIT_MODELS.flatMap((model) => (modelSummary[model] ? [[model, modelSummary[model]]] : []))),
      classified: banks.banks
        .filter((bank) => models[bank.id] !== 'branch_retail')
        .map((bank) => ({
          inst: bank.id,
          model: models[bank.id] ?? 'branch_retail',
          rule: classes[bank.id]?.rule ?? '',
          offices: bank.offices,
          deposits: bank.deposits,
          pooled: moved.pooled[bank.id] ?? 0,
          states: poolOf.get(bank.id)?.states?.length ?? null,
        }))
        .sort((a, b) => b.deposits - a.deposits),
      tierCaps: moved.tierCaps.map((value, k) => ({ tier: tierLabels[k] ?? '', cap: value })),
      branchBanksMoved: {
        banks: banks.banks.filter((bank) => models[bank.id] === 'branch_retail' && (moved.movedWithinBank[bank.id] ?? 0) > 0).length,
        amount: sum(moved.movedWithinBank),
      },
      largestMoves: banks.banks
        .map((bank) => ({ inst: bank.id, model: models[bank.id] ?? 'branch_retail', deposits: bank.deposits, moved: movedOf(bank.id) }))
        .sort((a, b) => b.moved - a.moved || a.inst - b.inst)
        .slice(0, 25),
      perCapita: {
        medianBefore,
        medianAfter,
        maxOverMedianAfter: maxOverMedian,
        top: [...tested]
          .sort((a, b) => Math.max(perHead(sod, b), perHead(bankDeposits, b)) - Math.max(perHead(sod, a), perHead(bankDeposits, a)) || a - b)
          .slice(0, 50)
          .map((c) => ({ county: c, population: population[c] ?? 0, before: perHead(sod, c), after: perHead(bankDeposits, c), allowed: isAllowed(c) })),
      },
      countiesWithoutOffice: Array.from({ length: n }, (_, c) => c).filter((c) => !((sod[c] ?? 0) > 0)).length,
      creditUnions: cu.summary,
      unbanked: { year: inputs.unbanked.year, nationalRate, statesAtNationalRate: atNational },
      segments: DEPOSIT_SEGMENTS.map((segment) => ({
        segment,
        nationalShare: shares[segment],
        fittedShare: fitted > 0 ? sum(bankSegments[segment]) / fitted : 0,
        bankAmount: sum(bankSegments[segment]),
        tamAmount: sum(tamSegments[segment]),
      })),
      rce: {
        filers: inputs.rce.filers,
        consumerReporters: inputs.rce.consumerReporters,
        totalDeposits: (inputs.rce.all.transaction + inputs.rce.all.nontransaction) * 1000,
      },
      assumptions: [
        { what: 'Balance an unbanked household could bring', value: `$${config.unbanked.potentialBalance.toLocaleString('en-US')}` },
        { what: 'Share of consumer savings and money market balances counted as high-balance wealth', value: `${config.segments.wealthShareOfConsumerSavings * 100}%` },
        { what: 'Share of time deposits over $250,000 counted as high-balance wealth (rest commercial)', value: `${config.segments.wealthShareOfLargeTime * 100}%` },
        { what: 'Share of business balances held by small businesses', value: `${config.segments.smallBusinessShareOfBusiness * 100}%` },
        { what: 'Employees per establishment by size class, for weighting', value: config.potential.sizeClassWeights.join(', ') },
      ],
      gates,
      files: [
        fileInfo(`markets/${TAM_FILE}`, tamBytes),
        fileInfo('institutions/branches.bin', branchBytes),
        fileInfo('institutions/deposit-models.json', JSON.stringify(depositModels)),
        fileInfo('institutions/credit-unions.json', JSON.stringify(creditUnions)),
      ],
    },
  };
}

/** Optional `data/raw/overrides/deposit_models.csv`: columns CERT, deposit_model. */
async function readModelOverrides(rawDir: string, instOfCert: ReadonlyMap<number, number>): Promise<Map<number, DepositModel>> {
  let content: Buffer;
  try {
    content = await readFile(path.join(rawDir, 'overrides', 'deposit_models.csv'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return new Map();
    throw error;
  }
  return new Map(
    parseCsv(content, 'overrides/deposit_models.csv', ['CERT', 'deposit_model']).map((row) => {
      const inst = instOfCert.get(Number(row['CERT']));
      const model = row['deposit_model'] as DepositModel;
      if (inst === undefined || !DEPOSIT_MODELS.includes(model)) throw new Error(`overrides/deposit_models.csv: bad row ${JSON.stringify(row)}`);
      return [inst, model];
    }),
  );
}

/** Read the inputs, build, write the assets and the validation report, then apply the gates. */
export async function runDepositsStage(
  rawDir: string,
  processedDir: string,
  geo: GeoContext,
  institutions: InstitutionAssets,
  features: CountyFeatureAssets,
  config: DepositsConfig,
): Promise<{ assets: DepositAssets; files: string[] }> {
  const asOf = gameConfig.dataAsOf;
  const { crosswalk } = institutions;
  const [ncua, zipCounties, unbanked, rce, modelOverrides] = await Promise.all([
    readNcua(rawDir, asOf.slice(0, 7)),
    readZipCounties(rawDir),
    readUnbanked(rawDir),
    readRce(rawDir, asOf),
    readModelOverrides(rawDir, new Map(crosswalk.banks.map((bank) => [bank.cert, bank.instId]))),
  ]);
  const hcName = new Map(crosswalk.holdingCompanies.map((hc) => [hc.hcId, hc.realName]));
  const assets = buildDeposits(
    {
      geo,
      asOf,
      banks: institutions.banks,
      bankNames: institutions.banks.banks.map((bank) => ({
        realName: crosswalk.banks[bank.id]?.realName ?? '',
        hcRealName: bank.hc === null ? '' : (hcName.get(bank.hc) ?? ''),
      })),
      branches: decodeColumns(institutions.branches),
      feature: (name) => features.table.get(name),
      modelOverrides,
      ncua,
      zipCounties,
      unbanked,
      rce,
      shippedNames: [...institutions.banks.banks.map((bank) => bank.name), ...institutions.holdingCompanies.holdingCompanies.map((hc) => hc.name)],
      realNames: institutions.realNames,
      nameBank,
    },
    config,
  );

  const dirs = ['institutions', 'markets', 'private', 'reports'].map((name) => path.join(processedDir, name));
  for (const dir of dirs) await mkdir(dir, { recursive: true });
  const [institutionsDir, marketsDir, privateDir, reportDir] = dirs as [string, string, string, string];
  const outputs: [string, string | Uint8Array][] = [
    [path.join(institutionsDir, 'branches.bin'), assets.branches],
    [path.join(institutionsDir, 'deposit-models.json'), JSON.stringify(assets.depositModels)],
    [path.join(institutionsDir, 'credit-unions.json'), JSON.stringify(assets.creditUnions)],
    [path.join(marketsDir, 'deposit-tam.json'), JSON.stringify(assets.tamMeta)],
    [path.join(marketsDir, TAM_FILE), assets.tam],
    [path.join(privateDir, 'credit-union-crosswalk.json'), JSON.stringify(assets.creditUnionCrosswalk)],
    [path.join(reportDir, 'deposits.html'), renderDepositsReport(assets, geo, crosswalk)],
  ];
  for (const [file, content] of outputs) await writeFile(file, content);
  const failed = assets.summary.gates.filter((gate) => !gate.pass);
  if (failed.length > 0) {
    throw new Error(
      `Deposit stage checks failed (see reports/deposits.html):\n  ${failed.map((gate) => `${gate.label}: ${gate.value} (required: ${gate.limit})`).join('\n  ')}`,
    );
  }
  return { assets, files: outputs.map(([file]) => file) };
}
