/**
 * Save files (01_architecture.md §5, §7): a small readable header, then the game state
 * compressed with fflate.
 *
 *   bytes 0-3   "DNSV"
 *   byte  4     container version
 *   bytes 5-8   header length (little-endian)
 *   header      JSON (`saveHeaderSchema`)
 *   body        zlib of: JSON length (4 bytes), state JSON, padding to 8 bytes, array data
 */
import { SAVE_FORMAT, saveHeaderSchema, type SaveHeader } from '@denovo/data-schema';
import { unzlibSync, zlibSync } from 'fflate';
import { checkBank } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { fingerprint } from '../core/hash';
import type { GameState } from '../game/state';
import { CodecError, decodeTree, encodeTree } from './codec';

/** Version of the state layout. Raise it with every change to `GameState`, and add a migration from the version before. */
export const SAVE_VERSION = 2;
const CONTAINER_VERSION = 1;
const MAGIC = [0x44, 0x4e, 0x53, 0x56]; // "DNSV"
const PREFIX = MAGIC.length + 1 + 4;
const ALIGN = 8;

export type SaveErrorCode = 'notASave' | 'newerVersion' | 'noMigration' | 'corrupt' | 'incompatible';

export class SaveError extends Error {
  constructor(
    readonly code: SaveErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'SaveError';
  }
}

/** Rewrites a decoded state tree of one save version into the next. Keyed by the version it reads. */
export type Migrations = Readonly<Record<number, (tree: Record<string, unknown>) => Record<string, unknown>>>;

/** Migrations of shipped versions. */
export const MIGRATIONS: Migrations = {
  // Version 2 added the founding record (county name, charter, business model) and the list of
  // products offered. Version 1 games offered every product and had no charter choice.
  1: (tree) => {
    const setup = tree.setup as Record<string, unknown>;
    const settings = tree.settings as { depositRates: unknown[]; loanPricingLevel: unknown[] };
    const decisions = tree.decisions as Record<string, unknown> | null;
    const loanOffered = settings.loanPricingLevel.map(() => true);
    const depositOffered = settings.depositRates.map(() => true);
    return {
      ...tree,
      setup: { bankName: setup.bankName, homeState: setup.homeState, countyName: '', countyDeposits: setup.countyDeposits, charter: 'stateNonmember', charterNumber: 0, businessModel: null },
      settings: { ...settings, loanOffered, depositOffered },
      decisions: decisions ? { ...decisions, loanOffered, depositOffered } : null,
    };
  },
};

const text = new TextEncoder();
const fromText = new TextDecoder('utf-8', { fatal: true });

function catalogSignature(catalog: Catalog): SaveHeader['catalog'] {
  return {
    loans: catalog.loans.map((p) => p.id),
    deposits: catalog.deposits.map((p) => p.id),
    securities: catalog.securities.map((c) => c.id),
    accounts: catalog.chart.leaves.map((a) => a.code),
  };
}

/** The uncompressed body of a save: what the state hash covers. */
function bodyOf(tree: unknown): Uint8Array {
  const { json, binary } = encodeTree(tree);
  const jsonBytes = text.encode(json);
  const binaryStart = Math.ceil((4 + jsonBytes.length) / ALIGN) * ALIGN;
  const body = new Uint8Array(binaryStart + binary.length);
  new DataView(body.buffer).setUint32(0, jsonBytes.length, true);
  body.set(jsonBytes, 4);
  body.set(binary, binaryStart);
  return body;
}

/** Sixteen hex digits that differ whenever two game states differ in any value. */
export function stateHash(state: GameState): string {
  return fingerprint(bodyOf(state));
}

/** Assembles a save file from a header and a state tree. `encodeSave` is the normal way in; this exists for migration tests. */
export function packSave(header: Omit<SaveHeader, 'stateHash'>, tree: unknown): Uint8Array {
  const body = bodyOf(tree);
  const headerBytes = text.encode(JSON.stringify({ ...header, stateHash: fingerprint(body) } satisfies SaveHeader));
  const compressed = zlibSync(body, { level: 6 });
  const out = new Uint8Array(PREFIX + headerBytes.length + compressed.length);
  out.set(MAGIC, 0);
  out[MAGIC.length] = CONTAINER_VERSION;
  new DataView(out.buffer).setUint32(MAGIC.length + 1, headerBytes.length, true);
  out.set(headerBytes, PREFIX);
  out.set(compressed, PREFIX + headerBytes.length);
  return out;
}

