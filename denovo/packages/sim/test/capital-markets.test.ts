import {describe,expect,it} from 'vitest';
import fc from 'fast-check';
import type {UnderwriterPolicy} from '@denovo/config';
import type {GameState} from '../src/index';
import {bankConfig} from '@denovo/config';
import {leafOf} from '../src/accounting/coa';
import {credit,debit,post} from '../src/accounting/ledger';
import type {MarketRates} from '../src/bank/market-rates';
import {activity,choose,close,demand,netCapital,solicit,type Deal,type Mandate,type Position} from '../src/businesses/capital-markets-book';
import {clearUnderwriting,costUnderwriting,lockUnderwriting,settleUnderwriting} from '../src/businesses/capital-markets';
import {cents} from '../src/core/money';
import {ask,balance,bench,bounds,child,company,desk,last,need,partner,take,terms} from '../bin/capital-markets';
import {setup} from '../bin/servicing';

const b=bench(),{engine,play,sign}=b,c=engine.catalog,q=bankConfig.capitalMarkets;
const rates=need(setup.rates);
/** The ten-year Treasury moved by `by`, everything else as it was. */
const moved=(r:MarketRates,by:number):MarketRates=>({...r,curveYields:r.curveYields.map((y,i)=>r.curveMonths[i]===120?y+by:y)});
/** The game has no economy here: a move is put into its rates after the desk has seen the last close. */
function shift(s:GameState,by:number){s.rates=moved(s.rates,by);}
/** Present value of a monthly coupon and par at the end, term by term. */
function worthOf(coupon:number,market:number,months:number){
 let v=0,d=1;
 for(let k=1;k<=months;k++){d/=1+market/12;v+=coupon/12*d;}
 return v+d;
}
const posted=(s:GameState,month:number,ledger=s.bank.ledger)=>{
 const out:Record<string,number>={};
 for(const e of ledger.journal)if(e.period===month&&e.source.startsWith('underwriting.')&&e.source!=='underwriting.office')
  for(const l of e.lines){const code=need(c.chart.leaves[l.account]).code;out[code]=(out[code]??0)+l.amount;}
 return Object.fromEntries(Object.entries(out).filter(([,v])=>v));
};

