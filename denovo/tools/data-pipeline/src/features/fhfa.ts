import { readFile } from 'node:fs/promises';
import path from 'node:path';
import readXlsxFile from 'read-excel-file/node';
import { parse } from 'csv-parse/sync';
import { findRawFiles } from '../io/lines';

export interface HpiData {
  /** County code -> year -> all-transactions index (any base). */
  county: Map<string, Map<number, number>>;
  /** CBSA or metropolitan division code -> `year * 4 + quarter - 1` -> index. */
  metro: Map<string, Map<number, number>>;
  /** State abbreviation -> quarter -> index. */
  state: Map<string, Map<number, number>>;
}

export const quarterKey = (year: number, quarter: number): number => year * 4 + quarter - 1;

/** Rows of the county workbook after its title lines: State, County, FIPS code, Year, Annual Change (%), HPI, ... */
export function parseCountyHpi(rows: readonly unknown[][], source: string): HpiData['county'] {
  const head = rows.findIndex((row) => row[2] === 'FIPS code' && row[3] === 'Year' && row[5] === 'HPI');
  if (head === -1) throw new Error(`${source}: header row (State, County, FIPS code, Year, Annual Change, HPI) not found`);
  const out: HpiData['county'] = new Map();
  for (const row of rows.slice(head + 1)) {
    const fips = String(row[2] ?? '').padStart(5, '0');
    const year = Number(row[3]);
    const index = typeof row[5] === 'number' ? row[5] : Number.NaN; // "." marks a missing value
    if (!/^\d{5}$/.test(fips) || !Number.isInteger(year) || !Number.isFinite(index)) continue;
    let series = out.get(fips);
    if (!series) out.set(fips, (series = new Map()));
    series.set(year, index);
  }
  return out;
}

/** Quarterly CSV with no header: `[name,] code, year, quarter, index[, standard error]`. */
export function parseQuarterlyHpi(content: Buffer | string, codeColumn: number): Map<string, Map<number, number>> {
  const out = new Map<string, Map<number, number>>();
  const records = parse(content, { bom: true, trim: true, skip_empty_lines: true, relax_column_count: true }) as string[][];
  for (const record of records) {
    const code = record[codeColumn] ?? '';
    const year = Number(record[codeColumn + 1]);
    const quarter = Number(record[codeColumn + 2]);
    const index = Number(record[codeColumn + 3]); // "-" before the series starts
    if (code === '' || !Number.isInteger(year) || !Number.isInteger(quarter) || !Number.isFinite(index)) continue;
    let series = out.get(code);
    if (!series) out.set(code, (series = new Map()));
    series.set(quarterKey(year, quarter), index);
  }
  return out;
}

/** Year-over-year change of the calendar-year average index; NaN unless all eight quarters exist. */
export function annualChange(series: ReadonlyMap<number, number> | undefined, year: number): number {
  if (!series) return Number.NaN;
  const average = (y: number) => [1, 2, 3, 4].reduce((sum, q) => sum + (series.get(quarterKey(y, q)) ?? Number.NaN), 0) / 4;
  return average(year) / average(year - 1) - 1;
}

/** Change over the four quarters ending at the given quarter. */
export function yearOverYear(series: ReadonlyMap<number, number> | undefined, year: number, quarter: number): number {
  if (!series) return Number.NaN;
  return (series.get(quarterKey(year, quarter)) ?? Number.NaN) / (series.get(quarterKey(year - 1, quarter)) ?? Number.NaN) - 1;
}

export async function readHpi(rawDir: string): Promise<HpiData> {
  const [countyFile] = await findRawFiles(rawDir, 'fhfa', /^hpi_at_(bdl_)?county\.xlsx$/i);
  const [metroFile] = await findRawFiles(rawDir, 'fhfa', /^hpi_at_metro\.csv$/i);
  const [stateFile] = await findRawFiles(rawDir, 'fhfa', /^hpi_at_state\.csv$/i);
  const workbook = (await readXlsxFile(countyFile ?? '')) as unknown;
  const first = Array.isArray(workbook) ? (workbook[0] as unknown) : undefined;
  const rows = Array.isArray(first) ? (workbook as unknown[][]) : ((first as { data?: unknown[][] } | undefined)?.data ?? []);
  return {
    county: parseCountyHpi(rows, path.basename(countyFile ?? '')),
    metro: parseQuarterlyHpi(await readFile(metroFile ?? ''), 1),
    state: parseQuarterlyHpi(await readFile(stateFile ?? ''), 0),
  };
}
