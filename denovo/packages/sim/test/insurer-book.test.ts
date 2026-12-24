import fc from 'fast-check';
import {describe,expect,it} from 'vitest';
import {bankConfig as c,insurerConfig as q,type InsurancePrice} from '@denovo/config';
import {asSeen,cancelling,claimsDue,claimsOf,errorOf,estimate,handedOver,luckOf,payClaims,premiumOf,renewable,reservesOf,sum,turn,type Accident,type Changes,type Pair,type Policies} from '../src/businesses/insurer-book';
import {take} from '../src/businesses/insurer-policies';

const EMPTY:Policies={outside:[],agency:[],accidents:[]},ONE:Pair=[1,1];
const still={...c,agency:{...c.agency,cancel:0}};
const change=(x:Partial<Changes>={}):Changes=>({price:'standard',renewed:0,won:0,moved:0,agency:null,...x});

describe('premium (B1)',()=>{
 it('earns a policy year a twelfth at a time, to the cent of a schedule worked by hand',()=>{
  // $1,000,000.07: eleven months of $83,333.34 and a last one of $83,333.33. What is left after each is written out.
  const left=[91666673,83333339,75000005,66666671,58333337,50000003,41666669,33333335,25000001,16666667,8333333,0];
  let p=EMPTY;const earned:number[]=[],unearned:number[]=[];
  for(let m=5;m<17;m++){
   const x=turn(still,p,m,change(m===5?{won:100000007}:{}));
   p=x.policies;earned.push(x.earned);unearned.push(sum(p.outside,o=>o.unearned));
  }
  expect(earned).toEqual([...Array.from({length:11},()=>8333334),8333333]);
  expect(unearned).toEqual(left);
  // At its anniversary it has nothing left to earn, and is gone.
  const x=turn(still,p,17,change());
  expect([x.earned,x.policies.outside]).toEqual([0,[]]);
 });
 it('gives back the unearned part of what is given up, and earns the rest as before',()=>{
  // $1,200,000 for a year, a sixth of it lost to the group's own agency as the seventh month opens: half of $200,000 is still unearned. $83,333.33 a month from there, and a cent more twice.
  let p=EMPTY;const earned:number[]=[];
  for(let m=0;m<12;m++){
   const x=turn(still,p,m,change(m?{moved:m===6?20000000:0}:{won:120000000}));
   p=x.policies;earned.push(x.earned);
   if(m===6)expect([x.refunds,p.outside]).toEqual([[10000000,0],[{month:0,premium:100000000,base:100000000,unearned:41666667}]]);
  }
  expect(earned).toEqual([...Array.from({length:6},()=>10000000),8333333,8333333,8333334,8333333,8333334,8333333]);
 });
 it('loses 0.2% of the rest a month, and keeps 89% at the end of the year at standard rates, more or fewer at other prices',()=>{
  const p:Policies={...EMPTY,outside:[{month:3,premium:90000000,base:100000000,unearned:0},{month:4,premium:50000000,base:50000000,unearned:4166667}]};
  expect(cancelling(c,p,15)).toBe(100000);
  expect((['discount','standard','premium'] as InsurancePrice[]).map(x=>renewable(c,p,15,x))).toEqual([82800000,89000000,93500000]);
  expect(renewable(c,p,14,'standard')).toBe(0);
  const x=turn(c,p,15,change({renewed:89000000}));
  // 1 part in 500 of $500,000, with that part of what was unearned.
  expect(x).toMatchObject({cancelled:100000,refunds:[8333,0]});
  expect(x.policies.outside.map(o=>[o.month,o.premium,o.base])).toEqual([[4,49900000,49900000],[15,89000000,89000000]]);
 });
 it('follows the group’s agency’s register, and looks after its policies once it has gone',()=>{
  const first=turn(c,EMPTY,8,change({won:1000,agency:[{month:8,premium:24000,base:20000}]}));
  expect(first).toMatchObject({placed:24000,earned:2083,covered:1750});
  const second=turn(c,first.policies,9,change({agency:[{month:8,premium:12000,base:10000}]}));
  expect(second.refunds).toEqual([2,11000]);
  expect(second.policies.agency).toEqual([{month:8,premium:12000,base:10000,unearned:10000}]);
  // $10 of new premium loses 2 cents and earns 83 a month: 1,000, 917, 915, 832. The agency’s own: 22,000 less half, less an eleventh.
  const gone=handedOver(second.policies);
  expect([gone.agency,gone.outside.map(o=>[o.month,o.premium,o.unearned])]).toEqual([[],[[8,12998,10832]]]);
  expect(turn(c,second.policies,10,change()).policies.agency).toEqual([]);
 });
});

