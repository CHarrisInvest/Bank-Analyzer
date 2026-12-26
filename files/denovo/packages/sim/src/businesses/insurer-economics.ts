/**
 * Catalog 31 (12 §4.5; 9.P1 common contract): what an insurer would earn on stated conditions, and what it
 * might fetch. A read model for the break-even study: nothing here is drawn, posted or kept.
 *
 * A block of policies is carried through the engine's own month (`turn`, `claimsOf`, `payClaims`, `money`) from
 * the month it is written to its last claim, at the average of its claims and storms, under its cover, with what
 * is held for it in bonds. What that leaves each month, less the company's people, systems, review and any shared
 * costs, is the year at every size and the path from its setup. In the adverse case claims cost more for good,
 * fewer customers come, and the storm of a hundred years strikes once, when the book is full.
 */
import type {BankConfig,BusinessCase,InsurancePrice} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {MarketRates} from '../bank/market-rates';
import {roundHalfAway as round} from '../core/money';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import type {GameState} from '../game/state';
import {indication} from './economics';
import {insurerTeam,type Desk} from './insurer';
import {claimsOf,factorOf,payClaims,reservesOf,sum,ticketOf,turn,type Policies} from './insurer-book';
import {riskCapital,statutoryAt} from './insurer-capital';
import {layerOf,type Peril} from './insurer-cover';
import {bondMarket,floatOf,yieldsOf} from './insurer-float';
import {money,PLACED} from './insurer-policies';
import {worstOf} from './insurer-storms';
import {allocate,unpack} from './profit';

/** Where the company would stand. Cents: what the group can spare in cash and in regulatory capital, a month's shared costs, the setup, and the share of customers who change companies in a year. */
export interface Resources {readonly cash:number;readonly headroom:number;readonly shared:number;readonly setup:number;readonly changing:number;readonly rates:MarketRates}
/** One case: the price, the customers who come against what the agents bring, the storms (how many a year, and the share of the business each strikes), the teams, and the adverse case. `bare` buys no cover. */
export interface InsurerQuote {readonly price:InsurancePrice;readonly volume:number;readonly storms:readonly [number,number];readonly teams:number;readonly stress:boolean;readonly bare?:boolean;/** A lead insurer's part of its agencies that sell for the company, whose officers and underwriters are then the lead's and whose systems cost less (`costOf`, `reachOf`). */readonly share?:number}
/** One policy by the months since it was written: what it leaves, what is held for it, and how much of it is still in force. */
export interface Unit {readonly premium:number;readonly flow:readonly number[];readonly held:readonly number[];readonly force:readonly number[];readonly due:number;readonly reserves:readonly [number,number];readonly storm:StormCost}
/** Shares of a year's property premium at standard rates: what storms cost, what the cover bears and asks, the storm of a hundred years, and what of it is kept. */
export interface StormCost {readonly gross:number;readonly borne:number;readonly cover:number;readonly worst:number;readonly kept:number}
/** Enough policies that a cent's rounding of the engine's month is nothing for one of them. */
const BLOCK=100_000;

