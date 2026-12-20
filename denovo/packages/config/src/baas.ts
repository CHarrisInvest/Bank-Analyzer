import { z } from 'zod';
import raw from '../data/businesses/baas.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const count=z.int().nonnegative(), positive=z.int().positive(), fraction=z.number().min(0).max(1);
const fee=z.int().min(50).max(200);
export const kinds=['wallet','prepaid','payroll','hsa'] as const;
const band=z.tuple([positive,positive,positive,positive]).refine(([a,b,c,d])=>a<b&&c<d);
export const baasSchema=versioned(1,{
 source:z.string().min(1), assets:positive,accounts:positive,insurance:z.literal(25000000),
 partners:positive,term:positive,contacts:positive,growth:positive,share:fraction,
 funded:fraction,active:fraction,churn:fraction,withdraw:fraction,fraud:fraction,failure:fraction,
 monitor:positive,review:positive,cac:positive,alert:fraction,workload:z.number().gte(1),
 fees:z.strictObject({discount:fee,standard:fee,premium:fee}),
 ticket:z.record(z.enum(kinds),z.strictObject({balance:positive,load:positive,purchases:count})),
 bands:z.strictObject({card:band,hsa:band})
}).refine(x=>x.failure+x.fraud<=1&&x.fees.discount<x.fees.standard&&x.fees.standard<x.fees.premium);
export const baas=parseConfig('businesses/baas',baasSchema,raw);
export const programLines=['baas_sponsor','prepaid_payroll','hsa_custodian'] as const;
export const platform=z.strictObject({accepted:z.boolean(),reconciler:z.literal(true),heightened:z.boolean(),maximum:positive.max(baas.partners)});
export const programAction=z.discriminatedUnion('action',[
 z.strictObject({action:z.literal('bid'),id:positive,reviewed:z.literal(true),fee,share:fraction,agency:z.boolean(),records:z.boolean(),linked:count.nullable()}),
 z.strictObject({action:z.literal('decline'),id:positive}),
 z.strictObject({action:z.literal('renew'),id:positive,reviewed:z.literal(true),fee,share:fraction}),
 z.strictObject({action:z.literal('verify'),id:positive,statement:count,owners:count,linked:count,independent:z.literal(true)}),
 z.strictObject({action:z.literal('transfer'),id:positive,successor:z.string().trim().min(1),consent:z.literal(true)}),
 z.strictObject({action:z.enum(['discrepancy','failure','withdrawal','terminate']),id:positive})
]);
export type ProgramAction=z.infer<typeof programAction>;
