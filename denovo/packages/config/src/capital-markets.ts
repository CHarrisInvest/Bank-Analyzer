import {z} from 'zod';
import raw from '../data/businesses/capital-markets.json' with {type:'json'};
import {parseConfig,versioned} from './parse';

const count=z.int().nonnegative(),pos=z.int().positive(),rate=z.number().positive().lt(1),share=z.number().positive().max(1);
const factor=z.number().nonnegative();
const money=z.tuple([pos,pos,pos]).refine(([a,b,c])=>a<b&&b<c);
const rates=z.tuple([rate,rate,rate]).refine(([a,b,c])=>a<b&&b<c);
const band=z.tuple([pos,pos]).refine(([a,b])=>a<b);
const seats=z.tuple([count,count,count]).refine(a=>a.some(Boolean));
/**
 * What a client may ask a dealer to sell for it. A conduit issue is repaid by a private business and
 * not by a government; corporate and equity issues, and whole companies, are never a bank-eligible dealer's.
 */
export const SECURITIES=['go','revenue','conduit','corporate','equity','company'] as const;
export type Security=(typeof SECURITIES)[number];
const security=z.enum(SECURITIES);
const weights=<T extends {weight:number}>(xs:readonly T[])=>Math.abs(xs.reduce((n,x)=>n+x.weight,0)-1)<1e-9;
/**
 * Catalog 32–33 (12 §3, §4.6): desks that sell clients' securities. `advice` is the size the catalog
 * recommends and locks nothing. `eligible` is what a bank-eligible dealer may underwrite, always and
 * only while the bank is well capitalized. `securities` names the class of the bank's own municipal
 * bonds each issue is priced like. Money is in cents, salaries by the year, other costs by the month.
 */
export const capitalMarketsSchema=versioned(1,{
 source:z.string().nonempty(),advice:z.literal(5e11),registration:pos,filing:pos,
 eligible:z.strictObject({always:z.array(security).nonempty(),wellCapitalized:z.array(security)})
  .refine(e=>new Set([...e.always,...e.wellCapitalized]).size===e.always.length+e.wellCapitalized.length&&
   ![...e.always,...e.wellCapitalized].some(x=>x!=='go'&&x!=='revenue'),'Only municipal issues are bank-eligible'),
 securities:z.strictObject({qualified:z.string().nonempty(),go:z.string().nonempty(),revenue:z.string().nonempty()}),qualifiedPar:pos,
 team:z.strictObject({director:pos,associate:pos,analyst:pos,own:seats,partner:seats}),
 platform:pos,review:pos,monitor:pos,slots:pos,payout:rate,documents:pos,execution:rate,lead:rate,
 flow:z.strictObject({draws:pos.max(64),monthly:z.number().positive(),banker:factor,denomination:pos,
  sizes:z.array(z.strictObject({par:pos,weight:share})).nonempty().refine(weights),vary:rate,
  months:z.array(pos).nonempty(),
  issues:z.array(z.strictObject({security,weight:share,spread:rate})).nonempty().refine(weights),noise:rate,widening:factor}),
 climate:z.strictObject({rates:factor,stress:factor,growth:factor,least:share,most:z.number().min(1)}),
 distribution:z.strictObject({placed:share,rates:factor,stress:factor,noise:rate,bid:rate,clear:rate,pace:share,age:pos}),
 /** Whether an issuer whose bonds are held fails in a year, in ordinary credit markets, and what a holder is then left with. */
 failure:z.strictObject({go:rate,revenue:rate,recovery:rate}).refine(f=>f.go<=f.revenue),
 limits:z.strictObject({issue:share,total:share,pace:share,spread:rate,stress:z.number().gt(1),haircut:rate}),
 bands:z.strictObject({annual:band,months:band}),
 study:z.strictObject({assets:money,tickets:money,spreads:rates,unsold:rates,bankers:money,rise:rate,stress:z.number().gt(1),capital:rate,horizon:pos,ramp:pos}),
}).refine(q=>q.distribution.bid<q.distribution.clear&&q.limits.issue<=q.limits.total&&q.study.ramp<q.study.horizon&&
 q.flow.monthly*q.climate.most<=q.flow.draws,'Inconsistent underwriting figures');
export const capitalMarkets=parseConfig('businesses/capital-markets',capitalMarketsSchema,raw);
/** Catalog 33: the bank's own department and the holding company's subsidiary. */
export const municipalLines=['muniDealer','muniDealerCompany'];
/** Catalog 32: the broker-dealer of a financial holding company. */
export const bankingLine='investmentBank';
export const underwriterLines=[...municipalLines,bankingLine];

const name=z.string().trim().min(1).max(80),yes=z.literal(true);
/** The signed clearing agreement and the evidence the municipal registration asks for. No approval is presumed. */
export const underwriterMandate=z.strictObject({clearing:name,principal:yes,msrb:yes,expires:pos,accepted:z.boolean(),approved:z.boolean()});
/** The same for a broker-dealer in all securities: registered with the SEC, insured, and with a principal of its own. */
export const bankerMandate=z.strictObject({clearing:name,principal:yes,sec:yes,sipc:yes,expires:pos,accepted:z.boolean(),approved:z.boolean()});
/**
 * Standing terms. `commitment` is the most of one issue the desk may sign for without an order, `inventory`
 * the most it may then hold and be committed to, both in cents and both zero until the player sets them;
 * `spread` the least it may take and `revenue` whether revenue issues are included. Catalog 32 adds whether
 * share issues are included and whether placements and advice are, which commit the team and no money.
 */
export const underwriterPolicy=z.strictObject({mode:z.enum(['manual','policy','delegated']),review:z.boolean(),
 utilization:z.number().min(0).max(1),commitment:count,inventory:count,spread:z.number().min(0).max(.05),revenue:z.boolean(),equity:z.boolean().optional(),services:z.boolean().optional(),override:z.boolean()});
/** One mandate taken, word for word as it was offered: a changed term is another mandate. Catalog 32 also names its kind, since only one of them commits money. */
export const underwriterTake=z.strictObject({issuer:pos,kind:z.enum(['underwriting','placement','advice']).optional(),security,par:pos,spread:rate,approved:yes});
export const underwriterOrder=z.strictObject({month:count,id:pos,policy:underwriterPolicy.optional(),
 takes:z.array(underwriterTake).min(1).max(64).refine(a=>new Set(a.map(t=>t.issuer)).size===a.length).optional(),
 clear:z.array(pos).min(1).max(256).refine(a=>new Set(a).size===a.length).optional(),
 renew:z.strictObject({clearing:name,expires:pos,accepted:yes}).optional()})
 .refine(o=>[o.policy?.override&&(o.takes||o.clear)?undefined:o.policy,o.takes,o.clear,o.renew].filter(Boolean).length===1);
export type UnderwriterMandate=z.infer<typeof underwriterMandate>;
export type BankerMandate=z.infer<typeof bankerMandate>;
export type UnderwriterPolicy=z.infer<typeof underwriterPolicy>;
export type UnderwriterOrder=z.infer<typeof underwriterOrder>;
export type UnderwriterTake=z.infer<typeof underwriterTake>;
