import {describe,expect,it} from 'vitest';
import {CRA_RATINGS,insurerConfig as q,type BusinessTerms} from '@denovo/config';
import type {GameState} from '../src/index';
import {need} from '../bin/capital-markets';
import {buy,child,desk,insurerBench,last,liftout,line,mandate,partner,terms} from '../bin/insurer';
import {credit,debit,post} from '../src/accounting/ledger';
import {netAssets} from '../src/bank/measures';
import {fundingProposal,settleEntities} from '../src/businesses/settle';
import {cents} from '../src/core/money';
import {createCalendar} from '../src/core/time';
import {parentCatalog} from '../src/corporate/books';
import {deliberate} from '../src/governance/consent';

const b=insurerBench(),{engine,play,sign,c}=b,month=(s:GameState)=>s.meta.monthIndex;
/** The game and a copy reloaded now, played on alike, with the worker's packet seeing what the game sees. */
function twins(s:GameState,months=1){
 const copy=engine.load(engine.save(s));
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));
 play(s,months);play(copy,months);
 expect(engine.hash(copy)).toBe(engine.hash(s));
 expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
}
const cash=(s:GameState)=>b.balance(child(s).ledger,'1120');
const convert=(s:GameState)=>({business:{id:1,month:month(s),action:'convert' as const,counterparty:'lead',bankShare:.4,setupCents:10000000}});
/** Each route with what its people, its systems and their notice cost: officers alone, and with its team. */
const ROUTES:[string,BusinessTerms,number,{officers:number;seats:number;ends:[number,number]}][]=[
 ['build',terms,50000000,{officers:3,seats:0,ends:[4*7260000+5000000,4*7260000+5000000]}],
 ['liftout',{...terms,route:liftout},40000000,{officers:3,seats:0,ends:[4*7260000+5000000,4*7260000+5000000]}],
 ['partner',{...terms,route:partner},10000000,{officers:1,seats:1,ends:[4*3135000+1500000,4*3135000+1500000]}],
];

describe('an end signed in the first months after the setup (A3, E3, E8)',()=>{
 for(const [name,t,setup,{officers,seats,ends}] of ROUTES){
  const opened=engine.save(b.open(t));
  for(const [way,act] of [['runoff',(s:GameState)=>b.act(s,'runoff')],['conversion',convert]] as const){
   if(name==='partner'&&way==='conversion')continue;
   it.each([1,2,3])(name+': '+way+' in month %i closes, saves, loads and sends its money home',n=>{
    const s=engine.load(opened),paid=need(desk(s).paid);
    if(n>1)play(s,n-1);
    const before=cash(s);
    expect(month(s)).toBe(paid+n);
    sign(s,act(s));twins(s);
    if(n===1){
     // Its people were to start this month: nobody came, nobody is paid off, and nothing is left to do.
     expect(before).toBe(800000000-setup);
     expect(last(s)).toMatchObject({month:paid+1,reason:'runoff',officers:0,seats:0,payroll:0,cost:0,unpaid:0});
     expect(desk(s)).toMatchObject({exit:paid+1,completed:paid+1,officers:0,seats:0});
     expect(cash(s)).toBe(before);
    }else{
     expect(last(s)).toMatchObject({month:paid+n,reason:'runoff',officers,seats,cost:ends[n-2],unpaid:0});
     expect(desk(s).completed).toBeUndefined();
     expect(cash(s)).toBe(before-need(ends[n-2]));
     twins(s);
     expect(last(s)).toMatchObject({officers:0,seats:0,cost:0});
     expect(desk(s).completed).toBe(paid+n+1);
    }
    expect(s.businesses.cases.map(x=>x.status)).toEqual(way==='runoff'?['runoff']:['runoff','review']);
    expect(b.standing(s,1).required).toBe(0);
    // The month after its last, all it has goes home on a new order.
    const left=cash(s);
    sign(s,b.fund(s,'distribute',left,1));twins(s,2);
    expect(cash(s)).toBe(0);
   });
  }
 }
 it('takes a first close with nobody in it only from a company that ended there',()=>{
  const opened=engine.save(b.open());
  const ended=(n:number)=>{const s=engine.load(opened);if(n>1)play(s,n-1);sign(s,b.act(s,'runoff'));play(s);return engine.save(s);};
  const spoil=(from:Uint8Array,f:(s:GameState)=>void)=>{const s=engine.load(from);f(s);expect(()=>engine.load(engine.save(s)),f.toString()).toThrow('Invalid insurer close');};
  const first=ended(1),second=ended(2),row=(s:GameState)=>need(desk(s).history[0]);
  for(const f of [(s:GameState)=>{row(s).officers=3;},(s:GameState)=>{row(s).officers=1;},(s:GameState)=>{row(s).seats=1;},(s:GameState)=>{row(s).cost=1;},(s:GameState)=>{row(s).reason='Hiring';},
   // The setup was paid at the end of its month: no end was signed before it.
   (s:GameState)=>{desk(s).exit=need(desk(s).paid);},(s:GameState)=>{delete desk(s).completed;},
  ])spoil(first,f);
  spoil(second,s=>{row(s).officers=0;});
  const working=engine.load(opened);play(working);
  spoil(engine.save(working),s=>{row(s).officers=0;});
 });
});

