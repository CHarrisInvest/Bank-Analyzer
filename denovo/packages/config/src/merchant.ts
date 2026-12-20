import {z} from 'zod';
import {parseConfig,versioned} from './parse';
import raw from '../data/businesses/merchant.json' with {type:'json'};

const rate=z.number().positive().lt(1), cents=z.int().positive(), band=z.tuple([cents,cents]).refine(([a,b])=>a<b);
export const merchantSchema=versioned(1,{
 source:z.string().nonempty(),annualAdvice:z.literal(1e9),reference:z.literal(.0045),residual:z.literal(.15),
 legacy:z.literal(.004),isoShare:rate.gt(.25),isoRisk:rate,bounty:cents,ticket:cents,
 interchange:rate,network:rate,processor:rate,refund:rate,dispute:rate,upheld:rate,fraud:rate,
 withhold:rate,failure:rate,provider:rate,severity:rate,recovery:rate,delay:cents.max(12),
 activation:rate,acceptance:rate,concession:rate,stress:z.number().gt(1),monitor:cents,pci:cents,review:cents,
 correction:cents,appeal:rate,crossSell:rate,maximumGrowth:cents,horizon:cents,
 bands:z.strictObject({referral:band,iso:band,own:band,months:band})
}).refine(x=>x.interchange+x.network+x.processor+x.refund+x.withhold+.006<1);
export const merchant=parseConfig('businesses/merchant',merchantSchema,raw);
export const merchantLines=['merchant','merchantSub','merchantCompany'];
const id=z.string().regex(/^[a-z][a-zA-Z0-9_]*$/);
export const acquiring=z.strictObject({
 upgradeFrom:cents.optional(),model:z.enum(['referral','iso','own']),processor:id,accepted:z.boolean(),expires:cents,
 margin:z.number().min(.003).max(.006),concentration:rate,network:id.optional(),pci:z.literal(true).optional(),
}).refine(t=>!(t.model==='referral'&&t.upgradeFrom)).refine(t=>t.model==='own'?!!t.network&&t.pci:!t.pci&&!t.network);
export type Acquiring=z.infer<typeof acquiring>;
export const merchantAction=z.discriminatedUnion('action',[
 z.strictObject({action:z.literal('renew'),expires:cents,processor:id,verified:z.literal(true)}),
 z.strictObject({action:z.literal('reconcile'),held:z.int().nonnegative(),processor:id,verified:z.literal(true)}),
 z.strictObject({action:z.literal('transfer'),counterparty:id,cost:cents})
]);
export type MerchantAction=z.infer<typeof merchantAction>;
