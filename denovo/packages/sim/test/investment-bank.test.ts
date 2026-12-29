import {describe,expect,it} from 'vitest';
import fc from 'fast-check';
import {bankConfig,type UnderwriterPolicy} from '@denovo/config';
import type {GameState} from '../src/index';
import {credit,debit,post} from '../src/accounting/ledger';
import type {MarketRates} from '../src/bank/market-rates';
import {choose,close,demand,netCapital,permits,type Deal,type Mandate,type Position} from '../src/businesses/capital-markets-book';
import {clearUnderwriting,costUnderwriting,lockUnderwriting,settleUnderwriting} from '../src/businesses/capital-markets';
import {bankActivity,bankDrawable,bankSolicit,closing,placeable,sharePrice,type Engagement,type Market} from '../src/businesses/investment-bank';
import {cents} from '../src/core/money';
import {balance,child,desk,last,need} from '../bin/capital-markets';
import {ask,bankBench,bounds,order,partner,take,terms} from '../bin/investment-bank';
import {setup} from '../bin/servicing';

const b=bankBench(),{engine,play,sign}=b,c=engine.catalog,rates=need(setup.rates);
const bytes=engine.save(b.working()),fresh=()=>engine.load(bytes);
/** Investment-grade bonds of ten years as the fixture's market has them: the ten-year Treasury at 4.47% and 110 bp. */
const COUPON=.0557;
/** Present value of a monthly coupon and par at the end, term by term. */
function worthOf(coupon:number,market:number,months:number){
 let v=0,d=1;
 for(let k=1;k<=months;k++){d/=1+market/12;v+=coupon/12*d;}
 return v+d;
}
/** What the desk posted in a month but its office costs, by account; money in is above zero. */
const posted=(s:GameState,month:number)=>{
 const out:Record<string,number>={};
 for(const e of child(s).ledger.journal)if(e.period===month&&e.source.startsWith('underwriting.')&&e.source!=='underwriting.office')
  for(const l of e.lines){const code=need(c.chart.leaves[l.account]).code;out[code]=(out[code]??0)+l.amount;}
 return Object.fromEntries(Object.entries(out).filter(([,v])=>v));
};
const own=(s:GameState,code:string)=>balance(engine,child(s).ledger,code);

