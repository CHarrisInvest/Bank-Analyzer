import {describe,expect,it} from 'vitest';
import {bankConfig,insurerConfig as q,type InsurerPolicy} from '@denovo/config';
import type {GameState} from '../src/index';
import {child,desk,last,line,terms} from '../bin/insurer';
import {marketBench,need,work} from '../bin/insurer-market';
import type {Close} from '../src/businesses/insurer';
import {money,priceOf,quoteOf,ratios} from '../src/businesses/insurer-policies';

const b=marketBench(),{engine,play,sign,c}=b;
const begun=engine.save((()=>{const s=b.writer();play(s,2);return s;})()),fresh=()=>engine.load(begun);
const grown=engine.save((()=>{const s=fresh();play(s,15);return s;})()),old=()=>engine.load(grown);
const code=(s:GameState,k:string)=>b.balance(child(s).ledger,k),two=(xs:readonly number[])=>Number(xs[0])+Number(xs[1]);
const flow=(s:GameState,k:string)=>Number(child(s).ledger.periods.at(-1)?.activity[c.chart.leafByCode.get(k) as number]);

describe('a month on the company’s books (B1, B2)',()=>{
 it('books its first policies as a hand sum has them: premium, commission, tax, the first claims, and its people',()=>{
  const s=fresh();
  while(!work(s).won)play(s);
  const w=work(s),h=last(s),won=w.won,before=Number(child(s).ledger.periods.at(-2)?.closing[c.chart.leafByCode.get('1120') as number]);
  expect(w).toMatchObject({renewed:0,placed:0,cancelled:0,refunds:[0,0],written:won,force:won,developed:[0,0]});
  expect(w.earned).toBe(Math.round(won/12));expect(w.unearned).toBe(won-Math.round(won/12));
  // Agents keep 14% of what they still have to send, and 2% goes to the state at once.
  expect(w.commission).toBe(Math.round(won*.14));expect(w.tax).toBe(Math.round(won*.02));expect(w.due).toBe(won-Math.round(won*.14));
  expect(code(s,'1660')).toBe(w.due);expect(code(s,'2380')).toBe(-w.unearned);expect(code(s,'2382')).toBe(-two(w.reserves));
  expect([flow(s,'7192'),flow(s,'8396'),flow(s,'8398')]).toEqual([-w.earned,two(w.incurred),w.commission+w.tax]);
  // No premium has come in yet: tax, the claims already settled and the office are paid out of capital.
  expect(code(s,'1120')).toBe(before-w.tax-two(w.paid)-h.cost);
  play(s);
  const next=work(s);
  expect(code(s,'1120')).toBe(before-w.tax-two(w.paid)-h.cost+w.due-next.tax-two(next.refunds)+Math.round(next.refunds[0]*.14)-two(next.paid)-last(s).cost);
 });
 it('settles commission, tax and refunds with outside agents, the group’s agency and its partner as a hand sum has them',()=>{
  // $1,000 through outside agents at 14%, $500 through the group's agency for $70, of which its partner takes 40%. $30 and $10 given back; $4.20 of the outside commission comes back with it, and 20 cents of the agency's, 12 of them its own. 10 cents of last month's bill are disputed.
  const bill={gross:7000,billed:4200,immediate:3360,claim:840,collected:790,reversal:10,clawback:20,returned:12};
  expect(money(c,{sold:100000,placed:50000,refunds:[3000,1000],bill})).toEqual({commission:14000-420+7000-10-20,tax:2920,due:100000-14000+50000-840,group:{commission:4200-10-12,claim:840},cash:10-3360-2800+420+20-2920-4000});
 });
 it('rolls premium and reserves from month to month, and every month’s claims to what they came to',()=>{
  const s=old(),rows=desk(s).history.flatMap(h=>h.work?[h.work]:[]);
  rows.forEach((w,i)=>{
   const p=rows[i-1];
   if(!p)return;
   expect(w.unearned).toBe(p.unearned+w.written-two(w.refunds)-w.earned);
   for(const k of [0,1] as const)expect(w.reserves[k]).toBe(p.reserves[k]+w.incurred[k]+w.developed[k]-w.paid[k]);
  });
  // The reserves are those of the months still open, each at its own latest estimate.
  const seen=need(engine.businesses(s).cases[0]?.insurer?.book),of=(l:string)=>seen.claims.filter(a=>a.line===l).reduce((n,a)=>n+a.reserve,0);
  expect([of('property'),of('casualty')]).toEqual(need(rows.at(-1)).reserves);
  expect(rows.some(w=>w.developed[1]>0)||rows.some(w=>w.developed[1]<0)).toBe(true);
  // Property is settled in a year: no month older than that is open.
  expect(Math.min(...seen.claims.filter(a=>a.line==='property').map(a=>a.month))).toBeGreaterThan(s.meta.monthIndex-13);
  expect(JSON.stringify(seen)).not.toContain('ultimate');expect(JSON.stringify(engine.businesses(s).cases[0])).not.toContain('"luck"');
 });
 it('counts every policy once: those there were, less those that ended or gave up, and those that came or stayed on',()=>{
  const s=old();
  for(let i=0;i<4;i++){
   const {outside}=need(desk(s).book),m=s.meta.monthIndex,was=work(s),ended=outside.filter(o=>o.month===m-12),premium=ended.reduce((n,o)=>n+o.premium,0),base=ended.reduce((n,o)=>n+o.base,0);
   play(s);
   const w=work(s);
   expect(premium).toBeGreaterThan(0);
   expect(w.force).toBe(was.force-premium-w.cancelled-w.moved+w.written);
   // In policies: 0.2% of those with time to run give up, and what was sold came at the price of the day.
   const sold=(w.renewed+w.won)/bankConfig.service.pricing[w.price];
   expect(last(s).stock).toBeCloseTo(((was.base-base)*.998+sold)/200000,2);
   // 89 of a hundred stay at standard rates, 85 a tenth dearer, and all of them had room.
   expect(w.renewed/bankConfig.service.pricing[w.price]/base).toBeCloseTo(w.price==='premium'?.85:.89,6);
   expect(w.renewed).toBeLessThan(w.room);
  }
 });
 it('gives its ratios from posted cents, and pays its people, systems and agents’ share with nobody covered',()=>{
  const s=old(),x=need(engine.businesses(s).cases[0]?.insurer?.book).year,periods=child(s).ledger.periods.slice(-12),total=(k:string)=>periods.reduce((n,p)=>n+Number(p.activity[c.chart.leafByCode.get(k) as number]),0);
  const earned=-total('7192');
  expect(x.earned).toBe(earned);
  expect(x.loss).toBeCloseTo(total('8396')/earned,12);
  expect(x.expense).toBeCloseTo((total('8398')+total('8110')+total('8390'))/earned,12);
  expect(x.combined).toBeCloseTo(need(x.loss)+need(x.expense),12);
  // A company told to write nothing costs what it did, and has no ratio.
  const idle=b.writer(terms,0,{premium:0});
  play(idle,3);
  expect(last(idle).cost).toBe(14730000);
  expect(work(idle)).toMatchObject({offered:0,force:0,earned:0,commission:0,tax:0,due:0,cause:'Nothing may be written'});
  expect(ratios(desk(idle).history)).toEqual({earned:0,loss:null,expense:null,combined:null,policies:null});
 });
 it('weighs its premium and reserves in the state’s formula, and holds what is its policyholders’ apart from what it may pay out',()=>{
  const s=old(),w=work(s),x=b.standing(s);
  const premiums=.25*.45*w.force+.2*.55*w.force,reserves=.2*w.reserves[0]+.3*w.reserves[1];
  expect(x.parts.premiums).toBeCloseTo(premiums,2);expect(x.parts.reserves).toBeCloseTo(reserves,2);expect(x.parts.credit).toBeCloseTo(.05*w.due,4);
  expect(x.total).toBeCloseTo(Math.sqrt(premiums**2+reserves**2+(.05*w.due)**2+(.003*code(s,'1120'))**2),2);
  const own=need(engine.businesses(s).cases[0]?.entity);
  expect(own.available).toBe(Math.max(0,own.cash-w.unearned-two(w.reserves)));
 });
});

