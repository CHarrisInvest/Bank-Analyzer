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
import type {BusinessCase,FundKind} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import {treasuryYield,type MarketRates} from '../bank/market-rates';
import {MONTHS_PER_YEAR as YEAR} from '../core/time';
import {monthlyHazard} from '../credit/losses';
import type {GameState} from '../game/state';
import {costOf,fundRulesOf,type Desk} from './community';
import {carried,committed,invested,promised} from './community-book';
import {benefits,fundMonth,takenBack,type Fund} from './community-funds';
import {indication} from './economics';
import {allocate,unpack} from './profit';

/** Where the desk would sit: `assets` of the bank, `shared` a month's allocated costs and `setup` what opening it takes, cents. */
export interface Resources {readonly assets:number;readonly shared:number;readonly setup:number;readonly rates:MarketRates}
/** One case: where prices stand in their ranges (nothing is the cheapest fund and the dearest loan), how much is on offer against the usual, and whether times are bad. */
export interface CommunityQuote {readonly price:number;readonly volume:number;readonly partner:boolean;readonly stress:boolean}

const sum=(xs:readonly number[])=>xs.reduce((n,x)=>n+x,0),mean=(xs:readonly number[])=>sum(xs)/xs.length;
const along=([a,b]:readonly [number,number],at:number)=>a+(b-a)*at;
/** What the accounts charge a desk over the Treasury curve (`closingMatch`, `profit.ts`): the spread of borrowing for a year or longer on all it holds, and the right to repay early on its loans, which alone have it. */
export const overCurve=(c:Catalog,kind:'loan'|'fund'|'deposit')=>c.config.borrowing.homeLoanBank.termSpread+(kind==='loan'?c.config.profit.optionLoan:0);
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
 const odds=monthlyHazard(t.failure*(stress?q.study.stress:1));
 // The curve's rate for the time its money is out, half the way to the last month, and what the accounts add to it.
 const months=service+law.compliance-1,funding=treasuryYield(rates,Math.ceil(months/2))+overCurve(c,'fund');
 const follow=partner?(carried:number)=>carried*q.service/YEAR:()=>q.monitor*amount/ticket;
 let f:Fund|null={kind,service,amount,funded:payment,balance:payment,credits:Math.round(amount/price),losses:Math.round(amount*t.losses),got:[]};
 const cash=[-payment],earned=[0],held=[amount];
 for(let m=1;f;m++){
  const opened:Fund=f,r=fundMonth(x.credits,opened,m,x.year(m),t.share,false,x.rate,odds),back=sum(r.taken.map(y=>y[1])),brought=r.credit+x.rate*r.loss-back;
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
 const q=c.config.community,{study,funds:f}=q,tax=fundRulesOf(c),after=1-tax.rate,at=x.price;
 const units=(['lihtc','nmtc'] as const).map(kind=>followFund(c,kind,along(f[kind].price,at),x.stress,x.partner,r.rates)),weights=[f.housing,1-f.housing];
 const of=(v:(u:FundUnit)=>number)=>sum(units.map((u,i)=>v(u)*Number(weights[i])));
 // Yearly, for each dollar kept paid in: what is earned over a share's life, by the years it runs.
 const earns=of(u=>sum(u.earned)/u.months*YEAR),carries=of(u=>mean(u.held)),brings=of(u=>u.credits*Math.min(1,u.credits?tax.credits[u.kind].years.length*YEAR/u.months:0)),years=of(u=>u.months/YEAR);
 const costs=(teams:number)=>after*YEAR*(costOf(c,x.partner,teams,true,[],'open').cost+r.shared),cost=costs(1),ticket=of(u=>mean(f[u.kind].sizes)),capital=r.assets*study.capital;
 const income=r.assets*study.income*(x.stress?study.tax:1);
 // On offer over a share's life; the 15% limit on what is carried and promised; a team's span; and the tax credits may pay.
 const bounds={offers:YEAR*f.monthly*(1-f.bad)*x.volume*ticket*years,limit:capital*q.limit/carries,team:q.team.span*ticket,tax:income*c.config.tax.federalRate*tax.credits.limit/brings};
 const available=Math.floor(Math.min(...Object.values(bounds))),year=(paid:number)=>Math.round(paid*earns-cost);
 const step=q.funds.lihtc.sizes[0] as number,curve=Array.from({length:Math.floor(available/step)+1},(_,k)=>year(k*step));
 const turns=(xs:readonly number[])=>xs.flatMap((v,k)=>k&&Number(xs[k-1])>=0!==v>=0?[k*step]:[]);
 // The same with as many teams as it takes and nothing else to hold it: each further team is a step in the costs, and may undo a profit.
 const most=Math.min(bounds.offers,bounds.limit,bounds.tax),stepped=Array.from({length:Math.floor(most/step)+1},(_,k)=>Math.round(k*step*earns-costs(Math.max(1,Math.ceil(k*step/bounds.team)))));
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
 const margin=along(q.loan.spread,1-at)-overCurve(c,'loan')-q.loan.failure*q.loan.severity*(x.stress?study.stress:1)-(x.partner?q.service:0);
 // Deposits alone, less what a failure costs over the insured part of each.
 const {sizes,insured,failure,severity,spread}=q.deposit,open=sum(sizes.map(n=>Math.max(0,n-insured)))/sum(sizes);
 const held=along(spread,1-at)-overCurve(c,'deposit')-failure*severity*open*(x.stress?study.stress:1)-(x.partner?q.service:0);
 return {units:units.map(({kind,price,yield:rate,months})=>({kind,price,yield:rate,months})),earns,cost:Math.round(cost),bounds,available,
  binding:Object.entries(bounds).filter(([,v])=>Math.floor(v)===available).map(([k])=>k),curve,crossings:turns(curve),stepped:turns(stepped),breakEven,attainable:breakEven!==null&&breakEven<=available,
  atAvailable:year(available),trough:Math.round(trough),cumulative:Math.round(value),payback:value>=0&&last<study.horizon?last+1:null,
  loans:{margin,breakEven:margin>0?Math.ceil(cost/after/margin):null},deposits:{margin:held,breakEven:held>0?Math.ceil(cost/after/held):null}};
}
export type CommunityStudy=ReturnType<typeof studyCommunity>;
/** Where a case stands against the bands frozen in config: what each kind of fund yields, what must be paid in to cover the desk, and the months to earn back its setup and early losses. */
export function communityBands(c:Catalog,z:Pick<CommunityStudy,'units'|'breakEven'|'payback'>){
 const {bands}=c.config.community.study,within=(v:number|null,[low,high]:readonly [number,number])=>v===null?null:v<low?'below':v>high?'above':'within';
 return {lihtc:within(z.units.find(u=>u.kind==='lihtc')?.yield??null,bands.lihtc),nmtc:within(z.units.find(u=>u.kind==='nmtc')?.yield??null,bands.nmtc),invested:within(z.breakEven,bands.invested),months:within(z.payback,bands.months)};
}