describe('three kinds of mandate, each by hand figures',()=>{
 it('underwrites bonds: buys the issue, sells what investors take, earns the spread once and carries the rest at market with taxable coupons',()=>{
  const s=fresh(),cash=own(s,'1120'),month=s.meta.monthIndex;
  const [x]=ask(s,{ask:'corporate'}),h=b.send(s,{takes:[take(need(x))]}),p=need(h.placed[0]);
  // $6,000,000 at 1%: $60,000 of spread. $75,000 of closing costs and 2 bp of par, $1,200. Bankers keep three tenths of the fee.
  expect(p).toMatchObject({allotment:600000000,fee:6000000,execution:7500000+120000});
  expect(h.payout).toBe(1800000);
  expect(h.deals[0]?.coupon).toBeCloseTo(COUPON,12);
  // Nothing moved in the month: investors take 90% and 15 points either way by chance, in whole $1,000, at par.
  const sold=Math.min(600000000,Math.floor(600000000*(.9+.15*need(h.noise[0]))/100000)*100000),left=600000000-sold;
  expect([p.sold,p.proceeds]).toEqual([sold,sold]);
  expect(left).toBeGreaterThan(0);
  const kept=Math.round(left*.995);
  expect(posted(s,month)).toEqual({'1120':sold-600000000+6000000-7620000-1800000,'1350':kept,'7188':-6000000,'7189':left-kept,'8390':7620000,'8110':1800000});
  expect([own(s,'1350'),own(s,'1120')]).toEqual([kept,cash+h.cash-h.cost]);
  expect(balance(engine,s.bank.ledger,'1350')).toBe(0);
  // The next month: a coupon on all of it, a third sold half a point under the market, the rest marked a month nearer its end.
  play(s);
  const n=last(s),part=Math.floor(left*.33/100000)*100000,interest=Math.round(left*COUPON/12);
  // One month nearer, the curve between five years at 4.21% and ten at 4.47% gives a little less yield.
  const again=worthOf(COUPON,.0421+(.0447-.0421)*(119-60)/60+.011,119),basis=Math.round(kept*part/left),got=Math.round(part*again*.995),rest=Math.round((left-part)*again*.995);
  expect(posted(s,month+1)).toEqual({'1120':interest+got,'4228':-interest,'1350':rest-kept,'7189':kept-got-rest});
  expect(n.sales).toEqual([{issuer:need(x).issuer,interest,par:part,basis,proceeds:got,kept:kept-basis,all:false,taxed:true}]);
 });
 it('underwrites shares: no coupon, a larger spread, and a price of their own',()=>{
  const s=fresh(),month=s.meta.monthIndex,[x]=ask(s,{ask:'equity'}),h=b.send(s,{takes:[take(need(x))]}),p=need(h.placed[0]);
  // $6,000,000 at 6% is $360,000, less $150,000 of closing costs and $108,000 for the bankers.
  expect(p).toMatchObject({allotment:600000000,fee:36000000,execution:15000000});
  const sold=Math.min(600000000,Math.floor(600000000*(.9+.2*need(h.noise[0]))/100000)*100000),left=600000000-sold,kept=Math.round(left*.98);
  expect(left).toBeGreaterThan(0);
  expect(posted(s,month)).toEqual({'1120':sold-600000000+36000000-15000000-10800000,'1350':kept,'7188':-36000000,'7189':left-kept,'8390':15000000,'8110':10800000});
  // Half is sold in the next month at the same price, 2% under; no dividend is earned.
  const half=Math.max(100000,Math.floor(left*.5/100000)*100000);
  play(s);
  expect(last(s).sales).toMatchObject([{interest:0,par:half,proceeds:Math.round(half*.98),taxed:true}]);
  expect(own(s,'4228')+own(s,'4227')).toBe(0);
  // After three months what is left goes, 5% under.
  play(s,2);
  expect(last(s).book).toEqual([]);
  expect(last(s).sales.every(v=>v.all&&v.proceeds===Math.round(v.par*.95))).toBe(true);
 });
 it('places debt as agent: a fee on what finds an investor, and no bond, no loan and no commitment anywhere',()=>{
  for(let i=0,seen=0;seen<2&&i<8;i++){
   const s=engine.load(bytes);
   if(i)play(s,i);
   const month=s.meta.monthIndex,twin=engine.load(engine.save(s)),[x]=ask(s,{ask:'placement'}),h=b.send(s,{takes:[take(need(x))]});
   ask(twin);play(twin);
   const taken=.85+.4*need(h.noise[0]);
   // The client withdraws if less than half is offered; otherwise 1.5% of what is placed, in whole $1,000.
   const placed=taken<.5?0:Math.min(3000000000,Math.floor(3000000000*taken/100000)*100000),fee=Math.round(placed*.015),bonus=Math.round(fee*.3);
   if(placed)seen++;
   expect(h.placed).toEqual([{issuer:need(x).issuer,allotment:0,fee,sold:0,proceeds:0,cleared:0,dumped:0,execution:3000000,agent:placed}]);
   expect(posted(s,month)).toEqual({'1120':fee-3000000-bonus,...(fee?{'7188':-fee}:{}),'8390':3000000,...(bonus?{'8110':bonus}:{})});
   expect(h).toMatchObject({bought:0,inventory:0,trading:0,rwa:0,book:[],agency:fee,engagements:[]});
   // The bank is the bank it would have been: no loan asked for, made or promised.
   expect(JSON.stringify(s.bank.loans)).toBe(JSON.stringify(twin.bank.loans));
   expect(s.bank.ledger.balances).toEqual(twin.bank.ledger.balances);
  }
 });
 it('advises on sales: costs at once, a fee only when a sale closes, and nothing when it does not',()=>{
  const s=fresh(),month=s.meta.monthIndex,xs=ask(s,...Array.from({length:6},()=>({ask:'company' as const}))),h=b.send(s,{takes:xs.map(take)});
  // Six sales of $25,000,000, due in six months, at 2.6%. $25,000 each to begin with, and no fee yet.
  expect(posted(s,month)).toEqual({'1120':-15000000,'8390':15000000});
  expect(h.engagements).toEqual(xs.map(x=>({issuer:x.issuer,par:2500000000,spread:.026,signed:month,due:month+6,index:1})));
  play(s,5);
  expect(desk(s).history.slice(-5).map(h=>[h.fee,h.engagements?.length,h.evidence.slots])).toEqual(Array.from({length:5},()=>[0,6,0]));
  play(s);
  const end=last(s),fees=end.noise.map(u=>(u+1)/2<.6?65000000:0);
  expect(end.advised).toEqual(xs.map((x,i)=>({issuer:x.issuer,par:2500000000,completed:!!fees[i],fee:fees[i]})));
  // Six of ten close. Here some did and some did not.
  const total=fees.reduce<number>((n,x)=>n+x,0),bonus=Math.round(total*.3);
  expect(total).toBeGreaterThan(0);expect(total).toBeLessThan(6*65000000);
  expect(posted(s,month+6)).toEqual({'1120':total-bonus,'7188':-total,'8110':bonus});
  expect(end).toMatchObject({engagements:[],inventory:0,bought:0,fee:total,agency:total});
 });
 it('takes a partner’s share of each kind, for its own part of the fee less a fifth',()=>{
  const s=b.working({...terms,route:partner}),xs=ask(s,{ask:'corporate',par:1500000000},{ask:'placement'},{ask:'company'}),h=b.send(s,{takes:xs.map(take)});
  // 40% of $15,000,000 is $6,000,000: $60,000 of spread less $12,000 to the lead.
  expect(h.placed[0]).toMatchObject({allotment:600000000,fee:4800000});
  const placed=need(h.placed[1]).agent??0;
  expect(placed).toBeLessThanOrEqual(1200000000);
  expect(h.placed[1]?.fee).toBe(Math.round(placed*.015*.8));
  expect(h.engagements).toMatchObject([{par:1000000000}]);
  // An associate and an analyst, at $350,000 a year and the staff's loading.
  expect(h.payroll).toBe(Math.round(35000000*1.32/12));
  play(s,6);
  const sale=need(last(s).advised?.[0]);
  expect(sale.fee).toBe(sale.completed?Math.round(1000000000*.026*.8):0);
 });
 it('pays its team and its platform with no mandate at all',()=>{
  const s=fresh();
  ask(s);play(s);
  // A director, two associates and two analysts: $1,200,000 a year, a third more for loading, and $68,000 a month beside.
  expect(last(s)).toMatchObject({deals:[],fee:0,payroll:13200000,cost:13200000+6000000+800000,cash:0});
 });
});

