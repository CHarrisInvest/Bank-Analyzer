import {describe,expect,it} from 'vitest';
import {authority,bankConfig,titleCompanyConfig,titleCompanySchema} from '@denovo/config';
import {createEngine} from '../src/index';
import {registerTitleCompanies} from '../src/businesses/catalog';
import {cycle} from '../bin/title-company-cycle';
import {BANDS,study} from '../bin/title-company-study';
import {titleBench,line,need,sells} from '../bin/title-company';

const {catalog:c}=createEngine(bankConfig,{checkInvariants:false});
it('agrees with a worksheet of its own on every case, keeps its bands, and tells every miss (C5)',()=>{
 expect({title:titleCompanyConfig.bands.title,settlement:titleCompanyConfig.bands.settlement,months:titleCompanyConfig.bands.months}).toEqual(BANDS);
 const [own,shared]=study(c);
 expect(own?.cases).toBe(72);expect(own?.files).toEqual({above:12,below:6,within:54});expect(own?.months).toEqual({late:4,never:37,soon:6,within:25});
 // At the standard fee a company with policies covers its costs at eight files a month; one without at forty, and again from fifty-two, past the third closer.
 expect(own?.base.map(r=>[r?.breakEven,r?.crossings,r?.payback])).toEqual([[8,[8],7],[40,[40,51,52],null]]);
 expect(shared?.base[0]?.breakEven).toBeGreaterThan(8);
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
