import type {InsurerInvestments,InsurerPolicy} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {MarketRates} from '../bank/market-rates';
import {bulletPrice,securityYield} from '../bank/securities-book';
import {roundHalfAway} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import {sum,type Pair} from './insurer-book';

/**
 * What an insurer does with the money it holds for policyholders, and with its own over what its state requires
 * where the player says so (12 §4.5; 9.29), pure: it posts nothing.
 * It buys bonds of the Treasury and of investment-grade companies at par, in its own books, and holds them
 * until they come due or its claims need the cash. They pay interest by the month. What they are worth over
 * or under par waits in other comprehensive income; a sale brings it to income, once. Money is in cents.
 */
export const KINDS=['government','other'] as const;
export type Kind=(typeof KINDS)[number];
export interface Bond {kind:Kind;due:number;par:number;rate:number}
/** The month's market as far as these bonds reach: the Treasury's yields, and what companies pay over them. */
export interface Market {curve:number[];credit?:number}
type Yields=(kind:Kind,left:number)=>number;
/** A month of the company's bonds. Pairs are the Treasury's and companies' bonds, at par; `value` is what they are worth. */
export interface Float {
 market?:Market;coupons:Pair;matured:number;/** Par sold before its time, and what it brought. */sold:Pair;bought:Pair;held:Pair;value:Pair;
}
/** Whether any bond was held at a close. */
export const holds=(f:Float|undefined)=>!!f&&f.held[0]+f.held[1]>0;
export function bondMarket(c:Pick<Catalog,'config'>,rates:MarketRates):Market{
 const end=rates.curveMonths.findIndex(m=>m>=c.config.insurer.float.months.most);
 return {curve:rates.curveYields.slice(0,end<0?undefined:end+1),...(rates.creditSpread===undefined?{}:{credit:rates.creditSpread})};
}
export const classOf=(c:Pick<Catalog,'config'|'securities'>,kind:Kind)=>c.securities.findIndex(x=>x.id===c.config.insurer.float.classes[kind]);
/** What a bond of a kind yields in this market with so many months left, by its class. */
export function yieldsOf(c:Catalog,months:readonly number[],m:Market):Yields{
 const rates:MarketRates={fedFunds:0,iorb:0,sofr:0,prime:0,mortgage30y:0,curveMonths:months.slice(0,m.curve.length),curveYields:m.curve,...(m.credit===undefined?{}:{creditSpread:m.credit})};
 const at={government:classOf(c,'government'),other:classOf(c,'other')};
 return (kind,left)=>securityYield(c,rates,at[kind],left);
}
const priceOf=(y:Yields,b:Bond,month:number)=>bulletPrice(b.rate,y(b.kind,b.due-month),b.due-month);
const worth=(y:Yields,b:Bond,month:number,par=b.par)=>roundHalfAway(par*priceOf(y,b,month));
const pair=(xs:readonly Bond[],f:(b:Bond)=>number)=>KINDS.map(kind=>sum(xs,b=>b.kind===kind?f(b):0)) as Pair;
export const parOf=(xs:readonly Bond[])=>pair(xs,b=>b.par);
export const valueOf=(y:Yields,xs:readonly Bond[],month:number)=>pair(xs,b=>worth(y,b,month));
/** The month's interest on what was held as it opened, and the bonds that come due. */
export function comingDue(xs:readonly Bond[],month:number){
 return {coupons:pair(xs,b=>roundHalfAway(b.par*b.rate/YEAR)),matured:sum(xs,b=>b.due===month?b.par:0),bonds:xs.filter(b=>b.due!==month)};
}
/** Sells until so much cash has come in, or so much par is gone: what comes due first goes first, the Treasury's before companies'. */
export function sell(xs:readonly Bond[],month:number,y:Yields,ask:{cash?:number;par?:number}):{bonds:Bond[];sold:Pair}{
 let cash=ask.cash??0,par=ask.par??0,gone=0,proceeds=0;
 const left=new Map<Bond,number>();
 for(const b of xs.slice().sort((a,z)=>a.due-z.due||KINDS.indexOf(a.kind)-KINDS.indexOf(z.kind))){
  if(cash<=0&&par<=0)break;
  const n=Math.min(b.par,Math.max(par,cash>0?Math.ceil(cash/priceOf(y,b,month)):0)),got=worth(y,b,month,n);
  left.set(b,b.par-n);gone+=n;proceeds+=got;cash-=got;par-=n;
 }
 return {bonds:left.size?xs.map(b=>left.has(b)?{...b,par:Number(left.get(b))}:b).filter(b=>b.par):xs.slice(),sold:[gone,proceeds]};
}
/** Buys this much at par, in whole lots, companies' bonds up to their share of all it then holds. */
export function buy(c:Catalog,xs:readonly Bond[],month:number,y:Yields,x:Pick<InsurerInvestments,'other'|'months'>,amount:number):{bonds:Bond[];bought:Pair}{
 const {lot}=c.config.insurer.float,all=lots(lot,amount),[government,companies]=parOf(xs);
 const other=Math.min(all,lots(lot,x.other*(government+companies+all)-companies)),bought:Pair=[all-other,other];
 return {bonds:[...xs,...KINDS.flatMap((kind,i)=>bought[i]?[{kind,due:month+x.months,par:Number(bought[i]),rate:y(kind,x.months)}]:[])],bought};
}
const lots=(lot:number,n:number)=>Math.max(0,Math.floor(n/lot))*lot;
/**
 * The terms of the month. The player's stand when the company is run by hand. Not run by hand, it stops
 * buying companies' bonds while its capital is under a level at which its state would ask for a plan; a
 * department head then buys nothing at all, and keeps the cash.
 */
export function investing(policy:InsurerPolicy,warned:boolean):InsurerInvestments|undefined{
 const own=policy.invest;
 return !own||!warned||policy.mode==='manual'?own:{...own,...(policy.mode==='policy'?{other:0}:{share:0,...(own.own?{own:0}:{})})};
}
/** What it may put in bonds: what it holds for policyholders, less what is owed to it and has not come in. */
export const floatOf=(x:{unearned:number;reserves:Pair;due:number;recoverable:number})=>Math.max(0,x.unearned+x.reserves[0]+x.reserves[1]-x.due-x.recoverable);
/**
 * The trades of a month's end, with this much cash to spare once its costs are paid. A signed instruction
 * that puts less in bonds sells what is over it at once; otherwise what is over the share runs off as it
 * comes due. A company with nothing left to do sells the rest.
 */
export function trade(c:Catalog,xs:readonly Bond[],month:number,y:Yields,x:{own:InsurerInvestments|undefined;terms:InsurerInvestments|undefined;changed:boolean;over:boolean;closing:boolean;float:number;/** Its own capital over the required minimum at the last close. */surplus?:number;spare:number}){
 const held=sum(xs,b=>b.par),most=(q:InsurerInvestments|undefined)=>q?Math.floor(q.share*x.float+(q.own??0)*(x.surplus??0)):0,kept=most(x.own);
 if(x.over||x.changed&&held>kept){
  const {bonds,sold}=sell(xs,month,y,{par:x.over?held:held-kept});
  return {bonds,sold,bought:[0,0] as Pair};
 }
 const amount=x.terms&&!x.closing?Math.min(most(x.terms)-held,x.spare):0;
 return {...(x.terms?buy(c,xs,month,y,x.terms,amount):{bonds:xs.slice(),bought:[0,0] as Pair}),sold:[0,0] as Pair};
}
