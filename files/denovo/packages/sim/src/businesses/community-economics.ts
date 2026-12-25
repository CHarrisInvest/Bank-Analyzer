/**
 * Catalog 37 (12 §4.7; 9.P1 common contract): what a community development desk would earn, on stated
 * conditions. A read model for the break-even study: nothing here is drawn, posted or kept.
 *
 * A share of a tax credit fund is carried through `fundMonth`, the engine's own month, from its signature to
 * the last month watched, with the usual failures taken month by month. What it earns after tax each month is
 * its credits and the tax its losses save, less what its cost runs off by, what is written down or taken back,
 * and what its money and its following cost after tax. The desk's costs stand against that, at any amount kept
 * paid in. Loans to community funds and deposits stand beside it with the margin they are offered at.
 */
import type {FundKind} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import {treasuryYield,type MarketRates} from '../bank/market-rates';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import {monthlyHazard} from '../credit/losses';
import {costOf,fundRulesOf} from './community';
import {fundMonth,type Fund} from './community-funds';

/** Where the desk would sit: `assets` of the bank, `shared` a month's allocated costs and `setup` what opening it takes, cents. */
export interface Resources {readonly assets:number;readonly shared:number;readonly setup:number;readonly rates:MarketRates}
/** One case: where prices stand in their ranges (nothing is the cheapest fund and the dearest loan), how much is on offer against the usual, and whether times are bad. */
export interface CommunityQuote {readonly price:number;readonly volume:number;readonly partner:boolean;readonly stress:boolean}

const sum=(xs:readonly number[])=>xs.reduce((n,x)=>n+x,0),mean=(xs:readonly number[])=>sum(xs)/xs.length;
const along=([a,b]:readonly [number,number],at:number)=>a+(b-a)*at;
/** The yearly rate, twelve times the monthly one, at which a run of cash is worth nothing today. It is money out first, then in. */
export function yieldOf(cash:readonly number[]){
 const worth=(r:number)=>cash.reduceRight((n,x)=>n/(1+r)+x,0);
 let low=-.05,high=.1;
 if(worth(low)<=0||worth(high)>=0)return null;
 for(let k=0;k<80;k++){const r=(low+high)/2;if(worth(r)>0)low=r;else high=r;}
 return low*YEAR;
}

/** A share of a fund as signed, by month from its signature: its cash after tax with every credit used, what it earns after tax before the desk, and what it keeps promised or carried. */
export function followFund(c:Catalog,kind:FundKind,price:number,stress:boolean,partner:boolean,rates:MarketRates){
 const q=c.config.community,t=q.funds[kind],x=fundRulesOf(c),law=x.credits[kind],after=1-x.rate;
 // The middle of what is on offer, large enough that a cent is nothing.
 const amount=1e10,ticket=mean(t.sizes),service=t.service[Math.floor(t.service.length/2)] as number,payment=amount/t.draws;
 const failed=monthlyHazard(t.failure*(stress?q.study.stress:1))*t.share;
 // The curve's rate for the time its money is out: half the way to the last month.
 const months=service+law.compliance-1,funding=treasuryYield(rates,Math.ceil(months/2));
 const follow=partner?(carried:number)=>carried*q.service/YEAR:()=>q.monitor*amount/ticket;
 let f:Fund|null={kind,service,amount,funded:payment,balance:payment,credits:Math.round(amount/price),losses:Math.round(amount*t.losses),got:[]};
 const cash=[-payment],earned=[0],held=[amount];
 for(let m=1;f;m++){
  const opened:Fund=f,r=fundMonth(x.credits,opened,m,x.year(m),failed,false,x.rate),back=sum(r.taken.map(y=>y[1])),brought=r.credit+x.rate*r.loss-back;
  const due=m%q.loan.interval===0&&m/q.loan.interval<t.draws?payment:0,cost=after*follow(opened.balance);
  f=r.fund;
  // What failed of a promise is no longer owed: the installments that are left share it.
  const paid=f&&due?Math.min(due,f.amount-f.funded):0;
  if(f)f={...f,funded:f.funded+paid,balance:f.balance+paid};
  cash.push(brought-paid);
  earned.push(brought-r.amortized-r.impaired-after*opened.balance*funding/YEAR-cost);
  held.push(f?f.balance+f.amount-f.funded:0);
 }
 const scale=(xs:readonly number[])=>xs.map(v=>v/amount);
 return {kind,price,months:cash.length-1,funding,yield:yieldOf(cash),cash:scale(cash),earned:scale(earned),held:scale(held),credits:1/price/law.years.length};
}
export type FundUnit=ReturnType<typeof followFund>;

