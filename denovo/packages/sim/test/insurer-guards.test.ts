import {describe,expect,it} from 'vitest';
import {bankConfig,insurerConfig as q} from '@denovo/config';
import {createEngine,type DecisionPatch,type GameState} from '../src/index';
import {company as dealerCompany,need} from '../bin/capital-markets';
import {child,desk,example,house,insurerBench,last,line,mandate,terms} from '../bin/insurer';
import {setup} from '../bin/servicing';
import {settleEntities} from '../src/businesses/settle';
import {createCalendar} from '../src/core/time';
import {fundingMix} from '../src/bank/liquidity';
import {collateralPosition} from '../src/bank/pledging';
import {deskCash} from '../src/businesses/service';
import {INSURANCE} from '../src/businesses/insurer-capital';
import {allocate,unpack} from '../src/businesses/profit';
import {beforeInsurance} from './previous-books';

const b=insurerBench(),{engine,play,sign,c}=b;
const worked=engine.save(b.working()),licensed=engine.save(b.licensed());
const fresh=()=>engine.load(worked);
function twins(s:GameState,months=1){
 const copy=engine.load(engine.save(s));
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(engine.forecast(s,{months:2}));
 play(s,months);play(copy,months);
 expect(engine.hash(copy)).toBe(engine.hash(s));
}

describe('money kept apart from the bank’s (A5)',()=>{
 it('leaves the bank to the cent as it is without the company: deposits, cash, liquidity, room to borrow, capital, weights and category',()=>{
  const s=engine.load(licensed),alone=engine.load(licensed);
  sign(s,b.fund(s,'capitalize',800000000));play(s);
  sign(s,b.fund(s,'commit',50000000));play(s,14);play(alone,15);
  expect(last(s).cost).toBe(14730000);
  expect(s.bank).toEqual(alone.bank);
  expect(engine.capital(s)).toEqual(engine.capital(alone));
  const mix=(x:GameState)=>fundingMix(c,x.bank,x.rates,collateralPosition(c,x.bank,x.rates));
  expect(mix(s)).toEqual(mix(alone));
  // The parent alone paid for it, and nothing the company holds is the parent's to spend.
  const cash=(x:GameState)=>b.balance(need(x.organization.parent).ledger,'1120'),room=(x:GameState)=>need(x.organization.parent?.review).capacity;
  expect(cash(alone)-cash(s)).toBe(800000000);
  expect(room(alone)-room(s)).toBe(800000000);
  expect(b.balance(child(s).ledger,'1120')).toBe(800000000-50000000-3*12860000-10*14730000);
  for(const code of Object.values(INSURANCE))for(const l of [s.bank.ledger,need(s.organization.parent).ledger])expect(b.balance(l,code)).toBe(0);
 });
 it('starts on the parent’s settled cash alone, in one payment of its minimum surplus and its setup',()=>{
  const s=engine.load(licensed);
  expect(b.allowed(s,b.fund(s,'capitalize',q.license.surplus+50000000-1))).toBe(false);
  for(const action of ['commit','advance','distribute'] as const)expect(b.allowed(s,b.fund(s,action,50000000))).toBe(false);
  // More than the parent has free is not lent to it by anybody.
  const parent=need(s.organization.parent),free=need(parent.review).capacity;
  expect(b.allowed(s,b.fund(s,'capitalize',free+1))).toBe(false);
  sign(s,b.fund(s,'capitalize',q.license.surplus+50000000));twins(s);
  expect(b.standing(s)).toMatchObject({surplus:550000000,required:500000000});
  sign(s,b.fund(s,'commit',50000000));play(s);
  expect(b.standing(s)).toMatchObject({surplus:500000000,excess:0});
  expect(desk(s).paid).toBe(s.meta.monthIndex-1);
 });
 it('refuses a setup that would take it under its minimum',()=>{
  const s=engine.load(licensed);
  sign(s,b.fund(s,'capitalize',q.license.surplus+50000000));play(s);
  // Its first capital is spent on nothing else: with a dearer setup signed, the same payment would not do.
  expect(b.allowed(s,b.fund(s,'commit',50000001))).toBe(false);
  expect(b.allowed(s,b.fund(s,'commit',50000000))).toBe(true);
 });
 it('borrows from the bank against its own cash, at prime, and gains no surplus by it',()=>{
  const s=fresh(),before=b.standing(s).surplus,amount=200000000;
  sign(s,b.fund(s,'advance',amount));twins(s);
  const row=need(child(s).history.at(-1)),fee=Math.round(amount*Number(s.rates.prime)/12);
  expect(row).toMatchObject({order:{action:'advance',amount},fee,collateral:before-14730000-fee});
  // The loan is a debt: surplus falls by the fee and the month's costs, and the money is not there for the next month's bills.
  expect(b.standing(s).surplus).toBe(before-14730000-fee);
  expect(b.balance(child(s).ledger,'1120')).toBe(before-14730000-fee+amount);
  expect(deskCash(c,s,desk(s))).toBe(b.standing(s).surplus);
  twins(s);
  expect(b.balance(child(s).ledger,'2320')).toBe(0);
 });
 it('keeps such a loan to a tenth of the bank’s capital, all affiliates to a fifth, and pledges 130% of it in cash that no policyholder is owed, each to the cent',()=>{
  const s=fresh(),month=s.meta.monthIndex,amount=100000000;
  if(month%3===0)throw Error('A month without a tax payment is meant');
  const lent=(change:(x:GameState)=>void)=>{
   const x=structuredClone(s);
   // 2026-12-25, Stage 34 (U4): signed on the books as they are, and changed before it settles. An order over the limit is refused as it is signed now, and the rule asked here is settlement's own.
   sign(x,b.fund(x,'advance',amount));change(x);
   settleEntities(c,null,x,{phase:'corporate',month,calendar:createCalendar(c.config.game.startDate)});
   const row=need(child(x).history.at(-1));
   return row.order?'lent':need(x.businesses.events.at(-1)).message.replace('insurer #1 advance '+amount+' cents ','');
  };
  const capital=(n:number)=>(x:GameState)=>{x.bank={...x.bank,capital:{...need(x.bank.capital),totalCapital:n}};},refusal='Reg W collateral or limit';
  expect([lent(capital(10*amount)),lent(capital(10*amount-1))]).toEqual(['lent',refusal]);
  const owed=(n:number)=>(x:GameState)=>{
   capital(20*amount)(x);
   need(x.organization.parent).affiliates.push(...[amount,amount,n].map((amount,i)=>({affiliate:90+i,amount,kind:'securities' as const,marketTerms:true,lowQuality:false})));
  };
  expect([lent(owed(amount)),lent(owed(amount+1))]).toEqual(['lent',refusal]);
  // What is held for policyholders is taken off the cash it can pledge: 130% of the loan and the month's fee are left, or a cent less.
  const fee=Math.round(amount*Number(s.rates.prime)/12),free=b.balance(child(s).ledger,'1120')-1.3*amount-fee;
  const held=(n:number)=>(x:GameState)=>{
   const l=child(x).ledger,at=(code:string)=>c.chart.leafByCode.get(code) as number;
   l.balances[at('1662')]=n;l.balances[at('2382')]=-n;
  };
  expect([lent(held(free)),lent(held(free+1))]).toEqual(['lent',refusal]);
 });
});

