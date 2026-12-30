import {found,upheld,type Finding} from './findings';
import { interrupted } from '../shocks/interrupted';
import {CLOSING_PRICES,titleCompanyOrder,titleCompanyPolicy,type BusinessCase,type ClosingPrice,type EntityOrder,type TitleCompanyOrder,type TitleCompanyPolicy} from '@denovo/config';
import {leafOf} from '../accounting/coa';
import {credit,debit,OPENING_PERIOD,openPeriod,periodRecord,post,type Ledger} from '../accounting/ledger';
import type {Catalog} from '../bank/catalog';
import {cents} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import {businessOdds,filingCents} from '../game/applications';
import {restrictionsOf} from '../game/enforcement';
import type {ValidationResult} from '../game/decisions';
import {decisionsOf} from '../game/month/parts';
import type {GameState} from '../game/state';
import type {MarketModel} from '../markets/model';
import {discharged} from './companies';
import {licenseExpiry} from './agency';
import type {EntityBooks,Subsidiary} from './books';
import {busyWith,invalidTax,NOT_SET_UP,OVER,overdueTax,PENDING} from './insurer';
import {answer,drawErrors,earn,emptyBook,lateOf,moveFiles,openFiles,partnerPart,reserveOf,sum,type Book,type Flow} from './title-company-book';
import {log} from './lifecycle';
import {ANOTHER_MONTH,firstOf,NOT_FILLED_IN,refused} from './refusals';
import {deskCash} from './service';
import {decided,laid,wrongOwn,type Own} from './own-terms';
import {takenBack} from './who-decides';

/**
 * A company that closes the bank's own home loans (catalog 38; 9.31). A holding company owns it for closings alone;
 * a financial holding company may own one that also sells an outside title insurer's policies. It takes files from
 * the bank's own applications and closes each with its loan: no loan, application or customer comes of it, and
 * nothing passes between it and the bank. The lock plans its people, price and licenses on what is already known;
 * the month's files follow the bank's lending; its own cash pays mistakes first and bills after.
 */
interface Plan {
 month:number;policy:TitleCompanyPolicy;order?:TitleCompanyOrder;review:boolean;finding:boolean;reason:string;
 seats:number;/** Closers let go this month. */severed:number;/** Whether it still has files to see through, or takes new ones. */live:boolean;ending:boolean;
 price:ClosingPrice;room:number;places:Place[];/** States whose files it could take. */states:string[];licensed:number;/** What the bank had on its way when the company opened. */before:number;
 payroll:number;fixed:number;filing:number;
 /** By hand, the player's own of the terms that go on as a rule had them (`who-decides.ts`). */own?:Own;
 /** Whether hiring was frozen at the lock, and the hire or layoff under way after it. */frozen:boolean;change?:Move;
}
/** Closers on their way in or out: how many there will be, and the month. A hire a freeze has held past its month comes once the freeze ends. */
interface Move {target:number;due:number}
/** Where the bank's home loans are, by state. */
export interface Place {state:string;share:number}
/** The license of one more state than the home one. */
export interface License {state:string;filed:number;due:number;odds:number|null;granted:boolean|null;expires:number|null}
type Done=ReturnType<typeof work>;
/** `stock` counts open files, `queue` files that went elsewhere for want of people. */
export interface Close extends Plan,Done {cost:number;paid:number;unpaid:number;stock:number;queue:number}
export interface Desk {
 id:number;paid:number;seats:number;policy:TitleCompanyPolicy;pending?:TitleCompanyOrder|undefined;change?:Move;
 /** The same, from the month's opening to its lock. */own?:Own;
 plan?:Plan&{done?:Done};exit?:number;completed?:number;licenses:License[];places:Place[];book:Book;history:Close[];
}
export function titleCompanyDesk(b:BusinessCase,paid:number,mode:TitleCompanyPolicy['mode'],places:Place[]):Desk{
 return {id:b.id,paid,seats:0,policy:{mode,review:true,price:'standard',closers:staffOf(b.terms.route),share:1},licenses:[],places,book:emptyBook(),history:[]};
}
/** Its terms once `mode` decides (`who-decides.ts`). Taken back by hand it keeps the closers in force, with the move under way, a price that a rule had raised and the file reviews a department head had put on; given to a rule, it has the player's own again. */
export function handedTo(_c:unknown,_s:unknown,d:Pick<Desk,'policy'|'history'>,mode:TitleCompanyPolicy['mode'],terms?:TitleCompanyPolicy):TitleCompanyPolicy{
 const h=d.history.at(-1),was=h?.policy??d.policy;
 return decided(mode,m=>!h||m!=='manual'||was.mode==='manual'?{...laid(was,m==='manual'?undefined:h?.own),mode:m}:{...was,mode:m,review:was.review||h.review,price:h.price,
  // A layoff that its cash has held up is no longer under way: the hand decides on it.
  closers:Math.min(was.closers,Math.max(1,h.change&&(h.change.target>h.seats||h.change.due>h.month)?h.change.target:h.seats))},terms);
}
/** What the coming month runs on: the order signed for it, as the hand has it where staffing was taken back this month, or its standing terms. */
const signedTerms=(s:GameState,d:Desk)=>{const p=d.pending?.policy;return !p?d.policy:p.mode!=='manual'&&takenBack(s)?handedTo(null,s,d,'manual',p):p;};
const staffOf=(route:BusinessCase['terms']['route'])=>'producers' in route?route.producers:1;
function agreement(s:GameState,id:number){
 const b=s.businesses.cases.find(x=>x.id===id);
 if(!b?.terms.titleCompany)throw Error('Missing title company authority');
 return {b,t:b.terms.titleCompany,route:b.terms.route,partner:b.terms.route.mode==='partner',sells:!!b.terms.titleCompany.insurer};
}
const deskOf=(s:Pick<GameState,'entityBooks'>,id:number)=>s.entityBooks?.titleCompanies?.find(x=>x.id===id);
const childOf=(s:GameState,id:number)=>s.entityBooks?.children.find(x=>x.scope===id);
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);

