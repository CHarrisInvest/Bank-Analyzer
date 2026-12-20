import { z } from 'zod';
import raw from '../data/businesses/ndfi.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const count = z.int().nonnegative(), positive = count.positive(), share = z.number().positive().max(1);
const band = z.tuple([positive, positive]).refine(([a, b]) => a <= b);
export const ndfiSchema = versioned(1, {
  source: z.string().nonempty(), scale: positive, limit: positive, maximum: positive.max(500),
  house: share, aggregate: share, usage: share, advance: share, concentration: share,
  investors: positive.min(2).max(100), multiple: positive, sponsors: positive, contacts: positive,
  callEvery: positive, lag: positive, tighten: share, stressDraw: share,
  auditEvery: positive, audit: positive, chargeAfter: positive, stopAfter: positive,
  specialty: z.strictObject({ months: positive, usage: share, spread: share, upfront: share, ttcNco: share, severeNco: share, lgd: share }),
  bands: z.strictObject({ units: band, months: band })
}).refine(q => q.house <= q.aggregate && q.stopAfter < q.chargeAfter && q.specialty.ttcNco <= q.specialty.severeNco &&
  q.specialty.severeNco <= q.specialty.lgd && q.specialty.months > 12 && q.lag < q.callEvery);
export const ndfi = parseConfig('businesses/ndfi', ndfiSchema, raw);
export const ndfiContract = z.strictObject({
  accepted: z.boolean(), reviewed: z.boolean(), expires: positive, limit: positive.max(ndfi.limit),
  advance: share.max(ndfi.advance), segment: z.enum(['fund', 'specialty', 'mixed']),
  binding: z.literal(true), exclusive: z.literal(true)
});
const notice = z.strictObject({
  id: positive, status: z.enum(['normal','missed','cure','failed','renew','withdraw','discharge','liquidate']),
  hold: z.boolean().optional(), amount: count.optional(), call: positive.optional(),
  enforceable: z.boolean().optional(), verified: z.literal(true).optional(), failedAt: count.optional(), proceeds: count.optional()
}).refine(n => ((!['withdraw','discharge','liquidate','cure'].includes(n.status) && !n.enforceable) || n.verified) &&
  (n.status === 'liquidate') === (n.proceeds !== undefined) &&
  ['liquidate','discharge'].includes(n.status) === (n.failedAt !== undefined));
const ids = z.array(positive).refine(a => new Set(a).size === a.length).optional();
export const ndfiOrders = z.strictObject({
  notices: z.array(notice).max(ndfi.maximum).refine(a => new Set(a.map(n => n.id)).size === a.length),
  excluded: ids, delayed: ids, defaults: ids, sponsors: ids,
  successor: z.strictObject({ name: z.string().trim().nonempty(), accepted: z.boolean(), consent: z.boolean() }).optional()
});
export type NdfiOrders = z.infer<typeof ndfiOrders>;
export const ndfiInput = z.strictObject({
  underwriting: z.strictObject({
    openingEntries: count, netCash: z.int(), deposits: count, cashFloor: z.number().min(0).max(1),
    seniorCash: count, seniorRisk: count, priorUnused: count, serviceRoom: z.number().nonnegative(),
    equity: z.int(), totalCapital: z.int(), tier1: z.int(), rwa: z.number().nonnegative(), leverageAssets: z.number(),
    leverageTarget: share, houseLimitShare: z.number().nonnegative(), authorized: z.boolean()
  }),
  orders: ndfiOrders, disrupted: z.boolean(), exit: z.boolean(), eligible: z.boolean(),
  cash: count, capital: count, cet1: z.int(), total: z.int(), leverage: z.int(), cet1Target: share, totalTarget: share, single: count, aggregate: count, flow: count, fund: count, specialty: count, equityReturn: z.number(), tightening: z.number(),
  stress: z.number().min(0).max(1), sofr: z.number(), defaults: z.array(positive),
  demand: z.number().nonnegative()
});
export type NdfiInput = z.infer<typeof ndfiInput>;
