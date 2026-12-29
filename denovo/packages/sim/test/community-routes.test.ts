import {describe,expect,it} from 'vitest';
import {businessCommandSchema,type BusinessTerms} from '@denovo/config';
import type {GameState} from '../src/index';
import {powers,profile,schedule} from '../src/businesses/powers';
import {periodRecord} from '../src/accounting/ledger';
import {allocate,unpack} from '../src/businesses/profit';
import {costOf} from '../src/businesses/community';
import type {Holding} from '../src/businesses/community-book';
import {ask,balance,bench,bounds,child,company,desk,last,mandate,need,partner,route,sub,takes,terms} from '../bin/community';

const b=bench(),{engine,play,sign}=b,c=engine.catalog;
const saved=(make:()=>GameState)=>{let bytes:Uint8Array|undefined;return ()=>engine.load(bytes??=engine.save(make()));};
const start=saved(()=>b.opening()),holding=saved(()=>b.opening(true));
const status=(s:GameState)=>need(s.businesses.cases.at(-1)).status;
const launch=(s:GameState,t:BusinessTerms)=>({business:{id:s.businesses.next,month:s.meta.monthIndex,action:'launch' as const,terms:t}});

describe('who may open it, and when',()=>{
 it('needs no holding company at the bank or in a corporation of the bank, and none of them a financial one',()=>{
  expect([terms,sub,company].map(t=>b.refused(start(),launch(start(),t)))).toEqual([false,false,true]);
  const s=holding();
  expect(s.organization.fhcSince).toBeNull();
  expect([terms,sub,company].map(t=>b.refused(holding(),launch(s,t)))).toEqual([false,false,false]);
  for(const t of [terms,sub,company])expect(powers(c,null,s,profile(c,t.line),'build')).toEqual([]);
  expect(powers(c,null,start(),profile(c,'cdcCompany'),'build')).not.toEqual([]);
 });
 it('takes six months new and three with a partner, after a plan review of two months and a notice of two for a holding company',()=>{
  const due=(t:BusinessTerms,filed:number,extended=false)=>schedule(c,profile(c,t.line),t,filed,extended);
  const after=200,lead=(t:BusinessTerms,extended=false)=>due(t,after,extended).earliest-after;
  expect([terms,sub,company].map(t=>lead(t))).toEqual([6,6,8]);
  expect([terms,sub,company].map(t=>lead({...t,route:partner}))).toEqual([3,3,5]);
  expect(lead(company,true)).toBe(9);
  expect(due(terms,1).filings.map(x=>[x.kind,x.due-1])).toEqual([['plan',2]]);
  expect(due(company,1).filings.map(x=>[x.kind,x.due-1])).toEqual([['plan',2],['notice',2]]);
 });
 it('may not be set up a month early, and may the month its authority takes effect has passed',()=>{
  const s=b.launch(terms,start()),earliest=need(s.businesses.cases[0]?.earliest);
  while(s.meta.monthIndex<=earliest-1){expect(b.refused(s,b.fund(s,'commit',10000000))).toBe(true);play(s);}
  expect([status(s),s.meta.monthIndex]).toEqual(['building',earliest]);
  expect(b.refused(s,b.fund(s,'commit',10000000))).toBe(true);
  play(s);
  if(status(s)==='expired'){sign(s,b.act(s,'renew'));play(s);}
  expect(status(s)).toBe('effective');
  sign(s,b.fund(s,'commit',10000000));play(s);
  expect(desk(s)).toMatchObject({paid:s.meta.monthIndex-1,seats:0,policy:{total:0}});
 });
 it('may be cancelled before it starts, is refused where the agreement was declined or has run out, and a purchase is a proposal',()=>{
  const s=b.launch(terms,start());
  sign(s,b.act(s,'cancel'));play(s);
  expect(status(s)).toBe('cancelled');
  const declined=b.launch({...terms,community:{...mandate,accepted:false}},start());
  play(declined,9);
  expect(status(declined)).toBe('refused');
  const short=b.launch({...terms,community:{...mandate,expires:6}},start());
  play(short,9);
  expect(status(short)).toBe('refused');
  const buy=b.launch({...terms,route:{mode:'buy',seller:'seller',priceCents:1,incomingBookCents:1,integrationCents:0,integrationRisk:0}},start());
  play(buy,9);
  expect(['marketplace','expired']).toContain(status(buy));
  expect(b.refused(buy,b.fund(buy,'commit',1))).toBe(true);
 });
 it('opens by a partner at once, and by a team hired away with no borrowers of its own',()=>{
  const p=b.open({...terms,route:partner},0,start());
  play(p);
  expect([last(p).seats,last(p).payroll]).toEqual([1,Math.round(7000000*c.config.staffing.pay.loading/12)]);
  const lift=b.open({...sub,route:{mode:'liftout',producers:1,rampMonths:1,signingCents:5000000,guaranteesCents:1000000,portableClients:5,disputeRisk:.1,attrition:.1}},150000000,start());
  play(lift,4);
  expect(last(lift)).toMatchObject({seats:1,book:[]});
 });
});

