import {bankConfig,type BusinessTerms,type ProgramAction} from '@denovo/config';
import type {GameState} from '../src/index';
import {engine,opening as install,play,sign,desk,row} from './ndfi';
export {engine,play,sign,desk,row};
export const terms:BusinessTerms={line:'baas_sponsor',route:{mode:'build',platformCents:1000000,rampMonths:3,producers:1},
 platform:{accepted:true,reconciler:true,heightened:true,maximum:4}};
export function opening(t=terms,retain=true){return install(t,retain);}
export const bid=(id:number):ProgramAction=>({id,action:'bid',fee:bankConfig.baas.fees.standard,share:bankConfig.baas.share,
 reviewed:true,records:true,agency:true,linked:0});
export function order(s:GameState,program:ProgramAction,id=1,digital=0){
 const d=s.entityBooks?.services?.desks.find(d=>d.id===id);
 if(!d)throw Error('Missing desk');
 sign(s,{service:{month:s.meta.monthIndex,lines:[{id,program,policy:d.policy,digital}]}});
}
export function installed(line:string,retain=true,duration=36){
 const s=opening({...terms,line},retain);
 const journal=entriesBetween(s.bank.ledger,11,11).slice();
 for(let i=0;i<duration;i++){
   const x=row(s)?.program?.book;
   const renewal=x?.programs.find(p=>p.end===s.meta.monthIndex&&!p.held&&!p.leaving);
   if(s.businesses.cases[0]?.status==='effective'){
     if(renewal)order(s,{action:'renew',reviewed:true,id:renewal.id,fee:125,share:0.25});
     else if(x?.offer&&x.offer.expires>s.meta.monthIndex)order(s,bid(x.offer.id),1,45000);
   }
   play(s);
   journal.push(...entriesBetween(s.bank.ledger,s.meta.monthIndex-1,s.meta.monthIndex-1));
 }
 return {s,journal};
}

import {worksheet} from './baas-study';
import {allocate,unpack,revenue} from '../src/businesses/profit';
import {entriesBetween} from '../src/accounting/ledger';
import {leafOf} from '../src/accounting/coa';
import {closingMatch} from '../src/businesses/transfer';
import {interchangePerPurchase} from '../src/bank/fees';

export function evidence({s,journal}:ReturnType<typeof installed>){
 const line=need(s.businesses.cases[0]).terms.line,c=engine.catalog,d=need(desk(s)),hsa=line==='hsa_custodian';
 const product=hsa?'hsa':'baas_program', cash=leafOf(c.chart,c.roles.cash);
 const account=(month:number,desk:boolean,code:number)=>journal.filter(e=>e.period===month).flatMap(e=>e.lines)
  .reduce((n,l)=>n+(l.account===code&&(desk?l.dims?.line==='business.1':l.dims?.product===product)?l.amount:0),0);
 const setup=-account(d.paid,true,cash);
 if(setup!==1000000)throw Error('Unfunded platform');
 let balance=0,external=-setup,peak=setup;
 const cumulative=[-setup,-setup];
 const methods=['revenue','rwa'] as const;
 const months=d.history.map(h=>{
   const x=need(h.program),m=h.month;
   const rows=x.book.programs;
   const active=rows.reduce((v,p)=>v+p.active,0);
   const principal=rows.reduce((v,p)=>v+p.funded*({wallet:50000,prepaid:20000,payroll:75000,hsa:200000})[p.kind],0);
   const fees=rows.reduce((v,p)=>v+p.fee*p.active,0);
   const distribution=rows.reduce((v,p)=>v+Math.round(p.fee*p.active*p.share),0);
   const monitor=Math.round((150000*Number(x.input.bid?.action==='bid'||x.input.bid?.action==='renew')+
     h.stock*37.5)*h.prices);
   const direct=h.payroll+h.fixed+h.severance+h.termination+h.step+h.unitCost+monitor+x.network+x.fraud+distribution+x.input.digital;
   const result=account(m,true,cash);
   const principalChange=account(m,false,cash)+x.paidInterest;
   balance+=principalChange;
   if(principal!==balance||balance!==x.balance||x.active!==active||fees!==x.fees||x.monitoring!==monitor||
     distribution!==x.distribution||principalChange!==x.loads-x.payments-x.redemptions-x.withdrawn||
     account(m,true,leafOf(c.chart,'7190'))!==-fees||account(m,true,leafOf(c.chart,'7120'))!==-x.interchange||
     account(m,false,leafOf(c.chart,hsa?'2130':'2110'))!==-principalChange||
     account(m,false,leafOf(c.chart,'5120'))!==x.interest||result!==fees+x.interchange-direct-h.shared)
      throw Error('Unreconciled program installation '+m);
   external+=result-x.paidInterest;
   peak=Math.max(peak,-external);
   const contributions=methods.map((method,i)=>{
     const facts=unpack(c,need(s.management.history[m]));
     const units=facts.filter(f=>f.entity===1&&!['shared','tax','legacy'].includes(f.line));
     const costs:Record<string,number>={};
     for(const pool of facts){
       const k=pool.driver;
       if(!k)continue;
       const weights=units.map(f=>k==='overhead'?method==='rwa'?f.rwa:Math.max(0,revenue(f)):f[k]);
       const sum=weights.reduce((a,b)=>a+b,0);
       if(!sum)continue;
       let used=0,prior=0;
       weights.forEach((weight,j)=>{
         used+=weight;
         const target=Math.sign(pool.noninterestExpense)*Math.round(Math.abs(pool.noninterestExpense)*(used/sum));
         if(units[j]?.line===line)costs[k]=(costs[k]??0)+target-prior;
         prior=target;
       });
     }
     const selected=allocate(facts,method).filter(r=>r.line===line&&r.entity===1);
     const applied=selected.reduce((v,r)=>v+r.allocated+r.overhead,0),ftp=selected.reduce((v,r)=>v+r.ftp,0);
     const pretax=fees+x.interchange-direct-x.interest-applied+ftp;
     if(Object.values(costs).reduce((n,v)=>n+v,0)!==applied||pretax!==selected.reduce((v,r)=>v+r.pretax,0))throw Error('Allocation mismatch '+m);
     cumulative[i]=Number(cumulative[i])+pretax;
     return {method,costs,applied,ftp,pretax,cumulative:cumulative[i]};
   });
   return {m,registered:h.stock,active,principal,fees,distribution,monitor,media:x.input.digital-x.input.disclosure,disclosure:x.input.disclosure,redemptions:x.redemptions,
     withdrawal:x.withdrawn,principalChange,external,peak,direct,contributions,capacity:h.limit,room:h.room,
     cashGap:Math.max(0,-x.input.cash),capitalGap:Math.max(0,-x.input.leverage),blocked:x.input.stopped};
 });
 const summary=engine.businesses(s).cases[0]?.program;
 const x=need(summary?.statement),h=need(row(s));
 const study=summary?.methods.flatMap(r=>!r.model?[]:(hsa?['hsa'] as const:line==='prepaid_payroll'?['prepaid','payroll'] as const:['wallet','prepaid','payroll'] as const)
   .flatMap(kind=>worksheet(need(r.model),{kind,ftp:closingMatch(c,s).overnight-c.config.profit.optionDeposit,
    rate:hsa?Number(s.bank.deposits.rate[c.deposits.findIndex(p=>p.id===product)]):0,growth:h.growth,
    utilization:h.policy.utilization,share:0.25,interchange:interchangePerPurchase(c,s.bank.fees.covered,h.prices)*100,
    heightened:true,live:x}).map(curve=>({method:r.method,...curve}))));
 const reports=methods.flatMap(method=>(['month','quarter','ytd','trailing'] as const).map(span=>{
   const result=engine.profitability(s,{span,method});
   return {span,method,from:result.from,to:result.to,peer:result.peer,line:result.health.find(r=>r.name===line),totals:result.totals};
 }));
 return {line,setup,months,study,reports,history:d.history,events:s.businesses.events};
}
function need<T>(v:T|null|undefined){
 if(v===null||v===undefined)throw Error('Missing installation evidence');
 return v;
}
export function example(){
 const lines=["baas_sponsor","prepaid_payroll","hsa_custodian"];
 return {operating:[...lines,"baas_sponsor"].map((line,i)=>evidence(installed(line,i!==3,32)).study),bands:bankConfig.baas.bands,installations:['baas_sponsor','prepaid_payroll','hsa_custodian'].map(line=>evidence(installed(line))),
   automatic:evidence(installed('baas_sponsor',false)),competing:competing()};
}

