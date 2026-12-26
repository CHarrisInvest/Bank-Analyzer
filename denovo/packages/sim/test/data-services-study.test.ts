import {expect,it} from 'vitest';
import {bankConfig} from '@denovo/config';
import {allocate,unpack} from '../src/businesses/profit';
import {againstBands,studyServices} from '../src/businesses/data-services-economics';
import {BREAK_EVEN,bench,desk,last,measured,need} from '../bin/data-services';
import type {GameState} from '../src/index';
import {agree,BANDS,BASES,CASES,installed,misses,sheet,sweep,tally,type Basis} from '../bin/data-services-study';

const b=bench(),s=b.working(),c=b.engine.catalog,h=last(s),seen:GameState[]=[],costs=measured(x=>{seen.push(x);}),of=(basis:Basis)=>installed(costs,basis,h.input.wage,2);
const rows=sweep(c,of);

it('agrees with the worksheet in every case, on its own costs and on each basis the management accounts use',()=>{
 // `sweep` stops at a difference: 3 prices, 3 paces, calm and stressed, on 5 bases.
 expect(rows.length).toBe(90);
 expect(CASES).toEqual({prices:bankConfig.dataServices.study.prices,requests:bankConfig.dataServices.study.requests});
 expect(BANDS).toEqual(bankConfig.dataServices.bands);
 const [own,revenue,rwa]=(['own','revenue','rwa'] as const).map(of);
 expect(need(own).shared).toBe(0);
 const quote=need(b.engine.businesses(s).cases[0]?.dataServices?.breakEven);
 expect(quote.cases.map(z=>z.first)).toEqual([.85,1,1.15].flatMap(price=>[false,true].map(stress=>sheet(quote.resources,{price,requests:7,stress}).first)));
 for(const r of [revenue,rwa]){expect(need(r).shared).toBeGreaterThan(0);expect(need(r).charge).toBe(costs.charge);}
});
it('measures the bank’s common costs on a processor at work, staffed as the base case is, by revenue and by risk weight, and prints both ways',()=>{
 const x=need(seen[0]),months=desk(x).history.slice(-12),base=need(rows.find(r=>r.basis==='own'&&r.z.x.price===1&&r.z.x.requests===7&&!r.z.x.stress)).z;
 for(const m of months){
  // As near the base case's break-even as four clients come: the same people and steps, none idle, nobody converting.
  expect(Math.abs(m.accounts-need(base.first))/need(base.first)).toBeLessThan(.03);
  expect([m.book.people,m.steps,m.costs.conversion,m.queue,m.costs.severance]).toEqual([Math.ceil(m.accounts/20000),2,0,0,0]);
 }
 expect(need(months[0]).accounts).toBeGreaterThanOrEqual(BREAK_EVEN.reduce((n,v)=>n+v,0));
 expect(costs.charge).toBe(Math.round(months.reduce((n,m)=>n+m.charge,0)/12));
 // By hand from the accounts, less the charge of those months: what the bank's row of the line is given of the pools as they are kept.
 for(const method of ['revenue','rwa'] as const){
  const books=x.management.history.slice(-12).map(a=>unpack(c,a)),mine=(f:(typeof books)[number][number])=>f.product==='affiliate.1';
  expect(costs.kept[method]).toBe(Math.round(books.map(a=>need(allocate(a,method).find(mine))).reduce((n,f)=>n+f.allocated+f.overhead-f.noninterestIncome,0)/12));
  // And each pool split again over the bank's rows and the subsidiary's together: the parts are the whole pool, and the study has the bank's row and the subsidiary's of that one split.
  let two=0,charge=0;
  for(const rows of books){
   const company=need(rows.find(f=>f.line==='processing'&&f.entity>2)),over=[...rows.filter(f=>f.entity===1&&!['tax','legacy','shared'].includes(f.line)),company];
   for(const pool of rows)if(pool.driver){
    const {driver}=pool,weigh=(f:(typeof rows)[number])=>driver==='overhead'?Math.max(0,method==='rwa'?f.rwa:f.interestIncome-f.interestExpense+f.noninterestIncome+f.securitiesGains+f.ftp):Number(f[driver as 'fte']),all=over.reduce((n,f)=>n+weigh(f),0);
    if(!all)continue;
    const parts=over.map(f=>pool.noninterestExpense*weigh(f)/all);
    expect(parts.reduce((n,v)=>n+v,0)).toBeCloseTo(pool.noninterestExpense,4);
    two+=over.reduce((n,f,k)=>n+(f===company||mine(f)?Number(parts[k]):0),0);
   }
   charge+=need(rows.find(mine)).noninterestIncome;
  }
  expect(Math.abs(costs.would[method]-(two-charge)/12)).toBeLessThan(2);
  expect(costs.would[method]).toBeGreaterThan(costs.kept[method]);
 }
 expect(BASES.map(basis=>of(basis).shared)).toEqual([0,costs.kept.revenue,costs.kept.rwa,costs.would.revenue,costs.would.rwa]);
 expect(BASES.map(basis=>of(basis).charge)).toEqual(BASES.map(()=>costs.charge));
});
it('finds the break-even and every step’s crossing by hand',()=>{
 // At $3.00: a mean client of 17,111 accounts pays $53,320; less 45 cents of licence and 32 of transactions an account.
 const r={wage:900000,prices:1,charge:2800000,shared:0,setup:200000000,least:2},z=studyServices(c,r,{price:1,requests:7,stress:false}),w=sheet(r,{price:1,requests:7,stress:false});
 const accounts=.13*2000+.3*5300+.35*12900+.155*33600+.065*85200,bill=.13*1000000+.3*1590000+.35*3870000+.155*10080000+.065*25560000;
 expect(z.size).toBeCloseTo(accounts,9);
 const unit=(bill*(1-.0035/3-.003/12))/accounts-77-50*.04/12;
 expect(z.unit/12).toBeCloseTo(unit,2);
 // Two steps and seven people: $120,000, $80,000, $63,000, the charge and an outage a quarter century.
 const fixed=12000000+8000000+7*900000+2800000+15000000*.04/12;
 expect(z.first).toBe(Math.ceil(fixed/unit));
 expect(Math.ceil(Number(z.first)/20000)).toBe(7);
 expect(z.ladder.map(x=>x.first)).toEqual([null,z.first,200001,300001,400001,500001]);
 // The step into the third platform costs more than the last account earns, and does not undo the profit.
 expect(need(z.ladder[1]).full).toBeGreaterThan(Number(need(z.ladder[1]).next));
 expect(w.first).toBe(z.first);
});
it('undoes a profit at a dearer platform step where the price is low or high, and says where it returns',()=>{
 const x=need(rows.find(r=>r.basis==='own'&&r.z.x.price===1.15&&r.z.x.requests===7&&!r.z.x.stress)).z;
 expect(x.crossings.length).toBe(3);
 expect(x.crossings[1]).toBe(100001);
 expect(x.crossings[2]).toBeGreaterThan(100001);
});
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 251877.
it('keeps each miss of the bands with its cause',()=>{
 const t=tally(rows),m=misses(rows);
 expect(t).toMatchObject({cases:90,breakEven:90,reached:79,sustained:43,accounts:{within:72,above:18},months:{within:43,none:47}});
 const kept=m.filter(x=>['own','revenue','rwa'].includes(x.basis)),would=m.filter(x=>!kept.includes(x));
 expect([kept.length,would.length]).toEqual([23,26]);
 // Bearing the common costs its own people and work would weigh, it needs about twice the accounts: about the end of the band, which was drawn without them.
 for(const x of would)expect(x.cause).toMatch(x.reached<Number(x.first)?/Too few clients/:x.accounts==='above'?/weigh the bank’s common costs/:/too late to recover/);
 for(const x of kept){
  expect(x.first).not.toBeNull();expect(x.sustained).toBeNull();expect(x.value).toBeLessThan(0);
  expect(x.cause).toMatch(x.reached<Number(x.first)?/Too few clients/:/too late to recover/);
  // The cause names what the case has against it, not only what came of it.
  expect([/price 15% under/.test(x.cause),/4 requests a year/.test(x.cause),/downturn/.test(x.cause)]).toEqual([x.price<1,x.requests===4,x.stress]);
 }
 // They are the slowest pace, or a low price, or both under stress. The usual pace at the usual price recovers.
 expect(kept.filter(x=>!x.stress).every(x=>x.price===.85&&x.requests===4)).toBe(true);
 // One miss there: with the subsidiary weighing the pools too, by revenue, it needs 251,837 accounts, 1,837 over the band. By risk weight it is inside.
 const base=rows.filter(r=>r.z.x.price===1&&r.z.x.requests===7&&!r.z.x.stress);
 expect(base.map(r=>[r.basis,r.bands.accounts,r.bands.months])).toEqual([['own','within','within'],['revenue','within','within'],['rwa','within','within'],['wouldRevenue','above','within'],['wouldRwa','within','within']]);
 // 2026-12-26, Stage 34, repair 2 (a borrower who catches up pays all the interest missed): was 251854, and still is with repair 1 alone.
 expect(need(base[3]).z.first).toBe(251837);
});
it('answers at an unattainable price that no volume pays',()=>{
 const r=of('own'),poor={...c,config:{...c.config,dataServices:{...c.config.dataServices,price:{...c.config.dataServices.price,account:80}}}},z=studyServices(poor,r,{price:.85,requests:7,stress:true});
 expect(z.first).toBeNull();expect(z.sustained).toBeNull();
 expect(againstBands(c,z)).toEqual({accounts:null,months:null});
 expect(()=>agree(poor,r,{price:.85,requests:7,stress:true})).toThrow('study mismatch');
});
