import {found,upheld,type Finding} from './findings';
import {ledgerBalance} from '../bank/bank';
import { interrupted } from '../shocks/interrupted';
import {communityLines,communityOrder,type BusinessCase,type CommunityOrder,type CommunityPolicy,type EntityOrder} from '@denovo/config';
import {leafOf} from '../accounting/coa';
import {credit,debit,periodRecord,post,type Ledger} from '../accounting/ledger';
import type {RiskWeightedItem} from '../bank/capital';
import type {Catalog} from '../bank/catalog';
import {lendingLimits} from '../bank/material';
import {netAssets} from '../bank/measures';
import {taxRate} from '../bank/tax';
import type {CreditFlows} from '../bank/tax-credits';
import {monthIndex} from '../core/ids';
import {cents} from '../core/money';
import {createCalendar,MONTHS_PER_YEAR as YEAR} from '../core/time';
import {workingCopy} from '../corporate/books';
import type {ValidationResult} from '../game/decisions';
import {decisionsOf} from '../game/month/parts';
import type {GameState} from '../game/state';
import {pastRatesOf} from '../macro/rates';
import {past} from '../macro/state';
import type {EntityBooks} from './books';
import {taxLate} from './books';
import {discharged} from './companies';
import {freeCash} from './capital-markets';
import {arrears,carried,choose,committed,cycleOf,due,first,invested,matches,overdue,promised,quietMonth,reserveOf,riskItems,service,settle,share,solicit,
 type Deal,type Evidence,type Holding,type Means,type Offer,type Refusal,type Rules,type Service} from './community-book';
import {isFund,monthOf,type FundRules} from './community-funds';
import {log} from './lifecycle';
import {trustCash} from './securitization';
import {deskCash} from './service';
import {groupStands,safe} from './settle';
import {takenBack} from './who-decides';
import {newWorkBar,DESK_CLOSING,DESK_ENDING,DESK_OVER,DESK_TAKEN,NO_DESK} from './desk-bar';
import {ANOTHER_MONTH,NOT_FILLED_IN,refused} from './refusals';

/**
 * Community development (catalog 37; 12 §4.7; 9.30). A desk lends to community development funds and keeps
 * deposits with community development banks: at the bank, in a corporation of the bank (`cdc`), or in one of the
 * holding company (`cdcCompany`). It answers the offers its last close found, sees losses, interest and repayments
 * in the credit phases, and pays draws and new holdings at 11a out of its owner's own settled cash. What the bank
 * and its subsidiaries hold and have promised stays within 15% of capital and surplus as each holding is signed
 * and again as it is paid for. Nothing is sold if capital falls later, and what was promised is still paid.
 */
interface Plan {
 month:number;seats:number;policy:CommunityPolicy;order?:CommunityOrder;review:boolean;finding:boolean;expires:number;
 payroll:number;cost:number;paid:number;unpaid:number;evidence:Evidence;deals:Deal[];refusals:Refusal[];cycle:number;luck:number[]|null;
 /** Set in the credit phases, from the close before. */work:Service;reserve:number;
}
export interface Close extends Omit<Plan,'work'> {
 work:Omit<Service,'book'>;book:Holding[];provision:number;drawn:number;lent:number;placed:number;invested:number;missed:number;failed:string;means:Means;
 offers:Offer[];stock:number;queue:number;rwa:number;
}
export interface Desk {
 id:number;paid:number;expires:number;seats:number;policy:CommunityPolicy;pending?:CommunityOrder|undefined;plan?:Plan;
 hire?:number;exit?:number;completed?:number;history:Close[];
}
/** What the bank's own books read of its desks: a department's holdings, and the risk weights of those and of its corporations'. */
export interface BankCommunity {
 loans:number;deposits:number;/** Shares of tax credit funds. */funds:number;late:number;/** Behind, and not yet three payments: 30 and 60 days late. */days30:number;days60:number;allowance:number;unfunded:number;/** The same of its corporations: promises alone. */promisedBelow:number;
 chargedOff:number;recovered:number;provision:number;
 items:RiskWeightedItem[];/** What of `items` stands on the balance sheet of a corporation, not of the bank. */below:number;
 holdings:Holding[];
}

export function communityDesk(b:BusinessCase,paid:number,mode:CommunityPolicy['mode']):Desk{
 if(!b.terms.community)throw Error('Missing community development agreement');
 // No bound is presumed: until the player sets them, a policy signs nothing.
 return {id:b.id,paid,expires:b.terms.community.expires,seats:0,policy:{mode,review:true,total:0,each:0,spread:0,loans:true,deposits:true},history:[]};
}
/** Its terms once `mode` decides (`who-decides.ts`): taken back by hand, a review that a department head had put on stays. */
export function handedTo(_c:unknown,_s:unknown,d:Pick<Desk,'policy'|'history'>,mode:CommunityPolicy['mode'],terms?:CommunityPolicy):CommunityPolicy{
 const h=d.history.at(-1),was=terms??h?.policy??d.policy;
 return {...was,mode,...(h&&mode==='manual'&&was.mode!=='manual'?{review:was.review||h.review}:{})};
}
/** What the coming month runs on: the order signed for it, as the hand has it where staffing was taken back this month, or its standing terms. */
const signedTerms=(c:Catalog,s:GameState,d:Desk)=>{const p=d.pending?.policy;return !p?d.policy:p.mode!=='manual'&&takenBack(s)?handedTo(c,s,d,'manual',p):p;};
const rulesOf=(c:Catalog):Rules=>c.config.community;
const fundRules=new WeakMap<Catalog,FundRules>();
/** What a tax credit fund is judged by (17 §2), read once from the config. */
export function fundRulesOf(c:Catalog):FundRules{
 let x=fundRules.get(c);
 if(!x){
  const calendar=createCalendar(c.config.game.startDate);
  fundRules.set(c,x={credits:c.config.taxCredits,year:m=>calendar.year(monthIndex(m)),rate:taxRate(c)});
 }
 return x;
}
/** What the desk holds now: in the middle of a month, once its losses and repayments are in, that. */
export const bookOf=(d:Desk):Holding[]=>d.plan?.work.book??d.history.at(-1)?.book??[];
export const offersOf=(d:Desk):Offer[]=>d.completed===undefined&&d.exit===undefined?d.history.at(-1)?.offers??[]:[];
export function agreement(s:Pick<GameState,'businesses'>,id:number){
 const b=s.businesses.cases.find(x=>x.id===id);
 if(!b?.terms.community)throw Error('Missing community development authority');
 const {route}=b.terms;
 return {b,t:b.terms.community,route,part:route.mode==='partner'?route.bankShare:1};
}
const childOf=(books:EntityBooks|undefined,id:number)=>books?.children.find(x=>x.scope===id);
/** Whose the desk is: the bank's own, a corporation's of the bank, or one's of the holding company. */
export const holderOf=(line:string)=>line===communityLines[0]?'bank' as const:line===communityLines[1]?'bankSub' as const:'parentSub' as const;

