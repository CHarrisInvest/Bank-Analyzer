import {z} from 'zod';
import raw from '../data/businesses/swaps.json' with {type:'json'};
import {parseConfig,versioned} from './parse';
const count=z.int().nonnegative(),pos=z.int().positive(),rate=z.number().positive().lt(1);
const money=z.tuple([pos,pos,pos]).refine(([a,b,c])=>a<b&&b<c);
const rates=z.tuple([rate,rate,rate]).refine(([a,b,c])=>a<b&&b<c);
const band=z.tuple([pos,pos]).refine(([a,b])=>a<b);
export const swapSchema=versioned(1,{
 source:z.string().nonempty(),advice:z.literal(1e11),general:z.literal(8e11),special:z.literal(25e8),window:z.literal(12),
 products:z.array(z.string().nonempty()).nonempty().refine(a=>new Set(a).size===a.length),
 staff:pos,platform:pos,review:pos,monitor:pos,step:pos,span:pos,slots:pos,capacity:pos,policy:rate,watch:rate,
 limit:rate,maxGrade:pos,initial:rate,threshold:rate,cva:rate,execution:rate,documents:pos,
 dealerDefault:rate,stress:pos,recovery:rate,delay:pos,creditWeight:z.literal(1),
 bands:z.strictObject({annual:band,months:band}),
 study:z.strictObject({assets:money,tickets:money,fees:rates,costs:rates,staff:money,marginRate:rate,loss:rate,capital:rate,demand:rate,horizon:pos,ramp:pos})
}).refine(q=>q.watch<=q.policy&&q.threshold<q.initial&&q.study.ramp<q.study.horizon);
export const swaps=parseConfig('businesses/swaps',swapSchema,raw);
export const swapLines=['customerSwaps','swapOffice'];
const name=z.string().trim().min(1).max(80),yes=z.literal(true);
export const swapMandate=z.strictObject({dealer:name,expires:pos,accepted:z.boolean(),approved:z.boolean(),
 isda:z.boolean(),csa:z.boolean(),netting:z.boolean(),dealerLimit:pos,reset:z.union([z.literal(1),z.literal(3)])});
export const swapPolicy=z.strictObject({mode:z.enum(['manual','policy','delegated']),review:z.boolean(),
 utilization:z.number().min(0).max(1),fee:rate.max(.02),override:z.boolean()});
export const swapTicket=z.strictObject({loan:pos,borrower:name,notional:pos,months:pos.max(360),
 creditLimit:pos,approved:yes,ecp:yes,confirmed:yes,isda:yes,special:z.boolean(),maxFee:rate,maxFixed:rate,
 dealer:name,firm:z.boolean()});
export const swapOrder=z.strictObject({month:count,id:pos,policy:swapPolicy.optional(),
 tickets:z.array(swapTicket).min(1).max(256).refine(a=>new Set(a.map(t=>t.loan)).size===a.length).optional(),
 renew:z.strictObject({dealer:name,expires:pos,accepted:yes}).optional(),
 replace:z.strictObject({loan:pos,dealer:swapMandate}).optional(),
 close:z.strictObject({loan:pos,customerConsent:yes,dealerConsent:yes}).optional()})
 .refine(o=>[o.policy?.override&&o.tickets?undefined:o.policy,o.tickets,o.renew,o.replace,o.close].filter(Boolean).length===1);
export type SwapOrder=z.infer<typeof swapOrder>;
export type SwapTicket=z.infer<typeof swapTicket>;
export type SwapMandate=z.infer<typeof swapMandate>;