describe('claims (B2)',()=>{
 const roll=(a:Accident,months:number,cash=Infinity)=>{
  let xs:Accident[]=[a];const rows=[];
  for(let k=0;k<=months;k++){
   const before=k?estimate(c,a,a.month+k-1):0,x=payClaims(c,xs,a.month+k,cash);
   xs=x.accidents;rows.push([estimate(c,a,a.month+k)-before,sum(x.paid,n=>n),sum(reservesOf(c,xs,a.month+k),n=>n)]);
  }
  return {rows,xs};
 };
 it('corrects a first estimate that was too high as claims come in, and one too low, each once',()=>{
  // Property that comes to $10,000 and was put at $11,000. Known 65, 78.5, 92, 94, 96, 98, 100%; paid 35, 53.5, 72, 78⅔, 85⅓, 92, then a sixth of 8% a month.
  const high=roll({line:'property',month:20,ultimate:1000000,booked:1100000,paid:0},11);
  expect(high.rows.map(r=>r[0])).toEqual([1035000,-13500,-13500,-2000,-2000,-2000,-2000,0,0,0,0,0]);
  expect(high.rows.map(r=>r[1])).toEqual([350000,185000,185000,66667,66666,66667,13333,13334,13333,13333,13334,13333]);
  expect(high.rows.map(r=>r[2])).toEqual([685000,486500,288000,219333,150667,82000,66667,53333,40000,26667,13333,0]);
  expect(high.xs).toEqual([]);
  // The same put at $9,000 grows by what the other shrank.
  expect(roll({line:'property',month:20,ultimate:1000000,booked:900000,paid:0},11).rows.map(r=>r[0])).toEqual([965000,13500,13500,2000,2000,2000,2000,0,0,0,0,0]);
 });
 it('books them at what the policies are expected to cost, times the month’s luck and the error of the estimate',()=>{
  // $1,000,000 of cover in the month: 45% property at 58%, 55% casualty at 74%.
  const x=claimsOf(c,EMPTY,7,100000000,[2,1],[1,1.2]);
  expect(x.accidents).toEqual([{line:'property',month:7,ultimate:52200000,booked:52200000,paid:0},{line:'casualty',month:7,ultimate:40700000,booked:48840000,paid:0}]);
  // A quarter of casualty is known in its month: 48,840,000 less a quarter of 8,140,000.
  expect(x.incurred).toEqual([52200000,46805000]);
  expect(x.developed).toEqual([0,0]);
  expect(claimsOf(c,{...EMPTY,accidents:x.accidents},8,0,ONE,ONE)).toMatchObject({incurred:[0,0],developed:[0,-439560]});
 });
 it('pays the oldest first with the cash there is, and owes the rest until there is more',()=>{
  const xs:Accident[]=[{line:'casualty',month:1,ultimate:100000,booked:100000,paid:0},{line:'property',month:2,ultimate:100000,booked:100000,paid:0}];
  // Due: 5% and a fifth of 17% on the one, 35% on the other.
  expect(claimsDue(c,xs,2)).toBe(8400+35000);
  const some=payClaims(c,xs,2,10000);
  expect([some.paid,some.accidents.map(a=>a.paid),claimsDue(c,some.accidents,2)]).toEqual([[1600,8400],[8400,1600],33400]);
  expect(payClaims(c,xs,2,8399).paid).toEqual([0,8399]);
  expect(payClaims(c,some.accidents,2,Infinity).paid).toEqual([33400,0]);
  // Nothing is dropped while a cent of it is unpaid, whatever its age.
  expect(payClaims(c,xs,60,199999).accidents).toEqual([{line:'property',month:2,ultimate:100000,booked:100000,paid:99999}]);
 });
 it('is as wide as the number of claims is small, and as the lognormal has it',()=>{
  // 5,000 policies: 25 property claims a month. The square of the spread is 5/25 + 0.01, and the lognormal's own is the logarithm of one more.
  const covered=5000*200000/12,sd=Math.sqrt(Math.log(1.21));
  expect(luckOf(c,'property',covered,0)).toBeCloseTo(Math.exp(-sd*sd/2),12);
  expect(luckOf(c,'property',covered,1.5)).toBeCloseTo(Math.exp(1.5*sd-sd*sd/2),12);
  expect(luckOf(c,'property',100*covered,1.5)).toBeLessThan(1.2);
  expect(errorOf(c,'casualty',covered,-1)).toBeCloseTo(Math.exp(-.15-.15*.15/2),12);
  expect([luckOf(c,'casualty',0,3),errorOf(c,'property',0,3)]).toEqual([1,1]);
 });
 it('lets a projection know no more than the company does',()=>{
  const a:Accident={line:'casualty',month:4,ultimate:500000,booked:300000,paid:25000},[seen]=asSeen(c,[a],6);
  expect(seen).toEqual({...a,ultimate:estimate(c,a,6),booked:estimate(c,a,6)});
  expect(estimate(c,seen as Accident,30)).toBe(estimate(c,a,6));
 });
});

