import {describe,expect,it} from 'vitest';
import {bankConfig} from '@denovo/config';
import {beforeUnderwriting} from './previous-books';
import type {GameState} from '../src/index';
import {closePeriod,credit,debit,openPeriod,post} from '../src/accounting/ledger';
import {leafOf} from '../src/accounting/coa';
import {measureCapital} from '../src/bank/capital';
import {fundingMix} from '../src/bank/liquidity';
import {collateralPosition} from '../src/bank/pledging';
import {economicValue,shockedRates} from '../src/bank/rate-risk';
import {ratePositions} from '../src/bank/rate-positions';
import {municipalAdjustment} from '../src/bank/tax';
import type {Position} from '../src/businesses/capital-markets-book';
import {exemptPar} from '../src/businesses/capital-markets-book';
import {cents} from '../src/core/money';
import {workingCopy} from '../src/corporate/books';
import {financialPeriod,reportingMonth} from '../src/game/reporting';
import {ask,balance,bench,bounds,child,company,last,need,take,terms} from '../bin/capital-markets';

const b=bench(),{engine,play,sign}=b,c=engine.catalog;
/** A department left holding part of a general obligation and part of a revenue issue. */
function holding(){
 const s=b.working(),[go,revenue]=ask(s,{security:'go',par:300000000},{security:'revenue',par:200000000,spread:.008});
 b.send(s,{takes:[take(need(go)),take(need(revenue))]});
 expect(last(s).book.map(x=>x.security)).toEqual(['go','revenue']);
 return s;
}
const kept=(s:GameState,security:string)=>need(last(s).book.find(x=>x.security===security));

