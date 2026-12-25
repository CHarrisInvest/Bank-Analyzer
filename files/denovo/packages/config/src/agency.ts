import { z } from 'zod';
import raw from '../data/businesses/agency.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const p = z.int().positive(),
  f = z.number().min(0).max(1),
  yes = z.literal(true);
const band = z.tuple([p, p]).refine(([l, h]) => l < h);
const products = ['personal', 'commercial', 'life', 'health', 'benefits', 'credit', 'debt'] as const;
export type InsuranceProduct = (typeof products)[number];
const license = z.enum(['casualty', 'life', 'health', 'credit', 'contract']);
export const agencySchema = versioned(1, {
  source: z.string().min(1),
  scale: p,
  blended: f,
  band,
  recovery: band,
  filing: p,
  salary: p,
  oversight: p,
  claimCost: p,
  complaintCost: p,
  complaintPoints: p,
  servicePoints: p,
  collection: f,
  dispute: f,
  mediaShare: f,
  contingency: f,
  threshold: p,
  cancel: f,
  retention: f.min(0.85).max(0.92),
  payout: f.min(0.25).max(0.4),
  claims: f,
  multiple: z.number().min(2).max(3),
  ebitda: p,
  stress: z.number().gte(1),
  horizon: p,
  studyLimit: p,
  study: z.strictObject({
    fixed: z.array(p).nonempty(),
    rates: z.array(f).nonempty(),
    retention: z.array(f).nonempty(),
    payout: z.array(f).nonempty(),
    shares: z.array(f).nonempty(),
    setup: p,
    ramp: p,
    replacement: p,
  }),
  products: z.record(z.enum(products), z.strictObject({ premium: p, rate: f.positive(), license })),
}).refine(
  ({ products: x }) =>
    x.personal.license === 'casualty' &&
    x.commercial.license === 'casualty' &&
    x.health.license === 'health' &&
    x.benefits.license === 'health' &&
    x.life.license === 'life' &&
    x.credit.license === 'credit' &&
    x.debt.license === 'contract',
);
export const agencyConfig = parseConfig('businesses/agency', agencySchema, raw);
export const agencyLines = ['agency', 'localAgency', 'limitedAgency', 'protection'];
const name = z.string().trim().min(1).max(80);
export const licenseEvidence = z.strictObject({
  state: z.string().regex(/^[A-Z]{2}$/),
  licenses: z
    // A title company's license is replaced by the same filing (9.15.14). No agency holds that class.
    .array(z.enum([...license.options, 'title']))
    .nonempty()
    .refine((xs) => new Set(xs).size === xs.length),
  expires: p,
});
export const agencyContract = z
  .strictObject({
    state: z.string().regex(/^[A-Z]{2}$/),
    licenses: z.array(license).nonempty(),
    expires: p,
    carrier: name,
    accepted: z.boolean(),
    appointmentEnd: p,
    consent: yes,
    disclosures: yes,
    // A signed secondary appointment can take replacement business at anniversary.
    alternate: z.strictObject({ carrier: name, end: p, share: f.positive().lt(1) }).optional(),
    failure: p.optional(),
    withdrawal: p.optional(),
    interruption: z.strictObject({ start: p, end: p }).optional(),
    mix: z.array(z.strictObject({ product: z.enum(products), share: f.positive() })).nonempty(),
    loans: z.array(p).nonempty().optional(),
    annuities: yes.optional(),
  })
  .refine(
    (t) =>
      new Set(t.licenses).size === t.licenses.length &&
      new Set(t.mix.map((x) => x.product)).size === t.mix.length &&
      Math.abs(t.mix.reduce((n, x) => n + x.share, 0) - 1) < 1e-10 &&
      t.mix.every((x) => t.licenses.includes(agencyConfig.products[x.product].license)) &&
      (!t.annuities || t.licenses.includes('life')) &&
      (!t.alternate || t.alternate.carrier !== t.carrier) &&
      (!t.interruption || t.interruption.start < t.interruption.end) &&
      (!t.loans || new Set(t.loans).size === t.loans.length),
  );
export type AgencyContract = z.infer<typeof agencyContract>;
export function permitsInsurance(line: string, t?: AgencyContract) {
  if (!t) return !['limitedAgency', 'protection'].includes(line);
  if (!agencyLines.includes(line)) return false;
  const tied = line === 'protection' || line === 'limitedAgency';
  return (
    tied === !!t.loans?.length &&
    (!tied || !t.annuities) &&
    t.mix.every((x) =>
      line === 'limitedAgency'
        ? x.product === 'credit'
        : tied
          ? x.product === 'credit' || x.product === 'debt'
          : !['debt', 'credit'].includes(x.product),
    )
  );
}
