import { issuingDesk } from './card-desks';
import {found,upheld,type Finding} from './findings';
import { interrupted } from '../shocks/interrupted';
import {takenBack} from './who-decides';
import {totalDeposits} from '../bank/measures';
import {ANOTHER_MONTH,firstOf,NOT_FILLED_IN,refused} from './refusals';
import {serviceTrust,type Rights} from './trust-service';
import {absOrder,absPolicy,poolOrder,type AbsOrder,type BusinessCase,type PoolOrder} from '@denovo/config';
import {credit,debit,post,openPeriod,periodRecord,type Ledger} from '../accounting/ledger';
import type {Catalog} from '../bank/catalog';
import {treasuryYield} from '../bank/market-rates';
import {collateralPosition} from '../bank/pledging';
import {fundingMix} from '../bank/liquidity';
import {roundHalfAway as round,cents} from '../core/money';
import {workingCopy} from '../corporate/books';
import type {ValidationResult} from '../game/decisions';
import type {GameState} from '../game/state';
import {saleMarketOf} from '../game/sales';
import {technologyEffects} from '../game/technology';
import {assignEquipment} from './equipment';
import {performing} from './lease-book';
import {log} from './lifecycle';
import {deskCash} from './service';
import {safe} from './settle';
import {probabilityAt} from '../credit/model';
import {assemble,inventory,type Assignment} from './trust-inventory';
import {exposure,originate,waterfall,collections,type Pool,type Tape,type Market} from './trust-pool';

