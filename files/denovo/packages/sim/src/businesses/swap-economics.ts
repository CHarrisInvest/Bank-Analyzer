import type {Catalog} from '../bank/catalog';
import {clientPar,clientValue} from '../bank/hedges';
import type {MarketRates} from '../bank/market-rates';
import {roundHalfAway as round} from '../core/money';

export interface Resources {assets:number;cash:number;capital:number;shared:number;setup:number;eligible:number}
/** `share`: what the bank keeps of its fee where a partner brings the swaps, as the desk's month divides it (`execute`). The bank's own desk leaves it out. */
export interface Quote {staff:number;ticket:number;fee:number;ask:number;stress:number;share?:number}

// The quote is the same strike on both confirmations. On the frozen curve
// the running ask changes VM, CVA and carry. It isn't a second execution fee.
function confirmation(c:Catalog,rates:MarketRates,x:Quote){
 const q=c.config.swaps,a=q.study;
 const fixed=clientPar(c,rates,12)+x.ask;
 const initial=Math.ceil(x.ticket*q.initial*x.stress);
 const expected=round(x.ticket*a.loss*x.stress/12);
 const schedule=Array.from({length:12},(_,age)=>{
  const leg={party:'borrower',opened:0,end:12,notional:x.ticket,fixed,receiveFixed:true,
    interval:1,fixing:rates.prime,next:age+1};
  const clean=clientValue(c,rates,leg,age);
  const margin=initial+Math.max(0,clean);
  // Same CSA threshold and recognized cash as the signed example.
  const client=Math.max(0,clean),dealer=Math.min(Math.max(0,-clean),round(x.ticket*q.threshold));
  const cv=round(client*q.cva),dv=round(dealer*q.cva);
  const rwa=(client-cv)*q.creditWeight+(dealer-dv+margin)*c.config.hedges.riskWeight;
  return {clean,margin,cva:cv+dv,rwa,cost:round(margin*a.marginRate/12)+expected};
 });
 return {fixed,schedule};
}

// Conditional one-year, level-notional confirmations, expiring before
// renewal. Each confirmed cohort rolls off after its twelfth settlement.
export function study(c:Catalog,r:Resources,x:Quote,rates:MarketRates){
 const q=c.config.swaps,a=q.study;
 const physical=q.slots*x.staff;
 const monthlyCapacity=Math.floor(q.capacity*x.staff/x.ticket);
 const bounds={physical,annualCapacity:12*monthlyCapacity,policy:Math.floor(physical*q.policy),demand:Math.floor(r.eligible/x.ticket),
   registration:Math.floor(q.general/(4*x.ticket))};
 const available=Math.min(...Object.values(bounds));
 const binding=Object.entries(bounds).filter(([,v])=>v===available).map(([k])=>k);
 const base=q.platform+q.review+x.staff*q.staff+r.shared;
 const {fixed:fixedRate,schedule}=confirmation(c,rates,x);
 const execution=round(x.ticket*q.execution)+q.documents;
 const fee=round(x.ticket*x.fee),gross=fee-round(fee*(1-(x.share??1)))-execution;
 const unit=gross-schedule.reduce((v,t)=>v+t.cost,0);
 const curve=Array.from({length:physical+1},(_,count)=>{
  const fixed=base+q.monitor*count+q.step*Math.floor(count/q.span);
  const annual=unit*count-12*fixed;
  return {count,annual,volume:x.ticket*count,attainable:count<=available};
 });
 const crossings=curve.flatMap((to,i)=>{
  const from=curve[i-1];
  return from&&(from.annual>=0)!==(to.annual>=0)?[{from,to,distance:to.count-available}]:[];
 });
 let cumulative=-r.setup,trough=cumulative,peak=r.setup,capitalNeed=r.setup,lastLoss=0,losses=0;
 let active=0,peakMargin=0,priorCva=0;
 const starts:number[]=[];
 for(let m=1;m<=a.horizon;m++){
  const due=starts[m-13]??0;
  const target=Math.floor(available*Math.min(1,m/a.ramp));
  const add=target-active+due;
  starts.push(add);active=target;
  let margin=0,carryAndLoss=0,cva=0,rwa=0;
  for(const [age,t] of schedule.entries()){
   const n=starts[m-age-1]??0;
   margin+=t.margin*n;carryAndLoss+=t.cost*n;cva+=t.cva*n;rwa+=t.rwa*n;
  }
  const fixed=base+active*q.monitor+q.step*Math.floor(active/q.span);
  // Cash margin, charges and execution must clear before fee receipts.
  peakMargin=Math.max(peakMargin,margin);
  peak=Math.max(peak,margin+fixed+carryAndLoss+add*execution-cumulative);
  const cashIncome=add*gross-carryAndLoss-fixed;
  const pretax=cashIncome+priorCva-cva;
  if(pretax<0)losses-=pretax;
  cumulative+=cashIncome-round(Math.max(0,pretax)*c.config.tax.federalRate)-round(Math.max(0,pretax)*c.config.tax.stateRate);
  priorCva=cva;
  trough=Math.min(cumulative,trough);
  capitalNeed=Math.max(capitalNeed,Math.ceil(rwa*a.capital)-cumulative+cva);
  if(cumulative<0)lastLoss=m;
 }
 const cashGap=Math.max(0,peak-r.cash),capitalGap=Math.max(0,capitalNeed-r.capital);
 const sustained=lastLoss<a.horizon&&Number(curve[available]?.annual)>0?lastLoss+1:null;
 const attainable=curve.filter(x=>x.attainable).reduce((u,v)=>v.annual>u.annual?v:u);
 const distance=unit<=12*q.monitor?null:Math.max(0,Math.ceil(12*base/(unit-12*q.monitor))-available);
 const closest=curve.reduce((u,v)=>v.annual>u.annual?v:u);
 return {x,bounds,binding,available,curve,crossings,unit,closest,attainable,distance,peak,peakMargin,capitalNeed,cashGap,capitalGap,
   fixedRate,schedule,losses,trough,cumulative,sustained,funded:cashGap||capitalGap?null:sustained};
}
