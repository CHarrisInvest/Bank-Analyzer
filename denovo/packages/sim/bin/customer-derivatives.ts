import {bankConfig,type BusinessTerms,type SwapTicket} from '@denovo/config';
import {createEngine,type GameState,type DecisionPatch,money} from '../src/index';
import {inventory} from '../src/businesses/swap-book';
import {setup} from './servicing';

const l=bankConfig.standin.loans;
export const engine=createEngine({...bankConfig,standin:{...bankConfig.standin,loans:{...l,
 annualDemandShareOfDeposits:{...l.annualDemandShareOfDeposits,land_development:.05,ci_line:.06}}}},{checkInvariants:true});
export const play=(s:GameState,months=1)=>engine.advance(s,{target:{months},stopOn:[]});
export function sign(s:GameState,o:DecisionPatch){
 const r=engine.submitDecisions(s,o);
 if(!r.ok)throw Error(JSON.stringify([r,o,s.businesses.cases]));
}
export const swap={dealer:'clearing',accepted:true,approved:true,expires:180,isda:true,csa:true,netting:true,dealerLimit:100000000,reset:1} as const;
export const route={mode:'build',producers:1,platformCents:1000000,rampMonths:2} as const;
export function openDesk(terms:BusinessTerms={line:'customerSwaps',swap,route},scale?:number,seed=setup.seed){
 const s=engine.newGame({...setup,seed,...(scale?{surplus:money.fromDollars(scale-3e6)}:{})});
 sign(s,{modes:{securities:"manual",funding:"manual"},spareCash:"reserves",securitiesPolicy:{targetCashShareOfAssets:.25},loanOffered:{ci_line:true,land_development:true}});
 play(s);
 sign(s,{business:{month:1,id:1,action:'launch',terms}});
 play(s,9);
 if(s.businesses.cases[0]?.status==='expired')sign(s,{business:{month:10,id:1,action:'renew'}});
 play(s);
 if(terms.line==='swapOffice'){
  sign(s,{entityOrders:[{id:1,action:'capitalize',month:11,amount:100000000}]});play(s);
 }
 sign(s,{entityOrders:[{id:1,action:'commit',month:s.meta.monthIndex,amount:route.platformCents}]});
 play(s,6);
 return s;
}
export function tickets(s:GameState):SwapTicket[]{
 return inventory(engine.catalog,s).filter(x=>x.eligible&&x.left>1).sort((a,b)=>b.left-a.left).map(x=>({
  loan:x.loan,borrower:x.borrower,notional:Math.floor(x.owned*.8),months:x.left,creditLimit:1e7,
  approved:true,ecp:true,confirmed:true,isda:true,special:false,maxFee:.01,maxFixed:.20,dealer:swap.dealer,firm:true}));
}