/** `savedAt` is the host's timestamp for the save list; the engine has no clock of its own. */
export function encodeSave(catalog: Catalog, state: GameState, savedAt: string | null = null): Uint8Array {
  return packSave(
    {
      format: SAVE_FORMAT,
      saveVersion: SAVE_VERSION,
      bankName: state.setup.bankName,
      seed: state.meta.seed,
      monthIndex: state.meta.monthIndex,
      status: state.status,
      savedAt,
      catalog: catalogSignature(catalog),
    },
    state,
  );
}

function split(bytes: Uint8Array): { header: SaveHeader; compressed: Uint8Array } {
  if (bytes.length < PREFIX || MAGIC.some((b, i) => bytes[i] !== b)) throw new SaveError('notASave', 'this is not a De Novo save file');
  if (bytes[MAGIC.length] !== CONTAINER_VERSION) throw new SaveError('newerVersion', 'this save was written by a newer version of the game');
  const headerLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(MAGIC.length + 1, true);
  if (PREFIX + headerLength > bytes.length) throw new SaveError('corrupt', 'the save file is cut short');
  let raw: unknown;
  try {
    raw = JSON.parse(fromText.decode(bytes.subarray(PREFIX, PREFIX + headerLength)));
  } catch {
    throw new SaveError('corrupt', 'the save header cannot be read');
  }
  const parsed = saveHeaderSchema.safeParse(raw);
  if (!parsed.success) throw new SaveError('corrupt', 'the save header is not valid');
  return { header: parsed.data, compressed: bytes.subarray(PREFIX + headerLength) };
}

/** Reads the header alone, for listing saves. */
export function readSaveHeader(bytes: Uint8Array): SaveHeader {
  return split(bytes).header;
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export function decodeSave(catalog: Catalog, bytes: Uint8Array, migrations: Migrations = MIGRATIONS): GameState {
  const { header, compressed } = split(bytes);
  if (header.saveVersion > SAVE_VERSION) throw new SaveError('newerVersion', 'this save was written by a newer version of the game');
  let body: Uint8Array;
  try {
    body = unzlibSync(compressed);
  } catch {
    throw new SaveError('corrupt', 'the save file is damaged');
  }
  if (fingerprint(body) !== header.stateHash) throw new SaveError('corrupt', 'the save file is damaged');
  let tree: Record<string, unknown>;
  try {
    const jsonLength = new DataView(body.buffer, body.byteOffset, body.byteLength).getUint32(0, true);
    const binaryStart = Math.ceil((4 + jsonLength) / ALIGN) * ALIGN;
    tree = decodeTree(fromText.decode(body.subarray(4, 4 + jsonLength)), body.subarray(binaryStart)) as Record<string, unknown>;
  } catch (error) {
    if (error instanceof CodecError || error instanceof TypeError || error instanceof RangeError) throw new SaveError('corrupt', 'the save file is damaged');
    throw error;
  }
  for (let version = header.saveVersion; version < SAVE_VERSION; version++) {
    const migrate = migrations[version];
    if (!migrate) throw new SaveError('noMigration', `saves of version ${version} can no longer be opened`);
    tree = migrate(tree);
  }
  const now = catalogSignature(catalog);
  for (const key of ['loans', 'deposits', 'securities', 'accounts'] as const) {
    if (!same(header.catalog[key], now[key])) throw new SaveError('incompatible', `this save was made with a different set of ${key}`);
  }
  const state = tree as unknown as GameState;
  // The books must tie exactly as they did when the save was written.
  let failures: string[];
  try {
    failures = checkBank(catalog, state.bank);
  } catch {
    throw new SaveError('corrupt', 'the save does not hold a complete game');
  }
  if (failures.length > 0) throw new SaveError('corrupt', `the save does not tie out: ${failures[0]}`);
  return state;
}
