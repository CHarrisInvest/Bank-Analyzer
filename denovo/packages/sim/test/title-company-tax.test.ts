import {beforeEach,describe,expect,it,vi} from 'vitest';
import type {GameState} from '../src/index';
import {busyBench,child,desk,last,line,need,route,sells} from '../bin/title-company';
import {dueOf} from '../src/businesses/title-company';

// The month's mistakes written by hand: each at its whole size.
let next:number[]=[];
vi.mock('../src/businesses/title-company-book',async original=>({...await original<object>(),drawErrors:(_:unknown,closed:number)=>{const now=next.slice(0,closed);next=[];return now;}}));
beforeEach(()=>{next=[];});
const b=busyBench(),{engine,play,sign}=b,month=(s:GameState)=>s.meta.monthIndex,cash=(s:GameState)=>b.balance(child(s).ledger,'1120'),row=(s:GameState)=>need(child(s).history.at(-1));
const sound=(s:GameState)=>{
 const copy=engine.load(engine.save(s));expect(engine.hash(copy)).toBe(engine.hash(s));
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));
};
/** One closer and little capital: it earns, and a bad October and November come due in April and May. */
const struck=(()=>{
 const s=b.start({...sells,route:{...route,producers:1,platformCents:2_000_000}},8_000_000);
 play(s,6);while(month(s)%12!==3)play(s);
 for(const n of [12,14]){next=Array.from({length:n},()=>1_000_000);play(s);if(!last(s).incurred)throw Error('No mistakes');}
 while(month(s)%12!==11)play(s);
 return engine.save(s);
})();

describe('income tax that falls due with the cash gone',()=>{
 it('waits, stops new files, never touches the title insurer’s premiums, and is paid as cash comes',()=>{
  const s=engine.load(struck);
  // May's mistakes took what there was; June's last closings go to what is left of them.
  expect(desk(s).book.claims.some(x=>x.due<month(s))).toBe(true);expect(line(s).status).toBe('effective');sound(s);
  play(s);sound(s);expect(line(s).status).toBe('suspended');expect(child(s).tax.payable).toBeGreaterThan(0);
  const due=child(s).tax.payable;
  play(s);sound(s);
  const {late}=row(s);expect(late).toBeTruthy();
  const waits=need(late).federal+need(late).state;
  expect(waits).toBeLessThanOrEqual(due);expect(row(s).settlement.federal.paid+row(s).settlement.state.paid).toBe(due-waits);
  expect(cash(s)).toBe(last(s).held);expect(dueOf(s,1,month(s))).toBeGreaterThanOrEqual(waits);
  expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  sign(s,b.fund(s,'capitalize',dueOf(s,1,month(s))+20_000_000));play(s);sound(s);
  // The tax is paid in the month after the money came, bills and mistakes with it.
  play(s);sound(s);expect(row(s).late).toBeUndefined();expect(dueOf(s,1,month(s))).toBe(0);
  sign(s,b.act(s,'restart'));play(s);sound(s);expect(line(s).status).toBe('effective');
 });
 it('waits in a company that winds down, which closes only when it is paid or its bills are',()=>{
  const s=engine.load(struck);sign(s,b.act(s,'runoff'));play(s,2);sound(s);
  const due=dueOf(s,1,month(s));expect(due).toBeGreaterThan(0);
  expect(b.allowed(s,b.fund(s,'capitalize',due))).toBe(true);expect(b.allowed(s,b.fund(s,'capitalize',due+1))).toBe(false);
  sign(s,b.fund(s,'capitalize',due));for(let i=0;i<8&&desk(s).completed===undefined;i++){play(s);sound(s);expect(cash(s)).toBeGreaterThanOrEqual(0);}
 });
});