/** What the company owes at a close beside its unpaid bills: mistakes not yet paid, and premiums taken in for the title insurer. */
export const keptFor=(books:EntityBooks|undefined,id:number,month:number)=>{
 const h=books?.titleCompanies?.find(d=>d.id===id)?.history.findLast(h=>h.month===month);
 return h?reserveOf(h.book)+h.held:0;
};
/** Everything it owes at a close, as it stands on its books beside an advance. */
export const owedAt=(books:EntityBooks|undefined,id:number,month:number)=>keptFor(books,id,month)+(books?.titleCompanies?.find(d=>d.id===id)?.history.findLast(h=>h.month===month)?.unpaid??0);
/** Premiums it holds for the title insurer now: never its own to spend, whatever else is due. */
export const insurersMoney=(books:EntityBooks|undefined,id:number)=>{const d=books?.titleCompanies?.find(d=>d.id===id);return d?.plan?.done?.held??d?.book.held??0;};
/** What was due and unpaid at the last close, bills, mistakes and income tax alike: the most a holding company may pay in while the company winds down. */
export function dueOf(s:GameState,id:number,month:number){
 const h=deskOf(s,id)?.history.findLast(h=>h.month<month);
 return h?h.unpaid+lateOf(h.book,h.month)+overdueTax(s,id,month-1):0;
}

/** Why the company may not open files: its home state's license. Its owner's standing is asked for with every other business's (`powers`). */
export function titleCompanyBars(s:GameState,b:Pick<BusinessCase,'id'|'terms'|'relicensing'>){
 const t=b.terms.titleCompany;
 return t&&(t.state!==s.setup.homeState||licenseExpiry(b,s.meta.monthIndex)<=s.meta.monthIndex)?['Title license missing or expired']:[];
}
/** Where the bank's home loans are, or its offices while it has none. A game in no county market has all in the home state. */
export function placesOf(markets:Pick<MarketModel,'assets'|'loanMarkets'>|null|undefined,c:Catalog,s:GameState):Place[]{
 const home=s.setup.homeState,guest=s.franchise,table=markets?.assets.states?.states;
 if(!markets||!guest||!table||!s.markets)return [{state:home,share:1}];
 const products=c.config.titleCompany.products,at=markets.loanMarkets.findIndex(m=>m.products.some(p=>products.includes(p))),M=markets.loanMarkets.length;
 const named=(k:number)=>table[markets.assets.geo.counties[guest.counties[k]??-1]?.state??-1]?.abbr??home;
 const weigh=(f:(k:number)=>number)=>{
  const by=new Map<string,number>([[home,0]]);
  guest.counties.forEach((_,k)=>by.set(named(k),(by.get(named(k))??0)+f(k)));
  return [...by].sort((a,b)=>a[0]<b[0]?-1:1);
 };
 let rows=weigh(k=>at<0?0:Math.max(0,Number(guest.loans[k*M+at]))),total=sum(rows.map(r=>r[1]));
 if(!(total>0)){rows=weigh(k=>Number(guest.branches[k])+Number(guest.limited[k])+Number(guest.loanOffices[k]));total=sum(rows.map(r=>r[1]));}
 return total>0?rows.map(([state,n])=>({state,share:n/total})):[{state:home,share:1}];
}
/** At the month's end, for the next lock. A forecast carries no counties and keeps what it was given. */
export function placeTitleCompanies(markets:Pick<MarketModel,'assets'|'loanMarkets'>|null,c:Catalog,s:GameState){
 if(s.franchise&&!s.markets)return;
 for(const d of s.entityBooks?.titleCompanies??[])if(d.completed===undefined)d.places=placesOf(markets,c,s);
}
/** A save whose company works in other places than its bank has was not made in this game. A territory is a place like any state: its counties are in the markets, and its license is asked for in the same way. */
export function elsewhere(markets:Pick<MarketModel,'assets'|'loanMarkets'>|null,c:Catalog,s:GameState){
 return !!s.entityBooks?.titleCompanies?.some(d=>d.completed===undefined&&!same(d.places,placesOf(markets,c,s)));
}

const rowsOf=(c:Catalog,xs:ArrayLike<number>,p:number)=>{let n=0;for(let t=0;t<c.tiers;t++)n+=Number(xs[p*c.tiers+t]);return n;};
const homeLoans=(c:Catalog)=>c.config.titleCompany.products.map(id=>c.loans.findIndex(p=>p.id===id));
/** The bank's first-lien home loans that are approved and still to close. */
export function onTheWay(c:Catalog,s:GameState){
 let n=0;
 for(const p of homeLoans(c))for(let at=p*c.tiers*c.pipelineSlots;at<(p+1)*c.tiers*c.pipelineSlots;at++)n+=Number(s.bank.loans.pipeline.volume[at]);
 return n;
}
/** The part of a mortgage desk's applications that refinance, as that desk recorded them. */
const refiOf=(h:{refiDemand:number;purchaseDemand:number})=>h.refiDemand/(h.refiDemand+h.purchaseDemand||1);
/**
 * What the bank's own first-lien home loans did in the month, read from its books and changing nothing there. A loan
 * a partner made, or one bought closed, had its closing elsewhere and is left out. Kept, sold or sourced by the
 * holding company's office, a loan counts once, when the bank closes it.
 */
export function flowOf(c:Catalog,s:GameState,month:number):Flow{
 const {loans}=s.bank,{month:sales}=loans.sales,lots:Flow['lots']=[],q=c.config.mortgage,usual=q.refi/(q.refi+q.purchase);
 let closed=0,retail=0;
 for(const p of homeLoans(c)){
  const taken=rowsOf(c,loans.booked,p);
  const office=s.mortgages?.find(d=>s.businesses.cases.find(b=>b.id===d.id)?.terms.mortgage?.product===c.loans[p]?.id&&d.history.at(-1)?.month===month&&(d.history.at(-1)?.locked||d.history.at(-1)?.bought)),h=office?.history.at(-1);
  if(h?.locked)lots.push({channel:h.channel,amount:taken,refi:refiOf(h)});
  else retail+=taken;
  closed+=Number(loans.flows.originated[p])+Number(sales.made[p])-Number(sales.partnerLent[p])-(h?.bought??0);
 }
 if(retail)lots.push({channel:'retail',amount:retail,refi:usual});
 return {lots,closed,left:onTheWay(c,s)};
}

