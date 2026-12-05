/**
 * Census Bureau inputs: population estimates, ACS 5-year tables, County Business Patterns and
 * building permits. Each parser is keyed by the five-digit county code as the file gives it.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCsv } from '../io/csv';
import { findRawFiles, forEachLine } from '../io/lines';
import { openZipEntry } from '../io/zip';

// ---- Population estimates (co-est<vintage>-alldata.csv) ----

export interface PopulationEstimates {
  /** Estimate years, oldest first (July 1 of each year). */
  years: number[];
  rows: Map<string, { population: number[]; naturalChange: number[]; netMigration: number[] }>;
}

export function parsePopulationEstimates(content: Buffer | string, source: string): PopulationEstimates {
  const rows = parseCsv(content, source);
  const first = rows[0];
  if (!first) throw new Error(`${source}: no rows`);
  const years = Object.keys(first)
    .map((name) => /^POPESTIMATE(\d{4})$/.exec(name)?.[1])
    .filter((year): year is string => year !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
  if (years.length < 2) throw new Error(`${source}: expected POPESTIMATE<year> columns`);
  const series = (row: Record<string, string>, prefix: string) => years.map((year) => Number(row[`${prefix}${year}`]));
  const out: PopulationEstimates = { years, rows: new Map() };
  for (const row of rows) {
    if (row['SUMLEV'] !== '050') continue;
    out.rows.set(`${row['STATE'] ?? ''}${row['COUNTY'] ?? ''}`, {
      population: series(row, 'POPESTIMATE'),
      naturalChange: series(row, 'NATURALCHG'),
      netMigration: series(row, 'NETMIG'),
    });
  }
  return out;
}

export async function readPopulationEstimates(rawDir: string): Promise<PopulationEstimates> {
  const [file] = await findRawFiles(rawDir, 'census', /^co-est\d{4}-alldata\.csv$/i);
  // The file is Latin-1 (accented county names); only ASCII columns are read.
  return parsePopulationEstimates((await readFile(file ?? '')).toString('latin1'), path.basename(file ?? ''));
}

// ---- ACS 5-year table-based summary file ----

/** County code -> estimates by cell number (`B01001_E003` is index 3); NaN where the ACS gives no estimate. */
export type AcsTable = Map<string, Float64Array>;

export function parseAcsTable(text: string, source: string): AcsTable {
  const lines = text.split(/\r?\n/);
  const header = (lines[0] ?? '').split('|');
  if (header[0] !== 'GEO_ID') throw new Error(`${source}: not an ACS table-based file`);
  const cells = header.map((name) => {
    const match = /_E(\d{3})$/.exec(name);
    return match ? Number(match[1]) : -1;
  });
  const width = Math.max(...cells) + 1;
  const table: AcsTable = new Map();
  for (const line of lines.slice(1)) {
    if (line === '') continue;
    const parts = line.split('|');
    const geo = /^0500000US(\d{5})$/.exec(parts[0] ?? '');
    if (!geo?.[1]) continue;
    const values = new Float64Array(width).fill(Number.NaN);
    cells.forEach((cellNumber, column) => {
      if (cellNumber === -1) return;
      const text = parts[column] ?? '';
      const value = text === '' ? Number.NaN : Number(text);
      // Large negative values are the ACS codes for "no estimate" (too few sample cases and so on).
      values[cellNumber] = value <= -100000000 ? Number.NaN : value;
    });
    table.set(geo[1], values);
  }
  return table;
}

export interface AcsCounty {
  population: number;
  /** Persons under 18, 18-24, 25-34, 35-44, 45-54, 55-64, 65-74, 75 and over. */
  ageBands: number[];
  households: number;
  medianHouseholdIncome: number;
  occupiedUnits: number;
  ownerOccupied: number;
  medianHomeValue: number;
  /** Households with 0, 1, 2, 3 and 4 or more vehicles. */
  vehicles: number[];
  internetHouseholds: number;
  broadband: number;
  noInternet: number;
}

export const AGE_BANDS = ['Under18', '18to24', '25to34', '35to44', '45to54', '55to64', '65to74', '75Plus'] as const;
/** B01001 male cells for each band; the female cell is 24 higher. */
const AGE_CELLS: readonly (readonly number[])[] = [[3, 4, 5, 6], [7, 8, 9, 10], [11, 12], [13, 14], [15, 16], [17, 18, 19], [20, 21, 22], [23, 24, 25]];

export function combineAcs(tables: Record<'B01001' | 'B11001' | 'B19013' | 'B25003' | 'B25077' | 'B08201' | 'B28002', AcsTable>): Map<string, AcsCounty> {
  const out = new Map<string, AcsCounty>();
  const at = (table: AcsTable, fips: string, cellNumber: number) => table.get(fips)?.[cellNumber] ?? Number.NaN;
  for (const fips of tables.B01001.keys()) {
    out.set(fips, {
      population: at(tables.B01001, fips, 1),
      ageBands: AGE_CELLS.map((cells) => cells.reduce((sum, c) => sum + at(tables.B01001, fips, c) + at(tables.B01001, fips, c + 24), 0)),
      households: at(tables.B11001, fips, 1),
      medianHouseholdIncome: at(tables.B19013, fips, 1),
      occupiedUnits: at(tables.B25003, fips, 1),
      ownerOccupied: at(tables.B25003, fips, 2),
      medianHomeValue: at(tables.B25077, fips, 1),
      vehicles: [2, 3, 4, 5, 6].map((c) => at(tables.B08201, fips, c)),
      internetHouseholds: at(tables.B28002, fips, 1),
      broadband: at(tables.B28002, fips, 4),
      noInternet: at(tables.B28002, fips, 13),
    });
  }
  return out;
}

export async function readAcs(rawDir: string): Promise<Map<string, AcsCounty>> {
  const names = ['B01001', 'B11001', 'B19013', 'B25003', 'B25077', 'B08201', 'B28002'] as const;
  const tables = await Promise.all(
    names.map(async (name) => {
      const [file] = await findRawFiles(rawDir, 'census/acs', new RegExp(`^acs5y\\d{4}_county_${name}\\.txt$`, 'i'));
      return parseAcsTable(await readFile(file ?? '', 'utf8'), name);
    }),
  );
  const [B01001, B11001, B19013, B25003, B25077, B08201, B28002] = tables as [AcsTable, AcsTable, AcsTable, AcsTable, AcsTable, AcsTable, AcsTable];
  return combineAcs({ B01001, B11001, B19013, B25003, B25077, B08201, B28002 });
}

// ---- County Business Patterns ----

/** Two-digit NAICS sectors as County Business Patterns codes them ("31" = 31-33, "44" = 44-45, "48" = 48-49). */
export const CBP_SECTORS = [
  { code: '11', key: 'Agriculture', label: 'agriculture, forestry, fishing and hunting' },
  { code: '21', key: 'Mining', label: 'mining, quarrying, oil and gas' },
  { code: '22', key: 'Utilities', label: 'utilities' },
  { code: '23', key: 'Construction', label: 'construction' },
  { code: '31', key: 'Manufacturing', label: 'manufacturing' },
  { code: '42', key: 'Wholesale', label: 'wholesale trade' },
  { code: '44', key: 'Retail', label: 'retail trade' },
  { code: '48', key: 'Transportation', label: 'transportation and warehousing' },
  { code: '51', key: 'Information', label: 'information' },
  { code: '52', key: 'Finance', label: 'finance and insurance' },
  { code: '53', key: 'RealEstate', label: 'real estate, rental and leasing' },
  { code: '54', key: 'Professional', label: 'professional, scientific and technical services' },
  { code: '55', key: 'Management', label: 'management of companies' },
  { code: '56', key: 'Administrative', label: 'administrative, support and waste services' },
  { code: '61', key: 'Education', label: 'educational services' },
  { code: '62', key: 'Health', label: 'health care and social assistance' },
  { code: '71', key: 'Arts', label: 'arts, entertainment and recreation' },
  { code: '72', key: 'AccommodationFood', label: 'accommodation and food services' },
  { code: '81', key: 'OtherServices', label: 'other services' },
  { code: '99', key: 'Unclassified', label: 'industries not classified' },
] as const;

/** Employee size classes shipped; the file's 500-999 and 1,000+ classes are merged into the last. */
export const SIZE_CLASSES = [
  { key: '1to4', label: '1-4 employees' },
  { key: '5to9', label: '5-9 employees' },
  { key: '10to19', label: '10-19 employees' },
  { key: '20to49', label: '20-49 employees' },
  { key: '50to99', label: '50-99 employees' },
  { key: '100to249', label: '100-249 employees' },
  { key: '250to499', label: '250-499 employees' },
  { key: '500Plus', label: '500 or more employees' },
] as const;
const SIZE_COLUMNS = ['n<5', 'n5_9', 'n10_19', 'n20_49', 'n50_99', 'n100_249', 'n250_499', 'n500_999', 'n1000'] as const;

export interface CbpCounty {
  establishments: number;
  /** Mid-March employees. */
  employment: number;
  /** Annual payroll, $ thousands. */
  payroll: number;
  /** Establishments by `SIZE_CLASSES`, withheld classes filled in (see `fillSizeClasses`). */
  sizes: number[];
  /** Establishments by `CBP_SECTORS`. */
  sectors: number[];
}

/**
 * The file withholds a size class holding fewer than three establishments. Hand the establishments
 * not accounted for to the withheld classes, smallest class first, at most two each; anything
 * still left over goes to the smallest withheld class (or the smallest class if none is withheld).
 */
export function fillSizeClasses(establishments: number, classes: readonly number[]): number[] {
  const filled = classes.map((value) => (Number.isFinite(value) ? value : 0));
  const withheld = classes.flatMap((value, index) => (Number.isFinite(value) ? [] : [index]));
  let left = establishments - filled.reduce((sum, value) => sum + value, 0);
  for (const index of withheld) {
    const take = Math.max(0, Math.min(2, left));
    filled[index] = take;
    left -= take;
  }
  if (left > 0) filled[withheld[0] ?? 0] = (filled[withheld[0] ?? 0] ?? 0) + left;
  return filled;
}

/** Feed lines of `cbp<yy>co.txt`; keeps the all-industry and two-digit sector rows. */
export function createCbpReader(): { line(text: string): void; result(): Map<string, CbpCounty> } {
  const out = new Map<string, CbpCounty>();
  const sectorIndex = new Map<string, number>(CBP_SECTORS.map((sector, index) => [sector.code, index]));
  let columns: Map<string, number> | null = null;
  const unquote = (text: string | undefined) => (text ?? '').replace(/^"|"$/g, '');
  return {
    line(text) {
      if (text === '') return;
      const parts = text.split(',');
      if (!columns) {
        columns = new Map(parts.map((name, index) => [unquote(name).toLowerCase(), index]));
        for (const name of ['fipstate', 'fipscty', 'naics', 'emp', 'ap', 'est', ...SIZE_COLUMNS]) {
          if (!columns.has(name)) throw new Error(`County Business Patterns: column ${name} not found`);
        }
        return;
      }
      const field = (name: string) => unquote(parts[columns?.get(name) ?? -1]);
      const naics = field('naics');
      const sector = /^(\d\d)----$/.exec(naics)?.[1];
      if (naics !== '------' && sector === undefined) return;
      const county = field('fipscty');
      if (county === '999') return; // statewide establishments with no county
      const fips = field('fipstate') + county;
      let row = out.get(fips);
      if (!row) out.set(fips, (row = { establishments: 0, employment: 0, payroll: 0, sizes: [], sectors: CBP_SECTORS.map(() => 0) }));
      const establishments = Number(field('est'));
      if (sector !== undefined) {
        const index = sectorIndex.get(sector);
        if (index === undefined) throw new Error(`County Business Patterns: unknown sector ${sector}`);
        row.sectors[index] = establishments;
        return;
      }
      row.establishments = establishments;
      row.employment = Number(field('emp'));
      row.payroll = Number(field('ap'));
      const raw = SIZE_COLUMNS.map((name) => {
        const value = field(name);
        return value === 'N' ? Number.NaN : Number(value);
      });
      const filled = fillSizeClasses(establishments, raw);
      row.sizes = [...filled.slice(0, 7), (filled[7] ?? 0) + (filled[8] ?? 0)];
    },
    result: () => out,
  };
}

export async function readCbp(rawDir: string): Promise<{ rows: Map<string, CbpCounty>; year: number }> {
  const file = (await findRawFiles(rawDir, 'census', /^cbp\d{2}co\.zip$/i)).at(-1) ?? '';
  const reader = createCbpReader();
  await forEachLine(await openZipEntry(file, /cbp\d{2}co\.txt$/i), (line) => reader.line(line));
  return { rows: reader.result(), year: 2000 + Number(/cbp(\d{2})co/i.exec(path.basename(file))?.[1]) };
}

// ---- Building permits ----

export interface PermitCounty {
  unitsSingle: number;
  /** Units in buildings of two or more. */
  unitsMulti: number;
  /** Construction value of all permitted units, dollars. */
  value: number;
}

/** Annual county file `co<yyyy>a.txt`: estimates with imputation (the first twelve data columns). */
export function parsePermits(text: string, source: string): Map<string, PermitCounty> {
  const out = new Map<string, PermitCounty>();
  for (const line of text.split(/\r?\n/)) {
    if (!/^\d{4}/.test(line)) continue;
    const parts = line.split(',');
    // The county name may itself contain a comma; the 24 numeric columns are counted from the end.
    const data = parts.slice(-24).map(Number);
    if (parts.length < 30 || data.some((value) => !Number.isFinite(value))) throw new Error(`${source}: bad row "${line.slice(0, 60)}"`);
    const [, units1, value1, , units2, value2, , units34, value34, , units5, value5] = data as [number, number, number, number, number, number, number, number, number, number, number, number];
    out.set(`${parts[1] ?? ''}${parts[2] ?? ''}`, {
      unitsSingle: units1,
      unitsMulti: units2 + units34 + units5,
      value: value1 + value2 + value34 + value5,
    });
  }
  if (out.size === 0) throw new Error(`${source}: no county rows`);
  return out;
}

/** Year -> county -> permits, for every annual file supplied. */
export async function readPermits(rawDir: string): Promise<Map<number, Map<string, PermitCounty>>> {
  const out = new Map<number, Map<string, PermitCounty>>();
  for (const file of await findRawFiles(rawDir, 'census/bps', /^co\d{4}a\.txt$/i)) {
    const year = Number(/co(\d{4})a/i.exec(path.basename(file))?.[1]);
    out.set(year, parsePermits((await readFile(file)).toString('latin1'), path.basename(file)));
  }
  return out;
}
