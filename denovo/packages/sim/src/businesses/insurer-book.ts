import {INSURED_LINES,reached,type BankConfig,type Curve,type InsuredLine,type InsurancePrice} from '@denovo/config';
import {exp,log} from '../core/dmath';
import {apportion} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';

/**
 * An insurer's policies and claims (12 §4.5; 9.29), pure: it draws nothing and posts nothing. A policy
 * covers twelve months, property and casualty together in one proportion, and earns a month at a time.
 * Policies are kept by the month they were written in, claims by the month they happened in, each apart
 * until nothing of it is left. Money is in cents.
 */
/** Policies written in a month: their premium, the same cover at standard rates, and what is still to be earned. */
export interface Cohort {month:number;premium:number;base:number;unearned:number}
/** A month's claims of a line: what they will come to, what was booked for them at first, and what has been paid. Nobody at the company knows the first figure before the last claim is known. */
export interface Accident {line:InsuredLine;month:number;ultimate:number;booked:number;paid:number;/** One storm, apart from the month's other claims. */storm?:true;cover?:Held}
/** The cover a storm fell under, and what its reinsurer has paid on it so far. */
export interface Held {reinsurer:number;retention:number;limit:number;received:number}
/** What a reinsurer bears of a storm: what is over the retention, up to the limit. */
export const bears=(x:{retention:number;limit:number},loss:number)=>Math.max(0,Math.min(loss-x.retention,x.limit));
/** Policies placed by outside agents and by the group's own agency, which keeps a register of its own. */
export interface Policies {outside:Cohort[];agency:Cohort[];accidents:Accident[]}
export type Pair=[number,number];
type Config=Pick<BankConfig,'insurer'|'agency'|'service'>;

export const sum=<T,>(xs:readonly T[],f:(x:T)=>number)=>xs.reduce((n,x)=>n+f(x),0);
export const premiumOf=(xs:readonly Cohort[])=>sum(xs,x=>x.premium);
export const factorOf=(c:Config,price:InsurancePrice)=>c.service.pricing[price];
/** A year's premium of one policy at standard rates. */
export const ticketOf=(c:Config)=>c.service.pools.insurance.unit*100;
export const policiesOf=(c:Config,base:number)=>base/ticketOf(c);

/** What the company takes the claims of a month to cost, by the end of a later one: the first estimate, corrected as claims come in, until all are known. */
export function estimate(c:Config,a:Accident,month:number){
 return a.booked+Math.round((a.ultimate-a.booked)*reached(c.insurer.claims[a.line].known,month-a.month));
}
/** As the company itself sees them: what it booked is what it expects. A projection knows no more. */
export const asSeen=(c:Config,xs:readonly Accident[],month:number)=>xs.map(a=>{const e=estimate(c,a,month);return {...a,ultimate:e,booked:e};});
/** What falls due on a month's claims by the end of a later one, no more than what is reserved for them. */
const dueOn=(c:Config,a:Accident,month:number)=>Math.max(0,Math.min(estimate(c,a,month),Math.round(a.ultimate*reached(c.insurer.claims[a.line].paid,month-a.month)))-a.paid);
export const claimsDue=(c:Config,xs:readonly Accident[],month:number)=>sum(xs,a=>dueOn(c,a,month));
const last=(xs:Curve)=>Number(xs.at(-1)?.[0]);
/** Pays what is due, the oldest claims first, as far as the cash goes; closes a month's claims once all are known and paid, and all a reinsurer bears of them has come in. */
export function payClaims(c:Config,xs:readonly Accident[],month:number,cash:number){
 const paid:Pair=[0,0];
 let left=cash;
 const open=xs.map(a=>{
  const now=Math.min(left,dueOn(c,a,month)),i=INSURED_LINES.indexOf(a.line);
  left-=now;paid[i]=Number(paid[i])+now;
  return now?{...a,paid:a.paid+now}:a;
 }).filter(a=>a.paid!==a.ultimate||month-a.month<last(c.insurer.claims[a.line].paid)||a.cover&&bears(a.cover,a.ultimate)!==a.cover.received);
 return {paid,accidents:open};
}
export const reservesOf=(c:Config,xs:readonly Accident[],month:number)=>INSURED_LINES.map(line=>sum(xs,a=>a.line===line?estimate(c,a,month)-a.paid:0)) as Pair;

/** Mean one, by the lognormal, for a standard normal draw. */
const lognormal=(z:number,sd:number)=>exp(sd*z-sd*sd/2);
/** Luck of a month's claims: the fewer of them are to be expected the wider, and a part that no number of policies takes away. */
export function luckOf(c:Config,line:InsuredLine,covered:number,z:number){
 const q=c.insurer.claims[line],number=covered/ticketOf(c)*q.frequency;
 return number>0?lognormal(z,Math.sqrt(log(1+(1+q.spread*q.spread)/number+q.shared*q.shared))):1;
}
/** How far the first estimate of a month's claims misses what they come to. */
export const errorOf=(c:Config,line:InsuredLine,covered:number,z:number)=>covered>0?lognormal(z,c.insurer.claims[line].error):1;
/** The month's cover at standard rates: a twelfth of a year's. */
export const coveredBy=(p:Policies)=>Math.round((sum(p.outside,x=>x.base)+sum(p.agency,x=>x.base))/YEAR);

