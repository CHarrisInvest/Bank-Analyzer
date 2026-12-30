import type {PoolClass,PoolOrder,securitization} from '@denovo/config';
import {roundHalfAway as round} from '../core/money';
import {exp} from '../core/dmath';

export type Rules=typeof securitization;
export const pools:Record<string,PoolClass>={
 auto_direct:'auto',auto_indirect:'auto',credit_card_consumer:'card',credit_card_business:'card',
 res_1st_fixed15:'mortgage',res_1st_fixed30:'mortgage',res_jumbo:'mortgage',res_1st_arm:'mortgage',
 equipment_lease:'equipment',student_private:'student',personal_installment:'personal'
};
export interface Tape {
 product:string; kind:PoolClass; amount:number; coupon:number; remaining:number; loss:number; severity:number;
 prepay:number; weak:number; weight:number; fees:number; costs:number; acl:number;
}
export interface Market {base:number;stress:number;noise:number}
export const ranks=['senior','mezzanine','residual'] as const;

const share=(n:number,f:number)=>Math.min(n,Math.ceil(n*f));
const sum=(values:number[])=>values.reduce((n,x)=>n+x,0);

// Simplified supervisory formula with attachment and detachment measured
// against live collateral. Defaulted amounts carry 50% capital.
export function ssfa(q:Rules,a:number,d:number,weight:number,late:number){
 if(d<=a)return 0;
 const k=(1-late)*q.capitalRate*weight+late/2;
 if(k<=0)return q.floor;
 const low=Math.max(a,k)-k,high=Math.max(0,d-k),scale=q.supervisory*k;
 const capital=Math.max(0,Math.min(k,d)-a)+scale*(exp(-low/scale)-exp(-high/scale));
 return Math.max(q.floor,capital/(d-a)/q.capitalRate);
}
function rating(q:Rules,t:Tape,m:Market,enhancement:number){
 const need=q.baseEnhancement+q.lossCover*t.loss*m.stress+q.downgrade*t.weak;
 return enhancement>=need?'AAA':enhancement>=need/2?'A':'none';
}
function yields(q:Rules,t:Tape,m:Market,grade:string){
 const senior=m.base+Math.max(0,(q.senior[t.kind]+(grade==='AAA'?0:q.downgrade))*m.stress+m.noise);
 return [senior,senior+q.mezzanine*m.stress,senior+q.residual*m.stress];
}
export function originate(q:Rules,t:Tape,o:PoolOrder,m:Market){
 const senior=Math.floor(t.amount*o.senior),mezz=Math.floor(t.amount*o.mezzanine);
 const face=[senior,mezz,t.amount-senior-mezz];
 const grade=rating(q,t,m,1-o.senior);
 const sale=o.isolated&&o.exchange&&!o.control;
 const rates=yields(q,t,m,grade);
 const notes=ranks.map((rank,i)=>{
  const par=Number(face[i]),held=share(par,!sale&&rank==='residual'?1:o.retain);
  return {rank,par,held,coupon:rank==='residual'?0:Number(rates[i]),value:0,price:0,offered:0,short:0,impaired:0,yield:Number(rates[i]),weight:0};
 });
 // Vertical slice. No relief for recourse, retained control or holding
 // half the mezzanine risk, even if accounting derecognition succeeds.
 const mid=need(notes[1]);
 const pool={t,notes,grade,sale,transfer:sale&&mid.held<mid.par*q.maxRetention&&o.retain<q.maxRetention,
  retained:o.retain,service:sale&&o.servicing==='retained',stock:t.amount,late:0,due:0,age:0,
  revolving:t.kind==='card',remaining:t.remaining,acl:sale?0:t.acl,fees:sale?0:t.fees,costs:sale?0:t.costs};
 mark(q,pool,m);
 // Par borrowing and rated sale notes both require projected coverage.
 // The residual is sold at its own discounted bid and has no promised coupon.
 const uncovered=notes.some(x=>x.rank!=='residual'&&(x.short||x.impaired));
 const demand=Math.min(o.bid,Math.floor(q.demand/m.stress*(grade==='AAA'?1:q.duration)));
 const sold=sum(notes.map(x=>x.par-x.held));
 const quote=sum(notes.map(x=>x.offered));
 const cost=q.legal+q.rating+q.trustee+q.structure+round(sold*q.placement);
 const basis=t.amount-t.fees+t.costs;

 const reason=!senior||!mezz||need(face[2])<t.amount*q.minimumResidual?'Structure':
  grade==='none'||o.rating==='none'||o.rating==='AAA'&&grade!=='AAA'?'Rating':
  !sale&&!o.fundInstead?'Transfer failed':uncovered?'Rated cash shortfall':
  !sold||sold>demand||need(rates[0])>o.limit||quote<=0?'Investor declined':'';
 const proceeds=reason?0:sale?quote:sold;
 const gain=sale&&!reason?proceeds+sum(notes.map(x=>x.value))-basis:0;
 return {pool,reason,demand,sold,quote,proceeds,cost,gain,basis};
}
// `missed`: interest the late loans have not paid, in cents. No asset of the trust: it is distributed when they catch up.
export type Pool=ReturnType<typeof originate>['pool']&{missed?:number};
export function exposure(p:Pool){
 const value=p.sale?sum(p.notes.map(x=>x.value)):0;
 const debt=p.sale?0:sum(p.notes.map(x=>x.par-x.held));
 const balance=p.sale?value:p.stock+p.due-p.fees+p.costs;
 const rwa=p.transfer?sum(p.notes.map(x=>x.value*x.weight)):
 (p.sale?p.stock+p.due:balance)*p.t.weight+Math.max(0,p.late)*(1.5-p.t.weight);
 return {value,debt,balance,rwa};
}
// Price the exact cent allocations at the current monthly clearing yields.
// Card purchases require fresh inventory, so never project a future refill.
function mark(q:Rules,p:Pool,m:Market){
 const total=p.stock+p.due,late=p.late/Math.max(1,total);
 p.grade=rating(q,p.t,m,1-need(p.notes[0]).par/Math.max(1,total)-late);
 const rates=yields(q,p.t,m,p.grade);
 const shadow={...p,notes:p.notes.map(x=>({...x}))};
 const bids=p.notes.map((_,i)=>({factor:1,rate:1+need(rates[i])/12,held:0,outside:0,short:0,impaired:0}));
 let months=p.remaining+1; // Includes the last delayed recovery.
 while(shadow.stock+shadow.due){
  if(--months<0)throw Error('Unsettled projected trust');
  const {out}=distribute(q,shadow,m,0,true);
  for(let i=0;i<out.length;i++){
   const v=need(bids[i]),r=need(out[i]),x=need(shadow.notes[i]);
   v.factor/=v.rate;
   const kept=r.keptInterest+r.keptPrincipal;
   v.held+=kept*v.factor;
   v.outside+=(r.interest+r.principal-kept)*v.factor;
   // Coupons rank before the current principal distribution and write-down.
   if(x.par+r.principal+r.loss>x.held+r.keptPrincipal+r.keptLoss)v.short+=r.short;
   v.impaired+=r.loss-r.keptLoss;
  }
 }
 let below=0;
 for(let i=p.notes.length-1;i>=0;i--){
  const x=need(p.notes[i]),v=need(bids[i]);
  x.yield=need(rates[i]);
  x.value=round(v.held);
  x.offered=round(v.outside);
  x.price=x.par>x.held?v.outside/(x.par-x.held):x.par?v.held/x.par:0;
  x.short=v.short;
  x.impaired=v.impaired;
  // The first loss at its thinnest: what a residual with no balance left is still worth carries the full charge.
  x.weight=x.value&&!x.par?1/q.capitalRate:total?ssfa(q,below/total,(below+x.par)/total,p.t.weight,late):0;
  below+=x.par;
 }
}
export function collections(q:Rules,p:Pool,m:Market){
 const final=p.remaining<=1,good=p.stock-p.late;
 const cured=round(p.late*q.cure);
 const defaults=Math.min(p.late-cured,final?p.late-cured:round((p.late-cured)*(1-q.cure)));
 const missed=final?0:Math.min(good,round(good*p.t.loss*m.stress/Math.max(p.t.severity,Number.EPSILON)/12/q.arrears));
 const current=good+cured-missed;
 const scheduled=final?current:round(current*(p.t.kind==='card'?q.arrears:1/p.remaining));
 const prepaid=final?0:Math.min(current-scheduled,round((current-scheduled)*p.t.prepay/12/m.stress));
 const recovery=round(defaults*Math.max(0,1-p.t.severity*m.stress));
 // Loans that catch up pay every month they missed; those that default never do. The late loans are one stock, so each part takes its share.
 const owed=p.missed??0,caught=p.late?round(owed*cured/p.late):0;
 const rest=owed-caught,lost=p.late-cured?round(rest*defaults/(p.late-cured)):0;
 const behind=p.late+missed-cured-defaults;
 return {scheduled,prepaid,cured,missed,defaults,recovery,received:p.due,interest:round(current*p.t.coupon/12)+caught,
  owed:rest-lost+round(behind*p.t.coupon/12)};
}
function distribute(q:Rules,p:Pool,m:Market,available:number,terminate:boolean){
 const f=collections(q,p,m);
 const fee=Math.min(f.interest,round(p.stock*q.service/12));
 const gross=f.scheduled+f.prepaid;
 const trigger=terminate||p.age>=q.revolve||p.late>p.stock*q.trigger||p.grade==='none'||m.stress>=q.stress||available<gross;
 p.revolving=p.revolving&&!trigger;
 const refill=p.revolving?gross:0;
 p.stock-=gross-refill+f.defaults;
 p.late+=f.missed-f.cured-f.defaults;
 if(f.owed)p.missed=f.owed;else delete p.missed;
 p.due=f.recovery;
 p.age++;p.remaining=Math.max(0,p.remaining-1);
 const owned=(i:number)=>!p.sale&&i===2?1:p.retained;
 const out=p.notes.map(x=>({rank:x.rank,interest:0,principal:0,loss:0,keptInterest:0,keptPrincipal:0,keptLoss:0,short:0}));
 let cash=f.interest-fee;
 let loss=f.defaults-f.recovery;
 let principal=gross-refill+f.received;
 for(let i=0;i<3;i++){
  const x=need(p.notes[i]),r=need(out[i]);
  const due=i===2?cash:round(x.par*x.coupon/12);
  r.interest=Math.min(due,cash);r.short=due-r.interest;cash-=r.interest;
  // A residual written off is still owed what the loans pay above the notes: it goes to its owners.
  r.keptInterest=x.par?round(r.interest*x.held/x.par):share(r.interest,owned(i));
  if(r.short)p.revolving=false;
 }
 // Write down junior first. Remaining collections retire senior first.
 for(let i=2;i>=0;i--){
  const x=need(p.notes[i]),r=need(out[i]);
  r.loss=Math.min(loss,x.par);loss-=r.loss;x.par-=r.loss;
  const held=share(x.par,owned(i));
  r.keptLoss=x.held-held;x.held=held;
 }
 for(let i=0;i<3;i++){
  const x=need(p.notes[i]),r=need(out[i]);
  r.principal=Math.min(principal,x.par);principal-=r.principal;x.par-=r.principal;
  const held=share(x.par,owned(i));
  r.keptPrincipal=x.held-held;x.held=held;
 }
 if(principal||loss||sum(p.notes.map(x=>x.par))!==p.stock+p.due)throw Error('Unbalanced trust');
 return {out,f,fee,refill};
}
export function waterfall(q:Rules,opening:Pool,m:Market,available=0,terminate=false){
 const p=structuredClone(opening);
 const {out,f,fee,refill}=distribute(q,p,m,available,terminate);
 const scale=p.stock/Math.max(1,opening.stock);
 p.acl=p.sale?0:Math.min(p.stock,round(opening.acl*scale*m.stress/Math.max(1,openingStress(opening,q))));
 p.fees=round(p.fees*scale);p.costs=round(p.costs*scale);
 mark(q,p,m);
 if(p.grade==='none')p.revolving=false;
 const start=exposure(opening),end=exposure(p);
 const held=sum(out.map(r=>r.keptPrincipal)),earned=sum(out.map(r=>r.keptInterest));
 const written=sum(out.map(r=>r.loss-r.keptLoss));
 const paid=sum(out.map(r=>r.principal-r.keptPrincipal));
 return {pool:p,f,fee,refill,out,held,earned,written,paid,change:end.value-start.value+held,
  provision:p.acl-opening.acl+f.defaults-f.recovery,expense:f.interest-fee-earned};
}
function openingStress(p:Pool,q:Rules){
 return p.acl/Math.max(1,p.t.acl*p.stock/p.t.amount)||q.limit;
}

function need<T>(x:T|null|undefined){if(x===null||x===undefined)throw Error("Missing trust evidence");return x;}
