import { readFile } from 'node:fs/promises';
import path from 'node:path';
import readXlsxFile from 'read-excel-file/node';
import { generateName, type NameBank, type NameKind } from '@denovo/config';
import { parseCsv } from '../io/csv';

export interface FakeNameRow {
  kind: 'bank' | 'hc';
  /** CERT for banks, RSSD for holding companies. */
  refId: number;
  fakeName: string;
}

const SUFFIXES = [
  ['NATIONAL', 'ASSOCIATION'], ['N', 'A'], ['NA'], ['INC'], ['INCORPORATED'], ['CORP'], ['CORPORATION'],
  ['CO'], ['COMPANY'], ['LTD'], ['LLC'],
];

/** Comparison form of an institution name: case, punctuation, a leading THE and legal suffixes removed. */
export function normalizeName(name: string): string {
  let tokens = name
    .toUpperCase()
    .replace(/&/g, ' AND ')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (tokens[0] === 'THE') tokens = tokens.slice(1);
  for (let changed = true; changed; ) {
    changed = false;
    for (const suffix of SUFFIXES) {
      if (tokens.length > suffix.length && suffix.every((word, i) => tokens[tokens.length - suffix.length + i] === word)) {
        tokens = tokens.slice(0, -suffix.length);
        changed = true;
      }
    }
  }
  return tokens.join(' ');
}

/** Rows of the fake-name workbook: Type, Ref ID, Name, State, City, Assets, Deposits, Fake Bank Name. */
export function parseFakeNameRows(rows: readonly (readonly unknown[])[]): FakeNameRow[] {
  const headerIndex = rows.findIndex((row) => row[0] === 'Type' && row[1] === 'Ref ID');
  const header = rows[headerIndex];
  if (!header) throw new Error('Fake-name file: header row (Type, Ref ID, ...) not found');
  const fakeColumn = header.findIndex((cell) => cell === 'Fake Bank Name');
  if (fakeColumn === -1) throw new Error('Fake-name file: "Fake Bank Name" column not found');
  const out: FakeNameRow[] = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const type = row[0];
    const refId = Number(row[1]);
    const fake = row[fakeColumn];
    if (row[1] === null || row[1] === undefined || !Number.isInteger(refId)) continue; // "NO BHC" grouping rows
    if (typeof fake !== 'string' || fake.trim() === '') continue;
    if (type !== 'Bank' && type !== 'BHC') throw new Error(`Fake-name file: unknown Type "${String(type)}" for Ref ID ${refId}`);
    out.push({ kind: type === 'Bank' ? 'bank' : 'hc', refId, fakeName: fake.trim() });
  }
  return out;
}

export async function readFakeNames(rawDir: string): Promise<FakeNameRow[]> {
  const result = (await readXlsxFile(path.join(rawDir, 'names', 'fake-bank-names.xlsx'))) as unknown;
  const first = Array.isArray(result) ? result[0] : undefined;
  const rows = first && !Array.isArray(first) ? (first as { data: unknown[][] }).data : (result as unknown[][]);
  return parseFakeNameRows(rows);
}

