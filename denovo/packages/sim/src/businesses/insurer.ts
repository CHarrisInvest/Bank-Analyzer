import {found,upheld,type Finding} from './findings';
import { interrupted } from '../shocks/interrupted';
import {INSURANCE_PRICES,insurerOrder,insurerPolicy,type BusinessCase,type EntityOrder,type InsurerAppointment,type InsurerCover,type InsurerOrder,type InsurerPolicy} from '@denovo/config';
import {leafOf} from '../accounting/coa';
import {credit,debit,OPENING_PERIOD,openPeriod,periodRecord,post} from '../accounting/ledger';
import type {Catalog} from '../bank/catalog';
import {cents,roundHalfAway} from '../core/money';
import {monthIndex} from '../core/ids';
import {createCalendar,MONTHS_PER_YEAR as YEAR} from '../core/time';
import type {ValidationResult} from '../game/decisions';
import {decisionsOf,type EngineParts} from '../game/month/parts';
import type {GameState} from '../game/state';
import type {RegionalModel} from '../regional/model';
import {licenseExpiry} from './agency';
import {taxDue,taxLate,taxMoved,type Subsidiary} from './books';
import {ending,factorOf,policiesOf,renewable} from './insurer-book';
import {holds} from './insurer-float';
import type {Near} from './insurer-storms';
import {cureOf,INSURANCE,LEVELS,standingOf,statutoryAt} from './insurer-capital';
import {depositOf,inForce,labelOf,offersOf,type Cover} from './insurer-cover';
import {investing,bondMarket,parOf,trade,valueOf,yieldsOf,type Float} from './insurer-float';
import {appointmentBar,basisOf,bondAccounts,enter,enterSale,openBook,premiumByCounty,priceOf,quoteOf,stillAppointed,tell,tradeFor,working,yearlyCost,type Book,type Quote,type Work} from './insurer-policies';
import {invalidPolicies} from './insurer-validation';
import {log} from './lifecycle';
import {exposure} from './powers';
import {ANOTHER_MONTH,firstOf,NOT_FILLED_IN,refused} from './refusals';
import {deskCash} from './service';
import {decided,laid,wrongOwn,type Own} from './own-terms';
import {takenBack} from './who-decides';

/**
 * An insurer owned by a financial holding company (catalog 31; 12 §4.5; 9.29). It is formed on the
 * parent's settled cash with at least the surplus its license asks for, holds a state license and
 * statutory capital of its own, and stops taking on policies when it loses its license, its owner's
 * standing or its minimum. What it has covered goes on. Each month: the lock plans its people, their
 * cost and how much it may cover (`insurer-policies.ts`); customers and claims come at the clearing; its
 * own cash pays claims, then people; at 11a it closes, before the month's entity orders.
 */
