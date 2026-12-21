import { z } from 'zod';
import raw from '../data/businesses/equipment.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const n = z.int().nonnegative(),
  pos = z.int().positive(),
  share = z.number().min(0).max(1);
const band = (number: z.ZodNumber) => z.tuple([number, number, number]).refine(([a, b, c]) => a < b && b < c);
export const equipmentSchema = versioned(1, {
  source: z.string().nonempty(),
  scale: z.literal(50000000000),
  tickets: band(pos),
  terms: band(pos.min(36).max(84)),
  prices: band(z.number().min(-0.02).max(0.02)),
  residuals: band(share.max(0.25)),
  files: pos,
  support: pos,
  producerCost: pos,
  supportCost: pos,
  platform: pos,
  service: pos,
  collection: pos,
  review: pos,
  vendorFee: share,
  vendorLimit: share,
  saleCost: share,
  exit: pos,
  cure: share.lt(1),
  modification: share.lt(1),
  extension: pos,
  penalty: share,
  horizon: pos,
  discount: share,
});
export const equipmentConfig = parseConfig('businesses/equipment', equipmentSchema, raw);
export const equipmentLines = ['equipment', 'leasing', 'leasingCompany'];
const name = z.string().trim().min(1).max(80);
export const leaseContract = z.strictObject({
  ticket: pos.min(100000).max(1000000000),
  months: pos.min(36).max(84),
  residual: share.max(0.25),
  option: z.enum(['purchase', 'return', 'renew']),
  vendor: z
    .strictObject({
      name,
      accepted: z.boolean(),
      share: share.positive(),
      expires: pos,
      dispute: share,
    })
    .optional(),
});
export type LeaseContract = z.infer<typeof leaseContract>;
export const leasePolicy = z.strictObject({ utilization: share, review: z.boolean(), modify: z.boolean() });
export const leaseOrder = z
  .strictObject({
    month: n,
    id: pos,
    policy: leasePolicy.optional(),
    successor: z.strictObject({ name, approved: z.literal(true), acceptsArrears: z.boolean() }).optional(),
  })
  .refine((o) => !!o.policy !== !!o.successor);
export type LeaseOrder = z.infer<typeof leaseOrder>;
const leaseVintage = z.strictObject({
  month: n,
  tier: n,
  cost: pos,
  coupon: share,
  fee: n,
  risk: z.number(),
  severity: z.number().nonnegative(),
  residual: n,
  rent: n,
  rate: share,
  remaining: n.max(84),
  investment: pos,
  principal: pos,
  option: leaseContract.shape.option,
  late: z.array(n).length(3),
  arrears: z
    .array(
      z.strictObject({
        basis: n,
        fee: n,
        residual: n,
        rent: n,
        units: z.number().nonnegative(),
        expired: z.boolean(),
        returnOnCure: z.boolean(),
      }),
    )
    .length(3),
  units: z.number().nonnegative(),
});
const leaseClose = z.strictObject({
  month: n,
  principal: n,
  interest: n,
  rents: n,
  early: n,
  penalty: n,
  purchase: n,
  returned: n,
  renewed: n,
  missed: n,
  cured: n,
  modified: n,
  chargeOff: n,
  repo: n,
  late: n,
  acl: n,
  mode: z.enum(['manual', 'policy', 'delegated']),
  reason: z.string(),
  seats: n,
  support: n,
  capacity: n,
  queue: n,
  utilization: share,
  portable: n,
  applications: n,
  approved: n,
  awarded: n,
  opened: n,
  fees: n,
  vendor: n,
  commission: n,
  disputed: n,
  reviewed: n,
  opening: n,
  stock: n, assigned:n.optional(),
  face: n,
  residual: n,
  files: z.number().nonnegative(),
  life: z.number().nonnegative(),
  proceeds: n,
  gain: z.int(),
  provision: z.int(),
  recovered: n,
  cost: n,
  paid: n,
  unpaid: n,
  cash: z.int(),
  score: share,
  media: n,
  campaign: n,
  successor: z.string(),
});
export const leaseBooks = z
  .array(
    z.strictObject({
      id: pos,
      paid: n,
      seats: n,
      hire: n.optional(),
      exit: n.optional(),
      completed: n.optional(),
      pending: leaseOrder.optional(),
      policy: leasePolicy,
      portable: z.boolean(),
      history: z.array(leaseClose),
      cohorts: z.array(leaseVintage),
      transfer: leaseOrder.optional(),
      evidence: z.array(
        z.strictObject({
          month: n,
          shock: z.number(),
          stress: z.number(),
          modify: z.boolean(),
          assigned:z.array(z.strictObject({month:n,tier:n,amount:n.positive()})).optional(),
          signed: z.array(
            leaseVintage.pick({
              month: true,
              tier: true,
              cost: true,
              coupon: true,
              fee: true,
              risk: true,
              severity: true,
            }),
          ),
        }),
      ),
    }),
  )
  .nonempty();
