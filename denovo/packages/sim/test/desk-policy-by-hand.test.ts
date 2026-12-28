import {describe,expect,it} from 'vitest';
import type {ControlMode,ServicePolicy} from '@denovo/config';
import type {DecisionPatch,GameState} from '../src/index';
import {handedTo as closings,type Close as TitleClose} from '../src/businesses/title-company';
import {handedTo as insurers} from '../src/businesses/insurer';
import {handedTo as processors} from '../src/businesses/data-services';
import {serviceHanded} from '../src/businesses/who-decides';
import {companyBench,lineOf,need} from '../bin/company-lines';
import {busyBench,closes,desk as titleDesk,last as titleLast} from '../bin/title-company';
import * as derivatives from '../bin/customer-derivatives';
import * as trusts from '../bin/securitization';
import * as office from '../bin/servicing';
import * as agents from './syndication-fixture';

/** Who decides, one rule for every line (Stage 34, U4; items 63 and 84; 26 §1: no reset). Staffing taken back by hand keeps what is in force, and wins over an order of the same month that names a policy. */
const month=(s:GameState)=>s.meta.monthIndex,b=companyBench(),{engine}=b;
interface Desk {id:number;policy:{mode:ControlMode;review?:boolean};pending?:{policy?:{mode:ControlMode}};history:{order?:unknown;cost?:number;policy?:{mode:ControlMode};input?:{policy:{mode:ControlMode}}}[]}
const KEYS={settlement:['titleCompanies','titleCompany'],cdcCompany:['communities','community'],swapOffice:['swaps','swaps'],securitizationOffice:['trusts','securitization'],insurer:['insurers','insurer'],
 muniDealerCompany:['underwriters','underwriting'],processing:['dataServices','dataServices']} as const;
type Id=keyof typeof KEYS;
const deskOf=(s:GameState,id:Id)=>need((s.entityBooks as unknown as Record<string,Desk[]>)[KEYS[id][0]]?.[0]);
const start=engine.save(b.opening());
/** At work under a department head for two months. */
function delegated(id:Id){
 const s=engine.load(start),at=need(b.authorize(s,lineOf(id))[0]);
 b.sign(s,{modes:{staffing:'delegated'}});b.form(s,at);b.open(s,at);b.play(s,2);
 expect(deskOf(s,id).policy.mode).toBe('delegated');
 return engine.save(s);
}
const hand:DecisionPatch={modes:{staffing:'manual'}};
describe.each(Object.keys(KEYS) as Id[])('%s',id=>{
 const bytes=delegated(id),fresh=()=>engine.load(bytes);
 const ran=(s:GameState)=>{const h=deskOf(s,id).history.at(-1);return (h?.policy??h?.input?.policy)?.mode;};
 const order=(s:GameState,mode:ControlMode):DecisionPatch=>({[KEYS[id][1]]:{id:deskOf(s,id).id,month:month(s),policy:{...(({mode:_,...x})=>x)(deskOf(s,id).policy),mode}}} as DecisionPatch);
 it('an order that names a policy gives way to staffing taken by hand in the same month, whichever is signed first',()=>{
  const played=[0,1].map(first=>{
   // The same order both times: what its page fills in for a policy.
   const s=fresh(),asked=order(s,'policy'),steps=[()=>b.sign(s,asked),()=>b.sign(s,hand)];
   for(const k of [first,1-first])need(steps[k])();
   const t=engine.load(engine.save(s));expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(engine.forecast(s,{months:2}));
   b.play(s);b.play(t);expect(engine.hash(t)).toBe(engine.hash(s));
   expect([deskOf(s,id).policy.mode,ran(s)]).toEqual(['manual','manual']);
   engine.load(engine.save(s));b.play(s);expect(ran(s)).toBe('manual');
   return engine.hash(s);
  });
  expect(played[0]).toBe(played[1]);
  // The month after it is the player's order again: one desk may be run by a policy while staffing is by hand.
  const s=fresh();b.sign(s,hand);b.play(s);b.sign(s,order(s,'policy'));b.play(s);expect(deskOf(s,id).policy.mode).toBe('policy');engine.load(engine.save(s));
 });
 it('leaves nothing behind where it is given away again before the month is played',()=>{
  const s=fresh(),never=fresh();b.sign(s,hand);b.sign(s,{modes:{staffing:'delegated'}});
  expect(deskOf(s,id).policy).toEqual(deskOf(never,id).policy);b.play(s);b.play(never);expect(deskOf(s,id).history.at(-1)).toEqual(deskOf(never,id).history.at(-1));
 });
 it('goes on in force by hand: no figure of the month moves with who decides',()=>{
  const s=fresh(),never=fresh();b.sign(s,hand);b.play(s);b.play(never);
  const [a,z]=[s,never].map(x=>deskOf(x,id).history.at(-1));expect(a?.cost).toBe(z?.cost);expect(b.caseOf(s,deskOf(s,id).id).status).toBe('effective');
  // A review that only the department head had put on stays on.
  const r=fresh();if(id!=='processing'){b.sign(r,{[KEYS[id][1]]:{id:deskOf(r,id).id,month:month(r),policy:{...deskOf(r,id).policy,review:false}}} as DecisionPatch);b.play(r);b.sign(r,hand);b.play(r);
   expect(deskOf(r,id).policy).toMatchObject({mode:'manual',review:true});expect(b.caseOf(r,deskOf(r,id).id).status).toBe('effective');engine.load(engine.save(r));}
 });
});

