/**
 * Macro history and initial state (02_data_pipeline.md §1, 04_macro_economy.md §7): the national
 * series from 1985 to the data date as one monthly table, where each stands when play begins
 * with the months behind it, the business-cycle regime read from the recession dates, and the
 * Federal Reserve's 2026 scenarios for calibrating recession severity.
 *
 * Series come from the FRED files. Three the FRED files do not carry far enough back (equity
 * prices, commercial real estate prices, the BBB yield) come from the stress test history file,
 * which stops at 2025Q4, and are carried on to the data date as config/macro.json says.
 */
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { gameConfig } from '@denovo/config';
import {
  encodeColumns,
  macroHistoryMetaSchema,
  macroInitialStateSchema,
  macroScenariosSchema,
  type MacroHistoryMeta,
  type MacroInitialState,
  type MacroScenarios,
  type MacroUnit,
  type RegimeState,
} from '@denovo/data-schema';
import type { Gate } from '../deposits/build';
import { findRawFiles } from '../io/lines';
import type { MacroConfig } from './config';
import { renderMacroReport } from './report';
import {
  byMonth,
  columnQuarters,
  differenceColumn,
  growthColumn,
  median,
  monthLabel,
  monthNumber,
  monthlyColumn,
  parseFredCsv,
  parseStressCsv,
  quarterLabel,
  quarterOfMonth,
  quarterlyColumn,
  stressColumn,
  type Column,
  type Observation,
  type StressRow,
} from './series';

/** Where the table is written, and its name beside its description: every description names its table relative to its own folder. */
const HISTORY_FILE = 'macro/history.bin';
const HISTORY_NAME = 'history.bin';
const STRESS_DIR = 'macro/fed_stress_2026';
const STRESS_FILES = {
  history: /^2026_Final_Historic_Domestic\.csv$/i,
  baseline: /^2026_Final_Supervisory_Baseline_Domestic\.csv$/i,
  severelyAdverse: /^2026_Final_Supervisory_Severely_Adverse_Domestic\.csv$/i,
} as const;
const STRESS_SOURCE = 'Federal Reserve 2026 stress test history';

/**
 * Series ids the code itself reads, for the regime and the scenario summary. config/macro.json
 * must define them; everything else in the config is carried through by name.
 */
const NEEDS = {
  recession: 'recession',
  unemployment: 'unemploymentRate',
  bill: 'treasury3mBill',
  tenYear: 'treasury10y',
  policy: 'fedFundsEffective',
  prices: 'consumerPriceIndex',
  oil: 'oilPrice',
  credit: 'bankCredit',
  gdp: 'nominalGdp',
  equity: 'equityIndex',
} as const;
const SCENARIO_NEEDS = { unemployment: 'unemploymentRate', realGdpGrowth: 'realGdpGrowth', housePrices: 'stressHousePriceIndex' } as const;

export interface MacroInputs {
  /** Data date, YYYY-MM-DD. The history ends with its month. */
  asOf: string;
  /** First day of MonthIndex 0, YYYY-MM-DD. */
  startDate: string;
  /** Observations by FRED series id. A series whose file was not supplied is absent. */
  fred: ReadonlyMap<string, readonly Observation[]>;
  stress: { history: readonly StressRow[]; baseline: readonly StressRow[]; severelyAdverse: readonly StressRow[] };
  /**
   * Set for a data date earlier than the files were gathered for (the backtest): a series whose
   * supplied file only starts after that date is left out, where it is otherwise an error.
   */
  leaveOutLateSeries?: boolean;
}

interface Built {
  name: string;
  label: string;
  unit: MacroUnit;
  frequency: 'monthly' | 'quarterly';
  source: string;
  column: Column;
}

interface Extension {
  /** Last quarter the stress test file reports. */
  lastReported: string;
  quarters: { quarter: string; value: number }[];
}

