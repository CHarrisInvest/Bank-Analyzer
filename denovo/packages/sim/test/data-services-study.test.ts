import {expect,it} from 'vitest';
import {bankConfig} from '@denovo/config';
import {againstBands,sharedCost,studyServices} from '../src/businesses/data-services-economics';
import {bench,desk,last,need} from '../bin/data-services';
import {agree,BANDS,CASES,installed,misses,sheet,sweep,tally,type Basis} from '../bin/data-services-study';

const b=bench(),s=b.working(),c=b.engine.catalog,h=last(s),of=(basis:Basis)=>installed(c,s,desk(s).id,basis,h.input.wage,h.charge,2);
const rows=sweep(c,of);

it('agrees with the worksheet in every case, on its own costs and on each basis the management accounts use',()=>{
 // `sweep` stops at a difference: 3 prices, 3 paces, calm and stressed, on 3 bases.
 expect(rows.length).toBe(54);
 expect(CASES).toEqual({prices:bankConfig.dataServices.study.prices,requests:bankConfig.dataServices.study.requests});
 expect(BANDS).toEqual(bankConfig.dataServices.bands);
 const [own,revenue,rwa]=(['own','revenue','rwa'] as const).map(of);
 expect(need(own).shared).toBe(0);
 expect([sharedCost(c,s,desk(s).id,'revenue'),sharedCost(c,s,desk(s).id,'rwa')]).toEqual([revenue?.shared,rwa?.shared]);
 const quote=need(b.engine.businesses(s).cases[0]?.dataServices?.breakEven);
 expect(quote.cases.map(z=>z.first)).toEqual([.85,1,1.15].flatMap(price=>[false,true].map(stress=>sheet(quote.resources,{price,requests:7,stress}).first)));
 for(const r of [revenue,rwa]){expect(need(r).shared).toBeGreaterThan(0);expect(need(r).charge).toBe(h.charge);}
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
it('keeps each miss of the bands with its cause',()=>{
 const t=tally(rows),m=misses(rows);
 expect(t).toMatchObject({cases:54,breakEven:54,reached:52,sustained:33,accounts:{within:54},months:{within:33,none:21}});
 expect(m.length).toBe(21);
 for(const x of m){
  expect(x.first).not.toBeNull();expect(x.sustained).toBeNull();expect(x.value).toBeLessThan(0);
  expect(x.cause).toMatch(x.reached<Number(x.first)?/Too few clients/:/too late to recover/);
  // The cause names what the case has against it, not only what came of it.
  expect([/price 15% under/.test(x.cause),/4 requests a year/.test(x.cause),/downturn/.test(x.cause)]).toEqual([x.price<1,x.requests===4,x.stress]);
 }
 // They are the slowest pace, or a low price, or both under stress. The usual pace at the usual price recovers.
 expect(m.filter(x=>!x.stress).every(x=>x.price===.85&&x.requests===4)).toBe(true);
 expect(rows.filter(r=>r.z.x.price===1&&r.z.x.requests===7&&!r.z.x.stress).map(r=>r.bands)).toEqual(Array.from({length:3},()=>({accounts:'within',months:'within'})));
});
it('answers at an unattainable price that no volume pays',()=>{
 const r=of('own'),poor={...c,config:{...c.config,dataServices:{...c.config.dataServices,price:{...c.config.dataServices.price,account:80}}}},z=studyServices(poor,r,{price:.85,requests:7,stress:true});
 expect(z.first).toBeNull();expect(z.sustained).toBeNull();
 expect(againstBands(c,z)).toEqual({accounts:null,months:null});
 expect(()=>agree(poor,r,{price:.85,requests:7,stress:true})).toThrow('study mismatch');
});
