import fc from 'fast-check';
import {describe,expect,it} from 'vitest';
import {taxCreditsConfig as q,type FundPaper as Paper} from '@denovo/config';
import {benefits,fundMonth,monthOf,takenBack,unfit,type Fund,type FundMonth} from '../src/businesses/community-funds';

const need=<T>(v:T|null|undefined):T=>{if(v===null||v===undefined)throw Error('Missing fund');return v;};
/** Month 0 is July 2026, as in the game. */
const year=(m:number)=>2026+Math.floor((m+6)/12);
const rate=.27;
// Hand figures: $12,000 of credits is $100 a month, and $18,000 of losses is $100 a month, worth $27. Cost is 60 cents for each dollar of the $16,860 of benefits.
const homes=(o:Partial<Fund>={}):Fund=>({kind:'lihtc',service:18,amount:1011600,funded:1011600,balance:1011600,credits:1200000,losses:1800000,got:[],...o});
// $100 invested in a community entity: $39 of credits, bought at 80 cents.
const market=(o:Partial<Fund>={}):Fund=>({kind:'nmtc',service:1,amount:3120,funded:3120,balance:3120,credits:3900,losses:0,got:[],...o});
/** Plays a fund to its end; `failed` by month. */
function play(x:Fund,from:number,failed:Record<number,number>={},behind:number[]=[]){
 const rows:(FundMonth&{month:number})[]=[];
 for(let m=from,f:Fund|null=x;f&&m<from+400;m++){const r=fundMonth(q,f,m,year(m),failed[m]??0,behind.includes(m),rate);rows.push({month:m,...r});f=r.fund;}
 return rows;
}
const sum=(rows:readonly FundMonth[],f:(r:FundMonth)=>number)=>rows.reduce((n,r)=>n+f(r),0);

describe('whether a fund’s credits are good',()=>{
 const paper=(o:Partial<Paper>={}):Paper=>({allocated:2026,service:18,income:.8,signed:10,...o});
 it('needs a paper, signed before and no more than six months old',()=>{
  expect(unfit(q,'lihtc',null,12,year)).toBe('No evidence of an allocation');
  expect([5,6,12,13].map(signed=>unfit(q,'lihtc',paper({signed}),12,year))).toEqual(['Evidence out of date','','','Evidence out of date']);
 });
 it('needs homes in service by the end of the second year after the allocation',()=>{
  // December 2028 is month 29.
  expect([year(29),year(30)]).toEqual([2028,2029]);
  expect([29,30].map(service=>unfit(q,'lihtc',paper({service}),12,year))).toEqual(['','Allocation lapsed']);
 });
 it('needs new markets money paid by the end of the fifth year, in a low-income community',()=>{
  // December 2031 is month 65.
  expect([65,66].map(opened=>unfit(q,'nmtc',paper({signed:opened}),opened,year))).toEqual(['','Allocation lapsed']);
  expect([.8,.8001].map(income=>unfit(q,'nmtc',paper({income}),12,year))).toEqual(['','Not in a low-income community']);
  expect(unfit(q,'lihtc',paper({income:2}),12,year)).toBe('');
 });
});

describe('the schedule',()=>{
 it('brings housing credits from the month in service, a twelfth of each year a month',()=>{
  const rows=play(homes(),1),at=(m:number)=>rows.find(r=>r.month===m);
  expect([at(17)?.credit,at(18)?.credit,at(137)?.credit,at(138)?.credit]).toEqual([0,10000,10000,0]);
  expect([at(17)?.loss,at(18)?.loss,at(197)?.loss,rows.length]).toEqual([0,10000,10000,197]);
  // Service opens in January 2028: ten whole calendar years.
  expect(at(137)?.fund?.got).toEqual(Array.from({length:10},(_,i)=>[2028+i,120000]));
  // Opened in October 2027 the first year has three months and the eleventh nine.
  const got=play(homes({service:15}),1).find(r=>r.month===140)?.fund?.got;
  expect([got?.length,got?.[0],got?.[10]]).toEqual([11,[2027,30000],[2037,90000]]);
 });
 it('brings new markets credits whole on seven yearly dates',()=>{
  const rows=play(market(),1).filter(r=>r.credit);
  expect(rows.map(r=>[r.month,r.credit])).toEqual([[1,500],[13,500],[25,500],[37,600],[49,600],[61,600],[73,600]]);
 });
 it('ends on the last cent of an uneven total',()=>{
  const rows=play(homes({credits:100000007,losses:33333331,amount:90000001,funded:90000001,balance:90000001}),18);
  expect([sum(rows,r=>r.credit),sum(rows,r=>r.loss),sum(rows,r=>r.amortized),sum(rows,r=>r.impaired)]).toEqual([100000007,33333331,90000001,0]);
  expect(monthOf(q.lihtc,1,100000007,0).credit).toBe(833333);
 });
});

