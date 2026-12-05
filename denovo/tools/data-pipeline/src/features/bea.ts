import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { readZipEntry } from '../io/zip';

/** Selected lines of one BEA regional table. */
export interface BeaTable {
  years: number[];
  /** Area code (GeoFIPS) -> line code -> one value per year in the file's units; NaN where not published. */
  areas: Map<string, Map<number, Float64Array>>;
}

/** "(L)" is an amount under $50,000; "(D)" withheld, "(NA)" and "(NM)" not available. */
function cell(text: string | undefined): number {
  if (text === undefined) return Number.NaN;
  if (text === '(L)') return 0;
  return text === '' || text.startsWith('(') ? Number.NaN : Number(text);
}

/**
 * Parse a BEA regional CSV (CAINC1, CAINC4, CAGDP2, SARPP, MARPP): one row per area and line,
 * one column per year. Only `lines` and years from `fromYear` are kept. Footer notes are skipped.
 */
export function parseBeaCsv(content: Buffer | string, source: string, lines: readonly number[], fromYear = 0): BeaTable {
  const wanted = new Set(lines);
  const table: BeaTable = { years: [], areas: new Map() };
  const yearColumns: number[] = [];
  let lineColumn = -1;
  parse(content, {
    bom: true,
    trim: true,
    skip_empty_lines: true,
    relax_column_count: true,
    relax_quotes: true,
    on_record: (record: string[]) => {
      if (lineColumn === -1) {
        lineColumn = record.indexOf('LineCode');
        if (record[0] !== 'GeoFIPS' || lineColumn === -1) throw new Error(`${source}: not a BEA regional table`);
        record.forEach((name, index) => {
          if (/^\d{4}$/.test(name) && Number(name) >= fromYear) {
            yearColumns.push(index);
            table.years.push(Number(name));
          }
        });
        return null;
      }
      const code = record[0] ?? '';
      const line = Number(record[lineColumn]);
      if (!/^\d{5}$/.test(code) || !wanted.has(line)) return null;
      const values = new Float64Array(yearColumns.length);
      yearColumns.forEach((column, i) => {
        values[i] = cell(record[column]);
      });
      let area = table.areas.get(code);
      if (!area) table.areas.set(code, (area = new Map()));
      area.set(line, values);
      return null;
    },
  });
  if (table.years.length === 0) throw new Error(`${source}: no year columns from ${fromYear}`);
  return table;
}

/** Value of one area, line and year; NaN when absent. */
export function beaValue(table: BeaTable, area: string, line: number, year: number): number {
  const index = table.years.indexOf(year);
  return index === -1 ? Number.NaN : (table.areas.get(area)?.get(line)?.[index] ?? Number.NaN);
}

export function requireBeaYear(table: BeaTable, year: number, source: string): void {
  if (!table.years.includes(year)) throw new Error(`${source}: year ${year} is not in the file (${table.years[0]}-${table.years.at(-1)})`);
}

/** BEA line codes used by the county features stage. */
export const BEA_LINES = {
  income: { personalIncome: 1, population: 2 },
  components: { farmIncome: 12, netEarnings: 45, dividendsInterestRent: 46, transferReceipts: 47, wagesAndSalaries: 50, proprietorsIncome: 70 },
  gdpTotal: 1,
  /** Sectors that add up to the all-industry total. */
  gdpSectors: [
    { key: 'Agriculture', line: 3, label: 'agriculture, forestry, fishing and hunting' },
    { key: 'Mining', line: 6, label: 'mining, quarrying, oil and gas' },
    { key: 'Utilities', line: 10, label: 'utilities' },
    { key: 'Construction', line: 11, label: 'construction' },
    { key: 'Manufacturing', line: 12, label: 'manufacturing' },
    { key: 'Wholesale', line: 34, label: 'wholesale trade' },
    { key: 'Retail', line: 35, label: 'retail trade' },
    { key: 'Transportation', line: 36, label: 'transportation and warehousing' },
    { key: 'Information', line: 45, label: 'information' },
    { key: 'Finance', line: 51, label: 'finance and insurance' },
    { key: 'RealEstate', line: 56, label: 'real estate, rental and leasing' },
    { key: 'Professional', line: 59, label: 'professional and business services' },
    { key: 'EducationHealth', line: 68, label: 'education, health care and social assistance' },
    { key: 'Leisure', line: 75, label: 'arts, entertainment, recreation, accommodation and food services' },
    { key: 'OtherServices', line: 82, label: 'other services' },
    { key: 'Government', line: 83, label: 'government and government enterprises' },
  ],
  rpp: { all: 1, housing: 3 },
} as const;

export interface BeaInputs {
  income: BeaTable;
  components: BeaTable;
  gdp: BeaTable;
  rppState: BeaTable;
  rppMetro: BeaTable;
}

export async function readBea(rawDir: string, fromYear: number): Promise<BeaInputs> {
  const read = async (zip: string, entry: RegExp, lines: readonly number[], from: number) => {
    const file = path.join(rawDir, 'bea', zip);
    return parseBeaCsv(await readZipEntry(file, entry), zip, lines, from);
  };
  const [income, components, gdp, rppState, rppMetro] = await Promise.all([
    read('CAINC1.zip', /CAINC1__ALL_AREAS_.*\.csv$/i, Object.values(BEA_LINES.income), fromYear),
    read('CAINC4.zip', /CAINC4__ALL_AREAS_.*\.csv$/i, Object.values(BEA_LINES.components), fromYear),
    read('CAGDP2.zip', /CAGDP2__ALL_AREAS_.*\.csv$/i, [BEA_LINES.gdpTotal, ...BEA_LINES.gdpSectors.map((s) => s.line)], fromYear),
    read('SARPP.zip', /SARPP_STATE_.*\.csv$/i, Object.values(BEA_LINES.rpp), 0),
    read('MARPP.zip', /MARPP_MSA_.*\.csv$/i, Object.values(BEA_LINES.rpp), 0),
  ]);
  return { income, components, gdp, rppState, rppMetro };
}
