import {beforeAll,describe,expect,it} from 'vitest';
import {bankConfig,insurerConfig as q,type BusinessTerms,type InsurerPolicy} from '@denovo/config';
import type {GameState} from '../src/index';
import {desk,last,liftout,line,partner,terms} from '../bin/insurer';
import {agency,agencyDesk,marketAssets,marketBench,need,work} from '../bin/insurer-market';
import {exposure} from '../src/businesses/powers';
import {unpack} from '../src/businesses/profit';
import {quoteOf} from '../src/businesses/insurer-policies';
import {regionalFixture} from './regional-fixture';

const b=marketBench(),{engine,play,sign,c}=b,month=(s:GameState)=>s.meta.monthIndex;
type Bench=typeof b;
const convert=(s:GameState)=>({business:{id:1,month:month(s),action:'convert' as const,counterparty:'lead',bankShare:.4,setupCents:10000000}});
/** The game and a copy reloaded now, played on alike, each month saved and loaded, with the worker's packet seeing what the game sees. */
function twins(s:GameState,months=1,x:Bench=b){
 const copy=x.engine.load(x.engine.save(s));
 expect(x.engine.forecast(x.engine.loadForecast(x.engine.forecastPacket(s)),{months:2})).toEqual(x.engine.forecast(s,{months:2}));
 for(let i=0;i<months;i++){x.play(s);x.play(copy);expect(x.engine.hash(copy)).toBe(x.engine.hash(s));x.engine.load(x.engine.save(s));}
}
/** Keeps a company open whatever its examiners say, so that a test sees the months it means to. */
function steady(s:GameState,months=1,x:Bench=b){
 for(let i=0;i<months;i++){
  s.compliance.strength.fill(.95);s.supervision.ratings.fill(1);
  if(line(s,1).status==='suspended')x.engine.submitDecisions(s,x.act(s,'restart',1));
  x.play(s);
 }
 return s;
}

describe('an end signed once a hired team is there (E3, E8)',()=>{
 const saves=new Map<number,Uint8Array>();
 beforeAll(()=>{
  const s=b.open({...terms,route:liftout});
  sign(s,b.bounds(s));
  for(const n of [1,2,3,4,5,6,17]){steady(s,n-(month(s)-Number(desk(s).paid)));saves.set(n,engine.save(s));}
 },60000);
 for(const [way,act] of [['runoff',(s:GameState)=>b.act(s,'runoff',1)],['conversion',convert]] as const)
  it.each([1,2,3,4,5,6,17])(way+' in month %i plays, saves and loads, with the customers the team brought on record',n=>{
   const s=engine.load(need(saves.get(n))),brought=desk(s).history.reduce((x,h)=>x+Number(h.work?.portable),0);
   expect(month(s)).toBe(Number(desk(s).paid)+n);
   // Its team came in the fourth month, and its customers with it from then on.
   expect(brought>0).toBe(n>4);
   sign(s,act(s));twins(s,4);
   expect(line(s,1).status).toBe('runoff');expect(desk(s).hire).toBeUndefined();
   expect(desk(s).history.reduce((x,h)=>x+Number(h.work?.portable),0)).toBe(brought);
  });
 it('refuses a save whose team’s customers came before the team, after a year of them, or not at all',()=>{
  const s=engine.load(need(saves.get(6))),d=desk(s),came=need(d.history.find(h=>h.seats)).month;
  expect(work(s).portable).toBe(5333333);expect(d.hire).toBe(came);
  for(const f of [(x:GameState)=>{desk(x).moves=0;},(x:GameState)=>{desk(x).moves=.5;},(x:GameState)=>{const w=work(x);w.portable--;},
   // A claim that they may not follow it, made for the months before, says nothing of those who did.
   (x:GameState)=>{for(const h of desk(x).history)if(h.work)h.work.portable=0;}]){
   const x=structuredClone(s);f(x);expect(()=>engine.load(engine.save(x)),f.toString()).toThrow();
  }
  // Their old company won: nobody followed, and a save may not say that they are free to.
  const lost=marketBench(),t=lost.open({...terms,route:{...liftout,disputeRisk:1}});
  sign(t,lost.bounds(t));steady(t,5,lost);
  expect(desk(t).moves).toBe(0);expect(work(t).offered).toBeGreaterThan(0);
  for(const stop of [false,true]){
   if(stop){sign(t,lost.policy(t,{review:false,mode:'manual'}));lost.play(t);expect(line(t,1).status).toBe('suspended');}
   lost.engine.load(lost.engine.save(t));
   const x=structuredClone(t);desk(x).moves=1;
   expect(()=>lost.engine.load(lost.engine.save(x))).toThrow('Invalid insurer close');
  }
 });
 it('takes a team’s customers out of other companies’ anniversaries, and no more than those',()=>{
  // $400,000 of premium in the state: less than $33,334 comes up in a month, and the team's customers would bring $53,333.
  const x=marketBench(undefined,marketAssets([3e5,1e5,5e6])),s=x.open({...terms,route:liftout});
  x.sign(s,x.bounds(s));steady(s,3,x);
  const {pool,own}=need(desk(s).book);
  expect(own.every(n=>!n)).toBe(true);
  steady(s,1,x);
  const market=need(desk(s).book).pool.reduce((n,p)=>n+p,0);
  expect(pool.length).toBe(2);
  expect(work(s).portable).toBe(Math.round(market/12));expect(work(s).portable).toBeLessThan(5333333);
  x.engine.load(x.engine.save(s));
 });
});

