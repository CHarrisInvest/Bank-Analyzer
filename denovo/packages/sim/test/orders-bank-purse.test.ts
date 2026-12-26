import {expect,it} from 'vitest';
import {groupConfig} from '@denovo/config';
import type {GameState} from '../src/index';
import {credit,debit,post} from '../src/accounting/ledger';
import type {MonthIndex} from '../src/core/ids';
import {cents} from '../src/core/money';
import {fundingMix} from '../src/bank/liquidity';
import {collateralPosition} from '../src/bank/pledging';
import {exposure} from '../src/businesses/powers';
import {terms as municipal} from '../bin/capital-markets';
import {companyBench,lineOf,need} from '../bin/company-lines';

/**
 * Several companies of the bank's own on the bank's purse (Stage 34, U4; items 64 and 76). Nobody knows as an order is signed what the
 * month's customers will pay in or draw, so the batch is held to what the last close shows: cash over what the bank owes. Money is in cents.
 */
const b=companyBench(),{engine}=b,{roles}=b.c;
/** Cash over what it owes, and liquid assets over the board's floor on them, whichever is less. */
const free=(s:GameState)=>{const mix=fundingMix(b.c,s.bank,s.rates,collateralPosition(b.c,s.bank,s.rates));return Math.floor(Math.min(owned(s),mix.liquidAssets-mix.totalAssets*s.settings.liquidityLimits.liquidity));};
const owned=(s:GameState)=>[roles.cash,groupConfig.dividendPayable,roles.accruedInterestPayable,roles.accruedExpenses].reduce((n,code)=>n+b.balance(s.bank.ledger,code),0);
it('is good for its last cent over the whole batch, a setup of a desk of its own among them, and not for a cent more',()=>{
 const s=b.opening(),LINE=['swapOffice','securitizationOffice','leasing','cdc'],all5=b.authorize(s,...LINE.map(lineOf),{...lineOf('cdc'),terms:municipal}),ids=all5.slice(0,4),desk=all5[4];
 while(s.meta.monthIndex%3===0)b.play(s);
 const setup=exposure(b.caseOf(s,need(desk)).terms.route),spare=need(ids[0]);
 // The board lets a tenth of the bank's worth go in at a time: the purse is brought down until four such orders and the setup can empty it.
 const worth=()=>Number(engine.statements(s,{scope:'bank'}).balance.totalEquity);
 for(let k=0;free(s)-setup>3.5*.09*worth();k++){if(k>20)throw Error('Never brought down');b.sign(s,b.batch(s,[spare,'capitalize',Math.floor(Math.min(.09*worth(),free(s)-setup-3*.09*worth()))]));b.play(s);}
 while(s.meta.monthIndex%3===0)b.play(s);
 const all=free(s)-setup,each=Math.floor(all/4),parts=(over:number):[number,'capitalize'|'commit',number][]=>[...ids.map((id,k):[number,'capitalize',number]=>[id,'capitalize',k?each:all-3*each+over]),[need(desk),'commit',setup]];
 expect(b.allowed(s,b.batch(s,...parts(0)))).toBe(true);
 expect(b.allowed(s,b.batch(s,...parts(1)))).toBe(false);
 expect(b.allowed(s,b.batch(s,...parts(1).reverse()))).toBe(false);
 for(const x of parts(1))expect(b.allowed(s,b.batch(s,x))).toBe(true);
});
it('leaves the income tax the bank owes for a desk’s own setup, in a month it is not paid in, as settlement does',()=>{
 const s=b.opening(),[id]=b.authorize(s,{...lineOf('cdc'),terms:municipal}),at=need(id),setup=exposure(b.caseOf(s,at).terms.route);
 while(s.meta.monthIndex%3===0)b.play(s);
 // The bank owes so much tax, in its books and on its return, that its cash over what else it owes covers the setup and the tax to the cent, or a cent less; its floor is out of the way.
 s.settings.liquidityLimits={...s.settings.liquidityLimits,liquidity:0};
 const signed=(over:number)=>{
  const x=structuredClone(s),owes=cents(owned(x)-setup+over);expect(x.bank.tax.payable).toBe(0);
  post(b.c.chart,x.bank.ledger,{period:x.meta.monthIndex as MonthIndex,phase:'tax',source:'tax.current',lines:[debit(roles.currentTax,owes),credit(roles.taxesPayable,owes)]});x.bank.tax.payable=owes;x.bank.tax.federalUnpaid+=owes;
  return engine.submitDecisions(x,b.batch(x,[at,'commit',setup]));
 };
 expect(signed(0).ok).toBe(true);
 expect(signed(1)).toMatchObject({ok:false,issues:[{control:'entityOrders',reason:'Insufficient free cash'}]});
});
it('tells the owner of a stopped company of the bank’s what it can really spare, and names the floor, in the view and in the refusal',()=>{
 const s=b.opening(),x=lineOf('swapOffice'),at=need(b.authorize(s,x)[0]);
 b.form(s,at,exposure(x.terms.route)+3_000_000);b.open(s,at);
 while(b.caseOf(s,at).status!=='suspended')b.play(s);
 const well=need(b.entity(s,at).support);
 expect(well.cash).toBe(Math.max(0,free(s)));expect(well.cash).toBeGreaterThan(well.lacks);expect(well.note).not.toContain('floor');
 // The board asks for more liquid assets than the bank has.
 s.settings.liquidityLimits={...s.settings.liquidityLimits,liquidity:.95};
 const v=need(b.entity(s,at).support);
 expect(free(s)).toBeLessThan(0);expect(owned(s)).toBeGreaterThan(v.lacks);
 expect(v).toMatchObject({cash:0,note:expect.stringContaining('The bank can spare nothing now: its liquid assets may not fall under the floor its board sets.') as string});
 expect(engine.submitDecisions(s,b.batch(s,[at,'capitalize',v.lacks]))).toMatchObject({ok:false,issues:[{control:'entityOrders',code:'notAllowed',reason:'Bank liquidity floor'}]});
});
it('at a quarter’s end is what the bank’s books hold once its tax is paid, to the last cent, where the floor on liquid assets binds',()=>{
 const s=b.opening(),[id]=b.authorize(s,lineOf('swapOffice')),at=need(id);
 while(s.meta.monthIndex%3!==0)b.play(s);
 const owes=cents(200_000_000),post2=(x:GameState,source:string,dr:string,cr:string)=>post(b.c.chart,x.bank.ledger,{period:x.meta.monthIndex as MonthIndex,phase:'tax',source,lines:[debit(dr,owes),credit(cr,owes)]});
 post2(s,'tax.current',roles.currentTax,roles.taxesPayable);s.bank.tax.payable=owes;s.bank.tax.federalUnpaid+=owes;
 // The same books with the tax paid: what is left over the floor is worked out on them, and knows nothing of the purse.
 const paid=structuredClone(s);post2(paid,'tax.paid',roles.taxesPayable,roles.cash);
 const mix=fundingMix(b.c,paid.bank,paid.rates,collateralPosition(b.c,paid.bank,paid.rates)),share=mix.liquidAssets/mix.totalAssets;
 const liquidity=share-30_000_000/mix.totalAssets;s.settings.liquidityLimits={...s.settings.liquidityLimits,liquidity};
 const room=Math.floor(mix.liquidAssets-mix.totalAssets*liquidity);expect(room).toBeGreaterThan(29_000_000);expect(room).toBeLessThan(owned(paid));
 const said=(amount:number)=>engine.submitDecisions(structuredClone(s),b.batch(s,[at,'capitalize',amount]));
 expect(said(room-1).ok).toBe(true);
 expect(said(room+1)).toMatchObject({ok:false,issues:[{control:'entityOrders',reason:'Bank liquidity floor'}]});
});
it('at a quarter’s end is its cash once the tax is paid, to the last cent, where the floor asks nothing',()=>{
 const s=b.opening(),[id]=b.authorize(s,lineOf('swapOffice')),at=need(id),left=100_000_000;
 while(s.meta.monthIndex%3!==0)b.play(s);
 s.settings.liquidityLimits={...s.settings.liquidityLimits,liquidity:0};
 // It owes all but a million dollars of its free cash in tax, in its books and on its return.
 const owes=cents(owned(s)-left);expect(s.bank.tax.payable).toBe(0);
 post(b.c.chart,s.bank.ledger,{period:s.meta.monthIndex as MonthIndex,phase:'tax',source:'tax.current',lines:[debit(roles.currentTax,owes),credit(roles.taxesPayable,owes)]});s.bank.tax.payable=owes;s.bank.tax.federalUnpaid+=owes;
 const said=(amount:number)=>engine.submitDecisions(structuredClone(s),b.batch(s,[at,'capitalize',amount]));
 expect(said(left).ok).toBe(true);
 expect(said(left+1)).toMatchObject({ok:false,issues:[{control:'entityOrders',reason:'Cash reserved or insufficient'}]});
});
