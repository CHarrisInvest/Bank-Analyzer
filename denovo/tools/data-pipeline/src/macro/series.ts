/**
 * Readers and arithmetic for national time series. Months are numbered `year * 12 + (month - 1)`
 * and quarters `year * 4 + (quarter - 1)`, so a month's quarter is `floor(month / 3)`.
 */
import { parseCsv } from '../io/csv';

export interface Observation {
  /** YYYY-MM-DD. */
  date: string;
  value: number;
}

export function monthNumber(text: string): number {
  const match = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(text);
  const month = Number(match?.[2]);
  if (!match || month < 1 || month > 12) throw new Error(`Bad date "${text}"`);
  return Number(match[1]) * 12 + month - 1;
}

export const monthLabel = (month: number): string => `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}`;
export const quarterLabel = (quarter: number): string => `${Math.floor(quarter / 4)}Q${(quarter % 4) + 1}`;
export const quarterOfMonth = (month: number): number => Math.floor(month / 3);

/** A FRED download: `date,<id>` with one row per observation. Blank and "." values are skipped. */
export function parseFredCsv(content: Buffer | string, source: string, id: string): Observation[] {
  const out: Observation[] = [];
  for (const row of parseCsv(content, source, ['date', id])) {
    const text = row[id] ?? '';
    if (text === '' || text === '.') continue;
    const value = Number(text);
    const date = row['date'] ?? '';
    if (!Number.isFinite(value)) throw new Error(`${source}: ${id} is not a number on ${date} ("${text}")`);
    monthNumber(date);
    out.push({ date, value });
  }
  for (let i = 1; i < out.length; i += 1) {
    if ((out[i]?.date ?? '') <= (out[i - 1]?.date ?? '')) throw new Error(`${source}: dates are not in order at ${out[i]?.date ?? ''}`);
  }
  return out;
}

export interface StressRow {
  scenario: string;
  quarter: number;
  /** By column header; null where the file is blank. */
  values: Record<string, number | null>;
}

/** A Federal Reserve stress test scenario file: `Scenario Name,Date,<variables>` with dates like "2025 Q4". */
export function parseStressCsv(content: Buffer | string, source: string): StressRow[] {
  return parseCsv(content, source).map((row) => {
    const date = row['Date'];
    const scenario = row['Scenario Name'];
    if (date === undefined || scenario === undefined) throw new Error(`${source}: columns Scenario Name and Date expected`);
    const match = /^(\d{4}) Q([1-4])$/.exec(date);
    if (!match) throw new Error(`${source}: bad quarter "${date}"`);
    const values: Record<string, number | null> = {};
    for (const [column, text] of Object.entries(row)) {
      if (column === 'Scenario Name' || column === 'Date') continue;
      const value = text === '' ? null : Number(text);
      if (value !== null && !Number.isFinite(value)) throw new Error(`${source}: ${column} is not a number in ${date} ("${text}")`);
      values[column] = value;
    }
    return { scenario, quarter: Number(match[1]) * 4 + Number(match[2]) - 1, values };
  });
}

/** One column of a stress file by quarter, blanks left out. Throws when the file has no such column. */
export function stressColumn(rows: readonly StressRow[], column: string, source: string): Map<number, number> {
  const out = new Map<number, number>();
  for (const row of rows) {
    if (!(column in row.values)) throw new Error(`${source}: column ${column} not found`);
    const value = row.values[column];
    if (value !== null && value !== undefined) out.set(row.quarter, value);
  }
  return out;
}

/** Observations combined by month: the mean of the month's observations, or the last of them. */
export function byMonth(observations: readonly Observation[], aggregate: 'average' | 'last'): Map<number, number> {
  const sums = new Map<number, { total: number; count: number; last: number }>();
  for (const { date, value } of observations) {
    const month = monthNumber(date);
    const entry = sums.get(month);
    if (entry) {
      entry.total += value;
      entry.count += 1;
      entry.last = value;
    } else sums.set(month, { total: value, count: 1, last: value });
  }
  const out = new Map<number, number>();
  for (const [month, entry] of sums) out.set(month, aggregate === 'last' ? entry.last : entry.total / entry.count);
  return out;
}

/** Monthly values averaged by quarter, for quarters with all three months. */
export function completeQuarters(monthly: ReadonlyMap<number, number>): Map<number, number> {
  const out = new Map<number, number>();
  for (const month of monthly.keys()) {
    if (month % 3 !== 0) continue;
    const values = [monthly.get(month), monthly.get(month + 1), monthly.get(month + 2)];
    if (values.every((value) => value !== undefined)) out.set(month / 3, values.reduce<number>((total, value) => total + (value ?? 0), 0) / 3);
  }
  return out;
}

