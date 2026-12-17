import { z } from 'zod';
import raw from '../data/corporate/trading.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const f = z.number().min(0).max(1),
  n = z.number().nonnegative(),
  count = z.int().positive();
const tier = z.strictObject({
  beta: n,
  speed: f.positive(),
  sigma: f,
  turnover: f.positive(),
  inactive: f.lt(1),
  spread: f,
  coverage: count,
});
export const tradingSchema = versioned(1, {
  source: z.string(),
  otc: tier,
  national: tier,
  premier: tier,
  sector: z.strictObject({ equity: n, slope: n, credit: n, stress: n, failure: n, maximum: f.positive() }),
  market: z.strictObject({
    move: f.positive(),
    distress: f,
    thin: f.positive(),
    days: count,
    stale: count,
    flow: f,
    premium: f.min(0.01).max(0.02),
    demand: f.min(0.02).max(0.05),
    reversal: count,
    passive: f,
    lift: f,
    regional: count,
    large: count,
    smallRank: f,
    names: z.array(z.string().min(1)).length(4),
  }),
  news: z.strictObject({
    cut: f,
    minimum: f.min(0.05),
    maximum: f.max(0.15),
    duration: count.min(12).max(24),
    restart: f,
    step: f,
    watch: f,
    order: f,
    default: f,
    bound: f,
    beat: n,
    miss: n,
    oneOff: f,
    raise: f,
    streak: f,
  }),
  research: z.strictObject({
    micro: count,
    large: count,
    scale: count,
    trend: f,
    macro: n,
    peer: n,
    limit: f,
    uncertainty: f,
    trust: f,
    weight: f,
    revision: f,
    withdraw: f,
    score: f,
    width: f.positive(),
    epsilon: n.positive(),
    lastIssue: count.max(12),
    lastRevision: count.max(12),
    cooldown: count,
  }),
  votes: z.strictObject({
    meeting: count.min(4).max(5),
    insider: f,
    local: f,
    retail: f,
    institution: f,
    passive: f,
    quorum: f,
    support: f,
    alignment: f,
    performance: n,
    dissent: f,
    engagement: f,
    pay: f,
    trigger: f,
    discount: f,
    share: f,
    penalty: f,
    duration: count,
  }),
}).refine(
  (r) =>
    r.market.regional < r.market.large &&
    r.research.micro < r.research.large &&
    r.research.lastIssue <= r.research.lastRevision &&
    r.news.minimum <= r.news.cut &&
    r.news.cut <= r.news.maximum &&
    r.news.miss >= r.news.beat &&
    r.otc.speed < r.national.speed &&
    r.national.speed < r.premier.speed,
);
export const trading = parseConfig('corporate/trading.json', tradingSchema, raw);
export type TradingRules = typeof trading;

export const measures = ['eps', 'nii', 'expense', 'loans', 'deposits'] as const;
const range = z
  .tuple([z.number(), z.number()])
  .refine(([lo, hi]) => lo <= hi && Number.isSafeInteger(Math.round(lo)) && Number.isSafeInteger(Math.round(hi)));
const ranges = z
  .partialRecord(z.enum(measures), range)
  .refine((x) => Object.keys(x).length > 0 && measures.every((k) => k === 'eps' || (x[k]?.[0] ?? 0) >= -1));
const authority = { issuer: z.union([z.literal(1), z.literal(2)]), authorized: z.literal(true) };
const fiscal = { ...authority, year: z.int().positive() };
export const disclosureCommand = z.union([
  z.strictObject({ ...fiscal, action: z.enum(['issue', 'revise']), ranges }),
  z.strictObject({ ...fiscal, action: z.literal('withdraw') }),
  z.strictObject({
    ...authority,
    action: z.literal('respond'),
    campaign: z.int().nonnegative(),
    response: z.enum(['engage', 'decline']),
  }),
]);
export type DisclosureCommand = z.infer<typeof disclosureCommand>;
export type Ranges = z.infer<typeof ranges>;
