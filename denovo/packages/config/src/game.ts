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
    /** A forecast of this many months, milliseconds. */
    forecastMonths: z.number().int().positive(),
    forecastMs: z.number().positive(),
    /** A preview of a change: two forecasts of this many months, with and without it, milliseconds. */
    previewMonths: z.number().int().positive(),
    previewMs: z.number().positive(),
    /** A save of ten years of play, bytes. */
    saveBytes: z.number().int().positive(),
    /**
     * How the timed budgets are held (the owner, 2026-12-12): at a stage, to `stageAllowance` times each budget, every figure
     * the middle of `stageRuns` runs; at a phase's acceptance (`pnpm verify --acceptance`), to the budget itself, over
     * `acceptanceRuns`. The save, which does not vary from run to run, is held to its budget at every stage.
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
