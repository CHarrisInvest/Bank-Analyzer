import { z } from 'zod';
import raw from '../data/corporate/access.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const count = z.int().positive();
const fraction = z.number().min(0).max(1);
const venue = (minimum: number) =>
  z.strictObject({
    name: z.string().min(1),
    equity: z.literal(minimum),
    entry: count,
    annual: count,
  });
export const accessSchema = versioned(1, {
  source: z.string(),
  otc: venue(50000000),
  national: venue(100000000),
  premier: venue(200000000),
  register: z.literal(2000),
  exit: z.literal(1200),
  accelerated: z.literal(75000000),
  large: z.literal(700000000),
  revenue: z.literal(100000000),
  affiliate: fraction,
  review: count.min(2),
  cure: count,
  minimumDiscount: z.literal(0.1),
  maximumDiscount: z.literal(0.15),
  discount: z.number().min(0.1).max(0.15),
  fee: z.literal(0.05),
  premium: fraction.positive(),
  maxPremium: fraction.positive(),
  fund: count,
  retailRecords: count,
  lot: count,
  institutions: count.max(100),
  institutionShare: fraction,
  appetite: fraction,
  capacity: fraction,
  profitWeight: fraction,
  uncertainty: fraction,
  legal: count,
  audit: count,
  application: count,
  annual: z.strictObject({
    filing: count,
    audit: count,
    counsel: count,
    relations: count,
    insurance: count,
    committees: count,
    executive: count,
    staff: count,
    attestation: count,
    largeSupplement: count,
  }),
}).refine((r) => r.maxPremium >= r.premium);
export const access = parseConfig('corporate/access.json', accessSchema, raw);
export const tiers = ['otc', 'national', 'premier'] as const;
export type Tier = (typeof tiers)[number];
