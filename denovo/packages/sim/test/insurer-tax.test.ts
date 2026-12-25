import {beforeEach,describe,expect,it,vi} from 'vitest';
import type {GameState} from '../src/index';
import {child,desk,last,line,partner,terms} from '../bin/insurer';
import {marketBench,need,work} from '../bin/insurer-market';
import {classTotal} from '../src/bank/measures';
import {shortfall} from '../src/businesses/insurer';
import {runoffFunding} from '../src/businesses/settle';
import {statutoryAt} from '../src/businesses/insurer-capital';
import type {Pair} from '../src/businesses/insurer-book';

// Storms written by hand, as in `insurer-stress`.
let storms:Record<number,Pair[]>={};
vi.mock('../src/businesses/insurer-catastrophe',()=>({stormsOf:(_p:unknown,_s:unknown,_d:unknown,month:number,draws:unknown)=>draws?storms[month]??[]:[]}));
beforeEach(()=>{storms={};});
const b=marketBench(),{engine,sign,c}=b,month=(s:GameState)=>s.meta.monthIndex,M=100_000_000;
const calm=(s:GameState,cra=1)=>{s.compliance.strength.fill(.95);s.supervision.ratings.fill(1);s.supervision.nextExam=900;s.supervision.reportDue=-1;s.cra.ratings[0]=cra;};
const play=(s:GameState,n=1,cra=1)=>{for(let i=0;i<n;i++){calm(s,cra);b.play(s);}return s;};
const sound=(s:GameState)=>{expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));};
const cash=(s:GameState)=>b.balance(child(s).ledger,'1120'),row=(s:GameState,m=month(s)-1)=>need(child(s).history.find(h=>h.period===m)),lateOf=(s:GameState)=>{const {late}=row(s);return late?late.federal+late.state:0;};
const paid=(s:GameState)=>row(s).settlement.federal.paid+row(s).settlement.state.paid;
/** At work at the dear price for over two years, with cover the reinsurer pays from the third month on; the storm of $58,000,000 is to come in this month. */
const working=(()=>{const s=b.writer({...terms,route:partner},750_000_000,{premium:30*M,price:'premium'},{mode:'manual'});play(s,26);
 sign(s,{insurer:{id:1,month:month(s),cover:need(engine.insurerCover(s,1,{retention:.3*M,limit:60*M})[0])}});play(s);return engine.save(s);})();
const struck=()=>{const s=engine.load(working);storms={[month(s)]:[[58*M,58*M]]};return s;};

