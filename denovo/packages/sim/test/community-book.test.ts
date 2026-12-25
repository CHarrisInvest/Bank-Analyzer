import fc from 'fast-check';
import {describe,expect,it} from 'vitest';
import {bankConfig,type CommunityPolicy} from '@denovo/config';
import {allowance,choose,committed,cycleOf,drawable,due,first,overdue,promised,riskItems,runs,service,settle,share,solicit,type Deal,type Evidence,type Holding,type Offer} from '../src/businesses/community-book';
import {monthlyHazard} from '../src/credit/losses';
import {setup} from '../bin/servicing';
import {need} from '../bin/community';

const q=bankConfig.community,rates=need(setup.rates);
const loan=(o:Partial<Holding>={}):Holding=>({id:1,kind:'loan',opened:0,months:60,draws:1,amount:60000000,funded:60000000,balance:60000000,rate:.05,owed:0,late:0,...o});
const deposit=(o:Partial<Holding>={}):Holding=>loan({kind:'deposit',months:12,rate:.03,...o});
const means={raw:1e12,free:1e12,own:false,over:false,stands:true};
const offer=(o:Partial<Offer>={}):Offer=>({offer:1001,kind:'loan',amount:50000000,rate:.05,months:60,draws:1,...o});

describe('what a month does to a holding',()=>{
 it('pays interest on the balance as the month opened and level principal, to nothing at its term',()=>{
  let book=[loan()],paid=0,interest=0;
  const w=service(q,book,1,1,[.9]);
  expect(w).toMatchObject({loanInterest:250000,principal:1000000,chargedOff:0,recovered:0,failed:[]});
  for(let m=1;m<=60;m++){const r=service(q,book,m,1,[.9]);paid+=r.principal;interest+=r.loanInterest;book=r.book;}
  // 60 equal payments: interest on 60, 59 ... 1 million at 5% a year.
  expect([book.length,paid,interest]).toEqual([0,60000000,Math.round(60*61/2*1000000*.05/12)]);
 });
 it('asks for all that is left in the last month of the term and not before, whatever was drawn late',()=>{
  const h=loan({balance:7000001});
  // One month to go: half. The last month: the rest, and the holding is closed, with a promise nobody drew.
  expect(service(q,[h],59,1,[.9])).toMatchObject({principal:3500001,book:[{balance:3500000}]});
  expect(service(q,[{...h,amount:60000000,funded:45000000}],60,1,[.9])).toMatchObject({principal:7000001,book:[]});
  expect(allowance(q,h,59,1)).toBe(Math.round(7000001*monthlyHazard(.01)*.4));
 });
 it('takes interest alone until every draw is out, then spreads what is owed over the months left',()=>{
  const h=loan({draws:4,funded:60000000});
  expect(service(q,[h],9,1,[.9]).principal).toBe(0);
  expect(service(q,[h],10,1,[.9]).principal).toBe(Math.round(60000000/51));
 });
 it('writes a failed loan down once at the third missed payment and settles it a year later',()=>{
  const p=monthlyHazard(q.loan.failure);
  let r=service(q,[loan({draws:4,funded:15000000,balance:15000000})],1,1,[p*.99]);
  // The promise ends with the borrower. No interest from here on.
  expect(r).toMatchObject({failed:[1],loanInterest:0,principal:0,chargedOff:0});
  expect(r.book[0]).toMatchObject({late:1,owed:15000000,balance:15000000,amount:15000000});
  expect(service(q,[loan()],1,1,[p]).failed).toEqual([]);
  r=service(q,service(q,r.book,2,1,[.5]).book,3,1,[.5]);
  expect(r).toMatchObject({chargedOff:6000000,book:[{late:3,balance:9000000}]});
  expect(overdue(q,r.book)).toBe(9000000);
  let book=r.book;
  for(let m=4;m<15;m++){const x=service(q,book,m,1,[.5]);expect(x).toMatchObject({chargedOff:0,recovered:0,principal:0});book=x.book;}
  // 40% was expected to be lost: 30% at best, 50% at worst.
  expect(service(q,book,15,1,[0])).toMatchObject({principal:9000000,recovered:1500000,chargedOff:0,book:[]});
  expect(service(q,book,15,1,[1])).toMatchObject({principal:7500000,recovered:0,chargedOff:1500000,book:[]});
  expect(service(q,book,15,1,null)).toMatchObject({principal:9000000,recovered:0,chargedOff:0,book:[]});
 });
 it('returns a deposit at its term, and out of a failed bank the insured part at once and what is left later',()=>{
  expect(service(q,[deposit()],11,1,[.9])).toMatchObject({returned:0,depositInterest:150000});
  expect(service(q,[deposit()],12,1,[.9])).toMatchObject({returned:60000000,depositInterest:150000,book:[]});
  let r=service(q,[deposit()],3,1,[0]);
  expect(r).toMatchObject({returned:25000000,lost:8750000,depositInterest:0,failed:[1]});
  expect(r.book[0]).toMatchObject({balance:26250000,late:1});
  for(let m=4;m<9;m++){r=service(q,r.book,m,1,[0]);expect(r).toMatchObject({returned:0,lost:0});}
  expect(service(q,r.book,9,1,[0])).toMatchObject({returned:26250000,lost:0,book:[]});
  expect(service(q,[deposit({amount:20000000,funded:20000000,balance:20000000})],3,1,[0])).toMatchObject({returned:20000000,lost:0,book:[]});
 });
 it('without draws nobody fails and the usual loss is taken bit by bit',()=>{
  const r=service(q,[loan()],1,1,null);
  expect(r.failed).toEqual([]);
  expect(r.chargedOff).toBe(Math.round(59000000*monthlyHazard(.01)*.4));
  expect(service(q,[deposit()],1,1,null).lost).toBe(Math.round(35000000*monthlyHazard(.004)*.25));
 });
 it('ties every holding month by month: opening less what came in and what was lost is closing',()=>{
  fc.assert(fc.property(fc.array(fc.record({kind:fc.constantFrom('loan' as const,'deposit' as const),amount:fc.integer({min:1,max:5000}),months:fc.integer({min:13,max:120}),rate:fc.double({min:0,max:.1,noNaN:true}),draws:fc.constantFrom(1,4)}),{minLength:1,maxLength:5}),
   fc.array(fc.double({min:0,max:1,noNaN:true}),{minLength:140,maxLength:140}),fc.double({min:.75,max:4,noNaN:true}),(xs,luck,cycle)=>{
   let book:Holding[]=xs.map((x,i)=>{const amount=x.amount*100000,draws=x.kind==='loan'?x.draws:1,funded=first(amount,draws);return {id:i+1,kind:x.kind,opened:0,months:x.months,draws,amount,funded,balance:funded,rate:x.rate,owed:0,late:0};});
   for(let m=1;m<=140&&book.length;m++){
    const open=book.reduce((n,h)=>n+h.balance,0),u=book.map((_,i)=>Number(luck[(m*7+i)%140])**8),r=service(q,book,m,cycle,u),x=settle(q,r.book,[],m,means);
    const close=x.book.reduce((n,h)=>n+h.balance,0);
    if(open-r.principal-r.returned-r.chargedOff-r.lost+x.drawn!==close||x.book.some(h=>h.balance<0||h.funded>h.amount||!Number.isSafeInteger(h.balance)||allowance(q,h,m,cycle)>h.balance))return false;
    book=x.book;
   }
   return !book.length;
  }),{numRuns:150});
 });
});

