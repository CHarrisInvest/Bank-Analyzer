import {describe,expect,it} from 'vitest';
import {bankConfig,type BusinessTerms,type UnderwriterOrder} from '@denovo/config';
import type {DecisionPatch,GameState} from '../src/index';
import {credit,debit,post,type Ledger} from '../src/accounting/ledger';
import {close,drawable,solicit,type Mandate,type Position} from '../src/businesses/capital-markets-book';
import {clearUnderwriting,costUnderwriting,invalidUnderwriting,lockUnderwriting,settleUnderwriting} from '../src/businesses/capital-markets';
import {cents} from '../src/core/money';
import {ask,balance,bench,bounds,child,company,desk,last,mandate,need,take,terms} from '../bin/capital-markets';
import {setup} from '../bin/servicing';

const b=bench(),{engine,play,sign}=b,c=engine.catalog,q=bankConfig.capitalMarkets,rates=need(setup.rates);
type Order=Omit<UnderwriterOrder,'id'|'month'>;
const both=[terms,company];

describe('an order and what is signed after it in the same month',()=>{
 /** Saved, reloaded and sent to the worker between the orders and the month: each copy must be the same game. */
 function survives(s:GameState,months=2){
  const before=engine.hash(s),copy=engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(before);
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(engine.forecast(s,{months:2}));
  expect(engine.hash(s)).toBe(before);
  for(let i=0;i<months;i++){play(s);play(copy);expect(engine.hash(copy)).toBe(engine.hash(s));}
  engine.load(engine.save(s));
 }
 const under=(s:GameState,o:Order):DecisionPatch=>({underwriting:{id:1,month:s.meta.monthIndex,...o}});
 const renew:Order={renew:{clearing:mandate.clearing,expires:300,accepted:true}};
 const orders:Record<string,(s:GameState)=>Order>={
  takes:s=>({takes:[take(need(last(s).offers[0]))]}),policy:()=>({policy:bounds}),renew:()=>renew,clear:s=>({clear:[need(last(s).book[0]).issuer]})};
 const instructions={
  runoff:(month:number)=>({id:1,month,action:'runoff' as const}),
  convert:(month:number)=>({id:1,month,action:'convert' as const,counterparty:'lead',bankShare:.4,setupCents:1000000}),
  restart:(month:number)=>({id:1,month,action:'restart' as const})};
 /** A desk that holds bonds, with a client waiting; suspended for want of a review where asked, and the review back in place. */
 function ready(t:BusinessTerms,suspended=false){
  const s=b.working(t);
  b.send(s,{takes:ask(s,{security:'go',par:150000000}).map(take)});
  if(suspended){
   b.send(s,{policy:{...bounds,mode:'manual',review:false}});
   expect(need(s.businesses.cases[0]).status).toBe('suspended');
   b.send(s,{policy:{...bounds,mode:'manual'}});
   expect(last(s)).toMatchObject({finding:false,evidence:{reason:'suspended'}});
  }
  ask(s,{security:'go',par:150000000});
  expect(last(s).book).toHaveLength(1);
  return engine.save(s);
 }
 for(const t of both)for(const act of ['runoff','convert'] as const)it('keeps every kind of order through a save and a forecast packet when a '+act+' follows it, which then ends it: '+t.line,()=>{
  const bytes=ready(t);
  for(const [kind,order] of Object.entries(orders)){
   const s=engine.load(bytes),month=s.meta.monthIndex;
   sign(s,under(s,order(s)));
   sign(s,{business:instructions[act](month)});
   expect(desk(s).pending).toBeDefined();
   survives(s);
   const h=need(desk(s).history.find(h=>h.month===month));
   expect([kind,h.order,h.deals,h.evidence.reason,h.expires]).toEqual([kind,undefined,[],'runoff',mandate.expires]);
  }
 });
 for(const t of both)it('keeps a policy, a renewal or a clearance when the restart of a suspended desk follows it, and carries both out: '+t.line,()=>{
  const bytes=ready(t,true);
  for(const kind of ['policy','renew','clear'] as const){
   const s=engine.load(bytes),month=s.meta.monthIndex,o=need(orders[kind])(s);
   sign(s,under(s,o));
   sign(s,{business:instructions.restart(month)});
   survives(s);
   expect(need(desk(s).history.find(h=>h.month===month))).toMatchObject({order:{id:1,month,...o},evidence:{reason:''}});
   expect(need(s.businesses.cases[0]).status).toBe('effective');
  }
 });
 for(const t of both)it('refuses an order once the desk’s own instruction is signed, and a saved one that could not have been given: '+t.line,()=>{
  const bytes=ready(t);
  for(const act of ['runoff','convert'] as const)for(const order of Object.values(orders)){
   const s=engine.load(bytes);
   sign(s,{business:instructions[act](s.meta.monthIndex)});
   expect(engine.submitDecisions(s,under(s,order(s))).ok).toBe(false);
  }
  const spoil=(kind:string,f:(o:UnderwriterOrder,s:GameState)=>void,act:'runoff'|undefined='runoff',from=bytes)=>{
   const s=engine.load(from);
   sign(s,under(s,need(orders[kind])(s)));
   if(act)sign(s,{business:instructions[act](s.meta.monthIndex)});
   expect(invalidUnderwriting(c,s,false,false)).toBe(false);
   f(need(desk(s).pending),s);
   expect(invalidUnderwriting(c,s,false,false),kind).toBe(true);
   return s;
  };
  expect(()=>engine.load(engine.save(spoil('takes',o=>{need(o.takes?.[0]).par+=500000;})))).toThrow('Invalid underwriting close');
  for(const act of ['runoff',undefined] as const){
   spoil('takes',o=>{need(o.takes?.[0]).par+=500000;},act);
   spoil('takes',o=>{need(o.takes?.[0]).spread+=.000001;},act);
   spoil('takes',o=>{need(o.takes?.[0]).issuer++;},act);
   spoil('takes',o=>{need(o.takes?.[0]).security='revenue';},act);
   spoil('takes',o=>{o.month--;},act);
   spoil('takes',o=>{o.id=2;},act);
   spoil('takes',o=>{o.policy=bounds;},act);
   spoil('policy',o=>{need(o.policy).utilization=2;},act);
   spoil('renew',o=>{need(o.renew).expires=mandate.expires;},act);
   spoil('renew',o=>{need(o.renew).clearing='another agent';},act);
   spoil('clear',o=>{need(o.clear)[0]=1;},act);
  }
  // A take signed by a desk that was suspended, whatever is asked of it afterwards.
  for(const restart of [false,true]){
   const s=engine.load(ready(t,true)),month=s.meta.monthIndex;
   expect(engine.submitDecisions({...s},under(s,need(orders.takes)(s))).ok).toBe(false);
   if(restart)sign(s,{business:instructions.restart(month)});
   desk(s).pending={id:1,month,...need(orders.takes)(s)};
   expect(()=>engine.load(engine.save(s))).toThrow();
  }
 });
 for(const action of ['capitalize','distribute','advance'] as const)it('goes with an entity order of the same month, whichever is signed first: '+action,()=>{
  const bytes=ready(company);
  for(const [kind,order] of Object.entries(orders)){
   const s=engine.load(bytes),month=s.meta.monthIndex,patches=[under(s,order(s)),{entityOrders:[{id:1,month,action,amount:1000000}]}];
   // 2026-12-25, Stage 34 (U4): what is signed is what settles. It has no earnings to pay out: a dividend is refused as it is signed, beside whatever else; until then it was accepted, and refused at 11a.
   if(action==='distribute'){expect(engine.submitDecisions({...s},need(patches[1])).ok).toBe(false);sign(s,need(patches[0]));expect(engine.submitDecisions({...s},need(patches[1])).ok).toBe(false);continue;}
   for(const p of kind==='policy'?patches:patches.reverse())sign(s,p);
   // The two bodies’ instructions wait for one another: no runoff joins an entity order.
   expect(engine.submitDecisions({...s},{business:instructions.runoff(month)}).ok).toBe(false);
   survives(s,1);
   expect(last(s).order).toBeDefined();
  }
 });
 it('renews while it is suspended in arrears and capitalized for what it owes',()=>{
  const s=b.open(company,45000000);
  while(need(s.businesses.cases[0]).status==='effective')play(s);
  expect(last(s).unpaid).toBeGreaterThan(0);
  sign(s,under(s,renew));
  sign(s,{entityOrders:[{id:1,month:s.meta.monthIndex,action:'capitalize',amount:100000000}]});
  survives(s);
  expect(last(s).expires).toBe(300);
 });
 it('goes on forecasting years after a department has wound down, when the worker’s copy no longer holds the months it worked in',()=>{
  const s=b.working(terms);
  b.send(s,{takes:ask(s,{security:'go',par:150000000}).map(take)});
  sign(s,{business:instructions.runoff(s.meta.monthIndex)});
  play(s,40);
  const packet=engine.loadForecast(engine.forecastPacket(s)),closed=need(desk(packet).completed);
  expect(packet.bank.ledger.periods[closed+1]).toBeUndefined();
  expect(desk(packet).history).toEqual(desk(s).history);
  survives(s,1);
 });
 it('sends the worker the last years of a long history and no more, on which it forecasts the same',()=>{
  // As many months as the tax rules look back on: what a subsidiary's own books keep in the same copy.
  const s=b.working(),keep=bankConfig.tax.valuationAllowance.lookbackMonths;
  play(s,keep);
  const all=desk(s).history,sent=desk(engine.loadForecast(engine.forecastPacket(s))).history;
  expect(keep).toBe(36);
  expect(all.length).toBeGreaterThan(keep+3);
  expect(sent).toEqual(all.slice(-keep));
  survives(s,1);
 });
 it('goes with an offer to sell the desk and the runoff that follows',()=>{
  const s=engine.load(ready(terms)),month=s.meta.monthIndex;
  sign(s,under(s,need(orders.takes)(s)));
  sign(s,{business:{id:1,month,action:'offer',share:1,askingCents:100}});
  sign(s,{business:instructions.runoff(month)});
  survives(s);
 });
});

