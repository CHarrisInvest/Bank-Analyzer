import {describe,expect,it} from 'vitest';
import {bankConfig} from '@denovo/config';
import type {GameState} from '../src/index';
import {bookCommunity,clearCommunity,costCommunity,developmentHeld,figuresAt,holdingsOf,lockCommunity,overWelfareLimit,settleCommunity,welfareCap,welfareCount} from '../src/businesses/community';
import {lendingLimits} from '../src/bank/material';
import {netAssets} from '../src/bank/measures';
import {invalidCommunity} from '../src/businesses/community-validation';
import {ask,balance,bench,child,company,desk,last,limits,need,partner,sub,takes,terms} from '../bin/community';

const b=bench(),{engine,play,sign}=b,c=engine.catalog;
const saved=(make:()=>GameState)=>{let bytes:Uint8Array|undefined;return ()=>engine.load(bytes??=engine.save(make()));};
const bank=saved(()=>b.working()),cdc=saved(()=>b.working(sub,150000000)),parent=saved(()=>b.working(company,250000000));
/** Total capital whose limit is exactly this many cents, and one cent of limit less. */
const capitalFor=(cap:number)=>Math.ceil(cap/.15);
const set=(s:GameState,cap:number)=>{need(s.bank.capital as {totalCapital:number}|null).totalCapital=capitalFor(cap);expect(welfareCap(c,capitalFor(cap))).toBe(cap);return s;};
const lots=[{amount:25000000},{amount:50000000,draws:4},{kind:'deposit' as const,amount:10000000}];

