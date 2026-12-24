import {describe,expect,it} from 'vitest';
import {agencyConfig,insurerConfig as q,insurerOrder,insurerSchema,reached,serviceConfig} from '../src/index';

const ok=(x:unknown)=>insurerSchema.safeParse(x).success;
const {policies,claims,agents,rule}=q;
describe('what an insurer writes',()=>{
 it('takes the price steps and the agents’ pay that are already set elsewhere, and adds no second figure for either',()=>{
  expect([serviceConfig.pricing.discount,serviceConfig.pricing.premium]).toEqual([.9,1.1]);
  expect(serviceConfig.pools.insurance.unit).toBe(2000);
  for(const word of ['$2,000','45% property and 55% casualty','60% of the market','$15 million','eight companies','40 agencies','brings 100','1.4 times','0.6 times','89%','5,000 policies','three times surplus','2% of premium','more than 90%','above 100%','58% of property','74% of casualty','0.06 and 0.05','2 and 3','10% and 8%','5% where','15% where'])expect(q.source).toContain(word);
  expect(agencyConfig.retention).toBe(.89);
 });
 it('lets no part contradict another',()=>{
  const p=(o:object)=>ok({...q,policies:{...policies,...o}}),k=(o:object)=>ok({...q,claims:{...claims,casualty:{...claims.casualty,...o}}});
  expect([p({}),p({mix:{property:.5,casualty:.55}}),p({offers:{...policies.offers,discount:.9}}),p({offers:{...policies.offers,premium:1.2}}),p({renewals:{...policies.renewals,standard:.1}}),p({renewals:{...policies.renewals,premium:.1}}),p({leverage:0}),p({tax:-.01}),p({team:.5})]).toEqual([true,...Array(8).fill(false)]);
  expect([ok({...q,rule:{...rule,dearest:.8}}),ok({...q,agents:{...agents,share:1.1}}),ok({...q,agents:{...agents,carriers:0}})]).toEqual([false,false,false]);
  // Nothing is paid before it is known; every curve starts at once, rises and ends at everything.
  expect([k({}),k({known:[[0,.04],[31,1]]}),k({known:[[0,.25],[36,1]]}),k({paid:[[1,.05],[35,1]]}),k({paid:[[0,.05],[35,.9]]}),k({paid:[[0,.05],[20,.04],[35,1]]}),k({paid:[[0,.05],[20,.5],[20,1]]}),k({ratio:1.1})]).toEqual([true,...Array(7).fill(false)]);
 });
 it('reads a curve by straight lines between its ages',()=>{
  const xs:[number,number][]=[[0,.2],[4,.6],[6,1]];
  expect([0,1,4,5,6,60].map(k=>Number(reached(xs,k).toFixed(12)))).toEqual([.2,.3,.6,.8,1,1]);
 });
 it('takes one instruction at a time: standing terms with their bounds, or an appointment',()=>{
  const policy={mode:'manual',review:true,margin:2,writing:{price:'standard',premium:0,utilization:1}},order=(o:object)=>insurerOrder.safeParse({month:1,id:1,...o}).success,w=(o:object)=>order({policy:{...policy,writing:{...policy.writing,...o}}});
  expect([order({policy}),order({appointment:{agency:2,share:0}}),order({appointment:{agency:2,share:1}}),w({premium:1e12}),w({utilization:0})]).toEqual(Array(5).fill(true));
  expect([order({policy,appointment:{agency:2,share:1}}),order({appointment:{agency:0,share:1}}),order({appointment:{agency:2,share:1.01}}),w({premium:-1}),w({premium:.5}),w({price:'cheap'}),w({utilization:1.01}),w({limit:1})]).toEqual(Array(8).fill(false));
 });
});
