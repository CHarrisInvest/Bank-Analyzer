import { z } from 'zod';
import raw from '../data/saves.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const seconds = z.number().positive();

/** What writing and reading a save may take. It decides nothing of a game, and no save digests this file. */
export const savesConfigSchema = versioned(1, {
  /** The largest save that is opened, and so the largest that is written: the file, its header, and what it holds once it is decompressed. */
  limits: z.strictObject({ fileBytes: z.number().int().positive(), headerBytes: z.number().int().positive(), decodedBytes: z.number().int().positive(), source: z.string().min(1) }),
  /** The longest a save waits for a piece to be compressed, for browser storage, and for the engine to answer. */
  waits: z.strictObject({ compressSeconds: seconds, storageSeconds: seconds, engineSeconds: seconds, source: z.string().min(1) }),
  /** A save is compressed so much at a time, and the engine answers others in between. */
  pieceBytes: z.number().int().min(1024),
  pieceSource: z.string().min(1),
});
export type SavesConfig = z.infer<typeof savesConfigSchema>;

export const savesConfig: SavesConfig = parseConfig('saves.json', savesConfigSchema, raw);
