import { z } from 'zod';
import raw from '../data/treasury/rate-risk.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const move = z.number().min(-0.1).max(0.1);
const limit = z.strictObject({ house: z.number().min(0), lowest: z.number().min(0), highest: z.number().positive() }).refine((entry) => entry.lowest <= entry.house && entry.house <= entry.highest, 'the house’s figure lies between the lowest and the highest');

/**
 * A change in market rates that the bank is measured against (09_securities_alm_irr.md §5). A
 * `parallel` shock moves every rate at once and stays; a `ramp` reaches the same move evenly
 * over so many months; a `twist` moves short rates by one amount and long rates by another.
 */
const scenario = z.discriminatedUnion('kind', [
  z.strictObject({ id, label: z.string().min(1), kind: z.literal('parallel'), shift: move }),
  z.strictObject({ id, label: z.string().min(1), kind: z.literal('ramp'), shift: move, months: z.number().int().min(2).max(36) }),
  z.strictObject({ id, label: z.string().min(1), kind: z.literal('twist'), short: move, long: move }),
]);
export type RateScenario = z.infer<typeof scenario>;

/** The two measures a board limits (09 §5): net interest income over a year, and the economic value of equity. */
export const RATE_RISK_MEASURES = ['netInterestIncome', 'economicValue'] as const;
export type RateRiskMeasure = (typeof RATE_RISK_MEASURES)[number];

/** Interest-rate risk (09_securities_alm_irr.md §4, §5): the repricing buckets, the shocks, the board's limits, and what is assumed of deposits without a term. */
export const rateRiskConfigSchema = versioned(1, {
  /** The repricing buckets, shortest first: each takes what reprices or comes due up to `toMonths` months from now and after the bucket before; the last takes the rest. */
  buckets: z
    .array(z.strictObject({ id, label: z.string().min(1), toMonths: z.number().int().min(0).nullable() }))
    .min(3)
    .refine((buckets) => buckets[0]?.toMonths === 0 && buckets.at(-1)?.toMonths === null && buckets.slice(0, -1).every((bucket, i) => bucket.toMonths !== null && (i === 0 || bucket.toMonths > (buckets[i - 1]?.toMonths ?? 0))), 'the first bucket is overnight, each after it ends later than the one before, and the last has no end'),
  /** The spans net interest income is simulated over, months. */
  horizonsMonths: z.array(z.number().int().min(1).max(60)).min(1),
  scenarios: z.array(scenario).min(1).refine((list) => new Set(list.map((entry) => entry.id)).size === list.length, 'scenario ids must be unique'),
  /** A twist moves rates of `shortMonths` and under by its short move, those of `longMonths` and over by its long one, and those between by a straight line. */
  twist: z.strictObject({ shortMonths: z.number().int().min(1), longMonths: z.number().int().min(2) }).refine((twist) => twist.shortMonths < twist.longMonths, 'the short end lies before the long end'),
  /**
   * The board's limits: for a move of each of `shocks` either way, the most that net interest
   * income over `horizonMonths`, and the economic value of equity, may fall, as a share of what
   * they are with rates unmoved. Each shock must be a parallel scenario, up and down.
   */
  limits: z
    .strictObject({ shocks: z.array(z.number().positive().max(0.1)).min(1), horizonMonths: z.number().int().min(1).max(60), netInterestIncome: z.array(limit), economicValue: z.array(limit) })
    .refine((limits) => limits.netInterestIncome.length === limits.shocks.length && limits.economicValue.length === limits.shocks.length, 'each measure has a limit for each shock'),
  /** The scenario the one-figure indicator of asset sensitivity is read from. */
  indicator: id,
  /** Deposits without a term (09 §4). */
  nonMaturity: z.strictObject({
    /**
     * The average life a bank opens assuming for each kind of depositor: what the kind's ordinary
     * turnover gives, and no more than `houseMost` years; `other` for money of no county market.
     * A bank may set it between `lowest` and `highest`.
     */
    lifeYears: z.strictObject({ houseMost: z.number().positive(), lowest: z.number().positive(), highest: z.number().positive(), other: z.number().positive() }).refine((life) => life.lowest <= life.other && life.other <= life.highest && life.lowest <= life.houseMost && life.houseMost <= life.highest, 'the house’s figures lie between the lowest and the highest'),
    /** What is left of such a deposit after this many months is taken to leave then. */
    longestMonths: z.number().int().min(12).max(480),
    /**
     * When an assumption is called out. `beta`: the assumed beta is this far from what the bank's
     * deposits have come to be paid, once the policy rate has moved `policyMove` since it last
     * turned (a smaller move says more of who has joined the bank than of what they are paid).
     * `decay`: the pace its deposits leave at is this share faster, or slower, than the assumed
     * lives have it, once it has been watched for `afterMonths`.
     */
    divergence: z.strictObject({ beta: z.number().positive().max(1), policyMove: z.number().positive().max(0.1), decay: z.number().positive().max(5), afterMonths: z.number().int().min(1).max(60) }),
  }),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  const parallel = (shift: number) => config.scenarios.some((entry) => entry.kind === 'parallel' && Math.abs(entry.shift - shift) < 1e-12);
  config.limits.shocks.forEach((shock, i) => {
    if (!parallel(shock) || !parallel(-shock)) ctx.addIssue({ code: 'custom', path: ['limits', 'shocks', i], message: 'a limit is set against a parallel scenario of its size, up and down' });
  });
  if (!config.limits.shocks.every((shock, i) => i === 0 || shock > (config.limits.shocks[i - 1] ?? 0))) ctx.addIssue({ code: 'custom', path: ['limits', 'shocks'], message: 'the shocks are listed smallest first' });
  if (!config.horizonsMonths.includes(config.limits.horizonMonths)) ctx.addIssue({ code: 'custom', path: ['limits', 'horizonMonths'], message: 'the limits are judged over one of the spans simulated' });
  if (!config.scenarios.some((entry) => entry.id === config.indicator)) ctx.addIssue({ code: 'custom', path: ['indicator'], message: 'the indicator names a scenario' });
});
export type RateRiskConfig = z.infer<typeof rateRiskConfigSchema>;
export const rateRiskConfig: RateRiskConfig = parseConfig('treasury/rate-risk.json', rateRiskConfigSchema, raw);
