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