const NO_POOLS='The bank has no securitization business set up.';
export interface Deal {rights?:Rights;issued:number;order:PoolOrder;pool:Pool}
type Flow=ReturnType<typeof waterfall>;
type Result=ReturnType<typeof originate>;
export interface Placement {rights?:Rights;order:PoolOrder;tape:Assignment;market:Market;result:Result}
export interface Receipt {rights?:Rights;opening:Deal;market:Market;transfer:boolean;stop:boolean;flow:Flow;refill?:Assignment}
export interface Close {
 month:number;seats:number;mode:string;policy:Desk['policy'];physical:number;capacity:number;reason:string;queue:number;
 funding?:{cash:number;reserved:number;required:number;gap:number};stock:number;unpaid:number;cost:number;paid:number;expires:number;successor:string;finding:boolean;
 leaseOwner?:number;placed?:Placement;declined?:Placement;order?:AbsOrder;receipts:Receipt[];failed:number;partner:number;monitor:number;
}
export interface Desk {
 id:number;paid:number;expires:number;seats:number;hire?:number;exit?:number;completed?:number;successor?:string;
 policy:NonNullable<AbsOrder['policy']>;pending?:AbsOrder;deals:Deal[];history:Close[];
}
export function trustDesk(b:BusinessCase,paid:number,mode:Desk['policy']['mode']):Desk{
 if(!b.terms.arranger)throw Error('Missing trust mandate');
 return {id:b.id,paid,expires:b.terms.arranger.expires,seats:0,policy:{mode,review:true,utilization:1,override:false},deals:[],history:[]};
}
/** How much of its team's room the office may fill: by hand the player's share; by a rule never over the house's once a deal has gone wrong or a department head decides. */
const paceOf=(c:Catalog,p:Desk['policy'],adverse:boolean)=>p.mode==='manual'||p.override?p.utilization:Math.min(p.utilization,p.mode==='delegated'||adverse?c.config.securitization.limit:1);
/** Its terms once `mode` decides (`who-decides.ts`). Taken back by hand it keeps the pace and the review in force. */
export function handedTo(c:Catalog,_s:unknown,d:Pick<Desk,'policy'|'history'>,mode:Desk['policy']['mode'],terms?:Desk['policy']):Desk['policy']{
 const h=d.history.at(-1),was=terms??(h?{...h.policy,override:false}:d.policy);
 if(!h||mode!=='manual'||was.mode==='manual')return {...was,mode};
 const prior=d.history.at(-2),adverse=h.receipts.some(r=>r.opening.pool.grade!=='AAA')||!!prior?.failed;
 return {...was,mode,utilization:h.policy.override?was.utilization:paceOf(c,{...was,mode:h.policy.mode},adverse),review:was.review||h.policy.mode==='delegated'&&!h.policy.override};
}
/** What the coming month runs on: the order signed for it, as the hand has it where staffing was taken back this month, or its standing terms. */
const signedTerms=(c:Catalog,s:GameState,d:Desk)=>{const p=d.pending?.policy;return !p?d.policy:p.mode!=='manual'&&takenBack(s)?handedTo(c,s,d,'manual',p):p;};
/** What stops its intake at the lock: no review, weak compliance, a bill unpaid or an incident. */
const findingsOf=(c:Catalog,s:GameState,d:Desk,p:Desk['policy'])=>found({review:!(p.mode==='delegated'&&!p.override||p.review),compliance:!(s.compliance.strength.length&&upheld(s.compliance.strength,c.config.service.compliance)),unpaid:d.history.at(-1)?.unpaid,interrupted:interrupted(s, d.id)});
const findingOf=(c:Catalog,s:GameState,d:Desk,p:Desk['policy'])=>findingsOf(c,s,d,p).length>0;
/** The same asked as an order is signed, with what is signed beside it. */
export function stopsOf(c:Catalog,s:GameState,id:number):Finding[]{
 const d=s.entityBooks?.trusts?.find(x=>x.id===id);
 return !d||d.completed!==undefined?[]:[...findingsOf(c,s,d,signedTerms(c,s,d)),...found({expired:s.meta.monthIndex>=(d.pending?.renew?.expires??d.expires)})];
}
export const POOL_SIGNED='An order of its own is signed this month already. Withdraw that one to give another.';
/** Why an order for a securitization desk would not be taken; null where it would. The checks as they always stood: the first that fails says why. */
export function trustBar(c:Catalog,s:GameState,d:Desk,o:AbsOrder):string|null{
 const b=s.businesses.cases.find(x=>x.id===d.id),t=b?.terms.arranger;
 if(!b||!t)return NO_POOLS;
 return firstOf([
  [()=>o.month!==s.meta.monthIndex,ANOTHER_MONTH],
  [()=>d.pending,POOL_SIGNED],
  [()=>b.pending,'It is to be closed, handed over or started again this month, and takes no order beside that.'],
  [()=>d.completed,'It has wound down for good.'],
  [()=>o.successor&&!d.exit,'Its loans are handed to another company to collect only while it winds down. Close it first.'],
  [()=>o.successor&&d.successor,'Another company collects its loans already.'],
  [()=>o.successor&&!d.deals.length,'It has no issue left to hand over.'],
  [()=>o.successor&&d.deals.some(x=>x.pool.late&&!o.successor?.acceptsArrears),'Some of the loans are behind. The other company has to take those too.'],
  [()=>o.renew&&d.exit,'It is winding down, and its agreement is not renewed.'],
  [()=>o.renew&&badRenewal(t.trustee,o,d.expires),'It is renewed with the trustee it has, and to a later month than it runs to now.'],
  [()=>!o.successor&&!o.renew&&d.exit,'It is winding down, and sells nothing more.'],
  [()=>o.issue&&b.status!=='effective','It is not at work, and cannot sell loans.'],
  [()=>o.issue&&!assemble(c,s,o.issue),'The bank does not hold these loans free to be sold, or too many of them are of the weakest credit it may sell.'],
  [()=>o.issue&&s.entityBooks?.trusts?.some(x=>x.pending?.issue?.product===o.issue?.product),'Loans of this kind are signed for another issue this month.'],
  [()=>o.issue&&o.issue.trustee!==t.trustee,'The issue has to name the trustee of its agreement.'],
  [()=>o.issue?.servicing==='retained'&&pools[o.issue.product]==='mortgage'&&!s.entityBooks?.servicing?.some(x=>x.history.at(-1)?.retain),'The bank can go on collecting home loans only with a mortgage servicing business that keeps loans it sells.'],
 ]);
}
export function submitTrust(c:Catalog,s:GameState,order:AbsOrder):ValidationResult|null{
 const parsed=absOrder.safeParse(order);
 if(!parsed.success)return refused('securitization',NOT_FILLED_IN);
 const o=parsed.data,d=s.entityBooks?.trusts?.find(x=>x.id===o.id);
 const why=!d?NO_POOLS:trustBar(c,s,d,o);
 if(why||!d||!s.entityBooks?.trusts)return refused('securitization',why??NO_POOLS);
 s.entityBooks={...s.entityBooks,trusts:s.entityBooks.trusts.map(x=>x===d?{...d,pending:o}:x)};
 return null;
}
/** A renewal is by the trustee the mandate names, and to a later date than the one in force. */
const badRenewal=(trustee:string,o:AbsOrder,expires:number)=>!!o.renew&&(o.renew.trustee!==trustee||o.renew.expires<=Math.max(o.month,expires));
function contract(s:GameState,d:Desk){
 const b=s.businesses.cases.find(b=>b.id===d.id);
 if(!b?.terms.arranger)throw Error('Missing trust authority');
 return b;
}
export function lockTrusts(c:Catalog,s:GameState){
 const month=s.meta.monthIndex,q=c.config.securitization;
 for(const d of s.entityBooks?.trusts??[]){
  if(d.completed!==undefined)continue;
  const b=contract(s,d),r=b.terms.route,t=need(b.terms.arranger),prior=d.history.at(-1),o=d.pending;
  delete d.pending;
  if(o?.policy)d.policy=o.policy;
  if(o?.renew)d.expires=o.renew.expires;
  if(o?.successor)d.successor=o.successor.name;
  const {mode,override}=d.policy;
  if(!d.seats&&b.status==='effective'&&!decisionsOf(s).staffing.hiringFreeze){
   d.hire??=month+(r.mode==='partner'?0:c.config.staffing.hiring.producerMonths);
   if(month>=d.hire)d.seats='producers' in r?r.producers:1;
  }
  const review=mode==='delegated'&&!override||d.policy.review;
  const finding=findingOf(c,s,d,d.policy);
  if((finding||month>=d.expires)&&b.status==='effective'){
   b.status='suspended';log(s,b,'Trust intake suspended. Remedy monitoring or renew the mandate and restart explicitly.',true);
  }
  const ramp='rampMonths' in r?Math.min(1,(month-d.paid)/r.rampMonths):1;
  const tech=Number(technologyEffects(c,s.technology).lenders[Number(c.loanFamily[c.loans.findIndex(l=>l.id==='auto_direct')])]);
  const physical=Math.floor(d.seats*q.capacity*tech*ramp);
  const adverse=d.deals.some(x=>x.pool.grade!=='AAA')||!!prior?.failed;
  const pace=paceOf(c,d.policy,adverse);
  const reason=b.status!=='effective'?b.status:!t.accepted||!t.approved?'External approval':
   !d.seats?'Hiring':s.runs.player.months?'Funding interruption':!s.bank.capital?.wellCapitalized?'Capital':'';
  const capacity=reason?0:Math.floor(physical*pace);
  const seats=d.seats,monitor=d.deals.length*q.monitor;
  const cost=(d.exit===undefined||d.exit===month?q.fixed+seats*q.specialist*(d.exit===month?1+c.config.profit.leavingMonths:1):0)+monitor+
   (d.exit===undefined&&review?q.review:0)+(d.deals.length>seats?q.step:0);
  if(d.exit!==undefined)d.seats=0;
  d.history.push({month,seats,mode,policy:{...d.policy},physical,capacity,reason,queue:0,stock:0,cost,paid:0,unpaid:0,
   expires:d.expires,successor:d.successor??'',finding,...(o?{order:o}:{}),receipts:[],failed:0,partner:0,monitor});
  if(o||mode!==prior?.mode||prior?.capacity!==capacity||prior?.finding!==finding){
   s.changes.push({month,area:'corporate',mode:override?'manual':mode,kind:'action',control:'business.trust.'+d.id,
    to:(o?.issue?'Signed issue. ':'')+(reason|| (adverse?'Prior risk review':'Team and utilization'))+' capacity '+capacity+' cents',unit:'text'});
  }
  if(override)d.policy={...d.policy,override:false};
 }
}
function journal(c:Catalog,ledger:Ledger,d:Desk,h:Close,phase:'corporate'|'opex'){
 return (source:string,items:[string,number][])=>{
  const dims={line:'business.'+(source==='equipment.provision'?h.leaseOwner:d.id)};
  post(c.chart,ledger,{source,period:h.month,phase,lines:items.filter(([,n])=>n).map(([code,n])=>
   (n>0?debit:credit)(code,cents(Math.abs(n)),dims))});
 };
}
export function costTrusts(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.trusts??[]){
  const h=d.history.at(-1);
  if(!h||h.month!==s.meta.monthIndex)continue;
  const sub=s.entityBooks?.children.find(x=>x.scope===d.id),owed=h.cost+(d.history.at(-2)?.unpaid??0);
  h.paid=sub?Math.max(0,Math.min(owed,deskCash(c,s,d)+(d.history.at(-2)?.unpaid??0))):owed;
  h.unpaid=owed-h.paid;
  const payroll=h.seats*c.config.securitization.specialist*(d.exit===h.month?1+c.config.profit.leavingMonths:1);
  journal(c,(sub??s.bank).ledger,d,h,'opex')('trust.office',[
    ['8110',payroll],[c.config.authority.books.expense,h.cost-payroll],[c.roles.cash,-h.paid],[c.roles.accruedExpenses,h.paid-h.cost]]);
 }
}
function remove(c:Catalog,s:GameState,a:Assignment){
 const {t,p,rows}=a,b=s.bank.loans;
 if(t.kind==='equipment'){
  const desk=s.entityBooks?.leases?.find(x=>!x.completed&&s.businesses.cases.some(y=>y.id===x.id&&y.terms.line==='equipment'));
  const e=desk?.evidence.at(-1),h=desk?.history.at(-1),book=b.equipment;
  if(!desk||!e||!h||!book)throw Error('Missing lease rights');
  const assignments=rows.map(x=>({month:x.vintage,tier:x.tier,amount:x.amount}));
  const face=h.face,acl=h.acl;
  (e.assigned??=[]).push(...assignments);
  assignEquipment(desk.cohorts,h,assignments);
  desk.cohorts=desk.cohorts.filter(x=>x.investment);
  book.positions=desk.cohorts.flatMap(x=>{
   const {basis,residual}=performing(x);
   return basis?[{amount:basis,rate:x.rate,months:Math.max(1,x.remaining),residual}]:[];
  });
  book.investment-=t.amount;book.feeBasis-=face-h.face-t.amount;book.acl-=acl-h.acl;
  if(acl-h.acl!==t.acl)throw Error('Lease allowance mismatch');
 }else{
  for(const x of rows)b.grid.balance[x.cell]=Number(b.grid.balance[x.cell])-x.amount;
  b.allowance[p]=Number(b.allowance[p])-t.acl;b.provision[p]=Number(b.provision[p])-t.acl;
  b.deferredFees[p]=Number(b.deferredFees[p])-t.fees;
  b.sales.deferredCosts[p]=Number(b.sales.deferredCosts[p])-t.costs;
  if(t.kind==='card'){
   const r=issuingDesk(s.entityBooks?.services?.desks)?.history.at(-1)?.issuing;
   const line=r?.books.find(x=>x.id===t.product);
   if(!line||!r)throw Error('Missing issuer');
   line.assigned=(line.assigned??0)+t.amount;line.balance-=t.amount;
   line.allowance-=t.acl;line.provision-=t.acl;r.outstanding-=t.amount;
  }
 }
}
export function position(id:number,x:Deal){
 const p=x.pool,e=exposure(p),t=p.t;
 let rest=p.stock;
 const tiers=x.order.picks.map((a,i)=>{
  const amount=i===x.order.picks.length-1?rest:Math.min(rest,round(a.amount*p.stock/t.amount));
  rest-=amount;return {tier:a.tier,amount};
 });
 return {...e,id,msr:x.rights?.right??0,advances:x.rights?.advances??0,servicer:x.rights?.transferred?undefined:x.rights?.owner,issued:x.issued,product:t.product,loan:p.sale?0:e.balance,acl:p.acl,late:p.late,tiers,
  months:Math.max(1,p.remaining),coupon:t.coupon,stock:p.stock,rate:need(p.notes[0]).coupon,
  cost:e.debt? p.notes.reduce((v,n)=>v+(n.par-n.held)*n.coupon,0)/e.debt:0};
}
export function syncPositions(c:Catalog,s:GameState){
 const positions=s.bank.trustPositions=(s.entityBooks?.trusts??[]).flatMap(d=>d.deals.map(x=>position(d.id,x)));
 const desk=issuingDesk(s.entityBooks?.services?.desks),h=desk?.history.at(-1);
 if(h?.issuing)for(const b of h.issuing.books){
  const pooled=positions.reduce((n,x)=>n+(x.product===b.id?x.stock:0),0);
  if(!pooled&&!b.assigned)continue;
  b.pooled=pooled;b.available=h.authority?Math.max(0,b.limit-b.balance-pooled):0;
  b.utilization=b.limit?(b.balance+pooled)/b.limit:0;
  const p=s.bank.loans.grid.issuing?.[c.loans.findIndex(x=>x.id===b.id)];
  if(p)p.unused=b.available;
 }
}
type Journal=ReturnType<typeof journal>;
function bookAssignment(c:Catalog,j:Journal,a:Assignment){
 const {t}=a,r=c.roles;
 j(t.kind==='equipment'?'equipment.provision':'loans.provision',[[r.allowance,t.acl],[r.provision,-t.acl]]);
}
function bookPlacement(c:Catalog,j:Journal,place:Placement,partner:number){
 const {result:z,tape:a}=place,p=z.pool,t=a.t,r=c.roles,e=exposure(p);
 const loan=need(c.loans[a.p]).ledger.balance;
 if(place.rights)j('trust.right',[[c.config.authority.books.investment,place.rights.right],['7185',-place.rights.right]]);
 bookAssignment(c,j,a);
 j(p.sale?'trust.sale':'trust.borrowed',[
  [loan,-t.amount+(p.sale?0:e.balance)],[r.deferredLoanFees,t.fees],[r.deferredLoanCosts,-t.costs],
  [r.cash,z.proceeds],['1340',e.value],['2235',-e.debt],['7185',-z.gain]]);
 j('trust.provision',[[r.provision,p.acl],[r.allowance,-p.acl]]);
 j('trust.execution',[[c.config.authority.books.expense,z.cost+partner],[r.cash,-z.cost-partner]]);
}
function bookReceipt(c:Catalog,j:Journal,r:Receipt){
 const {opening,flow:f,refill:a}=r,p=opening.pool,t=p.t,b=f.pool;
 const {cash,provision,allowance}=c.roles,loan=need(c.loans.find(x=>x.id===t.product)).ledger;
 if(a)bookAssignment(c,j,a);
 if(p.sale){
  if(a)j('trust.sale',[[loan.balance,-a.t.amount],[cash,a.t.amount]]);
  j('trust.distribution',[[cash,f.held],['1340',-f.held]]);
  j('trust.mark',[['1340',f.change],['7185',-f.change]]);
  j('trust.interest',[[cash,f.earned],['4226',-f.earned]]);
  if(r.rights){
   const v=r.rights,asset=c.config.authority.books.investment,change=v.right-need(opening.rights).right;
   j('trust.servicingRight',[[asset,change],['7160',-change]]);
   j('trust.advance',[[asset,v.advanced-v.paid-v.writeoff],[cash,v.paid-v.advanced],['7160',v.writeoff]]);
   j('trust.custody',[[cash,v.float-v.expense],['7160',-v.float],[c.config.authority.books.expense,v.expense]]);
  }
  if(p.service&&!r.transfer){
   j('trust.service',[[cash,f.fee],['7160',-f.fee]]);
   const expense=r.rights?0:round(p.late*c.config.securitization.collection);
   j('trust.collection',[[c.config.authority.books.expense,expense],[cash,-expense]]);
  }
 }else{
  const principal=f.f.scheduled+f.f.prepaid+f.f.received;
  const loss=f.f.defaults-f.f.recovery;
  const accrual=p.fees-b.fees-p.costs+b.costs;
  j('trust.principal',[[cash,principal],[loan.balance,-principal]]);
  j('trust.loss',[[allowance,loss],[loan.balance,-loss]]);
  j('trust.provision',[[provision,f.provision],[allowance,-f.provision]]);
  j('trust.interest',[[cash,f.f.interest],[loan.balance,accrual],[loan.interestIncome,-f.f.interest-accrual]]);
  j('trust.repaid',[[cash,-f.paid],['2235',f.paid]]);
  j('trust.extinguished',[['2235',f.written],['7185',-f.written]]);
  j('trust.coupon',[[cash,-f.expense-f.fee],['5240',f.expense],[c.config.authority.books.expense,f.fee]]);
 }
}
function replenish(c:Catalog,s:GameState,x:Deal,need:number){
 const {product,picks}=x.order;
 const {lots}=inventory(c,s,product,true);
 const selected=[];
 let remaining=need;
 for(const v of lots){
  if(!remaining)break;
  if(!v.eligible||!picks.some(y=>y.tier===v.tier))continue;
  const amount=Math.min(remaining,v.eligible);
  selected.push({tier:v.tier,vintage:v.vintage,amount});remaining-=amount;
 }
 if(remaining||!selected.length)return;
 const a=assemble(c,s,{product,picks:selected},true);
 if(a&&!a.t.fees&&!a.t.costs)return a;
}
export function trustCash(c:Catalog,s:GameState,share:number){
 const g=s.bank.loans.grid;
 const reserved=round(totalDeposits(c,s.bank.ledger.balances)*share)+(g.interbank?.earmarked??0)+
  (g.ndfi?.pending??0)+(g.abl?.pending??0)+(g.warehouse?.pending??0);
 return {cash:deskCash(c,s,{id:0}),reserved};
}
function execute(c:Catalog,s:GameState,d:Desk,h:Close,o:PoolOrder,market:Market){
 const q=c.config.securitization,b=contract(s,d),route=b.terms.route;
 if(h.reason||h.unpaid||interrupted(s, d.id)||s.runs.player.months||b.status!=='effective')return h.reason||'Interrupted';
 const a=assemble(c,s,o,true);
 if(!a)return 'Collateral changed';
 if(a.t.amount>h.capacity){h.queue=a.t.amount-h.capacity;return 'Capacity';}
 if(a.t.kind==='equipment'){
  const owner=s.entityBooks?.leases?.find(x=>!x.completed&&s.businesses.cases.some(y=>y.id===x.id&&y.terms.line==='equipment'));
  if(!owner)return 'Missing lease owner';
  h.leaseOwner=owner.id;
 }
 const z=originate(q,a.t,o,market);
 const partner=route.mode==='partner'?round(Math.max(0,z.gain)*(1-route.bankShare)):0;
 const {cash,reserved}=trustCash(c,s,decisionsOf(s).minimumCashShareOfDeposits);
 const advance=z.pool.service&&a.t.kind==='mortgage'?round(a.t.amount*c.config.servicing.reserve):0;
 const required=z.reason?q.legal+q.rating:z.cost+partner+advance;
 const gap=Math.max(0,required+reserved-cash);
 h.funding={cash,reserved,required,gap};
 if(gap||!safe(c,s,h.month))return 'Pre-funding or capital';
 if(z.reason){
  h.failed=q.legal+q.rating;
  h.declined={order:o,tape:a,market,result:z};
  journal(c,s.bank.ledger,d,h,'corporate')('trust.failed',[[c.roles.cash,-h.failed],[c.config.authority.books.expense,h.failed]]);
  return z.reason;
 }
 let rights:Rights|undefined;
 if(z.pool.service&&a.t.kind==='mortgage'){
  const host=s.entityBooks?.servicing?.find(x=>x.history.at(-1)?.retain&&need(x.history.at(-1)).room>=a.t.amount);
  if(!host||cash<z.cost+partner+round(a.t.amount*c.config.servicing.reserve))return 'Mortgage servicing capacity';
  rights=serviceTrust(c,z.pool,host.id,h.month,s.rates.mortgage30y,s.rates.sofr);
  if(!rights.right)return 'No recoverable servicing value';
 }
 const place={order:o,tape:a,result:z,market,...(rights?{rights}:{})};
 const deal={...(rights?{rights}:{}),issued:h.month,order:o,pool:z.pool};
 const trial={...s,bank:{...s.bank,loans:structuredClone(s.bank.loans),ledger:workingCopy(s.bank.ledger),
  trustPositions:[...(s.bank.trustPositions??[]),position(d.id,deal)]},
  entityBooks:a.t.kind==='card'||a.t.kind==='equipment'?structuredClone(s.entityBooks):s.entityBooks} as GameState;
 remove(c,trial,a);
 bookPlacement(c,journal(c,trial.bank.ledger,d,h,'corporate'),place,partner);
 const mix=fundingMix(c,trial.bank,s.rates,collateralPosition(c,trial.bank,s.rates));
 if(!safe(c,trial,h.month)||mix.mixJudged&&mix.liquidAssets<mix.totalAssets*s.settings.liquidityLimits.liquidity)return 'Funded limits';
 remove(c,s,a);
 bookPlacement(c,journal(c,s.bank.ledger,d,h,'corporate'),place,partner);
 if(rights)need(need(need(need(s.entityBooks).servicing).find(x=>x.id===rights.owner)).history.at(-1)).room-=a.t.amount;
 d.deals.push(deal);h.placed=place;h.partner=partner;
 return '';
}
// Open books, after portfolio sales, scheduled credit and operating costs.
// Each desk sees only the remaining inventory. No retry of a failed order.
export function settleTrusts(c:Catalog,s:GameState,draw:(()=>number)|null){
 const q=c.config.securitization;
 const stress=Math.min(q.stress,saleMarketOf(c,s.macro).stress);
 const base=Math.max(0,treasuryYield(s.rates,24));
 for(const d of s.entityBooks?.trusts??[]){
  const h=d.history.at(-1);
  if(!h||h.month!==s.meta.monthIndex)continue;
  const b=contract(s,d),j=journal(c,s.bank.ledger,d,h,'corporate');
  const active:Deal[]=[];
  for(const x of d.deals){
   const market={stress,base,noise:0},p=x.pool;
   const stop=!!h.reason||!!d.exit||!!h.unpaid||interrupted(s, d.id);
   const f=collections(q,p,market);
   const a=p.revolving&&!stop?replenish(c,s,x,f.scheduled+f.prepaid):undefined;
   const flow=waterfall(q,p,market,a?.t.amount,stop);
   const rights=x.rights?serviceTrust(c,flow.pool,x.rights.owner,h.month,s.rates.mortgage30y,s.rates.sofr,x.rights,!!d.successor):undefined;
   const r={...(rights?{rights}:{}),opening:x,market,transfer:!!d.successor,stop,flow,...(flow.refill&&a?{refill:a}:{})};
   if(r.refill)remove(c,s,r.refill);
   bookReceipt(c,j,r);
   h.receipts.push(r);
   if(flow.pool.stock+flow.pool.due||rights?.advances)active.push({...x,...(rights?{rights}:{}),pool:flow.pool});
   else log(s,b,'Trust '+x.issued+' discharged after final remittance.');
   if(p.revolving&&!flow.pool.revolving||p.grade!==flow.pool.grade||flow.out[0]?.loss)
    log(s,b,'Trust '+x.issued+' grade '+flow.pool.grade+', senior loss '+need(flow.out[0]).loss+' cents.',true);
  }
  d.deals=active;
  syncPositions(c,s);
  const o=h.order?.issue;
  if(o){
   const quality=Math.min(1,h.seats/(1+d.deals.length));
   const noise=draw?(2*draw()-1)*q.noise*(2-quality):0;
   h.reason=execute(c,s,d,h,o,{base,stress,noise});
   log(s,b,h.reason||('Closed '+(h.placed?.result.pool.sale?'sale':'secured funding')+' for '+h.placed?.result.proceeds+' cents.'),!!h.reason);
   syncPositions(c,s);
  }
  h.stock=d.deals.reduce((n,x)=>n+x.pool.stock+x.pool.due,0);
  if(d.exit!==undefined&&!d.deals.length&&!h.stock&&!h.unpaid&&!h.cost)d.completed=h.month;
 }
 syncPositions(c,s);
}