/** One register of every community development holding of the group, by kind and holder: what a report, an exam or a tax return reads. */
export function holdingsOf(s:GameState){
 return (s.entityBooks?.communities??[]).flatMap(d=>bookOf(d).map(h=>({desk:d.id,holder:holderOf(agreement(s,d.id).b.terms.line),...h})));
}
/** What the bank's own loans to funds should lose in a year at the odds of the last close, and at plain ones, cents: what its products' figures say of theirs. */
export function lossesExpected(c:Catalog,s:GameState){
 const {failure,severity}=rulesOf(c).loan,paying=(s.bank.community?.holdings??[]).reduce((n,h)=>h.kind==='loan'&&!h.late?n+h.balance:n,0);
 return {now:paying*Math.min(1,failure*(climateAt(c,s,s.meta.monthIndex-1)?.cycle??1))*severity,plain:(s.bank.community?.loans??0)*failure*severity};
}
/** What borrowers of the bank's own desks may still draw, and what they drew on such promises in the last month, cents. An installment the bank owes a tax credit fund is drawn by no borrower. */
export function drawnByFunds(s:GameState){
 const own=(s.entityBooks?.communities??[]).filter(d=>holderOf(agreement(s,d.id).b.terms.line)==='bank');
 return {undrawn:promised((s.bank.community?.holdings??[]).filter(h=>!h.fund)),drawn:own.reduce((n,d)=>{const h=d.history.at(-1);return h?.month===s.meta.monthIndex-1?n+h.drawn:n;},0)};
}
/** What meets the community development level the bank answers for: cash at work in holdings of the bank and its own subsidiaries, less what is written off. Promises count once they are paid out, and nothing of the holding company's. */
export const developmentHeld=(s:GameState)=>holdingsOf(s).reduce((n,h)=>h.holder==='parentSub'?n:n+h.balance,0);

/** Money an order would put into a corporation. */
const paidIn=(o:EntityOrder)=>o.action==='capitalize'||o.action==='advance'?o.amount:0;
/** A corporation's books as they stood at the last close before `month`: what it is worth, its cash over its bills, the tax it owes and what it has borrowed, and its earnings kept. Nothing before its first close. */
function lastClose(c:Catalog,s:Pick<GameState,'entityBooks'>,id:number,month:number){
 const x=childOf(s.entityBooks,id),row=x?.history.find(h=>h.period===month-1);
 if(!x||!row)return;
 const {closing}=periodRecord(x.ledger,month-1),at=(code:string)=>Number(closing[leafOf(c.chart,code)]),{cash,accruedExpenses,accruedInterestPayable}=c.roles;
 return {worth:netAssets(c,closing),free:at(cash)-row.tax.payable+at(accruedExpenses)+at(accruedInterestPayable),kept:0-Number(closing[c.chart.retainedEarnings]),lent:row.order?.action==='advance'?row.order.amount:0};
}
const bookAt=(s:Pick<GameState,'entityBooks'>,id:number,month:number)=>s.entityBooks?.communities?.find(d=>d.id===id)?.history.findLast(h=>h.month<month)?.book??[];
/**
 * What a corporation lacks to pay what it owes and has promised: bills, tax and draws, less its cash, all as they
 * stood at the last close before `month`. The month's own repayments do not change it, so that a sum signed for is
 * the sum that settles. Money comes at 11a, after the month's bills and draws, and is used after the next month's
 * bills: while a bill or a draw waits, those of both months go first, or it would wait for ever. After an exit there
 * is no team to pay, and its owner may bring this much and no more.
 */
export function wanting(c:Catalog,s:GameState,id:number,month:number=s.meta.monthIndex){
 const x=lastClose(c,s,id,month),d=s.entityBooks?.communities?.find(d=>d.id===id);
 if(!x||!d)return 0;
 const {route}=agreement(s,id),book=bookAt(s,id,month),last=d.history.findLast(h=>h.month<month),waits=d.exit===undefined&&(last?.unpaid||last?.missed);
 return Math.max(0,promised(book)-x.free+(waits?2*costOf(c,route.mode==='partner',staffOf(route),true,book,'open').cost:0));
}
/**
 * What counts to the public welfare limit (12 §3, row 37; 10 §15), cents: what the bank holds and has promised,
 * and for each corporation of the bank the larger of the bank's money in it and what it holds and has promised
 * itself, so that no dollar counts twice and no promise is left out. Everything signed counts from its signature.
 * The bank's money is read at the last close with what the month's own order adds, so that the figure an order was
 * signed on is the one it settles on. Capital that only pays what the corporation lacks is no new investment and
 * does not count (`wanting`), but in a month in which anything new is signed or settled, `fresh`: then it counts like
 * any other. `standing` is for a reader between two months: an advance then still stands.
 */