describe('tax that falls due while the cash is out on claims (E4; the owner, 24 December 2026)',()=>{
 it('waits, is paid as cash comes and never takes cash that is not there, in a company at work',()=>{
  const s=struck();
  play(s,2);
  // October's payment: $73,357.44 more than the company has, with $11,800,000 over its minimum.
  const due=child(s).tax.payable,had=cash(s),excess=need(statutoryAt(c,s.entityBooks,1,month(s)-1)).excess;
  expect(month(s)%3).toBe(0);expect(due-had).toBe(7_335_744);expect(excess).toBeGreaterThan(10*M);expect(last(s).unpaid).toBeGreaterThan(0);
  play(s);sound(s);
  expect(cash(s)).toBe(0);expect(paid(s)).toBe(had);expect(lateOf(s)).toBe(due-had);expect(child(s).tax.payable).toBeGreaterThan(due-had);
  expect(row(s).settlement.state.paid&&row(s).late?.federal).toBeFalsy();
  const told=()=>s.businesses.events.filter(e=>e.message.includes('Income tax of'));
  expect(told().map(e=>e.message)).toEqual(['insurer #1 Income tax of 7335744 cents is due and not paid: its cash is out on claims. It is paid as cash comes, after claims and before its people. New policies stop until it is paid.']);
  expect(need(engine.businesses(s).cases[0]?.insurer).taxLate).toBe(7_335_744);
  // Nothing new is written, nor could it be; the money for it may come from the parent, with the bills and the claims.
  expect(line(s).status).toBe('suspended');expect(b.allowed(s,b.act(s,'restart',1))).toBe(false);
  expect(shortfall(c,s,1,month(s))).toBe(last(s).unpaid+work(s).late+7_335_744);
  play(s);sound(s);
  // The reinsurer pays: the claims first, then the tax that waited and not a cent of what is not yet due, then the people.
  expect(work(s).late).toBe(0);expect(last(s).unpaid).toBe(0);expect(lateOf(s)).toBe(0);expect(paid(s)).toBe(7_335_744);expect(cash(s)).toBeGreaterThan(child(s).tax.payable);
  expect(desk(s).seized).toBeUndefined();
  calm(s);expect(b.allowed(s,b.act(s,'restart',1))).toBe(true);sign(s,b.act(s,'restart',1));play(s);sound(s);expect(line(s).status).toBe('effective');
  play(s,2);expect(lateOf(s)).toBe(0);sound(s);expect(told()).toHaveLength(1);
 });
 it('waits in a company that winds down, where the parent may pay in the bills, the claims and the tax and not a cent more',()=>{
  const s=struck();sign(s,b.act(s,'runoff',1));play(s,3);sound(s);
  const wait=lateOf(s),most=last(s).unpaid+work(s).late+wait;
  expect(wait).toBeGreaterThan(0);expect(cash(s)).toBe(0);expect(s.businesses.events.at(-1)?.message).toMatch(/before its people\.$/);
  // With no cash at all in October: $225,000 for its cover and $6,995.70 given back to customers, less the 16% of commission and tax on that, are owed as bills beside its people's.
  const w=work(s);expect([w.cession?.paid,w.refunds[0],w.due]).toEqual([22_500_000,699_570,0]);
  expect(w.short).toBe(22_500_000+699_570-111_931);expect([last(s).paid,last(s).unpaid]).toEqual([0,w.short+2*5_235_000]);expect(b.balance(child(s).ledger,'2320')).toBe(-last(s).unpaid);
  expect(shortfall(c,s,1,month(s))).toBe(most);calm(s);
  const may=(amount:number)=>runoffFunding(c,s,line(s),{id:1,month:month(s),action:'capitalize',amount});
  expect(may(most)).toBe(true);expect(may(most+1)).toBe(false);expect(b.allowed(s,b.fund(s,'capitalize',M,1))).toBe(true);
  const owed=last(s).unpaid,after=engine.load(engine.save(s));play(after);expect([last(after).paid,last(after).unpaid,lateOf(after),paid(after)]).toEqual([owed+5_235_000,0,0,wait]);
  let n=0;while(desk(s).completed===undefined&&n++<60){play(s);if(n<4||lateOf(s)||desk(s).completed!==undefined)sound(s);}
  expect(desk(s).completed).toBe(month(s)-1);expect(desk(s).seized).toBeUndefined();expect(lateOf(s)).toBe(0);
 });
 it('waits too in a month whose order brings money in, which comes after the tax and pays it the month after',()=>{
  const s=struck();play(s,2);calm(s);sign(s,b.fund(s,'capitalize',3*M,1));play(s);sound(s);
  const wait=lateOf(s);expect(wait).toBeGreaterThan(0);expect(cash(s)).toBe(3*M);
  play(s);sound(s);expect(lateOf(s)).toBe(0);expect(paid(s)).toBe(wait);
 });
 it('is not opened again while a bill alone is unpaid, with its capital and its tax in order',()=>{
  // Struck a month later: October's tax is paid, and November finds nothing for its people.
  const s=engine.load(working);play(s);storms={[month(s)]:[[58*M,58*M]]};play(s,3);
  expect(line(s).status).toBe('suspended');expect(lateOf(s)).toBe(0);expect(last(s).unpaid).toBeGreaterThan(0);
  expect(need(statutoryAt(c,s.entityBooks,1,month(s)-1)).excess).toBeGreaterThan(0);calm(s);
  expect(b.allowed(s,b.act(s,'restart',1))).toBe(false);
  let n=0;while(last(s).unpaid&&n++<6)play(s);
  calm(s);expect(last(s).unpaid).toBe(0);expect(b.allowed(s,b.act(s,'restart',1))).toBe(true);
 });
 it('is proved in a save: what waits, what was paid and to whom',()=>{
  const s=struck();play(s,3);
  const refused=(f:(y:GameState)=>void)=>{const y=structuredClone(s);f(y);expect(()=>engine.load(engine.save(y)),f.toString()).toThrow();};
  expect(row(s).late).toBeDefined();
  for(const k of ['federal','state'] as const)for(const by of [1,-1])refused(y=>{const late=need(row(y).late);late[k]+=by;});
  refused(y=>{const late=need(row(y).late);late.federal-=1;late.state+=1;});
  refused(y=>{delete row(y).late;});refused(y=>{row(y,month(y)-2).late={federal:1,state:0};});refused(y=>{row(y,month(y)-2).late={federal:0,state:0};});
  refused(y=>{const x=row(y).settlement;x.federal.paid-=1;x.state.paid+=1;});
  refused(y=>{const x=row(y).tax;x.federal.unpaid-=1;x.state.unpaid+=1;});
  // So too in a month long closed, from which nothing starts any more.
  for(const k of ['federal','state'] as const)refused(y=>{row(y,month(y)-3).tax[k].unpaid+=1;});
  // One cent paid to the state before the federal part was, in every place that says so.
  refused(y=>{const {late,settlement,tax}=row(y),z=child(y).tax,l=need(late);l.federal++;l.state--;settlement.federal.paid--;settlement.state.paid++;tax.federal.unpaid++;tax.state.unpaid--;z.federalUnpaid++;z.stateUnpaid--;});
  refused(y=>{const {tax}=child(y);tax.federalUnpaid++;tax.stateUnpaid--;});refused(y=>{child(y).tax.refundDue=1;});
 });
});

