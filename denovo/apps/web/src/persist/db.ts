/**
 * Saved games in IndexedDB (01_architecture.md §7). A save's bytes are the engine's own file,
 * already compressed; the fields beside them only describe it for the list.
 */
import type { SaveIdentity } from '@denovo/data-schema';
import { savesConfig } from '@denovo/config';
import Dexie, { type Table, type Transaction } from 'dexie';
import { within } from '../within';

export interface SaveRecord {
  /** Assigned by the database. */
  id?: number;
  /** One game from founding onward; its autosaves and named saves share this. */
  gameId: string;
  /** The line of play within the game: opening an earlier save starts another. Absent in older slots, which are of the game's first. */
  line?: string;
  kind: 'auto' | 'manual';
  /** The player's label for a named save; empty for an autosave. */
  name: string;
  bankName: string;
  charterNumber: number;
  monthIndex: number;
  /** The month about to be played. */
  year: number;
  monthOfYear: number;
  status: 'active' | 'failed' | 'removed';
  /** ISO timestamp. */
  savedAt: string;
  stateHash: string;
  /** Absent in slots written before version 57. */
  saveVersion?: number;
  identity?: SaveIdentity;
  bytes: Uint8Array;
}

/** A save without its bytes, for lists. */
export type SaveInfo = Omit<SaveRecord, 'bytes'> & { id: number; size: number };

class SaveDatabase extends Dexie {
  saves!: Table<SaveRecord, number>;
  slots!: Table<SaveInfo, number>;

  constructor() {
    super('de-novo');
    this.version(1).stores({ saves: '++id, gameId, savedAt, [gameId+kind]' });
    // Index the existing files once, one at a time. Their keys, version and bytes stay as they were.
    this.version(2).stores({ slots: 'id, savedAt, [gameId+kind]' }).upgrade(async (tx) => {
      const slots = tx.table<SaveInfo, number>('slots');
      const saves = tx.table<SaveRecord, number>('saves');
      for (const id of await saves.toCollection().primaryKeys()) {
        const record = await saves.get(id);
        if (record) await slots.add(info(record));
      }
    });
  }
}

let database: SaveDatabase | null = null;
let opening: Promise<unknown> | null = null;
/** Storage was waited for and has not answered since: what is asked of it is refused at once, until it does. */
let silent = false;

const NO_ANSWER = 'Browser storage does not answer.';
const answered = <T>(answer: PromiseLike<T>) => within(savesConfig.waits.storageSeconds, answer, NO_ANSWER);

/** The open database. Opening it can wait without end, as for another tab that holds an older one. */
async function db(): Promise<SaveDatabase> {
  const it = (database ??= new SaveDatabase());
  if (silent) throw new Error(NO_ANSWER);
  const mine = (opening ??= it.open());
  mine.then(() => { silent = false; }, () => { silent = false; if (opening === mine) opening = null; });
  try {
    await answered(mine);
  } catch (error) {
    silent = opening === mine;
    throw error;
  }
  return it;
}

/** Autosaves kept of the line being played; older ones are dropped. */
export const AUTOSAVE_SLOTS = 3;

const info = (record: SaveRecord): SaveInfo => {
  const { bytes, ...rest } = record;
  return { ...rest, id: record.id as number, size: bytes.byteLength };
};

export async function listSaves(): Promise<SaveInfo[]> {
  const { slots } = await db();
  return answered(slots.orderBy('savedAt').reverse().toArray());
}

export async function readSave(id: number): Promise<SaveRecord | undefined> {
  const { saves } = await db();
  return answered(saves.get(id));
}

/** Whether a save is there, and holds what it did when `stateHash` is given. */
export async function hasSave(id: number, stateHash?: string): Promise<boolean> {
  const { slots } = await db();
  const slot = await answered(slots.get(id));
  return slot !== undefined && (stateHash === undefined || slot.stateHash === stateHash);
}

