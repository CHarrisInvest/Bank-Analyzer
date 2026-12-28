import { z } from 'zod';
import raw from '../data/businesses/mortgage.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
const positive = z.int().positive(),
  money = z.int().nonnegative(),
  share = z.number().min(0).max(1);
export const mortgageSchema = versioned(1, {
  source: z.string().nonempty(),
  review: z.strictObject({ gse: z.literal(3), ginnie: positive, usda: positive }),
  cost: z.strictObject({ gse: money, ginnie: money, usda: money, license: money }),
  issuerBase: positive,
  issuerShare: share,
  ticket: positive,
  files: positive,
  fixed: money,
  seat: money,
  step: money,
  threshold: positive,
  shared: money,
  retail: money,
  direct: money,
  broker: money,
  correspondent: money,
  purchasePremium: share,
  delivery: share,
  srp: share,
  gFee: share,
  gnFee: share,
  tbaCost: share,
  through: share,
  purchaseResponse: positive,
  response: positive,
  refi: share,
  purchase: share,
  overload: share,
  selection: share,
  discount: share,
  directReach: z.number().positive(),
  brokerReach: z.number().positive(),
  buyoutDelay: positive,
  delinquency: share,
  recovery: share,
  adverse: z.number().gte(1),
  prices: z.tuple([share, share, share]),
  horizon: positive,
  band: z.tuple([positive, positive]),
}).refine(
  (x) =>
    x.prices[0] < x.prices[1] &&
    x.prices[1] < x.prices[2] &&
    x.band[0] < x.band[1] &&
    x.delivery + x.gFee < 1,
);
export const mortgageConfig = parseConfig('businesses/mortgage', mortgageSchema, raw);
export const mortgageMandate = z
  .strictObject({
    product: z.enum(['res_1st_fixed30', 'res_1st_fixed15', 'res_fha_va']),
    agency: z.enum(['aggregator', 'gse', 'ginnie']),
    /** Lends to rural homes as well, by a review of its own (07 §13, 12 §3 no. 12). The spec asks for it, so it stays; no loan, price or demand is another one yet, and so no launch offers it. */
    rural: z.boolean(),
  })
  .refine((x) => (x.product === 'res_fha_va' ? x.agency !== 'gse' : !x.rural && x.agency !== 'ginnie'));
export const channel = z.enum(['retail', 'direct', 'broker', 'correspondent']);
export const execution = z.enum(['aggregator', 'cash', 'swap', 'ginnie']);
export const deskPolicy = z.strictObject({
  channel,
  execution,
  hedge: share,
  limit: money,
  processors: money.max(1000),
});
export const mortgageOrder = z
  .strictObject({ month: money, id: positive, policy: deskPolicy.optional(), purchase: positive.optional() })
  .refine((x) => x.policy || x.purchase);
export type MortgageOrder = z.infer<typeof mortgageOrder>;
export type DeskPolicy = z.infer<typeof deskPolicy>;
export const mortgageLines = ['mortgage', 'mortgageOffice'];

const sums = {
  capacityLost: money,
  fundingLost: money,
  acquisitionCost: money,
  applications: money,
  approved: money,
  purchaseDemand: money,
  refiDemand: money,
  locked: money,
  eligible: money,
  hedged: money,
  due: money,
  fallout: money,
  overhedged: money,
  settled: money,
  tba: z.int(),
  hedgeCost: money,
  closed: money,
  bought: money,
  hfi: money,
  hfs: money,
  basis: money,
  fee: money,
  commission: money,
  insurance: money,
  forward: money,
  delivered: money,
  forwardGain: z.int(),
  forwardCost: money,
  marked: z.int(),
  gain: z.int(),
  security: money,
  srp: money,
  msr: money,
  guarantee: money,
  partner: money,
  cash: z.int(),
  interest: money,
  accrued: money,
  carrying: money,
  exposure: money,
  buyout: money,
  claim: money,
  recovered: money,
  loss: money,
  capacity: money,
  expense: money,
  severance: money,
  variable: money,
  stock: money,
  queue: money,
  unpaid: money,
};
export const mortgageMonth = z.strictObject({
  ...sums,
  month: money,
  channel,
  closingChannel: channel,
  closingExecution: execution,
  execution,
  delivery: execution,
  rate: z.number(),
  fall: z.number(),
  hedge: share,
  forwardShare: share,
  sell: share,
  processors: money,
  reason: z.string(),
});
export function mortgageRow(month: number, p: DeskPolicy, rate: number) {
  return mortgageMonth.parse({
    ...Object.fromEntries(Object.keys(sums).map((k) => [k, 0])),
    month,
    channel: p.channel,
    closingChannel: p.channel,
    closingExecution: p.execution,
    execution: p.execution,
    delivery: p.execution,
    rate,
    fall: 0,
    hedge: p.hedge,
    forwardShare: 0,
    sell: 0,
    processors: 0,
    reason: '',
  });
}
export type MortgageMonth = z.infer<typeof mortgageMonth>;
export const mortgageBook = z
  .array(
    z.strictObject({
      id: positive,
      paid: money,
      policy: deskPolicy,
      pending: mortgageOrder.optional(),
      processors: money,
      portableUsed: z.boolean(),
      change: z.strictObject({ due: money, target: money }).optional(),
      exit: money.optional(),
      pools: z.array(z.strictObject({ due: money, par: positive })),
      history: z.array(mortgageMonth),
    }),
  )
  .nonempty()
  .refine((xs) => new Set(xs.map((x) => x.id)).size === xs.length);
export type MortgageDesk = z.infer<typeof mortgageBook>[number];