describe('orders, alone and in pairs (E2, E8)',()=>{
 const month=(s:GameState)=>s.meta.monthIndex,own=(s:GameState)=>b.policy(s,{mode:'manual',margin:3});
 const others:Record<string,(s:GameState)=>DecisionPatch>={
  runoff:s=>b.act(s,'runoff'),convert:s=>({business:{id:1,month:month(s),action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}}),
  capitalize:s=>b.fund(s,'capitalize',100000000),advance:s=>b.fund(s,'advance',50000000),staffing:()=>({modes:{staffing:'manual'}}),
 };
 it('takes its own order beside every other the case or the company can take that month, in either turn, and plays on alike',()=>{
  for(const [name,other] of Object.entries(others))for(const turn of [0,1]){
   const s=fresh(),pair=turn?[other,own]:[own,other];
   const signed=pair.map(o=>engine.submitDecisions(s,o(s)).ok);
   // Nothing is asked of a company once its end is signed.
   expect([name,turn,...signed]).toEqual([name,turn,true,!(turn&&(name==='runoff'||name==='convert'))]);
   twins(s,2);
   expect(last(s).policy.margin).toBe(signed[1]||!turn?(name==='runoff'||name==='convert'?2:3):2);
  }
 });
 it('restarts, files for a license and changes its policy in one month',()=>{
  const s=b.working({...terms,insurer:{...mandate,expires:36}});
  sign(s,b.fund(s,'capitalize',400000000));play(s,37-month(s));
  expect(line(s).status).toBe('suspended');
  sign(s,{business:{id:1,month:month(s),action:'relicense',evidence:{state:'CA',licenses:['casualty'],expires:300}}});
  sign(s,own(s));sign(s,b.fund(s,'capitalize',100000000));
  twins(s,7);
  sign(s,b.policy(s,{margin:4}));sign(s,b.act(s,'restart'));
  expect(b.allowed(s,b.fund(s,'capitalize',100000000))).toBe(false);
  twins(s,2);
  expect(line(s).status).toBe('effective');expect(last(s).policy).toMatchObject({margin:4});
 });
 it('refuses an order that is late, early, a second one, for another company or before there is anybody to give it to',()=>{
  const s=fresh(),order=need(own(s).insurer),ok=(o:object)=>b.allowed(s,{insurer:{...order,...o}});
  expect([ok({}),ok({month:month(s)-1}),ok({month:month(s)+1}),ok({id:2}),ok({policy:undefined}),ok({policy:{...house,margin:.5}})]).toEqual([true,false,false,false,false,false]);
  sign(s,own(s));
  expect(ok({})).toBe(false);
  const early=engine.load(licensed);
  sign(early,b.fund(early,'capitalize',800000000));play(early);
  expect(desk(early).paid).toBeUndefined();
  expect(b.allowed(early,{insurer:{...order,month:month(early)}})).toBe(false);
 });
 it('follows who decides staffing, and keeps the player’s margin whoever does',()=>{
  const s=fresh();
  sign(s,b.policy(s,{margin:3}));play(s);
  for(const mode of ['manual','policy','delegated'] as const){
   sign(s,{modes:{staffing:mode}});twins(s);
   expect(last(s).policy).toEqual({mode,review:true,margin:3});
   expect(s.changes.findLast(x=>x.control==='business.insurer.1')?.to).toContain('Keeps 3 times its required minimum');
  }
  // No mode launches, funds, restarts or closes it.
  const before=JSON.stringify([line(s),need(child(s).history.at(-1)).order]);
  play(s,3);
  expect(JSON.stringify([line(s),need(child(s).history.at(-1)).order])).toBe(before);
 });
});

