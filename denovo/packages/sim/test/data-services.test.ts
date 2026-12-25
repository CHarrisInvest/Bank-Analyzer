import {describe,expect,it} from 'vitest';
import fc from 'fast-check';
import {bankConfig} from '@denovo/config';
import {accountsOf,conversion,conversionDue,creditOf,emptyBook,fits,minimumOf,peopleFor,raised,solicit,work,type Book,type Client,type Draws,type Input,type Request} from '../src/businesses/data-services-book';
import {marginOf} from '../src/businesses/data-services-economics';

const q=bankConfig.dataServices,W=1000000;
const request=(client:number,accounts:number,x:Partial<Request>={}):Request=>({client,accounts,transactions:16,price:300,minimum:Math.max(1000000,accounts*225),term:60,notice:6,target:4,deposit:2*Math.max(1000000,accounts*225),assets:1,portable:false,...x});
const served=(client:number,accounts:number,x:Partial<Client>={}):Client=>({...request(client,accounts),signed:0,left:0,spent:0,slips:0,live:6,gone:null,leaves:null,held:0,bills:[],claim:null,...x});
const calm=(n:number):Draws=>({requests:Array.from({length:24},()=>.999),slips:Array.from({length:n},()=>.999),outage:[.999,.5],clients:Array.from({length:n},()=>[.999,.999] as [number,number]),late:Array.from({length:n},()=>.999)});
const book=(clients:Client[],x:Partial<Book>={}):Book=>({...emptyBook(),clients,people:10,steps:1,brought:true,...x});
const input=(n:number,x:Partial<Input>={}):Input=>({month:12,policy:{mode:'manual',people:10,most:10,steps:0},reason:'',cash:1e9,first:false,runoff:false,freeze:false,papers:[],step:false,stop:[],least:2,ramp:1,portable:0,launch:0,wage:W,prices:1,stress:0,charge:2800000,lent:2,draws:calm(n),...x});
const run=(b:Book,x:Partial<Input>={})=>work(bankConfig,b,input(b.clients.length+(x.papers?.length??0),x));
const with_=(n:number,f:(d:Draws)=>void)=>{const d=calm(n);f(d);return d;};

