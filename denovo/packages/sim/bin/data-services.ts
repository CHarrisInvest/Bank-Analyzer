/**
 * Catalog 40 on an invented bank (12 §3, row 40; 9.32): a holding company's subsidiary that keeps other
 * banks' books, opened through the month runner. No shipped data and no real bank.
 */
import {bankConfig,CRA_RATINGS,type BankConfig,type BusinessTerms,type ServicesOrder,type ServicesPolicy} from '@denovo/config';
import {createEngine,type EngineAssets,type DecisionPatch,type GameState} from '../src/index';
import {ledgerBalance} from '../src/bank/bank';
import type {Close} from '../src/businesses/data-services';
import type {Request} from '../src/businesses/data-services-book';
import {REQUEST,solicit} from '../src/businesses/data-services-book';
import {marginOf,sharedCost} from '../src/businesses/data-services-economics';
import {exposure} from '../src/businesses/powers';
import {wouldShare} from './capital-markets';
import {installed,misses,sweep,tally,type Basis,type Shared} from './data-services-study';
import {setup} from './servicing';
import {fixtureAssets} from '../test/macro-fixture';

export const q=bankConfig.dataServices;
export const mandate={licensor:'Example core licensor',people:2,person:900000,platform:1000000,accepted:true,approved:true} as const;
/** Terms written at opening prices, as they are asked for today. */
export const today=(s:Pick<GameState,'staff'>,t:BusinessTerms):BusinessTerms=>t.dataServices?{...t,dataServices:{...t.dataServices,person:Math.round(t.dataServices.person*s.staff.prices),platform:Math.round(t.dataServices.platform*s.staff.prices)}}:t;
export const route={mode:'build',producers:2,platformCents:200000000,rampMonths:2} as const;
export const lifted={mode:'liftout',producers:4,rampMonths:1,signingCents:30000000,guaranteesCents:20000000,portableClients:3,disputeRisk:.1,attrition:.2} as const;
export const terms:BusinessTerms={line:'processing',dataServices:mandate,route};
/** Three orders of so much: the board weighs each against what the parent has. */
export const CAPITAL=300000000;
export function need<T>(v:T|undefined|null):T{if(v===undefined||v===null)throw Error('Missing processing evidence');return v;}
export const desk=(s:GameState,i=0)=>need(s.entityBooks?.dataServices?.[i]);
export const last=(s:GameState)=>need(desk(s).history.at(-1));
export const child=(s:GameState)=>need(s.entityBooks?.children.find(x=>x.scope===desk(s).id));
export const paper=(x:Request)=>({client:x.client,accounts:x.accounts,transactions:x.transactions,price:x.price,minimum:x.minimum,term:x.term,notice:x.notice,target:x.target,deposit:x.deposit,approved:true as const});
export const balance=(e:ReturnType<typeof bench>['engine'],l:Parameters<typeof ledgerBalance>[1],code:string)=>ledgerBalance(e.catalog,l,code);

