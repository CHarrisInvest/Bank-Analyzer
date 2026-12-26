import type {DataServicesConfig,ServicesPaper,ServicesPolicy} from '@denovo/config';
import {roundHalfAway as round} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';

/**
 * A processor's month for other banks (catalog 40; 9.32), as a function of what its last close held and
 * of the month's inputs: nothing here reads the game or draws. Money is whole cents, volume whole accounts
 * and transactions. A load works every kept month again with it.
 */
export type Cause='outage'|'service'|'term'|'recession'|'failure'|'stopped'|'exit'|'cancelled';
/** A client bank's request for a processor: the contract it would sign, and its size for information. */
export interface Request extends Omit<ServicesPaper,'approved'> {assets:number;portable:boolean}
export interface Client extends Request {
 signed:number;
 /** Months of conversion still to work, and what they have cost so far. */
 left:number;spent:number;slips:number;
 /** First month its accounts are on the platform, and the first they are not. */
 live:number|null;gone:number|null;
 leaves:{month:number;cause:Cause}|null;
 held:number;
 bills:{month:number;amount:number}[];
 /** A termination fee asked for and not collected. It is nobody's income yet. */
 claim:{month:number;amount:number}|null;
}
export interface Book {
 clients:Client[];people:number;hires:{due:number;people:number}[];steps:number;building:number[];outages:number[];
 /** Its team and contracts are still paid for; clients who followed a hired team have asked. */
 open:boolean;brought:boolean;
 /** How many clients have asked so far: the last number given to one, and none is given twice. */
 asked:number;
 /** Bills of its own and charges of the bank's that it has not paid. */
 unpaid:number;charge:number;
 /** It could neither pay nor cover the bank's charge, and has not since opened a month with the cash for one. */
 short:boolean;
}
export interface Draws {requests:number[];slips:number[];outage:[number,number];clients:[number,number][];late:number[]}
export interface Input {
 month:number;policy:ServicesPolicy;
 /** Why nothing new may be taken on this month, and the cash there is for it: both from the last close. */
 reason:string;cash:number;first:boolean;runoff:boolean;freeze:boolean;
 /** The player's own order of the month, its contracts as they were asked for. */
 papers:Request[];step:boolean;stop:number[];
 /** From the launch: the least team, how far it has found its feet, clients who follow it, and what the platform's opening still costs. */
 least:number;ramp:number;portable:number;launch:number;
 /** One person's pay for the month, the price level, how far demand has fallen, and the bank's charge. */
 wage:number;prices:number;stress:number;charge:number;
 /** How many of the bank's people's time is in that charge. */
 lent:number;
 /** Nothing is drawn in a forecast or on a given economy: outages then cost what they do on average. */
 draws:Draws|null;
}
export type Figures={readonly dataServices:DataServicesConfig;readonly staffing:{readonly hiring:{readonly staffMonths:number;readonly severanceMonths:number}}};
export const emptyBook=():Book=>({clients:[],people:0,hires:[],steps:0,building:[],outages:[],open:true,brought:false,asked:0,unpaid:0,charge:0,short:false});
export const live=(x:Client,month:number)=>x.live!==null&&x.live<=month&&x.gone===null;
export const converting=(x:Client)=>x.live===null&&x.gone===null;
const sum=<T>(xs:readonly T[],f:(x:T)=>number)=>xs.reduce((n,x)=>n+f(x),0);
/** An amount raised once for each full year. */
export function raised(q:DataServicesConfig,amount:number,months:number){
 let v=amount;
 for(let k=Math.floor(months/YEAR);k>0;k--)v*=1+q.price.raise;
 return round(v);
}
export const accountsOf=(q:DataServicesConfig,x:Pick<Client,'accounts'|'live'>,month:number)=>
 x.live===null?0:x.accounts+Math.floor(x.accounts*q.growth*Math.max(0,month-x.live)/YEAR);
