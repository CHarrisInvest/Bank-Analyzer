import {INSURANCE_PRICES,INSURED_LINES,type BusinessCase,type InsurancePrice,type InsurerAppointment,type InsurerPolicy} from '@denovo/config';
import {leafOf} from '../accounting/coa';
import {credit,debit,post,type Ledger} from '../accounting/ledger';
import type {Catalog} from '../bank/catalog';
import type {Rng} from '../core/rng';
import {apportion,cents} from '../core/money';
import {monthIndex} from '../core/ids';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import type {EngineParts} from '../game/month/parts';
import type {GameState} from '../game/state';
import type {MarketAssets} from '../markets/model';
import {GROWTH_AT} from '../regional/state';
import {appointments,splitCents,type AgencyClose,type Policy} from './agency';
import type {CountyPool} from './demand';
import {asSeen,cancelling,claimsDue,claimsOf,ending,errorOf,factorOf,handedOver,luckOf,payClaims,premiumOf,renewable,reservesOf,sum,ticketOf,turn,type Pair,type Policies,type Register} from './insurer-book';
import {INSURANCE,netStorm,riskCapital,risksOf,surplusOf,type Standing} from './insurer-capital';
import type {Close,Desk} from './insurer';
import {stormsOf} from './insurer-catastrophe';
import {ceded,failureOdds,forsaken,inForce,labelOf,openPart,reliedOn,type Cession,type Cover} from './insurer-cover';
import {layerOf,perilsFrom,strikesFor,worstShare,type Event} from './insurer-storms';
import {bondMarket,comingDue,floatOf,holds,investing,sell,yieldsOf,parOf,type Bond,type Float} from './insurer-float';
import {log} from './lifecycle';
import {firstOf} from './refusals';
import {deskCash} from './service';

/**
 * What an insurer covers (12 §4.5; 9.29). Its customers are part of the county's own premium: a carrier
 * stands behind premium an agent already sells, so in every county of its state its policies and the other
 * companies' add up to the one pool the agencies are cleared in. Outside agents bring customers who are
 * changing; the group's own agency may be appointed to place a share of its new policies. The lock says
 * how much more the company may cover and at what price; the clearing finds who comes and what is claimed;
 * then premium, commissions and claims are booked out of the company's own cash.
 */
/** `pool` and `own` go by the counties of its state: the year's premium of the whole market, and of its policies that outside agents look after. */
export interface Book extends Policies {counties:number[];pool:Float64Array;own:Float64Array;/** Customers who change companies in a month, as a share. */rate:number;/** Its bonds. */ladder:Bond[];/** The storm of a hundred years as a share of property premium, before its cover: absent where no storm is known. */worst?:number}
/** How much it may cover in the month and what holds it there, on the last close. `agency` is what is left of it for the group's agency. */
export interface Quote {price:InsurancePrice;cause:string;ceiling:number;room:number;agency:number}
/** A month of its policies and claims. Pairs are property and casualty. */
export interface Work extends Omit<Quote,'agency'> {
 appointment?:InsurerAppointment;
 /** Premium offered by outside agents and by customers who follow a hired team, and what became of it: taken, left to wait a month, or refused after its month. */
 offered:number;portable:number;waiting:number;refused:number;
 renewed:number;won:number;/** Placed by the group's agency. */placed:number;cancelled:number;/** Lost to the group's own agency, where it sold more of a county than was left. */moved:number;
 refunds:Pair;written:number;force:number;base:number;unearned:number;earned:number;covered:number;
 luck:Pair;error:Pair;incurred:Pair;developed:Pair;paid:Pair;reserves:Pair;/** Claims due that its cash did not cover: its people are then not paid either, which stops new policies. */late:number;
 commission:number;tax:number;due:number;/** Refunds and commissions it could not pay at once. */short:number;
 /** The part of the commission that is the group's agency's, and what of it is still owed: on both books, and taken out of the group's. */
 group:{commission:number;claim:number};
 /** What each storm of the month comes to, and its first estimate. */storms?:Pair[];/** In a month that draws none, what storms are expected to leave the company, net of its cover. */expected?:number;/** The storm of a hundred years as a share of property premium, as the month opened and at its close. */worst?:Pair;cession?:Cession;float?:Float;
}
/** Whether it takes anybody on this month: nothing stops it, and the player lets it write something. */
export const openTo=(p:{reason:string;policy:InsurerPolicy})=>!p.reason&&!!p.policy.writing?.premium;
const deskFor=(s:GameState,id:number)=>s.entityBooks?.services?.desks.find(d=>d.id===id);
const caseOf=(s:GameState,id:number)=>s.businesses.cases.find(b=>b.id===id);
const companyName=(s:GameState,id:number)=>caseOf(s,id)?.terms.insurer?.company??'';
/** Lines of cover the company writes: an agency's life and health policies go to others. */
export const insures=(product:string)=>product==='personal'||product==='commercial';