describe('inventory in the books of the bank that signed',()=>{
 it('weighs general obligations at 20% and revenue bonds at 50%, once, and calls neither liquid',()=>{
  const s=holding(),cap=need(s.bank.capital),items=cap.items.filter(x=>x.id.startsWith('underwriting:'));
  const go=kept(s,'go').value,revenue=kept(s,'revenue').value;
  expect(items.map(x=>[x.exposure,x.weight])).toEqual([[go,.2],[revenue,.5]]);
  expect(last(s).rwa).toBeCloseTo(.2*go+.5*revenue,6);
  // Whatever is on the balance sheet is an item once: the residual bucket gives up exactly what is listed.
  const without={...s.bank,underwriting:undefined} as unknown as typeof s.bank;
  const again=measureCapital(c,{...without},cap.period,{monthsIntoQuarter:cap.monthsIntoQuarter,monthsOpen:cap.monthsOpen});
  const other=(x:typeof cap)=>need(x.items.find(i=>i.id==='otherAssets')).exposure;
  expect(other(again)-other(cap)).toBe(go+revenue);
  // Sold for cash at its mark, the inventory adds all of itself to liquid assets: held, it counted for nothing.
  const liquid=(bank:typeof s.bank)=>fundingMix(c,bank,s.rates,collateralPosition(c,bank,s.rates)).liquidAssets;
  const ledger=workingCopy(s.bank.ledger);
  post(c.chart,ledger,{period:openPeriod(ledger),phase:'corporate',source:'underwriting.sale',lines:[debit('1120',cents(go+revenue)),credit('1350',cents(go+revenue))]});
  expect(liquid({...s.bank,ledger})-liquid(s.bank)).toBe(go+revenue);
 });
 it('moves its risk weight from Treasury’s row to the desk’s in the management accounts, whose rows still add up to the reported figure',()=>{
  const s=holding(),reported=need(s.bank.capital).riskWeightedAssets,view=engine.profitability(s,{method:'rwa',span:'month'});
  const row=need(view.health.find(x=>x.name==='muniDealer')),want=.2*kept(s,'go').value+.5*kept(s,'revenue').value;
  expect(want).toBeGreaterThan(1000000);
  expect(row.rwa).toBeCloseTo(want,0);
  // A cent of rounding aside.
  expect(Math.abs(view.health.reduce((n,x)=>n+x.rwa,0)-reported)).toBeLessThanOrEqual(1);
 });
 it('counts in the 5% trading test of the community bank ratio: qualifies at the limit and not one cent over it',()=>{
  const s=b.working(),month=openPeriod(s.bank.ledger),total=(l:typeof s.bank.ledger)=>c.chart.leaves.reduce((n,a)=>n+(a.class==='asset'?Number(l.balances[a.leaf]):0),0);
  const limit=Math.floor(total(s.bank.ledger)*.05);
  const status=(inventory:number)=>{
   const ledger=workingCopy(s.bank.ledger);
   post(c.chart,ledger,{period:month,phase:'corporate',source:'underwriting.purchase',lines:[debit('1350',cents(inventory)),credit('1120',cents(inventory))]});
   closePeriod(c.chart,ledger);
   return measureCapital(c,{...s.bank,ledger,cblrElected:true},month,{monthsIntoQuarter:1,monthsOpen:month}).cblr;
  };
  expect(status(limit)).toBe('qualifying');
  expect(status(limit+1)).not.toBe('qualifying');
 });
 it('takes exempt coupons out of the federal base alone and gives up a fifth or all of their carry',()=>{
  const s=holding(),bank={...s.bank,ledger:workingCopy(s.bank.ledger)};
  const go=kept(s,'go').par,revenue=kept(s,'revenue').par,month=openPeriod(bank.ledger);
  post(c.chart,bank.ledger,{period:month,phase:'accrual',source:'test.interest',lines:[debit('5120',cents(10000000)),credit('2310',cents(10000000))]});
  const base=municipalAdjustment(c,{...bank,underwriting:{month,positions:[],interest:0,opening:{qualified:0,other:0}}});
  const with_=municipalAdjustment(c,{...bank,underwriting:{month,positions:last(s).book,interest:123456,opening:exemptPar(last(s).book)}});
  expect(with_.interest-base.interest).toBe(123456);
  // $100,000 of interest expense × (20% of the bank-qualified par + all of the rest, opening and ending) ÷ average assets.
  const assets=2*c.chart.leaves.reduce((n,a)=>n+(a.class==='asset'?Number(bank.ledger.balances[a.leaf]):0),0);
  expect(base.carry).toBe(0);
  expect(with_.carry).toBe(Math.round(10000000*2*(go*.2+revenue)/assets));
  play(s);
  const tax=need(s.closes.at(-1)).bank.tax;
  expect(last(s).interest).toBeGreaterThan(0);
  expect(tax.state.base-tax.federal.base).toBe(last(s).interest-tax.carry-tax.premium);
  expect(tax.carry).toBeGreaterThan(0);
 });
 it('grosses up its exempt coupons and counts its bonds as earning assets, by hand figures',()=>{
  const s=holding(),go=kept(s,'go').par,revenue=kept(s,'revenue').par;
  play(s);
  // Coupons fixed at signing with Treasuries at 4.47%: 74% and 10 bp on the bank-qualified issue, 80% and 25 bp on the revenue bonds.
  const coupons=Math.round(go*.034078/12)+Math.round(revenue*.03826/12),summary=need(s.summaries.at(-1)),report=reportingMonth(c,s.bank.ledger,summary);
  const at=(code:string)=>balance(engine,s.bank.ledger,code);
  expect(last(s).interest).toBe(coupons);
  expect(report.exemptInterest).toBe(coupons);
  expect(report.adjustment).toBeCloseTo(coupons*21/79,6);
  expect(report.earningAssets).toBe(at('1120')+summary.loans+summary.securities+at('1210')+at('1630')+at('1632')+at('1640')+at('1810')+last(s).inventory);
  const period=financialPeriod([report]);
  expect(period.netInterestMargin).toBeCloseTo(12*(summary.netInterestIncome+coupons*21/79)/report.earningAssets,12);
  expect(period.efficiencyRatio).toBeCloseTo(period.expense/(summary.netInterestIncome+coupons*21/79+report.noninterestIncome),12);
  // The peers' column stays on book income.
  expect(period.peerMargin).toBeCloseTo(12*summary.netInterestIncome/report.earningAssets,12);
  // Taxable coupons are ordinary interest: they add nothing to the gross-up.
  const ledger=workingCopy(s.bank.ledger),row=need(ledger.periods.at(-1));
  ledger.periods=[...ledger.periods.slice(0,-1),{...row,activity:row.activity.map((v,i)=>i===leafOf(c.chart,'4228')?-395000:v)}];
  expect(reportingMonth(c,ledger,summary)).toEqual(report);
 });
 it('charges the line overnight money for what it holds, and nothing where it holds nothing',()=>{
  const s=holding(),ftp=()=>need(engine.profitability(s,{method:'revenue',span:'month'}).health.find(x=>x.name==='muniDealer')).ftp;
  // Overnight money costs the federal funds rate and 10 bp: 3.73% a year.
  expect(ftp()).toBe(-Math.round(last(s).inventory*.0373/12));
  b.send(s,{clear:last(s).book.map(x=>x.issuer)});
  expect(last(s).inventory).toBe(0);
  expect(ftp()).toBe(0);
 });
 it('is a fixed-rate exempt position whose price moves economic value by hand figures',()=>{
  const s=holding(),{month,positions}=need(s.bank.underwriting),x=need(positions[0]) as Position;
  const all=ratePositions(c,s.bank,s.rates,month+1,s.settings.depositAssumptions,36);
  const mine=all.filter(p=>p.exempt&&positions.some(x=>x.par===p.amount&&x.coupon===p.rate));
  expect(mine).toMatchObject([{amount:x.par,rate:x.coupon,until:120,floats:false,valued:false},{until:120,passUp:.8}]);
  const scenario={id:'up',label:'up',kind:'parallel',shift:.02} as const,shocked=shockedRates(c,s.rates,scenario);
  const none={...s.bank,underwriting:undefined} as unknown as typeof s.bank;
  const change=(at:typeof scenario|null)=>economicValue(c,s.bank,all,s.rates,at)-economicValue(c,none,all,s.rates,at);
  expect(change(null)).toBeCloseTo(0,6);
  const price=(coupon:number,y:number)=>{let v=0,d=1;for(let k=0;k<120;k++){d/=1+y/12;v+=coupon/12*d;}return v+d;};
  const ten=need(shocked.curveYields[shocked.curveMonths.indexOf(120)]);
  expect(ten).toBeCloseTo(.0447+.02,12);
  const worth=positions.reduce((n,p)=>n+Math.round(p.par*price(p.coupon,p.security==='go'?.74*ten+.001:.8*ten+.0025)*.9975),0);
  expect(change(scenario)).toBeCloseTo(worth-last(s).inventory,4);
  expect(change(scenario)).toBeLessThan(0);
 });
 it('reports fees at 5.d.(2), marks at 5.c, coupons at 1.e and bonds at RC 5, and attributes them to the line without a plug',()=>{
  const s=holding();
  for(const method of ['revenue','rwa'] as const){
   const view=engine.profitability(s,{method,span:'month'}),h=last(s),x=need(view.health.find(x=>x.name==='muniDealer'));
   expect(x).toMatchObject({fees:h.fee+h.trading,interestIncome:0,payout:h.payout,direct:h.cost+h.execution+h.payout});
   expect(x.rwa).toBeCloseTo(h.rwa,0);
   expect(view.totals.ftp).toBe(0);
  }
  const at=(code:string)=>Number(need(s.bank.ledger.periods.at(-1)).activity[leafOf(c.chart,code)]);
  expect([-at('7188'),-at('7189'),at('8110')>=last(s).payroll+last(s).payout]).toEqual([last(s).fee,last(s).trading,true]);
  play(s,3);
  const quarter=engine.profitability(s,{method:'revenue',span:'quarter'}),rows=need(s.entityBooks?.underwriters?.[0]).history.filter(h=>h.month>=quarter.from&&h.month<=quarter.to);
  expect(quarter.health.find(x=>x.name==='muniDealer')?.fees).toBe(rows.reduce((n,h)=>n+h.fee+h.trading,0));
  expect(JSON.stringify(engine.statements(s,{span:'month'}))).toContain('RI 5.d.(2)');
 });
});

