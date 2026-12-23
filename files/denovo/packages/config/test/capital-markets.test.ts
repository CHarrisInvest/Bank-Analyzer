import {describe,expect,it} from 'vitest';
import {authority,capitalMarkets as q,capitalMarketsSchema,coaConfig,municipalLines,securitiesConfig,underwriterMandate,underwriterOrder,underwriterPolicy} from '../src/index';

const issues=(x:unknown)=>capitalMarketsSchema.safeParse(x).success;
describe('capital markets config',()=>{
 it('is strict and versioned, and lets no figure contradict another',()=>{
  expect(issues(q)).toBe(true);
  for(const x of [{...q,schemaVersion:2},{...q,extra:1},{...q,advice:1},{...q,payout:0},{...q,slots:1.5},
   {...q,distribution:{...q.distribution,bid:q.distribution.clear}},{...q,limits:{...q.limits,issue:.6}},
   {...q,flow:{...q.flow,monthly:7}},{...q,flow:{...q.flow,sizes:[{par:1,weight:.5}]}},{...q,team:{...q.team,own:[0,0,0]}}])expect(issues(x)).toBe(false);
 });
 it('cannot be configured to make a conduit, corporate or equity issue bank-eligible',()=>{
  expect(q.eligible).toEqual({always:['go'],wellCapitalized:['revenue']});
  for(const security of ['conduit','corporate','equity'])for(const list of ['always','wellCapitalized'] as const)
   expect(issues({...q,eligible:{...q.eligible,[list]:[...q.eligible[list],security]}})).toBe(false);
  expect(issues({...q,eligible:{always:['go','revenue'],wellCapitalized:['revenue']}})).toBe(false);
 });
 it('takes pay from appendix B and prices each issue like a municipal class the bank could own',()=>{
  expect([q.team.director,q.team.associate,q.team.analyst]).toEqual([50000000,20000000,15000000]);
  for(const [name,id] of Object.entries(q.securities)){
   const x=securitiesConfig.classes.find(x=>x.id===id);
   expect(x?.sector).toBe('municipal');
   expect(x?.riskWeight).toBe(name==='revenue'?.5:.2);
   expect(x?.tax).toBe(name==='qualified'?'exemptQualified':'exempt');
  }
 });
 it('registers two lines apart from the broker-dealer and puts five accounts just before the two of the syndication desk',()=>{
  expect(authority.profiles.filter(p=>municipalLines.includes(p.id)).map(p=>[p.id,p.entity,p.power,p.modes])).toEqual([
   ['muniDealer','bank','registered',['partner','build','liftout','buy']],['muniDealerCompany','bhc_sub','registered',['partner','build','liftout','buy']]]);
  expect(coaConfig.accounts.slice(-7,-2).map(a=>[a.code,a.callReport?.line,a.y9c?.line])).toEqual([
   ['1350','RC 5','HC 5'],['4227','RI 1.e','HI 1.e'],['4228','RI 1.e','HI 1.e'],['7188','RI 5.d.(2)','HI 5.d.(2)'],['7189','RI 5.c','HI 5.c']]);
 });
 it('takes one instruction an order, whole cents and no presumed approval',()=>{
  const take={issuer:2001,security:'go',par:100000000,spread:.006,approved:true} as const;
  const policy={mode:'policy',review:true,utilization:1,commitment:0,inventory:0,spread:0,revenue:false,override:false} as const;
  const at={month:1,id:1};
  for(const o of [{takes:[take]},{policy},{clear:[2001]},{renew:{clearing:'agent',expires:60,accepted:true}},{takes:[take],policy:{...policy,override:true}}])
   expect(underwriterOrder.safeParse({...at,...o}).success).toBe(true);
  for(const o of [{},{takes:[take],policy},{takes:[take],clear:[1]},{takes:[take,take]},{takes:[{...take,approved:false}]},{takes:[{...take,par:.5}]},{takes:[{...take,security:'loan'}]},{takes:[]},{late:true}])
   expect(underwriterOrder.safeParse({...at,...o}).success).toBe(false);
  expect(underwriterPolicy.safeParse({...policy,commitment:-1}).success).toBe(false);
  expect(underwriterMandate.safeParse({clearing:'a',principal:false,msrb:true,expires:9,accepted:true,approved:true}).success).toBe(false);
 });
});
