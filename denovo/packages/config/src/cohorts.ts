import { z } from 'zod';
import raw from '../data/credit/cohorts.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

/** How loan cohorts are bucketed (07_lending_and_credit.md §6). */
export const cohortsConfigSchema = versioned(1, {
  /** Player banks: origination quarters tracked one by one before a vintage merges into the seasoned cohort. */
  playerVintageQuarters: z.number().int().min(1).max(120),
  /**
   * AI banks: average months a loan spends in each seasoning bucket before moving to the next.
   * One open-ended bucket follows the last. Must match the buckets of `institutions/seeds.json`.
   */
  aiSeasoningBucketMonths: z.array(z.number().int().min(1)).min(1),
  /**
   * AI banks: keep one set of cohorts for each loan book, with the credit tiers of its loans as
   * shares of the book, instead of a set of cohorts for each tier. Until the credit model treats
   * the tiers differently every tier of a book moves in step, and keeping each apart multiplies
   * the largest arrays of a save by five for nothing.
   */
  aiTiersMerged: z.boolean(),
});
export type CohortsConfig = z.infer<typeof cohortsConfigSchema>;

export const cohortsConfig: CohortsConfig = parseConfig('credit/cohorts.json', cohortsConfigSchema, raw);