describe('15% of capital and surplus',()=>{
 it('is a whole number of cents, exact at every size, and nothing without capital',()=>{
  for(const [total,cap] of [[1000000000,150000000],[1000000007,150000001],[1000000006,150000000],[666666667,100000000],[666666666,99999999],[9007199254740000,1351079888211000],[0,0],[-5,0]] as const)expect(welfareCap(c,total),String(total)).toBe(cap);
 });
 it('takes an order that lands on it to the cent and refuses the same order a cent over: draws, deposits and loans together',()=>{
  const all=85000000;
  for(const [cap,ok] of [[all+1,true],[all,true],[all-1,false]] as const){
   const s=set(bank(),cap),xs=ask(s,lots);
   expect(b.refused(s,b.order(s,takes(...xs))),String(cap)).toBe(!ok);
   expect(welfareCount(c,s).total).toBe(ok?all:0);
  }
 });
 it('refuses everything at no capital or less',()=>{
  for(const total of [0,-1e9]){
   const s=bank();
   need(s.bank.capital as {totalCapital:number}|null).totalCapital=total;
   expect(b.refused(s,b.order(s,takes(...ask(s,[{kind:'deposit',amount:10000000}]))))).toBe(true);
  }
 });
 it('counts what the bank has in its corporation once, whatever the corporation then buys',()=>{
  const s=cdc(),money=netAssets(c,child(s).ledger.balances),before=welfareCount(c,s);
  expect(before).toEqual({direct:0,within:money,total:money});
  b.send(s,takes(...ask(s,[{amount:50000000}])));
  expect(last(s).lent).toBe(50000000);
  expect(welfareCount(c,s).within).toBe(netAssets(c,child(s).ledger.balances));
  expect(developmentHeld(s)).toBe(50000000);
  expect(holdingsOf(s)).toMatchObject([{desk:1,holder:'bankSub',kind:'loan',balance:50000000}]);
 });
 it('counts an order for the bank and one for its corporation in the same month together, either way round',()=>{
  const both=saved(()=>b.open(terms,0,cdc())),lend=25000000;
  for(const first of ['take','fund'])for(const [over,ok] of [[0,true],[1,false]] as const){
   const s=both();
   play(s,5);
   const put=limits(b,s).room-lend+over;
   const take=b.order(s,takes(...ask(s,[{amount:lend}],1)),1),fund=b.fund(s,'capitalize',put,1);
   sign(s,first==='take'?take:fund);
   expect(b.refused(s,first==='take'?fund:take),first+over).toBe(!ok);
   if(!ok)continue;
   play(s);
   expect([last(s,1).lent,last(s,1).failed,child(s).history.at(-1)?.order?.amount]).toEqual([lend,'',put]);
  }
 });
 it('asks again as the money moves: a fall in capital between the signature and 11a leaves the new holdings out, and what is held stays',()=>{
  const run=(cap:number)=>{
   const s=bank(),xs=ask(s,lots.slice(1));
   sign(s,b.order(s,takes(...xs)));
   lockCommunity(c,s);clearCommunity(c,s,null);bookCommunity(c,s);costCommunity(c,s);
   set(s,cap);
   settleCommunity(c,s,null,'bank');
   return last(s);
  };
  expect(run(60000000)).toMatchObject({failed:'',lent:12500000,placed:10000000});
  expect(run(59999999)).toMatchObject({failed:'Public welfare limit',lent:0,placed:0,book:[]});
 });
 it('sells nothing when capital falls later and still pays the draws it promised, but takes on nothing new',()=>{
  const s=bank();
  b.send(s,takes(...ask(s,[{amount:100000000,draws:4}])));
  play(s,2);
  set(s,1000);
  expect(b.refused(s,b.order(s,takes(...ask(s,[{kind:'deposit',amount:10000000}]))))).toBe(true);
  lockCommunity(c,s);clearCommunity(c,s,null);bookCommunity(c,s);costCommunity(c,s);settleCommunity(c,s,null,'bank');
  expect(last(s)).toMatchObject({drawn:25000000,missed:0,deals:[]});
  expect(last(s).evidence.room).toBe(0);
  expect(need(last(s).book[0]).funded).toBe(50000000);
 });
 it('does not reach a corporation of the holding company, which is shown and refused nothing for it',()=>{
  const s=set(parent(),1000);
  sign(s,b.order(s,takes(...ask(s,[{amount:100000000}]))));
  expect(welfareCount(c,s)).toEqual({direct:0,within:0,total:0});
  expect(overWelfareLimit(c,s,[{id:1,month:s.meta.monthIndex,action:'capitalize',amount:1e9}])).toBe(false);
  expect(developmentHeld(s)).toBe(0);
 });
 it('does not bind the holding company’s corporation while the bank itself stands over it: signed, funded and paid for all the same (the owner, 24 December 2026)',()=>{
  const s=b.working(terms,0,b.open(company,200000000,b.opening(true))),at=(line:string)=>need(s.entityBooks?.communities).findIndex(d=>s.businesses.cases.find(x=>x.id===d.id)?.terms.line===line);
  const own=at('communityDesk'),far=at('cdcCompany'),id=desk(s,far).id;
  sign(s,b.order(s,takes(...ask(s,[{amount:50000000}],own)),own));play(s);
  set(s,40000000);
  expect(welfareCount(c,s)).toMatchObject({within:0,total:last(s,own).stock});
  expect(last(s,own).stock).toBeGreaterThan(40000000);
  // The bank may take nothing more; its owner's corporation may.
  expect(b.refused(s,b.order(s,takes(...ask(s,[{kind:'deposit',amount:10000000}],own)),own))).toBe(true);
  expect(b.refused(s,b.order(s,takes(...ask(s,[{amount:100000000}],far)),far))).toBe(false);
  expect(overWelfareLimit(c,s,[{id,month:s.meta.monthIndex,action:'capitalize',amount:50000000}])).toBe(false);
  lockCommunity(c,s);clearCommunity(c,s,null);bookCommunity(c,s);costCommunity(c,s);settleCommunity(c,s,null,'subsidiary');
  expect(last(s,far)).toMatchObject({evidence:{reason:'',room:null,each:null},means:{over:false},failed:'',lent:100000000});
 });
 it('counts an advance to the corporation, and money that only pays for what was promised adds nothing',()=>{
  const s=cdc(),{total}=welfareCount(c,s);
  set(s,total+100);
  const order=(action:'capitalize'|'advance'|'distribute',amount:number)=>[{id:1,month:s.meta.monthIndex,action,amount}];
  expect([overWelfareLimit(c,s,order('advance',100)),overWelfareLimit(c,s,order('advance',101)),overWelfareLimit(c,s,order('capitalize',101)),overWelfareLimit(c,s,order('distribute',101))]).toEqual([false,true,true,false]);
  desk(s).history.push({...last(s),book:[{id:9,kind:'loan',opened:1,months:60,draws:4,amount:total+500,funded:0,balance:0,rate:0,owed:0,late:0}]});
  expect([overWelfareLimit(c,s,order('capitalize',500)),overWelfareLimit(c,s,order('capitalize',501))]).toEqual([false,true]);
 });
 it('holds one borrower to the bank’s own lending limit as well',()=>{
  const s=bank(),house=lendingLimits(c.config.material,need(s.bank.capital).totalCapital,s.settings.material).house;
  const h=b.send(s,takes(...ask(s,[{amount:250000000}])));
  expect(h.evidence.each).toBe(house);
  expect(h.refusals.map(x=>x.reason)).toEqual(house<250000000?['Lending limit for one borrower']:[]);
 });
 it('takes a partner’s part of an offer and counts no more than that',()=>{
  const s=b.working({...terms,route:partner}),xs=ask(s,[{amount:25000000}]);
  set(s,10000000);
  sign(s,b.order(s,takes(...xs)));
  expect(welfareCount(c,s).direct).toBe(10000000);
  set(s,9999999);
  expect(b.refused(s,b.order(s,takes(...xs)))).toBe(true);
 });
});
it('never lets a policy past it, month after month',()=>{
 const s=bank();
 b.send(s,{policy:{mode:'policy',review:true,total:1e12,each:1e12,spread:-.04,loans:true,deposits:true}});
 for(let m=0;m<24;m++){
  play(s);
  const {cap,count}=limits(b,s),h=last(s);
  if(h.deals.length&&!h.failed)expect(h.book.reduce((n,x)=>n+x.balance+x.amount-x.funded,0)).toBeLessThanOrEqual(Math.floor(h.evidence.capital*bankConfig.community.limit));
  expect(count).toBeLessThanOrEqual(cap*1.05);
 }
 expect(last(s).stock).toBeGreaterThan(200000000);
 expect(balance(engine,s.bank.ledger,'1476')+balance(engine,s.bank.ledger,'1132')).toBe(last(s).stock);
});
describe('what a load asks of the desks’ closes',()=>{
 it('months that signed for more stayed inside the limit, whatever the closes say of cash and capital',()=>{
  const s=bank();
  b.send(s,takes(...ask(s,[{amount:50000000,draws:4}])));b.send(s,takes(...ask(s,[{amount:25000000}])));
  // Without the bank's own closes beside it, as in a packet, the desk's record has to stand by itself.
  const with_=(cap:number)=>{
   const x=structuredClone(s) as GameState,h=last(x);
   x.closes=[];
   Object.assign(h.evidence,{capital:capitalFor(cap),total:cap,room:25000000,each:25000000});
   return invalidCommunity(c,x,true,false);
  };
  const held=last(s).book.reduce((n,x)=>n+x.balance+x.amount-x.funded,0);
  expect(held).toBe(75000000);
  expect([with_(held),with_(held-1)]).toEqual([false,true]);
 });
 it('two desks heard no more offers in a month than the region’s one list holds',()=>{
  const s=b.working(terms,0,cdc()),one={kind:'deposit' as const,amount:10000000},most=bankConfig.community.flow.draws;
  const heard=(a:number,z:number)=>{ask(s,Array.from({length:a},()=>one),0);ask(s,Array.from({length:z},()=>one),1);return invalidCommunity(c,s,false,false);};
  expect([heard(2,most-2),heard(2,most-1),heard(most-1,2),heard(most,0)]).toEqual([false,true,true,false]);
 });
 it('the figures beside each close are the desks’ own, month by month: any other is refused',()=>{
  const s=b.working(terms,0,cdc());
  b.send(s,takes(...ask(s,[{amount:50000000,draws:4},{kind:'deposit',amount:25000000}],1)),1);play(s,2);
  const from=desk(s,1).paid,at=(m:number)=>s.closes[m]?.bank.community;
  // The corporation's own desk came first: from its month the figures are kept, at nothing for the bank itself.
  expect([at(desk(s,0).paid-1),at(desk(s,0).paid)?.loans,at(from+1)?.deposits]).toEqual([undefined,0,0]);
  for(const [m,x] of s.closes.entries())expect(x.bank.community,String(m)).toEqual(figuresAt(c,s,m));
  expect(at(s.meta.monthIndex-1)).toMatchObject({loans:last(s,1).book.reduce((n,h)=>h.kind==='loan'?n+h.balance:n,0),deposits:25000000,provision:last(s,1).provision,allowance:last(s,1).reserve,unfunded:37500000});
  const middle=s.meta.monthIndex-2,keys=Object.keys(need(at(middle))) as (keyof NonNullable<ReturnType<typeof at>>)[];
  expect(keys).toHaveLength(11);
  expect(invalidCommunity(c,s,false,false)).toBe(false);
  for(const key of keys){
   const x=structuredClone(s) as GameState;
   need(x.closes[middle]?.bank.community)[key]+=1;
   expect(invalidCommunity(c,x,false,false),key).toBe(true);
  }
  const x=engine.load(engine.save(s));
  need(x.closes[middle]?.bank.community).late=1;
  expect(()=>engine.load(engine.save(x))).toThrow('community development');
 });
});
