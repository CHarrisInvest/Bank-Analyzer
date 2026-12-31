import {describe,expect,it} from 'vitest';
import {bankConfig,CRA_RATINGS,marketDynamicsConfig,type BusinessTerms} from '@denovo/config';
import {consensusPath,type GameState} from '../src/index';
import {marketAssets} from '../bin/insurer-market';
import {busy,busyBench,child,desk,last,liftout,line,mandate,need,partner,route,sells,titleBench} from '../bin/title-company';
import {allocate,unpack} from '../src/businesses/profit';
import {dueOf,placesOf} from '../src/businesses/title-company';
import {meanPart} from '../src/businesses/title-company-book';

const b=busyBench(),{engine,play,sign}=b,q=bankConfig.titleCompany,each=Math.round(q.salary*1.32/12),sum=(xs:readonly number[])=>xs.reduce((n,x)=>n+x,0);
const month=(s:GameState)=>s.meta.monthIndex,opened=engine.save(b.start()),worked=engine.save(b.start(undefined,undefined,8)),load=(x:Uint8Array)=>engine.load(x);
const freeze=(s:GameState,on:boolean)=>sign(s,{staffing:{hiringFreeze:on}});
/** A month at a time, each saved and loaded, with what the change list said of the company. */
const step=(s:GameState,n=1)=>{const told:string[]=[];for(let i=0;i<n;i++){play(s);expect(engine.hash(load(engine.save(s)))).toBe(engine.hash(s));told.push(...s.changes.filter(x=>x.control==='business.titleCompany.1').map(x=>String(x.to)));}return told;};
const sound=(s:GameState)=>expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:5})).toEqual(engine.forecast(s,{months:5}));
const failing=(s:GameState,yes=true)=>{s.cra.ratings[0]=CRA_RATINGS.indexOf(yes?'needsToImprove':'outstanding')+1;};

describe('a hiring freeze while closers are on their way',()=>{
 it.each([['by hand','manual'],['by policy','policy']] as const)('holds a new company’s hire past its month and lets it in once lifted, %s',(_,mode)=>{
  // Set up in one month, planned the next, due three months later. By a rule it starts with one closer.
  const seats=mode==='manual'?3:1;
  for(const [wait,kept] of [[0,3],[1,1],[1,3],[2,3],[3,1],[3,3],[4,1],[5,1]] as const){
   const s=load(opened);sign(s,b.policy(s,{mode}));step(s,wait);freeze(s,true);
   const told=step(s,kept);sound(s);
   if(wait<4)expect(last(s).seats).toBe(0);
   if(wait===3){expect(desk(s).change).toEqual({target:seats,due:desk(s).paid+4});expect(told.join()).toContain('once the hiring freeze ends');}
   freeze(s,false);step(s);
   // One that was planned before the freeze comes at once if its month has come; one that was not is planned afresh.
   expect(last(s).seats).toBe(wait>=4||wait>0&&wait+kept>=3?seats:0);
   play(s,4);expect(last(s).seats).toBe(seats);
  }
 },40_000);
 it('does the same for more closers at a company at work, whose people stay meanwhile',()=>{
  const few=load(worked);sign(few,b.policy(few,{closers:1}));step(few,3);expect(last(few).seats).toBe(1);sign(few,b.policy(few,{closers:3}));step(few);
  const {due}=need(desk(few).change),bytes=engine.save(few);
  for(let wait=0;wait<=4;wait++){
   const s=load(bytes);step(s,wait);freeze(s,true);step(s,3);sound(s);
   expect(last(s).seats).toBe(wait>2?3:1);freeze(s,false);step(s,1);expect(month(s)).toBeGreaterThan(due);expect(last(s).seats).toBe(3);
  }
 },40_000);
 it('lets people go all the same, and leaves a lifted team waiting and a partner’s office as it is',()=>{
  const s=load(worked);freeze(s,true);sign(s,b.policy(s,{closers:1}));step(s,3);expect(last(s)).toMatchObject({seats:1,severed:2,payroll:each*(1+2*3)});
  for(const [r,seats] of [[liftout,0],[partner,1]] as const){const x=b.start({...sells,route:r} as BusinessTerms);step(x);freeze(x,true);step(x,5);expect(last(x).seats).toBe(seats);}
 });
});