describe('how much it may cover (B5)',()=>{
 const zero=new Float64Array(c.chart.leaves.length),at=(surplus:number)=>{const x=zero.slice();x[c.chart.leafByCode.get('1120') as number]=surplus;return x;};
 const house:InsurerPolicy={mode:'manual',review:true,margin:2,writing:{price:'standard',premium:1e12,utilization:1}};
 const quote=(o:Partial<Parameters<typeof quoteOf>[1]>)=>quoteOf(c,{policy:house,price:'standard',reason:'',seats:1,cost:0,kept:0,renewals:0,balances:at(2e9),prior:undefined,...o});
 it('stops at the hours of its teams, under a rule at three times its surplus, and at the player’s bound, whichever is least',()=>{
  // One team, 5,000 policies of $2,000.
  expect(quote({})).toEqual({price:'standard',cause:'its teams',ceiling:1e9,room:1e9,agency:1e9});
  expect(quote({price:'premium'}).ceiling).toBe(1.1e9);
  expect(quote({policy:{...house,writing:{...need(house.writing),utilization:.5}},kept:4e8,renewals:3e7})).toMatchObject({ceiling:5e8,room:1e8,agency:7e7});
  // Ten teams: $20,000,000 of surplus carries $60,000,000, if the state's formula lets it.
  expect(quote({seats:10,policy:{...house,mode:'policy'}})).toMatchObject({cause:'its surplus',ceiling:6e9});
  expect(quote({policy:{...house,writing:{...need(house.writing),premium:123456}}})).toMatchObject({cause:'the player’s bound',ceiling:123456});
  expect(quote({kept:2e9})).toMatchObject({room:0,agency:0});
  expect(quote({reason:'suspended'})).toMatchObject({cause:'suspended',room:0});
 });
 it('stops at the last cent whose commission and tax leave the required minimum',()=>{
  // $6,000,000 of surplus and $147,300 of costs leave $852,700 over the minimum: 16 cents of each dollar written come out of it.
  const most=Math.floor(85270000/.16+1e-6),x=quote({balances:at(6e8),cost:14730000});
  expect(x.cause).toBe('the capital its state requires');expect(Math.abs(x.ceiling-most)).toBeLessThanOrEqual(1);
  expect(6e8-14730000-.16*x.ceiling).toBeGreaterThanOrEqual(5e8);expect(6e8-14730000-.16*(x.ceiling+1)).toBeLessThan(5e8);
  // One that cannot carry what it covers takes nobody new.
  expect(quote({balances:at(5e8),cost:1,kept:1000})).toMatchObject({ceiling:1000,room:0});
  // Its own policies come first in the sum: only what is new costs commission.
  expect(quote({balances:at(6e8),cost:14730000,kept:1e8}).ceiling-1e8).toBeGreaterThanOrEqual(most-1);
 });
 it('lets a department head go no further than twice the authorized level',()=>{
  // Twelve teams and $25,000,000: the formula asks half of 22.25% of premium, twice of that the head keeps.
  const wide={seats:12,balances:at(2.5e9)},head=quote({...wide,policy:{...house,mode:'delegated'}}),own=quote({...wide,policy:{...house,mode:'policy'}});
  expect(own).toMatchObject({cause:'its surplus',ceiling:7.5e9});
  expect(head.cause).toBe('the capital its state requires');
  // 2 × ½ × √((0.2225 P)² + (0.003 × 2.5e9)²) = 2.5e9 − 0.16 P
  const P=head.ceiling;
  expect(Math.abs(Math.sqrt((.2225*P)**2+(.003*2.5e9)**2)-(2.5e9-.16*P))).toBeLessThan(5);
 });
 it('lets customers wait a month when it is full, then turns them away, and says so once',()=>{
  const s=fresh();
  sign(s,b.bounds(s,{utilization:.03}));play(s,4);
  const w=work(s),p=need(desk(s).history.at(-2)?.work);
  expect(w.cause).toBe('its teams');expect(w.ceiling).toBe(30000000);expect(w.force).toBeLessThanOrEqual(30000000);
  expect(w.won).toBe(Math.min(w.room-w.renewed,p.waiting+w.offered));
  expect(w.refused).toBe(p.waiting-Math.min(p.waiting,w.room-w.renewed));expect(w.waiting).toBeGreaterThan(0);expect(w.refused).toBeGreaterThan(0);
  expect(last(s).queue).toBeCloseTo(w.waiting/200000,9);expect(last(s).stock).toBeCloseTo(w.base/200000,9);
  const told=s.businesses.events.filter(e=>e.message.includes('wait a month'));
  expect(told.length).toBeGreaterThan(0);expect(told.length).toBeLessThan(4);
  // The last who waited are not asked again once it closes to new policies.
  sign(s,b.policy(s,{review:false,mode:'manual'}));play(s);
  expect(work(s)).toMatchObject({offered:0,won:0,waiting:0,refused:w.waiting});
  expect(line(s).status).toBe('suspended');engine.load(engine.save(s));
 });
 it('sells more at a discount and less at a premium, for the same claims',()=>{
  const by=(['discount','standard','premium'] as const).map(price=>{const s=fresh();sign(s,b.bounds(s,{price},{mode:'manual'}));play(s,2);return work(s);}),[low,mid,high]=by.map(w=>w.offered);
  // 1.4 times the customers at nine tenths of the price, and 0.6 at eleven tenths.
  expect(Number(low)/Number(mid)).toBeCloseTo(1.26,2);expect(Number(high)/Number(mid)).toBeCloseTo(.66,2);
  for(const [i,f] of [.9,1,1.1].entries())expect(need(by[i]).force/need(by[i]).base).toBeCloseTo(f,6);
 });
});

