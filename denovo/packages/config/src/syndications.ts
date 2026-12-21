import {z} from 'zod';
import raw from '../data/businesses/syndications.json' with {type:'json'};
import {parseConfig,versioned} from './parse';

const count=z.int().nonnegative(),pos=z.int().positive(),rate=z.number().positive().lt(1);
const share=z.number().positive().max(1);
const money=z.tuple([pos,pos,pos]).refine(([a,b,c])=>a<b&&b<c);
const rates=z.tuple([rate,rate,rate]).refine(([a,b,c])=>a<b&&b<c);
const band=z.tuple([pos,pos]).refine(([a,b])=>a<b);
/**
 * Catalog 20 (12 §3): the agent desk and the participations it places and buys. `advice` is the
 * size the catalog recommends and locks nothing. `hold` is the share of the legal lending limit
 * the bank keeps of a credit it leads; `skin` the least share of the whole credit an agent keeps.
 * `purchase` bounds the rule for buying parts of other banks' loans (07 §15, 4.10.1): the house's
 * own figure for each of its four limits, and how far a policy may go.
 */
const level=z.string().trim().min(1).max(40),tier=z.int().min(0).max(15);
export const syndicationSchema=versioned(1,{
 source:z.string().nonempty(),advice:z.literal(3e11),dependency:z.literal('customerSwaps'),
 products:z.array(z.string().nonempty()).nonempty().refine(a=>new Set(a).size===a.length),
 hold:z.strictObject({least:share,standard:share}).refine(h=>h.least<=h.standard),
 skin:rate,fees:rates,
 panel:z.strictObject({label:z.string().trim().min(1).max(40),members:pos.max(64),ticket:pos,monthly:pos}),
 purchase:z.strictObject({amount:z.strictObject({standard:share,most:share}).refine(a=>a.standard<=a.most),
  grade:z.strictObject({standard:tier,most:tier}).refine(g=>g.standard<=g.most),
  diligence:z.strictObject({standard:level,least:level}),
  concentration:z.strictObject({standard:share,most:z.number().positive().max(10)}).refine(k=>k.standard<=k.most)}),
 staff:pos,platform:pos,administer:pos,step:pos,span:pos,capacity:pos,
 bands:z.strictObject({annual:band,months:band}),
 study:z.strictObject({assets:money,tickets:money,credits:money,staff:money,life:pos,stress:rate,loss:rate,capital:rate,horizon:pos,ramp:pos})
}).refine(q=>q.study.ramp<q.study.horizon&&q.panel.ticket<=q.panel.monthly);
export const syndications=parseConfig('businesses/syndications',syndicationSchema,raw);
export const syndicationLines=['syndications'];

const name=z.string().trim().min(1).max(80),yes=z.literal(true);
/** The signed master participation agreement with the panel. No participant's consent is presumed. */
export const syndicationMandate=z.strictObject({panel:name,expires:pos,accepted:z.boolean(),approved:z.boolean()});
/** What the desk does every month: whether it leads, how much of the legal limit it keeps, and its fee on what it places. */
export const syndicationPolicy=z.strictObject({mode:z.enum(['manual','policy','delegated']),lead:z.boolean(),
 hold:share,fee:z.number().min(0).max(.05)});
/**
 * The rule for buying parts of other banks' loans (4.10.1, 9.P1d). `amount` is the most of one
 * part as a share of the legal lending limit, `grade` the weakest credit tier bought (0 the
 * strongest), `diligence` the least level of looking, by its id, and `concentration` the most
 * that parts bought may come to, outstanding, as a share of total capital. The rule proposes
 * terms inside these limits and says where an order the player signs lies outside them. It is
 * no order to buy, and it stops none.
 */
export const purchaseRule=z.strictObject({amount:share,grade:tier,diligence:level,concentration:z.number().min(0).max(10)});
export const syndicationOrder=z.strictObject({month:count,id:pos,policy:syndicationPolicy.optional(),
 renew:z.strictObject({panel:name,expires:pos,accepted:yes}).optional(),rule:purchaseRule.optional()})
 .refine(o=>[o.policy,o.renew,o.rule].filter(Boolean).length===1);
export type PurchaseRule=z.infer<typeof purchaseRule>;
export type SyndicationOrder=z.infer<typeof syndicationOrder>;
export type SyndicationMandate=z.infer<typeof syndicationMandate>;
export type SyndicationPolicy=z.infer<typeof syndicationPolicy>;