interface Plan {
 month:number;policy:InsurerPolicy;/** By hand, the player's own of the terms that go on as a rule had them (`who-decides.ts`). */own?:Own;order?:InsurerOrder;review:boolean;finding:boolean;reason:string;
 officers:number;seats:number;payroll:number;cost:number;paid:number;unpaid:number;
 estate?:number;/** Beside it, a year's premium by county of the policies handed over. */places?:number[];
 /** Its policies and claims of the month, where the game has a market. `quote` and `next` last until the close. */quote?:Quote;work?:Work;next?:Book;
}
/** `stock` and `queue` count policies: in force, and waiting for room. `estate`, in the last close of a company its state took over, is what handing over all it owed and owned came to: a cost, or below zero what others now pay for it. */
export interface Close extends Omit<Plan,'quote'|'next'> {stock:number;queue:number}
export interface Desk {
 id:number;/** The month its setup was paid for: until then it is a licensed company with nobody in it. */paid?:number;
 officers:number;seats:number;policy:InsurerPolicy;pending?:InsurerOrder|undefined;plan?:Plan;/** The player's own terms beside those in force, from the month's opening to its lock. */own?:Own;
 hire?:number;exit?:number;completed?:number;/** The month at whose close its state took it over. */seized?:number;history:Close[];
 book?:Book;/** Its cover against storms, until the lock after it ends. */cover?:Cover;/** The numbers of the reinsurers that failed it, in turn. */failed?:number[];/** The group's agency that places policies with it. */appointment?:InsurerAppointment;/** The share of a hired team's customers free to follow it, once that is settled. */moves?:number;
}
export function insurerDesk(c:Catalog,id:number,mode:InsurerPolicy['mode']):Desk{
 return {id,officers:0,seats:0,policy:{mode,review:true,margin:c.config.insurer.capital.margin},history:[]};
}
/** Whether its capital was under a level that asks for a plan at a close. A bounded copy of the books that does not reach so far back says no. */
const warnedAt=(c:Catalog,s:GameState,id:number,month:number)=>month>=(childOf(s,id)?.ledger.firstPeriod??OPENING_PERIOD)&&!!statutoryAt(c,s.entityBooks,id,month)?.level;
/** What the last close put in force of these terms: a price raised by a rule, and bonds it had stopped buying while its capital is under a level that asks for a plan. */
function drawnIn(c:Catalog,s:GameState,d:Pick<Desk,'id'|'history'>,h:Close,was:InsurerPolicy):Pick<InsurerPolicy,'writing'|'invest'>{
 const own=h.policy.writing?.price,step=own&&h.work?Math.max(0,INSURANCE_PRICES.indexOf(h.work.price)-INSURANCE_PRICES.indexOf(own)):0;
 const invest=investing({...was,mode:h.policy.mode},warnedAt(c,s,d.id,h.month-1)),{writing}=was;
 return {...(writing?{writing:{...writing,price:INSURANCE_PRICES[Math.min(INSURANCE_PRICES.length-1,INSURANCE_PRICES.indexOf(writing.price)+step)]??writing.price}}:{}),...(invest?{invest}:{})};
}
/** Its terms once `mode` decides (`who-decides.ts`). Taken back by hand it keeps what was in force; given to a rule, it has the player's own again. */
export function handedTo(c:Catalog,s:GameState,d:Pick<Desk,'id'|'policy'|'history'>,mode:InsurerPolicy['mode'],terms?:InsurerPolicy):InsurerPolicy{
 const h=d.history.at(-1),was=h?.policy??d.policy;
 return decided(mode,m=>!h||m!=='manual'||was.mode==='manual'?{...laid(was,m==='manual'?undefined:h?.own),mode:m}:{...was,mode:m,review:was.review||h.review,...drawnIn(c,s,d,h,was)},terms);
}
/** What the coming month runs on: the order signed for it, as the hand has it where staffing was taken back this month, or its standing terms. */
const signedTerms=(c:Catalog,s:GameState,d:Desk)=>{const p=d.pending?.policy;return !p?d.policy:p.mode!=='manual'&&takenBack(s)?handedTo(c,s,d,'manual',p):p;};
function agreement(s:GameState,id:number){
 const b=s.businesses.cases.find(x=>x.id===id);
 if(!b?.terms.insurer)throw Error('Missing insurer authority');
 return {b,t:b.terms.insurer,route:b.terms.route,partner:b.terms.route.mode==='partner'};
}
const deskOf=(s:GameState,id:number)=>s.entityBooks?.insurers?.find(x=>x.id===id);
const childOf=(s:GameState,id:number)=>s.entityBooks?.children.find(x=>x.scope===id);
/** Policies in force, premium still due or claims still open: the company stays at work for them, whatever becomes of its authority. */
export const obliged=(h:Close|undefined)=>working(h?.work);
/** Whether its state has taken an insurer over: it takes on nobody again, gets no money and sends none home. */
export const seizedAt=(s:Pick<GameState,'entityBooks'>,id:number)=>s.entityBooks?.insurers?.find(d=>d.id===id)?.seized;
/** A company that could not pay what was due, with no bond left to sell. Its people come after its claims, so that where a claim is unpaid they are too. */
const broke=(h:Close|undefined)=>!!h?.unpaid&&!holds(h.work?.float);
/** Its people have been paid off, once there was nothing left to do. */
const paidOff=(exit:number|undefined,h:Close|undefined,before:Close|undefined)=>exit!==undefined&&!!h&&h.month>=exit&&!obliged(h)&&!obliged(before);

/** Why the insurer may not take on policies: its state license, and its statutory capital as its books stand. Its owner's standing is asked for with every other business's (`powers`). */
export function insurerBars(c:Catalog,s:GameState,b:Pick<BusinessCase,'id'|'terms'|'relicensing'>){
 const t=b.terms.insurer;
 if(!t)return [];
 const bars:string[]=seizedAt(s,b.id)===undefined?[]:['Taken over by its state'];
 if(t.state!==s.setup.homeState||licenseExpiry(b,s.meta.monthIndex)<=s.meta.monthIndex)bars.push('Insurance license missing or expired');
 if((standingOf(c,s.entityBooks,b.id)?.excess??0)<0)bars.push('Statutory capital under the required minimum. Add capital before an explicit restart');
 return bars;
}
/**
 * What the company's own capital says to an order for its money, or nothing. It is formed with its minimum
 * and its setup; its setup and the fee of an advance may not take it under that minimum; and a dividend
 * leaves the player's own margin over it. A company that has paid its last claim is held to none of it.
 * Any sum may be added to it. The month's own bills, booked before the money, may have taken it under its
 * minimum, and that is what the money is for: a sum too small to cure settles, and the close suspends the company.
 */
export function capitalBar(c:Catalog,s:GameState,b:BusinessCase,o:EntityOrder,quote=Number(s.rates[c.config.authority.books.benchmark])){
 if(!b.terms.insurer)return '';
 const x=standingOf(c,s.entityBooks,b.id),d=deskOf(s,b.id);
 if(!x||!d)return o.action==='capitalize'&&o.amount>=c.config.insurer.license.surplus+exposure(b.terms.route)?'':'Formed with its minimum surplus and its setup';
 if(!x.required)return '';
 const spent=o.action==='commit'||o.action==='distribute'?o.amount:o.action==='advance'?advanceFee(c,quote,o.amount):0;
 return x.surplus-spent>=(o.action==='distribute'?Math.ceil(d.policy.margin*x.required):x.required)||!spent?'':'Statutory capital';
}
/** The fee `settle.ts` charges for an advance of a month. */
const advanceFee=(c:Catalog,quote:number,amount:number)=>roundHalfAway(amount*quote*c.config.authority.books.advanceMonths/YEAR);
/** Income tax of a company that was due and stood unpaid at a close. */
export const overdueTax=(s:GameState,id:number,period:number)=>taxLate(childOf(s,id),period);
/** The most a parent may put into a company that is winding down: what was due and unpaid at the last close, bills, claims and tax alike, or what its capital was short of. A company whose reinsurer is slow may be short of cash with capital to spare. */
export function shortfall(c:Catalog,s:GameState,id:number,month:number){
 const h=deskOf(s,id)?.history.findLast(h=>h.month<month);
 return Math.max((h?.unpaid??0)+(h?.work?.late??0)+overdueTax(s,id,month-1),cureOf(c,s.entityBooks,id,month-1));
}
/**
 * Whether this is money for the policyholders of a company whose owner has lost its standing as a financial
 * holding company (the owner, 24 December 2026): up to what brought it to its legal minimum at the last close
 * and not a cent more. It lifts nothing else that the loss suspends, and no other subsidiary has it. One its
 * state has taken over is refused before this is asked (`runoffFunding`).
 */
