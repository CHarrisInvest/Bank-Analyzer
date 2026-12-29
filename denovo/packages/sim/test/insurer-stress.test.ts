import {beforeEach,describe,expect,it,vi} from 'vitest';
import {bankConfig,insurerConfig as q} from '@denovo/config';
import type {DecisionPatch,GameState} from '../src/index';
import {child,desk,last,line,terms} from '../bin/insurer';
import {agencyDesk,marketBench,need,work} from '../bin/insurer-market';
import {cureOf,INSURANCE,statutoryAt} from '../src/businesses/insurer-capital';
import type {Pair} from '../src/businesses/insurer-book';
import {insurerValuation} from '../src/businesses/insurer-economics';
import {investing} from '../src/businesses/insurer-float';
import {estateOf} from '../src/businesses/insurer-policies';
import {deskCash} from '../src/businesses/service';
import {terms as banker} from '../bin/investment-bank';

// The storms of these tests are written by hand and enter where the drawn ones do (`stormsOf`): the month after is the engine's own.
let storms:Record<number,Pair[]>={};
vi.mock('../src/businesses/insurer-catastrophe',()=>({stormsOf:(_p:unknown,_s:unknown,_d:unknown,month:number,draws:unknown)=>draws?storms[month]??[]:[]}));
beforeEach(()=>{storms={};});

const b=marketBench(),{engine,sign,c}=b,month=(s:GameState)=>s.meta.monthIndex,M=100_000_000;
/** Nothing but the insurer's own month is under test: the bank's record stays clean unless a test spoils it. */
const calm=(s:GameState,cra=1)=>{s.compliance.strength.fill(.95);s.supervision.ratings.fill(1);s.supervision.nextExam=400;s.supervision.reportDue=-1;s.cra.ratings[0]=cra;};
const play=(s:GameState,n=1,cra=1)=>{for(let i=0;i<n;i++){calm(s,cra);b.play(s);}return s;};
const sound=(s:GameState)=>{expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));};
const spoil=(from:GameState,f:(s:GameState)=>void)=>{const s=structuredClone(from);f(s);expect(()=>engine.load(engine.save(s)),f.toString()).toThrow();};
const at=(s:GameState,k:string)=>b.balance(child(s).ledger,k),position=(s:GameState,m=month(s)-1)=>need(statutoryAt(c,s.entityBooks,1,m));
const opened=(()=>{const s=b.writer();play(s,9);return engine.save(s);})();
const open=()=>engine.load(opened);
/** The game a month on, had this storm struck in it, estimated right at once. */
const struck=(from:Uint8Array,loss:number)=>{const s=engine.load(from);storms={[month(s)]:[[loss,loss]]};play(s);return s;};

