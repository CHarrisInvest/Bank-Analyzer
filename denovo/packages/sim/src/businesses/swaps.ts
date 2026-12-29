import {found,upheld,type Finding} from './findings';
import { interrupted } from '../shocks/interrupted';
import {swapOrder,swapPolicy,type BusinessCase,type SwapOrder,type SwapMandate} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {GameState} from '../game/state';
import type {ValidationResult} from '../game/decisions';
import {clientPar,dealerSpread} from '../bank/hedges';
import {totalAssets} from '../bank/measures';
import {collateralPosition} from '../bank/pledging';
import {fundingMix} from '../bank/liquidity';
import {roundHalfAway as round,cents} from '../core/money';
import {openPeriod,post,debit,credit,periodRecord,type Ledger} from '../accounting/ledger';
import {leafOf} from '../accounting/coa';
import {technologyEffects} from '../game/technology';
import {decisionsOf} from '../game/month/parts';
import {saleMarketOf} from '../game/sales';
import {log} from './lifecycle';
import {profile,powers} from './powers';
import type {RegionalModel} from '../regional/model';
import {cellOf} from '../bank/material';
import {ANOTHER_MONTH,firstOf,NOT_FILLED_IN,refused} from './refusals';
import {deskCash} from './service';
import {safe} from './settle';
import {workingCopy} from '../corporate/books';
import {LATE} from '../kernels/loan-grid';
import {trustCash} from './securitization';
import {takenBack} from './who-decides';
import {inventory,registration,marks,servicePair,openPair,renewLeg,type Book,type Observation,type Pair,type Volume} from './swap-book';

const NO_SWAPS='The bank has no swap business set up.';
type Policy=NonNullable<SwapOrder['policy']>;
interface Plan {
 month:number;cleared:number[];policy:Policy;order?:SwapOrder;expires:number;seats:number;review:boolean;finding:boolean;
 reason:string;physical:number;capacity:number;slots:number;payroll:number;cost:number;paid:number;unpaid:number;
}
export interface Desk {
 id:number;paid:number;expires:number;book:Book;seats:number;policy:Policy;pending?:SwapOrder|undefined;plan?:Plan;
 hire?:number;exit?:number;completed?:number;history:Close[];
}
interface Tape {
 rates:GameState['rates'];assets:number;capital:number;cash:number;loans:ReturnType<typeof inventory>;
 observations:Observation[];failed:string[];customerFailures:string[];blocked:number[];concentration:Record<string,number>;
}
type Close=Plan & ReturnType<typeof execute> & {tape:Tape};
export function swapDesk(b:BusinessCase,paid:number,mode:Policy['mode'],c:Catalog):Desk{
 if(!b.terms.swap)throw Error('Missing swap agreement');
 return {id:b.id,paid,expires:b.terms.swap.expires,seats:0,book:{pairs:[],recoveries:[],arrears:0},
  policy:{mode,fee:c.config.swaps.study.fees[1],utilization:1,review:true,override:false},history:[]};
}
/** How much of its room the desk may fill: by hand the player's share; by a rule less while something it holds is impaired, and for a department head never over the house's. */
function paceOf(c:Catalog,p:Policy,impaired:boolean){
 const q=c.config.swaps,most=impaired?Math.min(q.watch,p.utilization):p.utilization;
 return p.mode==='manual'||p.override?p.utilization:Math.min(most,p.mode==='delegated'?q.policy:1);
}
const impairedBy=(prior:Close|undefined,book:Book)=>!!prior?.loss||book.pairs.some(x=>x.detached||!x.hedge);
const feeOf=(c:Catalog,p:Policy)=>p.mode==='delegated'&&!p.override?Math.max(c.config.swaps.study.fees[1],p.fee):p.fee;
/** Its terms once `mode` decides (`who-decides.ts`). Taken back by hand it keeps the pace, the fee and the review in force. A month's exception is no standing term. */
export function handedTo(c:Catalog,_s:unknown,d:Pick<Desk,'policy'|'history'>,mode:Policy['mode'],terms?:Policy):Policy{
 const h=d.history.findLast(x=>!x.policy.override),was=terms??h?.policy??d.policy;
 if(!h||mode!=='manual'||was.mode==='manual')return {...was,mode};
 const prior=d.history[d.history.indexOf(h)-1],ran={...was,mode:h.policy.mode};
 return {...was,mode,utilization:paceOf(c,ran,impairedBy(prior,prior?.book??{pairs:[],recoveries:[],arrears:0})),fee:feeOf(c,ran),review:was.review||h.review};
}
/** What the coming month runs on: the order signed for it, as the hand has it where staffing was taken back this month, or its standing terms. */
const signedTerms=(c:Catalog,s:GameState,d:Desk)=>{const p=d.pending?.policy;return !p?d.policy:p.mode!=='manual'&&takenBack(s)?handedTo(c,s,d,'manual',p):p;};
/** What stops its intake at the lock: no review, weak compliance, an incident, or a bill or a dealer's call unpaid. */
const findingsOf=(c:Catalog,s:GameState,d:Desk,p:Policy)=>{const prior=d.history.at(-1);return found({review:!(p.review||p.mode==='delegated'&&!p.override),compliance:!upheld(s.compliance.strength,c.config.service.compliance),interrupted:interrupted(s, d.id),
 unpaid:prior?.unpaid,gap:prior?.gap,arrears:d.book.arrears});};