describe('the size of the market in a save (B4, E8)',()=>{
 const small=marketAssets([9e6,3e6,5e6]),plain=marketBench(undefined,small),regional=marketBench(undefined,{...small,regional:regionalFixture({counties:3})});
 const forge=(x:Bench,s:GameState,by:number,k:number)=>{const y=structuredClone(s),{pool}=need(desk(y).book);pool[k]=Number(pool[k])*by;return ()=>x.engine.load(x.engine.save(y));};
 it.each([['no',plain],['a',regional]] as const)('is what the last month’s customers came out of where no agency was ever cleared, with %s regional economy',(_,x)=>{
  const s=x.writer();
  steady(s,4,x);
  for(let i=0;i<3;i++){
   steady(s,2,x);
   expect(work(s).offered).toBeGreaterThan(0);
   x.engine.load(x.engine.save(s));
  }
  expect(s.entityBooks?.services).toBeUndefined();
  // By hand: what others cover of a market of so much, a tenth of it moving in a year, 60% through agents, all of them reached, each with eight companies to show.
  const own=need(desk(s).book).own.reduce((n,v)=>n+v,0),w=work(s),others=need(desk(s).book).pool.reduce((n,v)=>n+v,0)-own+w.won-w.cancelled;
  expect(w.renewed+w.moved).toBe(0);
  expect(Math.abs(w.offered-others*.1/12*.6/8*({discount:1.26,standard:1,premium:.66})[w.price])).toBeLessThanOrEqual(1);
  for(const [by,k] of [[100,1],[1.001,0],[.999,1],[.7,0]] as const)expect(forge(x,s,by,k),by+' times county '+k).toThrow();
 },60000);
 it('holds in the month the group’s agency takes a county over',()=>{
  const s=regional.withAgency(regional.writer());
  steady(s,6,regional);
  const p=need(s.entityBooks?.services?.markets.find(m=>m.pool==='insurance'&&m.county===0)),before=Number(need(desk(s).book).own[0]);
  p.tam-=p.ai+p.outside+p.unserved;p.ai=p.outside=p.unserved=0;p.providers.forEach(o=>{o.stock=0;});
  steady(s,1,regional);
  expect(work(s).moved).toBeGreaterThan(before*.5);expect(work(s).offered).toBeGreaterThan(0);
  twins(s,1,regional);
  expect(forge(regional,s,1.01,1)).toThrow();
 },60000);
 it('holds beside an older company of the group',()=>{
  const x=marketBench({...bankConfig,insurer:{...q,license:{...q.license,months:1}}},{...small,regional:regionalFixture({counties:3})}),s=x.writer();
  steady(s,6,x);
  x.sign(s,convert(s));x.play(s);x.clear(s);
  const id=line(s).id;
  x.sign(s,x.fund(s,'capitalize',600000000,id));x.play(s);x.sign(s,x.fund(s,'commit',exposure(line(s).terms.route),id));x.play(s);
  x.sign(s,{insurer:{id,month:month(s),policy:{...desk(s,1).policy,writing:{price:'standard',premium:1000000000,utilization:1}}}});x.play(s,2);
  // What the first still covers in a small market is no part of what the second's agents may bring.
  expect(need(desk(s).book).own.reduce((n,v)=>n+v,0)*.1/12*.6/8).toBeGreaterThan(100);expect(work(s,1).offered).toBeGreaterThan(0);
  twins(s,1,x);
 },60000);
 it('is the file’s in a game without a regional economy, open or closed to new policies',()=>{
  const s=plain.writer();
  steady(s,5,plain);
  plain.sign(s,plain.act(s,'runoff',1));plain.play(s,2);
  expect(work(s).offered).toBe(0);plain.engine.load(plain.engine.save(s));
  expect(forge(plain,s,1.01,0)).toThrow('covers another market');
  // The same premium between two counties: the state's total says nothing of it, the file does.
  const y=structuredClone(steady(plain.writer(),5,plain)),{pool}=need(desk(y).book);
  pool[0]=Number(pool[0])-1e6;pool[1]=Number(pool[1])+1e6;
  expect(()=>plain.engine.load(plain.engine.save(y))).toThrow('covers another market');
 },60000);
 it('refuses a county covered twice though the company’s total is right, and policies lost where there were none',()=>{
  // $20,000 of premium in the second county: less than the company comes to cover in the first.
  const x=marketBench(undefined,marketAssets([9e6,2e4,5e6])),s=x.writer(),first=structuredClone(s);
  steady(s,12,x);
  const y=structuredClone(s),{own,pool}=need(desk(y).book);
  expect(own[0]).toBeGreaterThan(Number(pool[1]));
  own[1]=Number(own[1])+Number(own[0]);own[0]=0;
  expect(()=>x.engine.load(x.engine.save(y))).toThrow('Invalid insurer close');
  x.engine.load(x.engine.save(first));
  expect(work(first)).toMatchObject({force:0,moved:0});work(first).moved=1;
  expect(()=>x.engine.load(x.engine.save(first))).toThrow('Invalid insurer close');
  // Nor in the month the last policies end: those that reach their end that month were lost to nobody.
  x.sign(s,x.act(s,'runoff',1));
  let had=0;while(work(s).force){had=work(s).force;x.play(s);}
  expect(had).toBeGreaterThan(0);expect(work(s).moved).toBe(0);x.engine.load(x.engine.save(s));
  work(s).moved=1;expect(()=>x.engine.load(x.engine.save(s))).toThrow('Invalid insurer close');
 },60000);
});

