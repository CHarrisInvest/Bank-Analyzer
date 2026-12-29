import {describe,expect,it} from 'vitest';
import {bankConfig,insurerConfig as q} from '@denovo/config';
import type {GameState} from '../src/index';
import {consensusPath} from '../src/macro/outlook';
import {incomeTotals} from '../src/accounting/selectors';
import {periodRecord} from '../src/accounting/ledger';
import {parentCatalog} from '../src/corporate/books';
import {child,desk} from '../bin/insurer';
import {marketAssets,marketBench,need,stormAssets,work} from '../bin/insurer-market';
import {INSURANCE,statutoryAt} from '../src/businesses/insurer-capital';
import {derivedRng,parseSeed} from '../src/core/rng';
import {eventsOf,lossOf,perilsFrom,strikesFor} from '../src/businesses/insurer-storms';
import {regionalFixture} from './regional-fixture';

// Two hurricanes every five years in each county, from June to November, each destroying at least two thousandths of its buildings.
const assets=stormAssets(1.2,.004),b=marketBench(bankConfig,assets),{engine,sign,c}=b,M=100_000_000,month=(s:GameState)=>s.meta.monthIndex;
const stillAssets={...marketAssets(),regional:regionalFixture({counties:3,columns:Object.fromEntries(['hurricane','hail','earthquake'].flatMap(h=>[[h+'Frequency',[0,0,0]],[h+'LossRate',[0,0,0]]]))})} as never;
const play=(s:GameState,n=1,bench=b)=>{for(let i=0;i<n;i++){s.compliance.strength.fill(.95);bench.play(s);}return s;};
const spoil=(from:GameState,f:(s:GameState)=>void,why?:string)=>{const s=structuredClone(from);f(s);expect(()=>engine.load(engine.save(s)),f.toString()).toThrow(why);};
/** From a set-up company with $10,000,000 more than its first capital: a year and a half, a storm season in it. */
const start=(bench:typeof b)=>bench.writer(undefined,700000000);
const begun=(()=>{const s=start(b);play(s,3);return engine.save(s);})();
const run=(()=>{const s=engine.load(begun);play(s,22);return s;})();
const parts={config:bankConfig,regional:engine.regional,markets:{assets:assets.markets} as never};
const calendar=(m:number)=>(m+6)%12+1;

describe('storms drawn for a company (D1)',()=>{
 it('are the state’s, whatever the company covers: each costs the share destroyed of what it had in force that month',()=>{
  const rows=desk(run).history,hit=rows.filter(h=>h.work?.storms);
  expect(hit.length).toBeGreaterThan(1);
  for(const h of rows){
   const w=need(h.work),counties=need(desk(run).book).counties,events=eventsOf(strikesFor(parts,counties,calendar(h.month)),derivedRng(parseSeed(run.meta.seed),'disasters',0,h.month));
   // Outside agents’ customers live where the market’s premium is, three quarters in one county: at least the share of the least hit and at most that of the worst.
   const property=w.base*q.policies.mix.property;
   expect((w.storms??[]).length).toBe(property?events.length:0);
   for(const [i,e] of events.entries()){
    const loss=need(w.storms?.[i])[0],shares=e.damage.map(x=>x[1]);
    expect(loss).toBeLessThanOrEqual(Math.round(Math.max(...shares)*property*84)+1);
    expect(loss).toBeGreaterThan(0);
   }
   if(events.length)expect(calendar(h.month)).toBeGreaterThanOrEqual(6);
  }
  // Exactly, at the last close with one: its own counties’ premium is not kept for the others.
  expect(lossOf(bankConfig,{hazard:'x',damage:[[0,.5]]},()=>100)).toBe(4200);
 });
 it('come again from a reload, and are the same for a company half the size',()=>{
  const s=engine.load(begun),small=engine.load(begun),row=(x:GameState)=>desk(x).history.map(h=>[h.month,(h.work?.storms??[]).length]);
  sign(small,b.bounds(small,{premium:M/2}));
  for(let i=0;i<8;i++){play(s,2);play(small,2);if(i%3===0)expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));}
  expect(row(small).slice(3)).toEqual(row(s).slice(3));
  expect(work(small).force).toBeLessThan(work(s).force);
 });
 it('are claims on property like any other, booked at their first estimate and paid as they fall due, beside a reinsurer’s part that is no smaller claim',()=>{
  const h=need(desk(run).history.find(x=>x.work?.storms)),w=need(h.work),before=need(desk(run).history.find(x=>x.month===h.month-1)?.work);
  const r=periodRecord(child(run).ledger,h.month),at=(k:string)=>r.activity[c.chart.leafByCode.get(k) as number];
  const first=need(w.storms).reduce((n,[u,e])=>n+e+Math.round((u-e)*.65),0);
  expect(w.incurred[0]).toBeGreaterThanOrEqual(first);
  expect(w.reserves[0]).toBe(before.reserves[0]+w.incurred[0]+w.developed[0]-w.paid[0]);
  expect(at(INSURANCE.claims)).toBe(w.incurred[0]+w.incurred[1]+w.developed[0]+w.developed[1]);
 });
});