describe('who decides',()=>{
 it('signs nothing for a policy before the player sets its bounds, and follows them at the next lock',()=>{
  const s=b.working(terms,0,start());
  sign(s,{modes:{staffing:'policy'}});
  ask(s,[{amount:25000000}]);play(s);
  expect(last(s)).toMatchObject({policy:{mode:'policy',total:0},deals:[]});
  ask(s,[{amount:25000000},{kind:'deposit',amount:10000000}]);
  b.send(s,{policy:{...bounds,deposits:false}});
  expect(last(s).deals.map(x=>[x.offer.kind,x.by])).toEqual([['loan','policy']]);
  expect(s.changes.filter(x=>x.control==='business.community.1').at(-1)).toMatchObject({mode:'policy'});
  expect(String(s.changes.findLast(x=>x.control==='business.community.1')?.to)).toContain('Kind left out');
 });
 it('refuses what no one may decide for the player, and orders that are late, doubled or for another offer',()=>{
  const s=b.working(terms,0,start()),[x]=ask(s,[{amount:25000000}]),o=need(x);
  expect(b.refused(s,{community:{id:1,month:s.meta.monthIndex-1,takes:takes(o).takes}})).toBe(true);
  expect(b.refused(s,b.order(s,takes({...o,rate:o.rate+.001})))).toBe(true);
  expect(b.refused(s,b.order(s,{renew:{source:'Another',expires:300,accepted:true}}))).toBe(true);
  expect(b.refused(s,b.order(s,{renew:{source:mandate.source,expires:mandate.expires,accepted:true}}))).toBe(true);
  sign(s,b.order(s,takes(o)));
  expect(b.refused(s,b.order(s,takes(o)))).toBe(true);
  play(s);
  // An offer is taken once, and stands one month.
  expect(last(s).book.map(h=>h.id)).toEqual([o.offer]);
  expect(b.refused(s,b.order(s,takes(o)))).toBe(true);
 });
 it('stops intake when its review is dropped or its agreement runs out, and starts again only on an order',()=>{
  const s=b.working({...terms,community:{...mandate,expires:24}},0,start());
  b.send(s,{policy:{...bounds,mode:'manual',review:false}});
  expect(status(s)).toBe('suspended');
  expect(b.refused(s,b.order(s,takes(...ask(s,[{amount:25000000}]))))).toBe(true);
  b.send(s,{policy:{...bounds,mode:'manual'}});
  expect(status(s)).toBe('suspended');
  sign(s,b.act(s,'restart'));play(s);
  expect(status(s)).toBe('effective');
  while(s.meta.monthIndex<=24)play(s);
  expect(status(s)).toBe('suspended');
  expect(b.refused(s,b.act(s,'restart'))).toBe(true);
  b.send(s,{renew:{source:mandate.source,expires:80,accepted:true}});
  sign(s,b.act(s,'restart'));play(s);
  expect(status(s)).toBe('effective');
 });
});

