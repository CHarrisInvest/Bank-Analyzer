import { z } from 'zod';
import raw from '../data/game.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');

export const gameConfigSchema = versioned(1, {
  /** First day of MonthIndex 0. */
  startDate: isoDate,
  /** As-of date of the raw data the starting state is built from. */
  dataAsOf: isoDate,
});
export type GameConfig = z.infer<typeof gameConfigSchema>;

export const gameConfig: GameConfig = parseConfig('game.json', gameConfigSchema, raw);