export interface MacroSummary {
  rows: number;
  start: string;
  end: string;
  files: { file: string; bytes: number; gzipBytes: number }[];
  series: {
    name: string;
    label: string;
    unit: MacroUnit;
    frequency: 'monthly' | 'quarterly';
    first: string;
    last: string;
    /** At the data date; null for a series that stops earlier. */
    value: number | null;
    yearEarlier: number | null;
    estimated: boolean;
    filled: string[];
    source: string;
  }[];
  /** Optional FRED files that were not supplied. */
  skipped: { id: string; file: string }[];
  splices: {
    equity: Extension & { method: 'chained' | 'baseline'; chainFile: string };
    cre: Extension;
    bbb: Extension & { gap: number; overlapQuarters: number };
  };
  crossChecks: { label: string; kind: 'average' | 'growth'; quarters: number; medianGap: number; maxGap: number; tolerance: number }[];
  crossCheckSinceYear: number;
  regime: MacroInitialState['regime'];
  /** The severely adverse scenario against the last quarter of history. */
  severelyAdverse: {
    jumpOff: string;
    quarters: number;
    peakUnemployment: number;
    unemploymentRise: number;
    realGdpPeakToTrough: number;
    housePrices: number;
    crePrices: number;
    equityPrices: number;
  };
  notSupplied: string[];
  assumptions: { what: string; value: string }[];
  gates: Gate[];
}

export interface MacroAssets {
  history: Uint8Array;
  historyMeta: MacroHistoryMeta;
  initialState: MacroInitialState;
  scenarios: MacroScenarios;
  summary: MacroSummary;
}

const fredFile = (id: string): string => `data/raw/macro/fred/${id}.csv`;
const pct = (value: number, digits = 2): string => `${(value * 100).toFixed(digits)}%`;

function checkRange(built: Built): void {
  const { column, unit, name } = built;
  for (let i = column.firstRow; i <= column.lastRow; i += 1) {
    const value = column.values[i] ?? Number.NaN;
    const ok =
      unit === 'rate' ? value > -1 && value < 1 : unit === 'share' ? value >= -1 && value <= 1 : unit === 'flag' ? value === 0 || value === 1 : value > 0;
    if (!ok) throw new Error(`Macro series ${name}: ${value} is not a valid ${unit} (check the scale in config/macro.json)`);
  }
}

/** The regime at row `end`, from the recession flags and the readings the hazard draws on. */
export function inferRegime(get: (name: string) => Column, end: number, start: number, config: MacroConfig['regime']): MacroInitialState['regime'] {
  const at = (name: string, row: number): number => {
    const column = get(name);
    if (row < column.firstRow || row > column.lastRow) throw new Error(`Macro regime: ${name} has no value for ${monthLabel(start + row)}`);
    return column.values[row] ?? 0;
  };
  const recession = get(NEEDS.recession);
  const inRecession = at(NEEDS.recession, end) === 1;
  let last = end;
  while (last >= recession.firstRow && recession.values[last] !== 1) last -= 1;
  if (last < recession.firstRow) throw new Error('Macro regime: the history holds no recession to date the expansion from');
  let first = last;
  while (first - 1 >= recession.firstRow && recession.values[first - 1] === 1) first -= 1;
  if (first === recession.firstRow) throw new Error('Macro regime: the latest recession began before the history does');
  const peak = first - 1;
  const ageMonths = inRecession ? end - peak : end - last;
  const state: RegimeState = inRecession
    ? 'recession'
    : ageMonths <= config.recoveryMonths
      ? 'recovery'
      : ageMonths <= config.earlyMonths
        ? 'expansion_early'
        : ageMonths <= config.midMonths
          ? 'expansion_mid'
          : 'expansion_late';

  const average3 = (row: number) => (at(NEEDS.unemployment, row) + at(NEEDS.unemployment, row - 1) + at(NEEDS.unemployment, row - 2)) / 3;
  let low = Number.POSITIVE_INFINITY;
  for (let row = end - 12; row < end; row += 1) low = Math.min(low, average3(row));
  let inverted = 0;
  for (let row = end - config.curveInversionWindowMonths + 1; row <= end; row += 1) {
    if (at(NEEDS.tenYear, row) < at(NEEDS.bill, row)) inverted += 1;
  }
  const equity = get(NEEDS.equity);
  let high = 0;
  for (let row = equity.firstRow; row <= end; row += 1) high = Math.max(high, at(NEEDS.equity, row));
  const ratio = (row: number) => at(NEEDS.credit, row) / at(NEEDS.gdp, row);
  const gapMonths = config.creditToGdpGapYears * 12;
  let ratios = 0;
  for (let row = end - gapMonths; row < end; row += 1) ratios += ratio(row);

  return {
    state,
    inRecession,
    lastPeak: monthLabel(start + peak),
    lastTrough: inRecession ? null : monthLabel(start + last),
    ageMonths,
    indicators: {
      unemploymentRise: average3(end) - low,
      termSpread: at(NEEDS.tenYear, end) - at(NEEDS.bill, end),
      curveInversionMonths: inverted,
      curveInversionWindowMonths: config.curveInversionWindowMonths,
      realPolicyRate: at(NEEDS.policy, end) - (at(NEEDS.prices, end) / at(NEEDS.prices, end - 12) - 1),
      oilPriceChange12m: at(NEEDS.oil, end) / at(NEEDS.oil, end - 12) - 1,
      equityDrawdown: at(NEEDS.equity, end) / high - 1,
      creditToGdpGap: ratio(end) - ratios / gapMonths,
      creditToGdpGapYears: config.creditToGdpGapYears,
    },
  };
}

