import {underwriterOrder,underwriterPolicy,type BusinessCase,type UnderwriterOrder,type UnderwriterPolicy} from '@denovo/config';
import {credit,debit,entriesBetween,journalFrom,openPeriod,OPENING_PERIOD,periodRecord,post,type Ledger} from '../accounting/ledger';
import {leafOf} from '../accounting/coa';
import type {Catalog} from '../bank/catalog';
import {fundingMix} from '../bank/liquidity';
import {treasuryYield,type MarketRates} from '../bank/market-rates';
import {classTotal,netAssets} from '../bank/measures';
import {collateralPosition} from '../bank/pledging';
import {cents} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import {workingCopy} from '../corporate/books';
import {trial} from '../corporate/payout';
import type {ValidationResult} from '../game/decisions';
import {decisionsOf} from '../game/month/parts';
import type {GameState} from '../game/state';
import {technologyEffects} from '../game/technology';
import {pastRatesOf} from '../macro/rates';
import {past} from '../macro/state';
import {activity,allotment,choose,close,drawable,exemptPar,held,permits,riskWeight,solicit,type Evidence,type Mandate,type Position} from './capital-markets-book';
import {log} from './lifecycle';
import {trustCash} from './securitization';
import {deskCash} from './service';
import {safe} from './settle';

/**
 * Capital markets desks (catalog 32–33; 12 §4.6; 9.28). A desk signs firm commitments at lock out of the
 * mandates its last close found, takes investors' orders once the month's rates are known, and settles
 * at 11a on open books: it buys what it signed for, sells what investors took and carries the rest at
 * market. What was signed is settled whatever happens to its authority after. The player's own signed
 * takes and bounds are the only source of a commitment.
 */
type Result=ReturnType<typeof close>;
interface Plan {
 month:number;seats:number;policy:UnderwriterPolicy;order?:UnderwriterOrder;review:boolean;finding:boolean;expires:number;
 physical:number;payroll:number;cost:number;paid:number;unpaid:number;evidence:Evidence;
 deals:ReturnType<typeof choose>['deals'];refusals:ReturnType<typeof choose>['refusals'];
 all:boolean;clears:number[];noise:number[];
}
export interface Close extends Plan,Result {
 rates:MarketRates;forced:boolean;failed:string;stock:number;queue:number;busy:number;offers:Mandate[];
}
export interface Desk {
 id:number;paid:number;expires:number;seats:number;policy:UnderwriterPolicy;pending?:UnderwriterOrder|undefined;plan?:Plan;
 hire?:number;exit?:number;completed?:number;history:Close[];
}
/** What the bank's own capital, tax and rate risk read of its departments' books. */
export interface BankInventory {month:number;positions:Position[];interest:number;opening:{qualified:number;other:number}}

