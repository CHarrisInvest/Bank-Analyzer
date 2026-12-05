/** IRS Statistics of Income county file and the FEMA National Risk Index county table. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCsv, type CsvRow } from '../io/csv';
import { findRawFiles } from '../io/lines';

export interface SoiCounty {
  returns: number;
  /** Dollars. */
  agi: number;
  taxableInterest: number;
  ordinaryDividends: number;
  netCapitalGains: number;
  iraDistributions: number;
  pensionsAnnuities: number;
  /** Returns and adjusted gross income in the top income class. */
  returnsHigh: number;
  agiHigh: number;
}

const SOI_AMOUNTS = {
  agi: 'A00100',
  taxableInterest: 'A00300',
  ordinaryDividends: 'A00600',
  netCapitalGains: 'A01000',
  iraDistributions: 'A01400',
  pensionsAnnuities: 'A01700',
} as const;
export const SOI_COLUMNS = ['STATEFIPS', 'COUNTYFIPS', 'agi_stub', 'N1', ...Object.values(SOI_AMOUNTS)] as const;

/** Sum the income classes of each county. Amounts in the file are $ thousands. */
export function aggregateSoi(rows: readonly CsvRow[], highStub: number): Map<string, SoiCounty> {
  const out = new Map<string, SoiCounty>();
  for (const row of rows) {
    const county = (row['COUNTYFIPS'] ?? '').padStart(3, '0');
    if (county === '000') continue; // state total
    const fips = (row['STATEFIPS'] ?? '').padStart(2, '0') + county;
    let entry = out.get(fips);
    if (!entry) {
      entry = { returns: 0, agi: 0, taxableInterest: 0, ordinaryDividends: 0, netCapitalGains: 0, iraDistributions: 0, pensionsAnnuities: 0, returnsHigh: 0, agiHigh: 0 };
      out.set(fips, entry);
    }
    const returns = Number(row['N1']);
    entry.returns += returns;
    for (const [key, column] of Object.entries(SOI_AMOUNTS) as [keyof typeof SOI_AMOUNTS, string][]) entry[key] += Number(row[column]) * 1000;
    if (Number(row['agi_stub']) === highStub) {
      entry.returnsHigh += returns;
      entry.agiHigh += Number(row['A00100']) * 1000;
    }
  }
  return out;
}

export async function readSoi(rawDir: string, highStub: number): Promise<{ rows: Map<string, SoiCounty>; year: number }> {
  const file = (await findRawFiles(rawDir, 'irs', /^\d{2}incyallagi\.csv$/i)).at(-1) ?? '';
  const name = path.basename(file);
  return { rows: aggregateSoi(parseCsv(await readFile(file), name, SOI_COLUMNS), highStub), year: 2000 + Number(name.slice(0, 2)) };
}

/** Hazards the game models (04_macro_economy.md §5), by National Risk Index field prefix. */
export const HAZARDS = [
  { code: 'HRCN', key: 'hurricane', label: 'hurricane' },
  { code: 'CFLD', key: 'coastalFlood', label: 'coastal flooding' },
  { code: 'IFLD', key: 'inlandFlood', label: 'inland flooding' },
  { code: 'TRND', key: 'tornado', label: 'tornado' },
  { code: 'HAIL', key: 'hail', label: 'hail' },
  { code: 'WFIR', key: 'wildfire', label: 'wildfire' },
  { code: 'ERQK', key: 'earthquake', label: 'earthquake' },
  { code: 'WNTW', key: 'winterWeather', label: 'winter weather' },
] as const;

export interface NriCounty {
  population: number;
  /** Dollars. */
  buildingValue: number;
  /** Composite scores, 0-100; NaN where the index does not score the area (territories). */
  riskScore: number;
  socialVulnerability: number;
  communityResilience: number;
  /** Expected annual loss from all hazards, dollars. */
  expectedAnnualLoss: number;
  /** By `HAZARDS`: expected annual loss in dollars and events per year; NaN where the hazard is not rated. */
  hazardLoss: number[];
  hazardFrequency: number[];
}

export const NRI_COLUMNS = [
  'STCOFIPS', 'POPULATION', 'BUILDVALUE', 'RISK_SCORE', 'SOVI_SCORE', 'RESL_SCORE', 'EAL_VALT',
  ...HAZARDS.flatMap((hazard) => [`${hazard.code}_EALT`, `${hazard.code}_AFREQ`]),
] as const;

export function parseNri(rows: readonly CsvRow[]): Map<string, NriCounty> {
  const number = (row: CsvRow, column: string) => (row[column] === undefined || row[column] === '' ? Number.NaN : Number(row[column]));
  return new Map(
    rows.map((row) => [
      (row['STCOFIPS'] ?? '').padStart(5, '0'),
      {
        population: number(row, 'POPULATION'),
        buildingValue: number(row, 'BUILDVALUE'),
        riskScore: number(row, 'RISK_SCORE'),
        socialVulnerability: number(row, 'SOVI_SCORE'),
        communityResilience: number(row, 'RESL_SCORE'),
        expectedAnnualLoss: number(row, 'EAL_VALT'),
        hazardLoss: HAZARDS.map((hazard) => number(row, `${hazard.code}_EALT`)),
        hazardFrequency: HAZARDS.map((hazard) => number(row, `${hazard.code}_AFREQ`)),
      },
    ]),
  );
}

export async function readNri(rawDir: string): Promise<Map<string, NriCounty>> {
  const file = (await findRawFiles(rawDir, 'fema', /^NRI_Table_Counties.*\.csv$/i)).at(-1) ?? '';
  return parseNri(parseCsv(await readFile(file), path.basename(file), NRI_COLUMNS));
}
