import { z } from 'zod';
import raw from '../data/treasury/hedges.json' with { type: 'json' };
import { PCA_CATEGORIES } from './finance';
import { parseConfig, versioned } from './parse';
import { BENCHMARKS } from './products';

const share = z.number().min(0).max(1);

/**
 * The hedges a bank can put on its own book (09_securities_alm_irr.md §6): a swap that pays a
 * fixed rate and receives a floating one, a swap the other way, and a cap and a floor bought.
 */
export const HEDGE_INSTRUMENTS = ['payFixedSwap', 'receiveFixedSwap', 'cap', 'floor'] as const;
export type HedgeInstrument = (typeof HEDGE_INSTRUMENTS)[number];

/** What a hedge is set against: fixed-rate loans and securities for sale, what the bank holds at a floating rate, or the funding whose cost follows the market. */
export const HEDGED_ITEMS = ['fixedAssets', 'floatingAssets', 'funding'] as const;
export type HedgedItem = (typeof HEDGED_ITEMS)[number];

const instrument = z
  .strictObject({ name: z.string().min(1), shortestMonths: z.number().int().min(1).max(360), longestMonths: z.number().int().min(1).max(360) })
  .refine((entry) => entry.shortestMonths <= entry.longestMonths, 'the shortest term is no longer than the longest');

/** Hedging (09_securities_alm_irr.md §6; 07_lending_and_credit.md §11, §16). */
export const hedgesConfigSchema = versioned(2, {
  /** The market rate the floating side of every hedge follows. */
  index: z.enum(BENCHMARKS),
  instruments: z.strictObject(Object.fromEntries(HEDGE_INSTRUMENTS.map((id) => [id, instrument])) as Record<HedgeInstrument, typeof instrument>),
  /** What a swap's fixed rate stands over the rate the Treasury curve gives for its term, before the dealer's spread. */
  swapSpreadOverTreasury: z.number().min(-0.02).max(0.02),
  /**
   * What a dealer takes, a year, by the size of the bank (its assets, dollars; the last row has no
   * limit): added to the fixed rate a bank pays, taken off the one it receives, and its worth over
   * the hedge's life added to an option's premium and taken off what closing a hedge brings.
   */
  dealerSpread: z
    .array(z.strictObject({ assetsBelow: z.number().positive().nullable(), spread: z.number().min(0).max(0.01) }))
    .min(1)
    .refine((rows) => rows.at(-1)?.assetsBelow === null && rows.slice(0, -1).every((row, i) => row.assetsBelow !== null && (i === 0 || row.assetsBelow > (rows[i - 1]?.assetsBelow ?? 0))), 'the rows run from the smallest bank up, and the last has no limit'),
  /** How far the index is taken to move in a year (a normal volatility), for the price of a cap or a floor. */
  volatility: z.number().positive().max(0.05),
  /** The lowest and highest rate a cap or a floor may be struck at. */
  strike: z.strictObject({ lowest: z.number().min(0), highest: z.number().positive().max(0.5) }).refine((strike) => strike.lowest < strike.highest, 'the lowest strike lies below the highest'),
  /** The smallest hedge a dealer writes, dollars; and the most hedges a bank holds at once. */
  smallestNotional: z.number().positive(),
  mostHedges: z.number().int().min(1).max(200),
  /** The least capital category at which a dealer will write a bank a new hedge. */
  leastCategory: z.enum(PCA_CATEGORIES),
  /**
   * Cash posted with the dealer: a share of each swap's notional from the day it is struck, and
   * what the swaps together have lost. It earns `rate`. A bought option takes none.
   */
  margin: z.strictObject({ initialShareOfNotional: share, rate: z.strictObject({ benchmark: z.enum(BENCHMARKS), spread: z.number().min(-0.05).max(0.05) }) }),
  /** The risk weight of what a dealer owes the bank on its hedges and of the cash posted with it. */
  riskWeight: z.number().min(0).max(1.5),
  /** Mortgages held for sale sold forward (07 §11): what that costs, as a share of what is sold. The share a bank sells forward is its mortgage rule's (`player/policies.json`). */
  forwardSales: z.strictObject({ cost: share }),
  source: z.string().min(1),
});
export type HedgesConfig = z.infer<typeof hedgesConfigSchema>;
export const hedgesConfig: HedgesConfig = parseConfig('treasury/hedges.json', hedgesConfigSchema, raw);