describe('saves (E8)',()=>{
 // The shortest history that has a hiring, an order and a month at work behind it, so that each load is quick.
 const short=(()=>{const s=b.open();sign(s,b.policy(s,{margin:3}));play(s,4);return engine.save(s);})(),d=desk,h=last;
 const spoil=(f:(s:GameState)=>void,from=short)=>{const s=engine.load(from);f(s);expect(()=>engine.load(engine.save(s)),f.toString()).toThrow();};
 const groups:Record<string,((s:GameState)=>void)[]>={
  'a month’s people and costs':[s=>{h(s).payroll++;},s=>{h(s).cost++;},s=>{h(s).paid--;},s=>{h(s).unpaid++;},s=>{h(s).officers=2;},s=>{h(s).seats=2;},s=>{h(s).stock=1;},s=>{h(s).queue=1;}],
  'a month’s date, reason, review and policy':[s=>{h(s).month++;},s=>{h(s).reason='Hiring';},s=>{h(s).reason='anything';},s=>{h(s).finding=true;},s=>{h(s).review=false;},
   s=>{h(s).policy={...h(s).policy,margin:1};},s=>{h(s).order={id:1,month:h(s).month,policy:{...house,margin:4}};},s=>{delete need(d(s).history[0]).order;}],
  'its history and dates':[s=>{d(s).history.shift();},s=>{d(s).history.pop();},s=>{d(s).history.push({...h(s)});},s=>{d(s).paid=Number(d(s).paid)-1;},s=>{delete d(s).paid;},
   s=>{d(s).hire=Number(d(s).hire)+1;},s=>{delete d(s).hire;},s=>{d(s).exit=s.meta.monthIndex-1;},s=>{d(s).completed=s.meta.monthIndex-1;}],
  'its people, terms and instructions':[s=>{d(s).officers=1;},s=>{d(s).seats=0;},s=>{d(s).id=2;},s=>{d(s).policy={...d(s).policy,margin:1};},s=>{d(s).policy={...d(s).policy,review:false};},s=>{d(s).plan={...h(s)};},
   s=>{d(s).pending={id:1,month:s.meta.monthIndex-1,policy:house};},s=>{d(s).pending={id:2,month:s.meta.monthIndex,policy:house};}],
  'the register and the license':[s=>{need(s.entityBooks).insurers=[];},s=>{delete need(s.entityBooks).insurers;},s=>{need(s.entityBooks?.insurers).push(structuredClone(d(s)));},
   s=>{need(line(s).terms.insurer).state='NV';},s=>{need(line(s).terms.insurer).company='Another';},s=>{need(line(s).terms.insurer).expires--;},s=>{line(s).status='runoff';},s=>{need(line(s).reviews[2]).cost=0;},s=>{need(line(s).reviews[2]).due--;}],
  'its capital, its orders and the group’s deduction':[s=>{child(s).committed=null;},s=>{need(child(s).history[0]?.order).amount=q.license.surplus;},
   s=>{need(child(s).history.at(-1)).order={id:1,month:s.meta.monthIndex-1,action:'distribute',amount:1000};},
   s=>{const r=need(s.organization.parent?.review).capital;r.insurance={...need(r.insurance),tier2:0};},s=>{delete need(s.organization.parent?.review).capital.insurance;}],
 };
 it('loads the record as it is',()=>{engine.load(short);});
 it.each(Object.entries(groups))('refuses a change to %s',(_,changes)=>{changes.forEach(f=>spoil(f));});
 it('refuses a company under its minimum that says it is open for policies',()=>{
  const poor=b.open(terms,500000000+50000000+12860000-1);
  play(poor);
  spoil(s=>{line(s).status='effective';},engine.save(poor));
 });
 it('gives the worker a packet that sees the same, whatever the length of its history',()=>{
  const s=fresh();
  sign(s,b.fund(s,'capitalize',700000000));play(s,6);sign(s,b.fund(s,'capitalize',700000000));play(s,40);
  expect(desk(s).history.length).toBeGreaterThan(40);
  const packet=engine.loadForecast(engine.forecastPacket(s));
  expect(need(packet.entityBooks?.insurers?.[0]).history.length).toBeLessThan(desk(s).history.length);
  const before=engine.hash(s);
  expect(engine.forecast(packet,{months:12})).toEqual(engine.forecast(s,{months:12}));
  expect(engine.hash(s)).toBe(before);
  sign(s,b.act(s,'runoff'));twins(s,14);
  expect(desk(s).completed).toBeDefined();
 });
});