/** A year's storms of a case, on a cent of property premium. */
export function stormCost(c:Pick<BankConfig,'insurer'|'regional'>,[rate,part]:readonly [number,number],bare=false):StormCost{
 const {catastrophe:q,study,cover}=c.insurer,most=q.values*q.insured*part,x:Peril={hazard:'study',county:0,rate,least:most*c.regional.hazards.damagingLossShare,most,shape:study.shape};
 const gross=layerOf([x],0,Infinity),worst=worstOf([x],q.odds),{retention}=study.cover,limit=bare?0:Math.max(0,worst-retention),kind=cover.reinsurers[study.cover.reinsurer-1];
 if(!limit||!kind)return {gross,borne:0,cover:0,worst,kept:worst};
 const borne=layerOf([x],retention,retention+limit);
 return {gross,borne,cover:Math.max(kind.least*limit,kind.load*borne),worst,kept:worst-limit};
}
/** What the study's bonds yield: two kinds, at the term it buys. */
export function studyYield(c:Catalog,r:MarketRates){
 const {invest}=c.config.insurer.study,y=yieldsOf(c,r.curveMonths,bondMarket(c,r));
 return (1-invest.other)*y('government',invest.months)+invest.other*y('other',invest.months);
}
/** A policy from its writing to its last claim. */
export function follow(c:Catalog,x:InsurerQuote,yearly:number):Unit{
 const {insurer:q}=c.config,{study}=q,storm=stormCost(c.config,x.storms,x.bare),premium=BLOCK*ticketOf(c.config)*factorOf(c.config,x.price),worse=x.stress?study.stress:1;
 const dearer=(l:typeof q.claims.property)=>({...l,ratio:l.ratio*worse}),config={...c.config,insurer:{...q,claims:{property:dearer(q.claims.property),casualty:dearer(q.claims.casualty)}}};
 const at={...c,config},flow:number[]=[],held:number[]=[],force:number[]=[],kept:[number,number]=[0,0];
 let now:Policies={outside:[],agency:[],accidents:[]},due=0;
 for(let m=0;!m||now.outside.length||now.accidents.length;m++){
  const sold=m?0:Math.round(premium),done=turn(config,now,m,{price:x.price,renewed:0,won:sold,moved:0,agency:null});
  const property=done.covered*q.policies.mix.property,claims=claimsOf(config,done.policies,m,done.covered,[1,1],[1,1],[],undefined,Math.round(property*(storm.gross-storm.borne)));
  const {accidents}=payClaims(config,claims.accidents,m,Infinity),reserves=reservesOf(config,accidents,m),books=money(at,{sold,placed:0,refunds:done.refunds,bill:PLACED});
  flow.push((done.earned-books.commission-books.tax-claims.incurred[0]-claims.incurred[1]-claims.developed[0]-claims.developed[1]-property*storm.cover+(held.at(-1)??0)*BLOCK*study.invest.share*yearly/YEAR)/BLOCK);
  held.push(floatOf({unearned:sum(done.policies.outside,o=>o.unearned),reserves,due:books.due,recoverable:0})/BLOCK);
  if(done.policies.outside.length)force.push(sum(done.policies.outside,o=>o.base)/BLOCK/ticketOf(c.config));
  due+=books.due/BLOCK;kept[0]+=reserves[0]/BLOCK;kept[1]+=reserves[1]/BLOCK;
  now={...done.policies,accidents};
 }
 return {premium:premium/BLOCK,flow,held,force,due,reserves:kept,storm};
}
const total=(xs:readonly number[])=>xs.reduce((n,x)=>n+x,0);
/** The study at one quote: the year at every size and each change of sign along it, with the teams given and with only as many as the size needs, and the path from the setup. */
export function studyInsurer(c:Catalog,r:Resources,x:InsurerQuote){
 const {insurer:q,staffing}=c.config,{study}=q,yearly=studyYield(c,r.rates),u=follow(c,x,yearly),lived=total(u.force),{mix}=q.policies,own=study.invest.own??0;
 const ticket=ticketOf(c.config),wages=(teams:number)=>{const [officers,underwriters,adjusters]=insurerTeam(c,x.share!==undefined,(x.share===undefined?q.team.own:q.team.partner)[0],teams);return Math.round((officers*q.team.officer+underwriters*q.team.underwriter+adjusters*q.team.adjuster)*staffing.pay.loading/YEAR);};
 const month=(teams:number)=>wages(teams)+(x.share===undefined?q.platform.own:q.platform.partner)+q.review+r.shared,most=Math.max(...study.teams);
 // Steady in size, a twelfth of a year's policies is written each month: what is open then is the sum over a policy's life.
 const unit=YEAR*total(u.flow)/lived,open=total(u.held)/lived;
 const position=(n:number)=>{
  const property=n*ticket*mix.property,premium=n*u.premium;
  const {required,authorized}=riskCapital(c,{cash:q.license.surplus,bonds:{government:n*open*study.invest.share*(1-study.invest.other),other:n*open*study.invest.share*study.invest.other},receivables:n*u.due/lived,recoverables:0,
   reserves:{property:n*u.reserves[0]/lived,casualty:n*u.reserves[1]/lived},premiums:{property:Math.max(0,premium*mix.property-property*u.storm.cover),casualty:premium*mix.casualty},catastrophe:property*u.storm.kept});
  const need=Math.max(required,(premium-property*u.storm.cover)/q.policies.leverage);
  return {required,authorized,need,income:own*(need-required)*yearly};
 };
 const year=(n:number,teams=x.teams)=>round(n*unit+position(n).income-YEAR*month(teams));
 const steps=(teams:number)=>Math.floor(teams*q.policies.team/study.step),carries=(teams:number)=>steps(teams)*study.step;
 const curve=Array.from({length:steps(x.teams)+1},(_,k)=>year(k*study.step));
 const stepped=Array.from({length:steps(most)+1},(_,k)=>{let teams=1;while(carries(teams)<k*study.step)teams++;return year(k*study.step,teams);});
 const turns=(xs:readonly number[])=>xs.flatMap((v,k)=>k&&Number(xs[k-1])>=0!==v>=0?[k*study.step]:[]);
 // Customers a month once its agencies are reached, and how many of a month's policies a year later write again.
 const come=(x.share===undefined?x.teams*q.agents.own:q.agents.partner*x.share)*q.agents.volume/ticket*(x.stress?study.quiet:1)*x.volume*r.changing/YEAR/q.agents.carriers*q.policies.offers[x.price];
 const again=(c.config.agency.retention+q.policies.renewals[x.price])*(u.force.at(-1)??0);
 let afford=0;
 for(let k=0;k<=steps(most);k++)if(position(k*study.step).need<=r.headroom)afford=k*study.step;
 const bounds={team:x.teams*q.policies.team,demand:Math.floor(come/(1-again)*lived),capital:afford},available=Math.min(...Object.values(bounds)),lag=x.share===undefined?staffing.hiring.producerMonths:0;
 const written:number[]=[0],inForce=(m:number)=>u.force.reduce((n,v,age)=>n+v*(written[m-age]??0),0);
 let value=-r.setup,trough=value,losses=0,lastLoss=0,capital=q.license.surplus+r.setup,given=q.license.surplus+r.setup;
 for(let m=1;m<=study.horizon;m++){
  const teams=m>lag?x.teams:0;
  written.push(0);
  if(teams)written[m]=Math.max(0,Math.min(available-inForce(m),again*(written[m-YEAR]??0)+come*Math.min(1,m/study.ramp)));
  const n=inForce(m),p=position(n);
  let income=p.income/YEAR-month(teams);
  for(const [age,v] of u.flow.entries())income+=v*(written[m-age]??0);
  if(x.stress&&m===study.strike)income-=n*ticket*mix.property*u.storm.kept;
  if(income<0)losses-=income;
  value+=income;trough=Math.min(trough,value);
  if(value<0)lastLoss=m;
  // What its owner must have put in by then, and what that costs the group's own regulatory capital: the minimum it gives up, and what has been lost.
  capital=Math.max(capital,p.need-value);given=Math.max(given,p.required-Math.min(0,value));
 }
 const k=curve.findIndex(v=>v>=0),first=k<0?null:k*study.step,at=position(available),offer=year(available),sustained=lastLoss<study.horizon&&offer>0?lastLoss+1:null;
 const cashGap=Math.max(0,round(capital-r.cash)),capitalGap=Math.max(0,round(given-r.headroom));
 return {x,unit:{...u,contribution:unit},fixed:month(x.teams),bounds,available,binding:Object.entries(bounds).filter(([,v])=>v===available).map(([b])=>b),curve,crossings:turns(curve),stepped:{curve:stepped,crossings:turns(stepped)},
  first,breakEven:first===null?null:round(first*u.premium),distance:first===null?null:first-available,premium:round(available*u.premium),atOffer:offer,inForce:inForce(study.horizon),
  losses:round(losses),trough:round(trough),cumulative:round(value),capital:round(capital),given:round(given),cashGap,capitalGap,required:round(at.required),
  /** After tax, on the capital its size needs. */returned:at.need?offer*(1-c.config.tax.federalRate-c.config.tax.stateRate)/at.need:0,sustained,funded:cashGap||capitalGap?null:sustained};
}
export type InsurerStudy=ReturnType<typeof studyInsurer>;
/** Where a case stands against the bands frozen in config: premium a year where it breaks even, and months to earn back its setup and early losses. */
export function insurerBands(c:Catalog,z:Pick<InsurerStudy,'breakEven'|'sustained'>){
 const {bands}=c.config.insurer,within=(v:number|null,[low,high]:readonly [number,number])=>v===null?null:v<low?'below':v>high?'above':'within';
 return {premium:within(z.breakEven,bands.premium),months:within(z.sustained,bands.months)};
}