describe('capital signed before the month’s bills take the company under its minimum (A3, E2)',()=>{
 const COST=12860000;
 /** At its last close the company has its minimum, the month's bills and `over` more, or less. */
 const near=(over:number)=>b.open(terms,q.license.surplus+50000000+COST+over);
 const parent=(s:GameState)=>b.balance(need(s.organization.parent).ledger,'1120');
 const told=(s:GameState)=>s.businesses.events.map(e=>e.message.replace('insurer #1 ','')).filter(m=>m.startsWith('capitalize')).at(-1);
 it.each([-1,0,1])('settles where the bills leave it %i cents from its minimum, and it stays open',over=>{
  const s=near(over),alone=engine.load(engine.save(s));
  play(alone);
  // Without the money the cent decides.
  expect(b.standing(alone).excess).toBe(over);expect(line(alone).status).toBe(over<0?'suspended':'effective');
  sign(s,b.fund(s,'capitalize',100000000));twins(s);
  expect(told(s)).toBe('capitalize 100000000 cents settled');
  expect(b.standing(s).excess).toBe(100000000+over);
  expect(parent(alone)-parent(s)).toBe(100000000);
  expect(line(s).status).toBe('effective');
 });
 it('settles whatever is paid, and the close decides by what the payment leaves, to the cent',()=>{
  const kept=engine.save(near(-1000));
  const pay=(amount:number)=>{const s=engine.load(kept);sign(s,b.fund(s,'capitalize',amount));twins(s);return s;};
  const under=pay(999),at=pay(1000),over=pay(1001);
  expect([under,at,over].map(s=>[told(s),b.standing(s).excess,line(s).status])).toEqual([
   ['capitalize 999 cents settled',-1,'suspended'],['capitalize 1000 cents settled',0,'effective'],['capitalize 1001 cents settled',1,'effective']]);
 });
 it('settles a payment beside a requirement the payment itself adds to, where the state’s formula asks for more than the minimum surplus',()=>{
  const s=b.open(),m=month(s),reinsured=12000000000;
  // By hand: 10% of what reinsurers owe and 0.3% of its cash, taken together, and half of that.
  const required=(cash:number)=>Math.ceil(Math.hypot(.003*cash,.1*reinsured)/2),kept=required(0)-50000000;
  const lack=(paid:number)=>required(kept+paid)-kept-paid;
  let least=50000000;while(lack(least)>0)least++;
  expect(least).toBeGreaterThan(50000000);
  const settled=(amount:number)=>{
   const x=structuredClone(s);
   sign(x,b.fund(x,'capitalize',amount));
   // The month's bills leave it $500,000 short of what claims that reinsurers will bear ask of it.
   const {ledger}=child(x),bills=cents(cash(x)-kept),claims=cents(reinsured);
   for(const [dr,cr,amount] of [['8390','1120',bills],['1662','2382',claims]] as const)
    post(c.chart,ledger,{period:m,phase:'opex',source:'test',lines:[debit(dr,amount),credit(cr,amount)]});
   expect(b.standing(x)).toMatchObject({surplus:kept,required:required(kept)});
   settleEntities(c,null,x,{phase:'corporate',month:m,calendar:createCalendar(c.config.game.startDate)});
   return [told(x),need(b.standing(x)).excess<0];
  };
  expect([least-1,least].map(settled)).toEqual([['capitalize '+(least-1)+' cents settled',true],['capitalize '+least+' cents settled',false]]);
 });
 it('settles a payment too small to cure; the company stops, takes any sum after that, and opens on the player’s word alone',()=>{
  const s=near(-10000000),alone=engine.load(engine.save(s));
  play(alone);
  sign(s,b.fund(s,'capitalize',5000000));
  const vote=need(s.governance.minutes.at(-1)),paid=month(s);
  twins(s);
  expect(told(s)).toBe('capitalize 5000000 cents settled');
  // The money is the insurer's, the board's word is used, and the close still finds it short: it is suspended.
  expect(parent(alone)-parent(s)).toBe(5000000);
  expect(s.governance.minutes.find(m=>m.month===vote.month&&JSON.stringify(m.proposal)===JSON.stringify(vote.proposal))).toMatchObject({effective:paid,withdrawn:false});
  expect(child(s).history.at(-1)?.order).toMatchObject({action:'capitalize',amount:5000000});
  expect(line(s).status).toBe('suspended');expect(b.standing(s).excess).toBe(-5000000);
  // Suspended, it may be given any sum. Neither a part of what it lacks nor all of it opens the company.
  sign(s,b.fund(s,'capitalize',5000000));twins(s);
  expect(told(s)).toBe('capitalize 5000000 cents settled');
  expect(b.standing(s).excess).toBe(-COST);
  expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  sign(s,b.fund(s,'capitalize',200000000));twins(s);
  expect(b.standing(s).excess).toBe(200000000-2*COST);
  expect(line(s).status).toBe('suspended');
  sign(s,b.act(s,'restart'));twins(s);
  expect(line(s).status).toBe('effective');
 });
 it('still asks for the holding company’s standing when the money settles',()=>{
  const s=near(-1);
  sign(s,b.fund(s,'capitalize',100000000));
  s.cra.ratings[0]=CRA_RATINGS.indexOf('needsToImprove')+1;play(s);
  expect(told(s)).toBe('capitalize 100000000 cents Authority unavailable');
  expect(line(s).status).toBe('suspended');expect(b.standing(s).excess).toBe(-1);
 });
});