export function supports(c:Catalog,s:GameState,b:Pick<BusinessCase,'id'|'terms'>,o:EntityOrder){
 return o.action==='capitalize'&&!!b.terms.insurer&&o.amount<=cureOf(c,s.entityBooks,b.id,o.month-1);
}

/** Every reinsurer number known to have failed. A new company deals with those that are left. */
const failuresOf=(s:GameState)=>(s.entityBooks?.insurers??[]).flatMap(d=>d.failed??[]);
/** What the reinsurers would ask for a year of cover with this retention and limit, on the company's policies as they stood at the last close. */
export function coverOffers(c:Catalog,regional:RegionalModel|null,near:Near,s:GameState,d:Desk,x:{retention:number;limit:number}){
 const {book}=d,{property}=c.config.insurer.policies.mix,last=d.history.at(-1)?.work;
 return !book?[]:offersOf(c.config,regional,{...x,counties:book.counties,property:premiumByCounty(s,d,book,s.meta.monthIndex-1).map(p=>p*property),market:book.pool,basis:basisOf(c,last),failed:failuresOf(s),near,rate:last?.force?last.base/last.force:1});
}
/** Why no cover may be signed, or null: it may once the last has ended, while anybody is covered or may be. Suspended or winding down too, since what is in force still stands to be hit. */
export function coverBar(s:GameState,d:Desk){
 return firstOf([
  [()=>d.completed!==undefined,OVER],
  [()=>!d.book&&!d.history.length,'Cover can be bought once its first month has been played.'],
  [()=>!d.book,'This game has no county markets, so it covers nobody and has nothing to cover against storms.'],
  [()=>inForce(d.cover,s.meta.monthIndex),'Cover against storms is in force. The next can be signed for the month after it ends.'],
  [()=>d.exit!==undefined&&!d.history.at(-1)?.work?.force,'It is winding down and covers nobody any more: no storm can cost it anything.'],
 ]);
}
/** Why cover that was asked for is not to be had: the company cannot pay its first quarter, or no reinsurer asks this for it today. */
const coverLack=(c:Catalog,s:GameState,d:Desk,x:InsurerCover)=>depositOf(x)>deskCash(c,s,d)?'Its cash of its own does not reach the first quarter of the premium, which is paid as the cover is signed.':'No reinsurer offers cover on these terms today. Ask for their prices again.';
/** Whether cover is on offer on these terms, and its first quarter within the cash of the last close. */
export function coverOffered(c:Catalog,regional:RegionalModel|null,near:Near,s:GameState,d:Desk,x:InsurerCover){
 return coverOffers(c,regional,near,s,d,x).some(o=>same({...o},{reinsurer:x.reinsurer,retention:x.retention,limit:x.limit,premium:x.premium,basis:x.basis}))&&depositOf(x)<=deskCash(c,s,d);
}
export const NOT_SET_UP='It is not set up yet. It takes orders once it is.',OVER='It has wound down, and takes no more orders.',SEIZED='Its state has taken it over, and takes every decision there is left to take.';
const CLOSING='It is winding down. Its policies end and its claims are paid. Cover against storms is the one order it still takes.';
export const PENDING='An order of its own is signed this month already, and it takes one a month. Withdraw that one to give another.';
/** The order of the business's own that is signed for the month, by name: a desk takes none of its own beside it. Null where none is. */
export function busyWith(s:Pick<GameState,'businesses'>,b:Pick<BusinessCase,'id'|'pending'>){
 const what=!b.pending?null:b.pending==='restart'?'Its restart':b.pending==='runoff'?s.businesses.cases.some(x=>x.converts===b.id&&x.status==='queued')?'Its handover to an outside company':'Its closing':'An order for the business';
 return what&&what+' is signed for this month, and it takes no order of its own beside that. Withdraw that one to give another.';
}
/** Why nothing at all can be signed for it beside what is signed already; null where an order may be. */
export function taken(s:GameState,d:Desk|undefined){
 return !d||d.paid===undefined?NOT_SET_UP:d.seized!==undefined?SEIZED:d.completed!==undefined?OVER:d.pending?PENDING:busyWith(s,agreement(s,d.id).b);
}
/** Why a company with nothing pending may not be given this order, by the first check that fails; null where it may. A conversion or a runoff signed after it in the same month takes nothing from it. */
function against(s:GameState,d:Desk,o:InsurerOrder,signing=true){
 return firstOf([
  [()=>d.paid===undefined,NOT_SET_UP],
  [()=>d.seized!==undefined,SEIZED],
  [()=>o.id!==d.id||o.month!==s.meta.monthIndex,ANOTHER_MONTH],
  [()=>!o.cover&&d.exit!==undefined,CLOSING],
 ])??(o.cover?coverBar(s,d):o.appointment?appointmentBar(s,d,o.appointment,signing):null);
}
const acceptable=(s:GameState,d:Desk,o:InsurerOrder,signing=true)=>against(s,d,o,signing)===null;
export function submitInsurer(c:Catalog,regional:RegionalModel|null,near:Near,s:GameState,order:InsurerOrder):ValidationResult|null{
 const parsed=insurerOrder.safeParse(order),o=parsed.data,d=o&&deskOf(s,o.id);
 const why=!o?NOT_FILLED_IN:taken(s,d)??(d?against(s,d,o):null)??(d&&o.cover&&!coverOffered(c,regional,near,s,d,o.cover)?coverLack(c,s,d,o.cover):null);
 if(why!==null||!o||!d||!s.entityBooks?.insurers)return refused('insurer',why??NOT_SET_UP);
 s.entityBooks={...s.entityBooks,insurers:s.entityBooks.insurers.map(x=>x===d?{...d,pending:o}:x)};
 return null;
}
const staffOf=(route:BusinessCase['terms']['route'])=>'producers' in route?route.producers:1;
/** Officers, underwriters and claims adjusters. The underwriters are gone once intake has ended for good; the adjusters stay with the claims. */
export function insurerTeam(c:Catalog,partner:boolean,officers:number,seats:number,ended=false){
 const [,underwriters,adjusters]=partner?c.config.insurer.team.partner:c.config.insurer.team.own;
 return [officers,ended?0:underwriters*seats,adjusters*seats] as const;
}
const officersOf=(c:Catalog,partner:boolean)=>(partner?c.config.insurer.team.partner:c.config.insurer.team.own)[0];
/**
 * The month's people, systems and outside review, owed with a policy written or without one. `since` counts the months
 * from its end, once one is signed: its underwriters are given notice in the first and are gone after it; the rest of
 * its people, and its vendor, once there is nothing left to do.
 */
