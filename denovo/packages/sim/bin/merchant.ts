import {bankConfig,type BusinessTerms,type Acquiring,type MerchantAction} from '@denovo/config';
import {engine,play,sign,desk,row,opening} from './ndfi';
import type {GameState} from '../src/index';
import {setup} from './treasury';
export {engine,play,sign,desk,row,setup};
export const models=['referral','iso','own'] as const;
export function quote(model:Acquiring['model'],line='merchant'):BusinessTerms{
  const q=bankConfig.merchant;
  return {line,merchant:{model,processor:'atlas',accepted:true,expires:180,margin:q.reference,concentration:.25,
    ...(model==='own'?{network:'central',pci:true}:{})},
    route:model==='own'?{mode:'build',producers:2,rampMonths:3,platformCents:10000000}:
      {mode:'partner',counterparty:'atlas',bankShare:model==='iso'?q.isoShare:q.residual,setupCents:1000000}};
}
export const install=(model:Acquiring['model'],retain=true)=>opening(quote(model),retain);
export function order(s:GameState,merchant:MerchantAction){
  const d=desk(s);
  if(!d)throw Error('Unfunded');
  sign(s,{service:{month:s.meta.monthIndex,lines:[{id:1,policy:d.policy,merchant}]}});
}
export function competing(parent=false){
  const s=engine.newGame({...setup,charter:'national'});
  sign(s,{modes:{securities:'manual'},...(parent?{filings:{bhc:true}}:{})});
  play(s,parent?4:1);
  if(parent){
    const price=engine.common(s).prices.find(p=>p.action==='placement')?.quote;
    if(!price||!s.organization.parent)throw Error('No parent capital');
    sign(s,{common:{authorized:true,action:'placement',shares:300000,issuer:2,price:price.price,minimum:1,settle:6}});
    play(s,4);
  }
  const start=s.meta.monthIndex;
  sign(s,{business:{action:'launch',id:1,month:start,terms:quote('referral')}});
  sign(s,{business:{action:'launch',id:2,month:start,terms:quote('iso',parent?'merchantCompany':'merchantSub')}});
  play(s,8);
  sign(s,{entityOrders:[{id:2,month:s.meta.monthIndex,action:'capitalize',amount:50000000}]});
  play(s);
  sign(s,{entityOrders:[1,2].map(id=>({id,month:s.meta.monthIndex,action:'commit',amount:1000000}))});
  play(s,10);
  return s;
}

import {entriesBetween,periodRecord} from '../src/accounting/ledger';
import {leafOf} from '../src/accounting/coa';
import {unpack,allocate} from '../src/businesses/profit';
import {deskEconomics} from '../src/businesses/economics';
import {outlook} from '../src/businesses/merchant-economics';
import {worksheet} from './merchant-study';
function need<T>(v:T|null|undefined){
  if(v===undefined||v===null)throw Error('Missing merchant evidence');
  return v;
}
// Invented seed selected for a concentration event at index 24. All
// decisions and the entire history run on the production configuration.
export function adverseOpening(seed='ACQUIRE-88'){
  const s=engine.newGame({...setup,seed});
  sign(s,{modes:{securities:'manual'}});
  play(s);
  sign(s,{business:{month:1,id:1,action:'launch',terms:quote('own')}});
  play(s,9);
  if(s.businesses.cases[0]?.status==='expired')sign(s,{business:{month:10,id:1,action:'renew'}});
  play(s);
  sign(s,{entityOrders:[{id:1,month:11,action:'commit',amount:10000000}]});
  play(s);
  return s;
}
const methods=['revenue','rwa'] as const;
export function study(s:GameState){
  const d=need(desk(s)),t=need(s.businesses.cases[0]?.terms.merchant);
  const v=outlook(t,need(row(s)));
  return methods.map(method=>{
    const result=need(deskEconomics(engine.catalog,s,d,method));
    return {method,terms:v,...result,curves:worksheet(result.model,v)};
  });
}

