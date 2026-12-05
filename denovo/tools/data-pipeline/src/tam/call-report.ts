/**
 * Call report line items by bank, read through `mappings/call-report-mdrm.json`
 * (02_data_pipeline.md §6). Amounts in the bulk files are thousands of dollars; everything
 * returned here is dollars.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { findRawFiles } from '../io/lines';
import { listZipEntries, readZipEntry } from '../io/zip';

const mdrm = z.string().regex(/^[A-Z]{4}[A-Z0-9]{4}$/);
/**
 * A line item: one or more ways of reading it, tried in order. Each way is a list of codes that
 * are added up; the first way with any code filled in by the bank is used. Forms differ: the
 * largest banks split a line that small banks report as one figure.
 */
const itemSchema = z.array(z.array(mdrm).min(1)).min(1);
export type CallItem = z.infer<typeof itemSchema>;

export const callReportMappingSchema = z.strictObject({
  schemaVersion: z.literal(1),
  sections: z.record(
    z.string(),
    z.strictObject({
      /** Schedule name as in the bulk file names, for example `RCCI`. */
      schedule: z.string().regex(/^[A-Z]+$/),
      title: z.string().min(1),
      /** What the cells hold: thousands of dollars (the default) or plain numbers such as counts and yes/no answers. */
      unit: z.enum(['thousands', 'units']).optional(),
      items: z.record(z.string(), itemSchema),
    }),
  ),
});
export type CallReportMapping = z.infer<typeof callReportMappingSchema>;

export async function loadCallReportMapping(): Promise<CallReportMapping> {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'mappings', 'call-report-mdrm.json');
  return callReportMappingSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}

/** Codes a bank filled in, by RSSD id. A blank cell is absent, a reported zero is 0. */
export type CallCells = Map<number, Map<string, number>>;

/**
 * Read the wanted codes from one tab-delimited bulk schedule (codes on line 1, descriptions on
 * line 2) into `cells`. Returns the wanted codes the file carries.
 */
