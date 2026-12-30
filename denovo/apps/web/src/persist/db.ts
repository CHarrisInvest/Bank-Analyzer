/**
 * Saved games in IndexedDB (01_architecture.md §7). A save's bytes are the engine's own file,
 * already compressed; the fields beside them only describe it for the list.
 */
import type { SaveIdentity } from '@denovo/data-schema';
import Dexie, { type Table } from 'dexie';

export interface SaveRecord {
  /** Assigned by the database. */
  id?: number;
  /** One game from founding onward; its autosaves and named saves share this. */
  gameId: string;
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
const db = (): SaveDatabase => (database ??= new SaveDatabase());

/** Autosaves kept per game; older ones are dropped. */
export const AUTOSAVE_SLOTS = 3;

const info = (record: SaveRecord): SaveInfo => {
  const { bytes, ...rest } = record;
  return { ...rest, id: record.id as number, size: bytes.byteLength };
};

export async function listSaves(): Promise<SaveInfo[]> {
  return db().slots.orderBy('savedAt').reverse().toArray();
}

export async function readSave(id: number): Promise<SaveRecord | undefined> {
  return db().saves.get(id);
}

export async function hasSave(id: number): Promise<boolean> {
  return (await db().slots.get(id)) !== undefined;
}

export async function deleteSave(id: number): Promise<void> {
  const { saves, slots } = db();
  await db().transaction('rw', saves, slots, async () => {
    await saves.delete(id);
    await slots.delete(id);
  });
}

/** The newest autosave of a game, if it has one. Read only that file, in the same transaction. */
export async function latestAutosave(gameId: string): Promise<SaveRecord | undefined> {
  const { saves, slots } = db();
  return db().transaction('r', saves, slots, async () => {
    const newest = await slots.where('[gameId+kind]').equals([gameId, 'auto']).last();
    return newest && saves.get(newest.id);
  });
}

export async function writeSave(record: Omit<SaveRecord, 'id'>): Promise<number> {
  const { saves, slots } = db();
  return db().transaction('rw', saves, slots, async () => {
    if (record.kind === 'auto') {
      // Equal index keys are ordered by increasing primary key. Keep the two newest
      // distinct predecessors even if the clock moved backwards or two timestamps tie.
      const previous = await slots.where('[gameId+kind]').equals([record.gameId, 'auto']).reverse().toArray();
      const keep = previous.filter((slot) => slot.stateHash !== record.stateHash).slice(0, AUTOSAVE_SLOTS - 1);
      const drop = previous.filter((slot) => !keep.includes(slot)).map((slot) => slot.id);
      await saves.bulkDelete(drop);
      await slots.bulkDelete(drop);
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
  await Dexie.delete('de-novo');
}