/**
 * What the business might fetch, and what a partner's account would change, on the last twelve closes (12 §5).
 * Its surplus and its policyholders' money are no part of it: they are the company's, shown beside it.
 */
export function insurerValuation(c:Catalog,s:GameState,b:BusinessCase,d:Desk|undefined){
 const rows=d?.history.slice(-YEAR)??[],now=rows.at(-1),first=rows[0],{route}=b.terms,line='business.'+b.id;
 const facts=rows.flatMap(h=>{const a=s.management.history[h.month];return a?allocate(unpack(c,a),a.method).filter(f=>f.entity>0&&f.product===line):[];});
 const annual=YEAR/Math.max(1,rows.length),year=(f:(h:(typeof rows)[number])=>number)=>Math.round(annual*sum(rows,f)),amount=(f:(x:(typeof facts)[number])=>number)=>Math.round(annual*sum(facts,f));
 const revenue=amount(f=>f.interestIncome+f.noninterestIncome+f.ftp),pretax=amount(f=>f.pretax);
 // Quality: the share of the year's closes that left enough capital for its state to ask no plan of it. A close that did not is a warning to any buyer.
 const quality=rows.length?rows.filter(h=>!statutoryAt(c,s.entityBooks,b.id,h.month)?.level).length/rows.length:0,growth=first?.stock&&now?now.stock/first.stock-1:0;
 const worth=(stress:boolean)=>d?.seized!==undefined?0:indication(c.config.profit,revenue,pretax,quality,growth,stress);
 // The part of the policies at which a partner's account leaves as much as the company keeps now, once the people and systems it saves are counted.
 const cost=year(h=>h.cost),q=c.config.insurer,[officers,,adjusters]=q.team.partner,partnerCost=Math.round((officers*q.team.officer+adjusters*q.team.adjuster)*c.config.staffing.pay.loading)+YEAR*(q.platform.partner+q.review);
 const left=pretax+cost,share=left>0?(left-(cost-partnerCost))/left:NaN,position=statutoryAt(c,s.entityBooks,b.id,s.meta.monthIndex-1);
 return {
  months:rows.length,revenue,pretax,quality,growth,
  sale:{indication:worth(false),adverse:worth(true),surplus:position?.surplus??0,offer:b.offer??null,buyer:null,proceeds:0,
   basis:'An indication only, of its customers and its people. There is no buyer, and nothing is paid or handed over before a closing on the marketplace. The surplus is the company’s own and stands beside it. Policies and claims stay with the company until the last is paid.'},
  // `evenShare` is null where the company earned nothing to compare, and where even all of a partner's policies would leave less.
  conversion:!d||route.mode==='partner'||d.seized!==undefined?null:{cost,partnerCost,saved:cost-partnerCost,contribution:left,evenShare:left>0&&share<=1?Math.max(0,share):null,proceeds:0,
   basis:'A conversion signs the end of this company’s intake and files a partner’s insurer for its own reviews, license and first payment. This company pays its claims to the last; no policy is handed over.'},
  obligations:{unearned:now?.work?.unearned??0,reserves:now?.work?now.work.reserves[0]+now.work.reserves[1]:0,unpaid:now?.unpaid??0},
 };
}