describe('volume, capacity and service',()=>{
 it('takes the last account that fits the platform and refuses the next, in the order signed',()=>{
  const b=[served(1,60000)];
  expect(fits(q,b,1,6,[request(2,40000)],1e9,1)).toEqual({signs:[request(2,40000)],refusals:[]});
  expect(fits(q,b,1,6,[request(2,40001),request(3,2000)],1e9,1)).toEqual({signs:[request(3,2000)],refusals:[{client:2,reason:'Platform capacity'}]});
  // $25,000 and $8 an account must be there: a cent short is refused.
  expect(fits(q,b,1,6,[request(2,40000)],34500000,1).refusals).toEqual([]);
  expect(fits(q,b,1,6,[request(2,40000)],34499999,1).refusals).toEqual([{client:2,reason:'Cash for the conversion'}]);
 });
 it('asks for a conversion’s cost in cash at the prices it will be charged at, to the cent',()=>{
  // 20,000 accounts at opening prices: $185,000 over six months. A third dearer, $247,900, and each month rounds up a third of a cent.
  const p=request(2,20000),dear=conversionDue(q,20000,1.34);
  expect([conversionDue(q,20000,1),dear]).toEqual([18500000,24790002]);
  expect(fits(q,[],1,6,[p],dear,1.34).refusals).toEqual([]);
  expect(fits(q,[],1,6,[p],dear-1,1.34).refusals).toEqual([{client:2,reason:'Cash for the conversion'}]);
  // In play: the same cent, and six months that cost just that.
  expect(run(book([]),{papers:[p],prices:1.34,cash:dear-1}).refusals).toEqual([{client:2,reason:'Cash for the conversion'}]);
  let h=run(book([]),{papers:[p],prices:1.34,cash:dear}),spent=h.costs.conversion;
  for(let m=13;m<18;m++){h=run(h.book,{month:m,prices:1.34});spent+=h.costs.conversion;}
  expect([spent,h.book.clients[0]?.live]).toEqual([dear,18]);
  // What a conversion under way still costs is not there for the next: three months of $30,833.33 of another 20,000 accounts.
  const half=served(1,20000,{live:null,left:3});
  expect(fits(q,[half],1,6,[p],18500000+9249999,1).refusals).toEqual([]);
  expect(fits(q,[half],1,6,[p],18500000+9249998,1).refusals).toEqual([{client:2,reason:'Cash for the conversion'}]);
  // The least a client pays follows prices too, as what it pays an account does.
  expect([minimumOf(q,2000,300,1),minimumOf(q,2000,402,1.34),minimumOf(q,60000,402,1.34)]).toEqual([1000000,1340000,18090000]);
 });
 it('grows a client by whole accounts, a part of one not yet there',()=>{
  // 5,301 accounts at 2% a year: 8.8 more after a month, 106.02 after a year.
  expect([1,12].map(m=>accountsOf(q,{accounts:5301,live:0},m))).toEqual([5309,5407]);
 });
 it('serves live clients before it converts: people who carry accounts convert nobody',()=>{
  // Four people: three carry 60,000 accounts and one is not a team. With five, two convert.
  const go=(people:number)=>run(book([served(1,60000,{live:12})],{people}),{papers:[request(2,20000)],policy:{mode:'manual',people,most:people,steps:0}});
  expect([go(4).waiting,go(4).costs.conversion,go(4).served]).toEqual([1,0,60000]);
  expect([go(5).waiting,go(5).costs.conversion,go(5).served]).toEqual([0,3083333,60000]);
 });
 it('delivers a step four months after it is ordered, at $500,000 once and $40,000 a month',()=>{
  const a=run(book([]),{step:true});
  expect(a.costs.setup).toBe(50000000);
  expect(a.costs.platform).toBe(16000000);
  let b=a.book;
  for(let m=13;m<16;m++){const h=run(b,{month:m});expect([h.steps,h.costs.setup,h.costs.platform]).toEqual([1,0,16000000]);b=h.book;}
  const h=run(b,{month:16});
  expect([h.steps,h.limit,h.costs.platform]).toEqual([2,200000,20000000]);
  expect(run(book([]),{step:true,cash:49999999})).toMatchObject({ordered:false,costs:{setup:0}});
 });
 it('leaves what the people cannot carry waiting, bills only what is worked, and gives a client cause to leave',()=>{
  // Four people carry 80,000 accounts; the second client gets 20,000 of its 40,000.
  const b=book([served(1,60000,{live:12}),served(2,40000,{live:12})],{people:4}),h=run(b,{policy:{mode:'manual',people:4,most:4,steps:0},draws:with_(2,d=>{d.clients[0]=[.999,.049];d.clients[1]=[.999,.049];})});
  expect(h).toMatchObject({accounts:100000,served:80000,queue:20000,transactions:80000*16});
  expect(h.lines.map(l=>l.gross)).toEqual([18000000,6000000]);
  expect(h.news).toEqual([{client:2,cause:'service',amount:0}]);
  expect(h.book.clients[1]?.leaves).toEqual({month:18,cause:'service'});
 });
 it('hires with a lag of two months, pays people with nothing to do, and pays three months once for those let go',()=>{
  const b=book([],{people:2}),a=run(b,{policy:{mode:'manual',people:5,most:5,steps:0}});
  expect([a.book.people,a.book.hires,a.costs.payroll]).toEqual([2,[{due:14,people:3}],2*W]);
  const next=run(a.book,{month:13,policy:{mode:'manual',people:5,most:5,steps:0}});
  expect(next.book.hires).toEqual([{due:14,people:3}]);
  const here=run(next.book,{month:14,policy:{mode:'manual',people:5,most:5,steps:0}});
  expect([here.book.people,here.costs.payroll,here.accounts]).toEqual([5,5*W,0]);
  const cut=run(here.book,{month:15,policy:{mode:'manual',people:1,most:5,steps:0}});
  expect([cut.cuts,cut.costs.severance,cut.costs.payroll]).toEqual([4,12*W,5*W]);
  expect(run(cut.book,{month:16,policy:{mode:'manual',people:1,most:5,steps:0}}).costs.severance).toBe(0);
  // A freeze hires nobody, and keeps who is on the way.
  expect(run(b,{freeze:true,policy:{mode:'manual',people:5,most:5,steps:0}}).book.hires).toEqual([]);
 });
 it('conserves every account from arrival to departure',()=>{
  fc.assert(fc.property(fc.array(fc.record({accounts:fc.integer({min:1400,max:60000}),live:fc.integer({min:1,max:14}),leave:fc.option(fc.integer({min:13,max:20}),{nil:null})}),{maxLength:6}),fc.array(fc.double({min:0,max:.9999,noNaN:true}),{minLength:80,maxLength:80}),(xs,u)=>{
   let b=book(xs.map((x,k)=>served(k+1,x.accounts,{live:Math.min(x.live,12),leaves:x.leave?{month:x.leave,cause:'term'}:null})),{steps:9}),before=b.clients.reduce((n,x)=>n+accountsOf(q,x,12),0);
   for(let m=13;m<21;m++){
    const n=b.clients.length,h=run(b,{month:m,stress:.5,draws:with_(n,d=>{d.clients=d.clients.map((_,k)=>[Number(u[(m*7+k)%80]),Number(u[(m*3+k*5)%80])]);d.late=d.late.map((_,k)=>Number(u[(m+k*11)%80]));d.outage=[Number(u[m]),Number(u[m+20])];})});
    expect(h.volume.opening).toBe(before);
    expect(h.volume.opening+h.volume.arrived+h.volume.grown-h.volume.departed).toBe(h.accounts);
    expect(h.served+h.queue).toBe(h.accounts);
    before=h.accounts;b=h.book;
   }
  }),{numRuns:150});
 });
});

