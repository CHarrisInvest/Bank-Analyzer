import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCsv, type CsvRow } from '../io/csv';

export interface ListingRow {
  /** SEC CIK, used only to report rows that match nothing. */
  cik: string;
  /** RSSD of the filer (holding company or bank), when known. */
  rssd: number | null;
  /** FDIC certificates of the filer's banks. */
  certs: number[];
  exchange: 'NYSE' | 'NASDAQ' | 'TXSE' | 'OTC' | null;
  /** The filer has since been acquired (screener status). */
  acquired: boolean;
}

const EXCHANGES = ['NYSE', 'NASDAQ', 'TXSE', 'OTC'] as const;

export function parseListingRows(rows: readonly CsvRow[]): ListingRow[] {
  return rows.map((row) => {
    const exchange = (row['exchange'] ?? '').toUpperCase();
    if (exchange !== '' && !(EXCHANGES as readonly string[]).includes(exchange)) {
      throw new Error(`public_banks_listing.csv: unknown exchange "${row['exchange']}" for CIK ${row['cik']}`);
    }
    const rssd = Number(row['rssd']);
    return {
      cik: row['cik'] ?? '',
      rssd: row['rssd'] !== '' && Number.isInteger(rssd) ? rssd : null,
      certs: (row['certs'] ?? '').split(/\s+/).filter(Boolean).map(Number).filter(Number.isInteger),
      exchange: exchange === '' ? null : (exchange as ListingRow['exchange']),
      acquired: (row['status'] ?? '').toLowerCase() === 'acquired',
    };
  });
}

/** The listing snapshot is optional (#16): without it every institution is treated as private. */
export async function readListing(rawDir: string): Promise<ListingRow[]> {
  let content: Buffer;
  try {
    content = await readFile(path.join(rawDir, 'market', 'public_banks_listing.csv'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  return parseListingRows(parseCsv(content, 'public_banks_listing.csv', ['cik', 'rssd', 'certs', 'exchange', 'status']));
}