const finding=(c:Catalog,s:GameState,d:Desk,p:Policy)=>findingsOf(c,s,d,p).length>0;
/** The same asked as an order is signed, with what is signed beside it. */
export function stopsOf(c:Catalog,s:GameState,id:number):Finding[]{
 const d=s.entityBooks?.swaps?.find(x=>x.id===id);
 return !d||d.completed!==undefined?[]:[...findingsOf(c,s,d,signedTerms(c,s,d)),...found({expired:s.meta.monthIndex>=(d.pending?.renew?.expires??d.expires)})];
}
function agreement(s:GameState,d:Desk){
 const b=s.businesses.cases.find(x=>x.id===d.id);
 if(!b?.terms.swap)throw Error('Missing derivative authority');
 return {b,t:b.terms.swap};
}
export const SWAP_SIGNED='An order of its own is signed this month already. Withdraw that one to give another.';
/** Why a desk may not be given this order; null where it may. A runoff, conversion or restart signed after it in the same month takes nothing from it. The checks as they always stood: the first that fails says why. */
export function swapBar(c:Catalog,s:GameState,d:Desk,o:SwapOrder):string|null{
 const {b,t}=agreement(s,d);
 const reviewCure=o.policy?.review&&!o.policy.override&&!d.policy.review;
 return firstOf([
  [()=>d.completed!==undefined,'It has wound down for good.'],
  [()=>o.id!==d.id,NO_SWAPS],
  [()=>o.month!==s.meta.monthIndex,ANOTHER_MONTH],
  [()=>o.tickets&&b.status!=='effective','It is not at work, and signs no swaps.'],
  [()=>d.exit!==undefined&&!o.close&&!o.replace&&!reviewCure,'It is winding down, and signs nothing new.'],
  [()=>o.renew&&(o.renew.dealer!==t.dealer||o.renew.expires<=Math.max(d.expires,o.month)),'It is renewed with the dealer it has, and to a later month than it runs to now.'],
  // A separately approved replacement restores a missing offset. It cannot
  // confer authority to originate, restart, extend or increase the client leg.
  [()=>o.replace&&b.status!=='effective'&&(!['suspended','runoff'].includes(b.status)||o.replace.dealer.reset!==1),'While it is not at work, a dealer is replaced only by one whose rate is set anew every month.'],
  [()=>o.close&&!d.book.pairs.some(x=>x.ticket.loan===o.close?.loan),'It has no such swap.'],
  [()=>o.replace&&!d.book.pairs.some(x=>x.ticket.loan===o.replace?.loan&&!x.hedge),'That swap has its dealer still, or is gone.'],
  [()=>{
   if(!o.tickets)return false;
   const list=inventory(c,s);
   return o.tickets.some(a=>{
    const l=list.find(x=>x.loan===a.loan);
    return !l?.eligible||l.borrower!==a.borrower||a.dealer!==t.dealer||a.dealer===a.borrower||
     a.months>l.left||a.notional>l.owned||s.entityBooks?.swaps?.some(x=>x.id!==d.id&&x.pending?.tickets?.some(y=>y.loan===a.loan));
   });
  },'One of the loans cannot carry a swap as it is made out: it is too weak, has one already, or the swap is larger or longer than the loan.'],
 ]);
}
const acceptable=(c:Catalog,s:GameState,d:Desk,o:SwapOrder)=>swapBar(c,s,d,o)===null;
export function submitSwaps(c:Catalog,s:GameState,order:SwapOrder):ValidationResult|null{
 const parsed=swapOrder.safeParse(order),o=parsed.data,d=s.entityBooks?.swaps?.find(x=>x.id===o?.id);
 const why=!o?NOT_FILLED_IN:!d||!s.entityBooks?.swaps?NO_SWAPS:d.pending?SWAP_SIGNED:agreement(s,d).b.pending?'It is to be closed, handed over or started again this month, and takes no order beside that.':swapBar(c,s,d,o);
 if(why||!o||!d||!s.entityBooks?.swaps)return refused('swaps',why??NO_SWAPS);
 s.entityBooks={...s.entityBooks,swaps:s.entityBooks.swaps.map(x=>x===d?{...d,pending:o}:x)};
 return null;
}
function documented(t:SwapMandate){return t.accepted&&t.approved&&t.isda&&t.csa;}
export function lockSwaps(c:Catalog,s:GameState){
 const month=s.meta.monthIndex,q=c.config.swaps;
 for(const d of s.entityBooks?.swaps??[]){
  if(d.completed!==undefined)continue;
  const {b,t}=agreement(s,d),route=b.terms.route,prior=d.history.at(-1),o=d.pending;
  delete d.pending;
  if(o?.renew)d.expires=o.renew.expires;
  const policy=o?.policy??d.policy;
  if(!policy.override)d.policy=policy;
  const {mode,override}=policy,automatic=mode!=='manual'&&!override;
  const review=policy.review||automatic&&mode==='delegated',found=finding(c,s,d,policy);
  if(b.status==='effective'&&(found||month>=d.expires)){
   b.status='suspended';log(s,b,'Intake suspended. Resolve monitoring, cash and term findings before explicit restart.',true);
  }
  if(!d.seats&&b.status==='effective'&&!decisionsOf(s).staffing.hiringFreeze){
   d.hire??=month+(route.mode==='partner'?0:c.config.staffing.hiring.producerMonths);
   if(month>=d.hire)d.seats='producers' in route?route.producers:1;
  }
  const seats=d.seats,ramp='rampMonths' in route?Math.min(1,(month-d.paid)/route.rampMonths):1;
  const tech=Number(technologyEffects(c,s.technology).lenders[Number(c.loanFamily[c.loans.findIndex(l=>l.id==='ci_line')])]);
  const physical=Math.floor(seats*q.capacity*tech*ramp);
  const impaired=impairedBy(prior,d.book),pace=paceOf(c,policy,impaired);
  const repair=!!o?.replace&&['suspended','runoff'].includes(b.status)&&o.replace.dealer.reset===1;
  const reason=b.status!=='effective'&&!repair?b.status:!documented(t)?'Documentation':!seats?'Hiring':
   s.runs.player.months?'Funding interruption':!s.bank.capital?.wellCapitalized?'Capital':'';
  const capacity=reason||repair?0:Math.floor(physical*pace),slots=Math.floor(seats*q.slots*tech*ramp*pace);
  const live=d.exit===undefined||!!d.book.pairs.length||!!d.book.recoveries.length;
  const payroll=seats*q.staff*(live?1:1+c.config.profit.leavingMonths);
  const cost=payroll+(live?q.platform+(review?q.review:0):seats?q.platform*c.config.profit.terminationMonths:0)+q.monitor*d.book.pairs.length+Math.floor(d.book.pairs.length/q.span)*q.step;
  d.plan={month,cleared:[],seats,policy,review,finding:found,physical,capacity,slots,reason,cost,payroll,paid:0,unpaid:0,expires:d.expires,...(o?{order:o}:{})};
  if(!live)d.seats=0;
  if(o||prior?.capacity!==capacity||mode!==prior?.policy.mode||prior?.finding!==found){
   s.changes.push({month,area:'corporate',mode:override?'manual':mode,kind:'action',control:'business.swaps.'+d.id,
    to:(reason||(impaired?'Open exposure':'Staff and policy'))+' capacity '+capacity+' cents, review '+review,unit:'text'});
  }
 }
}
function journal(c:Catalog,l:Ledger,id:number,m:number,source:string,items:[string,number][]){
 if(!items.some(x=>x[1]))return;
 post(c.chart,l,{period:m,phase:source==='swaps.office'?'opex':'corporate',source,
  lines:items.filter(x=>x[1]).map(([code,n])=>(n>0?debit:credit)(code,cents(Math.abs(n)),{line:'business.'+id}))});
}
export function clearSwaps(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.swaps??[]){
  const h=d.plan;
  if(!h?.order?.tickets||h.reason)continue;
  const loans=inventory(c,s);
  for(const a of h.order.tickets){
   const l=loans.find(x=>x.loan===a.loan);
   if(l?.eligible&&a.notional<=l.owned&&a.months<=l.left&&a.borrower===l.borrower)h.cleared.push(a.loan);
  }
 }
}
export function costSwaps(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.swaps??[]){
  const p=d.plan;
  if(!p)continue;
  const sub=s.entityBooks?.children.find(x=>x.scope===d.id),prior=d.history.at(-1)?.unpaid??0;
  p.paid=sub?Math.min(prior+p.cost,Math.max(0,deskCash(c,s,d)+prior)):p.cost;
  p.unpaid=p.cost+prior-p.paid;
  journal(c,(sub??s.bank).ledger,d.id,p.month,'swaps.office',[
    ['8110',p.payroll],[c.config.authority.books.expense,p.cost-p.payroll],[c.roles.cash,-p.paid],[c.roles.accruedExpenses,p.paid-p.cost]]);
 }
}
function totals(c:Catalog,r:GameState['rates'],month:number,book:Book){
 let assets=0,liabilities=book.arrears,margin=0,rwa=0,stock=0;
 const values=book.pairs.map(x=>{
  const v=marks(c,r,month,x);
  assets+=v.assets;liabilities+=v.liabilities;margin+=v.posted;rwa+=v.rwa;stock+=x.client.notional;
  return v;
 });
 return {assets,liabilities,margin,rwa,stock,values};
}
const zero={assets:0,liabilities:0,margin:0,arrears:0};
export function execute(c:Catalog,p:Plan,tape:Tape,t:SwapMandate,share:number,opening:Book,prior:typeof zero,history:Volume[]){
 const q=c.config.swaps,{month:m,order:o}=p,{rates:r}=tape;
 const flows=service(c,r,m,opening,p,tape);
 const recovery=opening.recoveries.filter(x=>x.due===m).reduce((n,x)=>n+x.amount,0);
 const book:Book={pairs:flows.flatMap(f=>f.pair?[f.pair]:[]),arrears:0,
   recoveries:[...opening.recoveries.filter(x=>x.due>m),...flows.flatMap(f=>f.recoveries)]};
 const realized=flows.reduce((n,x)=>n+x.realized,recovery),loss=flows.reduce((n,x)=>n+x.loss,0);
 let margin=0,required=0;
 const available=tape.cash+prior.margin+realized-opening.arrears;
 for(const x of book.pairs){
  const v=marks(c,r,m,x);
  required+=v.initial+v.vm;x.held=v.received;
  margin+=x.posted;
 }
 // A short call never makes already-posted cash available for another
 // confirmation. Release excess before allocating the remaining cash.
 for(const x of book.pairs){
  const v=marks(c,r,m,x),release=Math.max(0,x.posted-v.initial-v.vm);
  margin-=release;x.posted-=release;
 }
 for(const x of book.pairs){
  const v=marks(c,r,m,x),pay=Math.min(v.initial+v.vm-x.posted,Math.max(0,available-margin));
  x.posted+=pay;margin+=pay;
 }
 const gap=required-margin;
 book.arrears=Math.max(0,margin-available);
 const ask=dealerSpread(c,tape.assets),fees=feeOf(c,p.policy);
 const volume:Volume={month:m,gross:0,special:0};
 let signed=0,fee=0,partner=0,execution=0,queue=0;
 const refusals:{loan:number;reason:string}[]=[];
 const exposures=new Map(Object.entries(tape.concentration));
 const clients=new Map<string,number>();
 for(const l of tape.loans)clients.set(l.borrower,l.relationship-l.principal);
 const reserve=(x:Pair)=>{
  const v=marks(c,r,m,x);
  exposures.set(x.terms.dealer,(exposures.get(x.terms.dealer)??0)+v.bank+v.potential);
 };
 for(const x of book.pairs)reserve(x);
 const approve=(x:Pair,replace:boolean,cost:number,principal=0)=>{
  if(p.reason)return p.reason;
  if(p.unpaid||gap||book.arrears||p.finding)return 'Unfunded obligations';
  if(!documented(x.terms)||x.terms.expires<=m||x.terms.dealer===x.client.party)return 'Documentation';
  if(tape.failed.includes(x.terms.dealer))return 'Dealer default';
  if(tape.customerFailures.includes(x.client.party))return 'Customer default';
  const n=x.client.notional,increment=replace?n:2*n,special=!replace&&x.ticket.special?n:0;
  if(registration(c,history,m,volume.gross+increment,volume.special+special).review)return 'Registration review';
  const v=marks(c,r,m,x);
  x.posted=v.initial+v.vm;x.held=v.received;
  const value=marks(c,r,m,x);
  if((exposures.get(x.terms.dealer)??0)+value.bank+value.potential>Math.min(tape.capital*q.limit,x.terms.dealerLimit))return 'Dealer concentration';
  const credit=(clients.get(x.client.party)??0)+value.customer+value.addon;
  if(!replace&&(credit>x.ticket.creditLimit||credit+principal>tape.capital*q.limit))return 'Credit';
  if(available-margin-execution<cost+x.posted)return 'Cash or margin';
  if(!replace)clients.set(x.client.party,credit);
  execution+=cost;margin+=x.posted;reserve(x);volume.gross+=increment;volume.special+=special;
  return '';
 };
 if(o?.replace){
  const a=o.replace,i=book.pairs.findIndex(x=>x.ticket.loan===a.loan&&!x.hedge),x=book.pairs[i];
  if(x&&!p.reason){
   const y=renewLeg(c,r,m,x,a.dealer,ask);
   const reason=approve(y,true,q.documents+round(y.client.notional*q.execution));
   if(reason)refusals.push({loan:a.loan,reason});else book.pairs[i]=y;
  }else refusals.push({loan:a.loan,reason:p.reason||'Expired'});
 }
 for(const a of o?.tickets??[]){
  const l=tape.loans.find(x=>x.loan===a.loan),n=a.notional;
  const rate=clientPar(c,r,a.months)+ask;
  let reason=p.reason||(!p.cleared.includes(a.loan)||!l?.eligible||l.owned<n||l.left<a.months||l.borrower!==a.borrower||tape.blocked.includes(a.loan)?
    'Loan changed':!a.firm?'Interrupted quote':a.maxFee<fees||a.maxFixed<rate+l.spread?'Price':
    n+signed>p.capacity||book.pairs.length>=p.slots?'Capacity':'');
  if(!reason&&l){
   const x=openPair(r,m,a,{...t,expires:p.expires},l.spread,l.cohort,rate,l);
   reason=approve(x,false,q.documents+round(n*q.execution),l.principal);
   if(!reason){
    const earned=round(n*fees);
    signed+=n;fee+=earned;partner+=round(earned*(1-share));book.pairs.push(x);
   }
  }
  if(reason){queue+=n;refusals.push({loan:a.loan,reason});}
 }
 const end=totals(c,r,m,book),arrears=book.arrears;
 const mark=end.assets-end.liabilities+arrears-prior.assets+prior.liabilities-prior.arrears;
 const revenue=realized+mark+fee-partner-execution;
 const cash=revenue-(end.assets-prior.assets)+(end.liabilities-prior.liabilities)-(end.margin-prior.margin);
 return {...end,arrears,book,flows,volume,refusals,queue,signed,fee,partner,execution,revenue,realized,mark,cash,
  gap,loss,recovery,screen:registration(c,history,m,volume.gross,volume.special)};
}
export function volumes(s:GameState,m:number){
 return (s.entityBooks?.swaps??[]).flatMap(d=>d.history.filter(h=>h.month>=m-12&&h.month<m).map(h=>h.volume));
}
type CreditEvents=Pick<Tape,'observations'|'failed'|'customerFailures'>;
function service(c:Catalog,r:GameState['rates'],m:number,book:Book,p:Plan,events:CreditEvents){
 return book.pairs.map(x=>servicePair(c,r,m,x,events.observations.find(a=>a.loan===x.ticket.loan),
   !!x.hedge&&events.failed.includes(x.hedge.party),p.order?.close?.loan===x.ticket.loan,
   events.customerFailures.includes(x.client.party)));
}