describe('the allowance',()=>{
 it('is the loss expected over the life of the loan, at the month’s odds for two years and plain ones after',()=>{
  const near=monthlyHazard(.02),far=monthlyHazard(.01);
  let left=60000000,alive=1,want=0;
  for(let k=1;k<=60;k++){const p=k<=24?near:far;want+=left*alive*p*.4;alive*=1-p;left-=1000000;}
  expect(Math.abs(allowance(q,loan(),0,2)-want)).toBeLessThanOrEqual(1);
  expect(allowance(q,loan({opened:0}),60,2)).toBe(0);
  expect(allowance(q,loan({late:2,owed:60000000}),2,1)).toBe(24000000);
  expect(allowance(q,loan({late:3,owed:60000000,balance:36000000}),3,1)).toBe(0);
  expect(allowance(q,deposit(),1,4)).toBe(0);
 });
 it('moves with the output gap inside its bounds',()=>{
  expect([0,-.02,.05,-1].map(g=>cycleOf(q,g))).toEqual([1,1.6,.75,4]);
 });
});

describe('what is paid out at 11a',()=>{
 const drawn=(funded:number)=>loan({draws:4,amount:100000003,funded,balance:funded});
 it('pays each draw on its month, the last one with the odd cents',()=>{
  expect(first(100000003,4)).toBe(25000000);
  expect([0,2,3,5,6,9].map(m=>due(q,drawn(25000000),m))).toEqual([0,0,25000000,25000000,50000000,75000003]);
  expect(due(q,{...drawn(25000000),late:1},9)).toBe(0);
 });
 it('pays a draw whole or not at all, and then takes on nothing new',()=>{
  const book=[drawn(25000000)],deals:Deal[]=[{offer:offer(),amount:50000000,by:'order'}];
  expect(settle(q,book,[],3,{...means,raw:24999999})).toMatchObject({drawn:0,missed:25000000,book});
  expect(settle(q,book,[],3,{...means,raw:25000000})).toMatchObject({drawn:25000000,missed:0});
  expect(settle(q,book,deals,3,{...means,raw:24999999})).toMatchObject({lent:0,failed:'Draws waiting for cash'});
 });
 it('takes all of a month’s new holdings or none, for cash, capital and the limit',()=>{
  const deals:Deal[]=[{offer:offer({draws:4}),amount:50000000,by:'order'},{offer:offer({offer:1002,kind:'deposit',months:12}),amount:10000000,by:'order'}];
  expect(settle(q,[],deals,5,{...means,free:22500000})).toMatchObject({lent:12500000,placed:10000000,failed:'',book:[{opened:5,funded:12500000,amount:50000000},{kind:'deposit',balance:10000000}]});
  expect(settle(q,[],deals,5,{...means,free:22499999})).toMatchObject({lent:0,placed:0,failed:'Cash',book:[]});
  // A corporation has nobody else's money: all it promises must be there.
  expect(settle(q,[],deals,5,{...means,own:true,free:59999999}).failed).toBe('Cash');
  expect(settle(q,[],deals,5,{...means,own:true,free:60000000}).failed).toBe('');
  expect(settle(q,[drawn(25000000)],deals,1,{...means,own:true,free:60000000}).failed).toBe('Cash');
  expect(settle(q,[],deals,5,{...means,over:true}).failed).toBe('Public welfare limit');
  expect(settle(q,[],deals,5,{...means,stands:false}).failed).toBe('Funded capital restriction');
 });
});

