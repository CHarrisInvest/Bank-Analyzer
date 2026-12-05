/** Readers for the NCUA quarterly call report files and the ZIP-to-county crosswalk. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCsv, type CsvRow } from '../io/csv';
import { findRawFiles } from '../io/lines';
import { readZipEntry } from '../io/zip';

export interface NcuaCreditUnion {
  /** Charter number. */
  cuNumber: number;
  /** 1 federal, 2 federally insured state-chartered, 3 not federally insured. */
  type: number;
  name: string;
  state: string;
  zip: string;
  /** State and county codes of the mailing address as NCUA records them; null when blank. */
  fips: string | null;
  membershipCode: string;
  /** Call report accounts by upper-case code (`ACCT_018`), dollars or counts. */
  accounts: Record<string, number>;
}

export interface NcuaOffice {
  cuNumber: number;
  main: boolean;
  /** Five-digit ZIP of the physical address, or '' when not given. */
  zip: string;
  state: string;
  countyName: string;
  domestic: boolean;
}

export interface NcuaData {
  creditUnions: NcuaCreditUnion[];
  offices: NcuaOffice[];
  /** Names the credit unions trade under, for the real-name check. */
  tradeNames: string[];
  /** Shares and members a year earlier, by charter number. */
  prior: Map<number, { shares: number; members: number }>;
}

/** Accounts read from the call report: file prefix -> codes. A code is taken from whichever file carries it. */
export const NCUA_ACCOUNTS = {
  assets: 'ACCT_010',
  shares: 'ACCT_018',
  loans: 'ACCT_025B',
  members: 'ACCT_083',
  potentialMembers: 'ACCT_084',
  memberBusinessLoans: 'ACCT_400A',
  shareDrafts: 'ACCT_902',
  shareCertificates: 'ACCT_908C',
  iraKeogh: 'ACCT_906C',
  usedVehicleLoans: 'ACCT_370',
  newVehicleLoans: 'ACCT_385',
  creditCardLoans: 'ACCT_396',
  firstMortgages: 'ACCT_703A',
  juniorLiens: 'ACCT_386A',
  otherRealEstate: 'ACCT_386B',
} as const;

const upperKeys = (row: CsvRow): CsvRow => Object.fromEntries(Object.entries(row).map(([key, value]) => [key.toUpperCase(), value]));
const zip5 = (text: string | undefined): string => /^\d{5}/.exec((text ?? '').trim())?.[0] ?? '';

/**
 * Collect the wanted accounts per charter number from the financial files. Header case varies
 * between files, so codes are matched in upper case. Throws when a code is in none of the files.
 */
export function collectAccounts(files: readonly (readonly CsvRow[])[], codes: readonly string[]): Map<number, Record<string, number>> {
  const out = new Map<number, Record<string, number>>();
  const found = new Set<string>();
  for (const rows of files) {
    const header = Object.keys(rows[0] ?? {}).map((key) => key.toUpperCase());
    const present = codes.filter((code) => header.includes(code) && !found.has(code));
    for (const code of present) found.add(code);
    if (present.length === 0) continue;
    for (const raw of rows) {
      const row = upperKeys(raw);
      const cuNumber = Number(row['CU_NUMBER']);
      if (!Number.isInteger(cuNumber)) continue;
      const entry = out.get(cuNumber) ?? {};
      for (const code of present) {
        const value = row[code] === undefined || row[code] === '' ? 0 : Number(row[code]);
        if (!Number.isFinite(value)) throw new Error(`NCUA call report: ${code} of credit union ${cuNumber} is not a number ("${row[code] ?? ''}")`);
        entry[code] = value;
      }
      out.set(cuNumber, entry);
    }
  }
  const missing = codes.filter((code) => !found.has(code));
  if (missing.length > 0) throw new Error(`NCUA call report: account(s) ${missing.join(', ')} not found in any financial file`);
  return out;
}

export function parseCreditUnions(foicu: readonly CsvRow[], accounts: ReadonlyMap<number, Record<string, number>>): NcuaCreditUnion[] {
  return foicu
    .map(upperKeys)
    .map((row): NcuaCreditUnion => {
      const cuNumber = Number(row['CU_NUMBER']);
      const type = Number(row['CU_TYPE']);
      if (!Number.isInteger(cuNumber) || !Number.isInteger(type)) throw new Error(`NCUA FOICU: bad row ${JSON.stringify(row).slice(0, 120)}`);
      const state = Number(row['STATE_CODE']);
      const county = Number(row['COUNTY_CODE']);
      return {
        cuNumber,
        type,
        name: (row['CU_NAME'] ?? '').trim(),
        state: (row['STATE'] ?? '').trim().toUpperCase(),
        zip: zip5(row['ZIP_CODE']),
        fips: state > 0 && county > 0 ? `${String(state).padStart(2, '0')}${String(county).padStart(3, '0')}` : null,
        membershipCode: (row['TOM_CODE'] ?? '').trim(),
        accounts: accounts.get(cuNumber) ?? {},
      };
    })
    .sort((a, b) => a.cuNumber - b.cuNumber);
}