import {study} from '../src/businesses/swap-economics';
import {leafOf} from '../src/accounting/coa';
import {dealerCall} from '../src/bank/liquidity';
import {shockedRates} from '../src/bank/rate-risk';
import {marks} from '../src/businesses/swap-book';
function need<T>(x:T|undefined|null){if(x===null||x===undefined)throw Error('Missing swap evidence');return x;}
function installation(assets:number){
 const s=openDesk(undefined,assets/100),ts=tickets(s);
 if(ts.length)sign(s,{swaps:{id:1,month:s.meta.monthIndex,tickets:ts}});
 play(s);
 const signed=need(s.entityBooks?.swaps?.[0]?.history.at(-1));
 const capital=need(s.bank.capital);
 const reports=(['revenue','rwa'] as const).map(method=>{
  const view=engine.profitability(s,{method,span:'month'});
  return {method,line:need(view.health.find(x=>x.name==='customerSwaps')),totals:view.totals};
 });
 sign(s,{business:{month:s.meta.monthIndex,id:1,action:'runoff'}});
 play(s,30);
 const desk=need(s.entityBooks?.swaps?.[0]);
 return {assets,capital:capital.cet1,actual:capital.totalAssets,signed,reports,discharge:desk.completed,
  peak:Math.max(...desk.history.map(h=>h.margin)),contribution:desk.history.reduce((n,h)=>n+h.revenue-h.cost,-route.platformCents)};
}
function incident(){
 const s=openDesk(),ts=tickets(s).slice(0,2);
 sign(s,{swaps:{month:17,id:1,tickets:ts}});play(s);
 // Invented near-certain event on a separate seeded path, never a player action.
 const stress=createEngine({...engine.catalog.config,swaps:{...bankConfig.swaps,dealerDefault:.99999999}},{checkInvariants:true});
 stress.advance(s,{target:{months:4},stopOn:[]});
 return s.entityBooks?.swaps?.[0]?.history.slice(-5);
}
export function example(){
 const s=openDesk(),c=engine.catalog,q=c.config.swaps,a=q.study;
 const desk=()=>need(s.entityBooks?.swaps?.[0]);
 const offered=tickets(s);
 sign(s,{swaps:{month:s.meta.monthIndex,id:1,tickets:offered.slice(0,3)}});
 play(s);
 const signed=need(desk().history.at(-1));
 const shocks=[-.04,-.02,0,.02,.04].map(shift=>{
  const r=shockedRates(c,s.rates,{id:'stress',label:'stress',kind:'parallel',shift});
  return {shift,marks:desk().book.pairs.map(x=>marks(c,r,signed.month,x))};
 });
 const call=dealerCall(c,s.bank,s.rates,.04);
 play(s,3);
 const journal=s.bank.ledger.journal.filter(x=>x.lines.some(l=>l.dims?.line==='business.1')).map(x=>({
  m:x.period,source:x.source,lines:x.lines.map(l=>[c.chart.leaves[l.account]?.code,l.amount])}));
 const closes=s.bank.ledger.periods.slice(-4).map(r=>({month:r.period,balances:['1345','2375','1645'].map(k=>r.closing[leafOf(c.chart,k)]),
  trading:-Number(r.activity[leafOf(c.chart,'7186')]),net:r.netIncome}));
 const reports=(['revenue','rwa'] as const).flatMap(method=>(['month','quarter','ytd','trailing'] as const).map(span=>{
  const p=engine.profitability(s,{method,span});
  return {span,method,line:need(p.health.find(x=>x.name==='customerSwaps')),totals:p.totals,peer:p.peer};
 }));
 const valuation=engine.businesses(s).cases[0]?.swaps?.valuation;
 const detail=(['entity','product','line'] as const).map(dimension=>{
  const v=engine.profitability(s,{dimension,span:'trailing'});
  return {dimension,totals:v.totals,rows:v.health.filter(x=>x.name.includes('business.1')||x.name==='customerSwaps')};
 });
 const studies=reports.filter(x=>x.span==='month').flatMap(({method,line})=>a.assets.map(assets=>{
  const resources={assets,cash:signed.tape.cash,capital:Math.max(0,need(s.bank.capital).cet1-
   Math.ceil(need(s.bank.capital).riskWeightedAssets*a.capital)),setup:route.platformCents,
   eligible:Math.floor(a.demand*assets),shared:line.allocated+line.overhead};
  const curves=a.tickets.flatMap(ticket=>a.fees.flatMap(fee=>a.costs.flatMap(ask=>a.staff.flatMap(staff=>
   [1,q.stress].map(stress=>study(c,resources,{staff,ticket,fee,ask,stress},signed.tape.rates))))));
  return {method,resources,curves};
 }));
 sign(s,{business:{action:'runoff',month:s.meta.monthIndex,id:1}});
 play(s,30);
 engine.load(engine.save(s));
 return {valuation,detail,installations:a.assets.map(installation),incident:incident(),offered,signed,shocks,call,journal,closes,reports,history:desk().history,discharge:desk().completed,studies};
}