describe('a signed issue',()=>{
 it('ties to a hand journal: bought at the signed coupon, sold at the market, the rest kept at a bid',()=>{
  const s=b.working(),[x]=ask(s,{security:'go',par:300000000}),before=need(s.bank.capital);
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:[take(need(x))]}});
  // $3,000,000 of a bank-qualified ten-year issue at 60 bp. Treasuries at 4.47% give 74% and 10 bp more: 3.4078%.
  shift(s,.005);
  const month=s.meta.monthIndex;
  play(s);
  const h=last(s),coupon=.74*.0447+.001,market=.74*.0497+.001;
  expect(h.deals).toEqual([{mandate:x,allotment:300000000,coupon:expect.closeTo(coupon,12) as number,by:'order'}]);
  // Investors: 85%, less 25 points a point of the 37 bp move, and the month's draw.
  const wanted=.85-25*(market-coupon)+.15*need(h.noise[0]);
  const sold=Math.floor(300000000*wanted/500000)*500000,left=300000000-sold,price=worthOf(coupon,market,120);
  expect(price).toBeLessThan(.971);
  const proceeds=Math.round(sold*price),value=Math.round(left*price*(1-.0025)),fee=1800000,execution=750000+150000,payout=360000;
  expect(h.placed).toEqual([{issuer:need(x).issuer,allotment:300000000,fee,sold,proceeds,cleared:0,dumped:0,execution}]);
  const loss=300000000-proceeds-value;
  expect(loss).toBeGreaterThan(0);
  expect(posted(s,month)).toEqual({'1120':fee-300000000+proceeds-execution-payout,'1350':value,'7188':-fee,'7189':loss,'8390':execution,'8110':payout});
  expect(balance(engine,s.bank.ledger,'1350')).toBe(value);
  expect(h).toMatchObject({fee,trading:-loss,inventory:value,interest:0,forced:false,failed:''});
  expect(need(s.bank.capital).period).toBe(before.period+1);
  // Next month: a coupon on what was held, a third of it sold at the bid, the rest marked again a month nearer to maturity,
  // a sixtieth of the way down the curve to the five-year yield.
  play(s);
  const n=last(s),again=worthOf(coupon,.74*(.0497-(.0497-.0421)/60)+.001,119),part=Math.floor(left*.33/500000)*500000;
  const interest=Math.round(left*coupon/12),basis=Math.round(value*part/left),got=Math.round(part*again*(1-.0025)),rest=Math.round((left-part)*again*(1-.0025));
  expect(posted(s,month+1)).toEqual({'1120':interest+got,'4227':-interest,'1350':rest-value,'7189':value-got-rest});
  expect(n.sales).toEqual([{issuer:need(x).issuer,interest,par:part,basis,proceeds:got,kept:value-basis,all:false}]);
  expect(balance(engine,s.bank.ledger,'1350')).toBe(rest);
 });
 it('gains on bonds left when yields fall, and never sells a new issue over par',()=>{
  const s=b.working(),[x]=ask(s,{security:'go',par:300000000});
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:[take(need(x))]}});
  shift(s,-.001);play(s);
  const h=last(s),p=need(h.placed[0]),left=300000000-p.sold;
  expect(p.proceeds).toBe(p.sold);
  expect(left).toBeGreaterThan(0);
  expect(h.trading).toBe(Math.round(left*worthOf(.74*.0447+.001,.74*.0437+.001,120)*.9975)-left);
  expect(h.trading).toBeGreaterThan(0);
 });
 it('books a partner’s several account at the bank’s share alone: its part of the issue, the fee less the lead’s fifth',()=>{
  const s=b.working({...terms,route:partner}),[x]=ask(s,{security:'revenue',par:300000000,spread:.008});
  const h=b.send(s,{takes:[take(need(x))]});
  // 40% of $3,000,000 is $1,200,000. 80 bp of it is $9,600, of which the lead keeps $1,920.
  expect(h.placed[0]).toMatchObject({allotment:120000000,fee:768000,execution:750000+60000});
  expect(h.payroll).toBe(Math.round(35000000*1.32/12));
  expect(balance(engine,s.bank.ledger,'1350')).toBe(h.inventory);
 });
 it('is carried by the subsidiary that signed it, out of its own cash, and never by the bank',()=>{
  const s=b.working(company),[x]=ask(s,{security:'go',par:150000000}),l=()=>child(s).ledger;
  const cash=balance(engine,l(),'1120'),month=s.meta.monthIndex;
  const h=b.send(s,{takes:[take(need(x))]});
  expect(h.placed[0]).toMatchObject({allotment:150000000,fee:900000,execution:825000});
  expect(posted(s,month)).toEqual({});
  expect(posted(s,month,l())['1350']).toBe(h.inventory);
  expect(balance(engine,l(),'1350')).toBe(h.inventory);
  expect(balance(engine,s.bank.ledger,'1350')).toBe(0);
  expect(balance(engine,l(),'1120')).toBe(cash+h.cash-h.paid-need(s.entityBooks?.children[0]?.history.at(-1)).settlement.federal.paid);
  expect(s.bank.underwriting).toBeUndefined();
 });
});