/** Premium of a county the insurer knows from its own book, where no agency has been cleared yet: one market has one size. */
export function asKnown(c:Pick<Catalog,'config'>,s:GameState,p:CountyPool):CountyPool{
 if(p.pool!=='insurance'||!p.tam)return p;
 for(const {book:b} of s.entityBooks?.insurers??[]){
  const k=b?.counties.indexOf(p.county)??-1;
  if(!b||k<0)continue;
  const f=Number(b.pool[k])/(p.tam*ticketOf(c.config));
  return {...p,tam:p.tam*f,ai:p.ai*f,initialAI:p.initialAI*f,outside:p.outside*f,providers:p.providers.map(x=>({...x,stock:x.stock*f}))};
 }
 return p;
}
const poolAt=(c:Catalog,s:GameState,county:number)=>s.entityBooks?.services?.markets.find(p=>p.pool==='insurance'&&p.county===county);
/** The counties of its state, with their premium pool, as the market's own files give them: the state's authority reaches no further. Nothing where the game has no such market. */
function marketOf(assets:MarketAssets|undefined,s:GameState,state:string){
 const fee=assets?.loanTam.meta.fees.find(f=>f.id==='insurance');
 if(!assets||!fee)return;
 const abbr=(k:number)=>assets.states?.states[assets.geo.counties[k]?.state??-1]?.abbr;
 // Where the map does not say which state a county is in, the bank's own is the only one known.
 return {counties:assets.geo.counties.flatMap((_,k)=>(abbr(k)??(k===s.setup.homeCounty?state:''))===state?[k]:[]),column:assets.loanTam.table.columns[fee.poolColumn],rate:fee.switchRate/YEAR};
}
/** The counties an insurer of a state works in. */
export const countiesOf=(parts:Sky,s:GameState,id:number)=>marketOf(parts.markets?.assets,s,caseOf(s,id)?.terms.insurer?.state??'')?.counties??[];
/** A save whose company works in other counties than its state's, at another pace, or in counties of another size where no regional economy moves them, was not made in this market. */
export function outsideMarket(assets:MarketAssets|undefined,s:GameState){
 return !!s.entityBooks?.insurers?.some(d=>{
  const m=marketOf(assets,s,caseOf(s,d.id)?.terms.insurer?.state??''),open=d.paid!==undefined&&d.completed===undefined;
  return !!d.book!==(!!m&&open)||!!d.book&&(m?.rate!==d.book.rate||JSON.stringify(m.counties)!==JSON.stringify(d.book.counties)||
   !s.regional&&d.book.counties.some((k,i)=>!s.entityBooks?.services?.markets.some(p=>p.pool==='insurance'&&p.county===k)&&
    Math.abs(Number(d.book?.pool[i])-Number(m.column?.[k])*100)>1));
 });
}
export function openBook(parts:EngineParts,s:GameState,state:string):Book|undefined{
 const market=marketOf(parts.markets?.assets,s,state),{catalog:c}=parts;
 if(!market)return;
 const {counties,column,rate}=market;
 const known=s.entityBooks?.insurers?.find(d=>d.book)?.book;
 const pool=Float64Array.from(counties,k=>{const p=poolAt(c,s,k),i=known?.counties.indexOf(k)??-1;return p?p.tam*ticketOf(c.config):known&&i>=0?Number(known.pool[i]):Number(column?.[k])*100;});
 if(!counties.length||pool.some(x=>!(x>=0&&Number.isFinite(x))))throw Error('Invalid county insurance market');
 const worst=worstShare(parts,counties,pool);
 return {counties,pool,own:new Float64Array(counties.length),rate,outside:[],agency:[],accidents:[],ladder:[],...(worst?{worst}:{})};
}

type Row=Pick<Close,'cost'|'work'>;
/** What comes with the policies themselves over the last twelve closes, claims, commissions and premium tax, as a share of premium earned; and people and systems on top. */
export function ratios(rows:readonly Row[]){
 const earned=sum(rows,h=>h.work?.earned??0),claims=sum(rows,h=>h.work?sum([...h.work.incurred,...h.work.developed],n=>n):0);
 const selling=sum(rows,h=>h.work?h.work.commission+h.work.tax:0),office=sum(rows,h=>h.cost);
 const of=(n:number)=>earned?n/earned:null;
 return {earned,loss:of(claims),expense:of(selling+office),combined:of(claims+selling+office),policies:of(claims+selling)};
}
/** The same months gross, as passed to reinsurers, and net: premium earned less the cost of cover, and claims less what reinsurers bear of them. */
export function grossAndNet(rows:readonly Row[]){
 const earned=sum(rows,h=>h.work?.earned??0),claims=sum(rows,h=>h.work?sum([...h.work.incurred,...h.work.developed],n=>n):0);
 const cost=sum(rows,h=>h.work?.cession?.cost??0),borne=sum(rows,h=>h.work?.cession?h.work.cession.borne-h.work.cession.lost:0);
 return {gross:{earned,claims},ceded:{earned:cost,claims:borne},net:{earned:earned-cost,claims:claims-borne,loss:earned>cost?(claims-borne)/(earned-cost):null}};
}
/** The price of the month: the player's own, and never less. Not run by hand, it goes up where the policies cost too much of their premium over a year. */
export function priceOf(c:Catalog,policy:InsurerPolicy,rows:readonly Row[]):InsurancePrice{
 const own=policy.writing?.price??'standard',{months,dearer,dearest}=c.config.insurer.rule,year=rows.slice(-months);
 if(policy.mode==='manual'||year.length<months)return own;
 const at=ratios(year).policies??0,top=INSURANCE_PRICES.length-1;
 const step=at>dearest&&policy.mode==='delegated'?top:at>dearer?1:0;
 return INSURANCE_PRICES[Math.min(top,INSURANCE_PRICES.indexOf(own)+step)]??own;
}
/**
 * The most premium it may have in force: the player's own bound, three times its surplus where it is not run by
 * hand, the hours of its teams, and what its surplus still carries in the state's formula once new policies have cost their
 * commission and tax. For its surplus and for the formula, premium is net of what its cover costs, and the storm it could face grows with it. A department head also keeps it over the level at which the state would ask for a plan.
 */