it('keeps the one closer a policy needs where three are allowed, and its costs (item 84)',()=>{
 const x=busyBench(),s=x.open({...closes,route:{mode:'build',producers:3,platformCents:7500000,rampMonths:2}},60000000);
 x.sign(s,x.policy(s,{mode:'policy',closers:3}));x.play(s,6);
 // By hand: one closer's pay with its loading, the company's systems and its file reviews.
 const q=x.c.config.titleCompany,month1=Math.round(q.salary*x.c.config.staffing.pay.loading/12)+q.platform.own+q.review;
 expect([titleLast(s).seats,titleLast(s).payroll+titleLast(s).fixed]).toEqual([1,month1]);
 x.sign(s,hand);x.play(s,8);
 expect([titleLast(s).seats,titleLast(s).payroll+titleLast(s).fixed]).toEqual([1,month1]);expect(titleDesk(s).policy).toMatchObject({mode:'manual',closers:1});
 // More is the player's to say.
 x.sign(s,x.policy(s,{closers:2}));x.play(s,7);expect(titleLast(s).seats).toBe(2);x.engine.load(x.engine.save(s));
});

describe('what each rule had set, on terms written by hand',()=>{
 it('closers with a move under way, and a price raised a step, on the terms an order names too',()=>{
  const policy={mode:'policy',review:false,price:'discount',closers:5,share:1} as const,row=(x:object)=>[{seats:4,price:'standard',review:true,policy,month:20,...x}] as unknown as TitleClose[];
  expect(closings(null,null,{policy,history:row({change:{target:2,due:22}})},'manual')).toEqual({...policy,mode:'manual',review:true,price:'standard',closers:2});
  // A layoff due and held up for want of cash is no longer under way.
  expect(closings(null,null,{policy,history:row({change:{target:2,due:19}})},'manual').closers).toBe(4);
  // What the order names stands as signed; the rest is what was in force.
  expect(closings(null,null,{policy,history:row({})},'manual',{...policy,price:'premium',closers:3})).toEqual({...policy,mode:'manual',review:true,price:'premium',closers:3});
  expect(closings(null,null,{policy,history:row({})},'manual',{...policy,share:.5})).toEqual({...policy,mode:'manual',review:true,price:'standard',closers:4,share:.5});
  expect(closings(null,null,{policy,history:row({})},'delegated')).toEqual({...policy,mode:'delegated'});
 });
 it('people of a processor, under the most an order names',()=>{
  const policy={mode:'policy',people:2,most:9,steps:1} as const,d={policy,history:[{input:{policy},book:{people:4,hires:[{due:9,people:2}]}}]} as never;
  expect(processors(d,'manual')).toEqual({...policy,mode:'manual',people:6});expect(processors(d,'manual',{...policy,most:5})).toEqual({...policy,mode:'manual',people:5,most:5});
 });
 it('an insurer’s dearer price, and the bonds it had stopped buying',()=>{
  const s=engine.load(delegated('insurer')),d=need(s.entityBooks?.insurers?.[0]),h=need(d.history.at(-1)),writing={price:'discount',premium:1e9,utilization:1} as const,invest={share:.5,own:.25,other:.4,months:12};
  const policy={...h.policy,mode:'delegated' as const,writing,invest},of=(price:string)=>({...d,policy,history:[...d.history.slice(0,-1),{...h,policy,work:{price}}]}) as unknown as typeof d;
  expect(insurers(b.c,s,of('premium'),'manual')).toMatchObject({mode:'manual',writing:{...writing,price:'premium'},invest});
  // Its capital at the lock was under a level that asks for a plan: a department head had stopped buying.
  const child=b.child(s,d.id),code=need(b.c.chart.leafByCode.get(b.c.roles.cash)),re=need(b.c.chart.leafByCode.get(b.c.roles.surplus)),rec=need(child.ledger.periods.at(-2));
  const drop=Number(rec.closing[code])-20_000_000;rec.closing[code]=20_000_000;rec.closing[re]=Number(rec.closing[re])+drop;
  expect(insurers(b.c,s,of('discount'),'manual')).toMatchObject({writing,invest:{...invest,share:0,own:0}});
 });
 it('a service desk’s lean posture and its stop on growth, and never an exact number of people nobody set',()=>{
  const policy:ServicePolicy={mode:'delegated',producers:null,maximum:5,pricing:'standard',growth:40,utilization:.8,posture:'standard'},lean={settings:{modes:{staffing:'manual'}},changes:[],decisions:{staffingLean:1,modes:{staffing:'delegated'}}} as unknown as GameState,d={policy,history:[{policy,authority:true,growth:0}]} as never;
  const by=serviceHanded(lean,d,'manual');expect(by).toEqual({...policy,mode:'manual',posture:'lean',growth:0});
  expect(serviceHanded(lean,{policy:by,history:[{policy,authority:true,growth:0}]} as never,'delegated')).toEqual(policy);
  const own={...policy,mode:'manual' as const,producers:3};expect(serviceHanded(lean,{policy:own,history:[]} as never,'manual')).toEqual(own);
 });
});

