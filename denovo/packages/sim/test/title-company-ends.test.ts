import {describe,expect,it} from 'vitest';
import {bankConfig} from '@denovo/config';
import type {GameState} from '../src/index';
import {busy,busyBench,child,closes,desk,last,line,need,partner,sells} from '../bin/title-company';
import {dueOf} from '../src/businesses/title-company';

const q=bankConfig.titleCompany,b=busyBench(),{engine,play,sign}=b,worked=engine.save(b.start(undefined,undefined,8)),fresh=()=>engine.load(worked);
const sum=(xs:readonly number[])=>xs.reduce((a,x)=>a+x,0),month=(s:GameState)=>s.meta.monthIndex;
type Bench=ReturnType<typeof busyBench>;
const cash=(x:Bench,s:GameState)=>x.balance(child(s).ledger,'1120');
/** Saved, loaded, seen alike by the forecast worker and played on alike. */
function sound(x:Bench,s:GameState){
 const e=x.engine,copy=e.load(e.save(s)),on=e.load(e.save(s));
 expect(e.hash(copy)).toBe(e.hash(s));
 expect(e.forecast(e.loadForecast(e.forecastPacket(s)),{months:3})).toEqual(e.forecast(s,{months:3}));
 x.play(copy);x.play(on);expect(e.hash(copy)).toBe(e.hash(on));e.load(e.save(copy));
}
const erring={...busy,titleCompany:{...q,errors:{...q.errors,odds:1}}},E=busyBench(erring);

describe('when the cash is not there',()=>{
 it('leaves bills unpaid, keeps the title insurer’s premiums whole, stops new files, and restarts once the holding company has paid in',()=>{
  const s=b.start(undefined,12_000_000);
  while(!last(play(s)).unpaid)if(month(s)>60)throw Error('Never short');
  const h=last(s);expect(cash(b,s)).toBe(h.held+child(s).tax.payable);sound(b,s);
  play(s);expect(line(s).status).toBe('suspended');expect(last(s).remitted).toBe(h.held);
  play(s,3);expect(cash(b,s)).toBeGreaterThanOrEqual(last(s).held);sound(b,s);
  const due=dueOf(s,1,month(s));expect(due).toBe(last(s).unpaid);expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  expect(b.allowed(s,b.fund(s,'commit',100))).toBe(false);
  sign(s,b.fund(s,'capitalize',due+20_000_000));play(s,2);expect(last(s).unpaid).toBe(0);sound(b,s);
  sign(s,b.act(s,'restart'));play(s);expect(line(s).status).toBe('effective');expect(sum(last(s).opened)).toBeGreaterThan(0);
 });
 it('pays mistakes as far as its cash goes and owes the rest, before its bills and after what is not its own',()=>{
  const s=E.start(undefined,30_000_000);let short=false;
  for(let i=0;i<20&&!short;i++){E.play(s);short=desk(s).book.claims.some(x=>x.due<month(s));}
  expect(short).toBe(true);
  const h=last(s),late=sum(h.book.claims.filter(x=>x.due<=h.month).map(x=>x.amount));
  expect(h.claimsPaid).toBe(h.cash);expect(h.paid).toBe(0);expect(cash(E,s)).toBe(h.held+child(s).tax.payable);
  expect(dueOf(s,1,month(s))).toBe(late+h.unpaid);sound(E,s);
  expect(s.businesses.events.filter(x=>x.message.includes('does not cover'))).toHaveLength(1);
  E.play(s,3);expect(line(s).status).toBe('suspended');sound(E,s);
 });
});

describe('the way out (D4)',()=>{
 it('opens nothing, finishes what is open, pays its people once and the last mistake, then sends all home',()=>{
  const s=E.start(undefined,300_000_000,8),open=last(s).stock;expect(open).toBeGreaterThan(0);
  sign(s,E.act(s,'runoff'));let n=0;
  while(desk(s).completed===undefined){E.play(s);sound(E,s);if(n++>12)throw Error('Never closed');}
  const rows=desk(s).history.filter(h=>h.month>=Number(desk(s).exit));
  expect(rows.every(h=>!sum(h.opened))).toBe(true);expect(sum(rows.map(h=>sum(h.closed)+sum(h.cancelled)))).toBe(open);
  const ends=rows.filter(h=>h.ending),each=Math.round(q.salary*1.32/12);expect(ends).toHaveLength(1);
  expect(need(ends[0]).payroll).toBe(3*each*4);expect(need(ends[0]).fixed).toBe(q.platform.own);
  // Months with nothing but mistakes to pay cost nothing.
  const after=rows.filter(h=>h.month>need(ends[0]).month);expect(after.every(h=>!h.cost)).toBe(true);expect(sum(after.map(h=>h.claimsPaid))).toBeGreaterThan(0);
  expect(E.allowed(s,E.fund(s,'capitalize',100))).toBe(false);
  E.play(s);const left=need(E.engine.businesses(s).cases[0]?.entity).distributionCeiling;expect(left).toBeGreaterThan(0);
  sign(s,E.fund(s,'distribute',left));E.play(s);sound(E,s);expect(cash(E,s)).toBe(child(s).tax.payable);
 });
 it('may be paid what it owes while it winds down and not a cent more',()=>{
  const s=E.start(undefined,30_000_000,9);sign(s,E.act(s,'runoff'));
  while(!dueOf(s,1,month(s))){E.play(s);if(month(s)>70)throw Error('Never short');}
  const due=dueOf(s,1,month(s));
  expect(E.allowed(s,E.fund(s,'capitalize',due))).toBe(true);expect(E.allowed(s,E.fund(s,'capitalize',due+1))).toBe(false);
  expect(E.allowed(s,E.fund(s,'distribute',1))).toBe(false);expect(E.allowed(s,E.fund(s,'advance',100))).toBe(false);
  sign(s,E.fund(s,'capitalize',due));E.play(s);sound(E,s);
 });
 it('ends at once when it never opened a file, and gives back money that was never put to work',()=>{
  const s=b.start();sign(s,b.act(s,'runoff'));play(s);sound(b,s);expect(desk(s).completed).toBe(month(s)-1);expect(sum(desk(s).history.map(h=>h.cost))).toBe(0);
  const idle=b.licensed();sign(idle,b.fund(idle,'capitalize',10_000_000));play(idle);sign(idle,b.act(idle,'runoff'));play(idle);
  play(idle);sign(idle,b.fund(idle,'distribute',10_000_000));play(idle);sound(b,idle);expect(b.balance(need(idle.entityBooks?.children[0]).ledger,'1120')).toBe(0);
 });
 it('becomes a partner’s office by a runoff and a new launch, and names no buyer and no proceeds',()=>{
  const s=fresh();sign(s,b.convert(s));sound(b,s);play(s);sound(b,s);
  expect(s.businesses.cases.map(x=>[x.terms.line,x.terms.route.mode])).toEqual([['title','build'],['title','partner']]);
  b.clear(s);const id=line(s).id;sign(s,b.fund(s,'capitalize',20_000_000,id));play(s);sign(s,b.fund(s,'commit',2_000_000,id));play(s,4);sound(b,s);
  const h=need(need(s.entityBooks?.titleCompanies).find(x=>x.id===id)?.history.at(-1));
  expect(h.payroll).toBe(0);expect(h.files).toBe(0);expect(h.partner).toBe(h.income-Math.round(h.income*.4));expect(sum(h.closed)).toBeGreaterThan(0);
  const v=need(engine.businesses(fresh()).cases[0]?.titleCompany).valuation;
  expect(v.sale).toMatchObject({buyer:null,proceeds:0});expect(v.conversion?.proceeds).toBe(0);expect(v.sale.adverse).toBeLessThanOrEqual(v.sale.indication);
 });
});

