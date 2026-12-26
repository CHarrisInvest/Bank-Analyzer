import {describe,expect,it} from 'vitest';
import {authority,bankConfig,titleCompanyConfig,titleCompanySchema} from '@denovo/config';
import {createEngine} from '../src/index';
import {registerTitleCompanies} from '../src/businesses/catalog';
import {cycle} from '../bin/title-company-cycle';
import {BANDS,commonCosts,MEASURED,study} from '../bin/title-company-study';
import {busyBench,closes,titleBench,line,need,route,sells} from '../bin/title-company';
import {allocate,unpack} from '../src/businesses/profit';

type Fact=ReturnType<typeof allocate>[number];

const {catalog:c}=createEngine(bankConfig,{checkInvariants:false});
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 3009530, 3027753, 3115950, 3276730, 7169042, 7226191, 7275463, 7475169.
it('agrees with a worksheet of its own on every case, keeps its bands, and tells every miss (C5)',()=>{
 expect({title:titleCompanyConfig.bands.title,settlement:titleCompanyConfig.bands.settlement,months:titleCompanyConfig.bands.months}).toEqual(BANDS);
 const z=study(c),own=z.ownCosts,both=[z.sharedByRevenue,z.sharedByRiskWeight];
 expect(own.cases).toBe(72);expect(own.files).toEqual({above:12,below:6,within:54});expect(own.months).toEqual({late:4,never:37,soon:6,within:25});
 // At the standard fee a company with policies covers its costs at eight files a month; one without at forty, and again from fifty-two, past the third closer.
 const inShort=(x:typeof own)=>x.base.map(r=>[r?.breakEven,r?.crossings,r?.payback,r?.bands.files,r?.bands.months]);
 expect(inShort(own)).toEqual([[8,[8],7,'within','within'],[40,[40,51,52],null,'within','never']]);
 // With what one closer's company carries of the bank's common costs it misses the bands by either method, and the misses stand.
 expect(both.map(inShort)).toEqual([[[25,[25,26,29],null,'above','never'],[148,[148,151,160],null,'above','never']],[[24,[24,26,27],73,'above','late'],[146,[146,151,159],null,'above','never']]]);
 expect(both.map(x=>[x.files,x.months])).toEqual([[{above:56,never:16},{late:3,never:67,within:2}],[{above:56,never:16},{late:2,never:66,within:4}]]);
 expect(both.map(x=>x.baseWithThreeClosersShare?.map(r=>r?.breakEven))).toEqual([[54,null],[49,null]]);expect(both.every(x=>x.each.length===72)).toBe(true);
 // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 3276368, 3027359, 7474149,
 // 7225140, 3115601, 3009165, 7274500, 7168065; with repair 1 alone 3276334, 3027339, 7474074, 7225079, 3115573, 3009143, 7274424, 7167995.
 expect(z.commonCostsAMonth).toEqual([{kind:'policies',closers:1,revenue:3275614,rwa:3027441},{kind:'policies',closers:3,revenue:7473493,rwa:7225320},{kind:'closings',closers:1,revenue:3115276,rwa:3009207},{kind:'closings',closers:3,revenue:7274233,rwa:7168164}]);
});
it('takes the common costs from the management accounts, which charge them to its line at the bank and not to the company (C4, C5)',()=>{
 // 2026-12-25, Stage 34 (C5): the accounts charged it none and the study said what it would carry. The sums are the same to the cent.
 for(const [closers,sellsPolicies] of [[1,true],[3,true],[1,false]] as const){
  const b=busyBench(),t=sellsPolicies?sells:closes,s=b.start({...t,route:{...route,producers:closers}},undefined,MEASURED),year=s.management.history.slice(-12),said=commonCosts(sellsPolicies,closers);
  for(const method of ['revenue','rwa'] as const){
   let carried=0;
   for(const h of year){
    const mine=(f:Pick<Fact,'product'|'entity'>)=>f.product==='business.1'&&f.entity>2,pool=(xs:Fact[])=>xs.reduce((n,f)=>n+f.allocated+f.overhead,0);
    const kept=allocate(unpack(c,h),method),own=kept.filter(mine),its=kept.filter(f=>f.line===t.line&&f.entity===1);
    expect(own.map(f=>f.allocated+f.overhead)).toEqual([0]);
    // The same month without the company: what it takes is what the bank's own lines then carry less, to the cent.
    const without=allocate(unpack(c,h).filter(f=>!mine(f)),method),lines=(xs:Fact[])=>xs.filter(f=>f.entity===1&&!f.driver&&f.line!==t.line);
    expect(pool(kept)).toBe(0);expect(its).toHaveLength(1);
    expect(pool(its)).toBe(pool(lines(without))-pool(lines(kept)));carried+=pool(its);
   }
   expect(Math.abs(said[method]-carried/12)).toBeLessThanOrEqual(.5);
  }
 }
});
it('fills with refinancings when rates fall and empties when they rise, its people and its mistakes later than its files (C1)',()=>{
 const {boom,bust,after,months}=cycle();
 expect(boom.refinancings).toBeGreaterThan(5*Math.max(1,after.refinancings));expect(after.closed).toBeLessThan(.6*boom.closed);
 expect(bust.result).toBeLessThan(.3*boom.result);expect(months.some(h=>h.month>=bust.from&&h.result<0)).toBe(true);
 // Three closers stay until the last month of the rise; mistakes of the boom are paid in the bust.
 expect(bust.closers.slice(0,5)).toEqual([3,3,3,3,3]);expect(after.closers.at(-1)).toBeLessThan(3);expect(bust.paidOnMistakes).toBe(boom.mistakes);
});
describe('its config and catalog',()=>{
 it('refuses what it cannot mean',()=>{
  const q=titleCompanyConfig,bad=(x:object)=>titleCompanySchema.safeParse({...q,...x}).success;
  expect(bad({})).toBe(true);expect(bad({reach:{...q.reach,correspondent:.1}})).toBe(false);expect(bad({fee:{...q.fee,discount:95000}})).toBe(false);expect(bad({reach:{...q.reach,retail:.95}})).toBe(false);
  expect(bad({agent:1})).toBe(false);expect(bad({state:{...q.state,life:3}})).toBe(false);expect(bad({extra:1})).toBe(false);
 });
 it('puts closings under any holding company and policies under a financial one, with no approval presumed and size as advice',()=>{
  const lines=registerTitleCompanies(bankConfig,c.chart);
  expect(lines.map(({line:x})=>[x.id,x.entity,x.legalGates.map(g=>g.value)])).toEqual([['settlement','bhc_sub',['title']],['title','fhc_sub',['fhc','title']]]);
  expect(lines.every(({line:x})=>x.recommendation.minAssets===undefined&&x.recommendation.note.includes('With mortgage scale'))).toBe(true);
  expect(authority.profiles.filter(p=>p.note.startsWith('38.')).map(p=>p.id)).toEqual(['settlement','title']);
 });
});
it('files for the home license once, at its cost (A2)',()=>{
 const b=titleBench(),s=b.opening();b.sign(s,b.launch(s));b.play(s);
 expect(need(line(s).reviews.find(r=>r.kind==='license'))).toMatchObject({cost:2500,due:need(line(s).filed)+3});expect(sells.line).toBe('title');
});