describe('its state takes a company over (D2; the owner, 24 December 2026)',()=>{
 // The largest storm it lives through, found by halving.
 const edge=()=>{let low=0,high=20*M;while(high-low>1){const mid=Math.floor((low+high)/2);if(desk(struck(opened,mid)).seized===undefined)low=mid;else high=mid;}return low;};
 it('under 70% of the authorized control level and not a cent above it',()=>{
  const loss=edge(),stands=struck(opened,loss),falls=struck(opened,loss+4);
  const {surplus,authorized,floor,required}=position(stands);
  // The level by hand from its own close: 0.3% of cash, 5% of premium due, 20% and 30% of reserves, 25% and 20% of a year's premium, all halved after the root.
  const w=work(stands),parts=[.003*at(stands,'1120'),.05*w.due,.2*w.reserves[0]+.3*w.reserves[1],.25*.45*w.force+.2*.55*w.force];
  expect(authorized).toBe(Math.ceil(Math.sqrt(parts.reduce((n,x)=>n+x*x,0))/2-1e-4));
  expect(floor).toBe(Math.ceil(.7*authorized-1e-4));expect(required).toBe(5*M);
  expect(surplus).toBeGreaterThanOrEqual(floor);expect(surplus-floor).toBeLessThan(10);
  expect(desk(stands).seized).toBeUndefined();expect(line(stands).status).toBe('suspended');
  expect(position(falls).surplus).toBeLessThan(position(falls).floor);
  expect(desk(falls).seized).toBe(month(falls)-1);
  expect(falls.businesses.events.filter(e=>e.month===month(falls)-1&&e.message.includes('Taken over by its state'))).toHaveLength(1);
  sound(stands);sound(falls);
  // A save cannot say it was, or was not, or when.
  spoil(stands,s=>{desk(s).seized=month(s)-1;});spoil(falls,s=>{delete desk(s).seized;});spoil(falls,s=>{desk(s).seized=month(s)-2;});
 });
 it('never for being small: a company far under its minimum surplus is stopped, not taken over',()=>{
  const s=struck(opened,6*M);
  // $5,000,000 is what its license asks; the formula asks a tenth of that.
  const {surplus,authorized,required}=position(s);
  expect(required).toBe(5*M);expect(surplus).toBeLessThan(.7*required);expect(surplus).toBeGreaterThan(authorized);
  expect(desk(s).seized).toBeUndefined();expect(line(s).status).toBe('suspended');
  // What it might fetch counts the one close that asked for a plan against it.
  const closes=desk(s).history.length;
  expect(insurerValuation(c,s,line(s),desk(s)).quality).toBeCloseTo((Math.min(12,closes)-1)/Math.min(12,closes),12);
 });
 it('ends its intake for good, takes no order and no money, pays the last claim it can, and sends nothing home',()=>{
  // It is left with less than the level asks and with cash enough to go on: the storm is paid within a year.
  const loss=edge()+4,s=struck(opened,loss),m0=month(s)-1;
  const all:[string,DecisionPatch][]=[['restart',b.act(s,'restart')],['runoff',b.act(s,'runoff')],['capital',b.fund(s,'capitalize',M)],['one cent',b.fund(s,'capitalize',1)],['dividend',b.fund(s,'distribute',1)],['advance',b.fund(s,'advance',M)],['policy',b.bounds(s)],
   ['conversion',{business:{id:1,month:month(s),action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}}],['sale',{business:{id:1,month:month(s),action:'offer',share:1,askingCents:M}}]];
  for(const [name,o] of all)expect(b.allowed(s,o),name).toBe(false);
  expect(need(engine.businesses(s).cases[0]?.insurer)).toMatchObject({takenOver:m0,license:{bars:expect.arrayContaining(['Taken over by its state'])}});
  expect(engine.insurerCover(s,1,{retention:M,limit:M}).every(o=>!b.allowed(s,{insurer:{id:1,month:month(s),cover:o}}))).toBe(true);
  play(s);sound(s);
  expect(line(s).status).toBe('runoff');expect(desk(s).exit).toBe(m0+1);expect(last(s)).toMatchObject({reason:'runoff',unpaid:0});
  expect(work(s)).toMatchObject({offered:0,won:0,renewed:0,room:0});
  for(const [name,o] of all.slice(2,6))expect(b.allowed(s,{entityOrders:need(o.entityOrders).map(x=>({...x,month:month(s)}))}),name).toBe(false);
  let guard=0;while(desk(s).completed===undefined&&guard++<60){play(s);if(guard%6===0)sound(s);}
  // Its people ate what was left before the last claim: what it could not pay is the fund's, once, in its last month.
  const x=last(s),before=need(desk(s).history.at(-2));
  expect(x).toMatchObject({officers:0,seats:0,cost:0,paid:0,unpaid:0});
  expect(before.unpaid+(before.work?.late??0)).toBeGreaterThan(0);
  expect(desk(s).completed).toBe(before.month+1);
  for(const code of Object.values(INSURANCE).slice(0,6))expect(at(s,code),code).toBe(0);
  expect(at(s,'1120')).toBe(child(s).tax.payable);
  expect(b.allowed(s,b.fund(s,'distribute',1))).toBe(false);
  play(s,2);sound(s);
  expect(need(engine.businesses(s).cases[0]?.entity).distributionCeiling).toBe(0);
  expect(b.allowed(s,b.fund(s,'distribute',1))).toBe(false);
  // Another company may be applied for: a new license, on its own merits.
  expect(b.allowed(s,b.launch(s,terms))).toBe(true);
  spoil(s,x=>{need(desk(x).history.at(-1)).estate=0;});spoil(s,x=>{delete need(desk(x).history.at(-1)).estate;});spoil(s,x=>{desk(x).completed=need(desk(x).completed)-1;});
 });
 it('stands in the group with all it lacks from the takeover to the hand-over, once, and the bank never knows of it',()=>{
  // 2026-12-25, Stage 34 (U4; item 42): the rule of 9.29.40 is kept. Beside a group the storm did not strike, the parent is worth less by just what its insurer is, whatever sign that has.
  const s=struck(opened,edge()+4),twin=open();play(twin);
  const worth=(x:GameState)=>0-c.chart.leaves.reduce((v,a)=>a.class==='equity'?v+Number(need(child(x).ledger.periods.at(-1)).closing[a.leaf]):v,0),group=(x:GameState)=>Number(engine.statements(x,{scope:'consolidated'}).balance.totalEquity);
  let months=0,under=0;
  while(desk(s).completed===undefined){
   if(months++>60)throw Error('Never handed over');
   expect(group(s)-group(twin)).toBe(worth(s)-worth(twin));expect(s.bank.ledger.balances).toEqual(twin.bank.ledger.balances);
   if(worth(s)<0)under++;play(s);play(twin);
  }
  // Wound up, nothing of it is left but what its tax return is owed for.
  expect(months).toBeGreaterThan(2);expect(under).toBeGreaterThan(0);expect(group(s)-group(twin)).toBe(worth(s)-worth(twin));expect(worth(s)).toBe(0);
 });
 it('hands over, by hand: what it owes less what it has is no income of its tax return, and the bank never paid a cent of it',()=>{
  const s=struck(opened,40*M),twin=open();play(twin);
  const same=(x:GameState,y:GameState)=>{expect(x.bank.ledger.balances).toEqual(y.bank.ledger.balances);expect(x.bank.capital).toEqual(y.bank.capital);expect(x.incidents).toEqual(y.incidents);expect(x.bank.loans.allowance).toEqual(y.bank.loans.allowance);};
  // 35% of the storm falls due at once: more than all it has.
  expect(work(s).late).toBeGreaterThan(0);expect(last(s).paid).toBe(0);expect(work(s).reserves[0]).toBeGreaterThan(work(s).late);expect(s.businesses.events.some(e=>e.message.includes('due and not paid'))).toBe(true);
  expect(at(s,'1120')).toBe(child(s).tax.payable);expect(desk(s).seized).toBe(month(s)-1);
  same(s,twin);
  const w=work(s),h=last(s),owed=w.unearned+w.reserves[0]+w.reserves[1]+h.unpaid,has=w.due,group=(x:GameState)=>need(x.organization.parent?.review).capital.tangibleEquity,equity=group(s),tax=child(s).history.at(-1)?.tax;
  play(s);play(twin);sound(s);
  expect(last(s).estate).toBe(has-owed);
  const p=need(child(s).ledger.periods.at(-1));
  expect(p.netIncome).toBe(owed-has);
  // Neither return has it: no tax is owed for being unable to pay.
  expect(child(s).history.at(-1)?.tax.federal.base).toBe(0);expect(child(s).history.at(-1)?.tax.federal.loss).toBe(tax?.federal.loss);
  expect(at(s,'1120')).toBe(child(s).tax.payable);
  expect(group(s)-equity-(group(twin)-group(engine.load(engine.save(twin))))).toBeGreaterThan(owed-has-M);
  same(s,twin);
  // The group gave up its minimum while anybody was covered, and stops with the company.
  expect(need(s.organization.parent?.review).capital.insurance).toBeUndefined();
  for(const scope of ['consolidated','bank','company','parent'] as const)engine.statements(s,{scope});
 });
 it('hands over everything but tax and the cash for it, and what the bank has lent',()=>{
  // $900,000 in cash, $200,000 due from agents, $50,000 from reinsurers and $10,000 paid ahead; $400,000 unearned, $1,500,000 of claims, $5,000 to reinsurers, $70,000 of bills and an advance of $100,000. Tax of $30,000 is still owed.
  const balances=need(child(open()).ledger.periods.at(-1)).closing.slice().fill(0),set=(code:string,v:number)=>{balances[c.chart.leafByCode.get(code) as number]=v*100;};
  for(const [code,v] of [['1120',900_000],[INSURANCE.due,200_000],[INSURANCE.recoverable,50_000],[INSURANCE.prepaid,10_000],[INSURANCE.unearned,-400_000],[INSURANCE.reserves,-1_500_000],[INSURANCE.payable,-5_000],['2320',-170_000]] as const)set(code,v);
  const {items,net}=estateOf(c,balances,3_000_000,7_000_000),of=Object.fromEntries(items);
  expect(of['1120']).toBe(-(900_000-30_000-100_000)*100);expect(of['2320']).toBe(7_000_000);
  expect(net).toBe((770_000+200_000+50_000+10_000-400_000-1_500_000-5_000-70_000)*100);
  // Tax of $990,000 is more than the cash beside the bank's $100,000: the $190,000 lacking is paid as well, and what it comes to is that much worse than nothing free.
  const short=estateOf(c,balances,99_000_000,7_000_000);
  expect(Object.fromEntries(short.items)['1120']).toBe(19_000_000);expect(short.net).toBe((200_000+50_000+10_000-400_000-1_500_000-5_000-70_000-190_000)*100);
 });
 it('leaves an agency of the group with other companies for its customers',()=>{
  const s=open();b.withAgency(s);play(s);sign(s,b.appoint(s,1));play(s,8);
  expect(work(s).placed).toBeGreaterThan(0);
  storms={[month(s)]:[[40*M,40*M]]};play(s);sound(s);
  // The first of its claims fall due, then the rest: two months later it is over.
  for(let i=0;i<3&&desk(s).completed===undefined;i++){play(s);sound(s);}
  expect(desk(s).completed).toBe(month(s)-1);expect(desk(s).appointment).toBeUndefined();
  play(s,14);sound(s);
  // A year on none of its customers is with the company any more, and it still sells.
  const rows=need(agencyDesk(s).history.at(-1)?.agency).rows;
  expect(rows.some(r=>r.carrier==='Example Insurance')).toBe(false);expect(rows.length).toBeGreaterThan(0);
  for(const scope of ['consolidated','bank','company','parent'] as const)engine.statements(s,{scope});
 });
 it('is seen by a projection of a company that cannot last, in the months it has',()=>{
  const s=struck(opened,edge()-M);play(s);
  expect(desk(s).seized).toBeUndefined();
  const packet=engine.loadForecast(engine.forecastPacket(s)),h=engine.hash(s),path=engine.forecast(packet,{months:36});
  expect(engine.hash(s)).toBe(h);expect(path).toEqual(engine.forecast(s,{months:36}));
  expect(JSON.stringify(path)).toContain('"level":"authorized"');
  expect(JSON.stringify(path)).toContain('"estate":');
 });
});

