import { INCIDENT, STOPPED, stopReason } from '../shocks/interrupted';
import {atMarket,COMPLIANCE_PROGRAMS,groupConfig,PLATFORMS,servicesMarket,servicesOrder,servicesPolicy,STAFFED_FUNCTIONS,type BusinessCase,type ComplianceProgram,type ServicesMandate,type ServicesOrder,type ServicesPaper,type ServicesPolicy} from '@denovo/config';
import type {EntityOrder} from '@denovo/config';
import {leafOf} from '../accounting/coa';
import {credit,debit,entriesBetween,journalFrom,openPeriod,OPENING_PERIOD,periodRecord,post,type Ledger} from '../accounting/ledger';
import type {Catalog} from '../bank/catalog';
import {totalAssets} from '../bank/measures';
import {cents,roundHalfAway as round} from '../core/money';
import {affiliateRoom,checkCovered,type Covered} from '../corporate/affiliates';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import type {ValidationResult} from '../game/decisions';
import {decisionsOf} from '../game/month/parts';
import type {EngineParts} from '../game/month/parts';
import {COST_PARTS} from '../game/operations';
import {annualPay,rolePay,wageIndexes} from '../game/staffing';
import type {GameState} from '../game/state';
import {emptyBook,raised,REQUEST,spoken,work,type Book,type Draws,type Input,type Request,type Result} from './data-services-book';
import {returnSchedule} from '../bank/tax';
import {monthIndex} from '../core/ids';
import {createCalendar} from '../core/time';
import {taxMoved,type EntityBooks,type Subsidiary} from './books';
import {discharged} from './companies';
import {invalidTax,overdueTax} from './insurer';
import {log} from './lifecycle';
import {isParent,profile} from './powers';
import {parentCatalog} from '../corporate/books';
import {parentCosts} from '../corporate/operations';
import {annualFee,feeDue} from '../corporate/ratings';
import {deskCash} from './service';
import {safe} from './settle';
import {takenBack} from './who-decides';
import {newWorkBar,DESK_CLOSING,DESK_ENDING,DESK_OVER,DESK_TAKEN,NO_DESK} from './desk-bar';
import {ANOTHER_MONTH,NOT_FILLED_IN,refused} from './refusals';

/**
 * Catalog 40 (12 §3; 9.32): a holding company's subsidiary that keeps other banks' books. The player signs
 * each client's contract; the month is worked by `data-services-book.ts` once its news is known, posted on
 * the subsidiary's own books, and paid out of its own cash. What it owes the bank for shared people and
 * platform stands on both books in full and is taken out where they are added up (06 §4.4). The charge
 * recovers what the bank itself pays for them and no more, and what is left unpaid stands only as far as
 * Regulation W and the subsidiary's clients' bills cover it: the bank lends none of its time on credit after that.
 */
export interface Close extends Result {
 month:number;input:Input;order?:ServicesOrder;
 /** Bills of its own and the bank's charge: what this month paid of each, what it left, and what of the charge the bank took back because it was neither paid nor covered. */
 paid:number;settled:number;unpaid:number;owed:number;struck:number;
 stock:number;queue:number;
}
export interface Desk {
 id:number;paid:number;policy:ServicesPolicy;pending?:ServicesOrder|undefined;plan?:{input:Input;order?:ServicesOrder};
 exit?:number;completed?:number;history:Close[];
}
export function servicesDesk(b:BusinessCase,paid:number,mode:ServicesPolicy['mode']):Desk{
 const people='producers' in b.terms.route?b.terms.route.producers:0;
 // No bound is presumed: until the player sets them a policy keeps the team it opened with and rents nothing.
 return {id:b.id,paid,policy:{mode,people,most:people,steps:0},history:[]};
}
/** Its standing terms once this mode decides. Taken back by hand they start from the team in force, the people on their way with it (26 §1: no reset). */
export function handedTo(d:Pick<Desk,'policy'|'history'>,mode:ServicesPolicy['mode'],terms?:ServicesPolicy):ServicesPolicy{
 const h=d.history.at(-1),was=terms??h?.input.policy??d.policy;
 return {...was,mode,...(h&&mode==='manual'&&was.mode!=='manual'?{people:Math.min(h.book.people+h.book.hires.reduce((n,x)=>n+x.people,0),terms?terms.most:Infinity)}:{})};
}
/** What the coming month runs on: the order signed for it, as the hand has it where staffing was taken back this month, or its standing terms. */
const signedTerms=(s:GameState,d:Desk)=>{const p=d.pending?.policy;return !p?d.policy:p.mode!=='manual'&&takenBack(s)?handedTo(d,'manual',p):p;};
export const bookOf=(d:Desk):Book=>d.history.at(-1)?.book??emptyBook();
export const requestsOf=(d:Desk):Request[]=>d.completed===undefined&&d.exit===undefined?d.history.at(-1)?.offers??[]:[];
function agreement(s:GameState,id:number){
 const b=s.businesses.cases.find(x=>x.id===id),t=b?.terms.dataServices;
 if(!b||!t)throw Error('Missing processing agreement');
 return {b,t};
}
const childOf=(s:GameState,id:number)=>{
 const x=s.entityBooks?.children.find(x=>x.scope===id);
 if(!x)throw Error('Missing processing subsidiary');
 return x;
};
const at=(books:EntityBooks|undefined,id:number,month:number)=>books?.dataServices?.find(d=>d.id===id)?.history.findLast(h=>h.month===month);
/** What the subsidiary owes at a month's end besides the bank's advance: clients' deposits, bills of its own and the bank's charge. */
export const servicesOwed=(books:EntityBooks|undefined,id:number,month:number)=>{const h=at(books,id,month);return h?h.held+h.unpaid+h.owed:0;};
/** The bank's charge as both books hold it: earned in a month, less what was taken back, and not yet paid at its end. */
export const servicesCharge=(books:EntityBooks|undefined,id:number,month:number)=>{const h=at(books,id,month);return h?h.charge-h.struck:0;};
export const servicesClaim=(books:EntityBooks|undefined,id:number,month:number)=>at(books,id,month)?.owed??0;
const every=(books:EntityBooks|undefined,f:(id:number)=>number)=>(books?.dataServices??[]).reduce((n,d)=>n+f(d.id),0);
export const servicesCharges=(books:EntityBooks|undefined,month:number)=>every(books,id=>servicesCharge(books,id,month));
export const servicesClaims=(books:EntityBooks|undefined,month:number)=>every(books,id=>servicesClaim(books,id,month));
/** What its clients had been billed and had not paid. */
export const servicesBills=(books:EntityBooks|undefined,id:number,month:number)=>at(books,id,month)?.bills??0;
/** Costs outside payroll, in a month: its own, the bank's charge and bills lost. */
export const servicesExpense=(books:EntityBooks|undefined,id:number,month:number)=>{const h=at(books,id,month);return h?h.cost-pay(h)+h.charge-h.struck+h.lost:0;};
const pay=(h:Pick<Result,'costs'>)=>h.costs.payroll+h.costs.severance;
export function servicesDebts(s:GameState,id:number){
 const h=s.entityBooks?.dataServices?.find(d=>d.id===id)?.history.at(-1);
 return h?h.unpaid+h.owed:0;
}
/** Clients' deposits it holds now: never its own to spend, whatever else is due, its tax included. */
export const servicesHeld=(books:EntityBooks|undefined,id:number)=>books?.dataServices?.find(d=>d.id===id)?.history.at(-1)?.held??0;
/** What was due and unpaid at the close before `month`: its suppliers, the bank and its income tax alike. An order signed for the month is judged by it all through the month. */
function dueBefore(s:GameState,id:number,month:number){
 const h=s.entityBooks?.dataServices?.find(d=>d.id===id)?.history.findLast(h=>h.month<month);
 return h?h.unpaid+h.owed+overdueTax(s,id,month-1):0;
}
const behindBefore=(s:GameState,id:number,month:number)=>dueBefore(s,id,month)>0||!!s.entityBooks?.dataServices?.find(d=>d.id===id)?.history.findLast(h=>h.month<month)?.book.short;
/** Whether it is behind: it owes somebody, or could not pay the bank for its people when last billed. It takes nothing new on until it is not. */
export const servicesBehind=(s:GameState,id:number)=>behindBefore(s,id,s.meta.monthIndex);
/** Money the holding company may pay in: any sum while the company is stopped and behind, and what was due while it winds down. */
export const servicesSupport=(s:GameState,b:BusinessCase,o:EntityOrder)=>o.action==='capitalize'&&!!s.entityBooks?.children.some(x=>x.scope===b.id)&&
 (b.status==='suspended'&&behindBefore(s,b.id,o.month)||b.status==='runoff'&&o.amount<=dueBefore(s,b.id,o.month));
