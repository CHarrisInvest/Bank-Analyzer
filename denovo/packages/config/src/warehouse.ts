import { z } from 'zod';
import raw from '../data/businesses/warehouse.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const count = z.int().nonnegative(), positive = count.positive(), share = z.number().positive().max(1);
const band = z.tuple([positive, positive]).refine(([a, b]) => a <= b);
export const warehouseSchema = versioned(2, {
  source: z.string().nonempty(), scale: positive, limit: positive, advance: share, term: z.literal(12),
  days: z.tuple([z.literal(15), z.literal(25)]), second: positive.max(29),
  usage: share, independent: share, boom: share, contacts: positive, maximum: positive.max(500),
  house: share, aggregate: share, stressMark: share, chargeAfter: positive,
  bands: z.strictObject({ units: band, months: band })
}).refine(x => x.independent + x.boom <= 1 && x.house <= x.aggregate && x.second + x.days[0] > 30);
export const warehouse = parseConfig('businesses/warehouse', warehouseSchema, raw);
export const warehouseContract = z.strictObject({
  accepted: z.boolean(), reviewed: z.boolean(), expires: positive,
  limit: positive.max(warehouse.limit), advance: share.min(0.01).max(warehouse.advance).multipleOf(0.000001),
  independent: z.literal(true), perfected: z.literal(true), closed: z.literal(true)
});
export const warehouseOrders = z.strictObject({
  notices: z.array(z.union([
    z.strictObject({ id: positive, status: z.enum(['delay', 'missed', 'failed', 'ineligible', 'hold', 'renew', 'cure']) }),
    z.strictObject({ id: positive, status: z.literal('withdraw'), verified: z.literal(true), parcel: z.string().nonempty() }),
    z.strictObject({ id: positive, status: z.literal('discharge'), verified: z.literal(true), failedAt: count })
  ]))
    .max(warehouse.maximum).refine(a => new Set(a.map(n => n.id)).size === a.length),
  successor: z.strictObject({ name: z.string().trim().nonempty(), accepted: z.boolean(), consent: z.boolean() }).optional()
});
export type WarehouseOrders = z.infer<typeof warehouseOrders>;
export const warehouseInput = z.strictObject({
  underwriting: z.strictObject({
    openingEntries: count, netCash: z.int(), deposits: count, cashFloor: z.number().min(0).max(1),
    seniorCash: count, seniorRisk: count, priorUnused: count, serviceRoom: z.number().nonnegative(),
    equity: z.int(), totalCapital: z.int(), tier1: z.int(), rwa: z.number().nonnegative(), leverageAssets: z.number(),
    leverageTarget: share, houseLimitShare: z.number().nonnegative(), authorized: z.boolean()
  }),
  orders: warehouseOrders, disrupted: z.boolean(), exit: z.boolean(), eligible: z.boolean(),
  cash: count, capital: count, cet1: z.int(), total: z.int(), leverage: z.int(), cet1Target: share, totalTarget: share, single: count, aggregate: count, stock: count, flow: count,
  stress: z.number().min(0).max(1), sofr: z.number(), defaults: z.array(positive),
  demand: z.number().nonnegative(), season: z.number().nonnegative()
});
export type WarehouseInput = z.infer<typeof warehouseInput>;
