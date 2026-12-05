import { parse } from 'csv-parse/sync';

export type CsvRow = Record<string, string>;

/**
 * Parse a CSV with a header row. `keep` limits each record to the named columns (the rest is
 * discarded while parsing, which matters for the wide NIC files). A leading '#' on the header is
 * dropped. Throws if a requested column is absent.
 */
export function parseCsv(content: Buffer | string, source: string, keep?: readonly string[]): CsvRow[] {
  let header: string[] = [];
  const rows = parse(content, {
    bom: true,
    trim: true,
    skip_empty_lines: true,
    columns: (names: string[]) => {
      header = names.map((name) => name.replace(/^#/, '').trim());
      for (const name of keep ?? []) {
        if (!header.includes(name)) throw new Error(`${source}: column ${name} not found`);
      }
      return header;
    },
    on_record: (record: CsvRow) => {
      if (!keep) return record;
      const out: CsvRow = {};
      for (const name of keep) out[name] = record[name] ?? '';
      return out;
    },
  }) as CsvRow[];
  return rows;
}

/** Strict number parse for a required numeric field. */
export function num(row: CsvRow, column: string, source: string): number {
  const text = row[column];
  const value = text === undefined || text === '' ? Number.NaN : Number(text);
  if (!Number.isFinite(value)) throw new Error(`${source}: ${column} is not a number ("${text ?? ''}")`);
  return value;
}

/** MM/DD/YYYY -> YYYY-MM-DD. */
export function usDate(text: string, source: string): string {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!match) throw new Error(`${source}: bad date "${text}"`);
  return `${match[3]}-${(match[1] ?? '').padStart(2, '0')}-${(match[2] ?? '').padStart(2, '0')}`;
}