export function parseSchedule(text: string, wanted: ReadonlySet<string>, cells: CallCells): string[] {
  const lines = text.split(/\r?\n/);
  const header = (lines[0] ?? '').split('\t').map((cell) => cell.replace(/"/g, '').trim());
  const id = header.indexOf('IDRSSD');
  if (id === -1) return [];
  const columns = header.flatMap((code, at) => (wanted.has(code) ? [{ code, at }] : []));
  for (const line of lines.slice(2)) {
    if (line.trim() === '') continue;
    const row = line.split('\t');
    const rssd = Number(row[id]);
    if (!Number.isInteger(rssd) || rssd <= 0) continue;
    let bank = cells.get(rssd);
    if (!bank) cells.set(rssd, (bank = new Map()));
    for (const { code, at } of columns) {
      const text = (row[at] ?? '').trim();
      const value = text === '' ? Number.NaN : Number(text);
      if (Number.isFinite(value)) bank.set(code, value);
    }
  }
  return columns.map((column) => column.code);
}

/** Value of an item for one bank in dollars; 0 when the bank fills in none of its codes. */
export function itemValue(bank: ReadonlyMap<string, number> | undefined, item: CallItem): number {
  if (!bank) return 0;
  for (const codes of item) {
    if (!codes.some((code) => bank.has(code))) continue;
    return codes.reduce((total, code) => total + (bank.get(code) ?? 0), 0) * 1000;
  }
  return 0;
}

/** Every item of the given sections, in dollars, for each bank that filed. */
export function resolveItems(cells: CallCells, mapping: CallReportMapping, sections: readonly string[]): Map<number, Record<string, number>> {
  const items = sections.flatMap((section) => {
    const entry = mapping.sections[section];
    if (!entry) throw new Error(`mappings/call-report-mdrm.json has no section ${section}`);
    return Object.entries(entry.items);
  });
  const names = items.map(([name]) => name);
  if (new Set(names).size !== names.length) throw new Error('mappings/call-report-mdrm.json: an item name is used in two sections');
  return new Map([...cells].map(([rssd, bank]) => [rssd, Object.fromEntries(items.map(([name, item]) => [name, itemValue(bank, item)]))]));
}

/** Read the sections' schedules for the quarter ending `asOf` (YYYY-MM-DD). A schedule may come in several parts. */
export async function readCallReport(rawDir: string, asOf: string, mapping: CallReportMapping, sections: readonly string[]): Promise<Map<number, Record<string, number>>> {
  const [year, month, day] = asOf.split('-');
  const stamp = `${month}${day}${year}`;
  const zip = (await findRawFiles(rawDir, 'call_reports', new RegExp(`^FFIEC CDR Call Bulk All Schedules ${stamp}\\.zip$`, 'i')))[0] ?? '';
  const entries = await listZipEntries(zip);
  const cells: CallCells = new Map();
  for (const section of sections) {
    const entry = mapping.sections[section];
    if (!entry) throw new Error(`mappings/call-report-mdrm.json has no section ${section}`);
    const wanted = new Set(Object.values(entry.items).flat(2));
    const parts = entries.filter((name) => new RegExp(`Schedule ${entry.schedule} ${stamp}(\\(\\d+ of \\d+\\))?\\.txt$`, 'i').test(name)).sort();
    if (parts.length === 0) throw new Error(`${path.basename(zip)}: no Schedule ${entry.schedule}`);
    const found = new Set<string>();
    for (const part of parts) {
      const exact = new RegExp(`^${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
      for (const code of parseSchedule((await readZipEntry(zip, exact)).toString('latin1'), wanted, cells)) found.add(code);
    }
    const missing = [...wanted].filter((code) => !found.has(code));
    if (missing.length > 0) throw new Error(`${path.basename(zip)}: Schedule ${entry.schedule} has no column ${missing.join(', ')}`);
  }
  return resolveItems(cells, mapping, sections);
}

/** One quarter's items for every filer, as a row of numbers per bank. */
export interface CallQuarter {
  /** Quarter end, YYYY-MM-DD. */
  asOf: string;
  /** Item names; `index` gives each one's position in a bank's row. */
  items: readonly string[];
  index: ReadonlyMap<string, number>;
  /** By RSSD id. Dollars, or plain numbers for sections whose unit is `units`. */
  rows: Map<number, Float64Array>;
  /** Items the quarter's files have no column for (lines added to the form later, or dropped since). */
  absent: Set<string>;
}

/** Turn the cells of one quarter into item rows. `present` lists the codes the files carry. */
export function resolveQuarter(asOf: string, cells: CallCells, present: ReadonlySet<string>, mapping: CallReportMapping, sections: readonly string[]): CallQuarter {
  const entries = sections.flatMap((section) => {
    const entry = mapping.sections[section];
    if (!entry) throw new Error(`mappings/call-report-mdrm.json has no section ${section}`);
    return Object.entries(entry.items).map(([name, item]) => ({ name, item, scale: entry.unit === 'units' ? 1 / 1000 : 1 }));
  });
  const items = entries.map((entry) => entry.name);
  const index = new Map(items.map((name, at) => [name, at]));
  if (index.size !== items.length) throw new Error('mappings/call-report-mdrm.json: an item name is used in two sections');
  const rows = new Map<number, Float64Array>();
  for (const [rssd, bank] of cells) rows.set(rssd, Float64Array.from(entries, (entry) => itemValue(bank, entry.item) * entry.scale));
  const absent = new Set(entries.filter((entry) => !entry.item.flat().some((code) => present.has(code))).map((entry) => entry.name));
  return { asOf, items, index, rows, absent };
}

/**
 * Read the sections' items for the quarter ending `asOf`. With `strict`, a code the files do not
 * carry is an error; without it (older quarters, whose forms differ) the item is listed in `absent`.
 */
export async function readCallQuarter(rawDir: string, asOf: string, mapping: CallReportMapping, sections: readonly string[], strict: boolean): Promise<CallQuarter> {
  const [year, month, day] = asOf.split('-');
  const stamp = `${month}${day}${year}`;
  const zip = (await findRawFiles(rawDir, 'call_reports', new RegExp(`^FFIEC CDR Call Bulk All Schedules ${stamp}\\.zip$`, 'i')))[0];
  if (!zip) throw new Error(`data/raw/call_reports has no file for ${asOf}`);
  const wantedBySchedule = new Map<string, Set<string>>();
  for (const section of sections) {
    const entry = mapping.sections[section];
    if (!entry) throw new Error(`mappings/call-report-mdrm.json has no section ${section}`);
    const wanted = wantedBySchedule.get(entry.schedule) ?? new Set<string>();
    for (const code of Object.values(entry.items).flat(2)) wanted.add(code);
    wantedBySchedule.set(entry.schedule, wanted);
  }
  const entries = await listZipEntries(zip);
  const cells: CallCells = new Map();
  const present = new Set<string>();
  for (const [schedule, wanted] of wantedBySchedule) {
    const parts = entries.filter((name) => new RegExp(`Schedule ${schedule} ${stamp}(\\(\\d+ of \\d+\\))?\\.txt$`, 'i').test(name)).sort();
    if (parts.length === 0 && strict) throw new Error(`${path.basename(zip)}: no Schedule ${schedule}`);
    const found = new Set<string>();
    for (const part of parts) {
      const exact = new RegExp(`^${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
      for (const code of parseSchedule((await readZipEntry(zip, exact)).toString('latin1'), wanted, cells)) found.add(code);
    }
    const missing = [...wanted].filter((code) => !found.has(code));
    if (missing.length > 0 && strict) throw new Error(`${path.basename(zip)}: Schedule ${schedule} has no column ${missing.join(', ')}`);
    for (const code of found) present.add(code);
  }
  return resolveQuarter(asOf, cells, present, mapping, sections);
}
