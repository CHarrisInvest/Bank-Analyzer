import {found,upheld,type Finding} from './findings';
import { interrupted } from '../shocks/interrupted';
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
import {activity,allotment,choose,close,drawable,exemptPar,falling,held,netCapitalOf,permits,riskWeight,solicit,takes,type Deal,type Evidence,type Mandate,type Position} from './capital-markets-book';
import {bankActivity,bankDraws,bankSolicit,figures,isBanking,type Engagement,type Market} from './investment-bank';
import {log} from './lifecycle';
import {trustCash} from './securitization';
import {deskCash} from './service';
import {ANOTHER_MONTH,firstOf,NOT_FILLED_IN,refused} from './refusals';
import {takenBack} from './who-decides';
import {groupStands,safe} from './settle';

/**
 * Capital markets desks (catalog 32–33; 12 §4.6; 9.28). A desk signs firm commitments at lock out of the
 * mandates its last close found, takes investors' orders once the month's rates are known, and settles
 * at 11a on open books: it buys what it signed for, sells what investors took and carries the rest at
 * market. What was signed is settled whatever happens to its authority after. The player's own signed
 * takes and bounds are the only source of a commitment. Catalog 32 also places debt as agent, which
 * settles in the same step, and advises on sales of companies, which run for months and pay if they close.
 */
