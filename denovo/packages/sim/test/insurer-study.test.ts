/**
 * The break-even study of catalog 31 (9.P1 common contract). The production study is set beside the worksheet of
 * `bin/insurer-study.ts`, which works every case from figures written out by hand, beside sums done here on
 * paper, and beside the month runner itself. The cases and the bands were frozen in config before any of this
 * was run: what misses them is kept as measured.
 */
import {bankConfig,insurerConfig as q} from '@denovo/config';
import {describe,expect,it} from 'vitest';
import {followedPolicies} from '../bin/insurer-disaster';
import {insurerValuation,stormCost,studyInsurer,studyYield} from '../src/businesses/insurer-economics';
import {allocate,unpack} from '../src/businesses/profit';
import type {GameState} from '../src/index';
import {agree,BANDS,base,CASES,groupOf,inShort,paidBy,policy,storms,sweep,tally} from '../bin/insurer-study';
import {carried} from '../bin/insurer-disaster';
import {desk,last,line,partner,terms} from '../bin/insurer';
import {marketBench,need} from '../bin/insurer-market';
import {setup} from '../bin/servicing';

const b=marketBench(),{engine,play,sign}=b,c=engine.catalog,rates=need(setup.rates),yearly=studyYield(c,rates),$=100,M=1e6*$,month=(s:GameState)=>s.meta.monthIndex;
const rest={shared:0,setup:525_000*$,changing:.1,rates},plain=(more:Partial<typeof rest>={})=>groupOf(c,3000*M,{...rest,...more});

it('has the config’s cases and bands, and the worksheet’s by hand are the same',()=>{
 expect(q.study).toEqual({assets:CASES.assets,volumes:CASES.volumes,storms:CASES.storms,shape:1.3,teams:CASES.teams,invest:{share:.8,own:1,other:.4,months:24},cover:{reinsurer:2,retention:.1},stress:1.1,quiet:.75,strike:36,step:50,capital:.12,horizon:120,ramp:12});
 expect(q.bands).toEqual(BANDS);
 expect(bankConfig.staffing.hiring.producerMonths).toBe(3);expect(bankConfig.governance.costLimit).toBe(.1);
});

describe('one policy and one storm, on paper',()=>{
 it('leaves $344 of $2,000 before cover, storms and interest',()=>{
  // No storm, no interest: 14% to the agent, 2% to the state, 58% of $900 and 74% of $1,100 to those with claims. A little less, as one in forty-six cancels.
  const quiet=policy({...base,storms:[1e-9,.022]},0),flow=quiet.flow.reduce((n,x)=>n+x,0),lived=quiet.force.reduce((n,x)=>n+x,0)/12;
  expect(flow/lived/$).toBeCloseTo(2000-280-40-522-814,0);
  expect(flow).toBeCloseTo((2000-280-40-522-814)*$*lived,4);
  expect(quiet.flow[0]).toBeCloseTo((2000/12-280-40-(522+814)/12)*$,4);
  // A month's claims: paid by the lines between the ages given.
  expect([0,1,2,5,8,11,12].map(m=>paidBy('property',m))).toEqual([.35,.35+.185,.72,.92,.96,1,1]);
  expect(paidBy('casualty',13)).toBeCloseTo(.46,12);
 });
 it('has storms that cost some 3%, 5% and 12% of property premium a year, with a cover over a tenth of it up to the storm of a hundred years',()=>{
  // Three a year, each over 2.2% of the business: 84 × .022 × .0025 = .00462 at the least, 3.78 times that on average at a tail of 1.3 with all of it the most.
  const x=stormCost(bankConfig,[3,.022]),least=.00462,mean=least*(1+(1-Math.pow(400,-.3))/.3);
  expect(x.gross).toBeCloseTo(3*mean,10);
  expect(x.worst).toBeCloseTo(least*Math.pow(3/-Math.log(.99),1/1.3),8);
  expect(x.kept).toBeCloseTo(.1,10);
  expect(CASES.storms.map(s=>Math.round(1e3*stormCost(bankConfig,s).gross))).toEqual([28,52,119]);
  expect(CASES.storms.map(s=>Math.round(1e3*storms(s).gross))).toEqual([28,52,119]);
  expect(stormCost(bankConfig,[3,.022],true)).toMatchObject({cover:0,borne:0,kept:x.worst});
 });
});

