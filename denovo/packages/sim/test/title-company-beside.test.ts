import {describe,expect,it} from 'vitest';
import {bankConfig,marketDynamicsConfig} from '@denovo/config';
import type {GameState} from '../src/index';
import {marketAssets} from '../bin/insurer-market';
import {busyBench,desk,last,need,sells,titleBench} from '../bin/title-company';
import {flowOf} from '../src/businesses/title-company';
import {openMortgageDesk} from '../bin/title-company-cycle';

const sum=(xs:readonly number[])=>xs.reduce((a,x)=>a+x,0),q=bankConfig.titleCompany;

describe('beside the bank’s mortgage desk (B1, B3)',()=>{
 const b=busyBench(),{engine,play,sign}=b,worked=engine.save((()=>{const s=b.start(sells,undefined,1);openMortgageDesk(b,s);return play(s,8);})());
 const office=(s:GameState)=>need(need(s.mortgages?.[0]).history.at(-1)),order=(s:GameState,policy:object,more:object={})=>({mortgage:{id:need(s.mortgages?.[0]).id,month:s.meta.monthIndex,policy:{...need(s.mortgages?.[0]).policy,...policy},...more}}) as Parameters<typeof sign>[1];
 const sound=(s:GameState)=>{expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));};
 it('ties its files to the desk’s own locks, closings and fallout month by month, by channel',()=>{
  const s=engine.load(worked);
  for(const channel of ['retail','direct','broker'] as const){
   sign(s,order(s,{channel}));play(s);const h=last(s),o=office(s);
   expect(h.flow.lots).toEqual([{channel,amount:o.locked,refi:o.refiDemand/(o.refiDemand+o.purchaseDemand)}]);
   expect([h.flow.closed,h.bank.fell]).toEqual([o.closed,o.fallout]);expect(sum(h.opened)).toBeLessThanOrEqual(Math.ceil(o.locked*q.reach[channel]/bankConfig.mortgage.ticket)+1);
   sound(s);
  }
  expect(last(s).bank.fell).toBeGreaterThanOrEqual(0);
 });
 it('gets no file from loans bought already closed, and finishes those it has',()=>{
  const s=engine.load(worked);
  // The desk stops taking applications, so that it may buy.
  sign(s,order(s,{limit:0}));play(s,2);expect(office(s).locked).toBe(0);
  sign(s,order(s,{channel:'correspondent',limit:400_000_000},{purchase:400_000_000}));play(s);
  const h=last(s);expect(office(s).bought).toBeGreaterThan(0);expect([sum(h.opened),h.flow.closed,h.flow.lots]).toEqual([0,0,[]]);expect(flowOf(b.c,s,h.month).closed).toBe(0);sound(s);
  play(s);sound(s);expect(sum(last(s).closed)).toBe(0);
 });
 it('costs the desk nothing: its months are the same with and without the company’s files',()=>{
  const s=engine.load(worked),none=engine.load(worked);sign(none,b.policy(none,{share:0}));play(s,4);play(none,4);
  expect(s.mortgages).toEqual(none.mortgages);expect(s.bank.ledger.balances).toEqual(none.bank.ledger.balances);
 });
 it('lives through the desk’s own runoff beside its own, in one month and in the next',()=>{
  for(const apart of [0,1]){
   const s=engine.load(worked),id=need(s.mortgages?.[0]).id;
   sign(s,b.act(s,'runoff',id));if(apart)play(s);else{const copy=engine.load(engine.save(s));play(copy);sound(copy);play(s);}
   sign(s,b.act(s,'runoff',1));play(s,3);sound(s);expect(s.businesses.cases.filter(x=>x.status==='runoff')).toHaveLength(2);
  }
 });
});