/** Its own cash at the last close: what is over tax, bills, the bank's charge, clients' deposits and an advance. */
function ownCash(c:Catalog,s:GameState,id:number){
 const x=childOf(s,id),{closing}=periodRecord(x.ledger,s.meta.monthIndex-1),of=(code:string)=>Number(closing[leafOf(c.chart,code)]);
 return of(c.roles.cash)-x.tax.payable+of(c.roles.accruedExpenses)+of(c.roles.accruedInterestPayable);
}
/** What the holding company can pay in on an order signed now: its free cash, less its own bills of the month, which are paid before any order. */
export const ownerFree=(c:Catalog,s:GameState)=>Math.max(0,(s.organization.parent?.review?.capacity??0)-ownerBills(c,s));
/** The holding company's own bills of the coming month, or of a later one as they are known now. */
export function ownerBills(c:Catalog,s:GameState,month:number=s.meta.monthIndex){
 const fee=feeDue(s,2,month)?annualFee:0;
 return parentCosts(parentCatalog(c),month,false,fee,s.access.at(-1)).reduce((n,x)=>n+x.amount,0);
}
/** Why an order for its money would come to nothing if it were signed, or nothing. Whether an advance is inside Regulation W is asked as it settles, as for every line; what the month ahead costs, in `servicesConflict`. */
export function servicesOrderBar(c:Catalog,s:GameState,b:BusinessCase,o:EntityOrder){
 if(!b.terms.dataServices)return '';
 const x=s.entityBooks?.children.find(x=>x.scope===b.id),h=s.entityBooks?.dataServices?.find(d=>d.id===b.id)?.history.at(-1);
 if(o.action==='capitalize')return o.amount>ownerFree(c,s)?'Parent cash unavailable':'';
 if(!x)return '';
 if(o.action==='commit')return o.amount>ownCash(c,s,b.id)?'Unfunded commitment':'';
 if(o.action==='distribute')return o.amount>servicesCeiling(c,s,b)?'Over what it may send home':'';
 return servicesBehind(s,b.id)?'Owes its suppliers, the bank or tax':h?.held?'Holds clients’ deposits':'';
}
/** The most it may send home before the month's own costs are known: earnings kept, as far as its cash goes; all its own cash once it has wound down; nothing while it is stopped, behind, or winding down. */
export function servicesCeiling(c:Catalog,s:GameState,b:BusinessCase,ahead=0){
 const x=s.entityBooks?.children.find(x=>x.scope===b.id);
 if(!x||x.since>=s.meta.monthIndex||b.pending)return 0;
 const cash=ownCash(c,s,b.id);
 if(b.status==='runoff')return discharged(s,b,s.meta.monthIndex)?Math.max(0,cash):0;
 return b.status!=='effective'||servicesBehind(s,b.id)?0:Math.max(0,Math.min(-Number(x.ledger.balances[c.chart.retainedEarnings]),cash-ahead));
}
/** A charge left unpaid at a month's end is credit the bank gives an affiliate, and uses up what it may lend to them all (06 §4.4). */
export const servicesCredit=(books:EntityBooks|undefined,month:number):Covered[]=>(books?.dataServices??[]).flatMap(d=>{
 const amount=servicesClaim(books,d.id,month),x=books?.children.find(x=>x.scope===d.id);
 return amount&&x?[{affiliate:x.id,amount,kind:'credit' as const,marketTerms:true,lowQuality:false}]:[];
});
/** How much of `owed` may stand unpaid: inside a tenth of the bank's capital for one affiliate and a fifth for all, and covered at the haircut by the month's own bills to outside clients. A late bill covers nothing. */
export function coverOf(c:Catalog,affiliate:number,capital:number,others:readonly Covered[],h:Pick<Close,'month'|'book'>,owed:number){
 const type=c.config.authority.books.security,value=h.book.clients.reduce((n,x)=>n+x.bills.reduce((m,b)=>m+(b.month===h.month?b.amount:0),0),0);
 const amount=Math.min(owed,affiliateRoom(capital,others,affiliate).remaining,Math.floor(value*100/Math.round(groupConfig.supervision.collateral[type]*100)));
 if(amount>0)checkCovered(capital,others,{affiliate,amount,kind:'credit',marketTerms:true,lowQuality:false,security:{type,value,perfected:true,affiliateIssued:false}});
 return Math.max(0,amount);
}

