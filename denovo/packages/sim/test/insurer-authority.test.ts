import {describe,expect,it} from 'vitest';
import {bankConfig,CRA_RATINGS,type BusinessTerms} from '@denovo/config';
import type {GameState} from '../src/index';
import {company as dealerCompany,need,terms as department} from '../bin/capital-markets';
import {buy,child,desk,insurerBench,last,liftout,line,mandate,partner,terms} from '../bin/insurer';
import {setup} from '../bin/servicing';

const b=insurerBench(),{engine,play,sign}=b;
const opened=engine.save(b.opening()),worked=engine.save(b.working());
const ready=()=>engine.load(opened),fresh=()=>engine.load(worked);
/** The game and a copy reloaded now, played on alike, with the worker's packet seeing what the game sees. */
function twins(s:GameState,months=1){
 const copy=engine.load(engine.save(s));
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(engine.forecast(s,{months:2}));
 play(s,months);play(copy,months);
 expect(engine.hash(copy)).toBe(engine.hash(s));
}
const agent={state:'CA',licenses:['casualty'],expires:200,carrier:'Outside carrier',accepted:true,appointmentEnd:200,consent:true,disclosures:true,mix:[{product:'personal',share:1}]} as const;
const agency=(route:object=terms.route)=>({line:'agency',agency:agent,route}) as unknown as BusinessTerms;

describe('who may open it (A1)',()=>{
 it('is refused to a bank alone and to a holding company without the financial election, whatever the route',()=>{
  const bank=engine.newGame({...setup,charter:'national'});
  play(bank);
  for(const route of [terms.route,partner,liftout,buy])expect(b.allowed(bank,b.launch(bank,{...terms,route}))).toBe(false);
  const alone=b.opening(false);
  expect(alone.organization.parent).not.toBeNull();
  for(const route of [terms.route,partner,liftout,buy])expect(b.allowed(alone,b.launch(alone,{...terms,route}))).toBe(false);
  // The same holding company may own a municipal dealer.
  expect(b.allowed(alone,b.launch(alone,dealerCompany))).toBe(true);
  sign(alone,{filings:{fhc:true}});play(alone,2);
  expect(b.allowed(alone,b.launch(alone))).toBe(true);
 });
 it('is refused at its first funding too, once the election no longer counts',()=>{
  const s=b.licensed();
  sign(s,b.fund(s,'capitalize',800000000));
  // Signed, and the standing goes before it settles.
  s.cra.ratings[0]=CRA_RATINGS.indexOf('needsToImprove')+1;
  play(s);
  expect(s.entityBooks?.children??[]).toEqual([]);expect(s.entityBooks?.insurers).toBeUndefined();
  expect(s.businesses.events.at(-1)?.message).toMatch(/Authority unavailable|suspended/);
 });
 it('takes nothing from an insurance agency’s license, and gives it nothing',()=>{
  const s=ready();
  // An agency's agreement does not open an insurer, nor the reverse.
  expect(b.allowed(s,b.launch(s,{line:'insurer',agency:agent,route:terms.route} as unknown as BusinessTerms))).toBe(false);
  expect(b.allowed(s,b.launch(s,{line:'agency',insurer:mandate,route:terms.route} as unknown as BusinessTerms))).toBe(false);
  for(const id of ['limitedAgency','localAgency','protection','investmentBank'])expect(b.allowed(s,b.launch(s,{line:id,insurer:mandate,route:terms.route} as unknown as BusinessTerms))).toBe(false);
  // Licensed as an agency, the group still files for the insurer from the beginning, and the other way round.
  sign(s,b.launch(s,agency()));play(s);b.clear(s);
  expect(b.allowed(s,{insurer:{id:1,month:s.meta.monthIndex,policy:{mode:'manual',review:true,margin:2}}})).toBe(false);
  sign(s,b.launch(s));play(s);
  expect(line(s).reviews.map(r=>[r.kind,r.granted])).toEqual([['plan',null],['notice',null],['license',null]]);
  b.clear(s);
  expect(s.businesses.cases.map(x=>[x.terms.line,x.status])).toEqual([['agency','effective'],['insurer','effective']]);
  // Losing the one leaves the other: the agency's license runs out with nobody's insurer the wiser.
  need(s.businesses.cases[0]?.terms.agency).expires=s.meta.monthIndex;
  expect(engine.businesses(s).cases.map(x=>x.constraints.authority)).toEqual([true,true]);
  expect(engine.businesses(s).cases[1]?.insurer?.license.bars).toEqual([]);
 });
 it('covers the bank’s home state alone',()=>{
  const s=ready();
  expect(b.allowed(s,b.launch(s,{...terms,insurer:{...mandate,state:'NV'}}))).toBe(false);
  expect(b.allowed(s,b.launch(s))).toBe(true);
 });
});