describe('proportional amortization',()=>{
 it('spreads the cost over the benefits as they come, to nothing',()=>{
  const rows=play(homes(),18);
  // $127 of benefits a month costs $76.20; once credits end, $27 of loss benefit costs $16.20.
  expect([rows[0]?.amortized,rows[119]?.amortized,rows[120]?.amortized,rows[179]?.amortized,rows[179]?.fund]).toEqual([7620,7620,1620,1620,null]);
  expect(rows[119]?.fund?.balance).toBe(97200);
  expect(play(market(),1).filter(r=>r.amortized).map(r=>r.amortized)).toEqual([400,400,400,480,480,480,480]);
 });
 it('spreads what is left over what is still expected after a share is lost',()=>{
  // A tenth fails before month 13 of service. $10,800 of credits and $16,800 of losses were left: $9,720 and $15,120 stay, $13,802.40 of benefits for $9,201.60 of cost, two thirds.
  const rows=play(homes(),18,{30:.1}),r=rows[12];
  expect(r).toMatchObject({lostCredit:108000,credit:9000,impaired:0});
  // The month brings $90 of credit and $90 of losses worth $24.30, and two thirds of $114.30 is $76.20.
  expect([benefits(972000,1512000,rate),r?.loss,r?.amortized]).toEqual([1380240,9000,7620]);
  expect([sum(rows,x=>x.amortized),rows.at(-1)?.fund]).toEqual([1011600,null]);
 });
});

describe('what a failure takes',()=>{
 it('takes back a third of housing credits while they run, then less each month, and nothing after fifteen years',()=>{
  expect([0,1,120,121,150,179,180].map(m=>takenBack(q.lihtc,m,180000))).toEqual([60000,60000,60000,59000,30000,1000,0]);
  expect([0,83,84].map(m=>takenBack(q.nmtc,m,1500))).toEqual([1500,1500,0]);
 });
 it('reads the months of service at the failure: the last watched month takes a hundred and eightieth, the next nothing',()=>{
  const x=homes({funded:1011600,balance:0,credits:0,losses:0,got:[[2030,180000]]});
  // Month 197 is the 180th of service, with 179 behind it. In the 150th, 149 are.
  expect([166,167,197].map(m=>fundMonth(q,x,m,2040,1,false,rate).taken)).toEqual([[[2030,32000]],[[2030,31000]],[[2030,1000]]]);
  expect(fundMonth(q,{...x,amount:1011601},198,2040,1,false,rate).taken).toEqual([]);
 });
 it('takes each credit back once, by the year it was earned in',()=>{
  // Month 30 is January 2029: the tenth of 2028's $1,200 that failed is $120, a third of it $40.
  const [first,second]=play(homes(),18,{30:.1,31:.5}).filter(r=>r.taken.length);
  expect(first?.taken).toEqual([[2028,4000]]);
  // Then half of the $1,080 left of 2028, and of January's $90.
  expect(second?.taken).toEqual([[2028,18000],[2029,1500]]);
 });
 it('ends a new markets fund whole: every credit back, the rest written off, nothing after it',()=>{
  const r=play(market(),1,{20:1}).at(-1);
  expect(r).toMatchObject({month:20,credit:0,lostCredit:2900,taken:[[2026,500],[2027,500]],impaired:2320,amortized:0,fund:null});
 });
});

describe('impairment',()=>{
 it('starts at the first cent of benefits short of the cost, before the month’s amortization',()=>{
  expect(fundMonth(q,market({credits:3120}),1,2026,0,false,rate)).toMatchObject({impaired:0,amortized:400});
  expect(fundMonth(q,market({credits:3119}),1,2026,0,false,rate)).toMatchObject({impaired:1,amortized:400});
 });
 it('is taken once, and the schedule after it still ends at nothing',()=>{
  // 60% of the fund fails before the first month: $6,744 is left to come for $10,116 of cost.
  const rows=play(homes(),18,{18:.6});
  expect([rows[0]?.impaired,rows[1]?.impaired]).toEqual([1011600-674400,0]);
  expect([sum(rows,r=>r.impaired),sum(rows,r=>r.amortized)]).toEqual([337200,674400]);
  // Two months running: each is written down for its own failure alone.
  const two=play(homes(),18,{18:.6,19:.5});
  expect(two[1]?.impaired).toBeGreaterThan(0);
  expect(sum(two,r=>r.impaired+r.amortized)).toBe(1011600);
 });
 it('takes no more than is carried, and counts what is still to pay',()=>{
  // Three quarters are still owed when two thirds of the benefits are gone for good: the shortfall is more than was paid in.
  const x=homes({funded:252900,balance:252900,credits:200000,losses:0});
  expect(fundMonth(q,x,5,2026,0,false,rate)).toMatchObject({impaired:252900,fund:{balance:0,amount:1011600}});
  // $6,000 is carried and $4,116 owed against $9,000 to come: $1,116 is written down.
  expect(fundMonth(q,homes({funded:600000,balance:600000,credits:900000,losses:0}),5,2026,0,false,rate)).toMatchObject({impaired:111600});
 });
 it('writes off a fund whose paper was bad, and keeps its losses’ worth',()=>{
  expect(fundMonth(q,market({credits:0}),1,2026,0,false,rate)).toMatchObject({impaired:3120,amortized:0,credit:0});
  const rows=play(homes({credits:0}),1);
  expect([rows[0]?.impaired,sum(rows,r=>r.amortized),sum(rows,r=>r.credit)]).toEqual([1011600-486000,486000,0]);
 });
});

