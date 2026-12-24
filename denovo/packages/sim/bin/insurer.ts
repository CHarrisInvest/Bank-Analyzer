/**
 * Catalog 31 on invented banks (12 §4.5): an insurer owned by a financial holding company, formed,
 * licensed and funded through the month runner. No shipped data, and no real company.
 */
import {bankConfig,type BankConfig,type BusinessTerms,type EntityOrder,type InsurerMandate,type InsurerPolicy} from '@denovo/config';
import type {EngineAssets,GameState} from '../src/index';
import {ledgerBalance} from '../src/bank/bank';
import {standingOf} from '../src/businesses/insurer-capital';
import {exposure} from '../src/businesses/powers';
import {need} from './capital-markets';
import {bankBench} from './investment-bank';
import {setup} from './servicing';

export const mandate:InsurerMandate={company:'Example Insurance',state:'CA',actuary:true,expires:240,accepted:true};
export const route={mode:'build',producers:1,platformCents:50000000,rampMonths:6} as const;
export const partner={mode:'partner',counterparty:'lead',bankShare:.4,setupCents:10000000} as const;
export const liftout={mode:'liftout',producers:1,rampMonths:3,signingCents:20000000,guaranteesCents:20000000,portableClients:400,disputeRisk:.1,attrition:.2} as const;
export const buy={mode:'buy',seller:'seller',priceCents:300000000,incomingBookCents:200000000,integrationCents:20000000,integrationRisk:.2} as const;
export const terms:BusinessTerms={line:'insurer',insurer:mandate,route};
export const house:InsurerPolicy={mode:'manual',review:true,margin:2};

export const desk=(s:GameState,i=0)=>need(s.entityBooks?.insurers?.[i]);
export const last=(s:GameState,i=0)=>need(desk(s,i).history.at(-1));
export const child=(s:GameState,i=0)=>need(s.entityBooks?.children.find(x=>x.scope===desk(s,i).id));
/** The latest case of the line. */
export const line=(s:GameState,id=0)=>need(id?s.businesses.cases.find(x=>x.id===id):s.businesses.cases.findLast(x=>x.terms.insurer));

/** A holding company with an election as a financial holding company and money of its own, on the bench of the group's other lines. */
export function insurerBench(config:BankConfig=bankConfig,assets?:EngineAssets){
 const b=bankBench(config,!!assets,assets),{engine,play,sign}=b,c=engine.catalog;
 const fund=(s:GameState,action:EntityOrder['action'],amount:number,id=line(s).id)=>({entityOrders:[{id,month:s.meta.monthIndex,action,amount}]});
 const act=(s:GameState,action:'renew'|'restart'|'runoff'|'cancel',id=line(s).id)=>({business:{id,month:s.meta.monthIndex,action}});
 const launch=(s:GameState,t:BusinessTerms=terms)=>({business:{id:s.businesses.next,month:s.meta.monthIndex,action:'launch' as const,terms:t}});
 const policy=(s:GameState,p:Partial<InsurerPolicy>)=>({insurer:{id:desk(s).id,month:s.meta.monthIndex,policy:{...desk(s).policy,...p}}});
 const allowed=(s:GameState,p:Parameters<typeof engine.submitDecisions>[1])=>engine.submitDecisions({...s},p).ok;
 /** Licensed and in force, with no company behind it yet. */
 function licensed(t:BusinessTerms=terms,seed=setup.seed){
  const s=b.opening(true,seed);
  sign(s,launch(s,t));play(s);
  return b.clear(s);
 }
 /** Formed on `capital` and set up the month after. */
 function open(t:BusinessTerms=terms,capital=800000000,seed=setup.seed){
  const s=licensed(t,seed);
  sign(s,fund(s,'capitalize',capital));play(s);
  sign(s,fund(s,'commit',exposure(t.route)));play(s);
  if(desk(s).paid===undefined)throw Error(JSON.stringify(s.businesses.events.at(-1)));
  return s;
 }
 function working(t:BusinessTerms=terms,capital?:number,seed=setup.seed){
  const s=open(t,capital,seed);
  play(s,5);
  return s;
 }
 const standing=(s:GameState,id=desk(s).id)=>need(standingOf(c,s.entityBooks,id));
 const balance=(l:Parameters<typeof ledgerBalance>[1],code:string)=>ledgerBalance(c,l,code);
 return {...b,c,fund,act,launch,policy,allowed,licensed,open,working,standing,balance};
}

const rowOf=(h:ReturnType<typeof last>)=>({month:h.month,officers:h.officers,teams:h.seats,payroll:h.payroll,cost:h.cost,unpaid:h.unpaid,...(h.reason?{reason:h.reason}:{})});
/** Its license and launch, the months of its people alone, the group's capital with it, a fall under its minimum and the way back, and its end with the money sent home. */
export function example(){
 const b=insurerBench(),s=b.open(),c=line(s),events:string[]=[];
 const view=()=>{const {surplus,required,excess,level}=b.standing(s);return {month:s.meta.monthIndex-1,surplus,required,excess,level,status:line(s).status};};
 const opened=view(),steps=[];
 b.play(s,3);
 const capital=need(s.organization.parent?.review).capital,bank=need(s.bank.capital);
 const group={insurance:capital.insurance,cet1:capital.cet1,tier2:capital.tier2,totalCapital:capital.totalCapital,bankCet1:bank.cet1};
 while(line(s).status==='effective')b.play(s);
 steps.push(view());
 const short=0-b.standing(s).excess;
 b.sign(s,b.fund(s,'capitalize',short+300000000));b.play(s);steps.push(view());
 b.sign(s,b.act(s,'restart'));b.play(s);steps.push(view());
 b.sign(s,b.act(s,'runoff'));
 while(desk(s).completed===undefined)b.play(s);
 const ceiling=need(b.engine.businesses(s).cases.at(-1)?.entity).distributionCeiling;
 b.sign(s,b.fund(s,'distribute',ceiling));b.play(s);
 for(const e of s.businesses.events)if(e.id===c.id)events.push(e.month+': '+e.message);
 return {line:c.terms.line,filed:c.filed,reviews:c.reviews.map(r=>({kind:r.kind,due:r.due,cost:r.cost})),effective:c.effective,formed:child(s).since,setUp:desk(s).paid,opened,group,standing:steps,
  months:desk(s).history.map(rowOf),exit:{from:desk(s).exit,completed:desk(s).completed,returned:ceiling,left:b.balance(child(s).ledger,'1120')},events};
}
