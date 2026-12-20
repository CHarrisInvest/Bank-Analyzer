import {bankConfig} from '@denovo/config';
import type {Model} from '../src/businesses/economics';
import {merchantCurves,type MerchantQuote} from '../src/businesses/merchant-economics';

// Independent opening-price worksheet. No calls to fee, ramp or sweep
// helpers in the comparison. Iterate every feasible whole file.
export function worksheet(m:Model,v:MerchantQuote){
  return merchantCurves(bankConfig,m,v).map(curve=>{
    const risk={own:1,iso:.35,referral:0}[v.model],own=v.model==='own';
    const stress=curve.cost>1,mult=stress?1.25:1;
    const pace=Math.min(100,v.growth,v.offers*.85*(stress?.5:1)/(stress?1.5:1));
    const weight=2500000*(Number(own)+risk*.05);
    const limit=Math.min(Math.floor(m.capacity*v.utilization),Math.floor(Math.min(120,v.months)*pace),
      weight?Math.max(0,Math.floor(v.room/weight)):curve.capacity,v.open?curve.capacity:0);
    const rate=Math.min(.006,Math.max(.003,v.margin*(1+({discount:.9,standard:1,premium:1.1}[curve.price]-1)*.5)));
    function calc(n:number,prior=n){
      const adds=n-prior,volume=Math.round((n-.4*adds)*30000000/12);
      const base=volume-Math.round(volume*.02);
      const income=Math.round(Math.round(base*rate)*m.share)+(risk?0:Math.round(10000*adds*.6));
      const cost=Math.round(mult*(m.fixed+m.prices*((own?1500000:0)+750*n+(n>=250?75000:0)+2500*adds)))+
        Math.round(risk*(stress?1.5:1)*(base*.0004+Math.round(base*v.concentration)*.004*.155*.8))+Math.round(income*.1);
      return {cost,profit:income-cost};
    }
    const signs=[];
    let before=calc(0).profit,distance=null;
    for(let n=0;n<=Math.floor(m.capacity);n++){
      const after=calc(n).profit;
      if(n>=curve.current&&after>=0&&distance===null)distance=n-curve.current;
      if((before<0)!==(after<0))signs.push({volume:n,before,after});
      before=after;
    }
    if(limit!==curve.attainable||curve.atLimit!==calc(limit).profit||before!==curve.atCapacity||
      distance!==curve.distance||JSON.stringify(signs)!==JSON.stringify(curve.crossings))throw Error('Merchant sweep mismatch');
    for(const path of curve.paths){
      let balance=-m.upfront,peak=-balance,capital=0,trough=balance,block=null,last=0,prior=0;
      const changes=[];
      for(let i=1;i<=120;i++){
        const n=Math.min(path.volume,Math.floor(i*pace),Math.floor(i*path.volume/m.ramp));
        const r=calc(n,prior);
        peak=Math.max(peak,r.cost-balance);
        capital=Math.max(capital,Math.ceil((n*weight-v.room)*v.target)-balance);
        if(peak>v.cash||capital||n>limit||!v.open||i>v.months)block??=i;
        const before=balance;
        balance+=r.profit;
        if(balance<0)last=i;
        trough=Math.min(trough,balance);
        if((before<0)!==(balance<0))changes.push({month:i,before,after:balance});
        prior=n;
      }
      const recovery=last===120?null:last+1;
      if(path.peak!==peak||path.trough!==trough||path.balance!==balance||path.capitalGap!==capital||
        path.cashGap!==Math.max(0,peak-v.cash)||path.suspended!==block||path.recovery!==recovery||
        path.funded!==(block||prior!==path.volume?null:recovery)||JSON.stringify(changes)!==JSON.stringify(path.changes))
        throw Error('Merchant installation mismatch');
    }
    return curve;
  });
}
