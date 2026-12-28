import {serviceConfig} from '@denovo/config';
import {describe,expect,it} from 'vitest';
import * as brokers from '../bin/brokerage';
import * as banks from '../bin/correspondent';
import {launchIssuing} from '../bin/issuing';
import * as funds from '../bin/ndfi';
import {engine,launch,openTreasury,play,sign,terms} from '../bin/treasury';
import type {DecisionPatch,GameState} from '../src/index';
import {boxTermsByHand,ruleHolds,serviceHanded,termsByHand} from '../src/businesses/who-decides';

/**
 * What a rule or a department head held a service desk's own terms to stays in force once staffing is taken by hand: overnight
 * sweeps and a concession, the cards' tier, a broker's rate and credit, and whether it takes on more (STATUS item 118; 26 §1).
 * Expected figures are those of the month that closed, or the player's own as signed.
 */
const need=<T>(x:T|undefined|null):T=>{if(x===undefined||x===null)throw Error('Missing');return x;};
const month=(s:GameState)=>s.meta.monthIndex,hand:DecisionPatch={modes:{staffing:'manual'}},given:DecisionPatch={modes:{staffing:'delegated'}};
const deskOf=(s:GameState,id=1)=>need(s.entityBooks?.services?.desks.find(d=>d.id===id)),last=(s:GameState,id=1)=>need(deskOf(s,id).history.at(-1));
/** The same game after a save, and in the worker's copy. */
function survives(s:GameState){
 const copy=engine.load(engine.save(s));expect(engine.hash(copy)).toBe(engine.hash(s));
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(engine.forecast(s,{months:2}));
 return copy;
}

describe('the terms of a treasury desk’s clients',()=>{
 /** Under a department head, whose last month saw an incident: no sweep and no concession in it. */
 const s=launch();play(s,3);
 sign(s,{treasury:{action:'terms',month:month(s),id:1,terms}});play(s);
 sign(s,given);play(s);
 expect(last(s).terms).toMatchObject({fraction:.4,concession:.05});
 s.incidents.tail=1;play(s);s.incidents.tail=0;
 expect(last(s).terms).toMatchObject({fraction:0,concession:0});
 const page=(x:GameState)=>(engine.familyView(x,1) as {terms:object}).terms,fresh=()=>structuredClone(s);
 it('stay without sweeps by hand, until the player says otherwise',()=>{
  const x=fresh(),before=engine.hash(x);
  expect(page(x)).toEqual(terms);
  sign(x,hand);
  // Told as they will stand, and nothing written before the month is played.
  expect(page(x)).toEqual({...terms,fraction:0,concession:0});expect(deskOf(x).terms).toEqual(terms);
  const copy=survives(x);
  for(const y of [x,copy])play(y);
  expect(engine.hash(copy)).toBe(engine.hash(x));
  expect(last(x).terms).toMatchObject({fraction:0,concession:0,adoption:1});
  // Named in the change list of that month, and the player's own kept beside them.
  expect(x.changes.filter(e=>String(e.to).startsWith('Kept by hand: ')).map(e=>[e.control,e.mode,e.to])).toEqual([['business.treasury.modules','manual',`Kept by hand: Service terms → ${last(x).modules?.length} modules, ${terms.sweep} 0, concession 0`]]);
  expect(deskOf(x).own).toEqual({terms});
  // Given to a rule again later, it offers what the player had set, told before the month.
  const later=structuredClone(x);sign(later,given);expect(page(later)).toEqual(terms);survives(later);play(later);expect(last(later).terms).toMatchObject({fraction:.4,concession:.05});expect(deskOf(later).own).toBeUndefined();
  // A save holds the player's own beside the others by hand alone, and as terms.
  for(const wrong of [(d:ReturnType<typeof deskOf>)=>{d.own={};},(d:ReturnType<typeof deskOf>)=>{d.own={terms:{...terms,fraction:2}};},(d:ReturnType<typeof deskOf>)=>{(d.history.at(-1) as {policy:{mode:string}}).policy.mode='policy';}]){
   const bad=structuredClone(x);wrong(deskOf(bad));expect(()=>engine.load(engine.save(bad))).toThrow();
  }
  play(x,2);expect(last(x).terms).toMatchObject({fraction:0,concession:0});survives(x);
  sign(x,{treasury:{action:'terms',month:month(x),id:1,terms}});play(x);
  expect(last(x).terms).toMatchObject({fraction:.4,concession:.05});expect(deskOf(x).own).toBeUndefined();
  // Given back before the month is played, nothing is left behind.
  const y=fresh();sign(y,hand);sign(y,given);expect(engine.hash(y)).toBe(before);expect(page(y)).toEqual(terms);
 });
 it('are the player’s own where he signs them in the month, whichever is signed first, and are kept again once that is withdrawn',()=>{
  const order=(x:GameState):DecisionPatch=>({treasury:{action:'terms',month:month(x),id:1,terms}});
  for(const first of [true,false]){
   const x=fresh();if(first)sign(x,order(x));sign(x,hand);if(!first)sign(x,order(x));
   expect(page(x)).toEqual(terms);
   const back=structuredClone(x);
   play(x);expect(last(x).terms).toMatchObject({fraction:.4,concession:.05});
   expect(engine.withdraw(back,{key:'treasury',action:'terms',id:1}).ok).toBe(true);
   expect(page(back)).toMatchObject({fraction:0,concession:0});play(back);expect(last(back).terms).toMatchObject({fraction:0,concession:0});
  }
 });
 it('are not cut for a sweep that was not at work: no rule had stopped it',()=>{
  const x=fresh(),h=last(x);sign(x,hand);
  const sweep=need(deskOf(x).modules?.find(m=>m.name==='sweep')).id;
  (h as {modules?:number[]}).modules=h.modules?.filter(id=>id!==sweep)??[];
  expect(termsByHand(x,deskOf(x)).terms).toEqual({...terms,concession:0});
 });
 it('are not cut for a month in which another of its services stood still: that alone had stopped the sweeps',()=>{
  const x=fresh();sign(x,hand);
  const other=need(deskOf(x).modules?.find(m=>m.name!=='sweep')).id;
  need(x.businesses.cases.find(b=>b.id===other)).status='suspended';
  // It worked in the month closed, and was stopped after it: what the department head had held stays.
  expect(termsByHand(x,deskOf(x)).terms).toEqual({...terms,concession:0,fraction:0});
  (last(x) as {operational:boolean}).operational=false;
  expect(termsByHand(x,deskOf(x)).terms).toEqual({...terms,concession:0});
 });
});

