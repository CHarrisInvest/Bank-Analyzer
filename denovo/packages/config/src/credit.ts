import { z } from 'zod';
import raw from '../data/credit/tiers.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const TIERS = 5;
const perTier = <T extends z.ZodType>(item: T) => z.array(item).length(TIERS);

const tierSet = z.strictObject({
  names: perTier(z.string().min(1)),
  /** Loss rate of each tier relative to the middle tier. */
  pdMultiplier: perTier(z.number().positive()),
  /** Added to the product's rate for each tier, decimal. */
  rateAdd: perTier(z.number().min(-0.05).max(0.2)),
  /** Share of applications in each tier in a normal economy; adds to 1. */
  applicantMix: perTier(z.number().min(0).max(1)).refine((mix) => Math.abs(mix.reduce((a, b) => a + b, 0) - 1) < 1e-9, 'applicant mix must add to 1'),
});

/** Credit tiers, credit standards and pricing levels (07_lending_and_credit.md §2-§3, appendix B §3). */
export const tiersConfigSchema = versioned(1, {
  labels: perTier(z.string().min(1)),
  consumer: tierSet,
  commercial: tierSet,
  /** Credit standards levels 1 (very loose) to 5 (very tight): approval rate by tier and the effect on losses. */
  standards: z
    .array(
      z.strictObject({
        level: z.number().int().min(1).max(5),
        name: z.string().min(1),
        approval: perTier(z.number().min(0).max(1)),
        pdMultiplier: z.number().positive(),
        lgdMultiplier: z.number().positive(),
      }),
    )
    .length(5)
    .refine((levels) => levels.every((l, i) => l.level === i + 1), 'standards levels must be 1 to 5 in order'),
  defaultStandardsLevel: z.number().int().min(1).max(5),
  /**
   * Pricing levels 1 (aggressive) to 5 (high): where the offered rate sits among market rates,
   * as a percentile and as the same thing in units of the market's rate dispersion.
   */
  pricingLevels: z
    .array(z.strictObject({ level: z.number().int().min(1).max(5), name: z.string().min(1), marketPercentile: z.number().min(0).max(1), dispersions: z.number().min(-3).max(3) }))
    .length(5)
    .refine((levels) => levels.every((l, i) => l.level === i + 1), 'pricing levels must be 1 to 5 in order'),
  defaultPricingLevel: z.number().int().min(1).max(5),
});
export type TiersConfig = z.infer<typeof tiersConfigSchema>;

export const tiersConfig: TiersConfig = parseConfig('credit/tiers.json', tiersConfigSchema, raw);