/** Accounts spoken for: live ones as they stand, and those signed and on their way. */
export const spoken=(q:DataServicesConfig,xs:readonly Client[],month:number)=>sum(xs,x=>live(x,month)?accountsOf(q,x,month):x.gone===null?x.accounts:0);
export const conversion=(q:DataServicesConfig,accounts:number)=>q.convert.months+Math.floor(accounts/q.convert.accounts);
export const conversionCost=(q:DataServicesConfig,accounts:number)=>q.convert.fixed+q.convert.each*accounts;
/** A month of a conversion at today's prices, and the whole of one as its months will bill it: a shade over its cost where they round up. */
export const conversionMonth=(q:DataServicesConfig,accounts:number,prices:number)=>round(conversionCost(q,accounts)*prices/conversion(q,accounts));
export const conversionDue=(q:DataServicesConfig,accounts:number,prices:number)=>Math.max(round(conversionCost(q,accounts)*prices),conversion(q,accounts)*conversionMonth(q,accounts,prices));
export const minimumOf=(q:DataServicesConfig,accounts:number,price:number,prices:number)=>Math.max(round(q.price.floor*prices),round(accounts*price*q.price.minimum));
/** Which of the player's contracts the platform can still take, in the order signed: the last account that fits is in, the next is not. Each must have its conversion in cash, beside what those under way still cost. */
export function fits(q:DataServicesConfig,clients:readonly Client[],steps:number,month:number,papers:readonly Request[],cash:number,prices:number){
 const signs:Request[]=[],refusals:{client:number;reason:string}[]=[];
 let room=steps*q.platform.accounts-spoken(q,clients,month),free=cash-sum(clients.filter(converting),x=>x.left*conversionMonth(q,x.accounts,prices));
 for(const x of papers){
  const cost=conversionDue(q,x.accounts,prices);
  if(x.accounts>room)refusals.push({client:x.client,reason:'Platform capacity'});
  else if(cost>free)refusals.push({client:x.client,reason:'Cash for the conversion'});
  else{signs.push(x);room-=x.accounts;free-=cost;}
 }
 return {signs,refusals};
}
/** The credit a contract gives for hours of outage, on a month's bill. */
export function creditOf(q:DataServicesConfig,bill:number,hours:number,target:number){
 const o=q.outage;
 return round(bill*Math.min(o.cap,Math.max(0,hours-target)*o.hour));
}
/** People who serve and convert: a conversion needs its two people, and serving needs one for so many accounts. */
export const peopleFor=(q:DataServicesConfig,accounts:number,conversions:number)=>Math.ceil(accounts/q.people.accounts)+conversions*q.convert.people;