describe('the board, the filings and the wait (A2)',()=>{
 it('goes before the board as a new activity of a financial holding company, at launch and at each funding',()=>{
  const s=ready(),{sentiment}=s.governance;
  s.governance.sentiment=0;
  expect(engine.submitDecisions(s,b.launch(s)).ok).toBe(false);
  expect(s.governance.minutes.at(-1)).toMatchObject({accepted:false,proposal:{kind:'fhcActivity'}});
  expect(s.businesses.cases).toEqual([]);
  s.governance.sentiment=sentiment;
  sign(s,b.launch(s));
  expect(s.governance.minutes.at(-1)).toMatchObject({accepted:true,proposal:{kind:'fhcActivity',issuer:2}});
  const x=fresh();
  x.governance.sentiment=0;
  expect(b.allowed(x,b.fund(x,'capitalize',100000000))).toBe(false);
 });
 it('files the plan, the notice and the license together, and opens twelve turns on: last blocked and first effective turn',()=>{
  const s=ready();
  sign(s,b.launch(s));play(s);
  const filed=need(line(s).filed);
  expect(line(s).reviews.map(r=>[r.kind,r.due-filed,r.cost])).toEqual([['plan',2,25000],['notice',2,0],['license',6,25000]]);
  expect(line(s).earliest).toBe(filed+6+6);
  while(s.meta.monthIndex<filed+12){expect(line(s).effective).toBeNull();play(s);}
  // The board's word lasts eight months and is asked again on the day.
  sign(s,b.act(s,'renew'));twins(s);
  expect(line(s)).toMatchObject({status:'effective',effective:filed+12});
  // A license is no company: no books, no people and no order before money is paid in.
  expect(s.entityBooks).toBeUndefined();
  expect(b.allowed(s,{insurer:{id:1,month:s.meta.monthIndex,policy:{mode:'manual',review:true,margin:2}}})).toBe(false);
 });
 it('lets a stale consent expire, and a late one be asked for again',()=>{
  const s=ready();
  sign(s,b.launch(s));play(s,13);
  expect(line(s)).toMatchObject({status:'expired',effective:null});
  expect(s.businesses.events.at(-1)?.message).toContain('fresh consent required');
  sign(s,b.act(s,'renew'));play(s);
  expect(line(s).status).toBe('effective');
 });
 it('opens three turns after its reviews with a partner, six with a team lifted out, and leaves a purchase a proposal (E3)',()=>{
  const lead=(t:BusinessTerms)=>{const s=ready();sign(s,b.launch(s,t));play(s);return need(line(s).earliest)-need(line(s).filed);};
  expect([lead({...terms,route:partner}),lead({...terms,route:liftout}),lead(terms)]).toEqual([6+3,6+6,6+6]);
  const s=ready();
  sign(s,b.launch(s,{...terms,route:buy}));
  expect(s.governance.minutes.at(-1)?.proposal.kind).toBe('acquisition');
  play(s,13);
  if(line(s).status==='expired'){sign(s,b.act(s,'renew'));play(s);}
  expect(line(s).status).toBe('marketplace');
  expect(s.businesses.events.at(-1)?.message).toContain('proposal only');
  for(const amount of [500000000,800000000])expect(b.allowed(s,b.fund(s,'capitalize',amount))).toBe(false);
  expect(need(engine.businesses(s).cases.at(-1)?.insurer).guidance).toContain('A purchase is a proposal only');
 });
 it('is refused when the officers decline, when a license is refused, and is withdrawn by a cancellation',()=>{
  const declined=ready();
  sign(declined,b.launch(declined,{...terms,insurer:{...mandate,accepted:false}}));play(declined,13);
  expect(line(declined).status).toBe('refused');
  expect(declined.businesses.events.at(-1)?.message).toContain('Named officers declined');
  // The state refuses while the bank is barred from new activities at the date of its review; six months pass before the next filing.
  const refused=ready();
  sign(refused,b.launch(refused));play(refused,6);
  expect(refused.meta.monthIndex).toBe(need(line(refused).filed)+6);
  refused.cra.ratings[0]=CRA_RATINGS.indexOf('needsToImprove')+1;
  play(refused);
  expect(line(refused).reviews.at(-1)).toMatchObject({kind:'license',granted:false,odds:0});
  expect(line(refused).status).toBe('refused');
  refused.cra.ratings[0]=CRA_RATINGS.indexOf('outstanding')+1;play(refused);
  expect(b.allowed(refused,b.launch(refused))).toBe(false);
  play(refused,5);
  expect(b.allowed(refused,b.launch(refused))).toBe(true);
  const off=ready();
  sign(off,b.launch(off));play(off,3);
  sign(off,b.act(off,'cancel'));twins(off);
  expect(line(off)).toMatchObject({status:'cancelled',effective:null});
  expect(b.allowed(off,b.launch(off))).toBe(true);
 });
 it('allows one insurer at a time, and another once the last has paid its last claim',()=>{
  const s=fresh();
  expect(b.allowed(s,b.launch(s))).toBe(false);
  sign(s,b.act(s,'runoff'));play(s);
  expect(b.allowed(s,b.launch(s))).toBe(false);
  while(desk(s).completed===undefined)play(s);
  sign(s,b.launch(s));twins(s);
  expect(s.businesses.cases.map(x=>x.status)).toEqual(['runoff','review']);
 });
});

