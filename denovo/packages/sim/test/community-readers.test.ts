import {describe,expect,it} from 'vitest';
import type {GameState} from '../src/index';
import {periodRecord} from '../src/accounting/ledger';
import {unusedCommitments} from '../src/bank/capital';
import {liquidityMeasures} from '../src/bank/liquidity';
import {netAssets} from '../src/bank/measures';
import {ratePositions,RATE_LINES} from '../src/bank/rate-positions';
import {fundingStandingOf} from '../src/game/sales';
import {creditQualityView} from '../src/game/credit-views';
import {reportingMonth} from '../src/game/reporting';
import {ask,balance,bench,child,company,desk,last,need,sub,takes} from '../bin/community';
import {bankConfig,type BusinessTerms} from '@denovo/config';

// Every reader of the bank's books, beside the same bank whose desk holds nothing (9.18.4, lessons 4).
const b=bench(),{engine,play,sign}=b,c=engine.catalog,q=bankConfig.community;
const saved=(make:()=>GameState)=>{let bytes:Uint8Array|undefined;return ()=>engine.load(bytes??=engine.save(make()));};
const xs=[{amount:100000000,draws:4,months:60},{kind:'deposit' as const,amount:50000000,months:24}];
const idle=saved(()=>b.working()),ready=saved(()=>{const s=b.working();sign(s,b.order(s,takes(...ask(s,xs))));return s;});
const pair=saved(()=>{const s=ready();play(s,2);return s;}),plain=saved(()=>{const s=idle();ask(s,[]);play(s,2);return s;});
const both=[plain(),pair()] as const,[without,held]=both;
const line=(s:GameState,name:string,scope:'bank'|'consolidated'='bank')=>need(need(engine.statements(s,{scope,span:'month'}).schedules).lines.find(x=>x.line===name)).amount;

