import { z } from 'zod';
import raw from '../data/businesses/abl.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const count = z.int().nonnegative(), positive = count.positive(), share = z.number().positive().max(1);
const band = z.tuple([positive, positive]).refine(([a, b]) => a <= b);
export const ablSchema = versioned(2, {
  source: z.string().nonempty(), scale: positive, limit: positive, maximum: positive.max(500),
  house: share, aggregate: share, usage: share, receivable: share, inventory: share, inventoryCap: share,
  largest: share, concentration: share, exclusion: share, reserve: share, stockRatio: share,
  collection: share, dilution: share, obsolete: share, stressMark: share, liquidationCost: share,
  stale: positive, age: positive, auditEvery: positive, audit: positive, chargeAfter: positive, stopAfter: positive,
  bands: z.strictObject({ units: band, months: band })
}).refine(q => q.house <= q.aggregate && q.stopAfter < q.chargeAfter && q.stale <= q.age && q.inventory <= q.receivable);
export const abl = parseConfig('businesses/abl', ablSchema, raw);
export const ablContract = z.strictObject({
  accepted: z.boolean(), reviewed: z.boolean(), expires: positive, limit: positive.max(abl.limit),
  owned: z.literal(true), perfected: z.literal(true), firstLien: z.literal(true),
  receivable: share.max(abl.receivable).multipleOf(0.000001), inventory: share.max(abl.inventory).multipleOf(0.000001)
});
const notice = z.strictObject({
  id: positive, status: z.enum(['normal', 'missed', 'cure', 'failed', 'renew', 'review', 'withdraw', 'discharge', 'liquidate']),
  hold: z.boolean().optional(), collateral: z.enum(['stale', 'disputed', 'junior', 'unowned', 'auditFailed', 'verified', 'aged']).optional(),
  dilution: z.number().min(0).max(1).optional(), mark: z.number().min(0).max(1).optional(),
  verified: z.literal(true).optional(), failedAt: count.optional(), proceeds: count.optional()
}).refine(n => (!['withdraw', 'discharge', 'liquidate', 'cure'].includes(n.status) && n.collateral !== 'verified' || n.verified) &&
  (n.status === 'liquidate') === (n.proceeds !== undefined) &&
  (n.status === 'review' || ['liquidate', 'discharge'].includes(n.status) === (n.failedAt !== undefined)));
export const ablOrders = z.strictObject({
  notices: z.array(notice).max(abl.maximum).refine(a => new Set(a.map(n => n.id)).size === a.length),
  successor: z.strictObject({ name: z.string().trim().nonempty(), accepted: z.boolean(), consent: z.boolean() }).optional()
});
export type AblOrders = z.infer<typeof ablOrders>;
export const ablInput = z.strictObject({
  underwriting: z.strictObject({
    openingEntries: count, netCash: z.int(), deposits: count, cashFloor: z.number().min(0).max(1),
    seniorCash: count, seniorRisk: count, priorUnused: count, serviceRoom: z.number().nonnegative(),
    equity: z.int(), totalCapital: z.int(), tier1: z.int(), rwa: z.number().nonnegative(), leverageAssets: z.number(),
    leverageTarget: share, houseLimitShare: z.number().nonnegative(), authorized: z.boolean()
  }),
  orders: ablOrders, disrupted: z.boolean(), exit: z.boolean(), eligible: z.boolean(),
  cash: count, capital: count, cet1: z.int(), total: z.int(), leverage: z.int(), cet1Target: share, totalTarget: share, single: count, aggregate: count, flow: count, sources: z.array(z.strictObject({ product: z.enum(["ci_line", "ci_term"]), tier: count, before: count, after: count })),
  stress: z.number().min(0).max(1), sofr: z.number(), defaults: z.array(positive),
  demand: z.number().nonnegative()
});
export type AblInput = z.infer<typeof ablInput>;
