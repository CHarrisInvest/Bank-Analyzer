import {describe,expect,it} from 'vitest';
import {bankConfig} from '@denovo/config';
import {leafOf} from '../src/accounting/coa';
import {totalAssets,totalDeposits} from '../src/bank/measures';
import {fallingDue} from '../src/businesses/community';
import type {Holding} from '../src/businesses/community-book';
import type {GameState} from '../src/index';
import {ask,bench,desk,last,need,sub,takes,terms} from '../bin/community';
import {setup} from '../bin/servicing';

/**
 * The treasury keeps back what the bank has promised (Stage 34, C2; STATUS item 62): the draws and installments of its community development
 * desk that fall due within a quarter, the time from one draw to the next, stay in cash beside the cash it means to keep.
 */
const b=bench(),{engine:e,play}=b,c=e.catalog,EVERY=bankConfig.community.loan.interval;
const cash=(s:GameState)=>Number(s.bank.ledger.balances[leafOf(c.chart,c.roles.cash)]);
/** What a holding must pay out by a month, by hand: equal parts at its signing and each quarter after, the last taking the odd cents. */
const schedule=(h:Holding,by:number)=>{let paid=0,n=0;for(let k=0;k<h.draws;k++){const part=k===h.draws-1?h.amount-paid:Math.floor(h.amount/h.draws);paid+=part;if(h.opened+k*EVERY<=by)n+=part;}return Math.max(0,n-h.funded);};
const owed=(s:GameState,ahead=EVERY)=>last(s).book.reduce((n,h)=>n+(h.late?0:schedule(h,s.meta.monthIndex-1+ahead)),0);
/** What stands in cash once the rule has invested the rest: the most of the least it holds and the target it is set, and what is promised. */
const meant=(s:GameState,share:number)=>Math.max(Math.round(totalDeposits(c,s.bank.ledger.balances)*s.settings.minimumCashShareOfDeposits),Math.round(totalAssets(c,s.bank.ledger.balances)*share))+owed(s);
/** A bank on the style every bank opens with, which invests spare cash by policy, with a desk of its own. */
function balanced(seed:string,months:number){
 const s=e.newGame({...setup,charter:'national',seed});
 play(s,1+months);
 b.working(terms,undefined,s);
 expect([s.settings.modes.securities,s.settings.modes.funding,s.settings.spareCash]).toEqual(['policy','policy','securities']);
 return s;
}
const lend=(s:GameState,...amounts:number[])=>expect(e.submitDecisions(s,b.order(s,takes(...ask(s,amounts.map(amount=>({amount,months:60,draws:4})))))).ok).toBe(true);