export function buildMacro(inputs: MacroInputs, config: MacroConfig): MacroAssets {
  const start = monthNumber(config.historyStart);
  const endMonth = monthNumber(inputs.asOf);
  const count = endMonth - start + 1;
  if (count < config.recentMonths) throw new Error(`config/macro.json: historyStart leaves ${count} months of history, fewer than recentMonths`);
  const end = count - 1;
  const endQuarter = quarterOfMonth(endMonth);
  const rowOfQuarter = (quarter: number) => quarter * 3 - start;

  const built = new Map<string, Built>();
  const add = (entry: Built): void => {
    if (built.has(entry.name)) throw new Error(`config/macro.json: two series are named ${entry.name}`);
    built.set(entry.name, entry);
  };
  const need = (name: string): Built => {
    const entry = built.get(name);
    if (!entry) throw new Error(`config/macro.json: the build needs a series with id ${name}`);
    return entry;
  };

  // 1. FRED series.
  const skipped: MacroSummary['skipped'] = [];
  const missing: string[] = [];
  let shortest: { name: string; months: number } | null = null;
  for (const series of config.series) {
    const observations = inputs.fred.get(series.fred);
    if (!observations) {
      if (series.optional) skipped.push({ id: series.id, file: fredFile(series.fred) });
      else missing.push(fredFile(series.fred));
      continue;
    }
    const monthly = byMonth(observations, series.aggregate);
    let column: Column | null;
    if (series.frequency === 'quarterly') {
      const quarterly = new Map<number, number>();
      for (const [month, value] of monthly) if (quarterOfMonth(month) * 3 <= endMonth) quarterly.set(quarterOfMonth(month), value);
      column = quarterlyColumn(quarterly, start, count, series.scale);
    } else column = monthlyColumn(monthly, start, count, series.scale);
    if (!column) {
      if (series.optional || inputs.leaveOutLateSeries) {
        skipped.push({ id: series.id, file: fredFile(series.fred) });
        continue;
      }
      throw new Error(`${fredFile(series.fred)} has no observation between ${config.historyStart} and ${monthLabel(endMonth)}`);
    }
    if (!series.optional) {
      if (column.lastRow < end) {
        throw new Error(`${fredFile(series.fred)} ends at ${monthLabel(start + column.lastRow)}; the data date is ${inputs.asOf}`);
      }
      const months = column.lastRow - column.firstRow + 1;
      if (!series.shortHistory && (!shortest || months < shortest.months)) shortest = { name: series.id, months };
    }
    const entry: Built = {
      name: series.id,
      label: series.label,
      unit: series.unit,
      frequency: series.frequency,
      source: `FRED ${series.fred}${series.aggregate === 'last' ? ', last value of the month' : ''}`,
      column,
    };
    checkRange(entry);
    add(entry);
  }
  if (missing.length > 0) throw new Error(`Missing raw files:\n  ${missing.join('\n  ')}`);

  // 2. Series from the stress test history, carried on to the data date.
  const historySource = `data/raw/${STRESS_DIR} history file`;
  const lastOf = (quarterly: ReadonlyMap<number, number>, what: string): number => {
    if (quarterly.size === 0) throw new Error(`${historySource}: no values for ${what}`);
    return Math.max(...quarterly.keys());
  };
  const extended = (quarterly: ReadonlyMap<number, number>, from: number): Extension => ({
    lastReported: quarterLabel(from),
    quarters: [...quarterly].filter(([quarter]) => quarter > from).map(([quarter, value]) => ({ quarter: quarterLabel(quarter), value })),
  });
  const addSpliced = (name: string, label: string, unit: MacroUnit, quarterly: ReadonlyMap<number, number>, lastReported: number, source: string): void => {
    const column = quarterlyColumn(quarterly, start, count, 1);
    if (!column || column.lastRow < end) throw new Error(`Macro series ${name} does not reach ${monthLabel(endMonth)}`);
    const firstEstimate = rowOfQuarter(lastReported + 1);
    column.estimatedFromRow = firstEstimate <= end ? Math.max(firstEstimate, column.firstRow) : null;
    const entry: Built = { name, label, unit, frequency: 'quarterly', source, column };
    checkRange(entry);
    add(entry);
  };

  const equityConfig = config.stress.equity;
  const equity = stressColumn(inputs.stress.history, equityConfig.column, historySource);
  const equityLast = lastOf(equity, equityConfig.column);
  const chain = inputs.fred.get(equityConfig.chainWithFred);
  const equityBase = equity.get(equityLast) ?? 0;
  if (chain) {
    const monthEnds = byMonth(chain, 'last');
    const base = monthEnds.get(equityLast * 3 + 2);
    if (base === undefined) throw new Error(`${fredFile(equityConfig.chainWithFred)} has no value for the end of ${quarterLabel(equityLast)}`);
    for (let quarter = equityLast + 1; quarter <= endQuarter; quarter += 1) {
      const value = monthEnds.get(quarter * 3 + 2);
      if (value === undefined) throw new Error(`${fredFile(equityConfig.chainWithFred)} has no value for the end of ${quarterLabel(quarter)}`);
      equity.set(quarter, (equityBase * value) / base);
    }
  } else {
    const baseline = stressColumn(inputs.stress.baseline, equityConfig.column, `data/raw/${STRESS_DIR} baseline file`);
    for (let quarter = equityLast + 1; quarter <= endQuarter; quarter += 1) {
      const value = baseline.get(quarter);
      if (value === undefined) throw new Error(`Equity index: the baseline scenario has no ${quarterLabel(quarter)}, and ${fredFile(equityConfig.chainWithFred)} was not supplied`);
      equity.set(quarter, value);
    }
  }
  addSpliced(
    equityConfig.id,
    equityConfig.label,
    'index',
    equity,
    equityLast,
    `${STRESS_SOURCE}; later quarters ${chain ? `by the growth of FRED ${equityConfig.chainWithFred}` : 'from the supervisory baseline scenario'}`,
  );

  const creConfig = config.stress.cre;
  const cre = stressColumn(inputs.stress.history, creConfig.column, historySource);
  const creLast = lastOf(cre, creConfig.column);
  const creChange = need(creConfig.changeSeries);
  for (let quarter = creLast + 1; quarter <= endQuarter; quarter += 1) {
    const row = rowOfQuarter(quarter);
    const yearBefore = cre.get(quarter - 4);
    if (row < creChange.column.firstRow || row > creChange.column.lastRow || yearBefore === undefined) {
      throw new Error(`Commercial real estate prices: no change from a year earlier for ${quarterLabel(quarter)} in ${creChange.source}`);
    }
    cre.set(quarter, yearBefore * (1 + (creChange.column.values[row] ?? 0)));
  }
  addSpliced(creConfig.id, creConfig.label, 'index', cre, creLast, `${STRESS_SOURCE}; later quarters by the change from a year earlier in ${creChange.source}`);

  const bbbConfig = config.stress.bbb;
  const bbb = new Map([...stressColumn(inputs.stress.history, bbbConfig.column, historySource)].map(([quarter, value]) => [quarter, value * bbbConfig.scale]));
  const bbbLast = lastOf(bbb, bbbConfig.column);
  const bbbIndex = need(bbbConfig.indexSeries);
  const indexQuarters = columnQuarters(bbbIndex.column, start);
  const overlap = [...indexQuarters].flatMap(([quarter, value]) => (bbb.has(quarter) ? [(bbb.get(quarter) ?? 0) - value] : []));
  if (overlap.length === 0) throw new Error(`BBB yield: ${bbbIndex.source} and the stress test history share no quarter`);
  const bbbGap = overlap.reduce((total, value) => total + value, 0) / overlap.length;
  for (let quarter = bbbLast + 1; quarter <= endQuarter; quarter += 1) {
    const value = indexQuarters.get(quarter);
    if (value === undefined) throw new Error(`BBB yield: ${bbbIndex.source} does not cover ${quarterLabel(quarter)}`);
    bbb.set(quarter, value + bbbGap);
  }
  addSpliced(bbbConfig.id, bbbConfig.label, 'rate', bbb, bbbLast, `${STRESS_SOURCE}; later quarters from ${bbbIndex.source} plus the average gap between the two`);

  // 3. Series computed from the others.
  for (const derived of config.derived) {
    const of = need(derived.of);
    let column: Column | null;
    let frequency = of.frequency;
    let source: string;
    if (derived.kind === 'growth') {
      if (of.frequency === 'quarterly' && derived.months % 3 !== 0) throw new Error(`config/macro.json: ${derived.id} takes growth over ${derived.months} months of a quarterly series`);
      column = growthColumn(of.column, derived.months);
      source = `Computed from ${of.name}`;
    } else {
      const minus = need(derived.minus);
      column = differenceColumn(of.column, minus.column);
      if (minus.frequency === 'quarterly') frequency = 'quarterly';
      source = `Computed from ${of.name} and ${minus.name}`;
    }
    if (!column || column.lastRow < end) throw new Error(`config/macro.json: ${derived.id} cannot be computed to ${monthLabel(endMonth)}`);
    add({ name: derived.id, label: derived.label, unit: 'rate', frequency, source, column });
  }

  // 4. Cross-checks against the stress test history's own quarterly figures.
  const gates: Gate[] = [];
  const crossChecks: MacroSummary['crossChecks'] = [];
  for (const check of config.crossChecks) {
    const series = need(check.series);
    if (check.kind === 'average' && series.unit !== 'rate') throw new Error(`config/macro.json: cross-check ${check.label} averages ${series.name}, which is not a rate`);
    const reported = stressColumn(inputs.stress.history, check.stressColumn, historySource);
    const mine = columnQuarters(series.column, start);
    const gaps: number[] = [];
    for (const [quarter, value] of mine) {
      const theirs = reported.get(quarter);
      if (theirs === undefined || quarter < config.crossCheckSinceYear * 4) continue;
      if (check.kind === 'average') gaps.push(Math.abs(value * 100 - theirs));
      else {
        const before = mine.get(quarter - 1);
        if (before !== undefined) gaps.push(Math.abs(((value / before) ** 4 - 1) * 100 - theirs));
      }
    }
    const medianGap = median(gaps);
    crossChecks.push({ label: check.label, kind: check.kind, quarters: gaps.length, medianGap, maxGap: gaps.length > 0 ? Math.max(...gaps) : Number.NaN, tolerance: check.tolerance });
    gates.push({
      label: `${check.label}: typical gap to the stress test history`,
      value: gaps.length > 0 ? `${medianGap.toFixed(3)} points over ${gaps.length} quarters` : 'no quarter to compare',
      limit: `at most ${check.tolerance} points`,
      pass: gaps.length > 0 && medianGap <= check.tolerance,
    });
  }
  gates.push({
    label: 'Quarters in both the BBB index file and the stress test history',
    value: String(overlap.length),
    limit: `at least ${bbbConfig.minOverlapQuarters}`,
    pass: overlap.length >= bbbConfig.minOverlapQuarters,
  });
  if (shortest) {
    gates.push({
      label: `Shortest history among the required series (${shortest.name})`,
      value: `${shortest.months} months`,
      limit: `at least ${config.gates.minHistoryMonths} months`,
      pass: shortest.months >= config.gates.minHistoryMonths,
    });
  }

  // 5. Regime.
  const regime = inferRegime((name) => need(name).column, end, start, config.regime);

  // 6. Assets.
  const all = [...built.values()];
  const history = encodeColumns(count, all.map((entry) => ({ name: entry.name, type: 'f64' as const, values: entry.column.values })));
  const historyMeta = macroHistoryMetaSchema.parse({
    schemaVersion: 1,
    file: HISTORY_NAME,
    count,
    start: monthLabel(start),
    end: monthLabel(endMonth),
    monthIndexOfLastRow: endMonth - monthNumber(inputs.startDate),
    columns: all.map((entry) => ({
      name: entry.name,
      label: entry.label,
      unit: entry.unit,
      frequency: entry.frequency,
      firstRow: entry.column.firstRow,
      lastRow: entry.column.lastRow,
      estimatedFromRow: entry.column.estimatedFromRow,
      filledRows: entry.column.filledRows,
      source: entry.source,
    })),
  } satisfies MacroHistoryMeta);

  const recentFrom = end - config.recentMonths + 1;
  const current = all.filter((entry) => entry.column.lastRow === end);
  const initialState = macroInitialStateSchema.parse({
    schemaVersion: 1,
    asOf: inputs.asOf,
    month: monthLabel(endMonth),
    values: Object.fromEntries(
      current.map((entry) => [entry.name, { value: entry.column.values[end] ?? 0, estimated: entry.column.estimatedFromRow !== null }]),
    ),
    recent: {
      start: monthLabel(start + recentFrom),
      months: config.recentMonths,
      series: Object.fromEntries(
        current.map((entry) => [
          entry.name,
          Array.from({ length: config.recentMonths }, (_, i) => (recentFrom + i >= entry.column.firstRow ? (entry.column.values[recentFrom + i] ?? 0) : null)),
        ]),
      ),
    },
    regime,
  } satisfies MacroInitialState);

  // 7. Scenarios.
  const variables = config.stress.variables;
  const jumpOffRow = inputs.stress.history.reduce<StressRow | null>((latest, row) => (!latest || row.quarter > latest.quarter ? row : latest), null);
  if (!jumpOffRow) throw new Error(`${historySource}: no rows`);
  const scenarioValue = (row: StressRow, variable: (typeof variables)[number], source: string): number => {
    const value = row.values[variable.column];
    if (value === null || value === undefined) throw new Error(`${source}: no ${variable.column} for ${quarterLabel(row.quarter)}`);
    return value * variable.scale;
  };
  const scenario = (id: 'baseline' | 'severelyAdverse', rows: readonly StressRow[]) => {
    const source = `data/raw/${STRESS_DIR} ${id === 'baseline' ? 'baseline' : 'severely adverse'} file`;
    const ordered = [...rows].sort((a, b) => a.quarter - b.quarter);
    if (ordered.length === 0) throw new Error(`${source}: no rows`);
    ordered.forEach((row, i) => {
      if (row.quarter !== jumpOffRow.quarter + 1 + i) throw new Error(`${source}: expected ${quarterLabel(jumpOffRow.quarter + 1 + i)}, found ${quarterLabel(row.quarter)}`);
    });
    return {
      id,
      quarters: ordered.map((row) => quarterLabel(row.quarter)),
      values: Object.fromEntries(variables.map((variable) => [variable.id, ordered.map((row) => scenarioValue(row, variable, source))])),
    };
  };
  const scenarios = macroScenariosSchema.parse({
    schemaVersion: 1,
    source: 'Federal Reserve, 2026 supervisory stress test scenarios (final), domestic variables',
    variables: variables.map((variable) => ({ name: variable.id, label: variable.label, unit: variable.unit })),
    jumpOff: {
      quarter: quarterLabel(jumpOffRow.quarter),
      values: Object.fromEntries(variables.map((variable) => [variable.id, scenarioValue(jumpOffRow, variable, historySource)])),
    },
    scenarios: [scenario('baseline', inputs.stress.baseline), scenario('severelyAdverse', inputs.stress.severelyAdverse)],
  } satisfies MacroScenarios);

  const severe = scenarios.scenarios[1];
  const severePath = (id: string): number[] => {
    const values = severe?.values[id];
    if (!values) throw new Error(`config/macro.json: stress.variables needs an entry with id ${id}`);
    return values;
  };
  const jumpOff = (id: string): number => scenarios.jumpOff.values[id] ?? Number.NaN;
  const trough = (id: string): number => Math.min(...severePath(id)) / jumpOff(id) - 1;
  let gdpLevel = 1;
  let gdpLow = 1;
  for (const growth of severePath(SCENARIO_NEEDS.realGdpGrowth)) {
    gdpLevel *= (1 + growth) ** 0.25;
    gdpLow = Math.min(gdpLow, gdpLevel);
  }
  const peakUnemployment = Math.max(...severePath(SCENARIO_NEEDS.unemployment));

  // 8. Summary.
  const gz = (content: string | Uint8Array) => gzipSync(content).length;
  const historyJson = JSON.stringify(historyMeta);
  const initialJson = JSON.stringify(initialState);
  const scenariosJson = JSON.stringify(scenarios);
  const summary: MacroSummary = {
    rows: count,
    start: monthLabel(start),
    end: monthLabel(endMonth),
    files: [
      { file: HISTORY_FILE, bytes: history.length, gzipBytes: gz(history) },
      { file: 'macro/history.json', bytes: Buffer.byteLength(historyJson), gzipBytes: gz(historyJson) },
      { file: 'macro/initial-state.json', bytes: Buffer.byteLength(initialJson), gzipBytes: gz(initialJson) },
      { file: 'macro/scenarios.json', bytes: Buffer.byteLength(scenariosJson), gzipBytes: gz(scenariosJson) },
    ],
    series: all.map((entry) => {
      const { column } = entry;
      const reaches = column.lastRow === end;
      return {
        name: entry.name,
        label: entry.label,
        unit: entry.unit,
        frequency: entry.frequency,
        first: monthLabel(start + column.firstRow),
        last: monthLabel(start + column.lastRow),
        value: reaches ? (column.values[end] ?? 0) : null,
        yearEarlier: reaches && end - 12 >= column.firstRow ? (column.values[end - 12] ?? 0) : null,
        estimated: column.estimatedFromRow !== null,
        filled: column.filledRows.map((row) => monthLabel(start + row)),
        source: entry.source,
      };
    }),
    skipped,
    splices: {
      equity: { ...extended(equity, equityLast), method: chain ? 'chained' : 'baseline', chainFile: fredFile(equityConfig.chainWithFred) },
      cre: extended(cre, creLast),
      bbb: { ...extended(bbb, bbbLast), gap: bbbGap, overlapQuarters: overlap.length },
    },
    crossChecks,
    crossCheckSinceYear: config.crossCheckSinceYear,
    regime,
    severelyAdverse: {
      jumpOff: scenarios.jumpOff.quarter,
      quarters: severe?.quarters.length ?? 0,
      peakUnemployment,
      unemploymentRise: peakUnemployment - jumpOff(SCENARIO_NEEDS.unemployment),
      realGdpPeakToTrough: gdpLow - 1,
      housePrices: trough(SCENARIO_NEEDS.housePrices),
      crePrices: trough(creConfig.id),
      equityPrices: trough(equityConfig.id),
    },
    notSupplied: config.notSupplied,
    assumptions: [
      { what: 'Months after a recession ends counted as recovery', value: String(config.regime.recoveryMonths) },
      { what: 'Months after a recession ends counted as early expansion', value: `up to ${config.regime.earlyMonths}` },
      { what: 'Months after a recession ends counted as mid expansion; later is late expansion', value: `up to ${config.regime.midMonths}` },
      { what: 'Window for counting months with the yield curve inverted', value: `${config.regime.curveInversionWindowMonths} months` },
      { what: 'Years of history the ratio of bank credit to GDP is compared with', value: String(config.regime.creditToGdpGapYears) },
      { what: 'Months of history repeated in the initial state', value: String(config.recentMonths) },
      { what: 'BBB yield after the stress test history ends', value: `bond index yield plus ${pct(bbbGap)} (the average gap over ${overlap.length} quarters)` },
    ],
    gates,
  };
  return { history, historyMeta, initialState, scenarios, summary };
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** Read the inputs, build, write the assets and the validation report, then apply the gates. */
/** The raw series the macro build reads: the same whatever the data date. */
export async function readMacroSources(rawDir: string, config: MacroConfig): Promise<Pick<MacroInputs, 'fred' | 'stress'>> {
  const fred = new Map<string, Observation[]>();
  for (const id of new Set([...config.series.map((series) => series.fred), config.stress.equity.chainWithFred])) {
    const file = path.join(rawDir, 'macro', 'fred', `${id}.csv`);
    if (await exists(file)) fred.set(id, parseFredCsv(await readFile(file), `macro/fred/${id}.csv`, id));
  }
  const stress = async (pattern: RegExp): Promise<StressRow[]> => {
    const [file] = await findRawFiles(rawDir, STRESS_DIR, pattern);
    if (!file) throw new Error(`Missing raw file: data/raw/${STRESS_DIR}/ has nothing matching ${String(pattern)}`);
    return parseStressCsv(await readFile(file), `${STRESS_DIR}/${path.basename(file)}`);
  };
  return { fred, stress: { history: await stress(STRESS_FILES.history), baseline: await stress(STRESS_FILES.baseline), severelyAdverse: await stress(STRESS_FILES.severelyAdverse) } };
}

export async function runMacroStage(rawDir: string, processedDir: string, config: MacroConfig): Promise<{ assets: MacroAssets; files: string[] }> {
  const assets = buildMacro({ asOf: gameConfig.dataAsOf, startDate: gameConfig.startDate, ...(await readMacroSources(rawDir, config)) }, config);
  const macroDir = path.join(processedDir, 'macro');
  const reportDir = path.join(processedDir, 'reports');
  await mkdir(macroDir, { recursive: true });
  await mkdir(reportDir, { recursive: true });
  const outputs: [string, string | Uint8Array][] = [
    [path.join(processedDir, HISTORY_FILE), assets.history],
    [path.join(macroDir, 'history.json'), JSON.stringify(assets.historyMeta)],
    [path.join(macroDir, 'initial-state.json'), JSON.stringify(assets.initialState)],
    [path.join(macroDir, 'scenarios.json'), JSON.stringify(assets.scenarios)],
    [path.join(reportDir, 'macro.html'), renderMacroReport(assets)],
  ];
  for (const [file, content] of outputs) await writeFile(file, content);
  const failed = assets.summary.gates.filter((gate) => !gate.pass);
  if (failed.length > 0) {
    throw new Error(`Macro checks failed (see reports/macro.html):\n  ${failed.map((gate) => `${gate.label}: ${gate.value} (required: ${gate.limit})`).join('\n  ')}`);
  }
  return { assets, files: outputs.map(([file]) => file) };
}
