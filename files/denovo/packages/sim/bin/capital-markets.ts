/**
 * Catalog 33 on invented banks (12 §4.6): a dealer department at the bank and a dealer subsidiary at
 * the holding company, each opened through the month runner. No shipped data and no real issuer.
 */
import {bankConfig,CRA_RATINGS,type BankConfig,type BusinessTerms,type UnderwriterOrder,type UnderwriterPolicy} from '@denovo/config';
import {createEngine,type DecisionPatch,type EngineAssets,type GameState} from '../src/index';
import {ledgerBalance} from '../src/bank/bank';
import type {Mandate} from '../src/businesses/capital-markets-book';
import {exposure} from '../src/businesses/powers';
import {allocate,fact,unpack} from '../src/businesses/profit';
import {spreadMultiple} from '../src/bank/securities-book';
import {agreeIssue,bankOf,free,inShort,ISSUES,sweepIssues,tally} from './capital-markets-study';
import {setup} from './servicing';
import {fixtureAssets} from '../test/macro-fixture';

export const mandate={clearing:'Example clearing',principal:true,msrb:true,accepted:true,approved:true,expires:240} as const;
export const route={mode:'build',producers:1,platformCents:10000000,rampMonths:2} as const;
export const partner={mode:'partner',counterparty:'lead',bankShare:.4,setupCents:2000000} as const;
export const terms:BusinessTerms={line:'muniDealer',underwriter:mandate,route};
export const company:BusinessTerms={line:'muniDealerCompany',underwriter:mandate,route};
export const bounds:UnderwriterPolicy={mode:'policy',review:true,utilization:1,commitment:600000000,inventory:900000000,spread:0,revenue:true,override:false};
export function need<T>(v:T|undefined|null):T{if(v===undefined||v===null)throw Error('Missing underwriting evidence');return v;}
export const desk=(s:GameState,i=0)=>need(s.entityBooks?.underwriters?.[i]);
export const last=(s:GameState)=>need(desk(s).history.at(-1));
export const child=(s:GameState)=>need(s.entityBooks?.children.find(x=>x.scope===desk(s).id));

export function bench(config:BankConfig=bankConfig,moving=false,assets:EngineAssets=fixtureAssets()){
 const engine=createEngine(config,{...(moving?{assets}:{}),checkInvariants:true});
 const play=(s:GameState,months=1)=>engine.advance(s,{target:{months},stopOn:[]});
 function sign(s:GameState,o:DecisionPatch){
  const r=engine.submitDecisions(s,o);
  if(!r.ok)throw Error(JSON.stringify([s.meta.monthIndex,o,r,s.businesses.cases.map(b=>[b.terms.line,b.status]),s.businesses.events.at(-1)]));
 }
 const send=(s:GameState,o:Omit<UnderwriterOrder,'id'|'month'>)=>{sign(s,{underwriting:{id:desk(s).id,month:s.meta.monthIndex,...o}});play(s);return last(s);};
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
 function launch(t:BusinessTerms=terms,seed=setup.seed){
  const s=opening(t.line==='muniDealerCompany',seed);
  sign(s,{business:{id:s.businesses.next,month:s.meta.monthIndex,action:'launch',terms:t}});
  play(s);
  return s;
 }
 /** Plays to the first month the authority may take effect, renewing a consent that has run out, and one month more. */
 function clear(s:GameState){
  const b=()=>need(s.businesses.cases.at(-1)),from=s.meta.monthIndex;
  while(b().status!=='effective'){
   if(s.meta.monthIndex>from+30||['refused','cancelled'].includes(b().status))throw Error('Never effective: '+b().status);
   if(b().status==='expired')sign(s,{business:{id:b().id,month:s.meta.monthIndex,action:'renew'}});
   play(s);
  }
  return s;
 }
 function open(t:BusinessTerms=terms,capital=300000000,seed=setup.seed){
  const s=clear(launch(t,seed)),id=need(s.businesses.cases.at(-1)).id;
  if(t.line==='muniDealerCompany')for(let i=0;i<3;i++){sign(s,{entityOrders:[{id,month:s.meta.monthIndex,action:'capitalize',amount:capital}]});play(s);}
  sign(s,{entityOrders:[{id,month:s.meta.monthIndex,action:'commit',amount:exposure(t.route)}]});
  play(s);
  if(!s.entityBooks?.underwriters)throw Error(JSON.stringify(s.businesses.events.at(-1)));
  return s;
 }
 /** A desk with its team hired and its ramp behind it. */
 function working(t:BusinessTerms=terms,capital?:number,seed=setup.seed){
  const s=open(t,capital,seed);
  play(s,5);
  return s;
 }
 return {engine,play,sign,send,opening,launch,clear,open,working};
}
/** Puts exactly these clients before the desk for the coming month, numbered as the market would number them. They must be ones it could send: a save refuses others. */
export function ask(s:GameState,...xs:(Pick<Mandate,'security'|'par'>&Partial<Mandate>)[]){
 const at=s.meta.monthIndex*1000;
 last(s).offers=xs.map((x,i)=>({issuer:at+i+1,kind:'underwriting',qualified:x.security==='go'&&x.par<=bankConfig.capitalMarkets.qualifiedPar,
  months:120,spread:.006,...x}));
 return last(s).offers;
}
export const take=(x:Mandate)=>({issuer:x.issuer,security:x.security,par:x.par,spread:x.spread,approved:true as const});
export const balance=(e:ReturnType<typeof bench>['engine'],l:Parameters<typeof ledgerBalance>[1],code:string)=>ledgerBalance(e.catalog,l,code);

