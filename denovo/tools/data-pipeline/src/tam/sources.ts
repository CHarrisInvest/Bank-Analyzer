/** Readers for the lending-market files: HMDA county originations, CRA small loans, farm income, retail sales. */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { parseBeaCsv } from '../features/bea';
import { parseCsv } from '../io/csv';
import { findRawFiles } from '../io/lines';
import { readZipEntry } from '../io/zip';

/** Dollars originated by code (loan purpose or loan type), by area. */
export type HmdaCut = Map<string, Map<number, number>>;

export interface HmdaYear {
  year: number;
  /** County code -> loan purpose -> dollars. */
  purposes: HmdaCut;
  /** County code -> loan type -> dollars. */
  types: HmdaCut;
  /** State abbreviation -> code -> dollars, for the states the county files do not fully cover. */
  statePurposes: HmdaCut;
  stateTypes: HmdaCut;
}

function addTo(cut: HmdaCut, area: string, code: number, amount: number): void {
  let entry = cut.get(area);
  if (!entry) cut.set(area, (entry = new Map()));
  entry.set(code, (entry.get(code) ?? 0) + amount);
}

/** One county file: columns year, county_fips, `column`, originations_count, originations_amount_usd. */
export function parseHmdaCounties(content: Buffer | string, source: string, column: 'loan_purpose' | 'loan_type'): HmdaCut {
  const cut: HmdaCut = new Map();
  for (const row of parseCsv(content, source, ['county_fips', column, 'originations_amount_usd'])) {
    const fips = (row['county_fips'] ?? '').padStart(5, '0');
    const code = Number(row[column]);
    const amount = Number(row['originations_amount_usd']);
    if (!/^\d{5}$/.test(fips) || !Number.isInteger(code) || !Number.isFinite(amount) || amount < 0) throw new Error(`${source}: bad row ${JSON.stringify(row)}`);
    addTo(cut, fips, code, amount);
  }
  return cut;
}

/** The state-level supplement: columns year, state, dimension (loan_purpose or loan_type), value, originations_amount_usd. */
export function parseHmdaStates(content: Buffer | string, source: string): Map<number, { purposes: HmdaCut; types: HmdaCut }> {
  const years = new Map<number, { purposes: HmdaCut; types: HmdaCut }>();
  for (const row of parseCsv(content, source, ['year', 'state', 'dimension', 'value', 'originations_amount_usd'])) {
    const year = Number(row['year']);
    const code = Number(row['value']);
    const amount = Number(row['originations_amount_usd']);
    const dimension = row['dimension'];
    if (!Number.isInteger(year) || !Number.isInteger(code) || !Number.isFinite(amount) || (dimension !== 'loan_purpose' && dimension !== 'loan_type')) {
      throw new Error(`${source}: bad row ${JSON.stringify(row)}`);
    }
    let entry = years.get(year);
    if (!entry) years.set(year, (entry = { purposes: new Map(), types: new Map() }));
    addTo(dimension === 'loan_purpose' ? entry.purposes : entry.types, row['state'] ?? '', code, amount);
  }
  return years;
}

/** Every year that has both county cuts, oldest first, with the state supplement where there is one. */
export async function readHmda(rawDir: string): Promise<HmdaYear[]> {
  const dir = path.join(rawDir, 'hmda');
  const names = await readdir(dir);
  const years = names.flatMap((name) => {
    const match = /^hmda_(\d{4})_county_originations_by_loan_purposes\.csv$/i.exec(name);
    return match ? [Number(match[1])] : [];
  });
  if (years.length === 0) throw new Error('Missing raw file: data/raw/hmda/ has no hmda_<year>_county_originations_by_loan_purposes.csv');
  const supplementName = names.find((name) => /^hmda_state_totals_.*\.csv$/i.test(name));
  const supplement = supplementName ? parseHmdaStates(await readFile(path.join(dir, supplementName)), supplementName) : new Map<number, { purposes: HmdaCut; types: HmdaCut }>();
  const out: HmdaYear[] = [];
  for (const year of years.sort((a, b) => a - b)) {
    const typesName = names.find((name) => name.toLowerCase() === `hmda_${year}_county_originations_by_loan_types.csv`);
    if (!typesName) throw new Error(`Missing raw file: data/raw/hmda/hmda_${year}_county_originations_by_loan_types.csv`);
    const purposesName = `hmda_${year}_county_originations_by_loan_purposes.csv`;
    out.push({
      year,
      purposes: parseHmdaCounties(await readFile(path.join(dir, names.find((name) => name.toLowerCase() === purposesName) ?? purposesName)), purposesName, 'loan_purpose'),
      types: parseHmdaCounties(await readFile(path.join(dir, typesName)), typesName, 'loan_type'),
      statePurposes: supplement.get(year)?.purposes ?? new Map(),
      stateTypes: supplement.get(year)?.types ?? new Map(),
    });
  }
  return out;
}

export interface CraYear {
  year: number;
  /** County code -> dollars originated by reporting lenders. */
  smallBusiness: Map<string, number>;
  smallFarm: Map<string, number>;
}

export interface CraData {
  /** Oldest first. */
  years: CraYear[];
  /** RSSD ids of the lenders that reported in the latest year with a transmittal file. */
  reporters: Set<number>;
  reporterYear: number;
}

const CRA_RECORD = { table: [0, 5], year: [5, 9], action: [10, 11], state: [11, 13], county: [13, 16], level: [33, 36], amounts: [46, 66, 86], width: 10, length: 96 } as const;

