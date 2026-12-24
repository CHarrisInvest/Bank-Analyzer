import {beforeEach,describe,expect,it,vi} from 'vitest';
import type {GameState} from '../src/index';
import {child,desk,last,line,partner,terms} from '../bin/insurer';
import {marketBench,need,work} from '../bin/insurer-market';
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
  expect(shortfall(c,s,1,month(s))).toBe(most);calm(s);
  const may=(amount:number)=>runoffFunding(c,s,line(s),{id:1,month:month(s),action:'capitalize',amount});
  expect(may(most)).toBe(true);expect(may(most+1)).toBe(false);expect(b.allowed(s,b.fund(s,'capitalize',M,1))).toBe(true);
  let n=0;while(desk(s).completed===undefined&&n++<60){play(s);if(n<4||lateOf(s)||desk(s).completed!==undefined)sound(s);}
  expect(desk(s).completed).toBe(month(s)-1);expect(desk(s).seized).toBeUndefined();expect(lateOf(s)).toBe(0);
 });
 it('waits too in a month whose order brings money in, which comes after the tax and pays it the month after',()=>{
  const s=struck();play(s,2);calm(s);sign(s,b.fund(s,'capitalize',3*M,1));play(s);sound(s);
  const wait=lateOf(s);expect(wait).toBeGreaterThan(0);expect(cash(s)).toBe(3*M);
  play(s);sound(s);expect(lateOf(s)).toBe(0);expect(paid(s)).toBe(wait);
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
 });
});

describe('a refund still to come to a company its state ends (D2; the owner, 24 December 2026)',()=>{
 it('x',()=>{const out:string[]=[];for(const m of [42,43,44,45,46,47,48,49,50,51,52,53]){const s=b.writer({...terms,route:partner},400_000_000,{premium:10*M,price:'premium'},{mode:'manual'});play(s,m-month(s));storms={[m]:[[30*M,30*M]]};let r='';let g=0;while(desk(s).completed===undefined&&g++<14){r=month(s)+' payable '+child(s).tax.payable+' receivable '+child(s).tax.receivable+' due '+child(s).tax.refundDue+' cash '+cash(s);play(s);}out.push(m+' seized '+desk(s).seized+' ended '+desk(s).completed+' '+r+' estate '+last(s).estate+' after '+child(s).tax.receivable+' '+cash(s));sound(s);play(s,6);out.push('   later cash '+cash(s)+' rec '+child(s).tax.receivable);}throw Error(out.join('\n'));},100000);
});
