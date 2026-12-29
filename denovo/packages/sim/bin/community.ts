/**
 * Catalog 37 on invented banks (12 §4.7): a desk of the bank, a corporation of the bank and one of the holding
 * company, each opened through the month runner. No shipped data and no real fund or bank.
 */
import {bankConfig,CRA_RATINGS,type BankConfig,type BusinessTerms,type CommunityOrder,type CommunityPolicy,type EntityOrder} from '@denovo/config';
import {createEngine,type DecisionPatch,type EngineAssets,type GameState} from '../src/index';
import {ledgerBalance} from '../src/bank/bank';
import {monthIndex} from '../src/core/ids';
import {createCalendar} from '../src/core/time';
import {treasuryYield} from '../src/bank/market-rates';
import type {Offer} from '../src/businesses/community-book';
import {bookOf,welfareCap,welfareCount} from '../src/businesses/community';
import {exposure} from '../src/businesses/powers';
import {setup} from './servicing';
import {fixtureAssets} from '../test/macro-fixture';
import {agree,base,inShort,sweep,tally} from './community-study';

export const mandate={source:'Example network',welfare:true,accepted:true,approved:true,expires:240} as const;
export const route={mode:'build',producers:1,platformCents:10000000,rampMonths:2} as const;
export const partner={mode:'partner',counterparty:'lead',bankShare:.4,setupCents:2000000} as const;
export const terms:BusinessTerms={line:'communityDesk',community:mandate,route};
export const sub:BusinessTerms={line:'cdc',community:mandate,route};
export const company:BusinessTerms={line:'cdcCompany',community:mandate,route};
export const bounds:CommunityPolicy={mode:'policy',review:true,total:1000000000,each:250000000,spread:0,loans:true,deposits:true};
export function need<T>(v:T|undefined|null):T{if(v===undefined||v===null)throw Error('Missing community development evidence');return v;}
export const desk=(s:GameState,i=0)=>need(s.entityBooks?.communities?.[i]);
export const last=(s:GameState,i=0)=>need(desk(s,i).history.at(-1));
export const child=(s:GameState,i=0)=>need(s.entityBooks?.children.find(x=>x.scope===desk(s,i).id));

export function bench(config:BankConfig=bankConfig,moving=false,assets:EngineAssets=fixtureAssets()){
 const engine=createEngine(config,{...(moving?{assets}:{}),checkInvariants:true});
 const play=(s:GameState,months=1)=>engine.advance(s,{target:{months},stopOn:[]});
 function sign(s:GameState,o:DecisionPatch){
  const r=engine.submitDecisions(s,o);
  if(!r.ok)throw Error(JSON.stringify([s.meta.monthIndex,o,r,s.businesses.cases.map(b=>[b.terms.line,b.status]),s.businesses.events.at(-1)]));
 }
 const refused=(s:GameState,o:DecisionPatch)=>!engine.submitDecisions(s,o).ok;
 const order=(s:GameState,o:Omit<CommunityOrder,'id'|'month'>,i=0):DecisionPatch=>({community:{id:desk(s,i).id,month:s.meta.monthIndex,...o}});
 const send=(s:GameState,o:Omit<CommunityOrder,'id'|'month'>,i=0)=>{sign(s,order(s,o,i));play(s);return last(s,i);};
 const act=(s:GameState,action:'runoff'|'restart'|'renew'|'cancel',id=need(s.businesses.cases.at(-1)).id):DecisionPatch=>({business:{id,month:s.meta.monthIndex,action}});
 const fund=(s:GameState,action:EntityOrder['action'],amount:number,id=need(s.businesses.cases.at(-1)).id):DecisionPatch=>({entityOrders:[{id,month:s.meta.monthIndex,action,amount}]});
 /** A bank that keeps a quarter of its assets in cash, with a holding company and an offering behind it where the line needs one. */
 function opening(parent=false,seed=setup.seed){
  const {rates,...rest}=setup;
  const s=engine.newGame({...rest,...(moving?{}:{rates}),...(moving&&assets.markets?{homeCounty:0}:{}),seed,charter:'national'});
  sign(s,{modes:{securities:'manual',funding:'manual'},spareCash:'reserves',securitiesPolicy:{targetCashShareOfAssets:.25},...(parent?{filings:{bhc:true}}:{})});
  if(!parent){play(s);return s;}
  play(s,4);
  const price=need(engine.common(s).prices.find(p=>p.action==='placement')?.quote).price;
  sign(s,{common:{action:'placement',authorized:true,issuer:2,shares:4500000,price,minimum:1,settle:s.meta.monthIndex+2}});
  play(s,4);
  s.supervision.ratings.fill(1);
  s.cra.ratings[0]=CRA_RATINGS.indexOf('outstanding')+1;
  s.supervision.nextExam=200;s.supervision.reportDue=-1;
  return s;
 }
 function launch(t:BusinessTerms=terms,s=opening(t.line==='cdcCompany')){
  sign(s,{business:{id:s.businesses.next,month:s.meta.monthIndex,action:'launch',terms:t}});
  play(s);
  return s;
 }
 /** Plays to the first month the authority may take effect, renewing a consent that has run out. */
 function clear(s:GameState){
  const b=()=>need(s.businesses.cases.at(-1)),from=s.meta.monthIndex;
  while(b().status!=='effective'){
   if(s.meta.monthIndex>from+30||['refused','cancelled'].includes(b().status))throw Error('Never effective: '+b().status);
   if(b().status==='expired')sign(s,act(s,'renew'));
   play(s);
  }
  return s;
 }
 /** A desk set up and paid for; a corporation is given `capital` first. */
 function open(t:BusinessTerms=terms,capital=150000000,from?:GameState){
  const s=clear(launch(t,from)),n=s.entityBooks?.communities?.length??0;
  if(t.line!=='communityDesk'&&capital){sign(s,fund(s,'capitalize',capital));play(s);}
  sign(s,fund(s,'commit',exposure(t.route)));
  play(s);
  if((s.entityBooks?.communities?.length??0)!==n+1)throw Error(JSON.stringify(s.businesses.events.at(-1)));
  return s;
 }
 /** A desk with its team hired and its first months behind it. */
 function working(t:BusinessTerms=terms,capital?:number,from?:GameState){
  const s=open(t,capital,from);
  play(s,5);
  return s;
 }
 return {engine,play,sign,refused,send,order,act,fund,opening,launch,clear,open,working};
}
export type Bench=ReturnType<typeof bench>;
/** Banks with tax to pay: people cost a quarter of the usual. New markets funds fail often enough for one to be seen. */
export const taxedConfig:BankConfig={...bankConfig,staffing:{...bankConfig.staffing,pay:{...bankConfig.staffing.pay,loading:.35}},
 community:{...bankConfig.community,funds:{...bankConfig.community.funds,nmtc:{...bankConfig.community.funds.nmtc,failure:.25}}}};