describe('contracts and conversions',()=>{
 it('spreads a conversion over its months, bills nothing before it is live, and holds the deposit against the first bills',()=>{
  // 30,000 accounts: seven months, $25,000 + $240,000 = $265,000, or $37,857.14 a month.
  const p=request(5,30000);
  expect(conversion(q,30000)).toBe(7);
  expect([conversion(q,24999),conversion(q,25000)]).toEqual([6,7]);
  let h=run(book([]),{papers:[p]}),spent=h.costs.conversion;
  expect([h.received,h.held,h.gross,h.costs.conversion]).toEqual([13500000,13500000,0,3785714]);
  for(let m=13;m<19;m++){h=run(h.book,{month:m});spent+=h.costs.conversion;expect([h.gross,h.accounts]).toEqual([0,0]);}
  expect(h.news).toEqual([{client:5,cause:'live',amount:26499998}]);
  expect(spent).toBe(26499998);
  h=run(h.book,{month:19});
  // The first bill is $90,000: the deposit covers it, and the next leaves $45,000 to pay.
  expect([h.gross,h.applied,h.held,h.bills,h.costs.conversion]).toEqual([9000000,9000000,4500000,0,0]);
  h=run(h.book,{month:20});
  expect([h.gross,h.applied,h.held,h.bills,h.collected]).toEqual([9015000,4500000,0,4515000,0]);
  h=run(h.book,{month:21});
  expect([h.collected,h.bills]).toEqual([4515000,h.gross]);
 });
 it('works a slipped month again and pays for it twice',()=>{
  const a=run(book([]),{papers:[request(5,20000)],draws:with_(1,d=>{d.slips[0]=.0999;})});
  expect([a.slips,a.costs.conversion,a.book.clients[0]?.left]).toEqual([1,3083333,6]);
  expect(run(book([]),{papers:[request(5,20000)],draws:with_(1,d=>{d.slips[0]=.1;})}).book.clients[0]?.left).toBe(5);
 });
 it('makes a conversion wait without its two people, at no cost',()=>{
  const h=run(book([],{people:3}),{papers:[request(5,20000),request(6,20000)],policy:{mode:'manual',people:3,most:3,steps:0}});
  expect([h.waiting,h.costs.conversion,h.book.clients.map(x=>x.left)]).toEqual([1,3083333,[5,6]]);
 });
 it('returns the deposit of a conversion given up half way, once, and keeps the costs spent',()=>{
  let h=run(book([]),{papers:[request(5,20000)]});
  h=run(h.book,{month:13});
  const g=run(h.book,{month:14,stop:[5]});
  expect([g.refunded,g.held,g.costs.conversion,g.gross,g.fees,g.book.clients]).toEqual([9000000,0,0,0,0,[]]);
  expect(run(g.book,{month:15}).refunded).toBe(0);
 });
 it('raises a price once a full year and bills the minimum to a client under it',()=>{
  expect([raised(q,300,11),raised(q,300,12),raised(q,300,24)]).toEqual([300,309,318]);
  const h=run(book([served(1,2000,{live:12})]));
  expect([h.gross,h.lines[0]?.accounts]).toEqual([1000000,2000]);
  // Not a cent of the minimum for work that waited: half its accounts, half the bill; none, nothing.
  const half=run(book([served(1,99000,{live:12}),served(2,2000,{live:12})])),none=run(book([served(1,100000,{live:12}),served(2,2000,{live:12})]));
  expect([half.lines[1]?.served,half.lines[1]?.gross]).toEqual([1000,500000]);
  expect([none.lines[1]?.served,none.lines[1]?.gross]).toEqual([0,0]);
 });
 it('gives no two clients one number, however many ask in a month',()=>{
  const u=Array.from({length:134*6},()=>.5),d=(n:number):Draws=>({...calm(n),requests:u}),seen:number[]=[];
  let b=book([],{brought:false});
  for(let m=12;m<15;m++){const h=run(b,{month:m,portable:m===12?130:0,draws:m===12?d(0):{...calm(0),requests:Array.from({length:24},(_,k)=>k%6?.5:0)}});seen.push(...h.offers.map(x=>x.client));b=h.book;}
  expect(seen).toEqual(Array.from({length:138},(_,k)=>k+1));
  expect(b.asked).toBe(138);
 });
 it('pays, asks again, and loses a bill once at four months',()=>{
  let b=book([served(1,20000,{live:12,bills:[{month:11,amount:500}]})]);
  for(let m=12;m<15;m++){const h=run(b,{month:m,draws:with_(1,d=>{d.late[0]=0;})});expect([h.collected,h.lost]).toEqual([0,0]);b=h.book;}
  const h=run(b,{month:15,draws:with_(1,d=>{d.late[0]=0;})});
  expect([h.lost,h.book.clients[0]?.bills.length]).toEqual([500,4]);
  // The next month it pays all the rest at once.
  const all=run(h.book,{month:16});
  expect([all.lost,all.collected]).toEqual([0,h.bills]);
 });
 it('draws requests from the flow alone, with clients who follow a hired team first and once',()=>{
  const u=Array.from({length:4},(_,k)=>[k===1?.1499:.15,.2,.5,.5,.5,.5]).flat();
  expect(solicit(q,30,u,0,1,0)).toEqual([{client:31,accounts:5300,transactions:16,price:300,minimum:1192500,term:60,notice:6,target:4,deposit:2385000,assets:18700000000,portable:false}]);
  expect(solicit(q,30,u,.5,1,0)).toEqual([]);
  expect(solicit(q,30,u,0,1,1).map(x=>[x.client,x.portable])).toEqual([[31,true],[32,false]]);
  const b=book([],{brought:false}),h=run(b,{portable:1,draws:{...calm(0),requests:Array.from({length:30},()=>.999)}});
  expect(h.offers.map(x=>x.portable)).toEqual([true]);
  expect(run(h.book,{month:13,portable:1,draws:{...calm(0),requests:Array.from({length:30},()=>.999)}}).offers).toEqual([]);
 });
});

