import { bankConfig } from '@denovo/config';
import { programCurves, type ProgramQuote } from '../src/businesses/baas-economics';
import type { Model } from '../src/businesses/economics';

// Separate whole-registration worksheet for invented opening-price
// replacement quotes. Rebuild every adjacent pair and both cash paths.
export function worksheet(model:Model,v:ProgramQuote){
 const [ticket,count,load]={payroll:[75000,8,250000],prepaid:[20000,3,30000],wallet:[50000,4,45000],hsa:[200000,0,15000]}[v.kind] as [number,number,number];
 return programCurves(bankConfig,model,v).map(curve=>{
   const stress=curve.cost>1,scale=stress?1.25:1, fee={discount:50,standard:125,premium:200}[curve.price];
   const demand=stress?0.5:1;
   const pace=Math.floor(8000*demand/3*125/fee);
   const x=v.live?.input;
   if(!x)throw Error('Missing signed quote');
   const willing=v.live?.book.programs.filter(p=>p.kind===v.kind&&!p.held&&!p.leaving&&(x.permitted||!p.brokered)&&
     fee<=p.ceiling&&v.share>=p.minimum)??[];
   const available=willing.reduce((n,p)=>n+Math.floor((v.live?.tape.find(r=>r.id===p.id)?.residual??0)/ticket),0);
   const build=(n:number)=>n-Math.ceil(n*.018)+Math.min(pace,v.growth);
   const attainable=Math.min(curve.capacity,Math.floor(curve.capacity*v.utilization),Array.from({length:11}).reduce<number>(build,0),
     available,Math.floor(x.depositRoom/ticket),x.interrupted||x.stopped||x.rate||!willing.length?0:curve.capacity);
   const media=x.digital;
   function calc(n:number,old=n){
     const funded=Math.floor(old*.85),active=Math.floor(funded*.7*demand),tx=count*active,bal=ticket*funded;
     const shared=active*fee+Math.round(tx*v.interchange)-Math.round(active*fee*v.share);
     const income=shared-Math.round(shared*(1-model.share));
     const expense=Math.round(scale*(model.fixed+media+((n>=10000?300000:0)+n*(v.heightened?77.5:65))*model.prices+tx*(17*model.prices)))+
       Math.round(Math.min(active*load,Math.round(tx*47*100*model.prices))*.0007)+Math.round(bal*v.rate/12);
     return {income,expense,bal,profit:income-expense+Math.round(bal*v.ftp/12)};
   }
   const signs=[];
   let before=calc(0).profit,distance:number|null=null;
   for(let n=0;n<=curve.capacity;n++){
     const after=calc(n).profit;
     if(n>=curve.current&&after>=0&&distance===null)distance=n-curve.current;
     if((after<0)!==(before<0))signs.push({volume:n,before,after});
     before=after;
   }
   if(curve.distance!==distance||curve.atLimit!==calc(attainable).profit||curve.attainable!==attainable||
     JSON.stringify(signs)!==JSON.stringify(curve.crossings)||curve.atCapacity!==before)throw Error('Capacity or crossing mismatch');
   for(const path of curve.paths){
     let balance=-model.upfront,cash=balance,peak=model.upfront,trough=balance,loss=0,cashLoss=0,gap=0,block=null;
     const changes=[];
     let prior=0;
     for(let m=1;m<=120;m++){
       const n=Math.min(path.volume,Math.floor(path.volume*m/model.ramp),build(prior)),r=calc(n,prior),review=(m-1)%12===0?Math.round(150000*model.prices):0;
       prior=n;
       peak=Math.max(peak,r.expense+review-cash);
       gap=Math.max(gap,r.bal-x.leverage);
       if(n>attainable||(!attainable&&path.volume>0)||gap||peak>x.free)block??=m;
       const prev=balance;
       balance+=r.profit-review;cash+=r.income-r.expense-review;
       if(balance<0)loss=m;
       if(cash<0)cashLoss=m;
       trough=Math.min(trough,balance);
       if((prev<0)!==(balance<0))changes.push({month:m,before:prev,after:balance});
     }
     const funded=block||Math.max(loss,cashLoss)===120?null:Math.max(loss,cashLoss)+1;
     if(path.funded!==funded||path.recovery!==(loss===120?null:loss+1)||path.suspended!==block||
       path.capitalGap!==gap||path.peak!==peak||path.cashGap!==Math.max(0,peak-x.free)||path.cash!==cash||
       path.trough!==trough||path.net!==balance||JSON.stringify(changes)!==JSON.stringify(path.changes))
       throw Error('Replacement ramp mismatch');
   }
   return curve;
 });
}
