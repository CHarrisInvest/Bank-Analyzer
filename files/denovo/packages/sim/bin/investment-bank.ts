/**
 * Catalog 32 on invented banks (12 §4.6): the broker-dealer of a financial holding company, opened
 * through the month runner, with a client of each kind. No shipped data, and no real company.
 */
import {bankConfig,CRA_RATINGS,type BankConfig,type BankerMandate,type BusinessTerms,type UnderwriterOrder,type UnderwriterPolicy} from '@denovo/config';
import type {GameState} from '../src/index';
import type {Mandate} from '../src/businesses/capital-markets-book';
import {exposure} from '../src/businesses/powers';
import {bench,desk,last,need} from './capital-markets';
import {setup} from './servicing';

export const mandate:BankerMandate={clearing:'Example clearing',principal:true,sec:true,sipc:true,accepted:true,approved:true,expires:240};
export const route={mode:'build',producers:1,platformCents:50000000,rampMonths:2} as const;
export const partner={mode:'partner',counterparty:'lead',bankShare:.4,setupCents:10000000} as const;
export const terms:BusinessTerms={line:'investmentBank',underwriter:mandate,route};
export const bounds:UnderwriterPolicy={mode:'policy',review:true,utilization:1,commitment:2000000000,inventory:3000000000,spread:0,revenue:false,equity:true,services:true,override:false};

/** A holding company with money of its own, an election as a financial holding company and a broker-dealer it owns. */
export function bankBench(config:BankConfig=bankConfig,moving=false){
 const b=bench(config,moving),{engine,play,sign}=b;
 const order=(s:GameState,action:'capitalize'|'commit'|'advance'|'distribute',amount:number)=>
  ({entityOrders:[{id:need(s.businesses.cases.at(-1)).id,month:s.meta.monthIndex,action,amount}]});
 /** Examiners and the CRA find nothing wrong, for as long as a test does not say otherwise. */
 function rated(s:GameState){
  s.supervision.ratings.fill(1);
  s.cra.ratings[0]=CRA_RATINGS.indexOf('outstanding')+1;
  s.supervision.nextExam=400;s.supervision.reportDue=-1;
  return s;
 }
 function opening(fhc=true,seed=setup.seed){
  const s=b.opening(true,seed),price=need(engine.common(s).prices.find(p=>p.action==='placement')?.quote).price;
  sign(s,{common:{action:'placement',authorized:true,issuer:2,shares:45000000,price,minimum:1,settle:s.meta.monthIndex+2}});
  play(s,4);
  rated(s);
  if(fhc){sign(s,{filings:{fhc:true}});play(s,2);}
  return s;
 }
 function launch(t:BusinessTerms=terms,seed=setup.seed){
  const s=opening(true,seed);
  sign(s,{business:{id:s.businesses.next,month:s.meta.monthIndex,action:'launch',terms:t}});
  play(s);
  return s;
 }
 /** The board lets a tenth of the group's equity go in at a time, so the subsidiary is funded over four months before its desk is paid for. */
 function open(t:BusinessTerms=terms,capital=800000000,seed=setup.seed,times=4){
  const s=b.clear(launch(t,seed));
  for(let i=0;i<times;i++){sign(s,order(s,'capitalize',capital));play(s);}
  sign(s,order(s,'commit',exposure(t.route)));play(s);
  if(!s.entityBooks?.underwriters)throw Error(JSON.stringify(s.businesses.events.at(-1)));
  return s;
 }
 function working(t:BusinessTerms=terms,capital?:number,seed=setup.seed,times?:number){
  const s=open(t,capital,seed,times);
  play(s,5);
  return s;
 }
 return {...b,rated,order,opening,launch,open,working};
}
const FLOW={corporate:{par:600000000,months:120,spread:.01},equity:{par:600000000,months:0,spread:.06},placement:{par:3000000000,months:120,spread:.015},company:{par:2500000000,months:6,spread:.026}};
/** Clients of the flow's own sizes for the coming month, numbered as the market would number them. */
export function ask(s:GameState,...xs:(Partial<Mandate>&{ask:keyof typeof FLOW})[]){
 last(s).offers=xs.map(({ask:key,...x},i)=>({issuer:s.meta.monthIndex*1000+i+1,kind:key==='placement'?'placement':key==='company'?'advice':'underwriting',
  security:key==='placement'?'corporate':key,qualified:false,...FLOW[key],...x}));
 return last(s).offers;
}
export const take=(x:Mandate)=>({issuer:x.issuer,kind:x.kind,security:x.security,par:x.par,spread:x.spread,approved:true as const});
export const order=(s:GameState,o:Omit<UnderwriterOrder,'id'|'month'>)=>({underwriting:{id:desk(s).id,month:s.meta.monthIndex,...o}});

/** A mandate of each kind signed in one month and followed to its end, then two years of the market inside set bounds. */
export function example(){
 const b=bankBench(bankConfig,true),s=b.working();
 const signed=b.send(s,{takes:ask(s,{ask:'corporate'},{ask:'equity'},{ask:'placement'},{ask:'company'}).map(take)});
 b.sign(s,order(s,{policy:bounds}));
 b.play(s,24);
 const rows=desk(s).history.slice(-24),report=b.engine.profitability(s,{method:'revenue',span:'trailing'}),view=need(b.engine.businesses(s).cases[0]?.banking);
 return [{line:terms.line,capital:need(s.bank.capital).cet1Ratio,signed:{deals:signed.deals,placed:signed.placed,inventory:signed.inventory,engagements:signed.engagements,fee:signed.fee,trading:signed.trading},
  months:rows.map(h=>({month:h.month,busy:Number(h.busy.toFixed(3)),asked:h.offers.length,closed:h.placed.length,bought:h.bought,fee:h.fee,agency:h.agency,advised:h.advised,trading:h.trading,interest:h.interest,inventory:h.inventory,inHand:h.engagements?.length,cost:h.cost+h.execution+h.payout,reason:h.evidence.reason})),
  health:report.health.find(x=>x.name===terms.line),netCapital:view.netCapital,ownCapital:view.capital}];
}
