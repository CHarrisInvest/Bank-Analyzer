import {expect,it} from 'vitest';
import type {BusinessTerms} from '@denovo/config';
import type {GameState} from '../src/index';
import {exposure} from '../src/businesses/powers';
import {company as corporation} from '../bin/community';
import {terms as insurer} from '../bin/insurer';
import {busyBench,sells} from '../bin/title-company';
import {need,paper,terms as processor} from '../bin/data-services';

const b=busyBench(),{engine:e,play,sign}=b,LINES=[insurer,sells,corporation,processor] as BusinessTerms[],at=(s:GameState)=>s.meta.monthIndex;
type Part=[number,'capitalize'|'commit'|'advance'|'distribute',number];
const batch=(s:GameState,...xs:Part[])=>({entityOrders:xs.map(([id,action,amount])=>({id,month:at(s),action,amount}))});
const taken=(s:GameState,...xs:Part[])=>e.submitDecisions(e.load(e.save(s)),batch(s,...xs)).ok;
const owned=(s:GameState,id:number)=>need(s.entityBooks?.children.find(x=>x.scope===id)),view=(s:GameState,id:number)=>need(e.businesses(s).cases.find(c=>c.id===id));

/** One parent owns an insurer, a title company, a community development corporation and a processor, all funded and set up in one batch each. */
const s=b.opening(true);
for(const x of LINES)sign(s,b.launch(s,x));
for(let k=0;s.businesses.cases.some(c=>c.status!=='effective');k++){
 if(k>30)throw Error('Never effective');
 play(s);
 for(const c of s.businesses.cases)if(c.status==='expired')sign(s,b.act(s,'renew',c.id));
}
it('is funded and set up in one batch beside an insurer, a title company and a corporation, and the parent’s purse is counted once for all',()=>{
 const all:Part[]=[[1,'capitalize',600000000],[2,'capitalize',60000000],[3,'capitalize',100000000],[4,'capitalize',700000000]],total=all.reduce((n,x)=>n+x[2],0);
 // The parent's free cash, less its own bills of the month, is to be just enough, and then a cent short; each order alone is far inside it.
 const purse=(short:number)=>{const t=e.load(e.save(s)),review=need(t.organization.parent?.review) as {capacity:number};review.capacity=total+review.capacity-need(view(s,4).dataServices).free-short;return t;};
 expect(e.submitDecisions(purse(0),batch(s,...all)).ok).toBe(true);
 expect(e.submitDecisions(purse(1),batch(s,...all)).ok).toBe(false);
 for(const x of all)expect(e.submitDecisions(purse(1),batch(s,x)).ok).toBe(true);
 sign(s,batch(s,...all));play(s);
 expect(s.entityBooks?.children.map(x=>x.scope)).toEqual([1,2,3,4]);
 sign(s,batch(s,...LINES.map((x,k):Part=>[k+1,'commit',exposure(x.route)])));play(s);
 expect(s.entityBooks?.children.every(x=>x.committed===at(s)-1)).toBe(true);
});
it('works beside them month by month: every statement ties, each company’s debts are its own, and a save goes on alike',()=>{
 sign(s,batch(s,[4,'capitalize',600000000]));
 let signed=0;
 for(let k=0;k<14;k++){
  const offers=need(s.entityBooks?.dataServices?.[0]).history.at(-1)?.offers??[];
  if(offers.length&&e.submitDecisions(s,{dataServices:{id:4,month:at(s),signs:offers.slice(0,1).map(paper)}}).ok)signed++;
  const kept=e.load(e.save(s));
  play(s);play(kept);
  expect(e.hash(kept)).toBe(e.hash(s));
  for(const scope of ['consolidated','parent','company','bank'] as const)for(const method of ['revenue','rwa'] as const)expect(e.profitability(s,{scope,method,span:'month'}).totals.net).toBe(e.statements(s,{scope,span:'month'}).income.totals.netIncome);
  const h=need(need(s.entityBooks?.dataServices?.[0]).history.at(-1)),l=owned(s,4).ledger;
  expect(0-Number(need(l.periods.at(-1)).closing[need(e.catalog.chart.leafByCode.get(e.catalog.roles.accruedExpenses))])).toBe(h.held+h.unpaid+h.owed);
 }
 expect(signed).toBeGreaterThan(0);
});
it('lets each line’s own rule refuse a batch whole, and leaves what the others would have done',()=>{
 const sent:Part=[2,'advance',1000000];
 expect(taken(s,sent)).toBe(true);
 // The processor has earned nothing: its dividend takes the title company's loan down with it, in either place.
 expect(taken(s,[4,'distribute',1])).toBe(false);
 expect([taken(s,sent,[4,'distribute',1]),taken(s,[4,'distribute',1],sent)]).toEqual([false,false]);
});
it('is wound down with them in one month, and sends home what it has left on one batch',()=>{
 for(const id of [1,2,3,4]){const o=b.act(s,'runoff',id);if(!e.submitDecisions(s,o).ok)throw Error('No runoff '+id);play(s);}
 for(let k=0;k<30&&need(s.entityBooks?.dataServices?.[0]).completed===undefined;k++)play(s);
 const left=need(view(s,4).entity).distributionCeiling;
 expect(left).toBeGreaterThan(0);
 sign(s,batch(s,[4,'distribute',left]));play(s);
 expect(owned(s,4).history.at(-1)?.order).toMatchObject({action:'distribute',amount:left});
});