export function underwritingDesk(b:BusinessCase,paid:number,mode:UnderwriterPolicy['mode']):Desk{
 if(!b.terms.underwriter)throw Error('Missing underwriting agreement');
 // No bound is presumed: until the player sets them, a policy signs nothing.
 return {id:b.id,paid,expires:b.terms.underwriter.expires,seats:0,
  policy:{mode,review:true,utilization:1,commitment:0,inventory:0,spread:0,revenue:false,override:false},history:[]};
}
export const bookOf=(d:Desk):Position[]=>d.history.at(-1)?.book??[];
export const offersOf=(d:Desk):Mandate[]=>d.completed===undefined&&d.exit===undefined?d.history.at(-1)?.offers??[]:[];
function agreement(s:GameState,id:number){
 const b=s.businesses.cases.find(x=>x.id===id);
 if(!b?.terms.underwriter)throw Error('Missing underwriting authority');
 return {b,t:b.terms.underwriter,route:b.terms.route,share:b.terms.route.mode==='partner'?b.terms.route.bankShare:1};
}
const childOf=(s:GameState,id:number)=>s.entityBooks?.children.find(x=>x.scope===id);
/** Whether a desk with nothing pending may be given this order. A runoff, conversion or restart signed after it in the same month takes nothing from it. */
function acceptable(c:Catalog,s:GameState,d:Desk,o:UnderwriterOrder){
 if(d.completed!==undefined||o.id!==d.id||o.month!==s.meta.monthIndex)return false;
 const {b,t,share}=agreement(s,d.id);
 if(d.exit!==undefined&&!o.clear||o.takes&&b.status!=='effective')return false;
 if(o.renew&&(o.renew.clearing!==t.clearing||o.renew.expires<=Math.max(d.expires,o.month)))return false;
 if(o.clear?.some(i=>!bookOf(d).some(x=>x.issuer===i)))return false;
 const offers=offersOf(d);
 for(const a of o.takes??[]){
  const x=offers.find(x=>x.issuer===a.issuer);
  if(!x||x.security!==a.security||x.par!==a.par||x.spread!==a.spread||!allotment(c,x,share)||
   !permits(c,b.terms.line,x.kind,x.security,!!s.bank.capital?.wellCapitalized))return false;
 }
 return true;
}
export function submitUnderwriting(c:Catalog,s:GameState,order:UnderwriterOrder):ValidationResult|null{
 const parsed=underwriterOrder.safeParse(order),o=parsed.data,d=s.entityBooks?.underwriters?.find(x=>x.id===o?.id);
 if(!o||!d||d.pending||!s.entityBooks?.underwriters||agreement(s,d.id).b.pending||!acceptable(c,s,d,o))
  return {ok:false,issues:[{control:'underwriting',code:'notAllowed'}]};
 s.entityBooks={...s.entityBooks,underwriters:s.entityBooks.underwriters.map(x=>x===d?{...d,pending:o}:x)};
 return null;
}
/** Directors, associates and analysts: a team for each banker, or the two who stay beside a partner's lead. */
export function team(c:Catalog,partner:boolean,seats:number){
 const q=c.config.capitalMarkets.team;
 return (partner?q.partner:q.own).map(n=>n*seats);
}
/** A month's salaries and loading, cents: owed with a mandate or without one. */
export function payrollOf(c:Catalog,partner:boolean,seats:number){
 const q=c.config.capitalMarkets.team,[director=0,associate=0,analyst=0]=team(c,partner,seats);
 return Math.round((director*q.director+associate*q.associate+analyst*q.analyst)*c.config.staffing.pay.loading/YEAR);
}
function costOf(c:Catalog,partner:boolean,seats:number,review:boolean,positions:number,live:boolean){
 const q=c.config.capitalMarkets,wages=payrollOf(c,partner,seats);
 const payroll=wages*(live?1:1+c.config.staffing.hiring.severanceMonths);
 return {payroll,cost:payroll+(live?q.platform+(review?q.review:0):seats?q.platform*c.config.profit.terminationMonths:0)+q.monitor*positions};
}
/**
 * A pro forma on the books as they stand. A well capitalized bank must stay so; one that is only
 * adequately capitalized may still deal in general obligations, and must stay adequate.
 */