describe('what a projection and a given economy take instead (D1, E7)',()=>{
 it('draw none: each month its season’s average, from its own policies by county, net of the cover in force',()=>{
  const s=engine.load(begun);play(s,4);
  const offer=need(engine.insurerCover(s,1,{retention:M/2,limit:3*M})[1]);
  sign(s,{insurer:{id:1,month:month(s),cover:offer}});play(s);
  const x=engine.load(engine.save(s));engine.playAlong(x,consensusPath(need(x.macro).outlook),12);
  const rows=desk(x).history.filter(r=>r.month>=month(s));
  expect(rows.length).toBeGreaterThan(6);
  let some=0;
  for(const r of rows){
   const w=need(r.work);
   expect(w.storms).toBeUndefined();expect(w.luck).toEqual([1,1]);
   const m=calendar(r.month),cover=w.cession?.cover;
   // By the law of the tail: 1.2 events a year in each county by the season’s month, four thousandths at the least at a tail of 1.3, all of a county at the most.
   const season=[0,0,0,0,0,.06,.09,.26,.37,.2,.02,0][m-1] as number,mean=.004/.3*(1.3-Math.pow(.004,.3));
   const gross=1.2*season*mean*84*w.base*.45;
   if(!season)expect(w.expected).toBeUndefined();
   else if(!cover)expect(Math.abs(need(w.expected)/gross-1)).toBeLessThan(1e-6);
   else{expect(need(w.expected)).toBeLessThan(gross);some++;}
  }
  expect(some).toBeGreaterThan(0);
  expect(engine.hash(engine.load(engine.save(x)))).toBe(engine.hash(x));
  // The save proves what its last month expected.
  const y=engine.load(engine.save(s));engine.playAlong(y,consensusPath(need(y.macro).outlook),(12+8-calendar(month(y)))%12+1);
  expect(need(work(y).expected)).toBeGreaterThan(0);
  spoil(y,z=>{const w=work(z);w.expected=need(w.expected)+1;w.incurred[0]++;});
  // A worker's copy starts in the middle and works no month again: the map and the season prove it there.
  const copy=engine.loadForecast(engine.forecastPacket(y));work(copy).expected=need(work(copy).expected)+1;
  expect(()=>engine.loadForecast(engine.forecastPacket(copy))).toThrow('other storms');
 });
 it('says the same to the forecast’s worker, tells no storm in advance and changes nothing',()=>{
  const s=engine.load(begun);play(s,2);
  const h=engine.hash(s),path=engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:14});
  expect(path).toEqual(engine.forecast(s,{months:14}));expect(engine.hash(s)).toBe(h);
  expect(JSON.stringify(path)).not.toContain('"storms"');expect(JSON.stringify(path)).toContain('"expected"');
 });
});

