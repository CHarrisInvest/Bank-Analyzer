import { z } from 'zod';
import raw from '../data/ui/business-health.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const sentence = z.string().min(1);
const words = <K extends string>(...keys: readonly K[]) => z.strictObject(Object.fromEntries(keys.map((key) => [key, sentence])) as Record<K, typeof sentence>);
/** A sentence with these figures in it, each once. */
const holding = (...figures: readonly string[]) => sentence.refine((text) => figures.every((figure) => text.split(`{${figure}}`).length === 2), `It must hold ${figures.join(' and ')}`);
const named = z.strictObject({ name: sentence, says: sentence });
const why = z.strictObject({ short: sentence, says: sentence });

/**
 * What Businesses > Business health says of a line (12_business_lines.md §6): how it does in a sentence, what its result changed
 * by, how far it is from covering its costs, and the two ways of sharing overhead. The figures are the engine's. No save digests
 * this file.
 */
export const businessHealthUiSchema = versioned(1, {
  spans: words('month', 'quarter', 'ytd', 'trailing'),
  sorts: words('contribution', 'trend'),
  sorted: words('contribution', 'trend'),
  /** A line that pays its whole way; one that pays its own costs alone; one that does not; one with nothing in the months told. */
  readings: words('pays', 'ownOnly', 'loses', 'none'),
  sums: holding('revenue', 'own', 'left', 'common'),
  /** What a line would be under the other way of sharing, where that is something else. */
  flips: words('pays', 'ownOnly'),
  change: words('says', 'untold', 'none', 'noBefore', 'first', 'shared', 'began', 'ended'),
  groups: words('volume', 'price', 'rest'),
  parts: z.strictObject({ balances: named, work: named, rate: named, fee: named, interest: named, fees: named, gains: named, ftp: named, provision: named, direct: named, allocated: named, overhead: named }),
  breakEven: z.strictObject({ ...words('reached', 'book', 'says', 'before', 'month', 'service', 'carry').shape, over: why, more: holding('amount'), pace: holding('months'), average: holding('months') }),
  why: z.strictObject({ early: why, closing: why, idle: why, empty: why, never: why, unknown: why }),
  sharing: z.strictObject({
    ...words('says', 'money', 'when', 'unshared').shape,
    ways: z.strictObject({ revenue: named, rwa: named }),
    signed: holding('month', 'way'),
  }),
});
export type BusinessHealthUi = z.infer<typeof businessHealthUiSchema>;
export const businessHealthUi: BusinessHealthUi = parseConfig('ui/business-health.json', businessHealthUiSchema, raw);
