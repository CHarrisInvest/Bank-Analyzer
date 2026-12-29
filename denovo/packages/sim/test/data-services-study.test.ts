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
 // `sweep` stops at a difference: 3 prices, 3 paces, calm and stressed, on 3 bases.
 expect(rows.length).toBe(54);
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
 // By hand from the accounts: each pool split once over the bank's rows and the subsidiary's together, the parts being the whole pool; the bank's row of the line has its own part and the subsidiary's.
 // 2026-12-25, Stage 34 (C5): the accounts now charge what the study used to say they would; `kept` and `would` are one figure, that of the old `would`.
 // 2026-12-29, Stage 36 (item 156): what the subsidiary hosts for other banks weighs nothing in the bank's pools. Before, its accounts and transactions were counted beside the bank's.
 for(const method of ['revenue','rwa'] as const){
  const books=x.management.history.slice(-12).map(a=>unpack(c,a)),mine=(f:(typeof books)[number][number])=>f.product==='affiliate.1';
  let both=0,charge=0;
  for(const [k,rows] of books.entries()){
   const company=need(rows.find(f=>f.line==='processing'&&f.entity>2));
   expect([company.accounts,company.transactions]).toEqual([need(months[k]).accounts,need(months[k]).transactions]);
   const over=[...rows.filter(f=>f.entity===1&&!['tax','legacy','shared'].includes(f.line)),company];
   let month=0;
   for(const pool of rows)if(pool.driver){
    const {driver}=pool,weigh=(f:(typeof rows)[number])=>f===company&&(driver==='accounts'||driver==='transactions')?0:driver==='overhead'?Math.max(0,method==='rwa'?f.rwa:f.interestIncome-f.interestExpense+f.noninterestIncome+f.securitiesGains+f.ftp):Number(f[driver as 'fte']),all=over.reduce((n,f)=>n+weigh(f),0);
    if(!all)continue;
    const parts=over.map(f=>pool.noninterestExpense*weigh(f)/all);
    expect(parts.reduce((n,v)=>n+v,0)).toBeCloseTo(pool.noninterestExpense,4);
    month+=over.reduce((n,f,i)=>n+(f===company||mine(f)?Number(parts[i]):0),0);
   }
   // The charge is the row's income and no part of what is split: people lent weigh the pools once, the subsidiary's own once.
   const row=need(allocate(rows,method).find(mine)),paid=need(rows.find(mine)).noninterestIncome;
   expect(Math.abs(row.allocated+row.overhead-month),String(k)).toBeLessThan(10);
   expect(row.pretax).toBe(paid-row.noninterestExpense-row.allocated-row.overhead);
   both+=month;charge+=paid;
  }
  expect(Math.abs(costs.shared[method]-(both-charge)/12)).toBeLessThan(2);
 }
 expect(BASES.map(basis=>of(basis).shared)).toEqual([0,costs.shared.revenue,costs.shared.rwa]);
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
 // 2026-12-25, Stage 34 (C5): one split for each method, so three bases for five. The counts are those the study gave for `own`, `wouldRevenue` and `wouldRwa`; the bands have not moved.
 expect(t).toMatchObject({cases:54,breakEven:54,reached:49,sustained:25,accounts:{within:42,above:12},months:{within:25,none:29}});
 // 2026-12-29, Stage 36 (item 156): hosted accounts and transactions weigh nothing. Before: reached 45, sustained 23, accounts 36 and 18, months 23 and 31, and 26 misses with common costs.
 const own=m.filter(x=>x.basis==='own'),charged=m.filter(x=>x.basis!=='own');
 expect([own.length,charged.length]).toEqual([7,24]);
 // Bearing the common costs its own people weigh, it needs about half as many accounts again: inside the band at the usual price, above it at the low one. The band was drawn without them.
 for(const x of charged)expect(x.cause).toMatch(x.reached<Number(x.first)?/Too few clients/:x.accounts==='above'?/weigh the bank’s common costs/:/too late to recover/);
 for(const x of own){
  expect(x.first).not.toBeNull();expect(x.sustained).toBeNull();expect(x.value).toBeLessThan(0);
  expect(x.cause).toMatch(x.reached<Number(x.first)?/Too few clients/:/too late to recover/);
  // The cause names what the case has against it, not only what came of it.
  expect([/price 15% under/.test(x.cause),/4 requests a year/.test(x.cause),/downturn/.test(x.cause)]).toEqual([x.price<1,x.requests===4,x.stress]);
 }
 // On its own costs they are the slowest pace, or a low price, or both under stress. The usual pace at the usual price recovers.
 expect(own.filter(x=>!x.stress).every(x=>x.price===.85&&x.requests===4)).toBe(true);
 // No miss at the base case. Until 2026-12-29 it needed 251,837 accounts by revenue, 1,837 over the band.
 const base=rows.filter(r=>r.z.x.price===1&&r.z.x.requests===7&&!r.z.x.stress);
 expect(base.map(r=>[r.basis,r.bands.accounts,r.bands.months])).toEqual([['own','within','within'],['revenue','within','within'],['rwa','within','within']]);
 // 2026-12-29, Stage 36 (item 156): was 251837, and by risk weight 238396.
 expect([need(base[1]).z.first,need(base[2]).z.first]).toEqual([197853,188254]);
});
it('answers at an unattainable price that no volume pays',()=>{
 const r=of('own'),poor={...c,config:{...c.config,dataServices:{...c.config.dataServices,price:{...c.config.dataServices.price,account:80}}}},z=studyServices(poor,r,{price:.85,requests:7,stress:true});
 expect(z.first).toBeNull();expect(z.sustained).toBeNull();
 expect(againstBands(c,z)).toEqual({accounts:null,months:null});
 expect(()=>agree(poor,r,{price:.85,requests:7,stress:true})).toThrow('study mismatch');
});
