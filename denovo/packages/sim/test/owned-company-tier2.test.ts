import {describe,expect,it} from 'vitest';
import {bankConfig,type BankConfig} from '@denovo/config';
import {leafOf} from '../src/accounting/coa';
import {periodRecord} from '../src/accounting/ledger';
import {capitalFrom} from '../src/bank/capital';
import {classTotal} from '../src/bank/measures';
import {companyAllowance} from '../src/businesses/company-allowance';
import {externalPayable,groupStatements,parentCatalog} from '../src/corporate/books';
import {trial} from '../src/corporate/payout';
import type {GameState} from '../src/index';
import {ask,bench,company,need,sub,takes} from '../bin/community';
import {openDesk as openSwaps,play as playSwaps,route as swapRoute,swap} from '../bin/customer-derivatives';
import {lease,openLease,play as playLease,route as leaseRoute} from '../bin/equipment';
import {competing,play as playMerchant} from '../bin/merchant';
import {arranger,openDesk as openTrusts,route as trustRoute} from '../bin/securitization';

/**
 * The allowance on the loans of the companies the bank owns joins the bank's Tier 2, under the one limit of 1.25% of risk-weighted
 * assets (10 §2), and the group's by the same rule for every company of the group (the owner, 25 December 2026: Stage 34). Worked here
 * from the ledgers.
 */
