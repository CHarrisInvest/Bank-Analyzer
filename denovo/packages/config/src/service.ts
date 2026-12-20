import {merchantAction} from './merchant';
import {programAction} from './baas';
import {ndfiOrders} from './ndfi';
import {ablOrders} from './abl';
import {warehouseOrders} from './warehouse';
import {instructions} from './correspondent';
import {brokeragePolicy} from "./brokerage";
import {issuePolicy} from './issuing';
import {delivery,dealerReceipt} from './dealer';
import { z } from 'zod';
import raw from '../data/businesses/service.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { staffingConfig, STAFF_POSTURES } from './staffing';
import { PLATFORM_TIERS } from './operations';
import { CONTROL_MODES } from './player';

export const servicePools = ['wealth', 'insurance', 'treasury', 'merchant'] as const;
export const deskPools = [...servicePools,'cards','correspondent','warehouse','abl','ndfi','programs'] as const;
export type ServicePool = (typeof deskPools)[number];
export const serviceRoutes: Readonly<Partial<Record<string, ServicePool>>> = {
  baas_sponsor:'programs', prepaid_payroll:'programs', hsa_custodian:'programs',
  fund_finance:'ndfi',
  abl:'abl',
  warehouse_lending:'warehouse',
  correspondent_banking:'correspondent',
  trust: "wealth",
  brokerDealer:"wealth", networking:"wealth", privateBanking:"wealth", ria:"wealth",
  advisory: 'wealth',
  agency: 'insurance',
  protection:'insurance', limitedAgency:'insurance',
  localAgency: 'insurance',
  treasury: 'treasury',
  merchant: 'merchant', merchantSub:'merchant', merchantCompany:'merchant',
  agentCards: 'cards',
  ownCards: 'cards',
};
const count = z.int().nonnegative(),
  positive = z.int().positive(),
  fraction = z.number().min(0).max(1);
const role = z.string().refine((r) => Object.hasOwn(staffingConfig.roles, r));
export const template = z.strictObject({
  unit: positive,
  bankShare: fraction.nullable(),
  producer: role,
  support: role,
  manager: role,
  minimum: positive,
  capacity: positive,
  supportRatio: fraction.positive(),
  managerRatio: fraction.positive(),
  digital: z.enum(PLATFORM_TIERS),
  fee: positive,
  payout: fraction,
  fixed: count,
  each: count,
  stepAt: positive,
  step: count,
});
const prices = ['discount', 'standard', 'premium'] as const;
export const servicePolicy = z
  .strictObject({
    mode: z.enum(CONTROL_MODES),
    producers: count.max(500).nullable(),
    maximum: count.max(500),
    pricing: z.enum(prices),
    growth: count.max(1000000),
    utilization: fraction,
    posture: z.enum(STAFF_POSTURES),
  })
  .refine((x) => x.producers === null || (x.mode === 'manual' && x.producers <= x.maximum));
export type ServicePolicy = z.infer<typeof servicePolicy>;
export const serviceEdits = z
  .strictObject({
    month: count,
    lines: z.array(z.strictObject({ id: positive, policy: servicePolicy, merchant:merchantAction.optional(), program:programAction.optional(), digital:z.int().min(0).max(100000000).optional(), ndfi:ndfiOrders.optional(), abl:ablOrders.optional(), warehouse:warehouseOrders.optional(), interbank:instructions.optional(), issuing:issuePolicy.optional(), brokerage:brokeragePolicy.optional(),
    // Dated same-category ownership evidence, in cents per linked owner.
    delivery:delivery.optional(), receipt:dealerReceipt.optional(), linkedDeposits: count.nullable().optional() })).nonempty(),
  })
  .refine((x) => new Set(x.lines.map((r) => r.id)).size === x.lines.length);
export type ServiceEdits = z.infer<typeof serviceEdits>;
export const serviceSchema = versioned(1, {
  source: z.string().min(1),
  sharedCents: count,
  partnerCost: fraction,
  partnerCapacity: positive,
  compliance: fraction.positive(),
  crossSell: fraction,
  synergy: fraction,
  referral: fraction,
  servicePenalty: z.number().positive(),
  runoff: fraction.positive(),
  outsideWeight: z.number().positive(),
  pricing: z.strictObject({ discount: fraction.positive(), standard: z.literal(1), premium: z.number().gt(1) }),
  defaults: servicePolicy,
  pools: z.record(z.enum(deskPools), template),
}).refine(
  (x) => x.pools.treasury.unit === 1 && x.pools.cards.unit===1 && deskPools.every((p) => (p === 'wealth') === (x.pools[p].bankShare === null)),
);
export const serviceConfig = parseConfig('businesses/service', serviceSchema, raw);
export type ServiceConfig = typeof serviceConfig;
export type ServiceTemplate = z.infer<typeof template>;
