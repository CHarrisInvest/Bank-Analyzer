import {dealerContract} from './dealer';
import {brokerageContract} from "./brokerage";
import { z } from 'zod';
import raw from '../data/businesses/wealth.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const p = z.int().positive(),
  f = z.number().min(0).max(1),
  share = f.min(0.3).max(0.4);
const band = z.tuple([p, p]).refine(([a, b]) => a < b);
export const wealthSchema = versioned(1, {
  source: z.string().min(1),
  band,
  partnerBand: band,
  payback: band,
  largeTicket: p.gt(1),
  advice: p,
  blended: f.positive(),
  fund: f.positive(),
  model: f.positive(),
  registration: z.literal(3),
  review: p,
  administration: p,
  networkReview: p,
  mediaShare: f.max(0.5),
  servicePoints: p,
  performancePoints: p,
  pricingPoints: p,
  departurePoints: p,
  controlPoints: p,
  complaintPoints: p,
  partnerShare: share,
  study: z.strictObject({
    capacities: z.array(p).nonempty(),
    retention: z.array(f).nonempty(),
    tickets: z.array(p).nonempty(),
    market: z.array(z.number().positive()).nonempty(),
    shares: z.array(share).nonempty(),
    adoption: z.array(f).nonempty(),
    referrals: z.array(f).nonempty(),
    installation: p,
    ramp: p,
  }),
});
export const wealthConfig = parseConfig('businesses/wealth', wealthSchema, raw);
export const wealthLines = ['networking', 'privateBanking', 'ria', 'advisory', 'brokerDealer'];
export const wealthContract = z
  .strictObject({
    schedule: z.enum(['tiered', 'blended']),
    equity: f,
    expires: p,
    // Dollar weight of $6M mandates, the balance in single county units.
    large: f,
    fund: f,
    model: f,
    qualified: z.literal(true),
    dealer:dealerContract.optional(),
    network: z
      .strictObject({
        licensedProvider: z.literal(true),
        brokerage: brokerageContract.optional(),
        separatePremises: z.literal(true),
        disclosures: z.literal(true),
        referralsOnly: z.literal(true),
        accepted: z.boolean(),
        // One outside review of closed provider assets, in cents, after funding.
        review: z.strictObject({ afterMonths: p, minimumAssets: p }).optional(),
      })
      .optional(),
  })
  .refine((x) => x.fund + x.model <= 1);
export const brokerProgram=(t?:WealthContract)=>t?.dealer?.brokerage??t?.network?.brokerage;
export type WealthContract = z.infer<typeof wealthContract>;
