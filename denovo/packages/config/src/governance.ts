import { z } from 'zod';
import raw from '../data/player/governance.json' with { type: 'json' };
import { versioned, parseConfig } from './parse';
const score = z.number().min(0).max(100);
const share = z.number().positive().max(1);
const weights = z
  .array(score)
  .length(7)
  .refine((w) => w.reduce((a, b) => a + b, 0) === 100);
export const governanceSchema = versioned(1, {
  source: z.string(),
  distributions: z.strictObject({ review: z.int().min(1).max(2), extended: z.literal(2), maxLag: z.int().nonnegative(), validity: z.int().positive() }),
  open: score,
  concern: score,
  review: score,
  remove: score,
  quarters: z.int().positive(),
  memory: share.lt(1),
  near: share,
  capitalSpan: share,
  largeLoss: share,
  late: share,
  startingExpense: share,
  growth: share,
  growthSpan: share,
  roa: share,
  profitSpan: share,
  returnSpan: share,
  startup: weights,
  established: weights,
  groupWeight: share,
  peerWeight: share,
  incentiveShare: share,
  payCap: share,
  riskCommittee: z.number().positive(),
  compCommittee: z.number().positive(),
  majorRaise: share,
  expires: z.int().positive(),
  maxGrowth: share,
  maxRoa: share,
  costLimit: share,
  earnBack: z.number().positive(),
  votes: z.strictObject({ organizers: score, local: score, community: score }),
}).refine(
  (r) =>
    r.remove < r.review &&
    r.review < r.concern &&
    r.concern < r.open &&
    r.compCommittee >= r.riskCommittee &&
    r.maxGrowth >= r.growth &&
    r.maxRoa >= r.roa,
);
export const governanceConfig = parseConfig('player/governance.json', governanceSchema, raw);

// Common stock only. A zero lag means cash delivery in the declaration window.
const entity = z.union([z.literal(1), z.literal(2)]);
const amount = z.int().positive();
const ordinary = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  z.strictObject({ kind: z.literal('payout'), rate: share }),
  z.strictObject({ kind: z.literal('fixed'), cents: amount,
    growth: z.union([z.strictObject({ rate: share }), z.strictObject({ cents: amount })]).optional() }),
]);
const instruction = { entity, authorized: z.literal(true) };
const terms = { ...instruction, lag: z.int().nonnegative(), seekExcess: z.boolean() };
export const dividendSchema = z.discriminatedUnion('action', [
  z.strictObject({ ...terms, action: z.literal('policy'), policy: ordinary,
    mode: z.enum(['manual', 'policy', 'delegated']), limit: amount }),
  z.strictObject({ ...terms, action: z.literal('special'), amount, declare: z.int().nonnegative() }),
  z.strictObject({ ...instruction, action: z.literal('declare') }),
  z.strictObject({ ...instruction, action: z.literal('cancel'), id: amount }),
]);
export type DividendCommand = z.infer<typeof dividendSchema>;
