import { z } from 'zod';
import raw from '../data/businesses/correspondent.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const count = z.int().nonnegative(),
  positive = count.positive(),
  fraction = z.number().min(0).max(1);
const band = z.tuple([positive, positive]).refine(([lo, hi]) => lo <= hi);
export const correspondentSchema = versioned(2, {
  source: z.string().nonempty(),
  scale: positive,
  roster: positive.max(500),
  contacts: positive,
  turnover: fraction,
  referral: fraction,
  deposit: positive,
  placement: positive,
  line: positive,
  usage: fraction,
  transactions: positive,
  processing: positive,
  outageCost: positive,
  depositSpread: fraction,
  placementSpread: fraction,
  priceStep: fraction,
  house: fraction,
  aggregate: fraction,
  watchLoss: fraction,
  weight: z.literal(0.2),
  asset: z.literal('1130'),
  income: z.literal('4215'),
  bands: z.strictObject({ units: band, months: band }),
}).refine((x) => x.house <= x.aggregate && x.priceStep <= x.depositSpread && x.contacts <= x.roster);
export const correspondent = parseConfig('businesses/correspondent', correspondentSchema, raw);
export const agreement = z.strictObject({
  domestic: z.literal(true),
  accepted: z.boolean(),
  expires: positive,
  reviewed: z.boolean(),
  limit: count.max(correspondent.line),
  placement: count.max(correspondent.placement),
});
// External notices are one-period evidence, not recurring player mandates.
export const notice = z
  .strictObject({
    id: positive.max(correspondent.roster),
    status: z.enum(['current', 'watch', 'failed', 'blocked', 'withdraw', 'draw', 'receipt', 'missed', 'nonaccrual', 'released', 'returned', 'discharge', 'placementReceipt']),
    returned: positive.optional(),
    receipt: positive.optional(),
    chargedMonth: count.optional(),
    verified: z.literal(true).optional(),
  })
  .refine(n => n.status === 'returned' ? !!n.returned : n.returned === undefined)
  .refine((n) =>
    n.status === 'receipt' || n.status === 'placementReceipt'
      ? !!n.receipt && n.chargedMonth !== undefined && n.verified === true
      : n.status === 'discharge' ? n.receipt === undefined && n.chargedMonth !== undefined && n.verified === true
        : n.receipt === undefined && n.chargedMonth === undefined && n.verified === undefined,
  );
export const instructions = z.strictObject({
  notices: z
    .array(notice)
    .max(correspondent.roster)
    .refine((a) => new Set(a.map((n) => n.id)).size === a.length),
  recall: z.boolean(),
  successor: z.strictObject({ name: z.string().nonempty(), accepted: z.boolean() }).optional(),
});
export type Instructions = z.infer<typeof instructions>;

export const interbankInputs = z.strictObject({
  orders: instructions,
  disrupted: z.boolean(), exiting: z.boolean(),
  run: z.boolean(),
  defaults: z.array(positive.max(correspondent.roster)).refine((a) => new Set(a).size === a.length),
  funds: z.number(),
  stress: fraction,
  cap: fraction,
  settlement: count,
  capacity: count,
  room: count,
  single: z.int(),
  aggregate: z.int(),
  renew: z.boolean(),
  priorExpense: count,
});
export type InterbankInputs = z.infer<typeof interbankInputs>;
