import {describe,expect,it} from 'vitest';
import {bankConfig,ENFORCEMENT_ACTIONS,marketDynamicsConfig} from '@denovo/config';
import type {GameState} from '../src/index';
import {consensusPath} from '../src/index';
import {marketAssets} from '../bin/insurer-market';
import {busyBench,child,desk,last,line,need,sells,titleBench} from '../bin/title-company';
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
  const before=last(s).cost,quoted=(engine.familyView(s,1) as {stateFee:number}|null)?.stateFee,without=engine.load(engine.save(s));sign(s,b.license(s,'NV'));play(s);play(without);
  expect(b.balance(child(without).ledger,'1120')-b.balance(child(s).ledger,'1120')).toBe(quoted);
  sound(s);const filed=last(s).month;
  // At the prices of the month it is filed in, as every fee is (item 169): quoted, paid out of its own cash and told alike.
  const fee=Math.round(250_000*(1+bankConfig.opex.annualGrowth)**(filed/12));expect(fee).toBeGreaterThan(250_000);
  expect([quoted,last(s).filing]).toEqual([fee,fee]);expect(last(s).cost).toBeGreaterThan(before);expect(b.allowed(s,b.license(s,'NV'))).toBe(false);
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
 it('refuses a save with a license, or an application for one, in a state the bank has no county in',()=>{
  const s=engine.load(both);sign(s,b.license(s,'NV'));play(s);expect(line(s).status).toBe('effective');const bytes=engine.save(s);
  // The month's order is altered with it, so that nothing else in the company's record disagrees.
  const loads=(state:string)=>{const x=engine.load(bytes);need(desk(x).licenses[0]).state=state;need(last(x).order).license=state;try{engine.load(engine.save(x));return true;}catch{return false;}};
  expect(['NV','TX','ZZ'].map(loads)).toEqual([true,false,false]);
 });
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
 /** The first month from which the state, asked, says no by the game's own draw; and the game as it was when asked. */
 let found:{after:Uint8Array;filed:number;before:Uint8Array}|undefined;
 function refused(){
  if(found)return {...found,s:engine.load(found.after)};
  for(let wait=0;wait<24;wait++){
   const s=engine.load(both);play(s,wait);sign(s,b.license(s,'NV'));const before=engine.save(s),filed=s.meta.monthIndex;play(s,4);
   if(desk(s).licenses[0]?.granted===false){found={after:engine.save(s),filed,before};return {...found,s};}
  }
  throw Error('Never refused');
 }
 it('takes a refusal, and waits six months before asking again',()=>{
  const {s,filed}=refused(),x=need(desk(s).licenses[0]);
  expect(x).toMatchObject({filed,due:filed+3,granted:false,expires:null});expect(x.odds).toBeGreaterThan(0);
  // The company is at work and the fee is there: nothing but the wait stands in the way.
  for(let m=x.due+1;m<x.due+6;m++){expect(s.meta.monthIndex).toBe(m);expect(line(s).status).toBe('effective');expect(b.balance(need(s.entityBooks?.children[0]).ledger,'1120')).toBeGreaterThan(1_000_000);expect(b.allowed(s,b.license(s,'NV'))).toBe(false);play(s);}
  sound(s);expect(b.allowed(s,b.license(s,'NV'))).toBe(true);sign(s,b.license(s,'NV'));play(s);sound(s);expect(desk(s).licenses).toHaveLength(2);
 },40_000);
 it('draws no answer in a month made to follow an economy: the likelier one stands',()=>{
  const {before}=refused(),s=engine.load(before);
  for(let i=0;i<4;i++){b.calm(s);engine.playAlong(s,consensusPath(need(s.macro).outlook),1);}
  expect(need(desk(s).licenses[0])).toMatchObject({granted:true});
 },40_000);
 it('waits a month longer where the bank is under an informal action',()=>{
  const s=engine.load(both);s.enforcement.action=ENFORCEMENT_ACTIONS.indexOf('informal');sign(s,b.license(s,'NV'));play(s);
  const x=need(desk(s).licenses[0]);expect(line(s).status).toBe('effective');expect(x.due-x.filed).toBe(q.state.months+bankConfig.applications.odds.informal.months);sound(s);
 });
});

describe('a territory in the Pacific, whose name the table of foreclosures does not have',()=>{
 const assets=marketAssets(),[,second]=assets.markets.states?.states??[];
 if(!second)throw Error('No second state');
 second.abbr='MP';second.name='Northern Mariana Islands';
 const b=titleBench({...bankConfig,marketDynamics:marketDynamicsConfig,mortgage:{...bankConfig.mortgage,ticket:400_000}},true,assets),{engine,play,sign}=b;
 const office={offices:[{county:2,kind:'lpo' as const}]},sound=(s:GameState)=>{expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));};
 const each=(s:GameState,n:number)=>{for(let i=0;i<n;i++){play(s);sound(s);}return s;},share=(s:GameState)=>last(s).places.find(x=>x.state==='MP')?.share??0;
 it('is no trouble to a company at work, and is licensed and worked in like any state',()=>{
  expect(Object.keys(bankConfig.states.foreclosure)).not.toContain('MP');
  const s=play(b.open(),4);sign(s,office);each(s,3);expect(desk(s).places.map(x=>x.state)).toEqual(['CA','MP']);
  while(!share(s))play(s);sound(s);expect(last(s).licensed).toBeCloseTo(1-share(s),12);
  for(let i=0;last(s).states.length<2;i++){if(i>30)throw Error('Never licensed');if(b.allowed(s,b.license(s,'MP')))sign(s,b.license(s,'MP'));play(s);}
  expect(last(s).states).toEqual(['CA','MP']);expect(last(s).licensed).toBeCloseTo(1,12);sound(s);
 },60_000);
 it('is no trouble where the office came first',()=>{
  const s=b.licensed();sign(s,office);play(s);sign(s,b.fund(s,'capitalize',60_000_000));play(s);sign(s,b.fund(s,'commit',7_500_000));
  each(s,3);expect(last(s).places.map(x=>x.state)).toEqual(['CA','MP']);play(s,12);sound(s);
 },60_000);
 it('refuses a save that names a place its bank has no county in, wherever it stands',()=>{
  const s=play(b.open(),4);sign(s,office);play(s,3);const bytes=engine.save(s);
  const loads=(f:(x:GameState)=>void)=>{const x=engine.load(bytes);f(x);try{engine.load(engine.save(x));return true;}catch{return false;}};
  expect(loads(()=>undefined)).toBe(true);
  for(const name of ['NV','ZZ'])for(const f of [
   (x:GameState)=>{desk(x).places.push({state:name,share:0});},(x:GameState)=>{need(desk(x).places[1]).state=name;},(x:GameState)=>{last(x).places.push({state:name,share:0});},
   // In every place at once, so that only the bank's counties can say so.
   (x:GameState)=>{desk(x).places.push({state:name,share:0});for(const h of desk(x).history)h.places.push({state:name,share:0});},
  ])expect(loads(f),name+String(f)).toBe(false);
 });
});
