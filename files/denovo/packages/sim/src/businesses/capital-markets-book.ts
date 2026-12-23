import {municipalLines,type Security,type UnderwriterOrder,type UnderwriterPolicy} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {MarketRates} from '../bank/market-rates';
import {bulletPrice,securityYield,spreadMultiple} from '../bank/securities-book';
import {roundHalfAway as round} from '../core/money';
import {MONTHS_PER_YEAR} from '../core/time';

/**
 * The arithmetic of a capital markets desk (12 §4.6), apart from any state: what a line may sell for a
 * client, which mandates it signs, what a month of its book comes to, and what new clients ask.
 * A month's close is a pure function of its own record, so a save can replay it.
 */
/** Catalog 32 adds kinds that need no balance sheet: debt placed as agent, and advice. */
export type Kind='underwriting';
export interface Mandate {issuer:number;kind:Kind;security:Security;qualified:boolean;par:number;months:number;spread:number}
/** Bonds a signed issue left with the dealer: nothing else ever enters a book (10 §14). */
export interface Position {issuer:number;security:Security;qualified:boolean;coupon:number;due:number;opened:number;par:number;value:number}
export interface Deal {mandate:Mandate;allotment:number;coupon:number;by:'order'|'policy'|'delegated'}
export interface Refusal {issuer:number;by:Deal['by'];reason:string}
/** What the desk knew when it signed, of the last close: the capital its limits are shares of, the bank's or its own, and the cash left after its month's costs. */
export interface Evidence {reason:string;well:boolean;capital:number;cash:number;slots:number}

/** 12 USC 24(Seventh): general obligations always, revenue issues while the bank is well capitalized. A line is granted its own list alone. */
export function permits(c:Catalog,line:string,kind:Kind,security:Security,well:boolean){
 if(!municipalLines.includes(line)||kind!=='underwriting')return false;
 const {always,wellCapitalized}=c.config.capitalMarkets.eligible;
 return always.includes(security)||well&&wellCapitalized.includes(security);
}
/** The class of the bank's own municipal bonds an issue is priced, weighted and taxed like. */
export function classOf(c:Catalog,x:{security:Security;qualified:boolean}){
 const names=c.config.capitalMarkets.securities;
 const id=x.security==='go'?(x.qualified?names.qualified:names.go):x.security==='revenue'?names.revenue:'';
 const i=c.securities.findIndex(k=>k.id===id);
 if(i<0)throw Error('No market for this security');
 return i;
}
export function marketYield(c:Catalog,r:MarketRates,x:{security:Security;qualified:boolean},months:number){
 return securityYield(c,r,classOf(c,x),months);
}
/** Before any dealer's concession, per unit of par. */
export function price(c:Catalog,r:MarketRates,x:Position,month:number){
 const left=x.due-month;
 return bulletPrice(x.coupon,marketYield(c,r,x,Math.max(1,left)),left);
}
/** What a position would fetch: the market's price less the concession a dealer's bid takes. */
export function worth(c:Catalog,r:MarketRates,x:Position,month:number){
 return round(x.par*price(c,r,x,month)*(1-c.config.capitalMarkets.distribution.bid*spreadMultiple(c,r)));
}
export function riskWeight(c:Catalog,x:Position){
 return Number(c.securities[classOf(c,x)]?.riskWeight);
}
export const held=(book:readonly Position[])=>book.reduce((n,x)=>n+x.value,0);
export function rwaOf(c:Catalog,book:readonly Position[]){return book.reduce((n,x)=>n+x.value*riskWeight(c,x),0);}
/** Par by tax treatment: bank-qualified issues lose a fifth of their carry, the rest all of it (17 §2). */
export function exemptPar(book:readonly Position[]){
 return book.reduce((v,x)=>x.qualified?{...v,qualified:v.qualified+x.par}:{...v,other:v.other+x.par},{qualified:0,other:0});
}
/** The net capital of a broker-dealer (catalog 32; row 33 has no such test): its equity less the haircut on what it holds and has signed for. */
export function netCapital(c:Catalog,equity:number,inventory:number,commitments:number){
 // Rounded up to the cent, but not for the last bit of a product that is a whole number of cents.
 const exact=(inventory+commitments)*c.config.capitalMarkets.limits.haircut,near=Math.round(exact);
 const haircut=Math.abs(exact-near)<1e-6?near:Math.ceil(exact),required=c.config.dealer.minimum;
 return {equity,haircut,required,excess:equity-haircut-required};
}
/** The desk's part of an issue, in whole denominations: all of it, or a partner's share of a several account. */
export function allotment(c:Catalog,x:Mandate,share:number){
 const unit=c.config.capitalMarkets.flow.denomination;
 return share===1?x.par:Math.floor(x.par*share/unit)*unit;
}
export function feeOf(c:Catalog,x:Mandate,amount:number,partner:boolean){
 return round(amount*x.spread*(partner?1-c.config.capitalMarkets.lead:1));
}
export function executionOf(c:Catalog,amount:number){
 const q=c.config.capitalMarkets;
 return q.documents+round(amount*q.execution);
}