describe('the treasury’s rule and the draws the bank has promised, on the default style',()=>{
 it('pays every draw in its month, where all but the least cash used to go to securities and one had to wait',()=>{
  // On the commit before this rule a draw of $125,000 found no cash in month 52 of this game, and waited.
  const s=balanced('U6-A',26);
  b.sign(s,{securitiesPolicy:{targetCashShareOfAssets:0}});
  let drawn=0,held=0;
  for(let k=0;k<16;k++){
   if(k<6)lend(s,100000000,50000000);
   play(s);
   const h=last(s),invested=s.changes.some(x=>x.month===s.meta.monthIndex-1&&x.control==='securities.invested');
   drawn+=h.drawn;
   expect(h.missed,'month '+h.month).toBe(0);
   if(invested&&owed(s)){held++;expect(Math.abs(cash(s)-meant(s,0))/cash(s)).toBeLessThan(.02);}
   expect(e.hash(e.load(e.save(s)))).toBe(e.hash(s));
  }
  expect(drawn).toBeGreaterThan(100000000);expect(held).toBeGreaterThan(4);
 },40_000);
 it('keeps each promise’s next payment and no more, until the last is made; its forecast does the same',()=>{
  const s=balanced('U6-B',20),twin=e.load(e.save(s));
  lend(s,250000000);play(s);play(twin);
  // The first quarter is paid. The next is kept, and the two after it are not yet.
  expect(owed(s)).toBe(62500000);expect(fallingDue(c,s,s.meta.monthIndex-1)).toBe(62500000);
  const ahead=e.forecast(s,{months:12}),plain=e.forecast(twin,{months:12});
  expect(e.forecast(e.loadForecast(e.forecastPacket(s)),{months:12})).toEqual(ahead);
  // Two banks alike but for the loan. While a draw is still to come the one that promised holds that much more; with none left, as much.
  const more=ahead.reports.map((r,k)=>Number(r.cash)-Number(need(plain.reports[k]).cash));
  for(const k of [2,3,4,5])expect(Math.abs(Number(more[k])-62500000)/62500000,'month '+k).toBeLessThan(.1);
  for(const k of [9,10,11])expect(Math.abs(Number(more[k]))/62500000,'month '+k).toBeLessThan(.15);
  // The game itself, month by month: the same.
  for(let k=0;k<10;k++){play(s);play(twin);expect(owed(s)).toBe(k<8?62500000:0);expect(last(s).missed).toBe(0);}
 },40_000);
 it.each(['fedFundsSold','bills'] as const)('keeps it back whatever spare cash is put to: %s',use=>{
  const s=balanced('U6-B',20),share=s.settings.securitiesPolicy.targetCashShareOfAssets;let held=0;
  b.sign(s,{modes:{funding:'manual',securities:'manual'},spareCash:use});
  lend(s,250000000);
  for(let k=0;k<8;k++){
   play(s);
   const put=use==='bills'?s.changes.some(x=>x.month===s.meta.monthIndex-1&&x.control==='funding.billsBought'):s.bank.borrowings.fedFundsSold>0;
   if(put){held++;expect(Math.abs(cash(s)-meant(s,share))/62500000).toBeLessThan(.2);}
  }
  expect(held).toBeGreaterThan(2);
 },40_000);
});
describe('what falls due',()=>{
 const book=(...xs:Partial<Holding>[]):GameState=>{
  const s=e.load(saved());
  need(desk(s).history.at(-1)).book=xs.map((x,k)=>({id:k+1,kind:'loan',opened:10,months:60,draws:4,amount:100000003,funded:25000000,balance:25000000,rate:.05,owed:0,late:0,...x}));
  return s;
 };
 let kept:ReturnType<typeof e.save>|undefined;const saved=()=>(kept??=e.save(b.working()));
 const at=(s:GameState,m:number)=>fallingDue(c,s,m);
 it('is each draw due within a quarter, with those that wait, and the odd cents in the last',()=>{
  const s=book({});
  expect([9,10,12,13].map(m=>at(s,m))).toEqual([0,25000000,25000000,50000000]);
  // Never paid since: all that is left.
  expect(at(s,40)).toBe(75000003);
  expect(at(book({funded:75000000}),16)).toBe(25000003);
  expect(at(book({funded:100000003}),16)).toBe(0);
 });
 it('counts a fund’s installments, every holding, and nothing of a loan gone bad',()=>{
  const fund={kind:'lihtc' as const,amount:50000000,funded:12500000,draws:4};
  expect(at(book({},fund),10)).toBe(25000000+12500000);
  expect(at(book({late:1,amount:25000000}),10)).toBe(0);
  expect(at(book({late:1}),10)).toBe(0);
 });
 it('leaves out what a corporation has promised, which keeps its own cash, and is nothing without a desk',()=>{
  const s=b.working(sub,200000000);
  b.send(s,takes(...ask(s,[{amount:100000000,months:60,draws:4}])));
  expect(last(s).book[0]?.funded).toBe(25000000);
  expect(at(s,s.meta.monthIndex-1)).toBe(0);
  expect(at(b.opening(),3)).toBe(0);
 });
});
