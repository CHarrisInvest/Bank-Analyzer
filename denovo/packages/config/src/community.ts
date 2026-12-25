import {z} from 'zod';
import raw from '../data/businesses/community.json' with {type:'json'};
import {parseConfig,versioned} from './parse';

const count=z.int().nonnegative(),pos=z.int().positive(),share=z.number().positive().lt(1),rate=z.number().gt(-.05).lt(.05);
const rising=z.array(pos).min(1).refine(xs=>xs.every((x,i)=>!i||x>Number(xs[i-1])));
const range=z.tuple([rate,rate]).refine(([a,b])=>a<b);
const people=z.tuple([count,count]).refine(([a,b])=>a+b>0);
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
 accounts:z.strictObject({loans:account,deposits:account,loanInterest:account,depositInterest:account}).refine(a=>new Set(Object.values(a)).size===4),
 loan:z.strictObject({sizes:rising,months:rising,/** How many equal draws a loan may be paid out in, one every `interval` months. */draws:rising,interval:pos,spread:range,
  failure:share,severity:share,/** How far the loss on one fund may miss the usual one, as a share of it. */error:share,/** Payments missed before it is written down, months until the rest comes in, and months the allowance uses the month's own odds. */late:pos,workout:pos,outlook:pos})
  .refine(q=>q.severity*(1+q.error)<=1&&Number(q.draws.at(-1))*q.interval<=12&&Number(q.draws.at(-1))*q.interval<Number(q.months[0])),
 deposit:z.strictObject({sizes:rising,months:rising,spread:range,failure:share,insured:pos,severity:share,workout:pos}),
 /** At most `draws` offers a month, `monthly` of them on average, and the share that are deposits. */
 flow:z.strictObject({draws:pos.max(99),monthly:z.number().positive(),deposits:share}).refine(q=>q.monthly<=q.draws),
 cycle:z.strictObject({response:z.number().positive(),least:share,most:z.number().gt(1)}),
 team:z.strictObject({officer:pos,analyst:pos,own:people,partner:people,/** New holdings a month, and holdings in hand, for each team. */closes:pos,span:pos}),
 platform:z.strictObject({own:pos,partner:pos}),review:pos,monitor:pos,service:share,/** What a partner's share is rounded down to. */unit:pos,
 house:z.strictObject({share,each:share,odds:z.number().gt(1)}).refine(q=>q.each<=q.share),
 weights:z.strictObject({deposit:share,claim:z.number().positive(),undrawn:share}),
}).refine(q=>q.loan.sizes.concat(q.deposit.sizes).every(n=>n%q.unit===0));
export const communityConfig=parseConfig('businesses/community',communitySchema,raw);
/** Catalog 37: at the bank, at a corporation of the bank, and at one of the holding company. */
export const communityLines=['communityDesk','cdc','cdcCompany'];
export const COMMUNITY_KINDS=['loan','deposit'] as const;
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
/** One offer taken, word for word as it was made: a changed term is another offer. */
export const communityTake=z.strictObject({offer:pos,kind:z.enum(COMMUNITY_KINDS),amount:pos,rate:z.number().nonnegative().lt(1),months:pos,draws:pos,approved:yes});
export const communityOrder=z.strictObject({month:count,id:pos,policy:communityPolicy.optional(),
 takes:z.array(communityTake).min(1).max(32).refine(a=>new Set(a.map(t=>t.offer)).size===a.length).optional(),
 renew:z.strictObject({source:name,expires:pos,accepted:yes}).optional()})
 .refine(o=>[o.policy,o.takes,o.renew].filter(Boolean).length===1);
export type CommunityMandate=z.infer<typeof communityMandate>;
export type CommunityPolicy=z.infer<typeof communityPolicy>;
export type CommunityTake=z.infer<typeof communityTake>;
export type CommunityOrder=z.infer<typeof communityOrder>;
