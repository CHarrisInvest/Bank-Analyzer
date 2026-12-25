import { z } from 'zod';
import raw from '../data/macro/shocks.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);
const source = z.string().min(1);
/** What a month's storms do for each unit of the value of a county's buildings destroyed, and the most they do together. */
const dip = z.strictObject({ perShare: z.number().min(0).max(5), most: share });
/** First and last month after the strike, the strike's own month being 0. */
const months = z.tuple([z.number().int().min(1), z.number().int().max(120)]).refine(([first, last]) => first <= last, 'the first month must not be after the last');
const summing = (parts: Readonly<Record<string, number>>) => Math.abs(Object.values(parts).reduce((sum, part) => sum + part, 0) - 1) < 1e-9;

/**
 * Shocks shared by the whole economy (04_macro_economy.md §5): what a storm, flood or fire does to a
 * county beside what it costs an insurer. How often and how hard each county is struck is data with
 * `macro/regional.json`; how far a storm reaches, the value of buildings and the insured share are in
 * `businesses/insurer.json`, once for every owner.
 */
export const shocksConfigSchema = versioned(1, {
  /** `drawn` false: no storm is drawn for the nation. For proof, and no choice of the player's. */
  storms: z.strictObject({ drawn: z.boolean(), source }),
  /** The dip in a county's jobs and income in the month of a strike, which fades as the county's own departures do: points of the unemployment rate, and a share of income. */
  jobs: z.strictObject({ unemployment: dip, income: dip, source }),
  /** Money that comes to a county's accounts and leaves them again: the part of insurers' payments that passes through them, and federal aid as a share of the damage; over which months, and to which kinds of depositor by what they hold. */
  aid: z
    .strictObject({ throughAccounts: share, federal: share, in: months, out: months, segments: z.array(z.string().min(1)).min(1).refine((ids) => new Set(ids).size === ids.length, 'each segment must appear once'), source })
    .refine((aid) => aid.in[1] < aid.out[0], 'the money must have come before it leaves'),
  /** What is borrowed to rebuild, as a share of the damage, over which months, and split over which loan markets. */
  rebuilding: z.strictObject({ borrowed: share, months, markets: z.record(z.string().min(1), share).refine(summing, 'the loan markets must take the whole between them'), source }),
  /** Paying loans that fall behind for each unit of buildings destroyed, on real property and other; the most of them; and of those, the share in real trouble. `realProperty`: the collateral of loan products that is land and buildings. */
  late: z.strictObject({ property: z.number().min(0).max(20), other: z.number().min(0).max(20), most: share, troubled: share, realProperty: z.array(z.string().min(1)).min(1), source }),
  /** The bank's offices: from which share of a county's buildings destroyed they shut, and for how many months with the strike's own; and what each that shuts costs to clear, dollars at opening prices. */
  offices: z.strictObject({
    closed: z.array(z.strictObject({ from: share, months: z.number().int().min(1).max(24) })).min(1).refine((steps) => steps.every((step, i) => i === 0 || (step.from > (steps[i - 1]?.from ?? 0) && step.months >= (steps[i - 1]?.months ?? 0))), 'the steps must rise'),
    cleanUp: z.number().min(0),
    source,
  }),
  /** Outside companies that fail. `drawn` false: none is drawn, for proof. The odds of one in a year; for how many months its work stops, each as likely; and what it costs: so many months of a platform's fees, or a share of what a line paid to open with it, and dollars at opening prices at the least. */
  suppliers: z.strictObject({ drawn: z.boolean(), annual: share, months: z.tuple([z.number().int().min(1), z.number().int().max(24)]).refine(([least, most]) => least <= most, 'the least must not be over the most'), platformMonths: z.number().min(0).max(24), ofSetup: share, least: z.number().min(0), source }),
});
export type ShocksConfig = z.infer<typeof shocksConfigSchema>;

export const shocksConfig: ShocksConfig = parseConfig('macro/shocks.json', shocksConfigSchema, raw);
