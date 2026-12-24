import {beforeAll,describe,expect,it} from 'vitest';
import {insurerConfig as q} from '@denovo/config';
import type {DecisionPatch,GameState} from '../src/index';
import {consensusPath} from '../src/macro/outlook';
import {desk,last,liftout,line,partner,terms} from '../bin/insurer';
import {agencyDesk,marketBench,need,work} from '../bin/insurer-market';
import {exposure} from '../src/businesses/powers';
import {invalidInsurers} from '../src/businesses/insurer';
import {estimate} from '../src/businesses/insurer-book';
import {followers} from '../src/businesses/insurer-policies';

const b=marketBench(),{engine,play,sign,c}=b,month=(s:GameState)=>s.meta.monthIndex;
/** A company with policies of its own, and an agency that places half of its new ones there. */
let full:Uint8Array;
beforeAll(()=>{const s=b.withAgency(b.writer());sign(s,b.appoint(s,.5));play(s,6);full=engine.save(s);},60000);
const fresh=()=>engine.load(full);
function twins(s:GameState,months=1){
 const copy=engine.load(engine.save(s)),before=engine.hash(s);
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(engine.forecast(s,{months:2}));
 expect(engine.hash(s)).toBe(before);
 play(s,months);play(copy,months);
 expect(engine.hash(copy)).toBe(engine.hash(s));
}

describe('orders in pairs (E8)',()=>{
 const own:Record<string,(s:GameState)=>DecisionPatch>={bounds:s=>b.bounds(s,{premium:work(s).force},{mode:'manual'}),appoint:s=>b.appoint(s,.8),end:s=>b.appoint(s,0)};
 const agent=(s:GameState)=>agencyDesk(s).id;
 const others:Record<string,(s:GameState)=>DecisionPatch>={
  runoff:s=>b.act(s,'runoff'),convert:s=>({business:{id:line(s,1).id,month:month(s),action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}}),
  'an offer for sale':s=>({business:{id:1,month:month(s),action:'offer',share:.5,askingCents:500000000}}),
  capitalize:s=>b.fund(s,'capitalize',100000000,1),advance:s=>b.fund(s,'advance',50000000,1),
  'its agency’s runoff':s=>b.act(s,'runoff',agent(s)),'its agency’s conversion':s=>({business:{id:agent(s),month:month(s),action:'convert',counterparty:'lead',bankShare:.6,setupCents:1000000}}),'its agency’s capital':s=>b.fund(s,'capitalize',10000000,agent(s)),
 };
 for(const [mine,order] of Object.entries(own))for(const turn of [0,1])it('takes '+mine+(turn?' after':' before')+' every other order of the company or its agency, and plays on alike',()=>{
  for(const [name,other] of Object.entries(others)){
   const s=fresh(),signed=(turn?[other,order]:[order,other]).map(o=>engine.submitDecisions(s,o(s)).ok);
   const refused=turn&&(name==='runoff'||name==='convert'||mine==='appoint'&&name.startsWith('its agency’s')&&!name.endsWith('capital'));
   expect([name,turn,...signed]).toEqual([name,turn,true,!refused]);
   twins(s,2);
  }
 });
});