export function quoteOf(c:Catalog,x:{policy:InsurerPolicy;price:InsurancePrice;reason:string;seats:number;cost:number;kept:number;renewals:number;balances:ArrayLike<number>;prior:Close|undefined;/** The storm of a hundred years as a share of property premium, and the cover in force in the month. */worst?:number|undefined;cover?:Cover|undefined}):Quote{
 const {policy,price,kept,prior}=x,q=c.config.insurer,w=policy.writing,shut=(cause:string):Quote=>({price,cause,ceiling:0,room:0,agency:0});
 if(x.reason)return shut(x.reason);
 if(!w?.premium)return shut('Nothing may be written');
 const surplus=surplusOf(c,x.balances),risks=risksOf(c,x.balances,prior),{mix}=q.policies,strain=c.config.agency.blended+q.policies.tax,cover=yearlyCost(prior);
 const bounds:[string,number][]=[['the player’s bound',w.premium],['its surplus',Math.floor(q.policies.leverage*Math.max(0,surplus))+cover],
  ['its teams',Math.floor(x.seats*q.policies.team*ticketOf(c.config)*factorOf(c.config,price)*w.utilization)]];
 // Three times its surplus is a mark that states' examiners watch and no law. A rule or a department head stays within it; by hand the player is told instead (`reviewInsurers`).
 const held=policy.mode==='manual'?bounds.filter(([by])=>by!=='its surplus'):bounds;
 let [cause,ceiling]=held.reduce((a,b)=>b[1]<a[1]?b:a);
 const carries=(premium:number)=>{
  const {required,authorized}=riskCapital(c,{...risks,premiums:{property:Math.max(0,premium*mix.property-cover),casualty:premium*mix.casualty},catastrophe:netStorm(c,x.worst,x.cover,premium)});
  return surplus-x.cost-strain*Math.max(0,premium-kept)>=Math.max(required,policy.mode==='delegated'?q.capital.levels.company*authorized:0);
 };
 if(ceiling>kept&&!carries(ceiling)){
  cause='the capital its state requires';
  let low=kept,high=ceiling;
  if(!carries(kept))high=kept;
  while(high-low>1){const mid=Math.floor((low+high)/2);if(carries(mid))low=mid;else high=mid;}
  ceiling=low;
 }
 const room=Math.max(0,ceiling-kept);
 return {price,cause,ceiling,room,agency:Math.max(0,room-x.renewals)};
}

/** The agency's rows that are this company's policies. */
const rowsOf=(h:{agency?:AgencyClose|undefined}|undefined,name:string):Policy[]=>h?.agency?.rows.filter(r=>r.carrier===name)??[];
function closeAt(s:GameState,a:InsurerAppointment|undefined,month:number){
 return a&&deskFor(s,a.agency)?.history.findLast(h=>h.month===month);
}
/** The agency's register of the company's policies after a month, or null where it has none to keep: it was never appointed, has gone, or has handed its book over. */
export function registerOf(c:Catalog,s:GameState,a:InsurerAppointment|undefined,name:string,month:number):Register|null{
 const h=closeAt(s,a,month);
 if(!h?.agency||h.handoff)return null;
 const by=new Map<number,Register[number]>();
 for(const r of rowsOf(h,name)){
  const x=by.get(r.effective)??{month:r.effective,premium:0,base:0};
  x.premium+=r.premium;x.base+=Math.round(r.premium*(c.config.agency.products[r.product].premium/r.ticket));
  by.set(r.effective,x);
 }
 return [...by.values()].sort((a,b)=>a.month-b.month);
}
/** A year's premium in force by county after a month, whoever sold it: outside agents' customers and the group's agency's. */
export function premiumByCounty(s:GameState,d:Desk,book:Book,month:number){
 const all=book.own.slice();
 for(const r of book.agency.length?rowsOf(closeAt(s,d.appointment,month),companyName(s,d.id)):[]){
  const k=book.counties.indexOf(r.county);
  all[k]=Number(all[k])+r.premium;
 }
 return all;
}
export const PLACED={gross:0,billed:0,immediate:0,claim:0,collected:0,reversal:0,clawback:0,returned:0};
export const billOf=(s:GameState,a:InsurerAppointment|undefined,month:number)=>closeAt(s,a,month)?.agency?.company??PLACED;
/** What the agency was told of its appointed company in a month. */
export const agencySoldIn=(s:GameState,a:InsurerAppointment|undefined,month:number)=>closeAt(s,a,month)?.agency?.inputs.company;
/** What the group's agency may place with its appointed company this month. */
export function companyFor(s:GameState,agency:number){
 const d=s.entityBooks?.insurers?.find(x=>x.appointment?.agency===agency&&x.plan?.quote);
 return d?.appointment&&d.plan?.quote?{name:companyName(s,d.id),share:openTo(d.plan)?d.appointment.share:0,room:d.plan.quote.agency}:undefined;
}
/**
 * Whether the player may appoint the group's agency, or end its appointment. Not an agency of the bank itself (a small
 * place's): the part of its commission that waits a month would be the bank's unsecured credit to an affiliate, and 06
 * §4.4 asks collateral for one. An order already signed stands when the agency's own end is signed after it in the same month. */