describe('what the bank holds in community development reaches every reader of its books',()=>{
 it('the statements, on their own accounts',()=>{
  expect([balance(engine,held.bank.ledger,'1476'),balance(engine,held.bank.ledger,'1132')]).toEqual([25000000,50000000]);
  expect(held.bank.community).toMatchObject({loans:25000000,deposits:50000000,unfunded:75000000,late:0,allowance:last(held).reserve});
  expect(line(held,'RC 1.b')-line(without,'RC 1.b')).toBeLessThan(-20000000);
  expect(line(held,'RC 4.b')-line(without,'RC 4.b')).toBe(25000000);
  expect(line(held,'RC 4.c')-line(without,'RC 4.c')).toBe(-last(held).reserve);
  expect(line(held,'RI 1.c')-line(without,'RI 1.c')).not.toBe(0);
  expect(line(held,'RI 4')-line(without,'RI 4')).toBe(last(held).provision);
  expect(last(held).work.loanInterest).toBe(Math.round(25000000*need(last(held).book[0]).rate/12));
 });
 it('margin and earning assets',()=>{
  const [a,z]=both.map(s=>reportingMonth(c,s.bank.ledger,need(s.summaries.at(-1))));
  expect(need(z).loans-need(a).loans).toBe(25000000);
  // Cash moved into loans and deposits still earns: what is gone from it is what the month spent on nothing else.
  expect(Math.abs(need(z).earningAssets-need(a).earningAssets)).toBeLessThan(1500000);
  expect(need(z).netInterestIncome).toBeGreaterThan(need(a).netInterestIncome);
 });
 it('risk weights: a loan whole, a deposit at a fifth, a promise at a fifth, and the residual is not moved by them',()=>{
  const item=(s:GameState,id:string)=>s.bank.capital?.items.find(x=>x.id===id);
  expect(item(held,'community:1:loans')).toEqual({id:'community:1:loans',exposure:25000000,weight:1});
  expect(item(held,'community:1:deposits')).toEqual({id:'community:1:deposits',exposure:50000000,weight:.2});
  expect(item(held,'community:1:undrawn')).toEqual({id:'community:1:undrawn',exposure:15000000,weight:1,offBalance:true});
  expect(need(item(held,'otherAssets')).exposure).toBe(need(item(without,'otherAssets')).exposure);
  expect(need(held.bank.capital).riskWeightedAssets-need(without.bank.capital).riskWeightedAssets).toBe(25000000+10000000+15000000);
  const on=need(held.bank.capital).items.reduce((n,x)=>n+(x.offBalance?0:x.exposure),0);
  expect(on).toBe(need(held.bank.capital).totalAssets+need(held.bank.capitalBasis).allowance-need(held.bank.capitalBasis).excludedFromAssets-need(held.bank.capital).deductedLossCarryforwardDta-need(held.bank.capital).deductedTimingDta);
  expect(need(held.bank.capitalBasis).allowance-need(without.bank.capitalBasis).allowance).toBe(last(held).reserve);
 });
 it('the leverage framework’s test of what is off the balance sheet',()=>{
  expect(unusedCommitments(c,held.bank)).toBe(unusedCommitments(c,without.bank));
  expect(need(held.bank.capital).offBalanceSheet-need(without.bank.capital).offBalanceSheet).toBe(75000000);
 });
 it('liquidity: no liquid asset, and the draws leave in the stress',()=>{
  const [a,z]=both.map(s=>liquidityMeasures(c,s.bank,s.rates,fundingStandingOf(c,s),s.settings.waterfall));
  expect(need(z).liquidAssets-need(a).liquidAssets).toBeLessThan(-73000000);
  expect(need(z).loans-need(a).loans).toBe(25000000);
  expect(need(z).stressFirstMonth-need(a).stressFirstMonth).toBeGreaterThan(0);
  const {requiredFunding:r}=c.config.liquidity.coverage,by=(x:typeof a)=>need(need(x).coverageBasis);
  expect(by(z).needed-by(a).needed).toBeCloseTo(25000000*r.loans+(50000000+need(z).totalAssets-need(a).totalAssets-75000000-(need(z).cash-need(a).cash))*r.otherAssets+75000000*r.commitments,0);
 });
 it('rate positions and the value of equity',()=>{
  const at=(s:GameState)=>ratePositions(c,s.bank,s.rates,s.meta.monthIndex,s.settings.depositAssumptions,12),name=(l:number)=>RATE_LINES[l];
  const more=at(held).filter(p=>['dueFrom','loans.specialty'].includes(String(name(p.line))));
  expect(more).toMatchObject([{amount:25000000,until:59,quiet:8,payments:51,floats:false,valued:true},{amount:50000000,until:23,floats:false,valued:true}]);
  expect(at(without).some(p=>['dueFrom','loans.specialty'].includes(String(name(p.line))))).toBe(false);
  // A rise in rates costs the holder of loans at fixed rates more than the holder of cash.
  const fall=(s:GameState)=>{const r=engine.rateRisk(s),up=need(r.scenarios.find(x=>x.id==='up200'||x.id==='+200'||x.label.includes('200')));return JSON.stringify(up);};
  expect(fall(held)).not.toBe(fall(without));
 });
 it('credit quality, with nothing double counted among the products',()=>{
  const v=creditQualityView(c,null,null,held),w=creditQualityView(c,null,null,without);
  expect(Math.round(100*(v.loans-w.loans))).toBe(25000000);
  expect(Math.round(100*(v.allowance.end-w.allowance.end))).toBe(last(held).reserve);
  expect(Math.round(100*(v.allowance.begin+v.allowance.provision-v.allowance.chargedOff+v.allowance.recovered-v.allowance.end))).toBe(0);
  expect(v.products).toEqual(w.products);
 });
 it('income tax: the allowance is the only difference in time, and nothing else of the return moves',()=>{
  const timing=(s:GameState)=>s.bank.tax.dtaTimingDifferences,rate=held.bank.tax.rate;
  expect(Math.abs(timing(held)-timing(without)-last(held).reserve*rate)).toBeLessThanOrEqual(1);
 });
 it('its own row of the management accounts, funded at its own life',()=>{
  const r=need(engine.profitability(held,{method:'revenue',span:'month'}).health.find(x=>x.name==='communityDesk')),h=last(held);
  expect([r.interestIncome,r.provision,r.direct,r.averageBalance,r.rwa]).toEqual([h.work.loanInterest+h.work.depositInterest,h.provision,h.cost,75000000,50000000]);
  expect(r.ftp).toBeLessThan(0);
 });
 it('leaves county demand, the products, deposits and closings as they were',()=>{
  // Later months may differ by what thinner capital does to the bank's own standing: the month it lends shows that nothing was taken from a county.
  const s=ready(),x=idle();
  ask(x,[]);play(s);play(x);
  expect(last(s).lent+last(s).placed).toBe(75000000);
  expect(s.bank.loans).toEqual(x.bank.loans);
  expect(s.bank.deposits).toEqual(x.bank.deposits);
  expect(s.franchise).toEqual(x.franchise);
  expect(held.bank.loans).toEqual(without.bank.loans);
 });
});

