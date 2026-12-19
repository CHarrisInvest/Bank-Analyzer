import { z } from 'zod';
import { parseConfig, versioned } from './parse';
import raw from '../data/businesses/brokerage.json' with { type: 'json' };

const f = z.number().min(0).max(1),
  p = z.int().positive(),
  yes = z.literal(true),
  share = f.min(0.3).max(0.4);
const band = z.tuple([p, p]).refine(([a, b]) => a < b);
export const brokerageSchema = versioned(1, {
  source: z.string().min(1),
  band,
  recovery: band,
  cap: z.literal(25000000),
  lead: z.literal(3),
  license: p,
  oversight: p,
  cash: f,
  orders: p,
  commission: p,
  turnover: f,
  optionShare: f,
  contract: p,
  initial: z.literal(0.5),
  maintenance: z.literal(0.25),
  marginSpread: f,
  marginUse: f,
  haircut: f,
  underwriting: f,
  utilization: z.literal(0.5),
  stressUse: f.min(0.5),
  spread: z.literal(0.02),
  cryptoShare: f,
  cryptoFee: f,
  cryptoBeta: p,
  halt: f.positive(),
  incident: p,
  penalty: p,
  subscription: p,
  data: p,
  freeLift: p,
  sensitivity: p,
  competition: f,
  settling: f,
  commissionAnnuity: f,
  trail: f,
  premium: f,
  study: z.strictObject({
    units: p,
    ramp: p,
    setup: p,
    ftp: f,
    shares: z.array(share).nonempty(),
    rates: z.array(f).nonempty(),
    tickets: z.array(p).nonempty(),
    trades: z.array(z.int().nonnegative()).nonempty(),
    adoption: z.array(f).nonempty(),
    cash: z.array(f).nonempty(),
    use: z.array(f).nonempty(),
    stress: z.array(z.number().gte(1)).nonempty(),
  }),
});
export const brokerageConfig = parseConfig('businesses/brokerage', brokerageSchema, raw);
export const brokeragePolicy = z.strictObject({ rate: f, free: z.boolean(), ltv: f.min(0.5).max(0.7) });
export type BrokeragePolicy = z.infer<typeof brokeragePolicy>;
const election = { after: z.int().nonnegative(), adoption: f.positive(), approved: yes };
export const brokerageContract = z
  .strictObject({
    policy: brokeragePolicy,
    supervised: yes,
    sweep: z
      .strictObject({
        ...election,
        records: yes,
        agencyTitle: yes,
        beneficialOwners: yes,
        // Same-category cents per linked household from the signed ownership file.
        existing: z.int().nonnegative(),
      })
      .optional(),
    options: z.strictObject({ ...election, suitable: yes, principal: yes }).optional(),
    margin: z.strictObject({ ...election, regT: yes }).optional(),
    credit: z.strictObject({ ...election, perfected: yes, dailyMarks: yes, nonPurpose: yes }).optional(),
    robo: z.strictObject({ ...election, registered: yes }).optional(),
    research: z.strictObject(election).optional(),
    crypto: z.strictObject({ ...election, outsideCustody: yes, aml: yes }).optional(),
    annuity: z
      .strictObject({ ...election, licensed: yes, agencyId:p.optional(), carrier:z.string().trim().min(1).max(80).optional(), replacement:z.string().trim().min(1).max(80).optional(), suitable: yes, arrangement: z.enum(['upfront', 'trail']) })
      .optional(),
  })
  .refine(
    (t) =>
      (!!t.annuity?.agencyId === !!t.annuity?.carrier) &&
      (!t.annuity?.replacement || (!!t.annuity.agencyId && t.annuity.carrier !== t.annuity.replacement)) &&
      (!t.margin ||
        (!!t.options &&
          t.margin.after >= t.options.after + brokerageConfig.lead &&
          t.margin.adoption <= t.options.adoption)) &&
      (t.margin?.adoption ?? 0) + (t.credit?.adoption ?? 0) <= 1,
  );
export type BrokerageContract = z.infer<typeof brokerageContract>;