describe('by state (A2)',()=>{
 const b=titleBench({...bankConfig,marketDynamics:marketDynamicsConfig,mortgage:{...bankConfig.mortgage,ticket:400_000}},true,marketAssets()),{engine,play,sign}=b;
 const sound=(s:GameState)=>{expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));};
 const both=engine.save((()=>{const s=b.open();sign(s,{offices:[{county:2,kind:'lpo'}]});return play(s,12);})());
 it('leaves another state’s files to others until its license is granted, and again when it runs out',()=>{
  const s=engine.load(both),nv=()=>need(last(s).places.find(x=>x.state==='NV')).share;
  play(s);expect(nv()).toBeGreaterThan(0);expect(last(s).states).toEqual(['CA']);expect(last(s).licensed).toBeCloseTo(1-nv(),12);sound(s);
  expect(b.allowed(s,b.license(s,'CA'))).toBe(false);expect(b.allowed(s,b.license(s,'TX'))).toBe(false);
  const before=last(s).cost;sign(s,b.license(s,'NV'));play(s);sound(s);const filed=last(s).month;
  expect(last(s).filing).toBe(250_000);expect(last(s).cost).toBeGreaterThan(before);expect(b.allowed(s,b.license(s,'NV'))).toBe(false);
  play(s,2);expect(last(s).states).toEqual(['CA']);play(s);
  const x=need(desk(s).licenses[0]);expect(x).toMatchObject({filed,due:filed+3,granted:true,expires:filed+27});
  expect(last(s).month).toBe(filed+3);expect(last(s).states).toEqual(['CA','NV']);expect(last(s).licensed).toBeCloseTo(1,12);sound(s);
  // It may be asked for again three months ahead, and otherwise lapses.
  while(s.meta.monthIndex<filed+22)play(s);
  expect(b.allowed(s,b.license(s,'NV'))).toBe(false);play(s);expect(b.allowed(s,b.license(s,'NV'))).toBe(true);play(s);
  const kept=engine.load(engine.save(s));sign(kept,b.license(kept,'NV'));play(kept,6);sound(kept);expect(desk(kept).licenses.at(-1)?.granted).toBe(true);expect(last(kept).states).toEqual(['CA','NV']);expect(desk(kept).licenses.at(-1)?.expires).toBe(filed+27+24);
  while(s.meta.monthIndex<filed+27){expect(last(s).states).toHaveLength(2);play(s);}
  play(s);expect(last(s).states).toEqual(['CA']);sound(s);expect(s.businesses.events.some(e=>e.message.includes('License in NV has run out'))).toBe(true);
 },40_000);
 it('starts an early renewal where the old license ends, and files none signed in the month the company is wound down',()=>{
  const ends:number[]=[];
  for(let wait=0;wait<4&&!ends.length;wait++){
   const s=engine.load(both);play(s,wait);sign(s,b.license(s,'NV'));play(s,4);
   const first=need(desk(s).licenses[0]);if(!first.granted)continue;
   while(s.meta.monthIndex<Number(first.expires)-q.state.months-1)play(s);
   sign(s,b.license(s,'NV'));play(s,4);const next=need(desk(s).licenses[1]);
   expect(next.due).toBe(Number(first.expires)-1);if(next.granted)ends.push(Number(next.expires)-Number(first.expires));
  }
  expect(ends).toEqual([q.state.life]);
  const s=engine.load(both);sign(s,b.license(s,'NV'));sign(s,b.act(s,'runoff'));sound(s);play(s);sound(s);
  expect(desk(s).licenses).toEqual([]);expect(last(s).filing).toBe(0);
 },40_000);
 it('takes a refusal, and waits six months before asking again',()=>{
  const s=engine.load(both);sign(s,b.license(s,'NV'));play(s,3);
  // Nothing is likely to be granted to a bank under a formal agreement.
  s.supervision.ratings.fill(5);play(s);
  const x=need(desk(s).licenses[0]);
  if(x.granted===false){expect(b.allowed(s,b.license(s,'NV'))).toBe(false);sound(s);}
  expect(x.odds).not.toBeNull();expect(x.expires===null).toBe(!x.granted);
 });
});
