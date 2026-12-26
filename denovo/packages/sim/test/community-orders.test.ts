import {describe,expect,it} from 'vitest';
import type {GameState} from '../src/index';
import {costOf,dividendRoom,wanting,welfareCount} from '../src/businesses/community';
import {ask,balance,bench,child,company,desk,last,limits,need,sub,takes} from '../bin/community';

/** The small gaps in a corporation's orders (Stage 34, U4; item 71): what the month's lock would lose is refused as it is signed, the room shown is the room there is, and what a dividend and a cure are reckoned from. Money is in cents. */
const b=bench(),{engine:e,play,sign}=b,c=e.catalog,bytes=e.save(b.working(company,250_000_000)),fresh=()=>e.load(bytes),month=(s:GameState)=>s.meta.monthIndex,leaf=(code:string)=>need(c.chart.leafByCode.get(code));
const cost=(book:number)=>costOf(c,false,1,true,Array.from({length:book},()=>({}) as never),'open').cost;
/** Capital paid in, written by hand as earnings kept, in the balances and the last close. */
function earned(s:GameState,amount:number){
 const {ledger}=child(s),paid=leaf(c.roles.surplus),kept=c.chart.retainedEarnings;
 for(const xs of [ledger.balances,need(ledger.periods.at(-1)).closing]){xs[paid]=Number(xs[paid])+amount;xs[kept]=Number(xs[kept])-amount;}
}

describe('something new, signed for a month whose lock is bound to stop the desk',()=>{
 const offer=(s:GameState)=>b.order(s,takes(...ask(s,[{amount:25_000_000}])));
 it.each<[string,(s:GameState)=>void]>([['a compliance program under its standard',s=>{s.compliance.strength[0]=.3;}],['an incident of last month',s=>{s.incidents.tail=1;}],
  ['a draw missed',s=>{last(s).missed=1;}]])('is refused as it is signed: %s',(_,spoil)=>{
  const s=fresh(),order=offer(s);expect(b.refused(structuredClone(s),order)).toBe(false);
  spoil(s);
  const t=structuredClone(s);play(t);
  // The lock does stop it, by itself.
  if(need(t.businesses.cases[0]).status==='suspended')expect(b.refused(s,order)).toBe(true);
  else throw Error('The lock did not stop it');
 });
 it('is refused beside terms that would, whichever is signed first',()=>{
  const drop=(s:GameState)=>b.order(s,{policy:{...desk(s).policy,mode:'policy',review:false}});
  const s=fresh();sign(s,{modes:{staffing:'delegated'}});sign(s,drop(s));play(s);expect(need(s.businesses.cases[0]).status).toBe('suspended');
  const x=fresh();sign(x,{modes:{staffing:'delegated'}});play(x);
  // Reviews are the department head's here, and not the player's: a policy would drop them.
  sign(x,b.order(x,{policy:{...desk(x).policy,review:false}}));play(x);expect(need(x.businesses.cases[0]).status).toBe('effective');
  const order=offer(x),y=structuredClone(x);
  sign(x,order);expect(b.refused(structuredClone(x),{modes:{staffing:'policy'}})).toBe(true);expect(b.refused(structuredClone(x),{modes:{staffing:'manual'}})).toBe(false);
  sign(y,{modes:{staffing:'policy'}});expect(b.refused(y,order)).toBe(true);
 });
});
it('shows the room under the 15% that there is, in the month after an advance too',()=>{
 const s=b.working(sub,150_000_000),view=(x:GameState)=>need(need(e.businesses(x).cases[0]).community).limit,never=e.load(e.save(s));
 sign(s,b.fund(s,'advance',20_000_000));play(s);play(never);
 expect(child(s).history.at(-1)?.order).toMatchObject({action:'advance'});
 // The bank has it back before anything new settles: what may be signed is what could be without it, but for the fee, which both keep.
 const {cap}=limits(b,s);expect(view(s).room).toBe(Math.max(0,cap-welfareCount(c,s,undefined,false,true).total));
 expect(view(s).room-view(never).room).toBe(Number(child(s).history.at(-1)?.fee)+cap-limits(b,never).cap);
});
describe('the most it may send home',()=>{
 it('is its earnings kept, or what a month’s costs, its promises and what it is ordered to take on leave of its cash',()=>{
  const s=fresh();earned(s,250_000_000);
  const free=balance(e,child(s).ledger,'1120')-child(s).tax.payable,held=last(s).book.length;
  expect(dividendRoom(c,s,1)).toBe(free-cost(held));
  const [quarterly]=ask(s,[{amount:100_000_000,draws:4}]);sign(s,b.order(s,takes(need(quarterly))));
  // All of it is set aside as it is ordered, the draws to come too.
  expect(dividendRoom(c,s,1)).toBe(free-cost(held)-100_000_000);
  const most=dividendRoom(c,s,1);
  expect([b.refused(structuredClone(s),b.fund(s,'distribute',most+1)),b.refused(structuredClone(s),b.fund(s,'distribute',most))]).toEqual([true,false]);
  // A month after such an order three of its four quarterly draws are still promised.
  const x=fresh();sign(x,b.order(x,takes(...ask(x,[{amount:100_000_000,draws:4}]))));play(x);
  const h=last(x),owed=h.book.reduce((n,y)=>n+y.amount-y.funded,0);expect(owed).toBe(75_000_000);
  earned(x,250_000_000);const now=balance(e,child(x).ledger,'1120')-child(x).tax.payable;
  expect(dividendRoom(c,x,1)).toBe(now-cost(h.book.length)-owed);
 });
});
it('is not set up on cash it has not got: an advance’s fee short, a cent short, and enough',()=>{
 const s=b.clear(b.launch(company)),price=10_000_000;
 sign(s,b.fund(s,'capitalize',price));play(s);sign(s,b.fund(s,'advance',1_000_000));play(s);
 const own=(x:GameState)=>need(x.entityBooks?.children[0]),fee=Number(own(s).history.at(-1)?.fee);expect(fee).toBeGreaterThan(1);
 expect(b.refused(structuredClone(s),b.fund(s,'commit',price))).toBe(true);
 const x=structuredClone(s);sign(x,b.fund(x,'capitalize',fee-1));play(x);expect(b.refused(x,b.fund(x,'commit',price))).toBe(true);
 sign(s,b.fund(s,'capitalize',fee));play(s);sign(s,b.fund(s,'commit',price));play(s);expect(own(s).committed).toBe(month(s)-1);
});
it('lacks its tax past its date beside its bills and its promises',()=>{
 const s=fresh(),x=child(s),h=last(s),row=need(x.history.at(-1)),cash=leaf(c.roles.cash),bills=leaf(c.roles.accruedExpenses),{closing}=need(x.ledger.periods.at(-1));
 expect([wanting(c,s,1),h.book.length]).toEqual([0,0]);
 // Written by hand: $300 of cash, $500 of tax and nothing else due.
 closing[cash]=30_000;row.tax.payable=50_000;expect(wanting(c,s,1)).toBe(20_000);
 // With a bill of $700 unpaid the costs of this month and the next go first.
 closing[bills]=-70_000;h.unpaid=70_000;expect(wanting(c,s,1)).toBe(90_000+2*cost(0));
});
