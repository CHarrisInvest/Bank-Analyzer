import {describe,expect,it} from 'vitest';
import {bankConfig} from '@denovo/config';
import {leafOf} from '../src/accounting/coa';
import {periodRecord} from '../src/accounting/ledger';
import {capitalRoom,maxPayoutShare,measureCapital} from '../src/bank/capital';
import {classTotal} from '../src/bank/measures';
import {companyDebts,details} from '../src/businesses/books';
import {consolidatedCapital} from '../src/corporate/capital';
import {externalPayable,groupStatements,parentCatalog} from '../src/corporate/books';
import type {GameState} from '../src/index';
import {ask,bench,need,sub,takes} from '../bin/community';
import {openDesk as openSwaps,play as playSwaps,route as swapRoute,swap} from '../bin/customer-derivatives';
import {lease,openLease,play as playLease,route as leaseRoute} from '../bin/equipment';
import {competing,play as playMerchant} from '../bin/merchant';
import {arranger,openDesk as openTrusts,route as trustRoute} from '../bin/securitization';
import {exposure} from '../src/businesses/powers';

/**
 * The bank's capital ratios with a company it owns (the owner, 25 December 2026: 9.30.50 and Stage 34, repair 4). Whatever the company
 * holds is weighed as if the bank held it: what it owes others, and the allowance on its loans, no longer come off the bank's other
 * assets, in the risk-weighted assets; and what it owes no longer comes off the average assets of the leverage ratio. Worked here from both ledgers.
 */
const b=bench(),{engine:e,play,sign}=b,c=e.catalog,q=bankConfig.community.accounts;
const kids=(s:GameState,m:number)=>(s.entityBooks?.children??[]).filter(x=>x.owner===1&&x.since<=m);
const at=(l:GameState['bank']['ledger'],m:number,code:string)=>Number(periodRecord(l,m).closing[leafOf(c.chart,code)]);
/** What a company has, before the allowance on its loans; and what of the bank's assets is the company: its worth, with any advance. */
const holds=(x:ReturnType<typeof kids>[number],m:number)=>classTotal(c,periodRecord(x.ledger,m).closing,'asset')-at(x.ledger,m,c.roles.allowance);
const carried=(x:ReturnType<typeof kids>[number],m:number)=>{const {order}=details(x,m);return classTotal(c,periodRecord(x.ledger,m).closing,'equity')+(order?.action==='advance'?order.amount:0);};
/** What of its loans a company has set aside. */
const aside=(s:GameState,m:number)=>kids(s,m).reduce((n,x)=>n-at(x.ledger,m,c.roles.allowance),0);
/** The bank's assets at a close with each company's own, before the allowance on its loans, in place of its worth. */
const through=(s:GameState,m:number)=>kids(s,m).reduce((n,x)=>n+holds(x,m)-carried(x,m),classTotal(c,periodRecord(s.bank.ledger,m).closing,'asset'));
function byHand(s:GameState){
 const cap=need(s.bank.capital),basis=need(s.bank.capitalBasis),m=cap.period;
 const deducted=cap.deductedLossCarryforwardDta+cap.deductedTimingDta+(cap.deductedInvestments??0);
 const items=cap.items.reduce((n,x)=>n+(x.offBalance?0:x.exposure),0);
 expect(items).toBe(through(s,m)+basis.allowance-basis.excludedFromAssets-deducted);
 let sum=0;for(let k=0;k<cap.monthsIntoQuarter;k++)sum+=through(s,m-k)-aside(s,m-k);
 // 2026-12-25, Stage 34 (U6, 1c): total assets are after an allowance; until then the companies' was counted here too.
 expect(cap.leverageAssets).toBe(sum/cap.monthsIntoQuarter-deducted);
 expect(cap.leverageRatio).toBe(cap.tier1/cap.leverageAssets);
 // The companies' cash and community holdings have items of their own; the rest of what they have, whole, is with the bank's other assets.
 const other=need(cap.items.find(x=>x.id==='otherAssets')).exposure,rest=kids(s,m).reduce((n,x)=>n+holds(x,m)-at(x.ledger,m,'1120')-[q.loans,q.deposits,q.funds].reduce((v,code)=>v+at(x.ledger,m,code),0),0);
 expect(other).toBeGreaterThanOrEqual(rest);
 return {cap,owed:cap.companyDebts?.owed??0,rest};
}
/** The same close with what the companies owe left off, as before the repair. */
function blindly(s:GameState){
 const cap=need(s.bank.capital),bank={...s.bank},{monthsIntoQuarter,monthsOpen,directive,heldToMaturityGain,taxRate}=cap;
 delete bank.companyDebts;
 return measureCapital(c,bank,cap.period,{monthsIntoQuarter,monthsOpen,directive,heldToMaturityGain,taxRate,...(cap.mandatoryOci?{mandatoryOci:true,rates:s.rates}:{})});
}
const lines:readonly (readonly [string,()=>GameState,(s:GameState)=>unknown])[]=[
 ['merchant services',()=>competing(false),playMerchant],
 ['leasing',()=>openLease({line:'leasing',lease,route:leaseRoute}),playLease],
 ['the securitization office',()=>openTrusts({line:'securitizationOffice',arranger,route:trustRoute}),play],
 ['swaps',()=>openSwaps({line:'swapOffice',swap,route:swapRoute}),playSwaps],
 ['community development',()=>{const s=b.working(sub,200000000);b.send(s,takes(...ask(s,[{amount:25000000,months:60}])));return s;},play],
];