export interface Choice {
 line:string;month:number;offers:readonly Mandate[];book:readonly Position[];order:UnderwriterOrder|undefined;
 policy:UnderwriterPolicy;evidence:Evidence;rates:MarketRates|undefined;share:number;
}
/**
 * The firm commitments of a month: the player's signed takes first, then what the policy may sign inside
 * the player's bounds, dearest fee first. The coupon is the market's of the last close.
 */
export function choose(c:Catalog,x:Choice){
 const {limits,eligible}=c.config.capitalMarkets,{evidence:e,policy:p,share,offers}=x,partner=share<1;
 const deals:Deal[]=[],refusals:Refusal[]=[],inventory=held(x.book);
 let committed=0,spent=0;
 const sign=(o:Mandate,by:Deal['by'])=>{
  const n=allotment(c,o,share),cost=n-feeOf(c,o,n,partner)+executionOf(c,n);
  const reason=e.reason||
   (!permits(c,x.line,o.kind,o.security,e.well)?eligible.wellCapitalized.includes(o.security)?'Revenue issue needs a well capitalized bank':'Not bank-eligible':
   deals.length>=e.slots?'Team capacity':!n?'Below one denomination':
   n>e.capital*limits.issue?'Capital limit for one issue':
   inventory+committed+n>e.capital*limits.total?'Capital limit for all issues':
   spent+cost>e.cash?'Cash':'');
  if(reason||!x.rates){refusals.push({issuer:o.issuer,by,reason:reason||'No market'});return;}
  committed+=n;spent+=cost;
  deals.push({mandate:o,allotment:n,by,coupon:marketYield(c,x.rates,o,o.months)});
 };
 for(const t of x.order?.takes??[]){
  const o=offers.find(o=>o.issuer===t.issuer);
  if(o&&o.security===t.security&&o.par===t.par&&o.spread===t.spread)sign(o,'order');
  else refusals.push({issuer:t.issuer,by:'order',reason:'Mandate withdrawn or changed'});
 }
 if(p.mode==='manual'||p.override)return {deals,refusals};
 const by=p.mode,house=by==='delegated',ordered=new Set(x.order?.takes?.map(t=>t.issuer));
 const stress=x.rates?spreadMultiple(c,x.rates):1,slots=house?Math.floor(e.slots*limits.pace):e.slots;
 const rest=offers.filter(o=>!ordered.has(o.issuer)).map(o=>({o,fee:feeOf(c,o,allotment(c,o,share),partner)})).sort((a,b)=>b.fee-a.fee||a.o.issuer-b.o.issuer);
 for(const {o} of rest){
  const n=allotment(c,o,share);
  const outside=n>p.commitment?'Over the largest commitment':inventory+committed+n>p.inventory?'Over the inventory limit':
   o.spread<Math.max(p.spread,house?limits.spread:0)?'Under the least spread':
   eligible.wellCapitalized.includes(o.security)&&!p.revenue?'Revenue issues left out':
   house&&stress>=limits.stress?'Stressed market':house&&deals.length>=slots?'House pace':'';
  if(outside)refusals.push({issuer:o.issuer,by,reason:outside});else sign(o,by);
 }
 return {deals,refusals};
}