// When a loan disappears the swap remains a claim on the same borrower.
// Observe credit events on other retained facilities first. Only an otherwise
// unobserved name needs a draw, at its last observed monthly cohort hazard.
function creditEvents(s:GameState,ds:Desk[],hazards:Float64Array|undefined,failed:Set<string>,draw:(()=>number)|null){
 const {material,grid}=s.bank.loans;
 const names=new Set(ds.flatMap(d=>[...d.book.pairs.map(p=>p.client.party),...(d.plan?.order?.tickets??[]).map(t=>t.borrower)]));
 const customers=new Set(material.loans.map(l=>l.borrower));
 const defaults=new Set(material.loans.filter(l=>names.has(l.borrower)&&l.stage>=LATE.days90).map(l=>l.borrower));
 const missing=new Map<string,number>();
 const observations:Observation[]=[];
 for(const d of ds)for(const x of d.book.pairs){
  const name=x.client.party;
  const l=material.loans.find(l=>l.id===x.ticket.loan&&l.borrower===name);
  if(l)observations.push({loan:l.id,cohort:l.cohort,balance:l.balance,share:l.share,
   hazard:hazards?.[cellOf(grid,material,l)]??x.hazard,defaulted:l.stage>=LATE.days90});
  if(!customers.has(name))missing.set(name,Math.max(missing.get(name)??0,x.hazard));
 }
 for(const name of [...missing.keys()].sort())if(draw&&draw()<Number(missing.get(name)))defaults.add(name);
 return {failed:[...failed],customerFailures:[...defaults],observations};
}