describe('a corporation has only its own money',()=>{
 it('is formed and paid for by its owner, and the bank’s by the bank',()=>{
  const s=b.open(sub,150000000,start());
  expect(child(s)).toMatchObject({owner:1,kind:'bank_sub',committed:desk(s).paid});
  const h=b.open(company,150000000,holding());
  expect(child(h)).toMatchObject({owner:2,kind:'bhc_sub'});
  const at=(l:Parameters<typeof periodRecord>[0],m:number)=>Number(periodRecord(l,m).closing[c.chart.leafByCode.get('1120')??-1]);
  const since=child(h).since;
  // The holding company's money, not the bank's.
  expect(at(need(h.organization.parent).ledger,since-1)-at(need(h.organization.parent).ledger,since)).toBeGreaterThan(140000000);
  expect(balance(engine,h.bank.ledger,'1690')).toBe(balance(engine,holding().bank.ledger,'1690'));
 });
 it('refuses the whole order when its cash will not cover all it promises, draws to come included',()=>{
  const s=b.working(sub,100000000,start()),cash=balance(engine,child(s).ledger,'1120');
  expect(cash).toBeLessThan(100000000);
  const h=b.send(s,takes(...ask(s,[{amount:100000000,draws:4},{kind:'deposit',amount:10000000}])));
  expect(h).toMatchObject({deals:[],lent:0,placed:0,refusals:[{reason:'Cash'},{reason:'Cash'}]});
 });
 it('gets no bank money but a one-month advance secured by more cash than that of its own',()=>{
  const over=b.working(sub,150000000,start());
  // 2026-12-25, Stage 34 (U4): what is signed is what settles. Until then this was accepted, and refused at 11a for "Reg W".
  expect(b.refused(over,b.fund(over,'advance',balance(engine,child(over).ledger,'1120')))).toBe(true);
  const s=b.working(sub,150000000,start());
  sign(s,b.fund(s,'advance',20000000));
  sign(s,b.order(s,takes(...ask(s,[{kind:'deposit',amount:10000000}]))));
  play(s);
  expect(child(s).history.at(-1)).toMatchObject({order:{action:'advance',amount:20000000}});
  // The month after, what is borrowed is no money of its own to place.
  const own=balance(engine,child(s).ledger,'1120')-20000000;
  const h=b.send(s,takes(...ask(s,[{amount:100000000},{kind:'deposit',amount:25000000}])));
  expect(h.evidence.cash).toBeLessThanOrEqual(own);
  expect(balance(engine,child(s).ledger,'1120')).toBeGreaterThanOrEqual(0);
 });
 it('keeps its result on its own return and its row in the accounts, and the group adds up',()=>{
  const s=b.working(sub,150000000,start());
  b.send(s,takes(...ask(s,[{amount:50000000},{kind:'deposit',amount:25000000}])));
  play(s,2);
  for(const method of ['revenue','rwa'] as const){
   const rows=allocate(unpack(c,need(s.management.history.at(-1))),method);
   expect(rows.reduce((n,r)=>n+r.overhead,0)).toBe(0);
   expect(rows.reduce((n,r)=>n+r.allocated,0)).toBe(0);
   const r=need(rows.find(x=>x.line==='cdc'&&x.entity===3));
   expect([r.interestIncome,r.balance,r.rwa,r.ftp]).toEqual([last(s).work.loanInterest+last(s).work.depositInterest,last(s).stock,last(s).rwa,0]);
  }
 });
});
it('pays its people while it is open, three months’ severance and a month’s notice as it closes, and nobody after, whatever the seats still say',()=>{
 const left:Holding[]=[1,2].map(id=>({id,kind:'loan',opened:0,months:60,draws:1,amount:60000000,funded:60000000,balance:60000000,rate:.05,owed:0,late:0}));
 // Two teams of an officer at $110,000 and an analyst at $70,000, each with a third more in taxes and benefits.
 const pay=Math.round(2*18000000*1.32/12),outside=Math.round(120000000*.0025/12),stages=(partner:boolean,seats:number)=>(['open','exit','after'] as const).map(x=>costOf(c,partner,seats,true,left,x));
 expect(stages(false,2)).toEqual([{payroll:pay,cost:pay+150000+100000+2*5000},{payroll:4*pay,cost:4*pay+150000+outside},{payroll:0,cost:outside}]);
 const one=Math.round(7000000*1.32/12);
 expect(stages(true,1)).toEqual([{payroll:one,cost:one+50000+100000+outside},{payroll:4*one,cost:4*one+50000+outside},{payroll:0,cost:outside}]);
});
it('keeps each kind of route in the signed terms alone',()=>{
 expect(businessCommandSchema.safeParse({month:1,id:1,action:'launch',terms:{...terms,route:{...route,producers:0}}}).success).toBe(false);
});
