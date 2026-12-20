import type {Acquiring,BankConfig} from '@denovo/config';
import type {ServiceClose} from './service';
import {sweep,type Model} from './economics';

export interface MerchantQuote {
  model:Acquiring['model'];margin:number;concentration:number;
  growth:number;utilization:number;offers:number;
  cash:number;room:number;target:number;months:number;open:boolean;
}

export function outlook(t:Acquiring,h:ServiceClose):MerchantQuote{
  const x=h.merchant;
  if(!x||!h.resources)throw Error('Missing merchant limits');
  return {model:t.model,margin:t.margin,concentration:t.concentration,growth:h.growth,utilization:h.policy.utilization,
    offers:h.asked,...h.resources,room:h.resources.room+x.restricted,months:Math.max(0,x.carry.expires-h.month-1),
    open:h.authority&&h.operational&&h.staffing&&!x.carry.held&&h.funding};
}

// A replacement installation at closing wages with the measured shared
// expense allocation held constant. Each unit is one service contract.
// The conditional stock sweep is independent of the funded order limits.
export function merchantCurves(c:BankConfig,m:Model,v:MerchantQuote){
  const t=c.service.pools.merchant,q=c.merchant,own=v.model==='own';
  const risk=own?1:v.model==='iso'?q.isoRisk:0;
  return (['discount','standard','premium'] as const).flatMap(price=>[false,true].map(stress=>{
    const demand=stress?c.profit.stressVolume:1,cost=stress?c.profit.stressCost:1;
    const margin=Math.max(.003,Math.min(.006,v.margin*(1+(c.service.pricing[price]-1)*q.concession)));
    function calculate(n:number,prior=n){
      const newFiles=Math.max(0,n-prior);
      const volume=Math.round((n-newFiles*(1-q.activation))*t.unit*100/12);
      const capture=volume-Math.round(volume*q.refund);
      const income=Math.round(Math.round(capture*margin)*m.share)+
        (v.model==='referral'?Math.round(q.bounty*newFiles*q.activation):0);
      const expected=Math.round(risk*(stress?q.stress:1)*(capture*q.fraud+Math.round(capture*v.concentration)*q.failure*Math.max(0,q.severity-q.withhold)*(1-q.recovery)));
      const bills=Math.round(income*t.payout)+expected+Math.round(cost*(m.fixed+m.prices*(
        (own?q.pci:0)+n*(t.each+q.monitor)+(n>=t.stepAt?t.step:0)+newFiles*q.review)));
      return {bills,pretax:income-bills};
    }
    const curve=sweep(c.service,t,m,price,cost,q.horizon,demand,n=>calculate(n).pretax);
    const riskUnit=t.unit*100/12*(Number(own)+q.delay*risk*q.withhold);
    const monthly=Math.max(0,Math.min(q.maximumGrowth,v.growth,v.offers*q.acceptance*demand/(stress?q.stress:1)));
    const limits={physical:curve.capacity,policy:Math.floor(curve.capacity*v.utilization),
      demand:Math.floor(monthly*Math.min(v.months,q.horizon)),authority:v.open?curve.capacity:0,
      capital:riskUnit?Math.max(0,Math.floor(v.room/riskUnit)):curve.capacity};
    const attainable=Math.min(...Object.values(limits));
    const paths=curve.cases.map(({volume})=>{
      let balance=-m.upfront,peak=m.upfront,trough=balance,capitalGap=0,prior=0;
      let recovery:number|null=null,suspended:number|null=null;
      const changes=[];
      for(let month=1;month<=q.horizon;month++){
        const n=Math.floor(Math.min(volume,month*monthly,volume*month/Math.max(1,m.ramp)));
        const {pretax,bills}=calculate(n,prior);
        peak=Math.max(peak,bills-balance);
        capitalGap=Math.max(capitalGap,Math.ceil((n*riskUnit-v.room)*v.target)-balance);
        if(!v.open||month>v.months||peak>v.cash||capitalGap||n>attainable)suspended??=month;
        const before=balance;
        balance+=pretax;
        trough=Math.min(trough,balance);
        if((before<0)!==(balance<0))changes.push({month,before,after:balance});
        if(balance<0)recovery=null;
        else recovery??=month;
        prior=n;
      }
      return {volume,installed:prior,changes,peak,trough,balance,capitalGap,cashGap:Math.max(0,peak-v.cash),
        suspended,recovery,funded:suspended===null&&prior===volume&&volume<=attainable?recovery:null};
    });
    return {...curve,limits,monthly,attainable,margin,
      binding:Object.keys(limits).filter(k=>limits[k as keyof typeof limits]===attainable),
      atCapacity:calculate(curve.capacity).pretax,atLimit:calculate(attainable).pretax,paths,
      cases:curve.cases.map((p,i)=>({...p,payback:paths[i]?.funded??null}))};
  }));
}
