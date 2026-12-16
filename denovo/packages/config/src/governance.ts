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
