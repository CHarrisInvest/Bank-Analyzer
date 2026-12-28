import {describe,expect,it} from 'vitest';
import {need} from '../bin/company-lines';
import * as brokers from '../bin/brokerage';
import {launchIssuing} from '../bin/issuing';
import * as funds from '../bin/ndfi';
import {marketBench,desk as insurerDesk,last as insurerLast} from '../bin/insurer-market';
import {titleBench,desk as titleDesk,last as titleLast} from '../bin/title-company';
import * as treasury from '../bin/treasury';
import type {DecisionPatch,GameState} from '../src/index';
import type {Desk} from '../src/businesses/service';
import {treasuryConfig} from '@denovo/config';

/**
 * Taken by hand, each term of a business is what the player signed or what was in force, and their own figure of a term they have not
 * signed waits beside it (26 §1; `who-decides.ts`): an order that names one term changes that term and no other, whichever was
 * signed first. Expected figures are the player's own as signed, and those of the last close.
 */
const {engine,play,sign}=treasury,month=(s:GameState)=>s.meta.monthIndex;
const hand:DecisionPatch={modes:{staffing:'manual'}},rule:DecisionPatch={modes:{staffing:'policy'}},head:DecisionPatch={modes:{staffing:'delegated'}};
const deskOf=(s:GameState):Desk=>need(s.entityBooks?.services?.desks[0]),last=(s:GameState)=>need(deskOf(s).history.at(-1));
const said=(s:GameState)=>s.changes.map(x=>String(x.to)).filter(x=>x.startsWith('Kept by hand: '));
/** The same game after a save. */
const same=(s:GameState)=>{const copy=engine.load(engine.save(s));expect(engine.hash(copy)).toBe(engine.hash(s));return copy;};
type Kind='issuing'|'brokerage'|'terms';
interface Line {kind:Kind;s:GameState;own:object;held:object;says:Record<string,string>;signs:[string,unknown][]}
const orderOf=(s:GameState,kind:Kind,terms:object):DecisionPatch=>kind==='terms'?{treasury:{action:'terms',month:month(s),id:1,terms:terms as typeof treasury.terms}}
 :{service:{month:month(s),lines:[{id:1,policy:deskOf(s).policy,[kind]:terms}]}} as DecisionPatch;
const page=(s:GameState,kind:Kind):object=>{const v=engine.familyView(s,1) as unknown as {terms:{issuing?:{policy:object}};brokerage?:{policy:object}};return need(kind==='issuing'?v.terms.issuing?.policy:kind==='brokerage'?v.brokerage?.policy:v.terms);};

