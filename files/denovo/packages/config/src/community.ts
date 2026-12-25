import {z} from 'zod';
import raw from '../data/businesses/community.json' with {type:'json'};
import {parseConfig,versioned} from './parse';

const count=z.int().nonnegative(),pos=z.int().positive(),share=z.number().positive().lt(1),rate=z.number().gt(-.05).lt(.05);
const rising=z.array(pos).min(1).refine(xs=>xs.every((x,i)=>!i||x>Number(xs[i-1])));
const range=z.tuple([rate,rate]).refine(([a,b])=>a<b);
const people=z.tuple([count,count]).refine(([a,b])=>a+b>0);
/** A kind of tax credit fund: what its shares cost, over how many equal payments, months from signing to service, dollars paid for a dollar of credits, tax losses it passes through for each dollar paid, how often a building or project of it fails in a year, and how much of the fund that is. */
const fund=z.strictObject({sizes:z.array(pos).min(1).refine(xs=>xs.every((x,i)=>!i||x>Number(xs[i-1]))),draws:pos,service:z.array(pos).min(1),price:z.tuple([share,share]).refine(([a,b])=>a<b),losses:z.number().min(0).max(1),failure:share,share:z.number().positive().max(1)});
const account=z.string().regex(/^\d{4}$/);
/**
 * Catalog 37 (12 §4.7): loans to community development funds and deposits at community development banks,
 * held by the bank, by a community development corporation of the bank or by one of its holding company.
 * `limit` is the public welfare limit, a share of capital and surplus. `loan` and `deposit` hold what is on
 * offer (sizes, terms, spread over the Treasury yield of the term), how often a borrower fails in a year and
 * what is then lost. `cycle` moves the odds with the output gap. `house` binds a department head alone.
 */
export const communitySchema=versioned(1,{
 source:z.string().nonempty(),
 limit:share,
 accounts:z.strictObject({loans:account,deposits:account,loanInterest:account,depositInterest:account,funds:account,/** What a fund is written down by, and what of its cost runs off in tax expense. */impairment:account,amortization:account}).refine(a=>new Set(Object.values(a)).size===7),
 loan:z.strictObject({sizes:rising,months:rising,/** How many equal draws a loan may be paid out in, one every `interval` months. */draws:rising,interval:pos,spread:range,
  failure:share,severity:share,/** How far the loss on one fund may miss the usual one, as a share of it. */error:share,/** Payments missed before it is written down, months until the rest comes in, and months the allowance uses the month's own odds. */late:pos,workout:pos,outlook:pos})
  .refine(q=>q.severity*(1+q.error)<=1&&Number(q.draws.at(-1))*q.interval<=12&&Number(q.draws.at(-1))*q.interval<Number(q.months[0])),
 deposit:z.strictObject({sizes:rising,months:rising,spread:range,failure:share,insured:pos,severity:share,workout:pos}),
/**
  * Tax credit funds (17 §2), offered to a desk of the bank alone and signed by the player alone: the chance of one
  * in a month, the share that are for housing, the share whose papers are bad, and the median income a new markets
  * project's county has of its area's, on a good paper and on a bad one.
  */
 funds:z.strictObject({monthly:share,housing:share,bad:share,income:z.strictObject({good:z.tuple([share,share]),bad:z.tuple([share,z.number().lt(2)])}),lihtc:fund,nmtc:fund}),
 /**
  * The break-even study: bank sizes, how much is on offer against `flow` and `funds`, prices from low to high as
  * shares of each range, what a bad case multiplies failures by and leaves of the tax to be saved, and the bands.
  */
 study:z.strictObject({assets:rising,volumes:z.array(z.number().positive()).min(1),prices:z.array(z.number().min(0).max(1)).length(3),stress:z.number().gt(1),tax:share,/** Pretax income a year, of assets. */income:share,capital:share,horizon:pos,ramp:pos,
  bands:z.strictObject({lihtc:z.tuple([share,share]),nmtc:z.tuple([share,share]),invested:z.tuple([pos,pos]),months:z.tuple([pos,pos])})}).refine(q=>q.ramp<q.horizon),
 /** At most `draws` offers a month, `monthly` of them on average, and the share that are deposits. */
 flow:z.strictObject({draws:pos.max(99),monthly:z.number().positive(),deposits:share}).refine(q=>q.monthly<=q.draws),
 cycle:z.strictObject({response:z.number().positive(),least:share,most:z.number().gt(1)}),
 team:z.strictObject({officer:pos,analyst:pos,own:people,partner:people,/** New holdings a month, and holdings in hand, for each team. */closes:pos,span:pos}),
 platform:z.strictObject({own:pos,partner:pos}),review:pos,monitor:pos,service:share,/** What a partner's share is rounded down to. */unit:pos,
 house:z.strictObject({share,each:share,odds:z.number().gt(1)}).refine(q=>q.each<=q.share),
 weights:z.strictObject({deposit:share,claim:z.number().positive(),undrawn:share}),
}).refine(q=>[q.loan,q.deposit,q.funds.lihtc,q.funds.nmtc].every(k=>k.sizes.every(n=>n%q.unit===0)))
 // Every payment is made before the fund brings anything, and within a year.
 .refine(q=>[q.funds.lihtc,q.funds.nmtc].every(f=>(f.draws-1)*q.loan.interval<Math.min(12,...f.service)));
