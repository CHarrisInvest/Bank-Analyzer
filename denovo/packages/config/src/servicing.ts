import { z } from 'zod';
import raw from '../data/businesses/servicing.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { channel } from './mortgage';

const n = z.int().nonnegative(),
  pos = z.int().positive(),
  fraction = z.number().min(0).max(1);
export const servicingSchema = versioned(1, {
  source: z.string().nonempty(),
  conventional: z.literal(0.0025),
  ginnie: z.literal(0.0044),
  performing: n.min(6000).max(20000),
  delinquent: n.min(100000),
  ticket: pos,
  ancillary: n,
  escrow: fraction,
  floatShare: fraction,
  discount: fraction.positive(),
  arrears: fraction,
  advanceLoss: fraction,
  delay: pos,
  reserve: fraction.positive(),
  capacity: pos,
  seat: pos,
  platform: pos,
  step: n,
  threshold: pos,
  overload: n,
  outsourced: pos,
  subfee: pos,
  termination: n,
  transfer: n,
  approval: z.literal(3),
  filing: n,
  scale: z.literal(5000),
  prices: z.tuple([fraction, fraction, fraction]),
  shared: n,
  funding: n,
  ramp: pos,
  setup: n,
  horizon: pos,
  stress: fraction,
  band: z.tuple([pos, pos]),
  payback: pos,
}).refine(
  (q) =>
    q.prices[0] < q.conventional &&
    q.prices[1] === q.conventional &&
    q.prices[2] === q.ginnie &&
    q.band[0] < q.band[1] &&
    q.stress > q.arrears,
);
export const servicingConfig = parseConfig('businesses/servicing', servicingSchema, raw);
export const servicingLines = ['servicing', 'servicingOffice'];
export const servicingMandate = z.strictObject({ government: z.boolean(), fairValue: z.boolean() });
const policy = z.strictObject({ retain: z.boolean(), limit: n, utilization: fraction });
export const servicingOrder = z
  .strictObject({
    id: pos,
    month: n,
    policy: policy.optional(),
    contract: pos.optional(),
    transfer: z.literal(true).optional(),
  })
  .refine((o) => (o.transfer ? !o.policy && !o.contract : !!(o.policy || o.contract)));
export type ServicingOrder = z.infer<typeof servicingOrder>;
const cohort = z.strictObject({
  month: n,
  product: n,
  channel: channel.or(z.literal('external')),
  ginnie: z.boolean(),
  coupon: z.number().nonnegative(),
  original: pos,
  par: n,
  files: z.number().nonnegative(),
  miss: n,
  trouble: n,
  sixty: n,
  ninety: n,
  // Principal times the months missed, in cents, of the loans in each late stage. Absent when nobody has missed a month.
  missed: z.tuple([n, n, n, n]).optional(),
  basis: n,
  right: n,
  value: n,
  life: z.number().nonnegative(),
  escrow: n,
});
export type ServicingCohort = z.infer<typeof cohort>;
const amounts = {
  beginning: n,
  added: n,
  external: n,
  scheduled: n,
  prepaid: n,
  late: n,
  entered: n,
  cured: n,
  defaults: n,
  liquidated: n,
  transferred: n,
  stock: n,
  escrowOpen: n,
  escrowIn: n,
  escrowOut: n,
  escrow: n,
  collections: n,
  remitted: n,
  fees: n,
  float: n,
  ancillary: n,
  contractFees: n,
  advanced: n,
  advances: n,
  recovered: n,
  writtenOff: n,
  claim: n,
  insurance: n,
  buyout: n,
  loss: n,
  initial: n,
  amortization: n,
  impairment: z.int(),
  mark: z.int(),
  right: n,
  value: n,
  reserve: n,
  cost: n,
  variable: n,
  partner: n,
  penalty: n,
  exitCost: n,
  unpaid: n,
  queue: n,
  room: n,
  capacity: n,
  seats: n,
  admitted: n,
};
const close = z.strictObject({
  ...amounts,
  trust: z.strictObject({ stock: n, late: n, due: n, advances: n, transferring: n }).optional(),
  month: n,
  reason: z.string(),
  retain: z.boolean(),
  transfer: z.boolean(),
  files: z.number().nonnegative(),
  life: z.number().nonnegative(),
});
export function servicingRow(month: number) {
  return close.parse({
    ...Object.fromEntries(Object.keys(amounts).map((k) => [k, 0])),
    month,
    reason: '',
    retain: false,
    transfer: false,
    files: 0,
    life: 0,
  });
}
export type ServicingMonth = z.infer<typeof close>;
export const servicingBook = z
  .array(
    z.strictObject({
      id: pos,
      paid: n,
      exit: n.optional(),
      policy,
      pending: servicingOrder.optional(),
      hire: n.optional(),
      seats: n,
      portable: z.boolean(),
      cohorts: z.array(cohort),
      due: z.array(z.strictObject({ month: n, amount: pos })),
      history: z.array(close),
    }),
  )
  .nonempty()
  .refine((ds) => new Set(ds.map((d) => d.id)).size === ds.length);
export type Servicer = z.infer<typeof servicingBook>[number];