/** A month played after a close that shows what `trouble` puts on it. Its books are then put back as they were: a save is checked against them. */
function after(s:GameState,trouble:(h:ReturnType<typeof last>)=>void){const row=last(s),was=structuredClone(row);trouble(row);play(s);Object.assign(row,was);}
/** Each under a department head whose last month was a bad one. */
const LINES:Record<string,()=>Line>={
 'the bank’s own cards':()=>{
  const s=launchIssuing();play(s,3);sign(s,{...head,service:{month:month(s),lines:[{id:1,policy:{...deskOf(s).policy,mode:'delegated',producers:null,pricing:'premium'}}]}});
  after(s,h=>{for(const b of need(h.issuing).books)(b as {chargedOff:number}).chargedOff=b.balance;});
  const own=need(deskOf(s).issuing),held={...own,tier:own.tier-1,review:'cut',spread:own.spread+.02};expect(last(s).issuing?.policy).toEqual(held);
  return {kind:'issuing',s,own,held,says:{tier:`tier ${own.tier-1}`,review:'review cut',spread:`spread ${own.spread+.02}`},signs:[['tier',2],['review','raise'],['spread',.16],['annual',2500]]};
 },
 'a broker':()=>{
  const s=brokers.openBroker();play(s,3);sign(s,orderOf(s,'brokerage',{...need(deskOf(s).brokerage),free:true}));play(s);sign(s,head);after(s,h=>{(need(h.wealth?.broker) as {bankCalls:number}).bankCalls=1;});
  const own=need(deskOf(s).brokerage),held=need(last(s).wealth?.broker).policy;expect(held).toMatchObject({free:false,ltv:.5});expect(own).toMatchObject({free:true});
  return {kind:'brokerage',s,own,held,says:Object.fromEntries((['rate','free','ltv'] as const).filter(k=>own[k]!==held[k]).map(k=>[k,`${k} ${String(held[k])}`])),signs:[['rate',.01],['ltv',.65],['free',true]]};
 },
 'a treasury desk':()=>{
  const s=treasury.launch();play(s,3);sign(s,orderOf(s,'terms',treasury.terms));play(s);sign(s,head);play(s);s.incidents.tail=1;play(s);s.incidents.tail=0;
  return {kind:'terms',s,own:treasury.terms,held:{...treasury.terms,concession:0,fraction:0},says:{concession:'concession 0',fraction:'fraction 0'},signs:[['concession',.1],['fraction',.2],['spread',0]]};
 },
};
describe.each(Object.entries(LINES))('%s',(_,open)=>{
 const {kind,s,own,held,says,signs}=open(),fresh=()=>structuredClone(s);
 const told=(without:string)=>{const left=Object.entries(says).filter(([k])=>k!==without).map(([,x])=>x);return left.length?1:0;};
 it.each(signs)('%s alone is signed, whenever it is',(term,figure)=>{
  // What stands beside: every other term a rule had held.
  const left=Object.fromEntries(Object.keys(says).filter(k=>k!==term).map(k=>[k,(own as Record<string,unknown>)[k]]));
  for(const when of ['before','after','a month on'] as const){
   // The player's own figure already: that is no order.
   if(when==='before'&&(own as Record<string,unknown>)[term]===figure)continue;
   const x=fresh(),order=()=>{sign(x,orderOf(x,kind,{...page(x,kind),[term]:figure}));};
   if(when==='before')order();
   sign(x,hand);
   if(when==='after')order();
   if(when==='a month on'){play(x);expect(deskOf(x)[kind]).toEqual(held);order();}
   expect(page(x,kind)).toEqual({...held,[term]:figure});
   const copy=same(x);for(const y of [x,copy])play(y);expect(engine.hash(copy)).toBe(engine.hash(x));
   expect([when,deskOf(x)[kind],deskOf(x).own?.[kind]]).toEqual([when,{...held,[term]:figure},left]);
   // Named with the month it was kept in: those terms, and never the one signed.
   if(when!=='a month on'){expect(said(x)).toHaveLength(told(term));const terms=said(x).join().replace('Kept by hand: ','').split(', ');expect(terms.sort()).toEqual(Object.entries(says).filter(([k])=>k!==term).map(([,t])=>t).sort());}
   // Given to a rule again, it works on what the player had set, and on what was signed.
   play(x);sign(x,rule);expect(page(x,kind)).toEqual({...own,[term]:figure});play(x);same(x);
   expect([deskOf(x)[kind],deskOf(x).own]).toEqual([{...own,[term]:figure},undefined]);
  }
 });
 it('an order of one term withdrawn leaves all as it was',()=>{
  const x=fresh();sign(x,hand);const before=engine.hash(x),[term,figure]=need(signs[0]);
  sign(x,orderOf(x,kind,{...page(x,kind),[term]:figure}));expect(engine.withdraw(x,kind==='terms'?{key:'treasury',action:'terms',id:1}:{key:'service',action:'order',id:1}).ok).toBe(true);
  expect(engine.hash(x)).toBe(before);play(x);expect(deskOf(x)[kind]).toEqual(held);
 });
 it('what is forecast by hand is what is in force',()=>{
  const x=fresh(),y=fresh(),z=fresh();for(const g of [x,y,z])sign(g,hand);
  sign(y,orderOf(y,kind,held));sign(z,orderOf(z,kind,own));
  const [a,b,c]=[x,y,z].map(g=>engine.forecast(g,{months:6}));
  expect(a).toEqual(b);expect(a).not.toEqual(c);
 });
});

it('without sweeps there is no share of them to keep',()=>{
 const {s,own}=need(LINES['a treasury desk'])();
 for(const first of [true,false]){
  const x=structuredClone(s),order=()=>{sign(x,orderOf(x,'terms',{...page(x,'terms'),sweep:'none',fraction:0}));};
  if(first)order();sign(x,hand);if(!first)order();same(x);play(x);expect(deskOf(x).own).toEqual({terms:{concession:treasury.terms.concession}});
  sign(x,rule);same(x);play(x);expect(deskOf(x).terms).toEqual({...own,sweep:'none',fraction:0});same(x);
 }
 // A month after it was taken by hand, with the player's own share still beside it.
 const x=structuredClone(s);sign(x,hand);play(x);sign(x,orderOf(x,'terms',{...page(x,'terms'),sweep:'none',fraction:0}));same(x);play(x);expect(deskOf(x).own).toEqual({terms:{concession:treasury.terms.concession}});
});

