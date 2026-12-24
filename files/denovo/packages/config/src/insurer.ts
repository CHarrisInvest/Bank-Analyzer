import {z} from 'zod';
import raw from '../data/businesses/insurer.json' with {type:'json'};
import {parseConfig,versioned} from './parse';

const count=z.int().nonnegative(),pos=z.int().positive(),charge=z.number().nonnegative().lt(1),share=z.number().positive().max(1);
/** What the insurer covers. Life and health insurance need another license and long-lived reserves, and are not offered. */
export const INSURED_LINES=['property','casualty'] as const;
export type InsuredLine=(typeof INSURED_LINES)[number];
const byLine=z.strictObject({property:charge,casualty:charge});
/** Officers whatever the size, then underwriters and claims adjusters for each underwriting team. */
const people=z.tuple([pos,count,count]);
/**
 * Catalog 31 (12 §3, §4.5): an insurer owned by a financial holding company. "Very large" is the
 * catalog's advice and has no number here. `capital` holds the statutory risk-based formula: its
 * factors, the share of the total that is the authorized control level, and the two levels above it
 * at which the state expects a plan. Money is in cents, salaries by the year, other costs by the month.
 */
export const insurerSchema=versioned(1,{
 source:z.string().nonempty(),
 license:z.strictObject({months:pos,filing:pos,surplus:pos}),
 capital:z.strictObject({cash:charge,bonds:z.strictObject({government:charge,other:charge}),receivables:charge,recoverables:charge,
  reserves:byLine,premiums:byLine,catastrophe:share,authorized:share,
  levels:z.strictObject({company:z.number(),regulatory:z.number()}).refine(q=>q.company>q.regulatory&&q.regulatory>1),margin:z.number().min(1)}),
 team:z.strictObject({officer:pos,underwriter:pos,adjuster:pos,own:people,partner:people}),
 platform:z.strictObject({own:pos,partner:pos}),review:pos,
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
/** Standing terms. `margin` is how many times the required minimum the company keeps when it pays a dividend. */
export const insurerPolicy=z.strictObject({mode:z.enum(['manual','policy','delegated']),review:z.boolean(),margin:z.number().min(1).max(10)});
export const insurerOrder=z.strictObject({month:count,id:pos,policy:insurerPolicy.optional()}).refine(o=>[o.policy].filter(Boolean).length===1);
export type InsurerMandate=z.infer<typeof insurerMandate>;
export type InsurerPolicy=z.infer<typeof insurerPolicy>;
export type InsurerOrder=z.infer<typeof insurerOrder>;