describe('the price of shares',()=>{
 const m=bankBench(bankConfig,true);
 it('follows the economy’s own index, a fifth more than it, from the close at which the issue was priced',()=>{
  const s=m.working(),at=m.engine.catalog.macro.layout.at.equityIndex,index=(x:GameState)=>Number(need(x.macro).values[at]);
  const before=index(s),[x]=ask(s,{ask:'equity'}),h=m.send(s,{takes:[take(need(x))]}),after=index(s),p=need(h.placed[0]);
  expect(h.deals[0]?.index).toBe(before);
  expect(after).not.toBe(before);
  expect(h.rates.equity).toBe(after);
  const share=1+1.2*(after/before-1),stress=Math.min(3,Math.max(1,1+bankConfig.sales.market.spreadSensitivity*Math.max(0,need(s.rates.creditSpread)-bankConfig.marketDynamics.loans.nonbank.normalSpread)));
  // 30 points fewer for each tenth the shares have lost since pricing, 20 for each step of stress; a gain adds as much.
  const wanted=Math.min(1,Math.max(0,.9-3*(1-share)-.2*(stress-1)+.2*need(h.noise[0]))),sold=wanted===1?600000000:Math.floor(6000*wanted)*100000;
  expect(p.sold).toBe(sold);
  expect(p.proceeds).toBe(Math.round(sold*Math.min(1,share)));
  expect(h.inventory).toBe(sold===600000000?0:Math.round((600000000-sold)*share*(1-.02*stress)));
 });
 const at=(equity:number,widen=0):Market=>({...rates,equity,creditSpread:bankConfig.marketDynamics.loans.nonbank.normalSpread+widen});
 it('falls to nothing and no lower, takes buyers with it, and makes sales of companies fall through',()=>{
  expect([1,1.1,.9,.5,.1,0].map(n=>Number(sharePrice(c,at(n),1).toFixed(9)))).toEqual([1,1.12,.88,.4,0,0]);
  const deal:Deal={allotment:600000000,coupon:0,by:'order',index:1,mandate:{issuer:5001,kind:'underwriting',security:'equity',qualified:false,par:600000000,months:0,spread:.06}};
  expect([1,.9,.8].map(n=>Number(demand(c,at(n),deal,0).toFixed(9)))).toEqual([.9,.54,.18]);
  // 1.5 points of chance for each point of share prices, 15 for each step of stress, between 10% and 85%.
  expect([1,.9,.8,1.1,1.5,.2].map(n=>Number(closing(c,at(n),1).toFixed(9)))).toEqual([.6,.45,.3,.75,.85,.1]);
  expect(closing(c,at(1,.01),1)).toBeLessThan(.6);
  // A wholly lost position is worth nothing, once: the loss is the value it had.
  const held:Position={issuer:7,security:'equity',qualified:false,coupon:0,due:4,opened:4,par:100000000,value:98000000,index:1};
  const r=close(c,{month:5,line:'investmentBank',deals:[],partner:false,clears:[],all:false,rates:at(.1),noise:[],forced:false},[held]);
  expect(r).toMatchObject({inventory:0,received:0,trading:-98000000});
 });
 it('finds investors for less of a placement as credit tightens, and for none once they offer under half',()=>{
  expect([0,1,-1,-.87].map(n=>Number(placeable(c,at(1),n).toFixed(9)))).toEqual([.85,1,0,.502]);
  expect(placeable(c,at(1),-.88)).toBe(0);
  expect(placeable(c,at(1,.01),0)).toBeLessThan(.85);
 });
});

