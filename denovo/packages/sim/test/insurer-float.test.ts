import fc from 'fast-check';
import {beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import {bankConfig,insurerConfig as q,type InsurerInvestments} from '@denovo/config';
import type {DecisionPatch,GameState} from '../src/index';
import {consolidatedCapital} from '../src/corporate/capital';
import {consolidatedClose,parentCatalog} from '../src/corporate/books';
import {consensusPath} from '../src/macro/outlook';
import {child,desk,last,line,terms} from '../bin/insurer';
import {agencyDesk,marketBench,need,work} from '../bin/insurer-market';
import {bulletPrice} from '../src/bank/securities-book';
import {invalidInsurers} from '../src/businesses/insurer';
import {insurerBonds,surplusOf} from '../src/businesses/insurer-capital';
import type {Pair} from '../src/businesses/insurer-book';
import {bondMarket,buy,comingDue,floatOf,investing,sell,trade,valueOf,yieldsOf,type Bond} from '../src/businesses/insurer-float';
import {unpack} from '../src/businesses/profit';
import {deskCash} from '../src/businesses/service';

let storms:Record<number,Pair[]>={};
vi.mock('../src/businesses/insurer-catastrophe',()=>({stormsOf:(_p:unknown,_s:unknown,_d:unknown,month:number,draws:boolean)=>draws?storms[month]??[]:[]}));
beforeEach(()=>{storms={};});

const b=marketBench(),{engine,play,sign,c}=b,month=(s:GameState)=>s.meta.monthIndex;
const flat=(y:number)=>yieldsOf(c,[3,12,24,60],{curve:[y,y,y,y]});
const G=(due:number,par:number,rate=.04):Bond=>({kind:'government',due,par,rate}),O=(due:number,par:number,rate=.051):Bond=>({kind:'other',due,par,rate});

describe('bonds, by hand (C3)',()=>{
 it('yields what its classes do: the Treasury’s curve, and companies’ 1.1 points over it while credit is at rest',()=>{
  const y=yieldsOf(c,[3,12,24,60],{curve:[.03,.035,.041,.05]});
  expect([y('government',12),y('government',18),y('government',36)].map(x=>Number(x.toFixed(12)))).toEqual([.035,.038,.044]);
  expect([12,18,36].map(n=>Number((y('other',n)-y('government',n)).toFixed(12)))).toEqual([.011,.011,.011]);
  const rates={fedFunds:.04,iorb:.04,sofr:.04,prime:.07,mortgage30y:.06,curveMonths:[3,12,24,60,120],curveYields:[.03,.035,.041,.05,.06],creditSpread:.02};
  // It keeps the curve as far as its bonds reach, and no further.
  expect(bondMarket(c,rates)).toEqual({curve:[.03,.035,.041,.05],credit:.02});
 });
 it('pays a twelfth of a year’s coupon on what was held as the month opened, and is repaid at par when due',()=>{
  const x=comingDue([G(9,10000000),O(9,5000000),G(20,10000000)],9);
  expect(x).toEqual({coupons:[66666,21250],matured:15000000,bonds:[G(20,10000000)]});
 });
 it('is worth less when rates rise and more when they fall, as a sum worked elsewhere has it',()=>{
  // $100,000 of the Treasury at 4% with 23 months to run and $50,000 of companies' at 5.1% with 11, at two points more and two less.
  const xs=[G(33,10000000),O(21,5000000)];
  expect(valueOf(flat(.06),xs,10)).toEqual([9638739,4911506]);
  expect(valueOf(flat(.02),xs,10)).toEqual([10375772,5090262]);
  expect(valueOf(flat(.04),xs,10)).toEqual([10000000,5000000]);
 });
 it('buys whole lots at par at the yield of the day, companies’ bonds up to their share of all of them',()=>{
  const terms={other:.4,months:24};
  expect(buy(c,[],10,flat(.04),terms,25999999)).toEqual({bonds:[G(34,15000000),{...O(34,10000000),rate:.04+.011}],bought:[15000000,10000000]});
  // It holds $80,000 of companies' already: $120,000 of $300,000 may be, so four of the ten lots are.
  expect(buy(c,[O(20,8000000),G(20,12000000)],10,flat(.04),terms,10000000).bought).toEqual([6000000,4000000]);
  expect(buy(c,[O(20,8000000)],10,flat(.04),terms,10000000).bought).toEqual([10000000,0]);
  expect(buy(c,[],10,flat(.04),terms,999999)).toEqual({bonds:[],bought:[0,0]});
  expect(buy(c,[],10,flat(.04),{other:1,months:12},1000000).bought).toEqual([0,1000000]);
 });
 it('sells what comes due first, no more than the cash it needs, and takes the loss on that alone',()=>{
  // $60,000 is needed two points higher: all of the $50,000 of the Treasury's brings $49,110.25, and $11,085.96 of companies' the rest.
  const x=sell([O(21,5000000),G(33,10000000),G(21,5000000)],10,flat(.06),{cash:6000000});
  expect(x).toEqual({bonds:[O(21,3891404),G(33,10000000)],sold:[6108596,6000000]});
  expect(sell([G(21,100),G(22,100)],10,flat(.04),{par:150}).bonds).toEqual([G(22,50)]);
  expect(sell([G(21,100)],10,flat(.06),{cash:1e9})).toEqual({bonds:[],sold:[100,98]});
  expect(sell([G(21,100)],10,flat(.06),{cash:0})).toEqual({bonds:[G(21,100)],sold:[0,0]});
 });
 it('brings the cash asked for, or all there is, whatever the bonds and the market',()=>{
  const bond=fc.record({kind:fc.constantFrom('government' as const,'other' as const),due:fc.integer({min:11,max:46}),par:fc.integer({min:1,max:1e10}),rate:fc.double({min:0,max:.15,noNaN:true})});
  fc.assert(fc.property(fc.array(bond,{maxLength:8}),fc.double({min:0,max:.15,noNaN:true}),fc.integer({min:1,max:2e10}),(xs,at,cash)=>{
   const y=flat(at),x=sell(xs,10,y,{cash}),all=valueOf(y,xs,10),[par,got]=x.sold;
   expect(par+x.bonds.reduce((n,z)=>n+z.par,0)).toBe(xs.reduce((n,z)=>n+z.par,0));
   if(got<cash){expect(x.bonds).toEqual([]);expect(got).toBe(all[0]+all[1]);}
   // Never more than the last cent of par asks.
   else expect(got-cash).toBeLessThanOrEqual(2);
  }));
 });
 it('invests its share of what it holds for policyholders, less what is owed to it, and lets the rest run off',()=>{
  expect(floatOf({unearned:900,reserves:[200,300],due:350,recoverable:50})).toBe(1000);expect(floatOf({unearned:1,reserves:[0,0],due:5,recoverable:0})).toBe(0);
  const own:InsurerInvestments={share:.5,other:0,months:12},at=(o:Partial<Parameters<typeof trade>[4]>)=>trade(c,[G(20,30000000)],10,flat(.04),{own,terms:own,changed:false,over:false,closing:false,float:100000000,spare:1e9,...o});
  expect(at({}).bought).toEqual([20000000,0]);
  expect(at({spare:13999999}).bought).toEqual([13000000,0]);expect(at({spare:-1}).bought).toEqual([0,0]);
  // Less to hold: nothing is sold until an instruction says so, and then only what is over.
  expect(at({float:40000000})).toEqual({bonds:[G(20,30000000)],bought:[0,0],sold:[0,0]});
  expect(at({float:40000000,changed:true})).toEqual({bonds:[G(20,20000000)],bought:[0,0],sold:[10000000,10000000]});
  expect(at({own:undefined,terms:undefined,changed:true}).bonds).toEqual([]);
  expect(at({closing:true}).bought).toEqual([0,0]);expect(at({over:true,closing:true}).bonds).toEqual([]);
 });
 it('buys less by itself while its state would ask for a plan, and never more than the player allows',()=>{
  const invest={share:.8,other:.5,months:24},of=(mode:'manual'|'policy'|'delegated',warned:boolean)=>investing({mode,review:true,margin:2,invest},warned);
  expect((['manual','policy','delegated'] as const).map(m=>of(m,true))).toEqual([invest,{...invest,other:0},{...invest,share:0}]);
  expect((['manual','policy','delegated'] as const).map(m=>of(m,false))).toEqual([invest,invest,invest]);
  expect(investing({mode:'delegated',review:true,margin:2},false)).toBeUndefined();
 });
});

const code=(s:GameState,k:string)=>b.balance(child(s).ledger,k),flow=(s:GameState,k:string)=>Number(child(s).ledger.periods.at(-1)?.activity[c.chart.leafByCode.get(k) as number]);
const put={share:.8,other:.5,months:24},invest=(s:GameState,x:Partial<InsurerInvestments>={}):DecisionPatch=>b.policy(s,{invest:{...put,...x}});
let kept:Uint8Array,bare:Uint8Array;
beforeAll(()=>{const s=b.writer(terms,500000000);sign(s,b.fund(s,'capitalize',500000000));play(s,5);bare=engine.save(s);sign(s,invest(s));play(s,6);kept=engine.save(s);},60000);
const fresh=()=>engine.load(kept),two=(x:Pair)=>x[0]+x[1];
function twins(s:GameState,months=1){
 const copy=engine.load(engine.save(s)),before=engine.hash(s);
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(engine.forecast(s,{months:2}));
 expect(engine.hash(s)).toBe(before);
 play(s,months);play(copy,months);
 expect(engine.hash(copy)).toBe(engine.hash(s));
}
/** The consensus, with every Treasury yield this much higher from its first month. */
function higher(s:GameState,by:number){
 const path=consensusPath(need(s.macro).outlook),values=path.values.slice(),{layout}=need(c.macro),width=values.length/path.months;
 for(let m=0;m<path.months;m++)for(const i of layout.yieldAt)values[m*width+i]=Number(values[m*width+i])+by;
 return {...path,values};
}

describe('the float in the company’s own books (C3)',()=>{
 it('earns the coupons of the bonds it holds, in cash, and nothing on its cash',()=>{
  const s=fresh();
  for(let i=0;i<3;i++){
   const held=need(desk(s).book).ladder,cash=code(s,'1120');
   play(s);
   // Independent of the engine's own sum: each bond's par by its rate, a twelfth, to the cent.
   const due=(kind:string)=>held.filter(x=>x.kind===kind).reduce((n,x)=>n+Math.round(x.par*x.rate/12),0),w=work(s),f=need(w.float);
   expect([-flow(s,'4221'),-flow(s,'4226')]).toEqual([due('government'),due('other')]);
   expect(f.coupons).toEqual([due('government'),due('other')]);
   const p=need(child(s).ledger.periods.at(-1)),income=engine.statements(s,{scope:'consolidated'});
   expect(flow(s,'4210')).toBe(0);expect(p.period).toBe(month(s)-1);expect(income.balance.totalAssets).toBeGreaterThan(0);
   // Its cash moves by what came in and went out, and by no other figure.
   const was=need(desk(s).history.at(-2)?.work);
   expect(code(s,'1120')).toBe(cash+two(f.coupons)-two(f.bought)+was.due-w.tax-two(w.refunds)+Math.round(w.refunds[0]*.14)-two(w.paid)-last(s).cost);
  }
 });
 it('puts its share of the float in bonds, two kinds and a term as told, and keeps three months of claims and costs',()=>{
  const s=fresh(),w=work(s),f=need(w.float),float=w.unearned+two(w.reserves)-w.due;
  expect(two(f.held)).toBeLessThanOrEqual(.8*float);expect(two(f.held)).toBeGreaterThan(.8*float-1000000);
  expect(f.held[1]).toBeLessThanOrEqual(.5*two(f.held));expect(f.held[1]).toBeGreaterThan(.5*two(f.held)-1000000);
  expect(need(desk(s).book).ladder.at(-1)?.due).toBe(month(s)-1+24);
  expect([code(s,'1320'),code(s,'1325')]).toEqual([two(f.held),two(f.value)-two(f.held)]);
  // Bonds it bought with policyholders' money are what it holds for them: the rest is still kept out of a dividend.
  const own=need(engine.businesses(s).cases[0]?.entity);
  expect(own.available).toBe(Math.max(0,own.cash-Math.max(0,w.unearned+two(w.reserves)-two(f.value))));
  // A storm of $12,000,000: 35% is paid at once, and three months like it are more than its cash. The float has grown, and it still buys nothing.
  storms={[month(s)]:[[1200000000,1200000000]]};play(s);
  const x=work(s),target=.8*(x.unearned+two(x.reserves)-x.due),spare=deskCash(c,s,desk(s));
  expect(spare).toBeGreaterThan(100000000);expect(spare).toBeLessThan(3*(two(x.paid)+last(s).cost));
  expect(target-two(need(x.float).held)).toBeGreaterThan(100000000);expect(need(x.float).bought).toEqual([0,0]);
 });
 it('takes a rise in rates to the group’s equity at once, to income when it sells and only once, and to its own surplus only then',()=>{
  const s=fresh(),calm=fresh(),m=month(s);
  engine.playAlong(calm,higher(calm,0),1);engine.playAlong(s,higher(s,.03),1);
  const f=need(work(s).float),f0=need(work(calm).float),drop=two(f0.value)-two(f0.held)-(two(f.value)-two(f.held));
  expect(drop).toBeGreaterThan(.03*two(f.held));
  // The same income to the cent, the same surplus for the state, and a loss that waits in other comprehensive income, less 27% of tax.
  const net=(g:GameState)=>need(child(g).ledger.periods.at(-1)).netIncome;
  expect(net(s)).toBe(net(calm));expect(b.standing(s).surplus).toBe(b.standing(calm).surplus);
  const lost=two(f.held)-two(f.value);
  expect(-code(s,'3310')).toBe(-lost+Math.round(lost*.27));expect(code(s,'1325')).toBe(-lost);
  // The group's equity falls by it. Its common equity tier 1 does not, as the bank's own marks do not count.
  const capital=(g:GameState)=>need(need(g.organization.parent).review).capital;
  expect(capital(s).subsidiaryOci).toBe(-lost+Math.round(lost*.27));
  expect(capital(s).common+Number(capital(s).subsidiaryOci)+need(s.bank.capital).accumulatedOci-need(s.bank.capital).accumulatedOciIncluded).toBe(capital(s).tangibleEquity);
  // A storm it has no cash for: it sells what comes due first, and the loss on that is income now.
  // 35% of it is due at once: $1,000,000 more than its cash.
  const storm=Math.round((code(s,'1120')+100000000)/.35);
  storms={[m+1]:[[storm,storm]]};
  const before=need(desk(s).book).ladder;
  play(s);
  const g=need(work(s).float),realized=g.sold[0]-g.sold[1];
  expect(g.sold[0]).toBeGreaterThan(0);expect(realized).toBeGreaterThan(0);
  expect(flow(s,'7510')).toBe(realized);expect(work(s).late).toBe(0);
  const y=yieldsOf(c,s.rates.curveMonths,need(g.market)),soon=Math.min(...before.map(x=>x.due)),later=(xs:Bond[])=>xs.filter(x=>x.due>soon),first=(xs:Bond[])=>xs.reduce((n,x)=>n+(x.due===soon?x.par:0),0);
  expect(later(need(desk(s).book).ladder)).toEqual(later(before));expect(first(before)-first(need(desk(s).book).ladder)).toBe(g.sold[0]);
  // Once: what went through income and what is left in other comprehensive income add up to what the bonds have lost since they were bought at par.
  const left=need(desk(s).book).ladder,market=left.reduce((n,x)=>n+x.par-Math.round(x.par*bulletPrice(x.rate,y(x.kind,x.due-m-1),x.due-m-1)),0);
  expect(-flow(s,'7510')-flow(s,'9510')).toBe(-realized-(market-lost));
  expect(code(s,'1325')).toBe(-market);
  expect(need(engine.businesses(s).cases[0]?.insurer?.book).bonds.year.realized).toBe(-realized);
  expect(s.businesses.events.some(e=>e.message.includes('Bonds sold before they came due'))).toBe(true);
  engine.load(engine.save(s));
 });
 it('sells at once what an instruction puts out of bonds, buys no more once its end is signed, and sends all home at last',()=>{
  const s=fresh(),held=two(need(work(s).float).held);
  sign(s,invest(s,{share:.3}));twins(s);
  const f=need(work(s).float),w=work(s),float=w.unearned+two(w.reserves)-w.due;
  expect(two(f.held)).toBe(Math.floor(.3*float));expect(f.sold[0]).toBe(held-two(f.held));
  // Another price moves no bond.
  sign(s,b.bounds(s,{price:'premium'}));play(s);
  expect(need(work(s).float).sold).toEqual([0,0]);
  sign(s,b.act(s,'runoff'));play(s,12);
  expect(desk(s).history.slice(-12).every(h=>!h.work?.float||two(h.work.float.bought)===0)).toBe(true);
  while(desk(s).completed===undefined)play(s,4);
  expect(['1320','1325','3310','2380','2382'].map(k=>code(s,k))).toEqual([0,0,0,0,0]);
  expect(work(s).float&&two(need(work(s).float).held)).toBeFalsy();
  const home=need(engine.businesses(s).cases.at(-1)?.entity).distributionCeiling;
  expect(home).toBeGreaterThan(0);sign(s,b.fund(s,'distribute',home));twins(s);
 },30000);
 it('sells what is left of its bonds the month its last claim is paid',()=>{
  // Nobody new, until only claims are open; then three-year bonds, which outlast them.
  const s=engine.load(bare);
  sign(s,b.bounds(s,{premium:0}));play(s,12);
  sign(s,invest(s,{share:1,months:36}));play(s);
  const due=Math.max(...need(desk(s).book).ladder.map(x=>x.due));
  sign(s,b.act(s,'runoff'));
  while(desk(s).completed===undefined)play(s);
  const f=need(desk(s).history.findLast(h=>h.work?.float?.sold[0])?.work?.float);
  expect(need(desk(s).completed)).toBeLessThan(due);
  expect(f.held).toEqual([0,0]);expect(['1320','1325'].map(k=>code(s,k))).toEqual([0,0]);
  engine.load(engine.save(s));
 },30000);
 it('needs no player’s word for what it already may, and says why it buys less',()=>{
  // A state that asks for less than $5,000,000 of a new company, so that the levels over the authorized one come before its minimum.
  const x=marketBench({...bankConfig,insurer:{...q,license:{...q.license,surplus:10000000}}}),start=x.writer(terms,100000000);
  x.play(start,8);x.sign(start,x.policy(start,{mode:'policy',invest:{share:1,other:.5,months:36}}));x.play(start);
  expect(need(work(start).float).bought[1]).toBeGreaterThan(0);
  const {surplus}=x.standing(start),from=x.engine.save(start);
  let s=start;
  for(let part=.4;part<.95;part+=.05){
   s=x.engine.load(from);storms={[month(s)]:[[part*surplus,part*surplus].map(Math.round) as Pair]};x.play(s);
   if(x.standing(s).level==='company')break;
  }
  expect(x.standing(s).level).toBe('company');
  // Told to write nothing, so that all three hold the same float: only by hand may premium pass three times surplus.
  const by=(mode:'manual'|'policy'|'delegated')=>{const g=x.engine.load(x.engine.save(s));x.sign(g,x.policy(g,{mode,invest:{share:1,other:1,months:12},writing:{price:'standard',premium:1,utilization:1}}));x.play(g);x.engine.load(x.engine.save(g));return g;};
  const [hand,rule,head]=(['manual','policy','delegated'] as const).map(by) as [GameState,GameState,GameState],bought=(g:GameState)=>work(g).float?.bought;
  const [,companies]=need(bought(hand));
  expect(companies).toBeGreaterThan(0);expect(bought(hand)).toEqual([0,companies]);
  expect(bought(rule)).toEqual([companies,0]);expect(bought(head)).toEqual([0,0]);
  const said=(g:GameState)=>g.changes.filter(z=>z.control==='business.insurer.1').at(-1)?.to;
  expect(said(rule)).toContain('buys no companies’ bonds while its capital is under a level');expect(said(head)).toContain('buys no bonds while');expect(said(hand)).not.toContain('buys no');
 });
});

describe('the float in the group (C3)',()=>{
 it('is weighed by whose bonds they are, on lines of its own, and reaches the group’s statements and margin',()=>{
  const s=fresh(),f=need(work(s).float),m=month(s)-1,capital=need(need(s.organization.parent).review).capital,item=(k:string)=>capital.items.find(i=>i.id==='insurer:1:'+k);
  expect([item('ust_note'),item('corp_ig')]).toEqual([{id:'insurer:1:ust_note',exposure:f.held[0],weight:0},{id:'insurer:1:corp_ig',exposure:f.held[1],weight:1}]);
  const all=engine.statements(s,{scope:'consolidated'}),own=engine.statements(s,{scope:'bank'}),line=(x:typeof all,k:string)=>need(need(x.schedules).lines.find(l=>l.line===k)).amount;
  expect(line(all,'HC 2.b')-line(own,'RC 2.b')).toBe(two(f.value));
  expect(line(all,'HI 1.d.(1)')-line(own,'RI 1.d.(1)')).toBe(f.coupons[0]);
  const held=(x:typeof all,id:string)=>need(need(x.schedules).securities.find(z=>z.id===id)).afs;
  expect([held(all,'ust_note')-held(own,'ust_note'),held(all,'corp_ig')-held(own,'corp_ig')]).toEqual(f.held);
  // Earning assets of the month: the bank's, the bonds, and the cash of the parent and its companies.
  expect(all.measures.averageEarning-own.measures.averageEarning).toBe(two(f.value)+all.cashFlow.closing-own.cashFlow.closing);
  // Buying is investing, in the cash flow of the company and the group.
  expect(need(child(s).history.at(-1)).flows.investing.securitiesAndPlacements).toBe(f.matured+f.sold[1]-two(f.bought));
  expect(all.cashFlow.detail.investing.securitiesAndPlacements-own.cashFlow.detail.investing.securitiesAndPlacements).toBe(-two(f.bought));
  expect(insurerBonds(c,s.entityBooks,m).items.map(x=>x.value)).toEqual(f.value);
 });
 it('counts at market, and its marks in capital, where the bank’s own marks count',()=>{
  const s=fresh();engine.playAlong(s,higher(s,.02),1);
  const m=month(s)-1,parent=need(s.organization.parent),bank=need(s.bank.capital),basis=need(s.bank.capitalBasis),books=consolidatedClose(parentCatalog(c),s.bank.ledger,parent.ledger,m,c,0,s.entityBooks).totals;
  const at=(cap:typeof bank)=>consolidatedCapital(c,books,cap,basis,{lossCarryforward:0,timing:0},books.consolidated.assets,s.settings.capitalTargets);
  const out=at(bank),within=at({...bank,mandatoryOci:true}),f=need(work(s).float),mark=two(f.value)-two(f.held),tax=need(child(s).history.at(-1)).tax.ociAsset;
  expect(mark).toBeLessThan(0);
  expect(within.cet1+need(within.insurance).tier1-out.cet1-need(out.insurance).tier1).toBe(mark+tax);expect(within.subsidiaryOci).toBeUndefined();
  const exposure=(x:typeof out,k:string)=>need(x.items.find(i=>i.id==='insurer:1:'+k)).exposure;
  expect([exposure(out,'ust_note'),exposure(out,'corp_ig'),exposure(within,'ust_note'),exposure(within,'corp_ig')]).toEqual([...f.held,...f.value]);
  // With every mark counted the group has that much less, though its own rules leave it out.
  const {capital:all}=need(s.valuation.history.at(-1)),htm=bank.tangibleEquityAllIn-bank.tangibleEquity;
  expect(need(parent.review).capital.subsidiaryOci).toBe(mark+tax);expect(all.allIn-all.cet1).toBeCloseTo(bank.accumulatedOci-bank.accumulatedOciIncluded+mark+tax+htm,2);
  // Weights: companies' bonds count in full; the tax asset on the marks counts only with them.
  expect(within.riskWeightedAssets-out.riskWeightedAssets).toBeCloseTo(f.value[1]-f.held[1]+tax,2);
 });
 it('stands on a line of the management accounts with no transfer price, and leaves the bank as it is',()=>{
  const s=fresh(),alone=engine.load(bare);
  play(alone,6);
  const row=need(unpack(c,need(s.management.history.at(-1))).find(r=>r.product==='business.1'&&r.entity===child(s).id)),f=need(work(s).float);
  expect(row).toMatchObject({interestIncome:two(f.coupons),securitiesGains:0,ftp:0});
  expect(row.oci).toBe(need(child(s).ledger.periods.at(-1)).otherComprehensiveIncome);
  // The same bank, to the cent, beside a company that keeps its cash.
  expect(need(s.bank.capital).riskWeightedAssets).toBe(need(alone.bank.capital).riskWeightedAssets);
  const at=(g:GameState,k:string)=>b.balance(g.bank.ledger,k);
  for(const k of ['1120','1320','1325','2110','4210','4221'])expect(at(s,k)).toBe(at(alone,k));
 });
 it('asks 1% of companies’ bonds and nothing of the Treasury’s in the state’s formula, and counts them at cost',()=>{
  const s=fresh(),f=need(work(s).float),w=work(s);
  expect(b.standing(s).parts.assets).toBeCloseTo(.003*code(s,'1120')+.01*f.held[1],3);
  const equity=-['3110','3120','3210','3310'].reduce((n,k)=>n+code(s,k),0);
  expect(surplusOf(c,child(s).ledger.balances)).toBe(equity+code(s,'3310'));
  expect(q.capital.bonds).toEqual({government:0,other:.01});expect(w.cession).toBeUndefined();
 });
});

describe('saves with bonds (E8)',()=>{
 it('plays on alike beside every other order, and refuses each figure altered by itself',()=>{
  const s=fresh();
  twins(s,2);
  const F=(x:GameState,back=1)=>need(desk(x).history.at(-back)?.work?.float),ladder=(x:GameState)=>need(desk(x).book).ladder,market=(x:GameState,back=1)=>need(F(x,back).market);
  const changes:((x:GameState)=>void)[]=[
   ...(['coupons','sold','bought','held','value'] as const).flatMap(k=>[0,1].flatMap(i=>[1,3].map(back=>(x:GameState)=>{F(x,back)[k][i as 0]++;}))),
   x=>{F(x).matured++;},x=>{F(x,2).matured++;},x=>{market(x).curve[2]=Number(market(x).curve[2])+1e-6;},x=>{market(x,3).curve[2]=Number(market(x,3).curve[2])+1e-6;},x=>{market(x,3).credit=.05;},x=>{delete F(x).market;},
   x=>{need(ladder(x)[0]).par++;},x=>{need(ladder(x)[0]).rate+=1e-5;},x=>{need(ladder(x)[0]).due++;},x=>{need(ladder(x)[0]).kind=need(ladder(x)[0]).kind==='other'?'government':'other';},x=>{ladder(x).pop();},x=>{ladder(x).push(G(month(x)+3,0));},
   x=>{delete last(x).work?.float;},x=>{delete need(desk(x).policy).invest;},x=>{need(desk(x).policy.invest).share=.9;},x=>{for(const h of desk(x).history)if(h.policy.invest)h.policy={...h.policy,invest:{...h.policy.invest,share:.7}};},
   x=>{child(x).tax.dtaUnrealizedLosses++;},
   // Told alike in the totals: a cent of the Treasury's called a company's three months ago, a coupon out in its tenth digit, and a bill left unpaid with cash there to pay it.
   x=>{F(x,3).held[0]--;F(x,3).held[1]++;},x=>{need(ladder(x)[0]).rate+=1e-10;},
   x=>{const h=last(x),{ledger}=child(x),close=need(ledger.periods.at(-1)).closing,at=(k:string)=>c.chart.leafByCode.get(k) as number;h.paid--;h.unpaid++;for(const v of [ledger.balances,close]){v[at('1120')]=Number(v[at('1120')])+1;v[at('2320')]=Number(v[at('2320')])-1;}},
  ];
  const base=engine.load(engine.save(s));
  expect(invalidInsurers(c,structuredClone(base),false,false)).toBe(false);
  for(const f of changes){const x=structuredClone(base);f(x);if(!invalidInsurers(c,x,false,false))expect(()=>engine.load(engine.save(x)),f.toString()).toThrow();}
 },20000);
 it('keeps a save where the group’s agency was appointed in its own first month, with bonds held',()=>{
  const s=b.withAgency(fresh());
  sign(s,b.appoint(s,.5));twins(s,2);
  expect(desk(s).history.find(h=>h.order?.appointment)?.month).toBe(agencyDesk(s).history[0]?.month);
  expect(two(need(work(s).float).held)).toBeGreaterThan(0);
 });
 it.each(['runoff','capitalize','distribute','advance','staffing'])('signs its terms and %s in one month, in either turn',name=>{
  const other=(s:GameState):DecisionPatch=>name==='runoff'?b.act(s,'runoff'):name==='staffing'?{modes:{staffing:'policy'}}:b.fund(s,name as 'capitalize',name==='distribute'?1000:50000000,1);
  for(const turn of [0,1]){
   const s=engine.load(bare),pair=turn?[other,invest]:[invest,other],ok=pair.map(o=>engine.submitDecisions(s,o(s)).ok);
   // 2026-12-25, Stage 34 (U4): what is signed is what settles. A company with no earnings kept is refused its dividend as it is signed; until then it was accepted, and refused at 11a.
   expect([turn,...ok]).toEqual(name==='distribute'?[turn,!turn,!!turn]:[turn,true,!(turn&&name==='runoff')]);
   twins(s,2);
   expect(two(work(s).float?.held??[0,0])>0).toBe(name!=='runoff');
   expect(line(s).status).toBe(name==='runoff'?'runoff':'effective');
  }
 });
});