describe('which offers a desk takes',()=>{
 const evidence:Evidence={reason:'',capital:1e10,room:120000000,each:100000000,total:1e9,cash:1e9,slots:3};
 const policy:CommunityPolicy={mode:'manual',review:true,total:1e9,each:1e9,spread:-.04,loans:true,deposits:true};
 const offers=[offer(),offer({offer:1002,amount:50000000,rate:.052}),offer({offer:1003,kind:'deposit',amount:25000000,months:12,rate:.034})];
 const order=(...ids:number[])=>({month:1,id:1,takes:offers.filter(o=>ids.includes(o.offer)).map(o=>({...o,approved:true as const}))});
 const run=(o:Partial<Parameters<typeof choose>[1]>)=>choose(q,{offers,book:[],order:undefined,policy,evidence,rates,cycle:1,part:1,...o});
 it('an order stands or falls whole',()=>{
  expect(run({order:order(1001,1002)}).deals.map(d=>d.offer.offer)).toEqual([1001,1002]);
  for(const [change,reason] of [[{room:99999999},'Public welfare limit'],[{each:49999999},'Lending limit for one borrower'],[{slots:1},'Team capacity'],[{cash:99999999},'Cash'],[{reason:'Hiring'},'Hiring']] as const)
   expect(run({order:order(1001,1002),evidence:{...evidence,...change}})).toEqual({deals:[],refusals:[1001,1002].map(offer=>({offer,by:'order',reason}))});
  expect(run({order:order(1001,1002),evidence:{...evidence,room:100000000}}).deals).toHaveLength(2);
  const changed={month:1,id:1,takes:[{...need(offers[0]),rate:.06,approved:true as const}]};
  expect(run({order:changed}).refusals[0]?.reason).toBe('Offer withdrawn or changed');
 });
 it('a policy stays inside the player’s bounds, a department head inside the house’s too, and neither goes past the limit',()=>{
  const auto={...policy,mode:'policy' as const};
  expect(run({policy:auto}).deals.map(d=>d.offer.offer)).toEqual([1002,1001]);
  expect(run({policy:auto}).refusals).toEqual([{offer:1003,by:'policy',reason:'Public welfare limit'}]);
  expect(run({policy:{...auto,total:0}}).deals).toEqual([]);
  expect(run({policy:{...auto,loans:false}}).deals.map(d=>d.offer.kind)).toEqual(['deposit']);
  expect(run({policy:{...auto,spread:.0095}}).deals.map(d=>d.offer.offer)).toEqual([1002,1003]);
  const house={...policy,mode:'delegated' as const};
  expect(run({policy:house,evidence:{...evidence,total:5e8}}).deals.map(d=>d.offer.offer)).toEqual([1002,1001]);
  expect(run({policy:house,evidence:{...evidence,total:499999999}}).deals.map(d=>d.offer.offer)).toEqual([1003]);
  expect([1.49,1.5].map(cycle=>run({policy:house,cycle}).deals.length>0)).toEqual([true,false]);
 });
 it('a partner’s part comes in whole lots',()=>{
  expect([share(q,25000000,.4),share(q,25000000,.333),share(q,25000000,1)]).toEqual([10000000,8300000,25000000]);
 });
});