const paperOf=(x:Request):ServicesPaper=>({client:x.client,accounts:x.accounts,transactions:x.transactions,price:x.price,minimum:x.minimum,term:x.term,notice:x.notice,target:x.target,deposit:x.deposit,approved:true});
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
/** Whether a desk with nothing pending may be given this order. A runoff or a restart signed after it in the same month takes nothing from it. */
const acceptable=(s:GameState,d:Desk,o:ServicesOrder)=>servicesBar(s,d,o)===null;
/** Why it may not, by the first check that fails. */
function servicesBar(s:GameState,d:Desk,o:ServicesOrder):string|null{
 if(d.completed!==undefined||d.exit!==undefined)return d.completed!==undefined?DESK_OVER:DESK_ENDING;
 if(o.id!==d.id||o.month!==s.meta.monthIndex)return ANOTHER_MONTH;
 const {b}=agreement(s,d.id),requests=requestsOf(d);
 if((o.signs||o.step)&&b.status!=='effective')return newWorkBar(b);
 if((o.signs||o.step)&&servicesBehind(s,d.id))return 'Owes its suppliers, the bank or tax';
 if(o.stop?.some(n=>!bookOf(d).clients.some(x=>x.client===n&&x.gone===null&&!x.leaves)))return 'A client named is no longer served, or has its notice already.';
 return o.signs?.some(p=>!requests.some(x=>same(paperOf(x),paperOf({...x,...p}))&&x.client===p.client))?'Offer withdrawn or changed':null;
}
/** What the lock would find if the month began now, with what is signed so far: the month as it will be worked but for its news. */
function foresee(parts:Pick<EngineParts,'catalog'|'markets'>,s:GameState,d:Desk){
 const {b}=agreement(s,d.id),o=d.pending,policy=signedTerms(s,d),input=inputOf(parts,s,d,o,policy,b.pending==='restart'?'effective':b.status==='effective'&&servicesBehind(s,d.id)?'suspended':b.status);
 return {input,month:work(parts.catalog.config,bookOf(d),input)};
}
/** The most the coming month can cost it before a dividend settles, but for an outage nobody knows of yet. */
export function servicesAhead(parts:Pick<EngineParts,'catalog'|'markets'>,s:GameState,d:Desk){
 if(d.completed!==undefined)return 0;
 const {input,month}=foresee(parts,s,d);
 return month.cost+month.refunded+input.charge;
}
/**
 * Whether something signed for the month would come to nothing at the lock or at 11a, by itself or because of what was signed beside it:
 * a contract or a step there is no room, people, capital or cash for; a dividend the month's costs would eat; a loan from the bank beside
 * a contract that brings a deposit. The later of two such orders is refused, whichever it is.
 */
const NOTHING_NEW:Readonly<Record<string,string>>={Hiring:'Its people have not started yet. It can take clients once they have.',[STOPPED]:'What it relies on is down, or the head office is shut. It takes nothing new until that is over.',[INCIDENT]:'An incident at the bank interrupted its work. It takes nothing new until that is over.','Supervisory hold':'The bank’s regulator holds its growth, and that of its group.','Pre-action capital or supervision':'Pre-action capital or supervisory restriction',suspended:'It is stopped. It takes nothing new until it is started again.'};
export function servicesConflict(parts:Pick<EngineParts,'catalog'|'markets'>,s:GameState):ValidationResult|null{
 const refuse=refused;
 // One purse pays for every company of the holding company's in the batch.
 const paid=(s.entityBooks?.pending??[]).filter(e=>e.action==='capitalize'&&isParent(profile(parts.catalog,s.businesses.cases.find(b=>b.id===e.id)?.terms.line??'')));
 if(paid.some(e=>s.businesses.cases.some(b=>b.id===e.id&&b.terms.dataServices))&&paid.reduce((n,e)=>n+e.amount,0)>ownerFree(parts.catalog,s))return refuse('entityOrders','Parent cash unavailable');
 for(const d of s.entityBooks?.dataServices??[]){
  if(d.completed!==undefined)continue;
  const {b}=agreement(s,d.id),o=d.pending,e=s.entityBooks?.pending.find(e=>e.id===d.id);
  if(o?.signs||o?.step){
   const {input,month}=foresee(parts,s,d);
   if(input.reason||month.refusals.length||o.step&&!month.ordered)return refuse('dataServices',input.reason?NOTHING_NEW[input.reason]??'It cannot take anything new this month.':month.refusals[0]?.reason??'The company has too little cash for more room on its platform.');
  }
  if(e?.action==='advance'){
   if(o?.signs?.some(x=>x.deposit))return refuse('dataServices','A contract that brings a deposit cannot be signed in a month the bank lends the company money.');
   // With every client paying on time its own bills are still not covered: it would be behind before the bank is asked.
   const {input,month}=foresee(parts,s,d);
   if(ownCash(parts.catalog,s,d.id)+month.collected+month.fees<month.cost+month.refunded+input.charge)return refuse('entityOrders','The month’s own bills would take more than the company has, and the bank lends nothing to one that is behind.');
  }
  if(e?.action==='distribute'&&e.amount>servicesCeiling(parts.catalog,s,b,servicesAhead(parts,s,d)))return refuse('entityOrders','Over what it may send home');
 }
 return null;
}
/** Why nothing can be signed for a desk beside what is signed; null where an order may be. */
export const servicesTaken=(s:GameState,d:Desk|undefined):string|null=>!d?NO_DESK:d.pending?DESK_TAKEN:agreement(s,d.id).b.pending?DESK_CLOSING:null;
export function submitDataServices(s:GameState,order:ServicesOrder):ValidationResult|null{
 const parsed=servicesOrder.safeParse(order),o=parsed.data,d=s.entityBooks?.dataServices?.find(x=>x.id===o?.id);
 const why=!o?NOT_FILLED_IN:servicesTaken(s,d)??(d?servicesBar(s,d,o):NO_DESK);
 if(why!==null||!o||!d||!s.entityBooks?.dataServices)return refused('dataServices',why??NO_DESK);
 s.entityBooks={...s.entityBooks,dataServices:s.entityBooks.dataServices.map(x=>x===d?{...d,pending:o}:x)};
 return null;
}
export const wageOf=(parts:Pick<EngineParts,'catalog'|'markets'>,s:GameState)=>{
 const {catalog:c,markets}=parts,{staffing,dataServices:q}=c.config;
 return Math.round(rolePay(staffing,q.people.role,totalAssets(c,s.bank.ledger.balances)/100)*s.staff.payIndex*wageIndexes(staffing,markets,s).head*100/YEAR);
};
/** What the launch settles for good: the least team, how far it has found its feet, who follows it, and what a hired team's platform costs to open (a team that is built paid for it as it was committed to). */
function launchOf(c:Catalog,b:BusinessCase,paid:number,month:number,prices:number){
 const r=b.terms.route,q=c.config.dataServices;
 return {least:'producers' in r?r.producers:0,ramp:'rampMonths' in r?Math.min(1,(month-paid)/r.rampMonths):1,
  portable:r.mode==='liftout'?Math.floor(r.portableClients*(1-r.attrition)*(1-r.disputeRisk)):0,
  launch:r.mode==='liftout'&&month===paid+1?round(q.platform.launch*prices):0};
}
/** What the bank last paid for what it shares: its operations and technology people, how many there are, and the monthly fees of its core and digital platforms. */
export function sharedCosts(parts:Pick<EngineParts,'catalog'|'markets'>,s:GameState){
 const {catalog:c,markets}=parts,q=c.config.dataServices.affiliate,at=q.functions.map(f=>STAFFED_FUNCTIONS.indexOf(f)),year=annualPay(c,s,wageIndexes(c.config.staffing,markets,s)).byFunction;
 return {people:at.reduce((n,k)=>n+Number(s.staff.headcount[k]),0),pay:Math.floor(at.reduce((n,k)=>n+Number(year[k]),0)*100/YEAR),platform:PLATFORMS.filter(p=>q.platforms.includes(p)).reduce((n,p)=>n+Number(s.operations.month[COST_PARTS.indexOf(p)]),0)};
}
/** The price level an order signed for this month was given at; null where the economy's record no longer goes back so far. */
function pricesAt(c:Catalog,s:GameState,month:number){
 const {macro:m}=s,{layout}=c.macro,row=m?month-1-m.historyFirstMonth:0;
 if(month>=openPeriod(s.bank.ledger))return s.staff.prices;
 return !m?1:row<0||row>=m.historyRows?null:Number(m.history[row*layout.count+layout.at.consumerPriceIndex])/s.bank.fees.priceReference;
}
/** Whether its agreement was signed at the market's price of that month. One signed before the record begins was judged as it was signed. */
export function offMarket(c:Catalog,s:GameState,b:BusinessCase){
 const t=b.terms.dataServices,prices=t?pricesAt(c,s,b.signed):null;
 return !!t&&prices!==null&&!atMarket(c.config.dataServices,t,prices);
}
/**
 * The month's charge, a recovery of those two costs, `months` after the signing. Time is billed at the highest of the market's
 * price of the month, the quote at opening prices raised as the agreement is (after many years well over the market's), and what a person
 * costs the bank, and never over the signed price: for no more people than agreed or than the bank has, and no more in all than it pays them. The platform at the signed price, and
 * no more than its fees. Prices are raised for each full year since the agreement was signed: one renewed late has kept up.
 */
