/**
 * Catalog 32 and 33 (12 §4.6; 9.P1 common contract): what a desk would earn, on stated conditions.
 * A read model for the break-even studies and for what a sale or a conversion might be worth: nothing
 * here is drawn, posted or kept.
 *
 * A mandate is carried through `close`, the engine's own month, from its signature to the last bond or the
 * end of the sale, in a market that stands still, with the share left unsold that the case names. What the
 * desk earns of it each month, less the team, the platform, the review and the shared costs, is the year at
 * any pace and the path through the ramp. In the adverse case spreads stand at `study.stress`, yields have
 * risen by `study.rise` and share prices fallen by `study.fall`: fewer clients come, more is left unsold at
 * dearer concessions, and the fall itself is taken once, on a month's work and all that is held.
 */
import {ADVICE_FEES,type BusinessCase,type Security} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {MarketRates} from '../bank/market-rates';
import {spreadMultiple} from '../bank/securities-book';
import {roundHalfAway as round} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import type {GameState} from '../game/state';
import {activity,allotment,close,feeOf,held,marketYield,price,riskWeight,type Kind,type Mandate,type Position} from './capital-markets-book';
import {payrollOf,type Desk} from './capital-markets';
import {indication} from './economics';
import {closing,figures,isBanking,kindActivity,type Market} from './investment-bank';
import {allocate,unpack} from './profit';

/** Where the desk would sit. Cents and yearly rates; `capital` is what its house limits are shares of, `shared` a month's allocated costs, `funding` what it is charged for what it holds (nothing in a subsidiary, which has only its equity). */
export interface Resources {readonly capital:number;readonly cash:number;readonly headroom:number;readonly shared:number;readonly setup:number;readonly funding:number;readonly rates:MarketRates}
/** One case of catalog 33: the size of an issue, its spread and what investors leave of it. `share` is the desk's part of each mandate where a partner leads, whose fee, people and terms are then the partner's account's; the bank's own desk leaves it out. */
export interface IssueQuote {readonly ticket:number;readonly spread:number;readonly unsold:number;readonly bankers:number;readonly stress:boolean;readonly share?:number}
/** One case of catalog 32: mandates one banker hears of in a year, fees against the schedule, what investors leave. `only` keeps one kind of mandate. */
export interface MandateQuote {readonly mandates:number;readonly fees:number;readonly unsold:number;readonly bankers:number;readonly stress:boolean;readonly only?:{kind:Kind;security:Security};readonly share?:number}

/** A mandate in months since its closing: what the desk earns of it, and what it still holds. `shock` is what the fall would take from one in the making and from what is held of the others at one a month; `places` how many months of the team it takes. */
export interface Unit {readonly fee:number;readonly flow:readonly number[];readonly held:readonly number[];readonly bought:number;readonly shock:number;readonly rwa:number;readonly places:number}