describe('who decides (E6)',()=>{
 const rows=(n:number,cost:number):Close[]=>Array.from({length:n},()=>({cost:9e9,work:{earned:100000,incurred:[cost,0],developed:[0,0],commission:14000,tax:2000}}) as unknown as Close);
 const price=(mode:InsurerPolicy['mode'],n:number,cost:number,own:'discount'|'standard'|'premium'='standard')=>priceOf(c,{mode,review:true,margin:2,writing:{price:own,premium:1,utilization:1}},rows(n,cost));
 it('leaves the player’s price alone by hand; a policy raises it a step, a department head as far as it goes, after a year of policies that cost too much',()=>{
  // Claims of 74,000 and 16,000 of selling take 90% of premium; people and systems, dear as they are here, do not count.
  expect([price('policy',12,74000),price('policy',12,74001),price('policy',11,99000)]).toEqual(['standard','premium','standard']);
  expect([price('manual',12,99000),price('delegated',12,74001),price('policy',12,99000,'discount'),price('delegated',12,84000,'discount'),price('delegated',12,84001,'discount')]).toEqual(['standard','premium','standard','standard','premium']);
  expect(price('delegated',12,10,'standard')).toBe('standard');expect(price('policy',12,99000,'premium')).toBe('premium');
 });
 it('says in the change list what moved the price, inside the player’s bounds in every mode',()=>{
  const bad=(mode:InsurerPolicy['mode'])=>{
   const s=old();
   for(const h of desk(s).history.slice(-12,-2))if(h.work)h.work.incurred=[h.work.earned,0];
   sign(s,b.bounds(s,{price:'discount',premium:work(s).force},{mode}));play(s);
   return s;
  };
  const [own,rule,head]=(['manual','policy','delegated'] as const).map(bad).map(s=>({w:work(s),told:s.changes.findLast(x=>x.control==='business.insurer.1')}));
  expect([need(own).w.price,need(rule).w.price,need(head).w.price]).toEqual(['discount','standard','premium']);
  expect(need(own).told).toMatchObject({mode:'manual'});expect(need(own).told?.to).not.toContain('raised');
  expect(need(head).told).toMatchObject({mode:'delegated'});expect(need(head).told?.to).toContain('raised because claims and commissions take too much');
  for(const x of [own,rule,head])expect(need(x).w.ceiling).toBeLessThanOrEqual(need(x).w.force+need(x).w.room+1e9);
  expect(need(rule).told?.to).toContain('held by the player’s bound');
 });
 it('signs no launch, capital, dividend, appointment or exit in any mode',()=>{
  for(const mode of ['policy','delegated'] as const){
   const s=fresh();
   sign(s,b.policy(s,{mode}));play(s);
   const before=JSON.stringify([s.businesses.cases,child(s).history.map(h=>h.order),desk(s).appointment??null]);
   play(s,3);
   expect(JSON.stringify([s.businesses.cases,child(s).history.slice(0,-3).map(h=>h.order),desk(s).appointment??null])).toBe(before);
   expect(child(s).history.slice(-3).map(h=>h.order)).toEqual([null,null,null]);
  }
 });
});

