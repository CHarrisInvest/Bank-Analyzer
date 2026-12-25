import {z} from 'zod';
import raw from '../data/businesses/title-company.json' with {type:'json'};
import {parseConfig,versioned} from './parse';

const count=z.int().nonnegative(),pos=z.int().positive(),share=z.number().min(0).max(1),some=share.gt(0);
const band=z.tuple([pos,pos]).refine(([a,b])=>a<b);
/** What the company charges for a closing. States fix what a title policy costs, so the premium does not move with it. */
export const CLOSING_PRICES=['discount','standard','premium'] as const;
export type ClosingPrice=(typeof CLOSING_PRICES)[number];
/** Why a home loan is taken out: the two pay different premiums and swing apart as rates move. */
export const FILE_KINDS=['purchase','refi'] as const;
/**
 * Catalog 38 (12 §3): a company that closes the bank's own first-lien home loans and, where a financial holding
 * company owns it, sells the policy of an outside title insurer as its agent. It never bears an insured loss, only
 * its own mistakes. Nothing to do with `bank/title-sales.ts`, where a title is a loan bought from another bank.
 */
export const titleCompanySchema=versioned(1,{
 source:z.string().nonempty(),
 products:z.array(z.string().nonempty()).nonempty().refine(xs=>new Set(xs).size===xs.length),
 state:z.strictObject({filing:pos,months:pos,life:pos}).refine(q=>q.life>q.months),
 reach:z.strictObject({retail:share,direct:share,broker:share,correspondent:z.literal(0)}),
 pull:z.strictObject({discount:z.number().gte(1),standard:z.literal(1),premium:some}),
 fee:z.strictObject({discount:pos,standard:pos,premium:pos}).refine(q=>q.discount<q.standard&&q.standard<q.premium),
 premium:z.strictObject({purchase:some,refi:some}),agent:some.lt(1),
 search:pos,closing:pos,files:pos,partner:pos,salary:pos,
 platform:z.strictObject({own:pos,partner:pos}),review:pos,
 errors:z.strictObject({odds:some.lt(1),mean:pos,deductible:pos,delay:pos}),
 rule:z.strictObject({months:pos,longer:pos}).refine(q=>q.longer>q.months&&q.longer<=12),
 study:z.strictObject({files:z.array(pos).min(1),refi:z.array(share).min(1),quiet:some,errors:z.number().gte(1),setup:pos,ramp:pos,horizon:pos,most:pos}).refine(q=>q.ramp<q.horizon&&q.files.every(n=>n<=q.most)),
 bands:z.strictObject({title:band,settlement:band,months:band}),
}).refine(q=>Object.values(q.reach).every(r=>r*q.pull.discount<=1));
export const titleCompanyConfig=parseConfig('businesses/title-company',titleCompanySchema,raw);
/** Closings alone, which any holding company may own, and closings with policies, which needs a financial holding company (the owner, 24 December 2026). */
export const settlementLine='settlement',titleLine='title';
export const titleCompanyLines=[settlementLine,titleLine];

const name=z.string().trim().min(1).max(80);
/** What is signed: the home state, the day its license runs to, and the outside title insurer whose policies it sells, if it sells any. `accepted` is that insurer's word, or the closing manager's where there is none. */
export const titleCompanyMandate=z.strictObject({state:z.string().regex(/^[A-Z]{2}$/),expires:pos,insurer:name.optional(),accepted:z.boolean()});
/** Standing terms: closers at most, the lowest price, and the largest part of the bank's borrowers it may take. By hand they are what happens. */
export const titleCompanyPolicy=z.strictObject({mode:z.enum(['manual','policy','delegated']),review:z.boolean(),price:z.enum(CLOSING_PRICES),closers:count.max(500),share});
/** One order a month: new terms, or an application for the license of one more state (two letters). */
export const titleCompanyOrder=z.strictObject({month:count,id:pos,policy:titleCompanyPolicy.optional(),license:z.string().regex(/^[A-Z]{2}$/).optional()}).refine(o=>!!o.policy!==!!o.license);
export type TitleCompanyMandate=z.infer<typeof titleCompanyMandate>;
export type TitleCompanyPolicy=z.infer<typeof titleCompanyPolicy>;
export type TitleCompanyOrder=z.infer<typeof titleCompanyOrder>;
/** A lift-out here brings a team and no clients: files come from the bank's own closings alone. */
export const permitsTitleCompany=(line:string,t:TitleCompanyMandate|undefined,route:{mode:string;producers?:number;portableClients?:number})=>
 titleCompanyLines.includes(line)===!!t&&(!t||!!t.insurer===(line===titleLine)&&(route.producers??0)<=500&&!route.portableClients);