describe('the pace and the posture of a desk its policy holds',()=>{
 /** Two closes in trouble, and a bank that runs its functions lean. */
 const s=funds.opening(),e=funds.engine;funds.sign(s,rule);funds.play(s,4);
 const own=structuredClone(deskOf(s).policy),blocked=()=>{(last(s).ndfi as {blocked?:unknown}).blocked=1;};
 blocked();funds.play(s);(need(s.decisions) as {staffingLean:boolean}).staffingLean=true;
 const form=(x:GameState,change:object):DecisionPatch=>({service:{month:month(x),lines:[{id:1,policy:{...deskOf(x).policy,...change}}]}});
 const held={growth:0,posture:'lean'},mine={growth:own.growth,posture:'standard'};
 it.each([['price',{pricing:'premium'},mine,held],['pace',{growth:7},{posture:'standard'},{...held,growth:7}],['posture',{posture:'generous'},{growth:own.growth},{...held,posture:'generous'}],
  ['a lean posture the player signs',{posture:'lean'},{growth:own.growth},held]] as const)('an order for its %s, before or after staffing is taken by hand, names that alone',(what,change,left,runs)=>{
  for(const first of [true,false]){
   // By hand it is lean already: to say so is no order.
   if(!first&&what==='a lean posture the player signs')continue;
   const x=structuredClone(s);if(first)funds.sign(x,form(x,change));funds.sign(x,hand);if(!first)funds.sign(x,form(x,change));
   expect(deskOf(x).policy).toMatchObject({...runs,...change});
   // Given away and taken back again in the month, it is as it was.
   const by=e.hash(x);funds.sign(x,rule);expect(deskOf(x).policy).toEqual({...own,...change});funds.sign(x,hand);expect(deskOf(x).policy).toMatchObject({...runs,...change});if(!first)expect(e.hash(x)).toBe(by);
   e.advance(x,{target:{months:1},stopOn:[]});
   expect(deskOf(x)).toMatchObject({policy:{...runs,...change},own:{policy:left}});expect(deskOf(x).own).toEqual({policy:left});
   expect(said(x)).toEqual(['Kept by hand: '+[...('growth' in left?['growth 0']:[]),...('posture' in left?['posture lean']:[])].join(', ')]);
   funds.sign(x,rule);expect(deskOf(x).policy).toEqual({...own,...change});
  }
 });
 it('an order of another term by hand, and a second withdrawn, leave them where they were',()=>{
  // Of a bank that runs lean alone: a withdrawal is checked as a save is.
  const x=funds.opening();funds.sign(x,rule);funds.play(x,4);(need(x.decisions) as {staffingLean:boolean}).staffingLean=true;
  const mine={posture:'standard'};funds.sign(x,hand);e.advance(x,{target:{months:1},stopOn:[]});
  const before=e.hash(x);funds.sign(x,form(x,{maximum:own.maximum-1}));const back=structuredClone(x);
  e.advance(x,{target:{months:1},stopOn:[]});expect(deskOf(x).own).toEqual({policy:mine});
  expect(e.withdraw(back,{key:'service',action:'order',id:1}).ok).toBe(true);expect(e.hash(back)).toBe(before);
  // Signed, given to a policy and withdrawn, it is as if the policy had been given it alone.
  const only=structuredClone(back);funds.sign(only,rule);funds.sign(back,form(back,{maximum:own.maximum-1}));funds.sign(back,rule);expect(deskOf(back).policy).toEqual({...own,maximum:own.maximum-1});
  expect(e.withdraw(back,{key:'service',action:'order',id:1}).ok).toBe(true);expect(e.hash(back)).toBe(e.hash(only));expect(deskOf(back).policy).toEqual(own);
 });
 it('nothing of the player’s waits beside a business that is closing',()=>{
  const x=structuredClone(s);delete (last(x).ndfi as {blocked?:unknown}).blocked;funds.sign(x,hand);e.advance(x,{target:{months:1},stopOn:[]});expect(deskOf(x).own).toBeDefined();
  funds.sign(x,{business:{action:'runoff',month:month(x),id:1}});e.advance(x,{target:{months:2},stopOn:[]});expect(deskOf(x).exit).toBeDefined();expect(deskOf(x).own).toBeUndefined();
 });
});

