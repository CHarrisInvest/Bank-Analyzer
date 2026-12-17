import { tiers } from './access';
import { z } from 'zod';
import raw from '../data/corporate/common.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);
const count = z.int().positive();
export const commonSchema = versioned(1, {
  source: z.string(),
  discount: z.literal(0.1),
  stressDiscount: z.number().min(0.1).max(0.25),
  rightsDiscount: share,
  premium: share,
  placementFee: z.number().min(0.02).max(0.05),
  rightsFee: share,
  staffFee: share,
  smallDollars: count,
  staffLimit: share,
  controlVote: share,
  base: share,
  uncertain: share,
  lossPenalty: share,
  cycle: share,
  distress: share,
  fatigue: share,
  concentration: share,
  need: share,
  capacity: z.number().positive(),
  priceElasticity: z.number().positive(),
  sellers: share,
  organizers: count,
  local: count,
  community: count,
  investors: count,
  employees: count,
  alignment: share,
  retail: share,
  taxExemptRate: z.number().min(0.03).max(0.045),
  window: z.literal(36),
  holder: z.literal(0.05),
  trigger: z.literal(0.5),
  recognition: count,
}).refine((r) => r.rightsFee < r.placementFee && r.staffFee < r.placementFee);
export const common = parseConfig('corporate/common.json', commonSchema, raw);
export const offeringSchema = z
  .strictObject({
    authorized: z.literal(true),
    action: z.enum([
      'placement',
      'rights',
      'employee',
      'director',
      'repurchase',
      'ipo',
      'list',
      'uplist',
      'delist',
      'deregister',
      'takePrivate',
    ]),
    tier: z.enum(tiers).optional(),
    issuer: z.union([z.literal(1), z.literal(2)]),
    shares: z.int().nonnegative(),
    price: z.int().nonnegative(),
    minimum: z.int().nonnegative(),
    settle: z.int().nonnegative(),
  })
  .refine((t) => ['ipo', 'list', 'uplist'].includes(t.action) === !!t.tier)
  .refine((t) =>
    ['list', 'uplist', 'delist', 'deregister'].includes(t.action)
      ? !t.shares && !t.price && !t.minimum
      : !!t.shares && !!t.price && !!t.minimum,
  )
  .refine((t) => Number.isSafeInteger(t.shares * t.price) && t.minimum <= t.shares * t.price);
export const commonCommand = z.union([
  offeringSchema,
  z.strictObject({ authorized: z.literal(true), action: z.literal('cancel'), id: count }),
]);
export type Offering = z.infer<typeof offeringSchema>;
export type CommonCommand = z.infer<typeof commonCommand>;