export function bench(config:BankConfig=bankConfig,moving=false,assets:EngineAssets=fixtureAssets()){
 const engine=createEngine(config,{...(moving?{assets}:{}),checkInvariants:true});
 const play=(s:GameState,months=1)=>engine.advance(s,{target:{months},stopOn:[]});
 function sign(s:GameState,o:DecisionPatch){
  const r=engine.submitDecisions(s,o);
  if(!r.ok)throw Error(JSON.stringify([s.meta.monthIndex,o,r,s.businesses.cases.map(b=>[b.terms.line,b.status]),s.businesses.events.at(-1)]));
 }
 const send=(s:GameState,o:Omit<ServicesOrder,'id'|'month'>)=>{sign(s,{dataServices:{id:desk(s).id,month:s.meta.monthIndex,...o}});play(s);return last(s);};
 /** A bank that keeps a quarter of its assets in cash, its holding company, and an offering behind it. */
 function opening(seed=setup.seed){
  const {rates,...rest}=setup;
  const s=engine.newGame({...rest,...(moving?{}:{rates}),seed,charter:'national'});
  sign(s,{modes:{securities:'manual',funding:'manual',staffing:'manual'},spareCash:'reserves',securitiesPolicy:{targetCashShareOfAssets:.25},filings:{bhc:true}});
  play(s,4);
  const price=need(engine.common(s).prices.find(p=>p.action==='placement')?.quote).price;
  sign(s,{common:{action:'placement',authorized:true,issuer:2,shares:4500000,price,minimum:1,settle:s.meta.monthIndex+2}});
  play(s,4);
  s.supervision.ratings.fill(1);
  s.cra.ratings[0]=CRA_RATINGS.indexOf('outstanding')+1;
  s.supervision.nextExam=200;s.supervision.reportDue=-1;
  return s;
 }
 function launch(t:BusinessTerms=terms,seed=setup.seed){
  const s=opening(seed);
  sign(s,{business:{id:s.businesses.next,month:s.meta.monthIndex,action:'launch',terms:today(s,t)}});
  play(s);
  return s;
 }
 /** Plays to the first month the authority may take effect, renewing a consent that has run out. */
 function clear(s:GameState){
  const b=()=>need(s.businesses.cases.at(-1)),from=s.meta.monthIndex;
  while(b().status!=='effective'){
   if(s.meta.monthIndex>from+30||['refused','cancelled'].includes(b().status))throw Error('Never effective: '+b().status);
   if(b().status==='expired')sign(s,{business:{id:b().id,month:s.meta.monthIndex,action:'renew'}});
   play(s);
  }
  return s;
 }
 const order=(s:GameState,action:'capitalize'|'commit'|'advance'|'distribute',amount:number)=>sign(s,{entityOrders:[{id:need(s.businesses.cases.at(-1)).id,month:s.meta.monthIndex,action,amount}]});
 function open(t:BusinessTerms=terms,capital=CAPITAL,seed=setup.seed){
  const s=clear(launch(t,seed));
  for(let i=0;i<3;i++){order(s,'capitalize',capital);play(s);}
  order(s,'commit',exposure(t.route));play(s);
  if(t.dataServices&&!s.entityBooks?.dataServices)throw Error(JSON.stringify(s.businesses.events.at(-1)));
  return s;
 }
 /** A desk with its team hired, its first platform step delivered and its ramp behind it. */
 function working(t:BusinessTerms=terms,capital?:number,seed=setup.seed){
  const s=open(t,capital,seed);
  play(s,5);
  return s;
 }
 return {engine,play,sign,send,opening,launch,clear,open,working,order};
}
/** Rents a step of the platform if the desk may have one, and plays the month. A step it cannot pay for is refused as it is signed. */
export function rent(b:Pick<ReturnType<typeof bench>,'engine'|'play'>,s:GameState){
 const {ok}=b.engine.submitDecisions(s,{dataServices:{id:desk(s).id,month:s.meta.monthIndex,step:true}});
 b.play(s);
 return ok;
}
/** Puts these banks before the desk for the coming month: the draws of the last close are set to those that bring them, so that a save finds what it would find. Accounts lie in one of the flow's bands, prices within its spread. */
export const asking=(q:typeof bankConfig.dataServices)=>(s:GameState,...xs:{accounts:number;price?:number;transactions?:number;term?:number}[])=>{
 const h=last(s),i=h.input,d=need(i.draws),f=q.flow,u=d.requests.map(()=>.999);
 xs.forEach((x,k)=>{
  let from=0;
  const z=need(f.sizes.find(z=>{const ok=Math.abs(x.accounts/z.accounts-1)<=f.vary;if(!ok)from+=z.weight;return ok;})),price=x.price??Math.round(q.price.account*i.prices);
  const pick=(ys:readonly number[],v:number)=>{const at=ys.indexOf(v);if(at<0)throw Error('Not a request the flow could draw');return (at+.5)/ys.length;};
  [0,from+z.weight/2,((x.accounts/z.accounts-1)/f.vary+1)/2,((price/(q.price.account*i.prices)-1)/q.price.vary+1)/2,pick(f.transactions,x.transactions??16),pick(f.terms,x.term??60)].forEach((v,j)=>{u[k*REQUEST+j]=v;});
 });
 d.requests=u;
 const asked=h.book.asked-h.offers.length;
 h.offers=solicit(q,asked,u,i.stress,i.prices,0);h.book.asked=asked+h.offers.length;
 if(h.offers.length!==xs.length||h.offers.some((o,k)=>o.accounts!==xs[k]?.accounts))throw Error('Not a request the flow could draw');
 return h.offers;
};
export const ask=asking(q);
export const bounds:ServicesPolicy={mode:'policy',people:2,most:20,steps:3};

