/**
 * Catalog 38 on invented banks (12 §3, row 38): a company that closes its bank's own home loans, with and without an
 * outside title insurer's policies, launched, funded and closed through the month runner. No shipped data, and no real company.
 */
import {bankConfig,type BankConfig,type BusinessTerms,type EntityOrder,type TitleCompanyMandate,type TitleCompanyPolicy} from '@denovo/config';
import type {EngineAssets,GameState} from '../src/index';
import {ledgerBalance} from '../src/bank/bank';
import {exposure} from '../src/businesses/powers';
import {resultOf} from '../src/businesses/title-company';
import {need} from './capital-markets';
import {bankBench} from './investment-bank';
import {setup} from './servicing';

export {need};
export const mandate:TitleCompanyMandate={state:'CA',expires:240,insurer:'Outside title insurer 1',accepted:true};
const alone:TitleCompanyMandate={state:'CA',expires:240,accepted:true};
export const route={mode:'build',producers:3,platformCents:7500000,rampMonths:2} as const;
export const partner={mode:'partner',counterparty:'closer',bankShare:.4,setupCents:2000000} as const;
export const liftout={mode:'liftout',producers:2,rampMonths:1,signingCents:4000000,guaranteesCents:4000000,portableClients:0,disputeRisk:0,attrition:.2} as const;
export const buy={mode:'buy',seller:'seller',priceCents:100000000,incomingBookCents:50000000,integrationCents:10000000,integrationRisk:.2} as const;
/** Policies and closings, for a financial holding company; closings alone, for any. */
export const sells:BusinessTerms={line:'title',titleCompany:mandate,route};
export const closes:BusinessTerms={line:'settlement',titleCompany:alone,route};

export const desk=(s:GameState,i=0)=>need(s.entityBooks?.titleCompanies?.[i]);
export const last=(s:GameState,i=0)=>need(desk(s,i).history.at(-1));
export const child=(s:GameState,i=0)=>need(s.entityBooks?.children.find(x=>x.scope===desk(s,i).id));
export const line=(s:GameState,id=0)=>need(id?s.businesses.cases.find(x=>x.id===id):s.businesses.cases.findLast(x=>x.terms.titleCompany));

/** A holding company with money of its own beside a bank whose applications for home loans a test can multiply. */
export function titleBench(config:BankConfig=bankConfig,moving=false,assets?:EngineAssets){
 const b=bankBench(config,moving,assets),{engine,sign}=b,c=engine.catalog;
 /** Nothing the examiners find is in the way unless a test says so. */
 const calm=(s:GameState)=>{s.compliance.strength.fill(.95);s.supervision.nextExam=900;s.supervision.reportDue=-1;s.incidents.tail=0;};
 const play=(s:GameState,months=1)=>{for(let i=0;i<months;i++){calm(s);b.play(s);}return s;};
 const fund=(s:GameState,action:EntityOrder['action'],amount:number,id=line(s).id)=>({entityOrders:[{id,month:s.meta.monthIndex,action,amount}]});
 const act=(s:GameState,action:'renew'|'restart'|'runoff'|'cancel',id=line(s).id)=>({business:{id,month:s.meta.monthIndex,action}});
 const launch=(s:GameState,t:BusinessTerms=sells)=>({business:{id:s.businesses.next,month:s.meta.monthIndex,action:'launch' as const,terms:t}});
 const convert=(s:GameState,id=line(s).id)=>({business:{id,month:s.meta.monthIndex,action:'convert' as const,counterparty:'closer',bankShare:.4,setupCents:2000000}});
 const policy=(s:GameState,p:Partial<TitleCompanyPolicy>)=>({titleCompany:{id:desk(s).id,month:s.meta.monthIndex,policy:{...desk(s).policy,...p}}});
 const license=(s:GameState,state:string)=>({titleCompany:{id:desk(s).id,month:s.meta.monthIndex,license:state}});
 const allowed=(s:GameState,p:Parameters<typeof engine.submitDecisions>[1])=>engine.submitDecisions({...s},p).ok;
 /** Waits for the last case to be in force, asking the board again where its word has run out. */
 function clear(s:GameState){
  const from=s.meta.monthIndex,now=()=>need(s.businesses.cases.at(-1)).status;
  while(now()!=='effective'){
   if(s.meta.monthIndex>from+30||['refused','cancelled'].includes(now()))throw Error('Never effective: '+now());
   if(now()==='expired')sign(s,act(s,'renew',need(s.businesses.cases.at(-1)).id));
   play(s);
  }
  return s;
 }
 function licensed(t:BusinessTerms=sells,seed=setup.seed){const s=b.opening(t.line==='title',seed);sign(s,launch(s,t));play(s);return clear(s);}
 function open(t:BusinessTerms=sells,capital=60000000,seed=setup.seed){
  const s=licensed(t,seed);
  sign(s,{...fund(s,'capitalize',capital),modes:{staffing:'manual'}});play(s);
  sign(s,fund(s,'commit',exposure(t.route)));play(s);
  if(!s.entityBooks?.titleCompanies)throw Error(JSON.stringify(s.businesses.events.at(-1)));
  return s;
 }
 function working(t:BusinessTerms=sells,capital?:number,seed=setup.seed){return play(open(t,capital,seed),5);}
 const balance=(l:Parameters<typeof ledgerBalance>[1],code:string)=>ledgerBalance(c,l,code);
 return {...b,c,calm,play,clear,fund,act,launch,convert,policy,license,allowed,licensed,open,working,balance};
}
/** A bank with ten times the applications for home loans, the lenders to close them, and a buyer for every one: its cash lasts. */
export const busy:BankConfig={...bankConfig,
 standin:{...bankConfig.standin,loans:{...bankConfig.standin.loans,annualDemandShareOfDeposits:{...bankConfig.standin.loans.annualDemandShareOfDeposits,res_1st_fixed30:1}}},
 staffing:{...bankConfig.staffing,lenders:{...bankConfig.staffing.lenders,closesPerMonth:{...bankConfig.staffing.lenders.closesPerMonth,residential:40000000}}}};
export const selling={modes:{mortgageSales:'manual',staffing:'manual'},loanSales:{mortgageShare:{res_1st_fixed30:1}}} as const;
/** The same bench on that bank, selling what it makes. */
export function busyBench(config:BankConfig=busy,moving=false,assets?:EngineAssets){
 const b=titleBench(config,moving,assets);
 function start(t:BusinessTerms=sells,capital=60000000,months=0,seed=setup.seed){const s=b.open(t,capital,seed);b.sign(s,selling);return b.play(s,months);}
 return {...b,start};
}
export const rowOf=(h:ReturnType<typeof last>)=>({month:h.month,opened:h.opened,elsewhere:h.outside,closed:h.closed,cancelled:h.cancelled,open:h.open,closers:h.seats,fees:h.fees,premium:h.premium,commission:h.commission,toInsurer:h.held,mistakes:h.incurred,insurers:h.insured,paidOnMistakes:h.claimsPaid,cost:h.cost,unpaid:h.unpaid,result:resultOf(h),...(h.reason?{reason:h.reason}:{})});