export const appointable=(s:GameState,d:Desk,a:InsurerAppointment,signing=true)=>appointmentBar(s,d,a,signing)===null;
/** Why not, by the first check that fails; null where the player may. */
export function appointmentBar(s:GameState,d:Desk,a:InsurerAppointment,signing=true){
 const b=caseOf(s,a.agency),t=b?.terms.agency,name=companyName(s,d.id);
 return firstOf([
  [()=>!d.book,d.history.length?'This game has no county markets, so there is no premium to place with it.':'An agency can be appointed once its first month has been played.'],
  [()=>d.appointment&&d.appointment.agency!==a.agency,'Another agency of the group is appointed. That one’s appointment has to end first, and ends once it has no policy left with the company.'],
  [()=>!a.share&&!d.appointment,'No agency is appointed, so there is no appointment to end.'],
 ])??(!a.share?null:firstOf([
  [()=>!b||!t,'The group has no such insurance agency.'],
  [()=>b?.status!=='effective'||deskFor(s,a.agency)?.exit!==undefined,'The agency is not at work.'],
  [()=>signing&&b?.pending,'The agency is to be closed, handed over or started again this month.'],
  [()=>t?.loans,'The agency sells only the insurance of the bank’s own loans, which this company does not write.'],
  [()=>t?.state!==caseOf(s,d.id)?.terms.insurer?.state,'The agency works in another state than the company covers.'],
  [()=>!t?.mix.some(x=>insures(x.product)),'The agency sells no home, car or business insurance, which is all this company writes.'],
  [()=>deskFor(s,a.agency)?.bank!==false,'The agency belongs to the bank itself: the company would owe the bank commission without security. Only an agency in a company of its own can be appointed.'],
  [()=>!t||!appointments(t,s.meta.monthIndex).length,'The insurers it sells for have ended their appointments, and the agency sells nothing.'],
  [()=>t?.carrier===name||t?.alternate?.carrier===name,'The agency sells for another insurer of the same name.'],
  [()=>s.entityBooks?.insurers?.some(x=>x!==d&&x.id!==d.id&&[x.appointment,x.pending?.appointment].some(y=>y?.agency===a.agency)),'The agency is appointed by another insurer of the group.'],
 ]));
}
/** A name stands for one company: an agency's outside carrier may not have the insurer's, nor the reverse. */
export function nameTaken(s:GameState,terms:BusinessCase['terms'],except?:number){
 const live=s.businesses.cases.filter(b=>b.id!==except&&!['cancelled','refused'].includes(b.status)),own=terms.insurer?.company;
 const carriers=(t:BusinessCase['terms'])=>t.agency?[t.agency.carrier,...(t.agency.alternate?[t.agency.alternate.carrier]:[])]:[];
 return own!==undefined&&live.some(b=>carriers(b.terms).includes(own))||live.some(b=>!!b.terms.insurer&&carriers(terms).includes(b.terms.insurer.company));
}

/** The company's own people reach this many agencies: its own teams grow into theirs, a partner brings its own. */
export function reachOf(c:Catalog,d:Pick<Desk,'paid'>,route:BusinessCase['terms']['route'],seats:number,month:number){
 const q=c.config.insurer.agents;
 if(!seats)return 0;
 return route.mode==='partner'?q.partner*route.bankShare:seats*q.own*('rampMonths' in route?Math.min(1,(month-Number(d.paid))/route.rampMonths):1);
}
/** Customers of a hired team, as premium: they come over a year from the team's first month, less those who stay behind, unless their old company wins its suit. An end that is signed takes the month of hiring off the record: its closes say when the team came. */
export function followers(c:Catalog,d:Pick<Desk,'hire'|'moves'>&Partial<Pick<Desk,'history'>>,route:BusinessCase['terms']['route'],price:InsurancePrice,month:number){
 const hire=d.hire??d.history?.find(h=>h.seats)?.month;
 if(route.mode!=='liftout'||hire===undefined||month<hire||month>=hire+YEAR)return 0;
 return route.portableClients*(1-route.attrition)*(d.moves??0)/YEAR*ticketOf(c.config)*factorOf(c.config,price);
}
const total=(xs:ArrayLike<number>)=>{let n=0;for(let i=0;i<xs.length;i++)n+=Number(xs[i]);return n;};
/** Shares premium among the counties in proportion to what each offers, or to the market where none offers anything. */
function spread(amount:number,weights:Float64Array,pool:Float64Array,out:Float64Array){
 if(amount&&apportion(amount,weights,0,weights.length,out,0)&&apportion(amount,pool,0,pool.length,out,0))throw Error('No county to place a policy in');
}
export interface Draws {luck:Rng;error:Rng;dispute:Rng;failure:Rng;storms:{events:()=>Rng;miss:Rng;struck?:readonly Event[]|null}}
/**
 * The month's customers and claims, once the agencies of its counties have been cleared. Nothing is booked.
 * Without draws the claims are those to be expected; a projection also takes the open ones at what is
 * reserved for them, which is all the company knows.
 */