/** Puts exactly these offers before a desk for the coming month, numbered as the market would number them. They must be ones it could make: a save refuses others. */
export function ask(s:GameState,xs:Partial<Offer>[],i=0){
 const at=s.meta.monthIndex*1000+i*4;
 last(s,i).offers=xs.map((x,k)=>{
  if(x.kind==='lihtc'||x.kind==='nmtc'){
   const opened=s.meta.monthIndex,t=bankConfig.community.funds[x.kind],service=x.fund?.service??Number(t.service[0]),law=bankConfig.taxCredits[x.kind];
   return {offer:at+k+1,amount:50000000,rate:0,months:service+law.compliance-1,draws:t.draws,...x,kind:x.kind,
    fund:{price:.84,service,paper:{allocated:yearOf(opened+(x.kind==='lihtc'?service:0)),service:opened+service,income:.7,signed:opened-1},...x.fund}};
  }
  const deposit=x.kind==='deposit',q=bankConfig.community[deposit?'deposit':'loan'],months=x.months??(deposit?12:60);
  const rate=Math.round(1e4*(rateOf(s,months)+(q.spread[0]+q.spread[1])/2))/1e4;
  return {offer:at+k+1,kind:'loan',amount:25000000,rate,months,draws:1,...x};
 });
 return last(s,i).offers;
}
const yearOf=(m:number)=>createCalendar(bankConfig.game.startDate).year(monthIndex(m));
const rateOf=(s:GameState,months:number)=>treasuryYield(s.rates,months);
export const take=(x:Offer)=>({...x,approved:true as const});
export const takes=(...xs:Offer[])=>({takes:xs.map(take)});
export const balance=(e:Bench['engine'],l:Parameters<typeof ledgerBalance>[1],code:string)=>ledgerBalance(e.catalog,l,code);
/** The public welfare limit of the bank as it stands. */
export function limits(b:Bench,s:GameState){const cap=welfareCap(b.engine.catalog,s.bank.capital?.totalCapital??0),count=welfareCount(b.engine.catalog,s);return {cap,count:count.total,room:cap-count.total};}