describe('guards of the first months',()=>{
 it('hires no team under the bank’s hiring freeze, and starts the wait when it is lifted',()=>{
  const s=b.open(),paid=need(desk(s).paid),freeze=(on:boolean)=>({modes:{staffing:'manual' as const},staffing:{hiringFreeze:on}});
  sign(s,freeze(true));twins(s,5);
  // Officers a license names are in their posts all the same.
  expect(desk(s).history.map(h=>[h.officers,h.seats,h.reason])).toEqual(Array.from({length:5},()=>[3,0,'Hiring']));
  expect(desk(s).hire).toBeUndefined();
  sign(s,freeze(false));twins(s,4);
  expect(desk(s).hire).toBe(paid+6+3);
  expect(desk(s).history.slice(5).map(h=>[h.seats,h.reason])).toEqual([[0,'Hiring'],[0,'Hiring'],[0,'Hiring'],[1,'']]);
 });
 it('takes no first capital and no setup on a license in its last month, and lets a company at work have money',()=>{
  const from=month(b.licensed()),until=(expires:number)=>b.licensed({...terms,insurer:{...mandate,expires}});
  expect([1,2].map(n=>{const s=until(from+n);return b.allowed(s,b.fund(s,'capitalize',800000000));})).toEqual([false,true]);
  const formed=[2,3].map(n=>{const s=until(from+n);sign(s,b.fund(s,'capitalize',800000000));play(s);return s;});
  expect(formed.map(s=>b.allowed(s,b.fund(s,'commit',50000000)))).toEqual([false,true]);
  const s=need(formed[1]);
  sign(s,b.fund(s,'commit',50000000));play(s);
  // Its last month: at work, it may be given capital, and it stops when the license has run out.
  expect(month(s)).toBe(from+2);
  sign(s,b.fund(s,'capitalize',100000000));twins(s);
  expect(line(s).status).toBe('effective');expect(cash(s)).toBe(850000000-12860000);
  play(s);
  expect(line(s).status).toBe('suspended');
 });
 it('grants and opens nothing on a license that runs out while the company is being built',()=>{
  const seed=b.opening(),from=month(seed),start=engine.save(seed);
  const built=(expires:number,months:number)=>{const s=engine.load(start);sign(s,b.launch(s,{...terms,insurer:{...mandate,expires}}));play(s,months);return s;};
  // The state's own review, six months on, with an agreement that ends that day or the day after.
  const reviewed=[6,7].map(n=>built(from+n,7));
  expect(reviewed.map(s=>[line(s).status,line(s).reviews.at(-1)?.granted])).toEqual([['refused',false],['building',true]]);
  expect(line(need(reviewed[0])).reviews.at(-1)?.odds).toBe(0);
  // The day it would open, twelve months on.
  const late=built(from+12,13);
  expect(line(late)).toMatchObject({status:'expired',effective:null});
  expect(late.businesses.events.at(-1)?.message).toContain('Insurance license missing or expired');
  expect(b.allowed(late,b.act(late,'renew'))).toBe(false);
  const open=built(from+13,12);
  sign(open,b.act(open,'renew'));twins(open);
  expect(line(open)).toMatchObject({status:'effective',effective:from+12});
 });
});