describe('what a desk may sign',()=>{
 it('refuses conduit issues in every mode, at the order and at the signature, and revenue issues of a bank that is not well capitalized',()=>{
  const s=b.working();
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:bounds}});play(s);
  for(const mode of ['manual','policy','delegated'] as const){
   sign(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:{...bounds,mode}}});play(s);
   const [x]=ask(s,{security:'conduit',par:200000000,spread:.01});
   expect(engine.submitDecisions(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:[take(need(x))]}}).ok).toBe(false);
   play(s);
   expect(last(s).deals).toEqual([]);
   if(mode!=='manual')expect(last(s).refusals).toEqual([{issuer:need(x).issuer,by:mode,reason:'Not bank-eligible'}]);
  }
  const [go,revenue]=ask(s,{security:'go',par:200000000},{security:'revenue',par:200000000});
  s.bank.capital={...need(s.bank.capital),wellCapitalized:false,category:'adequatelyCapitalized'};
  const order=(x:Mandate)=>({underwriting:{id:1,month:s.meta.monthIndex,takes:[take(x)]}});
  expect(engine.submitDecisions({...s},order(need(revenue))).ok).toBe(false);
  expect(engine.submitDecisions({...s},order(need(go))).ok).toBe(true);
 });
 const book:Position[]=[{issuer:9,security:'go',qualified:true,coupon:.03,due:60,opened:1,par:100000000,value:100000000}];
 const policy:UnderwriterPolicy={...bounds,mode:'manual'};
 const mandates:Mandate[]=[[1,'go',300000000,.006],[2,'revenue',300000000,.009],[3,'go',300000000,.004]].map(([issuer,security,par,spread])=>
  ({issuer,security,par,spread,kind:'underwriting',qualified:security==='go',months:120}) as Mandate);
 const evidence={reason:'',well:true,capital:3000000000,cash:1e12,slots:3};
 const order=(xs:Mandate[])=>({month:4,id:1,takes:xs.map(take)});
 const run=(o:Partial<Parameters<typeof choose>[1]>)=>choose(c,{line:'muniDealer',month:4,offers:mandates,book:[],order:undefined,policy,evidence,rates,share:1,...o});
 const reason=(o:Parameters<typeof run>[0])=>run(o).refusals.map(r=>r.reason);
 it('signs at each limit and not one cent over it',()=>{
  const one=[need(mandates[0])];
  // The purchase is $3,000,000 less $18,000 of spread, with $9,000 of closing costs.
  const cost=300000000-1800000+900000;
  expect(run({order:order(one),evidence:{...evidence,cash:cost}}).deals).toHaveLength(1);
  expect(reason({order:order(one),evidence:{...evidence,cash:cost-1}})).toEqual(['Cash']);
  expect(run({order:order(one),evidence:{...evidence,capital:1200000000}}).deals).toHaveLength(1);
  expect(reason({order:order(one),evidence:{...evidence,capital:1199999999}})).toEqual(['Capital limit for one issue']);
  // Held $1,000,000 and three issues: half of capital is reached by the second.
  expect(run({order:order(mandates),book,evidence:{...evidence,capital:1400000000}}).deals.map(d=>d.mandate.issuer)).toEqual([1,2]);
  // The same shares of a subsidiary's own equity: $12,000,000 carries one issue of $3,000,000, and with $1,000,000 held a second one takes $14,000,000.
  const own={line:'muniDealerCompany',book};
  expect(run({...own,order:order(one),evidence:{...evidence,capital:1200000000}}).deals).toHaveLength(1);
  expect(reason({...own,order:order(one),evidence:{...evidence,capital:1199999999}})).toEqual(['Capital limit for one issue']);
  const two=mandates.slice(0,2);
  expect(run({...own,order:order(two),evidence:{...evidence,capital:1400000000}}).deals).toHaveLength(2);
  expect(reason({...own,order:order(two),evidence:{...evidence,capital:1399999999}})).toEqual(['Capital limit for all issues']);
  expect(run({...own,order:order(one),evidence:{...evidence,cash:cost}}).deals).toHaveLength(1);
  expect(reason({...own,order:order(one),evidence:{...evidence,cash:cost-1}})).toEqual(['Cash']);
  expect(reason({order:order(mandates),evidence:{...evidence,slots:2}})).toEqual(['Team capacity']);
  expect(reason({order:order(one),evidence:{...evidence,reason:'Hiring'}})).toEqual(['Hiring']);
  expect(reason({order:order([need(mandates[1])]),evidence:{...evidence,well:false}})).toEqual(['Revenue issue needs a well capitalized bank']);
  expect(reason({order:order([{...need(mandates[0]),spread:.007}])})).toEqual(['Mandate withdrawn or changed']);
 });
 it('holds a subsidiary to a quarter of its own equity: signs the issue at the limit, refuses it one cent over, and keeps the evidence',()=>{
  const par=225000000,s=b.working(company),equity=()=>need(need(engine.businesses(s).cases[0]?.underwriting).capital);
  // A month with no issue costs the same as the last: fresh equity to the cent makes the close four times the issue.
  const cost=last(s).cost,want=4*par-equity()+cost;
  expect(want).toBeGreaterThan(0);
  for(const short of [0,1]){
   const x=engine.load(engine.save(s));
   sign(x,{entityOrders:[{id:1,month:x.meta.monthIndex,action:'capitalize',amount:want-short}]});play(x);
   expect(need(engine.businesses(x).cases[0]?.underwriting).capital).toBe(4*par-short);
   const [o]=ask(x,{security:'go',par});
   const h=b.send(x,{takes:[take(need(o))]});
   expect(h.evidence.capital).toBe(4*par-short);
   if(short)expect(h).toMatchObject({deals:[],bought:0,refusals:[{issuer:need(o).issuer,by:'order',reason:'Capital limit for one issue'}]});
   else expect(h).toMatchObject({bought:par,forced:false,refusals:[]});
   const bad=engine.load(engine.save(x));
   last(bad).evidence.capital+=100;
   expect(()=>engine.load(engine.save(bad))).toThrow();
  }
 });
 it('reckons a broker-dealer’s net capital to the cent, for the line whose row asks for it',()=>{
  // 7% of $1,000,000 held and $3,000,000 signed for, over $250,000.
  const equity=28000000+25000000;
  expect(netCapital(c,equity,100000000,300000000)).toEqual({equity,haircut:28000000,required:25000000,excess:0});
  expect(netCapital(c,equity-1,100000000,300000000).excess).toBe(-1);
  expect(netCapital(c,equity,100000001,300000000)).toMatchObject({haircut:28000001,excess:-1});
 });
 it('lets a policy sign inside the player’s bounds alone, best fee first, and a department head less',()=>{
  const by=(p:Partial<UnderwriterPolicy>,o={})=>run({policy:{...bounds,...p},...o}).deals.map(d=>[d.mandate.issuer,d.by]);
  expect(by({mode:'manual'})).toEqual([]);
  expect(by({commitment:0})).toEqual([]);
  expect(by({commitment:299999999})).toEqual([]);
  expect(by({})).toEqual([[2,'policy'],[1,'policy'],[3,'policy']]);
  expect(by({revenue:false})).toEqual([[1,'policy'],[3,'policy']]);
  expect(by({spread:.005})).toEqual([[2,'policy'],[1,'policy']]);
  expect(by({inventory:600000000})).toEqual([[2,'policy'],[1,'policy']]);
  expect(by({inventory:600000000},{book})).toEqual([[2,'policy']]);
  // Two of three places, no spread under 50 bp, nothing in a stressed market.
  expect(by({mode:'delegated'})).toEqual([[2,'delegated'],[1,'delegated']]);
  const stressed={...rates,creditSpread:bankConfig.marketDynamics.loans.nonbank.normalSpread+.05};
  expect(by({mode:'delegated'},{rates:stressed})).toEqual([]);
  expect(by({mode:'policy'},{rates:stressed})).toHaveLength(3);
  // The player's own signature goes first and may pass the bounds of the policy.
  expect(run({policy:{...bounds,commitment:0},order:order([need(mandates[2])])}).deals.map(d=>d.by)).toEqual(['order']);
  expect(by({override:true})).toEqual([]);
 });
 it('says in the change list what a policy signed and why it left the rest, and never signs for a new desk',()=>{
  const s=b.working();
  sign(s,{modes:{staffing:'policy'}});play(s);
  ask(s,{security:'go',par:300000000});play(s);
  expect(last(s)).toMatchObject({policy:{mode:'policy',commitment:0},deals:[]});
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:{...bounds,spread:.0055}}});play(s);
  const [x,y]=ask(s,{security:'go',par:300000000},{security:'go',par:300000000,spread:.0052});play(s);
  expect(last(s).deals.map(d=>[d.mandate.issuer,d.by])).toEqual([[need(x).issuer,'policy']]);
  const line=s.changes.findLast(x=>x.control==='business.underwriting.1');
  expect(line).toMatchObject({month:last(s).month,mode:'policy'});
  expect(line?.to).toContain('Signed municipal issuer '+need(x).issuer+' for 300000000 cents (policy)');
  expect(line?.to).toContain(need(y).issuer+': Under the least spread');
 });
 it('takes an order once, for its own month and for a client who asked',()=>{
  const s=b.working(),[x]=ask(s,{security:'go',par:300000000}),t=take(need(x)),month=s.meta.monthIndex;
  const ok=(o:object)=>engine.submitDecisions({...s},{underwriting:{id:1,month,takes:[t],...o}}).ok;
  for(const o of [{month:month-1},{month:month+1},{id:2},{takes:[{...t,issuer:t.issuer+1}]},{takes:[{...t,par:t.par+500000}]},{takes:[{...t,spread:.0061}]},{takes:[{...t,security:'revenue'}]}])expect(ok(o)).toBe(false);
  sign(s,{underwriting:{id:1,month,takes:[t]}});
  expect(engine.submitDecisions(s,{underwriting:{id:1,month,takes:[t]}}).ok).toBe(false);
  play(s);
  // A client waits one month: last month's mandate is gone, and an unknown bond cannot be cleared.
  expect(engine.submitDecisions({...s},{underwriting:{id:1,month:month+1,takes:[t]}}).ok).toBe(false);
  expect(engine.submitDecisions({...s},{underwriting:{id:1,month:month+1,clear:[t.issuer+1]}}).ok).toBe(false);
  const h=b.send(s,{clear:[t.issuer]});
  expect(h.sales).toMatchObject([{issuer:t.issuer,all:true,kept:0}]);
  expect(h.inventory).toBe(0);
 });
});

