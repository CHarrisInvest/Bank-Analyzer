import {describe,expect,it} from 'vitest';
import type {GameState} from '../src/index';
import {credit,debit,openPeriod,post} from '../src/accounting/ledger';
import {cents} from '../src/core/money';
import {companyBench,LINES,need} from '../bin/company-lines';

/**
 * Income tax that falls due with the cash gone, for every kind of company (Stage 34, U4; items 48 and 59). Each has earned
 * by hand and spent by hand: its income in the last month of a quarter, its cash on something that is no cash the month
 * after. Everything else is the month runner's, with every check on. Money is in cents.
 */
const b=companyBench(),{engine,c}=b,start=engine.save(b.opening()),month=(s:GameState)=>s.meta.monthIndex;
const move=(s:GameState,id:number,dr:string,cr:string,amount:number)=>{const l=b.child(s,id).ledger;post(c.chart,l,{period:openPeriod(l),phase:'corporate',source:'test.by-hand',lines:[debit(dr,cents(amount)),credit(cr,cents(amount))]});};
const row=(s:GameState,id:number)=>need(b.child(s,id).history.at(-1)),{cash}=c.roles,income=c.config.authority.books.pickup;
/** An insurer's income is tied to its policies, so its own tests hold its saves (`insurer-tax.test.ts`): income by hand is refused there. */
const kept=(s:GameState)=>{if(s.entityBooks?.insurers)return;const t=engine.load(engine.save(s));expect(engine.hash(t)).toBe(engine.hash(s));engine.loadForecast(engine.forecastPacket(s));};
/** Rates of the config: 21% federal, and the state's on the same income, which federal income allows for. */
const spent=(id:string)=>{
 const s=engine.load(start),[n]=b.authorize(s,need(LINES.find(x=>x.id===id))),at=need(n);
 b.form(s,at);
 while(month(s)%3!==2)b.play(s);
 move(s,at,cash,income,5_000_000);b.play(s);
 return {s,at,due:row(s,at).tax};
};

describe('tax with no cash',()=>{
 it.each(LINES.map(x=>x.id))('%s: is paid as far as cash goes, federal first, waits for the rest and never takes cash under nothing',id=>{
  const {s,at,due}=spent(id),federal=due.federal.unpaid,state=due.state.unpaid;
  // On $50,000, less what it had lost before: at most a fifth and a tenth of it.
  expect(federal).toBeGreaterThan(state);expect(state).toBeGreaterThan(20_000);
  // All but the federal tax and a cent has gone into something that is no cash.
  move(s,at,'1510',cash,b.cash(s,at)-federal-1);
  b.play(s);
  expect(row(s,at).late).toEqual({federal:0,state:state-1});
  expect(row(s,at).settlement).toMatchObject({federal:{paid:federal},state:{paid:1}});
  expect(b.cash(s,at)).toBe(0);kept(s);
  // Nothing comes in: it waits, and is asked for again though no quarter has passed.
  b.play(s);expect(row(s,at).late).toEqual({federal:0,state:state-1});expect(b.cash(s,at)).toBe(0);kept(s);
  // Its owner brings what waits. That is paid the month after, to the last cent.
  b.sign(s,b.batch(s,[at,'capitalize',state-1]));b.play(s);expect(b.cash(s,at)).toBe(state-1);kept(s);
  b.play(s);expect(row(s,at).late).toBeUndefined();expect(row(s,at).settlement.state.paid).toBe(state-1);expect([b.cash(s,at),b.child(s,at).tax.payable]).toEqual([0,0]);kept(s);
 });
 it('is refused in a save where it waits with cash in hand, or says it paid what it did not',()=>{
  const {s,at}=spent('leasing');
  move(s,at,'1510',cash,b.cash(s,at)-1000);b.play(s);
  const {late}=row(s,at);expect(late?.federal).toBeGreaterThan(0);
  const spoil=(f:(t:GameState)=>void)=>{const t=structuredClone(s);f(t);expect(()=>engine.load(engine.save(t)),f.toString()).toThrow();};
  spoil(t=>{delete row(t,at).late;});spoil(t=>{need(row(t,at).late).federal-=1;});spoil(t=>{need(row(t,at).late).state+=1;});
  spoil(t=>{row(t,at).settlement.federal.paid+=1;need(row(t,at).late).federal-=1;});
  // Paid in full with cash to spare: no part of it can have waited.
  const paid=spent('leasing');b.play(paid.s);expect(row(paid.s,paid.at).settlement.federal.paid).toBeGreaterThan(5);
  const t=structuredClone(paid.s);row(t,paid.at).settlement.federal.paid-=5;row(t,paid.at).late={federal:5,state:0};expect(()=>engine.load(engine.save(t))).toThrow();
 });
 it('may be brought by its owner while it winds down, what waits and not a cent more, and then what is left goes home',()=>{
  const {s,at}=spent('ria');
  b.sign(s,b.act(s,'runoff',at));move(s,at,'1510',cash,b.cash(s,at)-1000);b.play(s);
  const {federal,state}=need(row(s,at).late),lacks=federal+state;
  expect(b.allowed(s,b.batch(s,[at,'capitalize',lacks+1]))).toBe(false);
  b.sign(s,b.batch(s,[at,'capitalize',lacks]));b.play(s,2);
  expect([b.cash(s,at),b.child(s,at).tax.payable]).toEqual([0,0]);kept(s);
 });
});