describe.each([['its first month',0],['its work',8]] as const)('pairs of orders in %s',(_,months)=>{
 const bytes=months?worked:engine.save(b.start());
 it.each([[false],[true]])('leave it whole, a month apart: %s',apart=>{
  const list=(s:GameState)=>[b.act(s,'runoff',1),b.convert(s,1),b.policy(s,{closers:1}),b.fund(s,'capitalize',1_000_000,1),b.fund(s,'advance',1_000_000,1)];
  let taken=0;
  for(let i=0;i<5;i++)for(let j=0;j<5;j++){
   const s=engine.load(bytes);
   if(i===j&&!apart||!engine.submitDecisions(s,need(list(s)[i])).ok)continue;
   if(apart)play(s);
   if(!engine.submitDecisions(s,need(list(s)[j])).ok)continue;
   taken++;const x=engine.load(engine.save(s));play(x);const y=engine.load(engine.save(x));play(y);expect(cash(b,y)).toBeGreaterThanOrEqual(last(y).held);
  }
  expect(taken).toBeGreaterThan(5);
 });
});
it('refuses a save whose record was altered',()=>{
 const change=(f:(s:GameState)=>void)=>{const s=E.engine.load(saved);f(s);let ok=true;try{E.engine.load(E.engine.save(s));}catch{ok=false;}return ok;};
 const saved=E.engine.save(E.start(undefined,300_000_000,9)),h=(s:GameState)=>need(desk(s).history.at(-3)),d=(s:GameState)=>desk(s);
 expect(change(()=>undefined)).toBe(true);
 for(const f of [
  (s:GameState)=>{h(s).opened[0]++;},(s:GameState)=>{h(s).closed[1]++;},(s:GameState)=>{h(s).income++;},(s:GameState)=>{h(s).held--;},(s:GameState)=>{h(s).cost++;},(s:GameState)=>{h(s).room++;},(s:GameState)=>{h(s).licensed=.5;},
  (s:GameState)=>{h(s).flow.closed+=1;},(s:GameState)=>{need(h(s).losses)[0]=5;},(s:GameState)=>{h(s).states.push('NV');},(s:GameState)=>{h(s).price='premium';},(s:GameState)=>{h(s).month++;},(s:GameState)=>{h(s).live=false;},
  (s:GameState)=>{d(s).seats=1;},(s:GameState)=>{d(s).book.held++;},(s:GameState)=>{need(d(s).book.claims[0]).due++;},(s:GameState)=>{d(s).paid--;},(s:GameState)=>{d(s).completed=20;},(s:GameState)=>{d(s).exit=20;},(s:GameState)=>{d(s).history.pop();},
  (s:GameState)=>{d(s).places=[{state:'NV',share:1}];},(s:GameState)=>{d(s).places.push({state:'NV',share:0});},(s:GameState)=>{d(s).licenses.push({state:'NV',filed:28,due:31,odds:1,granted:true,expires:55});},(s:GameState)=>{d(s).policy={...d(s).policy,share:.4};},
  (s:GameState)=>{need(s.entityBooks).titleCompanies=[];},(s:GameState)=>{delete need(s.entityBooks).titleCompanies;},(s:GameState)=>{need(last(s)).flow.left++;},
  // What the bank's own books say of the last month, though it changes no file.
  (s:GameState)=>{need(last(s).flow.lots[0]).refi+=1e-12;},
 ])expect(change(f),String(f)).toBe(false);
});
it('keeps a partner’s office and a company without policies whole over three years',()=>{
 for(const t of [{...sells,route:partner},closes]){const s=b.start(t,undefined,36);sound(b,s);expect(desk(s).history).toHaveLength(month(s)-1-desk(s).paid);}
});