describe('the state’s formula and its proof (A4, D1, E8)',()=>{
 it('asks for the storm of a hundred years on what is in force, net of cover, by the shipped law',()=>{
  const w=work(run),book=need(desk(run).book),x=need(statutoryAt(c,run.entityBooks,1,month(run)-1)),worst=need(w.worst)[1];
  expect(book.worst).toBe(worst);
  // Checked by how often a worse one comes: once in a hundred years, on its own premium by county, at standard rates for the same homes.
  const xs=perilsFrom(bankConfig,strikesFor(parts,book.counties),book.counties,Array.from(book.own,v=>v/w.force*(w.base/w.force)));
  const over=(loss:number)=>xs.reduce((n,p)=>n+p.rate*chance(p,loss),0);
  expect(over(worst)).toBeCloseTo(-Math.log(.99),8);
  expect(x.parts.catastrophe).toBe(Math.round(worst*w.force*.45)-(w.cession?.cover?Math.max(0,Math.min(Math.round(worst*w.force*.45)-w.cession.cover.retention,w.cession.cover.limit)):0));
  expect(x.authorized).toBeGreaterThan(x.parts.catastrophe/2);
  for(const f of [(s:GameState)=>{need(desk(s).book).worst=worst*2;},(s:GameState)=>{need(desk(s).book).worst=worst*2;need(work(s).worst)[1]=worst*2;},(s:GameState)=>{delete need(desk(s).book).worst;},(s:GameState)=>{need(work(s).worst)[0]++;}])spoil(run,f);
  const storm=need(desk(run).history.find(h=>h.work?.storms)).month;
  for(const f of [(w:ReturnType<typeof work>)=>{need(need(w.storms)[0])[0]++;},(w:ReturnType<typeof work>)=>{need(need(w.storms)[0])[1]--;},(w:ReturnType<typeof work>)=>{delete w.storms;},(w:ReturnType<typeof work>)=>{w.expected=5;}])
   spoil(run,s=>{f(need(need(desk(s).history.find(h=>h.month===storm)).work));});
 });
 it('knows its storm before its first policy, by where the market’s premium is, so that its first quote is no larger than it could bear',()=>{
  const s=b.open();play(s);
  const book=need(desk(s).book),pool=book.pool.reduce((n,x)=>n+x,0),xs=perilsFrom(bankConfig,strikesFor(parts,book.counties),book.counties,Array.from(book.pool,v=>v/pool));
  expect(work(s).force).toBe(0);
  expect(xs.reduce((n,p)=>n+p.rate*chance(p,need(book.worst)),0)).toBeCloseTo(-Math.log(.99),8);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
 });
 it('leaves room for more policies once cover is signed, and less when it ends',()=>{
  const s=engine.load(begun);play(s,5);
  const x=engine.load(engine.save(s)),before=work(s);
  sign(x,{insurer:{id:1,month:month(x),cover:need(engine.insurerCover(x,1,{retention:M/2,limit:6*M})[1])}});
  play(s);play(x);
  expect(work(x).ceiling).toBeGreaterThan(work(s).ceiling);expect(before.ceiling).toBeGreaterThan(0);
 });
});
/** How likely a peril costs more than this once it strikes, by hand for one or two counties hit alike. */
function chance(p:{least:number;most:number;shape:number;more?:{least:number;most:number}[]},loss:number){
 const all=[p,...(p.more??[])],cost=(t:number)=>all.reduce((n,x)=>n+Math.min(x.most,x.least*t),0);
 let low=1,high=1e4;
 if(cost(1)>loss)return 1;
 if(cost(high)<=loss)return 0;
 for(let i=0;i<200;i++){const mid=(low+high)/2;if(cost(mid)>loss)high=mid;else low=mid;}
 return Math.pow(high,-p.shape);
}