export interface Month {
 month:number;deals:readonly Deal[];partner:boolean;
 /** Issuers whose bonds the player ordered cleared; `all` clears the book, in a runoff. */
 clears:readonly number[];all:boolean;
 rates:MarketRates;
 /** One figure a deal, between minus one and one: how far investors' orders differ from what the market suggests. */
 noise:readonly number[];
 /** Set where the funded pro forma failed: nothing unsold is kept. */
 forced:boolean;
}
/** The share of a new issue investors take at its first price. */
export function demand(c:Catalog,r:MarketRates,d:Deal,noise:number){
 const q=c.config.capitalMarkets.distribution;
 const move=marketYield(c,r,d.mandate,d.mandate.months)-d.coupon;
 return Math.min(1,Math.max(0,q.placed-q.rates*move-q.stress*(spreadMultiple(c,r)-1)+q.noise*noise));
}
export function close(c:Catalog,x:Month,opening:readonly Position[]){
 const {distribution:q,flow,payout}=c.config.capitalMarkets,{month:m,rates:r}=x,stress=spreadMultiple(c,r);
 const book:Position[]=[];
 const sales=opening.map(p=>{
  const interest=round(p.par*p.coupon/MONTHS_PER_YEAR),matured=p.due<=m,all=x.all||x.forced||x.clears.includes(p.issuer)||m-p.opened>=q.age||matured;
  const par=all?p.par:Math.min(p.par,Math.max(flow.denomination,Math.floor(p.par*q.pace/flow.denomination)*flow.denomination));
  const at=matured?1:price(c,r,p,m)*(1-(all?q.clear:q.bid)*stress);
  const basis=par===p.par?p.value:round(p.value*par/p.par);
  if(par<p.par){
   const rest={...p,par:p.par-par};
   book.push({...rest,value:worth(c,r,rest,m)});
  }
  return {issuer:p.issuer,interest,par,basis,proceeds:round(par*at),kept:p.value-basis,all};
 });
 const placed=x.deals.map((d,i)=>{
  const {mandate:o,allotment:n,coupon}=d,wanted=demand(c,r,d,Number(x.noise[i]??0));
  const sold=wanted===1?n:Math.floor(n*wanted/flow.denomination)*flow.denomination,left=n-sold;
  const p:Position={issuer:o.issuer,security:o.security,qualified:o.qualified,coupon,due:m+o.months,opened:m,par:left,value:0};
  const market=price(c,r,{...p,par:n},m);
  const cleared=x.forced?left:0;
  if(left>cleared)book.push({...p,value:worth(c,r,p,m)});
  return {issuer:o.issuer,allotment:n,fee:feeOf(c,o,n,x.partner),sold,proceeds:round(sold*Math.min(1,market)),
   cleared,dumped:round(cleared*market*(1-q.clear*stress)),execution:executionOf(c,n)};
 });
 const add=<T>(xs:readonly T[],f:(v:T)=>number)=>xs.reduce((n,v)=>n+f(v),0);
 const interest=add(sales,v=>v.interest),fee=add(placed,v=>v.fee),execution=add(placed,v=>v.execution),bonus=round(fee*payout);
 const bought=add(placed,v=>v.allotment),received=add(sales,v=>v.proceeds)+add(placed,v=>v.proceeds+v.dumped);
 const inventory=held(book),trading=received+inventory-held(opening)-bought;
 return {book,sales,placed,interest,fee,execution,payout:bonus,bought,received,inventory,trading,rwa:rwaOf(c,book),
  cash:interest+fee+received-bought-execution-bonus};
}

export interface Climate {rise:number;gap:number}
/** How busy the market for new issues is against an ordinary month. */
export function activity(c:Catalog,r:MarketRates,x:Climate){
 const q=c.config.capitalMarkets.climate;
 return Math.min(q.most,Math.max(q.least,1-q.rates*x.rise-q.stress*(spreadMultiple(c,r)-1)+q.growth*x.gap));
}
/** What the flow makes of a place `u` between nothing and one: an issue's size in whole denominations, and its spread, quoted to a hundredth of a basis point. */
function sizeAt(c:Catalog,par:number,u:number){
 const q=c.config.capitalMarkets.flow;
 return Math.max(1,Math.round(par*(1+q.vary*(2*u-1))/q.denomination))*q.denomination;
}
function spreadAt(c:Catalog,r:MarketRates,spread:number,u:number){
 const q=c.config.capitalMarkets.flow;
 return Math.round(1e6*spread*(1+q.noise*(2*u-1))*(1+q.widening*(spreadMultiple(c,r)-1)))/1e6;
}
/** Whether the flow could have drawn this client at these rates: its sizes and spreads run from their least to their most. */
export function drawable(c:Catalog,r:MarketRates,x:Mandate){
 const {flow:q,qualifiedPar}=c.config.capitalMarkets,within=(v:number,at:(u:number)=>number)=>v>=at(0)&&v<=at(1);
 return x.kind==='underwriting'&&x.par%q.denomination===0&&q.sizes.some(z=>within(x.par,u=>sizeAt(c,z.par,u)))&&q.months.includes(x.months)&&
  Math.round(1e6*x.spread)/1e6===x.spread&&q.issues.some(i=>i.security===x.security&&within(x.spread,u=>spreadAt(c,r,i.spread,u)))&&
  x.qualified===(x.security==='go'&&x.par<=qualifiedPar);
}
/** The invented clients who ask a desk about the coming month. Every one is named by a number, the month's and its place in it. */
export function solicit(c:Catalog,r:MarketRates,month:number,bankers:number,busy:number,first:number,draw:()=>number):Mandate[]{
 const {flow:q,qualifiedPar}=c.config.capitalMarkets,out:Mandate[]=[];
 const chance=Math.min(1,(q.monthly+q.banker*(bankers-1))*busy/q.draws);
 const pick=<T extends {weight:number}>(xs:readonly T[])=>{
  let u=draw();
  for(const x of xs){u-=x.weight;if(u<0)return x;}
  return xs[xs.length-1] as T;
 };
 for(let i=0;i<q.draws;i++){
  if(draw()>=chance)continue;
  const size=pick(q.sizes),issue=pick(q.issues);
  const par=sizeAt(c,size.par,draw());
  const months=Number(q.months[Math.min(q.months.length-1,Math.floor(draw()*q.months.length))]);
  const spread=spreadAt(c,r,issue.spread,draw());
  out.push({issuer:(month+1)*1000+first+out.length,kind:'underwriting',security:issue.security,
   qualified:issue.security==='go'&&par<=qualifiedPar,par,months,spread});
 }
 return out;
}