type Bench=ReturnType<typeof bench>;
/** One line a month, without what repeats. */
export const rowOf=(h:ReturnType<typeof last>)=>({month:h.month,busy:Number(h.busy.toFixed(2)),asked:h.offers.length,signed:h.deals.length,bought:h.bought,fee:h.fee,trading:h.trading,interest:h.interest,inventory:h.inventory,cost:h.cost+h.execution+h.payout,
 ...(h.advised?{inHand:h.engagements?.length,...(h.advised.length?{sales:h.advised}:{})}:{}),...(h.evidence.reason?{reason:h.evidence.reason}:{})});
/** The last twelve months of the line in the management accounts. */
export function health(b:Bench,s:GameState,line:string){
 const {monthly,...x}=need(b.engine.profitability(s,{method:'revenue',span:'trailing'}).health.find(x=>x.name===line));
 return {...x,months:monthly.length};
}
/** The same bank for three years as its economy goes, and with an expansion that ends at once: the recession is one the game draws. */
export function cycle(b:Bench,s:GameState,line:string){
 const hard=b.engine.load(b.engine.save(s)),from=s.meta.monthIndex;
 need(hard.macro).hazardBoosts.push({multiple:1e4,months:12,monthsLeft:12});
 return Object.fromEntries((([['ordinary',b.engine.load(b.engine.save(s))],['recession',hard]] as const)).map(([name,x])=>{
  b.play(x,36);
  const rows=desk(x).history.filter(h=>h.month>=from),sum=(f:(h:ReturnType<typeof last>)=>number)=>rows.reduce((n,h)=>n+f(h),0),firm=rows.flatMap(h=>h.deals).filter(d=>d.mandate.kind==='underwriting'),par=firm.reduce((n,d)=>n+d.allotment,0);
  const quarters=Array.from({length:12},(_,i)=>rows.slice(3*i,3*i+3)),idle=quarters.filter(k=>!k.some(h=>h.deals.length||h.fee));
  const pretax=(k:typeof rows)=>k.reduce((n,h)=>n+need(b.engine.profitability(x,{method:'revenue',span:'month',to:h.month}).health.find(v=>v.name===line)).pretax,0);
  return [name,{busy:[Math.min(...rows.map(h=>h.busy)),Math.max(...rows.map(h=>h.busy))].map(v=>Number(v.toFixed(2))),widestSpreads:Number(Math.max(...rows.map(h=>spreadMultiple(b.engine.catalog,h.rates))).toFixed(2)),
   asked:sum(h=>h.offers.length),signed:sum(h=>h.deals.length),bought:par,averageSpreadBps:par?Number((1e4*firm.reduce((n,d)=>n+d.allotment*d.mandate.spread,0)/par).toFixed(1)):null,fees:sum(h=>h.fee),trading:sum(h=>h.trading),payroll:sum(h=>h.payroll),pretax:pretax(rows),
   quartersWithoutWork:idle.length,...(idle[0]?{oneOfThem:{from:need(idle[0][0]).month,payroll:idle[0].reduce((n,h)=>n+h.payroll,0),pretax:pretax(idle[0])}}:{})}];
 }));
}
/** Yields two points up and spreads doubled in the month after an issue closes, on bonds that were left with the desk. */
export function loss(b:Bench,s:GameState,takes:()=>UnderwriterOrder['takes']){
 b.send(s,{takes:need(takes())});
 const before=last(s),held=before.book.map(p=>({client:p.issuer,security:p.security,par:p.par,value:p.value}));
 before.offers=[];
 const normal=bankConfig.marketDynamics.loans.nonbank.normalSpread;
 s.rates={...s.rates,curveYields:s.rates.curveYields.map(y=>y+.02),creditSpread:normal+1/bankConfig.sales.market.spreadSensitivity};
 b.play(s);
 const h=last(s);
 return {held,sold:h.sales.map(v=>({client:v.issuer,par:v.par,basis:v.basis,proceeds:v.proceeds})),left:h.book.map(p=>({client:p.issuer,par:p.par,value:p.value})),interest:h.interest,trading:h.trading};
}
/** Intake stopped, the book and the sales in hand run to nothing, severance once, and a subsidiary's money sent home. */
export function exit(b:Bench,s:GameState){
 const id=desk(s).id,order=()=>({id,month:s.meta.monthIndex}),from=s.meta.monthIndex;
 b.sign(s,{business:{...order(),action:'runoff'}});
 while(desk(s).completed===undefined)b.play(s);
 const rows=desk(s).history.filter(h=>h.month>=from),view=need(b.engine.businesses(s).cases[0]).entity,ceiling=view?.distributionCeiling??0;
 if(view){b.sign(s,{entityOrders:[{...order(),action:'distribute',amount:ceiling}]});b.play(s);}
 return {months:rows.length,payroll:rows.map(h=>h.payroll),inventory:rows.map(h=>h.inventory),proceeds:rows.flatMap(h=>h.sales).reduce((n,v)=>n+v.proceeds,0),...(view?{returned:ceiling,left:balance(b.engine,child(s).ledger,'1120')}:{})};
}
/** What sharing the bank's costs adds to the desk's own a month, by either method, over the last twelve. */
export function shared(b:Bench,s:GameState,line:string){
 return Object.fromEntries((['revenue','rwa'] as const).map(method=>{const x=need(b.engine.profitability(s,{method,span:'trailing'}).health.find(x=>x.name===line));return [method,Math.max(0,Math.round((x.allocated+x.overhead)/12))];})) as {revenue:number;rwa:number};
}
/**
 * What a subsidiary of the holding company would carry of the bank's common costs a month, over the last twelve, if its own people and work
 * weighed the bank's pools as those of catalog 27's broker-dealer do (9.17.9). The accounts charge it nothing (9.28.39): this is for the study
 * alone. `allocate` puts a dealer's weights in the place of its distribution row at the bank, so the line stands in for that dealer here.
 * `beside` names a row of the bank's own for the line, taken from the same split: with the subsidiary weighing the pools it bears less.
 */