const CLOSING='It is winding down: it finishes the files it has open, and takes no other order.';
/** Why nothing at all can be signed for it beside what is signed already; null where an order may be. */
export function taken(s:GameState,d:Desk|undefined){
 return !d?NOT_SET_UP:d.completed!==undefined?OVER:d.exit!==undefined?CLOSING:d.pending?PENDING:busyWith(s,agreement(s,d.id).b);
}
/** Why it may not file for the license of this state, by the first check that fails; null where it may. */
export function licenseBar(c:Catalog,s:GameState,d:Desk,state:string|undefined,signing=true){
 const {b}=agreement(s,d.id),month=s.meta.monthIndex,q=c.config.titleCompany,last=d.licenses.findLast(x=>x.state===state);
 return firstOf([
  [()=>signing&&b.status!=='effective','It is stopped, and files for no license until it is started again.'],
  [()=>state===b.jurisdiction,'It opened on this state’s license. Once that runs out, a new one is filed for by an order of its own.'],
  [()=>!d.places.some(p=>p.state===state),'The bank has no office and no home loan in that state.'],
  [()=>last?.granted===null,'A license is filed for there already, and its answer is still to come.'],
  [()=>last?.granted&&Number(last.expires)>month+q.state.months+1,'Its license there still runs. It may be filed for again shortly before it ends.'],
  [()=>last?.granted===false&&month<last.due+c.config.applications.reapplyMonths,'That state refused it a license not long ago, and hears nothing new from it yet.'],
  [()=>signing&&deskCash(c,s,d)<stateFee(c,month),'Its own cash does not reach the fee of the filing.'],
 ]);
}
/** Why a company with nothing pending may not be given this order; null where it may. A runoff or a conversion signed after it takes nothing from it. */
function against(c:Catalog,s:GameState,d:Desk,o:TitleCompanyOrder,signing=true){
 const {route}=agreement(s,d.id);
 return firstOf([
  [()=>d.completed!==undefined,OVER],
  [()=>d.exit!==undefined,CLOSING],
  [()=>o.id!==d.id||o.month!==s.meta.monthIndex,ANOTHER_MONTH],
  [()=>o.policy&&o.policy.closers>staffOf(route),'It has room for no more closers than were signed for as it was launched.'],
 ])??(o.policy?null:licenseBar(c,s,d,o.license,signing));
}
const acceptable=(c:Catalog,s:GameState,d:Desk,o:TitleCompanyOrder,signing=true)=>against(c,s,d,o,signing)===null;
export function submitTitleCompany(c:Catalog,s:GameState,order:TitleCompanyOrder):ValidationResult|null{
 const parsed=titleCompanyOrder.safeParse(order),o=parsed.data,d=o&&deskOf(s,o.id),why=!o?NOT_FILLED_IN:taken(s,d)??(d?against(c,s,d,o):null);
 if(why!==null||!o||!d||!s.entityBooks?.titleCompanies)return refused('titleCompany',why??NOT_SET_UP);
 s.entityBooks={...s.entityBooks,titleCompanies:s.entityBooks.titleCompanies.map(x=>x===d?{...d,pending:o}:x)};
 return null;
}

/** What a month left before tax. */
export const resultOf=(h:Pick<Close,'income'|'incurred'|'cost'>)=>h.income-h.incurred-h.cost;
/** The price in force: by hand the player's; by a rule a step dearer after a losing quarter, and for a department head two after a losing half-year. Never under the player's. */
export function priceOf(c:Catalog,p:TitleCompanyPolicy,history:readonly Close[]):ClosingPrice{
 const q=c.config.titleCompany.rule,lost=(n:number)=>{const xs=history.slice(-n);return xs.length===n&&xs.every(h=>!h.reason)&&sum(xs.map(resultOf))<0;};
 const steps=p.mode==='manual'?0:p.mode==='delegated'&&lost(q.longer)?2:lost(q.months)?1:0;
 return CLOSING_PRICES[Math.min(CLOSING_PRICES.length-1,CLOSING_PRICES.indexOf(p.price)+steps)]??p.price;
}
/** Closers wanted: by hand the player's number; by a rule what the last months' files call for, on average, or at their busiest for a department head. Never over the player's. While the company is stopped nobody is hired: by hand those over the player's number go, by a rule all but one. */
export function closersOf(c:Catalog,p:TitleCompanyPolicy,seats:number,history:readonly Close[],stopped=false){
 if(stopped)return Math.min(seats,p.closers,p.mode==='manual'?seats:1);
 const q=c.config.titleCompany,rows=history.slice(-q.rule.months).filter(h=>!h.reason);
 if(p.mode==='manual')return p.closers;
 if(rows.length<q.rule.months)return Math.min(p.closers,Math.max(1,seats));
 const asked=rows.map(h=>sum(h.opened)+h.outside),need=p.mode==='delegated'?Math.max(...asked):sum(asked)/asked.length;
 return Math.min(p.closers,Math.max(1,Math.ceil(need/q.files)));
}
/** Closers after the month's lock. People follow with their lags; a partner's office is there at once. A freeze plans no hire and holds one that is due until it ends, as for the other lines; it stops nobody from leaving. */
function staffed(c:Catalog,partner:boolean,month:number,seats:number,before:Move|undefined,wanted:number,frozen:boolean,/** The most whose severance its cash covers. */most=Infinity):{seats:number;severed:number;change?:Move}{
 const {hiring}=c.config.staffing,old=before?.target===wanted?before:undefined;
 if(wanted===seats)return {seats,severed:0};
 if(wanted>seats&&frozen&&!partner)return {seats,severed:0,...(old?{change:old}:{})};
 const change=old??{target:wanted,due:month+(partner?0:wanted<seats?hiring.staffMonths:hiring.producerMonths)};
 if(month<change.due)return {seats,severed:0,change};
 const severed=Math.min(most,Math.max(0,seats-wanted));
 // Those a rule cannot pay off yet stay until it can.
 return wanted<seats-severed?{seats:seats-severed,severed,change}:{seats:wanted,severed};
}
/** The month's people, systems and file audits. When the last file is done its people and its vendor are paid off, once. */
function standing(c:Catalog,partner:boolean,x:Pick<Plan,'seats'|'severed'|'live'|'ending'|'review'>){
 const q=c.config.titleCompany,each=Math.round(q.salary*c.config.staffing.pay.loading/YEAR),notice=c.config.staffing.hiring.severanceMonths,platform=partner?q.platform.partner:q.platform.own;
 return {payroll:partner?0:each*((x.live||x.ending?x.seats:0)+notice*(x.severed+(x.ending?x.seats:0))),
  fixed:x.live?platform+(x.review?q.review:0):x.ending?platform*c.config.profit.terminationMonths:0};
}
/** What filing for a license in another state costs in a month, cents: at its prices, as every filing does (item 169). */
export const stateFee=(c:Catalog,month:number):number=>filingCents(c,[c.config.titleCompany.state.filing/100],month)[0]??0;
/**
 * The most closers a rule may let go in a month: as many as the company's own cash at the last close covers, with their notice, beside
 * the month's other people, its systems, a license it files for and a search for every file it has room for. By hand, and once
 * it closes, they go as told.
 */
