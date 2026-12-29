import {describe,expect,it} from 'vitest';
import {insurerConfig as q,insurerInvestments,insurerPolicy,insurerSchema,regionalModelConfig} from '../src/index';

const ok=(x:unknown)=>insurerSchema.safeParse(x).success;
describe('insurer config, storms, takeover and study (unit D)',()=>{
 it('knows how far each kind of hazard the shipped data has reaches, and refuses a share over the whole',()=>{
  expect(Object.keys(q.catastrophe.reach).sort()).toEqual(Object.keys(regionalModelConfig.hazards.tailShape).sort());
  const c=q.catastrophe;
  for(const x of [{...c,reach:{...c.reach,hail:1.1}},{...c,reach:{...c.reach,hail:-.1}},{...c,odds:0},{...c,odds:1},{...c,error:1},{...c,insured:1.1},{...c,extra:1}])expect(ok({...q,catastrophe:x})).toBe(false);
 });
 it('takes a company over under a share of the control level, and never at the whole of it',()=>{
  expect(q.capital.takeover).toBe(.7);
  for(const takeover of [0,1,1.2])expect(ok({...q,capital:{...q.capital,takeover}})).toBe(false);
 });
 it('holds a study and bands that make sense',()=>{
  for(const [key,x] of [['study',{...q.study,strike:120}],['study',{...q.study,ramp:120}],['study',{...q.study,stress:1}],['study',{...q.study,storms:[]}],['study',{...q.study,teams:[0]}],['study',{...q.study,extra:1}],['bands',{...q.bands,premium:[2,1]}],['bands',{...q.bands,months:[24,24]}]] as const)expect(ok({...q,[key]:x})).toBe(false);
  // Its middle size is under every size a scale advice would name: the study looks below any.
  expect(q.study.teams[0]).toBe(1);
 });
 it('lets the player put some of the company’s own surplus in bonds, or say nothing of it',()=>{
  const x={share:.5,other:.2,months:24};
  expect(insurerInvestments.parse(x)).toEqual(x);expect(insurerInvestments.parse({...x,own:.5})).toEqual({...x,own:.5});
  for(const y of [{...x,own:1.1},{...x,own:-.1},{...x,months:11},{...x,months:37},{...x,months:12.5}])expect(insurerInvestments.safeParse(y).success).toBe(false);
  expect(insurerPolicy.safeParse({mode:'manual',review:true,margin:2,invest:{...x,months:37}}).success).toBe(false);
 });
 it('says why each of these figures stands as it does',()=>{
  for(const word of ['90% of hurricanes','75% of coastal floods','half of inland floods','a quarter of tornadoes','misses by a quarter','once in a hundred years','70% of the authorized control level','groups of $1, $3 and $10 billion','half and twice the customers','lower quartile','one to three','a tenth dearer','a quarter fewer customers','third year','$8 to $25 million','two to seven years'].map(w=>w.toLowerCase()))expect(q.source.toLowerCase()).toContain(word);
 });
});