/** Optional manual corrections: data/raw/names/overrides.csv with columns type (bank|hc), ref_id, fake_name. */
export async function readNameOverrides(rawDir: string): Promise<FakeNameRow[]> {
  let content: Buffer;
  try {
    content = await readFile(path.join(rawDir, 'names', 'overrides.csv'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  return parseCsv(content, 'names/overrides.csv', ['type', 'ref_id', 'fake_name']).map((row) => {
    const refId = Number(row['ref_id']);
    if ((row['type'] !== 'bank' && row['type'] !== 'hc') || !Number.isInteger(refId) || !row['fake_name']) {
      throw new Error(`names/overrides.csv: bad row ${JSON.stringify(row)}`);
    }
    return { kind: row['type'], refId, fakeName: row['fake_name'] };
  });
}

/** How an institution got its shipped name. */
export type NameSource =
  | 'override'
  | 'supplied'
  /** Supplied name shared with a larger institution; a place was appended. */
  | 'supplied+place'
  /** The file gives the bank its holding company's name; the bank is named after it instead. */
  | 'from-holding-company'
  /** Holding company with no supplied name, named after its largest bank. */
  | 'from-bank'
  /** No supplied name. */
  | 'generated'
  /** Supplied name is some real institution's name, so it was not used. */
  | 'generated (supplied name is a real name)'
  /** Supplied name was already in use and no place variant was free. */
  | 'generated (supplied name already used)';

export interface NameRequest {
  kind: 'bank' | 'hc';
  /** Internal id: seeds the generator. */
  id: number;
  /** CERT or RSSD: joins the supplied names. */
  refId: number;
  /** Larger institutions are named first and keep a shared name unchanged. */
  size: number;
  /** Tried in order, as "<name> of <place>", when the supplied name is already in use. */
  places: readonly string[];
  /** Holding companies: id of the bank to derive a name from when none is supplied. */
  leadBankId?: number;
  /** Banks: RSSD of the holding company, to spot a bank given its holding company's name. */
  hcRefId?: number;
  /** Banks: savings institutions draw generated names from the savings forms. */
  savings?: boolean;
}

export interface AssignedName {
  kind: 'bank' | 'hc';
  id: number;
  name: string;
  source: NameSource;
  /** The supplied name, when it was not used as is. */
  supplied?: string;
}

const HOLDING_ENDING = / HoldCo$/;
const BANK_ENDINGS = [' Bank & Trust', ' Bank and Trust', ' Savings Bank', ' Community Bank', ' Bank'];

/**
 * Give every institution a unique fictional name that is not any real institution's name.
 * Deterministic: depends only on the inputs.
 */
export function assignNames(
  requests: readonly NameRequest[],
  supplied: readonly FakeNameRow[],
  overrides: readonly FakeNameRow[],
  realNames: ReadonlySet<string>,
  bank: NameBank,
): AssignedName[] {
  const key = (kind: string, refId: number) => `${kind}:${refId}`;
  const suppliedBy = new Map(supplied.map((row) => [key(row.kind, row.refId), row.fakeName]));
  const overrideBy = new Map(overrides.map((row) => [key(row.kind, row.refId), row.fakeName]));
  const used = new Set<string>();
  const free = (name: string) => !used.has(normalizeName(name)) && !realNames.has(normalizeName(name));
  const generatorKind: Record<'bank' | 'hc', NameKind> = { bank: 'bank', hc: 'holdingCompany' };
  const bankNames = new Map<number, string>();
  const out: AssignedName[] = [];

  // Banks before holding companies (a holding company may be named after its bank); larger first.
  const order = [...requests].sort(
    (a, b) => (a.kind === b.kind ? b.size - a.size || a.id - b.id : a.kind === 'bank' ? -1 : 1),
  );
  for (const request of order) {
    const override = overrideBy.get(key(request.kind, request.refId));
    let candidate = suppliedBy.get(key(request.kind, request.refId));
    let fromHolding = false;
    if (request.kind === 'bank' && candidate !== undefined && request.hcRefId !== undefined) {
      const parentName = suppliedBy.get(key('hc', request.hcRefId));
      if (parentName !== undefined && normalizeName(parentName) === normalizeName(candidate) && HOLDING_ENDING.test(candidate)) {
        candidate = candidate.replace(HOLDING_ENDING, ' Bank');
        fromHolding = true;
      }
    }
    let name: string | undefined;
    let source: NameSource = 'generated';

    if (override !== undefined) {
      if (!free(override)) throw new Error(`names/overrides.csv: "${override}" (${request.kind} ${request.refId}) is a real name or already in use`);
      name = override;
      source = 'override';
    } else if (candidate !== undefined) {
      if (realNames.has(normalizeName(candidate))) {
        source = 'generated (supplied name is a real name)';
      } else if (free(candidate)) {
        name = candidate;
        source = fromHolding ? 'from-holding-company' : 'supplied';
      } else {
        const variant = request.places.map((place) => `${candidate} of ${place}`).find(free);
        if (variant) {
          name = variant;
          source = 'supplied+place';
        } else {
          source = 'generated (supplied name already used)';
        }
      }
    } else if (request.kind === 'hc' && request.leadBankId !== undefined) {
      const bankName = bankNames.get(request.leadBankId);
      const ending = bankName ? BANK_ENDINGS.find((e) => bankName.endsWith(e)) : undefined;
      if (bankName && ending) {
        const derived = `${bankName.slice(0, -ending.length)} Bancshares`;
        if (free(derived)) {
          name = derived;
          source = 'from-bank';
        }
      }
    }
    name ??= generateName(request.savings ? 'savingsBank' : generatorKind[request.kind], request.id, bank, (n) => !free(n));

    used.add(normalizeName(name));
    if (request.kind === 'bank') bankNames.set(request.id, name);
    out.push({
      kind: request.kind,
      id: request.id,
      name,
      source,
      ...(suppliedBy.get(key(request.kind, request.refId)) !== undefined && suppliedBy.get(key(request.kind, request.refId)) !== name
        ? { supplied: suppliedBy.get(key(request.kind, request.refId)) as string }
        : {}),
    });
  }
  return out.sort((a, b) => (a.kind === b.kind ? a.id - b.id : a.kind === 'bank' ? -1 : 1));
}

/**
 * Every string anywhere in `value` whose normalized form is a real institution name. Properties
 * named in `codeKeys` hold fixed regulatory codes, not names, and are not checked: a few real
 * institutions are named after such codes (for example "FNC" and "INB").
 */
export function findRealNames(
  value: unknown,
  realNames: ReadonlySet<string>,
  codeKeys: ReadonlySet<string> = new Set(),
): string[] {
  const hits: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node === 'string') {
      if (realNames.has(normalizeName(node))) hits.push(node);
    } else if (Array.isArray(node)) {
      for (const item of node) walk(item);
    } else if (node !== null && typeof node === 'object') {
      for (const [property, item] of Object.entries(node)) if (!codeKeys.has(property)) walk(item);
    }
  };
  walk(value);
  return hits;
}
