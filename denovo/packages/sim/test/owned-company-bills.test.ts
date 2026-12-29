import {describe,expect,it} from 'vitest';
import {bankConfig,type BusinessTerms} from '@denovo/config';
import {leafOf} from '../src/accounting/coa';
import {periodRecord} from '../src/accounting/ledger';
import {classTotal} from '../src/bank/measures';
import {exposure} from '../src/businesses/powers';
import {managementProblem,unpack} from '../src/businesses/profit';
import type {GameState} from '../src/index';
import {ask,balance,bench,desk,last,need,sub,takes} from '../bin/community';
import {swap} from '../bin/customer-derivatives';

/**
 * A company the bank owns, with a large team, goes four months without paying its bills; then the bank brings the money.
 * In that month its cash and its bills stand side by side. Until Stage 34 what it owes came off the bank's other assets,
 * which Treasury's row carries, and the row fell below nothing: the check of a save let it, by so much and no more.
 * 2026-12-25, Stage 34, repair 4 (the owner): what it owes is added back (`owned-company-capital.test.ts`), the row
 * stays above nothing, and the check is plain again: no row may stand below nothing. The game must load, as before.
 */
const b=bench(),{engine:e,play,sign}=b,c=e.catalog,weight=12,width=19;
const kid=(s:GameState)=>need(s.entityBooks?.children[0]);
const lines:readonly (readonly [string,BusinessTerms,number])[]=[
 ['cdc',{...sub,route:{mode:'build',producers:20,platformCents:10000000,rampMonths:2}},120000000],
 ['swapOffice',{line:'swapOffice',swap,route:{mode:'build',producers:20,platformCents:1000000,rampMonths:2}},50000000]];
/** What the company owes, but for an advance of the bank's own. */
const bills=(s:GameState,m:number)=>-periodRecord(kid(s).ledger,m).closing.reduce((n,x,i)=>n+(c.chart.leaves[i]?.class==='liability'?x:0),0);
/** By hand, from the company's ledger: its worth, less the cash and the holdings that are weighed apart: what the row held for it before Stage 34, and the least the check then let it be. */
const bound=(s:GameState,m:number)=>{
 const {closing}=periodRecord(kid(s).ledger,m),at=(code:string)=>Number(closing[leafOf(c.chart,code)]),q=bankConfig.community.accounts;
 return Math.min(0,classTotal(c,closing,'equity')-at('1120')-at(q.loans)-at(q.deposits));
};
const treasury=(s:GameState,m:number)=>need(unpack(c,need(s.management.history[m])).find(r=>r.line==='alm'));
/** The same save with one row's weight written over; what the check on load says of it. */
function altered(s:GameState,m:number,line:string,rwa:number){
 const x=e.load(e.save(s)),row=need(x.management.history[m]),i=row.keys.findIndex(k=>k.split('/')[1]===line),at=i*width+weight,data=[...row.data];
 const pos=data.findIndex((v,j)=>j%2===0&&v>=at);
 if(data[pos]===at)data[pos+1]=rwa;else data.splice(pos,0,at,rwa);
 row.data=Float64Array.from(data);
 expect(need(unpack(c,row)[i]).rwa).toBe(rwa);
 return managementProblem(c,x,false,false);
}
for(const [name,terms,capital] of lines)describe(name+', 20 teams, four months of bills unpaid, and then the money',()=>{
 const played=(()=>{
  let made:{s:GameState;month:number}|undefined;
  return ()=>{
   if(made)return made;
   const s=b.clear(b.launch(terms,b.opening(false,'OWNER-0'))),id=need(s.businesses.cases.at(-1)).id;
   sign(s,b.fund(s,'capitalize',capital,id));play(s);
   sign(s,b.fund(s,'commit',exposure(terms.route),id));play(s);
   for(let owed=0;owed<4;){play(s);if(!balance(e,kid(s).ledger,'1120')&&bills(s,s.meta.monthIndex-1)>0)owed++;}
   sign(s,b.fund(s,'capitalize',Math.round(1.6*bills(s,s.meta.monthIndex-1)),id));
   play(s);
   return made={s,month:s.meta.monthIndex-1};
  };
 })();
 it('leaves Treasury’s row what the bank’s own other assets make it, and the save loads',()=>{
  const {s:start,month}=played();
  // The state in question: money in hand, a company worth something, its bills still there, which would have put Treasury's row below nothing.
  expect(balance(e,kid(start).ledger,'1120')).toBeGreaterThan(0);
  expect(classTotal(c,kid(start).ledger.balances,'equity')).toBeGreaterThan(0);
  const row=treasury(start,month);
  expect(row.rwa).toBeGreaterThan(0);expect(row.capital).toBeGreaterThan(0);
  expect(row.rwa-bills(start,month)).toBeLessThan(0);
  expect(bound(start,month)).toBe(-bills(start,month));
  // It is the bank's own other assets: the same, within its month's changes, as before the money came.
  const [was,now]=[month-1,month].map(m=>treasury(start,m).rwa);
  expect(Math.abs(need(now)/need(was)-1)).toBeLessThan(.05);
  expect(e.hash(e.load(e.save(start)))).toBe(e.hash(start));
  e.loadForecast(e.forecastPacket(start));
 });
 it('is saved, loaded and played on alike every month after it, until past a year’s end',()=>{
  const {s:start}=played();
  const t=e.load(e.save(start));
  let s=e.load(e.save(start)),years=0;
  for(let k=0;k<2||!years;k++){
   play(s);play(t);
   s=e.load(e.save(s));
   expect(e.hash(s),String(s.meta.monthIndex)).toBe(e.hash(t));
   if(s.meta.monthIndex%12===7)years++;
  }
  e.loadForecast(e.forecastPacket(s));
 });
 it('is refused with any row below nothing, Treasury’s among them, whatever the company owes',()=>{
  const {s,month}=played(),least=bound(s,month);
  expect(altered(s,month,'alm',treasury(s,month).rwa)).toBeNull();
  expect(least).toBeLessThan(-1000);
  expect(altered(s,month,'alm',least)).toBe('Invalid management dimension');
  expect(altered(s,month,'alm',-1000)).toBe('Invalid management dimension');
  expect(altered(s,month,'legacy',-1000)).toBe('Invalid management dimension');
  // To the cent: the check asks of the row's capital, in whole cents, so the least weight it can hold is the first that rounds to one.
  const m=s.management.history.findIndex((_,k)=>k>12&&treasury(s,k).rwa>0&&(kid(s).since>k||!bills(s,k))),{target}=need(s.management.history[m]);
  expect(m).toBeGreaterThan(12);
  const first=Math.ceil(.5/target);
  expect(first).toBeLessThan(10);
  expect(altered(s,m,'alm',-first)).toBe('Invalid management dimension');
  expect(altered(s,m,'alm',1-first)).toBeNull();
 });
});

