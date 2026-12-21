import type {SwapMandate,SwapTicket} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import {derivativeAddOn} from '../bank/capital';
import {clientValue,clientPar,clientCoupon,type ClientLeg} from '../bank/hedges';
import type {MarketRates} from '../bank/market-rates';
import {roundHalfAway as round} from '../core/money';
import {cellOf,PAYING} from '../bank/material';
import type {GameState} from '../game/state';

// Legal swap size follows principal owed, never just the bank's remaining stake.
interface Underlying {owned:number;share:number;hazard:number}
function underlying({owned,share,hazard}:Underlying){
 if(!Number.isSafeInteger(owned)||owned<=0||!Number.isFinite(share)||share<=0||share>1||
    !Number.isFinite(hazard)||hazard<0||hazard>1)
  throw Error('Invalid borrower observation');
 const principal=round(owned/share);
 if(!Number.isSafeInteger(principal))throw Error('Invalid borrower principal');
 return {owned,share,principal};
}
export interface Pair {
 underlying:ReturnType<typeof underlying>|null;hazard:number;
 ticket:SwapTicket; client:ClientLeg; hedge:ClientLeg|null; terms:SwapMandate;
 posted:number; held:number; spread:number; cohort:number; detached:boolean;
}
export interface Volume {month:number;gross:number;special:number}
export function registration(c:Catalog,history:Volume[],m:number,amount:number,special:number){
 const q=c.config.swaps;
 // Closed-month turns cannot date trades within the boundary month.
 // Include the whole anniversary month as well as every current ticket.
 let total=amount,restricted=special;
 for(const x of history)if(x.month>=m-q.window&&x.month<=m){total+=x.gross;restricted+=x.special;}
 return {total,restricted,headroom:q.general-total,specialRoom:q.special-restricted,
   review:total>q.general||restricted>q.special};
}
export function inventory(c:Catalog,s:GameState,positions=s.bank.clientSwaps,hazards?:Float64Array){
 const {material,grid}=s.bank.loans;
 const relationships=new Map<string,number>();
 for(const l of material.loans)relationships.set(l.borrower,(relationships.get(l.borrower)??0)+l.balance);
 const principal=new Map(relationships);
 for(const x of positions??[])if(x.value){
  const name=x.pair.client.party;
  relationships.set(name,(relationships.get(name)??0)+x.value.customer+x.value.addon);
 }
 const used=new Set(s.entityBooks?.swaps?.flatMap(d=>d.book.pairs.map(x=>x.ticket.loan)));
 return material.loans.flatMap(l=>{
  const p=c.loans[l.product];
  if(!p||!c.config.swaps.products.includes(p.id)||p.rate.type!=='floating'||p.rate.benchmark!=='prime')return [];
  const cell=cellOf(grid,material,l),spread=Number(grid.spread[cell]);
  const left=Math.min(p.term.months-(Math.floor(s.meta.monthIndex/3)+1-l.cohort)*3-(s.meta.monthIndex%3)-1,
   Math.floor(Number(grid.remTerm[cell])));
  const eligible=l.stage===PAYING&&!l.watch&&!l.modified&&!l.lead&&!l.sbaSold&&!l.exit&&
   l.rating<=c.config.swaps.maxGrade&&left>0&&!used.has(l.id)&&Number(grid.balance[cell])>=l.balance&&
   !(grid.floor?.[cell]||p.rate.floor)&&l.balance>0;
  return [{loan:l.id,product:p.id,borrower:l.borrower,owned:l.balance,principal:principal.get(l.borrower)??l.balance,
    hazard:Number(hazards?.[cell]??0),relationship:relationships.get(l.borrower)??l.balance,share:l.share,cohort:l.cohort,
    spread,left,eligible,grade:l.rating}];
 });
}
export function marks(c:Catalog,r:MarketRates,m:number,x:Pair){
 const q=c.config.swaps;
 const client=clientValue(c,r,x.client,m),dealer=x.hedge?clientValue(c,r,x.hedge,m):0;
 const initial=x.hedge?Math.ceil(x.hedge.notional*q.initial):0;
 const vm=Math.max(0,-dealer),received=Math.max(0,dealer-round(x.client.notional*q.threshold));
 const addon=round(x.client.notional*derivativeAddOn(c.config.capital,x.client.end-m));
 const customer=Math.max(0,client),bank=Math.max(0,dealer-(x.terms.netting?x.held:0))+x.posted;
 const cva=round(customer*q.cva),dva=round(Math.max(0,bank-x.posted)*q.cva);
 const assets=customer+Math.max(0,dealer)-cva-dva,liabilities=Math.max(0,-client)+vm;
 const potential=x.hedge?addon:0;
 return {client,dealer,assets,liabilities,posted:x.posted,initial,vm,received,customer,bank,addon,potential,cva,dealerCva:dva,
  rwa:(customer-cva+addon)*q.creditWeight+(bank-dva+potential)*c.config.hedges.riskWeight};
}
export function openPair(r:MarketRates,m:number,ticket:SwapTicket,terms:SwapMandate,spread:number,cohort:number,fixed:number,loan:Underlying):Pair{
 const client={party:ticket.borrower,opened:m,end:m+ticket.months,notional:ticket.notional,
   fixed,receiveFixed:true,interval:1,fixing:r.prime,next:m+1};
 return {ticket,terms,spread,cohort,client,underlying:underlying(loan),hazard:loan.hazard,posted:0,held:0,detached:false,
  hedge:{...client,party:terms.dealer,receiveFixed:false,interval:terms.reset}};
}
export interface Recovery {due:number;loan:number;party:string;amount:number}
export interface Book {pairs:Pair[];recoveries:Recovery[];arrears:number}
export interface Observation {loan:number;balance:number;share:number;cohort:number;defaulted:boolean;hazard:number}
export function renewLeg(c:Catalog,r:MarketRates,m:number,x:Pair,t:SwapMandate,ask:number){
 const fixed=clientPar(c,r,x.client.end-m)+ask;
 return {...x,terms:t,hedge:{...x.client,party:t.dealer,receiveFixed:false,interval:t.reset,
   next:m+1,opened:m,fixed,fixing:r.prime}};
}
// Contractual coupons settle before resizing. On disposition the bank
// cannot discharge either swap by selling the asset. A default accelerates
// only the failed party's obligation. Recoveries are dated, never cash now.
export function servicePair(c:Catalog,r:MarketRates,m:number,x:Pair,obs:Observation|undefined,
 dealerFailure:boolean,terminate:boolean,borrowerFailure=false){
 const q=c.config.swaps,a=clientCoupon(x.client,m,r.prime),b=x.hedge&&clientCoupon(x.hedge,m,r.prime);
 const customerDefault=borrowerFailure||!!obs?.defaulted,bankDefault=!!b&&dealerFailure;
 const recoveries:Recovery[]=[];
 let loss=0;
 function collect(value:number,party:string,failed:boolean,held:number){
  const gone=failed?Math.max(0,value-held):0;
  if(gone){
   loss+=gone;
   const amount=round(gone*q.recovery);
   if(amount)recoveries.push({loan:x.ticket.loan,party,amount,due:m+q.delay});
  }
  return value-gone;
 }
 const linked=!x.detached&&obs?.cohort===x.cohort?obs:undefined;
 // Sales, extinguishment of the loan and refinancing leave both confirmations
 // outstanding. A participation changes the share, not principal outstanding.
 const ownership=linked?underlying({owned:linked.balance,share:linked.share,hazard:linked.hazard}):null;
 const end=terminate||customerDefault||m>=a.leg.end;
 const n=end?0:Math.min(a.leg.notional,ownership?.principal??a.leg.notional);
 const clientValueNow=clientValue(c,r,a.leg,m),dealerValue=b?clientValue(c,r,b.leg,m):0;
 const client={...a.leg,notional:n},hedge=b&&!bankDefault&&n?{...b.leg,notional:n}:null;
 const clientClose=clientValueNow-clientValue(c,r,client,m);
 const dealerClose=dealerValue-(hedge?clientValue(c,r,hedge,m):0);
 const customerCash=collect(a.due+clientClose,x.client.party,customerDefault,0);
 // Posted cash is a separate claim unless this confirmation permits setoff.
 const setoff=bankDefault&&x.terms.netting;
 const dealerCash=collect((b?.due??0)+dealerClose+(setoff?x.posted:0),x.terms.dealer,bankDefault,setoff?x.held:0)
   +(bankDefault&&!setoff?collect(x.posted,x.terms.dealer,true,0):0);
 const pair=n?{...x,client,hedge,detached:!ownership,underlying:ownership,hazard:linked?.hazard??x.hazard,posted:bankDefault?0:x.posted,held:hedge?x.held:0}:null;
 return {loan:x.ticket.loan,customerCoupon:a.due,dealerCoupon:b?.due??0,clientClose,dealerClose,
  customerCash,dealerCash,customerDefault,bankDefault,loss,recoveries,pair,
  realized:customerCash+dealerCash-(bankDefault?x.posted:0)};
}