export function clearInsurers(parts:EngineParts,s:GameState,draws:Draws|null,projection:boolean){
 const {catalog:c}=parts,desks=s.entityBooks?.insurers??[],failing=draws?failuresOf(c,desks,draws.failure):[];
 for(const d of desks){
  const p=d.plan,b=d.book,quote=p?.quote,terms=caseOf(s,d.id)?.terms;
  if(!p||!b||!quote||!terms?.insurer)continue;
  const {month}=p,{price,cause,ceiling,room}=quote,{route}=terms,q=c.config.insurer,prior=d.history.at(-1)?.work,open=openTo(p),name=terms.insurer.company;
  const pool=Float64Array.from(b.counties,(county,k)=>{
   const market=poolAt(c,s,county),growth=s.regional?Number(s.regional.growth[GROWTH_AT.income*(parts.markets?.counties??0)+county]??0):0;
   return market?market.tam*ticketOf(c.config):Number(b.pool[k])*(1+Math.max(-1,growth/YEAR));
  });
  // What agents outside the group sell there, less what other insurers of the group already cover.
  const reach=Float64Array.from(b.counties,(county,k)=>Math.max(0,Number(pool[k])-ticketOf(c.config)*sum(poolAt(c,s,county)?.awards??[],w=>w.stock)-
   sum(desks,x=>x===d?0:Number((x.plan?.next??x.book)?.own[k]??0))));
  const register=registerOf(c,s,d.appointment,name,month),opening:Policies={outside:b.outside,agency:b.agency,accidents:projection?asSeen(c.config,b.accidents,month-1):b.accidents};
  const own=b.own.slice();
  // The agency's customers stay covered when it goes: outside agents look after them where they live.
  if(!register&&b.agency.length)for(const r of rowsOf(closeAt(s,d.appointment,month-1),name)){
   const k=b.counties.indexOf(r.county);
   if(k<0)throw Error('A policy outside the state');
   own[k]=Number(own[k])+r.premium;
  }
  const policies=register?opening:handedOver(opening),before=own.slice(),others=reach.map((x,k)=>Math.max(0,x-Number(own[k]))),elsewhere=total(others);
  if(d.moves===undefined&&route.mode==='liftout'&&p.seats)d.moves=draws?Number(draws.dispute.uniform()>=route.disputeRisk):1-route.disputeRisk;
  const agents=q.agents.share*total(reach)/q.agents.volume,appointed=agents?Math.min(1,reachOf(c,d,route,p.seats,month)/agents):0;
  const portable=open?Math.round(Math.min(followers(c,d,route,price,month),elsewhere/YEAR)):0;
  const asked=others.map(x=>open?x*b.rate*q.agents.share*appointed/q.agents.carriers*q.policies.offers[price]*factorOf(c.config,price):0);
  const offered=Math.round(total(asked))+portable,placed=register?.find(x=>x.month===month)?.premium??0;
  const renewed=open?Math.min(room,renewable(c.config,policies,month,price)):0,sales=take(offered,stillWaiting(c,prior,price),Math.max(0,room-renewed-placed));
  if(!open)sales.waiting=0;
  apportion(ending(policies.outside,month)+cancelling(c.config,policies,month),before,0,own.length,own,0,-1,true);
  spread(renewed,before,pool,own);
  spread(sales.won,asked.map((x,k)=>x+(elsewhere?portable*Number(others[k])/elsewhere:0)),pool,own);
  // The group's agency may sell more in a county than others leave: those policies are its other companies' now.
  let moved=0;
  own.forEach((x,k)=>{const most=Math.floor(Number(reach[k]));if(x>most){moved+=x-most;own[k]=most;}});
  const done=turn(c.config,opening,month,{price,renewed,won:sales.won,moved,agency:register});
  const z=():Pair=>draws?[draws.luck.normal(),draws.luck.normal()]:[0,0],e=():Pair=>draws?[draws.error.normal(),draws.error.normal()]:[0,0];
  const each=(f:typeof luckOf,x:Pair)=>INSURED_LINES.map((line,i)=>draws?f(c.config,line,done.covered,Number(x[i])):1) as Pair;
  const luck=each(luckOf,z()),error=each(errorOf,e());
  // A reinsurer that fails is gone before the month's storms: the company bears those, and what it was still owed, itself.
  const failed=reliedOn(d.cover,b.accidents).filter(n=>failing.includes(n));
  if(d.cover&&(failed.includes(d.cover.reinsurer)||p.reason==='runoff'&&!done.covered))delete d.cover;
  const all=[...done.policies.outside,...done.policies.agency],force=premiumOf(all),base=sum(all,x=>x.base);
  const {accidents:standing,lost}=forsaken(c.config,done.policies.accidents,failed,month),cover=inForce(d.cover,month)?d.cover:undefined;
  // What storms may hit: the property part of what is in force now, county by county, at standard rates.
  const places=premiumByCounty(s,d,{...b,own,agency:done.policies.agency},month),exposed=places.map(x=>x*q.policies.mix.property*(force?base/force:1));
  const storms=stormsOf(parts,s,d,month,draws?.storms??null,county=>exposed[b.counties.indexOf(county)]??0),expected=draws?0:expectedOf(parts,b.counties,month,exposed,cover);
  const worst=p.reason==='runoff'&&!force?0:worstAt(parts,{...b,pool},places,force?base/force:1,projection),risk:Pair=[b.worst??0,worst];
  const claims=claimsOf(c.config,{...done.policies,accidents:standing},month,done.covered,luck,error,storms,cover,expected),bill=billOf(s,d.appointment,month);
  const {accidents,cession}=ceded(c.config,claims.accidents,{month,prior:prior?.cession,cover,property:propertyOf(c,force),lost,failed});
  const books=money(c,{sold:renewed+sales.won,placed,refunds:done.refunds,bill});
  if(total(own)!==premiumOf(done.policies.outside))throw Error('Policies without a county');
  p.next={counties:b.counties,pool,own,rate:b.rate,outside:done.policies.outside,agency:done.policies.agency,accidents,ladder:b.ladder,...(worst?{worst}:{})};
  p.work={price,cause,ceiling,room,...(d.appointment?{appointment:d.appointment}:{}),offered,portable,...sales,renewed,placed,cancelled:done.cancelled,moved,
   refunds:done.refunds,written:renewed+sales.won+placed,force,base,unearned:sum(all,x=>x.unearned),earned:done.earned,covered:done.covered,
   luck,error,incurred:claims.incurred,developed:claims.developed,paid:[0,0],reserves:[0,0],late:0,commission:books.commission,tax:books.tax,due:books.due,short:0,group:books.group,...(storms.length?{storms}:{}),...(expected?{expected}:{}),...(risk[0]||risk[1]?{worst:risk}:{}),...(cession?{cession}:{})};
 }
}
/** What the storms of a state are worked out from. */
export type Sky=Pick<EngineParts,'config'|'regional'|'markets'|'calendar'>;
/** What the month's storms are expected to leave the company, by its season: all they cost less what a reinsurer is expected to bear of each. */
export function expectedOf(parts:Sky,counties:readonly number[],month:number,exposed:ArrayLike<number>,cover:Cover|undefined){
 if(!parts.regional)return 0;
 const xs=perilsFrom(parts.config,strikesFor(parts,counties,parts.calendar.monthOfYear(monthIndex(month)),!cover),counties,exposed);
 return Math.round(layerOf(xs,0,Infinity)-(cover?layerOf(xs,cover.retention,cover.retention+cover.limit):0));
}
/**
 * The storm of a hundred years for each cent of property premium, by where its policies lie, or the whole market's
 * where it has none: at the market's premium, a company that charges less than standard rates has more to lose
 * for each cent. A projection keeps the last close's, since its policies hardly move. A company that winds down
 * and covers nobody has no such storm any more: none is recorded.
 */