describe('a closing the entity cannot carry',()=>{
 /** Signs, then loses all but `left` cents of the subsidiary's cash before 11a: the desk's own steps of a month. */
 function short(left:number){
  const s=b.working(company),[x]=ask(s,{security:'go',par:150000000});
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:[take(need(x))]}});
  lockUnderwriting(c,s);clearUnderwriting(s,null);costUnderwriting(c,s);
  const l=child(s).ledger,gone=balance(engine,l,'1120')-left;
  post(c.chart,l,{period:s.meta.monthIndex,phase:'opex',source:'test.loss',lines:[debit('8390',cents(gone)),credit('1120',cents(gone))]});
  settleUnderwriting(c,s,null);
  return {s,h:last(s),cash:balance(engine,l,'1120')};
 }
 it('clears every bond left at the deeper concession when cash runs short after the signature',()=>{
  // Investors take 85%. The rest needs $225,000 and there is $100,000: it goes at a point under the market.
  const {s,h,cash}=short(50000000);
  expect(h).toMatchObject({forced:false});
  expect(cash).toBe(50000000-150000000+127500000+900000-825000-180000);
  const thin=short(10000000);
  expect(thin.h).toMatchObject({forced:true,failed:'',inventory:0,trading:-225000});
  expect(thin.h.placed[0]).toMatchObject({sold:127500000,cleared:22500000,dumped:22275000});
  expect(thin.cash).toBe(10000000+900000-225000-825000-180000);
  expect(thin.s.businesses.events.at(-1)?.message).toContain('cleared at a concession');
  expect(s.businesses.cases[0]?.status).toBe('effective');
 });
 it('defaults on the closing, earns nothing and stops taking clients when even that does not pay',()=>{
  const {s,h,cash}=short(100000);
  expect(h).toMatchObject({failed:'Closing failed for want of cash',deals:[],fee:0,bought:0,inventory:0,cash:0});
  expect(h.refusals.at(-1)).toMatchObject({by:'order',reason:h.failed});
  expect(cash).toBe(100000);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  // The failed closing has to be a month behind it before the desk may ask to restart.
  expect(engine.submitDecisions(s,{business:{id:1,month:s.meta.monthIndex,action:'restart'}}).ok).toBe(false);
 });
});