// Reprice and service all previously signed obligations before considering
// any new credit. This shadow pass posts nothing. Each accepted desk then
// replaces its own slice with its funded close in deterministic desk order.
function existingRisk(c:Catalog,s:GameState,ds:Desk[],events:CreditEvents){
 const m=s.meta.monthIndex;
 const risk=new Map<number,SwapPositions>();
 for(const d of ds){
  if(!d.plan)continue;
  const view:SwapPositions=[];
  for(const {pair} of service(c,s.rates,m,d.book,d.plan,events))if(pair){
   const v=marks(c,s.rates,m,pair);
   pair.posted=v.initial+v.vm;
   pair.held=v.received;
   view.push({id:d.id,month:m,pair,value:marks(c,s.rates,m,pair)});
  }
  risk.set(d.id,view);
 }
 return risk;
}
function otherDesks(all:SwapPositions,d:Desk){
 const blocked:number[]=[],concentration:Record<string,number>=Object.create(null);
 for(const {id,pair:x,value:v} of all)if(id!==d.id){
  blocked.push(x.ticket.loan);
  if(v)concentration[x.terms.dealer]=(concentration[x.terms.dealer]??0)+v.bank+v.potential;
 }
 return {blocked,concentration:{...concentration}};
}
export function settleSwaps(c:Catalog,s:GameState,regional:RegionalModel|null,hazards:Float64Array|undefined,
 draw:(()=>number)|null,customerDraw:(()=>number)|null){
 const ds=s.entityBooks?.swaps;
 if(!ds)return;
 const m=s.meta.monthIndex,q=c.config.swaps,history=volumes(s,m);
 const failed=new Set(ds.flatMap(d=>d.history.at(-1)?.tape.failed??[]));
 const names=new Set(ds.flatMap(d=>d.book.pairs.flatMap(x=>x.hedge?[x.hedge.party]:[])));
 const risk=q.dealerDefault*Math.min(q.stress,saleMarketOf(c,s.macro).stress);
 // One that is down already as another line's supplier has had its failure: it is drawn for, so that no other name's draw moves, and stands.
 const down=new Set((s.shocks?.suppliers??[]).filter(x=>x.month<=m&&m<x.until).map(x=>x.name));
 for(const name of names)if(draw&&draw()<risk&&!down.has(name))failed.add(name);
 const events=creditEvents(s,ds,hazards,failed,customerDraw);
 const booking=ds.some(d=>d.plan?.order?.tickets||d.plan?.order?.replace);
 const current=booking?existingRisk(c,s,ds,events):new Map<number,SwapPositions>();
 for(const d of ds){
  const p=d.plan;
  if(!p)continue;
  delete d.plan;
  const {b,t}=agreement(s,d),prior=d.history.at(-1),settings=decisionsOf(s);
  const all=Array.from(current.values()).flat();
  const funds=trustCash(c,s,settings.minimumCashShareOfDeposits);
  const mix=fundingMix(c,s.bank,s.rates,collateralPosition(c,s.bank,s.rates));
  const cash=Math.max(0,Math.floor(Math.min(funds.cash-funds.reserved,mix.liquidAssets-mix.totalAssets*settings.liquidityLimits.liquidity)));
  const tape:Tape={cash,assets:totalAssets(c,s.bank.ledger.balances),capital:s.bank.capital?.totalCapital??0,
   rates:s.rates,failed:events.failed,customerFailures:events.customerFailures,...otherDesks(all,d),
   loans:p.order?.tickets?inventory(c,s,all,hazards).filter(x=>p.order?.tickets?.some(a=>a.loan===x.loan)):[],
   observations:events.observations.filter(a=>d.book.pairs.some(x=>x.ticket.loan===a.loan))};
  const permitted=b.status==='effective'||(p.order?.replace?.dealer.reset===1&&['suspended','runoff'].includes(b.status));
  if((p.order?.tickets||p.order?.replace)&&(!safe(c,s,m)||s.enforcement.held||interrupted(s, d.id)||!permitted||
    b.jurisdiction!==s.setup.homeState||powers(c,regional,s,profile(c,b.terms.line),b.terms.route.mode).length))
   p.reason='Supervision or interruption';
  const settle=()=>({...p,tape,...execute(c,p,tape,t,b.terms.route.mode==='partner'?b.terms.route.bankShare:1,d.book,prior??zero,history)});
  let h=settle();
  if(h.volume.gross){
   const bank={...s.bank,ledger:workingCopy(s.bank.ledger),clientSwaps:positions(ds.map(x=>x===d?{...x,book:h.book,history:[h]}:x))};
   tradeJournal(c,bank.ledger,d.id,h,prior);
   if(!safe(c,{...s,bank},m)){
    p.reason='Post-trade capital';
    h=settle();
   }
  }
  history.push(h.volume);
  d.history.push(h);d.book=h.book;
  if(booking)current.set(d.id,positions([d]));
  tradeJournal(c,s.bank.ledger,d.id,h,prior);
  if(h.gap||h.arrears||h.refusals.length||h.loss||h.flows.some(f=>f.bankDefault||f.customerDefault)){
   if((h.gap||h.arrears||h.flows.some(f=>f.bankDefault))&&b.status==='effective')b.status='suspended';
   log(s,b,'Swap exceptions '+h.refusals.map(x=>x.reason).join(', ')+' margin short '+h.gap+' unpaid '+h.arrears+' loss '+h.loss,true);
  }else if(h.signed||h.recovery||p.order?.replace||p.order?.close)log(s,b,'Signed '+h.signed+' cents. Trading result '+h.revenue+' cents.');
  if(d.exit!==undefined&&!d.book.pairs.length&&!d.book.recoveries.length&&!h.arrears&&!h.unpaid&&!h.cost)d.completed=m;
 }
 s.bank.clientSwaps=positions(ds);
}
/**
 * What the desk would sign of its order for the month about to be played, on the loans, the cash and the rates of today. A forecast
 * cannot say it: it holds the bank's large loans as parts of their cohorts, and finds none to sign a swap on. The month's own steps
 * run on copies of what they change, with no failure drawn; nothing of the game is touched.
 */
