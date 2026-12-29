import {describe,expect,it} from 'vitest';
import {groupConfig} from '@denovo/config';
import type {GameState} from '../src/index';
import {priceLevel} from '../src/game/compliance';
import {exposure} from '../src/businesses/powers';
import {companyBench,lineOf,need} from '../bin/company-lines';

/** What is signed is what settles (Stage 34, U4; items 64, 71 and 76): one judge for every line, on one purse, at the limit and a cent over. Money is in cents. */
const b=companyBench(),{engine}=b,start=engine.save(b.opening()),month=(s:GameState)=>s.meta.monthIndex;
const again=(s:GameState)=>{const t=engine.load(engine.save(s));expect(engine.hash(t)).toBe(engine.hash(s));return t;};
const parentCash=(s:GameState)=>b.balance(need(s.organization.parent).ledger,b.c.roles.cash);
/** The holding company's own bills of a month, by hand: a twelfth of each yearly line, each to the cent, at the month's prices. */
const bills=(s:GameState)=>{const {professional,administration,compliance,support}=groupConfig.operations;return [professional,administration,compliance,support].reduce((n,x)=>n+Math.round(100*(x*priceLevel(b.c,month(s))/12)),0);};

describe('several companies on one purse',()=>{
 const LINE=['settlement','cdcCompany','muniDealerCompany','processing'],s0=engine.load(start),ids=b.authorize(s0,...LINE.map(lineOf));
 // The purse is brought down until four orders the board allows can empty it.
 const spare=b.authorize(s0,lineOf('leasingCompany'))[0] as number;
 for(let first=true;;first=false){
  const v=Number(engine.statements(s0,{scope:'parent'}).balance.totalEquity),most=Math.floor(v*.09),left=parentCash(s0);
  if(!first&&left<3.5*most)break;
  b.sign(s0,b.batch(s0,[spare,'capitalize',Math.min(most,left-3*most)]));b.play(s0);
 }
 const bytes=engine.save(s0),free=parentCash(s0)-bills(s0),each=Math.floor(free/4),parts=(over:number)=>ids.map((id,k):[number,'capitalize',number]=>[id,'capitalize',k?each:free-3*each+over]);
 it('settles the last cent of it whole, and refuses a cent more whole, as it is signed',()=>{
  const s=engine.load(bytes),before=engine.hash(s);
  expect(engine.submitDecisions(s,b.batch(s,...parts(1))).ok).toBe(false);
  // Nothing of a refused batch is kept, and any one order of it is inside the purse.
  expect(engine.hash(s)).toBe(before);
  for(const x of parts(1))expect(b.allowed(s,b.batch(s,x))).toBe(true);
  b.sign(s,b.batch(s,...parts(0)));again(s);b.play(s);
  for(const [id,,amount] of parts(0))expect(b.settled(s,id)).toMatchObject({action:'capitalize',amount});
  expect(parentCash(s)).toBe(0);again(s);
 });
 it('counts it in whatever order the batch is written',()=>{
  for(const turn of [0,1,2,3]){const s=engine.load(bytes),xs=parts(1);expect(b.allowed(s,b.batch(s,...xs.slice(turn),...xs.slice(0,turn)))).toBe(false);}
 });
 it('takes a batch of which one part would be refused down with it',()=>{
  const s=engine.load(bytes),[first,second]=parts(0);
  expect(b.allowed(s,b.batch(s,need(first),[spare,'distribute',1]))).toBe(false);
  expect(b.allowed(s,b.batch(s,need(first),need(second)))).toBe(true);
 });
});