it('keeps the slower pace of customer swaps after a loss, and of securitization',()=>{
 const s=derivatives.openDesk(),d=need(s.entityBooks?.swaps?.[0]),q=derivatives.engine.catalog.config.swaps;
 derivatives.sign(s,{modes:{staffing:'policy'}});derivatives.play(s);need(d);
 const desk=need(s.entityBooks?.swaps?.[0]),h=need(desk.history.at(-1));h.loss=1;derivatives.engine.advance(s,{target:{months:1},stopOn:[]});
 const slow=need(need(s.entityBooks?.swaps?.[0]).history.at(-1));expect(slow.capacity).toBe(Math.floor(slow.physical*q.watch));
 derivatives.sign(s,hand);expect(need(s.entityBooks?.swaps?.[0]).policy).toMatchObject({mode:'manual',utilization:q.watch});
 derivatives.play(s);const kept=need(need(s.entityBooks?.swaps?.[0]).history.at(-1));expect(kept.capacity).toBe(Math.floor(kept.physical*q.watch));
 const t=trusts.openDesk(),limit=derivatives.engine.catalog.config.securitization.limit;
 office.sign(t,{modes:{staffing:'delegated'}});office.play(t);office.sign(t,hand);office.play(t);
 const row=need(need(t.entityBooks?.trusts?.[0]).history.at(-1));expect(row.policy).toMatchObject({mode:'manual',utilization:limit});expect(row.capacity).toBe(Math.floor(row.physical*limit));
});
it('keeps the house’s hold and fee of syndications, and gives the player’s own back where it is given away again',()=>{
 const s=agents.openDesk(),q=agents.engine.catalog.config.syndications,own={mode:'policy',lead:true,hold:.9,fee:.009} as const;
 agents.sign(s,{syndications:{month:month(s),id:1,policy:own}});agents.play(s);agents.sign(s,{modes:{staffing:'delegated'}});agents.play(s);
 expect(agents.last(s).policy).toMatchObject({hold:q.hold.standard,fee:q.fees[1]});
 agents.sign(s,hand);expect(agents.desk(s).policy).toEqual({mode:'manual',lead:true,hold:q.hold.standard,fee:q.fees[1]});
 const back=structuredClone(s);agents.sign(back,{modes:{staffing:'policy'}});expect(agents.desk(back).policy).toEqual(own);
 agents.play(s);expect(agents.last(s).policy).toMatchObject({mode:'manual',hold:q.hold.standard});agents.engine.load(agents.engine.save(s));
});
