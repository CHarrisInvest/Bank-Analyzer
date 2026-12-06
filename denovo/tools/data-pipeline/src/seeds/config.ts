import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { LOAN_BOOKS, REPRICING_BUCKETS, YIELD_GROUPS } from '@denovo/data-schema';

const fraction = z.number().min(0).max(1);
const positive = z.number().positive();
const quarter = z.string().regex(/^\d{4}Q[1-4]$/);
const item = z.string().min(1);
const window = z.strictObject({ from: quarter, to: quarter });

export const bankSeedsConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  history: z.strictObject({
    /** Oldest quarter of call reports read (14_ai_banks_and_competition.md §2.1). */
    first: quarter,
    /** Sections of `mappings/call-report-mdrm.json` read for every quarter; the latest quarter reads all of them. */
    sections: z.array(item).min(1),
  }),
  /** Banks are compared with banks of their own size: bands of total assets, smallest first. */
  peerGroups: z.array(z.strictObject({ label: z.string().min(1), minAssets: z.number().nonnegative() })).min(1),
  /** A band with fewer banks able to give a figure falls back to the national median. */
  minPeers: z.number().int().positive(),
  /** Quarters of income behind the run-rates. A bank with fewer has no run-rate of its own: its income-based traits are its peers' medians. */
  runRateQuarters: z.number().int().positive(),
  foreignOfficeLabel: z.string().min(1),
  /** Loans whose interest the income statement reports as one line; the last group is what is left of the total. */
  yieldGroups: z.array(
    z.strictObject({ id: z.enum(YIELD_GROUPS), label: z.string().min(1), interest: item.nullable(), average: item.nullable(), books: z.array(z.enum(LOAN_BOOKS)).min(1) }),
  ),
  yields: z.strictObject({
    /** A group smaller than this share of average assets gives no yield of its own. */
    minBalanceShare: fraction,
    min: z.number(),
    max: positive,
  }),
  /**
   * Where a bank's loan yields and deposit costs stand now: each over the latest quarters, set
   * against the same over the latest year. A year's average trails when rates are moving.
   */
  recent: z.strictObject({
    quarters: z.number().int().min(1).max(4),
    /** The most the recent figure may stand from the year's: one quarter's interest on a small balance can be anything. */
    maxDrift: positive,
  }),
  /**
   * Loan lines of the past-due and charge-off schedules, with the lines of the loan schedule each
   * covers. Loans named in no group share what is left of the schedule totals.
   */
  qualityGroups: z.array(z.strictObject({ id: item, loans: z.array(item).min(1) })),
  chargeOffs: z.strictObject({
    quarters: z.number().int().positive(),
    /** Average balance, dollars, below which a book's loss rate is taken as zero. */
    minBalance: z.number().nonnegative(),
    minRate: z.number(),
    maxRate: positive,
  }),
  seasoning: z.strictObject({
    /** Cap on the yearly runoff used to date loans, whatever the market's turnover. */
    maxRunoff: fraction,
    /** Growth of a book in one quarter beyond which the rest is taken as acquired, not originated. */
    maxQuarterlyGrowth: positive,
    /** Yearly runoff of books that are not county loan markets (those use the market's turnover). */
    runoff: z.partialRecord(z.enum(LOAN_BOOKS), fraction),
  }),
  betas: z.strictObject({
    /** The 2022-2023 increases and the 2024-2025 cuts (14_ai_banks_and_competition.md §2.2). */
    rising: window,
    falling: window,
    min: z.number(),
    max: positive,
    /** A deposit type smaller than this share of average assets gives no beta of its own. */
    minBalanceShare: fraction,
    /**
     * Where the filings read do not reach the cuts (seeds as of a date before them), a bank's beta
     * for cuts is this share of its beta for increases: appendix B §4 has deposits follow rates
     * down between two thirds and nine tenths as far as up.
     */
    fallingShareOfRising: fraction,
  }),
  /** Credit standards level 1 (very loose) to 5 (very tight) from three peer rankings. */
  standards: z.strictObject({
    weights: z.strictObject({ yieldPremium: fraction, chargeOffs: fraction, noncurrent: fraction }).refine((w) => Math.abs(w.yieldPremium + w.chargeOffs + w.noncurrent - 1) < 1e-9, 'weights must add to 1'),
    center: positive,
    spread: positive,
  }),
  /** Bounds on the efficiency ratio (noninterest expense over revenue). */
  efficiency: z.strictObject({ min: positive, max: positive }),
  growth: z.strictObject({ quarters: z.number().int().positive(), min: z.number(), max: positive, maxVolatility: positive, minVolatilityQuarters: z.number().int().positive() }),
  payout: z.strictObject({ quarters: z.number().int().positive(), max: positive }),
  /** Banks itemise marketing only above this floor and this share of other noninterest expense. */
  marketing: z.strictObject({ reportingFloor: z.number().nonnegative(), reportingShare: fraction }),
  businesses: z.strictObject({ mortgageBankingRevenueShare: fraction, cardLoanShare: fraction, tradingAssetShare: fraction }),
  /** Repricing buckets given to mortgage securities the call report splits only at three years. */
  securities: z.strictObject({ otherMbsShortBucket: z.enum(REPRICING_BUCKETS), otherMbsLongBucket: z.enum(REPRICING_BUCKETS) }),
  gates: z.strictObject({
    /** Largest gap allowed between a bank's assets and its liabilities plus equity (02_data_pipeline.md §8). */
    tieOutDollars: z.number().nonnegative(),
    minBanksWithCallReport: fraction,
    /** Largest gap between the banks' loans in a market and the market's bank-held stock. */
    maxMarketGap: fraction,
    minHoldingCompaniesWithFiling: fraction,
    /** Band for the net interest margin of all banks together. */
    netInterestMargin: z.strictObject({ min: fraction, max: fraction }),
  }),
});
export type BankSeedsConfig = z.infer<typeof bankSeedsConfigSchema>;

export async function loadBankSeedsConfig(): Promise<BankSeedsConfig> {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'config', 'bank-seeds.json');
  return bankSeedsConfigSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}
