import {z} from 'zod';
import raw from '../data/businesses/investment-bank.json' with {type:'json'};
import {SECURITIES} from './capital-markets';
import {parseConfig,versioned} from './parse';

const count=z.int().nonnegative(),pos=z.int().positive(),rate=z.number().positive().lt(1),share=z.number().positive().max(1);
const factor=z.number().nonnegative();
const three=<T extends z.ZodType<number>>(v:T)=>z.tuple([v,v,v]).refine(([a,b,c])=>Number(a)<Number(b)&&Number(b)<Number(c));
const band=z.tuple([pos,pos]).refine(([a,b])=>a<b);
const seats=z.tuple([count,count,count]).refine(a=>a.some(Boolean));
const outlet=z.strictObject({placed:share,move:factor,stress:factor,noise:rate,bid:rate,clear:rate,pace:share,age:pos}).refine(q=>q.bid<q.clear);
/** What a client may ask of the desk: its securities bought and sold on, its debt placed as agent, or advice on the sale of a company. */
export const MANDATE_KINDS=['underwriting','placement','advice'] as const;
export type MandateKind=(typeof MANDATE_KINDS)[number];
/** 12 §4.6: what advice on the sale of a middle-market company pays, as a share of its value. */
export const ADVICE_FEES=[.01,.03] as const;
const kind=z.strictObject({kind:z.enum(MANDATE_KINDS),security:z.enum(SECURITIES),monthly:z.number().positive(),
 /** How long a bond runs, or the sale of a company takes; shares have no term. */
 months:z.array(count).nonempty(),sizes:z.array(z.strictObject({par:pos,weight:share,spread:rate})).nonempty()
  .refine(xs=>Math.abs(xs.reduce((n,x)=>n+x.weight,0)-1)<1e-9),
 widening:factor,documents:pos,execution:factor,
 climate:z.strictObject({rates:factor,stress:factor,growth:factor,shares:factor})})
 .refine(k=>k.kind==='advice'?k.security==='company':k.kind==='placement'?k.security==='corporate':k.security==='corporate'||k.security==='equity')
 .refine(k=>k.months.every(n=>(n===0)===(k.security==='equity')));
/**
 * Catalog 32 (12 §3, §4.6): a broker-dealer of a financial holding company that underwrites all but
 * municipal securities, places debt and advises on sales of companies. Money is in cents, salaries by
 * the year, other costs by the month. The membership and its filing are the group broker-dealer's (`dealer.json`).
 */
export const investmentBankSchema=versioned(1,{
 source:z.string().nonempty(),advice:z.literal(1e12),bond:z.string().nonempty(),
 shares:z.strictObject({weight:pos,beta:z.number().positive(),haircut:rate}),
 team:z.strictObject({director:pos,associate:pos,analyst:pos,own:seats,partner:seats}),
 platform:pos,review:pos,monitor:pos,slots:pos,payout:rate,lead:rate,
 flow:z.strictObject({denomination:pos,draws:pos.max(64),banker:factor,vary:rate,noise:rate,kinds:z.array(kind).nonempty(),least:share,most:z.number().min(1)})
  .refine(f=>new Set(f.kinds.map(k=>k.kind+k.security)).size===f.kinds.length&&f.kinds.every(k=>k.monthly*f.most<=f.draws))
  // 12 §4.6: fees of 1–3% of the value of a middle-market deal, whatever the variation, and no more in stress.
  .refine(f=>f.kinds.every(k=>k.kind!=='advice'||k.widening===0&&k.sizes.every(z=>z.spread*(1-f.noise)>=ADVICE_FEES[0]&&z.spread*(1+f.noise)<=ADVICE_FEES[1])),'Advice pays 1% to 3% of the deal'),
 distribution:z.strictObject({bonds:outlet,shares:outlet}),
 /** The same for a company whose bonds or shares are held: the bonds recover something, the shares nothing. */
 failure:z.strictObject({yearly:rate,recovery:rate}),
 placement:z.strictObject({placed:share,stress:factor,noise:rate,least:share}),
 completion:z.strictObject({likely:share,shares:factor,stress:factor,least:share,most:share}).refine(q=>q.least<q.likely&&q.likely<q.most),
 limits:z.strictObject({issue:share,total:share,pace:share,spread:rate,stress:z.number().gt(1)}),
 bands:z.strictObject({fees:band,months:band}),
 study:z.strictObject({assets:three(pos),mandates:three(pos),fees:three(z.number().positive()),unsold:three(rate),bankers:three(pos),
  rise:rate,stress:z.number().gt(1),fall:rate,capital:rate,horizon:pos,ramp:pos}),
}).refine(q=>q.limits.issue<=q.limits.total&&q.study.ramp<q.study.horizon,'Inconsistent investment banking figures');
export const investmentBank=parseConfig('businesses/investment-bank',investmentBankSchema,raw);