describe('every case of the study',()=>{
 it.each([['the company’s own costs',0],['a smaller share of the bank’s common ones',8_000_000],['a larger share',20_000_000]])('agrees with the worksheet on %s, with every change of sign',(_name,shared)=>{
  const rows=sweep(c,assets=>groupOf(c,assets,{...rest,shared}),yearly);
  expect(tally(rows).cases).toBe(486);
  for(const {z} of rows){
   expect(z.available).toBe(Math.min(...Object.values(z.bounds)));
   expect(z.crossings.length).toBe(z.first===null?0:1);
   if(z.sustained!==null)expect(z.atOffer).toBeGreaterThan(0);
   if(z.funded!==null)expect(z.sustained).toBe(z.funded);
   expect(z.capital).toBeGreaterThanOrEqual(5*M+rest.setup);
  }
 });
 it('says what the base case comes to, below any size too, with one team, with every price and in the adverse case',()=>{
  const of=(x:Partial<typeof base>={},shared=0)=>inShort(agree(c,plain({shared}),yearly,{...base,...x}));
  // Three officers and two teams at a third over their salaries, $56,000 a month of systems and review: $1,992,000 a year, over $363 a policy.
  expect(of()).toMatchObject({costAYear:1_992_000*$,available:10_000,heldBy:['team'],breakEvenPolicies:5_500,breakEvenPremium:11*M,crossings:[5_500],hiring:[4_900,5_050,5_500],payback:47,bands:{premium:'within',months:'within'}});
  // One team pays its way only when it is full, and never earns back what the start cost.
  expect(of({teams:1})).toMatchObject({breakEvenPolicies:4_900,payback:null});
  expect(of({price:'discount'})).toMatchObject({breakEvenPolicies:null,crossings:[],payback:null});
  expect(of({price:'premium'})).toMatchObject({breakEvenPolicies:3_750,payback:40});
  expect(of({stress:true})).toMatchObject({breakEvenPolicies:8_450,payback:null});
  // With the bank's common costs: $172,130 a month by revenue is more than two teams can carry at any size, $130,596 by risk weight needs 9,650 policies, and neither earns its start back.
  expect(of({},17_213_027)).toMatchObject({breakEvenPolicies:null,payback:null});expect(of({},13_059_644)).toMatchObject({breakEvenPolicies:9_650,payback:null});
 });
 it('finds a small group too small, for its cash and for its capital, and not for its size',()=>{
  const at=(assets:number)=>studyInsurer(c,groupOf(c,assets,rest),base);
  expect(at(400*M)).toMatchObject({funded:null,sustained:47});expect(at(400*M).cashGap).toBeGreaterThan(0);expect(at(400*M).capitalGap).toBeGreaterThan(0);
  expect(at(500*M).funded).toBe(47);
 });
});

