import {beforeAll,describe,expect,it,vi} from 'vitest';
import {bankConfig,FUNDING_STEPS} from '@denovo/config';
import {cashBalance} from '../src/bank/bank';
import type * as Community from '../src/businesses/community';
import {promisedBy} from '../src/businesses/community';
import {trustCash} from '../src/businesses/securitization';
import {settle,type Holding,type Means} from '../src/businesses/community-book';
import {moneyToLend} from '../src/game/lending-room';
import {ownLoanFunds} from '../src/game/month/loans';
import {decisionsOf} from '../src/game/month/parts';
import type {DecisionPatch,GameState} from '../src/index';
import {ask,bench,desk,last,need,takes,terms} from '../bin/community';
import {setup} from '../bin/servicing';

/**
 * What the bank has promised a community development investment may be paid on its credit lines, as a loan is, in the month it falls due
 * (the owner, 25 December 2026: Stage 34). It shares one room with the month's new loans and comes before them.
 */
// Set, new loans are told of nothing promised: what the month would lend if the draw had no place before them.
let blind=false;
/** As the bank's own desk settles: its cash, its cash after its bills, and what it could lend; `most` puts another figure in the last one's place. */
let at:{cash:number;raw:number;capacity:number}|undefined,most:((x:{cash:number;raw:number})=>number)|undefined;
vi.mock('../src/businesses/community',async load=>{const real=await load<typeof Community>();return {...real,promisedBy:(...x:Parameters<typeof real.promisedBy>)=>blind?0:real.promisedBy(...x),
 settleCommunity:(...x:Parameters<typeof real.settleCommunity>)=>{
  const [c,s,,owner,,room]=x;
  if(owner!=='bank'||!room)return real.settleCommunity(...x);
  const cash=cashBalance(c,s.bank),raw=trustCash(c,s,0).cash,now=room();at={cash,raw,capacity:now.capacity};
  x[5]=()=>most?{...now,capacity:most({cash,raw})}:now;
  return real.settleCommunity(...x);
 }};});
const b=bench(),{engine:e,play}=b,c=e.catalog,M=100_000_000,HALF=25_000_000;
let before:ReturnType<typeof e.save>,alike:ReturnType<typeof e.save>;
/** The bank of the handoff, one month before its loans take its cash: three loans of $1,000,000, a quarter of each paid out. */
const eve=()=>e.load(before);
/** The same bank whose three loans were of $250,000, paid out at once: as much lent, and nothing promised. */
const unpromised=()=>e.load(alike);
beforeAll(()=>{
 const played=(offer:{amount:number;draws:number})=>{
  const s=e.newGame({...setup,charter:'national'});play(s);b.working(terms,undefined,s);
  for(let k=0;k<3;k++)b.send(s,takes(...ask(s,[{...offer,months:60}])));
  play(s,3);return e.save(s);
 };
 before=played({amount:M,draws:4});alike=played({amount:HALF,draws:1});
});
const month=(s:GameState)=>s.meta.monthIndex-1,owed=(s:GameState)=>promisedBy(c,s,s.meta.monthIndex);
const closed:DecisionPatch={modes:{funding:'manual'},waterfall:FUNDING_STEPS.map(step=>({step,use:false}))};
const said=(s:GameState)=>s.businesses.events.filter(x=>x.month===month(s)).map(x=>x.message).join(' ');