const LIMIT=.0125,b=bench(),c=b.engine.catalog;
/** The same bank under a limit that does not bind, so that what joins is seen whole. */
const wide=bench({...bankConfig,capital:{...bankConfig.capital,tier2AllowanceCapShareOfRwa:.2}} as BankConfig);
const reserve=(l:GameState['bank']['ledger'],m:number)=>0-Number(periodRecord(l,m).closing[leafOf(c.chart,'1490')]);
const set=(s:GameState,m:number,owners:readonly number[])=>(s.entityBooks?.children??[]).filter(x=>owners.includes(x.owner)&&x.since<=m).reduce((n,x)=>n+reserve(x.ledger,m),0);
const weights=(items:readonly {exposure:number;weight:number}[])=>items.reduce((n,x)=>n+x.exposure*x.weight,0);
const lent=(x:typeof b,t:typeof sub|typeof company,s=x.opening(t===company))=>{x.working(t,200000000,s);x.send(s,takes(...ask(s,[{amount:25000000,months:60}])));return s;};
const lines:readonly (readonly [string,boolean,()=>GameState,(s:GameState)=>unknown])[]=[
 ['merchant services',false,()=>competing(false),playMerchant],
 ['leasing',true,()=>openLease({line:'leasing',lease,route:leaseRoute}),playLease],
 ['the securitization office',false,()=>openTrusts({line:'securitizationOffice',arranger,route:trustRoute}),b.play],
 ['swaps',false,()=>openSwaps({line:'swapOffice',swap,route:swapRoute}),playSwaps],
 ['community development',true,()=>lent(b,sub),b.play],
];
describe('the allowance of a company the bank owns, in the bank’s Tier 2',()=>{
 it.each(lines)('%s: is counted once beside the bank’s own, up to the limit',(_,lends,open,go)=>{
  const s=open();let seen=0;
  for(let k=0;k<8;k++,go(s)){
   const cap=need(s.bank.capital),basis=need(s.bank.capitalBasis),m=cap.period,own=reserve(s.bank.ledger,m),below=set(s,m,[1]);
   if(below)seen++;
   expect(basis.allowance).toBe(own);
   expect(cap.companyDebts?.allowance??0).toBe(below);
   expect(cap.tier2).toBe(Math.min(own+below,Math.round(weights(cap.items)*LIMIT)));
   expect(cap.totalCapital).toBe(cap.tier1+cap.tier2);
   // With little set aside by the bank itself there is room: a cent over what the company's needs, exactly that, and a cent under.
   for(const over of [1,0,-1]){
    const most=Math.round(weights(cap.items)*LIMIT),mine=most-below-over;
    expect(capitalFrom(c,s.bank,m,cap,basis.dta,mine,()=>cap.items).tier2).toBe(Math.min(most,mine+below));
   }
  }
  // Three of the five lines lend nothing, and their banks' Tier 2 is what it was.
  expect(seen>0).toBe(lends);
 });
 it('comes whole where the limit leaves room, played: Tier 2 is the bank’s own allowance and the company’s, to the cent',()=>{
  const s=lent(wide,sub);let seen=0;
  for(let k=0;k<6;k++,wide.play(s)){
   const cap=need(s.bank.capital),below=set(s,cap.period,[1]);
   if(below)seen++;
   expect(cap.tier2).toBe(reserve(s.bank.ledger,cap.period)+below);
  }
  expect(seen).toBeGreaterThan(3);
 });
 it('leaves out a financial subsidiary’s, which is taken out of the bank’s capital whole, but not from the group’s',()=>{
  const s=lent(b,sub),m=s.meta.monthIndex-1,books=need(s.entityBooks),as={...books,children:books.children.map(x=>({...x,kind:'financial_sub' as const}))};
  expect(companyAllowance(c,books,m,'bank')).toBeGreaterThan(0);
  expect(companyAllowance(c,as,m,'bank')).toBe(0);
  expect(companyAllowance(c,as,m,'group')).toBe(set(s,m,[1]));
 });
 it('is refused in a save where it is left out, or is other than the company’s books show',()=>{
  const s=lent(b,sub),e=b.engine;
  expect(e.hash(e.load(e.save(s)))).toBe(e.hash(s));
  for(const by of [1,-1]){
   const copy=e.load(e.save(s)),debts=need(copy.bank.companyDebts);debts.allowance=need(debts.allowance)+by;
   expect(()=>e.load(e.save(copy))).toThrow();
  }
  const bare=e.load(e.save(s)),{owed,through}=need(bare.bank.companyDebts);bare.bank.companyDebts={owed,through};
  expect(()=>e.load(e.save(bare))).toThrow();
 });
});
describe('the group’s Tier 2',()=>{
 it.each([['a company of the bank',sub],['a company of the holding company',company]] as const)('%s: takes in its allowance, and weighs its loans before it',(_,terms)=>{
  const s=lent(wide,terms,wide.opening(true));let seen=0;
  for(let k=0;k<4;k++,wide.play(s)){
   const parent=need(s.organization.parent),cap=need(need(parent.review).capital),m=cap.period,own=reserve(s.bank.ledger,m),all=set(s,m,[1,2]);
   if(all)seen++;
   expect(cap.allowance).toBe(own+all);
   expect(cap.tier2).toBe(own+all);
   const books=groupStatements(parentCatalog(wide.engine.catalog),s.bank.ledger,parent.ledger,m,wide.engine.catalog,externalPayable(s,m),s.entityBooks),basis=need(s.bank.capitalBasis);
   const listed=cap.items.reduce((n,x)=>n+('offBalance' in x&&x.offBalance?0:x.exposure),0),deducted=cap.deductedLossCarryforwardDta+cap.deductedTimingDta+(cap.deductedInvestments??0);
   // The group's assets are after every allowance; what is weighed is before them.
   expect(listed).toBe(books.consolidated.assets+own+all-basis.excludedFromAssets-deducted);
   // The bank's own capital takes in what the bank owns and no more.
   const bank=need(s.bank.capital);
   expect(bank.tier2).toBe(own+set(s,m,[1]));
   expect(classTotal(c,periodRecord(s.bank.ledger,m).closing,'asset')).toBe(bank.totalAssets);
  }
  expect(seen).toBeGreaterThan(2);
 });
 it('has it in a trial of a payout too, which leaves the companies’ books closed, as of the last close',()=>{
  const s=lent(wide,company,wide.opening(true)),{catalog}=wide.engine,m=s.meta.monthIndex,twin=structuredClone(s);
  const {group}=trial(catalog,s,m,{entity:2,amount:0,internal:false},false,false,false);
  expect(set(s,m-1,[2])).toBeGreaterThan(0);
  expect(need(group).capital.allowance).toBe(reserve(s.bank.ledger,m-1)+set(s,m-1,[2]));
  expect(s.bank.ledger.balances).toEqual(twin.bank.ledger.balances);
 });
});
