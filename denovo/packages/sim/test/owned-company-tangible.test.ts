import {describe,expect,it} from 'vitest';
import {bankConfig} from '@denovo/config';
import {leafOf} from '../src/accounting/coa';
import {periodRecord} from '../src/accounting/ledger';
import {capitalFrom,measuredAssets,type CapitalPosition} from '../src/bank/capital';
import {classTotal} from '../src/bank/measures';
import {details} from '../src/businesses/books';
import {supportNeed} from '../src/corporate/supervision';
import type {GameState} from '../src/index';
import {ask,bench,need,sub,takes} from '../bin/community';
import {openDesk as openSwaps,play as playSwaps,route as swapRoute,swap} from '../bin/customer-derivatives';
import {lease,openLease,play as playLease,route as leaseRoute} from '../bin/equipment';
import {competing,play as playMerchant} from '../bin/merchant';
import {arranger,openDesk as openTrusts,route as trustRoute} from '../bin/securitization';

/**
 * The bank's tangible equity is measured against its assets with what the companies it owns owe (the owner, 25 December 2026: Stage 34;
 * 10 §4.1), as the leverage ratio is. Worked here from both ledgers, close by close, on the five lines.
 */
const b=bench(),c=b.engine.catalog,rules=bankConfig.capital,critical=rules.criticallyUndercapitalizedTangibleEquityRatio;
/** The bank's assets at a close with all each company has, after the allowance on its loans as total assets are, in place of what the bank carries it at. */
function through(s:GameState,m:number){
 let n=classTotal(c,periodRecord(s.bank.ledger,m).closing,'asset');
 for(const x of (s.entityBooks?.children??[]).filter(x=>x.owner===1&&x.since<=m)){
  const {closing}=periodRecord(x.ledger,m),{order}=details(x,m);
  n+=classTotal(c,closing,'asset')-classTotal(c,closing,'equity')-(order?.action==='advance'?order.amount:0);
 }
 return n;
}
const lines:readonly (readonly [string,()=>GameState,(s:GameState)=>unknown])[]=[
 ['merchant services',()=>competing(false),playMerchant],
 ['leasing',()=>openLease({line:'leasing',lease,route:leaseRoute}),playLease],
 ['the securitization office',()=>openTrusts({line:'securitizationOffice',arranger,route:trustRoute}),b.play],
 ['swaps',()=>openSwaps({line:'swapOffice',swap,route:swapRoute}),playSwaps],
 ['community development',()=>{const s=b.working(sub,200000000);b.send(s,takes(...ask(s,[{amount:25000000,months:60}])));return s;},b.play],
];
describe('the tangible equity ratio of a bank that owns a company',()=>{
 it.each(lines)('%s: is measured against all the company has, month by month',(_,open,go)=>{
  const s=open();let owing=0;
  // The corporation for community development pays its bills in the month: its bank's ratio is its own.
  const pays=_==='community development';
  for(let k=0;k<6||!pays&&owing<2;k++){
   expect(k).toBeLessThan(40);
   const cap=need(s.bank.capital),m=cap.period,assets=through(s,m),equity=classTotal(c,periodRecord(s.bank.ledger,m).closing,'equity');
   expect(cap.tangibleEquityRatio).toBe(equity/assets);
   const marks=Math.round(cap.heldToMaturityGain*(1-cap.taxRate));
   expect(cap.tangibleEquityAllInRatio).toBe((equity+marks)/(assets+marks));
   if(assets>cap.totalAssets){owing++;expect(cap.tangibleEquityRatio).toBeLessThan(equity/cap.totalAssets);}
   go(s);
  }
  expect(owing>0).toBe(!pays);
 });
 it.each(lines.filter(([line])=>line==='leasing'||line==='community development'))('%s: the allowance on its loans is weighed, and stands in neither ratio’s assets',(_,open,go)=>{
  const s=open();let seen=0;
  for(let k=0;k<8;k++,go(s)){
   const cap=need(s.bank.capital),m=cap.period,set=(s.entityBooks?.children??[]).filter(x=>x.owner===1&&x.since<=m).reduce((n,x)=>n-Number(periodRecord(x.ledger,m).closing[leafOf(c.chart,c.roles.allowance)]),0);
   if(!set)continue;
   seen++;
   const deducted=cap.deductedLossCarryforwardDta+cap.deductedTimingDta+(cap.deductedInvestments??0),basis=need(s.bank.capitalBasis);
   let sum=0;for(let j=0;j<cap.monthsIntoQuarter;j++)sum+=through(s,m-j);
   expect(cap.leverageAssets).toBe(sum/cap.monthsIntoQuarter-deducted);
   expect(measuredAssets(cap)).toBe(through(s,m));
   expect(cap.items.reduce((n,x)=>n+(x.offBalance?0:x.exposure),0)).toBe(through(s,m)+set+basis.allowance-basis.excludedFromAssets-deducted);
  }
  expect(seen).toBeGreaterThan(2);
 });
 /** A position with debts of the bank's companies such that its tangible equity is `over` cents above, or below, the line of a critical shortfall. */
 function edge(over:number){
  const s=b.opening(),cap=need(s.bank.capital),basis=need(s.bank.capitalBasis),owed=Math.round(cap.tangibleEquity/critical)-cap.totalAssets-over;
  const of=(debts?:number)=>capitalFrom(c,s.bank,cap.period,{...cap,...(debts===undefined?{}:{companyDebts:{owed:debts,quarter:debts*cap.monthsIntoQuarter}})},basis.dta,basis.allowance,()=>cap.items);
  return {alone:of(),with:of(owed),owed};
 }
 it('decides the critical category, on the line and a cent over it',()=>{
  expect(edge(0).alone.category).not.toBe('criticallyUndercapitalized');
  expect(edge(-50).with.category).toBe('criticallyUndercapitalized');
  expect(edge(50).with.category).not.toBe('criticallyUndercapitalized');
 });
 it('decides what capital the parent is asked for: enough to pass the line, and not a dollar more',()=>{
  const cap=edge(-100000000000).with;
  // Only the tangible line is short here: the others are put out of the way.
  const alone:CapitalPosition={...cap,tier1:1e12,cet1:1e12,totalCapital:1e12},ask=supportNeed(c,alone);
  const after=(n:number)=>(cap.tangibleEquity+n)/(measuredAssets(cap)+n);
  expect(after(ask)).toBeGreaterThan(critical);
  expect(after(ask-100)).toBeLessThanOrEqual(critical);
 });
 it('of a bank that owns no company is what it was',()=>{
  const cap=need(b.opening().bank.capital);
  expect(cap.companyDebts).toBeUndefined();
  expect(cap.tangibleEquityRatio).toBe(cap.tangibleEquity/cap.totalAssets);
 });
});