export function shareOf(c:Catalog,t:ServicesMandate,months:number,cost:ReturnType<typeof sharedCosts>,prices:number){
 const q=c.config.dataServices,up=(v:number)=>raised(q,v,months),each=cost.people>0?cost.pay/cost.people:0,price=Math.min(up(t.person),Math.max(up(q.affiliate.person),servicesMarket(q,prices).person,each));
 const people=Math.min(cost.pay,Math.floor(Math.min(t.people,cost.people)*price));
 return {people,platform:Math.min(cost.platform,up(t.platform)),charge:people+Math.min(cost.platform,up(t.platform)),lent:Math.floor(1000*people/price)/1000};
}
/** The bank lends nothing in a month the desk opens owing anybody, nor after one it could not pay for until it has the cash for the next. Its people are then back at their own work. */
const lendable=(b:Book)=>b.open&&!b.unpaid&&!b.charge;
/** What the desk knows as the month opens: whether it may take anything on, the cash there is for it, and the month's prices. */
function inputOf(parts:Pick<EngineParts,'catalog'|'markets'>,s:GameState,d:Desk,o:ServicesOrder|undefined,policy:ServicesPolicy,status:BusinessCase['status']):Input{
 const c=parts.catalog,q=c.config.dataServices,month=s.meta.monthIndex,{b,t}=agreement(s,d.id),opening=bookOf(d),runoff=d.exit!==undefined;
 const papers=(o?.signs??[]).flatMap(p=>requestsOf(d).filter(x=>x.client===p.client)),people=opening.people+opening.hires.reduce((n,h)=>n+(h.due<=month?h.people:0),0);
 // Capital is tried on copies only in a month that may take something on.
 const {mode}=policy,held=opening.steps+opening.building.length,wants=papers.length>0||!!o?.step||mode!=='manual'&&held<policy.steps&&spoken(q,opening.clients,month)>=q.automation[mode]*held*q.platform.accounts;
 const reason=runoff?'runoff':status!=='effective'?status:!people?'Hiring':stopReason(s,d.id)??(s.enforcement.held?'Supervisory hold':wants&&!safe(c,s,month)?'Pre-action capital or supervision':'');
 const wage=wageOf(parts,s),{prices}=s.staff,launch=launchOf(c,b,d.paid,month,prices);
 const run=round(prices*(q.platform.monthly+opening.steps*q.platform.step))+round(wage*people)+launch.launch,cash=deskCash(c,s,d)-run,share=shareOf(c,t,month-b.signed,sharedCosts(parts,s),prices);
 const {charge,lent}=lendable(opening)&&(!opening.short||cash>=share.charge)?share:{charge:0,lent:0};
 return {month,policy,reason,cash:Math.max(0,cash-charge),first:month===d.paid+1,runoff,freeze:!!decisionsOf(s).staffing.hiringFreeze,
  papers,step:!!o?.step,stop:o?.stop??[],...launch,wage,prices,stress:0,charge,lent,draws:null};
}
export function lockDataServices(parts:Pick<EngineParts,'catalog'|'markets'>,s:GameState){
 const c=parts.catalog,month=s.meta.monthIndex;
 for(const d of s.entityBooks?.dataServices??[]){
  if(d.completed!==undefined)continue;
  const {b}=agreement(s,d.id),o=d.pending,last=d.history.at(-1);
  delete d.pending;
  if(o?.policy)d.policy=o.policy;
  const owing=servicesBehind(s,d.id);
  if(b.status==='effective'&&owing){
   b.status='suspended';log(s,b,'Intake suspended. '+(dueBefore(s,d.id,month)?'Pay what is owed, tax included,':'It could not pay the bank for its people: give it the cash for a month')+' before an explicit restart.',true);
  }
  if(b.status==='effective')warn(c,s,b);
  const input=inputOf(parts,s,d,o,d.policy,b.status),{papers,reason}=input;
  d.plan={input,...(o?{order:o}:{})};
  if(o||last?.input.reason!==reason||last?.input.policy.mode!==d.policy.mode)
   s.changes.push({month,area:'corporate',mode:o?.signs||o?.step||o?.stop?'manual':d.policy.mode,kind:'action',control:'business.processing.'+d.id,
    to:(reason||'Open to clients')+(o?.signs?'. Contracts sent for clients '+papers.map(x=>x.client).join(', '):'')+(o?.stop?'. Notice to clients '+o.stop.join(', '):''),unit:'text'});
 }
}
/** The bank's compliance programs under the line, weakest first: a warning, never a bar. */
export const weakPrograms=(c:Catalog,s:GameState)=>COMPLIANCE_PROGRAMS.map((id,k)=>({id,strength:Number(s.compliance.strength[k])})).filter(x=>x.strength<c.config.service.compliance).sort((a,b)=>a.strength-b.strength);
export const weakness=(c:Catalog)=>'New clients may still be signed. Examiners rate the bank’s management by its weakest program, at each exam report one under '+Math.round(c.config.compliance.penalties.below*100)+'% draws a civil money penalty '+Math.round(c.config.compliance.penalties.odds*100)+' times in a hundred, and a finding left past due can bring a hold on the bank, which stops new clients here.';
const NAMES:Record<ComplianceProgram,string>={bsaAml:'BSA and anti-money laundering',consumer:'Consumer compliance',itCyber:'Technology and cyber risk',thirdParty:'Third-party risk',privacy:'Privacy'};
const WARNING='Control warning. ';
/** Told as a program falls under the line and as they are all back over it, not each month between. */
function warn(c:Catalog,s:GameState,b:BusinessCase){
 const weak=weakPrograms(c,s),told=s.businesses.events.findLast(e=>e.id===b.id&&e.message.includes(WARNING))?.message.includes(' stands at ')??false;
 if(weak[0]&&!told)log(s,b,WARNING+NAMES[weak[0].id]+' stands at '+Math.floor(weak[0].strength*100)+'% of what its work calls for, under '+Math.round(c.config.service.compliance*100)+'%. '+weakness(c));
 if(!weak.length&&told)log(s,b,WARNING+'The bank’s compliance programs are all back over the line.');
}
export type Sources={requests:()=>number;slips:()=>number;outage:()=>number;clients:()=>number;late:()=>number};
/** The month's news is known: its clients' requests, conversions, outages, notices and payments. `down`: a platform it shares with the bank failed this month, which is its outage of the month in place of its own draw. The close is worked and kept; what it pays waits for its costs. */
export function clearDataServices(c:Catalog,s:GameState,stress:number,draw:Sources|null,down=false){
 const q=c.config.dataServices;
 for(const d of s.entityBooks?.dataServices??[]){
  if(!d.plan)continue;
  const {input,order}=d.plan,opening=bookOf(d),n=opening.clients.length+input.papers.length,times=<T>(k:number,f:()=>T)=>Array.from({length:k},f);
  delete d.plan;
  input.stress=stress;
  if(draw)input.draws={requests:times((q.flow.draws+input.portable)*REQUEST,draw.requests),slips:times(n,draw.slips),outage:[draw.outage(),draw.outage()],clients:times(n,()=>[draw.clients(),draw.clients()] as [number,number]),late:times(n,draw.late)} satisfies Draws;
  if(down&&input.draws)input.draws.outage[0]=0;
  const r=work(c.config,opening,input),before=d.history.at(-1),{b}=agreement(s,d.id);
  const h:Close={...r,month:input.month,input,...(order?{order}:{}),paid:0,settled:0,unpaid:opening.unpaid,owed:opening.charge,struck:0,stock:r.accounts,queue:r.queue};
  d.history.push(h);
  tell(s,b,d,h,before);
 }
}
const WORDS:Record<string,string>={outage:'gave notice after an outage',service:'gave notice for work left undone',term:'does not renew',recession:'gave notice in the downturn',failure:'failed, bills lost',stopped:'was given notice',exit:'was given notice as the business closes',cancelled:'conversion given up, deposit refunded',live:'is live, conversion cost',lost:'bill lost',slip:'conversion slipped a month'};
function tell(s:GameState,b:BusinessCase,d:Desk,h:Close,before:Close|undefined){
 const parts=[...h.signs.map(x=>'Client bank '+x.client+' signed for '+x.accounts+' accounts'),...h.refusals.map(x=>'Client bank '+x.client+' refused: '+x.reason),
  ...h.news.map(x=>'Client bank '+x.client+' '+WORDS[x.cause]+(x.amount?' '+x.amount+' cents':''))];
 if(h.hours)parts.push('Outage of '+h.hours+' hours, credits '+h.credit+' cents, repair '+h.costs.repair);
 if(h.queue&&h.queue!==before?.queue)parts.push(h.queue+' accounts waited for '+(h.limit===h.carry?'people':'platform'));
 const grew=h.book.people+h.book.hires.reduce((n,x)=>n+x.people,0),had=before?before.book.people+before.book.hires.reduce((n,x)=>n+x.people,0):0;
 if(h.ordered||h.cuts||grew!==had){
  const why=h.cuts?'fewer accounts than people':h.queue?'work waiting':'accounts live or close to it';
  s.changes.push({month:h.month,area:'corporate',mode:h.ordered&&h.by==='order'?'manual':d.policy.mode,kind:'action',control:'business.processing.'+d.id+'.capacity',
   to:(h.ordered?'Platform step ordered'+(h.by==='order'?'':', platform nearly spoken for')+'. ':'')+(h.cuts||grew!==had?'People '+had+' → '+grew+', '+why:''),unit:'text'});
 }
 if(parts.length)log(s,b,parts.join('. '),!!h.hours||h.news.some(x=>x.cause==='failure'||x.cause==='lost'));
}
function journal(c:Catalog,l:Ledger,id:number,month:number){
 return (phase:'feesAndCustomers'|'opex'|'corporate',source:string,items:[string,number][])=>{
  const lines=items.filter(x=>x[1]);
  if(lines.length)post(c.chart,l,{period:month,phase,source:'processing.'+source,lines:lines.map(([code,n])=>(n>0?debit:credit)(code,cents(Math.abs(n)),{line:'business.'+id}))});
 };
}
/** Bills and credits, deposits and collections. Nothing a client pays is a deposit of the bank's. */
export function billDataServices(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.dataServices??[]){
  const h=d.history.at(-1);
  if(!h||h.month!==s.meta.monthIndex||d.completed!==undefined)continue;
  const {investment:owed,pickup:income,expense}=c.config.authority.books,{cash,accruedExpenses:held}=c.roles,j=journal(c,childOf(s,d.id).ledger,d.id,h.month);
  j('feesAndCustomers','bill',[[owed,h.gross],[income,-h.gross]]);
  j('feesAndCustomers','credit',[[income,h.credit],[owed,-h.credit]]);
  j('feesAndCustomers','deposit',[[cash,h.received],[held,-h.received]]);
  j('feesAndCustomers','applied',[[held,h.applied],[owed,-h.applied]]);
  j('feesAndCustomers','collection',[[cash,h.collected],[owed,-h.collected]]);
  j('feesAndCustomers','termination',[[cash,h.fees],[income,-h.fees]]);
  j('feesAndCustomers','lost',[[expense,h.lost],[owed,-h.lost]]);
 }
}
/** The month's costs, and the bank's charge on both books. Outside bills and refunds are paid at once from the subsidiary's own cash, clients' deposits left alone. */
export function costDataServices(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.dataServices??[]){
  const h=d.history.at(-1);
  if(!h||h.month!==s.meta.monthIndex||d.completed!==undefined)continue;
  const {investment,pickup,expense}=c.config.authority.books,{cash,accruedExpenses:owed}=c.roles,l=childOf(s,d.id).ledger,j=journal(c,l,d.id,h.month);
  // What it still owes from before, and refunds, are among its accrued bills already. A deposit was kept apart and goes back whole; suppliers have what is its own.
  const due=h.book.unpaid+h.cost,free=deskCash(c,s,d)+h.book.unpaid+h.book.charge;
  h.paid=h.refunded+Math.min(due,Math.max(0,free));h.unpaid=due+h.refunded-h.paid;h.owed=h.book.charge+h.charge;
  j('opex','costs',[['8110',pay(h)],[expense,h.cost-pay(h)],[owed,-h.cost]]);
  j('opex','paid',[[owed,h.paid],[cash,-h.paid]]);
  j('opex','charge',[[expense,h.charge],[owed,-h.charge]]);
  journal(c,s.bank.ledger,d.id,h.month)('opex','charge',[[investment,h.charge],[pickup,-h.charge]]);
 }
}
/** 11a, before any entity order: the bank is paid what the subsidiary has left. New capital comes after, and never pays the month that ran short. */
export function settleDataServices(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.dataServices??[]){
  const h=d.history.at(-1);
  if(!h||h.month!==s.meta.monthIndex||d.completed!==undefined)continue;
  const {cash,accruedExpenses}=c.roles,{investment,pickup,expense}=c.config.authority.books,{b}=agreement(s,d.id);
  h.settled=Math.min(h.owed,Math.max(0,deskCash(c,s,d)+h.owed));h.owed-=h.settled;
  journal(c,childOf(s,d.id).ledger,d.id,h.month)('corporate','settled',[[accruedExpenses,h.settled],[cash,-h.settled]]);
  journal(c,s.bank.ledger,d.id,h.month)('corporate','settled',[[cash,h.settled],[investment,-h.settled]]);
  // What is left may stand only as covered credit. The rest comes back off both books, as a bank reverses interest it accrued and was not paid.
  h.struck=h.owed-coverOf(c,childOf(s,d.id).id,s.bank.capital?.totalCapital??0,[...(s.organization.parent?.affiliates??[]),...servicesCredit(s.entityBooks,h.month).filter(x=>x.affiliate!==childOf(s,d.id).id)],h,h.owed);h.owed-=h.struck;
  journal(c,childOf(s,d.id).ledger,d.id,h.month)('corporate','struck',[[accruedExpenses,h.struck],[expense,-h.struck]]);
  journal(c,s.bank.ledger,d.id,h.month)('corporate','struck',[[pickup,h.struck],[investment,-h.struck]]);
  h.book.unpaid=h.unpaid;h.book.charge=h.owed;h.book.short=h.struck>0||h.book.short&&!h.charge;
  if(h.unpaid||h.owed||h.struck)log(s,b,'Bills unpaid '+h.unpaid+' cents, owed to the bank '+h.owed+(h.struck?', taken back by the bank '+h.struck+' neither paid nor covered':'')+'. No new clients, and no more of the bank’s people, until it can pay.',true);
  if(d.exit!==undefined&&!h.book.open&&!h.book.clients.length&&!h.unpaid&&!h.owed){
   d.completed=h.month;log(s,b,'Service duties discharged, no sale proceeds');
  }
 }
}