describe('the people of a company that is stopped',()=>{
 const stops:[string,()=>GameState][]=[
  ['its owner’s standing lost',()=>{const s=load(worked);failing(s);play(s);return s;}],
  ['its home license run out',()=>{const s=b.start({...sells,titleCompany:{...mandate,expires:36}});while(month(s)<37)play(s);return s;}],
  ['its bills unpaid',()=>{const s=b.start(undefined,12_000_000);while(line(s).status!=='suspended')play(s);return s;}],
 ];
 it.each(stops)('go two months after the order with their notice once, and the list says so: %s',(_,make)=>{
  const s=make();expect(line(s).status).toBe('suspended');expect(last(s).seats).toBe(3);
  const from=month(s);sign(s,b.policy(s,{closers:0}));
  const told=step(s,8),rows=desk(s).history.filter(h=>h.month>=from);sound(s);
  expect(rows.map(h=>h.seats)).toEqual([3,3,0,0,0,0,0,0]);expect(rows.map(h=>h.payroll)).toEqual([3*each,3*each,9*each,0,0,0,0,0]);
  expect(told[0]).toContain('0 from month '+(from+2));expect(told.join()).toContain('3 let go with 3 months’ pay');
 });
 it('go by a rule down to one, stay by hand where the number stands, and are not lost to a stop that ends in time',()=>{
  const at=(p:object,n:number)=>{const s=load(worked);failing(s);play(s);sign(s,b.policy(s,p));step(s,n);return s;};
  expect(last(at({mode:'policy'},3)).seats).toBe(1);expect(last(at({mode:'delegated'},3)).seats).toBe(1);expect(last(at({},6)).seats).toBe(3);
  // The standing is back within the notice: by hand with the number put back, nobody goes.
  const s=at({closers:1},1);expect(desk(s).change?.target).toBe(1);failing(s,false);sign(s,b.policy(s,{closers:3}));step(s);sign(s,b.act(s,'restart'));step(s,3);
  expect(line(s).status).toBe('effective');expect(last(s).seats).toBe(3);expect(sum(desk(s).history.map(h=>h.severed))).toBe(0);
 });
 it('carry on leaving when the stop comes in between, and nobody is hired until it is open again, as the list says',()=>{
  const s=load(worked);sign(s,b.policy(s,{closers:1}));step(s);const {change}=desk(s);expect(change?.target).toBe(1);
  failing(s);step(s);expect(line(s).status).toBe('suspended');step(s);expect(last(s)).toMatchObject({seats:1,severed:2});expect(last(s).month).toBe(change?.due);
  sign(s,b.policy(s,{closers:3}));expect(step(s).join()).toContain('no one hired before it is open again');step(s,5);expect(last(s).seats).toBe(1);
  failing(s,false);step(s);sign(s,b.act(s,'restart'));step(s,4);expect(last(s).seats).toBe(3);
 });
 it('is told plainly what may not be paid in, and it may not be',()=>{
  const {guidance}=need(engine.businesses(load(worked)).cases[0]?.titleCompany);expect(guidance).toContain('nothing may be paid in, winding down included, until the standing is back');expect(guidance).toContain('While the company is stopped it hires nobody');
  const s=b.start(undefined,12_000_000);while(!dueOf(s,1,month(s)))play(s);
  expect(b.allowed(s,b.fund(s,'capitalize',1_000_000))).toBe(true);failing(s);play(s);expect(b.allowed(s,b.fund(s,'capitalize',1_000_000))).toBe(false);
  sign(s,b.act(s,'runoff'));play(s,2);expect(b.allowed(s,b.fund(s,'capitalize',dueOf(s,1,month(s))))).toBe(false);failing(s,false);play(s);expect(b.allowed(s,b.fund(s,'capitalize',dueOf(s,1,month(s))))).toBe(true);
 });
});

it('refuses a save whose hire, layoff, freeze or list of fields was altered',()=>{
 const s=load(worked);sign(s,b.policy(s,{closers:1}));play(s);const bytes=engine.save(s);
 const loads=(f:(x:GameState)=>void)=>{const x=load(bytes);f(x);try{load(engine.save(x));return true;}catch{return false;}};
 expect(loads(()=>undefined)).toBe(true);
 const change=(x:GameState)=>need(desk(x).change);
 for(const f of [(x:GameState)=>{change(x).due++;},(x:GameState)=>{change(x).due--;},(x:GameState)=>{change(x).target--;},(x:GameState)=>{delete desk(x).change;},(x:GameState)=>{need(last(x).change).due++;change(x).due++;},(x:GameState)=>{last(x).frozen=true;},
  (x:GameState)=>{Object.assign(desk(x),{more:1});},(x:GameState)=>{Object.assign(last(x),{more:1});},(x:GameState)=>{Object.assign(need(desk(x).history[2]).flow,{more:1});},(x:GameState)=>{Object.assign(need(desk(x).places[0]),{more:1});},(x:GameState)=>{Object.assign(desk(x).book,{more:1});}])expect(loads(f),String(f)).toBe(false);
});