describe('properties',()=>{
 const deal=(security:'go'|'revenue',par:number,coupon:number):Deal=>({allotment:par,coupon,by:'order',mandate:{issuer:5001,kind:'underwriting',security,qualified:false,par,months:120,spread:.006}});
 it('conserves every cent: cash, bonds and income tie at any price, and par sold and kept is par signed',()=>{
  fc.assert(fc.property(fc.integer({min:1,max:8000}),fc.integer({min:0,max:900}),fc.integer({min:-300,max:900}),fc.integer({min:0,max:400}),fc.integer({min:-100,max:100}),fc.boolean(),(units,bps,by,widen,noise,forced)=>{
   const par=units*500000,r={...moved(rates,by/10000),creditSpread:bankConfig.marketDynamics.loans.nonbank.normalSpread+widen/10000};
   const opening:Position[]=[{issuer:4001,security:'revenue',qualified:false,coupon:bps/10000,due:30,opened:4,par,value:par}];
   const x=close(c,{month:5,deals:[deal('go',par,bps/10000)],partner:false,clears:[],all:false,rates:r,noise:[noise/100],forced},opening);
   expect(x.cash+x.inventory-par).toBe(x.fee+x.interest+x.trading-x.execution-x.payout);
   const p=need(x.placed[0]);
   expect(p.sold+p.cleared+(x.book.find(y=>y.issuer===5001)?.par??0)).toBe(par);
   for(const n of [x.cash,x.trading,x.inventory,p.sold,p.proceeds,p.dumped])expect(Number.isSafeInteger(n)).toBe(true);
   if(forced)expect(x.book).toEqual([]);
   // The same month again is the same month.
   expect(close(c,{month:5,deals:[deal('go',par,bps/10000)],partner:false,clears:[],all:false,rates:r,noise:[noise/100],forced},opening)).toEqual(x);
  }));
 });
 it('loses more, and sells less, the further rates and spreads rise',()=>{
  const at=(by:number,widen:number)=>{
   const r={...moved(rates,by),creditSpread:bankConfig.marketDynamics.loans.nonbank.normalSpread+widen},d=deal('revenue',1000000000,.8*.0447+.0025);
   return {demand:demand(c,r,d,0),trading:close(c,{month:5,deals:[d],partner:false,clears:[],all:false,rates:r,noise:[0],forced:false},[]).trading,busy:activity(c,r,{rise:by,gap:0})};
  };
  const [calm,rise,stress]=[at(0,0),at(.01,0),at(.01,.02)];
  expect(calm.demand).toBeCloseTo(.85,12);
  expect(rise.demand).toBeCloseTo(.85-25*.008,12);
  expect(stress.demand).toBeLessThan(rise.demand);
  expect(stress.trading).toBeLessThan(rise.trading);
  expect(rise.trading).toBeLessThan(calm.trading);
  expect(calm.busy).toBe(1);
  expect(rise.busy).toBeCloseTo(.75,12);
  expect(stress.busy).toBeLessThan(rise.busy);
 });
 it('draws lumpy clients of the configured kinds, each named by its month and a number',()=>{
  let seed=7;
  const draw=()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
  const months=Array.from({length:400},(_,m)=>solicit(c,rates,m,1,1,1,draw)),all=months.flat();
  expect(all.length/400).toBeGreaterThan(3.7);expect(all.length/400).toBeLessThan(4.3);
  expect(Math.min(...months.map(x=>x.length))).toBeLessThanOrEqual(1);
  expect(new Set(all.map(x=>x.issuer)).size).toBe(all.length);
  for(const [m,xs] of months.entries())for(const x of xs){
   expect(Math.floor(x.issuer/1000)).toBe(m+1);
   expect(x.par%500000).toBe(0);
   expect(x.qualified).toBe(x.security==='go'&&x.par<=1000000000);
   expect(q.flow.months).toContain(x.months);
  }
  expect(solicit(c,rates,3,1,q.climate.least,1,()=>.9)).toEqual([]);
 });
});