describe('what the company knows of its claims (E7)',()=>{
 it('shows neither the luck of a month nor the error of its estimate, in the accounts of the group or a projection',()=>{
  const s=steady(b.writer(),5);
  expect(work(s).luck).not.toEqual([1,1]);expect(work(s).error).not.toEqual([1,1]);
  for(const [name,shown] of [['profitability',engine.profitability(s,{method:'revenue',span:'month'}).insurers],['projection',engine.forecast(s,{months:2}).businesses.map(xs=>xs.find(x=>x.id===1)?.insurer)]] as const){
   const text=JSON.stringify(shown);
   expect([name,text.includes('"incurred"'),text.includes('"luck"'),text.includes('"error"')]).toEqual([name,true,false,false]);
  }
 });
});

describe('the bank’s own agency (B4, A5)',()=>{
 it('may not be appointed: it would leave the bank an unsecured claim on a company of the group',()=>{
  // A home county of 4,000 people, where a national bank may run an agency itself.
  const assets={...marketAssets(),regional:regionalFixture({counties:3,columns:{population:[4000,120000,90000,110000,100000,95000,105000,40000]}})};
  const x=marketBench(undefined,assets),s=x.writer(),local:BusinessTerms={...agency,line:'localAgency'},id=s.businesses.next;
  steady(s,1,x);x.sign(s,x.launch(s,local));x.play(s);
  for(let i=0;i<14&&line(s,id).status!=='effective';i++){if(line(s,id).status==='expired')x.sign(s,x.act(s,'renew',id));steady(s,1,x);}
  x.sign(s,x.fund(s,'commit',exposure(local.route),id));steady(s,2,x);
  expect(agencyDesk(s)).toMatchObject({id,bank:true});
  expect(line(s,1).status).toBe('effective');
  expect(x.allowed(s,x.appoint(s,.5,id))).toBe(false);
  expect(need(x.engine.businesses(s).cases[0]?.insurer?.book).appointments).toEqual([]);
  // The same agency in a subsidiary of the holding company may be.
  const other=structuredClone(s);agencyDesk(other).bank=false;
  expect(x.allowed(other,x.appoint(other,.5,id))).toBe(true);
 });
});

