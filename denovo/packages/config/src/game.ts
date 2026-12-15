import { z } from 'zod';
import raw from '../data/game.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');

export const gameConfigSchema = versioned(2, {
  /** First day of MonthIndex 0. */
  startDate: isoDate,
  /** As-of date of the raw data the starting state is built from. */
  dataAsOf: isoDate,
  /**
   * What the game must stay within (01_architecture.md §6, §8). `pnpm sim:run --budgets` measures
   * a game against them and `pnpm verify` runs it.
   */
  budgets: z.strictObject({
    /** A month with every bank and county market, milliseconds. */
    monthMs: z.number().positive(),
    quarterEndMs: z.number().positive(),
    /** A forecast of this many months, milliseconds. */
    forecastMonths: z.number().int().positive(),
    forecastMs: z.number().positive(),
    /** A preview of a change: two forecasts of this many months, with and without it, milliseconds. */
    previewMonths: z.number().int().positive(),
    previewMs: z.number().positive(),
    /** A save of ten years of play, bytes. */
    saveBytes: z.number().int().positive(),
    /**
     * At a stage, allow `stageAllowance` times each timed budget. At acceptance hold the limit itself.
     * Measure mean month and maximum quarter-end over the game. For forecast and preview take the median
     * over `stageRuns` or `acceptanceRuns` as applicable. Always enforce the full save size limit.
     */
    stageAllowance: z.number().min(1).max(3),
    stageRuns: z.number().int().min(1).max(50),
    acceptanceRuns: z.number().int().min(1).max(100),
    source: z.string().min(1),
  }),
  /** The bank a game opens with must earn a profit in the quarter that ends in this month, counted from 1. `pnpm sim:run --profit` holds a game to it and `pnpm verify` runs it. */
  profit: z.strictObject({ byMonth: z.number().int().min(3), source: z.string().min(1) }),
});
export type GameConfig = z.infer<typeof gameConfigSchema>;

export const gameConfig: GameConfig = parseConfig('game.json', gameConfigSchema, raw);