describe('the terms of the bank’s own cards',()=>{
 const start=launchIssuing();play(start,3);
 const own=need(deskOf(start).issuing);
 /** `poor`: the last month left more charged off than a department head takes for good. */
 const run=(poor:boolean)=>{
  const base=structuredClone(start);
 sign(base,{...given,service:{month:month(base),lines:[{id:1,policy:{...deskOf(base).policy,mode:'delegated',producers:null,pricing:'premium'}}]}});
  if(poor)for(const b of need(last(base).issuing).books)(b as {chargedOff:number}).chargedOff=b.balance;
 play(base);
  return {base,held:need(last(base).issuing).policy};
 };
 const shown=(x:GameState)=>need((engine.familyView(x,1) as {terms:{issuing?:{policy:object}}}).terms.issuing).policy;
 it('stay a tier lower, with lines cut and at the dearer rate',()=>{
  const {base,held}=run(true);
  expect(held).toEqual({...own,tier:own.tier-1,review:'cut',spread:own.spread+Number(engine.catalog.config.issuing.premiumPrice)});
  const s=structuredClone(base);sign(s,hand);expect(shown(s)).toEqual(held);expect(deskOf(s).issuing).toEqual(own);
  play(s);expect(need(last(s).issuing).policy).toEqual(held);play(s);expect(need(last(s).issuing).policy).toEqual(held);
  expect(deskOf(s)).toMatchObject({issuing:held,own:{issuing:own}});
  // Given to a policy in a month in which an order names those very terms, they are the player's: the step comes on top of them.
  const t=structuredClone(s),policy=deskOf(t).policy;
  sign(t,{service:{month:month(t),lines:[{id:1,policy,issuing:held}]}});sign(t,{modes:{staffing:'policy'}});
  expect(shown(t)).toEqual(held);play(t);expect(need(last(t).issuing).policy.spread).toBeCloseTo(held.spread+Number(engine.catalog.config.issuing.premiumPrice),12);
  // An order that says nothing of them leaves them as they were: the policy works on his own.
  sign(s,{service:{month:month(s),lines:[{id:1,policy:{...policy,maximum:policy.maximum-1}}]}});sign(s,{modes:{staffing:'policy'}});
  expect(shown(s)).toEqual(own);play(s);expect(need(last(s).issuing).policy.spread).toBe(held.spread);
 });
 it('are the player’s own where an order says so, though it names the very terms he had',()=>{
  const {base,held}=run(false);
  expect(held.spread).toBeGreaterThan(own.spread);
  const s=structuredClone(base);sign(s,hand);
  const before=engine.hash(s),policy=deskOf(s).policy;
  sign(s,{service:{month:month(s),lines:[{id:1,policy:{...policy,maximum:policy.maximum-1}}]}});
  // An order for its people says nothing of the cards, and is told with what they then have.
  expect(shown(s)).toEqual(held);
  expect(engine.signedOrders(s).find(o=>o.key==='service')?.patch.service?.lines[0]?.issuing).toEqual(held);
  sign(s,{service:{month:month(s),lines:[{id:1,policy,issuing:own}]}});
  expect(shown(s)).toEqual(own);
  const back=structuredClone(s);
  play(s);expect(need(last(s).issuing).policy).toEqual(own);
  const row=need(engine.signedOrders(back).find(o=>o.key==='service'));
  expect(row.patch.service?.lines[0]?.issuing).toEqual(own);
  expect(engine.withdraw(back,{key:row.key,action:row.action,id:row.id}).ok).toBe(true);
  expect(engine.hash(back)).toBe(before);expect(shown(back)).toEqual(held);
 });
});