describe('money for its policyholders while the holding company has lost its standing (D2; the owner, 24 December 2026)',()=>{
 /** Under its minimum by a storm, in a month whose close also finds the bank's record no longer good enough. */
 const both=(loss=7*M)=>{const s=open();storms={[month(s)]:[[loss,loss]]};play(s,1,3);return s;};
 it('up to its legal minimum and not a cent more, signed, voted and out of settled cash; it opens nothing',()=>{
  const s=both(),lack=cureOf(c,s.entityBooks,1,month(s)-1),{surplus,required}=position(s);
  expect(s.organization.restrictedSince).toBe(month(s)-1);expect(line(s).status).toBe('suspended');expect(lack).toBe(required-surplus);
  expect(b.allowed(s,b.fund(s,'capitalize',lack+1))).toBe(false);expect(b.allowed(s,b.fund(s,'advance',M))).toBe(false);expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  expect(b.allowed(s,b.launch(s,banker))).toBe(false);
  const cash=b.balance(need(s.organization.parent).ledger,'1120'),minutes=s.governance.minutes.length;
  sign(s,b.fund(s,'capitalize',lack));
  expect(s.governance.minutes.slice(minutes)).toMatchObject([{accepted:true,proposal:{kind:'fhcActivity',cost:lack}}]);
  play(s,1,3);sound(s);
  expect(s.businesses.events.at(-1)?.message).toContain('settled');
  expect(cash-b.balance(need(s.organization.parent).ledger,'1120')).toBeGreaterThanOrEqual(lack);
  // The month's own costs came on top of what the last close lacked: it is short again by those, and still closed.
  expect(line(s).status).toBe('suspended');expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  // The standing back, any sum may go in again.
  play(s);expect(s.organization.restrictedSince).toBeNull();
  expect(b.allowed(s,b.fund(s,'capitalize',M))).toBe(true);
 });
 it('nothing while it has its minimum, and as much as it lacks as it winds down',()=>{
  const s=open();play(s,1,3);
  expect(line(s).status).toBe('suspended');expect(position(s).excess).toBeGreaterThan(0);
  expect(b.allowed(s,b.fund(s,'capitalize',1))).toBe(false);
  const x=both();sign(x,b.act(x,'runoff'));play(x,1,3);
  const lack=cureOf(c,x.entityBooks,1,month(x)-1);
  expect(line(x).status).toBe('runoff');expect(lack).toBeGreaterThan(0);
  expect(b.allowed(x,b.fund(x,'capitalize',lack+1))).toBe(false);
  sign(x,b.fund(x,'capitalize',lack));play(x,1,3);sound(x);
  expect(x.businesses.events.at(-1)?.message).toContain('settled');
 });
 it('counts what the money itself adds to its assets where the formula is the minimum',()=>{
  // With the least surplus out of the way the formula alone decides, and each dollar of cash asks for a little more.
  const tiny=marketBench({...bankConfig,insurer:{...q,license:{...q.license,surplus:M}}}),s=tiny.writer(terms,0);
  for(let i=0;i<14;i++){calm(s);tiny.play(s);}
  storms={[month(s)]:[[9*M,9*M]]};calm(s,3);tiny.play(s);
  const m=month(s)-1,lack=cureOf(tiny.c,s.entityBooks,1,m),x=need(statutoryAt(tiny.c,s.entityBooks,1,m));
  expect(desk(s).seized!==undefined||x.required>M).toBe(true);
  // One cent less would not do.
  const paid=(n:number)=>{const copy=structuredClone(s.entityBooks);const y=need(copy?.children[0]?.ledger.periods.at(-1));const i=c.chart.leafByCode.get('1120') as number;y.closing[i]=Number(y.closing[i])+n;return need(statutoryAt(tiny.c,copy,1,m)).excess;};
  expect(paid(lack)).toBeGreaterThanOrEqual(0);expect(paid(lack-1)).toBeLessThan(0);
 });
 it('not through a takeover: nothing goes in as a cure',()=>{
  const s=both(40*M);
  expect(desk(s).seized).toBe(month(s)-1);
  expect(b.allowed(s,b.fund(s,'capitalize',cureOf(c,s.entityBooks,1,month(s)-1)))).toBe(false);
 });
 it('to no other subsidiary: the investment bank waits for the standing',()=>{
  const s=open();
  sign(s,b.launch(s,banker));play(s);b.clear(s);
  expect(s.businesses.cases[1]?.status).toBe('effective');
  sign(s,b.fund(s,'capitalize',3*M,2));play(s);
  expect(s.entityBooks?.children.some(x=>x.scope===2)).toBe(true);
  play(s,1,3);
  expect(b.allowed(s,b.fund(s,'capitalize',1,2))).toBe(false);
 });
});