function payable(c:Catalog,x:{cash:number;seats:number;fixed:number;filing:number;ramp:number}){
 const q=c.config.titleCompany,each=Math.round(q.salary*c.config.staffing.pay.loading/YEAR),notice=c.config.staffing.hiring.severanceMonths;
 return notice<=1?Infinity:Math.max(0,Math.floor((x.cash-each*x.seats-x.fixed-x.filing-Math.floor(x.seats*q.files*x.ramp)*q.search)/(each*(notice-1))));
}
const working=(xs:readonly License[],month:number)=>xs.filter(x=>x.granted&&month>=x.due&&month<Number(x.expires)).map(x=>x.state);
/** Closers the month asks for: as they are in a runoff, a partner's one office while it is open, and otherwise what the terms call for. */
const wantedOf=(c:Catalog,partner:boolean,p:TitleCompanyPolicy,seats:number,history:readonly Close[],out:boolean,stopped:boolean)=>out||partner&&stopped?seats:partner?1:closersOf(c,p,seats,history,stopped);
const reviewed=(p:TitleCompanyPolicy)=>p.review||p.mode==='delegated';
/** Whether the lock stops new files: no file reviews, a weak compliance program, an incident, or something due and unpaid. */
const findingsOf=(c:Catalog,s:GameState,d:Desk,p:TitleCompanyPolicy)=>found({review:!reviewed(p),compliance:!upheld(s.compliance.strength,c.config.service.compliance),interrupted:interrupted(s, d.id),unpaid:dueOf(s,d.id,s.meta.monthIndex)>0});
const stops=(c:Catalog,s:GameState,d:Desk,p:TitleCompanyPolicy)=>findingsOf(c,s,d,p).length>0;
/** The same asked as an order is signed, with the terms signed beside it: a company it is true of is stopped by the month's lock, before any money moves. */
export function stopsOf(c:Catalog,s:GameState,id:number):Finding[]{
 const d=deskOf(s,id);
 return !d||d.completed!==undefined?[]:findingsOf(c,s,d,signedTerms(s,d));
}
export const wouldStop=(c:Catalog,s:GameState,id:number)=>stopsOf(c,s,id).length>0;
/** The most the month ahead can cost it before a dividend settles, but for mistakes nobody knows of yet: its people with a move that falls due, its systems and audits, the fee of a license signed for, and a search for every file it has room for. */
function ahead(c:Catalog,s:GameState,d:Desk){
 const {route,partner}=agreement(s,d.id),q=c.config.titleCompany,month=s.meta.monthIndex,h=d.history.at(-1),now=h?.live?h.seats:0;
 const seats=h?.change&&h.change.due<=month?h.change.target:now,ramp='rampMonths' in route?Math.min(1,(month-d.paid)/route.rampMonths):1;
 const {payroll,fixed}=standing(c,partner,{seats,severed:Math.max(0,now-seats),live:true,ending:false,review:true});
 return payroll+fixed+(d.pending?.license?stateFee(c,month):0)+(partner?0:Math.floor(seats*q.files*ramp)*q.search);
}
/** Its own cash at a close, before tax: what is over bills, mistakes, premiums held and an advance. */
function cashAt(c:Catalog,x:Subsidiary,month:number){
 const {closing}=periodRecord(x.ledger,month),of=(code:string)=>Number(closing[leafOf(c.chart,code)]);
 return of(c.roles.cash)+of(c.roles.accruedExpenses);
}
const ownCash=(c:Catalog,s:GameState,x:Subsidiary)=>cashAt(c,x,s.meta.monthIndex-1)-x.tax.payable;
/** The most it may send home on an order signed now, to the cent: earnings kept, as far as cash goes after the month ahead; all its own cash once it has wound down; and nothing while it is stopped, about to be, or winding down. */
export function dividendCeiling(c:Catalog,s:GameState,b:BusinessCase){
 const x=childOf(s,b.id),d=deskOf(s,b.id);
 if(!x||x.since>=s.meta.monthIndex||b.pending)return 0;
 const cash=ownCash(c,s,x);
 if(b.status==='runoff')return discharged(s,b,s.meta.monthIndex)?Math.max(0,cash):0;
 if(b.status!=='effective'||titleCompanyBars(s,b).length||wouldStop(c,s,b.id))return 0;
 return Math.max(0,Math.min(-Number(x.ledger.balances[c.chart.retainedEarnings]),cash-(d?ahead(c,s,d):0)));
}
/** Why an order for its money would come to nothing if it were signed, or nothing. Whether an advance is covered is asked as it settles, as for every line. */
export function titleOrderBar(c:Catalog,s:GameState,b:BusinessCase,o:EntityOrder){
 if(!b.terms.titleCompany)return '';
 const x=childOf(s,b.id);
 if(o.action==='distribute')return o.amount>dividendCeiling(c,s,b)?'Over what it may send home':'';
 if(o.action==='capitalize'&&o.amount>(s.organization.parent?.review?.capacity??0))return 'Parent cash unavailable';
 if(o.action==='commit'&&x&&o.amount>ownCash(c,s,x))return 'Unfunded commitment';
 // Money for what is due goes in whether it is stopped or not.
 return wouldStop(c,s,b.id)&&!(o.action==='capitalize'&&dueOf(s,b.id,o.month)>0)?'New files are about to stop':'';
}
/** Whether terms signed after a restart or an order for its money, or a change of who decides, would undo it at the lock. */
export const undoes=(c:Catalog,s:GameState)=>undoneOrder(c,s)!==null;
const UNDONE={restart:'its restart',capitalize:'the capital to be paid into it',commit:'the payment that sets it up',advance:'the bank’s loan to it',distribute:'the money it is to send home'} as const;
/** The order signed this month that they would undo, by name, with what to do about it; null where they undo none. */
export function undoneOrder(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.titleCompanies??[]){
  const {b}=agreement(s,d.id),o=s.entityBooks?.pending.find(o=>o.id===d.id),stops=wouldStop(c,s,d.id);
  const what=b.pending==='restart'&&stops?'restart':o&&titleOrderBar(c,s,b,o)?o.action:null;
  if(what)return 'An order signed for the company this month stands in the way: '+UNDONE[what]+'. '+(stops?'It would come to nothing, since the company would take no new files.':'It would come to nothing, since the company would then have less to spare.')+' Withdraw that order first, or change what is asked here.';
 }
 return null;
}
export function lockTitleCompanies(c:Catalog,s:GameState,draw:(()=>number)|null){
 const month=s.meta.monthIndex,q=c.config.titleCompany;
 for(const d of s.entityBooks?.titleCompanies??[]){
  if(d.completed!==undefined)continue;
  const {b,route,partner}=agreement(s,d.id),prior=d.history.at(-1),o=d.pending,own=d.exit===undefined?d.own:undefined;
  delete d.pending;delete d.own;
  d.policy=o?.policy??d.policy;
  const {policy}=d,review=reviewed(policy),finding=stops(c,s,d,policy);
  if(b.status==='effective'&&finding){
   b.status='suspended';log(s,b,'New files stopped. Resolve the review, compliance or what is due and unpaid, bills, mistakes or tax, before an explicit restart. Open files are finished.',true);
  }
  if(o?.license){
   const extra=restrictionsOf(c,s,month).action==='informal'?c.config.applications.odds.informal.months:0;
   d.licenses=[...d.licenses,{state:o.license,filed:month,due:month+q.state.months+extra,odds:null,granted:null,expires:null}];
   log(s,b,'License filed in '+o.license+', review due '+(month+q.state.months+extra));
  }
  d.licenses=d.licenses.map(x=>{
   if(x.granted===null&&x.due===month){
    const odds=d.exit===undefined?businessOdds(c,s,'license'):0,granted=draw?draw()<odds:odds>0&&odds>=c.config.applications.odds.likely;
    const from=Math.max(month,Number(d.licenses.findLast(y=>y!==x&&y.state===x.state&&y.granted)?.expires??0));
    log(s,b,'License in '+x.state+(granted?' granted, to month '+(from+q.state.life):' refused'),!granted);
    return {...x,odds,granted,expires:granted?from+q.state.life:null};
   }
   return x;
  });
  if(d.exit===undefined)for(const x of d.licenses)if(x.expires===month&&!working(d.licenses,month).includes(x.state))log(s,b,'License in '+x.state+' has run out. Its files go to another provider.',true);
  const stopped=d.exit===undefined&&b.status!=='effective',frozen=decisionsOf(s).staffing.hiringFreeze,wanted=wantedOf(c,partner,policy,d.seats,d.history,d.exit!==undefined,stopped);
  const ramp='rampMonths' in route?Math.min(1,(month-d.paid)/route.rampMonths):1,child=childOf(s,d.id),filing=o?.license?stateFee(c,month):0;
  const most=partner||policy.mode==='manual'||d.exit!==undefined||!child?Infinity:payable(c,{cash:ownCash(c,s,child),seats:d.seats,fixed:standing(c,partner,{seats:0,severed:0,live:true,ending:false,review}).fixed,filing,ramp});
  const {seats,severed,change}=staffed(c,partner,month,d.seats,d.change,wanted,frozen,most);
  d.seats=seats;delete d.change;
  if(change)d.change=change;
  const live=d.exit===undefined||sum(openFiles(d.book))>0,ending=!live&&!!prior?.live;
  const reason=d.exit!==undefined?'runoff':b.status!=='effective'?b.status:!seats?'Hiring':'';
  const states=reason?[]:[b.jurisdiction,...working(d.licenses,month)],price=priceOf(c,policy,d.history);
  d.plan={month,policy,...(own?{own}:{}),...(o?{order:o}:{}),review,finding,reason,seats,severed,live,ending,price,places:d.places,states,
   room:reason?0:Math.floor((partner?q.partner:seats*q.files)*ramp),licensed:sum(d.places.filter(p=>states.includes(p.state)).map(p=>p.share)),before:prior?0:onTheWay(c,s),
   ...standing(c,partner,{seats,severed,live,ending,review}),filing,frozen,...(change?{change}:{})};
  if(!live)d.seats=0;
  if(o||prior?.reason!==reason||prior.price!==price||prior.seats!==seats||policy.mode!==prior.policy.mode||!same(prior.change,change)||wanted>seats&&prior.frozen!==frozen)s.changes.push({month,area:'corporate',mode:policy.mode,kind:'action',control:'business.titleCompany.'+d.id,
   to:(reason?'No new files: '+reason:'Room for '+d.plan.room+' files in '+states.join(', ')+' at the '+price+' fee'+(price!==policy.price?', raised after months at a loss':''))+
    (partner?'':', '+seats+' closers'+(severed?', '+severed+' let go with '+c.config.staffing.hiring.severanceMonths+' months’ pay':'')+
     (change?', '+change.target+(month<change.due?' from month '+change.due:change.target<seats?' once its cash covers their notice':' once the hiring freeze ends'):wanted>seats&&frozen?', no more while hiring is frozen':'')+
     (stopped&&policy.closers>seats?', no one hired before it is open again':'')+(seats<policy.closers&&policy.mode!=='manual'&&!reason?', as many as recent files call for':'')),unit:'text'});
 }
}
/** The month on files and money alone, from what was planned and what the bank's loans did. */
function work(c:Catalog,p:Plan,t:{flow:Flow;cash:number;losses:number[]|null},route:BusinessCase['terms']['route'],sells:boolean,prior:Book|undefined){
 const q=c.config.titleCompany,m=moveFiles(c.config,p.month,{licensed:p.licensed,price:p.price,share:p.policy.share,room:p.room},t.flow,prior,p.before);
 const e=earn(c.config,m.closed,p.price,sells),a=answer(c.config,p.month,sum(m.closed),t.losses,sells,prior?.claims??[],t.cash),partner=partnerPart(route,e.income);
 return {flow:t.flow,cash:t.cash,losses:t.losses,start:m.start,opened:m.opened,outside:m.outside,eligible:m.eligible,closed:m.closed,cancelled:m.cancelled,open:m.open,bank:m.bank,
  fees:e.fees,premium:e.premium,commission:e.commission,income:e.income,remitted:prior?.held??0,held:e.owed,incurred:a.incurred,insured:a.insured,mistakes:a.mistakes,claimsPaid:a.paid,
  files:route.mode==='partner'?0:sum(m.opened)*q.search+sum(m.closed)*q.closing,partner,
  book:{vintages:m.vintages,won:m.won,through:m.through,claims:a.claims,held:e.owed}};
}
function enter(c:Catalog,l:Ledger,id:number,month:number,phase:'feesAndCustomers'|'opex',source:string,items:readonly [string,number][]){
 const lines=items.filter(x=>x[1]);
 if(lines.length)post(c.chart,l,{period:month,phase,source,lines:lines.map(([code,n])=>(n>0?debit:credit)(code,cents(Math.abs(n)),{line:'business.'+id}))});
}
const capped=(f:Flow,book:Book|undefined,before:number):Flow=>({...f,closed:Math.min(f.closed,(book?sum(book.vintages.map(v=>v.bank)):before)+sum(f.lots.map(l=>l.amount))-f.left)});
/** Once the bank's loans of the month have closed: last month's premiums go to the title insurer, closings pay, mistakes are booked and those due are paid. */
export function workTitleCompanies(c:Catalog,s:GameState,draws:{odds:()=>number;size:()=>number}|null){
 for(const d of s.entityBooks?.titleCompanies??[]){
  const p=d.plan,child=childOf(s,d.id);
  if(!p||!child)continue;
  const {route,sells}=agreement(s,d.id),{accruedExpenses,cash,operationalLosses}=c.roles,{pickup}=c.config.authority.books,prior=d.history.at(-1),book=prior?.book,seen=flowOf(c,s,p.month);
  // No more can close than was on its way: cents the bank's rounding adds are left out.
  const flow=capped(seen,book,p.before);
  const files=work(c,p,{flow,cash:0,losses:null},route,sells,book),losses=draws?drawErrors(c.config,sum(files.closed),draws.odds,draws.size):null;
  enter(c,child.ledger,d.id,p.month,'feesAndCustomers','title.remitted',[[accruedExpenses,files.remitted],[cash,-files.remitted]]);
  enter(c,child.ledger,d.id,p.month,'feesAndCustomers','title.closings',[[cash,files.fees+files.premium],[pickup,-files.income],[accruedExpenses,-files.held]]);
  // Its own cash: what it holds for the title insurer, for tax and against an advance is not.
  const done=work(c,p,{flow,cash:Math.max(0,deskCash(c,s,d)+(prior?.unpaid??0)+reserveOf(book)),losses},route,sells,book);
  enter(c,child.ledger,d.id,p.month,'feesAndCustomers','title.mistakes',[[operationalLosses,done.incurred],[accruedExpenses,done.claimsPaid-done.incurred],[cash,-done.claimsPaid]]);
  p.done=done;
 }
}
/** Its bills, out of its own cash and never the bank's. What it cannot pay it owes. */
export function costTitleCompanies(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.titleCompanies??[]){
  const child=childOf(s,d.id);
  if(!d.plan?.done||!child)continue;
  const {done,...p}=d.plan,{b}=agreement(s,d.id),{accruedExpenses,cash}=c.roles,owed=d.history.at(-1)?.unpaid??0,before=d.history.at(-1);
  const cost=p.payroll+p.fixed+p.filing+done.files+done.partner,paid=Math.min(owed+cost,Math.max(0,deskCash(c,s,d)+owed+reserveOf(done.book))),unpaid=owed+cost-paid;
  enter(c,child.ledger,d.id,p.month,'opex','title.office',[['8110',p.payroll],[c.config.authority.books.expense,cost-p.payroll],[cash,-paid],[accruedExpenses,paid-cost]]);
  delete d.plan;
  const h:Close={...p,...done,cost,paid,unpaid,stock:sum(done.open),queue:done.outside};
  d.history.push(h);d.book=h.book;
  if(h.mistakes)log(s,b,h.mistakes+(h.mistakes===1?' closing':' closings')+' went wrong: '+h.incurred+' cents of its own to pay'+(h.insured?', '+h.insured+' cents the title insurer’s':'')+'.',true);
  const late=(x:Close|undefined)=>!!x&&x.unpaid+lateOf(x.book,x.month)>0;
  if(late(h)&&!late(before))log(s,b,'Its cash does not cover '+(h.unpaid+lateOf(h.book,h.month))+' cents that are due. Premiums held for the title insurer are not touched. New files stop until it is paid.',true);
  if(d.exit!==undefined&&settled(h))d.completed=p.month;
 }
}
/** Nothing open, owed or held, and its people paid off the month before at the latest. */
const settled=(h:Close)=>!h.live&&!h.cost&&!h.unpaid&&!h.book.claims.length&&!h.held&&!h.remitted;