it('a save whose desk keeps terms of a kind it does not have, or no rule holds, is refused',()=>{
 const {s}=need(LINES['the bank’s own cards'])();sign(s,hand);play(s);same(s);expect(deskOf(s).own).toBeDefined();
 for(const own of [{terms:{concession:0}},{brokerage:{rate:.01}},{issuing:{}},{},{issuing:{annual:0}},{issuing:{spread:9}},{policy:{producers:3}},{policy:{growth:-1}}]){
  const bad=structuredClone(s);(deskOf(bad) as {own?:object}).own=own;expect(()=>engine.load(engine.save(bad)),JSON.stringify(own)).toThrow();
 }
 const t=need(LINES['a treasury desk'])().s;sign(t,hand);play(t);sign(t,orderOf(t,'terms',{...page(t,'terms'),sweep:'none',fraction:0}));play(t);
 (deskOf(t) as {own?:object}).own={terms:{fraction:.4}};expect(()=>engine.load(engine.save(t))).toThrow();
});

it('safe boxes: a number of them signed by hand leaves the rent beside it, and a rent in the save is checked',()=>{
 const q=treasuryConfig.boxes;
 for(const when of ['before','after','a month on'] as const){
  const s=treasury.openTreasury(),office=need(s.premises.offices[0]).id,box=()=>need(s.entityBooks?.boxes?.[0]),shown=()=>engine.boxOffices(s).find(o=>o.office===office)?.terms;
  sign(s,{treasury:{action:'boxes',month:month(s),terms:{office,capacity:q.capacity,rent:q.rent*2,mode:'manual'}}});play(s);sign(s,head);play(s);
  const order=()=>{sign(s,{treasury:{action:'boxes',month:month(s),terms:{...need(shown()),capacity:q.capacity-10}}});};
  if(when==='before')order();sign(s,hand);if(when==='after')order();if(when==='a month on'){play(s);order();}
  expect(shown()).toMatchObject({rent:q.rent,capacity:q.capacity-10});same(s);play(s);
  expect([when,box().terms,box().own]).toEqual([when,{office,capacity:q.capacity-10,rent:q.rent,mode:'manual'},q.rent*2]);
  if(when!=='a month on')expect(said(s)).toEqual([`Kept by hand: rent ${q.rent}`]);
  same(s);for(const own of [q.rent,q.rent-1,-5,1.5]){const bad=structuredClone(s);need(bad.entityBooks?.boxes?.[0]).own=own;expect(()=>engine.load(engine.save(bad))).toThrow();}
  // Given to a rule by an order of their own, they have the rent it says, as their page shows it.
  const alone=structuredClone(s);sign(alone,{treasury:{action:'boxes',month:month(alone),terms:{...need(shown()),mode:'policy'}}});same(alone);play(alone);expect(need(alone.entityBooks?.boxes?.[0])).toMatchObject({terms:{rent:q.rent,mode:'policy'}});expect(need(alone.entityBooks?.boxes?.[0]).own).toBeUndefined();
  sign(s,head);play(s);expect([box().terms.rent,box().own]).toEqual([q.rent*2,undefined]);
 }
});