export function welfareCount(c:Catalog,s:GameState,orders:readonly EntityOrder[]=s.entityBooks?.pending??[],standing=false,fresh=takingOn(s)){
 const desks=s.entityBooks?.communities??[],month=s.meta.monthIndex;
 let direct=0,within=0;
 for(const b of s.businesses.cases){
  if(!b.terms.community||holderOf(b.terms.line)==='parentSub')continue;
  const d=desks.find(x=>x.id===b.id),part=agreement(s,b.id).part;
  const held=d?committed(bookOf(d))+(d.plan?.deals??[]).reduce((n,x)=>n+x.amount,0)+(d.pending?.takes??[]).reduce((n,t)=>n+share(rulesOf(c),t.amount,part),0):0;
  if(b.terms.line===communityLines[0]){direct+=held;continue;}
  const x=lastClose(c,s,b.id,month),row=childOf(s.entityBooks,b.id)?.history.at(-1),settled=row?.period===month&&row.order?[row.order]:[];
  const added=[...settled,...orders].reduce((n,o)=>o.id===b.id&&(fresh||!mends(c,s,o))?n+paidIn(o):n,0);
  within+=Math.max(0,(x?.worth??0)+added+(standing?x?.lent??0:0),held);
 }
 return {direct,within,total:direct+within};
}
/** Whether the bank or a corporation of its own takes on a holding this month: ordered, signed at the lock, or settled. */
const takingOn=(s:GameState)=>(s.entityBooks?.communities??[]).some(d=>{
 const h=d.history.at(-1);
 return (d.pending?.takes?.length||d.plan?.deals.length||h?.month===s.meta.monthIndex&&h.deals.length&&!h.failed)&&holderOf(agreement(s,d.id).b.terms.line)!=='parentSub';
});
/** Whether an order only brings a corporation what it lacks. */
const mends=(c:Catalog,s:GameState,o:EntityOrder)=>o.action==='capitalize'&&o.amount<=wanting(c,s,o.id,o.month);
/** 15% of capital and surplus, read as total capital at the last close, as the lending limit reads the same words (05 §4.4). */
export function welfareCap(c:Catalog,total:number){
 if(!(total>0))return 0;
 // In whole cents and basis points: 15% as a binary fraction can land a cent short.
 const bps=Math.round(rulesOf(c).limit*1e4),lots=Math.floor(total/1e4);
 return lots*bps+Math.floor((total-lots*1e4)*bps/1e4);
}
const capOf=(c:Catalog,s:GameState)=>welfareCap(c,s.bank.capital?.totalCapital??0);
/** Whether money for a corporation of the bank would take what counts over the limit. What `mends` it never does. */
export function overWelfareLimit(c:Catalog,s:GameState,orders:readonly EntityOrder[]){
 if(!orders.some(o=>paidIn(o)&&s.businesses.cases.some(b=>b.id===o.id&&b.terms.line===communityLines[1])))return false;
 const before=welfareCount(c,s,[]).total,{total}=welfareCount(c,s,orders);
 return total>capOf(c,s)&&total>before;
}
/** What stops a desk at the next lock: no review, compliance or incidents short of the standard, a bill or a draw waiting, tax past its date, or an agreement run out. */
function findingsOf(c:Catalog,s:GameState,d:Desk,month:number){
 const policy=signedTerms(c,s,d),prior=d.history.findLast(h=>h.month<month);
 return found({review:!(policy.review||policy.mode==='delegated'),compliance:!upheld(s.compliance.strength,c.config.service.compliance),interrupted:interrupted(s, d.id),
  unpaid:prior?.unpaid||taxLate(childOf(s.entityBooks,d.id),month-1)>0,missed:prior?.missed});
}
export const finding=(c:Catalog,s:GameState,d:Desk,month:number=s.meta.monthIndex)=>findingsOf(c,s,d,month).length>0;
const expired=(d:Desk,month:number)=>month>=(d.pending?.renew?.expires??d.expires);
/** Whether an order to restart would last: with any of these it would be suspended again at the same lock. */
export const mayRestart=(c:Catalog,s:GameState,d:Desk)=>!finding(c,s,d)&&!expired(d,s.meta.monthIndex);
/** The same asked of any order signed beside it. */
export function stopsOf(c:Catalog,s:GameState,id:number):Finding[]{
 const d=s.entityBooks?.communities?.find(x=>x.id===id),month=s.meta.monthIndex;
 return !d||d.completed!==undefined?[]:[...findingsOf(c,s,d,month),...found({expired:expired(d,month)})];
}
/** A corporation's cash at the last close over its bills and tax, less a month's full costs, what it has promised and what it is ordered to take on: what surely is still there at 11a. */
function spareCash(c:Catalog,s:GameState,id:number,month:number){
 const x=lastClose(c,s,id,month),d=s.entityBooks?.communities?.find(d=>d.id===id),{route,part}=agreement(s,id),book=bookAt(s,id,month);
 return (x?.free??0)-costOf(c,route.mode==='partner',staffOf(route),true,book,'open').cost-promised(book)-(d?.pending?.takes??[]).reduce((n,t)=>n+share(rulesOf(c),t.amount,part),0);
}
/** The most a corporation may send its owner this month. At work, earnings it has kept and can spare; about to be suspended, suspended or winding down, nothing; wound down, all that its tax leaves. */
export function dividendRoom(c:Catalog,s:GameState,id:number,month:number=s.meta.monthIndex){
 const b=s.businesses.cases.find(x=>x.id===id),x=lastClose(c,s,id,month),d=s.entityBooks?.communities?.find(d=>d.id===id);
 if(!b||!x)return 0;
 if(b.status==='runoff')return d&&!discharged(s,b,monthIndex(month))?0:Math.max(0,x.free);
 if(b.status!=='effective'||b.pending||d&&(finding(c,s,d)||expired(d,month)))return 0;
 return Math.max(0,Math.min(x.kept,d?spareCash(c,s,id,month):x.free));
}
/**
 * Whether an order between a corporation and its owner must be refused as it is signed, because this line's own rules would
 * stop it at 11a. It is read on the last close. A corporation about to be suspended pays and pledges nothing. Capital
 * has no such bar.
 */