export function worstAt(parts:Sky,b:Pick<Book,'counties'|'pool'|'worst'>,places:ArrayLike<number>,rate:number,projection=false){
 return projection?b.worst??0:worstShare(parts,b.counties,total(places)?places:b.pool)*rate;
}
/** The property part of premium in force. */
export const propertyOf=(c:Pick<Catalog,'config'>,force:number)=>Math.round(force*c.config.insurer.policies.mix.property);
/** The property premium a year of cover is priced for: half way from what is in force to the most the company may have, and never less than a reinsurer prices. */
export const basisOf=(c:Pick<Catalog,'config'>,w:Work|undefined)=>Math.max(c.config.insurer.cover.basis,propertyOf(c,((w?.force??0)+Math.max(w?.force??0,w?.ceiling??0))/2));
/** What cover costs in a year, where it was in force at a close. */
export const yearlyCost=(h:Pick<Close,'work'|'month'>|undefined)=>h?.work?.cession?.cover?.premium??0;
/** The reinsurers that fail this month, of those any company of the group relies on: one draw each, in the order of their numbers. */
function failuresOf(c:Catalog,desks:readonly Desk[],draw:Rng){
 return [...new Set(desks.flatMap(d=>d.book&&d.plan?.quote?reliedOn(d.cover,d.book.accidents):[]))].sort((a,b)=>a-b).filter(n=>draw.uniform()<failureOdds(c.config,n));
}
/** The premium of the customers who wait, at the price of the day: as many as there were, whatever became of the price. */
export const stillWaiting=(c:Pick<Catalog,'config'>,prior:Pick<Work,'waiting'|'price'>|undefined,price:InsurancePrice)=>!prior?0:prior.price===price?prior.waiting:Math.round(prior.waiting/factorOf(c.config,prior.price)*factorOf(c.config,price));
/** Those who waited come first; what is left of the room goes to the month's own, and the rest of them wait. Nobody waits twice. */
export function take(offered:number,queue:number,room:number){
 const waited=Math.min(queue,room),fresh=Math.min(offered,room-waited);
 return {won:waited+fresh,waiting:offered-fresh,refused:queue-waited};
}
/** Commissions and premium tax of the month, what agents still owe at its end, and the cash that moves with them before any claim. Agents keep their commission from what they remit the month after. */
export function money(c:Catalog,x:{sold:number;placed:number;refunds:Pair;bill:typeof PLACED}){
 const {bill}=x,rate=c.config.agency.blended,earnedBy=splitCents(x.sold,rate),returned=splitCents(x.refunds[0],rate),refunds=x.refunds[0]+x.refunds[1];
 const tax=Math.round(c.config.insurer.policies.tax*(x.sold+x.placed-refunds));
 return {commission:earnedBy-returned+bill.gross-bill.reversal-bill.clawback,tax,due:x.sold-earnedBy+x.placed-bill.claim,
  group:{commission:bill.billed-bill.reversal-bill.returned,claim:bill.claim},
  cash:bill.reversal-bill.immediate-(bill.gross-bill.billed)+returned+bill.clawback-tax-refunds};
}
/** An entry on a company's own books, debits above zero. */
export function enter(c:Catalog,ledger:Ledger,id:number,period:number,phase:'feesAndCustomers'|'corporate',source:string,items:[string,number][]){
 const lines=items.filter(x=>x[1]);
 if(lines.length)post(c.chart,ledger,{period,phase,source,lines:lines.map(([code,n])=>(n>0?debit:credit)(code,cents(Math.abs(n)),{line:'business.'+id}))});
}
/** The accounts of its bonds and of what they earn, by the classes they are bought in. */
export function bondAccounts(c:Pick<Catalog,'config'>){
 const {classes}=c.config.insurer.float,of=(id:string)=>c.config.securities.classes.find(x=>x.id===id)?.interestIncome??'';
 return {...c.config.securities.ledger,interest:[of(classes.government),of(classes.other)] as const};
}
/** What a sale of bonds does to the books: the cash, the bonds, and what they brought over or under par, which is income now. What was marked on them leaves other comprehensive income with the month's own mark. */
export function enterSale(c:Catalog,ledger:Ledger,id:number,period:number,phase:'feesAndCustomers'|'corporate',[par,got]:Pair){
 const at=bondAccounts(c);
 enter(c,ledger,id,period,phase,'securities.sold',[[c.roles.cash,got],[at.availableForSale,-par],[at.realizedGains,par-got]]);
}
/**
 * The month's cash, up to its claims: what there was once what it owes is set aside, what came in without a
 * sale, and what bonds must bring so that claims, people and what was left unpaid can be paid. One reckoning
 * for the month and for a save's check.
 */
