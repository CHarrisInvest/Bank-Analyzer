import {insurerOrder,insurerPolicy,type BusinessCase,type EntityOrder,type InsurerOrder,type InsurerPolicy} from '@denovo/config';
import {leafOf} from '../accounting/coa';
import {credit,debit,OPENING_PERIOD,openPeriod,periodRecord,post} from '../accounting/ledger';
import type {Catalog} from '../bank/catalog';
import {cents,roundHalfAway} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import type {ValidationResult} from '../game/decisions';
import {decisionsOf} from '../game/month/parts';
import type {GameState} from '../game/state';
import {licenseExpiry} from './agency';
import {INSURANCE,LEVELS,standingOf,statutoryAt} from './insurer-capital';
import {log} from './lifecycle';
import {exposure} from './powers';
import {deskCash} from './service';

/**
 * An insurer owned by a financial holding company (catalog 31; 12 §4.5; 9.29). It is formed on the
 * parent's settled cash with at least the surplus its license asks for, holds a state license and
 * statutory capital of its own, and stops taking on policies when it loses its license, its owner's
 * standing or its minimum. What it has covered goes on. Each month: the lock plans its people and
 * their cost; opex pays them out of its own cash; at 11a it closes, before the month's entity orders.
 */
interface Plan {
 month:number;policy:InsurerPolicy;order?:InsurerOrder;review:boolean;finding:boolean;reason:string;
 officers:number;seats:number;payroll:number;cost:number;paid:number;unpaid:number;
}
export interface Close extends Plan {stock:number;queue:number}
export interface Desk {
 id:number;/** The month its setup was paid for: until then it is a licensed company with nobody in it. */paid?:number;
 officers:number;seats:number;policy:InsurerPolicy;pending?:InsurerOrder|undefined;plan?:Plan;
 hire?:number;exit?:number;completed?:number;history:Close[];
}
export function insurerDesk(c:Catalog,id:number,mode:InsurerPolicy['mode']):Desk{
 return {id,officers:0,seats:0,policy:{mode,review:true,margin:c.config.insurer.capital.margin},history:[]};
}
function agreement(s:GameState,id:number){
 const b=s.businesses.cases.find(x=>x.id===id);
 if(!b?.terms.insurer)throw Error('Missing insurer authority');
 return {b,t:b.terms.insurer,route:b.terms.route,partner:b.terms.route.mode==='partner'};
}
const deskOf=(s:GameState,id:number)=>s.entityBooks?.insurers?.find(x=>x.id===id);
const childOf=(s:GameState,id:number)=>s.entityBooks?.children.find(x=>x.scope===id);
/** Policies in force or claims still open: the company stays at work for them, whatever becomes of its authority. It has none before it writes any. */
export const obliged=(h:Close|undefined)=>!!h&&h.stock>0;

/** Why the insurer may not take on policies: its state license, and its statutory capital as its books stand. Its owner's standing is asked for with every other business's (`powers`). */
export function insurerBars(c:Catalog,s:GameState,b:Pick<BusinessCase,'id'|'terms'|'relicensing'>){
 const t=b.terms.insurer;
 if(!t)return [];
 const bars:string[]=[];
 if(t.state!==s.setup.homeState||licenseExpiry(b,s.meta.monthIndex)<=s.meta.monthIndex)bars.push('Insurance license missing or expired');
 if((standingOf(c,s.entityBooks,b.id)?.excess??0)<0)bars.push('Statutory capital under the required minimum. Add capital before an explicit restart');
 return bars;
}
/**
 * What the company's own capital says to an order for its money, or nothing. It is formed with its minimum
 * and its setup; its setup and the fee of an advance may not take it under that minimum; and a dividend
 * leaves the player's own margin over it. A company that has paid its last claim is held to none of it.
 */
