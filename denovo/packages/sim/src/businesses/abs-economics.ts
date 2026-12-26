import {type PoolClass,type PoolOrder} from '@denovo/config';
import {roundHalfAway as round} from '../core/money';
import {originate,exposure,waterfall,type Tape,type Rules,type Pool} from './trust-pool';

export interface Resources {cash:number;capital:number;setup:number;shared:number;collateral:number;physical:number;policy:number}
// A conditional installation: one issue annually from freshly purchased
// eligible principal. Gross cash is required BEFORE settlement. No assumed
// tax benefit, leverage, automatic repeat order or reinvestment of FTP.
// `share`: what the bank keeps of a gain where a partner arranges the sale,
// paid in cash as the desk's month pays it. A loss is the bank's alone.
// `paths`: whether the ramps are followed too, which are most of the work.
export function economics(q:Rules,kind:PoolClass,coupon:number,stress:number,r:Resources,{share=1,paths=true}:{share?:number;paths?:boolean}={}){
 const a=q.study,market={base:a.base,stress,noise:0};
 const physical=a.seats*q.capacity;

 function pricing(amount:number){
  const t:Tape={kind,product:kind,amount,coupon,remaining:kind==='card'?q.cardLife:a.term,loss:a.loss,
   prepay:q.prepay,weak:0,severity:q.duration,weight:1,fees:0,costs:0,acl:0};
  const order:PoolOrder={product:kind,picks:[{tier:0,vintage:0,amount}],senior:q.limit,mezzanine:2*q.minimum,
   retain:q.minimum,limit:q.limit,isolated:true,exchange:true,control:false,fundInstead:false,
   bid:q.demand,trustee:'study',rating:'A',servicing:'released'};
  return originate(q,t,order,market);
 }
 const cut=(gain:number)=>round(Math.max(0,gain)*(1-share));
 const fixed=(amount:number,live:number)=>q.fixed+q.specialist*Math.max(1,Math.ceil(amount/q.capacity))+q.review+
  live*q.monitor+(live>Math.ceil(amount/q.capacity)?q.step:0)+r.shared;
 // Only current eligible stock is demonstrated. Size the first trade
 // after setup, one operating month and quoted gross execution charges.
 let lo=0,hi=Math.min(r.collateral,r.physical,r.policy,physical)+1;
 while(hi-lo>1){
  const amount=Math.floor((lo+hi)/2),z=pricing(amount),base=r.setup+fixed(amount,0);
  if(amount+z.cost+base<=r.cash&&round(amount*a.capital)+base<=r.capital)lo=amount;else hi=amount;
 }
 const size=lo,limits={collateral:r.collateral,physical:r.physical,policy:r.policy};
 const binding=Object.entries(limits).filter(([,v])=>v===size).map(([k])=>k);
 const next=pricing(size+1),base=r.setup+fixed(size+1,0);
 if(size+1+next.cost+base>r.cash)binding.push('cash');
 if(round((size+1)*a.capital)+base>r.capital)binding.push('capital');
 const offer=size?pricing(size):undefined;
 const attainable=offer?.reason?0:size;
 if(offer?.reason)binding.push(offer.reason);
 // Lifetime incremental cash earnings + matched funding on the retained
 // asset. In steady state one such vintage enters each year.
 function point(amount:number){
  if(!amount)return {amount,net:-12*fixed(0,0),reason:'No pool'};
  const z=pricing(amount);
  if(z.reason)return {amount,net:-12*fixed(amount,0)-q.legal-q.rating,reason:z.reason,quote:z.quote,proceeds:0};
  let p=z.pool,net=z.gain-z.cost-cut(z.gain),months=0,cash=z.proceeds-amount-z.cost-cut(z.gain),ftp=0;
  while(p.stock+p.due){
   const cost=round(exposure(p).value*a.base/12),f=waterfall(q,p,market);
   net+=f.change+f.earned-cost;cash+=f.held+f.earned;ftp+=cost;
   p=f.pool;months++;
  }
  if(net!==cash-ftp)throw Error('Retained cash does not realize the opening mark');
  return {amount,net:net-12*fixed(amount,Math.ceil(months/12)),reason:'',quote:z.quote,proceeds:z.proceeds,gain:z.gain,cost:z.cost,cash,ftp};
 }
 const grid=new Set([0,size,...q.advice,...Array.from({length:a.steps},(_,i)=>round(physical*(i+1)/a.steps))]);
 for(const boundary of [q.capacity,2*q.capacity,3*q.capacity,Math.floor(q.demand/stress/(1-q.minimum))])
  for(const step of [-1,0,1])if(boundary+step<physical)grid.add(boundary+step);
 const points=[...grid].filter(x=>x>=0&&x<=physical).sort((x,y)=>x-y).map(point);
 const crossings=[];
 for(const [i,right] of points.entries()){
  const left=points[i-1];
  if(!left||(left.net>=0)===(right.net>=0))continue;
  let lo=left,hi=right;
  while(hi.amount-lo.amount>1){
   const mid=point(Math.floor((lo.amount+hi.amount)/2));
   if((mid.net>=0)===(lo.net>=0))lo=mid;else hi=mid;
  }
  crossings.push({lo,hi,distance:hi.amount-attainable,attainable:hi.amount<=attainable});
 }
 const best=points.reduce((l,x)=>l.net>x.net?l:x);
 function ramp(months:number,target:number){
  let cash=-r.setup,net=cash,trough=net,peak=-cash,required=0,firstGap:number|null=null;
  const series:{month:number;net:number;cash:number}[]=[],live:Pool[]=[];
  for(let m=1;m<=q.horizon;m++){
   const amount=round(target*Math.min(1,m/months));
   const overhead=fixed(amount,live.length);
   cash-=overhead;net-=overhead;
   for(let i=live.length-1;i>=0;i--){
    const p=live[i];if(!p)throw Error('Missing study pool');
    const f=waterfall(q,p,market);
    cash+=f.held+f.earned;net+=f.earned+f.change-round(exposure(p).value*a.base/12);
    if(f.pool.stock+f.pool.due)live[i]=f.pool;else live.splice(i,1);
   }
   if(amount&&m%12===1){
    const z=pricing(amount);
    peak=Math.max(peak,amount+z.cost-cash);
    required=Math.max(required,round(a.capital*(amount+live.reduce((n,p)=>n+exposure(p).rwa,0)))-Math.min(net,0));
    if(z.reason){firstGap??=m;cash-=q.legal+q.rating;net-=q.legal+q.rating;}
    else {cash+=z.proceeds-amount-z.cost-cut(z.gain);net+=z.gain-z.cost-cut(z.gain);live.push(z.pool);}
   }
   required=Math.max(required,round(a.capital*live.reduce((n,p)=>n+exposure(p).rwa,0))-Math.min(net,0));
   peak=Math.max(peak,-cash);trough=Math.min(trough,net);
   if(peak>r.cash||required>r.capital||amount>size)firstGap??=m;
   series.push({month:m,net,cash});
  }
  const recoveries=series.filter((x,i)=>(x.net>=0)!==((series[i-1]?.net??-r.setup)>=0)||
   (x.cash>=0)!==((series[i-1]?.cash??-r.setup)>=0));
  const last=series.findLastIndex(x=>x.cash<0||x.net<0);
  const sustained=series[last+1]?.month??null;
  return {target,months,peak,required,cashGap:Math.max(0,peak-r.cash),capitalGap:Math.max(0,required-r.capital),
    firstGap,trough,net,cash,recoveries,series,sustained,funded:firstGap?null:sustained};
 }
 return {kind,coupon,stress,physical,resources:r,binding,fundable:size,attempt:point(size),attainable,attainablePoint:point(attainable),best,crossings,
  // Retain the original ordinary high-coupon targets for a fixed-size comparison
  // even when the corrected optimal size falls to zero.
  comparison:paths&&coupon===a.coupon[2]&&stress===1?a.ramp.map(m=>ramp(m,physical)):[],
  points,ramps:(paths?a.ramp:[]).flatMap(m=>[size,best.amount].map(v=>ramp(m,v)))};
}
