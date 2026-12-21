import type {PoolClass,PoolOrder,securitization} from '@denovo/config';
import {roundHalfAway as round} from '../core/money';
import {exp,pow} from '../core/dmath';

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
type Rank=typeof ranks[number];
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
  return {rank,par,held,coupon:rank==='residual'?0:Number(rates[i]),value:0,price:1,yield:Number(rates[i]),weight:0};
 });
 // Vertical slice. No relief for recourse, retained control or holding
 // half the mezzanine risk, even if accounting derecognition succeeds.
 const mid=need(notes[1]);
 const pool={t,notes,grade,sale,transfer:sale&&mid.held<mid.par*q.maxRetention&&o.retain<q.maxRetention,
  retained:o.retain,service:sale&&o.servicing==='retained',stock:t.amount,late:0,due:0,age:0,
  revolving:t.kind==='card',remaining:t.remaining,acl:sale?0:t.acl,fees:sale?0:t.fees,costs:sale?0:t.costs};
 mark(q,pool,m);
 if(!sale)for(const x of notes){x.price=1;x.value=x.held;}
 const demand=Math.min(o.bid,Math.floor(q.demand/m.stress*(grade==='AAA'?1:q.duration)));
 const sold=sum(notes.map(x=>x.par-x.held));
 const proceeds=sum(notes.map(x=>round((x.par-x.held)*x.price)));
 const cost=q.legal+q.rating+q.trustee+q.structure+round(sold*q.placement);
 const basis=t.amount-t.fees+t.costs;
 const gain=sale?proceeds+exposure(pool).value-basis:0;
 const reason=!senior||!mezz||need(face[2])<t.amount*q.minimumResidual?'Structure':
  grade==='none'||o.rating==='none'||o.rating==='AAA'&&grade!=='AAA'?'Rating':
  !sale&&!o.fundInstead?'Transfer failed':!sold||sold>demand||need(rates[0])>o.limit||proceeds<=0?'Investor declined':'';
 return {pool,reason,demand,sold,proceeds,cost,gain,basis};
}
export type Pool=ReturnType<typeof originate>['pool'];
type Position={t:Tape;notes:{rank:Rank;par:number;held:number;value:number;coupon:number;weight:number;price:number;yield:number}[];
 stock:number;remaining:number;due:number;late:number;sale:boolean;grade:string;transfer:boolean;fees:number;costs:number};
export function exposure(p:Position){
 const value=p.sale?sum(p.notes.map(x=>x.value)):0;
 const debt=p.sale?0:sum(p.notes.map(x=>x.par-x.held));
 const balance=p.sale?value:p.stock+p.due-p.fees+p.costs;
 const rwa=p.transfer?sum(p.notes.map(x=>x.value*x.weight)):
 (p.sale?p.stock+p.due:balance)*p.t.weight+Math.max(0,p.late)*(1.5-p.t.weight);
 return {value,debt,balance,rwa};
}
// A bullet at estimated average life for pricing only. Use actual
// sequential cash flows for settlement. No residual floor at par.
export function mark(q:Rules,p:Position,m:Market){
 const total=p.stock+p.due;
 const [s,b]=p.notes;
 if(!s||!b)throw Error('Missing tranches');
 const late=p.late/Math.max(1,total);
 p.grade=rating(q,p.t,m,1-s.par/Math.max(1,total)-late);
 const rates=yields(q,p.t,m,p.grade);
 const life=Math.min(q.maxLife,p.remaining*q.duration/12)/(1+p.t.prepay);
 const losses=Math.min(total,total*p.t.loss*m.stress*life+p.late*p.t.severity);
 let below=0;
 for(let i=p.notes.length-1;i>=0;i--){
  const x=need(p.notes[i]),y=x.yield=Number(rates[i]);
  const principal=Math.max(0,x.par-Math.max(0,losses-below));
  const coupon=x.rank==='residual'?Math.max(0,(p.stock-p.late)*(p.t.coupon-q.service)-s.par*s.coupon-b.par*b.coupon):x.par*x.coupon;
  const discount=pow(1+y,-life);
  x.price=x.par?(principal*discount+coupon*(1-discount)/Math.max(y,Number.EPSILON))/x.par:0;
  // Senior and mezzanine float at the clearing yield on day one only.
  x.value=round(x.held*x.price);
  x.weight=total?ssfa(q,below/total,(below+x.par)/total,p.t.weight,late):0;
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
 return {scheduled,prepaid,cured,missed,defaults,recovery,received:p.due,interest:round(current*p.t.coupon/12)};
}
export function waterfall(q:Rules,opening:Pool,m:Market,available=0,terminate=false){
 const p=structuredClone(opening),f=collections(q,p,m);
 const fee=Math.min(f.interest,round(p.stock*q.service/12));
 const gross=f.scheduled+f.prepaid;
 const trigger=terminate||p.age>=q.revolve||p.late>p.stock*q.trigger||p.grade==='none'||m.stress>=q.stress||available<gross;
 p.revolving=p.revolving&&!trigger;
 const refill=p.revolving?gross:0;
 p.stock-=gross-refill+f.defaults;
 p.late+=f.missed-f.cured-f.defaults;
 p.due=f.recovery;
 p.age++;p.remaining=Math.max(0,p.remaining-1);
 const out=p.notes.map(x=>({rank:x.rank,interest:0,principal:0,loss:0,keptInterest:0,keptPrincipal:0,keptLoss:0,short:0}));
 let cash=f.interest-fee;
 let loss=f.defaults-f.recovery;
 let principal=gross-refill+f.received;
 for(let i=0;i<3;i++){
  const x=need(p.notes[i]),r=need(out[i]);
  const due=i===2?cash:round(x.par*x.coupon/12);
  r.interest=Math.min(due,cash);r.short=due-r.interest;cash-=r.interest;
  r.keptInterest=x.par?round(r.interest*x.held/x.par):0;
  if(r.short)p.revolving=false;
 }
 // Write down junior first. Remaining collections retire senior first.
 for(let i=2;i>=0;i--){
  const x=need(p.notes[i]),r=need(out[i]);
  r.loss=Math.min(loss,x.par);loss-=r.loss;x.par-=r.loss;
  const held=share(x.par,!p.sale&&i===2?1:p.retained);
  r.keptLoss=x.held-held;x.held=held;
 }
 for(let i=0;i<3;i++){
  const x=need(p.notes[i]),r=need(out[i]);
  r.principal=Math.min(principal,x.par);principal-=r.principal;x.par-=r.principal;
  const held=share(x.par,!p.sale&&i===2?1:p.retained);
  r.keptPrincipal=x.held-held;x.held=held;
 }
 if(principal||loss||sum(p.notes.map(x=>x.par))!==p.stock+p.due)throw Error('Unbalanced trust');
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