function costOf(c:Catalog,partner:boolean,officers:number,seats:number,review:boolean,live:boolean,since:number|undefined){
 const q=c.config.insurer,platform=partner?q.platform.partner:q.platform.own,notice=c.config.staffing.hiring.severanceMonths;
 const pay=([officer,underwriter,adjuster]:readonly number[])=>Math.round((Number(officer)*q.team.officer+Number(underwriter)*q.team.underwriter+Number(adjuster)*q.team.adjuster)*c.config.staffing.pay.loading/YEAR);
 const all=insurerTeam(c,partner,officers,seats,!!since),wages=pay(all);
 const payroll=wages*(live?1:1+notice)+(live&&since===0?pay([0,all[1],0])*notice:0);
 return {payroll,cost:payroll+(live?platform+(review?q.review:0):officers?platform*c.config.profit.terminationMonths:0)};
}
/** What stops new policies at the lock: no review, weak compliance, an incident, or a bill or tax unpaid. */
const findingsOf=(c:Catalog,s:GameState,d:Desk,p:InsurerPolicy)=>found({review:!(p.review||p.mode==='delegated'),compliance:!upheld(s.compliance.strength,c.config.service.compliance),interrupted:interrupted(s, d.id),unpaid:d.history.at(-1)?.unpaid||overdueTax(s,d.id,s.meta.monthIndex-1)});
const findingOf=(c:Catalog,s:GameState,d:Desk,p:InsurerPolicy)=>findingsOf(c,s,d,p).length>0;
/** The same asked as an order is signed, with what is signed beside it. */
export function stopsOf(c:Catalog,s:GameState,id:number):Finding[]{
 const d=deskOf(s,id);
 return !d||d.paid===undefined||d.completed!==undefined?[]:findingsOf(c,s,d,signedTerms(c,s,d));
}
export function lockInsurers(c:Catalog,s:GameState){
 const month=s.meta.monthIndex;
 for(const d of s.entityBooks?.insurers??[]){
  if(d.completed!==undefined||d.paid===undefined)continue;
  const {b,route,partner}=agreement(s,d.id),prior=d.history.at(-1),o=d.pending,own=d.exit===undefined?d.own:undefined;
  delete d.pending;delete d.own;
  d.policy=o?.policy??d.policy;
  if(o?.appointment)d.appointment=o.appointment;
  if(d.cover&&!inForce(d.cover,month)){
   if(!o?.cover)log(s,b,'The cover with '+labelOf(d.cover.reinsurer)+' has ended. Storms are the company’s own cost until you sign another.');
   delete d.cover;
  }
  if(o?.cover)d.cover={...o.cover,from:month};
  // A company its state has taken over ends once it cannot pay what is due, or has nothing left to do and its people are paid off.
  const over=d.seized!==undefined&&(broke(prior)||paidOff(d.exit,prior,d.history.at(-2)));
  const {policy}=d,review=policy.review||policy.mode==='delegated';
  const finding=findingOf(c,s,d,policy);
  if(b.status==='effective'&&finding){
   b.status='suspended';log(s,b,'New policies stopped. Resolve the review, compliance, an interruption, unpaid costs or overdue tax before an explicit restart.',true);
  }
  if(over){
   d.officers=d.seats=0;
   d.plan={month,policy,review,finding,reason:'runoff',officers:0,seats:0,payroll:0,cost:0,paid:0,unpaid:0,estate:0};
   continue;
  }
  // The officers a license names are in their posts from the first month. The underwriting teams follow their hiring.
  if(d.exit===undefined)d.officers=officersOf(c,partner);
  if(!d.seats&&b.status==='effective'&&!decisionsOf(s).staffing.hiringFreeze){
   d.hire??=month+(partner?0:c.config.staffing.hiring.producerMonths);
   if(month>=d.hire)d.seats=staffOf(route);
  }
  const {officers,seats}=d,live=d.exit===undefined||obliged(prior);
  const reason=d.exit!==undefined?'runoff':b.status!=='effective'?b.status:!seats?'Hiring':'';
  d.plan={month,policy,...(own?{own}:{}),...(o?{order:o}:{}),review,finding,reason,officers,seats,...costOf(c,partner,officers,seats,review,live,d.exit===undefined?undefined:month-d.exit),paid:0,unpaid:0};
  const quote=quoted(c,s,d,d.plan,prior);
  if(quote)d.plan.quote=quote;
  if(!live)d.officers=d.seats=0;
  const was=prior?.work,put=policy.invest,terms=investing(policy,!!statutoryAt(c,s.entityBooks,d.id,month-1)?.level),held=put&&terms&&(terms.share<put.share||terms.other<put.other);
  if(o||policy.mode!==prior?.policy.mode||prior?.reason!==reason||quote&&was&&(quote.price!==was.price||quote.cause!==was.cause))s.changes.push({month,area:'corporate',mode:policy.mode,kind:'action',control:'business.insurer.'+d.id,
   to:(reason?'No new policies: '+reason:'Open for policies')+(quote&&!reason?' at '+quote.price+' rates'+(quote.price!==policy.writing?.price&&policy.writing?', raised because claims and commissions take too much of a year’s premium':'')+'. Room for '+quote.room+' cents of premium, held by '+quote.cause:'')+
    (o?.appointment?'. Agency #'+o.appointment.agency+(o.appointment.share?' places '+Math.round(10_000*o.appointment.share)/100+'% of its new policies here':'’s appointment ended'):'')+
    (o?.cover?'. '+labelOf(o.cover.reinsurer)+' bears what a storm costs over '+o.cover.retention+' cents, up to '+o.cover.limit+' cents, for '+o.cover.premium+' cents a year':'')+
    (put?'. Puts '+Math.round(10_000*put.share)/100+'% of what it holds for policyholders in bonds'+(held?', and buys no '+(terms.share?'companies’ bonds':'bonds')+' while its capital is under a level that asks for a plan':''):'')+'. Keeps '+policy.margin+' times its required minimum when it pays a dividend',unit:'text'});
 }
}
/** Once a company is set up, it has the market of its state before it. */
export function openInsurers(parts:EngineParts,s:GameState){
 for(const d of s.entityBooks?.insurers??[]){
  if(d.paid===undefined||d.history.length||d.book||d.completed!==undefined)continue;
  const book=openBook(parts,s,agreement(s,d.id).t.state);
  if(book)d.book=book;
 }
}
/** What the month allows of new policies, on the last close, or nothing where the game has no market to write in. */
function quoted(c:Catalog,s:GameState,d:Desk,p:Plan,prior:Close|undefined){
 const {book}=d,child=childOf(s,d.id);
 if(!book||!child)return;
 const {month}=p,price=priceOf(c,p.policy,d.history),kept=prior?.work?prior.work.force-ending(book.outside,month)-ending(book.agency,month):0;
 return quoteOf(c,{policy:p.policy,price,reason:p.reason,seats:p.seats,cost:p.cost,kept,renewals:renewable(c.config,book,month,price),balances:periodRecord(child.ledger,month-1).closing,prior,worst:book.worst,cover:d.cover});
}
/** Paid by the company out of its own cash, never the bank's. What it cannot pay it owes. */
export function costInsurers(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.insurers??[]){
  const p=d.plan,child=childOf(s,d.id);
  if(!p||!child||p.estate!==undefined)continue;
  const prior=(d.history.at(-1)?.unpaid??0)+(p.work?.short??0);
  p.paid=Math.min(prior+p.cost,Math.max(0,deskCash(c,s,d)+prior));
  p.unpaid=p.cost+prior-p.paid;
  const items:[string,number][]=[['8110',p.payroll],[c.config.authority.books.expense,p.cost-p.payroll],[c.roles.cash,-p.paid],[c.roles.accruedExpenses,p.paid-p.cost]];
  const lines=items.filter(x=>x[1]);
  if(lines.length)post(c.chart,child.ledger,{period:p.month,phase:'opex',source:'insurer.office',
   lines:lines.map(([code,n])=>(n>0?debit:credit)(code,cents(Math.abs(n)),{line:'business.'+d.id}))});
 }
}
/** 11a, before the month's entity orders: a dividend or an advance finds only what the month has left. */
export function settleInsurers(c:Catalog,s:GameState){
 const month=s.meta.monthIndex;
 for(const d of s.entityBooks?.insurers??[]){
  if(d.completed!==undefined)continue;
  const p=d.plan;
  if(p){
   if(p.estate===undefined)invest(c,s,d,p);
   const {next}=p,h={...p},before=d.history.at(-1)?.work;
   delete h.quote;delete h.next;
   const close=closed(c,h);
   delete d.plan;d.history.push(close);
   if(next)d.book=next;
   if(close.work?.cession?.failed)d.failed=[...(d.failed??[]),...close.work.cession.failed];
   if(close.estate!==undefined||!stillAppointed(s,d,d.book?.agency??[],close.work))delete d.appointment;
   if(close.estate!==undefined){
    d.completed=month;delete d.book;delete d.cover;
    log(s,agreement(s,d.id).b,'Wound up by its state, which hands the policies, claims and bills it has not paid to the state’s guaranty fund with all it still has, an income tax refund due to it included. Nothing comes back to the group.',true);
    continue;
   }
   tell(s,d,close,before);
  }
  const last=d.history.at(-1);
  // Wound down once nobody is covered, nothing is owed and its people have been paid off. One that was never set up has nothing to wind down.
  if(d.exit!==undefined&&d.seized===undefined&&!obliged(last)&&!last?.unpaid&&!(p?.cost??0)){d.completed=month;delete d.book;delete d.cover;}
 }
}
/** Trades its bonds with the cash its costs have left, and marks what it holds at the month's market. */
function invest(c:Catalog,s:GameState,d:Desk,p:Plan){
 const child=childOf(s,d.id),{work:w,next}=p;
 if(!child||!w||!next)return;
 const {month,policy}=p,was=d.history.at(-1),market=bondMarket(c,s.rates),y=yieldsOf(c,s.rates.curveMonths,market);
 const t=trade(c,next.ladder,month,y,tradeFor(c,{month,policy,reason:p.reason,cost:p.cost,work:w,stood:was&&handedTo(c,s,{id:d.id,policy:was.policy,history:[was]},policy.mode),standing:statutoryAt(c,s.entityBooks,d.id,month-1),spare:deskCash(c,s,d)}));
 next.ladder=t.bonds;
 if(!w.float&&!t.bonds.length)return;
 const sold=w.float?.sold??[0,0],f:Float={coupons:[0,0],matured:0,...w.float,market,sold:[sold[0]+t.sold[0],sold[1]+t.sold[1]],bought:t.bought,held:parOf(t.bonds),value:valueOf(y,t.bonds,month)};
 // Nothing held and nothing sold needs no market.
 if(!t.bonds.length&&!f.sold[0])delete f.market;
 w.float=f;
 const {availableForSale,unrealized,unrealizedOci}=bondAccounts(c),cost=t.bought[0]+t.bought[1],mark=f.value[0]+f.value[1]-f.held[0]-f.held[1]-Number(child.ledger.balances[leafOf(c.chart,unrealized)]);
 enter(c,child.ledger,d.id,month,'corporate','securities.purchased',[[availableForSale,cost],[c.roles.cash,-cost]]);
 enterSale(c,child.ledger,d.id,month,'corporate',t.sold);
 enter(c,child.ledger,d.id,month,'corporate','insurer.mark',[[unrealized,mark],[unrealizedOci,-mark]]);
}
/** A month's row with its policies counted. */
export function closed(c:Catalog,h:Omit<Close,'stock'|'queue'>):Close{
 const w=h.work;
 return {...h,stock:w?policiesOf(c.config,w.base):0,queue:w?policiesOf(c.config,w.waiting/factorOf(c.config,w.price)):0};
}
const PLANS={company:'Company action level: under twice its authorized control level. Its plan: add capital, write less or buy cover. Nothing is locked',
 regulatory:'Regulatory action level: under one and a half times its authorized control level. The state may order the plan. Nothing is locked',
 authorized:'Under its required minimum. New policies stop until capital is added and the company restarted'};