describe('what the desk may sign',()=>{
 const mandates:Mandate[]=[
  {issuer:1,kind:'underwriting',security:'corporate',qualified:false,par:1000000000,months:120,spread:.01},
  {issuer:2,kind:'underwriting',security:'equity',qualified:false,par:1000000000,months:0,spread:.06},
  {issuer:3,kind:'placement',security:'corporate',qualified:false,par:3000000000,months:120,spread:.015},
  {issuer:4,kind:'advice',security:'company',qualified:false,par:2500000000,months:6,spread:.026}];
 const evidence={reason:'',well:true,capital:20000000000,cash:1e12,slots:6,net:20000000000},manual:UnderwriterPolicy={...bounds,mode:'manual'};
 const run=(xs:Mandate[],o:Partial<Parameters<typeof choose>[1]>={})=>choose(c,{line:'investmentBank',month:4,offers:mandates,book:[],order:{month:4,id:1,takes:xs.map(take)},policy:manual,evidence,rates,share:1,...o});
 const reasons=(xs:Mandate[],o:Parameters<typeof run>[1]={})=>run(xs,o).refusals.map(r=>r.reason);
 const pick=(...is:number[])=>is.map(i=>need(mandates[i-1]));
 it('needs its minimum net capital left after everything it holds and signs for, to the cent',()=>{
  // Held: $2,000,000 of bonds and $1,000,000 of shares. Signed: $10,000,000 of bonds and $10,000,000 of shares.
  const book:Position[]=[{issuer:8,security:'corporate',qualified:false,coupon:.05,due:60,opened:1,par:200000000,value:200000000},{issuer:9,security:'equity',qualified:false,coupon:0,due:1,opened:1,par:100000000,value:100000000,index:1}];
  // 7% of $12,000,000 is $840,000; 15% of $11,000,000 is $1,650,000; $250,000 must remain; the two closings cost $75,000 and $2,000, and $150,000.
  const least=84000000+165000000+25000000+7500000+200000+15000000;
  expect(run(pick(1,2),{book,evidence:{...evidence,net:least}}).deals).toHaveLength(2);
  const short=run(pick(1,2),{book,evidence:{...evidence,net:least-1}});
  expect(short.deals.map(d=>d.mandate.issuer)).toEqual([1]);
  expect(short.refusals).toEqual([{issuer:2,by:'order',reason:'Net capital'}]);
  // The bonds alone, at their own limit.
  const bonds=84000000+15000000+25000000+7700000;
  expect([bonds,bonds-1].map(net=>run(pick(1),{book,evidence:{...evidence,net}}).deals.length)).toEqual([1,0]);
  // The shares first: their 15% counts against the bonds that follow, and against more shares.
  expect(run(pick(2,1),{book,evidence:{...evidence,net:least}}).deals.map(d=>d.mandate.issuer)).toEqual([2,1]);
  expect(run(pick(2,1),{book,evidence:{...evidence,net:least-1}})).toMatchObject({deals:[{mandate:{issuer:2}}],refusals:[{issuer:1,by:'order',reason:'Net capital'}]});
  // $140,000 on the bonds held, 15% of $21,000,000 of shares, the minimum, and two closings of $150,000.
  const more={...need(mandates[1]),issuer:7},twice=14000000+315000000+25000000+30000000,offers=[...mandates,more];
  expect(run([...pick(2),more],{book,offers,evidence:{...evidence,net:twice}}).deals).toHaveLength(2);
  expect(run([...pick(2),more],{book,offers,evidence:{...evidence,net:twice-1}}).refusals).toEqual([{issuer:7,by:'order',reason:'Net capital'}]);
  // A placement and a sale have no haircut: only their own costs must leave the minimum.
  const agent=14000000+15000000+25000000+3000000+2500000;
  expect([agent,agent-1].map(net=>run(pick(3,4),{book,evidence:{...evidence,net}}).deals.length)).toEqual([2,1]);
 });
 it('rounds a haircut up to the cent',()=>{
  expect(netCapital(c,100000000,100,0,0).haircut).toBe(7);
  expect(netCapital(c,100000000,101,0,0).haircut).toBe(8);
  expect(netCapital(c,100000000,0,0,101).haircut).toBe(16);
  expect(netCapital(c,165000000+25000000,0,0,1100000000)).toMatchObject({haircut:165000000,excess:0});
 });
 it('spends money and house limits on commitments alone, and the team on every mandate',()=>{
  // A quarter of $40,000,000 for one issue, half for both.
  expect(run(pick(1,2),{evidence:{...evidence,capital:4000000000}}).deals).toHaveLength(2);
  expect(reasons(pick(1),{evidence:{...evidence,capital:3999999999}})).toEqual(['Capital limit for one issue']);
  expect(reasons(pick(3,4),{evidence:{...evidence,capital:1}})).toEqual([]);
  const costs=3000000+2500000;
  expect([costs,costs-1].map(cash=>run(pick(3,4),{evidence:{...evidence,cash}}).deals.length)).toEqual([2,1]);
  expect(reasons(pick(1),{evidence:{...evidence,cash:1000000000-10000000+7700000-1}})).toEqual(['Cash']);
  expect(reasons(pick(1,2,3,4),{evidence:{...evidence,slots:3}})).toEqual(['Team capacity']);
 });
 it('takes an order only word for word, its kind included, and nothing municipal',()=>{
  const [one]=pick(1),t=take(need(one)),withTake=(x:object)=>run([],{order:{month:4,id:1,takes:[{...t,...x}] as never}}).refusals.map(r=>r.reason);
  for(const x of [{kind:'placement'},{kind:undefined},{security:'equity'},{par:t.par+100000},{spread:.0101},{issuer:5}])expect(withTake(x)).toEqual(['Mandate withdrawn or changed']);
  expect(withTake({})).toEqual([]);
  const muni:Mandate={issuer:6,kind:'underwriting',security:'go',qualified:true,par:300000000,months:120,spread:.006};
  expect(run([muni],{offers:[muni]})).toMatchObject({deals:[],refusals:[{reason:'Outside the line’s authority'}]});
  for(const security of ['go','revenue','conduit','company'] as const)expect(permits(c,'investmentBank','underwriting',security,true)).toBe(false);
  for(const security of ['corporate','equity'] as const)for(const id of ['muniDealer','muniDealerCompany','brokerDealer','syndications'])
   for(const kind of ['underwriting','placement','advice'] as const)expect(permits(c,id,kind,security,true)).toBe(false);
 });
 it('lets a policy sign commitments inside the player’s bounds, and shares, placements and advice only where they are included',()=>{
  const by=(p:Partial<UnderwriterPolicy>,o={})=>run([],{order:undefined,policy:{...bounds,...p},...o}).deals.map(d=>d.mandate.issuer);
  expect(by({mode:'manual'})).toEqual([]);
  // Dearest fee first: $650,000 for the sale, $600,000 for the shares, $450,000 for the placement, $100,000 for the bonds.
  expect(by({})).toEqual([4,2,3,1]);
  expect(by({services:false})).toEqual([2,1]);
  expect(by({equity:false})).toEqual([4,3,1]);
  expect(by({equity:undefined,services:undefined})).toEqual([1]);
  expect(by({commitment:0,inventory:0})).toEqual([4,3]);
  expect(by({commitment:999999999})).toEqual([4,3]);
  expect(by({inventory:1000000000})).toEqual([4,2,3]);
  expect(by({spread:.02})).toEqual([4,2]);
  // Four fifths of three places, and nothing in a stressed market.
  expect(by({mode:'delegated'},{evidence:{...evidence,slots:3}})).toEqual([4,2]);
  const stressed={...rates,creditSpread:bankConfig.marketDynamics.loans.nonbank.normalSpread+.05};
  expect(by({mode:'delegated'},{rates:stressed})).toEqual([]);
  expect(by({mode:'policy'},{rates:stressed})).toHaveLength(4);
 });
 it('opens with every bound shut, and says in the change list what it signed',()=>{
  const s=fresh();
  expect(desk(s).policy).toMatchObject({commitment:0,inventory:0,equity:false,services:false});
  sign(s,{modes:{staffing:'policy'}});play(s);
  ask(s,{ask:'company'},{ask:'corporate'});play(s);
  expect(last(s).deals).toEqual([]);
  sign(s,order(s,{policy:{...bounds,equity:false}}));play(s);
  const xs=ask(s,{ask:'company'},{ask:'corporate'},{ask:'equity'});play(s);
  const id=(i:number)=>need(xs[i]).issuer;
  expect(last(s).deals.map(d=>[d.mandate.issuer,d.by])).toEqual([[id(0),'policy'],[id(1),'policy']]);
  const line=need(s.changes.findLast(x=>x.control==='business.underwriting.1')).to;
  expect(line).toContain('sale advised for client '+id(0));
  expect(line).toContain('bond issue of client '+id(1)+' for 600000000 cents (policy)');
  expect(line).toContain(id(2)+': Share issues left out');
 });
});