const whole=(...xs:number[])=>xs.every(n=>Number.isSafeInteger(n)&&n>=0),unit=(xs:readonly number[])=>xs.every(x=>x>=0&&x<1);
const recordOf=(l:Ledger,m:number)=>l.periods[m-(l.firstPeriod??OPENING_PERIOD)];
const REASONS=['suspended','Hiring',STOPPED,INCIDENT,'Supervisory hold','Pre-action capital or supervision'];
// Nothing is kept beyond these: a field the engine did not write is refused.
const only=(o:object,keys:readonly string[])=>Object.keys(o).every(k=>keys.includes(k));
const DESK=['id','paid','policy','pending','exit','completed','history'],CLOSE=['month','input','order','paid','settled','struck','unpaid','owed','stock','queue'],DRAWS=['requests','slips','outage','clients','late'],
 INPUT=['month','policy','reason','cash','first','runoff','freeze','papers','step','stop','least','ramp','portable','launch','wage','prices','stress','charge','lent','draws'];
/** The most a month's charge can have been: the signed prices, and what the bank paid all its people and its vendors of data processing the month before. */
function mostOf(c:Catalog,s:GameState,t:ServicesMandate,month:number,months:number){
 const q=c.config.dataServices,close=recordOf(s.bank.ledger,month-1),line=(id:string)=>Number(close?.activity[leafOf(c.chart,c.config.opex.lines.find(l=>l.id===id)?.account??'')]);
 const signed=Math.floor(t.people*raised(q,t.person,months))+raised(q,t.platform,months);
 return close?Math.min(signed,line(c.config.staffing.line)+line(c.config.operations.lines.platforms)):signed;
}
/** What the desk knew when it locked, as far as the close, the one before it and its own books still say it. */
function invalidInput(c:Catalog,s:GameState,d:Desk,h:Close,prev:Close|undefined,known:boolean){
 const {b,t}=agreement(s,d.id),{input:i,order:o,month}=h,out=d.exit!==undefined&&month>=d.exit,q=c.config.dataServices,n=(prev?.book.clients.length??0)+i.papers.length,x=i.draws;
 const launch=launchOf(c,b,d.paid,month,i.prices),opening=prev?.book??emptyBook(),people=opening.people+opening.hires.reduce((v,p)=>v+(p.due<=month?p.people:0),0);
 if(!only(i,INPUT)||x&&!only(x,DRAWS)||i.month!==month||i.runoff!==out||i.first!==(month===d.paid+1)||!servicesPolicy.safeParse(i.policy).success||!whole(i.cash,i.wage,i.charge)||!(i.lent>=0&&i.lent<=t.people&&Math.round(i.lent*1000)/1000===i.lent)||!(i.prices>0&&Number.isFinite(i.prices))||!(i.stress>=0&&i.stress<1)||
   typeof i.freeze!=='boolean'||out!==(i.reason==='runoff')||!out&&i.reason!==''&&!REASONS.includes(i.reason)||
   Object.entries(launch).some(([k,v])=>i[k as keyof typeof launch]!==v)||o&&(!servicesOrder.safeParse(o).success||o.id!==d.id||o.month!==month)||
   i.step!==!!o?.step||!same(i.stop,o?.stop??[])||i.papers.length!==(o?.signs?.length??0)||o?.policy&&!same(i.policy,o.policy))return true;
 if(!known)return false;
 const standing=prev?.input.policy??servicesDesk(b,d.paid,'manual').policy;
 if(!out&&(opening.unpaid||opening.charge||opening.short?i.reason!=='suspended':!people?!['suspended','Hiring'].includes(i.reason):i.reason==='Hiring')||!o?.policy&&!same(i.policy,handedTo({policy:standing,history:prev?[prev]:[]},i.policy.mode))||
   (lendable(opening)&&(i.charge||opening.short)?i.charge>mostOf(c,s,t,month,month-b.signed):lendable(opening)||i.charge!==0||i.lent!==0)||(i.lent>0)>(i.charge>0)||o?.signs?.some((p,k)=>!same(paperOf(i.papers[k] as Request),p)||!prev?.offers.some(r=>same(r,i.papers[k])))||
   o?.stop?.some(v=>!opening.clients.some(z=>z.client===v&&z.gone===null&&!z.leaves))||
   x&&(x.requests.length!==(q.flow.draws+i.portable)*REQUEST||x.slips.length!==n||x.clients.length!==n||x.late.length!==n||x.outage.length!==2||x.clients.some(y=>y.length!==2)||!unit([...x.requests,...x.slips,...x.late,...x.outage,...x.clients.flat()])))return true;
 // The cash it had for new work, from its own last close.
 const child=childOf(s,d.id),close=recordOf(child.ledger,month-1),row=child.history.find(r=>r.period===month-1);
 if(!close||!row)return false;
 const of=(code:string)=>Number(close.closing[leafOf(c.chart,code)]),{cash,accruedExpenses,accruedInterestPayable}=c.roles;
 const run=round(i.prices*(q.platform.monthly+opening.steps*q.platform.step))+round(i.wage*people)+i.charge+i.launch;
 return i.cash!==Math.max(0,of(cash)-row.tax.payable+of(accruedExpenses)+of(accruedInterestPayable)-run);
}
/**
 * Whether the return of a kept month says what none of its can: it has no forecast to release its reserve on, and no bonds to cost a carry or a
 * premium. The income of the years looked back on is the sum of their returns, taken at a quarter's end once there are so many and kept until the next.
 */