describe('what a save may say a close was',()=>{
 const m=bench(bankConfig,true);
 for(const t of both)it('ties each saved field to the flow, the terms in force, the economy and the books: '+t.line,()=>{
  const s=m.working(t);
  m.sign(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:bounds}});m.play(s,16);
  const rows=()=>desk(s).history;
  const spoil=(name:string,f:(rows:ReturnType<typeof desk>['history'],s:GameState)=>void)=>{
   const x=structuredClone(s),books=need(x.entityBooks);
   // As a file holds it: each month's figures its own copy.
   x.entityBooks={...books,underwriters:JSON.parse(JSON.stringify(books.underwriters)) as NonNullable<typeof books.underwriters>};
   f(desk(x).history,x);
   expect(invalidUnderwriting(m.engine.catalog,x,false,false),name).toBe(true);
   return x;
  };
  expect(invalidUnderwriting(m.engine.catalog,s,false,false)).toBe(false);
  m.engine.load(m.engine.save(s));
  expect(()=>m.engine.load(m.engine.save(spoil('spread of 90%',h=>{need(need(h.at(-1)).offers[0]).spread=.9;})))).toThrow('Invalid underwriting close');
  const used=rows().findIndex(h=>h.evidence.cash>0);
  expect(used).toBeGreaterThan(-1);
  const offer=(name:string,f:(x:Mandate)=>void)=>{spoil(name,h=>{f(need(need(h.at(-1)).offers[0]));});};
  offer('spread between two quotes',x=>{x.spread+=1e-9;});
  offer('no size of the flow',x=>{x.par=475000000;x.qualified=x.security==='go';});
  offer('a size under the least',x=>{x.par=149500000;x.qualified=x.security==='go';});
  offer('a size over the most',x=>{x.par=4500500000;x.qualified=false;});
  offer('a term of its own',x=>{x.months=84;});
  offer('a security of another line',x=>{x.security='corporate';x.qualified=false;});
  offer('the wrong tax treatment',x=>{x.qualified=!x.qualified;});
  offer('a number that is not next',x=>{x.issuer+=40;});
  spoil('a client missing from the count',h=>{const last=need(h.at(-1));last.offers=last.offers.length>1?last.offers.slice(1):last.offers.map(x=>({...x,issuer:x.issuer+1}));});
  spoil('a client before there was a team',h=>{const x=need(need(h.at(-1)).offers[0]),first=need(h[0]);first.offers=[{...x,issuer:(first.month+1)*1000+1}];});
  spoil('cash',h=>{need(h[used]).evidence.cash+=t===company?1:1e13;});
  spoil('cash in a month that asked for none',h=>{need(h[0]).evidence.cash=1;});
  spoil('last month’s pace',h=>{const x=need(h.at(-1));x.physical++;x.evidence.slots=x.physical;});
  spoil('an old month’s pace',h=>{const x=need(h.at(-5));x.physical=9;x.evidence.slots=9;});
  spoil('places',h=>{need(h.at(-1)).evidence.slots--;});
  spoil('capital',h=>{need(h.at(-1)).evidence.capital++;});
  spoil('standing',h=>{need(h.at(-1)).evidence.well=false;});
  spoil('no reason',h=>{need(h[0]).evidence.reason='';});
  spoil('an invented reason',h=>{need(h[0]).evidence.reason='Weather';});
  spoil('a finding without its suspension',h=>{need(h.at(-1)).finding=true;});
  spoil('a review nobody asked for',h=>{need(h.at(-1)).review=false;});
  spoil('how busy the market was',h=>{need(h.at(-5)).busy+=1e-6;});
  spoil('how busy it is',h=>{need(h.at(-1)).busy+=1e-6;});
  spoil('an old price',h=>{const row=need(h.at(-6));row.rates={...row.rates,prime:row.rates.prime+.001};});
  spoil('an old yield',h=>{const row=need(h.at(-6));row.rates={...row.rates,curveYields:row.rates.curveYields.map(y=>y+1e-6)};});
  spoil('the queue',h=>{need(h.at(-1)).queue++;});
  spoil('a forced clearance of nothing',h=>{need(h[0]).forced=true;});
  const kept=rows().findLastIndex(h=>h.luck.length>0);
  expect(kept).toBeGreaterThan(-1);
  spoil('a draw above one for an issuer that did not fail',h=>{need(h[kept]).luck[0]=1.01;});
  spoil('a failure of nothing',h=>{need(h[0]).failed='Closing failed for want of cash';});
  spoil('the day the team joins',(_,s)=>{desk(s).hire=need(desk(s).hire)+1;});
  spoil('no day at all',(_,s)=>{delete desk(s).hire;});
  spoil('the standing bounds',(_,s)=>{desk(s).policy.commitment++;});
  spoil('who decides',(_,s)=>{desk(s).policy.mode=s.settings.modes.staffing==='delegated'?'manual':'delegated';});
  spoil('an old month’s bounds',h=>{need(h.at(-5)).policy.inventory++;});
  spoil('bounds before any were set',h=>{need(h[0]).policy.commitment=1;});
  spoil('an exception nobody signed',h=>{need(h.at(-1)).policy.override=true;});
 });
 it('numbers clients in turn in the worker’s copy too, and lets none ask a desk that is winding down',()=>{
  const s=b.working(),off=(x:GameState,packet:boolean)=>invalidUnderwriting(c,x,packet,false);
  ask(s,{security:'go',par:150000000},{security:'go',par:150000000});
  expect(off(s,true)).toBe(false);
  need(last(s).offers[1]).issuer++;
  expect(off(s,true)).toBe(true);
  ask(s);
  // Nor can a month that signed nothing have failed to close.
  last(s).failed='Closing failed for want of cash';
  expect(off(s,false)).toBe(true);
  last(s).failed='';
  // A review the player had stopped was neither made nor paid for.
  b.send(s,{policy:{...bounds,review:false}});ask(s);
  expect(off(s,false)).toBe(false);
  const x=structuredClone(s),h=last(x);
  h.review=true;h.cost+=q.review;h.paid+=q.review;
  expect(off(x,false)).toBe(true);
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'runoff'}});play(s);
  expect(off(s,false)).toBe(false);
  ask(s,{security:'go',par:150000000});
  expect(off(s,false)).toBe(true);
 });
 it('lets who decides change between orders, and an exception for a month leave the standing terms',()=>{
  const s=b.working();
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:bounds}});play(s);
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:{...bounds,utilization:.5,override:true}}});play(s);
  expect(desk(s).policy).toEqual(bounds);
  engine.load(engine.save(s));
  for(const staffing of ['delegated','manual','policy'] as const){
   sign(s,{modes:{staffing}});
   engine.load(engine.save(s));play(s);
   expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  }
 });
 it('takes every client the flow draws, in calm and stressed markets, and none a step outside it',()=>{
  let seed=11;
  const draw=()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
  for(const widen of [0,.01,.04]){
   const r={...rates,creditSpread:bankConfig.marketDynamics.loans.nonbank.normalSpread+widen};
   for(let i=0;i<300;i++)for(const x of solicit(c,r,i,3,2,1,draw))expect(drawable(c,r,x)).toBe(true);
  }
  // $3M less half is the least and $30M and half again the most; 60 bp moves 15% either way.
  const x:Mandate={issuer:1001,kind:'underwriting',security:'go',qualified:true,par:150000000,months:60,spread:.0051};
  const ok=(o:Partial<Mandate>)=>drawable(c,rates,{...x,...o});
  expect([ok({}),ok({par:149500000}),ok({spread:.0069}),ok({spread:.005099}),ok({spread:.006901})]).toEqual([true,false,true,false,false]);
  expect([ok({par:4500000000,qualified:false}),ok({par:4500500000,qualified:false}),ok({par:450000000}),ok({par:450500000})]).toEqual([true,false,true,false]);
 });
});