describe('an advance from the bank',()=>{
 /** The most a company may borrow for a month on this much cash: the loan and its haircut of three tenths inside the cash its fee leaves. */
 const most=(cash:number,rate:number)=>{let n=Math.floor(cash/1.3);while(cash-Math.round(n*rate/12)<n*1.3-1e-6)n--;return n;};
 it.each(['swapOffice','leasing','leasingCompany','muniDealerCompany','agency','servicingOffice'])('is good for the last cent its cash covers, and refused a cent over: %s',id=>{
  const s=engine.load(start),at=need(b.authorize(s,lineOf(id))[0]);b.form(s,at,20_000_000);
  const n=most(b.cash(s,at),s.rates.prime);
  expect(b.allowed(s,b.batch(s,[at,'advance',n+1]))).toBe(false);
  b.sign(s,b.batch(s,[at,'advance',n]));again(s);b.play(s);
  expect(b.settled(s,at)).toMatchObject({action:'advance',amount:n});
  again(s);b.play(s);expect(b.cash(s,at)).toBe(20_000_000-Math.round(n*s.rates.prime/12));
 });
 it('costs the rate of the day it was signed, whatever rates do in the month',()=>{
  const m=companyBench(undefined,true),s=m.opening(),at=need(m.authorize(s,lineOf('swapOffice'))[0]);m.form(s,at,20_000_000);
  let moved=0;
  for(let k=0;k<12;k++){
   // The last month's loan is paid back before the next is made.
   const quote=s.rates.prime,owed=m.settled(s,at),n=most(m.cash(s,at)-(owed?.action==='advance'?owed.amount:0),quote);
   m.sign(s,m.batch(s,[at,'advance',n]));m.play(s);
   expect(m.settled(s,at)).toMatchObject({action:'advance',amount:n});expect(m.child(s,at).history.at(-1)).toMatchObject({rate:quote,fee:Math.round(n*quote/12)});
   if(s.rates.prime!==quote)moved++;
   m.engine.load(m.engine.save(s));
  }
  expect(moved).toBeGreaterThan(0);
 });
});

describe('two orders of one month',()=>{
 it('are refused where the second would stop the first, whichever that is: a review dropped beside a dividend or a loan, or beside something new',()=>{
  const s=engine.load(start),at=need(b.authorize(s,lineOf('swapOffice'))[0]);b.form(s,at);b.open(s,at);b.play(s,2);
  const desk=need(s.entityBooks?.swaps?.[0]),drop={swaps:{id:at,month:month(s),policy:{...desk.policy,mode:'manual' as const,review:false}}},loan=b.batch(s,[at,'advance',1_000_000]);
  expect([b.allowed(s,drop),b.allowed(s,loan)]).toEqual([true,true]);
  const x=again(s),y=again(s);
  b.sign(x,drop);expect(b.allowed(x,loan)).toBe(false);
  b.sign(y,loan);expect(b.allowed(y,drop)).toBe(false);b.play(y);expect(b.settled(y,at)).toMatchObject({action:'advance'});
 });
 it('leave an order that nothing touches alone: a setting of the bank’s own is not refused for it',()=>{
  const s=engine.load(start),at=need(b.authorize(s,lineOf('settlement'))[0]);b.form(s,at);
  b.sign(s,b.batch(s,[at,'commit',exposure(lineOf('settlement').terms.route)]));
  b.sign(s,{minimumCashShareOfDeposits:.2});b.play(s);expect(b.child(s,at).committed).toBe(month(s)-1);
 });
});

it('is not refused for what the month is only expected to bring: a bank on the very line of its capital', () => {
 const s=engine.load(start),at=need(b.authorize(s,lineOf('settlement'))[0]);
 // The line is drawn a hair under its ratio at the last close, so that any loss of the month takes it under.
 const ratio=need(s.bank.capital).leverageRatio,line=engine.catalog.config.capital.pca.find(x=>x.category==='wellCapitalized');
 if(!line)throw Error('No line');
 const tight=companyBench({...b.c.config,capital:{...b.c.config.capital,pca:b.c.config.capital.pca.map(x=>x===line?{...x,leverage:ratio-1e-9}:x)}} as Parameters<typeof companyBench>[0]);
 const order=b.batch(s,[at,'capitalize',10_000_000]);
 expect(tight.engine.submitDecisions(structuredClone(s),order).ok).toBe(true);
 // One the holding company's own standing bars is refused at once.
 const x=structuredClone(s);need(x.organization.parent?.review).debt.late=true;expect(b.allowed(x,order)).toBe(false);
});