it('a broker’s rate, research and credit stay as they were in force, and are the player’s to change',()=>{
 const s=brokers.openBroker();play(s,4);
 const own=need(deskOf(s).brokerage);
 sign(s,given);
 (need(last(s).wealth?.broker) as {bankCalls:number}).bankCalls=1;
 play(s);
 const held=need(last(s).wealth?.broker).policy;
 // Under stress: credit at the usual share of what is pledged, and never dearer than what the market pays.
 expect(held).toMatchObject({ltv:engine.catalog.config.brokerage.initial,free:false});expect(held.rate).toBeLessThanOrEqual(own.rate);expect(held).not.toEqual(own);
 const x=structuredClone(s);sign(x,hand);
 const view=(y:GameState)=>(engine.familyView(y,1) as {brokerage:{policy:object}|null}).brokerage?.policy;
 expect(view(x)).toEqual(held);
 play(x);expect(need(last(x).wealth?.broker).policy).toEqual(held);
 const y=structuredClone(s);sign(y,hand);sign(y,{service:{month:month(y),lines:[{id:1,policy:deskOf(y).policy,brokerage:own}]}});
 play(y);expect(need(last(y).wealth?.broker).policy).toEqual(own);
});

describe('taking on more, where a rule had stopped it for what a close found',()=>{
 it.each([['ndfi',funds],['interbank',banks]] as const)('%s: stays stopped by hand, and starts again at the player’s word',(kind,line)=>{
  const s=line.opening();
  line.sign(s,{modes:{staffing:'policy'}});line.play(s,4);
  expect(need(line.row(s)).room).toBeGreaterThan(0);
  const book=need(line.row(s)?.[kind]) as {blocked?:unknown;impaired?:unknown};
  book.blocked=true;
  // The page says so as it stands, and once it is taken by hand it is the player's own.
  expect(line.engine.deskTerms(s).find(d=>d.id===1)).toMatchObject({set:{growth:serviceConfig.defaults.growth},inForce:{growth:0}});
  line.play(s);
  expect(need(line.row(s)).room).toBe(0);
  const free=structuredClone(s);
  line.sign(s,hand);
  expect(need(line.desk(s)).policy).toMatchObject({mode:'manual',growth:0});
  // Told where the terms are: it takes nobody new, before the month and after.
  expect(line.engine.deskTerms(s).find(d=>d.id===1)).toMatchObject({set:{growth:0},inForce:{growth:0}});
  line.play(s);
  expect(need(line.row(s))).toMatchObject({room:0,growth:0});
  line.sign(s,{service:{month:month(s),lines:[{id:1,policy:{...need(line.desk(s)).policy,growth:serviceConfig.defaults.growth}}]}});
  line.play(s);expect(need(line.row(s)).room).toBeGreaterThan(0);
  // Given back before the month is played it is as it was.
  // Given to the rule again after a month by hand, it has the pace it was run on, and back within the month what it had by hand.
  const later=structuredClone(free);line.sign(later,hand);line.play(later);expect(need(line.desk(later)).policy.growth).toBe(0);
  const by=line.engine.hash(later);line.sign(later,{modes:{staffing:'policy'}});expect(need(line.desk(later)).policy.growth).toBe(serviceConfig.defaults.growth);
  line.sign(later,hand);expect(line.engine.hash(later)).toBe(by);
  // A pace signed in the month it is given to the rule is the player's last word.
  const asked=structuredClone(later);line.sign(asked,{service:{month:month(asked),lines:[{id:1,policy:{...need(line.desk(asked)).policy,growth:3}}]}});
  line.sign(asked,{modes:{staffing:'policy'}});expect(need(line.desk(asked)).policy.growth).toBe(3);line.play(asked);expect(need(line.desk(asked)).policy.growth).toBe(3);
  // A pace of 0 the player signs himself is his, whoever decides.
  line.sign(later,{service:{month:month(later),lines:[{id:1,policy:{...need(line.desk(later)).policy,growth:3}}]}});line.play(later);
  line.sign(later,{service:{month:month(later),lines:[{id:1,policy:{...need(line.desk(later)).policy,growth:0}}]}});line.play(later);
  line.sign(later,{modes:{staffing:'policy'}});expect(need(line.desk(later)).policy.growth).toBe(0);
  const before=line.engine.hash(free);line.sign(free,hand);line.sign(free,{modes:{staffing:'policy'}});expect(line.engine.hash(free)).toBe(before);
 });
 it('by every finding each line stops for, and by none of another month',()=>{
  const row=(x:object)=>x as Parameters<typeof ruleHolds>[0];
  for(const x of [{merchant:{finding:true}},...['deficiency','charged','blocked','late'].flatMap(k=>[{ndfi:{[k]:1}},{abl:{[k]:1}}]),...['deficiency','charged','pending'].map(k=>({warehouse:{[k]:1}})),...['impaired','blocked'].map(k=>({interbank:{[k]:1}}))])
   expect([x,ruleHolds(row(x))]).toEqual([x,true]);
  for(const x of [undefined,{},{merchant:{finding:false}},{ndfi:{}},{abl:{}},{warehouse:{late:1}},{interbank:{late:1}}])expect(ruleHolds(row(x as object))).toBe(false);
  const policy={...serviceConfig.defaults,mode:'policy' as const},d=(finding:boolean,authority=true)=>({policy,history:[{policy,authority:true,merchant:{finding}},{policy,authority,growth:25,merchant:{finding:!finding}}]}) as never;
  const none={settings:{modes:{staffing:'manual'}},decisions:{modes:{staffing:'policy'}}} as unknown as GameState;
  expect(serviceHanded(none,d(true),'manual').growth).toBe(0);
  expect(serviceHanded(none,d(false),'manual').growth).toBe(policy.growth);
  expect(serviceHanded(none,d(true,false),'manual').growth).toBe(policy.growth);
  // The player taking this desk alone by hand is offered the pace it had.
  expect(serviceHanded({...none,settings:{modes:{staffing:'policy'}}} as unknown as GameState,d(true),'manual').growth).toBe(policy.growth);
 });
});