/** The figures with the odds a case needs: everything else as shipped. */
export const with_=(part:Partial<{[K in keyof typeof q]:Partial<(typeof q)[K]>}>):BankConfig=>({...bankConfig,dataServices:Object.fromEntries(Object.entries(q).map(([k,v])=>[k,typeof v==='object'&&!Array.isArray(v)?{...v,...(part[k as keyof typeof q] as object|undefined)}:v])) as typeof q});
/** A quiet world: nothing slips, breaks, leaves, fails or pays late, so that a month can be reckoned by hand. */
export const QUIET=with_({convert:{slip:1e-12},outage:{annual:1e-12},leave:{cause:1e-12,term:1e-12,recession:1e-12},failure:{annual:1e-12,stress:1e-12},late:{monthly:1e-12,stress:1e-12}});
export const row=(h:Close)=>({month:h.month,accounts:h.accounts,transactions:h.transactions,queue:h.queue,billed:h.gross,credits:h.credit,fees:h.fees,collected:h.collected,bills:h.bills,deposits:h.held,cost:h.cost,charge:h.charge,settled:h.settled,unpaid:h.unpaid,owed:h.owed,takenBack:h.struck,people:h.book.people,steps:h.book.steps});
/**
 * The study's common costs, measured on a processor at work and written down nowhere (9.32.27). The rule, set before it was run: the twelve
 * months from the first in which it serves the accounts on which the usual price breaks even on its own costs, as near as four clients of the flow
 * come to them, with the two steps of platform and the seven people that number calls for, nobody converting and nobody idle. By revenue and by
 * risk weight: what the accounts charge the bank's own row of the line, and what that row and the subsidiary would bear together if the
 * subsidiary's people and work weighed the pools as those of catalog 27's broker-dealer do. Both rows come of one split, in which the bank's
 * bears less. Each is what is over the charge of the same twelve months.
 */