describe('a refund still to come to a company its state ends (D2; the owner, 24 December 2026)',()=>{
 /** Struck in November and December of a year whose first quarters' tax it had paid, until it ends: the books the month before and after. */
 const ended=(hits:Record<number,Pair[]>)=>{
  const s=b.writer({...terms,route:partner},400_000_000,{premium:10*M,price:'premium'},{mode:'manual'});
  storms=hits;
  let x=s,n=0;play(s,52-month(s));while(desk(s).completed===undefined&&n++<14){x=engine.load(engine.save(s));play(s);sound(s);}
  return {s,x};
 };
 const equity=(s:GameState)=>classTotal(c,child(s).ledger.balances,'equity');
 it.each([['alone, in the January after',{52:[[30*M,30*M]],53:[[30*M,30*M]]},54,0],['beside tax it owes and has no cash for, which it is counted before',{52:[[20*M,25*M]],53:[[13*M,16*M]]},55,7_977_285]] as [string,Record<number,Pair[]>,number,number][])('goes to its state with all else, %s',(_name,hits,month_,owes)=>{
  const {s,x}=ended(hits),refund=7_951_761,{tax}=child(x);
  expect(desk(s).completed).toBe(month_);expect(last(s).estate).toBeDefined();
  expect([tax.receivable,tax.refundDue,tax.payable,cash(x)]).toEqual([refund,refund,owes,0]);
  // Its whole deficit at the last close, the refund in it, is what others now pay; it is left with its tax, the cash for that, and nothing.
  expect(last(s).estate).toBe(equity(x));
  expect(last(s).estate).toBe(refund-owes-(work(x).unearned+work(x).reserves[0]+work(x).reserves[1]+last(x).unpaid));
  expect(equity(s)).toBe(0);expect([child(s).tax.receivable,child(s).tax.refundDue,b.balance(child(s).ledger,'1615')]).toEqual([0,0,0]);
  expect(cash(s)).toBe(owes);expect(child(s).tax.payable).toBe(owes);
  expect(s.businesses.events.filter(e=>e.message.includes('an income tax refund due to it included'))).toHaveLength(1);
  // April comes and brings nothing; the quarter's tax is paid, and nothing lies in the company.
  play(s,60-month(s));sound(s);
  expect(child(s).history.filter(h=>h.period>=month_).every(h=>!h.settlement.federal.refunded&&!h.settlement.state.refunded)).toBe(true);
  expect(cash(s)).toBe(0);expect(child(s).tax.payable).toBe(0);expect(equity(s)).toBe(0);
  for(const scope of ['consolidated','bank','company','parent'] as const)engine.statements(s,{scope});
  for(const f of [(y:GameState)=>{child(y).tax.refundDue=1;child(y).tax.receivable=1;row(y).tax.receivable=1;},(y:GameState)=>{row(y).tax.receivable=1;},(y:GameState)=>{row(y,57).settlement.federal.refunded=1;}]){
   const y=structuredClone(s);f(y);expect(()=>engine.load(engine.save(y)),f.toString()).toThrow();
  }
 });
});