describe('saves (E8)',()=>{
 it('refuses any figure of a month’s policies and claims that has been changed',()=>{
  const at=(s:GameState,back:number)=>need(desk(s).history.at(-back)?.work) as unknown as Record<string,unknown>;
  const bump=(v:unknown):unknown=>typeof v==='number'?v+1:typeof v==='string'?v+'x':Array.isArray(v)?[bump(v[0]),...v.slice(1)]:v;
  const spoiled:string[]=[];
  const base=fresh();
  expect(invalidInsurers(c,base,false,false)).toBe(false);
  for(const back of [1,4])for(const [key,value] of Object.entries(at(base,back))){
   const inner=value&&typeof value==='object'&&!Array.isArray(value)?Object.keys(value):[''];
   for(const k of inner){
    const s=structuredClone(base),w=at(s,back);
    w[key]=k?{...value as object,[k]:bump((value as Record<string,unknown>)[k])}:bump(value);
    if(!invalidInsurers(c,s,false,false))spoiled.push(back+' '+key+'.'+k);
   }
  }
  expect(spoiled).toEqual([]);
 });
 it('refuses a register, a claim or a county that the months do not add up to, and an appointment nobody signed',()=>{
  const book=(s:GameState)=>need(desk(s).book);
  const changes:((s:GameState)=>void)[]=[
   s=>{need(book(s).outside[0]).premium++;},s=>{need(book(s).outside[0]).unearned--;},s=>{need(book(s).outside[1]).base++;},s=>{need(book(s).agency[0]).month--;},s=>{book(s).outside.pop();},
   s=>{need(book(s).accidents[0]).ultimate+=1000;},s=>{need(book(s).accidents[0]).booked++;},s=>{need(book(s).accidents[0]).paid--;},s=>{book(s).accidents.shift();},s=>{need(book(s).accidents.find(a=>a.line==='property')).line='casualty';},
   s=>{book(s).own[0]=Number(book(s).own[0])+1;},s=>{book(s).own[0]=Number(book(s).pool[0])+1;book(s).own[1]=0;},s=>{book(s).pool[0]=Number(book(s).pool[0])*1.01;},s=>{book(s).counties[1]=2;},s=>{book(s).rate*=2;},
   s=>{delete desk(s).book;},s=>{delete desk(s).appointment;},s=>{desk(s).appointment={agency:agencyDesk(s).id,share:.6};},s=>{desk(s).moves=1;},
   s=>{desk(s).pending={id:1,month:month(s),appointment:{agency:9,share:.5}};},s=>{last(s).stock++;},s=>{last(s).queue++;},s=>{delete last(s).work;},s=>{delete need(desk(s).history.findLast(h=>h.order?.appointment)).order;},
   s=>{need(agencyDesk(s).history.at(-1)?.agency?.company).billed++;},s=>{need(agencyDesk(s).history.at(-1)?.agency?.inputs.company).share=.4;},
  ];
  const base=fresh();
  for(const f of changes){const s=structuredClone(base);f(s);expect(()=>engine.load(engine.save(s)),f.toString()).toThrow();}
 });
 it('gives the worker the same after years, in a packet that does not grow, and keeps the save small',()=>{
  const s=fresh();
  play(s,14);
  const size=()=>engine.forecastPacket(s).length,early=size();
  play(s,30);
  expect(size()/early).toBeLessThan(1.4);
  twins(s);
  // The register of policies and claims is as long as their lives, not as the company's.
  const book=need(desk(s).book);
  expect(book.outside.length+book.agency.length).toBeLessThanOrEqual(24);expect(book.accidents.length).toBeLessThanOrEqual(48);
 });
});

describe('projections (E6, E7)',()=>{
 it('takes the claims to be expected, and the open ones at what is reserved: it knows no more than the company',()=>{
  const s=fresh(),seen=need(need(engine.forecast(s,{months:3}).businesses.at(-1)).find(x=>x.id===1)?.insurer).work,before=engine.hash(s);
  expect(need(seen).developed).toEqual([0,0]);
  const ratio=q.claims,{mix}=q.policies,w=need(seen);
  expect(w.incurred).toEqual([Math.round(w.covered*mix.property*ratio.property.ratio),Math.round(w.covered*mix.casualty*ratio.casualty.ratio)]);
  // Whatever the open claims will really come to, the projection is the same: here they come to what is reserved for them.
  const other=fresh(),open=need(desk(other).book).accidents;
  expect(open.some(a=>a.ultimate!==estimate(c.config,a,month(other)-1))).toBe(true);
  for(const a of open)a.ultimate=a.booked=estimate(c.config,a,month(other)-1);
  expect(engine.forecast(other,{months:3})).toEqual(engine.forecast(s,{months:3}));
  expect(engine.hash(s)).toBe(before);
 });
 it('draws nothing in a replay of a given economy, where open claims still end at what they come to',()=>{
  const s=fresh(),path=consensusPath(need(s.macro).outlook);
  engine.playAlong(s,path,3);
  expect(work(s).luck).toEqual([1,1]);expect(work(s).error).toEqual([1,1]);
  expect(work(s).developed.some(x=>x!==0)).toBe(true);
  engine.load(engine.save(s));
 });
 it('previews what a bound or an appointment would do on copies',()=>{
  const s=fresh(),before=engine.hash(s),end=(o:DecisionPatch)=>need(need(need(engine.previewInsurer(s,need(o.insurer),{months:6}).forecast).businesses.at(-1)).find(x=>x.id===1)?.insurer?.work);
  expect(end(b.bounds(s,{premium:0})).won).toBe(0);
  expect(end(b.appoint(s,1)).placed).toBeGreaterThan(1.9*end(b.policy(s,{margin:3})).placed);
  expect(engine.hash(s)).toBe(before);
 });
});