type Result=ReturnType<typeof close>;
interface Plan {
 month:number;seats:number;policy:UnderwriterPolicy;order?:UnderwriterOrder;review:boolean;finding:boolean;expires:number;
 physical:number;payroll:number;cost:number;paid:number;unpaid:number;evidence:Evidence;
 deals:ReturnType<typeof choose>['deals'];refusals:ReturnType<typeof choose>['refusals'];
 all:boolean;clears:number[];noise:number[];luck:number[];
}
export interface Close extends Plan,Result {
 rates:Market;forced:boolean;failed:string;stock:number;queue:number;busy:number;offers:Mandate[];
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
  policy:{mode,review:true,utilization:1,commitment:0,inventory:0,spread:0,revenue:false,...(isBanking(b.terms.line)?{equity:false,services:false}:{}),override:false},history:[]};
}
/** Its terms once `mode` decides (`who-decides.ts`): taken back by hand, a review that a department head had put on stays. A month's exception is no standing term. */
export function handedTo(_c:unknown,_s:unknown,d:Pick<Desk,'policy'|'history'>,mode:UnderwriterPolicy['mode'],terms?:UnderwriterPolicy):UnderwriterPolicy{
 const h=d.history.findLast(x=>!x.policy.override),was=terms??h?.policy??d.policy;
 return {...was,mode,...(h&&mode==='manual'&&was.mode!=='manual'?{review:was.review||h.review}:{})};
}
/** What the coming month runs on: the order signed for it, as the hand has it where staffing was taken back this month, or its standing terms. */
const signedTerms=(s:GameState,d:Desk)=>{const p=d.pending?.policy;return !p?d.policy:p.mode!=='manual'&&takenBack(s)?handedTo(null,s,d,'manual',p):p;};
/** What stops its intake at the lock: no review, weak compliance, an incident, a bill unpaid or a closing that failed. */
const findingsOf=(c:Catalog,s:GameState,d:Desk,p:UnderwriterPolicy)=>{const prior=d.history.at(-1);return found({review:!(p.review||p.mode==='delegated'&&!p.override),compliance:!upheld(s.compliance.strength,c.config.service.compliance),interrupted:interrupted(s, d.id),unpaid:prior?.unpaid,failed:prior?.failed});};
const findingOf=(c:Catalog,s:GameState,d:Desk,p:UnderwriterPolicy)=>findingsOf(c,s,d,p).length>0;
/** The same asked as an order is signed, with what is signed beside it. */
export function stopsOf(c:Catalog,s:GameState,id:number):Finding[]{
 const d=s.entityBooks?.underwriters?.find(x=>x.id===id);
 return !d||d.completed!==undefined?[]:[...findingsOf(c,s,d,signedTerms(s,d)),...found({expired:s.meta.monthIndex>=(d.pending?.renew?.expires??d.expires)})];
}
export const bookOf=(d:Desk):Position[]=>d.history.at(-1)?.book??[];
export const offersOf=(d:Desk):Mandate[]=>d.completed===undefined&&d.exit===undefined?d.history.at(-1)?.offers??[]:[];
/** Sales of companies in hand: signed, and neither closed nor fallen through. They are seen out whatever becomes of the desk's authority. */
export const engagementsOf=(d:Desk):Engagement[]=>d.history.at(-1)?.engagements??[];
const firm=(xs:readonly Deal[])=>xs.filter(x=>x.mandate.kind==='underwriting');
/** Bonds to sell or a sale to see out: the team stays for either. */
const busyWith=(h:Close|undefined)=>!!h?.book.length||!!h?.engagements?.length;
function agreement(s:GameState,id:number){
 const b=s.businesses.cases.find(x=>x.id===id);
 if(!b?.terms.underwriter)throw Error('Missing underwriting authority');
 return {b,t:b.terms.underwriter,route:b.terms.route,share:b.terms.route.mode==='partner'?b.terms.route.bankShare:1};
}
const childOf=(s:GameState,id:number)=>s.entityBooks?.children.find(x=>x.scope===id);
/** The bank, its holding company and every subsidiary: whoever of them issues, it is no client's mandate. */
const inGroup=(s:GameState,n:number)=>n===1||n===2||!!s.entityBooks?.children.some(x=>x.id===n);
/** Net capital of catalog 32's broker-dealer as its books stand, or nothing where the line has no such test or no subsidiary yet. */
export function bankerStanding(c:Catalog,s:GameState,b:Pick<BusinessCase,'id'|'terms'>){
 const child=isBanking(b.terms.line)&&childOf(s,b.id),d=s.entityBooks?.underwriters?.find(x=>x.id===b.id);
 return child?netCapitalOf(c,classTotal(c,child.ledger.balances,'equity'),d?bookOf(d):[]):null;
}
export function bankerBars(c:Catalog,s:GameState,b:Pick<BusinessCase,'id'|'terms'>){
 return (bankerStanding(c,s,b)?.excess??0)<0?['Net capital under its minimum. Capitalize before an explicit restart']:[];
}
/** The month's rates as a line sees them: catalog 32 also prices shares. Where no economy runs, share prices stand still. */
function marketOf(c:Catalog,s:GameState,line:string,rates:MarketRates,ago=0):Market{
 return isBanking(line)?{...rates,equity:s.macro?past(c.macro.layout,s.macro,c.macro.layout.at.equityIndex,ago):1}:rates;
}
/** Why a desk with nothing pending may not be given this order, by the first check that fails; null where it may. A runoff, conversion or restart signed after it in the same month takes nothing from it. */
function against(c:Catalog,s:GameState,d:Desk,o:UnderwriterOrder){
 const {b,t,share}=agreement(s,d.id),offers=offersOf(d),{line}=b.terms;
 function* checks():Generator<readonly [()=>unknown,string]>{
  yield [()=>d.completed!==undefined,'It has wound down, and takes no more orders.'];
  yield [()=>o.id!==d.id||o.month!==s.meta.monthIndex,ANOTHER_MONTH];
  yield [()=>d.exit!==undefined&&!o.clear,'It is winding down: it sells all it holds, and takes no other order.'];
  yield [()=>o.takes&&b.status!=='effective','It is stopped, and takes on nothing new until it is started again.'];
  yield [()=>o.renew&&o.renew.clearing!==t.clearing,'The agreement is renewed with the clearing firm that signed it, and with no other.'];
  yield [()=>o.renew&&o.renew.expires<=Math.max(d.expires,o.month),'The agreement has to run longer than it does now.'];
  yield [()=>o.clear?.some(i=>!bookOf(d).some(x=>x.issuer===i)),'It no longer holds all of what is to be sold.'];
  for(const a of o.takes??[]){
   const x=offers.find(x=>x.issuer===a.issuer);
   yield [()=>!x||takes(line,a)!==x.kind||x.security!==a.security||x.par!==a.par||x.spread!==a.spread,'Mandate withdrawn or changed'];
   yield [()=>inGroup(s,a.issuer),'The client is a company of the bank’s own group.'];
   yield [()=>!x||!allotment(c,x,share),'Below one denomination'];
   yield [()=>!x||!permits(c,line,x.kind,x.security,!!s.bank.capital?.wellCapitalized),isBanking(line)?'Outside the line’s authority':c.config.capitalMarkets.eligible.wellCapitalized.some(y=>y===a.security)?'Revenue issue needs a well capitalized bank':'Not bank-eligible'];
  }
 }
 return firstOf(checks());
}
const acceptable=(c:Catalog,s:GameState,d:Desk,o:UnderwriterOrder)=>against(c,s,d,o)===null;
export const NO_DESK='It is not set up yet. It takes orders once it is.';
/** Why nothing can be signed for a desk this month beside what is signed already; null where an order may be. */
export function taken(s:GameState,d:Desk|undefined){
 return !d?NO_DESK:d.pending?'An order of its own is signed this month already, and it takes one a month. Withdraw that one to give another.':
  agreement(s,d.id).b.pending?'It is to be closed, handed over or started again this month, and takes no order of its own beside that.':null;
}
export function submitUnderwriting(c:Catalog,s:GameState,order:UnderwriterOrder):ValidationResult|null{
 const parsed=underwriterOrder.safeParse(order),o=parsed.data,d=s.entityBooks?.underwriters?.find(x=>x.id===o?.id);
 const why=!o?NOT_FILLED_IN:taken(s,d)??(d?against(c,s,d,o):NO_DESK);
 if(why!==null||!o||!d||!s.entityBooks?.underwriters)return refused('underwriting',why??NO_DESK);
 s.entityBooks={...s.entityBooks,underwriters:s.entityBooks.underwriters.map(x=>x===d?{...d,pending:o}:x)};
 return null;
}
/** Directors, associates and analysts: a team for each banker, or the two who stay beside a partner's lead. */
export function team(c:Catalog,partner:boolean,seats:number,line?:string){
 const q=figures(c,line).team;
 return (partner?q.partner:q.own).map(n=>n*seats);
}
/** A month's salaries and loading, cents: owed with a mandate or without one. */
export function payrollOf(c:Catalog,partner:boolean,seats:number,line?:string){
 const q=figures(c,line).team,[director=0,associate=0,analyst=0]=team(c,partner,seats,line);
 return Math.round((director*q.director+associate*q.associate+analyst*q.analyst)*c.config.staffing.pay.loading/YEAR);
}
function costOf(c:Catalog,line:string,partner:boolean,seats:number,review:boolean,positions:number,live:boolean){
 const q=figures(c,line),wages=payrollOf(c,partner,seats,line);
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
/** The commercial lenders' kind of loan: the loan origination system speeds a team here as it speeds them. */
const commercial=(c:Catalog)=>Number(c.loanFamily[c.loans.findIndex(l=>l.id==='ci_line')]);
const places=(c:Catalog,line:string,seats:number,tech:number,ramp:number)=>Math.floor(seats*figures(c,line).slots*tech*ramp);
/** What the loan system does for a municipal desk. It does nothing for bankers who advise and place. */
const techOf=(c:Catalog,s:GameState,line:string)=>isBanking(line)?1:Number(technologyEffects(c,s.technology).lenders[commercial(c)]);
const rampOf=(route:BusinessCase['terms']['route'],paid:number,month:number)=>'rampMonths' in route?Math.min(1,(month-paid)/route.rampMonths):1;
const staffOf=(route:BusinessCase['terms']['route'])=>'producers' in route?route.producers:1;
/** The least and the most any technology could do for those bankers. */
function reach(c:Catalog){
 const {lenders,upgrades}=c.config.technology,family=c.families[commercial(c)],tiers=Object.values(lenders);
 return upgrades.reduce(([least,most],u)=>{const v=(family&&u.effects.lenders?.[family])??1;return [least*Math.min(1,v),most*Math.max(1,v)];},[Math.min(...tiers),Math.max(...tiers)]) as [number,number];
}
const FAILED='Closing failed for want of cash';
export function freeCash(c:Catalog,s:GameState,id:number){
 if(childOf(s,id))return deskCash(c,s,{id});
 const settings=decisionsOf(s),funds=trustCash(c,s,settings.minimumCashShareOfDeposits);
 const mix=fundingMix(c,s.bank,s.rates,collateralPosition(c,s.bank,s.rates));
 // A bank still funded by its capital is not held to the limits on its mix of funding (08; `settle.ts`, `securitization.ts`).
 return Math.floor(Math.min(funds.cash-funds.reserved,mix.mixJudged?mix.liquidAssets-mix.totalAssets*settings.liquidityLimits.liquidity:Infinity));
}
/** Whether a policy has anything it might sign: a commitment inside its bounds or, at catalog 32, work that takes none. */
const wants=(p:UnderwriterPolicy,offers:number)=>p.mode!=='manual'&&!p.override&&(p.commitment>0||!!p.services)&&!!offers;
const NOUN={underwriting:'issue of client ',placement:'placement for client ',advice:'sale advised for client '};
const named=(line:string,o:Mandate)=>(isBanking(line)?(o.security==='equity'?'share ':o.kind==='underwriting'?'bond ':'')+NOUN[o.kind]:'municipal issuer ')+o.issuer;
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
  const {b,t,route,share}=agreement(s,d.id),prior=d.history.at(-1),o=d.pending,partner=route.mode==='partner',{line}=b.terms,banking=isBanking(line);
  delete d.pending;
  if(o?.renew)d.expires=o.renew.expires;
  const policy=o?.policy??d.policy;
  if(!policy.override)d.policy=policy;
  const {mode,override}=policy,automatic=mode!=='manual'&&!override;
  const review=policy.review||automatic&&mode==='delegated';
  const finding=findingOf(c,s,d,policy);
  if(b.status==='effective'&&(finding||month>=d.expires)){
   b.status='suspended';log(s,b,'Intake suspended. Resolve monitoring, cash and term findings before explicit restart.',true);
  }
  if(!d.seats&&b.status==='effective'&&!decisionsOf(s).staffing.hiringFreeze){
   d.hire??=month+(partner?0:c.config.staffing.hiring.producerMonths);
   if(month>=d.hire)d.seats=staffOf(route);
  }
  const seats=d.seats,book=bookOf(d),offers=offersOf(d);
  const physical=places(c,line,seats,techOf(c,s,line),rampOf(route,d.paid,month)),live=d.exit===undefined||busyWith(prior);
  const costs=costOf(c,line,partner,seats,review,book.length,live),child=childOf(s,d.id);
  const well=!!s.bank.capital?.wellCapitalized,wanted=!!o?.takes||wants(policy,offers.length),capital=capitalOf(c,s,d.id);
  const reason=d.exit!==undefined?'runoff':b.status!=='effective'?b.status:!t.accepted||!t.approved?'Documentation':!seats?'Hiring':
   s.runs.player.months?'Funding interruption':s.enforcement.held?'Supervisory hold':wanted&&!sound(c,s,month)?'Pre-action capital or supervision':'';
  const evidence:Evidence={reason,well,capital,
   cash:Math.max(0,wanted&&!reason?freeCash(c,s,d.id)-costs.cost-(prior?.unpaid??0)-(child?0:taken):0),
   slots:reason?0:Math.max(0,Math.floor(physical*policy.utilization)-engagementsOf(d).length),...(banking?{net:capital-costs.cost}:{})};
  const signed=choose(c,{line,month,offers,book,order:o,policy,evidence,rates:prior?.rates,share});
  const committed=signed.deals.reduce((n,x)=>n+x.allotment,0);
  if(!child)taken+=committed+costs.cost;
  d.plan={month,seats,policy,...(o?{order:o}:{}),review,finding,expires:d.expires,physical,...costs,paid:0,unpaid:0,evidence,...signed,
   all:d.exit!==undefined,clears:o?.clear??[],noise:signed.deals.map(()=>0),luck:book.map(()=>1)};
  if(!live)d.seats=0;
  if(o||signed.deals.length||prior?.evidence.slots!==evidence.slots||mode!==prior?.policy.mode||prior?.finding!==finding){
   s.changes.push({month,area:'corporate',mode:override?'manual':mode,kind:'action',control:'business.underwriting.'+d.id,
    to:(reason||'Inside the player’s bounds')+'. Signed '+signed.deals.map(x=>named(line,x.mandate)+' for '+x.allotment+' cents ('+x.by+')').join(', ')+
     (signed.refusals.length?'. Left '+signed.refusals.map(x=>x.issuer+': '+x.reason).join(', '):''),unit:'text'});
  }
 }
}
/** The month's rates are known: investors answer, and so do the buyers of companies whose sale is due. Nothing is booked before 11a. Catalog 32 draws from a generator of its own. */
export function clearUnderwriting(s:GameState,draw:(()=>number)|null,bankers=draw,issuers:(()=>number)|null=null){
 for(const d of s.entityBooks?.underwriters??[])if(d.plan){
  const u=isBanking(agreement(s,d.id).b.terms.line)?bankers:draw;
  d.plan.noise=[...d.plan.deals,...falling(engagementsOf(d),d.plan.month)].map(()=>u?2*u()-1:0);
  // Whether an issuer still held has failed is news of the month too, from a generator of its own.
  if(issuers)d.plan.luck=bookOf(d).map(()=>issuers());
 }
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
export const INVENTORY='1350',FEES='7188',GAINS='7189',EXEMPT='4227',TAXED='4228';
/** Coupons of corporate bonds: ordinary income of the subsidiary that holds them. */
const taxedOf=(r:Pick<Result,'sales'>)=>r.sales.reduce((n,x)=>n+(x.taxed?x.interest:0),0);
function settleBooks(c:Catalog,l:Ledger,id:number,month:number,r:Result){
 const j=journal(c,l,id,month),{cash}=c.roles,sum=<T>(xs:T[],f:(x:T)=>number)=>xs.reduce((n,x)=>n+f(x),0);
 const basis=sum(r.sales,x=>x.basis),sold=sum(r.sales,x=>x.proceeds);
 const placed=sum(r.placed,x=>x.sold+x.cleared),proceeds=sum(r.placed,x=>x.proceeds+x.dumped);
 const taxed=taxedOf(r),agency=r.agency??0;
 j('corporate','coupon',[[cash,r.interest],[EXEMPT,taxed-r.interest],[TAXED,-taxed]]);
 j('corporate','sale',[[cash,sold],[INVENTORY,-basis],[GAINS,basis-sold]]);
 j('corporate','purchase',[[INVENTORY,r.bought],[FEES,agency-r.fee],[cash,r.fee-agency-r.bought]]);
 j('corporate','agency',[[cash,agency],[FEES,-agency]]);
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
 const h=books?.underwriters?.find(d=>d.id===id)?.history.findLast(h=>h.month===month);
 return h?h.interest-taxedOf(h):0;
}
/** The economy as the desk finds it `ago` months before the latest of its history: the month's rates, how far the ten-year yield has risen in a year, the output gap and, for catalog 32, how far share prices have outgrown their trend in that year. */
function climate(c:Catalog,s:GameState,line:string,rates:MarketRates,ago=0){
 if(!s.macro)return {rise:0,gap:0};
 const {layout,config}=c.macro,shares=(m:number)=>past(layout,s.macro as NonNullable<GameState['macro']>,layout.at.equityIndex,m);
 return {...(isBanking(line)?{shares:shares(ago)/shares(ago+YEAR)-1-config.equity.trendGrowth}:{}),rise:treasuryYield(rates,10*YEAR)-treasuryYield(pastRatesOf(c.macro,s.macro).at(ago+YEAR),10*YEAR),gap:past(c.macro.layout,s.macro,c.macro.layout.at.outputGap,ago)};
}
/** What clients raised or sold through the desk in a month: bought for them, placed for them, or sold on its advice. */
const dealt=(r:Result)=>r.bought+r.placed.reduce((n,x)=>n+(x.agent??0),0)+(r.advised?.reduce((n,x)=>n+(x.completed?x.par:0),0)??0);
/** The same over the last twelve months: what the business has to sell besides its people. */
const volume=(rows:Close[],month:number)=>rows.reduce((n,h)=>n+(h.month>month-YEAR?dealt(h):0),0);

/**
 * A subsidiary's desk closes before the month's entity orders and the bank's after them: what it signed
 * for is paid first, so that a distribution or an advance has only what is left. Returns the next free
 * issuer number, which the two passes share. Catalog 32 asks a generator of its own, `bankers`, so that
 * neither line's clients depend on the other's.
 */
export function settleUnderwriting(c:Catalog,s:GameState,draw:(()=>number)|null,owner?:'subsidiary'|'bank',asked=1,bankers=draw){
 const month=s.meta.monthIndex;
 for(const d of s.entityBooks?.underwriters??[]){
  if(owner&&(owner==='bank')===!!childOf(s,d.id))continue;
  const p=d.plan;
  if(!p)continue;
  delete d.plan;
  const {b,route}=agreement(s,d.id),opening=bookOf(d),child=childOf(s,d.id),partner=route.mode==='partner',{line}=b.terms,banking=isBanking(line);
  const rates=marketOf(c,s,line,s.rates),raw=child?deskCash(c,s,d):trustCash(c,s,0).cash,free=freeCash(c,s,d.id);
  const work=(forced:boolean)=>close(c,{...p,partner,rates,forced,line},opening,engagementsOf(d)),signing=!!firm(p.deals).length;
  // A funded pro forma: enough cash, and capital that still carries what was not sold, the bank's by its ratios on a copy, a subsidiary's by the house limit. A broker-dealer must keep its net capital too, in a month it signs nothing as in any other.
  const stands=(r:Result)=>{
   if(r.cash<0&&free+r.cash<0)return false;
   if(child){
    const equity=netAssets(c,child.ledger.balances)+r.fee+r.interest+r.trading-r.execution-r.payout;
    if(signing&&r.inventory>equity*figures(c,line).limits.total||banking&&netCapitalOf(c,equity,r.book).excess<0)return false;
    // The group carries what its subsidiary could not sell: its capital must still stand once the closing is on the subsidiary's books.
    return groupStands(c,s,month,copy=>{
     const own=childOf(copy,d.id);
     if(own)settleBooks(c,own.ledger,d.id,month,r);
     if(copy.entityBooks)copy.entityBooks.underwriters=(copy.entityBooks.underwriters??[]).map(x=>x.id===d.id?{...x,history:[...x.history,{...p,...r,month,rates,forced:false,failed:'',stock:0,queue:0,busy:0,offers:[]}]}:x);
    });
   }
   const ledger=workingCopy(s.bank.ledger);
   settleBooks(c,ledger,d.id,month,r);
   const others=(s.bank.underwriting?.positions??[]).filter(x=>!opening.some(y=>y.issuer===x.issuer));
   return sound(c,{...s,bank:{...s.bank,ledger,underwriting:{month,positions:[...others,...r.book],interest:0,opening:{qualified:0,other:0}}}},month);
  };
  let r=work(false),forced=false,failed='';
  if((signing||banking&&opening.length)&&!stands(r)){forced=true;r=work(true);}
  if(p.deals.length&&raw+r.cash<0){
   // Not even a clearance covers the closing: the desk defaults on what it signed. No fee, no bonds. Work that buys nothing goes on if its own costs can be paid.
   const all=p.deals,noise=p.noise,keep=(test:(x:Deal)=>boolean)=>{
    p.deals=all.filter(test);p.noise=noise.filter((_,i)=>i>=all.length||test(all[i] as Deal));r=work(false);
   };
   failed=FAILED;forced=false;
   keep(x=>x.mandate.kind!=='underwriting');
   if(p.deals.length&&raw+r.cash<0)keep(()=>false);
   p.refusals.push(...all.filter(x=>!p.deals.includes(x)).map(x=>({issuer:x.mandate.issuer,by:x.by,reason:failed})));
  }
  settleBooks(c,(child??s.bank).ledger,d.id,month,r);
  const weather=climate(c,s,line,rates),busy=banking?bankActivity(c,rates,weather):activity(c,rates,weather),u=banking?bankers:draw;
  const offers=!u||!d.seats||d.exit!==undefined?[]:banking?bankSolicit(c,rates,month,d.seats,weather,asked,u):solicit(c,rates,month,d.seats,busy,asked,u);
  asked+=offers.length;
  const queue=p.refusals.reduce((n,x)=>n+(x.reason==='Team capacity'?1:0),0);
  d.history.push({...p,...r,rates,forced,failed,queue,busy,offers,stock:volume(d.history,month)+dealt(r)});
  for(const x of r.sales)if(x.defaulted)log(s,b,'Client '+x.issuer+' failed while the desk still held its securities, worth '+x.basis+' cents. Left for the holder '+x.proceeds+' cents.',true);
  if(failed||forced)log(s,b,failed||'Bonds left over were cleared at a concession: capital or cash would not carry them. Trading '+r.trading+' cents.',true);
  else if(r.advised&&(r.placed.length||r.advised.length)){
   const sales=r.advised.filter(x=>x.completed).length;
   log(s,b,'Worked '+r.placed.length+' mandates: bought '+r.bought+' cents, placed '+r.placed.reduce((n,x)=>n+(x.agent??0),0)+' as agent. Sales closed '+sales+', fallen through '+(r.advised.length-sales)+
    '. Fees '+r.fee+', kept '+r.inventory+'. Trading '+r.trading+' cents.');
  }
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
function invalidOffers(c:Catalog,line:string,h:Close,taking:boolean,seen:Set<number>){
 const first=h.offers[0]?.issuer??0;
 return h.offers.length>(taking?isBanking(line)?bankDraws(c):c.config.capitalMarkets.flow.draws:0)||h.offers.some((x,i)=>{
  const bad=seen.has(x.issuer)||Math.floor(x.issuer/1000)!==h.month+1||x.issuer%1000<1||x.issuer!==first+i||!drawable(c,h.rates,x,line);
  seen.add(x.issuer);
  return bad;
 });
}
/** A month's record, where this copy of the books has it: a forecast packet drops the oldest, and a desk that wound down long ago closed in one of those. */
const recordOf=(l:Ledger,m:number)=>l.periods[m-(l.firstPeriod??OPENING_PERIOD)];
const REASONS=['','suspended','Documentation','Hiring','Funding interruption','Supervisory hold','Pre-action capital or supervision'];
/** What the desk knew at lock, as far as the close itself, the one before it and the entity's books still say it. */
function invalidEvidence(c:Catalog,s:GameState,d:Desk,h:Close,prev:Close|undefined,out:boolean){
 const {b,route}=agreement(s,d.id),{line}=b.terms,banking=isBanking(line),{evidence:e,policy:p,month:m}=h,q=banking?c.config.investmentBank.flow:c.config.capitalMarkets.climate,automatic=p.mode!=='manual'&&!p.override,r=e.reason;
 const wanted=!!h.order?.takes||!out&&wants(p,prev?.offers.length??0);
 if(h.review!==(p.review||automatic&&p.mode==='delegated')||!h.finding&&(!h.review||!!prev?.unpaid||!!prev?.failed)||
   out!==(r==='runoff')||!out&&(!REASONS.includes(r)||r!=='suspended'&&(h.finding||m>=h.expires||(r==='Hiring')===!!h.seats))||
   r==='Pre-action capital or supervision'&&!wanted||e.slots!==(r?0:Math.max(0,Math.floor(h.physical*p.utilization)-(prev?.engagements?.length??0)))||e.net!==(banking?e.capital-h.cost:undefined)||(!wanted||r)&&e.cash)return true;
 const ramp=rampOf(route,d.paid,m),now=techOf(c,s,line),[least,most]=banking||m===openPeriod(s.bank.ledger)-1?[now,now]:reach(c);
 if(h.physical<places(c,line,h.seats,least,ramp)||h.physical>places(c,line,h.seats,most,ramp))return true;
 // The economy's own history keeps each month's rates, and with them how busy the market was.
 const ago=s.macro?s.macro.historyFirstMonth+s.macro.historyRows-1-m:0;
 if(s.macro&&ago<s.macro.historyRows&&!same(h.rates,marketOf(c,s,line,pastRatesOf(c.macro,s.macro).at(ago),ago))||!s.macro&&banking&&h.rates.equity!==1)return true;
 if(!s.macro||ago+YEAR<s.macro.historyRows?h.busy!==(banking?bankActivity:activity)(c,h.rates,climate(c,s,line,h.rates,ago)):!(h.busy>=q.least&&h.busy<=q.most))return true;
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
/** Every close is worked again from what it recorded, and tied to the ledger of the entity that signed. A bounded packet starts at its first row. */
export function invalidUnderwriting(c:Catalog,s:GameState,packet:boolean,tick:boolean){
 const books=s.entityBooks,ds=books?.underwriters;
 if(!books||!ds)return !!s.bank.underwriting;
 const next=openPeriod(s.bank.ledger),seen=new Set<number>(),sums=new Map<string,number[]>();
 if(!ds.length||new Set(ds.map(x=>x.id)).size!==ds.length)return true;
 for(const d of ds){
  const {b,t,route,share}=agreement(s,d.id),{line}=b.terms,banking=isBanking(line),partner=route.mode==='partner',child=childOf(s,d.id),last=d.history.at(-1),staff=staffOf(route),lag=partner?0:c.config.staffing.hiring.producerMonths;
  if(d.plan||!t.accepted||!t.approved||b.effective===null||d.paid<=b.effective||d.paid>=next||!underwriterPolicy.safeParse(d.policy).success||d.policy.override||
    !whole(d.seats)||d.seats&&d.seats!==staff||!packet&&d.history.length!==(d.completed??next-1)-d.paid||
    (d.exit!==undefined)!==(b.status==='runoff')||d.completed!==undefined&&(d.exit===undefined||d.completed<d.exit||d.completed>=next||busyWith(last)||last?.unpaid||last?.cost)||
    d.exit!==undefined&&(d.hire!==undefined||d.completed===undefined&&!!last&&last.month>=d.exit&&!last.book.length&&!last.unpaid&&!last.cost)||
    d.hire!==undefined&&(!whole(d.hire)||d.hire-lag<=d.paid||d.hire-lag>=next)||
    d.expires!==(last?.expires??t.expires)||
    d.pending&&(!underwriterOrder.safeParse(d.pending).success||!acceptable(c,s,d,d.pending)))return true;
  const rows=tick?d.history.slice(-2):d.history;
  let standing=rows[0]?.month===d.paid+1?underwritingDesk(b,d.paid,'manual').policy:undefined;
  for(const [i,h] of rows.entries()){
   const m=h.month,prev=rows[i-1],opening=prev?.book??[],out=d.exit!==undefined&&m>=d.exit,given=h.order?.policy;
   if(m!==(d.completed??next-1)+i+1-rows.length||!underwriterPolicy.safeParse(h.policy).success||h.order&&(!underwriterOrder.safeParse(h.order).success||h.order.id!==d.id||h.order.month!==m)||
     !whole(h.seats,h.physical,h.payroll,h.cost,h.paid,h.unpaid,h.stock,h.queue,h.evidence.slots,h.evidence.cash)||(!prev&&banking&&m!==d.paid+1?h.noise.length<h.deals.length:h.noise.length!==h.deals.length+falling(prev?.engagements??[],m).length)||
     (['advised','engagements','agency'] as const).some(k=>(h[k]!==undefined)!==banking)||h.noise.some(x=>!(Math.abs(x)<=1))||
     h.luck.length!==h.sales.length||h.luck.some(x=>!(x>=0&&x<=1))||
     h.seats&&h.seats!==staff||invalidOffers(c,line,h,!out&&h.seats>0,seen)||h.queue!==h.refusals.filter(x=>x.reason==='Team capacity').length||
     h.failed&&h.failed!==FAILED||h.forced&&!firm(h.deals).length&&!(banking&&(!prev||opening.length)))return true;
   if(given?!same(h.policy,given):h.policy.override||standing&&!same(h.policy,handedTo(c,s,{policy:standing,history:d.history.filter(x=>x.month<m&&x.month>=(rows[0]?.month??0))},h.policy.mode)))return true;
   if(!h.policy.override)standing=h.policy;
   if(d.exit===undefined&&(h.seats?d.hire===undefined||m<d.hire:!!prev?.seats)||d.hire!==undefined&&m===d.hire-lag&&(lag?h.evidence.reason!=='Hiring':!h.seats))return true;
   if(m===(d.completed??next-1)&&d.completed===undefined&&!same(h.rates,marketOf(c,s,line,s.rates)))return true;
   const owner=child?.id??1,key=owner+':'+m,row=sums.get(key)??[0,0,0,0,0],taxed=taxedOf(h);
   sums.set(key,[h.inventory,-h.fee,-h.trading,taxed-h.interest,-taxed].map((v,k)=>v+Number(row[k])));
   if(!prev&&m!==d.paid+1)continue;
   const live=d.exit===undefined||m<d.exit||busyWith(prev),costs=costOf(c,line,partner,h.seats,h.review,opening.length,live);
   if(h.cost!==costs.cost||h.payroll!==costs.payroll||h.unpaid!==(prev?.unpaid??0)+h.cost-h.paid||!child&&h.unpaid||
     h.expires!==(h.order?.renew?.expires??prev?.expires??t.expires)||h.all!==out||!same(h.clears,h.order?.clear??[])||
     h.order?.renew&&(h.order.renew.clearing!==t.clearing||h.order.renew.expires<=Math.max(prev?.expires??t.expires,m))||
     invalidEvidence(c,s,d,h,prev,out)||h.stock!==(packet&&!tick&&i<YEAR?h.stock:volume(d.history.filter(x=>x.month<=m),m)))return true;
   const known=packet?undefined:s.closes[m-1]?.bank.capital;
   if(known&&(h.evidence.well!==known.wellCapitalized||!child&&h.evidence.capital!==known.totalCapital))return true;
   if(child&&m>child.since&&m-1>=(child.ledger.firstPeriod??0)&&h.evidence.capital!==classTotal(c,periodRecord(child.ledger,m-1).closing,'equity'))return true;
   const signed=choose(c,{line,month:m,offers:out?[]:prev?.offers??[],book:opening,order:h.order,policy:h.policy,evidence:h.evidence,rates:prev?.rates,share});
   // A failed closing lost its commitments. Work that buys nothing was kept whole or not at all.
   const lost=signed.deals.filter(x=>!h.deals.some(y=>same(x,y))),kept=signed.deals.filter(x=>x.mandate.kind!=='underwriting');
   if(h.failed?!lost.length||h.deals.length&&!same(h.deals,kept)||!same(h.refusals,[...signed.refusals,...lost.map(x=>({issuer:x.mandate.issuer,by:x.by,reason:h.failed}))]):
     !same({deals:h.deals,refusals:h.refusals},signed))return true;
   const r=close(c,{...h,partner,line},opening,prev?.engagements);
   if(Object.entries(r).some(([k,v])=>!same(h[k as keyof Result],v)))return true;
  }
  if(standing&&(!same(d.policy,handedTo(c,s,{policy:standing,history:rows},d.policy.mode))||last&&!last.policy.override&&d.policy.mode!==last.policy.mode&&d.policy.mode!==s.settings.modes.staffing))return true;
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
  if([INVENTORY,FEES,GAINS,EXEMPT,TAXED].some((code,i)=>(i?r.activity:r.closing)[leafOf(c.chart,code)]!==Number(want[i])+0))return true;
 }
 return !same(s.bank.underwriting,published(s,next-1));
}
/** Whether the desk's last close still had bonds to sell as it opened. */
function live(d:Desk,h:Close){
 return h.month<Number(d.exit)||busyWith(d.history.at(-2));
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