// Two funded mandates, one constrained bank. Deliberately continue an
// existing run while a sponsor asks for its entire program back.
export function competing(){
 const s=opening();
 for(let m=12;m<=36;m++){
   if(m===12)sign(s,{business:{month:m,id:2,action:'launch',terms:{
     ...terms,line:'hsa_custodian',route:{mode:'partner',counterparty:'administrator',bankShare:0.7,setupCents:10000}
   }}});
   const target=s.businesses.cases.find(b=>b.id>1&&b.status==='effective');
   const desks=need(s.entityBooks?.services?.desks);
   if(target&&!desks.some(d=>d.id===target.id))
     sign(s,{entityOrders:[{month:m,id:target.id,action:'commit',amount:10000}]});
   for(const d of desks){
     const x=d.history.at(-1)?.program;
     const renewal=x?.book.programs.find(p=>p.end===m&&!p.held&&!p.leaving);
     if(renewal)order(s,{id:renewal.id,action:"renew",reviewed:true,fee:125,share:0.25},d.id,45000);
     else
     if(x?.book.offer&&x.book.offer.expires>m&&x.book.programs.length<3)
       order(s,bid(x.book.offer.id),d.id,45000);
   }
   play(s);
 }
 const statements=()=>need(s.entityBooks?.services?.desks).map(d=>need(d.history.at(-1)?.program));
 const before=statements(),p=need(before[0]?.book.programs.find(p=>p.balance&&!p.leaving));
 Object.assign(s.runs.player,{months:1,score:bankConfig.runs.score.watch+1,severity:0.6});
 order(s,{action:'withdrawal',id:p.id});
 play(s);
 const after=statements(),flight=after.reduce((v,x)=>v+x.fled,0);
 if(after.length!==2||!flight||s.runs.player.fled<flight||after.some((x,i)=>!x.fled||x.won||
    x.balance+x.withdrawn!==before[i]?.balance)||after[0]?.book.programs.some(v=>v.id===p.id))
   throw Error(JSON.stringify({flight,total:s.runs.player.fled,before:before.map(x=>x.balance),after:after.map(x=>[x.fled,x.won,x.balance,x.withdrawn]),cases:s.businesses.cases.map(b=>b.status)}));
 engine.load(engine.save(s));
 return {before,after,flight,total:s.runs.player.fled,events:s.businesses.events};
}