// Tells the game's other tabs that saves were written or deleted here. A tab is not told of its own.
let tabs: BroadcastChannel | null = null;
const others = () => (typeof BroadcastChannel === 'function' ? (tabs ??= new BroadcastChannel('de-novo-saves')) : null);
/** Calls `heard` whenever another tab has; the answer stops it. */
export function onSavesChanged(heard: () => void): () => void {
  others()?.addEventListener('message', heard);
  return () => others()?.removeEventListener('message', heard);
}

/** A change of both tables at once. Where storage does not answer in time it is given up, so that nothing is written after the player was told it was not. */
async function change<T>(work: (tables: SaveDatabase) => Promise<T>): Promise<T> {
  const it = await db();
  const under: { transaction?: Transaction } = {};
  try {
    const done = await answered(it.transaction('rw', it.saves, it.slots, (transaction) => {
      under.transaction = transaction;
      return work(it);
    }));
    others()?.postMessage(null);
    return done;
  } catch (error) {
    if (under.transaction?.active) under.transaction.abort();
    throw error;
  }
}

export async function deleteSave(id: number): Promise<void> {
  await change(async ({ saves, slots }) => {
    await saves.delete(id);
    await slots.delete(id);
  });
}

/** The saves of one game, newest first, without their files. */
export async function savesOf(gameId: string): Promise<SaveInfo[]> {
  const { slots } = await db();
  const found = await answered(slots.where('[gameId+kind]').between([gameId, Dexie.minKey], [gameId, Dexie.maxKey]).toArray());
  return found.sort((a, b) => b.id - a.id);
}

/** The line of play a save is of. */
export const lineOf = (save: Pick<SaveInfo, 'gameId' | 'line'>): string => save.line ?? save.gameId;

/**
 * What a new autosave does to those there are, newest first. The line being played keeps its last
 * ones. Of every other line of the game the newest stays, until the player deletes it: it may be
 * all there is of what was played there, or the position another tab stands at. A position that is
 * the newest of its line already is not written again: two tabs at one would replace each other's
 * for as long as both are open.
 */
export function rotation(previous: readonly SaveInfo[], record: Pick<SaveInfo, 'gameId' | 'line' | 'stateHash'>): { readonly there: number | null; readonly drop: readonly number[] } {
  const newest = new Map<string, SaveInfo>();
  for (const slot of previous) if (!newest.has(lineOf(slot))) newest.set(lineOf(slot), slot);
  const line = lineOf(record), there = newest.get(line);
  if (there?.stateHash === record.stateHash) return { there: there.id, drop: [] };
  const own = previous.filter((slot) => lineOf(slot) === line && slot.stateHash !== record.stateHash).slice(0, AUTOSAVE_SLOTS - 1);
  return { there: null, drop: previous.filter((slot) => (lineOf(slot) === line ? !own.includes(slot) : newest.get(lineOf(slot)) !== slot)).map((slot) => slot.id) };
}

export async function writeSave(record: Omit<SaveRecord, 'id'>): Promise<number> {
  return change(async ({ saves, slots }) => {
    if (record.kind === 'auto') {
      // Equal index keys are ordered by increasing primary key: the order holds even
      // if the clock moved backwards or two timestamps tie.
      const previous = await slots.where('[gameId+kind]').equals([record.gameId, 'auto']).reverse().toArray();
      const { there, drop } = rotation(previous, record);
      if (there !== null) {
        await slots.update(there, { savedAt: record.savedAt });
        return there;
      }
      await saves.bulkDelete([...drop]);
      await slots.bulkDelete([...drop]);
    }
    const id = await saves.add(record);
    await slots.add(info({ ...record, id }));
    return id;
  });
}

/** For tests: forget the open connection so a fresh database can be used. */
export async function resetDatabase(): Promise<void> {
  if (database) database.close();
  database = null;
  opening = null;
  silent = false;
  await Dexie.delete('de-novo');
}