describe('what a month is held to',()=>{
 it('has no cash for a contract that a step signed beside it has spent, to the cent',()=>{
  // The step is $500,000 and the conversion of 20,000 accounts $185,000.
  const go=(cash:number,step=true)=>run(book([]),{papers:[request(2,20000)],step,cash});
  expect([go(68500000).signs.length,go(68500000).ordered]).toEqual([1,true]);
  expect([go(68499999).refusals,go(68499999).ordered]).toEqual([[{client:2,reason:'Cash for the conversion'}],true]);
  expect(go(18500000,false).signs.length).toBe(1);
 });
 it('loses more clients to failure, and is paid later by more of them, the deeper a downturn',()=>{
  // A failure in 0.3% of years, and 4 more points at the bottom: .00025 a month in calm, .001917 at half the way down. Late 1% of months, 3.5% there.
  const fails=(stress:number,u:number)=>run(book([served(1,20000)]),{stress,draws:with_(1,d=>{d.clients[0]=[u,.999];})}).news.map(n=>n.cause);
  expect([fails(0,.00024),fails(0,.00026),fails(.5,.0019),fails(.5,.00193)]).toEqual([['failure'],[],['failure'],[]]);
  const late=(stress:number,u:number)=>run(book([served(1,20000,{bills:[{month:11,amount:700}]})]),{stress,draws:with_(1,d=>{d.late[0]=u;})}).collected;
  expect([late(0,.0099),late(0,.0101),late(.5,.0349),late(.5,.0351)]).toEqual([0,700,0,700]);
 });
 it('takes no second notice from a client on its way out: it goes when the first said, for the first cause',()=>{
  const away=served(1,20000,{leaves:{month:15,cause:'term'}}),left=(x:Partial<Input>)=>{const h=run(book([away],{people:0}),{policy:{mode:'manual',people:0,most:0,steps:0},...x});return [h.news,h.book.clients[0]?.leaves];};
  // Its work undone, an outage and a downturn, each with a draw that would bring any client to give notice.
  const sure=with_(1,d=>{d.clients[0]=[.999,0];d.outage=[0,.5];});
  expect(left({draws:sure,stress:.9})).toEqual([[],{month:15,cause:'term'}]);
  expect(left({stop:[1]})).toEqual([[],{month:15,cause:'term'}]);
 });
 it('carries less while a new team finds its feet: half the accounts a person half way through its ramp',()=>{
  const b=book([served(1,60000,{live:12}),served(2,2000,{live:null,left:3})],{people:4}),go=(ramp:number)=>{const h=run(b,{ramp,policy:{mode:'manual',people:4,most:4,steps:0}});return [h.carry,h.served,h.queue,h.waiting];};
  // Four people carry 80,000 at full pace, none to spare for the conversion; 40,000 at half, and 20,000 accounts wait.
  expect([go(1),go(.5)]).toEqual([[80000,60000,0,1],[40000,40000,20000,1]]);
  // With three more, two of them convert at full pace and nobody can at half.
  const more=(ramp:number)=>run({...b,people:7},{ramp,policy:{mode:'manual',people:7,most:7,steps:0}});
  expect([more(1).waiting,more(.5).waiting]).toEqual([0,1]);
 });
});
describe('outages and leaving',()=>{
 it('lets a client choose not to renew in the last month of its term, and in no other: 15 in a hundred, on its notice',()=>{
  // Live from month 6 for 60 months: month 65 is the last of its term.
  const told=(month:number,u:number)=>{const h=run(book([served(1,20000)]),{month,draws:with_(1,d=>{d.clients[0]=[.999,u];})});return [h.news.map(n=>n.cause),h.book.clients[0]?.leaves];};
  expect([told(65,.149),told(65,.151)]).toEqual([[['term'],{month:71,cause:'term'}],[[],null]]);
  expect([64,66,125].map(m=>told(m,.149)[0])).toEqual([[],[],['term']]);
 });
 it('doubles the odds of a notice after a second outage within twelve months, and not at twelve',()=>{
  // One in twenty after an outage, one in ten after the second. The first was eleven months ago, or twelve.
  const told=(before:number,u:number)=>run(book([served(1,20000)],{outages:[12-before]}),{draws:with_(1,d=>{d.outage=[0,.5];d.clients[0]=[.999,u];})}).news.map(n=>n.cause);
  expect([told(11,.099),told(11,.101),told(12,.049),told(12,.051)]).toEqual([['outage'],[],['outage'],[]]);
 });
 it('takes a lost bill off the margin on outside clients, as a direct cost',()=>{
  // Billed four months ago and late once more: $11,998.55 is lost. 20,000 accounts are billed $60,000.
  const h=run(book([served(1,20000,{live:12,bills:[{month:8,amount:1199855}]})]),{draws:with_(1,d=>{d.late[0]=0;})});
  expect([h.lost,h.gross]).toEqual([1199855,6000000]);
  expect(marginOf({...h,struck:0} as Parameters<typeof marginOf>[0])).toEqual({revenue:6000000,credits:0,direct:h.cost+1199855,margin:6000000-h.cost-1199855,charge:2800000});
 });
 it('credits 1% an hour past the target, at most 35% to the cent, and repairs once',()=>{
  expect([creditOf(q,10000,4,4),creditOf(q,10000,38,4),creditOf(q,10000,39,4),creditOf(q,10000,72,4)]).toEqual([0,3400,3500,3500]);
  // $100,000 less a cent: 35% of it is $34,999.9965.
  expect(creditOf(q,9999999,60,4)).toBe(3500000);
  expect(creditOf(q,9999997,60,4)).toBe(3499999);
  const b=book([served(1,20000,{live:12})]),out=(x:number,y=.999)=>with_(1,d=>{d.outage=[x,.25];d.clients[0]=[.999,y];}),h=run(b,{draws:out(.04/12-1e-9)});
  expect([h.hours,h.gross,h.credit,h.bills,h.costs.repair]).toEqual([36,6000000,1920000,4080000,16000000]);
  expect(run(b,{draws:out(.04/12)}).hours).toBe(0);
  // Again within the year: twice the odds of notice.
  const again=run(h.book,{month:13,draws:out(0,.0999)});
  expect(again.book.clients[0]?.leaves).toEqual({month:19,cause:'outage'});
  expect(run(b,{draws:out(0,.0999)}).book.clients[0]?.leaves).toBeNull();
  // Nothing billed, nothing credited; the repair is still paid.
  const idle=run(book([]),{draws:out(0)});
  expect([idle.credit,idle.gross,idle.costs.repair]).toEqual([0,0,15000000]);
 });
 it('takes a recession’s fee as income only when it is paid, and nothing for cause or at the term’s end',()=>{
  const leaving=(cause:'recession'|'outage'|'term',live=2)=>served(1,20000,{live,leaves:{month:12,cause},bills:[{month:11,amount:700}]});
  // Ten months of sixty served: half of twelve minimums of $45,000.
  const h=run(book([leaving('recession')]));
  expect([h.fees,h.collected,h.volume.departed,h.accounts,h.book.clients]).toEqual([27000000,700,accountsOf(q,served(1,20000,{live:2}),11),0,[]]);
  // One month left of the term: one month of it. None left: none.
  expect(run(book([leaving('recession',13-60)])).fees).toBe(Math.round(raised(q,4500000,59)*.5));
  expect(run(book([leaving('recession',12-60)])).fees).toBe(0);
  for(const cause of ['outage','term'] as const)expect(run(book([leaving(cause)])).fees).toBe(0);
  // Late: no income, asked again, given up at four months.
  let b=book([leaving('recession')]),total=0;
  for(let m=12;m<17;m++){const x=run(b,{month:m,draws:with_(b.clients.length,d=>{d.late=d.late.map(()=>0);})});total+=x.fees;b=x.book;if(m===16)expect(x.waived).toBe(27000000);}
  expect([total,b.clients]).toEqual([0,[]]);
 });
 it('asks a fee for the term a client signed and not for one it never agreed to',()=>{
  // Live in month 0 for 36 months, six months' notice: what is left of the term when it goes, whatever month it told us in.
  const left=(told:number)=>{
   let b=book([served(1,20000,{live:0,term:36})]),fee=0;
   for(let m=told;m<=told+6;m++){const h=run(b,{month:m,stress:m===told?.9:0,draws:with_(1,d=>{if(m===told)d.clients[0]=[.999,.0001];})});fee+=h.fees;b=h.book;if(m===told)expect(h.news).toEqual([{client:1,cause:'recession',amount:0}]);}
   expect(b.clients).toEqual([]);
   return fee/(raised(q,4500000,told+6)*.5);
  };
  // Ten, two and one month left; none on the last day; none in the months after it, though it stayed them out under notice.
  expect([20,28,29,30,31,32,33,34].map(left)).toEqual([10,2,1,0,0,0,0,0]);
  // A term it did renew is one it signed: 26 months left, and twelve are asked for.
  expect(left(40)).toBe(12);
  // Once the business is closing it asks for none: it could not serve the months the fee would be for.
  expect(run(book([served(1,20000,{live:2,leaves:{month:12,cause:'recession'}})]),{runoff:true,reason:'runoff'}).fees).toBe(0);
 });
 it('has no outage before a platform stands nor after its contracts have ended',()=>{
  const out=(n:number)=>with_(n,d=>{d.outage=[0,.5];}),bare=run(book([],{steps:0,building:[13]}),{draws:out(0)});
  expect([bare.hours,bare.costs.repair,bare.book.outages]).toEqual([0,0,[]]);
  expect(run(bare.book,{month:13,draws:out(0)})).toMatchObject({hours:48,costs:{repair:15000000}});
  expect(run(book([],{steps:0,building:[13]}),{draws:null}).costs.repair).toBe(0);
  const end=run(book([]),{runoff:true,reason:'runoff',draws:out(0)});
  expect([end.book.open,end.hours,end.costs.repair,end.book.outages]).toEqual([false,0,0,[]]);
 });
 it('pays for no platform a hired team never opened',()=>{
  const first={first:true,launch:200000000,least:4},h=run(emptyBook(),{...first,runoff:true,reason:'runoff'});
  expect([h.cost,h.book.open]).toEqual([0,false]);
  expect(run(emptyBook(),first).costs.setup).toBe(200000000);
  // A team that was built paid for its platform as it was committed to, and is let out of its contracts.
  expect(run(emptyBook(),{first:true,runoff:true,reason:'runoff'}).costs.termination).toBe(3*12000000);
 });
 it('loses a failed client’s bills once and never its fee, and stands the rest up in the same month',()=>{
  const b=book([served(1,20000,{live:12,held:300,bills:[{month:10,amount:400},{month:11,amount:600}],leaves:{month:13,cause:'recession'}}),served(2,10000,{live:12})]);
  const h=run(b,{draws:with_(2,d=>{d.clients[0]=[0,.9];})});
  expect([h.lost,h.collected,h.fees,h.refunded,h.gross,h.volume.departed]).toEqual([1000,0,0,300,3000000,0]);
  expect(h.book.clients.map(x=>x.client)).toEqual([2]);
  // The same month in a calm world.
  expect(run(b)).toMatchObject({lost:0,collected:1000,refunded:0,gross:9000000});
 });
 it('costs a forecast what outages cost on average and draws nothing',()=>{
  const b=book([served(1,20000,{live:12})]),h=run(b,{draws:null,papers:[]});
  // 4% a year, 48 hours: 35% of $60,000 and $160,000 of repair, a three-hundredth of each.
  expect([h.credit,h.costs.repair,h.hours,h.offers]).toEqual([7000,53333,0,[]]);
  expect(h.book.clients[0]?.leaves).toBeNull();
 });
 it('gives the contract’s notice when the business closes, then pays the team and the contracts off once',()=>{
  const b=book([served(1,20000,{live:6}),served(2,20000,{live:null,left:3,held:900})],{people:4,building:[13]});
  let h=run(b,{runoff:true,reason:'runoff'});
  expect([h.refunded,h.costs.conversion,h.costs.severance,h.costs.termination,h.book.building]).toEqual([900,0,0,0,[]]);
  expect(h.book.clients.map(x=>x.leaves)).toEqual([{month:18,cause:'exit'}]);
  for(let m=13;m<18;m++){h=run(h.book,{month:m,runoff:true,reason:'runoff'});expect([h.costs.severance,h.costs.termination,h.accounts>0,h.charge]).toEqual([0,0,true,2800000]);}
  h=run(h.book,{month:18,runoff:true,reason:'runoff'});
  expect([h.costs.payroll,h.costs.severance,h.costs.termination,h.costs.platform,h.charge,h.book.open,h.fees]).toEqual([0,12*W,3*16000000,0,0,false,0]);
  h=run(h.book,{month:19,runoff:true,reason:'runoff'});
  expect([h.cost,h.charge]).toEqual([0,0]);
 });
 it('hires and rents for a policy only inside the player’s bounds',()=>{
  const b=book([served(1,89000,{live:12})],{people:2}),go=(mode:'policy'|'delegated',most:number,steps:number,cash=1e10)=>run(b,{cash,policy:{mode,people:0,most,steps}});
  expect(peopleFor(q,89000,0)).toBe(5);
  expect([go('policy',20,2).target,go('delegated',20,2).target,go('policy',3,2).target]).toEqual([5,6,3]);
  // 89,000 of 100,000 is under a policy's 90% and over a department head's 80%.
  expect([go('policy',20,2).ordered,go('delegated',20,2).ordered,go('delegated',20,1).ordered]).toEqual([false,true,false]);
  expect(run(book([served(1,90000,{live:12})]),{cash:1e10,policy:{mode:'policy',people:0,most:20,steps:2}})).toMatchObject({ordered:true,by:'policy'});
  // Not without the step and three months of costs in cash.
  const need=50000000+3*(16000000+2*W+2800000);
  expect([go('delegated',20,2,need).ordered,go('delegated',20,2,need-1).ordered]).toEqual([true,false]);
 });
});