/** Takes this much premium off the policies in force, and gives back what of it was not yet earned. */
function withdraw(xs:readonly Cohort[],amount:number):{cohorts:Cohort[];refund:number}{
 const parts=new Float64Array(xs.length);
 apportion(amount,xs.map(x=>x.premium),0,xs.length,parts,0,1,true);
 return reduce(xs,xs.map((x,i)=>x.premium-Number(parts[i])));
}
function reduce(xs:readonly Cohort[],left:readonly number[]){
 let refund=0;
 const cohorts=xs.map((x,i)=>{
  const premium=Number(left[i]);
  if(premium===x.premium)return x;
  const back=premium?Math.round(x.unearned*((x.premium-premium)/x.premium)):x.unearned;
  refund+=back;
  return {month:x.month,premium,base:premium?Math.round(x.base*(premium/x.premium)):0,unearned:x.unearned-back};
 }).filter(x=>x.premium);
 return {cohorts,refund};
}
/** A register of policies by the month they were written in, at standard rates too. */
export type Register=Pick<Cohort,'month'|'premium'|'base'>[];
/** What happens to the policies in a month, all decided before. `agency` is the group's own agency's register after its month, or null once it keeps none for the company. */
export interface Changes {price:InsurancePrice;renewed:number;won:number;moved:number;agency:Register|null}
/** Policies whose agency has gone are looked after by outside agents from then on. */
export function handedOver(p:Policies):Policies{
 if(!p.agency.length)return p;
 const outside=p.outside.map(x=>({...x}));
 for(const a of p.agency){
  const x=outside.find(x=>x.month===a.month);
  if(x){x.premium+=a.premium;x.base+=a.base;x.unearned+=a.unearned;}else outside.push(a);
 }
 return {...p,outside:outside.sort((a,b)=>a.month-b.month),agency:[]};
}
/** What of the policies ending in the month would renew with outside agents at the price of the day. */
export function renewable(c:Config,p:Policies,month:number,price:InsurancePrice){
 const keep=c.agency.retention+c.insurer.policies.renewals[price];
 return Math.round(sum(p.outside,x=>x.month===month-YEAR?x.base:0)*keep*factorOf(c,price));
}
/** Outside agents' customers who give up a policy before its end, as an agency's own do. */
export const cancelling=(c:Config,p:Policies,month:number)=>Math.round((premiumOf(p.outside)-ending(p.outside,month))*c.agency.cancel);
export const ending=(xs:readonly Cohort[],month:number)=>sum(xs,x=>x.month===month-YEAR?x.premium:0);
/** A month of the policies: those at their end leave, some of the rest cancel, new and renewed ones come in, and a twelfth of a year is earned. */
export function turn(c:Config,opening:Policies,month:number,x:Changes){
 const from=x.agency?opening:handedOver(opening);
 const kept=from.outside.filter(o=>o.month>month-YEAR),cancelled=cancelling(c,from,month);
 const left=withdraw(kept,cancelled),sold=x.renewed+x.won;
 if(sold)left.cohorts.push({month,premium:sold,base:Math.round(sold/factorOf(c,x.price)),unearned:sold});
 const stays=withdraw(left.cohorts,x.moved);
 const old=from.agency.filter(o=>o.month>month-YEAR),find=(m:number)=>x.agency?.find(o=>o.month===m);
 // The agency's register says what is left of each month's policies, at the price it sold them at.
 const own=reduce(old,old.map(o=>find(o.month)?.premium??0)),placed=find(month);
 const agency=own.cohorts.map(o=>({...o,base:Number(find(o.month)?.base)}));
 if(placed)agency.push({...placed,unearned:placed.premium});
 let earned=0;
 const earn=(o:Cohort):Cohort=>{const e=Math.round(o.unearned/(o.month+YEAR-month));earned+=e;return {...o,unearned:o.unearned-e};};
 const policies:Policies={outside:stays.cohorts.map(earn),agency:agency.map(earn),accidents:from.accidents};
 return {policies,cancelled,placed:placed?.premium??0,refunds:[left.refund+stays.refund,own.refund] as Pair,earned,covered:coveredBy(policies)};
}
/** The month's claims at their first estimate, and what has been learned of the older ones: each correction reaches income once, so that a month's claims end at what they came to. Each storm is a claim on property of its own, under the cover in force. A month that draws none adds to its property claims what storms are expected to leave the company (`expected`). */
export function claimsOf(c:Config,p:Policies,month:number,covered:number,luck:Pair,error:Pair,storms:readonly Pair[]=[],cover?:Omit<Held,'received'>,expected=0){
 const {mix}=c.insurer.policies,incurred:Pair=[0,0],developed:Pair=[0,0],accidents=p.accidents.slice();
 for(const a of p.accidents){const i=INSURED_LINES.indexOf(a.line);developed[i]=Number(developed[i])+estimate(c,a,month)-estimate(c,a,month-1);}
 for(const [i,line] of INSURED_LINES.entries()){
  const ultimate=Math.round(covered*mix[line]*c.insurer.claims[line].ratio*Number(luck[i]))+(i?0:expected);
  if(!ultimate)continue;
  const a:Accident={line,month,ultimate,booked:Math.round(ultimate*Number(error[i])),paid:0};
  accidents.push(a);incurred[i]=estimate(c,a,month);
 }
 for(const [ultimate,booked] of storms){
  const a:Accident={line:'property',month,ultimate,booked,paid:0,storm:true,...(cover?{cover:{reinsurer:cover.reinsurer,retention:cover.retention,limit:cover.limit,received:0}}:{})};
  accidents.push(a);incurred[0]+=estimate(c,a,month);
 }
 return {accidents,incurred,developed};
}
