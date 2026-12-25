import {describe,expect,it} from 'vitest';
import {insurerConfig as q,insurerOrder,insurerSchema,securitiesConfig} from '../src/index';

const ok=(x:unknown)=>insurerSchema.safeParse(x).success;
const {cover,catastrophe,float}=q;
describe('an insurer’s cover and bonds',()=>{
 it('says why each figure stands as it does',()=>{
  for(const word of ['1.5, 1.75 and 2 times','1.5%, 2% and 2.5% of the limit','2%, 0.5% and 0.1% a year','Three months pass','$1,000,000 of it','$140 of buildings','insurers pay 60%','lots of $10,000','12 to 36 months','Three months of claims and costs'])expect(q.source).toContain(word);
 });
 it('lets no part contradict another: the dearer a reinsurer, the sounder',()=>{
  const r=(o:object,i=1)=>ok({...q,cover:{...cover,reinsurers:cover.reinsurers.map((x,k)=>k===i?{...x,...o}:x)}});
  expect([r({}),r({load:1.5}),r({load:1},0),r({least:.01}),r({default:.02}),r({default:0}),ok({...q,cover:{...cover,reinsurers:[]}}),ok({...q,cover:{...cover,delay:0}}),ok({...q,cover:{...cover,reinstatement:1}})]).toEqual([true,...Array(8).fill(false)]);
  expect([ok({...q,catastrophe:{...catastrophe,insured:1.1}}),ok({...q,catastrophe:{values:0,insured:.6}}),ok({...q,float:{...float,months:{least:24,most:12}}}),ok({...q,float:{...float,lot:0}}),ok({...q,float:{...float,cushion:-1}})]).toEqual(Array(5).fill(false));
 });
 it('names two classes of bond a bank may buy too, the Treasury’s and companies’, at the terms it allows',()=>{
  const at=(id:string)=>securitiesConfig.classes.find(x=>x.id===id);
  expect([at(float.classes.government)?.sector,at(float.classes.other)?.sector]).toEqual(['treasury','corporate']);
  expect([at(float.classes.government)?.riskWeight,at(float.classes.other)?.riskWeight]).toEqual([0,1]);
 });
 it('takes a signed cover, or terms of investment inside their bounds, one instruction at a time',()=>{
  const signed={reinsurer:1,retention:1,limit:1,premium:1,basis:1},order=(o:object)=>insurerOrder.safeParse({month:1,id:1,...o}).success,put=(o:object)=>order({policy:{mode:'manual',review:true,margin:2,invest:{share:1,other:0,months:12,...o}}});
  expect([order({cover:signed}),put({}),put({months:36,share:0,other:1})]).toEqual([true,true,true]);
  expect([order({cover:signed,appointment:{agency:2,share:1}}),...Object.keys(signed).map(k=>order({cover:{...signed,[k]:0}})),order({cover:{...signed,from:3}}),put({months:11}),put({months:37}),put({share:1.01}),put({other:-.1}),put({class:'x'})]).toEqual(Array(12).fill(false));
 });
});
