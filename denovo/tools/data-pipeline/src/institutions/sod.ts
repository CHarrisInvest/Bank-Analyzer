import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { num, parseCsv, usDate, type CsvRow } from '../io/csv';
import { readZipEntry } from '../io/zip';

/** One Summary of Deposits office, with its institution's attributes repeated on each row. */
export interface SodBranch {
  uninum: number;
  cert: number;
  rssd: number;
  /** 0 when the bank has no holding company. */
  hcRssd: number;
  bankName: string;
  hcName: string;
  hcState: string;
  main: boolean;
  serviceType: number;
  /** STCNTYBR zero-padded to five digits. */
  countyFips: string;
  lat: number | null;
  lon: number | null;
  established: string;
  /** Office deposits, $ thousands. */
  deposits: number;
  metro: boolean;
  micro: boolean;
  /** CBSA code when the office is in a metropolitan area, else null. */
  msaCode: string | null;
  bkClass: string;
  regulator: string;
  charter: string;
  specGroup: number;
  communityBank: boolean;
  deNovo: boolean;
  /** Institution totals, $ thousands. Null when the file leaves them blank (insured branches of foreign banks). */
  assets: number | null;
  /** Total deposits of all offices as reported on the main-office row. */
  totalDeposits: number | null;
  hqCity: string;
  hqState: string;
}

const COLUMNS = [
  'UNINUMBR', 'CERT', 'RSSDID', 'RSSDHCR', 'NAMEFULL', 'NAMEHCR', 'STALPHCR', 'BKMO', 'BRSERTYP', 'STCNTYBR',
  'SIMS_LATITUDE', 'SIMS_LONGITUDE', 'SIMS_ESTABLISHED_DATE', 'DEPSUMBR', 'METROBR', 'MICROBR', 'MSABR',
  'BKCLASS', 'REGAGNT', 'CHARTER', 'SPECGRP', 'CB', 'DENOVO', 'ASSET', 'DEPSUM', 'CITY', 'STALP',
] as const;

const optionalNumber = (text: string | undefined): number | null => {
  if (text === undefined || text === '') return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
};

export function parseSodRows(rows: readonly CsvRow[]): SodBranch[] {
  return rows.map((row) => {
    const where = `SOD office ${row['UNINUMBR'] ?? '?'}`;
    const msa = row['MSABR'] ?? '';
    return {
      uninum: num(row, 'UNINUMBR', where),
      cert: num(row, 'CERT', where),
      rssd: num(row, 'RSSDID', where),
      hcRssd: optionalNumber(row['RSSDHCR']) ?? 0,
      bankName: row['NAMEFULL'] ?? '',
      hcName: row['NAMEHCR'] ?? '',
      hcState: row['STALPHCR'] ?? '',
      main: row['BKMO'] === '1',
      serviceType: num(row, 'BRSERTYP', where),
      countyFips: String(num(row, 'STCNTYBR', where)).padStart(5, '0'),
      lat: optionalNumber(row['SIMS_LATITUDE']),
      lon: optionalNumber(row['SIMS_LONGITUDE']),
      established: usDate(row['SIMS_ESTABLISHED_DATE'] ?? '', where),
      deposits: num(row, 'DEPSUMBR', where),
      metro: row['METROBR'] === '1',
      micro: row['MICROBR'] === '1',
      msaCode: msa === '' || msa === '0' ? null : msa.padStart(5, '0'),
      bkClass: row['BKCLASS'] ?? '',
      regulator: row['REGAGNT'] ?? '',
      charter: row['CHARTER'] ?? '',
      specGroup: num(row, 'SPECGRP', where),
      communityBank: row['CB'] === '1',
      deNovo: row['DENOVO'] === '1',
      assets: optionalNumber(row['ASSET']),
      totalDeposits: optionalNumber(row['DEPSUM']),
      hqCity: row['CITY'] ?? '',
      hqState: row['STALP'] ?? '',
    };
  });
}