export function ownerBar(c:Catalog,s:GameState,o:EntityOrder){
 const b=s.businesses.cases.find(x=>x.id===o.id),child=childOf(s.entityBooks,o.id);
 // Its row of the month is there once orders settle: what was asked at the signature is not asked again.
 if(!b?.terms.community||!child||o.action==='capitalize'||child.history.at(-1)?.period===o.month)return false;
 if(o.action==='distribute')return o.amount>dividendRoom(c,s,o.id,o.month);
 const d=s.entityBooks?.communities?.find(d=>d.id===o.id),free=lastClose(c,s,o.id,o.month)?.free??0;
 if(o.action==='commit')return o.amount>free;
 // What secures an advance is measured as it settles, as in every line.
 return !!d&&(finding(c,s,d)||expired(d,o.month));
}
/** Whether a desk with nothing pending may be given this order. A runoff, conversion or restart signed after it in the same month takes nothing from it. */
export const acceptable=(c:Catalog,s:GameState,d:Desk,o:CommunityOrder)=>communityBar(c,s,d,o)===null;
/** Why it may not, by the first check that fails: a plain sentence, or a word of the engine's that the screens have words for. */
export function communityBar(c:Catalog,s:GameState,d:Desk,o:CommunityOrder):string|null{
 // Without a review the desk is suspended at the lock: no dividend or advance of its own could settle.
 if(o.policy&&!o.policy.review&&o.policy.mode!=='delegated'&&s.entityBooks?.pending?.some(x=>x.id===d.id&&(x.action==='advance'||x.action==='distribute')))return 'Money is to go between it and its owner this month, and without a review it would be stopped first.';
 if(d.completed!==undefined||d.exit!==undefined)return d.completed!==undefined?DESK_OVER:DESK_ENDING;
 if(o.id!==d.id||o.month!==s.meta.monthIndex)return ANOTHER_MONTH;
 const {b,t,part}=agreement(s,d.id),offers=offersOf(d);
 if(o.renew&&o.renew.source!==t.source)return 'An agreement is renewed with the network it is with.';
 if(o.renew&&o.renew.expires<=Math.max(d.expires,o.month))return 'The new agreement has to run longer than the one it has.';
 if(!o.takes)return null;
 if(b.status!=='effective')return newWorkBar(b);
 for(const x of o.takes)if(!matches(offers.find(y=>y.offer===x.offer),x))return 'Offer withdrawn or changed';else if(!share(rulesOf(c),x.amount,part))return 'Below one lot';
 const copy:GameState={...s,entityBooks:{...(s.entityBooks as EntityBooks),communities:(s.entityBooks?.communities??[]).map(x=>x.id===d.id?{...x,pending:o}:x)}};
 return holderOf(b.terms.line)==='parentSub'||welfareCount(c,copy).total<=capOf(c,s)?null:'Public welfare limit';
}
/** Why nothing can be signed for a desk beside what is signed; null where an order may be. */
export const communityTaken=(s:GameState,d:Desk|undefined):string|null=>!d?NO_DESK:d.pending?DESK_TAKEN:agreement(s,d.id).b.pending?DESK_CLOSING:null;
export function submitCommunity(c:Catalog,s:GameState,order:CommunityOrder):ValidationResult|null{
 const parsed=communityOrder.safeParse(order),o=parsed.data,d=s.entityBooks?.communities?.find(x=>x.id===o?.id);
 const why=!o?NOT_FILLED_IN:communityTaken(s,d)??(d?communityBar(c,s,d,o):NO_DESK);
 if(why!==null||!o||!d||!s.entityBooks?.communities)return refused('community',why??NO_DESK);
 s.entityBooks={...s.entityBooks,communities:s.entityBooks.communities.map(x=>x===d?{...d,pending:o}:x)};
 return null;
}

/** An officer and an analyst for each team, or the analyst who stays beside a partner's. */
export function team(q:Rules,partner:boolean,seats:number){return (partner?q.team.partner:q.team.own).map(n=>n*seats);}
/** A month's costs, cents. The team and its systems go at an exit, with severance and notice once; following what is left is then bought outside. */
export function costOf(c:Catalog,partner:boolean,seats:number,review:boolean,opening:readonly Holding[],stage:'open'|'exit'|'after'){
 const q=rulesOf(c),[officer=0,analyst=0]=team(q,partner,seats),wages=Math.round((officer*q.team.officer+analyst*q.team.analyst)*c.config.staffing.pay.loading/YEAR);
 const platform=partner?q.platform.partner:q.platform.own;
 const payroll=stage==='after'?0:wages*(stage==='exit'?1+c.config.staffing.hiring.severanceMonths:1);
 const follow=partner||stage!=='open'?Math.round(carried(opening)*q.service/YEAR):q.monitor*opening.length;
 return {payroll,cost:payroll+follow+(stage==='open'?platform+(review?q.review:0):stage==='exit'?platform*c.config.profit.terminationMonths:0)};
}
/** How far back a month lies in the economy's own history, or nothing where none is kept that far. */
const agoOf=(s:GameState,month:number)=>{const n=s.macro?s.macro.historyFirstMonth+s.macro.historyRows-1-month:0;return s.macro&&(n<0||n>=s.macro.historyRows)?null:n;};
/** The month's rates and the odds of a failure in it, as history still has them. */
export function climateAt(c:Catalog,s:GameState,month:number){
 if(!s.macro)return {rates:s.rates,cycle:1};
 const ago=agoOf(s,month);
 if(ago===null)return null;
 return {rates:ago?pastRatesOf(c.macro,s.macro).at(ago):s.rates,cycle:cycleOf(rulesOf(c),past(c.macro.layout,s.macro,c.macro.layout.at.outputGap,ago))};
}
export const staffOf=(route:BusinessCase['terms']['route'])=>'producers' in route?route.producers:1;
/** How much of a full team new people do, as they learn the market. */
const rampOf=(route:BusinessCase['terms']['route'],paid:number,month:number)=>'rampMonths' in route&&route.rampMonths?Math.min(1,(month-paid)/route.rampMonths):1;
export const slotsOf=(q:Rules,route:BusinessCase['terms']['route'],d:Pick<Desk,'paid'>,month:number,seats:number,held:number)=>
 Math.max(0,Math.min(Math.floor(seats*q.team.closes*rampOf(route,d.paid,month)+1e-9),seats*q.team.span-held));