describe('rules no test held',()=>{
 const two=titleBench({...bankConfig,marketDynamics:marketDynamicsConfig,mortgage:{...bankConfig.mortgage,ticket:400_000}},true,marketAssets());
 const both=two.engine.save((()=>{const s=two.open();two.sign(s,{offices:[{county:2,kind:'lpo'}]});return two.play(s,12);})()),there=()=>two.engine.load(both);
 it('stops new files in a month after an incident',()=>{
  const s=load(worked);b.calm(s);s.incidents.tail=1;engine.advance(s,{target:{months:1},stopOn:[]});
  expect(line(s).status).toBe('suspended');expect(last(s).opened).toEqual([0,0]);
 });
 it('gives a new team part of its room until its ramp is over',()=>{
  const s=b.start({...sells,route:{...route,rampMonths:12}},undefined,13);
  expect(desk(s).history.map(h=>h.room)).toEqual([0,0,0,...Array.from({length:9},(_,i)=>Math.floor(3*q.files*(i+4)/12)),75]);
 });
 it('takes an application for a state’s license with its fee in cash, and not a cent under it',()=>{
  const s=there(),x=child(s),at=need(two.c.chart.leafByCode.get('1120')),spare=Number(x.ledger.balances[at])-x.tax.payable+two.balance(x.ledger,'2320');
  x.ledger.balances[at]=Number(x.ledger.balances[at])-spare+Math.round(q.state.filing*(1+bankConfig.opex.annualGrowth)**(s.meta.monthIndex/12));expect(two.allowed(s,two.license(s,'NV'))).toBe(true);
  x.ledger.balances[at]=Number(x.ledger.balances[at])-1;expect(two.allowed(s,two.license(s,'NV'))).toBe(false);
 });
 it('counts a bank’s offices of every kind where it has no home loan yet',()=>{
  const s=there(),g=need(s.franchise),nv=()=>need(placesOf(two.engine.markets,two.c,s).find(x=>x.state==='NV')).share;
  g.loans.fill(0);expect(g.counties).toHaveLength(2);expect(nv()).toBe(.5);
  g.limited[1]=2;expect(nv()).toBe(.75);g.loanOffices[1]=0;g.limited[1]=0;expect(nv()).toBe(0);
 });
 it('expects the likelier answer to a license in a month that draws none',()=>{
  const s=there();two.sign(s,two.license(s,'NV'));
  for(let i=0;i<4;i++){two.calm(s);two.engine.playAlong(s,consensusPath(need(s.macro).outlook),1);}
  const x=need(desk(s).licenses[0]);expect(x.odds).toBeGreaterThanOrEqual(bankConfig.applications.odds.likely);expect(x.granted).toBe(true);
 });
 it('sets no company up on a license that ends the month after',()=>{
  const s=b.licensed({...sells,titleCompany:{...mandate,expires:32}});sign(s,b.fund(s,'capitalize',60_000_000));play(s);
  while(month(s)<30)play(s);expect(b.allowed(s,b.fund(s,'commit',7_500_000))).toBe(true);
  play(s);expect(line(s).status).toBe('effective');expect(b.allowed(s,b.fund(s,'commit',7_500_000))).toBe(false);
 });
 it('shows as free only what it does not owe or hold',()=>{
  const x=busyBench({...busy,titleCompany:{...q,errors:{...q.errors,odds:1}}}),s=x.start(undefined,300_000_000,8),h=last(s),view=need(x.engine.businesses(s).cases[0]?.entity);
  expect(sum(h.book.claims.map(k=>k.amount))).toBeGreaterThan(0);
  expect(view.available).toBe(x.balance(child(s).ledger,'1120')-child(s).tax.payable-h.held-h.unpaid-sum(h.book.claims.map(k=>k.amount)));
 });
 it('follows who decides on staffing, and shows its closers in the management accounts',()=>{
  const s=load(worked);sign(s,{modes:{staffing:'delegated'}});expect(desk(s).policy.mode).toBe('delegated');play(s);expect(last(s).policy.mode).toBe('delegated');
  const a=need(s.management.history[last(s).month]);expect(allocate(unpack(b.c,a),a.method).find(f=>f.product==='business.1'&&f.entity>1)?.fte).toBe(3);
 });
 it('counts nobody of a partner’s office among its own people',()=>{
  const s=b.start({...sells,route:partner},undefined,3),a=need(s.management.history[last(s).month]),own=need(allocate(unpack(b.c,a),a.method).find(f=>f.product==='business.1'&&f.entity>1));
  expect(last(s).seats).toBe(1);expect([own.fte,own.space]).toEqual([0,0]);expect(own.transactions).toBe(sum(last(s).closed));
 });
 it('draws no mistake in a month made to follow an economy, and books the average',()=>{
  const x=busyBench({...busy,titleCompany:{...q,errors:{...q.errors,odds:1}}},true),s=x.start(undefined,300_000_000,8);expect(last(s).mistakes).toBe(sum(last(s).closed));
  x.calm(s);x.engine.playAlong(s,consensusPath(need(s.macro).outlook),1);const h=last(s);
  expect(sum(h.closed)).toBeGreaterThan(0);expect([h.losses,h.mistakes]).toEqual([null,null]);expect(h.incurred).toBe(Math.round(sum(h.closed)*meanPart(bankConfig,true)));
 });
 it('counts no saving on file audits when a partner takes over',()=>{
  const s=b.start(undefined,undefined,13),rows=desk(s).history.slice(-12),v=need(engine.businesses(s).cases[0]?.titleCompany).valuation.conversion;
  expect(v?.saved).toBe(sum(rows.map(h=>h.payroll+h.files))+12*(q.platform.own+q.review)-12*(q.platform.partner+q.review));
 });
});