describe('who asks',()=>{
 it('is a short list drawn afresh, numbered in turn, that a save can tell from an invented one',()=>{
  fc.assert(fc.property(fc.array(fc.double({min:0,max:1,noNaN:true,maxExcluded:true}),{minLength:40,maxLength:40}),fc.integer({min:1,max:40}),(us,asked)=>{
   let i=0;
   const xs=solicit(q,rates,7,asked,()=>Number(us[i++%40]));
   return xs.length<=q.flow.draws&&xs.every((x,k)=>x.offer===8000+asked+k&&drawable(q,rates,x)&&drawable(q,null,x));
  }));
  // Two desks share the region's one list.
  const [one,two]=[0,1].map(k=>solicit(q,rates,7,1,()=>.1,k,2).length);
  expect([one,two]).toEqual([2,2]);
  const x=offer({rate:.05});
  for(const bad of [{amount:1},{months:61},{draws:2},{rate:.09},{rate:.05001},{kind:'deposit' as const}])expect(drawable(q,rates,{...x,...bad}),JSON.stringify(bad)).toBe(false);
  expect(solicit(q,rates,7,1,()=>.9)).toEqual([]);
 });
});

it('weighs what is held once: loans whole, late ones half as much again, deposits as a bank’s, promises by a fifth',()=>{
 const book=[loan({draws:4,amount:80000000}),loan({late:3,balance:30000000}),loan({late:2}),deposit({balance:10000000,amount:10000000,funded:10000000}),deposit({late:1,balance:5000000})];
 expect(riskItems(q,book,'x',1.5)).toEqual([{id:'x:loans',exposure:120000000,weight:1},{id:'x:late',exposure:30000000,weight:1.5},{id:'x:deposits',exposure:10000000,weight:.2},{id:'x:claims',exposure:5000000,weight:1},{id:'x:undrawn',exposure:4000000,weight:1,offBalance:true}]);
 expect([committed(book),promised(book)]).toEqual([185000000,20000000]);
 expect(runs(q,loan({draws:4}),1)).toEqual({quiet:9,until:60});
 expect(runs(q,deposit(),12)).toEqual({quiet:0,until:1});
});