it('the rent of safe boxes stays what a rule had it at',()=>{
 const s=openTreasury(),q=engine.catalog.config.treasury.boxes,office=need(s.premises.offices[0]).id;
 sign(s,{treasury:{action:'boxes',month:month(s),terms:{office,capacity:q.capacity,rent:q.rent*2,mode:'manual'}}});play(s);
 sign(s,given);play(s);
 const box=(x:GameState)=>need(x.entityBooks?.boxes?.[0]),shown=(x:GameState)=>engine.boxOffices(x).find(o=>o.office===office)?.terms?.rent;
 expect(box(s).history.at(-1)?.rent).toBe(q.rent);
 sign(s,hand);
 expect([shown(s),box(s).terms.rent]).toEqual([q.rent,q.rent*2]);
 expect(boxTermsByHand(s,box(s)).rent).toBe(q.rent);
 const x=survives(s);play(s);play(x);expect(engine.hash(x)).toBe(engine.hash(s));
 expect([box(s).history.at(-1)?.rent,box(s).terms.rent,box(s).own]).toEqual([q.rent,q.rent,q.rent*2]);
 expect(s.changes.map(e=>e.to)).toContain(`Kept by hand: Office ${office} → ${q.capacity} boxes at ${q.rent} cents, 0 released`);
 play(s);const kept=survives(s);
 // A rent no rule had lowered is the player's as it stands: nothing is kept beside it.
 const usual=openTreasury();sign(usual,{treasury:{action:'boxes',month:month(usual),terms:{office,capacity:q.capacity,rent:q.rent,mode:'manual'}}});play(usual);sign(usual,given);play(usual);sign(usual,hand);play(usual);
 expect([box(usual).terms.rent,box(usual).own,usual.changes.some(e=>String(e.to).startsWith('Kept by hand: '))]).toEqual([q.rent,undefined,false]);
 // Once a rule decides again it works on the rent the player had set, and nothing of it is done twice.
 sign(s,given);expect(shown(s)).toBe(q.rent*2);play(s);expect([box(s).history.at(-1)?.rent,box(s).terms.rent,box(s).own]).toEqual([q.rent,q.rent*2,undefined]);
 // The player's next rent is his own: withdrawn, the office is as it was.
 const was=engine.hash(kept);sign(kept,{treasury:{action:'boxes',month:month(kept),terms:{office,capacity:q.capacity,rent:q.rent*3,mode:'manual'}}});
 const back=structuredClone(kept);play(kept);expect([box(kept).history.at(-1)?.rent,box(kept).own]).toEqual([q.rent*3,undefined]);
 expect(engine.withdraw(back,{key:'treasury',action:'boxes',id:office}).ok).toBe(true);expect(engine.hash(back)).toBe(was);
});