export function cashFor(x:{raw:number;coming:number;claims:number;cost:number;unpaid:number}){
 return {need:Math.max(0,x.claims+x.cost+x.unpaid-x.raw-x.coming),free:(sold:number)=>Math.max(0,x.raw)+x.coming+sold};
}
/** Cash that comes and goes before claims are paid, beside premium: interest, bonds repaid, and what passes between it and its reinsurers. */
export const passing=(x:{coupons:Pair;matured:number},w:Pick<Work,'cession'>)=>x.coupons[0]+x.coupons[1]+x.matured+(w.cession?w.cession.collected-w.cession.paid:0);
/** What decides the trades of a month's end: the player's terms and the month's, what the company holds for policyholders, and the cash left once some months of its claims and costs are kept. */
export function tradeFor(c:Catalog,x:{month:number;policy:InsurerPolicy;reason:string;cost:number;work:Work;/** The bonds it was to hold before this month's order. */stood:Pick<InsurerPolicy,'invest'>|undefined;/** Its capital at the last close. */standing:Pick<Standing,'level'|'excess'>|null;spare:number}){
 const {policy,work:w,stood}=x,warned=!!x.standing?.level,closing=x.reason==='runoff';
 return {own:policy.invest,terms:investing(policy,warned),changed:!!stood&&JSON.stringify(policy.invest)!==JSON.stringify(stood.invest),over:closing&&!working(w),closing,
  float:floatOf({...w,recoverable:w.cession?.recoverable??0}),surplus:Math.max(0,x.standing?.excess??0),spare:x.spare-c.config.insurer.float.cushion*(w.paid[0]+w.paid[1]+x.cost)};
}
/**
 * All that a company its state took over still owes and owns, taken off its books, and what that comes to: a
 * cost where it leaves something behind, less than nothing where the fund that stands behind every insurer of the
 * state pays more than it gets. Tax it owes stays behind with the cash for it, and so does an advance of the bank's.
 * A refund of income tax it has to come goes with the rest, and is counted before what follows. Where its cash is less
 * than the tax, as when its last month's came after the cash was spent, what is lacking is paid too.
 * (No advance can stand by then: none settles beside an unpaid bill, and each goes back a month later, before any
 * hand-over. It is left in the sum so that this holds for whatever balances it is given.)
 */