/** Six numbers a request: whether it comes, how big and how much from the middle of its band, at what price, how busy its accounts are, and for how long. */
export const REQUEST=6;
/** Who asks for a processor next month, numbered on from the `asked` who have. Clients who follow a hired team come first and ask for certain. */
export function solicit(q:DataServicesConfig,asked:number,u:readonly number[],stress:number,prices:number,portable:number):Request[]{
 const f=q.flow,odds=f.monthly/f.draws*(1-stress),of=<T>(xs:readonly T[],v:number)=>xs[Math.min(xs.length-1,Math.floor(v*xs.length))] as T,out:Request[]=[];
 for(let k=0;k*REQUEST<u.length;k++){
  const [come=1,size=0,near=.5,dear=.5,busy=0,long=0]=u.slice(k*REQUEST,(k+1)*REQUEST);
  if(k>=portable&&come>=odds)continue;
  let left=size,band=f.sizes[f.sizes.length-1] as (typeof f.sizes)[number];
  for(const z of f.sizes){if(left<z.weight){band=z;break;}left-=z.weight;}
  const vary=1+f.vary*(2*near-1),accounts=round(band.accounts*vary),price=round(q.price.account*prices*(1+q.price.vary*(2*dear-1))),minimum=minimumOf(q,accounts,price,prices);
  out.push({client:asked+out.length+1,accounts,transactions:of(f.transactions,busy),price,minimum,term:of(f.terms,long),notice:q.notice,target:q.outage.free,deposit:q.price.deposit*minimum,
   assets:round(band.assets*vary),portable:k<portable});
 }
 return out;
}
/** What a policy or a department head would do inside the player's bounds: people for the work in hand and close at hand, and a step before the platform is full. By hand the player's own figure stands. */
export function decide(c:Figures,b:Book,i:Input,steps:number){
 const q=c.dataServices,{mode,people,most}=i.policy,lag=c.staffing.hiring.staffMonths,running=b.clients.filter(converting);
 const near=sum(b.clients,x=>live(x,i.month)?accountsOf(q,x,i.month):0)+sum(running.filter(x=>x.left<=lag),x=>x.accounts);
 const need=Math.ceil(peopleFor(q,near,running.length)*(mode==='delegated'?1+q.automation.spare:1));
 const target=mode==='manual'?people:Math.min(most,Math.max(i.least,need));
 const month=round(i.prices*(q.platform.monthly+steps*q.platform.step))+round(i.wage*b.people)+i.charge;
 const step=mode!=='manual'&&!i.reason&&steps<i.policy.steps&&spoken(q,b.clients,i.month)>=q.automation[mode]*steps*q.platform.accounts&&
  i.cash>=round(i.prices*q.platform.setup)+q.automation.reserve*month;
 return {target,step};
}
export function work(c:Figures,opening:Book,i:Input){
 const q=c.dataServices,{hiring}=c.staffing,{month,draws,runoff,stress,prices}=i,at=(xs:readonly number[]|undefined,k:number)=>xs?.[k]??1;
 // People and platform: what was ordered arrives, and what is asked for now takes its months.
 const people=opening.people+sum(opening.hires.filter(h=>h.due<=month),h=>h.people),pending=opening.hires.filter(h=>h.due>month&&!runoff);
 const steps=opening.steps+opening.building.filter(m=>m<=month).length,building=opening.building.filter(m=>m>month&&!runoff);
 if(i.first&&!runoff)building.push(month+q.platform.lag);
 const price=round(prices*q.platform.setup),chosen=decide(c,opening,i,steps+building.length),ordered=(i.step||chosen.step)&&!i.reason&&price<=i.cash;
 if(ordered)building.push(month+q.platform.lag);
 const {signs,refusals}=i.reason?{signs:[],refusals:i.papers.map(x=>({client:x.client,reason:i.reason}))}:
  fits(q,opening.clients,steps+building.length,month,i.papers,i.cash-(ordered?price:0),prices);
 let received=0,refunded=0,collected=0,lost=0,fees=0,applied=0,converted=0,arrived=0,departed=0,grown=0,waived=0;
 const news:{client:number;cause:Cause|'live'|'lost'|'slip';amount:number}[]=[];
 const clients:Client[]=opening.clients.map(x=>({...x,bills:x.bills.slice()}));
 for(const x of signs){
  received+=x.deposit;
  clients.push({...x,signed:month,left:conversion(q,x.accounts),spent:0,slips:0,live:null,gone:null,leaves:null,held:x.deposit,bills:[],claim:null});
 }
 const volumes=(m:number)=>sum(clients,x=>live(x,m)?accountsOf(q,x,m):0);
 const before=sum(opening.clients,x=>live(x,month-1)?accountsOf(q,x,month-1):0);
 const refund=(x:Client,cause:Cause)=>{refunded+=x.held;news.push({client:x.client,cause,amount:x.held});x.held=0;x.gone=month;x.leaves=null;};
 // Who is here at all this month (a business that is closing claims no fee: it could not serve the months it would be for): failures, contracts whose notice has run, and conversions given up.
 for(const [k,x] of clients.entries()){
  if(x.gone!==null)continue;
  const [fate]=draws?.clients[k]??[1],failed=k<opening.clients.length&&fate<(q.failure.annual+q.failure.stress*stress)/YEAR;
  if(converting(x)){if(failed||runoff||i.stop.includes(x.client))refund(x,failed?'failure':runoff?'exit':'cancelled');continue;}
  if(!failed&&x.leaves?.month!==month)continue;
  if(x.live!==null&&x.live<month)departed+=accountsOf(q,x,month-1);
  x.gone=month;
  if(failed){
   const amount=sum(x.bills,b=>b.amount);lost+=amount;x.bills=[];x.leaves={month,cause:'failure'};news.push({client:x.client,cause:'failure',amount});
   // What is still held of its deposit is its receiver's.
   refunded+=x.held;x.held=0;
   continue;
  }
  if(x.leaves?.cause==='recession'&&x.live!==null&&!runoff){
   // The term it was in as it gave notice is all it signed for: it renews none after that.
   const end=x.live+(Math.floor((month-x.notice-x.live)/x.term)+1)*x.term,months=Math.min(q.leave.months,Math.max(0,end-month));
   if(months)x.claim={month,amount:round(raised(q,x.minimum,month-x.live)*q.leave.fee*months)};
  }
  refunded+=x.held;x.held=0;
  news.push({client:x.client,cause:x.leaves?.cause??'stopped',amount:x.claim?.amount??0});
 }
 // Live clients come first with the people; what is left of them converts the others, oldest first. A slip costs the month and gains nothing.
 const accounts=volumes(month),each=q.people.accounts*i.ramp;
 let teams=Math.floor(Math.max(0,people-Math.ceil(accounts/each))/q.convert.people),busy=0,waiting=0,slips=0;
 for(const [k,x] of clients.entries())if(converting(x)){
  if(!teams){waiting++;continue;}
  teams--;busy++;
  const cost=conversionMonth(q,x.accounts,prices);
  converted+=cost;x.spent+=cost;
  if(draws&&at(draws.slips,k)<q.convert.slip){x.slips++;slips++;news.push({client:x.client,cause:'slip',amount:cost});continue;}
  x.left--;
  if(!x.left){x.live=month+1;news.push({client:x.client,cause:'live',amount:x.spent});}
 }
 // The month's volume, and how much of it the platform and the people can carry.
 for(const x of clients)if(live(x,month)){
  const n=accountsOf(q,x,month);
  if(x.live===month)arrived+=n;else grown+=n-accountsOf(q,x,month-1);
 }
 const carry=Math.floor((people-busy*q.convert.people)*each),limit=Math.min(steps*q.platform.accounts,carry);
 let free=limit;
 const duties=clients.some(x=>x.gone===null),ends=opening.open&&runoff&&!duties,open=opening.open&&!ends;
 // Only a platform that stands can fail: none before the first step is delivered, none once the contracts are ended.
 const up=open&&steps>0,hours=draws?up&&draws.outage[0]<q.outage.annual/YEAR?round(q.outage.least+(q.outage.most-q.outage.least)*draws.outage[1]):0:(q.outage.least+q.outage.most)/2;
 const chance=draws?hours?1:0:up?q.outage.annual/YEAR:0;
 let transactions=0;
 const lines:{client:number;accounts:number;served:number;gross:number;credit:number}[]=[];
 for(const x of clients)if(live(x,month)&&x.live!==null){
  const n=accountsOf(q,x,month),served=Math.min(n,free),price=raised(q,x.price,month-x.live);
  free-=served;transactions+=served*x.transactions;
  // The minimum covers a client that brings less, never work the processor did not do: what waited takes its part of the bill with it.
  const gross=round(Math.max(raised(q,x.minimum,month-x.live),n*price)*served/n);
  const credit=draws?creditOf(q,gross,hours,x.target):round(chance*creditOf(q,gross,hours,x.target)),bill=gross-credit;
  const own=Math.min(x.held,bill);
  x.held-=own;applied+=own;
  if(bill>own)x.bills.push({month,amount:bill-own});
  lines.push({client:x.client,accounts:n,served,gross,credit});
 }
 const served=sum(lines,l=>l.served),queue=accounts-served;
 // Bills of earlier months: paid, asked for again, or lost once.
 for(const [k,x] of clients.entries()){
  const late=!!draws&&at(draws.late,k)<q.late.monthly+q.late.stress*stress;
  const old=x.bills.filter(b=>b.month<month),keep=(m:number)=>late&&m>month-q.late.lost;
  for(const b of old)if(!late)collected+=b.amount;else if(!keep(b.month)){lost+=b.amount;news.push({client:x.client,cause:'lost',amount:b.amount});}
  x.bills=x.bills.filter(b=>b.month===month||keep(b.month));
  if(x.claim){if(!late){fees+=x.claim.amount;x.claim=null;}else if(!keep(x.claim.month)){waived+=x.claim.amount;x.claim=null;}}
 }
 // Who gives notice on what it has seen by the month's end.
 const outages=draws&&hours?[...opening.outages.filter(m=>m>month-YEAR),month]:opening.outages.filter(m=>m>month-YEAR);
 for(const [k,x] of clients.entries())if(live(x,month)&&x.live!==null&&!x.leaves){
  const unserved=lines.some(l=>l.client===x.client&&l.served<l.accounts),u=draws?.clients[k]?.[1]??1;
  const cause:Cause|null=runoff?'exit':i.stop.includes(x.client)?'stopped':(draws&&hours||unserved)&&u<q.leave.cause*(outages.length>1?q.leave.again:1)?hours&&draws?'outage':'service':
   (month+1-x.live)%x.term===0?u<q.leave.term?'term':null:u<q.leave.recession*stress/YEAR?'recession':null;
  if(cause){x.leaves={month:month+x.notice,cause};news.push({client:x.client,cause,amount:0});}
 }
 // The last month of a runoff: nobody is served any more, the team is paid off and the contracts are ended, once.
 // A hired team told to close before its first month opened no platform: there is none to pay for, nor to be let out of.
 const never=runoff&&i.launch>0,wanted=open?runoff?people:i.freeze?Math.min(chosen.target,people+sum(pending,h=>h.people)):chosen.target:0;
 // By a rule nobody is let go whose severance the company's own cash does not cover, once the month's other bills are paid: they are kept until it does. The player's own number is theirs to answer for.
 const service=round(prices*(served*q.platform.each+transactions*q.platform.transaction)),repair=round(chance*prices*(q.outage.fixed+q.outage.each*accounts))*Number(open),setup=(ordered?price:0)+(never?0:i.launch);
 const notice=i.wage*hiring.severanceMonths,covered=i.policy.mode==='manual'||runoff||!notice?people:Math.floor(Math.max(0,i.cash-converted-service-repair-(ordered?price:0))/notice);
 const kept=Math.max(Math.min(people,wanted),people-covered),cuts=people-kept,hires:Book['hires']=[];
 let need=wanted-kept;
 for(const h of pending){const n=Math.min(need,h.people);if(n)hires.push({due:h.due,people:n});need-=n;}
 if(need>0)hires.push({due:month+hiring.staffMonths,people:need});
 const run=q.platform.monthly+steps*q.platform.step,costs={
  payroll:round(people*i.wage*Number(open)),severance:round(cuts*i.wage*hiring.severanceMonths),
  platform:open?round(prices*run):0,service,
  repair,conversion:converted,
  setup,termination:ends&&!never?round(prices*q.release*run):0,
 };
 const offers=draws&&!i.reason&&people>0?solicit(q,opening.asked,draws.requests,stress,prices,opening.brought?0:i.portable):[];
 const book:Book={clients:clients.filter(x=>x.gone===null||x.bills.length>0||!!x.claim),people:kept,hires,steps:open?steps:0,building:open?building:[],outages,open,
  brought:opening.brought||!!draws&&people>0&&!i.reason,asked:opening.asked+offers.length,unpaid:opening.unpaid,charge:opening.charge,short:opening.short};
 const gross=sum(lines,l=>l.gross),credit=sum(lines,l=>l.credit);
 return {book,signs,refusals,ordered,by:i.step?'order':i.policy.mode,target:chosen.target,cuts,carry,limit,steps,accounts,served,queue,transactions,waiting,slips,lines,news,hours:draws?hours:0,
  volume:{opening:before,arrived,grown,departed},gross,credit,fees,waived,received,refunded,applied,collected,lost,
  bills:sum(book.clients,x=>sum(x.bills,b=>b.amount)),held:sum(book.clients,x=>x.held),
  costs,cost:Object.values(costs).reduce((n,v)=>n+v,0),charge:open?i.charge:0,
  offers};
}
export type Result=ReturnType<typeof work>;