export function wouldShare(b:Bench,s:GameState,line:string,beside?:string){
 return Object.fromEntries((['revenue','rwa'] as const).map(method=>[method,Math.round(s.management.history.slice(-12).reduce((n,h)=>{
  const rows=unpack(b.engine.catalog,h),own=need(rows.find(f=>f.line===line&&f.entity>2));
  if(rows.some(f=>f.line==='brokerDealer'))throw Error('The group has a broker-dealer of catalog 27');
  const split=allocate([...rows.map(f=>f===own?{...f,line:'brokerDealer'}:f),fact('brokerDealer','referrals.study')],method);
  return split.filter((f,k)=>k===split.length-1||f.product===beside).reduce((v,f)=>v+f.allocated+f.overhead,n);
 },0)/12)])) as {revenue:number;rwa:number};
}
/** A sweep of the study in a few lines, on the desk's own costs and with the bank's shared by either method: those it is charged, or those it would carry. */
export function studied<T>(costs:{revenue:number;rwa:number},run:(shared:number)=>T,charged=true){
 const [revenue,rwa]=[costs.revenue,costs.rwa].map(monthly=>({monthly,...run(monthly)}));
 return {ownCosts:run(0),...(charged?{sharedByRevenue:revenue,sharedByRiskWeight:rwa}:{wouldCarryByRevenue:revenue,wouldCarryByRiskWeight:rwa,
  shared:'The management accounts charge this subsidiary none of the bank’s common costs. The other two bases are what it would carry if its own people and work weighed them, as those of the broker-dealer of catalog 27 do.'})};
}

