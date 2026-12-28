import {bankConfig,groupConfig} from '@denovo/config';
import {expect,it} from 'vitest';
import {companyBench,lineOf,need} from '../bin/company-lines';
import {route,swap} from '../bin/customer-derivatives';
import {engine as merchants,play,sign} from '../bin/ndfi';
import {install} from '../bin/merchant';
import {credit,debit,post} from '../src/accounting/ledger';
import {ledgerBalance} from '../src/bank/bank';
import {exposure} from '../src/businesses/powers';
import {parentBars} from '../src/businesses/settle';
import type {MonthIndex} from '../src/core/ids';
import {cents} from '../src/core/money';
import {externalPayable,groupStatements,parentCatalog} from '../src/corporate/books';
import {capitalPlan,consolidatedCapital} from '../src/corporate/capital';
import type {GameState} from '../src/index';

/** Two rules of what a company may be given, older than the test that holds them (Stage 34, round 3): each at its limit and just past it. */
it('counts the merchants’ money as neither the bank’s cash nor a claim on it: it stands in the processor’s account, and is owed out of that',()=>{
 const {roles,chart}=merchants.catalog,terms={line:'customerSwaps',swap,route} as const,start=install('own'),id=start.businesses.next;
 /** Beside the merchants' desk, a desk approved and not opened, in a month no tax is paid in: applied for in the first month whose application is granted. */
 const s=(()=>{
  for(let tries=0;tries<8;tries++){
   play(start);const x=structuredClone(start),c=()=>need(x.businesses.cases.find(y=>y.id===id));
   sign(x,{business:{id,month:x.meta.monthIndex,action:'launch',terms}});
   while(!['refused','cancelled'].includes(c().status)){
    if(c().status==='expired')sign(x,{business:{id,month:x.meta.monthIndex,action:'renew'}});
    if(c().status==='effective'&&x.meta.monthIndex%3!==0)return x;
    play(x);
   }
  }
  throw Error('Never granted');
 })();
 const theirs=s.bank.merchantPayable??0,setup=exposure(terms.route),of=(code:string)=>ledgerBalance(merchants.catalog,s.bank.ledger,code);
 expect(theirs).toBeGreaterThan(100);expect(-of(roles.accruedExpenses)).toBeGreaterThanOrEqual(theirs);
 // What the bank owes of its own: the merchants' part of what is accrued is met from the processor's account.
 const room=of(roles.cash)+of(groupConfig.dividendPayable)+of(roles.accruedInterestPayable)+(of(roles.accruedExpenses)+theirs);
 s.settings.liquidityLimits={...s.settings.liquidityLimits,liquidity:0};
 // It owes tax too, in its books and on its return, until its cash covers the setup to the cent, or a cent less.
 const signed=(over:number)=>{
  const x=structuredClone(s),owes=cents(room-setup+over-x.bank.tax.payable);
  post(chart,x.bank.ledger,{period:x.meta.monthIndex as MonthIndex,phase:'tax',source:'tax.current',lines:[debit(roles.currentTax,owes),credit(roles.taxesPayable,owes)]});x.bank.tax.payable+=owes;x.bank.tax.federalUnpaid+=owes;
  return merchants.submitDecisions(x,{entityOrders:[{id,month:x.meta.monthIndex,action:'commit',amount:setup}]});
 };
 expect(signed(0).ok).toBe(true);
 expect(signed(1)).toMatchObject({ok:false,issues:[{control:'entityOrders',reason:'Insufficient free cash'}]});
});
it('says a group past the small companies’ exemption is short a cent under the least capital and not at it, and what is left in a company that is over goes home from both',()=>{
 const b=companyBench(),{engine,c}=b,s=b.opening(),id=need(b.authorize(s,lineOf('settlement'))[0]);
 b.form(s,id);b.sign(s,b.act(s,'runoff',id));b.play(s);
 const parent=need(s.organization.parent),review=need(parent.review),cap=need(s.bank.capital);
 const books=groupStatements(parentCatalog(c),s.bank.ledger,parent.ledger,cap.period,c,externalPayable(s,cap.period),s.entityBooks);
 const {tier1,leverageAssets}=review.capital,large={...review.size,small:false};
 /** The group as its books have it, held to a least leverage of so much Tier 1 capital: what it has, or a cent more. */
 const held=(least:number)=>{
  const {capital}=c.config,rules={...c,config:{...bankConfig,capital:{...capital,pca:capital.pca.map(x=>x.category==='adequatelyCapitalized'?{...x,leverage:least/leverageAssets}:x)}}};
  const x=structuredClone(s),of=consolidatedCapital(rules,books,cap,need(s.bank.capitalBasis),{lossCarryforward:0,timing:0},review.quarter.reduce((v,n)=>v+n,0)/review.quarter.length,review.capital.targets);
  expect(of.tier1).toBe(tier1);
  need(x.organization.parent).review={...review,plan:capitalPlan(rules,large,of,null)};
  return x;
 };
 const left=b.cash(s,id)-b.child(s,id).tax.payable,home=(x:GameState)=>engine.submitDecisions(x,b.batch(x,[id,'distribute',left])).ok;
 const at=held(tier1),short=held(tier1+1);
 expect([need(at.organization.parent?.review).plan.deficient,need(short.organization.parent?.review).plan.deficient]).toEqual([false,true]);
 expect(parentBars(at)).toEqual([]);expect(b.entity(at,id)).toMatchObject({distributionCeiling:left,distributionBar:''});expect(home(at)).toBe(true);
 expect(parentBars(short)).toEqual(['The group is short of capital']);
 // 27 December 2026 (row 31): it waited until then.
 expect(b.entity(short,id)).toMatchObject({distributionCeiling:left,waiting:0,distributionBar:''});expect(home(short)).toBe(true);
});
