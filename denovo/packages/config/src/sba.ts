import { z } from 'zod';
import raw from '../data/businesses/sba.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const n = z.int().nonnegative(),
  pos = z.int().positive(),
  fraction = z.number().min(0).max(1);
export const sbaSchema = versioned(1, {
  source: z.string().nonempty(),
  small: z.literal(15000000),
  high: z.literal(0.85),
  limit: z.literal(375000000),
  first: z.literal(0.5),
  debenture: z.literal(0.4),
  season: pos,
  record: pos,
  window: z.literal(12),
  delinquency: fraction,
  advice: z.literal(20),
  minimum: z.literal(0.01),
  maximum: fraction,
  prices: z.tuple([z.literal(0.05), fraction, z.literal(0.12)]),
  referenceSpread: fraction,
  duration: pos,
  perYear: fraction,
  discount: fraction.positive(),
  files: pos,
  seat: pos,
  platform: pos,
  processing: pos,
  perFile: pos,
  lateCost: pos,
  stepAt: pos,
  step: pos,
  termination: pos,
  transfer: pos,
  serviceLoad: pos,
  shared: pos,
  ticket: pos,
  margin: fraction,
  ramp: pos,
  setup: pos,
  horizon: pos,
  band: z.tuple([pos, pos]),
  payback: pos,
  stress: fraction.positive(),
  shares: z.tuple([z.literal(0), fraction, z.literal(1)]),
  volumes: z.tuple([fraction, fraction, z.literal(1)]),
}).refine(
  (q) =>
    q.prices[1] > 0.05 &&
    q.prices[1] < 0.12 &&
    q.maximum >= q.minimum &&
    q.maximum < q.referenceSpread &&
    q.window >= q.season &&
    q.band[0] < q.band[1] &&
    q.volumes[0] < q.volumes[1] &&
    q.volumes[1] < 1 &&
    q.shares[1] > 0 &&
    q.shares[1] < 1,
);
export const sbaConfig = parseConfig('businesses/sba', sbaSchema, raw);
const policy = z.strictObject({
  share: fraction,
  fee: z.number().min(sbaConfig.minimum).max(sbaConfig.maximum),
  utilization: fraction,
});
export const sbaOrder = z
  .strictObject({ id: pos, month: n, policy: policy.optional(), transfer: z.literal(true).optional() })
  .refine((o) => !!o.policy !== !!o.transfer);
export type SbaOrder = z.infer<typeof sbaOrder>;
const amounts = {
  collectedInterest: 0,
  applications: 0,
  approved: 0,
  files: 0,
  estimatedFiles: 0,
  gross: 0,
  exposed: 0,
  covered: 0,
  borrowerFee: 0,
  retained: 0,
  sold: 0,
  proceeds: 0,
  basis: 0,
  premium: 0,
  gain: 0,
  discount: 0,
  accreted: 0,
  discountApplied: 0,
  created: 0,
  amortization: 0,
  right: 0,
  opening: 0,
  arrears: 0,
  stock: 0,
  late: 0,
  scheduled: 0,
  prepaid: 0,
  defaulted: 0,
  claim: 0,
  reimbursed: 0,
  collections: 0,
  remitted: 0,
  servicing: 0,
  transferred: 0,
  annualFee: 0,
  held: 0,
  insured: 0,
  chargeOff: 0,
  collateral: 0,
  purchase: 0,
  allowance: 0,
  seats: 0,
  capacity: 0,
  queue: 0,
  unpaid: 0,
  cost: 0,
  partner: 0,
  exitCost: 0,
  track: 0,
  portable: 0,
  first: 0,
  usda: 0,
};
export function sbaRow(month: number) {
  return {
    ...amounts,
    month,
    reason: '',
    mode: 'manual' as 'manual' | 'policy' | 'delegated',
    lender: false,
    plp: false,
    secondary: false,
    share: 0,
    fee: sbaConfig.minimum as number,
    transfer: false,
    refusal: '' as '' | 'arrears' | 'claim' | 'repaid',
  };
}
export type SbaMonth = ReturnType<typeof sbaRow>;
const shape = Object.fromEntries(Object.keys(amounts).map((k) => [k, n])) as Record<
  keyof typeof amounts,
  typeof n
>;
const row = z.strictObject({
  ...shape,
  month: n,
  reason: z.string(),
  mode: z.enum(['manual', 'policy', 'delegated']),
  lender: z.boolean(),
  plp: z.boolean(),
  secondary: z.boolean(),
  share: fraction,
  fee: policy.shape.fee,
  transfer: z.boolean(),
  refusal: z.enum(['', 'arrears', 'claim', 'repaid']),
});
export const sbaBook = z
  .array(
    z.strictObject({
      id: pos,
      paid: n,
      exit: n.optional(),
      hire: n.optional(),
      seats: n,
      portable: z.boolean(),
      policy,
      pending: sbaOrder.optional(),
      history: z.array(row),
    }),
  )
  .nonempty();
export type SbaDesk = z.infer<typeof sbaBook>[number];
// Net bank balances mirror the credit grid, never an additional asset.
export const sbaPositions = z.array(
  z.strictObject({
    transferred: z.boolean().optional(),
    desk: n,
    month: n,
    quarter: n,
    tier: n,
    loan: n,
    original: pos,
    units: z.number().positive(),
    discount: n,
    held: n,
    guarantee: n,
    sold: n,
    right: n,
    fee: policy.shape.fee,
    late: n,
    liquidating: n,
    nonaccrual: n,
    liquidGuarantee: n,
    remaining: pos,
    spread: z.number(),
    upfront: n,
  }),
);
export type SbaPosition = z.infer<typeof sbaPositions>[number];