describe('the end of a bond’s life with the dealer',()=>{
 const run=(p:Partial<Position>,month:number)=>close(c,{month,deals:[],partner:false,clears:[],all:false,rates,noise:[],forced:false},
  [{issuer:7,security:'go',qualified:true,coupon:.034,due:200,opened:10,par:100000000,value:99000000,...p}]);
 it('sells a third a month for eleven months and all that is left in the twelfth',()=>{
  expect(q.distribution.age).toBe(12);
  const eleventh=run({},21),twelfth=run({},22);
  expect(eleventh.sales).toMatchObject([{par:33000000,all:false}]);
  expect(eleventh.book).toMatchObject([{par:67000000}]);
  expect(twelfth.sales).toMatchObject([{par:100000000,all:true,kept:0,basis:99000000}]);
  expect(twelfth.book).toEqual([]);
  // At the deeper concession: a point under the market, not a quarter.
  expect(need(twelfth.sales[0]).proceeds/need(run({},21).sales[0]).proceeds*.33).toBeCloseTo(.99/.9975,3);
 });
 it('is repaid at par in the month it comes due, with its last coupon, whatever yields are',()=>{
  const high={...rates,curveYields:rates.curveYields.map(y=>y+.03)};
  const x=close(c,{month:30,deals:[],partner:false,clears:[],all:false,rates:high,noise:[],forced:false},
   [{issuer:7,security:'revenue',qualified:false,coupon:.036,due:30,opened:25,par:100000000,value:97000000}]);
  expect(x.sales).toEqual([{issuer:7,interest:300000,par:100000000,basis:97000000,proceeds:100000000,kept:0,all:true}]);
  expect(x).toMatchObject({trading:3000000,inventory:0,cash:100300000,book:[]});
 });
 it('sells the last bonds one denomination at a time where a third of them is less',()=>{
  expect(q.flow.denomination).toBe(500000);
  expect(run({par:1500000,value:1490000},15).sales).toMatchObject([{par:500000,all:false}]);
  expect(run({par:1500000,value:1490000},15).book).toMatchObject([{par:1000000}]);
  expect(run({par:1000000,value:990000},16)).toMatchObject({sales:[{par:500000}],book:[{par:500000}]});
  expect(run({par:500000,value:495000},17)).toMatchObject({sales:[{par:500000,all:false,kept:0}],book:[]});
 });
});