describe('customers who wait, and the company’s own surplus in bonds (rB 5; 9.29.37)',()=>{
 it('keeps as many customers waiting when the price moves, at the premium of the new price',()=>{
  const s=open(),force=work(s).force;
  sign(s,b.bounds(s,{premium:force}));play(s);
  const wait=work(s).waiting,queue=last(s).queue;
  expect(wait).toBeGreaterThan(0);
  sign(s,b.bounds(s,{premium:30*M,price:'discount'}));play(s);
  // Nobody was refused and all who waited came: the same people at nine tenths of the premium.
  expect(work(s).refused).toBe(0);expect(work(s).won).toBe(work(s).offered+Math.round(wait*.9));
  expect(queue).toBe(wait/200000);sound(s);
 });
 it('puts its own money over the minimum in bonds only where the player says how much, and leaves the minimum in cash',()=>{
  const s=open(),terms_={share:0,other:0,months:24},x=engine.load(engine.save(s)),over=position(s).excess;
  sign(s,b.policy(s,{mode:'manual',invest:terms_}));play(s);expect(work(s).float).toBeUndefined();
  sign(x,b.policy(x,{mode:'manual',invest:{...terms_,own:.5}}));play(x);
  const w=work(x),spare=deskCash(c,x,desk(x))+need(w.float).bought[0]-3*(w.paid[0]+w.paid[1]+last(x).cost);
  expect(need(w.float).bought[0]).toBe(Math.floor(Math.min(.5*over,spare)/1e6)*1e6);
  expect(need(w.float).bought[0]).toBeGreaterThan(0);sound(x);
  // While the state would ask for a plan a policy buys no companies' bonds, and a department head nothing at all.
  const own=(mode:'manual'|'policy'|'delegated')=>investing({mode,review:true,margin:2,invest:{share:.8,own:.5,other:.4,months:24}},true);
  expect((['manual','policy','delegated'] as const).map(own)).toEqual([{share:.8,own:.5,other:.4,months:24},{share:.8,own:.5,other:0,months:24},{share:0,own:0,other:.4,months:24}]);
 });
});