describe('a draw that falls due when the month’s loans have taken the cash',()=>{
 it('is paid on the lines, and the month’s funding borrows that much more for it',()=>{
  const s=eve();
  expect(owed(s)).toBe(HALF);expect(owed(unpromised())).toBe(0);
  play(s);
  const h=last(s);
  expect(h.means.raw).toBeLessThan(HALF);expect(need(h.means.lines)).toBeGreaterThan(HALF);
  expect([h.drawn,h.missed]).toEqual([HALF,0]);
  expect(said(s)).toContain('of it on the bank’s credit lines');
  expect(cashBalance(c,s.bank)).toBeGreaterThan(0);expect(s.bank.borrowed).toBeGreaterThan(HALF);
  // Nothing in its books gives way: it is saved, loaded and played on alike.
  const twin=e.load(e.save(s));play(s,3);play(twin,3);expect(e.hash(twin)).toBe(e.hash(s));
  expect(last(s).evidence.reason).toBe('');
 });
 it('is what a forecast shows too, and a saved packet of it',()=>{
  const s=eve(),seen=e.forecast(s,{months:2}),texts=JSON.stringify(seen.businesses[0]);
  expect(e.forecast(e.loadForecast(e.forecastPacket(s)),{months:2})).toEqual(seen);
  play(s);
  expect(last(s).drawn).toBe(HALF);expect(texts).toContain('"drawn":'+HALF);expect(texts).toContain('"missed":0');
 });
});
describe('where the lines will not do',()=>{
 it('is held to what the bank could lend, its cash counted once and its unpaid bills taken off, to the cent',()=>{
  const s=eve();play(s);
  const x=need(at),h=last(s);
  expect(h.means.raw).toBe(x.raw);expect(x.cash).toBeGreaterThan(x.raw);
  expect(h.means.raw+need(h.means.lines)).toBe(x.capacity-(x.cash-x.raw));
  for(const [over,drawn] of [[0,HALF],[1,0]] as const){
   const t=eve();
   // Room for the draw and the bills, and a cent under it.
   most=y=>HALF+(y.cash-y.raw)-over;
   try{play(t);}finally{most=undefined;}
   expect([last(t).drawn,last(t).missed]).toEqual([drawn,HALF-drawn]);
   expect(e.hash(e.load(e.save(t)))).toBe(e.hash(t));
  }
 });
 it('waits while they are closed, and the player is told; then both are paid in one month beside new loans',()=>{
  // Lines shut, new loans leave the draw its cash. The player's own order of securities takes that.
  const probe=eve();b.sign(probe,closed);play(probe);expect([last(probe).drawn,last(probe).means.lines]).toEqual([HALF,undefined]);
  const s=eve();b.sign(s,{...closed,modes:{funding:'manual',securities:'manual'},spareCash:'reserves',minimumCashShareOfDeposits:0,orders:[{kind:'buy',classIndex:0,designation:'afs',maturityMonths:6,amount:last(probe).means.raw-HALF/2}]});play(s);
  const h=last(s);
  expect([h.drawn,h.missed]).toEqual([0,HALF]);expect(h.means.lines).toBeUndefined();
  expect(said(s)).toContain('the bank’s credit lines have too little room for them');
  // The next month's draw joins the one that waits.
  expect(owed(s)).toBe(2*HALF);
  b.sign(s,{waterfall:FUNDING_STEPS.map(step=>({step,use:true}))});play(s);
  expect([last(s).drawn,last(s).missed]).toEqual([2*HALF,0]);
  expect(s.bank.loans.flows.originated.reduce((n,v)=>n+v,0)).toBeGreaterThan(0);
  expect(e.hash(e.load(e.save(s)))).toBe(e.hash(s));
 });
 it('names the board’s limit where that is what holds the bank',()=>{
  const s=eve();
  // The most liquid assets the board could ask, and an order that takes the cash for municipal bonds, half of whose worth counts as liquid: it is the
  // player's order that brings the bank to the limit. (It was its lending, until the review of Phase 9: bills were enough here.)
  b.sign(s,{liquidityLimits:{...s.settings.liquidityLimits,liquidity:.6}});
  const probe=e.load(e.save(s));play(probe);const {raw}=last(probe).means;
  b.sign(s,{modes:{securities:'manual'},minimumCashShareOfDeposits:0,orders:[{kind:'buy',classIndex:c.securities.findIndex(x=>x.id==='muni_go'),designation:'afs',maturityMonths:60,amount:raw-HALF/2}]});
  play(s);
  expect([last(s).drawn,last(s).missed]).toEqual([0,HALF]);expect(last(s).means.lines).toBeUndefined();
  expect(said(s)).toContain('the board’s limit on liquid assets');
 });
 it('borrows nothing for it while the bank’s growth is held',()=>{
  const s=eve(),free=moneyToLend(c,s,decisionsOf(s),Infinity),held=moneyToLend(c,s,decisionsOf(s),0);
  expect(free.capacity).toBeGreaterThan(held.capacity);
  // Its own cash over the least it holds, and not a cent of lines or of securities to be sold.
  expect(held.capacity).toBeLessThanOrEqual(cashBalance(c,s.bank));
  expect(moneyToLend(c,s,decisionsOf(s),1000).capacity-held.capacity).toBe(1000);
 });
});
describe('one room for what is promised and for new loans',()=>{
 it('gives the draw its place first: new loans have that much less, and no more',()=>{
  const away=(unseen:boolean)=>{
   const s=eve(),deposits=s.bank.deposits.balance.reduce((n,v)=>n+v,0);
   // Lines shut, and cash above its least short of what borrowers ask for.
   b.sign(s,{...closed,minimumCashShareOfDeposits:Math.floor((cashBalance(c,s.bank)-.9*M)/deposits*1e6)/1e6});
   blind=unseen;try{play(s);}finally{blind=false;}
   expect(s.bank.loans.flows.originated.reduce((n,v)=>n+v,0)).toBeGreaterThan(0);
   // Loans to keep and loans to sell, asked for and turned away for want of money.
   return need(s.alerts.find(x=>x.month===month(s)&&x.kind==='loansTurnedAway')?.amount);
  };
  const [seen,unseen]=[away(false),away(true)];
  // To the dollar: each kind of loan is cut to whole cents.
  expect(Math.abs(seen-unseen-HALF)).toBeLessThan(100);
 });
 it('keeps the same place before the loans the bank would buy or keep with its own cash',()=>{
  const s=eve(),d=decisionsOf(s),seen=ownLoanFunds(c,s,d);
  blind=true;let unseen;try{unseen=ownLoanFunds(c,s,d);}finally{blind=false;}
  expect(seen.cash).toBeGreaterThan(0);expect(unseen.cash-seen.cash).toBe(HALF);
 });
});
describe('the settlement, on paper',()=>{
 const q=bankConfig.community,loan=(o:Partial<Holding>={}):Holding=>({id:1,kind:'loan',opened:0,months:60,draws:4,amount:400,funded:100,balance:100,rate:.05,owed:0,late:0,...o});
 const means=(raw:number,lines?:number):Means=>({raw,...(lines===undefined?{}:{lines}),free:0,own:false,over:false,stands:true});
 it('pays a draw at the room, and lets it wait whole a cent over',()=>{
  expect(settle(q,[loan()],[],3,means(-50,150))).toMatchObject({drawn:100,missed:0});
  expect(settle(q,[loan()],[],3,means(-50,149))).toMatchObject({drawn:0,missed:100});
  expect(settle(q,[loan()],[],3,means(100))).toMatchObject({drawn:100,missed:0});
 });
 it('gives the room once: a second draw has what the first left',()=>{
  expect(settle(q,[loan(),loan({id:2})],[],3,means(20,150))).toMatchObject({drawn:100,missed:100});
  expect(settle(q,[loan(),loan({id:2})],[],3,means(20,180))).toMatchObject({drawn:200,missed:0});
 });
 it('takes on nothing new with it',()=>{
  const deal={offer:{offer:9,kind:'loan' as const,amount:100,rate:.05,months:60,draws:1},amount:100,by:'order' as const};
  expect(settle(q,[loan()],[deal],3,{...means(20,1000),free:20})).toMatchObject({drawn:100,lent:0,failed:'Cash'});
 });
});
it('asks for no lines in a month with nothing due, though its cash after bills is below nothing',()=>{
 // The bank that promised nothing, in a month its loans and an order of securities take more than its cash.
 const probe=unpromised();play(probe);
 const s=unpromised();b.sign(s,{modes:{securities:'manual'},minimumCashShareOfDeposits:0,orders:[{kind:'buy',classIndex:0,designation:'afs',maturityMonths:6,amount:last(probe).means.raw+HALF}]});play(s);
 expect(last(s).means.raw).toBeLessThan(0);expect(last(s).means.lines).toBeUndefined();
 expect(e.hash(e.load(e.save(s)))).toBe(e.hash(s));
 need(desk(s).history.at(-1)).means.lines=1000;expect(()=>e.load(e.save(s))).toThrow();
});
it('is refused in a save where lines are shown that no draw needed, or none',()=>{
 const s=eve();play(s);
 const lines=need(last(s).means.lines);
 for(const v of [0,-1,.5]){const x=e.load(e.save(s));need(desk(x).history.at(-1)).means.lines=v;expect(()=>e.load(e.save(x)),String(v)).toThrow();}
 // Too little for the draw that was paid.
 const less=e.load(e.save(s));need(desk(less).history.at(-1)).means.lines=HALF-last(s).means.raw-1;expect(()=>e.load(e.save(less))).toThrow();
 const quiet=e.load(e.save(s));need(desk(quiet).history.at(-2)).means.lines=lines;expect(()=>e.load(e.save(quiet))).toThrow();
});
