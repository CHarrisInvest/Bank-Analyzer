import {z} from 'zod';
import raw from '../data/businesses/data-services.json' with {type:'json'};
import {parseConfig,versioned} from './parse';
import {STAFFED_FUNCTIONS,staffingConfig} from './staffing';
import {PLATFORMS} from './operations';

const count=z.int().nonnegative(),pos=z.int().positive(),rate=z.number().positive().lt(1),share=z.number().positive().max(1);
const band=z.tuple([pos,pos]).refine(([a,b])=>a<b);
/**
 * Catalog 40 (12 §3): a holding company's subsidiary that keeps the books of other banks. Money is in
 * cents, costs by the month at opening prices. `advice` is the size the catalog recommends and locks nothing.
 */
export const dataServicesSchema=versioned(1,{
 source:z.string().nonempty(),advice:z.literal(1e12),
 flow:z.strictObject({draws:pos.max(16),monthly:z.number().positive(),vary:rate,
  sizes:z.array(z.strictObject({accounts:pos,assets:pos,weight:share})).nonempty().refine(xs=>Math.abs(xs.reduce((n,x)=>n+x.weight,0)-1)<1e-9),
  transactions:z.array(pos).nonempty(),terms:z.array(pos).nonempty()}).refine(f=>f.monthly<=f.draws),
 price:z.strictObject({account:pos,vary:rate,floor:pos,minimum:share,deposit:count,raise:rate}),
 notice:pos,growth:rate,
 convert:z.strictObject({months:pos,accounts:pos,fixed:pos,each:pos,people:pos,slip:rate}),
 people:z.strictObject({role:z.string().refine(r=>Object.hasOwn(staffingConfig.roles,r)),accounts:pos}),
 platform:z.strictObject({launch:pos,monthly:pos,accounts:pos,setup:pos,step:pos,lag:pos,each:pos,transaction:pos}),
 outage:z.strictObject({annual:rate,least:pos,most:pos,free:count,hour:rate,cap:share,fixed:pos,each:pos}).refine(o=>o.free<o.least&&o.least<o.most),
 leave:z.strictObject({cause:rate,again:z.number().min(1),term:rate,recession:rate,fee:share,months:pos}).refine(l=>l.cause*l.again<=1),
 failure:z.strictObject({annual:rate,stress:rate}),
 late:z.strictObject({monthly:rate,stress:rate,lost:pos}),
 affiliate:z.strictObject({person:pos,platform:pos,most:z.number().gt(1),functions:z.array(z.enum(STAFFED_FUNCTIONS)).nonempty(),platforms:z.array(z.enum(PLATFORMS)).nonempty()}),
 /** What a hired team may promise: clients a person, signing pay and guarantees for each, and at most so many. */
 lift:z.strictObject({clients:pos,price:pos,most:pos}),
 automation:z.strictObject({policy:share,delegated:share,spare:rate,reserve:pos}).refine(a=>a.delegated<=a.policy),
 release:pos,bands:z.strictObject({accounts:band,months:band}),
 study:z.strictObject({prices:z.tuple([rate,z.literal(1),z.number().gt(1)]),requests:z.tuple([pos,pos,pos]).refine(([a,b,c])=>a<b&&b<c),
  stress:rate,leaving:rate,steps:pos,horizon:pos,people:pos,team:pos}),
}).refine(q=>q.platform.setup<q.platform.launch,'The opening price covers the first step');
export const dataServices=parseConfig('businesses/data-services',dataServicesSchema,raw);
export type DataServicesConfig=typeof dataServices;
export const processingLine='processing';

/**
 * The signed services agreement with the bank: how many of its people the subsidiary shares and what it
 * pays for them and for its place on the bank's platform. At the market's price of the month it is signed
 * in or over it (`atMarket`), before the two books are added up (06 §4.4). It says what may be billed at
 * most: a month's bill recovers no more than the bank has and pays for (`shareOf`). With no agreement the
 * line has no contracts and no desk.
 */
export const servicesMandate=z.strictObject({licensor:z.string().trim().min(1).max(80),people:pos.max(200),person:pos,platform:pos,accepted:z.literal(true),approved:z.literal(true)});
/** The market's quotes at a price level: opening prices raised with it, as every other price of the line is. */
export const servicesMarket=({affiliate:q}:DataServicesConfig,prices:number)=>({person:Math.round(q.person*prices),platform:Math.round(q.platform*prices)});
/** Whether an agreement signed at this price level is on market terms: at the quotes or over them, up to so many times. */
export const atMarket=(q:DataServicesConfig,t:ServicesMandate,prices:number)=>{const m=servicesMarket(q,prices);return ([[t.person,m.person],[t.platform,m.platform]] as const).every(([v,least])=>v>=least&&v<=least*q.affiliate.most);};
/** The desk's standing terms. `people` is what the player sets by hand; `most` and `steps` bound what a policy or a department head may hire and rent. */
export const servicesPolicy=z.strictObject({mode:z.enum(['manual','policy','delegated']),people:count.max(500),most:count.max(500),steps:count.max(100)});
/** One client's contract, word for word as it asked for it: a changed term is another contract. */
export const servicesPaper=z.strictObject({client:pos,accounts:pos,transactions:pos,price:pos,minimum:pos,term:pos,notice:pos,target:count,deposit:count,approved:z.literal(true)});
const once=(xs:readonly number[])=>new Set(xs).size===xs.length;
export const servicesOrder=z.strictObject({month:count,id:pos,policy:servicesPolicy.optional(),
 signs:z.array(servicesPaper).min(1).max(64).refine(a=>once(a.map(x=>x.client))).optional(),
 step:z.literal(true).optional(),
 /** Clients to stop serving: a conversion under way is given up at once, a live client is given its notice. */
 stop:z.array(pos).min(1).max(256).refine(once).optional()})
 .refine(o=>[o.policy,o.signs,o.step,o.stop].some(Boolean));
export type ServicesMandate=z.infer<typeof servicesMandate>;
export type ServicesPolicy=z.infer<typeof servicesPolicy>;
export type ServicesPaper=z.infer<typeof servicesPaper>;
export type ServicesOrder=z.infer<typeof servicesOrder>;
/**
 * What the terms of a launch must agree on: the agreement belongs to this line alone, a team that is built pays for
 * the platform's opening, and a team that is hired brings no more clients than its people and its price can answer for.
 * A hired team without the agreement would open nothing, so it is refused.
 */
export const servicesTerms=(t:{line:string;route:{mode:string;platformCents?:number;producers?:number;signingCents?:number;guaranteesCents?:number;portableClients?:number};dataServices?:ServicesMandate|undefined})=>{
 const {route:r}=t,{lift,platform}=dataServices;
 if(!t.dataServices)return t.line!==processingLine||r.mode!=='liftout';
 return t.line===processingLine&&r.mode!=='partner'&&(r.producers??1)<=500&&(r.mode!=='build'||Number(r.platformCents)>=platform.launch)&&
  (r.mode!=='liftout'||Number(r.portableClients)<=Math.min(lift.most,Number(r.producers)*lift.clients)&&Number(r.signingCents)+Number(r.guaranteesCents)>=Number(r.portableClients)*lift.price);
};
