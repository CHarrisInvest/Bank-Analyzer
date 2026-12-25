import {beforeEach,describe,expect,it,vi} from 'vitest';
import type {GameState} from '../src/index';
import {busy,busyBench,child,desk,last,line,need,route,sells} from '../bin/title-company';
import {dueOf} from '../src/businesses/title-company';

// The month's mistakes written by hand: each at its whole size.
let next:number[]=[];
vi.mock('../src/businesses/title-company-book',async original=>({...await original<object>(),drawErrors:(_:unknown,closed:number)=>{const now=next.slice(0,closed);next=[];return now;}}));
beforeEach(()=>{next=[];});
const sum=(xs:readonly number[])=>xs.reduce((n,x)=>n+x,0);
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
 it('stops new files by itself, and lets them in again once it is paid',()=>{
  // No play leads here: bills are paid only from what is over the tax, so that tax waits beside unpaid bills. The wait is written in by hand, on tax the company does owe.
  const s=b.start({...sells,route:{...route,producers:1,platformCents:2_000_000}},undefined,18);
  while(month(s)%3===0||!(row(s).tax.federal.unpaid>0))play(s);
  row(s).late={federal:row(s).tax.federal.unpaid,state:0};
  const h=last(s),open=h.stock;expect(line(s).status).toBe('effective');expect([h.unpaid,h.book.claims]).toEqual([0,[]]);expect(open).toBeGreaterThan(0);expect(dueOf(s,1,month(s))).toBe(row(s).tax.federal.unpaid);
  play(s);
  expect(line(s).status).toBe('suspended');expect(last(s).opened).toEqual([0,0]);expect(sum(last(s).closed)).toBeGreaterThan(0);expect(sum(last(s).closed)+sum(last(s).cancelled)+last(s).stock).toBe(open);
  expect(row(s).settlement.federal.paid).toBeGreaterThan(0);expect(row(s).late).toBeUndefined();expect(dueOf(s,1,month(s))).toBe(0);
  sign(s,b.act(s,'restart'));play(s);expect(line(s).status).toBe('effective');expect(sum(last(s).opened)).toBeGreaterThan(0);
 });
 it('leaves the title insurer’s premiums whole when both fall in one month',()=>{
  // Twice and a half the loans. In June it takes hardly a file, so that July's one closing brings less than the tax on June.
  const l=busy.standin.loans,x=busyBench({...busy,standin:{...busy.standin,loans:{...l,annualDemandShareOfDeposits:{...l.annualDemandShareOfDeposits,res_1st_fixed30:2.5}}}});
  const s=x.start({...sells,route:{...route,producers:2,platformCents:2_000_000}},8_000_000,6);
  while(month(s)%12!==2)x.play(s);
  for(const n of [18,18,18,40]){next=Array.from({length:n},()=>1_000_000);x.play(s);}
  while(month(s)%12!==11)x.play(s);
  x.sign(s,x.policy(s,{share:.004}));x.play(s,2);
  const h=last(s),{late}=row(s);
  expect(sum(h.closed)).toBe(1);expect(h.held).toBeGreaterThan(0);expect(late).toBeTruthy();
  expect(x.balance(child(s).ledger,'1120')).toBe(h.held);expect(need(late).federal+need(late).state).toBeGreaterThan(0);
  expect(x.engine.hash(x.engine.load(x.engine.save(s)))).toBe(x.engine.hash(s));x.play(s);expect(last(s).remitted).toBe(h.held);
 },40_000);
 it('waits in a company that winds down, which closes only when it is paid or its bills are',()=>{
  const s=engine.load(struck);sign(s,b.act(s,'runoff'));play(s,2);sound(s);
  const due=dueOf(s,1,month(s));expect(due).toBeGreaterThan(0);
  expect(b.allowed(s,b.fund(s,'capitalize',due))).toBe(true);expect(b.allowed(s,b.fund(s,'capitalize',due+1))).toBe(false);
  sign(s,b.fund(s,'capitalize',due));for(let i=0;i<8&&desk(s).completed===undefined;i++){play(s);sound(s);expect(cash(s)).toBeGreaterThanOrEqual(0);}
 });
});

describe('the tax record of the company',()=>{
 it('is refused on load where what is unpaid or due back is not what its last return left, as an insurer’s is',()=>{
  const s=engine.load(struck);while(!child(s).tax.payable)play(s);
  const bytes=engine.save(s),filed=(x:ReturnType<typeof child>)=>need(x.history.at(-1)).tax;
  const code=(change:(x:ReturnType<typeof child>)=>void)=>{const y=engine.load(bytes);change(child(y));try{engine.load(engine.save(y));}catch(error){return String((error as {code?:string}).code??error);}return '';};
  expect(code(()=>{})).toBe('');
  const changes:Record<string,(x:ReturnType<typeof child>)=>void>={
   'return, federal':x=>{filed(x).federal.unpaid+=1;},'return, state':x=>{filed(x).state.unpaid-=1;},'none':x=>{filed(x).federal.unpaid=0;filed(x).state.unpaid=0;},'refund':x=>{x.tax.refundDue+=1;},
   'book, federal':x=>{x.tax.federalUnpaid-=1;},'book, state':x=>{x.tax.stateUnpaid+=1;},'moved between them':x=>{x.tax.stateUnpaid+=5;x.tax.federalUnpaid-=5;}};
  for(const [name,change] of Object.entries(changes))expect(code(change),name).toBe('corrupt');
 });
 it('is never refused where the engine wrote it: over a year’s end, with tax due, late or to come back, and in a packet',()=>{
  const s=engine.load(struck),seen={yearEnd:0,due:0,late:0,refund:0};
  for(let i=0;i<20;i++){
   play(s);sound(s);const x=child(s);
   if(month(s)%12===6)seen.yearEnd+=1;if(x.tax.payable>0)seen.due+=1;if(row(s).late)seen.late+=1;if(x.tax.refundDue>0||row(s).tax.receivable>0)seen.refund+=1;
  }
  expect(Object.entries(seen).filter(([,n])=>!n)).toEqual([]);
 });
});