describe('what the player reads (E1)',()=>{
 // 2026-12-25, Stage 34 (C5): none of the bank’s common costs reached the line.
 it('charges the line its required minimum and no risk weights, on either method, and its share of the bank’s common costs, none of it on the company’s own row',()=>{
  const s=fresh();
  for(const method of ['revenue','rwa'] as const){
   const x=need(engine.profitability(s,{method,span:'month'}).health.find(x=>x.name==='insurer'));
   expect(x).toMatchObject({capital:500000000,rwa:0,operational:0,ftp:0});
   expect(x.allocated).toBeGreaterThan(0);
   expect(need(engine.profitability(s,{method,span:'month',entity:need(s.entityBooks?.children[0]).id}).health.find(x=>x.name==='insurer'))).toMatchObject({allocated:0,overhead:0});
  }
  const row=need(allocate(unpack(c,need(s.management.history.at(-1))),'revenue').find(f=>f.line==='insurer'&&f.entity>2));
  expect(row).toMatchObject({deduction:500000000,noninterestExpense:14730000,platform:14730000,fte:5,pretax:-14730000});
 });
 it('shows the license, both capitals, its people and why it cannot write, and previews a change on copies',()=>{
  const s=fresh(),before=engine.hash(s),x=need(engine.businesses(s).cases[0]),view=need(x.insurer);
  expect(view).toMatchObject({company:'Example Insurance',state:'CA',license:{expires:240,months:6,filing:2500000,bars:[]},statutory:b.standing(s),minimumSurplus:500000000,group:{required:500000000,small:true},team:[3,1,1],advice:'Very large groups only'});
  expect(x.constraints).toMatchObject({authority:true,funding:true,staffing:true,operational:true,intake:false});
  const seen=engine.previewInsurer(s,need(b.policy(s,{margin:5}).insurer),{months:3});
  expect(need(need(seen.forecast).businesses.at(-1))[0]).toMatchObject({insurer:{policy:{margin:5}},statutory:{surplus:b.standing(s).surplus-3*14730000}});
  expect(engine.hash(s)).toBe(before);
  expect(engine.previewInsurer(s,{id:9,month:s.meta.monthIndex,policy:house}).forecast).toBeNull();
  const lines=need(engine.statements(s,{scope:'consolidated'}).schedules).lines;
  expect(lines.find(l=>l.line==='HI 5.d.(4)')?.amount).toBe(0);
 });
 it('adds eleven empty accounts to a bank without one, and takes them away again',()=>{
  const e=createEngine(bankConfig,{checkInvariants:true}),s=e.newGame(setup);
  e.advance(s,{target:{months:3},stopOn:[]});
  expect(s.entityBooks?.insurers).toBeUndefined();
  expect(beforeInsurance(s).bank.ledger.balances).toHaveLength(s.bank.ledger.balances.length-11);
  const at=c.chart.leafByCode.get('2382') as number,busy=e.load(e.save(s));
  busy.bank.ledger.balances[at]=1;
  expect(()=>beforeInsurance(busy)).toThrow('Nonzero insurance ledger');
  expect(()=>beforeInsurance(fresh())).toThrow('Unexpected insurer');
 });
 it('runs its example the same twice, with nothing left behind',()=>{
  const x=example();
  expect(example()).toEqual(x);
  expect(x).toMatchObject({line:'insurer',exit:{left:0},group:{insurance:{required:500000000}}});
  expect(x.standing.map(r=>r.status)).toEqual(['suspended','suspended','effective']);
 });
 it('stands beside a municipal dealer of the same holding company',()=>{
  const s=fresh();
  sign(s,b.launch(s,dealerCompany));twins(s,3);
  expect(s.businesses.cases.map(x=>x.terms.line)).toEqual(['insurer','muniDealerCompany']);
 });
});
