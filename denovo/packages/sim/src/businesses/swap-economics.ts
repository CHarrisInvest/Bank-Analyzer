import type {Catalog} from '../bank/catalog';
import {roundHalfAway as round} from '../core/money';

export interface Resources {assets:number;cash:number;capital:number;shared:number;setup:number;eligible:number}
export interface Quote {staff:number;ticket:number;fee:number;ask:number;stress:number}
// Conditional one-year, level-notional confirmations, expiring before
// renewal. Reserve the full call even if a customer owes an offsetting sum.
export function study(c:Catalog,r:Resources,x:Quote){
 const q=c.config.swaps,a=q.study;
 const physical=q.slots*x.staff;
 const monthlyCapacity=Math.floor(q.capacity*x.staff/x.ticket);
 const bounds={physical,annualCapacity:12*monthlyCapacity,policy:Math.floor(physical*q.policy),demand:Math.floor(r.eligible/x.ticket),
   registration:Math.floor(q.general/(4*x.ticket))};
 const available=Math.min(...Object.values(bounds));
 const binding=Object.entries(bounds).filter(([,v])=>v===available).map(([k])=>k);
 const base=q.platform+q.review+x.staff*q.staff+r.shared;
 const margin=Math.ceil(x.ticket*q.initial*x.stress);
 const gross=round(x.ticket*x.fee)-round(x.ticket*q.execution)-q.documents-round(x.ticket*x.ask);
 const monthly=round(margin*a.marginRate/12)+round(x.ticket*a.loss*x.stress/12);
 const unit=gross-12*monthly;
 const curve=Array.from({length:physical+1},(_,count)=>{
  const fixed=base+q.monitor*count+q.step*Math.floor(count/q.span);
  const annual=unit*count-12*fixed;
  return {count,annual,volume:x.ticket*count,attainable:count<=available};
 });
 const crossings=curve.flatMap((to,i)=>{
  const from=curve[i-1];
  return from&&(from.annual>=0)!==(to.annual>=0)?[{from,to,distance:to.count-available}]:[];
 });
 let cumulative=-r.setup,trough=cumulative,peak=r.setup,capitalNeed=0,lastLoss=0,losses=0;
 let active=0;
 const starts:number[]=[];
 for(let m=1;m<=a.horizon;m++){
  const due=starts[m-13]??0;
  const target=Math.floor(available*Math.min(1,m/a.ramp));
  const add=target-active+due;
  starts.push(add);active=target;
  // Deployment costs precede fee receipts. Transfer pricing never funds a call.
  const fixed=base+active*q.monitor+q.step*Math.floor(active/q.span);
  peak=Math.max(peak,active*margin+fixed+add*(q.documents+round(x.ticket*q.execution))-cumulative);
  const pretax=add*gross-active*monthly-fixed;
  if(pretax<0)losses-=pretax;
  const after=pretax-round(Math.max(0,pretax)*c.config.tax.federalRate)-round(Math.max(0,pretax)*c.config.tax.stateRate);
  cumulative+=after;trough=Math.min(cumulative,trough);
  capitalNeed=Math.max(capitalNeed,Math.ceil(active*margin*c.config.hedges.riskWeight*a.capital)-cumulative);
  if(cumulative<0)lastLoss=m;
 }
 const cashGap=Math.max(0,peak-r.cash),capitalGap=Math.max(0,capitalNeed-r.capital);
 const sustained=lastLoss<a.horizon&&Number(curve[available]?.annual)>0?lastLoss+1:null;
 const attainable=curve.filter(x=>x.attainable).reduce((u,v)=>v.annual>u.annual?v:u);
 const distance=unit<=12*q.monitor?null:Math.max(0,Math.ceil(12*base/(unit-12*q.monitor))-available);
 const closest=curve.reduce((u,v)=>v.annual>u.annual?v:u);
 return {x,bounds,binding,available,curve,crossings,unit,closest,attainable,distance,peak,peakMargin:available*margin,capitalNeed,cashGap,capitalGap,
   losses,trough,cumulative,sustained,funded:cashGap||capitalGap?null:sustained};
}