export const communityConfig=parseConfig('businesses/community',communitySchema,raw);
/** Catalog 37: at the bank, at a corporation of the bank, and at one of the holding company. */
export const communityLines=['communityDesk','cdc','cdcCompany'];
/** Shares of tax credit funds. */
export const FUND_KINDS=['lihtc','nmtc'] as const;
export const COMMUNITY_KINDS=['loan','deposit',...FUND_KINDS] as const;
export type CommunityKind=(typeof COMMUNITY_KINDS)[number];

const name=z.string().trim().min(1).max(80),yes=z.literal(true);
/** What is signed for a launch: who brings the offers, the board's finding that the work mainly serves the public welfare, and how long the agreement runs. No approval is presumed. */
export const communityMandate=z.strictObject({source:name,welfare:yes,expires:pos,accepted:z.boolean(),approved:z.boolean()});
/**
 * Standing terms. `total` is the most the desk may have lent and promised, `each` the most of one holding,
 * both in cents and both zero until the player sets them: a policy signs nothing before. `spread` is the
 * least it may take over the Treasury yield of the term, for loans; `loans` and `deposits` what it may take.
 */
export const communityPolicy=z.strictObject({mode:z.enum(['manual','policy','delegated']),review:z.boolean(),total:count,each:count,spread:rate,loans:z.boolean(),deposits:z.boolean()});
/** What a fund shows for its credits: the year they were allocated, the month in service, the county's median income against its area's, and the month the paper was signed. */
export const fundPaper=z.strictObject({allocated:count,service:count,income:z.number().positive().lt(2),signed:z.int()});
/** A fund's own terms beside its size: dollars paid for a dollar of credits, and its paper, or none. */
export const fundTerms=z.strictObject({price:share,service:count,paper:fundPaper.nullable()});
/** One offer taken, word for word as it was made: a changed term is another offer. */
export const communityTake=z.strictObject({offer:pos,kind:z.enum(COMMUNITY_KINDS),amount:pos,rate:z.number().nonnegative().lt(1),months:pos,draws:pos,fund:fundTerms.optional(),approved:yes}).refine(t=>!!t.fund===FUND_KINDS.some(k=>k===t.kind));
export const communityOrder=z.strictObject({month:count,id:pos,policy:communityPolicy.optional(),
 takes:z.array(communityTake).min(1).max(32).refine(a=>new Set(a.map(t=>t.offer)).size===a.length).optional(),
 renew:z.strictObject({source:name,expires:pos,accepted:yes}).optional()})
 .refine(o=>[o.policy,o.takes,o.renew].filter(Boolean).length===1);
export type FundKind=(typeof FUND_KINDS)[number];
export type FundTerms=z.infer<typeof fundTerms>;
export type FundPaper=z.infer<typeof fundPaper>;
export type CommunityMandate=z.infer<typeof communityMandate>;
export type CommunityPolicy=z.infer<typeof communityPolicy>;
export type CommunityTake=z.infer<typeof communityTake>;
export type CommunityOrder=z.infer<typeof communityOrder>;