describe('inventory of the holding company’s dealer',()=>{
 it('stays off the bank, is weighed by class at the group and taxed on its own return',()=>{
  const s=b.working(company),[go]=ask(s,{security:'go',par:150000000});
  b.send(s,{takes:[take(need(go))]});play(s);
  const h=last(s),group=need(s.organization.parent?.review).capital;
  expect(need(s.bank.capital).items.some(x=>x.id.startsWith('underwriting:'))).toBe(false);
  expect(group.items.filter(x=>x.id.startsWith('underwriting:'))).toEqual([{id:'underwriting:1:0.2',exposure:h.inventory,weight:.2}]);
  const tax=need(child(s).history.at(-1)).tax;
  expect(h.interest).toBeGreaterThan(0);
  expect(tax.state.base-tax.federal.base).toBe(h.interest);
  // The group's margin has both the coupons, grossed up, and the bonds; the bank's own has neither.
  const measures=(scope:'bank'|'consolidated')=>engine.statements(s,{scope,span:'month'}).measures;
  expect(Number(measures('consolidated').adjustment)-Number(measures('bank').adjustment)).toBeCloseTo(h.interest*21/79,6);
  expect(measures('bank').adjustment).toBe(0);
  // Its limits are shares of its own equity, and its economic capital the target on 20% of its bonds: no regulator's minimum.
  const equity=['3110','3120','3210'].reduce((n,code)=>n-balance(engine,child(s).ledger,code),0),view=need(engine.businesses(s).cases[0]?.underwriting);
  expect(view.capital).toBe(equity);
  expect(view).not.toHaveProperty('netCapital');
  const x=need(engine.profitability(s,{method:'revenue',span:'month'}).health.find(x=>x.name==='muniDealerCompany'));
  expect(x.rwa).toBeCloseTo(.2*h.inventory,0);
  expect(x.capital).toBe(Math.round(x.rwa*s.settings.capitalTargets.cet1)+x.operational);
  engine.load(engine.save(s));
 });
 it('borrows from the bank for a month like any subsidiary, against the cash its closings leave it, and pays the fee once',()=>{
  const s=b.working(company),[go]=ask(s,{security:'go',par:150000000}),month=s.meta.monthIndex;
  sign(s,{underwriting:{id:1,month,takes:[take(need(go))]},entityOrders:[{id:1,month,action:'advance',amount:100000000}]});
  play(s);
  const row=need(child(s).history.at(-1));
  expect(row.order).toMatchObject({action:'advance',amount:100000000});
  expect(last(s).bought).toBe(150000000);
  expect(row.fee).toBeGreaterThan(0);
  expect(row.collateral).toBe(balance(engine,child(s).ledger,'1120')-100000000);
  const x=need(engine.profitability(s,{method:'revenue',span:'month'}).health.find(x=>x.name==='muniDealerCompany')),h=last(s);
  expect(x.direct).toBe(h.cost+h.execution+h.payout+row.fee);
  const copy=engine.load(engine.save(s));
  play(s,2);play(copy,2);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(balance(engine,child(s).ledger,c.roles.accruedExpenses)).toBe(0);
 });
 it('pays out what it has kept, after its closings and no paid-in capital, with tax owed or without',()=>{
  // A desk that costs next to nothing, in a market that pays it 2% an issue, earns from its first.
  const q=bankConfig.capitalMarkets,x=bench({...bankConfig,capitalMarkets:{...q,platform:1000,review:1000,team:{...q.team,director:12,associate:12,analyst:12},
   flow:{...q.flow,issues:q.flow.issues.map(i=>({...i,spread:.02}))}}});
  const s=x.working(company);
  for(let i=0;i<6;i++)x.send(s,{takes:ask(s,{security:'go',par:200000000,spread:.02}).map(take)});
  const view=()=>need(x.engine.businesses(s).cases[0]?.entity),kept=view().retained,owed=child(s).tax.payable;
  expect(kept).toBeGreaterThan(0);
  expect(owed).toBeGreaterThan(0);
  expect(view().distributionCeiling).toBe(kept);
  const order=(action:'distribute'|'advance',amount:number)=>({entityOrders:[{id:1,month:s.meta.monthIndex,action,amount}]});
  const over=x.engine.load(x.engine.save(s)),lent=x.engine.load(x.engine.save(s));
  x.sign(over,order('distribute',kept+1));x.play(over);
  expect(need(child(over).history.at(-1)).order).toBeNull();
  expect(over.businesses.events.at(-1)?.message).toContain('Trapped cash or deficit');
  // The tax it still owes, between two quarters' payments, is no part of what it pledges.
  expect(s.meta.monthIndex%3).not.toBe(0);
  x.sign(lent,order('advance',10000000));x.play(lent);
  expect(need(child(lent).history.at(-1)).collateral).toBe(balance(x.engine,child(lent).ledger,'1120')-10000000-owed);
  // In the month that pays a quarter's tax the payment comes before the advance, so nothing is kept out of the pledge.
  const paying=x.engine.load(x.engine.save(s));
  while(paying.meta.monthIndex%3)x.play(paying);
  const due=child(paying).tax.payable;
  expect(due).toBeGreaterThan(0);
  x.sign(paying,{entityOrders:[{id:1,month:paying.meta.monthIndex,action:'advance',amount:10000000}]});x.play(paying);
  const lending=need(child(paying).history.at(-1));
  expect(lending).toMatchObject({order:{action:'advance'},collateral:balance(x.engine,child(paying).ledger,'1120')-10000000});
  expect(lending.settlement.federal.paid+lending.settlement.state.paid).toBeGreaterThan(0);
  x.engine.load(x.engine.save(paying));
  // A closing and a distribution signed for the same month: the closing is paid first.
  const [go]=ask(s,{security:'go',par:200000000,spread:.02}),before=x.engine.statements(s,{scope:'parent'}).cashFlow.closing;
  x.sign(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:[take(need(go))]},...order('distribute',kept)});x.play(s);
  expect(last(s)).toMatchObject({bought:200000000,forced:false,failed:''});
  expect(need(child(s).history.at(-1)).order).toMatchObject({action:'distribute',amount:kept});
  expect(x.engine.statements(s,{scope:'parent'}).cashFlow.closing).toBeGreaterThan(before);
  x.engine.load(x.engine.save(s));
 });
});

it('leaves a game with no such desk as it was, but for five empty accounts',()=>{
 const s=b.opening();
 play(s,3);
 for(const r of s.bank.ledger.periods)for(const code of ['1350','4227','4228','7188','7189'])expect([r.closing[leafOf(c.chart,code)],r.activity[leafOf(c.chart,code)]]).toEqual([0,0]);
 expect(beforeUnderwriting(s).bank.ledger.balances).toHaveLength(s.bank.ledger.balances.length-5);
 expect(s.bank.underwriting).toBeUndefined();
 const busy=b.working(terms);
 sign(busy,{underwriting:{id:1,month:busy.meta.monthIndex,policy:bounds}});
 expect(()=>beforeUnderwriting(busy)).toThrow('Unexpected underwriting desk');
 // No order buys a bond for the desk's own account: the only way in is a client's mandate.
 expect(engine.submitDecisions(busy,{underwriting:{id:1,month:busy.meta.monthIndex,buy:[{security:'go',par:1}]} as never}).ok).toBe(false);
 expect(bankConfig.securitization.tradingLimit).toBe(.05);
});