describe('a title company',()=>{
 const b=titleBench(),s=b.working();b.sign(s,b.policy(s,{mode:'manual',price:'discount',review:true,closers:3}));b.play(s);
 b.sign(s,rule);b.play(s,4);
 // Four months at a loss: a step dearer, and one closer for the few files there are.
 it('is charged a step more, with fewer closers, once however often staffing changes hands',()=>{
  const x=structuredClone(s);
  for(let k=0;k<3;k++){
   expect([titleLast(x).price,titleLast(x).seats,titleDesk(x).policy]).toEqual(['standard',1,{mode:'policy',review:true,price:'discount',closers:3,share:1}]);
   b.sign(x,hand);b.play(x);expect(titleDesk(x).policy).toEqual({mode:'manual',review:true,price:'standard',closers:1,share:1});
   expect(titleLast(x)).toMatchObject({price:'standard',own:{price:'discount',closers:3}});expect(said(x)).toEqual(['Kept by hand: price standard, closers 1']);
   // Told in that month alone.
   b.play(x);expect(said(x)).toEqual([]);expect(titleLast(x).own).toEqual({price:'discount',closers:3});b.engine.load(b.engine.save(x));b.sign(x,rule);b.play(x,3);b.engine.load(b.engine.save(x));
  }
 });
 it.each([['price','premium'],['price','standard'],['closers',2],['share',.5]] as const)('%s alone is signed (%s), whenever it is',(term,figure)=>{
  for(const when of ['before','after','a month on'] as const){
   const x=structuredClone(s);if(when!=='before'&&figure==='standard')continue;
   if(when==='before')b.sign(x,b.policy(x,{[term]:figure}));
   b.sign(x,hand);if(when==='a month on')b.play(x);if(when!=='before')b.sign(x,b.policy(x,{[term]:figure}));
   const left=Object.fromEntries(Object.entries({price:'discount',closers:3}).filter(([k])=>k!==term));
   b.play(x);b.engine.load(b.engine.save(x));
   expect([when,titleLast(x).policy,titleLast(x).own]).toEqual([when,{mode:'manual',review:true,price:'standard',closers:1,share:1,[term]:figure},left]);
   b.sign(x,rule);expect(titleDesk(x).policy).toEqual({mode:'policy',review:true,price:'discount',closers:3,share:1,[term]:figure});b.play(x);expect(titleLast(x).own).toBeUndefined();b.engine.load(b.engine.save(x));
  }
 });
 it('refuses a save that has it keep other terms than the player had set',()=>{
  const x=structuredClone(s);b.sign(x,hand);b.play(x,2);b.engine.load(b.engine.save(x));
  for(const own of [undefined,{},{price:'premium',closers:3},{price:'discount'},{share:.5}]){const bad=structuredClone(x);(titleLast(bad) as {own?:object|undefined}).own=own;expect(()=>b.engine.load(b.engine.save(bad)),JSON.stringify(own)).toThrow();}
 });
});

describe('an insurer',()=>{
 const b=marketBench(),s=b.writer(undefined,undefined,{price:'discount'}),fund=(x:GameState)=>{sign2(x,b.fund(x,'capitalize',300000000));},sign2=(x:GameState,p:DecisionPatch)=>{expect(b.engine.submitDecisions(x,p).issues).toEqual([]);};
 // Until claims and commissions take too much of a year's premium, and its policy charges a step more.
 sign2(s,rule);for(let k=0;k<30&&insurerLast(s).work?.price!=='standard';k++){if(k%4===0)fund(s);b.play(s);}
 it('goes on at the dearer price by hand, and each round starts from the player’s own',()=>{
  const x=structuredClone(s),own=insurerDesk(x).policy;expect([insurerLast(x).work?.price,own.writing?.price]).toEqual(['standard','discount']);
  for(let k=0;k<3;k++){
   b.sign(x,hand);b.play(x);expect(insurerDesk(x).policy).toMatchObject({mode:'manual',writing:{price:'standard'}});expect(insurerLast(x)).toMatchObject({own:{'writing.price':'discount'},work:{price:'standard'}});
   expect(said(x)).toEqual(['Kept by hand: writing.price standard']);b.engine.load(b.engine.save(x));
   b.sign(x,rule);b.play(x);expect(insurerDesk(x).policy).toEqual(own);expect(insurerLast(x).own).toBeUndefined();
  }
 });
 it('an order of its bound leaves the price beside it, whenever it is signed; one of its price does not',()=>{
  for(const when of ['before','after'] as const)for(const [change,left] of [[{premium:2000000000},{'writing.price':'discount'}],[{price:'premium'},undefined]] as const){
   const x=structuredClone(s),order=()=>{const {policy}=insurerDesk(x);b.sign(x,b.policy(x,{writing:{...need(policy.writing),...change}}));};
   if(when==='before')order();b.sign(x,hand);if(when==='after')order();b.play(x);b.engine.load(b.engine.save(x));
   expect([when,insurerLast(x).policy.writing,insurerLast(x).own]).toEqual([when,{...need(insurerLast(s).policy.writing),price:'standard',...change},left]);
  }
  const bad=structuredClone(s);b.sign(bad,hand);b.play(bad);(insurerLast(bad) as {own?:object}).own={'writing.price':'premium'};expect(()=>b.engine.load(b.engine.save(bad))).toThrow();
 });
});