export function lockCommunity(c:Catalog,s:GameState){
 const month=s.meta.monthIndex,q=rulesOf(c);
 // Two desks of the bank draw on one till: what the first signs for is not there for the second.
 let taken=0;
 for(const d of s.entityBooks?.communities??[]){
  if(d.completed!==undefined)continue;
  const {b,t,route,part}=agreement(s,d.id),prior=d.history.at(-1),o=d.pending,partner=route.mode==='partner',holder=holderOf(b.terms.line),opening=prior?.book??[];
  delete d.pending;
  if(o?.renew)d.expires=o.renew.expires;
  if(o?.policy)d.policy=o.policy;
  const {policy}=d,automatic=policy.mode!=='manual',child=childOf(s.entityBooks,d.id);
  const review=policy.review||automatic&&policy.mode==='delegated';
  const found=finding(c,s,d,month);
  if(b.status==='effective'&&(found||month>=d.expires)){
   b.status='suspended';log(s,b,'Intake suspended. Resolve monitoring, cash and term findings before explicit restart.',true);
  }
  if(!d.seats&&b.status==='effective'&&!decisionsOf(s).staffing.hiringFreeze){
   d.hire??=month+(partner?0:c.config.staffing.hiring.producerMonths);
   if(month>=d.hire){d.seats=staffOf(route);delete d.hire;}
  }
  const seats=d.seats,costs=costOf(c,partner,seats,review,opening,d.exit===undefined?'open':d.exit===month?'exit':'after');
  const offers=offersOf(d),total=s.bank.capital?.totalCapital??0,cap=capOf(c,s),count=welfareCount(c,s,undefined,false,true);
  const wanted=!!o?.takes||automatic&&policy.total>0&&!!offers.length;
  const reason=d.exit!==undefined?'runoff':b.status!=='effective'?b.status:!t.accepted||!t.approved?'Documentation':!seats?'Hiring':
   s.runs.player.months?'Funding interruption':s.enforcement.held?'Supervisory hold':wanted&&!safe(c,s,month)?'Pre-action capital or supervision':'';
  // The room is for something new, so money for bills counts here: what a policy would take gives way to it.
  // A corporation may lend out what the bank has put into it: that counts already.
  const moneyIn=holder==='bankSub'?count.within-welfareCount(c,{...s,businesses:{...s.businesses,cases:s.businesses.cases.filter(x=>x.id!==d.id)}},undefined,false,true).within:0;
  const own=holder==='bankSub'?Math.max(0,cap-count.total)+Math.max(0,moneyIn-committed(opening)):Math.max(0,cap-count.total);
  // Cash its owner is to take home this month is not there to lend.
  const aside=child?(s.entityBooks?.pending??[]).reduce((n,o)=>o.id===d.id&&o.action==='distribute'?n+o.amount:n,0):0;
  const evidence:Evidence={reason,capital:total,room:holder==='parentSub'?null:count.total>cap?0:own,
   each:holder==='parentSub'?null:lendingLimits(c.config.material,total,decisionsOf(s).material).house,total:holder==='parentSub'?Math.max(0,child?netAssets(c,child.ledger.balances):0):cap,
   cash:Math.max(0,wanted&&!reason?child?deskCash(c,s,d)-costs.cost-promised(opening)-aside:freeCash(c,s,d.id)-costs.cost-taken:0),
   slots:reason?0:slotsOf(q,route,d,month,seats,opening.length)};
  const at=climateAt(c,s,month-1),signed=choose(q,{offers,book:opening,order:o,policy,evidence,rates:at?.rates??s.rates,cycle:prior?.cycle??1,part});
  if(!child)taken+=signed.deals.reduce((n,x)=>n+x.amount,0)+costs.cost;
  d.plan={month,seats,policy,...(o?{order:o}:{}),review,finding:found,expires:d.expires,...costs,paid:0,unpaid:0,evidence,...signed,cycle:1,luck:null,
   work:quietMonth(opening),reserve:prior?.reserve??0};
  if(d.exit!==undefined)d.seats=0;
  if(o||signed.deals.length||prior?.evidence.reason!==reason||policy.mode!==prior?.policy.mode||prior?.finding!==found)
   s.changes.push({month,area:'corporate',mode:policy.mode,kind:'action',control:'business.community.'+d.id,
    to:(reason||'Inside the player’s bounds')+'. Signed '+(signed.deals.map(x=>named(x.offer)+' for '+x.amount+' cents ('+x.by+')').join(', ')||'nothing')+
     (signed.refusals.length?'. Left '+signed.refusals.map(x=>x.offer+': '+x.reason).join(', '):''),unit:'text'});
 }
}
/** How a borrower or a fund is called: by its kind and its number, never a name. */
const NAMES={loan:'community development fund ',deposit:'community development bank ',lihtc:'housing tax credit fund ',nmtc:'new markets tax credit fund '};
export const named=(o:Pick<Offer,'kind'|'offer'>)=>NAMES[o.kind]+o.offer;