// Rebuild the closing ledger in cents from the signed terms and clearing
// quantities. Only posting dimensions identify the actual cash and fees.
export function installation(model:Acquiring['model'],retain=true,adverse=false){
  const s=adverse?adverseOpening():install(model,retain),c=engine.catalog,ledger=s.bank.ledger;
  function posted(m:number,code:string){
    const at=leafOf(c.chart,code);
    return entriesBetween(ledger,m,m).flatMap(e=>e.lines).reduce((n,l)=>
      n+(l.account===at&&l.dims?.line==='business.1'?l.amount:0),0);
  }
  let cash=posted(11,c.roles.cash),peak=-cash,restricted=0;
  if(cash!==(model==='own'?-10000000:-1000000))throw Error('Missing signed investment');
  const paths=[cash,cash],months=[];
  let operating;
  const due=new Map<number,{reserve:number;claim:number;use:number}>();
  let estate=0,outgoing=0;
  for(let i=0;i<36;i++){
    if(i===12)operating=study(s);
    if(adverse&&i===13)sign(s,{business:{action:'runoff',month:s.meta.monthIndex,id:1}});
    if(adverse&&i===14)order(s,{action:'transfer',counterparty:'recipient',cost:100000});
    play(s);
    const h=need(row(s)),x=need(h.merchant),m=h.month;
    const active=x.carry.held||!h.staffing||!h.operational||(!h.authority&&!x.input.runoff&&model!=='referral')?
      0:h.served-Math.min(h.won,h.served)*.4;
    const vol=Math.round(active*30000000/12);
    const processed=vol-Math.round(vol*.02);
    const negotiated=Math.max(.003,Math.min(.006,.0045*(1+({premium:1.1,standard:1,discount:.9}[h.price]-1)*.5)));
    const margin=Math.round(processed*negotiated);
    const share={own:1,iso:.45,referral:.15}[model],risk={own:1,iso:.35,referral:0}[model];
    const income=Math.round(margin*share)+(model==='referral'&&active?Math.round(h.won*.6*10000):0);
    const provider=margin-Math.round(margin*share);
    const charges=margin+Math.round(processed*.017)+Math.round(processed*.001)+Math.round(processed*.0005);
    const security=Math.round(processed*.025*risk);
    const unsettled=model==='own'?processed-charges-security:0;
    const fraud=Math.round(processed*.0004*risk*(x.input.stress?1.5:1));
    const failed=x.input.failed?Math.round(processed*.25):0;
    const disputed=Math.round((processed-failed)*.003*(x.input.stress?1.5:1));
    const normal=Math.round(disputed*.5*risk);
    due.set(m+2,{reserve:security,claim:normal+Math.round(failed*.18*risk),
      use:Math.min(security,normal+Math.round(failed*.025*risk))});
    const recovery=x.carry.held?0:estate;
    let claims=0;
    restricted+=security+unsettled;
    if(!x.carry.held){
      restricted-=outgoing;
      outgoing=0;
      for(const [at,lot] of due)if(at<=m){
        claims+=lot.claim-lot.use;
        restricted-=lot.reserve;
        due.delete(at);
      }
    }
    estate+=Math.round(claims*.2)-recovery;
    outgoing+=unsettled;
    const cost=h.payroll+h.severance+h.fixed+h.termination+h.step+h.unitCost+Math.round(income*.1)+fraud+claims-recovery+
      Math.round(h.prices*(h.stock*250+(model==='own'&&h.fixed?1500000:0)+2500*h.won+(x.finding?150000:0)))+(h.handoff?.cost??0);
    const flow=posted(m,c.roles.cash);
    const held=periodRecord(ledger,m).closing[leafOf(c.chart,'1690')];
    const links=h.merchantLinks;
    const prior=desk(s)?.history.at(-2);
    const leads=prior?.merchant?.active&&prior.authority?Math.max(0,prior.won-prior.cross)*.1:0;
    if(x.defaulted!==failed||x.disputes!==disputed||x.carry.settlement!==outgoing||
      (links&&(leads!==links.leads||links.accounts!==links.balance/links.unit||links.accounts>leads+1e-9))||
      x.volume!==vol||x.active!==active||x.margin!==negotiated||x.charges!==charges||x.partner!==provider||x.income!==income||
      x.withheld!==security||x.restricted!==restricted||held!==restricted||x.fraud!==fraud||x.loss!==claims||x.recovered!==recovery||
      (links&&links.balance>Number(s.bank.deposits.inflow[c.deposits.findIndex(p=>p.id==='dda_business')]))||
      posted(m,'7190')!==-income||flow!==income-cost-h.shared)throw Error('Unreconciled merchant close '+m);
    peak=Math.max(peak,cost+h.shared-cash);cash+=flow;
    const facts=unpack(c,need(s.management.history[m]));
    const contributions=methods.map((method,j)=>{
      const selected=need(allocate(facts,method).find(r=>r.entity===1&&r.product==='business.1'));
      const units=facts.filter(r=>r.entity===1&&!['tax','legacy','shared'].includes(r.line));
      const costs:Record<string,number>={};
      for(const pool of facts){
        const k=pool.driver;
        if(!k)continue;
        const weights=units.map(r=>k!=='overhead'?r[k]:method==='rwa'?r.rwa:
          Math.max(0,r.interestIncome-r.interestExpense+r.noninterestIncome+r.securitiesGains+r.ftp));
        const total=weights.reduce((v,n)=>v+n,0);
        if(!total)continue;
        let cumulative=0,prev=0;
        weights.forEach((w,i)=>{
          cumulative+=w;
          const amount=Math.sign(pool.noninterestExpense)*Math.round(Math.abs(pool.noninterestExpense)*(cumulative/total));
          if(units[i]?.product==='business.1')costs[k]=(costs[k]??0)+amount-prev;
          prev=amount;
        });
      }
      const net=income-cost-Object.values(costs).reduce((v,n)=>v+n,0);
      if(selected.pretax!==net||selected.ftp||selected.balance!==restricted)throw Error('Unreconciled contribution');
      paths[j]=Number(paths[j])+net;
      return {method,costs,net,accumulated:paths[j],selected};
    });
    const funds=need(h.resources);
    months.push({h,cash,peak,cashFloorGap:Math.max(0,-funds.cash),capitalGap:Math.max(0,
      Math.ceil((restricted-need(h.resources).room-(prior?.merchant?.restricted??0))*funds.target)),contributions,status:s.businesses.cases[0]?.status});
  }
  const history=months;
  const reports=methods.flatMap(method=>(['month','quarter','ytd','trailing'] as const).map(span=>{
    const r=engine.profitability(s,{span,method});
    const line=r.health.find(r=>r.name==='merchant');
    if(r.totals.net!==r.statement.income.totals.netIncome||line?.fees!==history.filter(x=>x.h.month>=r.from&&x.h.month<=r.to).reduce((n,x)=>n+x.h.revenue,0))throw Error('Unreconciled statement');
    return {method,span,from:r.from,to:r.to,line,peer:r.peer,totals:r.totals};
  }));
  engine.load(engine.save(s));
  return {model,retain,adverse,operating,closing:study(s),months,reports,events:s.businesses.events};
}
export function example(){
  const s=adverseOpening('ACQUIRE-2162');
  play(s,13);
  const held=need(row(s)?.merchant).restricted;
  order(s,{action:'reconcile',processor:'atlas',verified:true,held});
  play(s);
  sign(s,{business:{action:'restart',month:s.meta.monthIndex,id:1}});
  play(s);
  const interruption={held,history:desk(s)?.history.slice(-4),events:s.businesses.events,study:study(s)};
  return {interruption,bands:bankConfig.merchant.bands,installations:models.map(model=>installation(model)),
    automatic:installation('own',false),failure:installation('own',true,true),competition:[false,true].map(parent=>{
      const s=competing(parent);
      engine.load(engine.save(s));
      return {parent,services:s.entityBooks?.services,events:s.businesses.events,
        results:engine.profitability(s,{scope:parent?'consolidated':'company',span:'trailing'}).health};
    })};
}