/**
 * County totals of originations from a CRA aggregate table (A1-1 small business, A2-1 small
 * farm): fixed-width records; the county total is report level 200; the three size bands each
 * carry a loan count and an amount in thousands of dollars.
 */
export function parseCraAggregate(text: string, source: string, table: 'A1-1' | 'A2-1'): Map<string, number> {
  const out = new Map<string, number>();
  const field = (line: string, [from, to]: readonly [number, number]) => line.slice(from, to);
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    if (line.length < CRA_RECORD.length || field(line, CRA_RECORD.table).trim() !== table) throw new Error(`${source}: not a CRA ${table} record: "${line.slice(0, 40)}"`);
    if (field(line, CRA_RECORD.level) !== '200' || field(line, CRA_RECORD.action) !== '1') continue;
    const fips = field(line, CRA_RECORD.state) + field(line, CRA_RECORD.county);
    const amount = CRA_RECORD.amounts.reduce((total, from) => total + Number(line.slice(from, from + CRA_RECORD.width)), 0) * 1000;
    if (!/^\d{5}$/.test(fips) || !Number.isFinite(amount)) throw new Error(`${source}: bad county total "${line.slice(0, 40)}"`);
    out.set(fips, (out.get(fips) ?? 0) + amount);
  }
  if (out.size === 0) throw new Error(`${source}: no county totals`);
  return out;
}

/** RSSD ids from a CRA transmittal sheet (fixed width, one reporting lender per line). */
export function parseCraTransmittal(text: string): Set<number> {
  const out = new Set<number>();
  for (const line of text.split(/\r?\n/)) {
    const rssd = Number(line.slice(132, 142));
    if (line.length >= 142 && Number.isInteger(rssd) && rssd > 0) out.add(rssd);
  }
  return out;
}

export async function readCra(rawDir: string): Promise<CraData> {
  const yearOf = (file: string) => Number(/cra(\d{4})/i.exec(path.basename(file))?.[1]);
  const latestPerYear = (files: string[]) => [...new Map(files.map((file) => [yearOf(file), file])).entries()].sort((a, b) => a[0] - b[0]);
  const years: CraYear[] = [];
  for (const [year, zip] of latestPerYear(await findRawFiles(rawDir, 'cra', /^cra\d{4}_Aggr_.*\.zip$/i))) {
    const read = async (entry: RegExp, table: 'A1-1' | 'A2-1') => parseCraAggregate((await readZipEntry(zip, entry)).toString('latin1'), path.basename(zip), table);
    years.push({ year, smallBusiness: await read(/Aggr_A11\.dat$/i, 'A1-1'), smallFarm: await read(/Aggr_A21\.dat$/i, 'A2-1') });
  }
  const [reporterYear, transmittal] = latestPerYear(await findRawFiles(rawDir, 'cra', /^cra\d{4}_Transmittal.*\.zip$/i)).at(-1) ?? [0, ''];
  const reporters = parseCraTransmittal((await readZipEntry(transmittal, /Transmittal\.dat$/i)).toString('latin1'));
  if (reporters.size === 0) throw new Error(`${path.basename(transmittal)}: no reporting lenders found`);
  return { years, reporters, reporterYear };
}

export interface FarmData {
  /** Years averaged. */
  years: number[];
  /** Area code (county or BEA combined area) -> dollars a year. */
  cashReceipts: Map<string, number>;
  productionExpenses: Map<string, number>;
}

const FARM_LINES = { cashReceipts: 10, productionExpenses: 150 } as const;

/** Average of the latest `averageYears` years of a farm income table; an area with no published year is left out. */
export function parseFarm(content: Buffer | string, source: string, averageYears: number): FarmData {
  const table = parseBeaCsv(content, source, Object.values(FARM_LINES));
  const from = Math.max(0, table.years.length - averageYears);
  const average = (line: number) => {
    const out = new Map<string, number>();
    for (const [code, lines] of table.areas) {
      const values = [...(lines.get(line) ?? [])].slice(from).filter((value) => Number.isFinite(value));
      if (values.length > 0) out.set(code, (values.reduce((total, value) => total + value, 0) / values.length) * 1000);
    }
    return out;
  };
  return { years: table.years.slice(from), cashReceipts: average(FARM_LINES.cashReceipts), productionExpenses: average(FARM_LINES.productionExpenses) };
}

/** BEA farm income and expenses (CAINC45). Optional: null when the file was not supplied. */
export async function readFarm(rawDir: string, averageYears: number): Promise<FarmData | null> {
  const file = path.join(rawDir, 'bea', 'CAINC45.zip');
  try {
    return parseFarm(await readZipEntry(file, /CAINC45__ALL_AREAS_.*\.csv$/i), 'CAINC45.zip', averageYears);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

/** Sum of a monthly FRED series in millions of dollars over the 12 months ending `asOf` (YYYY-MM-DD), in dollars. */
export function trailingYear(content: Buffer | string, source: string, series: string, asOf: string): number {
  const end = asOf.slice(0, 7);
  const months = parseCsv(content, source, ['date', series])
    .map((row) => ({ month: (row['date'] ?? '').slice(0, 7), value: Number(row[series]) }))
    .filter((row) => row.month <= end && Number.isFinite(row.value))
    .slice(-12);
  if (months.length !== 12 || months.at(-1)?.month !== end) throw new Error(`${source}: needs the 12 months to ${end}`);
  return months.reduce((total, row) => total + row.value, 0) * 1e6;
}

export async function readRetailSales(rawDir: string, asOf: string): Promise<number> {
  return trailingYear(await readFile(path.join(rawDir, 'macro', 'fred', 'RSAFS.csv')), 'RSAFS.csv', 'RSAFS', asOf);
}
