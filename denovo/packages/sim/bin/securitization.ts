import type {BusinessTerms,PoolOrder} from '@denovo/config';
import {engine,play,setup,sign} from './servicing';
import {inventory} from '../src/businesses/trust-inventory';
import type {GameState} from '../src/index';
export const arranger={trustee:'trustee',rater:'rater',accepted:true,expires:180,servicer:'vendor',approved:true};
export const route={mode:'build',producers:1,rampMonths:2,platformCents:1000000} as const;
export function openDesk(terms:BusinessTerms={line:'securitization',arranger,route}){
 const s=engine.newGame(setup);
 play(s);
 sign(s,{business:{month:1,id:1,action:'launch',terms}});
 play(s,9);
 if(s.businesses.cases[0]?.status==='expired')sign(s,{business:{month:10,id:1,action:'renew'}});
 play(s);
 if(terms.line==='securitizationOffice'){
  sign(s,{entityOrders:[{id:1,action:'capitalize',month:11,amount:100000000}]});play(s);
 }
 sign(s,{entityOrders:[{id:1,action:'commit',month:s.meta.monthIndex,amount:route.platformCents}]});
 play(s,6);
 return s;
}
export function ticket(s:GameState,product='auto_direct'):PoolOrder{
 const {lots}=inventory(engine.catalog,s,product);
 const picks=lots.filter(x=>x.eligible>1000&&x.tier<=1).map(({tier,vintage,eligible})=>({tier,vintage,amount:Math.floor(eligible/3)}));
 return {product,picks,senior:.75,mezzanine:.15,retain:.05,limit:.15,isolated:true,exchange:true,control:false,fundInstead:false,
  bid:100000000000,trustee:'trustee',rating:'A',servicing:product.startsWith('res_')?'released':'retained'};
}
export function issue(s:GameState,o:PoolOrder){
 sign(s,{securitization:{id:1,month:s.meta.monthIndex,issue:o}});
 play(s);
 return need(need(need(need(s.entityBooks).trusts)[0]).history.at(-1));
}

import {classes} from '@denovo/config';
import {economics} from '../src/businesses/abs-economics';
import {pools} from '../src/businesses/trust-pool';
import {trustCash} from '../src/businesses/securitization';
import {leafOf} from '../src/accounting/coa';
import {fundingMix} from '../src/bank/liquidity';
import {collateralPosition} from '../src/bank/pledging';
export function example(){
 const s=openDesk(),c=engine.catalog,q=c.config.securitization;
 const desk=need(s.entityBooks?.trusts?.[0]);
 const prior=need(desk.history.at(-1));
 const mix=fundingMix(c,s.bank,s.rates,collateralPosition(c,s.bank,s.rates));
 const funds=trustCash(c,s,s.settings.minimumCashShareOfDeposits);
 const cash=Math.max(0,Math.floor(Math.min(funds.cash-funds.reserved,mix.liquidAssets-mix.totalAssets*s.settings.liquidityLimits.liquidity)));
 const capital=Math.max(0,need(s.bank.capital).cet1-Math.ceil(need(s.bank.capital).riskWeightedAssets*q.study.capital));
 const studies=(['revenue','rwa'] as const).map(method=>{
  const f=need(engine.profitability(s,{method,span:'month'}).health.find(x=>x.name==='securitization'));
  return {method,curves:classes.flatMap(kind=>{
   const collateral=Math.max(...Object.keys(pools).filter(x=>pools[x]===kind).map(id=>{
    const {lots,free}=inventory(c,s,id);
    const strong=lots.filter(x=>x.tier<q.tiers-1).reduce((n,x)=>n+x.eligible,0);
    return Math.min(free,Math.floor(strong/(1-q.weakShare)),lots.reduce((n,x)=>n+x.eligible,0));
   }));
   const r={cash,capital,collateral,setup:route.platformCents,physical:prior.physical,policy:prior.capacity,shared:f.allocated+f.overhead};
   return q.study.coupon.flatMap(rate=>[1,q.stress].map(stress=>economics(q,kind,rate,stress,r)));
  })};
 });
 const sale=issue(s,ticket(s));
 const debt=issue(s,{...ticket(s),isolated:false,fundInstead:true});
 const failure=issue(s,{...ticket(s),bid:1});
 play(s,2);
 const reports=(['revenue','rwa'] as const).flatMap(method=>(['month','quarter','ytd','trailing'] as const).map(span=>{
  const p=engine.profitability(s,{method,span});
  return {span,method,line:p.health.find(x=>x.name==='securitization'),totals:p.totals,peer:p.peer};
 }));
 const journal=s.bank.ledger.journal.filter(x=>x.lines.some(l=>l.dims?.line==='business.1')).map(x=>({
  m:x.period,source:x.source,lines:x.lines.map(l=>[c.chart.leaves[l.account]?.code,l.amount])}));
 const closes=s.bank.ledger.periods.slice(-5).map(r=>({month:r.period,notes:r.closing[leafOf(c.chart,'1340')],
  debt:r.closing[leafOf(c.chart,'2235')],income:-Number(r.activity[leafOf(c.chart,'7185')]),net:r.netIncome}));
 const latest=s.entityBooks?.trusts?.[0]?.history.at(-1);
 sign(s,{business:{action:'runoff',id:1,month:s.meta.monthIndex}});
 play(s,65);
 engine.load(engine.save(s));
 return {equipment:[equipmentFunding(false),equipmentFunding(true)],sale,debt,failure,journal,closes,reports,latest,discharge:s.entityBooks?.trusts?.[0]?.completed,studies};
}
function need<T>(x:T|null|undefined){if(x===null||x===undefined)throw Error("Missing trust evidence");return x;}

import {engine as leasing,openLease} from './equipment';
export const reserves={modes:{securities:'manual',funding:'manual'},spareCash:'reserves',securitiesPolicy:{targetCashShareOfAssets:.25}} as const;
export function equipmentFunding(keepCash:boolean){
 const s=openLease(undefined,keepCash?reserves:undefined);
 const advance=(months:number)=>leasing.advance(s,{target:{months},stopOn:[]});
 const send=(p:Parameters<typeof leasing.submitDecisions>[1])=>{
  if(!leasing.submitDecisions(s,p).ok)throw Error('Lease issue instruction refused');
 };

 advance(1);
 const terms={line:'securitization',arranger,route:{mode:'partner',bankShare:.8,setupCents:1000000,counterparty:'firm'}} as const;
 send({business:{month:s.meta.monthIndex,id:2,action:'launch',terms}});
 advance(7);
 send({entityOrders:[{id:2,action:'commit',month:s.meta.monthIndex,amount:1000000}]});
 advance(7);
 const product='equipment_lease';
 const picks=inventory(leasing.catalog,s,product).lots.filter(x=>x.eligible>1000&&x.tier<2)
  .map(x=>({tier:x.tier,vintage:x.vintage,amount:Math.floor(x.eligible/4)})).slice(0,1);
 send({securitization:{month:s.meta.monthIndex,id:2,issue:{...ticket(s,product),picks}}});
 advance(1);
 const close=need(s.entityBooks?.trusts?.[0]?.history.at(-1));
 advance(3);
 leasing.load(leasing.save(s));
 return {keepCash,close,outstanding:s.bank.trustPositions};
}