/** The study at one quote: what a desk earns in a year at any amount kept paid in to funds, each change of sign, what bounds it, and the path from its setup. */
export function studyCommunity(c:Catalog,r:Resources,x:CommunityQuote){
 const q=c.config.community,{study,funds:f}=q,tax=fundRulesOf(c),after=1-tax.rate,at=study.prices[0]===undefined?0:x.price;
 const units=(['lihtc','nmtc'] as const).map(kind=>followFund(c,kind,along(f[kind].price,at),x.stress,x.partner,r.rates)),weights=[f.housing,1-f.housing];
 const of=(v:(u:FundUnit)=>number)=>sum(units.map((u,i)=>v(u)*Number(weights[i])));
 // Yearly, for each dollar kept paid in: what is earned over a share's life, by the years it runs.
 const earns=of(u=>sum(u.earned)/u.months*YEAR),carries=of(u=>mean(u.held)),brings=of(u=>u.credits*Math.min(1,u.credits?tax.credits[u.kind].years.length*YEAR/u.months:0)),years=of(u=>u.months/YEAR);
 const cost=after*YEAR*(costOf(c,x.partner,1,true,[],'open').cost+r.shared),ticket=of(u=>mean(f[u.kind].sizes)),capital=r.assets*study.capital;
 const income=r.assets*study.income*(x.stress?study.tax:1);
 // On offer over a share's life; the 15% limit on what is carried and promised; a team's span; and the tax credits may pay.
 const bounds={offers:YEAR*f.monthly*(1-f.bad)*x.volume*ticket*years,limit:capital*q.limit/carries,team:q.team.span*ticket,tax:income*c.config.tax.federalRate*tax.credits.limit/brings};
 const available=Math.floor(Math.min(...Object.values(bounds))),year=(paid:number)=>Math.round(paid*earns-cost);
 const step=q.funds.lihtc.sizes[0] as number,curve=Array.from({length:Math.floor(available/step)+1},(_,k)=>year(k*step));
 const crossings=curve.flatMap((v,k)=>k&&Number(curve[k-1])>=0!==v>=0?[k*step]:[]);
 const breakEven=earns>0?Math.ceil(cost/earns):null;
 // The path: as much signed each month as fills what is available over the ramp, then only what replaces the shares that end.
 let value=-r.setup*after,trough=value,last=0;
 const signed:number[]=[];
 for(let m=1;m<=study.horizon;m++){
  signed.push((m<=study.ramp?available/study.ramp:0)+sum(units.map((u,i)=>m>u.months?Number(signed[m-1-u.months])*Number(weights[i]):0)));
  value+=sum(units.map((u,i)=>Number(weights[i])*sum(u.earned.map((e,age)=>e*(signed[m-1-age]??0)))))-cost/YEAR;
  trough=Math.min(trough,value);
  if(value<0)last=m;
 }
 // Loans alone, at the spread a case offers: what must be out to cover the same desk.
 const margin=along(q.loan.spread,1-at)-c.config.profit.optionLoan-q.loan.failure*q.loan.severity*(x.stress?study.stress:1)-(x.partner?q.service:0);
 return {units:units.map(({kind,price,yield:rate,months})=>({kind,price,yield:rate,months})),earns,cost:Math.round(cost),bounds,available,
  binding:Object.entries(bounds).filter(([,v])=>Math.floor(v)===available).map(([k])=>k),curve,crossings,breakEven,attainable:breakEven!==null&&breakEven<=available,
  atAvailable:year(available),trough:Math.round(trough),cumulative:Math.round(value),payback:value>=0&&last<study.horizon?last+1:null,
  loans:{margin,breakEven:margin>0?Math.ceil(cost/after/margin):null}};
}
export type CommunityStudy=ReturnType<typeof studyCommunity>;