describe('a cdc of 10 teams that holds $1.5 million of loans, with bills beyond the bank’s own other assets',()=>{
 const holds=(s:GameState,m:number)=>{const {closing}=periodRecord(kid(s).ledger,m),q=bankConfig.community.accounts;return Number(closing[leafOf(c.chart,q.loans)])+Number(closing[leafOf(c.chart,q.deposits)]);};
 it('is saved, loaded and played on alike, in the months its bills and the reserve on its loans would have put the row below nothing',()=>{
  const s=b.open({...sub,route:{mode:'build',producers:10,platformCents:1000000,rampMonths:2}},230000000,b.opening(false,'OWNER-0')),{id}=desk(s);
  while(!desk(s).seats)play(s);
  sign(s,b.order(s,takes(...ask(s,[1,2,3].map(()=>({amount:50000000,months:120}))))));play(s);
  expect(last(s).lent).toBe(150000000);
  const early=e.save(s);
  let owing=0,money=0;
  for(let k=0;k<26&&!(owing>2&&money);k++){
   const owed=bills(s,s.meta.monthIndex-1),before=e.save(s),pays=owed>120000000&&!money;
   if(pays){sign(s,b.fund(s,'capitalize',Math.round(1.1*owed),id));money=s.meta.monthIndex;}
   play(s);
   const now=s.meta.monthIndex-1,row=treasury(s,now).rwa;
   expect(row,String(now)).toBeGreaterThan(0);
   if(row+bound(s,now)<0)owing++;
   const loaded=e.load(e.save(s)),other=e.load(before);
   expect(e.hash(loaded),String(now)).toBe(e.hash(s));
   if(pays)sign(other,b.fund(other,'capitalize',Math.round(1.1*owed),id));
   play(other);
   expect(e.hash(other),String(now)).toBe(e.hash(s));
  }
  expect([owing>2,money>0]).toEqual([true,true]);
  expect(holds(s,s.meta.monthIndex-1)).toBeGreaterThan(120000000);
  // Nor with an advance of the bank's on both books.
  const lent=e.load(early),amount=2000000,m=lent.meta.monthIndex;
  sign(lent,b.fund(lent,'advance',amount,id));play(lent);
  expect(kid(lent).history.at(-1)?.order).toMatchObject({action:'advance',amount});
  expect(altered(lent,m,'alm',treasury(lent,m).rwa)).toBeNull();
  expect(altered(lent,m,'alm',bound(lent,m)+amount)).toBe('Invalid management dimension');
 });
});