describe('what stops a signature or a closing',()=>{
 const signs=(s:GameState,par=300000000)=>{sign(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:ask(s,{security:'go',par}).map(take)}});return s;};
 const plan=(s:GameState)=>{lockUnderwriting(c,s);return need(desk(s).plan);};
 it('signs nothing while depositors run or the supervisor holds the bank’s growth',()=>{
  expect(plan(signs(b.working())).deals).toHaveLength(1);
  for(const [reason,f] of [['Funding interruption',(s:GameState)=>{s.runs.player.months=1;}],['Supervisory hold',(s:GameState)=>{s.enforcement.held=1;}]] as const){
   const s=signs(b.working());
   f(s);
   expect(plan(s)).toMatchObject({deals:[],evidence:{reason,slots:0,cash:0},refusals:[{by:'order',reason}]});
  }
 });
 it('signs at most four fifths of what its team could close where a department head decides, and all of it by a policy',()=>{
  expect(q.limits.pace).toBe(.8);
  const signed=(mode:'policy'|'delegated')=>{
   const s=b.working(),xs=ask(s,{security:'go',par:200000000},{security:'go',par:210000000},{security:'go',par:220000000});
   const h=b.send(s,{policy:{...bounds,mode,commitment:300000000,inventory:2000000000}});
   // Three places, and dearest first: 80% of three is two whole ones.
   expect(h.evidence.slots).toBe(3);
   return [h.deals.map(d=>xs.findIndex(x=>x.issuer===d.mandate.issuer)),h.refusals.map(r=>[xs.findIndex(x=>x.issuer===r.issuer),r.reason])];
  };
  expect(signed('policy')).toEqual([[2,1,0],[]]);
  expect(signed('delegated')).toEqual([[2,1],[[0,'House pace']]]);
 });
 it('leaves the second of two desks on one bank only the cash the first has not taken',()=>{
  const s=signs(b.working());
  const {b:first,d}={b:need(s.businesses.cases[0]),d:desk(s)};
  s.businesses={...s.businesses,cases:[first,{...structuredClone(first),id:2}]};
  s.entityBooks={...need(s.entityBooks),underwriters:[d,{...structuredClone(d),id:2,pending:{...need(d.pending),id:2}}]};
  lockUnderwriting(c,s);
  const [one,two]=[desk(s).plan,desk(s,1).plan].map(need);
  expect(one?.deals).toHaveLength(1);
  // The first signs for $3,000,000 and pays its team: the second has that much less, before its own month's costs, which are the same.
  expect(need(one).evidence.cash-need(two).evidence.cash).toBe(300000000+need(one).cost);
 });
 const net=(l:Ledger)=>c.chart.leaves.reduce((n,a)=>n+(a.class==='asset'||a.class==='liability'?Number(l.balances[a.leaf]):0),0);
 const deposits=(l:Ledger)=>c.chart.leaves.reduce((n,a)=>n-(c.deposits.some(p=>p.ledger.balance===a.code)?Number(l.balances[a.leaf]):0),0);
 /** The invented bank still has more equity than deposits. Part of one turned into the other makes it a bank held to the limits on its mix of funding, with the same assets. */
 function grown(s:GameState){
  const l=s.bank.ledger,n=cents(Math.ceil((net(l)-deposits(l))/2)+100000000);
  post(c.chart,l,{period:s.meta.monthIndex,phase:'lockDecisions',source:'test.grown',lines:[debit(c.roles.surplus,n),credit(need(c.deposits[0]).ledger.balance,n)]});
  expect(deposits(l)).toBeGreaterThan(net(l));
  return s;
 }
 const floor=(s:GameState,liquidity:number)=>{const d=need(s.decisions);s.decisions={...d,liquidityLimits:{...d.liquidityLimits,liquidity}};return s;};
 /** The desk's own steps of a month, with `between` after its costs are paid. */
 function settles(s:GameState,between:(s:GameState)=>void){
  lockUnderwriting(c,s);clearUnderwriting(s,null);costUnderwriting(c,s);between(s);settleUnderwriting(c,s,null);
  return last(s);
 }
 it('keeps a subsidiary’s unsold bonds within half of the equity it has left, and clears them one cent under it',()=>{
  const bytes=engine.save(signs(b.working(company),150000000));
  const at=(equity:number)=>settles(engine.load(bytes),x=>{
   // A claim against it, not a loss of cash: only the house limit is in question.
   const l=child(x).ledger,now=net(l);
   post(c.chart,l,{period:x.meta.monthIndex,phase:'opex',source:'test.claim',lines:[debit('8390',cents(now-equity)),credit('2310',cents(now-equity))]});
  });
  const free=at(400000000),kept=free.inventory,result=free.fee+free.interest+free.trading-free.execution-free.payout;
  expect(free).toMatchObject({forced:false});
  expect(kept).toBeGreaterThan(0);
  const least=2*kept-result;
  expect(at(least)).toMatchObject({forced:false,inventory:kept});
  expect(at(least-1)).toMatchObject({forced:true,failed:'',inventory:0});
 });
 it('clears what is left rather than fall under the bank’s floor on liquid assets, though the cash is there',()=>{
  const bytes=engine.save(signs(b.working()));
  const at=(share:number)=>{
   const s=grown(engine.load(bytes)),h=settles(s,x=>{floor(x,share);});
   expect(balance(engine,s.bank.ledger,'1120')).toBeGreaterThan(300000000);
   return h;
  };
  expect(at(0)).toMatchObject({forced:false});
  expect(at(0).inventory).toBeGreaterThan(0);
  expect(at(.99)).toMatchObject({forced:true,failed:'',inventory:0});
 });
 it('holds a bank to that floor only once its deposits exceed its equity, as every other use of its cash does',()=>{
  const young=signs(b.working()),old=grown(engine.load(engine.save(young)));
  expect(deposits(young.bank.ledger)).toBeLessThan(net(young.bank.ledger));
  expect(plan(floor(old,.99))).toMatchObject({deals:[],evidence:{cash:0},refusals:[{reason:'Cash'}]});
  const free=plan(floor(young,.99));
  expect(free.evidence.cash).toBeGreaterThan(300000000);
  expect(free.deals).toHaveLength(1);
 });
});