/** After the close: a level crossed downward is news, with the plan the state would ask for. */
export function reviewInsurers(c:Catalog,s:GameState,month:number){
 for(const d of s.entityBooks?.insurers??[]){
  const now=statutoryAt(c,s.entityBooks,d.id,month),before=statutoryAt(c,s.entityBooks,d.id,month-1),waits=overdueTax(s,d.id,month);
  if(waits&&!overdueTax(s,d.id,month-1))log(s,agreement(s,d.id).b,'Income tax of '+waits+' cents is due and not paid: its cash is out on claims. It is paid as cash comes, after claims and before its people.'+(d.exit===undefined?' New policies stop until it is paid.':''),true);
  if(now?.lost&&d.paid!==undefined&&d.completed===undefined&&d.seized===undefined){
   d.seized=month;
   log(s,agreement(s,d.id).b,'Taken over by its state: its surplus of '+now.surplus+' cents is under '+now.floor+', '+Math.round(100*c.config.insurer.capital.takeover)+'% of its authorized control level. It takes on nobody again, pays the claims it has, and sends no money home. No capital can be added.',true);
   continue;
  }
  if(!now?.level||LEVELS.indexOf(now.level)<=LEVELS.indexOf(before?.level??''))continue;
  log(s,agreement(s,d.id).b,PLANS[now.level]+'. Surplus '+now.surplus+' cents, required '+now.required+' cents.',now.level==='authorized');
 }
 // So is more premium in force than the mark on its surplus, which binds only what is not run by hand.
 const {leverage}=c.config.insurer.policies;
 for(const d of s.entityBooks?.insurers??[]){
  const over=(h:Close|undefined)=>!!h?.work&&h.work.force>leverage*Math.max(0,statutoryAt(c,s.entityBooks,d.id,h.month)?.surplus??0)+yearlyCost(h);
  if(d.exit===undefined&&d.history.at(-1)?.month===month&&over(d.history.at(-1))&&!over(d.history.at(-2)))
   log(s,agreement(s,d.id).b,'Premium in force is over '+leverage+' times its surplus, a mark states’ examiners watch. Nothing is locked. Add capital or write less.');
 }
}