/** Each entity's desk: a signed issue closed by hand figures, two years of the market inside set bounds, the cycle, a loss, the end, and at the bank the break-even study. */
export function example(){
 return [terms,company].map(t=>{
  const b=bench(bankConfig,true),s=b.working(t),still=bench();
  // A subsidiary signs for a quarter of its own equity at most: a smaller issue.
  const par=t===company?150000000:300000000,[first]=ask(s,{security:'go',par});
  const signed=b.send(s,{takes:[take(need(first))]});
  b.sign(s,{underwriting:{id:desk(s).id,month:s.meta.monthIndex,policy:bounds}});
  const through=cycle(b,s,t.line);
  b.play(s,24);
  const costs=shared(b,s,t.line),view=need(b.engine.businesses(s).cases[0]?.underwriting),rates=need(setup.rates);
  const bank=(assets:number,more:number)=>bankOf(assets,{cash:free(b.engine.catalog,assets),headroom:free(b.engine.catalog,assets),shared:more,setup:route.platformCents+bankConfig.capitalMarkets.filing,funding:rates.sofr,rates});
  const c=b.engine.catalog,base={ticket:Number(ISSUES.tickets[1]),spread:Number(ISSUES.spreads[1]),unsold:Number(ISSUES.unsold[1]),bankers:1,stress:false};
  return {line:t.line,capital:need(s.bank.capital).cet1Ratio,signed:{deals:signed.deals,placed:signed.placed,inventory:signed.inventory,fee:signed.fee,trading:signed.trading},
   months:desk(s).history.slice(-24).map(rowOf),health:health(b,s,t.line),ownCapital:view.capital,valuation:view.valuation,cycle:through,
   loss:(()=>{const x=still.working(t);return loss(still,x,()=>ask(x,{security:'go',par}).map(take));})(),exit:exit(b,s),
   ...(t===terms?{study:{...studied(costs,more=>({...tally(sweepIssues(c,assets=>bank(assets,more))),base:inShort(agreeIssue(c,bank(Number(ISSUES.assets[1]),more),base))})),
    cases:ISSUES.tickets.flatMap(ticket=>ISSUES.spreads.map(spread=>{const {z,bands}=agreeIssue(c,bank(Number(ISSUES.assets[1]),0),{...base,ticket,spread});return {ticket,spread,contribution:Math.round(z.unit.contribution),available:z.available,first:z.first,breakEven:z.breakEven,atOffer:z.atOffer,payback:z.sustained,hiring:z.stepped.crossings,...{annual:bands.annual,months:bands.months}};}))}}:{})};
 });
}
