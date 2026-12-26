import {describe,expect,it} from 'vitest';
import {marketBench} from '../bin/insurer-market';
import {companyBench,lineOf,need} from '../bin/company-lines';
import {COMPANIES,DESKS,type Open} from '../bin/every-line';
import type {GameState} from '../src/index';

/**
 * A report of the examiners' takes a line's standing away after the month is locked (Stage 34, found by the long run): whatever of the line
 * is reckoned before the report and after it must be reckoned alike, or its books do not tie. Every line is played through such a month.
 */
const b=companyBench();
/** Examiners have found the worst: their report comes in the month about to be played. */
const report=(s:GameState)=>{s.supervision.nextExam=900;s.supervision.found.fill(4);s.supervision.reportDue=s.meta.monthIndex;};
function struck({s,engine}:Open,id:number){
 const status=()=>need(s.businesses.cases.find(x=>x.id===id)).status,month=s.meta.monthIndex;
 expect(status()).toBe('effective');report(s);engine.advanceMonth(s);
 // It was at work as the month opened, and stopped by its close.
 expect(status()).toBe('suspended');expect(s.enforcement.action).toBeGreaterThan(0);
 expect(s.businesses.events.some(e=>e.id===id&&e.month===month&&e.message.includes('suspended'))).toBe(true);
 expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
 for(let k=0;k<2;k++)engine.advanceMonth(s);
 engine.load(engine.save(s));
}
describe('a line at work whose standing goes in the middle of its month',()=>{
 it.each(Object.keys(DESKS))('%s',async name=>{
  const o=await need(DESKS[name])(),{id}=need(o.s.businesses.cases.findLast(x=>x.terms.line===name)??o.s.businesses.cases.at(-1));
  for(let k=0;k<6;k++)o.engine.advanceMonth(o.s);
  struck(o,id);
 },60_000);
 const start=b.engine.save(b.opening());
 it.each(COMPANIES)('%s',name=>{
  const s=b.engine.load(start),id=need(b.authorize(s,lineOf(name))[0]);b.form(s,id);b.open(s,id);b.play(s,4);
  struck({s,engine:b.engine},id);
 });
});
describe('an agency with policies up for renewal',()=>{
 const m=marketBench(),{engine}=m,s=m.withAgency(m.opening(true));
 const calm=()=>{s.compliance.strength.fill(.95);s.supervision.nextExam=900;s.supervision.reportDue=-1;s.incidents.tail=0;};
 const last=(x:GameState)=>need(need(x.entityBooks?.services?.desks.at(-1)).history.at(-1)),rows=(x:GameState)=>x.entityBooks?.services?.desks.at(-1)?.history.at(-1)?.agency?.rows??[],units=(x:GameState)=>rows(x).reduce((n,r)=>n+r.units,0);
 const due=()=>rows(s).filter(r=>r.effective+12===s.meta.monthIndex);
 for(let k=0;k<40&&!due().length;k++){calm();m.play(s);}calm();
 const month=s.meta.monthIndex,at=engine.save(s),up=due().reduce((n,r)=>n+r.units,0);
 const after=(change:(x:GameState)=>void)=>{const x=engine.load(at);change(x);engine.advanceMonth(x);return x;};
 it('loses them once, the same whether it is stopped as the month opens or after',()=>{
  const plain=after(()=>undefined),opened=after(x=>{x.supervision.ratings.fill(4);}),reported=after(report);
  expect(up).toBeGreaterThan(20);
  for(const x of [plain,opened,reported]){expect(last(x).stock).toBeCloseTo(units(x),7);engine.load(engine.save(x));}
  expect(need(plain.businesses.cases[0]).status).toBe('effective');
  for(const x of [opened,reported]){
   expect(need(x.businesses.cases[0]).status).toBe('suspended');expect(rows(x).some(r=>r.effective===month)).toBe(false);
   // Nobody new, none renewed: what is left is what was there, less those whose year is over and the few who cancel.
   expect(last(x)).toMatchObject({authority:false,won:0});expect(last(x).stock).toBeLessThanOrEqual(last(s).stock-up+1e-7);expect(last(x).stock).toBeGreaterThan(.98*(last(s).stock-up));
  }
  expect(last(reported).stock).toBeCloseTo(last(opened).stock,7);
 });
});