/**
 * What the business might fetch, and what a partner's desk would change, on the last twelve closes (12 §5). The
 * price of the going business is one figure and what it holds another: loans, deposits and shares are assets of
 * the bank, and a share sold would be sold for what it should still bring, with what a failure could take back.
 */
export function communityValuation(c:Catalog,s:GameState,b:BusinessCase,d:Desk|undefined){
 const rows=d?.history.slice(-YEAR)??[],now=rows.at(-1),first=rows[0],line='business.'+b.id,partner=b.terms.route.mode==='partner',rules=fundRulesOf(c);
 const facts=rows.flatMap(h=>{const a=s.management.history[h.month];return a?allocate(unpack(c,a),a.method).filter(f=>f.entity>0&&f.product===line):[];});
 const annual=YEAR/Math.max(1,rows.length),year=(f:(x:(typeof facts)[number])=>number)=>Math.round(annual*sum(facts.map(f)));
 // Credits are paid for in tax, not in income: the year's after-tax result is grossed up to the pretax income that would leave as much.
 const revenue=year(f=>f.interestIncome+f.ftp),net=year(f=>f.net),pretax=Math.round(net/(1-rules.rate));
 // Quality: what is neither late nor short of the money or the credits it was signed for. Growth: over the year.
 const book=now?.book??[],sound=book.filter(h=>!h.late&&(!h.fund||h.fund.credits+sum(h.fund.got.map(g=>g[1]))>0)),held=committed(book);
 const quality=held?committed(sound)/held:0,growth=first?.stock&&now?now.stock/first.stock-1:0,worth=(stress:boolean)=>indication(c.config.profit,revenue,pretax,quality,growth,stress);
 const shares=book.flatMap(h=>h.fund&&(h.kind==='lihtc'||h.kind==='nmtc')?[{id:h.id,kind:h.kind,carried:h.balance,promised:h.amount-h.funded,left:benefits(h.fund.credits,h.fund.losses,rules.rate),
  atRisk:sum(h.fund.got.map(g=>takenBack(rules.credits[h.kind as FundKind],Math.max(0,s.meta.monthIndex-Number(h.fund?.service)),g[1])))}]:[]);
 const cost=Math.round(annual*sum(rows.map(h=>h.cost))),partnerCost=YEAR*costOf(c,true,1,true,book,'open').cost,left=pretax+cost,share=left>0?(left-(cost-partnerCost))/left:NaN;
 return {
  months:rows.length,revenue,net,pretax,quality,growth,
  sale:{indication:worth(false),adverse:worth(true),holdings:carried(book),funds:invested(book),shares,offer:b.offer??null,buyer:null,proceeds:0,
   basis:'An indication only, of the desk and its people. There is no buyer, and nothing is paid or handed over before a closing on the marketplace. What the bank holds stands beside it and stays the bank’s: loans and deposits run to their end, and a share of a tax credit fund brings its credits to whoever holds it, so what is left of them and what a failure could still take back are shown for each.'},
  // `evenShare` is null where nothing was earned to compare, and where even all of a partner's offers would leave less.
  conversion:!d||partner?null:{cost,partnerCost,saved:cost-partnerCost,contribution:left,evenShare:left>0&&share<=1?Math.max(0,share):null,proceeds:0,
   basis:'A conversion signs the end of this desk’s intake and files a partner’s for its own reviews and first payment. This desk’s holdings run to their end; none is handed over.'},
  obligations:{promised:promised(book),unpaid:now?.unpaid??0},
 };
}