describe('bank, insurer, parent and group through storms (D3, D4)',()=>{
 it('leave the bank as it is with no storm at all: its books, its capital, its own incidents, its loans and its offices',()=>{
  // The nation's storms strike the bank too (Stage 33): switched off by config, an insurer's own state still draws its storms, and they are its alone.
  const alone={...bankConfig,shocks:{...bankConfig.shocks,storms:{...bankConfig.shocks.storms,drawn:false}}},stormy=marketBench(alone,assets),quiet=marketBench(alone,stillAssets);
  const run=start(stormy);play(run,25,stormy);const calm=start(quiet);play(calm,25,quiet);
  expect(desk(run).history.some(h=>h.work?.storms)).toBe(true);expect(desk(calm).history.some(h=>h.work?.storms)).toBe(false);
  expect(month(calm)).toBe(month(run));
  expect(run.bank.ledger.balances).toEqual(calm.bank.ledger.balances);
  for(const f of [(s:GameState)=>s.bank.capital,(s:GameState)=>s.incidents,(s:GameState)=>s.bank.loans.allowance,(s:GameState)=>s.premises,(s:GameState)=>s.bank.tax])expect(f(run)).toEqual(f(calm));
  // The group bears it in its equity: what the company lost beside the calm one, and no more.
  const own=(s:GameState)=>-child(s).ledger.balances.reduce((n,v,i)=>n+(c.chart.leaves[i]?.class==='equity'?v:0),0),group=(s:GameState)=>need(s.organization.parent?.review).capital.tangibleEquity;
  expect(own(run)).toBeLessThan(own(calm));expect(group(calm)-group(run)).toBe(own(calm)-own(run));
 });
 it('tie by the month, the quarter, the year to date and the last twelve months, with return on the capital its state requires',()=>{
  const end=month(run)-1;
  for(const span of ['month','quarter','ytd','trailing'] as const){
   const view=engine.profitability(run,{span}),mine=view.health.filter(v=>v.name==='insurer'),from=view.from;
   const rows=desk(run).history.filter(h=>h.month>=from&&h.month<=end),entity=child(run),net=rows.reduce((n,h)=>n+periodRecord(entity.ledger,h.month).netIncome,0),pretax=rows.reduce((n,h)=>n+incomeTotals(c.chart,periodRecord(entity.ledger,h.month).activity).pretaxIncome,0);
   expect(mine).toHaveLength(1);
   const x=need(mine[0]),own=need(engine.profitability(run,{span,entity:entity.id}).health.find(v=>v.name==='insurer'));
   expect(own.net).toBe(net);expect(own.pretax).toBe(pretax);
   // 2026-12-25, Stage 34 (C5): the company’s own row still has none of the bank’s common costs, and its line at the bank now has its share.
   expect(own).toMatchObject({allocated:0,overhead:0});
   expect(x.allocated).toBeGreaterThan(0);expect(x.pretax).toBe(pretax-x.allocated-x.overhead);
   const capital=rows.reduce((n,h)=>n+need(statutoryAt(c,run.entityBooks,1,h.month)).required,0)/rows.length;
   expect(need(mine[0]).capital).toBeCloseTo(capital,-1);
   expect(need(own.raroc)).toBeCloseTo(net/rows.length*12/capital,4);expect(need(x.raroc)).toBeCloseTo(x.net/rows.length*12/capital,4);
  }
  for(const scope of ['consolidated','bank','company','parent'] as const)engine.statements(run,{scope});
  // The parent carries its company at its own equity, and nobody’s tax return has another’s losses.
  const parent=need(run.organization.parent),carried=parent.ledger.balances[parentCatalog(c).chart.leafByCode.get(c.config.authority.books.investment) as number];
  expect(Number(carried)).toBeGreaterThan(0);
  const t=need(child(run).history.at(-1)).tax;
  expect(t.allowance).toBe(t.lossAsset+t.timingAsset);
 });
});