describe('other ways in (E3)',()=>{
 it('brings a hired team’s customers over a year out of other companies’, unless their old company wins',()=>{
  // 400 policies less a fifth, at $2,000, a twelfth a month.
  const t=(moves:number,m:number)=>followers(c,{hire:10,moves},liftout,'standard',m);
  expect([t(1,9),t(1,10),t(1,21),t(1,22),t(0,10)].map(Math.round)).toEqual([0,5333333,5333333,0,0]);
  expect(followers(c,{hire:10,moves:1},liftout,'premium',10)).toBeCloseTo(5866666.67,1);
  const moved=(disputeRisk:number)=>{const s=b.writer({...terms,route:{...liftout,disputeRisk}});while(!work(s).offered)play(s);engine.load(engine.save(s));return s;};
  const free=moved(0),lost=moved(1);
  expect(work(free).portable).toBe(5333333);expect(desk(free).moves).toBe(1);
  expect(work(lost).portable).toBe(0);expect(desk(lost).moves).toBe(0);
  expect(work(free).offered-work(lost).offered).toBe(5333333);
 });
 it('takes a part of a lead company’s policies as a partner, with fewer people',()=>{
  const s=b.writer({...terms,route:partner});
  play(s,2);
  const w=work(s),market=need(desk(s).book).pool.reduce((n,x)=>n+x,0)-w.force+w.won-w.cancelled;
  // The lead's 100 agencies of the 48 or so there are: all of them; two fifths of what they would send it.
  const agents=.6*need(desk(s).book).pool.reduce((n,x)=>n+x,0)/1.5e9;
  expect(Math.abs(w.offered/(market*.1/12*.6*Math.min(1,40/agents)/8)-1)).toBeLessThan(.01);
  expect([last(s).officers,last(s).seats]).toEqual([1,1]);
  engine.load(engine.save(s));
 });
 it('closes at once where its end is signed the month after its setup, with nobody to pay off',()=>{
  const s=b.open(terms,800000000);
  sign(s,b.act(s,'runoff'));twins(s,2);
  expect(desk(s).completed).toBe(month(s)-2);expect(desk(s).history.map(h=>[h.officers,h.cost])).toEqual([[0,0]]);
  expect(desk(s).book).toBeUndefined();
 });
 it('sees the old company’s policies out beside a new one with a partner, and no county is covered twice',()=>{
  const s=fresh();
  sign(s,{business:{id:1,month:month(s),action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}});play(s);b.clear(s);
  const id=line(s).id,of=(action:'capitalize'|'commit',amount:number)=>{sign(s,b.fund(s,action,amount,id));play(s);};
  of('capitalize',700000000);of('commit',exposure(line(s).terms.route));
  const next=need(s.entityBooks?.insurers?.[1]);
  sign(s,{insurer:{id,month:month(s),policy:{...next.policy,writing:{price:'standard',premium:1000000000,utilization:1}}}});
  play(s,6);
  const had=need(s.entityBooks?.insurers?.[1]?.book).own.slice();
  play(s);
  const [old,now]=need(s.entityBooks?.insurers),held=need(s.entityBooks?.services?.markets.filter(p=>p.pool==='insurance'));
  // Its agents ask those whom neither the agency nor the old company covers: a partner's reach is two fifths of a hundred agencies, more of them than there are.
  const {pool,counties}=need(now?.book),left=pool.reduce((n,x,k)=>n+x-200000*need(held.find(p=>p.county===counties[k])?.awards??[]).reduce((v,w)=>v+w.stock,0)-Number(old?.book?.own[k]),0),theirs=had.reduce((n,x)=>n+x,0);
  const agents=.6*left/1.5e9,expected=(left-theirs)*.1/12*.6*Math.min(1,40/agents)/8;
  expect(Math.abs(need(now?.history.at(-1)?.work).offered-expected)).toBeLessThanOrEqual(1);
  // The first still covers its own to the end of their year, and takes nobody on.
  expect(need(old?.history.at(-1)?.work)).toMatchObject({cause:'runoff',won:0,renewed:0,offered:0});expect(old?.completed).toBeUndefined();
  expect(need(now?.history.at(-1)?.work).won).toBeGreaterThan(0);
  // Both know the same market.
  expect(need(now?.book).pool).toEqual(need(old?.book).pool);
  engine.load(engine.save(s));
 });
});
