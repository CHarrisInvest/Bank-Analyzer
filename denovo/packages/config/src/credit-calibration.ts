import { z } from 'zod';
import raw from '../data/credit/calibration.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const month = z.string().regex(/^\d{4}-\d{2}$/);
const span = z.strictObject({ from: month, to: month });
/** A figure of the model over the figure it is held to: the range it must fall in. */
const ratio = z.strictObject({ low: z.number().positive(), high: z.number().positive() }).refine((band) => band.low <= band.high, 'low must not exceed high');

/**
 * How the credit model is held to the record (22_calibration_and_validation.md §1, §7): a book
 * of every loan product is run through the economy as it went, and through the forecast's
 * severe scenario, and its losses are set against the Federal Reserve's charge-off rates and
 * the figures of appendix B. `pnpm sim:calibrate --layer credit` reports each and writes what
 * each product's `credit.cycle` should be.
 */
export const creditCalibrationConfigSchema = versioned(1, {
  replay: z.strictObject({
    /** The first month whose losses are counted; the months before it only season the book. */
    from: month,
    /** Months the book is run before the history begins, in the economy of the history's first month. */
    warmUpMonths: z.number().int().min(0),
    /** Yearly growth of the book's lending. */
    bookGrowth: z.number().min(-0.2).max(0.5),
    /** The natural rate of unemployment over the history, which carries no series of it. */
    naturalUnemployment: z.number().positive().max(0.2),
    /** Stretches left out of every average and fit, and why. */
    exclude: z.array(z.strictObject({ from: month, to: month, reason: z.string().min(1) })),
  }),
  /**
   * The severe recession of the history and its aftermath. A product's worst quarter in it is
   * held to its `severeNco`, and its losses over the rest of the history to its `ttcNco`:
   * appendix B gives the severe recession a figure of its own, and its figure for the cycle is
   * the run of ordinary years and recessions (read so, it matches the release kind by kind).
   */
  episode: span,
  /** Products whose worst quarter of the episode is held to another figure, and why. */
  peakInEpisode: z.record(z.string(), z.strictObject({ peak: z.number().positive().max(0.5), reason: z.string().min(1) })),
  /** The forecast's severely adverse scenario, run from the start of play. */
  severe: z.strictObject({ months: z.number().int().min(12).max(120) }),
  /** The kinds of loan the Federal Reserve reports, and the products each is made of. `id` is the release's kind in `macro/credit-history.json`. */
  categories: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        label: z.string().min(1),
        products: z.array(z.string().min(1)).min(1),
        /** The least correlation this kind is held to, where it is not the one of `bands`, and why. */
        correlation: z.number().min(-1).max(1).optional(),
        note: z.string().min(1).optional(),
      }),
    )
    .min(1),
  bands: z.strictObject({
    /** A product's losses over the history against `ttcNco`, and its worst quarter of the episode against `severeNco`. */
    productMean: ratio,
    productPeak: ratio,
    /** A kind of loan's average and worst quarter of the episode against the release's, how many quarters apart the two peaks may fall, and the least correlation of the two series. */
    categoryMean: ratio,
    categoryPeak: ratio,
    categoryPeakQuarters: z.number().int().min(0),
    categoryCorrelation: z.number().min(-1).max(1),
    /** A product's worst quarter in the severe scenario against `severeNco`. */
    severePeak: ratio,
    /** A kind of loan's delinquency rate (30 days or more past due, and not accruing) against the release's: over the ordinary years, and at its highest in the episode. */
    delinquencyMean: ratio,
    delinquencyPeak: ratio,
  }),
});
export type CreditCalibrationConfig = z.infer<typeof creditCalibrationConfigSchema>;

export const creditCalibrationConfig: CreditCalibrationConfig = parseConfig('credit/calibration.json', creditCalibrationConfigSchema, raw);
