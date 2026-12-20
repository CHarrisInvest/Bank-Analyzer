import type {BankConfig,kinds} from '@denovo/config';
import {sweep,type Model} from './economics';
import type {ProgramClose} from './baas';

export interface ProgramQuote {
 kind:typeof kinds[number];ftp:number;rate:number;growth:number;utilization:number;
 share:number;interchange:number;heightened:boolean;live?:ProgramClose;
}
// Replacement cohort. Load principal is owed back in full. Neither
// matched funding credit nor the owners' principal pays installation.
export function programCurves(c:BankConfig,m:Model,v:ProgramQuote){
 const q=c.baas,t=c.service.pools.programs,card=c.fees.interchange,ticket=q.ticket[v.kind];
 const costPerItem=card.costPerPurchase*100*m.prices;
 const monitor=q.monitor*(v.heightened?q.workload:1);
 const fixed=m.fixed+(v.live?.input.digital??0);
 return (['discount','standard','premium'] as const).flatMap(price=>[false,true].map(stress=>{
   const cost=stress?c.profit.stressCost:1,demand=stress?c.profit.stressVolume:1;
   const months=c.profit.paybackMonths;
   function result(n:number,old=n){
     const funded=Math.floor(old*q.funded),balance=funded*ticket.balance;
     const active=Math.floor(funded*q.active*demand),items=active*ticket.purchases;
     const fees=active*q.fees[price], gross=fees+Math.round(items*v.interchange);
     const shared=gross-Math.round(fees*v.share);
     const receipts=shared-Math.round(shared*(1-m.share));
     const charges=Math.round(cost*(fixed+((n>=t.stepAt?t.step:0)+n*(monitor+t.each))*m.prices+items*costPerItem));
     const fraud=Math.round(Math.min(ticket.load*active,Math.round(items*card.averageTicket*100*m.prices))*card.fraudLossShare);
     const expense=charges+fraud+Math.round(balance*v.rate/12);
     return {balance,expense,cash:receipts-expense,pretax:receipts-expense+Math.round(balance*v.ftp/12)};
   }
   const curve=sweep(c.service,t,m,price,cost,months,demand,n=>result(n).pretax);
   const u=v.live?.input, pace=Math.floor(q.contacts*demand/(1+c.service.outsideWeight)*q.fees.standard/q.fees[price]);
   const willing=v.live?.book.programs.filter(p=>p.kind===v.kind&&p.ceiling>=q.fees[price]&&v.share>=p.minimum&&
     !p.held&&!p.leaving&&(!p.brokered||u?.permitted))??[];
   let registrations=0;
   for(let i=1;i<q.term;i++)registrations+=Math.min(v.growth,pace)-Math.ceil(registrations*q.churn);
   const limits={physical:curve.capacity,policy:Math.floor(curve.capacity*v.utilization),
     registrations,county:v.live?.tape.reduce((n,r)=>n+(willing.some(p=>p.id===r.id)?Math.floor(r.residual/ticket.balance):0),0)??0,
     deposits:Math.floor((u?.depositRoom??0)/ticket.balance),
     authority:!u||u.stopped||u.interrupted||!willing.length||!!u.rate?0:curve.capacity};
   const attainable=Math.min(...Object.values(limits));
   const paths=curve.cases.map(({volume})=>{
     let net=-m.upfront,cash=net,peak=m.upfront,trough=net,prior=0,capitalGap=0,lastLoss=0,cashLoss=0;
     let suspended:number|null=null;
     const changes=[];
     for(let i=1;i<=months;i++){
       const n=Math.min(volume,prior-Math.ceil(q.churn*prior)+Math.min(v.growth,pace),Math.floor(volume*i/Math.max(1,m.ramp)));
       const r=result(n,prior);
       const review=i%q.term===1?Math.round(q.review*m.prices):0;
       peak=Math.max(peak,r.expense+review-cash);
       capitalGap=Math.max(capitalGap,r.balance-(u?.leverage??0));
       if(suspended===null&&(peak>(u?.free??0)||capitalGap>0||n>attainable||(!attainable&&volume>0)))suspended=i;
       const before=net;
       net+=r.pretax-review;cash+=r.cash-review;
       trough=Math.min(trough,net);
       if((before<0)!==(net<0))changes.push({month:i,before,after:net});
       if(net<0)lastLoss=i;
       if(cash<0)cashLoss=i;
       prior=n;
     }
     const recovery=lastLoss<months?lastLoss+1:null;
     return {volume,changes,net,cash,peak,trough,suspended,capitalGap,cashGap:Math.max(0,peak-(u?.free??0)),
       recovery,funded:!suspended&&recovery&&cashLoss<months?Math.max(recovery,cashLoss+1):null};
   });
   return {...curve,kind:v.kind,limits,attainable,binding:Object.entries(limits).filter(([,n])=>n===attainable).map(([k])=>k),
     atLimit:result(attainable).pretax,atCapacity:result(curve.capacity).pretax,paths,
     cases:curve.cases.map((r,i)=>({...r,payback:paths[i]?.funded??null}))};
 }));
}