export function capitalBar(c:Catalog,s:GameState,b:BusinessCase,o:EntityOrder){
 if(!b.terms.insurer)return '';
 const x=standingOf(c,s.entityBooks,b.id),d=deskOf(s,b.id);
 if(!x||!d)return o.action==='capitalize'&&o.amount>=c.config.insurer.license.surplus+exposure(b.terms.route)?'':'Formed with its minimum surplus and its setup';
 if(!x.required)return '';
 const spent=o.action==='commit'||o.action==='distribute'?o.amount:o.action==='advance'?advanceFee(c,s,o.amount):0;
 return x.surplus-spent>=(o.action==='distribute'?Math.ceil(d.policy.margin*x.required):x.required)||!spent?'':'Statutory capital';
}
/** The fee `settle.ts` charges for an advance of a month. */
const advanceFee=(c:Catalog,s:GameState,amount:number)=>{const q=c.config.authority.books;return roundHalfAway(amount*Number(s.rates[q.benchmark])*q.advanceMonths/YEAR);};
/** The most a parent may put into a company that is winding down: what it owes, or what its capital was short of at the last close. */
export function shortfall(c:Catalog,s:GameState,id:number,month:number){
 return Math.max(deskOf(s,id)?.history.findLast(h=>h.month<month)?.unpaid??0,-(statutoryAt(c,s.entityBooks,id,month-1)?.excess??0));
}

/** Whether a company with nothing pending may be given this order. A conversion or a runoff signed after it in the same month takes nothing from it. */
const acceptable=(s:GameState,d:Desk,o:InsurerOrder)=>d.paid!==undefined&&d.exit===undefined&&o.id===d.id&&o.month===s.meta.monthIndex;
export function submitInsurer(s:GameState,order:InsurerOrder):ValidationResult|null{
 const parsed=insurerOrder.safeParse(order),o=parsed.data,d=o&&deskOf(s,o.id);
 if(!o||!d||d.pending||!s.entityBooks?.insurers||agreement(s,d.id).b.pending||!acceptable(s,d,o))
  return {ok:false,issues:[{control:'insurer',code:'notAllowed'}]};
 s.entityBooks={...s.entityBooks,insurers:s.entityBooks.insurers.map(x=>x===d?{...d,pending:o}:x)};
 return null;
}
const staffOf=(route:BusinessCase['terms']['route'])=>'producers' in route?route.producers:1;
/** Officers, underwriters and claims adjusters. */
export function insurerTeam(c:Catalog,partner:boolean,officers:number,seats:number){
 const [,underwriters,adjusters]=partner?c.config.insurer.team.partner:c.config.insurer.team.own;
 return [officers,underwriters*seats,adjusters*seats] as const;
}
const officersOf=(c:Catalog,partner:boolean)=>(partner?c.config.insurer.team.partner:c.config.insurer.team.own)[0];
/** The month's people, systems and outside review, owed with a policy written or without one; and, once a company winding down has nothing left to do, notice to its people and to its vendor. */
function costOf(c:Catalog,partner:boolean,officers:number,seats:number,review:boolean,live:boolean){
 const q=c.config.insurer,[officer,underwriter,adjuster]=insurerTeam(c,partner,officers,seats),platform=partner?q.platform.partner:q.platform.own;
 const wages=Math.round((officer*q.team.officer+underwriter*q.team.underwriter+adjuster*q.team.adjuster)*c.config.staffing.pay.loading/YEAR);
 const payroll=wages*(live?1:1+c.config.staffing.hiring.severanceMonths);
 return {payroll,cost:payroll+(live?platform+(review?q.review:0):officers?platform*c.config.profit.terminationMonths:0)};
}
export function lockInsurers(c:Catalog,s:GameState){
 const month=s.meta.monthIndex;
 for(const d of s.entityBooks?.insurers??[]){
  if(d.completed!==undefined||d.paid===undefined)continue;
  const {b,route,partner}=agreement(s,d.id),prior=d.history.at(-1),o=d.pending;
  delete d.pending;
  d.policy=o?.policy??d.policy;
  const {policy}=d,review=policy.review||policy.mode==='delegated';
  const finding=!review||!s.compliance.strength.every(x=>x>=c.config.service.compliance)||!!s.incidents.tail||!!prior?.unpaid;
  if(b.status==='effective'&&finding){
   b.status='suspended';log(s,b,'New policies stopped. Resolve the review, compliance or unpaid costs before an explicit restart.',true);
  }
  // The officers a license names are in their posts from the first month. The underwriting teams follow their hiring.
  if(d.exit===undefined)d.officers=officersOf(c,partner);
  if(!d.seats&&b.status==='effective'&&!decisionsOf(s).staffing.hiringFreeze){
   d.hire??=month+(partner?0:c.config.staffing.hiring.producerMonths);
   if(month>=d.hire)d.seats=staffOf(route);
  }
  const {officers,seats}=d,live=d.exit===undefined||obliged(prior);
  const reason=d.exit!==undefined?'runoff':b.status!=='effective'?b.status:!seats?'Hiring':'';
  d.plan={month,policy,...(o?{order:o}:{}),review,finding,reason,officers,seats,...costOf(c,partner,officers,seats,review,live),paid:0,unpaid:0};
  if(!live)d.officers=d.seats=0;
  if(o||policy.mode!==prior?.policy.mode||prior?.reason!==reason)s.changes.push({month,area:'corporate',mode:policy.mode,kind:'action',control:'business.insurer.'+d.id,
   to:(reason?'No new policies: '+reason:'Open for policies')+'. Keeps '+policy.margin+' times its required minimum when it pays a dividend',unit:'text'});
 }
}
/** Paid by the company out of its own cash, never the bank's. What it cannot pay it owes. */
export function costInsurers(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.insurers??[]){
  const p=d.plan,child=childOf(s,d.id);
  if(!p||!child)continue;
  const prior=d.history.at(-1)?.unpaid??0;
  p.paid=Math.min(prior+p.cost,Math.max(0,deskCash(c,s,d)+prior));
  p.unpaid=p.cost+prior-p.paid;
  const items:[string,number][]=[['8110',p.payroll],[c.config.authority.books.expense,p.cost-p.payroll],[c.roles.cash,-p.paid],[c.roles.accruedExpenses,p.paid-p.cost]];
  const lines=items.filter(x=>x[1]);
  if(lines.length)post(c.chart,child.ledger,{period:p.month,phase:'opex',source:'insurer.office',
   lines:lines.map(([code,n])=>(n>0?debit:credit)(code,cents(Math.abs(n)),{line:'business.'+d.id}))});
 }
}
/** 11a, before the month's entity orders: a dividend or an advance finds only what the month has left. */
export function settleInsurers(s:GameState){
 const month=s.meta.monthIndex;
 for(const d of s.entityBooks?.insurers??[]){
  if(d.completed!==undefined)continue;
  const p=d.plan;
  if(p){delete d.plan;d.history.push({...p,stock:0,queue:0});}
  const last=d.history.at(-1);
  // Wound down once nobody is covered, nothing is owed and its people have been paid off. One that was never set up has nothing to wind down.
  if(d.exit!==undefined&&!obliged(last)&&!last?.unpaid&&!(p?.cost??0))d.completed=month;
 }
}
const PLANS={company:'Company action level: under twice its authorized control level. Its plan: add capital, write less or buy cover. Nothing is locked',
 regulatory:'Regulatory action level: under one and a half times its authorized control level. The state may order the plan. Nothing is locked',
 authorized:'Under its required minimum. New policies stop until capital is added and the company restarted'};