describe('a closing the subsidiary cannot carry',()=>{
 /** Signs a bond issue and the sale of a company, then loses all but `left` cents of its cash before 11a. */
 function short(left:number){
  const s=fresh();
  sign(s,order(s,{takes:ask(s,{ask:'corporate'},{ask:'company'}).map(take)}));
  lockUnderwriting(c,s);clearUnderwriting(s,null);costUnderwriting(c,s);
  const l=child(s).ledger,gone=own(s,'1120')-left;
  post(c.chart,l,{period:s.meta.monthIndex,phase:'opex',source:'test.loss',lines:[debit('8390',cents(gone)),credit('1120',cents(gone))]});
  settleUnderwriting(c,s,null);
  return {s,h:last(s)};
 }
 it('defaults on the issue it cannot buy and still takes on the sale, which needs no money but its costs',()=>{
  const {s,h}=short(5000000);
  expect(h.failed).toBe('Closing failed for want of cash');
  expect(h.deals.map(d=>d.mandate.kind)).toEqual(['advice']);
  expect(h.refusals).toEqual([{issuer:need(h.deals[0]).mandate.issuer-1,by:'order',reason:h.failed}]);
  expect(h).toMatchObject({bought:0,fee:0,agency:0,inventory:0,execution:2500000});
  expect(h.engagements).toHaveLength(1);
  expect(own(s,'1120')).toBe(5000000-2500000);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
 });
 it('drops even that where its costs cannot be paid',()=>{
  const {s,h}=short(1000000);
  expect(h.deals).toEqual([]);
  expect(h.refusals).toHaveLength(2);
  expect(own(s,'1120')).toBe(1000000);
  expect(h.engagements).toEqual([]);
 });
});

