import {expect,it} from 'vitest';
import {groupConfig} from '@denovo/config';
import type {GameState} from '../src/index';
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