describe('what a company the bank owns holds, on each of the five lines',()=>{
 it.each(lines)('%s: is weighed whole, month by month, and the average assets take it in',(_,open,go)=>{
  const s=open();
  expect(kids(s,s.meta.monthIndex-1).length).toBeGreaterThan(0);
  let owing=0;
  for(let k=0;k<6||owing<2;k++){
   expect(k).toBeLessThan(40);
   // 2026-12-25, Stage 34 (U6, 1c): this corporation has an allowance and pays its bills; `owed` counted that allowance before.
   if(byHand(s).owed>0||aside(s,need(s.bank.capital).period)>0)owing++;
   go(s);
  }
  byHand(s);
  expect(owing).toBeGreaterThan(0);
 });
});

describe('a community development corporation that cannot pay its bills',()=>{
 const start=()=>{
  const s=b.clear(b.launch({...sub,route:{mode:'build',producers:20,platformCents:10000000,rampMonths:2}},b.opening(false,'OWNER-0'))),id=need(s.businesses.cases.at(-1)).id;
  sign(s,b.fund(s,'capitalize',120000000,id));play(s);
  sign(s,b.fund(s,'commit',exposure({mode:'build',producers:20,platformCents:10000000,rampMonths:2}),id));play(s);
  for(let owed=0;owed<4;){play(s);if(!at(need(kids(s,s.meta.monthIndex-1)[0]).ledger,s.meta.monthIndex-1,'1120')&&companyDebts(c,s.entityBooks,s.meta.monthIndex-1)>0)owed++;}
  return {s,id};
 };
 const bills=(s:GameState)=>companyDebts(c,s.entityBooks,s.meta.monthIndex-1);
 it('worth under nothing, and in the month the money comes: the second case of 9.30.50',()=>{
  const {s,id}=start(),x=need(kids(s,s.meta.monthIndex-1)[0]);
  expect(classTotal(c,x.ledger.balances,'equity')).toBe(-129850000);
  expect(byHand(s)).toMatchObject({owed:129850000,rest:0});
  // Its other assets are the bank's own again, as if there were no company: $904,677.69.
  expect(need(s.bank.capital?.items.find(i=>i.id==='otherAssets')).exposure).toBe(90467769);
  sign(s,b.fund(s,'capitalize',Math.round(1.6*bills(s)),id));play(s);
  const {cap,owed}=byHand(s);
  expect(owed).toBe(169700000);
  expect(need(cap.items.find(i=>i.id==='otherAssets')).exposure).toBe(90349071);
  // Taken off, as before, the debts made it 182.8%.
  expect(cap.totalRatio).toBeCloseTo(1.603,2);
  expect(cap.totalCapital/(cap.riskWeightedAssets-owed)).toBeCloseTo(1.83,2);
 });
 it('with one person and the bills of a month: the first case of 9.30.50',()=>{
  const one={mode:'build',producers:1,platformCents:1000000,rampMonths:2} as const,s=b.clear(b.launch({...sub,route:one},b.opening(false,'OWNER-0'))),{id}=need(s.businesses.cases.at(-1));
  sign(s,b.fund(s,'capitalize',35000000,id));play(s);
  sign(s,b.fund(s,'commit',exposure(one),id));play(s);
  while(!bills(s)||s.bank.operatingCash)play(s);
  expect(byHand(s)).toMatchObject({owed:200000,rest:0});
  sign(s,b.fund(s,'capitalize',4860000,id));play(s);
  const {cap,owed}=byHand(s);
  expect(owed).toBe(2430000);
  // Four cents under the 90,496,954 of 9.30.50, whose bank had yet to have the repairs of the reserve and of interest.
  expect(need(cap.items.find(i=>i.id==='otherAssets')).exposure).toBe(90496950);
  // A tenth of a point lower than with the debts taken off: 103.65% against 103.76% before the repairs of the reserve and of interest, which move both alike.
  expect(cap.totalRatio).toBeCloseTo(1.04,2);
  expect(cap.totalCapital/(cap.riskWeightedAssets-owed)-cap.totalRatio).toBeCloseTo(.0011,4);
 });
 it('of a financial subsidiary, which is taken out at its worth, adds back only what it lacks',()=>{
  const {s,id}=start(),as=(g:GameState)=>companyDebts(c,{...need(g.entityBooks),children:need(g.entityBooks).children.map(x=>({...x,kind:'financial_sub' as const}))},g.meta.monthIndex-1);
  expect(as(s)).toBe(129850000);
  sign(s,b.fund(s,'capitalize',Math.round(1.6*bills(s)),id));play(s);
  expect(bills(s)).toBeGreaterThan(0);
  expect(as(s)).toBe(0);
 });
 it('counts an advance of the bank’s own once',()=>{
  const s=b.working(sub,200000000),{id}=need(s.businesses.cases.at(-1)),amount=2000000,twin=e.load(e.save(s));
  sign(s,b.fund(s,'advance',amount,id));play(s);play(twin);
  const m=s.meta.monthIndex-1,[x,y]=[s,twin].map(g=>need(kids(g,m)[0]));
  expect(details(need(x),m).order).toMatchObject({action:'advance',amount});
  const debts=(k:typeof x)=>classTotal(c,periodRecord(need(k).ledger,m).closing,'liability');
  // The company owes its bank that much more, and others no more for it.
  expect(byHand(s).owed).toBe(debts(x)-amount);
  expect(Math.abs(debts(x)-debts(y)-amount)).toBeLessThan(50000);
 });
 it('reaches every limit read off the ratio: the buffer, payouts, growth room, and the leverage ratio over the quarter',()=>{
  const {s}=start(),cap=need(s.bank.capital),owed=need(cap.companyDebts);
  const blind=blindly(s);
  expect(blind.companyDebts).toBeUndefined();
  expect([cap.riskWeightedAssets-blind.riskWeightedAssets,Math.round((cap.leverageAssets-blind.leverageAssets)*cap.monthsIntoQuarter)]).toEqual([owed.owed,owed.quarter]);
  for(const k of ['cet1Ratio','tier1Ratio','totalRatio','leverageRatio'] as const)expect(cap[k],k).toBeLessThan(blind[k]);
  expect(need(cap.buffer)).toBeLessThan(need(blind.buffer));
  expect(cap.maxPayoutShare).toBe(maxPayoutShare(c.config.capital,cap.buffer));
  const {capitalTargets}=s.settings,[now,then]=[cap,blind].map(x=>capitalRoom(x,capitalTargets).byTarget);
  for(const k of ['cet1','total','leverage'] as const)expect(need(now)[k],k).toBeLessThan(need(then)[k]);
  // Capital itself, and what the bank has, are what they were.
  for(const k of ['cet1','tier1','totalAssets','tangibleEquity'] as const)expect(cap[k],k).toBe(blind[k]);
 });
 it('is refused in a save where the debts are left out, or are other than its books show',()=>{
  const {s}=start();
  for(const change of [
   (g:GameState)=>{delete g.bank.companyDebts;},
   (g:GameState)=>{need(g.bank.companyDebts).owed[0]=1;},
   (g:GameState)=>{const cap=need(g.bank.capital);g.bank.capital={...cap,companyDebts:{owed:1,quarter:1}};},
   (g:GameState)=>{g.bank.capital=blindly(g);},
  ]){const copy=e.load(e.save(s));change(copy);expect(()=>e.load(e.save(copy))).toThrow();}
  // As a quarter begins the ratios read this month's debts alone: those of the months before are still held to the books.
  while(need(s.bank.capital).monthsIntoQuarter!==1)play(s);
  const copy=e.load(e.save(s)),{owed}=need(copy.bank.companyDebts);
  owed[1]=need(owed[1])+1;
  expect(()=>e.load(e.save(copy))).toThrow();
 });
});

describe('the group',()=>{
 it('weighs and counts what it did: its capital is the same to the cent with the debts in the bank’s figure or out of it',()=>{
  const s=b.working(sub,200000000,b.opening(true));
  b.send(s,takes(...ask(s,[{amount:25000000,months:60}])));
  let owing=0;
  for(let k=0;k<4;k++){
   const parent=need(s.organization.parent),review=need(parent.review),cap=need(s.bank.capital),basis=need(s.bank.capitalBasis),m=cap.period;
   // 2026-12-25, Stage 34 (U6, 1c): what this corporation has is an allowance and no debt, which `owed` counted before.
   if(cap.companyDebts?.allowance)owing++;
   const books=groupStatements(parentCatalog(c),s.bank.ledger,parent.ledger,m,c,externalPayable(s,m),s.entityBooks);
   const of=(bank:typeof cap)=>consolidatedCapital(c,books,bank,basis,{lossCarryforward:0,timing:0},review.quarter.reduce((v,n)=>v+n,0)/review.quarter.length,review.capital.targets);
   expect(of(cap)).toEqual(review.capital);
   expect(of(blindly(s))).toEqual(of(cap));
   play(s);
  }
  expect(owing).toBeGreaterThan(0);
 });
});