export function swapsToday(c:Catalog,regional:RegionalModel|null,s:GameState,id:number):Close|null{
 if(!s.decisions||!s.entityBooks?.swaps)return null;
 const x:GameState={...s,changes:[],alerts:[],businesses:structuredClone(s.businesses),entityBooks:{...s.entityBooks,swaps:structuredClone(s.entityBooks.swaps)},bank:{...s.bank,ledger:workingCopy(s.bank.ledger)}};
 lockSwaps(c,x);clearSwaps(c,x);settleSwaps(c,x,regional,undefined,null,null);
 const h=x.entityBooks?.swaps?.find(d=>d.id===id)?.history.at(-1);
 return h?.month===s.meta.monthIndex?h:null;
}
// Separate gross coupon lines even when the net remittance is zero.
function tradeJournal(c:Catalog,l:Ledger,id:number,h:Close,prior:Close|undefined){
 const movements=[h.fee,-h.partner,-h.execution,h.recovery,...h.flows.flatMap(f=>[
  f.customerCoupon,f.dealerCoupon,f.clientClose,f.dealerClose,-f.loss])];
 journal(c,l,id,h.month,'swaps.trading',[
   [c.roles.cash,h.cash],['1345',h.assets-(prior?.assets??0)],['2375',(prior?.liabilities??0)-h.liabilities],
   ['1645',h.margin-(prior?.margin??0)],['7186',-h.mark],...movements.map((x):[string,number]=>['7186',-x])]);
}
function positions(ds:Desk[]){
 return ds.flatMap(d=>d.book.pairs.map((pair,i)=>({id:d.id,month:d.history.at(-1)?.month??d.paid,pair,value:d.history.at(-1)?.values[i]})));
}
export type SwapPositions=ReturnType<typeof positions>;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
// Reconstruct borrower risk at the instant of admission from *other*
// confirmations. A later desk's new approvals did not yet exist.
function invalidRelationship(ds:Desk[],d:Desk,h:Close){
 for(const l of h.tape.loans){
  if(!Number.isSafeInteger(l.principal)||l.principal<l.owned||!Number.isFinite(l.share)||l.share<=0||l.share>1||
    !Number.isFinite(l.hazard)||l.hazard<0||l.hazard>1)return true;
  let balance=l.principal,earlier=true;
  for(const x of ds){
   if(x===d)earlier=false;
   const row=x.history.findLast(z=>z.month===h.month);
   if(!row)continue;
   for(const [i,pair] of row.book.pairs.entries()){
    if(pair.client.party!==l.borrower||!earlier&&pair.client.opened===h.month)continue;
    const v=row.values[i];
    if(!v)return true;
    balance+=v.customer+v.addon;
   }
  }
  if(l.relationship!==balance)return true;
 }
 return false;
}
export function invalidSwaps(c:Catalog,s:GameState,packet:boolean,tick:boolean){
 const ds=s.entityBooks?.swaps;
 if(!ds||!s.entityBooks)return !!s.bank.clientSwaps;
 const l=s.bank.ledger,next=openPeriod(l),loans=new Set<number>();
 if(!ds.length||new Set(ds.map(x=>x.id)).size!==ds.length)return true;
 const sums=new Map<number,number[]>();
 for(const d of ds){
  const {b,t}=agreement(s,d);
  const q=c.config.swaps;
  if(!Number.isSafeInteger(d.seats)||d.seats<0||d.seats>('producers' in b.terms.route?b.terms.route.producers:1))return true;
  if(d.plan||!documented(t)||b.effective===null||d.paid<=b.effective||d.paid>=next||
    !swapPolicy.safeParse(d.policy).success||!packet&&d.history.length!==(d.completed??next-1)-d.paid||
    (d.exit!==undefined)!==(b.status==='runoff')||d.completed!==undefined&&(!d.exit||d.completed>=next||
      d.book.pairs.length||d.book.recoveries.length||d.book.arrears||d.history.at(-1)?.unpaid)||
    d.pending&&(!swapOrder.safeParse(d.pending).success||!acceptable(c,s,d,d.pending)))return true;
  for(const x of d.book.pairs){
   if(loans.has(x.ticket.loan))return true;
   loans.add(x.ticket.loan);
  }
  const rows=tick?d.history.slice(-2):d.history;
  for(const [i,h] of rows.entries()){
   const m=h.month,prev=rows[i-1];
   if(m!==(d.completed??next-1)+i+1-rows.length||!swapPolicy.safeParse(h.policy).success||
     h.order&&(!swapOrder.safeParse(h.order).success||h.order.id!==d.id||h.order.month!==m)||
     h.capacity>h.physical||h.capacity<0||h.tape.cash<0||h.signed>h.capacity)return true;
   if(prev||m===d.paid+1){
    const count=prev?.book.pairs.length??0,claims=prev?.book.recoveries.length??0;
    const live=d.exit===undefined||m<d.exit||!!count||!!claims;
    const payroll=h.seats*q.staff*(live?1:1+c.config.profit.leavingMonths);
    if(!Number.isSafeInteger(h.seats)||h.seats<0||h.payroll!==payroll||h.cost!==payroll+
      (live?q.platform+(h.review?q.review:0):h.seats?q.platform*c.config.profit.terminationMonths:0)+q.monitor*count+Math.floor(count/q.span)*q.step||
      h.paid<0||h.unpaid<0||h.unpaid!==(prev?.unpaid??0)+h.cost-h.paid||h.expires!==(h.order?.renew?.expires??prev?.expires??t.expires))return true;
    if(!packet||m>=next-24){
     if(invalidRelationship(ds,d,h))return true;
     const history=volumes(s,m);
     for(const x of ds){if(x===d)break;const v=x.history.findLast(a=>a.month===m)?.volume;if(v)history.push(v);}
     const result=execute(c,h,h.tape,t,b.terms.route.mode==='partner'?b.terms.route.bankShare:1,
      prev?.book??{pairs:[],recoveries:[],arrears:0},prev??zero,history);
     if(!same(h,{...h,...result}))return true;
    }
   }
   const prior=sums.get(m)??[0,0,0,0];
   sums.set(m,[h.assets,-h.liabilities,h.margin,-h.revenue].map((v,i)=>v+Number(prior[i])));
  }
  const last=d.history.at(-1);
  if(last&&d.seats!==(d.exit!==undefined&&last.payroll===last.seats*q.staff*(1+c.config.profit.leavingMonths)?0:last.seats))return true;
  if(!same(d.book,last?.book??{pairs:[],recoveries:[],arrears:0})||d.expires!==(last?.expires??t.expires))return true;
 }
 if(!packet)for(const [m,amounts] of sums){
  if(m<(l.firstPeriod??0)||tick&&m!==next-1)continue;
  const r=periodRecord(l,m);
  if(['1345','2375','1645','7186'].some((code,i)=>(i===3?r.activity:r.closing)[leafOf(c.chart,code)]!==amounts[i]))return true;
 }
 return !same(s.bank.clientSwaps,positions(ds));
}