function sound(c:Catalog,s:GameState,month:number){
 if(s.bank.capital?.wellCapitalized)return safe(c,s,month);
 const {cap}=trial(c,s,month,{entity:1,amount:0,internal:false},false,false,false);
 return s.bank.capital?.category==='adequatelyCapitalized'&&cap.category===s.bank.capital.category;
}
/** How much more a team closes on the bank's loan origination system, as every desk of commercial bankers does. */
const commercial=(c:Catalog)=>Number(c.loanFamily[c.loans.findIndex(l=>l.id==='ci_line')]);
const places=(c:Catalog,seats:number,tech:number,ramp:number)=>Math.floor(seats*c.config.capitalMarkets.slots*tech*ramp);
const rampOf=(route:BusinessCase['terms']['route'],paid:number,month:number)=>'rampMonths' in route?Math.min(1,(month-paid)/route.rampMonths):1;
const staffOf=(route:BusinessCase['terms']['route'])=>'producers' in route?route.producers:1;
/** The least and the most any technology could do for those bankers. */
function reach(c:Catalog){
 const {lenders,upgrades}=c.config.technology,family=c.families[commercial(c)],tiers=Object.values(lenders);
 return upgrades.reduce(([least,most],u)=>{const v=(family&&u.effects.lenders?.[family])??1;return [least*Math.min(1,v),most*Math.max(1,v)];},[Math.min(...tiers),Math.max(...tiers)]) as [number,number];
}
const FAILED='Closing failed for want of cash';
function freeCash(c:Catalog,s:GameState,id:number){
 if(childOf(s,id))return deskCash(c,s,{id});
 const settings=decisionsOf(s),funds=trustCash(c,s,settings.minimumCashShareOfDeposits);
 const mix=fundingMix(c,s.bank,s.rates,collateralPosition(c,s.bank,s.rates));
 // A bank still funded by its capital is not held to the limits on its mix of funding (08; `settle.ts`, `securitization.ts`).
 return Math.floor(Math.min(funds.cash-funds.reserved,mix.mixJudged?mix.liquidAssets-mix.totalAssets*settings.liquidityLimits.liquidity:Infinity));
}
/** What the house limits are shares of, at the last close: the bank's total capital, or the equity of the subsidiary that signs. */
export function capitalOf(c:Catalog,s:GameState,id:number){
 const child=childOf(s,id);
 return child?classTotal(c,child.ledger.balances,'equity'):s.bank.capital?.totalCapital??0;
}
export function lockUnderwriting(c:Catalog,s:GameState){
 const month=s.meta.monthIndex;
 // Two desks draw on one bank: what the first signs for is not there for the second.
 let taken=0;
 for(const d of s.entityBooks?.underwriters??[]){
  if(d.completed!==undefined)continue;
  const {b,t,route,share}=agreement(s,d.id),prior=d.history.at(-1),o=d.pending,partner=route.mode==='partner';
  delete d.pending;
  if(o?.renew)d.expires=o.renew.expires;
  const policy=o?.policy??d.policy;
  if(!policy.override)d.policy=policy;
  const {mode,override}=policy,automatic=mode!=='manual'&&!override;
  const review=policy.review||automatic&&mode==='delegated';
  const finding=!review||!s.compliance.strength.every(x=>x>=c.config.service.compliance)||!!s.incidents.tail||!!prior?.unpaid||!!prior?.failed;
  if(b.status==='effective'&&(finding||month>=d.expires)){
   b.status='suspended';log(s,b,'Intake suspended. Resolve monitoring, cash and term findings before explicit restart.',true);
  }
  if(!d.seats&&b.status==='effective'&&!decisionsOf(s).staffing.hiringFreeze){
   d.hire??=month+(partner?0:c.config.staffing.hiring.producerMonths);
   if(month>=d.hire)d.seats=staffOf(route);
  }
  const seats=d.seats,book=bookOf(d),offers=offersOf(d);
  const physical=places(c,seats,Number(technologyEffects(c,s.technology).lenders[commercial(c)]),rampOf(route,d.paid,month)),live=d.exit===undefined||!!book.length;
  const costs=costOf(c,partner,seats,review,book.length,live),child=childOf(s,d.id);
  const well=!!s.bank.capital?.wellCapitalized,wanted=!!o?.takes||automatic&&policy.commitment>0&&!!offers.length;
  const reason=d.exit!==undefined?'runoff':b.status!=='effective'?b.status:!t.accepted||!t.approved?'Documentation':!seats?'Hiring':
   s.runs.player.months?'Funding interruption':s.enforcement.held?'Supervisory hold':wanted&&!sound(c,s,month)?'Pre-action capital or supervision':'';
  const evidence:Evidence={reason,well,capital:capitalOf(c,s,d.id),
   cash:Math.max(0,wanted&&!reason?freeCash(c,s,d.id)-costs.cost-(prior?.unpaid??0)-(child?0:taken):0),
   slots:reason?0:Math.floor(physical*policy.utilization)};
  const signed=choose(c,{line:b.terms.line,month,offers,book,order:o,policy,evidence,rates:prior?.rates,share});
  const committed=signed.deals.reduce((n,x)=>n+x.allotment,0);
  if(!child)taken+=committed+costs.cost;
  d.plan={month,seats,policy,...(o?{order:o}:{}),review,finding,expires:d.expires,physical,...costs,paid:0,unpaid:0,evidence,...signed,
   all:d.exit!==undefined,clears:o?.clear??[],noise:signed.deals.map(()=>0)};
  if(!live)d.seats=0;
  if(o||signed.deals.length||prior?.evidence.slots!==evidence.slots||mode!==prior?.policy.mode||prior?.finding!==finding){
   s.changes.push({month,area:'corporate',mode:override?'manual':mode,kind:'action',control:'business.underwriting.'+d.id,
    to:(reason||'Inside the player’s bounds')+'. Signed '+signed.deals.map(x=>'municipal issuer '+x.mandate.issuer+' for '+x.allotment+' cents ('+x.by+')').join(', ')+
     (signed.refusals.length?'. Left '+signed.refusals.map(x=>x.issuer+': '+x.reason).join(', '):''),unit:'text'});
  }
 }
}
/** The month's rates are known: investors answer. Nothing is booked before 11a. */
export function clearUnderwriting(s:GameState,draw:(()=>number)|null){
 for(const d of s.entityBooks?.underwriters??[])if(d.plan)d.plan.noise=d.plan.deals.map(()=>draw?2*draw()-1:0);
}
function journal(c:Catalog,l:Ledger,id:number,month:number){
 return (phase:'opex'|'corporate',source:string,items:[string,number][])=>{
  const lines=items.filter(x=>x[1]);
  if(lines.length)post(c.chart,l,{period:month,phase,source:'underwriting.'+source,
   lines:lines.map(([code,n])=>(n>0?debit:credit)(code,cents(Math.abs(n)),{line:'business.'+id}))});
 };
}
export function costUnderwriting(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.underwriters??[]){
  const p=d.plan;
  if(!p)continue;
  const child=childOf(s,d.id),prior=d.history.at(-1)?.unpaid??0;
  p.paid=child?Math.min(prior+p.cost,Math.max(0,deskCash(c,s,d)+prior)):p.cost;
  p.unpaid=p.cost+prior-p.paid;
  journal(c,(child??s.bank).ledger,d.id,p.month)('opex','office',[
   ['8110',p.payroll],[c.config.authority.books.expense,p.cost-p.payroll],[c.roles.cash,-p.paid],[c.roles.accruedExpenses,p.paid-p.cost]]);
 }
}
export const INVENTORY='1350',FEES='7188',GAINS='7189',EXEMPT='4227';
function settleBooks(c:Catalog,l:Ledger,id:number,month:number,r:Result){
 const j=journal(c,l,id,month),{cash}=c.roles,sum=<T>(xs:T[],f:(x:T)=>number)=>xs.reduce((n,x)=>n+f(x),0);
 const basis=sum(r.sales,x=>x.basis),sold=sum(r.sales,x=>x.proceeds);
 const placed=sum(r.placed,x=>x.sold+x.cleared),proceeds=sum(r.placed,x=>x.proceeds+x.dumped);
 j('corporate','coupon',[[cash,r.interest],[EXEMPT,-r.interest]]);
 j('corporate','sale',[[cash,sold],[INVENTORY,-basis],[GAINS,basis-sold]]);
 j('corporate','purchase',[[INVENTORY,r.bought],[FEES,-r.fee],[cash,r.fee-r.bought]]);
 j('corporate','distribution',[[cash,proceeds],[INVENTORY,-placed],[GAINS,placed-proceeds]]);
 const mark=r.trading-(sold-basis)-(proceeds-placed);
 j('corporate','mark',[[INVENTORY,mark],[GAINS,-mark]]);
 j('corporate','execution',[[c.config.authority.books.expense,r.execution],['8110',r.payout],[cash,-r.execution-r.payout]]);
}
function published(s:GameState,month:number):BankInventory|undefined{
 const own=(s.entityBooks?.underwriters??[]).filter(d=>!childOf(s,d.id));
 if(!own.length)return;
 const at=(m:number)=>own.flatMap(d=>d.history.findLast(h=>h.month===m)??[]);
 const now=at(month);
 return {month,positions:now.flatMap(h=>h.book),interest:now.reduce((n,h)=>n+h.interest,0),opening:exemptPar(at(month-1).flatMap(h=>h.book))};
}
/** Exempt coupons a subsidiary earned in a month: they leave its federal base and not its state's (17 §2). */
export function exemptCoupons(books:GameState['entityBooks'],id:number,month:number){
 return books?.underwriters?.find(d=>d.id===id)?.history.findLast(h=>h.month===month)?.interest??0;
}
/** The economy as the desk finds it `ago` months before the latest of its history: the month's rates, how far the ten-year yield has risen in a year, and the output gap. */
function climate(c:Catalog,s:GameState,rates:MarketRates,ago=0){
 if(!s.macro)return {rise:0,gap:0};
 return {rise:treasuryYield(rates,10*YEAR)-treasuryYield(pastRatesOf(c.macro,s.macro).at(ago+YEAR),10*YEAR),gap:past(c.macro.layout,s.macro,c.macro.layout.at.outputGap,ago)};
}
/** Underwriting volume of the last twelve months: what the business has to sell besides its people. */
const volume=(rows:Close[],month:number)=>rows.reduce((n,h)=>n+(h.month>month-YEAR?h.bought:0),0);