/** After the close: a level crossed downward is news, with the plan the state would ask for. */
export function reviewInsurers(c:Catalog,s:GameState,month:number){
 for(const d of s.entityBooks?.insurers??[]){
  const now=statutoryAt(c,s.entityBooks,d.id,month),before=statutoryAt(c,s.entityBooks,d.id,month-1);
  if(!now?.level||LEVELS.indexOf(now.level)<=LEVELS.indexOf(before?.level??''))continue;
  log(s,agreement(s,d.id).b,PLANS[now.level]+'. Surplus '+now.surplus+' cents, required '+now.required+' cents.',now.level==='authorized');
 }
}

const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const whole=(...xs:number[])=>xs.every(n=>Number.isSafeInteger(n)&&n>=0);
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
  const {b,t,route,partner}=agreement(s,d.id),last=d.history.at(-1),staff=staffOf(route),lag=partner?0:c.config.staffing.hiring.producerMonths,end=d.completed??next-1;
  if(d.plan||t.state!==b.jurisdiction||!t.accepted||b.effective===null||!insurerPolicy.safeParse(d.policy).success||!whole(d.officers,d.seats)||
    (d.exit!==undefined)!==(b.status==='runoff')||d.exit!==undefined&&(!whole(d.exit)||d.exit<=child.since||d.exit>=next||d.hire!==undefined)||
    d.completed!==undefined&&(d.exit===undefined||!whole(d.completed)||d.completed<d.exit||d.completed>=next)||
    d.pending&&(!insurerOrder.safeParse(d.pending).success||!acceptable(s,d,d.pending)))return true;
  if(d.paid===undefined){
   if(d.history.length||d.officers||d.seats||d.hire!==undefined||d.pending||child.committed!==null||d.completed!==d.exit||
     !same({...d.policy,mode:''},{...insurerDesk(c,d.id,'manual').policy,mode:''}))return true;
   continue;
  }
  if(!whole(d.paid)||d.paid<=child.since||d.paid>=next||child.committed!==d.paid||!packet&&d.history.length!==end-d.paid||
    d.seats&&d.seats!==staff||d.hire!==undefined&&(!whole(d.hire)||d.hire-lag<=d.paid||d.hire-lag>=next)||
    d.exit!==undefined&&(d.completed!==undefined)!==(!!last&&last.month>=d.exit&&!obliged(last)&&!last.unpaid&&!last.cost))return true;
  const rows=tick?d.history.slice(-2):d.history;
  let standing=rows[0]?.month===d.paid+1?insurerDesk(c,d.id,'manual').policy:undefined;
  for(const [i,h] of rows.entries()){
   // The two closes before it, where this copy of the books has them.
   const m=h.month,at=d.history.length-rows.length+i,prev=d.history[at-1],before=d.history[at-2],out=d.exit!==undefined&&m>=d.exit,given=h.order?.policy,{policy:p,reason:r}=h;
   if(m!==end+i+1-rows.length||!insurerPolicy.safeParse(p).success||h.order&&(!insurerOrder.safeParse(h.order).success||h.order.id!==d.id||h.order.month!==m)||
     !whole(h.officers,h.seats,h.payroll,h.cost,h.paid,h.unpaid)||h.stock||h.queue||h.seats&&h.seats!==staff||
     (given?!same(p,given):standing&&!same({...p,mode:''},{...standing,mode:''})))return true;
   standing=p;
   if(h.review!==(p.review||p.mode==='delegated')||!h.finding&&(!h.review||!!prev?.unpaid)||out!==(r==='runoff')||
     !out&&(!['','suspended','Hiring'].includes(r)||r!=='suspended'&&(h.finding||(r==='Hiring')===!!h.seats)))return true;
   if(d.exit===undefined&&(h.seats?d.hire===undefined||m<d.hire:!!prev?.seats)||d.hire!==undefined&&m===d.hire-lag&&(lag?r!=='Hiring':!h.seats))return true;
   if(m>=(child.ledger.firstPeriod??OPENING_PERIOD)&&Number(periodRecord(child.ledger,m).activity[leafOf(c.chart,'8110')])!==h.payroll)return true;
   if(!prev&&m!==d.paid+1)continue;
   // Paid off in the first month with nothing left to do; nobody is there after it.
   const live=!out||obliged(prev),gone=!live&&!!prev&&prev.month>=Number(d.exit)&&!obliged(before);
   const costs=costOf(c,partner,h.officers,h.seats,h.review,live);
   if((before||m<=d.paid+2)&&(h.officers!==(gone?0:officersOf(c,partner))||gone&&h.seats)||h.cost!==costs.cost||h.payroll!==costs.payroll||h.unpaid!==(prev?.unpaid??0)+h.cost-h.paid)return true;
  }
  if(standing&&!same({...d.policy,mode:''},{...standing,mode:''})||last&&d.policy.mode!==last.policy.mode&&d.policy.mode!==s.settings.modes.staffing)return true;
  const stays=!!last&&(d.exit===undefined||last.month<d.exit||obliged(d.history.at(-2)));
  if(d.officers!==(stays?last.officers:0)||d.seats!==(stays?last.seats:0))return true;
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