export function parseOffices(rows: readonly CsvRow[]): NcuaOffice[] {
  return rows.map(upperKeys).map((row) => ({
    cuNumber: Number(row['CU_NUMBER']),
    main: (row['MAINOFFICE'] ?? '').trim().toLowerCase() === 'yes',
    zip: zip5(row['PHYSICALADDRESSPOSTALCODE']),
    state: (row['PHYSICALADDRESSSTATECODE'] ?? '').trim().toUpperCase(),
    countyName: (row['PHYSICALADDRESSCOUNTYNAME2'] ?? '').trim(),
    domestic: (row['PHYSICALADDRESSCOUNTRY'] ?? '').trim() === 'United States',
  }));
}

export async function readNcua(rawDir: string, asOfMonth: string): Promise<NcuaData> {
  const [year, month] = asOfMonth.split('-');
  const current = path.join(rawDir, 'ncua', `call-report-data-${year}-${month}.zip`);
  const earlier = path.join(rawDir, 'ncua', `call-report-data-${Number(year) - 1}-${month}.zip`);
  const entry = async (zip: string, name: string) => {
    try {
      return parseCsv(await readZipEntry(zip, new RegExp(`(^|/)${name.replace(/[.]/g, '\\.')}$`, 'i')), `${path.basename(zip)}:${name}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(`Missing raw file: data/raw/ncua/${path.basename(zip)}`, { cause: error });
      throw error;
    }
  };
  const codes = Object.values(NCUA_ACCOUNTS);
  const financial = await Promise.all(['FS220.txt', 'FS220A.txt', 'FS220B.txt', 'FS220L.txt'].map((name) => entry(current, name)));
  const priorAccounts = collectAccounts([await entry(earlier, 'FS220.txt')], [NCUA_ACCOUNTS.shares, NCUA_ACCOUNTS.members]);
  const trade = await entry(current, 'TradeNames.txt');
  return {
    creditUnions: parseCreditUnions(await entry(current, 'FOICU.txt'), collectAccounts(financial, codes)),
    offices: parseOffices(await entry(current, 'Credit Union Branch Information.txt')),
    tradeNames: trade.map(upperKeys).map((row) => (row['TRADENAME'] ?? '').trim()).filter(Boolean),
    prior: new Map([...priorAccounts].map(([cu, a]) => [cu, { shares: a[NCUA_ACCOUNTS.shares] ?? 0, members: a[NCUA_ACCOUNTS.members] ?? 0 }])),
  };
}

export interface ZipCounty {
  fips: string;
  /** Share of the ZIP's business addresses in the county. */
  business: number;
  total: number;
}

export function parseZipCounties(rows: readonly CsvRow[]): Map<string, ZipCounty[]> {
  const out = new Map<string, ZipCounty[]>();
  for (const row of rows) {
    const zip = (row['ZIP'] ?? '').padStart(5, '0');
    const entry = { fips: (row['COUNTY'] ?? '').padStart(5, '0'), business: Number(row['BUS_RATIO']), total: Number(row['TOT_RATIO']) };
    if (!/^\d{5}$/.test(zip) || !/^\d{5}$/.test(entry.fips)) throw new Error(`ZIP-county crosswalk: bad row ${JSON.stringify(row)}`);
    const list = out.get(zip);
    if (list) list.push(entry);
    else out.set(zip, [entry]);
  }
  return out;
}

export async function readZipCounties(rawDir: string): Promise<Map<string, ZipCounty[]>> {
  const file = (await findRawFiles(rawDir, 'geo', /^HUD_ZIP_COUNTY_\d{4}Q[1-4]\.csv$/i)).at(-1) ?? '';
  return parseZipCounties(parseCsv(await readFile(file), path.basename(file), ['ZIP', 'COUNTY', 'BUS_RATIO', 'TOT_RATIO']));
}

/** State abbreviation (or "All") -> share of households without a bank account, latest survey year. */
export function parseUnbanked(rows: readonly CsvRow[], source: string): { year: number; rates: Map<string, number> } {
  const years = Object.keys(rows[0] ?? {}).flatMap((key) => /^unbanked_pct_(\d{4})$/.exec(key)?.[1] ?? []).map(Number);
  const year = Math.max(...years);
  if (!Number.isFinite(year)) throw new Error(`${source}: no unbanked_pct_<year> column`);
  const rates = new Map<string, number>();
  for (const row of rows) {
    const value = Number(row[`unbanked_pct_${year}`]);
    if (!row['geography'] || !Number.isFinite(value) || value < 0 || value > 100) throw new Error(`${source}: bad row ${JSON.stringify(row)}`);
    rates.set(row['geography'], value / 100);
  }
  if (!rates.has('All')) throw new Error(`${source}: no national ("All") row`);
  return { year, rates };
}

export async function readUnbanked(rawDir: string): Promise<{ year: number; rates: Map<string, number> }> {
  const file = (await findRawFiles(rawDir, 'fdic', /^fdic_unbanked_rate_by_state_.*\.csv$/i)).at(-1) ?? '';
  return parseUnbanked(parseCsv(await readFile(file), path.basename(file)), path.basename(file));
}