/** Rates at one level for every maturity, with credit spreads at so many times their usual level. */
export function still(c:Catalog,r:MarketRates,level:number,stress:number):Market {
 const calm=c.config.marketDynamics.loans.nonbank.normalSpread;
 return {...r,curveYields:r.curveYields.map(()=>level),creditSpread:calm+(stress-1)/c.config.sales.market.spreadSensitivity,equity:1};
}
/** One mandate from its closing to its end, worked by the desk's own month. */
export function follow(c:Catalog,line:string,o:Omit<Mandate,'issuer'|'qualified'>,market:{rates:Market;fallen:Market},unsold:number,funding:number,share=1):Unit {
 const {capitalMarkets:cm,investmentBank:ib}=c.config,{rates:r,fallen}=market,q=figures(c,line);
 // What investors leave at rest is the case's; stress adds what it adds in the game, in whole parts of a billion so that no bond is lost to the last bit of a sum.
 const place=<T extends {placed:number;stress:number}>(x:T)=>({...x,stress:0,placed:Math.max(0,Math.round(1e9*(1-unsold-x.stress*(spreadMultiple(c,r)-1)))/1e9)});
 const with_={...c,config:{...c.config,capitalMarkets:{...cm,distribution:place(cm.distribution)},
  investmentBank:{...ib,distribution:{bonds:place(ib.distribution.bonds),shares:place(ib.distribution.shares)}}}};
 const mandate:Mandate={...o,issuer:1,qualified:o.security==='go'&&o.par<=cm.qualifiedPar},firm=o.kind==='underwriting',equity=o.security==='equity';
 const partner=share<1,taken=allotment(c,mandate,share),month={partner,clears:[],all:false,rates:r,forced:false,line};
 const first=close(with_,{...month,month:0,noise:[0],deals:[{mandate,allotment:taken,by:'order',coupon:firm&&!equity?marketYield(c,r,mandate,o.months):0,...(equity||o.kind==='advice'?{index:1}:{})}]},[]);
 // A sale of a company pays when it closes, as often as it does.
 const later=o.kind==='advice'?feeOf(c,o,taken,partner)*closing(c,r,1):0;
 const flow=[first.fee+first.trading-first.execution-first.payout],kept=[first.inventory];
 const drop=(p:Position,at:number)=>p.par*Math.max(0,price(c,r,p,at)-price(c,fallen,p,at));
 let shock=firm?drop({issuer:1,security:o.security,qualified:mandate.qualified,coupon:equity?0:marketYield(c,r,mandate,o.months),opened:0,due:o.months,par:taken,value:0,...(equity?{index:1}:{})},0):0,rwa=0;
 for(let m=1,book=first.book;book.length;m++){
  shock+=book.reduce((n,p)=>n+drop(p,m-1),0);rwa+=book.reduce((n,p)=>n+p.value*riskWeight(c,p),0);
  const x=close(with_,{...month,month:m,deals:[],noise:[]},book),carried=round(held(book)*funding/YEAR);
  flow.push(x.interest+x.trading-q.monitor*book.length-carried);kept.push(x.inventory);book=x.book;
 }
 if(later){while(flow.length<=o.months)flow.push(0);flow[o.months]=Number(flow[o.months])+later*(1-q.payout);}
 return {fee:first.fee+later,flow,held:kept,bought:first.bought,shock,rwa,places:o.kind==='advice'?o.months+1:1};
}
const sum=(xs:readonly number[])=>xs.reduce((n,x)=>n+x,0);
/** Several kinds of work as one: each by its share of the mandates. */
function blend(parts:readonly {weight:number;unit:Unit}[]):Unit {
 const all=sum(parts.map(x=>x.weight)),of=(f:(u:Unit)=>number)=>sum(parts.map(x=>x.weight*f(x.unit)))/all,longest=Math.max(...parts.map(x=>x.unit.flow.length));
 const months=Array.from({length:longest},(_,m)=>m);
 return {fee:of(u=>u.fee),flow:months.map(m=>of(u=>u.flow[m]??0)),held:months.map(m=>of(u=>u.held[m]??0)),bought:of(u=>u.bought),shock:of(u=>u.shock),rwa:of(u=>u.rwa),places:of(u=>u.places)};
}

interface Terms {partner:boolean;line:string;bankers:number;most:number;demand:number;room:number;stress:boolean;size:number;equity:number}
/** The year at every pace, each change of sign along it, and the path from the setup through the ramp. */
function course(c:Catalog,r:Resources,u:Unit,x:Terms){
 const q=figures(c,x.line),{study}=q,unit=sum(u.flow);
 const month=(bankers:number)=>payrollOf(c,x.partner,bankers,x.line)+q.platform+q.review+r.shared;
 const team=(bankers:number)=>Math.floor(YEAR*bankers*q.slots/u.places),fixed=month(x.bankers);
 const demand=Math.floor(x.demand),bounds={team:team(x.bankers),demand,capital:x.room},available=Math.min(...Object.values(bounds));
 const year=(n:number,bankers=x.bankers)=>round(n*unit-YEAR*month(bankers));
 const curve=Array.from({length:bounds.team+1},(_,n)=>year(n));
 // The same with only as many bankers as the pace needs: each further team is a step in the costs, and may undo a profit.
 const stepped=Array.from({length:team(x.most)+1},(_,n)=>{let k=1;while(team(k)<n)k++;return year(n,k);});
 const turns=(xs:readonly number[])=>xs.flatMap((v,n)=>n&&Number(xs[n-1])>=0!==v>=0?[n]:[]);
 const first=curve.findIndex(v=>v>=0),starts:number[]=[];
 let value=-r.setup,trough=value,losses=0,lastLoss=0,paced=0,led=0;
 for(let m=1;m<=study.horizon;m++){
  paced+=Math.min(study.ramp,m);
  const target=Math.floor(available*paced/(YEAR*study.ramp));
  starts.push(target-led);led=target;
  let income=-fixed;
  for(const [age,v] of u.flow.entries())income+=v*(starts[m-1-age]??0);
  // The fall comes once, as the ramp ends.
  if(x.stress&&m===study.ramp+1)income-=u.shock*available/YEAR;
  if(income<0)losses-=income;
  value+=income;trough=Math.min(trough,value);
  if(value<0)lastLoss=m;
 }
 const monthly=available/YEAR,standing=monthly*sum(u.held),purchases=Math.ceil(monthly)*u.bought;
 const capitalNeed=Math.ceil(isBanking(x.line)?x.equity:monthly*u.rwa*study.capital),cashGap=Math.max(0,round(-trough+purchases+standing-r.cash)),capitalGap=Math.max(0,capitalNeed-r.headroom);
 const sustained=lastLoss<study.horizon&&year(available)>0?lastLoss+1:null;
 return {unit:{...u,contribution:unit},fixed,bounds,available,binding:Object.entries(bounds).filter(([,v])=>v===available).map(([k])=>k),curve,crossings:turns(curve),stepped:{curve:stepped,crossings:turns(stepped)},
  first:first<0?null:first,breakEven:first<0?null:first*x.size,distance:first<0?null:first-available,atOffer:year(available),led,losses:round(losses),trough:round(trough),cumulative:round(value),
  capitalNeed,cashGap,capitalGap,sustained,funded:cashGap||capitalGap?null:sustained};
}

