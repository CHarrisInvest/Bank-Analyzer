import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCsv, type CsvRow } from '../io/csv';

export interface FdicInstitution {
  cert: number;
  name: string;
  mutual: boolean;
  sCorp: boolean;
  trustPowers: boolean;
  /** Date the institution was established, YYYY-MM-DD, when given. */
  established: string | null;
}

const COLUMNS = ['CERT', 'NAME', 'MUTUAL', 'SUBCHAPS', 'TRUST', 'ESTYMD'] as const;

export function parseFdicRows(rows: readonly CsvRow[]): Map<number, FdicInstitution> {
  const out = new Map<number, FdicInstitution>();
  for (const row of rows) {
    const cert = Number(row['CERT']);
    if (!Number.isInteger(cert)) continue;
    const date = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(row['ESTYMD'] ?? '');
    out.set(cert, {
      cert,
      name: row['NAME'] ?? '',
      mutual: row['MUTUAL'] === '1',
      sCorp: row['SUBCHAPS'] === '1',
      // TRUST "00" = no trust powers granted.
      trustPowers: (row['TRUST'] ?? '') !== '' && Number(row['TRUST']) !== 0,
      established: date ? `${date[3]}-${(date[1] ?? '').padStart(2, '0')}-${(date[2] ?? '').padStart(2, '0')}` : null,
    });
  }
  return out;
}

export async function readFdicInstitutions(rawDir: string): Promise<Map<number, FdicInstitution>> {
  const dir = path.join(rawDir, 'fdic');
  const names = (await readdir(dir)).filter((n) => /^(fdic_institutions_all_asof_\d{8}|institutions)\.csv$/i.test(n)).sort();
  const name = names.at(-1);
  if (!name) throw new Error('data/raw/fdic: FDIC institutions file not found');
  return parseFdicRows(parseCsv(await readFile(path.join(dir, name)), name, COLUMNS));
}