describe('losing the right to write policies, and getting it back (A3)',()=>{
 const stopped=(s:GameState,why:string)=>{
  expect(line(s).status).toBe('suspended');
  expect(s.businesses.events.filter(e=>e.message.includes('suspended. ')).at(-1)?.message).toContain(why);
 };
 it('stops when the holding company loses its standing, goes on with its people and its costs, and restarts only on the player’s word',()=>{
  const s=fresh();
  s.cra.ratings[0]=CRA_RATINGS.indexOf('needsToImprove')+1;play(s);
  stopped(s,'FHC powers require capital, management and CRA clearance');
  play(s);
  expect(last(s)).toMatchObject({reason:'suspended',officers:3,seats:1,cost:14730000});
  expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  // No subsidiary takes new money while its owner's powers are barred.
  expect(b.allowed(s,b.fund(s,'capitalize',100000000))).toBe(false);
  s.cra.ratings[0]=CRA_RATINGS.indexOf('satisfactory')+1;play(s,2);
  expect(line(s).status).toBe('suspended');
  sign(s,b.act(s,'restart'));twins(s);
  expect(line(s).status).toBe('effective');
  expect(last(s).reason).toBe('');
 });
 it('stops at the close that finds its capital short; money alone restarts nothing',()=>{
  const s=b.open(terms,500000000+50000000+12860000-1);
  play(s);
  stopped(s,'Statutory capital under the required minimum');
  expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  // Capital for exactly what the next month costs and the cent it lacked.
  sign(s,b.fund(s,'capitalize',12860000+1));twins(s);
  expect(b.standing(s)).toMatchObject({surplus:500000000,excess:0});
  expect(line(s).status).toBe('suspended');
  play(s);
  // A month more and it is short again: the word to restart must find it whole.
  expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  sign(s,b.fund(s,'capitalize',300000000));play(s);
  sign(s,b.act(s,'restart'));twins(s);
  expect(line(s).status).toBe('effective');
 });
 it('refuses a restart signed on whole books that the month itself makes short',()=>{
  const s=b.open(terms,500000000+50000000+12860000-1);
  play(s);
  sign(s,b.fund(s,'capitalize',12860000+1));play(s);
  // Exactly whole: the word may be given, and at the lock the books still are.
  expect(b.standing(s).excess).toBe(0);
  sign(s,b.act(s,'restart'));play(s);
  expect(s.businesses.events.some(e=>e.message.includes('restarted'))).toBe(true);
  // The month's own costs then took it under again, and the close stopped it again.
  expect(b.standing(s).excess).toBe(-12860000);
  stopped(s,'Statutory capital under the required minimum');
 });
 it('stops the month its license runs out, and needs a new filing, its six months, the state’s answer and a restart',()=>{
  const s=b.working({...terms,insurer:{...mandate,expires:40}});
  sign(s,b.fund(s,'capitalize',400000000));play(s,40-s.meta.monthIndex);
  expect(line(s).status).toBe('effective');
  const evidence={state:'CA',licenses:['casualty'],expires:300} as {state:string;licenses:['casualty'];expires:number};
  const file=(over:object={})=>({business:{id:line(s).id,month:s.meta.monthIndex,action:'relicense' as const,evidence:{...evidence,...over}}});
  expect(b.allowed(s,file())).toBe(false);
  play(s);
  stopped(s,'Insurance license missing or expired');
  expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  for(const over of [{state:'NV'},{licenses:['life']},{licenses:['casualty','life']},{expires:s.meta.monthIndex+7}])expect(b.allowed(s,file(over))).toBe(false);
  sign(s,file());
  const filed=s.meta.monthIndex;
  twins(s);
  expect(line(s).relicensing).toMatchObject([{filed,due:filed+6,cost:25000,granted:null}]);
  expect(b.allowed(s,file())).toBe(false);
  while(s.meta.monthIndex<=filed+6){expect(b.allowed(s,b.act(s,'restart'))).toBe(false);play(s);}
  expect(line(s).relicensing?.at(-1)).toMatchObject({granted:true,restarted:null});
  expect(line(s).status).toBe('suspended');
  sign(s,b.act(s,'restart'));twins(s);
  expect(line(s)).toMatchObject({status:'effective',terms:{insurer:{expires:40}}});
  expect(need(engine.businesses(s).cases[0]?.insurer).license).toMatchObject({expires:300,bars:[]});
  // A conversion then carries the license as it was renewed.
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}});
  expect(line(s).terms.insurer).toEqual({...mandate,expires:300});
  twins(s);
 });
 it('stops when its own review is dropped, when compliance is weak and when a bill is unpaid',()=>{
  const s=fresh();
  // A department head keeps the review whatever the setting; run by hand, the player may drop it.
  sign(s,b.policy(s,{mode:'delegated',review:false}));play(s);
  expect(last(s)).toMatchObject({review:true,finding:false,cost:14730000});
  sign(s,b.policy(s,{mode:'manual',review:false}));play(s);
  expect(line(s).status).toBe('suspended');expect(last(s)).toMatchObject({review:false,finding:true,cost:14730000-600000});
  sign(s,b.policy(s,{review:true}));play(s);
  sign(s,b.act(s,'restart'));play(s);
  expect(line(s).status).toBe('effective');
  s.compliance.strength.fill(.5);play(s);
  expect(line(s).status).toBe('suspended');
  // Nor does it take on anybody while an incident at the bank is unresolved.
  const struck=fresh();struck.incidents.tail=1;play(struck);
  expect([line(struck).status,last(struck).finding]).toEqual(['suspended',true]);
  // The bank's own hold on growth, and a run on it, are not the insurer's.
  const x=fresh();
  x.enforcement.held=1 as never;play(x);
  expect(line(x).status).toBe('effective');
 });
});

