import { z } from 'zod';
import raw from '../data/businesses/trust.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { template } from './service';
const p = z.int().positive(),
  f = z.number().min(0).max(1),
  ticket = z.tuple([f.positive(), p]);
export const trustModules = ['estate', 'custody', 'institutional', 'retirement', 'collective'] as const;
export type TrustModule = (typeof trustModules)[number];
export const trustSchema = versioned(1, {
  partnerShare: f.positive().lt(1),
  mediaShare: f.positive(),
  source: z.string().min(1),
  assets: p,
  potential: p,
  review: z.literal(3),
  extended: z.literal(6),
  filing: p,
  examMonths: p,
  examCost: p,
  controlCost: p,
  moduleCost: p,
  team: template,
  minimum: p,
  blended: f,
  tiers: z.tuple([z.tuple([p, f]), z.tuple([p, f]), z.tuple([z.null(), f])]),
  estate: f,
  settle: f,
  participant: p,
  fund: f,
  fundShare: f,
  participants: p,
  duration: p,
  partial: f,
  collection: f,
  reversal: f,
  contribution: f,
  distribution: f,
  aging: f,
  withdrawal: f,
  departureLoss: f,
  drawdown: f,
  examLoss: f,
  referralCost: p,
  attorney: f,
  mix: z.strictObject({
    personal: ticket,
    estate: ticket,
    custody: ticket,
    institutional: ticket,
    retirement: ticket,
  }),
  band: z.tuple([p, p]),
  payback: z.tuple([p, p]),
}).refine(
  (q) =>
    Math.abs(Object.values(q.mix).reduce((v, [w]) => v + w, 0) - 1) < 1e-9 &&
    q.team.producer === 'trustOfficer' &&
    q.team.manager === 'portfolioManager' &&
    q.band[0] < q.band[1] &&
    q.payback[0] < q.payback[1],
);
export const trustConfig = parseConfig('businesses/trust', trustSchema, raw);
export type TrustConfig = typeof trustConfig;
export const trustContract = z.strictObject({
  schedule: z.enum(['tiered', 'blended']),
  custodyBps: z.number().min(2).max(5),
  equity: f,
  // An accepted engagement authorizes recruitment, never immediate qualification.
  engagement: z.enum(['qualified', 'trainee']),
  expires: p,
});
export const trustRelease = z.strictObject({
  action: z.literal('transfer'),
  id: p,
  month: z.int().nonnegative(),
  cost: z.int().nonnegative(),
  counterparty: z.string().trim().min(1).max(80),
  clientConsent: z.literal(true),
  successorQualified: z.literal(true),
});
export type TrustRelease = z.infer<typeof trustRelease>;
export type TrustContract = z.infer<typeof trustContract>;
