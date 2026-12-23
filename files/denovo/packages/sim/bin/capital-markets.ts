/**
 * Catalog 33 on invented banks (12 §4.6): a dealer department at the bank and a dealer subsidiary at
 * the holding company, each opened through the month runner. No shipped data and no real issuer.
 */
import {bankConfig,CRA_RATINGS,type BankConfig,type BusinessTerms,type UnderwriterOrder,type UnderwriterPolicy} from '@denovo/config';
import {createEngine,type DecisionPatch,type GameState} from '../src/index';
import {ledgerBalance} from '../src/bank/bank';
import type {Mandate} from '../src/businesses/capital-markets-book';
import {exposure} from '../src/businesses/powers';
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

export function bench(config:BankConfig=bankConfig,moving=false){
 const engine=createEngine(config,{...(moving?{assets:fixtureAssets()}:{}),checkInvariants:true});
 const play=(s:GameState,months=1)=>engine.advance(s,{target:{months},stopOn:[]});
 function sign(s:GameState,o:DecisionPatch){
  const r=engine.submitDecisions(s,o);
  if(!r.ok)throw Error(JSON.stringify([s.meta.monthIndex,o,r,s.businesses.cases.map(b=>[b.terms.line,b.status]),s.businesses.events.at(-1)]));
 }
 const send=(s:GameState,o:Omit<UnderwriterOrder,'id'|'month'>)=>{sign(s,{underwriting:{id:desk(s).id,month:s.meta.monthIndex,...o}});play(s);return last(s);};
 /** A bank that keeps a quarter of its assets in cash, with a holding company and an offering behind it where the line needs one. */
 function opening(parent=false,seed=setup.seed){
  const {rates,...rest}=setup;
  const s=engine.newGame({...rest,...(moving?{}:{rates}),seed,charter:'national'});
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

/** One line for each entity: a signed issue closed by hand figures, then two years of the market inside set bounds. */
export function example(){
 return [terms,company].map(t=>{
  const b=bench(bankConfig,true),s=b.working(t);
  // A subsidiary signs for a quarter of its own equity at most: a smaller issue.
  const [first]=ask(s,{security:'go',par:t===company?150000000:300000000});
  const signed=b.send(s,{takes:[take(need(first))]});
  b.sign(s,{underwriting:{id:desk(s).id,month:s.meta.monthIndex,policy:bounds}});
  b.play(s,24);
  const rows=desk(s).history.slice(-24);
  const report=b.engine.profitability(s,{method:'revenue',span:'trailing'});
  return {line:t.line,capital:need(s.bank.capital).cet1Ratio,signed:{deals:signed.deals,placed:signed.placed,inventory:signed.inventory,fee:signed.fee,trading:signed.trading},
   months:rows.map(h=>({month:h.month,busy:Number(h.busy.toFixed(3)),asked:h.offers.length,closed:h.placed.length,bought:h.bought,fee:h.fee,trading:h.trading,interest:h.interest,inventory:h.inventory,cost:h.cost+h.execution+h.payout,reason:h.evidence.reason})),
   health:report.health.find(x=>x.name===t.line),ownCapital:b.engine.businesses(s).cases[0]?.underwriting?.capital??null};
 });
}