/** Nothing is kept beside what these lists name, so that a save holds no figure nobody reads. */
const only=(x:object,names:readonly string[])=>Object.keys(x).every(k=>names.includes(k));
const DESK=['id','paid','seats','policy','pending','change','exit','completed','licenses','places','book','history'];
const ROW=['month','policy','own','order','review','finding','reason','seats','severed','live','ending','price','room','places','states','licensed','before','payroll','fixed','filing','frozen','change',
 'flow','cash','losses','start','opened','outside','eligible','closed','cancelled','open','bank','fees','premium','commission','income','remitted','held','incurred','insured','mistakes','claimsPaid','files','partner','book','cost','paid','unpaid','stock','queue'];
const whole=(...xs:number[])=>xs.every(n=>Number.isSafeInteger(n)&&n>=0);
/** Every close is worked again from what it recorded and tied to the company's ledger; its last is set beside the bank's own loans, and each month of a mortgage desk beside that desk's. */
export function invalidTitleCompanies(c:Catalog,s:GameState,packet:boolean,tick:boolean){
 const books=s.entityBooks,ds=books?.titleCompanies,next=openPeriod(s.bank.ledger),q=c.config.titleCompany,cases=s.businesses?.cases;
 if(!Array.isArray(cases))return true;
 for(const x of cases){
  const t=x.terms.titleCompany;
  if(!t)continue;
  if(t.state!==x.jurisdiction||x.effective!==null&&t.expires<=x.effective)return true;
  if(!['cancelled','refused','marketplace'].includes(x.status)&&cases.some(y=>y.id<x.id&&y.id!==x.converts&&y.terms.titleCompany&&y.terms.line!==x.terms.line&&
   !['cancelled','refused','marketplace'].includes(y.status)&&!discharged(s,y,x.signed)))return true;
 }
 const owned=books?.children.filter(x=>x.committed!==null&&cases.some(b=>b.id===x.scope&&b.terms.titleCompany))??[];
 if(!books||!ds)return !!owned.length;
 if(!ds.length||new Set(ds.map(x=>x.id)).size!==ds.length||owned.length!==ds.length)return true;
 const flowNow=flowOf(c,s,next-1);
 for(const d of ds){
  const child=childOf(s,d.id);
  if(!child||child.committed!==d.paid||!cases.some(b=>b.id===d.id&&b.terms.titleCompany))return true;
  const {b,route,partner,sells}=agreement(s,d.id),end=d.completed??next-1,last=d.history.at(-1),staff=staffOf(route);
  const placed=(xs:Place[])=>xs.length>0&&new Set(xs.map(x=>x.state)).size===xs.length&&xs.some(x=>x.state===b.jurisdiction)&&xs.every(x=>only(x,['state','share'])&&/^[A-Z]{2}$/.test(x.state)&&x.share>=0&&x.share<=1)&&Math.abs(sum(xs.map(x=>x.share))-1)<1e-9;
  if(d.plan||!only(d,DESK)||d.licenses.some(x=>!only(x,['state','filed','due','odds','granted','expires']))||b.effective===null||!whole(d.paid,d.seats)||d.paid<=child.since||d.paid>=next||d.seats>staff||!titleCompanyPolicy.safeParse(d.policy).success||d.policy.closers>staff||!placed(d.places)||
    (d.exit!==undefined)!==(b.status==='runoff')||d.exit!==undefined&&(!whole(d.exit)||d.exit<=d.paid||d.exit>=next)||
    d.completed!==undefined&&(d.exit===undefined||!whole(d.completed)||d.completed<d.exit||d.completed>=next)||
    d.exit!==undefined&&(d.completed!==undefined)!==(!!last&&last.month>=d.exit&&settled(last))||
    d.pending&&(!titleCompanyOrder.safeParse(d.pending).success||!acceptable(c,s,d,d.pending,false))||
    !packet&&d.history.length!==end-d.paid||
    invalidTax(c,child,{history:[]},tick,month=>books.titleCompanies?.find(x=>x.id===d.id)?.history.find(h=>h.month===month)?.held??0))return true;
  // A bank's counties are only ever added to, so that no month and no license names a place the company does not have now. That it has those is asked of the counties themselves as a save is opened (`elsewhere`).
  const known=(state:string)=>d.places.some(p=>p.state===state),extra=c.config.applications.odds.informal.months;
  for(const [i,x] of d.licenses.entries()){
   const old=d.licenses.slice(0,i).findLast(y=>y.state===x.state),grant=d.licenses.slice(0,i).findLast(y=>y.state===x.state&&y.granted);
   if(!known(x.state)||x.state===b.jurisdiction||!whole(x.filed)||x.filed<=d.paid||x.filed>=next||![q.state.months,q.state.months+extra].includes(x.due-x.filed)||i&&x.filed<=Number(d.licenses[i-1]?.filed)||
     (x.granted===null)!==(x.due>=next||d.completed!==undefined&&d.completed<x.due)||(x.odds===null)!==(x.granted===null)||x.granted&&!x.odds||x.odds!==null&&!(x.odds>=0&&x.odds<=1)||
     x.expires!==(x.granted?Math.max(x.due,Number(grant?.expires??0))+q.state.life:null)||
     old&&(old.granted===null||(old.granted?Number(old.expires)>x.filed+q.state.months+1:x.filed<old.due+c.config.applications.reapplyMonths)))return true;
   if(!packet&&d.history.find(h=>h.month===x.filed)?.order?.license!==x.state)return true;
  }
  const rows=tick?d.history.slice(-2):d.history;
  for(const [i,h] of rows.entries()){
   const m=h.month,at=d.history.length-rows.length+i,enough=!packet||at>=q.rule.longer||d.history[0]?.month===d.paid+1,prev=rows[i-1],out=d.exit!==undefined&&m>=d.exit,{policy:p}=h,given=h.order?.policy;
   if((prev||m===d.paid+1)&&wrongOwn(h.own,out?undefined:prev,p,!!given))return true;
   if(m!==end+i+1-rows.length||!titleCompanyPolicy.safeParse(p).success||p.closers>staff||h.order&&(!titleCompanyOrder.safeParse(h.order).success||h.order.id!==d.id||h.order.month!==m)||
     given&&!same(p,given)||!placed(h.places)||h.places.some(x=>!known(x.state))||!whole(h.seats,h.severed,h.room,h.before,h.cash,h.paid,h.unpaid)||h.seats>staff||
     h.order?.license&&!d.licenses.some(x=>x.state===h.order?.license&&x.filed===m)||
     out!==(h.reason==='runoff')||!out&&(!['','suspended','Hiring'].includes(h.reason)||h.reason!=='suspended'&&(h.finding||(h.reason==='Hiring')===!!h.seats))||
     h.review!==(p.review||p.mode==='delegated')||!h.finding&&!h.review||h.filing!==(h.order?.license?stateFee(c,m):0)||
     !same(h.states,h.reason?[]:[b.jurisdiction,...working(d.licenses,m)])||h.licensed!==sum(h.places.filter(x=>h.states.includes(x.state)).map(x=>x.share))||
     !only(h,ROW)||!only(h.flow,['lots','closed','left'])||h.flow.lots.some(l=>!only(l,['channel','amount','refi']))||typeof h.frozen!=='boolean'||
     !same({payroll:h.payroll,fixed:h.fixed},standing(c,partner,h))||h.stock!==sum(h.open)||h.queue!==h.outside)return true;
   const ramp='rampMonths' in route?Math.min(1,(m-d.paid)/route.rampMonths):1;
   if(h.room!==(h.reason?0:Math.floor((partner?q.partner:h.seats*q.files)*ramp)))return true;
   // What each month found in the bank's books: all of the last month's, and of the months before what a mortgage desk kept.
   const {flow}=h,office=s.mortgages?.flatMap(o=>o.history).filter(o=>o.month===m)??[];
   if(!whole(flow.closed,flow.left,...flow.lots.map(l=>l.amount))||flow.lots.some(l=>!(l.refi>=0&&l.refi<=1)||!Object.hasOwn(q.reach,l.channel))||
     // The last month's decisions are still in the save, and with them its freeze.
     m===next-1&&s.decisions?.month===m&&h.frozen!==s.decisions.staffing.hiringFreeze||
     m===next-1&&(prev||m===d.paid+1)&&!same(flow,capped(flowNow,prev?.book,h.before))||
     flow.closed!==h.bank.closed||office.some(o=>o.locked&&!flow.lots.some(l=>l.channel===o.channel&&l.amount===o.locked&&l.refi===refiOf(o)))||
     flow.closed<sum(office.map(o=>o.closed)))return true;
   if(m>=(child.ledger.firstPeriod??OPENING_PERIOD)){
    const {activity}=periodRecord(child.ledger,m),of=(code:string)=>Number(activity[leafOf(c.chart,code)]);
    if(of(c.config.authority.books.pickup)!==-h.income||of('8110')!==h.payroll||of(c.roles.operationalLosses)!==h.incurred)return true;
   }
   if(prev?false:m!==d.paid+1)continue;
   if(prev&&!given&&!same(p,handedTo(c,s,{policy:prev.policy,history:[prev]},p.mode))||h.before&&!!prev||enough&&h.price!==priceOf(c,p,d.history.slice(0,at))||
     h.finding!==(h.finding||dueOf(s,d.id,m)>0)||h.live!==(!out||sum(openFiles(prev?.book))>0)||h.ending!==(!h.live&&!!prev?.live)||
     h.losses&&(h.losses.length>sum(h.closed)||h.losses.some(n=>!whole(n)||!n||n>c.config.mortgage.ticket)))return true;
   // Its people, worked again from the month before, with the hire or layoff under way.
   const seated=prev?.live===false?0:prev?.seats??0,at1=m-1>=Math.max(child.since,child.ledger.firstPeriod??OPENING_PERIOD)?child.history.find(r=>r.period===m-1):undefined;
   // What its cash covered of a layoff by a rule, from its last close. Where this copy of the books does not reach it, what the month says.
   const leaves=partner||p.mode==='manual'||out?Infinity:at1?payable(c,{cash:cashAt(c,child,m-1)-at1.tax.payable,seats:seated,fixed:h.fixed,filing:h.filing,ramp}):h.severed;
   const staffing=staffed(c,partner,m,seated,out?undefined:prev?.change,enough?wantedOf(c,partner,p,seated,d.history.slice(0,at),out,h.reason==='suspended'):h.change?.target??h.seats,h.frozen,leaves);
   if(!same([h.seats,h.severed,h.change],[staffing.seats,staffing.severed,staffing.change]))return true;
   const done=work(c,h,h,route,sells,prev?.book),cost=h.payroll+h.fixed+h.filing+done.files+done.partner;
   if(!same(h,{...h,...done})||h.cost!==cost||h.unpaid!==(prev?.unpaid??0)+cost-h.paid)return true;
  }
  if(!same(d.change,last?.change)||!same(d.book,last?.book??emptyBook())||last&&(d.seats!==(last.live?last.seats:0)||!same(d.policy,handedTo(c,s,d,d.policy.mode)))||!last&&(d.seats||d.licenses.length))return true;
  if(last&&d.policy.mode!==last.policy.mode&&d.policy.mode!==s.settings.modes.staffing)return true;
 }
 return false;
}
/** Money the holding company may pay in: any sum while the company is stopped with something due, and what is due while it winds down. */
export function titleCompanySupport(s:GameState,b:BusinessCase,o:EntityOrder){
 const due=dueOf(s,b.id,o.month);
 return o.action==='capitalize'&&!!childOf(s,b.id)&&due>0&&(b.status==='suspended'||b.status==='runoff'&&o.amount<=due);
}
