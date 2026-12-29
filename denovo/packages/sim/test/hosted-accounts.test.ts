import {describe,expect,it,vi} from 'vitest';
import {periodRecord} from '../src/accounting/ledger';
import {incomeTotals} from '../src/accounting/selectors';
import type * as Profit from '../src/businesses/profit';
import {ask,bench,desk,last,need,paper,QUIET} from '../bin/data-services';

/**
 * What a processor hosts for other banks is no work of the bank's (Stage 36, item 156): it runs on the platform its clients pay for and is
 * insured by those banks, so it weighs nothing in the pools of the bank's common costs. A share is reckoned as it is read: nothing in a month,
 * in an order or in a save asks for one. Every call of `allocate` is counted here to show that.
 */
const read=vi.hoisted(()=>({calls:0}));
vi.mock('../src/businesses/profit',async load=>{
 const real=await load<typeof Profit>();
 return {...real,allocate:(...x:Parameters<typeof real.allocate>)=>{read.calls++;return real.allocate(...x);}};
});
const {allocate,unpack}=await import('../src/businesses/profit');
type Rows=ReturnType<typeof unpack>;
const METHODS=['revenue','rwa'] as const,sum=<T>(xs:readonly T[],f:(x:T)=>number)=>xs.reduce((n,x)=>n+f(x),0);
const b=bench(QUIET),{engine}=b,c=engine.catalog;

/** Two banks signed, brought over and served, beside orders of every kind the group has: an allocation, capital, staff and a policy. */
const before=read.calls,s=b.working();
b.send(s,{signs:ask(s,{accounts:60000},{accounts:33600}).map(paper),policy:{mode:'manual',people:7,most:10,steps:3}});
b.play(s,4);
b.sign(s,{modes:{staffing:'policy'}});
b.sign(s,{entityOrders:[{id:1,month:s.meta.monthIndex,action:'capitalize',amount:1000000}]});
b.sign(s,{allocation:{month:s.meta.monthIndex,method:'rwa'}});
b.play(s,3);
b.send(s,{policy:{mode:'policy',people:6,most:12,steps:3}});b.play(s,5);
const kept=engine.save(s),again=engine.load(kept);
engine.advance(again,{target:{months:1},stopOn:[]});b.play(s);
const asked=read.calls-before,same=engine.hash(again)===engine.hash(s);

const months=s.management.history.filter(h=>h.month>=need(desk(s).history[0]).month).map(h=>({month:h.month,method:h.method,rows:unpack(c,h)}));
const company=(rows:Rows)=>need(rows.find(f=>f.line==='processing'&&f.entity>2)),mine=<T extends {product:string}>(rows:readonly T[])=>need(rows.find(f=>f.product==='affiliate.1'));
/** The same month with nothing hosted. */
const bare=(rows:Rows)=>rows.map(f=>f===company(rows)?{...f,accounts:0,transactions:0}:{...f});

describe('accounts a processor hosts for other banks',()=>{
 it('are in its own row as many as it serves, and give its line at the bank no cent of the common costs',()=>{
  expect(last(s).accounts).toBeGreaterThan(93600);
  for(const {month,rows} of months){
   const h=need(desk(s).history.find(x=>x.month===month));
   expect([company(rows).accounts,company(rows).transactions]).toEqual([h.accounts,h.transactions]);
   for(const method of METHODS)expect(allocate(rows,method).map(({accounts:_a,transactions:_t,...f})=>f)).toEqual(allocate(bare(rows),method).map(({accounts:_a,transactions:_t,...f})=>f));
  }
 });
 it('leave the pools of accounts and of work to the bank’s own lines, while its people bear their part of what people cost',()=>{
  const {rows}=need(months.at(-1)),own=rows.filter(f=>f.entity===1&&!['tax','legacy','shared'].includes(f.line)),x=company(rows);
  // The bank's row weighs nothing by itself in the two pools, so that what it bears is of people and the space they take, of the desks' platform and of overhead.
  expect([mine(rows).accounts,mine(rows).transactions]).toEqual([0,0]);
  const people=sum(own,f=>f.fte)+x.fte,space=sum(own,f=>f.space)+x.space,pool=(d:string)=>sum(rows.filter(f=>f.driver===d),f=>f.noninterestExpense),seat=(mine(rows).fte+x.fte)/people,room=(mine(rows).space+x.space)/space;
  expect([pool('accounts')>0,pool('transactions')>0,pool('platform')]).toEqual([true,true,0]);
  for(const method of METHODS)expect(Math.abs(mine(allocate(rows,method)).allocated-pool('fte')*seat-pool('space')*room)).toBeLessThan(4);
  // The two pools are the bank's lines' whole: each cent of them is borne.
  const others=(d:'accounts'|'transactions')=>sum(own,f=>f[d]);
  expect(Math.min(others('accounts'),others('transactions'))).toBeGreaterThan(0);
 });
 it('do not stop the lines from adding up to the income statement to the cent, month by month and over the year',()=>{
  for(const {month,rows} of months){
   const book=incomeTotals(c.chart,periodRecord(s.bank.ledger,month).activity);
   for(const method of METHODS){
    const bank=allocate(rows,method).filter(f=>f.entity===1);
    expect([sum(bank,f=>f.net),sum(bank,f=>f.pretax),sum(bank,f=>f.allocated)+0,sum(bank,f=>f.overhead)+0]).toEqual([book.netIncome,book.pretaxIncome,0,0]);
   }
  }
  for(const span of ['month','trailing'] as const)for(const method of METHODS){
   const view=engine.profitability(s,{span,method});
   expect(sum(view.health,row=>row.net)).toBe(engine.statements(s,{span,scope:'company'}).income.totals.netIncome);
   const line=need(view.health.find(row=>row.name==='processing')),whole=sum(months.slice(view.from-need(months[0]).month,view.to+1-need(months[0]).month),m=>mine(allocate(m.rows,method)).allocated);
   if(view.from>=need(months[0]).month)expect(line.allocated).toBe(whole);
  }
 });
 it('move nothing the game does: no month, order, save or load asks what a line bears, and a save keeps what is weighed, not the share',()=>{
  expect(asked).toBe(0);expect(same).toBe(true);
  // So a closed month of any save is told by the rule of today, with nothing to convert.
  for(const h of s.management.history)expect(Object.keys(h).filter(k=>!['month','target','method','keys','data'].includes(k))).toEqual([]);
  expect(engine.load(engine.save(s)).management.history.map(h=>unpack(c,h))).toEqual(s.management.history.map(h=>unpack(c,h)));
 });
 it('are no part of the common costs its page and Business health reckon its break-even with',()=>{
  const quote=need(engine.businesses(s).cases[0]?.dataServices?.breakEven),rows=months.slice(-12),row=need(engine.breakEvens(s).find(x=>x.line==='processing'));
  const beyond=Math.round(sum(rows,m=>{const f=mine(allocate(bare(m.rows),s.management.method));return f.allocated+f.overhead-f.noninterestIncome;})/rows.length);
  expect(quote.resources.shared).toBe(beyond);
  expect(row.now).toMatchObject({count:last(s).accounts});
  expect(row.at?.count).toBe(need(quote.cases.find(x=>x.x.price===1&&!x.x.stress)).first);
 });
});
