import {z} from 'zod';
import raw from '../data/businesses/insurer.json' with {type:'json'};
import {parseConfig,versioned} from './parse';

const count=z.int().nonnegative(),pos=z.int().positive(),charge=z.number().nonnegative().lt(1),share=z.number().positive().max(1);
/** What the insurer covers. Life and health insurance need another license and long-lived reserves, and are not offered. */
export const INSURED_LINES=['property','casualty'] as const;
export type InsuredLine=(typeof INSURED_LINES)[number];
const byLine=z.strictObject({property:charge,casualty:charge});
/** What a policy costs, as the presets of `businesses/service.json` set it. */
export const INSURANCE_PRICES=['discount','standard','premium'] as const;
export type InsurancePrice=(typeof INSURANCE_PRICES)[number];
/** Shares reached by the end of a month of age: straight lines between the ages given, and everything at the last. */
const curve=z.array(z.tuple([count,share])).min(2).refine(xs=>xs[0]?.[0]===0&&xs.at(-1)?.[1]===1&&xs.every((x,i)=>{const y=xs[i-1];return !y||x[0]>y[0]&&x[1]>y[1];}));
export type Curve=z.infer<typeof curve>;
/** The share of the curve reached at an age in months. */
export function reached(xs:Curve,age:number){
 const i=xs.findIndex(x=>x[0]>=age),to=xs[i],from=xs[i-1];
 return !to?1:!from||to[0]===age?to[1]:from[1]+(to[1]-from[1])*(age-from[0])/(to[0]-from[0]);
}
/**
 * The claims of a line at standard rates: their cost as a share of premium, their number a year for each
 * policy, the spread of one claim's size as a multiple of its mean, the part of a month's luck that all
 * policies share, the error of the first estimate, and the shares known and paid by age. Nothing is paid
 * before it is known.
 */
const claims=z.strictObject({ratio:share,frequency:share,spread:z.number().positive(),shared:charge,error:charge,known:curve,paid:curve})
 .refine(q=>{const last=q.paid.at(-1)?.[0]??0;return (q.known.at(-1)?.[0]??0)<=last&&Array.from({length:last},(_,k)=>k).every(k=>reached(q.known,k)>reached(q.paid,k));});
/** Where what it holds for policyholders goes: the share put in bonds, the part of them that may be companies' bonds, and the term they are bought at. `own` puts so much of its own surplus over the required minimum beside it: none unless it is given. */
const investments=z.strictObject({share:z.number().min(0).max(1),own:z.number().min(0).max(1).optional(),other:z.number().min(0).max(1),months:pos});
/** Officers whatever the size, then underwriters and claims adjusters for each underwriting team. */
const people=z.tuple([pos,count,count]);
/**
 * Catalog 31 (12 §3, §4.5): an insurer owned by a financial holding company. "Very large" is the
 * catalog's advice and has no number here. `capital` holds the statutory risk-based formula: its
 * factors, the share of the total that is the authorized control level, and the two levels above it
 * at which the state expects a plan. `policies`, `agents`, `rule` and `claims` are what it writes, who
 * brings it, when the price moves by itself, and what is claimed. `cover` holds the reinsurers: what each
 * asks for the loss it expects, the least it takes for a limit, and its chance of failing in a year. `float`
 * is how the company invests what it holds for policyholders. Money is in cents, salaries by the year, other
 * costs by the month.
 */