describe('what the guidance says of the first payment (E1)',()=>{
 it('names the smallest group whose board would allow it, and the board agrees',()=>{
  const says=(t:BusinessTerms)=>{const s=b.opening();sign(s,b.launch(s,t));return need(engine.businesses(s).cases.at(-1)?.insurer).guidance;};
  expect(says(terms)).toContain('it is $5.5 million, so a group needs at least $55.0 million of equity');
  expect(says({...terms,route:liftout})).toContain('it is $5.4 million, so a group needs at least $54.0 million of equity');
  expect(says({...terms,route:partner})).toContain('it is $5.1 million, so a group needs at least $51.0 million of equity');
  expect(says(terms)).toContain('and more while the board’s confidence is under 65');
  expect(says({...terms,route:buy})).not.toContain('so a group needs');
  const ask=(t:BusinessTerms,payment:number,equity:number,sentiment:number)=>{
   const s=b.licensed(t),ledger=need(s.organization.parent).ledger,at=c.chart.leafByCode.get('1120') as number;
   ledger.balances[at]=Number(ledger.balances[at])+equity-netAssets(parentCatalog(c),ledger.balances);
   s.governance.sentiment=sentiment;
   return deliberate(c,s,fundingProposal(c,line(s),{id:line(s).id,month:month(s),action:'capitalize',amount:payment}),true).accepted;
  };
  for(const [t,payment] of [[terms,550000000],[{...terms,route:partner},510000000]] as const)
   expect([ask(t,payment,10*payment,66),ask(t,payment,10*payment-100,66),ask(t,payment,10*payment,64)]).toEqual([true,false,false]);
 });
});