describe('three times its surplus (B5, E6)',()=>{
 const at=(surplus:number)=>{const x=new Float64Array(c.chart.leaves.length);x[c.chart.leafByCode.get('1120') as number]=surplus;return x;};
 const quote=(mode:InsurerPolicy['mode'],surplus:number,cost=0)=>quoteOf(c,{policy:{mode,review:true,margin:2,writing:{price:'standard',premium:1e12,utilization:1}},price:'standard',reason:'',seats:20,cost,kept:0,renewals:0,balances:at(surplus),prior:undefined});
 it('holds a rule or a department head, and by hand only the state’s formula does',()=>{
  expect(quote('policy',2e9)).toMatchObject({cause:'its surplus',ceiling:6e9});
  expect(quote('delegated',1e10).ceiling).toBeLessThanOrEqual(3e10);
  const own=quote('manual',2e9),P=own.ceiling,needed=(p:number)=>Math.sqrt((.2225**2)*p**2*(((.25*.45+.2*.55)/.2225)**2)+(.003*2e9)**2)/2;
  expect(own.cause).toBe('the capital its state requires');expect(P).toBeGreaterThan(6e9);
  // Half the root of the squares, against what commission and tax on it leave of the surplus.
  expect(Math.abs(needed(P)-(2e9-.16*P))).toBeLessThan(2);
 });
 it('is told once when it is passed by hand, stops nothing, and is shown beside the room',()=>{
  // A company that needs only $200,000 of surplus, in a market that can bring it more than its capital carries.
  const x=marketBench({...bankConfig,insurer:{...q,license:{...q.license,surplus:20000000}}}),s=x.open(terms,350000000);
  x.sign(s,x.bounds(s,{},{mode:'manual'}));
  const told=()=>s.businesses.events.filter(e=>e.message.includes('over 3 times its surplus'));
  let n=0,near=s;
  while(!told().length&&n++<40){near=x.engine.load(x.engine.save(s));steady(s,1,x);}
  const surplus=x.standing(s,1).surplus,seen=need(x.engine.businesses(s).cases[0]?.insurer?.book);
  expect(told()).toHaveLength(1);expect(work(s).force).toBeGreaterThan(3*surplus);
  expect(line(s,1).status).toBe('effective');expect(need(seen.room).watched).toBe(3*surplus);
  // The next month sells on by hand; the same company under a rule only keeps what it has.
  const rule=x.engine.load(x.engine.save(s));
  x.sign(rule,x.policy(rule,{mode:'policy'}));x.play(rule);x.play(s);
  expect(work(rule)).toMatchObject({cause:'its surplus',ceiling:3*surplus,won:0});
  expect(work(s).won).toBeGreaterThan(0);expect(told()).toHaveLength(1);
  x.engine.load(x.engine.save(s));x.engine.load(x.engine.save(rule));
  // One whose end was signed the month before comes over it too as its costs go on. It writes nothing, so nothing is said of it.
  x.sign(near,x.act(near,'runoff',1));
  n=0;
  while(work(near).force<=3*x.standing(near,1).surplus&&n++<8)x.play(near);
  expect(work(near).force).toBeGreaterThan(3*x.standing(near,1).surplus);
  expect(near.businesses.events.some(e=>e.message.includes('times its surplus'))).toBe(false);
 },60000);
});