/** News of the month: how likely failures are, and for each holding whether its borrower fails, from a generator of its own. Nothing is booked before phase 9. */
export function clearCommunity(c:Catalog,s:GameState,draw:(()=>number)|null){
 for(const {plan:p} of s.entityBooks?.communities??[])if(p){
  p.cycle=climateAt(c,s,p.month)?.cycle??1;
  p.luck=draw?p.work.book.map(()=>draw()):null;
 }
}
function journal(c:Catalog,l:Ledger,id:number,month:number){
 return (phase:'feesAndCustomers'|'opex'|'corporate',source:string,items:[string,number][])=>{
  const lines=items.filter(x=>x[1]);
  if(lines.length)post(c.chart,l,{period:month,phase,source:'community.'+source,
   lines:lines.map(([code,n])=>(n>0?debit:credit)(code,cents(Math.abs(n)),{line:'business.'+id}))});
 };
}
/** Phase 9: interest, repayments, failures and the allowance on what was held as the month opened. */
export function bookCommunity(c:Catalog,s:GameState){
 const q=rulesOf(c),{cash,allowance:reserve,provision}=c.roles,{loans,deposits,loanInterest,depositInterest,funds,impairment,amortization}=q.accounts;
 for(const d of s.entityBooks?.communities??[]){
  const p=d.plan;
  if(!p)continue;
  const opening=p.work.book,w=service(q,opening,p.month,p.cycle,p.luck,fundRulesOf(c)),before=p.reserve,after=reserveOf(q,w.book,p.month,p.cycle);
  const j=journal(c,(childOf(s.entityBooks,d.id)??s.bank).ledger,d.id,p.month),phase='feesAndCustomers';
  j(phase,'interest',[[cash,w.loanInterest+w.depositInterest],[loanInterest,-w.loanInterest],[depositInterest,-w.depositInterest]]);
  j(phase,'loan',[[cash,w.principal],[loans,-w.principal]]);
  j(phase,'deposit',[[cash,w.returned],[deposits,-w.returned]]);
  const cost=after-before+w.chargedOff+w.lost-w.recovered;
  j(phase,'provision',[[provision,cost],[reserve,-cost]]);
  j(phase,'chargedOff',[[reserve,w.chargedOff+w.lost],[loans,-w.chargedOff],[deposits,-w.lost]]);
  j(phase,'recovered',[[cash,w.recovered],[reserve,-w.recovered]]);
  j(phase,'impaired',[[impairment,w.impaired],[funds,-w.impaired]]);
  j(phase,'amortized',[[amortization,w.amortized],[funds,-w.amortized]]);
  p.work=w;p.reserve=after;
  const {b}=agreement(s,d.id);
  if(w.failed.length)log(s,b,'Failed: '+w.failed.map(id=>named({offer:id,kind:opening.find(h=>h.id===id)?.kind??'deposit'})).join(', ')+'. Lost on deposits '+w.lost+' cents.'+(w.impaired||w.taken.length?' Tax credit funds: '+w.impaired+' cents written off, '+w.taken.reduce((n,t)=>n+t[1],0)+' cents of credits taken back.':''),true);
 }
 publish(c,s,s.meta.monthIndex);
}
/** What the bank's own funds bring its return in a month that has settled, or nothing where they bring nothing. */
export function creditFlows(s:Pick<GameState,'businesses'|'entityBooks'>,month:number):CreditFlows|undefined{
 const own=(s.entityBooks?.communities??[]).filter(d=>holderOf(agreement(s,d.id).b.terms.line)==='bank').flatMap(d=>{const w=d.history.findLast(h=>h.month===month)?.work;return w?[{id:d.id,w}]:[];}),works=own.map(x=>x.w);
 const sum=(f:(w:Close['work'])=>number)=>works.reduce((n,w)=>n+f(w),0),taken=new Map<number,number>();
 for(const w of works)for(const [y,n] of w.taken)taken.set(y,(taken.get(y)??0)+n);
 const x={earned:sum(w=>w.credits),losses:sum(w=>w.losses),impaired:sum(w=>w.impaired),amortized:sum(w=>w.amortized),taken:[...taken].sort((a,z)=>a[0]-z[0]),
  desks:own.filter(({w})=>w.credits||w.losses||w.taken.length).map(({id,w})=>({id,earned:w.credits,taken:w.taken,losses:w.losses}))};
 return x.earned||x.losses||x.impaired||x.amortized||x.taken.length?x:undefined;
}
/** Tax losses the bank's funds will pass through in the `months` after `month`, as they stand: none twice, and none of a fund not signed. */
export function lossesAhead(c:Catalog,s:GameState,month:number,months:number){
 const {credits}=fundRulesOf(c);
 let total=0;
 for(const h of holdingsOf(s))if(h.fund&&isFund(h.kind)){
  let left=h.fund.losses;
  for(let m=month+1;m<=month+months;m++){const {loss}=monthOf(credits[h.kind],m-h.fund.service+1,0,left);left-=loss;total+=loss;}
 }
 return total;
}
export function costCommunity(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.communities??[]){
  const p=d.plan;
  if(!p)continue;
  const child=childOf(s.entityBooks,d.id),prior=d.history.at(-1)?.unpaid??0;
  p.paid=child?Math.min(prior+p.cost,Math.max(0,deskCash(c,s,d)+prior)):p.cost;
  p.unpaid=p.cost+prior-p.paid;
  journal(c,(child??s.bank).ledger,d.id,p.month)('opex','office',[
   ['8110',p.payroll],[c.config.authority.books.expense,p.cost-p.payroll],[c.roles.cash,-p.paid],[c.roles.accruedExpenses,p.paid-p.cost]]);
 }
}
type Paid=Pick<Close,'drawn'|'lent'|'placed'|'invested'>&{more:number};
function settleBooks(c:Catalog,l:Ledger,id:number,month:number,r:Paid){
 const j=journal(c,l,id,month),{cash,allowance:reserve,provision}=c.roles,{loans,deposits,funds}=rulesOf(c).accounts;
 j('corporate','loan',[[loans,r.drawn+r.lent],[cash,-r.drawn-r.lent]]);
 j('corporate','deposit',[[deposits,r.placed],[cash,-r.placed]]);
 j('corporate','fund',[[funds,r.invested],[cash,-r.invested]]);
 j('corporate','provision',[[provision,r.more],[reserve,-r.more]]);
}
/** The bank's own view of its desks at a point of `month`, afresh from them: every reader of the bank's books takes it from here. */
export function publishedCommunity(c:Catalog,s:GameState,month:number):BankCommunity|undefined{
 const q=rulesOf(c),desks=(s.entityBooks?.communities??[]).map(d=>({d,holder:holderOf(agreement(s,d.id).b.terms.line)})).filter(x=>x.holder!=='parentSub');
 if(!desks.length)return;
 const own=desks.filter(x=>x.holder==='bank').map(x=>x.d),subs=desks.filter(x=>x.holder!=='bank').map(x=>x.d);
 const sum=(ds:Desk[],f:(d:Desk)=>number)=>ds.reduce((n,d)=>n+f(d),0),row=(f:(h:Close)=>number)=>sum(own,d=>{const h=d.history.at(-1);return h?.month===month?f(h):0;});
 const weigh=(d:Desk)=>riskItems(q,bookOf(d),'community:'+d.id,c.config.capital.riskWeights.pastDue);
 return {loans:sum(own,d=>carried(bookOf(d),'loan')),deposits:sum(own,d=>carried(bookOf(d),'deposit')),funds:sum(own,d=>invested(bookOf(d))),late:sum(own,d=>overdue(q,bookOf(d))),
  days30:sum(own,d=>arrears(q,bookOf(d)).days30),days60:sum(own,d=>arrears(q,bookOf(d)).days60),allowance:sum(own,d=>d.plan?.reserve??d.history.at(-1)?.reserve??0),unfunded:sum(own,d=>promised(bookOf(d))),promisedBelow:sum(subs,d=>promised(bookOf(d))),
  chargedOff:row(h=>h.work.chargedOff+h.work.lost),recovered:row(h=>h.work.recovered),provision:row(h=>h.provision),
  items:desks.flatMap(x=>weigh(x.d)),below:sum(subs,d=>carried(bookOf(d))),holdings:own.flatMap(bookOf)};
}
/** The figures of it that a month's close keeps beside the bank's loan products. */
export const communityFigures=(x:BankCommunity)=>({loans:x.loans,deposits:x.deposits,funds:x.funds,late:x.late,days30:x.days30,days60:x.days60,allowance:x.allowance,unfunded:x.unfunded,chargedOff:x.chargedOff,recovered:x.recovered,provision:x.provision});
/** The same figures for any month gone by, from the closes of the desks alone; nothing before the bank or a corporation of its own had a desk. */
export function figuresAt(c:Catalog,s:Pick<GameState,'businesses'|'entityBooks'>,month:number):ReturnType<typeof communityFigures>|undefined{
 const ds=(s.entityBooks?.communities??[]).filter(d=>d.paid<=month).map(d=>({d,holder:holderOf(agreement(s,d.id).b.terms.line)})).filter(x=>x.holder!=='parentSub');
 return ds.length?figuresOf(c,ds.filter(x=>x.holder==='bank').map(x=>x.d),month):undefined;
}
/** The same of every corporation together, the bank's and the holding company's: what a view of the group adds to the bank's own. */
export const corporationFigures=(c:Catalog,s:Pick<GameState,'businesses'|'entityBooks'>,month:number)=>
 figuresOf(c,(s.entityBooks?.communities??[]).filter(d=>holderOf(agreement(s,d.id).b.terms.line)!=='bank'),month);