export const BREAK_EVEN=[85200,33600,5300,2000] as const;
export function measured(watch?:(s:GameState)=>void):Shared{
 const b=bench(QUIET),s=b.working(),policy=(people:number)=>({mode:'manual' as const,people,most:people,steps:2});
 b.send(s,{policy:policy(8),step:true});b.play(s,4);
 b.send(s,{signs:ask(s,...BREAK_EVEN.map(accounts=>({accounts}))).map(paper)});
 while(last(s).accounts<BREAK_EVEN.reduce((n,x)=>n+x,0))b.play(s);
 b.send(s,{policy:policy(7)});b.play(s,12);
 watch?.(s);
 const months=desk(s).history.slice(-12),by=(f:(method:'revenue'|'rwa')=>number)=>({revenue:f('revenue'),rwa:f('rwa')});
 const charge=Math.round(months.reduce((n,h)=>n+h.charge,0)/12),all=wouldShare(b as never,s,'processing','affiliate.1');
 return {kept:by(m=>sharedCost(b.engine.catalog,s,1,m)),would:by(m=>all[m]-charge),charge};
}
/** From the launch to the last dollar sent home, with each kind of month on the way. */
export function example(){
 const out:Record<string,unknown>[]=[];
 const quiet=bench(QUIET),{engine,play,send,order}=quiet,s=quiet.working();
 out.push({case:'opening',effective:need(s.businesses.cases[0]).effective,committed:desk(s).paid,log:s.businesses.events.filter(e=>e.id===1).map(e=>e.month+' '+e.message),idle:row(last(s))});
 const signed=send(s,{signs:ask(s,{accounts:60000,price:300},{accounts:40000,price:300}).map(paper),policy:{mode:'manual',people:7,most:10,steps:3}});
 out.push({case:'signing',contracts:signed.signs.map(paper),another:engine.submitDecisions(s,{dataServices:{id:1,month:s.meta.monthIndex,signs:ask(s,{accounts:2000}).map(paper)}}).ok});
 play(s);
 play(s,9);
 const h=last(s),group=engine.statements(s,{span:'month',scope:'company'}),own=engine.entityStatements(s,child(s).id,'month');
 out.push({case:'normal',months:desk(s).history.slice(-10).map(row),margin:marginOf(h),view:engine.businesses(s).cases[0]?.dataServices?.largest,group:group.income.totals,entity:own.income.totals});
 const profit=engine.profitability(s,{span:'month'});
 out.push({case:'management',processing:profit.health.find(x=>x.name==='processing')&&{byRevenue:profit.health.find(x=>x.name==='processing')?.byRevenue,byRwa:profit.health.find(x=>x.name==='processing')?.byRwa}});
 const future=engine.forecast(s,{months:12});
 out.push({case:'forecast',months:future.businesses.map(m=>row(need(m[0]?.dataServices)))});
 // Fewer people than the accounts need: what is not worked waits and is not billed.
 const o=engine.load(engine.save(s)),short=send(o,{policy:{mode:'manual',people:3,most:3,steps:1}});play(o);
 out.push({case:'overload',cut:row(short),after:row(last(o)),causes:last(o).lines});
 // The downturn's end: a wind-down, then what is left goes home.
 windDown(quiet,s);
 out.push({case:'exit',months:desk(s).history.slice(-9).map(row),completed:desk(s).completed});
 const cash=need(engine.businesses(s).cases[0]?.entity).distributionCeiling;
 order(s,'distribute',cash);play(s);
 out.push({case:'home',sent:cash,left:balance(engine,child(s).ledger,'1120'),event:s.businesses.events.at(-1)?.message});
 // The same book in a rough world: outages, slips, failures and late payers.
 const hard=bench(with_({outage:{annual:.99},failure:{annual:.3},late:{monthly:.4}})),t=hard.working();
 hard.send(t,{signs:ask(t,{accounts:60000,price:300},{accounts:40000,price:300}).map(paper),policy:{mode:'policy',people:7,most:12,steps:2}});hard.play(t,18);
 out.push({case:'adverse',months:desk(t).history.slice(-12).map(row),news:desk(t).history.flatMap(h=>h.news.map(n=>({month:h.month,...n}))),outages:desk(t).history.filter(h=>h.hours).map(h=>({month:h.month,hours:h.hours,credit:h.credit,repair:h.costs.repair}))});
 const a=bench(),k=last(a.working()),costs=measured(),of=(basis:Basis)=>installed(costs,basis,k.input.wage,2),rows=sweep(a.engine.catalog,of);
 out.push({case:'study',measured:costs,resources:of('own'),tally:tally(rows),misses:misses(rows),base:rows.filter(x=>x.z.x.requests===7&&!x.z.x.stress).map(x=>({basis:x.basis,...x.z}))});
 return out;
}
export function windDown(b:ReturnType<typeof bench>,s:GameState){
 b.sign(s,{business:{id:desk(s).id,month:s.meta.monthIndex,action:'runoff'}});
 for(let i=0;i<30&&desk(s).completed===undefined;i++)b.play(s);
 return s;
}