describe('the people of a company that is winding down (E4)',()=>{
 it('pays its underwriters off when intake ends and the rest when the last claim is paid, each once',()=>{
  // By the month, with 32% on top: three officers $72,600, an underwriter $11,550, an adjuster $7,150. Systems $50,000, review $6,000.
  const s=steady(b.writer(),8),team=()=>need(engine.businesses(s).cases[0]?.insurer).team;
  expect(last(s)).toMatchObject({payroll:9130000,cost:14730000});expect(team()).toEqual([3,1,1]);
  const fte=()=>need(unpack(c,need(s.management.history.at(-1))).find(f=>f.product==='business.1'&&f.fte)).fte;
  expect(fte()).toBe(5);
  sign(s,b.act(s,'runoff',1));twins(s);
  const from=desk(s).exit;
  expect(last(s)).toMatchObject({month:from,payroll:9130000+3*1155000,cost:9130000+3*1155000+5600000});
  expect(team()).toEqual([3,0,1]);expect(fte()).toBe(5);
  twins(s);
  expect(last(s)).toMatchObject({officers:3,seats:1,payroll:7975000,cost:13575000});expect(fte()).toBe(4);
  // A save may not pay them on, nor let the adjuster go with them.
  for(const n of [1155000,-715000]){const x=structuredClone(s);last(x).payroll+=n;last(x).cost+=n;last(x).paid+=n;expect(()=>engine.load(engine.save(x))).toThrow();}
  while(desk(s).completed===undefined)play(s);
  const rows=desk(s).history.filter(h=>h.month>=Number(from)),paid=rows.reduce((n,h)=>n+h.payroll,0),working=rows.filter(h=>h.payroll).length;
  expect(need(rows.findLast(h=>h.payroll))).toMatchObject({payroll:4*7975000,cost:4*7975000+5000000});
  expect(paid).toBe(1155000*4+7975000*(working+3));
  engine.load(engine.save(s));
 },60000);
});

describe('terms nobody signed (E8)',()=>{
 it('refuses a company that has not closed a month with other terms than it was opened with',()=>{
  const s=b.open();
  expect(desk(s).history).toEqual([]);engine.load(engine.save(s));
  for(const f of [(x:GameState)=>{desk(x).policy.margin=1;},(x:GameState)=>{desk(x).policy.review=false;},(x:GameState)=>{desk(x).policy.writing={price:'standard',premium:1e9,utilization:1};}]){
   const x=structuredClone(s);f(x);expect(()=>engine.load(engine.save(x)),f.toString()).toThrow('Invalid insurer close');
  }
  // Who decides is the bank's own setting, and may have changed since.
  engine.submitDecisions(s,{modes:{staffing:'policy'}});engine.load(engine.save(s));
 });
});

describe('a conversion of a hired team’s company (E3)',()=>{
 it('saves and loads beside its successor until nobody is covered by the first, and after',()=>{
  const s=steady(b.open({...terms,route:liftout}),0);
  sign(s,b.bounds(s));steady(s,6);
  sign(s,convert(s));
  for(let i=0;i<4;i++){play(s,4);engine.load(engine.save(s));}
  expect(work(s,0)).toMatchObject({force:0,portable:0});
  expect(s.businesses.cases.map(x=>x.terms.route)).toEqual([liftout,partner]);
  twins(s,2);
 },60000);
});