function figuresOf(c:Catalog,own:readonly Desk[],month:number):ReturnType<typeof communityFigures>{
 const q=rulesOf(c),rows=own.flatMap(d=>d.history.find(h=>h.month===month)??[]),sum=(f:(h:Close)=>number)=>rows.reduce((n,h)=>n+f(h),0);
 return {loans:sum(h=>carried(h.book,'loan')),deposits:sum(h=>carried(h.book,'deposit')),funds:sum(h=>invested(h.book)),late:sum(h=>overdue(q,h.book)),
  days30:sum(h=>arrears(q,h.book).days30),days60:sum(h=>arrears(q,h.book).days60),allowance:sum(h=>h.reserve),unfunded:sum(h=>promised(h.book)),
  chargedOff:sum(h=>h.work.chargedOff+h.work.lost),recovered:sum(h=>h.work.recovered),provision:sum(h=>h.provision)};
}
function publish(c:Catalog,s:GameState,month:number){
 const x=publishedCommunity(c,s,month);
 if(x)s.bank.community=x;
}
/** A corporation of the holding company, by risk, for HC-R: the group's balance sheet knows only the accounts. */
export function childCommunity(c:Catalog,books:EntityBooks|undefined,month:number){
 return (books?.communities??[]).flatMap(d=>books?.children.some(x=>x.scope===d.id&&x.owner===2)?
  riskItems(rulesOf(c),d.history.findLast(h=>h.month===month)?.book??[],'community:'+d.id,c.config.capital.riskWeights.pastDue):[]);
}
/**
 * What the bank's own desks have promised and must pay out within one interval of draws of `month`, cents: each draw and installment that
 * falls due by then, and any that waits. The treasury keeps this much back from what it would invest or lend overnight. A corporation keeps
 * its own.
 */
export const fallingDue=(c:Catalog,s:Pick<GameState,'entityBooks'>,month:number)=>promisedBy(c,s,month+rulesOf(c).loan.interval);
/** The same by the end of a month: what must be paid out by then. */
export function promisedBy(c:Catalog,s:Pick<GameState,'entityBooks'>,month:number){
 const q=rulesOf(c);
 return (s.entityBooks?.communities??[]).filter(d=>!childOf(s.entityBooks,d.id)).reduce((n,d)=>n+bookOf(d).reduce((v,h)=>v+due(q,h,month),0),0);
}
/** What the bank could lend at this point of the month, and the limit of the board's that holds it (`moneyToLend`). */
export type LendingRoom=()=>{readonly capacity:number;readonly held:string|null};
/** What a corporation has promised funds and not yet paid out: no order may take the cash for it. */
export const earmarked=(books:EntityBooks|undefined,id:number)=>{const d=books?.communities?.find(x=>x.id===id);return d?promised(bookOf(d)):0;};
/**
 * 11a. A corporation closes before the month's entity orders and the bank's own desk after them: draws that were
 * promised come first, so that a distribution or an advance has only what is left. What the bank itself has promised
 * counts on the lines its lending counts on (the owner, 25 December 2026): `room` is read where its cash will not do, and
 * the month's funding step borrows for it. New holdings are paid for in cash alone. Returns the next free offer number,
 * which the passes share.
 */