/**
 * A subsidiary's desk closes before the month's entity orders and the bank's after them: what it signed
 * for is paid first, so that a distribution or an advance has only what is left. Returns the next free
 * issuer number, which the two passes share.
 */
export function settleUnderwriting(c:Catalog,s:GameState,draw:(()=>number)|null,owner?:'subsidiary'|'bank',asked=1){
 const month=s.meta.monthIndex;
 for(const d of s.entityBooks?.underwriters??[]){
  if(owner&&(owner==='bank')===!!childOf(s,d.id))continue;
  const p=d.plan;
  if(!p)continue;
  delete d.plan;
  const {b,route}=agreement(s,d.id),opening=bookOf(d),child=childOf(s,d.id),partner=route.mode==='partner';
  const rates=s.rates,raw=child?deskCash(c,s,d):trustCash(c,s,0).cash,free=freeCash(c,s,d.id);
  const work=(forced:boolean,deals=p.deals)=>close(c,{...p,deals,partner,rates,forced},opening);
  // A funded pro forma: enough cash, and capital that still carries what was not sold, the bank's by its ratios on a copy, a subsidiary's by the house limit.
  const stands=(r:Result)=>{
   if(r.cash<0&&free+r.cash<0)return false;
   if(child){
    const equity=netAssets(c,child.ledger.balances)+r.fee+r.interest+r.trading-r.execution-r.payout;
    return r.inventory<=equity*c.config.capitalMarkets.limits.total;
   }
   const ledger=workingCopy(s.bank.ledger);
   settleBooks(c,ledger,d.id,month,r);
   const others=(s.bank.underwriting?.positions??[]).filter(x=>!opening.some(y=>y.issuer===x.issuer));
   return sound(c,{...s,bank:{...s.bank,ledger,underwriting:{month,positions:[...others,...r.book],interest:0,opening:{qualified:0,other:0}}}},month);
  };
  let r=work(false),forced=false,failed='';
  if(p.deals.length&&!stands(r)){forced=true;r=work(true);}
  if(p.deals.length&&raw+r.cash<0){
   // Not even a clearance covers the closing: the desk defaults on what it signed. No fee, no bonds.
   failed=FAILED;forced=false;p.refusals.push(...p.deals.map(x=>({issuer:x.mandate.issuer,by:x.by,reason:failed})));
   p.deals=[];p.noise=[];r=work(false);
  }
  settleBooks(c,(child??s.bank).ledger,d.id,month,r);
  const busy=activity(c,rates,climate(c,s,rates));
  const offers=draw&&d.seats&&d.exit===undefined?solicit(c,rates,month,d.seats,busy,asked,draw):[];
  asked+=offers.length;
  const queue=p.refusals.reduce((n,x)=>n+(x.reason==='Team capacity'?1:0),0);
  d.history.push({...p,...r,rates,forced,failed,queue,busy,offers,stock:volume(d.history,month)+r.bought});
  if(failed||forced)log(s,b,failed||'Bonds left over were cleared at a concession: capital or cash would not carry them. Trading '+r.trading+' cents.',true);
  else if(r.placed.length)log(s,b,'Closed '+r.placed.length+' issues for '+r.bought+' cents, fee '+r.fee+', kept '+r.inventory+'. Trading '+r.trading+' cents.');
  if(failed&&b.status==='effective')b.status='suspended';
  if(d.exit!==undefined&&!r.book.length&&!p.unpaid&&!p.cost)d.completed=month;
 }
 const own=owner==='subsidiary'?undefined:published(s,month);
 if(own)s.bank.underwriting=own;
 return asked;
}

