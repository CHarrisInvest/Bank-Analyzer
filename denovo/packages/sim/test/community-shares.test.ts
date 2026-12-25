import {describe,expect,it} from 'vitest';
import {bankConfig,SATISFACTION_DRIVERS} from '@denovo/config';
import type {GameState} from '../src/index';
import {choose,drawable,riskItems,settle,solicit,type Offer} from '../src/businesses/community-book';
import {fundRulesOf,holdingsOf,developmentHeld,welfareCap,welfareCount} from '../src/businesses/community';
import {unfit} from '../src/businesses/community-funds';
import {ratePositions,RATE_LINES} from '../src/bank/rate-positions';
import {craCosts,recordCraMonth,CRA_SUMS,craProducts} from '../src/index';
import {rateCra} from '../src/bank/cra';
import {developmentLevel} from '../src/game/cra';
import {priceLevel} from '../src/game/compliance';
import {bookCommunity,clearCommunity,costCommunity,lockCommunity,settleCommunity} from '../src/businesses/community';
import {setup} from '../bin/servicing';
import {ask,balance,bench,bounds,company,desk,last,need,partner,sub,take,takes,terms} from '../bin/community';

// Shares of tax credit funds in the register: who hears of them, what a paper says, and how they are paid for. What they do to the tax is tested apart.
const b=bench(),{engine,play,sign}=b,c=engine.catalog,q=bankConfig.community,tax=fundRulesOf(c);
const saved=(make:()=>GameState)=>{let bytes:Uint8Array|undefined;return ()=>engine.load(bytes??=engine.save(make()));};
const ready=saved(()=>b.working()),rates=need(setup.rates);
const homes={kind:'lihtc' as const,amount:50000000},market={kind:'nmtc' as const,amount:50000000};
const hold=saved(()=>{const s=ready();b.send(s,takes(...ask(s,[homes])));b.send(s,takes(...ask(s,[market])));return s;});

describe('who offers a share',()=>{
 it('one fund a month at most, whose terms a save can tell from invented ones',()=>{
  // A plain generator: 600 months of offers.
  let seen=0,bad=0,x=30;
  const u=()=>(x=x*16807%2147483647)/2147483647;
  for(let month=0;month<600;month++){
   const xs=solicit(q,rates,month,1,u,0,1,tax),funds=xs.filter(o=>o.fund);
   for(const o of funds)if(o.kind==='lihtc'||o.kind==='nmtc'){seen++;if(unfit(tax.credits,o.kind,need(o.fund).paper,month+1,tax.year))bad++;}
   expect(funds.length<=1&&(!funds.length||funds[0]===xs.at(-1))&&xs.every((o,k)=>o.offer===(month+1)*1000+1+k&&drawable(q,rates,o,{month,tax})&&(!o.fund||!drawable(q,rates,o)))).toBe(true);
  }
  // A third of the months, and a tenth of the papers bad.
  expect(seen).toBeGreaterThan(160);expect(seen).toBeLessThan(240);
  expect(bad).toBeGreaterThan(8);expect(bad).toBeLessThan(35);
 });
 it('refuses a price, a size, a paper or a term that none could have',()=>{
  const x=need(ask(ready(),[homes])[0]),f=need(x.fund),p=need(f.paper),at={month:ready().meta.monthIndex-1,tax};
  expect(drawable(q,rates,x,at)).toBe(true);
  const wrong:Partial<Offer>[]=[{amount:1},{rate:.01},{draws:1},{months:x.months+1},{fund:{...f,price:.83}},{fund:{...f,price:.845}},{fund:{...f,service:13}},{kind:'nmtc'},
   {fund:{...f,paper:{...p,signed:at.month+1}}},{fund:{...f,paper:{...p,service:p.service+1}}},{fund:{...f,paper:{...p,allocated:p.allocated+1}}},{fund:{...f,paper:{...p,income:.9}}},
   {fund:{...f,paper:{...p,signed:p.signed-7,allocated:p.allocated-3}}}];
  for(const w of wrong)expect(drawable(q,rates,{...x,...w},at),JSON.stringify(w)).toBe(false);
  const loan=need(ask(ready(),[{}])[0]);
  expect(drawable(q,rates,{...loan,fund:f},at)).toBe(false);
 });
 it('only a desk of the bank, and only the player signs',()=>{
  const s=ready();
  ask(s,[homes,{amount:25000000}]);
  const h=b.send(s,{policy:{...bounds,total:5e8,each:2.5e8}});
  expect(h.deals.map(x=>x.offer.kind)).toEqual(['loan']);
  expect(h.refusals).toEqual([]);
  for(const t of [sub,company]){
   const x=b.working(t,250000000);
   play(x,12);
   expect(desk(x).history.some(r=>r.offers.some(o=>o.fund))).toBe(false);
  }
 });
});