const rowOf=(h:ReturnType<typeof last>)=>({month:h.month,offers:h.offers.length,signed:h.deals.map(x=>[x.offer.kind,x.amount,x.by]),paidOut:h.lent+h.placed+h.drawn+h.invested,interest:h.work.loanInterest+h.work.depositInterest,
 repaid:h.work.principal+h.work.returned,lost:h.work.chargedOff+h.work.lost-h.work.recovered,allowance:h.reserve,cost:h.cost,held:h.stock,...(h.invested||h.work.amortized?{funds:{paidIn:h.invested,credits:h.work.credits,losses:h.work.losses,takenBack:h.work.taken,impaired:h.work.impaired,amortized:h.work.amortized}}:{}),...(h.missed?{missed:h.missed}:{}),...(h.failed?{failed:h.failed}:{}),...(h.evidence.reason?{reason:h.evidence.reason}:{})});
/** Three owners, a year of their own bounds each, then a runoff, with what the bank and the group say of it. */
export function example(){
 const b=bench(),out=[];
 for(const t of [terms,sub,company]){
  const s=b.working(t,250000000);
  b.sign(s,{modes:{staffing:'policy'}});
  const start=limits(b,s);
  b.send(s,{policy:t.line==='communityDesk'?{...bounds,total:start.cap}:bounds});
  b.play(s,11);
  const at=s.meta.monthIndex-1,view=b.engine.profitability(s,{method:'revenue',span:'trailing'}).health.find(x=>x.name===t.line);
  const working={...limits(b,s),book:bookOf(desk(s)),items:s.bank.community?.items??[]};
  // The months the study's shared costs are taken from, by rule: the twelve closes from the first on the player's bounds to the last before the runoff is signed, all of a desk at work.
  const rows=(['revenue','rwa'] as const).map(method=>b.engine.profitability(s,{method,span:'trailing'}).health.find(x=>x.name===t.line));
  if(desk(s).history.slice(-12).some(h=>h.evidence.reason==='runoff'||!h.seats))throw Error('Shared costs of a desk not at work');
  b.sign(s,b.act(s,'runoff'));b.play(s,2);
  out.push({line:t.line,limit:start,shared:rows.map(x=>Math.round(((x?.allocated??0)+(x?.overhead??0))/12)),year:desk(s).history.filter(h=>h.month>at-12&&h.month<=at).map(rowOf),working,
   contribution:view&&{pretax:view.pretax,net:view.net,capital:view.capital,rwa:view.rwa,ftp:view.ftp},runoff:desk(s).history.slice(-2).map(rowOf)});
 }
 return [...out,credits(),study(out.map(x=>x.shared))];
}

/** Four years of a bank with tax to pay, a share of each kind of fund signed each summer: what the return, the table by year, capital and the desk's own row make of it, through a fund that fails. */
function credits(){
 const b=bench(taxedConfig),s=b.working(),years=[];
 b.play(s,7);
 for(let k=0;k<5;k++){
  // A desk whose intake a review has stopped takes nothing on that year.
  if(s.businesses.cases.at(-1)?.status==='effective')b.sign(s,b.order(s,takes(...ask(s,[{kind:k%2?'lihtc':'nmtc',amount:50000000}]))));
  b.play(s,12);
  const at=s.meta.monthIndex-1,close=need(s.closes[at]).bank,row=b.engine.profitability(s,{method:'revenue',span:'trailing'}).health.find(x=>x.name==='communityDesk');
  years.push({month:at,federal:close.tax.federal,credits:close.tax.credits,table:s.bank.tax.credits?.rows,reserve:close.tax.allowance,deducted:close.capital.deductedLossCarryforwardDta,cet1:close.capital.cet1,
   failed:desk(s).history.slice(-12).filter(h=>h.work.failed.length).map(rowOf),book:bookOf(desk(s)).map(h=>({id:h.id,kind:h.kind,carried:h.balance,owed:h.amount-h.funded,...h.fund})),own:row&&{pretax:row.pretax,tax:row.tax,net:row.net}});
 }
 const view=b.engine.businesses(s).cases.map(x=>'community' in x?x.community?.valuation:undefined).find(Boolean);
 return {line:'tax credits',years,valuation:view,reinvestment:b.engine.cra(s).programs};
}
/** The break-even study beside its worksheet, on the desk's own costs and on what the accounts add by either method. */
function study(shared:(number[]|undefined)[]){
 const {engine}=bench(),rates=need(setup.rates),yields=(m:number)=>treasuryYield(rates,m),own=shared[0]??[];
 return {line:'study',cases:[0,...own].map(more=>{
  const bank=(assets:number)=>({assets,shared:more,setup:route.platformCents,rates});
  return {sharedAMonth:more,base:inShort(agree(engine.catalog,bank(3e11),yields,base)),adverse:inShort(agree(engine.catalog,bank(3e11),yields,{...base,stress:true})),partner:inShort(agree(engine.catalog,bank(3e11),yields,{...base,partner:true})),sweep:tally(sweep(engine.catalog,bank,yields))};
 })};
}
