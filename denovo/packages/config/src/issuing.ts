import { z } from 'zod';
import raw from '../data/businesses/issuing.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
const fraction = z.number().min(0).max(1),
  positive = z.int().positive(),
  five = z.array(fraction).length(5);
export const issuingSchema = versioned(1, {
  source: z.string().nonempty(),
  season: z.array(z.number().positive()).length(12),
  income: z.tuple([positive, positive]),
  multiples: five,
  mix: five,
  approve: five,
  payment: fraction.positive(),
  revolve: fraction,
  businessSpend: z.number().positive(),
  stressDraw: fraction,
  network: fraction,
  fraud: fraction,
  premium: fraction,
  coBrand: fraction,
  lift: fraction,
  conversion: positive,
  consent: fraction,
  issue: positive,
  collection: fraction,
  step: fraction,
  premiumPrice: fraction,
  points: positive,
  reviewMonths: positive,
  study: z.strictObject({
    cash: fraction,
    interchange: fraction,
    processor: fraction,
    fixed: positive,
    setup: positive,
    prime: fraction,
    ftp: fraction,
    cac: positive,
    ramp: positive,
    months: positive,
    band: z.tuple([positive, positive]),
  }),
}).refine(
  (q) =>
    Math.abs(q.mix.reduce((a, b) => a + b, 0) - 1) < 1e-9 &&
    Math.abs(q.season.reduce((a, b) => a + b, 0) - 12) < 1e-9 &&
    q.study.band[0] < q.study.band[1] &&
    [q.multiples, q.approve].every((xs) => xs.every((x, i) => x > 0 && (!i || x <= Number(xs[i - 1])))),
);
export const issuingConfig = parseConfig('businesses/issuing', issuingSchema, raw);
const id = z.string().regex(/^[a-z][a-zA-Z0-9_]*$/);
export const issuePolicy = z.strictObject({
  tier: positive.max(5),
  line: z.number().min(0.25).max(2),
  review: z.enum(['hold', 'raise', 'cut']),
  spread: z.number().min(0.02).max(0.3),
  annual: z.int().min(0).max(100000),
  reward: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('none') }),
    z.strictObject({ kind: z.literal('premium') }),
    z.strictObject({ kind: z.literal('cash'), rate: z.number().min(0.01).max(0.02) }),
  ]),
});
export const processor = z
  .strictObject({
    processor: id,
    accepted: z.boolean(),
    expires: positive,
    interchange: z.number().min(0.018).max(0.022),
    processing: z.number().positive().max(0.02),
    businessShare: fraction,
    coBrand: id.optional(),
    conversion: z.strictObject({ agent: positive, issuer: id, release: z.literal(true) }).optional(),
    policy: issuePolicy,
  })
  .refine((t) => !t.coBrand || t.policy.reward.kind !== 'none');
export type Processor = z.infer<typeof processor>;
export type IssuePolicy = z.infer<typeof issuePolicy>;
