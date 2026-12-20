import { z } from 'zod';
import { parseConfig, versioned } from './parse';
import raw from '../data/businesses/dealer.json' with { type: 'json' };
import { brokerageContract } from './brokerage';

const p = z.int().positive(),
  f = z.number().min(0).max(1),
  yes = z.literal(true);
const band = z.tuple([p, p]).refine(([low, high]) => low < high);
export const dealerSchema = versioned(1, {
  source: z.string().min(1),
  membership: z.literal(6),
  filing: p,
  minimum: z.literal(25000000),
  debits: z.literal(0.02),
  haircut: f.positive(),
  assets: z.literal(50000000000),
  clearing: p,
  custody: f,
  execution: f,
  principal: z.literal('1472'),
  interest: z.literal('4140'),
  product: z.literal('margin_loans'),
  loss: f,
  band,
  payback: band,
  study: z.strictObject({
    units: p.array().nonempty(),
    capital: p.array().nonempty(),
    ramp: p,
    months: p,
    setup: p,
    overhead: z.tuple([p, p]),
    turns: z.int().nonnegative().array().nonempty(),
    rates: f.array().nonempty(),
    stress: z.number().gte(1).array().nonempty(),
    managed: f.array().nonempty(),
    margin: f.array().nonempty(),
  }),
});
export const dealerConfig = parseConfig('businesses/dealer', dealerSchema, raw);
export const dealerContract = z.strictObject({
  sec: yes,
  sipc: yes,
  principal: yes,
  representatives: yes,
  segregated: yes,
  control: yes,
  clearing: z.string().trim().min(1).max(80),
  accepted: z.boolean(),
  brokerage: brokerageContract.refine(
    (t) => !t.credit,
    'Non-purpose loans require the separate bank channel',
  ),
});
export const dealerReceipt = z.strictObject({
  chargedMonth: z.int().nonnegative(),
  paid: p,
  cleared: yes,
  verified: yes,
});
export type DealerReceipt = z.infer<typeof dealerReceipt>;
export const delivery = z.strictObject({
  source: p,
  provider: z.string().trim().min(1).max(80),
  consent: f.positive(),
  portable: f,
  disputed: f,
  authorized: yes,
  release: yes,
  accepted: z.boolean(),
});
export type Delivery = z.infer<typeof delivery>;