describe('forecasts and saves',()=>{
 it('draws no client in a forecast, carries what is held, and gives the worker’s copy the same answer without touching the game',()=>{
  const s=b.working();
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:bounds}});play(s);
  const [x]=ask(s,{security:'go',par:300000000}),before=engine.hash(s);
  const order={id:1,month:s.meta.monthIndex,takes:[take(need(x))]},preview=engine.previewUnderwriting(s,order,{months:3});
  expect(preview.result.ok).toBe(true);
  expect(engine.hash(s)).toBe(before);
  // The issue signed closes in the first month, at what investors are expected to take, and nobody new asks in any of the three.
  const seen=need(preview.forecast).businesses.map(m=>need(m[0]?.underwriting));
  expect(seen.map(h=>[h.bought,h.offers.length])).toEqual([[300000000,0],[0,0],[0,0]]);
  expect(need(seen[0]).placed[0]?.sold).toBe(255000000);
  sign(s,{underwriting:order});
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(preview.forecast);
 });
 it('continues the same after a reload, bounds a long history, and refuses an altered close',()=>{
  const s=b.working();
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:bounds}});play(s,14);
  expect(desk(s).history.some(h=>h.deals.length)).toBe(true);
  const [x]=ask(s,{security:'go',par:300000000});
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:[take(need(x))]}});
  const bytes=engine.save(s),copy=engine.load(bytes);
  play(s,2);play(copy,2);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  const saved=engine.save(s),spoil=(f:(s:GameState)=>void)=>{const x=engine.load(saved);f(x);expect(()=>engine.load(engine.save(x))).toThrow();};
  for(const k of ['fee','trading','inventory','interest','cash','bought','cost','payroll','unpaid','stock','busy'] as const)spoil(x=>{last(x)[k]+=k==='busy'?9:1;});
  spoil(x=>{need(last(x).book[0]).par+=500000;});
  spoil(x=>{need(last(x).book[0]).coupon+=.001;});
  spoil(x=>{need(desk(x).history.find(h=>h.deals.length)?.deals[0]).allotment-=500000;});
  spoil(x=>{need(desk(x).history.find(h=>h.deals.length)?.deals[0]).by='order';});
  spoil(x=>{last(x).noise=[2];});
  spoil(x=>{last(x).offers=[{issuer:1,kind:'underwriting',security:'go',qualified:true,par:500000,months:120,spread:.006}];});
  spoil(x=>{last(x).rates={...last(x).rates,prime:.2};});
  spoil(x=>{last(x).evidence.capital++;});
  spoil(x=>{desk(x).seats++;});
  spoil(x=>{desk(x).expires++;});
  spoil(x=>{need(x.bank.underwriting).interest++;});
  spoil(x=>{need(x.entityBooks).underwriters=[];});
  spoil(x=>{x.bank.ledger.balances[leafOf(c.chart,'1350')]=0;});
 });
 it('runs a team on the seeded streams alone: the same seed is the same game, another asks other clients',()=>{
  const twice=[b.working(),b.working()].map(s=>{play(s,6);return engine.hash(s);});
  expect(twice[0]).toBe(twice[1]);
  const other=b.working(terms,undefined,'OTHER-1');
  expect(JSON.stringify(last(other).offers)).not.toBe(JSON.stringify(last(b.working()).offers));
 });
});