const LEVEL=10*YEAR;
/** The market of a case: ordinary, or with spreads widened; and the same after the fall. */
function markets(c:Catalog,line:string,r:MarketRates,level:number,stress:boolean){
 const {study}=figures(c,line),multiple=stress?study.stress:1,rates=still(c,r,level,multiple);
 return {rates,fallen:{...still(c,r,level+study.rise,multiple),...('fall' in study?{equity:1-study.fall}:{})}};
}
const tenYear=(r:MarketRates)=>{const i=r.curveMonths.indexOf(LEVEL);if(i<0)throw Error('No ten-year yield');return Number(r.curveYields[i]);};
/** Catalog 33 at one quote. An issue is a general obligation of the flow's middle maturity, and pays the wider spread stressed markets do. */
export function studyIssues(c:Catalog,r:Resources,x:IssueQuote){
 const q=c.config.capitalMarkets,{flow,limits,study}=q,line='muniDealer',m=markets(c,line,r.rates,tenYear(r.rates),x.stress),months=Number(flow.months[Math.floor(flow.months.length/2)]);
 const spread=x.spread*(x.stress?1+flow.widening*(study.stress-1):1);
 const share=x.share??1,u=follow(c,line,{kind:'underwriting',security:'go',par:x.ticket,months,spread},m,x.unsold,r.funding,share);
 const eligible=sum(flow.issues.filter(i=>q.eligible.always.includes(i.security)||q.eligible.wellCapitalized.includes(i.security)).map(i=>i.weight));
 const busy=x.stress?activity(c,m.rates,{rise:study.rise,gap:0}):1;
 const demand=YEAR*(flow.monthly+flow.banker*(x.bankers-1))*busy*eligible;
 const taken=x.ticket*share,room=taken>r.capital*limits.issue?0:Math.floor(YEAR*r.capital*limits.total/(taken+sum(u.held)));
 return {x,...course(c,r,u,{partner:share<1,line,bankers:x.bankers,most:Math.max(...study.bankers),demand,room,stress:x.stress,size:taken,equity:0})};
}
/** Catalog 32 at one quote: the flow's kinds and sizes in their own proportions, each as the market of the case leaves it, or one kind alone. */
export function studyMandates(c:Catalog,r:Resources,x:MandateQuote){
 const q=c.config.investmentBank,{flow,limits,study}=q,line='investmentBank',m=markets(c,line,r.rates,tenYear(r.rates),x.stress),multiple=x.stress?study.stress:1;
 const kinds=flow.kinds.filter(k=>!x.only||k.kind===x.only.kind&&k.security===x.only.security);
 const pace=(k:(typeof kinds)[number])=>k.monthly*(x.stress?kindActivity(c,m.rates,{rise:study.rise,gap:0,shares:-study.fall-c.macro.config.equity.trendGrowth},k):1);
 const parts=kinds.flatMap(k=>k.sizes.map(z=>{
  const base=z.spread*x.fees,spread=k.kind==='advice'?Math.min(ADVICE_FEES[1],Math.max(ADVICE_FEES[0],base)):base*(1+k.widening*(multiple-1));
  const months=Number(k.months[Math.floor(k.months.length/2)]);
  // A sale signed before the fall has a poorer chance: in the adverse case that is the one every sale has.
  const rates=k.kind==='advice'&&x.stress?m.fallen:m.rates;
  return {weight:pace(k)*z.weight,unit:follow(c,line,{kind:k.kind,security:k.security,par:z.par,months,spread},{rates,fallen:m.fallen},x.unsold,0,x.share)};
 }));
 const u=blend(parts),share=sum(kinds.map(k=>k.monthly))/sum(flow.kinds.map(k=>k.monthly));
 const demand=x.mandates*share*(1+flow.banker*(x.bankers-1))*sum(kinds.map(pace))/sum(kinds.map(k=>k.monthly));
 const largest=Math.max(0,...kinds.filter(k=>k.kind==='underwriting').flatMap(k=>k.sizes.map(z=>z.par)))*(x.share??1);
 const room=largest>r.capital*limits.issue?0:u.bought?Math.floor(YEAR*r.capital*limits.total/(u.bought+sum(u.held))):YEAR*Math.max(...study.bankers)*q.slots;
 // What the subsidiary needs of its own: the largest issue is a quarter of it at most, and its minimum must be left after the haircut.
 const minimum=c.config.dealer.minimum,equity=Math.max(minimum,largest/limits.issue);
 return {x,...course(c,r,u,{partner:(x.share??1)<1,line,bankers:x.bankers,most:Math.max(...study.bankers),demand,room,stress:x.stress,size:u.fee,equity})};
}
export type Study=ReturnType<typeof studyIssues>|ReturnType<typeof studyMandates>;
/** Where a study stands against the bands frozen in config: dollars underwritten a year (catalog 33) or fees a year (catalog 32), and months to recover setup and ramp. */
export function againstBands(c:Catalog,line:string,z:Pick<Study,'breakEven'|'sustained'>){
 const {capitalMarkets,investmentBank}=c.config,within=(v:number|null,[low,high]:readonly [number,number])=>v===null?null:v<low?'below':v>high?'above':'within';
 return isBanking(line)?{annual:within(z.breakEven,investmentBank.bands.fees),months:within(z.sustained,investmentBank.bands.months)}:
  {annual:within(z.breakEven,capitalMarkets.bands.annual),months:within(z.sustained,capitalMarkets.bands.months)};
}