describe('properties',()=>{
 const market=(index:number,bps:number,widen:number):Market=>({...moved(rates,bps/10000),equity:index/100,creditSpread:bankConfig.marketDynamics.loans.nonbank.normalSpread+widen/10000});
 const moved=(r:MarketRates,by:number):MarketRates=>({...r,curveYields:r.curveYields.map(y=>y+by)});
 it('conserves every cent whatever the market does: cash, securities and income tie, and no fee is earned without a close',()=>{
  fc.assert(fc.property(fc.integer({min:1,max:60000}),fc.integer({min:1,max:60000}),fc.integer({min:1,max:250}),fc.integer({min:-300,max:900}),fc.integer({min:0,max:400}),fc.array(fc.integer({min:-100,max:100}),{minLength:5,maxLength:5}),fc.boolean(),fc.boolean(),
   (bonds,shares,index,bps,widen,noise,forced,joint)=>{
   const r=market(index,bps,widen),deal=(kind:Mandate['kind'],security:Mandate['security'],units:number,spread:number):Deal=>({allotment:units*100000,coupon:kind==='underwriting'&&security==='corporate'?.05:0,by:'order',...(security==='equity'||kind==='advice'?{index:1}:{}),
    mandate:{issuer:5000+units,kind,security,qualified:false,par:units*100000,months:security==='equity'?0:60,spread}});
   const deals=[deal('underwriting','corporate',bonds,.01),deal('underwriting','equity',shares,.06),deal('placement','corporate',bonds,.015),deal('advice','company',shares,.026)];
   const opening:Position[]=[{issuer:4001,security:'corporate',qualified:false,coupon:.05,due:30,opened:4,par:bonds*100000,value:bonds*100000},{issuer:4002,security:'equity',qualified:false,coupon:0,due:4,opened:4,par:shares*100000,value:shares*99000,index:1.1}];
   const advising:Engagement[]=[{issuer:4003,par:shares*100000,spread:.026,signed:1,due:5,index:1},{issuer:4004,par:100000,spread:.02,signed:4,due:10,index:1}];
   const month={month:5,line:'investmentBank',deals,partner:joint,clears:[],all:false,rates:r,noise:noise.map(n=>n/100),forced},x=close(c,month,opening,advising);
   expect(x.cash+x.inventory-(bonds*100000+shares*99000)).toBe(x.fee+x.interest+x.trading-x.execution-x.payout);
   for(const n of [x.cash,x.trading,x.inventory,x.fee])expect(Number.isSafeInteger(n)).toBe(true);
   expect(x.book.every(p=>p.value>=0&&p.par>0)).toBe(true);
   for(const [i,d] of deals.slice(0,2).entries()){const p=need(x.placed[i]);expect(p.sold+p.cleared+(x.book.find(y=>y.issuer===d.mandate.issuer&&y.security===d.mandate.security)?.par??0)).toBe(d.allotment);}
   expect(x.placed[3]?.fee).toBe(0);
   expect(x.advised?.every(a=>a.completed===a.fee>0||a.fee===0)).toBe(true);
   expect(x.agency).toBe(need(x.placed[2]).fee+need(x.advised?.[0]).fee);
   expect(x.engagements?.map(e=>e.issuer)).toEqual([4004,5000+shares]);
   if(forced)expect(x.book).toEqual([]);
   expect(close(c,month,opening,advising)).toEqual(x);
  }));
 });
 it('draws lumpy clients of four kinds, all of them its own, and fewer or more as the market does',()=>{
  let seed=7;
  const draw=()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
  const ordinary={rise:0,gap:0,shares:0},r:Market={...rates,equity:1};
  const months=Array.from({length:4000},(_,m)=>bankSolicit(c,r,m,1,ordinary,1,draw)),all=months.flat();
  // Three quarters of a client a month: a quarter without one is an ordinary thing.
  expect(all.length/4000).toBeGreaterThan(.70);expect(all.length/4000).toBeLessThan(.80);
  const quarters=Array.from({length:1333},(_,i)=>months.slice(3*i,3*i+3).flat().length);
  expect(quarters.filter(n=>!n).length/1333).toBeGreaterThan(.07);
  expect(new Set(all.map(x=>x.issuer)).size).toBe(all.length);
  expect(all.every(x=>x.issuer>=1001&&bankDrawable(c,r,x))).toBe(true);
  for(const x of all.filter(x=>x.kind==='advice')){expect(x.spread).toBeGreaterThanOrEqual(.01);expect(x.spread).toBeLessThanOrEqual(.03);}
  expect(new Set(all.map(x=>x.kind+x.security)).size).toBe(4);
  // Share prices a fifth over their trend: shares +60%, sales +30%, the rest +10%. (.25×1.1+.1×1.6+.2×1.1+.2×1.3)÷.75.
  expect(bankActivity(c,r,ordinary)).toBe(1);
  expect(bankActivity(c,r,{...ordinary,shares:.2})).toBeCloseTo((.25*1.1+.1*1.6+.2*1.1+.2*1.3)/.75,12);
  // Two points more yield: bonds −40%, placements and sales −20%.
  expect(bankActivity(c,r,{...ordinary,rise:.02})).toBeCloseTo((.25*.6+.1+.2*.8+.2*.8)/.75,12);
  expect(bankActivity(c,r,{...ordinary,gap:-.04})).toBeCloseTo((.25*.8+.1*.8+.2*.8+.2*.6)/.75,12);
  expect(bankActivity(c,r,{rise:.05,gap:-.05,shares:-.5})).toBeCloseTo((.25*.05+.1*.05+.2*.05+.2*.05)/.75,12);
 });
});