import {decisionsOf} from '../game/month/parts';
import {leafOf} from '../accounting/coa';
import {pools} from './trust-pool';
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function validTerm(c:Catalog,t:Tape){
 return Number.isSafeInteger(t.remaining)&&t.remaining>=1&&t.remaining<=
  Math.max(c.config.securitization.cardLife,...c.loanTermMonths);
}
function validAssignment(c:Catalog,a:Assignment,o?:PoolOrder){
 const {t,rows,stock,free,p}=a,q=c.config.securitization,loan=c.loans[p];
 if(!loan||!validTerm(c,t)||!rows.length||!Number.isSafeInteger(stock)||!Number.isSafeInteger(free)||
  [t.fees,t.costs,t.acl].some(v=>!Number.isSafeInteger(v)||v<0||v>t.amount)||
  new Set(rows.map(x=>x.tier+':'+x.vintage)).size!==rows.length)return false;
 const mean=(f:(x:typeof rows[number])=>number)=>rows.reduce((n,x)=>n+x.amount*f(x),0)/t.amount;
 const lgd=(x:typeof rows[number])=>Math.min(1,loan.credit.lgd*x.severity);
 if(t.weak!==mean(x=>Number(x.tier===q.tiers-1))||t.weak>q.weakShare||
   t.remaining!==Math.max(1,round(mean(x=>x.remaining)))||t.severity!==mean(lgd)||
   t.loss!==rows.reduce((n,x)=>n+x.amount*lgd(x)*probabilityAt(Number(c.credit.intercept[p*c.tiers+x.tier])+x.risk),0)/t.amount||
   t.prepay!==(loan.prepayment.model==='constantCpr'?loan.prepayment.cpr:loan.prepayment.model==='constantSmm'?12*loan.prepayment.smm:q.prepay))return false;
 return c.loans[p]?.id===t.product&&t.kind===pools[t.product]&&t.amount<=free&&free<=stock&&
  t.weight===Number(c.loanRiskWeight[p])&&rows.every(x=>Number.isSafeInteger(x.amount)&&x.amount>0&&x.amount<=x.eligible&&x.eligible<=x.owned-x.late&&x.age>=q.minimumAge&&x.late<=x.owned*q.maxLate&&x.tier>=0&&x.tier<q.tiers&&!x.excluded)&&
  rows.reduce((n,x)=>n+x.amount,0)===t.amount&&rows.reduce((n,x)=>n+x.amount*x.coupon,0)/t.amount===t.coupon&&
  (!o||o.product===t.product&&same(o.picks,rows.map(({tier,vintage,amount})=>({tier,vintage,amount}))));
}
// An import replays the complete series. A tick replays the last close
// from the previous dated tape. Forecast packets start at a bounded anchor.
export function invalidTrusts(c:Catalog,s:GameState,packet:boolean,tick:boolean){
 const ds=s.entityBooks?.trusts;
 if(!ds)return !!s.bank.trustPositions;
 const q=c.config.securitization,l=s.bank.ledger,next=openPeriod(l);
 if(!ds.length||new Set(ds.map(d=>d.id)).size!==ds.length)return true;
 const totals=new Map<number,{value:number;debt:number;gain:number}>();
 for(const d of ds){
  const b=contract(s,d),t=need(b.terms.arranger);
  if(!t.accepted||!t.approved||b.effective===null||d.paid<=b.effective||d.paid>=next||!absPolicy.safeParse(d.policy).success||
    (b.status==='runoff')!==(d.exit!==undefined)||d.completed!==undefined&&(!d.exit||d.completed<d.exit||d.completed>=next||d.deals.length)||
    d.pending&&(!absOrder.safeParse(d.pending).success||d.pending.id!==d.id||d.pending.month!==next||badRenewal(t.trustee,d.pending,d.expires)||
     d.pending.issue&&(d.pending.issue.trustee!==t.trustee||!assemble(c,s,d.pending.issue)||b.status!=='effective'))||
    !packet&&d.history.length!==(d.completed??next-1)-d.paid)return true;
  let prior:Deal[]|undefined=packet||tick?undefined:[];
  const closes=tick?d.history.slice(-2):d.history;
  for(let i=0;i<closes.length;i++){
   const h=need(closes[i]),prev=closes[i-1],m=h.month;
   if(m!==(d.completed??next-1)+i+1-closes.length||h.capacity<0||h.capacity>h.physical||
      h.order&&(!absOrder.safeParse(h.order).success||h.order.id!==d.id||h.order.month!==m)||
      (prev||m===d.paid+1)&&(h.unpaid!==(prev?.unpaid??0)+h.cost-h.paid||
      h.order&&badRenewal(t.trustee,h.order,prev?.expires??t.expires)||h.expires!==(h.order?.renew?.expires??prev?.expires??t.expires)||h.successor!==(h.order?.successor?.name??prev?.successor??'')))return true;
   if(h.order?.successor&&(d.exit===undefined||d.exit>=m||prev?.successor||!h.receipts.length||
      h.receipts.some(r=>r.opening.pool.late&&!h.order?.successor?.acceptsArrears)))return true;
   const review=h.policy.mode==='delegated'&&!h.policy.override||h.policy.review;
   const monitor=h.receipts.length*q.monitor;
   const payroll=h.seats*q.specialist*(d.exit===m?1+c.config.profit.leavingMonths:1);
   const expense=(d.exit===undefined||d.exit>=m?q.fixed+payroll:0)+monitor+
    ((d.exit===undefined||m<d.exit)&&review?q.review:0)+(h.receipts.length>h.seats?q.step:0);
   if(h.mode!==h.policy.mode||!absPolicy.safeParse(h.policy).success||!review&&!h.finding||
    [h.cost,h.paid,h.unpaid,h.physical,h.capacity,h.failed,h.queue,h.seats].some(n=>!Number.isSafeInteger(n)||n<0)||
    h.monitor!==monitor||h.cost!==expense||h.failed&&(!h.order?.issue||h.failed!==q.legal+q.rating||!h.reason)||
    h.partner!==(h.placed&&b.terms.route.mode==='partner'?round(Math.max(0,h.placed.result.gain)*(1-b.terms.route.bankShare)):0))return true;
   if(h.funding&&(h.funding.gap!==Math.max(0,h.funding.required+h.funding.reserved-h.funding.cash)||
    h.funding.gap&&h.reason!=='Pre-funding or capital')||h.placed&&(!h.funding||h.funding.gap))return true;
   if(prior&&!same(prior,h.receipts.map(r=>r.opening)))return true;
   const total=totals.get(m)??{value:0,debt:0,gain:0};
   totals.set(m,total);
   const active:Deal[]=[];
   for(const r of h.receipts){
    const start=r.opening.pool;
    if(!validTerm(c,start.t)||!Number.isSafeInteger(start.remaining)||start.remaining<0||
       start.remaining!==Math.max(0,start.t.remaining-start.age)||start.age<0||start.remaining>start.t.remaining)return true;
    if(r.market.stress<1||r.market.stress>q.stress||r.market.noise||r.transfer!==!!h.successor||!same(waterfall(q,r.opening.pool,r.market,r.refill?.t.amount,r.stop),r.flow)||
       r.refill&&(!validAssignment(c,r.refill)||!r.refill.rows.every(x=>r.opening.order.picks.some(y=>y.tier===x.tier))||r.refill.t.product!==r.opening.pool.t.product||r.refill.t.amount!==r.flow.refill))return true;
    const p=r.flow.pool;
    total.gain+=p.sale?r.flow.change:r.flow.written;
    const v=r.rights;
    if(!!v!==!!r.opening.rights||!!v!==(p.service&&p.t.kind==='mortgage')||v&&(
       v.owner!==r.opening.rights?.owner||r.opening.rights.transferred!==(r.transfer&&!h.order?.successor)||
       !s.entityBooks?.servicing?.some(x=>x.id===v.owner)||
       !same(v,serviceTrust(c,p,v.owner,m,v.market,v.overnight,r.opening.rights,r.transfer))))return true;
    if(p.stock+p.due||v?.advances)active.push({...r.opening,...(v?{rights:v}:{}),pool:p});
   }
   if(!!h.declined!==!!h.failed)return true;
   if(h.declined){
    const {tape,order,market,result}=h.declined;
    if(!h.funding||h.funding.gap||h.funding.required!==h.failed||h.declined.rights||
       !same(h.order?.issue,order)||!validAssignment(c,tape,order)||tape.t.amount>h.capacity||
       market.stress<1||market.stress>q.stress||Math.abs(market.noise)>2*q.noise||
       result.reason!==h.reason||result.proceeds||result.gain||!same(originate(q,tape.t,order,market),result))return true;
   }
   if(h.placed){
    const {tape,order,market,result}=h.placed;
    if(market.stress<1||market.stress>q.stress||Math.abs(market.noise)>2*q.noise||!poolOrder.safeParse(order).success||!same(h.order?.issue,order)||!validAssignment(c,tape,order)||
       order.trustee!==t.trustee||result.reason||tape.t.amount>h.capacity||h.failed||h.reason||h.finding||
       m>=h.expires||d.exit!==undefined&&m>=d.exit||!same(originate(q,tape.t,order,market),result))return true;
    const v=h.placed.rights;
    if(!!v!==(result.pool.service&&tape.t.kind==='mortgage')||v&&(!v.right||
       !s.entityBooks?.servicing?.some(x=>x.id===v.owner&&x.paid<m&&(m<next-1||x.seats>0)&&(x.exit===undefined||x.exit>m)&&
        (packet&&m<(x.history[0]?.month??0)||x.history.findLast(a=>a.month===m)?.retain))||
       !same(v,serviceTrust(c,result.pool,v.owner,m,v.market,v.overnight))))return true;
    active.push({...(v?{rights:v}:{}),issued:m,order,pool:result.pool});
    total.gain+=v?.right??0;
    total.gain+=result.gain;
   }
   if(h.stock!==active.reduce((v,x)=>v+x.pool.stock+x.pool.due,0))return true;
   for(const x of active){
    const e=exposure(x.pool);
    total.value+=e.value;total.debt+=e.debt;
   }
   prior=active;
  }
  if(!same(prior??[],d.deals)||d.expires!==(d.history.at(-1)?.expires??t.expires)||
   (d.successor??'')!==(d.history.at(-1)?.successor??''))return true;
 }
 for(let m=packet||tick?next-1:0;m<next;m++){
  const r=periodRecord(l,m),a=totals.get(m);
  if(r.closing[leafOf(c.chart,'1340')]!==(a?.value??0)||r.closing[leafOf(c.chart,'2235')]!==-(a?.debt??0)||
   r.activity[leafOf(c.chart,'7185')]!==-(a?.gain??0))return true;
 }
 return !same(s.bank.trustPositions,ds.flatMap(d=>d.deals.map(x=>position(d.id,x))));
}

function need<T>(x:T|null|undefined){if(x===null||x===undefined)throw Error("Missing trust evidence");return x;}