/**
 * What the business might fetch, and what a partner's account would change, on the last twelve closes
 * (12 §5). Signed bonds, commitments and sales in hand are no part of it: they stay with the desk that signed.
 */
export function underwritingValuation(c:Catalog,s:GameState,b:BusinessCase,d:Desk|undefined){
 const history=d?.history.slice(-YEAR)??[],now=history.at(-1),first=history[0],{line,route}=b.terms,q=figures(c,line);
 // The holding company's own share of a subsidiary's result stands beside it under no entity: it is not counted twice.
 const facts=history.flatMap(h=>{const a=s.management.history[h.month];return a?allocate(unpack(c,a),a.method).filter(f=>f.entity>0&&f.product==='business.'+b.id):[];});
 const annual=YEAR/Math.max(1,history.length),yearly=(f:(h:(typeof history)[number])=>number)=>Math.round(annual*sum(history.map(f)));
 const revenue=Math.round(annual*facts.reduce((n,f)=>n+f.interestIncome+f.noninterestIncome+f.ftp,0)),pretax=Math.round(annual*facts.reduce((n,f)=>n+f.pretax,0));
 // Quality: the share of the year's work that came to a close. Failed closings, withdrawn placements and sales that fell through did not.
 const ended=history.flatMap(h=>[...h.placed.flatMap(x=>x.agent===undefined?[true]:h.deals.find(y=>y.mandate.issuer===x.issuer)?.mandate.kind==='placement'?[x.agent>0]:[]),
  ...(h.advised??[]).map(x=>x.completed),...h.refusals.filter(x=>x.reason===h.failed&&!!h.failed).map(()=>false)]);
 const quality=ended.length?ended.filter(Boolean).length/ended.length:0,growth=first?.stock&&now?now.stock/first.stock-1:0;
 const worth=(stress:boolean)=>indication(c.config.profit,revenue,pretax,quality,growth,stress);
 // The share of each mandate at which a partner's account, less its lead's fee, leaves as much as the desk keeps now once the pay it saves is counted.
 const fees=yearly(h=>h.fee),payroll=yearly(h=>h.payroll),partnerPayroll=yearly(h=>h.seats?payrollOf(c,true,h.seats,line):0),saved=payroll-partnerPayroll,left=fees*(1-q.payout),share=(left-saved)/(left*(1-q.lead));
 return {
  months:history.length,revenue,pretax,quality,growth,
  sale:{indication:worth(false),adverse:worth(true),offer:b.offer??null,buyer:null,proceeds:0,basis:'An indication only. There is no buyer, and nothing is paid or handed over before a closing on the marketplace. Securities held, issues signed for and sales in hand stay with the desk.'},
  // `evenShare` is null where the desk earned nothing to compare, and where even the whole of each mandate would leave less than the desk keeps.
  conversion:!d||route.mode==='partner'?null:{fees,payroll,partnerPayroll,saved,evenShare:left>0&&share<=1?Math.max(0,share):null,proceeds:0,
   basis:'A conversion signs a runoff of this desk and files a partner’s account for its own reviews. What is held is sold and what is in hand seen out here; nothing is handed over or received.'},
  obligations:{inventory:now?.inventory??0,sales:now?.engagements?.length??0,unpaid:now?.unpaid??0},
 };
}
