import readXlsxFile from 'read-excel-file/node';
import path from 'node:path';

export interface DelineationRow {
  fips: string;
  cbsaCode: string;
  cbsaTitle: string;
  type: 'metro' | 'micro';
  divisionCode: string | null;
  divisionTitle: string | null;
  csaCode: string | null;
  csaTitle: string | null;
  central: boolean;
}

const COLUMNS = [
  'CBSA Code',
  'Metropolitan Division Code',
  'CSA Code',
  'CBSA Title',
  'Metropolitan/Micropolitan Statistical Area',
  'Metropolitan Division Title',
  'CSA Title',
  'County/County Equivalent',
  'State Name',
  'FIPS State Code',
  'FIPS County Code',
  'Central/Outlying County',
] as const;

const cell = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value).trim());

/** Rows of the first worksheet, whichever shape the reader returns. */
async function readFirstSheet(file: string): Promise<unknown[][]> {
  const result = (await readXlsxFile(file)) as unknown;
  if (Array.isArray(result) && result.length > 0 && !Array.isArray(result[0])) {
    const sheet = result[0] as { data?: unknown[][] };
    if (!sheet.data) throw new Error(`${file}: worksheet has no rows`);
    return sheet.data;
  }
  return result as unknown[][];
}

/** Parse rows of the OMB July 2023 delineation file (list1): one row per county in a CBSA. */
export function parseDelineationRows(rows: readonly (readonly unknown[])[]): DelineationRow[] {
  const headerIndex = rows.findIndex((row) => cell(row[0]) === COLUMNS[0]);
  const header = rows[headerIndex];
  if (!header) throw new Error('Delineation file: header row not found');
  COLUMNS.forEach((name, i) => {
    if (cell(header[i]) !== name) throw new Error(`Delineation file: expected column "${name}", found "${cell(header[i])}"`);
  });
  const out: DelineationRow[] = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const cbsaCode = cell(row[0]);
    if (!cbsaCode || !/^\d{5}$/.test(cbsaCode)) continue; // footnotes
    const kind = cell(row[4]);
    const state = cell(row[9]);
    const county = cell(row[10]);
    const cbsaTitle = cell(row[3]);
    if (!state || !county || !cbsaTitle) throw new Error(`Delineation file: incomplete row for CBSA ${cbsaCode}`);
    let type: 'metro' | 'micro';
    if (kind === 'Metropolitan Statistical Area') type = 'metro';
    else if (kind === 'Micropolitan Statistical Area') type = 'micro';
    else throw new Error(`Delineation file: unknown area type "${kind}" for CBSA ${cbsaCode}`);
    out.push({
      fips: state.padStart(2, '0') + county.padStart(3, '0'),
      cbsaCode,
      cbsaTitle,
      type,
      divisionCode: cell(row[1]),
      divisionTitle: cell(row[5]),
      csaCode: cell(row[2]),
      csaTitle: cell(row[6]),
      central: cell(row[11]) === 'Central',
    });
  }
  return out;
}

export async function readDelineation(rawDir: string): Promise<DelineationRow[]> {
  return parseDelineationRows(await readFirstSheet(path.join(rawDir, 'geo', 'list1_2023.xlsx')));
}
