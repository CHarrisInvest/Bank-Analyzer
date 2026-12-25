/**
 * The break-even study of catalog 37 (9.P1 common contract), beside the worksheet of `bin/community-study.ts`,
 * sums done here on paper, and what a desk might fetch. Cases and bands were frozen in config before any of it
 * was run: what misses them is kept as measured.
 */
import {bankConfig} from '@denovo/config';
import {describe,expect,it} from 'vitest';
import {treasuryYield} from '../src/bank/market-rates';
import {communityValuation,followFund,studyCommunity,yieldOf} from '../src/businesses/community-economics';
import {communityView} from '../src/businesses/community-view';
import {life} from '../src/businesses/community-book';
import {setup} from '../bin/servicing';
import {agree,BANDS,base,CASES,inShort,rateOf,sweep,tally} from '../bin/community-study';
import {ask,bench,desk,last,need,partner,takes,terms} from '../bin/community';

const b=bench(),c=b.engine.catalog,q=bankConfig.community,rates=need(setup.rates),yields=(m:number)=>treasuryYield(rates,m),bank=(shared=0)=>(assets:number)=>({assets,shared,setup:10000000,rates});

it('has the config’s cases and bands, and the worksheet’s by hand are the same',()=>{
 expect(q.study).toEqual({...CASES,stress:2,tax:.5,income:.012,capital:.12,horizon:240,ramp:24,bands:BANDS});
});
describe('a dollar in a fund, on paper',()=>{
 it('yields the rate at which its cash is worth nothing',()=>{
  // $100 out, $10 a month for a year: 2.923% a month.
  const cash=[-100,...Array<number>(12).fill(10)],r=need(yieldOf(cash));
  expect(cash.reduce((n,x,m)=>n+x/Math.pow(1+r/12,m),0)).toBeCloseTo(0,8);
  expect(r).toBeCloseTo(rateOf(cash),6);
  expect(yieldOf([-100,10])).toBeNull();
  expect(yieldOf([1,1])).toBeNull();
 });
 it('without failures or costs earns after tax what it brings over its cost: credits at a dollar for 88 cents, and 27 cents of losses',()=>{
  const u=followFund(c,'lihtc',.88,false,false,{...rates,curveYields:rates.curveYields.map(()=>0)}),earned=u.earned.reduce((n,x)=>n+x,0);
  // $1.1364 and $0.27 less the dollar is 40.6 cents; a tenth of one fund in a hundred a year and the $50 a month take some two and a half of them.
  expect(earned).toBeGreaterThan(.37);
  expect(earned).toBeLessThan(1/.88+.27-1);
  expect(u.cash.reduce((n,x)=>n+x,0)).toBeGreaterThan(earned);
  expect([u.months,u.held[0],u.held.at(-1)]).toEqual([197,1,0]);
 });
});
describe('what the study charges is what the accounts charge',()=>{
 it.each([['a fund',{kind:'nmtc' as const,amount:50000000}],['a deposit',{kind:'deposit' as const,amount:50000000,months:36}],['a loan',{amount:50000000,months:60}]])('on %s: the curve at its life and 0.15 points, in the desk’s own row of a played month',(_name,x)=>{
  const s=b.working();
  b.send(s,takes(...ask(s,[x])));b.play(s,2);
  const h=last(s),row=need(b.engine.profitability(s,{method:'revenue',span:'month'}).health.find(y=>y.name==='communityDesk'));
  // The rates of these invented banks do not move.
  const at=(points:number)=>-Math.round(h.stock*(yields(life(q,h.book,h.month))+points)/12);
  expect(h.book).toHaveLength(1);
  expect(Math.abs(row.ftp-at(.0015))).toBeLessThanOrEqual(1);
  expect(Math.abs(row.ftp-at(0))).toBeGreaterThan(5000);
 });
 it('leaves a dollar in a fund earning less by that charge after tax on what it carries',()=>{
  const u=followFund(c,'nmtc',.83,false,false,rates),plain=followFund({...c,config:{...c.config,profit:{...c.config.profit,optionLoan:0}}},'nmtc',.83,false,false,rates),total=(xs:readonly number[])=>xs.reduce((n,x)=>n+x,0);
  // Paid at once, so what is held as a month opens is what is carried.
  expect(total(plain.earned)-total(u.earned)).toBeCloseTo(.73*.0015/12*total(u.held.slice(0,-1)),6);
  expect(u.yield).toBe(plain.yield);
 });
});
describe('every case of the study',()=>{
 it.each([['the desk’s own costs',0],['what the accounts add by revenue',4_802_984]])('agrees with the worksheet on %s, with every change of sign',(_name,shared)=>{
  const rows=sweep(c,bank(shared),yields);
  expect(rows).toHaveLength(108);
  for(const {z} of rows){
   expect(z.available).toBe(Math.floor(Math.min(...Object.values(z.bounds))));
   expect(z.crossings.length).toBe(Number(z.attainable&&need(z.breakEven)<=(z.curve.length-1)*50000000));
   if(z.payback!==null)expect(z.atAvailable).toBeGreaterThan(0);
  }
  expect(tally(rows).cases).toBe(108);
 });
 it('keeps its results as measured: the base case is inside its bands but for new markets, a tenth of a point under',()=>{
  const x=inShort(agree(c,bank()(CASES.assets[1] as number),yields,base));
  expect(x.bands).toEqual({lihtc:'within',nmtc:'below',invested:'within',months:'within'});
  expect(x).toMatchObject({heldBy:['tax'],payback:80,crossings:[1900000000]});
  expect(need(x.breakEven)/1e8).toBeCloseTo(18.7,1);
  // With half the income to be taxed half as much can be held, and it pays back late.
  expect(studyCommunity(c,bank()(CASES.assets[1] as number),{...base,stress:true})).toMatchObject({payback:136});
 });
});
it('tells the player the same break-even of loans as the study: the desk’s own costs over the margin after losses and the right to repay early',()=>{
 const s=b.working(),view=communityView(c,s,need(s.businesses.cases.at(-1))),z=studyCommunity(c,bank()(CASES.assets[1] as number),base);
 // 0.75 points over the curve, less 0.4 of losses and 0.15: 0.2 points must cover $267,600 a year.
 expect(view.breakEven.margin).toBeCloseTo(.002,12);
 expect(Math.abs(Number(view.breakEven.balance)-Number(z.loans.breakEven))).toBeLessThan(1000);
 expect(Math.round(Number(view.breakEven.balance)/1e7)/10).toBe(133.8);
 expect(view.guidance).toContain('$133.8 million');
});
describe('what the desk might fetch',()=>{
 it('is worth nothing where it earns nothing, and shows what stands beside it',()=>{
  const s=b.working();
  b.send(s,takes(...ask(s,[{kind:'nmtc',amount:50000000}])));
  b.play(s,3);
  const v=communityValuation(c,s,need(s.businesses.cases.at(-1)),desk(s)),x=need(last(s).book[0]);
  expect(v.sale).toMatchObject({indication:0,adverse:0,buyer:null,proceeds:0,holdings:x.balance,funds:x.balance});
  // One credit has come, a twentieth less than an eighth of all: what a failure would take back.
  expect(v.sale.shares).toEqual([{id:x.id,kind:'nmtc',carried:x.balance,promised:0,left:need(x.fund).credits,atRisk:need(need(x.fund).got[0])[1]}]);
  expect(v.net).toBeLessThan(0);
  expect(v.pretax).toBe(Math.round(v.net/.73));
  expect(v.conversion).toMatchObject({evenShare:null,proceeds:0});
  expect(need(v.conversion).saved).toBe(need(v.conversion).cost-need(v.conversion).partnerCost);
  const p=b.working({...terms,route:partner});
  expect(communityValuation(c,p,need(p.businesses.cases.at(-1)),desk(p)).conversion).toBeNull();
 });
});