function unsupported(c:Catalog,x:Subsidiary,k:number){
 const n=c.config.tax.valuationAllowance.lookbackMonths,row=x.history[k];
 if(!row)return true;
 const {period:m,tax:t}=row,quarter=createCalendar(c.config.game.startDate).isQuarterEnd(monthIndex(m)),young=m-x.since+1<n;
 const trailing=young?null:!quarter?x.history[k-1]?.tax.trailing:k+1>=n?x.history.slice(k+1-n,k+1).reduce((v,r)=>v+r.tax.federal.base,0):undefined;
 return !t.reserved||!!t.carry||!!t.premium||[t.federal,t.state].some(y=>!!y.supportedLoss||!!y.supportedTiming||y.forecast!==null)||trailing!==undefined&&t.trailing!==trailing;
}
/**
 * Its tax record as the next month starts from it: every figure is its last return's, or at a year's end that return rolled into the new year.
 * What it owes and what is to come back are the shared rule's (`taxMoved`). The rate alone is not kept there: it is worked out again before it is used.
 */
function invalidReturn(c:Catalog,x:Subsidiary,month:number){
 const end=x.history.at(-1),t=x.tax,first=!end||end.period!==month;
 if(first)return true;
 const calendar=createCalendar(c.config.game.startDate),yearEnd=calendar.isYearEnd(monthIndex(month)),now=returnSchedule(t),was=end.tax,rolled=(key:'federal'|'state')=>yearEnd?{...was[key],opening:was[key].loss,ytd:0,used:0,current:0,unpaid:now[key].unpaid}:was[key];
 // It lends nothing, so nothing of its result waits for tax, and its reserve against losses to come is whole.
 return taxMoved(x,yearEnd)||t.ytdCurrentTax!==now.federal.current+now.state.current||!!t.allowanceForLoansAtLastStep||!!t.recognizedLoss||!!t.recognizedTiming||!same({...now,federal:0,state:0,limits:0},{...was,federal:0,state:0,limits:0})||(['federal','state'] as const).some(key=>!same({...now[key],...(yearEnd?{used:0}:{})},rolled(key)));
}
/** What the month posted on one of the two books, by source. */
function posted(c:Catalog,l:Ledger,id:number,month:number){
 const out=new Map<string,Map<string,number>>();
 for(const e of entriesBetween(l,month,month))if(e.source.startsWith('processing.'))for(const y of e.lines)if(y.dims?.line==='business.'+id){
  const m=out.get(e.source)??new Map<string,number>(),code=c.chart.leaves[y.account]?.code??'';
  out.set(e.source,m.set(code,(m.get(code)??0)+y.amount));
 }
 return out;
}
/** Every close is worked again from its inputs and tied to both books. A bounded packet starts at its first row. */
export function invalidDataServices(c:Catalog,s:GameState,packet:boolean,tick:boolean){
 const ds=s.entityBooks?.dataServices;
 if(!ds)return false;
 const next=openPeriod(s.bank.ledger),{cash,accruedExpenses}=c.roles,{investment,pickup,expense}=c.config.authority.books,leaf=(code:string)=>leafOf(c.chart,code);
 if(!ds.length||new Set(ds.map(x=>x.id)).size!==ds.length)return true;
 for(const d of ds){
  const b=s.businesses.cases.find(x=>x.id===d.id),child=s.entityBooks?.children.find(x=>x.scope===d.id),last=d.history.at(-1);
  if(!b?.terms.dataServices||!child||!only(d,DESK)||b.effective===null||d.paid<=b.effective||d.paid>=next||child.committed!==d.paid||!servicesPolicy.safeParse(d.policy).success||
    (d.exit!==undefined)!==(b.status==='runoff')||d.exit!==undefined&&(!whole(d.exit)||d.exit<=d.paid||d.exit>=next)||
    !packet&&d.history.length!==(d.completed??next-1)-d.paid||packet&&!d.history.length&&d.paid!==next-1&&d.completed===undefined||
    d.pending&&(!servicesOrder.safeParse(d.pending).success||!acceptable(s,d,d.pending))||
    invalidReturn(c,child,next-1)||
    child.history.some((_,k)=>(!tick||k===child.history.length-1)&&unsupported(c,child,k))||
    // Its tax, month by month, as an insurer's and a title company's is: it waits only where nothing but clients' deposits was left.
    invalidTax(c,child,{history:[]},tick,month=>at(s.entityBooks,d.id,month)?.held??0))return true;
  const done=!!last&&d.exit!==undefined&&last.month>=d.exit&&!last.book.open&&!last.book.clients.length&&!last.unpaid&&!last.owed;
  if(last&&(d.completed!==undefined)!==done||d.completed!==undefined&&(!last||d.completed!==last.month))return true;
  if(last&&!same(d.policy,handedTo(d,d.policy.mode)))return true;
  const rows=tick?d.history.slice(-2):d.history;
  for(const [k,h] of rows.entries()){
   const m=h.month,prev=rows[k-1],known=!!prev||m===d.paid+1,opening=prev?.book??emptyBook();
   if(m!==(d.completed??next-1)+k+1-rows.length)return true;
   if(tick&&rows.length===2&&!k)continue;
   if(!whole(h.paid,h.settled,h.unpaid,h.owed,h.struck)||h.stock!==h.accounts||invalidInput(c,s,d,h,prev,known))return true;
   if(h.volume.opening+h.volume.arrived+h.volume.grown-h.volume.departed!==h.accounts||h.book.unpaid!==h.unpaid||h.book.charge!==h.owed)return true;
   if(known){
    const r=work(c.config,opening,h.input);
    r.book.unpaid=h.unpaid;r.book.charge=h.owed;r.book.short=h.struck>0||opening.short&&!h.charge;
    if(!only(h,[...CLOSE,...Object.keys(r)])||Object.entries(r).some(([key,v])=>!same(v,h[key as keyof Result]))||h.paid+h.unpaid!==opening.unpaid+h.refunded+h.cost||h.settled+h.owed+h.struck!==opening.charge+h.charge)return true;
   }
   // What stands unpaid is what the bank's capital and the clients' bills covered that month, to the cent.
   const capital=packet?undefined:s.closes[m-1]?.bank.capital.totalCapital;
   if((h.owed||h.struck)&&capital!==undefined&&h.owed!==coverOf(c,child.id,capital,servicesCredit(s.entityBooks,m).filter(x=>x.affiliate!==child.id),h,h.owed+h.struck))return true;
   const close=recordOf(child.ledger,m);
   if(!close)continue;
   const paid=pay(h);
   if(-Number(close.closing[leaf(accruedExpenses)])<h.held+h.unpaid+h.owed||close.closing[leaf(investment)]!==h.bills||close.activity[leaf(pickup)]!==h.credit-h.gross-h.fees||close.activity[leaf('8110')]!==paid)return true;
   if(m<journalFrom(child.ledger)||m<journalFrom(s.bank.ledger))continue;
   const own=posted(c,child.ledger,d.id,m),bank=posted(c,s.bank.ledger,d.id,m);
   const legs=(...xs:[string,[string,number][]][])=>xs.map(([source,ys]):[string,[string,number][]]=>['processing.'+source,ys.filter(y=>y[1])]).filter(x=>x[1].length);
   const fits=(got:Map<string,Map<string,number>>,want:[string,[string,number][]][])=>got.size===want.length&&want.every(([source,ys])=>{const g=got.get(source);return !!g&&g.size===ys.length&&ys.every(([code,n])=>g.get(code)===n);});
   if(!fits(own,legs(['bill',[[investment,h.gross],[pickup,-h.gross]]],['credit',[[pickup,h.credit],[investment,-h.credit]]],['deposit',[[cash,h.received],[accruedExpenses,-h.received]]],
     ['applied',[[accruedExpenses,h.applied],[investment,-h.applied]]],['collection',[[cash,h.collected],[investment,-h.collected]]],['termination',[[cash,h.fees],[pickup,-h.fees]]],['lost',[[expense,h.lost],[investment,-h.lost]]],
     ['costs',[['8110',paid],[expense,h.cost-paid],[accruedExpenses,-h.cost]]],['paid',[[accruedExpenses,h.paid],[cash,-h.paid]]],['charge',[[expense,h.charge],[accruedExpenses,-h.charge]]],['settled',[[accruedExpenses,h.settled],[cash,-h.settled]]],['struck',[[accruedExpenses,h.struck],[expense,-h.struck]]]))||
     !fits(bank,legs(['charge',[[investment,h.charge],[pickup,-h.charge]]],['settled',[[cash,h.settled],[investment,-h.settled]]],['struck',[[pickup,h.struck],[investment,-h.struck]]])))return true;
  }
 }
 return false;
}
