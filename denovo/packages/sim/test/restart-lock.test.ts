import {bankConfig,type BusinessTerms} from '@denovo/config';
import {describe,expect,it} from 'vitest';
import type {GameState} from '../src/index';
import {recheck,step,submitBusiness} from '../src/businesses/lifecycle';
import {exposure} from '../src/businesses/powers';
import {deskAt} from '../src/businesses/companies';
import {companyBench,lineOf,need} from '../bin/company-lines';
import {ADDONS,COMPANIES,DESKS,SAME,withAddons,type Open} from '../bin/every-line';

/** A restart that is signed is a restart (Stage 34, C1): whatever the lock would block it for refuses it as it is signed, on every line of the catalog. */
const b=companyBench();
it('leaves no line of the catalog out',()=>{
 expect([...Object.keys(DESKS),...Object.keys(SAME),...Object.keys(ADDONS),...COMPANIES].sort()).toEqual(bankConfig.authority.profiles.map(p=>p.id).sort());
 for(const x of Object.values(SAME))expect(DESKS[x]).toBeDefined();
});
/** Runs out whatever the line's terms or its desk say it has until a date. */
function lapse(s:GameState,id:number){
 const c=need(s.businesses.cases.find(x=>x.id===id)),month=s.meta.monthIndex;let n=0;
 const end=(x:object)=>{for(const [k,v] of Object.entries(x))if(k==='expires'&&typeof v==='number'){(x as {expires:number}).expires=month;n++;}else if(v&&typeof v==='object'&&!Array.isArray(v)&&!ArrayBuffer.isView(v))end(v as object);};
 c.terms=structuredClone(c.terms) as BusinessTerms;end(c.terms);
 const d=deskAt(s.entityBooks,id) as {expires?:number;history?:{merchant?:{carry:{expires:number}}}[]}|undefined;
 if(d?.expires!==undefined){d.expires=month;n++;}
 const carry=d?.history?.at(-1)?.merchant?.carry;if(carry){carry.expires=month;n++;}
 return n;
}
const CAUSES:Record<string,(s:GameState,id:number)=>unknown>={
 'weak controls':s=>s.compliance.strength.fill(.3),
 'an agreement that has run out':lapse,
 'a bank short of capital':s=>{s.bank.capital={...need(s.bank.capital),wellCapitalized:false,category:'undercapitalized'};},
 'poor ratings':s=>{s.supervision.ratings.fill(4);s.cra.ratings[0]=4;},
 'an outage':s=>{s.incidents.tail=1;},
 'the core’s provider down':s=>{const now=s.meta.monthIndex;s.shocks={struck:[],suppliers:[{name:'Core provider 1',month:now-1,until:now+2,cost:0}]};},
 'nobody at work':(s,id)=>{const d=s.entityBooks?.services?.desks.find(x=>x.id===id);if(d)d.team.producers=0;},
};
/** Signs a restart and locks the month, and says how each went. */
function restart({s,engine}:Open,id:number){
 const {catalog:c,regional}=engine,c0=()=>need(s.businesses.cases.find(x=>x.id===id));
 const refused=submitBusiness(c,regional,s,{id,month:s.meta.monthIndex,action:'restart'});
 if(refused)return 'refused';
 step(c,regional,s,null);
 if(c0().status!=='effective')return 'signed and blocked';
 recheck(c,regional,s);
 return c0().status==='effective'?'restarted':'signed and stopped again';
}
/** The line stopped for something that has been put right since. */
function stopped(o:Open,id:number):Open{const s=structuredClone(o.s);need(s.businesses.cases.find(x=>x.id===id)).status='suspended';s.incidents.tail=0;s.compliance.strength.fill(.95);return {s,engine:o.engine};}
const refusals:Record<string,string[]>={};
function everyCause(name:string,o:Open,id:number){
 expect(restart(stopped(o,id),id),'with nothing in its way').toBe('restarted');
 for(const [cause,strike] of Object.entries(CAUSES)){
  const x=stopped(o,id);strike(x.s,id);
  const how=restart(x,id);
  expect(['refused','restarted'],`${name}, ${cause}: ${how}`).toContain(how);
  if(how==='refused')(refusals[cause]??=[]).push(name);
 }
}
describe('what the lock would block a restart for refuses it as it is signed',()=>{
 it.each(Object.keys(DESKS))('%s',async name=>{
  const o=await need(DESKS[name])(),{id}=need(o.s.businesses.cases.findLast(x=>x.terms.line===name)??o.s.businesses.cases.at(-1));
  everyCause(name,o,id);
 },60_000);
 const start=b.engine.save(b.opening());
 it.each(COMPANIES)('%s',name=>{
  const s=b.engine.load(start),id=need(b.authorize(s,lineOf(name))[0]);b.form(s,id);b.open(s,id);b.play(s);
  everyCause(name,{s,engine:b.engine},id);
 });
 describe.each(Object.keys(withAddons))('part of the desk of %s',desk=>{
  const lines=Object.keys(ADDONS).filter(x=>desk==='trust'?ADDONS[x]!=='treasury':ADDONS[x]===desk),game=withAddons[desk]?.();
  it.each(lines)('%s',async name=>{
   const o=await need(game),at=(line:string)=>need(o.s.businesses.cases.find(x=>x.terms.line===line)).id,id=at(name);
   for(const x of o.s.businesses.cases)expect(x.status,x.terms.line).toBe('effective');
   everyCause(name,o,id);
   // What is about to stop the desk itself, by the month's lock: its own agreement, its own cause, an order for it.
   for(const host of new Set([need(ADDONS[name]),desk])){
    if(desk==='trust'){const x=stopped(o,id);lapse(x.s,at('trust'));expect(restart(x,id),'the engagement of the department ends').toBe('refused');}
    const {s,engine}=stopped(o,id),month=s.meta.monthIndex,act=(who:number,action:'restart'|'runoff')=>({business:{id:who,month,action}});
    const other=structuredClone(s);
    expect(engine.submitDecisions(s,act(at(host),'runoff')).ok).toBe(true);expect(engine.submitDecisions(s,act(id,'restart')).ok,host+' told to close').toBe(false);
    expect(engine.submitDecisions(other,act(id,'restart')).ok).toBe(true);expect(engine.submitDecisions(other,act(at(host),'runoff')).ok,host+' told to close after').toBe(false);
   }
  },60_000);
 });
 it('each cause refuses some line, and an agreement every line that signs one',()=>{
  for(const cause of Object.keys(CAUSES))expect(refusals[cause]?.length,cause).toBeGreaterThan(0);
  for(const name of ['agentCards','ownCards','ria','advisory','brokerDealer','privateBanking','trust'])expect(refusals['an agreement that has run out'],name).toContain(name);
  expect(refusals['weak controls']).toContain('trust');
 });
});
it('a broker-dealer whose costs ate its net capital starts again once its owner has brought it, and goes on',()=>{
 const s=b.opening(),id=need(b.authorize(s,lineOf('brokerDealer'))[0]);
 b.form(s,id,bankConfig.dealer.minimum+exposure(b.caseOf(s,id).terms.route)+1_000_000);b.open(s,id);b.play(s);
 while(b.caseOf(s,id).status==='effective')b.play(s);
 expect(b.allowed(s,b.act(s,'restart',id))).toBe(false);
 b.sign(s,b.batch(s,[id,'capitalize',100_000_000]));b.play(s);
 b.sign(s,b.act(s,'restart',id));b.play(s);
 expect(b.caseOf(s,id).status).toBe('effective');b.play(s,2);expect(b.caseOf(s,id).status).toBe('effective');
 b.engine.load(b.engine.save(s));
});
