import {describe,expect,it} from 'vitest';
import {DESKS} from '../bin/every-line';
import {need} from '../bin/company-lines';
import * as brokers from '../bin/brokerage';
import * as treasury from '../bin/treasury';
import type {DecisionPatch,createEngine,GameState} from '../src/index';
import type {Desk} from '../src/businesses/service';

/**
 * Staffing given to a rule and taken back moves no term of a service desk by itself, however often. By hand a desk goes on with what
 * was in force, and a rule works again inside the terms the player had signed: a dearer price, a lower tier or a stop is never put
 * on twice (26 §1). And what a page says to do about a desk its rule holds is done as told, and works.
 */
type Engine=ReturnType<typeof createEngine>;
const month=(s:GameState)=>s.meta.monthIndex;
const sign=(engine:Engine,s:GameState,patch:DecisionPatch)=>{expect(engine.submitDecisions(s,patch).issues).toEqual([]);};
const play=(engine:Engine,s:GameState,months=1)=>engine.advance(s,{target:{months},stopOn:[]});
const deskOf=(s:GameState):Desk=>need(s.entityBooks?.services?.desks[0]),last=(s:GameState)=>need(deskOf(s).history.at(-1));
/** What the player has set: every term but who decides. */
const set=(s:GameState)=>{const {policy,terms,issuing,brokerage}=deskOf(s);return structuredClone({policy:{...policy,mode:null},terms,issuing,brokerage});};
/** What the clients were charged and offered in the month closed. */
const ran=(s:GameState)=>{const h=last(s);return {terms:h.terms,issuing:h.issuing?.policy,brokerage:h.wealth?.broker?.policy};};
/** What the last close would show in trouble, on the lines whose rule then cuts its clients' terms or stops. */
const TROUBLE:Record<string,(s:GameState)=>void>={
 treasury:s=>{s.incidents.tail=1;},ownCards:s=>{for(const b of need(last(s).issuing).books)(b as {chargedOff:number}).chargedOff=b.balance;},
 fund_finance:s=>{(last(s).ndfi as {blocked?:unknown}).blocked=1;},abl:s=>{(last(s).abl as {blocked?:unknown}).blocked=1;},
 warehouse_lending:s=>{(last(s).warehouse as {pending?:unknown}).pending=1;},correspondent_banking:s=>{(last(s).interbank as {impaired?:unknown}).impaired=1;},
 brokerDealer:s=>{(need(last(s).wealth?.broker) as {bankCalls:number}).bankCalls=1;},
};
const OPEN:Record<string,()=>Promise<{s:GameState;engine:Engine}>>={...DESKS,brokerDealer:async()=>({s:brokers.openBroker(),engine:treasury.engine})};
const SERVICE=['treasury','agentCards','ownCards','merchant','baas_sponsor','fund_finance','abl','warehouse_lending','correspondent_banking','privateBanking','protection','trust','brokerDealer'];

describe.each(SERVICE)('%s',line=>{
 it('six times to a rule and back: no term moves, in good months and bad',async()=>{
  const {s,engine}=await need(OPEN[line])();play(engine,s,3);
  if(line==='treasury')sign(engine,s,{treasury:{action:'terms',month:month(s),id:deskOf(s).id,terms:treasury.terms}});
  sign(engine,s,{service:{month:month(s),lines:[{id:deskOf(s).id,policy:{...deskOf(s).policy,mode:'manual',producers:null,pricing:'premium'}}]}});play(engine,s);
  const own=set(s);let held=0;
  for(let k=0;k<6;k++){
   sign(engine,s,{modes:{staffing:k%2?'policy':'delegated'}});
   const bad=k%3!==2&&!!TROUBLE[line],row=last(s),was=structuredClone(row);
   if(bad)need(TROUBLE[line])(s);
   play(engine,s);if(line==='treasury')s.incidents.tail=0;
   expect(set(s)).toEqual(own);expect(deskOf(s).own).toBeUndefined();
   const offered=ran(s),stopped=bad&&!last(s).growth;
   sign(engine,s,{modes:{staffing:'manual'}});play(engine,s);
   // The books of that close as they were: a save is checked against them.
   Object.assign(row,was);
   expect(ran(s)).toEqual(offered);
   if(stopped)expect(last(s).growth).toBe(0);
   if(deskOf(s).own){held++;expect(s.changes.filter(x=>x.mode==='manual'&&String(x.to).startsWith('Kept by hand: '))).toHaveLength(Object.keys(need(deskOf(s).own)).length);}
   const copy=engine.load(engine.save(s));expect(engine.hash(copy)).toBe(engine.hash(s));play(engine,s);play(engine,copy);
   expect(ran(s)).toEqual(offered);expect(engine.hash(copy)).toBe(engine.hash(s));
   expect(s.changes.some(x=>String(x.to).startsWith('Kept by hand: '))).toBe(false);
  }
  // Trust and wealth desks may stand still of themselves: their customers leave.
  if(line in TROUBLE)expect(held).toBeGreaterThan(0);
  sign(engine,s,{modes:{staffing:'policy'}});play(engine,s);expect(set(s)).toEqual(own);
 });
});

/** The page of a desk its rule holds: "Set by hand among its terms, it may", "or take the business by hand among its terms". Done with the figures the form fills in. */
it.each([
 ['fund_finance','policy','behind',(s:GameState)=>{(last(s).ndfi as {late?:unknown}).late=1;}],['fund_finance','policy','draw',need(TROUBLE['fund_finance'])],
 ['abl','policy','behind',(s:GameState)=>{(last(s).abl as {late?:unknown}).late=1;}],['abl','policy','draw',need(TROUBLE['abl'])],
 ['warehouse_lending','policy','draw',need(TROUBLE['warehouse_lending'])],['correspondent_banking','policy',null,need(TROUBLE['correspondent_banking'])],
 ['protection','delegated','head',(s:GameState)=>{(last(s).agency as unknown as {complaints:number}).complaints=1;}],
] as const)('%s under %s, held (%s): taken by hand as its page says, it takes on more',async(line,mode,hold,trouble)=>{
 const {s,engine}=await need(OPEN[line])();
 sign(engine,s,{modes:{staffing:mode}});play(engine,s,4);
 // Two closes in trouble: the form is filled in after the first the rule has stood still in.
 trouble(s);play(engine,s);trouble(s);
 const row=()=>need(engine.deskTerms(s).find(d=>d.id===deskOf(s).id)?.service),pace=deskOf(s).policy.growth;
 expect(last(s).room).toBe(0);if(hold)expect(engine.businesses(s).cases[0]?.standing.holds).toEqual([hold]);
 const asked=row().handed.manual;expect(asked).toMatchObject({mode:'manual',growth:pace});
 sign(engine,s,{service:{month:month(s),lines:[{id:deskOf(s).id,policy:asked}]}});
 play(engine,s);expect(last(s).room).toBeGreaterThan(0);
});