const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const whole=(...xs:number[])=>xs.every(n=>Number.isSafeInteger(n)&&n>=0);
/** A month's clients are ones the flow could have drawn at its rates, asked of a desk with a team, and numbered in turn. */
function invalidOffers(c:Catalog,h:Close,taking:boolean,seen:Set<number>){
 const first=h.offers[0]?.issuer??0;
 return h.offers.length>(taking?c.config.capitalMarkets.flow.draws:0)||h.offers.some((x,i)=>{
  const bad=seen.has(x.issuer)||Math.floor(x.issuer/1000)!==h.month+1||x.issuer%1000<1||x.issuer!==first+i||!drawable(c,h.rates,x);
  seen.add(x.issuer);
  return bad;
 });
}
/** A month's record, where this copy of the books has it: a forecast packet drops the oldest, and a desk that wound down long ago closed in one of those. */
const recordOf=(l:Ledger,m:number)=>l.periods[m-(l.firstPeriod??OPENING_PERIOD)];
const REASONS=['','suspended','Documentation','Hiring','Funding interruption','Supervisory hold','Pre-action capital or supervision'];
/** What the desk knew at lock, as far as the close itself, the one before it and the entity's books still say it. */
function invalidEvidence(c:Catalog,s:GameState,d:Desk,h:Close,prev:Close|undefined,out:boolean){
 const {route}=agreement(s,d.id),{evidence:e,policy:p,month:m}=h,q=c.config.capitalMarkets,automatic=p.mode!=='manual'&&!p.override,r=e.reason;
 const wanted=!!h.order?.takes||!out&&automatic&&p.commitment>0&&!!prev?.offers.length;
 if(h.review!==(p.review||automatic&&p.mode==='delegated')||!h.finding&&(!h.review||!!prev?.unpaid||!!prev?.failed)||
   out!==(r==='runoff')||!out&&(!REASONS.includes(r)||r!=='suspended'&&(h.finding||m>=h.expires||(r==='Hiring')===!!h.seats))||
   r==='Pre-action capital or supervision'&&!wanted||e.slots!==(r?0:Math.floor(h.physical*p.utilization))||(!wanted||r)&&e.cash)return true;
 const ramp=rampOf(route,d.paid,m),now=Number(technologyEffects(c,s.technology).lenders[commercial(c)]),[least,most]=m===openPeriod(s.bank.ledger)-1?[now,now]:reach(c);
 if(h.physical<places(c,h.seats,least,ramp)||h.physical>places(c,h.seats,most,ramp))return true;
 // The economy's own history keeps each month's rates, and with them how busy the market was.
 const ago=s.macro?s.macro.historyFirstMonth+s.macro.historyRows-1-m:0;
 if(s.macro&&ago<s.macro.historyRows&&!same(h.rates,pastRatesOf(c.macro,s.macro).at(ago)))return true;
 if(!s.macro||ago+YEAR<s.macro.historyRows?h.busy!==activity(c,h.rates,climate(c,s,h.rates,ago)):!(h.busy>=q.climate.least&&h.busy<=q.climate.most))return true;
 if(!e.cash)return false;
 const child=childOf(s,d.id),l=child?.ledger??s.bank.ledger,close=recordOf(l,m-1);
 if(!close)return false;
 const at=(code:string)=>Number(close.closing[leafOf(c.chart,code)]),{cash,accruedExpenses,accruedInterestPayable}=c.roles;
 if(child){
  const tax=child.history.find(x=>x.period===m-1)?.tax.payable;
  return tax!==undefined&&e.cash!==at(cash)-tax+at(accruedExpenses)+at(accruedInterestPayable)-h.cost;
 }
 // The bank's own floors are settings no close keeps: its desk never had more than the cash there was as decisions were locked.
 if(m<journalFrom(l))return false;
 const leaf=leafOf(c.chart,cash);
 const moved=entriesBetween(l,m,m).reduce((n,x)=>x.phase==='lockDecisions'?x.lines.reduce((v,y)=>y.account===leaf?v+y.amount:v,n):n,0);
 return e.cash>at(cash)+moved-h.cost;
}
/** The terms in force run from order to order: between them only who decides may change, and a month's exception leaves them alone. */
const terms=(p:UnderwriterPolicy)=>({...p,mode:''});
/** Every close is worked again from what it recorded, and tied to the ledger of the entity that signed. A bounded packet starts at its first row. */
export function invalidUnderwriting(c:Catalog,s:GameState,packet:boolean,tick:boolean){
 const books=s.entityBooks,ds=books?.underwriters;
 if(!books||!ds)return !!s.bank.underwriting;
 const next=openPeriod(s.bank.ledger),seen=new Set<number>(),sums=new Map<string,number[]>();
 if(!ds.length||new Set(ds.map(x=>x.id)).size!==ds.length)return true;
 for(const d of ds){
  const {b,t,route,share}=agreement(s,d.id),partner=route.mode==='partner',child=childOf(s,d.id),last=d.history.at(-1),staff=staffOf(route),lag=partner?0:c.config.staffing.hiring.producerMonths;
  if(d.plan||!t.accepted||!t.approved||b.effective===null||d.paid<=b.effective||d.paid>=next||!underwriterPolicy.safeParse(d.policy).success||d.policy.override||
    !whole(d.seats)||d.seats&&d.seats!==staff||!packet&&d.history.length!==(d.completed??next-1)-d.paid||
    (d.exit!==undefined)!==(b.status==='runoff')||d.completed!==undefined&&(d.exit===undefined||d.completed<d.exit||d.completed>=next||last?.book.length||last?.unpaid||last?.cost)||
    d.exit!==undefined&&(d.hire!==undefined||d.completed===undefined&&!!last&&last.month>=d.exit&&!last.book.length&&!last.unpaid&&!last.cost)||
    d.hire!==undefined&&(!whole(d.hire)||d.hire-lag<=d.paid||d.hire-lag>=next)||
    d.expires!==(last?.expires??t.expires)||
    d.pending&&(!underwriterOrder.safeParse(d.pending).success||!acceptable(c,s,d,d.pending)))return true;
  const rows=tick?d.history.slice(-2):d.history;
  let standing=rows[0]?.month===d.paid+1?underwritingDesk(b,d.paid,'manual').policy:undefined;
  for(const [i,h] of rows.entries()){
   const m=h.month,prev=rows[i-1],opening=prev?.book??[],out=d.exit!==undefined&&m>=d.exit,given=h.order?.policy;
   if(m!==(d.completed??next-1)+i+1-rows.length||!underwriterPolicy.safeParse(h.policy).success||h.order&&(!underwriterOrder.safeParse(h.order).success||h.order.id!==d.id||h.order.month!==m)||
     !whole(h.seats,h.physical,h.payroll,h.cost,h.paid,h.unpaid,h.stock,h.queue,h.evidence.slots,h.evidence.cash)||h.noise.length!==h.deals.length||h.noise.some(x=>!(Math.abs(x)<=1))||
     h.seats&&h.seats!==staff||invalidOffers(c,h,!out&&h.seats>0,seen)||h.queue!==h.refusals.filter(x=>x.reason==='Team capacity').length||
     h.failed&&h.failed!==FAILED||h.forced&&!h.deals.length)return true;
   if(given?!same(h.policy,given):h.policy.override||standing&&!same(terms(h.policy),terms(standing)))return true;
   if(!h.policy.override)standing=h.policy;
   if(d.exit===undefined&&(h.seats?d.hire===undefined||m<d.hire:!!prev?.seats)||d.hire!==undefined&&m===d.hire-lag&&(lag?h.evidence.reason!=='Hiring':!h.seats))return true;
   if(m===(d.completed??next-1)&&d.completed===undefined&&!same(h.rates,s.rates))return true;
   const owner=child?.id??1,key=owner+':'+m,row=sums.get(key)??[0,0,0,0];
   sums.set(key,[h.inventory,-h.fee,-h.trading,-h.interest].map((v,k)=>v+Number(row[k])));
   if(!prev&&m!==d.paid+1)continue;
   const live=d.exit===undefined||m<d.exit||!!opening.length,costs=costOf(c,partner,h.seats,h.review,opening.length,live);
   if(h.cost!==costs.cost||h.payroll!==costs.payroll||h.unpaid!==(prev?.unpaid??0)+h.cost-h.paid||!child&&h.unpaid||
     h.expires!==(h.order?.renew?.expires??prev?.expires??t.expires)||h.all!==out||!same(h.clears,h.order?.clear??[])||
     h.order?.renew&&(h.order.renew.clearing!==t.clearing||h.order.renew.expires<=Math.max(prev?.expires??t.expires,m))||
     invalidEvidence(c,s,d,h,prev,out)||h.stock!==(packet&&!tick&&i<YEAR?h.stock:volume(d.history.filter(x=>x.month<=m),m)))return true;
   const known=packet?undefined:s.closes[m-1]?.bank.capital;
   if(known&&(h.evidence.well!==known.wellCapitalized||!child&&h.evidence.capital!==known.totalCapital))return true;
   if(child&&m>child.since&&m-1>=(child.ledger.firstPeriod??0)&&h.evidence.capital!==classTotal(c,periodRecord(child.ledger,m-1).closing,'equity'))return true;
   const signed=choose(c,{line:b.terms.line,month:m,offers:out?[]:prev?.offers??[],book:opening,order:h.order,policy:h.policy,evidence:h.evidence,rates:prev?.rates,share});
   if(h.failed?h.deals.length||!signed.deals.length||!same(h.refusals,[...signed.refusals,...signed.deals.map(x=>({issuer:x.mandate.issuer,by:x.by,reason:h.failed}))]):
     !same({deals:h.deals,refusals:h.refusals},signed))return true;
   const r=close(c,{...h,partner},opening);
   if(Object.entries(r).some(([k,v])=>!same(h[k as keyof Result],v)))return true;
  }
  if(standing&&(!same(terms(d.policy),terms(standing))||last&&!last.policy.override&&d.policy.mode!==last.policy.mode&&d.policy.mode!==s.settings.modes.staffing))return true;
  if(last&&d.seats!==(d.exit!==undefined&&!live(d,last)?0:last.seats))return true;
 }
 // The desks share one numbering of a month's clients: no number is missing.
 if(!packet&&!tick){
  const asked=new Map<number,[number,number]>();
  for(const x of seen){const m=Math.floor(x/1000),[n,top]=asked.get(m)??[0,0];asked.set(m,[n+1,Math.max(top,x%1000)]);}
  if([...asked.values()].some(([n,top])=>n!==top))return true;
 }
 for(const [key,want] of sums){
  const [owner,m]=key.split(':').map(Number) as [number,number];
  const l=owner===1?s.bank.ledger:s.entityBooks?.children.find(x=>x.id===owner)?.ledger;
  if(!l)return true;
  if(m<(l.firstPeriod??0)||tick&&m!==next-1)continue;
  const r=recordOf(l,m);
  if(!r&&packet)continue;
  if(!r)return true;
  if([INVENTORY,FEES,GAINS,EXEMPT].some((code,i)=>(i?r.activity:r.closing)[leafOf(c.chart,code)]!==Number(want[i])+0))return true;
 }
 return !same(s.bank.underwriting,published(s,next-1));
}
/** Whether the desk's last close still had bonds to sell as it opened. */
function live(d:Desk,h:Close){
 return h.month<Number(d.exit)||!!d.history.at(-2)?.book.length;
}

/** A subsidiary's inventory for the group's risk weights, which know the securities and not only the account. */
export function childInventory(c:Catalog,books:GameState['entityBooks'],month:number){
 const own=(books?.underwriters??[]).filter(d=>books?.children.some(x=>x.scope===d.id));
 return own.flatMap(d=>{
  const book=d.history.findLast(h=>h.month===month)?.book??[];
  return [...new Set(book.map(x=>riskWeight(c,x)))].sort((a,b)=>a-b).map(weight=>
   ({id:'underwriting:'+d.id+':'+weight,exposure:held(book.filter(x=>riskWeight(c,x)===weight)),weight}));
 }).filter(x=>x.exposure);
}