export function estateOf(c:Catalog,balances:ArrayLike<number>,tax:number,unpaid:number){
 const at=(code:string)=>Number(balances[leafOf(c.chart,code)]),{cash,accruedExpenses,taxesReceivable}=c.roles,{due,recoverable,prepaid,unearned,reserves,payable}=INSURANCE;
 const items:[string,number][]=[...[due,recoverable,prepaid,unearned,reserves,payable].map(code=>[code,0-at(code)] as [string,number]),[accruedExpenses,unpaid],[taxesReceivable,0-at(taxesReceivable)],[cash,0-(at(cash)-tax+at(accruedExpenses)+unpaid)]];
 return {items,net:0-sum(items,x=>x[1])};
}
/** Premium, commissions, cover and claims reach the company's own books, with what its bonds pay. Claims are paid before its people, with cash that is there or that bonds bring. */
export function bookInsurers(c:Catalog,s:GameState){
 for(const d of s.entityBooks?.insurers??[]){
  const p=d.plan,w=p?.work,next=p?.next,child=s.entityBooks?.children.find(x=>x.scope===d.id);
  if(p?.estate!==undefined&&child){
   const {items,net}=estateOf(c,child.ledger.balances,child.tax.payable,d.history.at(-1)?.unpaid??0);
   p.estate=net;
   const {tax}=child;
   tax.receivable=tax.refundDue=0;tax.federalUnpaid=Math.max(0,tax.federalUnpaid);tax.stateUnpaid=Math.max(0,tax.stateUnpaid);
   // Where the policies it hands over lie: the storm it could face at its last close is proved by them.
   if(d.book&&d.history.at(-1)?.work?.force)p.places=Array.from(premiumByCounty(s,d,d.book,p.month-1));
   enter(c,child.ledger,d.id,p.month,'feesAndCustomers','insurer.estate',[...items,[INSURANCE.claims,net]]);
   continue;
  }
  if(!p||!w||!next||!child)continue;
  const prior=d.history.at(-1),month=p.month,{cash,accruedExpenses}=c.roles,owed=prior?.work?.due??0;
  const books=money(c,{sold:w.renewed+w.won,placed:w.placed,refunds:w.refunds,bill:billOf(s,d.appointment,month)});
  const opened=comingDue(next.ladder,month),{coupons,matured}=opened,unpaid=prior?.unpaid??0,refunds=w.refunds[0]+w.refunds[1],due=claimsDue(c.config,next.accidents,month);
  const cashed=cashFor({raw:deskCash(c,s,d)+unpaid,coming:owed+books.cash+passing(opened,w),claims:due,cost:p.cost,unpaid});
  const market=opened.bonds.length?bondMarket(c,s.rates):undefined,{bonds,sold}=market&&cashed.need?sell(opened.bonds,month,yieldsOf(c,s.rates.curveMonths,market),{cash:cashed.need}):{bonds:opened.bonds,sold:[0,0] as Pair};
  const free=cashed.free(sold[1]),before=prior?.work?.float;
  w.short=Math.max(0,-free);
  next.ladder=bonds;
  if(holds(before)){
   // Marked at the month's end, with its trades.
   const held=parOf(bonds);
   w.float={...(market?{market}:{}),coupons,matured,sold,bought:[0,0],held,value:held.map((x,i)=>x+Number(before?.value[i]??0)-Number(before?.held[i]??0)) as Pair};
  }
  const {paid,accidents}=payClaims(c.config,next.accidents,month,Math.max(0,free));
  const claims=sum([...w.incurred,...w.developed],n=>n),settled=paid[0]+paid[1];
  next.accidents=accidents;w.paid=paid;w.late=due-settled;w.reserves=reservesOf(c.config,accidents,month);
  if(w.cession)w.cession.open=openPart(c.config,accidents,month);
  const entry=(source:string,items:[string,number][])=>enter(c,child.ledger,d.id,month,'feesAndCustomers','insurer.'+source,items),x=w.cession,was=prior?.work?.cession,at=bondAccounts(c);
  entry('coupon',[[cash,coupons[0]+coupons[1]],[at.interest[0],-coupons[0]],[at.interest[1],-coupons[1]]]);
  enter(c,child.ledger,d.id,month,'feesAndCustomers','securities.matured',[[cash,matured],[at.availableForSale,-matured]]);
  // One entry of what is written, sold and given back: agents' balances move from the last month's to this one's.
  entry('premium',[[cash,owed+books.cash+w.short],[INSURANCE.due,w.due-owed],[accruedExpenses,-w.short],[INSURANCE.commissions,w.commission+w.tax],[INSURANCE.unearned,refunds-w.written]]);
  entry('earned',[[INSURANCE.unearned,w.earned],[INSURANCE.earned,-w.earned]]);
  entry('claims',[[INSURANCE.claims,claims],[INSURANCE.reserves,-claims]]);
  if(x){
   entry('cover',[[INSURANCE.ceded,x.cost],[INSURANCE.prepaid,x.prepaid-(was?.prepaid??0)],[INSURANCE.payable,(was?.payable??0)-x.payable],[cash,-x.paid]]);
   // A reinsurer's part is an asset beside the claim, which stays whole.
   entry('borne',[[INSURANCE.recoverable,x.borne-x.lost],[INSURANCE.borne,x.lost-x.borne]]);
   entry('collected',[[cash,x.collected],[INSURANCE.recoverable,-x.collected]]);
  }
  enterSale(c,child.ledger,d.id,month,'feesAndCustomers',sold);
  entry('settlement',[[INSURANCE.reserves,settled],[cash,-settled]]);
 }
}
/** What the month left behind is news once: customers turned away, claims it could not pay, and policies its agency took elsewhere. */
export function tell(s:GameState,d:Desk,h:Close,before:Work|undefined){
 const w=h.work,b=caseOf(s,d.id);
 if(!w||!b)return;
 const x=w.cession;
 for(const n of x?.failed??[])log(s,b,labelOf(n)+' has failed. What it owed on claims is lost, '+x?.lost+' cents of what reinsurers owed'+(x?.cover?'.':', and storms from now on are the company’s own until you sign another cover.'),true);
 if(w.float&&w.float.sold[1]<w.float.sold[0])log(s,b,'Bonds sold before they came due brought '+(w.float.sold[0]-w.float.sold[1])+' cents less than was paid for them.');
 if(w.late&&!before?.late)log(s,b,'Claims of '+w.late+' cents are due and not paid. '+(h.reason==='runoff'?'What agents and reinsurers still owe goes to them first, and the holding company may pay in what is due.':'New policies stop until capital is added.'),true);
 if(!!w.waiting!==!!before?.waiting||!!w.refused!==!!before?.refused)log(s,b,w.waiting||w.refused?'Offered '+w.offered+' cents of premium, room for '+w.room+' held by '+w.cause+'. '+w.waiting+' wait a month, '+w.refused+' refused.':'Nobody waits for cover any more.');
}
export const working=(w:Work|undefined)=>!!w&&(w.force>0||w.due!==0||w.reserves[0]+w.reserves[1]>0||w.late>0||!!w.cession&&(w.cession.recoverable>0||w.cession.payable>0));
/** An appointment lasts until it has ended and the agency holds none of the company's policies and is owed nothing. */
export function stillAppointed(s:GameState,d:Pick<Desk,'appointment'|'exit'>,agency:readonly unknown[],w:Work|undefined){
 const a=d.appointment,desk=a&&deskFor(s,a.agency);
 return !!a&&(!!agency.length||!!w?.group.claim||a.share>0&&d.exit===undefined&&!!desk&&desk.exit===undefined);
}
/** A close as the company would report it: the luck of the month's claims, the error of their first estimate and what a storm will come to are not known to it. */
export function asReported<T extends {work?:Work}>(h:T|undefined){
 if(!h?.work)return h;
 const work:Partial<Work>={...h.work};
 delete work.luck;delete work.error;delete work.storms;
 return {...h,work:{...work,...(h.work.storms?{storms:h.work.storms.map(x=>x[1])}:{})}};
}