describe('room (B5)',()=>{
 it('takes those who waited first, lets this month’s wait once, and turns the others away',()=>{
  expect(take(100,30,1000)).toEqual({won:130,waiting:0,refused:0});
  expect(take(100,30,130)).toEqual({won:130,waiting:0,refused:0});
  expect(take(100,30,129)).toEqual({won:129,waiting:1,refused:0});
  expect(take(100,30,29)).toEqual({won:29,waiting:100,refused:1});
  expect(take(100,30,0)).toEqual({won:0,waiting:100,refused:30});
 });
});

describe('any run of months',()=>{
 const month=fc.record({price:fc.constantFrom<InsurancePrice>('discount','standard','premium'),won:fc.integer({min:0,max:2_000_000_00}),room:fc.double({min:0,max:1,noNaN:true}),
  place:fc.integer({min:0,max:300_000_00}),keep:fc.double({min:.5,max:1,noNaN:true}),moved:fc.double({min:0,max:.1,noNaN:true}),luck:fc.tuple(fc.double({min:.01,max:9,noNaN:true}),fc.double({min:.01,max:9,noNaN:true})),
  error:fc.tuple(fc.double({min:.5,max:2,noNaN:true}),fc.double({min:.5,max:2,noNaN:true})),cash:fc.oneof(fc.constant(Infinity),fc.integer({min:0,max:50_000_00})),agency:fc.boolean()});
 it('earns or gives back every cent written, and pays every claim at what it came to, with no balance under nothing',()=>{
  fc.assert(fc.property(fc.array(month,{minLength:3,maxLength:30}),months=>{
   let p=EMPTY,written=0,out=0,booked=0,paid=0,came=0,register:{month:number;premium:number;base:number}[]=[];
   const step=(m:number,x:(typeof months)[number]|null)=>{
    if(x?.agency){register=register.filter(r=>r.month>m-12).map(r=>({...r,premium:Math.floor(r.premium*x.keep),base:Math.floor(r.base*x.keep)})).filter(r=>r.premium);if(x.place)register.push({month:m,premium:x.place,base:x.place});}
    else register=[];
    const agency=x?.agency?register:null,from=agency?p:handedOver(p),renewed=x?Math.floor(renewable(c,from,m,x.price)*x.room):0;
    const moved=x?Math.floor((premiumOf(from.outside.filter(o=>o.month>m-12))-cancelling(c,from,m)+renewed+x.won)*x.moved):0;
    const t=turn(c,p,m,{price:x?.price??'standard',renewed,won:x?.won??0,moved,agency});
    written+=renewed+(x?.won??0)+t.placed;out+=t.earned+t.refunds[0]+t.refunds[1];
    const all=[...t.policies.outside,...t.policies.agency];
    expect(all.every(o=>o.premium>0&&o.base>=0&&o.unearned>=0&&o.unearned<=o.premium&&o.month>m-12)).toBe(true);
    expect(written-out).toBe(sum(all,o=>o.unearned));
    const claims=claimsOf(c,t.policies,m,t.covered,x?.luck??ONE,x?.error??ONE),due=claimsDue(c,claims.accidents,m),s=payClaims(c,claims.accidents,m,x?.cash??Infinity);
    booked+=sum([...claims.incurred,...claims.developed],n=>n);paid+=s.paid[0]+s.paid[1];
    came+=sum(claims.accidents.filter(a=>a.month===m),a=>a.ultimate);
    expect(s.paid[0]+s.paid[1]).toBe(Math.min(due,x?.cash??Infinity));
    const reserves=reservesOf(c,s.accidents,m);
    expect(booked-paid).toBe(reserves[0]+reserves[1]);expect(Math.min(...reserves)).toBeGreaterThanOrEqual(0);
    p={...t.policies,accidents:s.accidents};
   };
   months.forEach((x,m)=>{step(m,x);});
   for(let m=months.length;m<months.length+48;m++)step(m,null);
   expect(p).toEqual(EMPTY);
   expect([written-out,booked-came,paid-came]).toEqual([0,0,0]);
  }),{numRuns:60});
 });
 it('adds nothing for claims a line has no cost for, and knows every claim before it pays it',()=>{
  for(const line of ['property','casualty'] as const){
   const last=Number(q.claims[line].paid.at(-1)?.[0]);
   for(const ultimate of [1,2,3,7,100001])for(const booked of [0,1,ultimate*2]){
    let xs:Accident[]=[{line,month:0,ultimate,booked,paid:0}],paid=0;
    for(let m=0;m<=last;m++){const x=payClaims(c,xs,m,Infinity);xs=x.accidents;paid+=x.paid[0]+x.paid[1];expect(reservesOf(c,xs,m).every(n=>n>=0)).toBe(true);}
    expect([paid,xs]).toEqual([ultimate,[]]);
   }
  }
 });
});