describe('forecasts',()=>{
 it('bring no client and draw nothing, keep what is in hand, and close a sale that is likelier than not',()=>{
  const s=fresh(),xs=ask(s,{ask:'company'},{ask:'corporate'}),before=engine.hash(s),o={id:1,month:s.meta.monthIndex,takes:xs.map(take)};
  const preview=engine.previewUnderwriting(s,o,{months:8});
  expect(engine.hash(s)).toBe(before);
  const seen=need(preview.forecast).businesses.map(m=>need(m[0]?.underwriting));
  expect(seen.map(h=>h.offers.length)).toEqual(Array.from({length:8},()=>0));
  // At what investors are expected to take, 90%.
  expect(need(seen[0]).placed[0]).toMatchObject({agent:0,fee:0});
  expect(need(seen[0]).placed[1]).toMatchObject({sold:540000000,fee:6000000});
  expect(seen.map(h=>h.advised?.map(a=>[a.completed,a.fee]))).toEqual([[],[],[],[],[],[],[[true,65000000]],[]]);
  sign(s,{underwriting:o});
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:8})).toEqual(preview.forecast);
  // The same sale in a market where shares have lost a third since is expected to fall through.
  expect(closing(c,{...rates,equity:.67},1)).toBeLessThan(.5);
 });
});