describe('its people and its end',()=>{
 it('pays its officers from the start and its teams once hired, by route',()=>{
  const s=b.open(),paid=need(desk(s).paid);
  play(s,5);
  // $660,000 and then $830,000 a year with their loading, $50,000 for systems and $6,000 for the review.
  expect(desk(s).history.map(h=>[h.month-paid,h.officers,h.seats,h.payroll,h.cost,h.reason])).toEqual([[1,3,0,7260000,12860000,'Hiring'],[2,3,0,7260000,12860000,'Hiring'],[3,3,0,7260000,12860000,'Hiring'],[4,3,1,9130000,14730000,''],[5,3,1,9130000,14730000,'']]);
  const lifted=b.working({...terms,route:{...liftout,producers:3}});
  expect(last(lifted)).toMatchObject({officers:3,seats:3,payroll:12870000});
  // A partner's insurer has one officer and one adjuster, at once, and the lead company's systems.
  const shared=b.working({...terms,route:partner});
  expect(desk(shared).history.map(h=>[h.officers,h.seats,h.payroll,h.cost])).toEqual(Array.from({length:5},()=>[1,1,3135000,3135000+1500000+600000]));
 });
 it('winds down once: severance and a month of the vendor, then all it has goes home on a new order',()=>{
  const s=fresh(),from=s.meta.monthIndex;
  expect(b.allowed(s,b.fund(s,'distribute',1000))).toBe(false);
  sign(s,b.act(s,'runoff'));twins(s);
  expect(last(s)).toMatchObject({month:from,reason:'runoff',payroll:4*9130000,cost:4*9130000+5000000});
  expect(desk(s)).toMatchObject({exit:from,officers:0,seats:0});expect(desk(s).completed).toBeUndefined();
  expect(b.standing(s).required).toBe(500000000);
  // Nothing is asked of a company that is winding down.
  expect(b.allowed(s,b.policy(s,{margin:3}))).toBe(false);
  expect(b.allowed(s,b.fund(s,'distribute',1000))).toBe(false);
  twins(s);
  expect(last(s)).toMatchObject({cost:0,officers:0});expect(desk(s).completed).toBe(from+1);
  expect(b.standing(s)).toMatchObject({required:0,ratio:null,level:''});
  const left=b.balance(child(s).ledger,'1120'),before=b.balance(need(s.organization.parent).ledger,'1120');
  expect(need(engine.businesses(s).cases[0]?.entity).distributionCeiling).toBe(left);
  expect(b.allowed(s,b.fund(s,'capitalize',1000))).toBe(false);
  // Paid-in capital goes home too. Neither the license nor the holding company's standing is asked for again.
  s.cra.ratings[0]=CRA_RATINGS.indexOf('needsToImprove')+1;play(s);
  expect(s.organization.restrictedSince).not.toBeNull();
  sign(s,b.fund(s,'distribute',left));twins(s);
  expect(b.balance(child(s).ledger,'1120')).toBe(0);
  expect(b.balance(need(s.organization.parent).ledger,'1120')).toBeGreaterThan(before+left-10000000);
  play(s,3);engine.load(engine.save(s));
 });
 it('closes a company that was formed and never set up, and one that was licensed and never formed',()=>{
  const s=b.licensed();
  const bare=engine.load(engine.save(s));
  sign(bare,b.act(bare,'runoff'));twins(bare);
  expect(bare.entityBooks).toBeUndefined();
  expect(b.allowed(bare,b.launch(bare))).toBe(true);
  sign(s,b.fund(s,'capitalize',600000000));play(s,2);
  expect(desk(s)).toMatchObject({history:[],officers:0});expect(desk(s).paid).toBeUndefined();
  sign(s,b.act(s,'runoff'));twins(s);
  expect(desk(s).completed).toBe(desk(s).exit);
  sign(s,b.fund(s,'distribute',600000000));twins(s);
  expect(b.balance(child(s).ledger,'1120')).toBe(0);
 });
 it('converts to a lead insurer’s partner: its own company winds down and another is formed',()=>{
  const s=fresh(),convert={business:{id:1,month:s.meta.monthIndex,action:'convert' as const,counterparty:'lead',bankShare:.4,setupCents:10000000}};
  sign(s,convert);
  expect(line(s).terms).toEqual({line:'insurer',insurer:mandate,route:partner});
  const signed=s.meta.monthIndex;
  twins(s);
  expect(s.businesses.cases.map(x=>x.status)).toEqual(['runoff','review']);
  b.clear(s);
  expect(need(line(s).effective)-signed).toBeGreaterThanOrEqual(6+3);
  sign(s,b.fund(s,'capitalize',600000000));play(s);
  sign(s,b.fund(s,'commit',10000000));twins(s,2);
  expect(s.entityBooks?.insurers?.map(d=>[d.id,d.completed!==undefined])).toEqual([[1,true],[2,false]]);
  expect(last(s,1)).toMatchObject({officers:1,seats:1});
 });
 describe('without the money for a bill',()=>{
  // The same company under a minimum of $10,000, so that it can run out of money before a state stops it.
  const q=bankConfig.insurer,poor=insurerBench({...bankConfig,insurer:{...q,license:{...q.license,surplus:1000000}}}),e=poor.engine;
  const both=(s:GameState,months=1)=>{
   const copy=e.load(e.save(s));
   expect(e.forecast(e.loadForecast(e.forecastPacket(s)),{months:2})).toEqual(e.forecast(s,{months:2}));
   poor.play(s,months);poor.play(copy,months);expect(e.hash(copy)).toBe(e.hash(s));
  };
  // So much is left after two months of its officers and systems.
  const drained=(left=5000000)=>{const s=poor.open(terms,50000000+2*12860000+left);poor.play(s,2);expect(poor.balance(child(s).ledger,'1120')).toBe(left);return s;};
  it('owes more than it has: its state takes it over at that close and winds it up the month after',()=>{
  const s=drained();
  both(s);
  expect(last(s)).toMatchObject({cost:12860000,paid:5000000,unpaid:7860000});
  expect(poor.balance(child(s).ledger,'2320')).toBe(-7860000);
  expect(line(s).status).toBe('suspended');expect(desk(s).seized).toBe(last(s).month);
  expect(poor.allowed(s,poor.fund(s,'capitalize',700000000))).toBe(false);
  both(s);
  expect(last(s)).toMatchObject({cost:0,paid:0,unpaid:0,finding:true,estate:-7860000});
  expect(desk(s).completed).toBe(last(s).month);expect(poor.balance(child(s).ledger,'2320')).toBe(0);
  });
  it('is kept from that by money that is there before the close, and goes on once restarted',()=>{
  const y=drained();
  poor.sign(y,poor.fund(y,'capitalize',700000000));both(y,2);
  expect(last(y).unpaid).toBe(0);expect(desk(y).seized).toBeUndefined();expect(line(y).status).toBe('suspended');
  poor.sign(y,poor.act(y,'restart'));both(y);expect(line(y).status).toBe('effective');
  });
  it('may be given what its minimum lacks as it winds down, and no more; with less than its notice costs it is its state’s',()=>{
  // Winding down it may be given what its minimum lacks, and no more. With less than its notice costs it is its state's.
  const x=drained(4*7260000+5000000+500000);
  poor.sign(x,poor.act(x,'runoff'));poor.play(x);
  const lack=0-poor.standing(x).excess;
  expect(last(x).unpaid).toBe(0);expect(lack).toBe(500000);
  expect(poor.allowed(x,poor.fund(x,'capitalize',lack+1))).toBe(false);
  poor.sign(x,poor.fund(x,'capitalize',lack));both(x);
  expect(desk(x).completed).toBe(last(x).month);expect(poor.balance(child(x).ledger,'1120')).toBe(1000000);
  const z=drained();
  poor.sign(z,poor.act(z,'runoff'));both(z);
  expect(last(z)).toMatchObject({reason:'runoff',unpaid:4*7260000});expect(desk(z).seized).toBe(last(z).month);
  both(z);
  expect(last(z).estate).toBe(-4*7260000);expect(desk(z).completed).toBe(last(z).month);
  });
 });

});

describe('beside the group’s other lines',()=>{
 it('shares no power and no capital with a dealer of the same holding company',()=>{
  const s=b.licensed(),id=line(s).id;
  sign(s,b.fund(s,'capitalize',800000000));play(s);
  sign(s,b.fund(s,'commit',50000000));play(s);
  sign(s,b.launch(s,dealerCompany));play(s);b.clear(s);
  const other=need(s.businesses.cases.at(-1)).id;
  // Both in one batch of orders.
  sign(s,{entityOrders:[{id,month:s.meta.monthIndex,action:'capitalize',amount:100000000},{id:other,month:s.meta.monthIndex,action:'capitalize',amount:100000000}]});twins(s);
  expect(s.entityBooks?.children.map(x=>x.scope)).toEqual([id,other]);
  sign(s,{entityOrders:[{id:other,month:s.meta.monthIndex,action:'commit',amount:10000000}]});play(s,3);
  need(line(s,id).terms.insurer).expires=s.meta.monthIndex;
  expect(engine.businesses(s).cases.map(x=>x.status)).toEqual(['effective','effective']);
  expect(department.line).toBe('muniDealer');
  expect(bankConfig.insurer.license.surplus).toBe(500000000);
 });
});