export async function readSod(rawDir: string): Promise<SodBranch[]> {
  const zip = path.join(rawDir, 'sod', 'FDIC_SOD_2026_branches.zip');
  let content: Buffer;
  try {
    content = await readZipEntry(zip, /(^|\/)FDIC_SOD_2026_branches\.csv$/i);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    content = await readFile(path.join(rawDir, 'sod', 'FDIC_SOD_2026_branches.csv'));
  }
  return parseSodRows(parseCsv(content, 'FDIC_SOD_2026_branches.csv', COLUMNS));
}

/** The file of an earlier year lacks the community bank flag, which only the game's own year needs. */
const HISTORY_COLUMNS = COLUMNS.filter((column) => column !== 'CB');

/** Text without the byte-order mark some downloads start with. */
const withoutMark = (text: string): string => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);

/**
 * Reads the FDIC's custom download, in which every field is wrapped in quotes and a quote inside
 * a field (an address such as 2770 George G. "Pat" Patterson Pkwy) is not escaped, so that a
 * CSV parser stops at the row. Rows are split on the quote-comma-quote between fields instead,
 * and a row that does not then have one field for each column stops the build.
 */
export function parseAllQuotedCsv(content: Buffer | string, source: string, keep: readonly string[]): CsvRow[] {
  const lines = withoutMark(typeof content === 'string' ? content : content.toString('utf8'))
    .split('\n')
    .map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line))
    .filter((line) => line !== '');
  const fields = (line: string, at: number): string[] => {
    if (!line.startsWith('"') || !line.endsWith('"')) throw new Error(`${source}: line ${at + 1} is not a row of quoted fields`);
    return line.slice(1, -1).split('","');
  };
  const header = fields(lines[0] ?? '', 0);
  const positions = keep.map((name) => {
    const position = header.indexOf(name);
    if (position < 0) throw new Error(`${source}: column ${name} not found`);
    return position;
  });
  return lines.slice(1).map((line, i) => {
    const row = fields(line, i + 1);
    if (row.length !== header.length) throw new Error(`${source}: line ${i + 2} has ${row.length} fields, the header ${header.length}`);
    const out: CsvRow = {};
    keep.forEach((name, k) => (out[name] = (row[positions[k] ?? 0] ?? '').trim()));
    return out;
  });
}

/** Names an earlier year's file may be supplied under in `data/raw/sod/`: the game file's naming, or the FDIC's custom download. */
export const sodHistoryNames = (year: number): readonly string[] => [`FDIC_SOD_${year}_branches.csv`, `SOD_CustomDownload_${year}_06_30.csv`];

/**
 * The Summary of Deposits of an earlier June 30 (REQUIRED_DATA_FILES.md item 41), or null when
 * it was not supplied. Same columns as the game's own file except the community bank flag, which
 * reads as false.
 */
export async function readSodYear(rawDir: string, year: number): Promise<SodBranch[] | null> {
  const [own] = sodHistoryNames(year);
  try {
    const zipped = await readZipEntry(path.join(rawDir, 'sod', `FDIC_SOD_${year}_branches.zip`), new RegExp(`(^|/)FDIC_SOD_${year}_branches[.]csv$`, 'i'));
    return parseSodRows(parseCsv(zipped, own ?? '', HISTORY_COLUMNS));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  for (const name of sodHistoryNames(year)) {
    let content: Buffer;
    try {
      content = await readFile(path.join(rawDir, 'sod', name));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      continue;
    }
    // The custom download quotes every field; the game file's own layout quotes only where it must.
    const allQuoted = withoutMark(content.subarray(0, 4).toString('utf8')).startsWith('"');
    return parseSodRows(allQuoted ? parseAllQuotedCsv(content, name, HISTORY_COLUMNS) : parseCsv(content, name, HISTORY_COLUMNS));
  }
  return null;
}