/**
 * A series laid on the rows of the history table. Rows outside firstRow..lastRow hold 0; rows
 * inside it that the source left blank are filled on a straight line and listed in `filledRows`.
 */
export interface Column {
  values: Float64Array;
  firstRow: number;
  lastRow: number;
  estimatedFromRow: number | null;
  filledRows: number[];
}

/** `raw` holds NaN where there is no observation. Null when it holds nothing else. */
export function finishColumn(raw: Float64Array): Column | null {
  let firstRow = -1;
  let lastRow = -1;
  for (let i = 0; i < raw.length; i += 1) {
    if (Number.isNaN(raw[i])) continue;
    if (firstRow === -1) firstRow = i;
    lastRow = i;
  }
  if (firstRow === -1) return null;
  const values = new Float64Array(raw.length);
  const filledRows: number[] = [];
  let before = firstRow;
  for (let i = firstRow; i <= lastRow; i += 1) {
    const value = raw[i] ?? Number.NaN;
    if (!Number.isNaN(value)) {
      values[i] = value;
      before = i;
      continue;
    }
    let after = i + 1;
    while (Number.isNaN(raw[after])) after += 1;
    const from = raw[before] ?? 0;
    values[i] = from + (((raw[after] ?? 0) - from) * (i - before)) / (after - before);
    filledRows.push(i);
  }
  return { values, firstRow, lastRow, estimatedFromRow: null, filledRows };
}

/** `value * scale` without the binary dust a decimal scale leaves (4.1 * 0.01). */
const scaled = (value: number, scale: number): number => Number((value * scale).toPrecision(14));

/** Lay monthly values on `count` rows starting at month `start`, each times `scale`. */
export function monthlyColumn(monthly: ReadonlyMap<number, number>, start: number, count: number, scale: number): Column | null {
  const raw = new Float64Array(count).fill(Number.NaN);
  for (const [month, value] of monthly) {
    const row = month - start;
    if (row >= 0 && row < count) raw[row] = scaled(value, scale);
  }
  return finishColumn(raw);
}

/** Lay quarterly values on the three months of each quarter. */
export function quarterlyColumn(quarterly: ReadonlyMap<number, number>, start: number, count: number, scale: number): Column | null {
  const raw = new Float64Array(count).fill(Number.NaN);
  for (const [quarter, value] of quarterly) {
    for (let month = quarter * 3; month < quarter * 3 + 3; month += 1) {
      const row = month - start;
      if (row >= 0 && row < count) raw[row] = scaled(value, scale);
    }
  }
  return finishColumn(raw);
}

const earlierOf =(a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.min(a, b));

/** Growth over `months` as an annual rate. Null when the column is shorter than that. */
export function growthColumn(column: Column, months: number): Column | null {
  const firstRow = column.firstRow + months;
  if (firstRow > column.lastRow) return null;
  const values = new Float64Array(column.values.length);
  for (let i = firstRow; i <= column.lastRow; i += 1) {
    const from = column.values[i - months] ?? 0;
    const to = column.values[i] ?? 0;
    if (from <= 0 || to <= 0) throw new Error(`Growth needs positive levels (row ${i})`);
    values[i] = (to / from) ** (12 / months) - 1;
  }
  const estimatedFromRow = column.estimatedFromRow === null ? null : Math.max(column.estimatedFromRow, firstRow);
  return { values, firstRow, lastRow: column.lastRow, estimatedFromRow, filledRows: [] };
}

/** `a - b` over the rows both cover. Null when they share none. */
export function differenceColumn(a: Column, b: Column): Column | null {
  const firstRow = Math.max(a.firstRow, b.firstRow);
  const lastRow = Math.min(a.lastRow, b.lastRow);
  if (firstRow > lastRow) return null;
  const values = new Float64Array(a.values.length);
  for (let i = firstRow; i <= lastRow; i += 1) values[i] = (a.values[i] ?? 0) - (b.values[i] ?? 0);
  const estimated = earlierOf(a.estimatedFromRow, b.estimatedFromRow);
  return { values, firstRow, lastRow, estimatedFromRow: estimated === null ? null : Math.max(estimated, firstRow), filledRows: [] };
}

/** The column's mean by quarter, for quarters with all three rows inside its range. */
export function columnQuarters(column: Column, start: number): Map<number, number> {
  const monthly = new Map<number, number>();
  for (let i = column.firstRow; i <= column.lastRow; i += 1) monthly.set(start + i, column.values[i] ?? 0);
  return completeQuarters(monthly);
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}
