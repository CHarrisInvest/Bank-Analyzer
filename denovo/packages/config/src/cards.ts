import { z } from 'zod';
import raw from '../data/businesses/cards.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const rate = z.number().min(0).max(1);
const money = z.int().nonnegative();
const bps = z.number().min(10).max(20);
const triple = <T extends z.ZodType>(type: T) => z.tuple([type, type, type]);
export const cardSchema = versioned(1, {
  source: z.string().min(1),
  penetration: rate,
  attrition: rate.positive(),
  approval: rate,
  completion: rate,
  activation: rate,
  opportunity: money.positive(),
  utilization: rate,
  returns: rate,
  quality: rate,
  incidentCapacity: rate.positive(),
  partnerCapacity: money.positive(),
  crossSell: rate,
  partnership: rate,
  coBrand: rate,
  review: money,
  search: money.positive(),
  clickResponse: rate.positive(),
  mailResponse: rate.positive(),
  cac: z.tuple([z.literal(200), z.literal(400)]),
  band: z.tuple([money, money]),
  study: z.strictObject({
    bounty: triple(money),
    bps: triple(bps),
    utilization: triple(rate),
    activation: triple(rate),
    approval: triple(rate.positive()),
    attrition: triple(rate.positive()),
    applicationCost: triple(money),
    paid: triple(rate),
    scale: triple(money.positive()),
    fixed: money,
    upfront: money,
    ramp: money.positive(),
  }),
}).refine(
  (x) =>
    x.band[0] < x.band[1] &&
    Object.values(x.study).every((v) => !Array.isArray(v) || (v[0] < v[1] && v[1] < v[2])),
);
export const cardConfig = parseConfig('businesses/cards', cardSchema, raw);
export type CardConfig = typeof cardConfig;
export const cardContract = z.strictObject({
  issuer: z.string().regex(/^[a-z][a-zA-Z0-9_]*$/),
  bounty: money.max(100000),
  bps,
  accepted: z.boolean(),
  expires: z.int().positive(),
});
export type CardContract = z.infer<typeof cardContract>;