describe('beside the game itself (E5)',()=>{
 it('is what the month runner’s own company earns of its policies, when no luck and no storm comes',()=>{
  // The bench’s company in a given economy: every close’s claims are the expected ones. Its sales are put through the study’s policy one month at a time.
  const {rows,study}=followedPolicies();
  expect(rows.length).toBeGreaterThan(20);
  let engine_=0,paper=0;
  for(const [i,r] of rows.entries()){engine_+=r;paper+=Number(study[i]);}
  expect(Math.abs(engine_/paper-1)).toBeLessThan(.002);
 });
 it('measures what it carries of the bank’s common costs on a company at work: both teams nine tenths full or more, all year',()=>{
  const share=carried();
  expect(share.premium).toHaveLength(12);
  for(const n of share.premium)expect(n).toBeGreaterThanOrEqual(.9*20*M);
  // A company with premium weighs more by revenue than by its people and its risk weight alone; one that has stopped weighs the same by both.
  expect(share.revenue).toBeGreaterThan(1.2*share.rwa);expect(share.rwa).toBeGreaterThan(0);
 });
 // 2026-12-25, Stage 34 (C5): it carried none.
 it('carries none of the bank’s common costs on its own row, whichever way they are shared, and all its share on its line’s row at the bank',()=>{
  const s=b.writer();for(let i=0;i<14;i++){s.compliance.strength.fill(.95);play(s);}
  for(const method of ['revenue','rwa'] as const)for(const h of s.management.history.slice(-12)){
   const out=allocate(unpack(c,h),method),mine=need(out.find(f=>f.line==='insurer'&&f.entity>2));
   expect([mine.allocated,mine.overhead]).toEqual([0,0]);
   const at=out.filter(f=>f.line==='insurer'&&f.entity===1);
   expect(at).toHaveLength(1);expect(need(at[0]).allocated).toBeGreaterThan(0);expect(need(at[0]).overhead).toBeGreaterThanOrEqual(0);
  }
 });
});

describe('what it might fetch, and its ways out (E4)',()=>{
 it('values its customers on a year of its own accounts beside its surplus, and finds no buyer and no proceeds',()=>{
  const s=b.writer();for(let i=0;i<18;i++){s.compliance.strength.fill(.95);play(s);}
  const view=need(engine.businesses(s).cases[0]?.insurer),v=view.valuation,f=need(engine.profitability(s,{span:'trailing'}).health.find(x=>x.name==='insurer'));
  expect(v.months).toBe(12);expect(v.pretax).toBe(f.pretax);expect(v.revenue).toBe(f.interestIncome+f.fees+f.ftp);
  expect(v.sale).toMatchObject({buyer:null,proceeds:0,offer:null});expect(v.sale.surplus).toBe(need(view.statutory).surplus);
  expect(v.sale.adverse).toBeLessThan(v.sale.indication);
  // A partner's insurer pays one officer and one adjuster, $15,000 of systems and the same review.
  expect(v.conversion).toMatchObject({cost:last(s).cost*12,partnerCost:Math.round((220_000+65_000)*1.32*$)+12*21_000*$,proceeds:0});
  sign(s,{business:{id:1,month:month(s),action:'offer',share:1,askingCents:5*M}});
  play(s);
  expect(need(engine.businesses(s).cases[0]?.insurer).valuation.sale).toMatchObject({offer:{askingCents:5*M},buyer:null,proceeds:0});
  expect(line(s).status).toBe('effective');
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
 });
 it('has nothing to value before its first close or for a partner’s account to convert',()=>{
  const s=b.open();
  expect(insurerValuation(c,s,line(s),desk(s))).toMatchObject({months:0,revenue:0,pretax:0,sale:{indication:0,proceeds:0},conversion:{evenShare:null}});
  const x=b.open({...terms,route:partner});play(x,3);
  expect(need(engine.businesses(x).cases[0]?.insurer).valuation.conversion).toBeNull();
  expect(need(engine.businesses(x).cases[0]?.insurer).outlook).toBeNull();
 });
 it('says in its guidance what a usual company comes to on the rates of the day',()=>{
  const s=b.open(),x=need(engine.businesses(s).cases[0]?.insurer),o=need(x.outlook);
  expect(o.teams).toBe(2);expect(Math.abs(need(o.breakEven)-11*M)).toBeLessThan(M/2);
  expect(x.guidance).toContain('two teams');expect(x.guidance).toContain('$'+(need(o.breakEven)/M).toFixed(1)+' million of premium');expect(x.guidance).toContain('$55.0 million');
 });
});
