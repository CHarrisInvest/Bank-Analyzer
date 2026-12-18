/** Appendix A. Stage 9.1 validates isolated catalogs only, outside BankConfig and save identity. */
import { z } from 'zod';
import { versioned } from './parse';

const key = z.string().regex(/^[a-z][a-zA-Z0-9_]*$/);
const label = z.string().trim().min(1);
const share = z.number().min(0).max(1);
const months = z.int().nonnegative();
const dollars = z.number().nonnegative().max(Number.MAX_SAFE_INTEGER / 100)
  .refine(value => Math.round(value * 100) / 100 === value, 'expected whole cents in dollars');
const keys = z.array(key).refine(ids => new Set(ids).size === ids.length, 'duplicate reference');
const launch = z.strictObject({
  oneTimeCost: dollars, delayMonths: months, rampMonths: months,
  initialVolume: z.number().nonnegative().optional(), revenueShare: share.optional(),
});
const effect = z.strictObject({ id: key, value: z.number() });
const gate = z.strictObject({
  kind: z.enum(['structure', 'charterPower', 'license', 'approval', 'capitalCategory', 'camels', 'cra', 'date']),
  value: z.union([label, z.number()]), message: label,
});

export const businessLineSchema = versioned(1, {
  id: key, name: label, family: key,
  entity: z.enum(['bank', 'bank_sub', 'financial_sub', 'bhc_sub', 'fhc_sub']),
  legalGates: z.array(gate), approvals: keys,
  licenses: z.array(z.strictObject({ name: label, cost: dollars, delayMonths: months })),
  recommendation: z.strictObject({ minAssets: dollars.optional(), minCustomers: z.int().nonnegative().optional(), note: label }),
  launchModes: z.strictObject({
    partner: launch.optional(), build: launch.optional(), liftout: launch.optional(), buy: launch.optional(),
  }).refine(modes => Object.values(modes).some(Boolean), 'a launch route is required'),
  products: keys, accounts: z.record(key, z.string().regex(/^\d{1,6}$/)),
  volumeMetric: z.enum(['accounts', 'loans', 'clients', 'dollars', 'transactions', 'policies']),
  revenueModel: z.strictObject({ engine: key, params: z.record(key, z.number()) }),
  staffing: z.strictObject({ templateId: key }),
  costs: z.strictObject({
    fixed: z.record(key, dollars), perUnit: z.record(key, dollars),
    steps: z.array(z.strictObject({ trigger: label, oneTime: dollars, ongoing: dollars })),
  }),
  capital: z.discriminatedUnion('method', [
    z.strictObject({ method: z.literal('rwa'), riskWeight: z.number().nonnegative() }),
    z.strictObject({ method: z.literal('statutory') }), z.strictObject({ method: z.literal('none') }),
  ]),
  macroFactors: z.array(z.strictObject({
    variable: key, type: z.enum(['linear', 'power']), coef: z.number().optional(), ref: z.number().optional(),
    exp: z.number().optional(), invert: z.boolean().optional(),
  })),
  synergies: z.array(z.strictObject({ business: key, effect })),
  addons: z.array(z.strictObject({ id: key, name: label, prereqs: keys, cost: dollars, delayMonths: months, effects: z.array(effect) })),
  kpis: keys.refine(ids => ids.length > 0, 'missing KPIs'),
  exit: z.strictObject({ valuationBasis: z.enum(['revenue', 'ebitda', 'aum', 'book']), cycleSensitivity: z.number() }),
});

export type BusinessLine = z.infer<typeof businessLineSchema>;
export type LaunchMode = keyof BusinessLine['launchModes'];