export const insurerSchema=versioned(1,{
 source:z.string().nonempty(),
 license:z.strictObject({months:pos,filing:pos,surplus:pos}),
 capital:z.strictObject({cash:charge,bonds:z.strictObject({government:charge,other:charge}),receivables:charge,recoverables:charge,
  reserves:byLine,premiums:byLine,catastrophe:share,authorized:share,
  levels:z.strictObject({company:z.number(),regulatory:z.number()}).refine(q=>q.company>q.regulatory&&q.regulatory>1),/** The share of the authorized control level under which the state takes the company over. */takeover:share.lt(1),margin:z.number().min(1)}),
 team:z.strictObject({officer:pos,underwriter:pos,adjuster:pos,own:people,partner:people}),
 platform:z.strictObject({own:pos,partner:pos}),review:pos,
 policies:z.strictObject({mix:z.strictObject({property:share,casualty:share}).refine(q=>Math.abs(q.property+q.casualty-1)<1e-12),leverage:z.number().positive(),team:pos,
  offers:z.strictObject({discount:z.number().positive(),standard:z.literal(1),premium:z.number().positive()}).refine(q=>q.discount>1&&q.premium<1),
  renewals:z.strictObject({discount:charge,standard:z.literal(0),premium:z.number().max(0).gt(-1)}),tax:charge}),
 agents:z.strictObject({share,volume:pos,carriers:pos,own:pos,partner:pos}),
 rule:z.strictObject({months:pos,dearer:z.number().positive(),dearest:z.number().positive()}).refine(q=>q.dearest>=q.dearer),
 claims:z.strictObject({property:claims,casualty:claims}),
 cover:z.strictObject({delay:pos,basis:pos,reinsurers:z.array(z.strictObject({load:z.number().gt(1),least:share,default:share})).min(1)
  .refine(xs=>xs.every((x,i)=>{const y=xs[i-1];return !y||x.load>y.load&&x.least>=y.least&&x.default<y.default;}))}),
 /** Buildings behind a dollar of a county's property premium, and the part of the damage to them that insurers pay; the share of a county's damaging events, by kind, that strike its neighbors too; how far a storm's first estimate misses; and how rare the storm is that the state's formula asks for. */
 catastrophe:z.strictObject({values:z.number().positive(),insured:share,reach:z.record(z.string(),share),error:charge,odds:charge.gt(0)}),
 float:z.strictObject({classes:z.strictObject({government:z.string().nonempty(),other:z.string().nonempty()}),lot:pos,
  months:z.strictObject({least:pos,most:pos}).refine(q=>q.most>=q.least),cushion:count}),
 /**
  * The break-even study's cases and its bands: total assets of the group; customers who come, against what `agents` brings; storms as events
  * a year and the share of the business each strikes, with their tail; teams; the terms the company runs on; and the adverse case, in
  * which claims cost `stress` times as much, `quiet` of the customers come, and one hundred-year storm strikes in month `strike`.
  */
 study:z.strictObject({assets:z.array(pos).min(1),volumes:z.array(z.number().positive()).min(1),storms:z.array(z.tuple([z.number().positive(),share])).min(1),shape:z.number().gt(1),teams:z.array(pos).min(1),
  invest:investments,cover:z.strictObject({reinsurer:pos,retention:share}),stress:z.number().gt(1),quiet:share,strike:pos,step:pos,capital:share,horizon:pos,ramp:pos}).refine(q=>q.strike<q.horizon&&q.ramp<q.horizon),
 bands:z.strictObject({premium:z.tuple([pos,pos]),months:z.tuple([pos,pos])}).refine(q=>q.premium[0]<q.premium[1]&&q.months[0]<q.months[1]),
});
export const insurerConfig=parseConfig('businesses/insurer',insurerSchema,raw);
/** Catalog 31. */
export const insurerLine='insurer';

const name=z.string().trim().min(1).max(80),yes=z.literal(true);
/**
 * What is signed for a certificate of authority: the company's own name, which an agency's contract may
 * give as its carrier; the home state; and an actuary's opinion. `accepted` says whether the officers, or
 * the lead company of a partnership, took the post. No approval is presumed: the state's review grants it.
 */
export const insurerMandate=z.strictObject({company:name,state:z.string().regex(/^[A-Z]{2}$/),actuary:yes,expires:pos,accepted:z.boolean()});
/** What the player lets it write: the least it may charge, the most premium in force (cents a year), and the part of its teams' time that policies may take. */
export const insurerBounds=z.strictObject({price:z.enum(INSURANCE_PRICES),premium:count,utilization:z.number().min(0).max(1)});
export const insurerInvestments=investments.refine(q=>q.months>=insurerConfig.float.months.least&&q.months<=insurerConfig.float.months.most);
/** Standing terms. `margin` is how many times the required minimum the company keeps when it pays a dividend. Without `writing` it covers nobody, and without `invest` it buys no bond. */
export const insurerPolicy=z.strictObject({mode:z.enum(['manual','policy','delegated']),review:z.boolean(),margin:z.number().min(1).max(10),writing:insurerBounds.optional(),invest:insurerInvestments.optional()});
/** The group's own agency (its case) places this share of its new property and casualty premium with the company. A share of nothing ends the appointment. */
export const insurerAppointment=z.strictObject({agency:pos,share:z.number().min(0).max(1)});
/**
 * A year's cover against storms, signed by the player in every mode: the reinsurer's number, what the company
 * bears of each storm, how much over that the reinsurer bears, the premium, and the property premium it was
 * priced for, over which its price rises in proportion.
 */
export const insurerCover=z.strictObject({reinsurer:pos,retention:pos,limit:pos,premium:pos,basis:pos});
export const insurerOrder=z.strictObject({month:count,id:pos,policy:insurerPolicy.optional(),appointment:insurerAppointment.optional(),cover:insurerCover.optional()})
 .refine(o=>[o.policy,o.appointment,o.cover].filter(Boolean).length===1);
export type InsurerMandate=z.infer<typeof insurerMandate>;
export type InsurerPolicy=z.infer<typeof insurerPolicy>;
export type InsurerBounds=z.infer<typeof insurerBounds>;
export type InsurerInvestments=z.infer<typeof insurerInvestments>;
export type InsurerCover=z.infer<typeof insurerCover>;
export type InsurerAppointment=z.infer<typeof insurerAppointment>;
export type InsurerOrder=z.infer<typeof insurerOrder>;
