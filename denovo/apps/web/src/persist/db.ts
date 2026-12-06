/**
 * Saved games in IndexedDB (01_architecture.md §7). A save's bytes are the engine's own file,
 * already compressed; the fields beside them only describe it for the list.
 */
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
  status: 'active' | 'failed';
  /** ISO timestamp. */
  savedAt: string;
  stateHash: string;
  bytes: Uint8Array;
}

/** A save without its bytes, for lists. */
export type SaveInfo = Omit<SaveRecord, 'bytes'> & { id: number; size: number };

class SaveDatabase extends Dexie {
  saves!: Table<SaveRecord, number>;

  constructor() {
    super('de-novo');
    this.version(1).stores({ saves: '++id, gameId, savedAt, [gameId+kind]' });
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
  const records = await db().saves.orderBy('savedAt').reverse().toArray();
  return records.map(info);
}

export async function readSave(id: number): Promise<SaveRecord | undefined> {
  return db().saves.get(id);
}

export async function deleteSave(id: number): Promise<void> {
  await db().saves.delete(id);
}

/** The newest autosave of a game, if it has one. */
export async function latestAutosave(gameId: string): Promise<SaveRecord | undefined> {
  const autos = await db().saves.where('[gameId+kind]').equals([gameId, 'auto']).sortBy('savedAt');
  return autos[autos.length - 1];
}

export async function writeSave(record: Omit<SaveRecord, 'id'>): Promise<number> {
  return db().transaction('rw', db().saves, async () => {
    if (record.kind === 'auto') {
      // An autosave of a state already autosaved replaces it, so the slots hold different points of the game.
      const same = await db().saves.where('[gameId+kind]').equals([record.gameId, 'auto']).filter((r) => r.stateHash === record.stateHash).primaryKeys();
      await db().saves.bulkDelete(same);
    }
    const id = await db().saves.add(record);
    if (record.kind === 'auto') {
      const autos = await db().saves.where('[gameId+kind]').equals([record.gameId, 'auto']).sortBy('savedAt');
      const extra = autos.slice(0, Math.max(0, autos.length - AUTOSAVE_SLOTS));
      await db().saves.bulkDelete(extra.map((r) => r.id as number));
    }
    return id;
  });
}

/** For tests: forget the open connection so a fresh database can be used. */
export async function resetDatabase(): Promise<void> {
  if (database) database.close();
  database = null;
  await Dexie.delete('de-novo');
}