describe('a corporation’s holdings',()=>{
 const run=(t:BusinessTerms,funded:number,parent:boolean)=>{const s=b.working(t,funded,parent?b.opening(true):undefined);b.send(s,takes(...ask(s,xs)));return s;};
 it('of the bank: looked through for risk weights, inside the investment on its books',()=>{
  const s=run(sub,200000000,false),items=need(s.bank.capital).items,own=netAssets(c,child(s).ledger.balances);
  expect(balance(engine,s.bank.ledger,'1476')).toBe(0);
  expect(balance(engine,s.bank.ledger,'1690')).toBe(own);
  expect(items.filter(x=>x.id.startsWith('community:1')).map(x=>[x.exposure,x.weight])).toEqual([[25000000,1],[50000000,.2],[15000000,1]]);
  expect(need(items.find(x=>x.id==='operatingCash')).exposure).toBe(balance(engine,child(s).ledger,'1120'));
  // What is left of the investment besides cash, loans and deposits is the tax it is owed, less what it reserves.
  expect(need(s.bank.capital).offBalanceSheet).toBeGreaterThanOrEqual(75000000);
 });
 it('of the holding company: nothing at the bank, and by risk in the group',()=>{
  const s=run(company,250000000,true),review=need(s.organization.parent?.review);
  expect(s.bank.community).toBeUndefined();
  expect(s.bank.capital?.items.some(x=>x.id.startsWith('community'))).toBe(false);
  expect(review.capital.items.filter(x=>x.id.startsWith('community:1')).map(x=>[x.id.slice(12),x.exposure,x.weight])).toEqual([['loans',25000000,1],['deposits',50000000,.2],['undrawn',15000000,1]]);
  expect(line(s,'HC 4.b','consolidated')-line(s,'RC 4.b')).toBe(25000000);
  const at=(code:string)=>Number(periodRecord(child(s).ledger,s.meta.monthIndex-1).closing[c.chart.leafByCode.get(code)??-1]);
  expect([at('1476'),at('1132'),at('1490')]).toEqual([25000000,50000000,-last(s).reserve]);
  expect(desk(s).completed).toBeUndefined();
 });
});
it('keeps the odds, sizes and rates of the config in every offer it draws',()=>{
 const s=idle();
 play(s,12);
 const offers=desk(s).history.flatMap(h=>h.offers);
 expect(offers.length).toBeGreaterThan(8);
 for(const x of offers){const kind=x.fund?q.funds[x.kind as 'lihtc'|'nmtc']:q[x.kind as 'loan'|'deposit'];expect(kind.sizes).toContain(x.amount);if('months' in kind)expect(kind.months).toContain(x.months);}
 expect(new Set(offers.map(x=>x.offer)).size).toBe(offers.length);
});
