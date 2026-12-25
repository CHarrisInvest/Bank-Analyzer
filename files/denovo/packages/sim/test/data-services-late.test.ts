import {describe,expect,it} from 'vitest';
import type {BusinessTerms} from '@denovo/config';
import type {GameState} from '../src/index';
import {sharedCosts} from '../src/businesses/data-services';
import {bench,CAPITAL,last,mandate,need,QUIET,route,terms,today} from '../bin/data-services';
import {exposure} from '../src/businesses/powers';

/** A bank whose prices move with its economy, and what the market asks there: $9,000 a month for a person and $10,000 for the platform at opening prices. */
const b=bench(QUIET,true),{engine,play}=b,parts={catalog:engine.catalog,markets:null};
const again=(s:GameState)=>engine.load(engine.save(s)),at=(s:GameState)=>s.meta.monthIndex,the=(s:GameState)=>need(s.businesses.cases[0]);
const ask=(s:GameState,person:number,platform:number)=>engine.submitDecisions(s,{business:{id:s.businesses.next,month:at(s),action:'launch',terms:{...terms,dataServices:{...mandate,person,platform}}}}).ok;
const loads=(s:GameState)=>{try{again(s);return true;}catch{return false;}};
/** The signed terms put at other prices, everywhere the save says them. */
const reworded=(s:GameState,person:number)=>{
 const t=structuredClone(s),x=the(t),was=need(x.terms.dataServices).person,put=(o:{dataServices?:{person:number}|undefined})=>{if(o.dataServices?.person===was)o.dataServices.person=person;};
 put(x.terms);
 for(const m of t.governance.minutes){const p=m.proposal.terms?JSON.parse(m.proposal.terms) as {terms?:BusinessTerms}:null;if(p?.terms?.dataServices){put(p.terms);m.proposal.terms=JSON.stringify(p);}}
 return t;
};
/** From an agreement in force to the desk's work, funded and opened. */
function open(s:GameState){
 b.clear(s);
 const pay=(action:'capitalize'|'commit',amount:number)=>{b.sign(s,{entityOrders:[{id:1,month:at(s),action,amount}]});play(s);};
 for(let k=0;k<2;k++)pay('capitalize',Math.min(CAPITAL,need(need(engine.businesses(s).cases[0]).dataServices).free));
 pay('commit',exposure(route));
 return s;
}
/** Every month's charge again by hand, from the signed prices, the month's prices and what the bank paid for the people it has; and the save of each quarter. */
function billed(s:GameState,months:number){
 const {signed,terms:t}=the(s),{person,platform,people}=need(t.dataServices),seen:{under:number}[]=[];
 for(let i=0;i<months;i++){
  const month=at(s),cost=sharedCosts(parts,s),{prices}=s.staff;
  play(s);
  const h=last(s);
  if(!h.charge)continue;
  // One raise of 3% for each full year since the signing.
  const raises=Math.floor((month-signed)/12),up=(v:number)=>{let x=v;for(let k=0;k<raises;k++)x*=1.03;return Math.round(x);};
  const market=Math.round(900000*prices),price=Math.min(up(person),Math.max(market,up(900000),cost.pay/cost.people)),lent=Math.min(people,cost.people);
  expect(h.charge).toBe(Math.min(cost.pay,Math.floor(lent*price))+Math.min(cost.platform,up(platform)));
  seen.push({under:1-price/market});
  if(i%3===0)expect(engine.hash(again(s))).toBe(engine.hash(s));
 }
 expect(seen.length).toBeGreaterThan(months/2);
 return Math.max(...seen.map(x=>x.under));
}
const start=b.opening(),later=new Map<number,GameState>([[at(start),again(start)]]);
/** The one bank in its tenth and its twenty-second year. */
function until(month:number){
 const kept=later.get(month);
 if(kept)return again(kept);
 const from=need([...later].filter(([m])=>m<month).sort(([x],[y])=>y-x)[0])[1],s=again(from);
 while(at(s)<month&&s.status==='active')play(s);
 later.set(month,s);
 return again(s);
}

describe('the market’s price of the month an agreement is signed in',()=>{
 it.each([['first',8,1],['tenth',117,1.15],['twenty-second',262,1.4]] as const)('is the least that may be signed, billed and loaded in the %s year',(_,month,dearer)=>{
  const s=until(month),{prices}=s.staff,least=[Math.round(900000*prices),Math.round(1000000*prices)] as const;
  expect(prices).toBeGreaterThan(dearer);
  const quote=need(engine.businesses(s).profiles.find(x=>x.id==='processing')).breakEven;
  expect(quote).toMatchObject({market:{person:least[0],platform:least[1],most:2}});
  // Opening prices, a cent under today's, today's, twice them, a cent over.
  expect([ask(again(s),900000,1000000),ask(again(s),least[0]-1,least[1]),ask(again(s),least[0],least[1]-1),ask(again(s),2*least[0],2*least[1]),ask(again(s),2*least[0]+1,least[1])]).toEqual([false,false,false,true,false]);
  expect(ask(s,...least)).toBe(true);
  expect([loads(s),loads(reworded(s,least[0]-1))]).toEqual([true,false]);
  play(s);
  expect([loads(s),loads(reworded(s,least[0])),loads(reworded(s,least[0]-1)),loads(reworded(s,2*least[0]+1))]).toEqual([true,true,false,false]);
  // It is under the market by what prices rise before its next raise and no more: at opening prices it was under by a fifth in the tenth year and by a third in the twenty-second.
  expect(billed(open(s),14)).toBeLessThan(.05);
 });
 it('is kept up with by an agreement signed early and renewed late: a raise for every year between',()=>{
  const s=until(8);
  b.sign(s,{business:{id:1,month:at(s),action:'launch',terms:today(s,terms)}});
  while(at(s)<100)play(s);
  expect(the(s).status).toBe('expired');
  const signed=need(the(s).terms.dataServices).person;
  b.sign(s,{business:{id:1,month:at(s),action:'renew'}});
  expect(loads(s)).toBe(true);
  play(s);open(s);
  expect(need(the(s).terms.dataServices).person).toBe(signed);
  expect(signed).toBeLessThan(.9*900000*s.staff.prices);
  expect(billed(s,14)).toBeLessThan(.05);
 });
});