const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const whole=(...xs:number[])=>xs.every(n=>Number.isSafeInteger(n)&&n>=0);
/**
 * The company's tax month by month: what was due, the part cash did not reach, what stayed owed after the month's own.
 * Tax waits only where nothing was left: what is there at that close came with an order. A company its state has ended has no refund to come.
 */
export function invalidTax(c:Catalog,x:Subsidiary,d:{history:{estate?:number}[];completed?:number},tick:boolean,/** Cash of the month's close that belongs to others. */held:(month:number)=>number=()=>0){
 const ended=d.history.at(-1)?.estate!==undefined?d.completed:undefined,cash=leafOf(c.chart,c.roles.cash),calendar=createCalendar(c.config.game.startDate);
 const end=x.history.at(-1);
 if(end&&taxMoved(x,calendar.isYearEnd(monthIndex(end.period))))return true;
 return (tick?x.history.slice(-1):x.history).some(row=>{
  const m=row.period,prev=x.history.find(h=>h.period===m-1),{late}=row,over=(late?.federal??0)+(late?.state??0),gone=ended!==undefined&&m>=ended,january=calendar.monthOfYear(monthIndex(m))===1;
  if(late&&(!whole(late.federal,late.state)||!over||Number(periodRecord(x.ledger,m).closing[cash])!==(row.order?.action==='capitalize'?row.order.amount:0)+held(m))||gone&&row.tax.receivable)return true;
  if(!prev)return !!late&&m===x.since;
  const due=taxDue(x,m);
  if(late?.federal&&row.settlement.state.paid)return true;
  return (['federal','state'] as const).some(k=>{
   const paid=due[k]-(late?.[k]??0),was=prev.tax[k];
   return paid<0||row.settlement[k].paid!==paid||gone&&!!row.settlement[k].refunded||
    row.tax[k].unpaid!==(january||m===ended?Math.max(0,was.unpaid):was.unpaid)-paid+row.tax[k].current-(january?0:was.current);
  });
 });
}
/** Every close is worked again from what it recorded, and tied to the company's own ledger. A bounded packet starts at its first row. */
export function invalidInsurers(c:Catalog,s:GameState,packet:boolean,tick:boolean){
 const books=s.entityBooks,ds=books?.insurers,next=openPeriod(s.bank.ledger);
 const owned=books?.children.filter(x=>s.businesses.cases.some(b=>b.id===x.scope&&b.terms.insurer))??[];
 if(!books||!ds)return !!owned.length;
 if(!ds.length||new Set(ds.map(x=>x.id)).size!==ds.length||owned.length!==ds.length||owned.some(x=>!ds.some(d=>d.id===x.scope)))return true;
 // No policyholder's money is ever the bank's or its holding company's.
 for(const l of [s.bank.ledger,s.organization.parent?.ledger])if(l&&Object.values(INSURANCE).some(code=>l.balances[leafOf(c.chart,code)]))return true;
 for(const d of ds){
  const child=childOf(s,d.id);
  if(!child)return true;
  // The deferred tax its next month starts from is what its last return left on the marks of its bonds.
  const filed=child.history.at(-1)?.tax;
  if(invalidTax(c,child,d,tick))return true;
  if(child.tax.dtaUnrealizedLosses!==filed?.ociAsset||child.tax.dtlUnrealizedGains!==filed.ociLiability)return true;
  const {b,t,route,partner}=agreement(s,d.id),last=d.history.at(-1),staff=staffOf(route),lag=partner?0:c.config.staffing.hiring.producerMonths,end=d.completed??next-1;
  if(d.plan||t.state!==b.jurisdiction||!t.accepted||b.effective===null||!insurerPolicy.safeParse(d.policy).success||!whole(d.officers,d.seats)||
    (d.exit!==undefined)!==(b.status==='runoff')||d.exit!==undefined&&(!whole(d.exit)||d.exit<=(d.paid??child.since)||d.exit>=next||d.hire!==undefined)||
    d.completed!==undefined&&(d.exit===undefined||!whole(d.completed)||d.completed<d.exit||d.completed>=next)||
    d.pending&&(!insurerOrder.safeParse(d.pending).success||!acceptable(s,d,d.pending,false)))return true;
  if(d.paid===undefined){
   if(d.book||d.appointment||d.moves!==undefined||d.history.length||d.officers||d.seats||d.hire!==undefined||d.pending||child.committed!==null||d.completed!==d.exit||
     !same({...d.policy,mode:''},{...insurerDesk(c,d.id,'manual').policy,mode:''}))return true;
   continue;
  }
  if(d.seized!==undefined&&(!whole(d.seized)||d.seized<=d.paid||d.seized>=next||(d.exit===undefined?d.seized!==next-1:d.exit>d.seized+1)))return true;
  if(!whole(d.paid)||d.paid<=child.since||d.paid>=next||child.committed!==d.paid||!packet&&d.history.length!==end-d.paid||
    d.seats&&d.seats!==staff||d.hire!==undefined&&(!whole(d.hire)||d.hire-lag<=d.paid||d.hire-lag>=next)||
    d.exit!==undefined&&(d.completed!==undefined)!==(d.seized===undefined?!!last&&last.month>=d.exit&&!obliged(last)&&!last.unpaid&&!last.cost:last?.estate!==undefined))return true;
  const rows=tick?d.history.slice(-2):d.history;
  let standing=!rows.length||rows[0]?.month===d.paid+1?insurerDesk(c,d.id,'manual').policy:undefined;
  // The terms in force run from order to order: between them only who decides may change, and what that hands on. A bounded copy of the books may not reach the close that stopped its buying bonds.
  const stands=(h:Close|undefined,terms:InsurerPolicy,p:InsurerPolicy)=>{
   if(!h)return same(p,{...terms,mode:p.mode});
   const next=handedTo(c,s,{id:d.id,policy:h.policy,history:[h]},p.mode),known=h.policy.mode===p.mode||h.month-1>=(child.ledger.firstPeriod??OPENING_PERIOD);
   return same(p,known?next:{...next,...(p.invest?{invest:p.invest}:{})});
  };
  for(const [i,h] of rows.entries()){
   // The two closes before it, where this copy of the books has them.
   const m=h.month,at=d.history.length-rows.length+i,prev=d.history[at-1],before=d.history[at-2],out=d.exit!==undefined&&m>=d.exit,given=h.order?.policy,{policy:p,reason:r}=h;
   if(m!==end+i+1-rows.length||!insurerPolicy.safeParse(p).success||h.order&&(!insurerOrder.safeParse(h.order).success||h.order.id!==d.id||h.order.month!==m)||
     !whole(h.officers,h.seats,h.payroll,h.cost,h.paid,h.unpaid)||h.seats&&h.seats!==staff||
     (prev||m===d.paid+1)&&wrongOwn(h.own,out?undefined:prev,p,!!given)||(given?!same(p,given):!!standing&&!stands(prev,standing,p)))return true;
   standing=p;
   if(h.review!==(p.review||p.mode==='delegated')||!h.finding&&(!h.review||!!prev?.unpaid||!!taxLate(child,m-1))||out!==(r==='runoff')||
     !out&&(!['','suspended','Hiring'].includes(r)||r!=='suspended'&&(h.finding||(r==='Hiring')===!!h.seats)))return true;
   // Its state takes it over at the first close that finds it under the floor, and at no other; from then on nothing passes between it and its owner or the bank.
   if(m>=(child.ledger.firstPeriod??OPENING_PERIOD)&&m!==d.completed&&(d.seized===undefined||m<=d.seized)&&!!statutoryAt(c,books,d.id,m)?.lost!==(m===d.seized)||d.seized!==undefined&&m>d.seized&&child.history.some(x=>x.period===m&&x.order))return true;
   // It ends in the month after the takeover at the earliest, whatever it owed before: the hand-over is decided as a month opens.
   const ends=d.seized!==undefined&&m>d.seized&&m>=Number(d.exit)&&(broke(prev)||paidOff(d.exit,prev,before));
   if((h.estate!==undefined)!==ends&&(before||m<=d.paid+2||h.estate!==undefined))return true;
   if(h.estate!==undefined){
    if(m!==last?.month||!same([h.officers,h.seats,h.payroll,h.cost,h.paid,h.unpaid,h.stock,h.queue,h.order,h.work],[0,0,0,0,0,0,0,0,undefined,undefined]))return true;
    continue;
   }
   if(d.exit===undefined&&(h.seats?d.hire===undefined||m<d.hire:!!prev?.seats)||d.hire!==undefined&&m===d.hire-lag&&(lag?r!=='Hiring':!h.seats))return true;
   if(m>=(child.ledger.firstPeriod??OPENING_PERIOD)&&Number(periodRecord(child.ledger,m).activity[leafOf(c.chart,'8110')])!==h.payroll)return true;
   if(!prev&&m!==d.paid+1)continue;
   // Paid off in the first month with nothing left to do; nobody is there after it, nor ever was if it closed the month after its setup.
   const live=!out||obliged(prev),gone=!live&&(!prev||prev.month>=Number(d.exit)&&!obliged(before));
   const costs=costOf(c,partner,h.officers,h.seats,h.review,live,out?m-Number(d.exit):undefined);
   if((before||m<=d.paid+2)&&(h.officers!==(gone?0:officersOf(c,partner))||gone&&h.seats)||h.cost!==costs.cost||h.payroll!==costs.payroll||h.unpaid!==(prev?.unpaid??0)+(h.work?.short??0)+h.cost-h.paid)return true;
  }
  if(standing&&!stands(last,standing,d.policy)||last&&d.policy.mode!==last.policy.mode&&d.policy.mode!==s.settings.modes.staffing)return true;
  const stays=!!last&&(d.exit===undefined||last.month<d.exit||obliged(d.history.at(-2)));
  if(d.officers!==(stays?last.officers:0)||d.seats!==(stays?last.seats:0))return true;
  if(invalidPolicies(c,s,d,b,packet,tick))return true;
  // The dividends it paid left the margin in force that month, before the month's tax.
  for(let m=tick?next-1:Math.max(child.since,child.ledger.firstPeriod??OPENING_PERIOD);m<next;m++){
   const o=child.history.find(x=>x.period===m)?.order;
   if(o?.action!=='distribute')continue;
   const now=statutoryAt(c,books,d.id,m),h=d.history.find(x=>x.month===m),{activity}=periodRecord(child.ledger,m);
   if(!now||now.required&&(!h||now.surplus+Number(activity[leafOf(c.chart,c.roles.currentTax)])+Number(activity[leafOf(c.chart,c.roles.deferredTax)])<Math.ceil(h.policy.margin*now.required)))return true;
  }
 }
 return false;
}
