import {z} from 'zod';
import {parseConfig,versioned} from './parse';
import raw from '../data/businesses/securitization.json' with {type:'json'};
const count=z.int().nonnegative(),positive=count.positive(),rate=z.number().positive().lt(1);
const pair=z.tuple([positive,positive]).refine(([a,b])=>a<b);
export const classes=['auto','card','mortgage','equipment','student','personal'] as const;
export type PoolClass=typeof classes[number];
export const securitizationSchema=versioned(1,{
 source:z.string().nonempty(),tradingLimit:z.literal(.05),minimum:z.literal(.05),floor:z.literal(.2),advice:z.tuple([z.literal(25e9),z.literal(50e9)]),
 senior:z.record(z.enum(classes),rate.min(.005).max(.01)),mezzanine:rate,residual:rate,downgrade:rate,noise:rate,stress:z.number().min(1.5).max(3),
 legal:positive,rating:positive,trustee:positive,structure:positive,placement:rate,fixed:positive,specialist:positive,monitor:positive,
 review:positive,capacity:positive,step:positive,minimumAge:positive,tiers:positive,weakShare:rate,maxLate:rate,
 baseEnhancement:rate,lossCover:positive,minimumResidual:rate,demand:positive,maxRetention:rate,capitalRate:rate,supervisory:rate,
 service:rate,collection:rate,trigger:rate,revolve:positive,cardLife:positive,arrears:rate,cure:rate,prepay:rate,duration:rate,maxLife:positive,limit:rate,
 bands:z.strictObject({volume:pair,months:pair}),horizon:positive,
 study:z.strictObject({coupon:z.tuple([rate,rate,rate]),base:rate,loss:rate,term:positive,steps:positive,seats:positive,ramp:z.tuple([positive,positive,positive]),capital:rate})
}).refine(q=>q.residual>q.mezzanine&&q.mezzanine>Math.max(...Object.values(q.senior))&&q.revolve<q.cardLife&&q.minimumResidual<q.baseEnhancement&&q.maxRetention>q.minimum);
export const securitization=parseConfig('businesses/securitization',securitizationSchema,raw);
export const absLines=['securitization','securitizationOffice'];
const id=z.string().regex(/^[a-z][a-zA-Z0-9_]*$/);
export const arranger=z.strictObject({trustee:id,rater:id,accepted:z.boolean(),expires:positive,servicer:id,approved:z.boolean()})
 .refine(x=>new Set([x.trustee,x.rater,x.servicer]).size===3);
export const poolOrder=z.strictObject({
 product:id,picks:z.array(z.strictObject({tier:count,vintage:count,amount:positive})).min(1).max(256),
 senior:rate,mezzanine:rate,retain:rate.min(.05),limit:rate,
 isolated:z.boolean(),exchange:z.boolean(),control:z.boolean(),fundInstead:z.boolean(),bid:positive,
 trustee:id,rating:z.enum(['AAA','A','none']),servicing:z.enum(['released','retained'])
}).refine(o=>o.senior+o.mezzanine<1&&Number.isSafeInteger(o.picks.reduce((n,x)=>n+x.amount,0))&&
 new Set(o.picks.map(x=>x.tier+':'+x.vintage)).size===o.picks.length);
export const absPolicy=z.strictObject({mode:z.enum(['manual','policy','delegated']),utilization:rate.max(1).or(z.literal(1)),review:z.boolean(),override:z.boolean()});
export const absOrder=z.strictObject({month:count,id:positive,issue:poolOrder.optional(),policy:absPolicy.optional(),
 successor:z.strictObject({name:id,verified:z.literal(true),acceptsArrears:z.boolean()}).optional(),
 renew:z.strictObject({expires:positive,accepted:z.literal(true),trustee:id}).optional()})
 .refine(o=>[o.issue,o.policy,o.successor,o.renew].filter(Boolean).length===1);
export type AbsOrder=z.infer<typeof absOrder>;
export type PoolOrder=z.infer<typeof poolOrder>;