describe('a share held',()=>{
 it('is paid for in its installments, once, and carried at what is paid',()=>{
  const s=hold(),[home,fund]=last(s).book;
  expect(last(s)).toMatchObject({invested:50000000,drawn:0,lent:0,placed:0,stock:62500000});
  expect(home).toMatchObject({funded:12500000,amount:50000000,fund:{service:need(home).opened+12,credits:Math.round(50000000/.84),losses:50000000,got:[]}});
  expect(fund).toMatchObject({funded:50000000,fund:{service:need(fund).opened+1,credits:Math.round(50000000/.84),losses:0}});
  const paid=[];
  for(let m=0;m<10;m++){play(s);paid.push(last(s).invested);}
  expect(paid).toEqual([0,12500000,0,0,12500000,0,0,12500000,0,0]);
  expect([balance(engine,s.bank.ledger,'1478'),s.bank.community?.funds]).toEqual([last(s).stock,last(s).stock]);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
 });
 it('is an investment in the cash flows: its first payment and each installment, and nothing of it is operating',()=>{
  const s=ready(),x=ready();
  b.send(s,takes(...ask(s,[homes])));ask(x,[]);play(x);
  const flows=(g:GameState)=>need(engine.statements(g,{scope:'bank',span:'month'})).cashFlow,[a,z]=[flows(x),flows(s)];
  expect(z.detail.investing.securitiesAndPlacements-a.detail.investing.securitiesAndPlacements).toBe(-12500000);
  expect(z.investing-a.investing).toBe(-12500000);
  // Operating cash differs by the month's interest the money no longer earns, under half a percent of it.
  expect(a.operating-z.operating).toBeGreaterThan(0);
  expect(a.operating-z.operating).toBeLessThan(62500);
  play(s,3);
  expect(last(s).invested).toBe(12500000);
  expect(need(s.closes.at(-1)).bank.flows.investing.securitiesAndPlacements).toBeLessThanOrEqual(-12500000);
 });
 it('weighs whole, with its installments at a fifth, and has no rate',()=>{
  const s=hold(),book=last(s).book;
  expect(riskItems(q,book,'x',1.5)).toEqual([{id:'x:funds',exposure:62500000,weight:1},{id:'x:undrawn',exposure:7500000,weight:1,offBalance:true}]);
  const capital=need(s.bank.capital);
  expect(capital.items.filter(x=>x.id.startsWith('community')).map(x=>[x.id,x.exposure])).toEqual([['community:1:funds',62500000],['community:1:undrawn',7500000]]);
  expect(capital.offBalanceSheet).toBeGreaterThanOrEqual(37500000);
  const names=ratePositions(c,s.bank,s.rates,s.meta.monthIndex,s.settings.depositAssumptions,12).map(p=>RATE_LINES[p.line]);
  expect(names.some(n=>n==='dueFrom'||n==='loans.specialty')).toBe(false);
  expect(s.bank.community?.loans).toBe(0);
 });
 it('fills the 15% limit with loans, deposits and promises, to the cent',()=>{
  for(const [over,ok] of [[0,true],[1,false]] as const){
   const s=ready(),xs=ask(s,[homes,{amount:25000000},{kind:'deposit',amount:10000000}]);
   need(s.bank.capital as {totalCapital:number}|null).totalCapital=Math.ceil((85000000-over)/.15);
   expect(b.refused(s,b.order(s,takes(...xs)))).toBe(!ok);
   if(ok)expect(welfareCount(c,s).total).toBe(welfareCap(c,need(s.bank.capital).totalCapital));
  }
 });
 it('is no loan to one borrower: the lending limit does not hold it',()=>{
  const s=ready(),xs=ask(s,[market,{amount:25000000}]),evidence={reason:'',capital:1e10,room:1e9,each:1,total:1e9,cash:1e9,slots:2};
  const pick=(o:Offer)=>choose(q,{offers:xs,book:[],order:{id:1,month:0,takes:[take(o)]},policy:{...bounds,mode:'manual'},evidence,rates:s.rates,cycle:1,part:1});
  expect(xs.map(o=>[pick(o).deals.length,pick(o).refusals.map(r=>r.reason)])).toEqual([[1,[]],[0,['Lending limit for one borrower']]]);
 });
 it('waits whole for an installment the bank cannot pay, and takes on nothing meanwhile',()=>{
  const s=hold();
  play(s);
  // Every dollar but one of the installment's has gone by 11a.
  const cash=c.chart.leafByCode.get(c.roles.cash)??-1;
  lockCommunity(c,s);clearCommunity(c,s,()=>.99);bookCommunity(c,s);costCommunity(c,s);
  s.bank.ledger.balances[cash]=12499999;
  settleCommunity(c,s,null,'bank');
  expect(last(s)).toMatchObject({missed:12500000,invested:0});
  expect(last(s).book[0]).toMatchObject({funded:12500000,balance:12500000});
 });
 it('owes less once a part of it has failed, and never takes a payment back',()=>{
  // A tenth of what was still owed goes: $462,500 in all, of which $125,000 is paid.
  const h={...need(last(hold()).book[0]),amount:46250000},paid=[];
  for(let m=h.opened,x=h;m<=h.opened+9;m++){const r=settle(q,[x],[],m,{raw:1e12,free:0,own:false,over:false,stands:true});paid.push(r.invested);x=need(r.book[0]);}
  expect(paid).toEqual([0,0,0,10625000,0,0,11562500,0,0,11562500]);
 });
 it('may be signed on a bad paper, and then brings no credits',()=>{
  const s=ready(),[x]=ask(s,[homes]);
  need(x).fund={...need(need(x).fund),paper:null};
  const h=b.send(s,takes(need(x)));
  expect(h.book[0]?.fund).toMatchObject({credits:0,losses:50000000,paper:null});
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
 });
 it('is shared with a partner in whole lots',()=>{
  const s=b.working({...terms,route:partner}),h=b.send(s,takes(...ask(s,[homes])));
  expect(h.book[0]).toMatchObject({amount:20000000,funded:5000000,fund:{credits:Math.round(20000000/.84),losses:20000000}});
 });
 it('is refused when a save changes what it brings or what its offer said',()=>{
  const s=hold(),bytes=engine.save(s);
  const broken=(f:(x:GameState)=>void)=>{const x=engine.load(bytes);f(x);try{engine.load(engine.save(x));return false;}catch{return true;}};
  const share=(x:GameState)=>need(last(x).book[0]?.fund);
  for(const f of [(x:GameState)=>{share(x).credits++;},(x:GameState)=>{share(x).losses--;},(x:GameState)=>{share(x).service++;},(x:GameState)=>{share(x).price=.85;},(x:GameState)=>{share(x).paper=null;},(x:GameState)=>{share(x).got=[[2027,1]];},(x:GameState)=>{last(x).invested--;}])expect(broken(f),f.toString()).toBe(true);
  expect(broken(()=>undefined)).toBe(false);
 });
});