describe('where nothing is drawn',()=>{
 it('takes the odds of a failure times what it would cut and write down, month by month',()=>{
  const x=market({amount:312000,funded:312000,balance:312000,credits:390000}),whole=fundMonth(q,x,1,2026,1,false,rate),usual=fundMonth(q,x,1,2026,1,false,rate,.01);
  expect(whole).toMatchObject({impaired:312000,credit:0});
  // One in a hundred: $39 of credits and $31.20 of cost.
  expect(usual).toMatchObject({lostCredit:3900,impaired:3120,taken:[]});
  expect(usual.credit).toBe(Math.round((390000-3900)*5/39));
  // To the end nothing is left over, and nothing is lost twice.
  let f:Fund|null=x,gone=0,ran=0,credits=0,lost=0;
  for(let m=1;f;m++){const r:FundMonth=fundMonth(q,f,m,year(m),1,false,rate,.001);gone+=r.impaired;ran+=r.amortized;credits+=r.credit;lost+=r.lostCredit;f=r.fund;}
  expect([gone+ran,credits+lost]).toEqual([312000,390000]);
  expect(gone).toBeGreaterThan(0);
 });
 it('writes nothing down of a housing fund at a price in the config: one failure never does',()=>{
  const x=homes({amount:92000000,funded:92000000,balance:92000000,credits:100000000,losses:92000000});
  expect([fundMonth(q,x,18,2027,.1,false,rate).impaired,fundMonth(q,x,18,2027,.1,false,rate,.01).impaired]).toEqual([0,0]);
 });
});
describe('installments',()=>{
 it('keeps a fund that is over until the last payment is made, and then writes that off',()=>{
  const x=homes({funded:758700,balance:0,credits:0,losses:0});
  const end=fundMonth(q,x,198,2043,0,false,rate);
  expect(end.fund).toMatchObject({amount:1011600,funded:758700});
  expect(fundMonth(q,{...need(end.fund),funded:1011600,balance:252900},199,2043,0,false,rate)).toMatchObject({impaired:252900,fund:null});
 });
 it('counts what is still to pay against what is still to come, and cuts both with a failed share',()=>{
  const x=homes({funded:252900,balance:252900});
  expect(fundMonth(q,x,5,2026,0,false,rate)).toMatchObject({impaired:0,fund:{amount:1011600,balance:252900}});
  expect(fundMonth(q,x,5,2026,.1,false,rate)).toMatchObject({impaired:0,fund:{amount:935730,credits:1080000,losses:1620000}});
 });
 it('gives nothing in a month that opens with one overdue, and does not put it off',()=>{
  const rows=play(homes(),18,{},[18,19]);
  expect(rows.slice(0,3).map(r=>[r.credit,r.loss,r.lostCredit,r.amortized>0])).toEqual([[0,0,10000,false],[0,0,10000,false],[10000,10000,0,true]]);
  expect([sum(rows,r=>r.credit),sum(rows,r=>r.amortized),rows.length]).toEqual([1180000,1011600,180]);
 });
});

it('loses no cent whatever fails and whenever the bank pays late',()=>{
 const money=fc.integer({min:1,max:5e8});
 fc.assert(fc.property(fc.constantFrom('lihtc' as const,'nmtc' as const),money,money,fc.nat(5e8),fc.array(fc.tuple(fc.nat(200),fc.constantFrom(.0001,.1,.5,1)),{maxLength:5}),fc.array(fc.nat(200),{maxLength:5}),
  (kind,amount,credits,loss,fails,behind)=>{
   const losses=kind==='lihtc'?loss:0,rows=play({kind,service:1,amount,funded:amount,balance:amount,credits,losses,got:[]},1,Object.fromEntries(fails),behind);
   const earned=sum(rows,r=>r.credit),back=sum(rows,r=>r.taken.reduce((n,t)=>n+t[1],0));
   expect(sum(rows,r=>r.amortized+r.impaired)).toBe(amount);
   expect(earned+sum(rows,r=>r.lostCredit)).toBe(credits);
   expect(back).toBeLessThanOrEqual(earned);
   expect(rows.at(-1)?.fund).toBeNull();
   expect(rows.every(r=>r.credit>=0&&r.loss>=0&&r.amortized>=0&&r.impaired>=0&&(!r.fund||r.fund.balance>=0&&r.fund.credits>=0&&r.fund.losses>=0))).toBe(true);
   expect(rows.length).toBeLessThanOrEqual(q[kind].compliance);
  }),{numRuns:60});
});