describe('when it can no longer pay (A3, B2)',()=>{
 it('pays claims before people; what it cannot pay is told and is its state’s to settle, unless the parent has paid in before that close',()=>{
  // A company that needs only $200,000 of surplus, so that its people can use up its money.
  const x=marketBench({...bankConfig,insurer:{...q,license:{...q.license,surplus:20000000}}}),s=x.open(terms,160000000);
  x.sign(s,x.bounds(s,{},{mode:'manual'}));
  x.play(s);
  let n=0,before=x.engine.save(s);
  while(!last(s).unpaid&&n++<70){const now=x.engine.save(s);x.play(s);if(desk(s).seized===last(s).month)before=now;}
  const w=work(s),h=last(s);
  // The month’s claims are paid whole, and its people and systems with what is left.
  expect(w.late).toBe(0);expect(two(w.paid)).toBeGreaterThan(0);expect(h.paid).toBeLessThan(h.cost);expect(h.unpaid).toBe(h.cost-h.paid);
  expect(line(s).status).not.toBe('effective');
  expect(b.balance(child(s).ledger,'1120')).toBeGreaterThanOrEqual(0);
  x.engine.load(x.engine.save(s));
  // Its state stepped in some months before the money ran out.
  expect(need(desk(s).seized)).toBeLessThan(last(s).month);expect(x.allowed(s,x.fund(s,'capitalize',400000000))).toBe(false);
  x.play(s);x.engine.load(x.engine.save(s));
  // The month after, all it owes goes where all it has goes.
  expect(last(s).estate).toBe(w.due-w.unearned-two(w.reserves)-h.unpaid);expect(desk(s).completed).toBe(last(s).month);
  const y=x.engine.load(before);
  x.sign(y,x.fund(y,'capitalize',400000000));x.play(y,2);
  expect(desk(y).seized).toBeUndefined();expect(work(y).late).toBe(0);expect(last(y).unpaid).toBe(0);
  x.engine.load(x.engine.save(y));
 });
});