describe('community development the bank holds (7.5.10 as amended)',()=>{
 const {level,development}=c.config.cra.programs,at=(s:GameState,held:number)=>{const x=last(s).book[0];if(x)x.balance=held;expect(developmentHeld(s)).toBe(held);return s;};
 const cost=(s:GameState,set:number)=>craCosts(c,s,{outreach:0,development:set},s.meta.monthIndex)?.annual[development.line]??0;
 const one=saved(()=>{const s=ready();b.send(s,takes(...ask(s,[market])));return s;});
 /** The level what is held comes to, by hand. */
 const heldOf=(s:GameState)=>developmentHeld(s)/(development.ofTier1*need(s.bank.capital).tier1);
 it('counts first against the level set, and only the rest is paid for',()=>{
  const s=one(),expects=development.ofTier1*need(s.bank.capital).tier1,plain=cost(at(one(),0),1);
  // 5% of tier 1 at 2% a year is what the standard costs.
  expect(plain).toBeCloseTo(expects*development.costRate/100/priceLevel(c,s.meta.monthIndex),6);
  for(const share of [0,.25,1,1.5,3])for(const set of [0,.5,1,2]){
   const x=at(one(),Math.round(share*expects));
   expect(cost(x,set)/plain,share+' '+set).toBeCloseTo(Math.max(0,set-share),6);
   expect(developmentLevel(c,x,set),share+' '+set).toBeCloseTo(Math.min(level.highest,Math.max(set,share)),6);
  }
 });
 it('is told on the act’s view at what is still paid for it, in the month’s dollars',()=>{
  const expects=development.ofTier1*need(one().bank.capital).tier1,shown=(held:number)=>engine.cra(at(one(),Math.round(held*expects))).programs;
  // The level set is the standard. A quarter of it held leaves three quarters of 2% a year of 5% of tier 1.
  expect([0,.25,1,1.5].map(h=>shown(h).developmentCost/(expects*development.costRate/100))).toEqual([1,.75,0,0].map(x=>expect.closeTo(x,6) as number));
  expect(shown(1.5)).toMatchObject({developmentBooked:Math.round(1.5*expects)/100,developmentLevel:expect.closeTo(1.5,6) as number});
 });
 it('with nothing held is what it was to the last bit',()=>{
  const s=ready(),t=Math.max(0,need(s.bank.capital).tier1)/100;
  for(const set of [0,.3,1,2])expect(developmentLevel(c,s,set)).toBe(set);
  expect(cost(s,1)).toBeCloseTo(development.ofTier1*development.costRate*t/priceLevel(c,s.meta.monthIndex),6);
 });
 it('enters the act’s record at the level it comes to, in the month’s record alone',()=>{
  const slot=CRA_SUMS.indexOf('development'),services=CRA_SUMS.indexOf('services');
  const add=(held:number,set:number)=>{
   const s=at(one(),held),before=s.cra.period.slice();
   s.decisions=structuredClone(need(s.decisions));
   (need(s.decisions).communityReinvestment as {development:number}).development=set;
   recordCraMonth(c,{franchise:null,markets:null,areas:null},s,{volume:new Float64Array(c.loans.length*c.tiers)} as never,craProducts(c));
   return [slot,services].map(i=>Number(s.cra.period[i])-Number(before[i]));
  };
  const expects=development.ofTier1*need(one().bank.capital).tier1;
  const [none,half,much]=[add(0,.5),add(Math.round(expects*.4),.5),add(Math.round(expects*1.5),.5)];
  expect([none?.[0],half?.[0]]).toEqual([.5,.5]);
  expect(much?.[0]).toBeCloseTo(1.5,6);
  // Services are what is paid for: holdings are none.
  expect(much?.[1]).toBe(none?.[1]);
 });
 it('moves a rating by size: a small bank’s holdings lift a satisfactory record and no worse one',()=>{
  const {cra}=c.config,rating=(size:'small'|'intermediate'|'large',lending:number,development:number)=>rateCra(cra,size,{loanToDeposit:1,inArea:.86,geographic:lending,borrower:lending,development,branches:1,services:1})?.rating;
  // A good lender scores 1.5, 1.7, 1.5 and 1.5: 1.55 on average, 1.6 leaning to the worst, which is a 2. Twice the development expected is a 1 and a quarter of the whole: 1.45.
  expect([rating('small',1.2,0),rating('small',1.2,1),rating('small',1.2,2)]).toEqual(['satisfactory','satisfactory','outstanding']);
  // Lending at 0.4 of the area's is a 4.9: 3.7 in all, and nothing held lifts it.
  expect([rating('small',.4,0),rating('small',.4,2)]).toEqual(['needsToImprove','needsToImprove']);
  // The next size must be satisfactory at both.
  expect([rating('intermediate',1.2,0),rating('intermediate',1.2,1)]).toEqual(['needsToImprove','satisfactory']);
  // A large bank has 12 or 9 points for lending, 6 to 0 for investment and 4 or 3 for service.
  const points=(held:number)=>rateCra(cra,'large',{loanToDeposit:1,inArea:.86,geographic:1.2,borrower:1.2,development:held,branches:1,services:1})?.points;
  expect(Number(points(2))-Number(points(0))).toBeGreaterThanOrEqual(6);
 });
 it('leaves out what a corporation of the holding company holds',()=>{
  const s=b.working(company,250000000);
  b.send(s,takes(...ask(s,[{amount:50000000}])));
  expect([holdingsOf(s).length,developmentHeld(s),developmentLevel(c,s,1)]).toEqual([1,0,1]);
 });
 it('lifts satisfaction through the community driver by what is held over the standard, once and never past its cap',()=>{
  const {community}=c.config.satisfaction.drivers,place=SATISFACTION_DRIVERS.indexOf('community');
  const run=(amount:number,set:number)=>{const s=ready();sign(s,{modes:{compliance:'manual'},communityReinvestment:{development:set}});if(amount)b.send(s,takes(...ask(s,[{...market,amount}])));else{ask(s,[]);play(s);}play(s,2);return s;};
  const driver=(s:GameState)=>Number(s.satisfaction.drivers[place]);
  // Half a point for each level over the standard, since outreach stands at the standard beside it; a sixtieth of a point for each month open.
  const [without,held]=[run(0,1),run(250000000,1)],level=heldOf(held);
  expect(level).toBeGreaterThan(1.5);
  expect(driver(without)).toBeCloseTo(without.meta.monthIndex/60,12);
  expect(driver(held)-driver(without)).toBeCloseTo((level-1)/2,12);
  // The level set covers what the holdings do not: two of it in all, not two and what is held.
  expect(driver(run(250000000,2))).toBeCloseTo(driver(run(0,2)),12);
  expect(driver(run(0,2))-driver(without)).toBeCloseTo(.5,12);
  // At its cap: with the driver's most just under that, no more is added.
  const tight=bench({...bankConfig,satisfaction:{...bankConfig.satisfaction,drivers:{...bankConfig.satisfaction.drivers,community:{...community,most:.4}}}}),s=tight.working();
  tight.send(s,takes(...ask(s,[{...market,amount:250000000}])));tight.play(s,2);
  expect(driver(s)).toBe(.4);
 });
 it('stands at the highest level where something is held and no capital sets a standard',()=>{
  const s=one();
  need(s.bank.capital as {tier1:number}|null).tier1=0;
  expect(developmentLevel(c,s,1)).toBe(level.highest);
  need(last(s).book[0]).balance=0;
  expect(developmentLevel(c,s,1)).toBe(1);
 });
});
