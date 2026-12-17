import { z } from 'zod';
import raw from '../data/corporate/instruments.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const n = z.int().positive(),
  share = z.number().min(0).max(1);
export const instrumentSchema = versioned(1, {
  source: z.string(),
  reset: n,
  seniorMin: n,
  seniorMax: n,
  longest: n,
  loanMin: n,
  loanMax: n,
  review: n,
  privateSize: n,
  retail: n,
  institutional: n,
  retailFee: share,
  institutionalFee: share,
  smallFee: share,
  largeFee: share,
  loanFee: share,
  legal: n,
  loanLegal: n,
  commitment: share,
  advance: share,
  benchmark: share,
  preferred_bps: n,
  senior_bps: z.int().negative(),
  loan_bps: n,
  size_bps: n,
  liquidity_bps: n,
  placement_bps: n,
  capacity: share,
  stressClose: share.positive(),
  slippage: share,
  marketLimit: share,
  tenderMin: share,
  tenderMax: share,
  premium: share,
  step: share,
  single: share,
  aggregate: share,
  riskWeight: z.number().min(1),
  dida: share,
  threshold: share,
  bid: share,
  bondTerm: n,
  bondCoupon: share,
  recovery: share,
  perpetuity: n,
}).refine(
  (t) =>
    t.seniorMin <= t.seniorMax &&
    t.loanMin <= t.loanMax &&
    t.reset <= t.longest &&
    t.tenderMin <= t.tenderMax &&
    t.single <= t.aggregate &&
    t.bondTerm % 3 === 0,
);
export const instruments = parseConfig('corporate/instruments.json', instrumentSchema, raw);
const entity = z.union([z.literal(1), z.literal(2)]);
const authorized = z.literal(true);
const amount = n.max(Number.MAX_SAFE_INTEGER);
export const issueSchema = z.strictObject({
  authorized,
  entity,
  action: z.literal('issue'),
  kind: z.enum(['term', 'line', 'senior', 'sub', 'perpetual', 'preferred']),
  rate: z.enum(['fixed', 'floating', 'hybrid', 'reset']),
  months: z.int().nonnegative(),
  amount,
  retail: z.boolean().optional(),
  callable: z.boolean().optional(),
  minimum: amount.optional(),
  price: z.number().min(0.95).max(1.05).optional(),
});
export const instrumentCommand = z.union([
  issueSchema,
  z.strictObject({
    authorized,
    entity,
    action: z.enum(['draw', 'repay', 'call', 'tender', 'purchase', 'dividend']),
    id: n,
    amount,
  }),
  z.strictObject({ authorized, action: z.literal('contribute'), entity: z.literal(2), amount }),
  z.strictObject({
    authorized,
    action: z.literal('buyBond'),
    entity: z.literal(1),
    issuer: z.int().nonnegative(),
    amount,
  }),
  z.strictObject({ authorized, action: z.literal('sellBond'), entity: z.literal(1), id: n, amount }),
]);
export type InstrumentCommand = z.infer<typeof instrumentCommand>;
export type Issue = z.infer<typeof issueSchema>;