export function settleCommunity(c:Catalog,s:GameState,draw:(()=>number)|null,owner:'subsidiary'|'bank',asked=1,room?:LendingRoom){
 const month=s.meta.monthIndex,q=rulesOf(c),working=(s.entityBooks?.communities??[]).filter(d=>d.seats&&d.exit===undefined);
 for(const d of s.entityBooks?.communities??[]){
  const child=childOf(s.entityBooks,d.id),p=d.plan;
  if((owner==='bank')===!!child||!p)continue;
  const {b}=agreement(s,d.id),holder=holderOf(b.terms.line),{work,...lock}=p,{book:held,...flows}=work;
  const raw=child?deskCash(c,s,d):trustCash(c,s,0).cash,signing=p.deals.length>0;
  // A draw may take the bank's cash after its bills. Where that will not do, what the bank could lend beyond its cash is added.
  const short=!child&&held.reduce((n,h)=>n+due(q,h,month),0)>Math.max(0,raw),lend=short?room?.():undefined,lines=lend?Math.max(0,lend.capacity-ledgerBalance(c,s.bank.ledger,c.roles.cash)):0;
  const base:Means={raw,...(lines?{lines}:{}),free:signing?child?raw:freeCash(c,s,d.id):0,own:!!child,over:signing&&holder!=='parentSub'&&welfareCount(c,s).total>capOf(c,s),stands:true};
  const close=(x:Means)=>{const r=settle(q,held,p.deals,month,x,fundRulesOf(c)),reserve=reserveOf(q,r.book,month,p.cycle);return {...r,reserve,more:reserve-p.reserve};};
  let means=base,r=close(means);
  // A funded pro forma: capital must still stand with the new holdings on the books of whoever holds them.
  if(signing&&!r.failed&&!stands(c,s,d,month,holder,r)){means={...means,stands:false};r=close(means);}
  settleBooks(c,(child??s.bank).ledger,d.id,month,r);
  const {more,...rest}=r,offers=draw&&working.includes(d)?solicit(q,s.rates,month,asked,draw,working.indexOf(d),working.length,holder==='bank'?fundRulesOf(c):undefined):[];
  asked+=offers.length;
  delete d.plan;
  d.history.push({...lock,work:flows,...rest,provision:more+p.reserve-(d.history.at(-1)?.reserve??0)+flows.chargedOff+flows.lost-flows.recovered,means,offers,
   stock:carried(r.book),queue:p.refusals.reduce((n,x)=>n+(x.reason==='Team capacity'?1:0),0),
   rwa:riskItems(q,r.book,'',c.config.capital.riskWeights.pastDue).reduce((n,x)=>n+x.exposure*x.weight,0)});
  const paid=r.drawn+r.invested-(r.failed?0:p.deals.reduce((n,x)=>n+(x.offer.fund?first(x.amount,x.offer.draws):0),0));
  if(lines&&paid>Math.max(0,raw))log(s,b,'Draws of '+paid+' cents paid, '+(paid-Math.max(0,raw))+' of it on the bank’s credit lines.');
  if(r.missed)log(s,b,'Draws of '+r.missed+' cents wait for cash'+(child?'':lend?.held&&lend.held!=='growth'?': the board’s limit on '+(lend.held==='wholesale'?'wholesale funding':'liquid assets')+' leaves too little to borrow':': the bank’s credit lines have too little room for them')+'. Nothing new is taken on before they are paid.',true);
  if(r.failed)log(s,b,'New holdings not taken: '+r.failed+'.',true);
  else if(signing)log(s,b,'Took '+p.deals.map(x=>named(x.offer)).join(', ')+'. Paid out '+(r.lent+r.placed+p.deals.reduce((n,x)=>n+(x.offer.fund?first(x.amount,x.offer.draws):0),0))+' cents.');
  if(d.exit!==undefined&&!r.book.length&&!p.unpaid&&!p.cost)d.completed=month;
 }
 publish(c,s,month);
 return asked;
}
function stands(c:Catalog,s:GameState,d:Desk,month:number,holder:ReturnType<typeof holderOf>,r:Paid&{book:Holding[];reserve:number}){
 const held=(copy:GameState):GameState=>({...copy,entityBooks:{...(copy.entityBooks as EntityBooks),communities:(copy.entityBooks?.communities??[]).map(x=>
  x.id===d.id&&x.plan?{...x,plan:{...x.plan,reserve:r.reserve,deals:[],work:{...x.plan.work,book:r.book}}}:x)}});
 if(holder!=='parentSub'){
  const ledger=workingCopy(s.bank.ledger),copy=held({...s,bank:{...s.bank,ledger}});
  if(holder==='bank')settleBooks(c,ledger,d.id,month,r);
  publish(c,copy,month);
  return safe(c,copy,month);
 }
 return safe(c,s,month)&&groupStands(c,s,month,copy=>{
  const own=childOf(copy.entityBooks,d.id);
  if(own)settleBooks(c,own.ledger,d.id,month,r);
  // Its row of the month, as the group's close will read it: here only the register and the bills matter.
  if(copy.entityBooks)copy.entityBooks.communities=(copy.entityBooks.communities??[]).map(x=>x.id===d.id?{...x,history:[...x.history.filter(h=>h.month<month),{...x.history.at(-1),month,unpaid:d.plan?.unpaid??0,book:r.book} as Close]}:x);
 });
}
/** A desk that is still to settle, as the month finds it: for a trial of the group's capital before it has closed. */
export const awaitingCommunity=(d:Desk,month:number):Desk=>d.plan?{...d,history:[...d.history,{...d.history.at(-1),month,unpaid:d.plan.unpaid,book:d.plan.work.book} as Close]}:d;
