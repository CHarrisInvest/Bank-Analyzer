import fc from 'fast-check';
import {beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import {bankConfig,insurerConfig as q,type InsurerCover} from '@denovo/config';
import type {DecisionPatch,GameState} from '../src/index';
import {createEngine} from '../src/index';
import {consensusPath} from '../src/macro/outlook';
import {child,desk,last,line,terms} from '../bin/insurer';
import {marketAssets,marketBench,need,work} from '../bin/insurer-market';
import {bears,claimsDue,claimsOf,payClaims,reservesOf,type Accident,type Pair} from '../src/businesses/insurer-book';
import {ceded,chargeOf,depositOf,failureOdds,forsaken,inForce,keeps,layerOf,offersOf,openPart,perilsOf,reinsurers,reliedOn,type Cession,type Cover} from '../src/businesses/insurer-cover';
import {invalidInsurers} from '../src/businesses/insurer';
import {grossAndNet,quoteOf} from '../src/businesses/insurer-policies';
import {regionalFixture} from './regional-fixture';

// No storm is drawn before unit D: these tests put their own where one would come, through the engine's whole month.
let storms:Record<number,Pair[]>={};
vi.mock('../src/businesses/insurer-catastrophe',()=>({stormsOf:(_p:unknown,_s:unknown,_d:unknown,month:number,draws:boolean)=>draws?storms[month]??[]:[]}));
beforeEach(()=>{storms={};});

const layer={reinsurer:1,retention:200000000,limit:500000000,premium:10000001,basis:100000000} satisfies InsurerCover,signed:Cover={...layer,from:4};
describe('what a reinsurer bears (C1)',()=>{
 it('begins a cent over the retention and ends at the limit, to the cent',()=>{
  const at=(loss:number)=>[bears(layer,loss),keeps(signed,loss)];
  expect([0,199999999,200000000,200000001,699999999,700000000,700000001,1000000000].map(at)).toEqual([[0,0],[0,199999999],[0,200000000],[1,200000000],[499999999,200000000],[500000000,200000000],[500000000,200000001],[500000000,500000000]]);
  expect(keeps(undefined,700000000)).toBe(700000000);
 });
 it('is in force for twelve months from the one it is signed in',()=>{
  expect([3,4,15,16].map(m=>inForce(signed,m))).toEqual([false,true,true,false]);expect(inForce(undefined,4)).toBe(false);
 });
 it('never bears more than there is, and leaves the rest whole',()=>{
  const n=fc.integer({min:0,max:1e12});
  fc.assert(fc.property(n,n.filter(x=>x>0),n,(retention,limit,loss)=>{
   const x=bears({retention,limit},loss);
   expect(x).toBeGreaterThanOrEqual(0);expect(x).toBeLessThanOrEqual(Math.min(limit,loss));expect(loss-x).toBe(loss<=retention?loss:Math.max(retention,loss-limit));
  }));
 });
});

describe('what cover costs (C1)',()=>{
 const regional=createEngine(bankConfig,{checkInvariants:true,assets:{...marketAssets(),regional:regionalFixture({counties:3})}}).regional,property=[0,100000000,0],counties=[0,1,2];
 it('reads the storms of a county from the shipped law, on the buildings its premium stands for',()=>{
  // $1,000,000 of property premium stands for $140,000,000 of buildings, 60% of whose damage is insured. Hurricanes: 2 a year at 0.1% each, 0.0903 a year over 0.25%.
  const xs=perilsOf(bankConfig,regional,counties,property),hurricane=need(xs.find(x=>x.hazard==='hurricane'));
  expect(new Set(xs.map(x=>x.county))).toEqual(new Set([1]));
  expect(hurricane.rate).toBeCloseTo(.09033150739557902,12);expect(hurricane).toMatchObject({most:8400000000,least:21000000,shape:1.3});
  // Areas under the tail, added up in two hundred thousand slices elsewhere.
  for(const [from,to,want] of [[20000000,120000000,2665113.005],[0,10000000,903315.074],[50000000,8400000000,3826399.33],[9000000000,9900000000,0]] as const)expect(Math.abs(layerOf([hurricane],from,to)-want)).toBeLessThan(1);
  expect(perilsOf(bankConfig,null,counties,property)).toEqual([]);expect(perilsOf(bankConfig,regional,counties,[0,0,0])).toEqual([]);
 });
 it('asks a load on that, no less than the least rate, and offers nothing it would lose no money on',()=>{
  const ask=(limit:number,retention=20000000,failed:number[]=[],x=regional)=>offersOf(bankConfig,x,{counties,property,market:[1,1,1],basis:100000000,failed,retention,limit});
  // Hurricanes and hail: $26,868.98 a year between $200,000 and $1,200,000. One and a half, one and three quarters, twice.
  const offers=ask(100000000);
  expect(offers.map(o=>o.reinsurer)).toEqual([1,2,3]);
  [4030346.42,4702070.82,5373795.23].forEach((want,i)=>{expect(Math.abs(need(offers[i]).premium-want)).toBeLessThan(2);});
  // Out of any storm's reach, or with none known, the least rate stands: 1.5%, 2% and 2.5% of the limit.
  expect(ask(100000000,9000000000).map(o=>o.premium)).toEqual([1500000,2000000,2500000]);
  expect(ask(100000000,20000000,[],null).map(o=>o.premium)).toEqual([1500000,2000000,2500000]);
  expect(ask(1)).toEqual([]);
  // Twice the premium, twice the buildings; with nobody covered yet, the market's own counties.
  const twice=offersOf(bankConfig,regional,{counties,property,market:[1,1,1],basis:200000000,failed:[],retention:40000000,limit:200000000});
  expect(Math.abs(need(twice[0]).premium-2*need(offers[0]).premium)).toBeLessThan(3);
  const none=offersOf(bankConfig,regional,{counties,property:[0,0,0],market:[0,5,0],basis:100000000,failed:[],retention:20000000,limit:100000000});
  expect(none).toEqual(offers);
 });
 it('adds up over layers side by side',()=>{
  const xs=perilsOf(bankConfig,regional,counties,property),n=fc.integer({min:0,max:9000000000});
  fc.assert(fc.property(n,n,n,(a,b,z)=>{const [x,y,w]=[a,b,z].sort((i,j)=>i-j) as [number,number,number];expect(layerOf(xs,x,y)+layerOf(xs,y,w)).toBeCloseTo(layerOf(xs,x,w),3);}));
 });
 it('numbers its reinsurers anew when one fails, and never uses a number twice',()=>{
  expect([reinsurers(bankConfig,[]),reinsurers(bankConfig,[2]),reinsurers(bankConfig,[2,5,1])]).toEqual([[1,2,3],[1,5,3],[4,8,3]]);
  expect([1,2,3,4,5].map(n=>failureOdds(bankConfig,n)*12)).toEqual([.02,.005,.001,.02,.005]);
 });
 it('is earned a twelfth a month and paid by the quarter ahead, to the cent of a year worked by hand',()=>{
  // $100,000.01 from month 4 on.
  const cost=[833333,833334,833333,833334,833333,833334,833333,833333,833334,833333,833334,833333],ahead=[1666667,833333,0,1666667,833334,0,1666667,833334,0,1666667,833333,0];
  let prior:Cession|undefined;const rows:Cession[]=[];
  for(let m=4;m<16;m++){prior=need(ceded(bankConfig,[],{month:m,prior,cover:signed,property:100000000,lost:0,failed:[]}).cession);rows.push(prior);}
  expect(rows.map(x=>x.cost)).toEqual(cost);expect(rows.map(x=>x.prepaid)).toEqual(ahead);
  expect(rows.map(x=>x.paid)).toEqual([2500000,0,0,2500001,0,0,2500000,0,0,2500000,0,0]);expect(rows.every(x=>!x.payable)).toBe(true);
  expect(depositOf(signed)).toBe(2500000);
  expect(ceded(bankConfig,[],{month:16,prior,cover:undefined,property:100000000,lost:0,failed:[]}).cession).toBeUndefined();
 });
 it('costs more in proportion once the company covers more than was priced, a month behind, and never less',()=>{
  const first=chargeOf(undefined,signed,4,150000000),next=chargeOf({...first,borne:0,lost:0,collected:0,recoverable:0,open:0},signed,5,100000001);
  // Half as much again: $12,500.00 for the month, $4,166.67 of it owed. A cent over the $1,000,000 costs nothing yet.
  expect(first).toEqual({cost:1250000,paid:2500000,prepaid:1666667,payable:416667});
  expect(next).toEqual({cost:833334,paid:416667,prepaid:833333,payable:0});
  expect(chargeOf(undefined,signed,4,1).cost).toBe(833333);
 });
});

/** A storm through its months, with what the company pays, collects and is owed. */
function follow(storm:Pair,cover:Cover,months:number,fails=Infinity){
 let xs:Accident[]=claimsOf(bankConfig,{outside:[],agency:[],accidents:[]},4,0,[1,1],[1,1],[storm],cover).accidents,prior:Cession|undefined;
 const rows:number[][]=[];
 for(let k=0;k<months;k++){
  const month=4+k,failed=k===fails?[cover.reinsurer]:[],kept=k>=fails?undefined:cover,f=forsaken(bankConfig,xs,failed,month),r=ceded(bankConfig,f.accidents,{month,prior,cover:kept,property:0,lost:f.lost,failed});
  const paid=payClaims(bankConfig,r.accidents,month,claimsDue(bankConfig,r.accidents,month));
  const x=r.cession??{cost:0,paid:0,prepaid:0,payable:0,borne:0,lost:0,collected:0,recoverable:0,open:0},open=openPart(bankConfig,paid.accidents,month),reserve=reservesOf(bankConfig,paid.accidents,month)[0];
  rows.push([Number(paid.paid[0]),reserve,x.borne,x.lost,x.collected,x.recoverable,open]);
  xs=paid.accidents;prior={...x,open};
 }
 return {rows,xs};
}
describe('a recovery, from the storm to the last cent (C2)',()=>{
 it('is an asset beside a claim that stays whole, and comes in from the third month as claims are paid',()=>{
  // A storm that comes to $3,000,000 and was booked at $3,300,000, with $2,000,000 kept. Paid, reserved, borne, lost, collected, owed, and of it on claims still to pay.
  const {rows,xs}=follow([300000000,330000000],signed,14);
  expect(rows).toEqual([
   [105000000,205500000,110500000,0,0,110500000,110500000],[55500000,145950000,-4050000,0,0,106450000,106450000],[55500000,86400000,-4050000,0,0,102400000,86400000],
   [20000000,65800000,-600000,0,16000000,85800000,65800000],[20000000,45200000,-600000,0,20000000,65200000,45200000],[20000000,24600000,-600000,0,20000000,44600000,24600000],
   [4000000,20000000,-600000,0,20000000,24000000,20000000],[4000000,16000000,0,0,4000000,20000000,16000000],[4000000,12000000,0,0,4000000,16000000,12000000],[4000000,8000000,0,0,4000000,12000000,8000000],
   [4000000,4000000,0,0,4000000,8000000,4000000],[4000000,0,0,0,4000000,4000000,0],[0,0,0,0,4000000,0,0],[0,0,0,0,0,0,0]]);
  // Each once: $3,000,000 paid, $1,000,000 taken on and collected, $2,000,000 kept.
  const total=(i:number)=>rows.reduce((n,x)=>n+Number(x[i]),0);
  expect([total(0),total(2),total(4)]).toEqual([300000000,100000000,100000000]);expect(xs).toEqual([]);
 });
 it('stops at the limit, and is all collected once the claims under it are paid',()=>{
  const {rows}=follow([1000000000,900000000],signed,4);
  expect(rows.map(x=>x.slice(2))).toEqual([[500000000,0,0,500000000,350000000],[0,0,0,500000000,165000000],[0,0,0,500000000,0],[0,0,500000000,0,0]]);
 });
 it('is lost once when its reinsurer fails, with what was paid ahead, and nothing of the claim changes',()=>{
  // Over $4,000,000 of a storm of $10,000,000; the reinsurer fails in the sixth month still owing $2,093,333.33.
  const cover={...signed,retention:400000000,limit:900000000},{rows}=follow([1000000000,900000000],cover,12,5),whole=follow([1000000000,900000000],cover,12).rows;
  expect(rows.slice(0,8).map(x=>x.slice(2))).toEqual([[565000000,0,0,565000000,565000000],[13500000,0,0,578500000,443500000],[13500000,0,0,592000000,272000000],[2000000,0,320000000,274000000,207333333],[2000000,0,66666667,209333333,142666667],
   [0,209333333,0,0,0],[0,0,0,0,0],[0,0,0,0,0]]);
  expect(rows.map(x=>x.slice(0,2))).toEqual(whole.map(x=>x.slice(0,2)));
  // What was paid ahead goes with it: a third of the second quarter.
  const before=chargeOf(undefined,cover,8,0);
  expect(chargeOf({...before,borne:0,lost:0,collected:0,recoverable:0,open:0},undefined,9,0)).toEqual({cost:before.prepaid,paid:0,prepaid:0,payable:0});
  expect(before.prepaid).toBe(833334);
 });
 it('rolls and closes for any storm, whatever is paid when: collected and lost are what was borne',()=>{
  const n=fc.integer({min:1,max:1000000000});
  fc.assert(fc.property(n,n,n,n,fc.option(fc.integer({min:1,max:14}),{nil:undefined}),(ultimate,booked,retention,limit,fails)=>{
   const {rows,xs}=follow([ultimate,booked],{...signed,retention,limit},15,fails);
   let owed=0;
   for(const [,reserve,borne,lost,collected,recoverable,open] of rows as [number,number,number,number,number,number,number][]){owed+=borne-lost-collected;expect(recoverable).toBe(owed);expect(open).toBeLessThanOrEqual(recoverable);expect(open).toBeLessThanOrEqual(reserve);expect(collected).toBeGreaterThanOrEqual(0);}
   expect(owed).toBe(0);expect(xs).toEqual([]);expect(rows.reduce((t,x)=>t+Number(x[0]),0)).toBe(ultimate);
  }));
 });
 it('relies on the reinsurer of each storm, whichever has the cover now',()=>{
  const {accidents}=claimsOf(bankConfig,{outside:[],agency:[],accidents:[]},4,0,[1,1],[1,1],[[5,5]],{...layer,reinsurer:3});
  expect(reliedOn({...signed,reinsurer:2},accidents)).toEqual([2,3]);expect(reliedOn(undefined,[])).toEqual([]);
 });
});

const b=marketBench(),{engine,play,sign,c}=b,month=(s:GameState)=>s.meta.monthIndex;
const code=(s:GameState,k:string)=>b.balance(child(s).ledger,k),flow=(s:GameState,k:string,back=1)=>Number(child(s).ledger.periods.at(-back)?.activity[c.chart.leafByCode.get(k) as number]);
/** A company with some months of policies, and money enough for a bad one. */
let kept:Uint8Array;
beforeAll(()=>{const s=b.writer(terms,500000000);sign(s,b.fund(s,'capitalize',500000000));play(s,5);kept=engine.save(s);},60000);
const fresh=()=>engine.load(kept);
const ask=(s:GameState,retention=50000000,limit=100000000,kind=1)=>need(engine.insurerCover(s,1,{retention,limit})[kind]);
const cover=(s:GameState,x:InsurerCover=ask(s)):DecisionPatch=>({insurer:{id:1,month:month(s),cover:x}});
function twins(s:GameState,months=1){
 const copy=engine.load(engine.save(s)),before=engine.hash(s);
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(engine.forecast(s,{months:2}));
 expect(engine.hash(s)).toBe(before);
 play(s,months);play(copy,months);
 expect(engine.hash(copy)).toBe(engine.hash(s));
}

describe('cover in the company’s own books (C1, C2)',()=>{
 it('leaves the claim whole beside a twin without cover, and nets the reinsurer’s part in the same lines of the group’s statements',()=>{
  const s=fresh(),bare=fresh(),m=month(s);
  sign(s,cover(s));storms={[m]:[[180000000,120000000]]};
  play(s);play(bare);
  const w=work(s),w0=work(bare),x=need(w.cession);
  // $1,200,000 booked, a third or so more to come: 65% of the difference is known at once. $500,000 is the company's.
  expect(bears(ask(fresh()),159000000)).toBe(100000000);
  expect(x).toMatchObject({cost:166667,paid:500000,prepaid:333333,payable:0,borne:100000000,lost:0,collected:0,recoverable:100000000});
  expect([w.incurred,w.reserves,w.paid]).toEqual([w0.incurred,w0.reserves,w0.paid]);
  expect(flow(s,'8396')).toBe(flow(bare,'8396'));
  expect([code(s,'1662'),code(s,'1664'),flow(s,'8397'),flow(s,'7193')]).toEqual([100000000,333333,-100000000,166667]);
  expect([code(bare,'1662'),code(bare,'1664'),flow(bare,'8397'),flow(bare,'7193')]).toEqual([0,0,0,0]);
  expect(code(bare,'1120')-code(s,'1120')).toBe(500000);
  const line=(g:GameState,k:string)=>need(need(engine.statements(g,{scope:'consolidated'}).schedules).lines.find(l=>l.line===k)).amount;
  expect(line(s,'HI 5.d.(4)')).toBe(w.earned-x.cost);expect(line(bare,'HI 7.d')-line(s,'HI 7.d')).toBe(100000000);
  expect(line(s,'HC 11')-line(bare,'HC 11')).toBe(100000000+333333);
  // Gross, ceded and net, in the company's own view.
  const v=need(need(engine.businesses(s).cases[0]?.insurer).book).cover;
  expect(v.month).toEqual(grossAndNet([last(s)]));
  expect(v.month).toMatchObject({gross:{earned:w.earned},ceded:{earned:166667,claims:100000000},net:{earned:w.earned-166667}});
  expect(v.storms).toEqual([{month:m,label:'Reinsurer 2',claims:159000000,borne:100000000,kept:59000000,received:0,owed:100000000}]);
  expect(JSON.stringify(engine.businesses(s).cases[0])).not.toContain('180000000');
  engine.load(engine.save(s));
 });
 it('counts what reinsurers owe, and only what is kept, in the state’s formula',()=>{
  const s=fresh();
  sign(s,cover(s));storms={[month(s)]:[[180000000,120000000]]};play(s);
  const w=work(s),x=need(w.cession),p=b.standing(s).parts,force=w.force;
  expect(p.credit).toBeCloseTo(.05*w.due+.1*(100000000+333333),3);
  // $1,590,000 estimated, 35% of $1,800,000 paid: $630,000 is over the $500,000 kept, so $870,000 of what is reserved is the reinsurer's.
  expect(x.open).toBe(100000000-13000000);
  expect(p.reserves).toBeCloseTo(.2*(w.reserves[0]-87000000)+.3*w.reserves[1],3);
  expect(p.premiums).toBeCloseTo(.25*(.45*force-2000000)+.2*.55*force,3);
  // None of it is the company's own cash yet.
  const own=need(engine.businesses(s).cases[0]?.entity);
  expect(own.available).toBe(Math.max(0,own.cash-w.unearned-w.reserves[0]-w.reserves[1]));
 });
 it('lets the company cover more for its surplus, since what cover costs is not its own to carry',()=>{
  // Ten teams and $10,000,000: three times that, and the $20,000 of cover beside it.
  const zero=new Float64Array(c.chart.leaves.length);zero[c.chart.leafByCode.get('1120') as number]=1000000000;
  const s=fresh();
  sign(s,cover(s));play(s);
  const quote=(prior:ReturnType<typeof last>|undefined)=>quoteOf(c,{policy:{mode:'policy',review:true,margin:2,writing:{price:'standard',premium:1e12,utilization:1}},price:'standard',reason:'',seats:10,cost:0,kept:3100000000,renewals:0,balances:zero,prior});
  expect([quote(undefined),quote(last(s))].map(x=>[x.cause,x.ceiling])).toEqual([['its surplus',3000000000],['its surplus',3002000000]]);
 });
 it('comes to a storm in its last month and to none after it; the end is told, and nothing renews by itself in any mode',()=>{
  for(const mode of ['manual','policy','delegated'] as const){
   const s=fresh(),from=month(s);
   sign(s,b.policy(s,{mode}));play(s);
   expect(desk(s).cover).toBeUndefined();
   sign(s,cover(s));storms={[from+12]:[[90000000,90000000]],[from+13]:[[90000000,90000000]]};
   play(s,13);
   expect([need(work(s).cession).cover,work(s).cession?.borne]).toEqual([undefined,0]);
   const at=(m:number)=>need(desk(s).history.find(h=>h.month===m)).work?.cession;
   expect(at(from+12)).toMatchObject({cover:{from:from+1},borne:40000000,recoverable:40000000});
   expect(desk(s).cover).toBeUndefined();
   expect(s.businesses.events.filter(e=>e.message.includes('has ended')).map(e=>e.month)).toEqual([from+13]);
   expect(desk(s).history.filter(h=>h.order?.cover)).toHaveLength(1);
   // What it is still owed for the storm it covered comes in after its end.
   play(s,3);
   expect(work(s).cession?.collected).toBeGreaterThan(0);engine.load(engine.save(s));
  }
 },20000);
 it('without cover bears it all, which can stop the company',()=>{
  const [bare,held]=[false,true].map(x=>{const s=fresh();if(x)sign(s,cover(s,ask(s,50000000,2000000000)));storms={[month(s)]:[[1500000000,1500000000]]};play(s);return s;}) as [GameState,GameState];
  expect(b.standing(held).surplus-b.standing(bare).surplus).toBe(1450000000-Number(work(held).cession?.cost));
  expect([line(bare).status,line(held).status]).toEqual(['suspended','effective']);
  // Suspended, it may still sign: people are covered.
  expect(engine.submitDecisions(bare,cover(bare)).ok).toBe(true);twins(bare);
  expect(work(bare).cession?.cover).toBeDefined();
 });
});

describe('a reinsurer that fails (C2)',()=>{
 const doomed={...bankConfig,insurer:{...q,cover:{...q.cover,reinsurers:q.cover.reinsurers.map((r,i)=>({...r,default:i?r.default:3}))}}},x=marketBench(doomed);
 it('takes what it owed with it once, is told, and leaves its number behind',()=>{
  const s=x.writer(terms,500000000),old=(k:string)=>x.balance(child(s).ledger,k);
  // One chance in four a month that Reinsurer 1 fails.
  play(s,5);
  const from=month(s);
  x.sign(s,{insurer:{id:1,month:from,cover:need(x.engine.insurerCover(s,1,{retention:50000000,limit:100000000})[0])}});
  let failed=0;storms={};
  for(let i=0;i<12;i++)storms[from+i]=[[90000000,90000000]];
  while(!failed&&month(s)<from+30){
   const owed=work(s).cession,own=desk(s).cover;x.play(s);
   const w=work(s).cession;
   if(w?.failed){
    failed=month(s)-1;
    expect(w).toMatchObject({failed:[own?.reinsurer??1],lost:owed?.recoverable??0,cost:owed?.prepaid??0,recoverable:0,collected:0,prepaid:0});
    expect(w.cover).toBeUndefined();expect(old('1662')).toBe(0);
   }
   x.engine.load(x.engine.save(s));
  }
  expect(failed).toBeGreaterThan(from);expect(need(desk(s).history.at(-1)?.work?.cession).lost).toBeGreaterThan(0);
  expect(desk(s).failed).toEqual([1]);expect(desk(s).cover).toBeUndefined();
  expect(s.businesses.events.filter(e=>e.message.includes('Reinsurer 1 has failed'))).toHaveLength(1);
  expect(x.engine.insurerCover(s,1,{retention:50000000,limit:100000000}).map(o=>o.reinsurer)).toEqual([4,2,3]);
  play(s,3);
  expect(work(s).cession?.lost??0).toBe(0);expect(work(s).cession?.collected??0).toBe(0);
  // The next cover is with the one that took its place. A save that says the failed one signed it again, in every place alike, does not load.
  storms={};x.sign(s,{insurer:{id:1,month:month(s),cover:need(x.engine.insurerCover(s,1,{retention:50000000,limit:100000000})[1])}});x.play(s);
  expect(work(s).cession?.failed).toBeUndefined();x.engine.load(x.engine.save(s));
  const y=structuredClone(s),h=need(desk(y).history.at(-1));
  for(const z of [need(h.order?.cover),need(h.work?.cession?.cover),need(desk(y).cover)])z.reinsurer=1;
  expect(()=>x.engine.load(x.engine.save(y))).toThrow('Invalid insurer close');
 },20000);
 it('fails in no projection and in no given economy',()=>{
  const s=x.writer(terms,500000000);play(s,4);
  x.sign(s,{insurer:{id:1,month:month(s),cover:need(x.engine.insurerCover(s,1,{retention:50000000,limit:100000000})[0])}});
  const seen=x.engine.forecast(s,{months:24}).businesses.map(y=>y.find(z=>z.id===1)?.insurer?.work?.cession);
  expect(seen.some(y=>y?.failed||y?.lost)).toBe(false);
  expect(seen.slice(0,12).every(y=>y?.cover)).toBe(true);expect(seen.slice(12).some(y=>y?.cover)).toBe(false);
  x.engine.playAlong(s,consensusPath(need(s.macro).outlook),12);
  expect(desk(s).history.some(h=>h.work?.cession?.failed)).toBe(false);expect(desk(s).failed).toBeUndefined();
  x.engine.load(x.engine.save(s));
 });
});

describe('the player’s signature (C4, E6)',()=>{
 it('takes the terms a reinsurer asks and no others, once a year, in any mode, with the first quarter in hand',()=>{
  const s=fresh(),o=ask(s),ok=(x:InsurerCover,g=s)=>engine.submitDecisions(engine.load(engine.save(g)),cover(g,x)).ok;
  expect(ok(o)).toBe(true);
  for(const x of [{...o,premium:o.premium-1},{...o,premium:o.premium+1},{...o,reinsurer:4},{...o,reinsurer:1},{...o,limit:o.limit+1},{...o,basis:o.basis+1}])expect(ok(x)).toBe(false);
  // The first quarter of the dearest layer it can pay for, and of one a quarter larger.
  const cash=code(s,'1120'),paid=(limit:number)=>ask(s,50000000,limit),most=200*cash;
  expect(depositOf(paid(most))).toBe(cash);
  expect([ok(paid(most)),ok(paid(1.01*most))]).toEqual([true,false]);
  sign(s,cover(s));
  expect(b.allowed(s,cover(s))).toBe(false);
  play(s,11);
  expect(ok(ask(s))).toBe(false);
  play(s);
  expect(ok(ask(s))).toBe(true);
  sign(s,cover(s));twins(s);
  expect(need(work(s).cession)).toMatchObject({cover:{from:month(s)-1}});
  // Two years side by side, no gap between them.
  expect(desk(s).history.slice(-13).every(h=>h.work?.cession?.cover)).toBe(true);
 });
 it('is asked of the player by no mode, and is not to be had before there is a market or after the last policy',()=>{
  const plain=b.engine.load(b.engine.save(b.open()));
  expect(desk(plain).book).toBeDefined();
  const s=fresh();
  sign(s,{modes:{staffing:'delegated'}});play(s,3);
  expect(desk(s).history.some(h=>h.work?.cession)).toBe(false);
  sign(s,b.act(s,'runoff'));play(s);
  // People are covered for a year yet: cover may still be bought for them, and what is unused goes with the last of them.
  const from=month(s);
  sign(s,cover(s));twins(s);
  while(work(s).force)play(s);
  const at=(m:number)=>need(desk(s).history.find(h=>h.month===m)?.work);
  const end=month(s)-1;
  expect(end-from).toBeLessThan(12);
  expect(at(end).cession?.cover).toBeUndefined();expect(at(end).cession?.cost).toBe(at(end-1).cession?.prepaid);
  expect(desk(s).cover).toBeUndefined();
  expect(b.allowed(s,cover(s,{...layer}))).toBe(false);
  twins(s,2);
 },20000);
 const others:Record<string,(s:GameState)=>DecisionPatch>={
  runoff:s=>b.act(s,'runoff'),convert:s=>({business:{id:1,month:month(s),action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}}),
  capitalize:s=>b.fund(s,'capitalize',100000000,1),advance:s=>b.fund(s,'advance',50000000,1),distribute:s=>b.fund(s,'distribute',1000,1),policy:s=>b.policy(s,{margin:3}),staffing:()=>({modes:{staffing:'delegated'}}),
 };
 it.each(Object.keys(others))('stands beside another order of the month in either turn, and an end signed after it takes nothing from it: %s',name=>{
  const other=need(others[name]);
  for(const turn of [0,1]){
   const s=fresh(),pair=turn?[other,cover]:[cover,other],ok=pair.map(o=>engine.submitDecisions(s,o(s)).ok);
   // One instruction a month; nothing is asked of a company once its end is signed.
   // 2026-12-25, Stage 34 (U4): what is signed is what settles. It has kept no earnings, so its dividend is refused beside the cover or without it; until then it was accepted, and refused at 11a.
   const second=name==='policy'||name==='distribute'&&!turn?false:!turn||!['runoff','convert'].includes(name);
   expect([name,turn,...ok]).toEqual([name,turn,name!=='distribute'||!turn,second]);
   const signed=turn?second:true;
   storms={[month(s)]:[[90000000,90000000]]};
   twins(s,2);
   expect([name,turn,!!desk(s).cover]).toEqual([name,turn,signed]);
   if(signed)expect(work(s).cession?.recoverable).toBe(40000000);
  }
 },20000);
 it('previews on copies what a layer costs, and what the reinsurers ask changes nothing',()=>{
  const s=fresh(),before=engine.hash(s),r=engine.previewInsurer(s,need(cover(s).insurer),{months:3});
  const end=need(need(need(r.forecast).businesses.at(-1)).find(x=>x.id===1)?.insurer);
  expect(end.work?.cession).toMatchObject({cost:166667,prepaid:0});
  expect(need(r.baseline).businesses.at(-1)?.find(x=>x.id===1)?.insurer?.work?.cession).toBeUndefined();
  expect(engine.hash(s)).toBe(before);
 });
});

describe('saves with cover (E8)',()=>{
 let full:Uint8Array;
 beforeAll(()=>{
  const s=fresh(),m=month(s);
  sign(s,cover(s));storms={[m]:[[180000000,120000000]],[m+2]:[[90000000,90000000],[20000000,20000000]]};
  play(s,5);full=engine.save(s);
 },30000);
 const X=(s:GameState,back=1)=>need(desk(s).history.at(-back)?.work?.cession),storm=(s:GameState)=>need(desk(s).book?.accidents.find(a=>a.cover)),order=(s:GameState)=>need(desk(s).history.find(h=>h.order?.cover)?.order?.cover);
 it('plays on alike from a save and from a packet with recoveries open',()=>{twins(engine.load(full),4);});
 it('refuses each figure altered by itself, in the last month and in an earlier one',()=>{
  const changes:((s:GameState)=>void)[]=[
   ...(['cost','paid','prepaid','payable','borne','lost','collected','recoverable','open'] as const).flatMap(k=>[1,3].map(back=>(s:GameState)=>{X(s,back)[k]++;})),
   ...(['reinsurer','retention','limit','premium','basis','from'] as const).flatMap(k=>[(s:GameState)=>{need(desk(s).cover)[k]++;},(s:GameState)=>{need(X(s).cover)[k]++;}]),
   ...(['reinsurer','premium','basis','limit','retention'] as const).map(k=>(s:GameState)=>{order(s)[k]++;}),
   ...(['reinsurer','retention','limit','received'] as const).map(k=>(s:GameState)=>{need(storm(s).cover)[k]++;}),
   s=>{delete desk(s).cover;},s=>{delete X(s).cover;},s=>{delete storm(s).cover;},s=>{delete storm(s).storm;},s=>{storm(s).ultimate+=1000;},s=>{desk(s).failed=[1];},s=>{X(s).failed=[2];},s=>{X(s).failed=[];},
   s=>{delete last(s).work?.cession;},s=>{need(need(desk(s).history.findLast(h=>h.work?.storms)?.work).storms)[0]=[90000000,90000001];},s=>{delete need(desk(s).history.findLast(h=>h.work?.storms)?.work).storms;},
   s=>{delete need(desk(s).history.find(h=>h.order?.cover)).order;},
  ];
  const base=engine.load(full);
  for(const f of changes){const s=structuredClone(base);f(s);if(!invalidInsurers(c,s,false,false))expect(()=>engine.load(engine.save(s)),f.toString()).toThrow();}
  expect(invalidInsurers(c,structuredClone(base),false,false)).toBe(false);
 },20000);
 it('refuses other terms told alike in every place they stand: a limit nobody signed, a price for another premium',()=>{
  const every=(s:GameState,k:'limit'|'basis',signed:boolean)=>{for(const x of [desk(s).cover,...desk(s).history.map(h=>h.work?.cession?.cover),...(signed?[order(s)]:[])])if(x)x[k]++;};
  const base=engine.load(full),bad=(k:'limit'|'basis',signed:boolean,packet:boolean)=>{const s=structuredClone(base);every(s,k,signed);return invalidInsurers(c,s,packet,false);};
  expect(work(base).cession?.payable).toBe(0);
  expect([bad('limit',false,true),bad('basis',true,true),bad('basis',true,false)]).toEqual([true,true,true]);
  expect([invalidInsurers(c,base,true,false),invalidInsurers(c,base,false,false)]).toEqual([false,false]);
 });
 it('refuses a signed cover nobody offers, before it is ever played',()=>{
  const s=fresh();
  sign(s,cover(s));engine.load(engine.save(s));
  for(const k of ['premium','basis','limit','reinsurer'] as const){const x=structuredClone(s);need(need(desk(x).pending).cover)[k]++;expect(()=>engine.load(engine.save(x))).toThrow('nobody offers');}
 });
 it('gives the worker what it needs once the storms are years old',()=>{
  const s=engine.load(full);play(s,26);
  expect(desk(s).book?.accidents.some(a=>a.cover)).toBe(false);twins(s);
 },20000);
});
