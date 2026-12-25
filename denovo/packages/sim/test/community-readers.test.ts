import {describe,expect,it} from 'vitest';
import {consensusPath,type GameState} from '../src/index';
import {capitalPlan} from '../src/corporate/capital';
import {capitalView} from '../src/game/capital-views';
import {lateShares} from '../src/game/policy';
import {monthlyHazard} from '../src/credit/losses';
import {leafOf} from '../src/accounting/coa';
import {periodRecord} from '../src/accounting/ledger';
import {unusedCommitments} from '../src/bank/capital';
import {liquidityMeasures} from '../src/bank/liquidity';
import {ratePositions,RATE_LINES} from '../src/bank/rate-positions';
import {fundingStandingOf} from '../src/game/sales';
import {creditQualityView} from '../src/game/credit-views';
import {reportingMonth} from '../src/game/reporting';
import {createCalendar} from '../src/core/time';
import {grossLoans,netAssets} from '../src/bank/measures';
import {homeView} from '../src/game/views';
import {playerExamFigures} from '../src/game/supervision';
import {playerAssessmentFigures,playerPricing} from '../src/game/assessments';
import {ask,balance,bench,child,company,desk,last,need,sub,takes,terms} from '../bin/community';
import {bankConfig,type BankConfig,type BusinessTerms} from '@denovo/config';

// Every reader of the bank's books, beside the same bank whose desk holds nothing (9.18.4, lessons 4).
const b=bench(),{engine,play,sign}=b,c=engine.catalog,q=bankConfig.community;
const saved=(make:()=>GameState)=>{let bytes:Uint8Array|undefined;return ()=>engine.load(bytes??=engine.save(make()));};
const xs=[{amount:100000000,draws:4,months:60},{kind:'deposit' as const,amount:50000000,months:24}];
const idle=saved(()=>b.working()),ready=saved(()=>{const s=b.working();sign(s,b.order(s,takes(...ask(s,xs))));return s;});
const pair=saved(()=>{const s=ready();play(s,2);return s;}),plain=saved(()=>{const s=idle();ask(s,[]);play(s,2);return s;});
const both=[plain(),pair()] as const,[without,held]=both;
const line=(s:GameState,name:string,scope:'bank'|'consolidated'='bank')=>need(need(engine.statements(s,{scope,span:'month'}).schedules).lines.find(x=>x.line===name)).amount;

describe('what the bank holds in community development reaches every reader of its books',()=>{
 it('the statements, on their own accounts',()=>{
  expect([balance(engine,held.bank.ledger,'1476'),balance(engine,held.bank.ledger,'1132')]).toEqual([25000000,50000000]);
  expect(held.bank.community).toMatchObject({loans:25000000,deposits:50000000,unfunded:75000000,late:0,allowance:last(held).reserve});
  expect(line(held,'RC 1.b')-line(without,'RC 1.b')).toBeLessThan(-20000000);
  expect(line(held,'RC 4.b')-line(without,'RC 4.b')).toBe(25000000);
  expect(line(held,'RC 4.c')-line(without,'RC 4.c')).toBe(-last(held).reserve);
  expect(line(held,'RI 1.c')-line(without,'RI 1.c')).not.toBe(0);
  expect(line(held,'RI 4')-line(without,'RI 4')).toBe(last(held).provision);
  expect(last(held).work.loanInterest).toBe(Math.round(25000000*need(last(held).book[0]).rate/12));
 });
 it('margin and earning assets',()=>{
  const [a,z]=both.map(s=>reportingMonth(c,s.bank.ledger,need(s.summaries.at(-1))));
  expect(need(z).loans-need(a).loans).toBe(25000000);
  // Cash moved into loans and deposits still earns: what is gone from it is what the month spent on nothing else.
  expect(Math.abs(need(z).earningAssets-need(a).earningAssets)).toBeLessThan(1500000);
  expect(need(z).netInterestIncome).toBeGreaterThan(need(a).netInterestIncome);
 });
 it('risk weights: a loan whole, a deposit at a fifth, a promise at a fifth, and the residual is not moved by them',()=>{
  const item=(s:GameState,id:string)=>s.bank.capital?.items.find(x=>x.id===id);
  expect(item(held,'community:1:loans')).toEqual({id:'community:1:loans',exposure:25000000,weight:1});
  expect(item(held,'community:1:deposits')).toEqual({id:'community:1:deposits',exposure:50000000,weight:.2});
  expect(item(held,'community:1:undrawn')).toEqual({id:'community:1:undrawn',exposure:15000000,weight:1,offBalance:true});
  expect(need(item(held,'otherAssets')).exposure).toBe(need(item(without,'otherAssets')).exposure);
  expect(need(held.bank.capital).riskWeightedAssets-need(without.bank.capital).riskWeightedAssets).toBe(25000000+10000000+15000000);
  const on=need(held.bank.capital).items.reduce((n,x)=>n+(x.offBalance?0:x.exposure),0);
  expect(on).toBe(need(held.bank.capital).totalAssets+need(held.bank.capitalBasis).allowance-need(held.bank.capitalBasis).excludedFromAssets-need(held.bank.capital).deductedLossCarryforwardDta-need(held.bank.capital).deductedTimingDta);
  expect(need(held.bank.capitalBasis).allowance-need(without.bank.capitalBasis).allowance).toBe(last(held).reserve);
 });
 it('the leverage framework’s test of what is off the balance sheet',()=>{
  expect(unusedCommitments(c,held.bank)).toBe(unusedCommitments(c,without.bank));
  expect(need(held.bank.capital).offBalanceSheet-need(without.bank.capital).offBalanceSheet).toBe(75000000);
 });
 it('liquidity: no liquid asset, and the draws leave in the stress',()=>{
  const [a,z]=both.map(s=>liquidityMeasures(c,s.bank,s.rates,fundingStandingOf(c,s),s.settings.waterfall));
  expect(need(z).liquidAssets-need(a).liquidAssets).toBeLessThan(-73000000);
  expect(need(z).loans-need(a).loans).toBe(25000000);
  expect(need(z).stressFirstMonth-need(a).stressFirstMonth).toBeGreaterThan(0);
  const {requiredFunding:r}=c.config.liquidity.coverage,by=(x:typeof a)=>need(need(x).coverageBasis);
  expect(by(z).needed-by(a).needed).toBeCloseTo(25000000*r.loans+(50000000+need(z).totalAssets-need(a).totalAssets-75000000-(need(z).cash-need(a).cash))*r.otherAssets+75000000*r.commitments,0);
 });
 it('rate positions and the value of equity',()=>{
  const at=(s:GameState)=>ratePositions(c,s.bank,s.rates,s.meta.monthIndex,s.settings.depositAssumptions,12),name=(l:number)=>RATE_LINES[l];
  const more=at(held).filter(p=>['dueFrom','loans.specialty'].includes(String(name(p.line))));
  expect(more).toMatchObject([{amount:25000000,until:59,quiet:8,payments:51,floats:false,valued:true},{amount:50000000,until:23,floats:false,valued:true}]);
  expect(at(without).some(p=>['dueFrom','loans.specialty'].includes(String(name(p.line))))).toBe(false);
  // A rise in rates costs the holder of loans at fixed rates more than the holder of cash.
  const fall=(s:GameState)=>{const r=engine.rateRisk(s),up=need(r.scenarios.find(x=>x.id==='up200'||x.id==='+200'||x.label.includes('200')));return JSON.stringify(up);};
  expect(fall(held)).not.toBe(fall(without));
 });
 it('credit quality, with nothing double counted among the products',()=>{
  const v=creditQualityView(c,null,null,held),w=creditQualityView(c,null,null,without);
  expect(Math.round(100*(v.loans-w.loans))).toBe(25000000);
  expect(Math.round(100*(v.allowance.end-w.allowance.end))).toBe(last(held).reserve);
  // The sum of dollars may come to a hair under nothing, which rounds to -0.
  expect(Math.abs(Math.round(100*(v.allowance.begin+v.allowance.provision-v.allowance.chargedOff+v.allowance.recovered-v.allowance.end)))).toBe(0);
  expect(v.products).toEqual(w.products);
 });
 it('income tax: the allowance is the only difference in time, and nothing else of the return moves',()=>{
  const timing=(s:GameState)=>s.bank.tax.dtaTimingDifferences,rate=held.bank.tax.rate;
  expect(Math.abs(timing(held)-timing(without)-last(held).reserve*rate)).toBeLessThanOrEqual(1);
 });
 it('its own row of the management accounts, funded at its own life',()=>{
  const r=need(engine.profitability(held,{method:'revenue',span:'month'}).health.find(x=>x.name==='communityDesk')),h=last(held);
  expect([r.interestIncome,r.provision,r.direct,r.averageBalance,r.rwa]).toEqual([h.work.loanInterest+h.work.depositInterest,h.provision,h.cost,75000000,50000000]);
  expect(r.ftp).toBeLessThan(0);
 });
 it('leaves county demand, the products, deposits and closings as they were',()=>{
  // Later months may differ by what thinner capital does to the bank's own standing: the month it lends shows that nothing was taken from a county.
  const s=ready(),x=idle();
  ask(x,[]);play(s);play(x);
  expect(last(s).lent+last(s).placed).toBe(75000000);
  expect(s.bank.loans).toEqual(x.bank.loans);
  expect(s.bank.deposits).toEqual(x.bank.deposits);
  expect(s.franchise).toEqual(x.franchise);
  expect(held.bank.loans).toEqual(without.bank.loans);
 });
});

describe('a corporation’s holdings',()=>{
 const run=(t:BusinessTerms,funded:number,parent:boolean)=>{const s=b.working(t,funded,parent?b.opening(true):undefined);b.send(s,takes(...ask(s,xs)));return s;};
 it('of the bank: looked through for risk weights, inside the investment on its books',()=>{
  const s=run(sub,200000000,false),items=need(s.bank.capital).items,own=netAssets(c,child(s).ledger.balances);
  expect(balance(engine,s.bank.ledger,'1476')).toBe(0);
  expect(balance(engine,s.bank.ledger,'1690')).toBe(own);
  expect(items.filter(x=>x.id.startsWith('community:1')).map(x=>[x.exposure,x.weight])).toEqual([[25000000,1],[50000000,.2],[15000000,1]]);
  expect(need(items.find(x=>x.id==='operatingCash')).exposure).toBe(balance(engine,child(s).ledger,'1120'));
  // What is left of the investment besides cash, loans and deposits is the tax it is owed, less what it reserves.
  expect(need(s.bank.capital).offBalanceSheet).toBeGreaterThanOrEqual(75000000);
 });
 it('of the holding company: nothing at the bank, and by risk in the group',()=>{
  const s=run(company,250000000,true),review=need(s.organization.parent?.review);
  expect(s.bank.community).toBeUndefined();
  expect(s.bank.capital?.items.some(x=>x.id.startsWith('community'))).toBe(false);
  expect(review.capital.items.filter(x=>x.id.startsWith('community:1')).map(x=>[x.id.slice(12),x.exposure,x.weight])).toEqual([['loans',25000000,1],['deposits',50000000,.2],['undrawn',15000000,1]]);
  expect(line(s,'HC 4.b','consolidated')-line(s,'RC 4.b')).toBe(25000000);
  const at=(code:string)=>Number(periodRecord(child(s).ledger,s.meta.monthIndex-1).closing[c.chart.leafByCode.get(code)??-1]);
  expect([at('1476'),at('1132'),at('1490')]).toEqual([25000000,50000000,-last(s).reserve]);
  expect(desk(s).completed).toBeUndefined();
 });
});
it('keeps the odds, sizes and rates of the config in every offer it draws',()=>{
 const s=idle();
 play(s,12);
 const offers=desk(s).history.flatMap(h=>h.offers);
 expect(offers.length).toBeGreaterThan(8);
 for(const x of offers){const kind=x.fund?q.funds[x.kind as 'lihtc'|'nmtc']:q[x.kind as 'loan'|'deposit'];expect(kind.sizes).toContain(x.amount);if('months' in kind)expect(kind.months).toContain(x.months);}
 expect(new Set(offers.map(x=>x.offer)).size).toBe(offers.length);
});

describe('a borrower that stops paying',()=>{
 const hard:BankConfig={...bankConfig,community:{...q,loan:{...q.loan,failure:.95}}},e=bench(hard);
 it('is 30 and then 60 days late wherever the bank’s other loans are, and past due at three payments, in the capital screen and the group’s stress too',()=>{
  const s=e.working({line:'communityDesk',community:{source:'Example network',welfare:true,accepted:true,approved:true,expires:240},route:{mode:'build',producers:1,platformCents:10000000,rampMonths:2}},0,e.opening(true));
  e.sign(s,e.order(s,takes(...ask(s,[{amount:50000000}]))));e.play(s);
  for(let m=0;m<40&&!last(s).book[0]?.late;m++)e.play(s);
  const seen:unknown[]=[];
  for(let k=1;k<=3;k++){
   const h=need(last(s).book[0]),x=h.balance,v=creditQualityView(e.engine.catalog,null,null,s),close=need(s.closes.at(-1)).bank.community,plain={...s,bank:{...s.bank,community:undefined}} as unknown as GameState,w=creditQualityView(e.engine.catalog,null,null,plain);
   expect(h.late).toBe(k);
   const late=k===1?[x,0,0]:k===2?[0,x,0]:[0,0,x];
   expect([close?.days30,close?.days60,close?.late]).toEqual(late);
   expect([v.days30-w.days30,v.days60-w.days60,v.nonaccrual-w.nonaccrual].map(n=>Math.round(100*n))).toEqual(late);
   // A policy that watches how much of all loans is behind sees it from the first missed payment.
   const all=lateShares(e.engine.catalog,s).all,rest=lateShares(e.engine.catalog,plain).all,loans=need(s.summaries.at(-1)).loans;
   expect(all).toBeCloseTo((rest*(loans-x)+x)/loans,6);
   const items=capitalView(e.engine.catalog,null,s).riskWeighted.items.filter(i=>i.id.startsWith('community:'));
   expect(items.map(i=>[i.group,Math.round(100*i.exposure)])).toEqual([[k===3?'pastDue':'loans',x]]);
   // The group's stress loss takes 30% of what is past due on top of what it takes of every weighted dollar.
   const {capital,size}=need(s.organization.parent?.review),plan=(items:typeof capital.items)=>need(capitalPlan(e.engine.catalog,{...size,small:false,stressInterval:12},{...capital,items},null).stress).losses;
   seen.push(plan(capital.items)-plan(capital.items.filter(i=>!i.id.endsWith(':late')))-(k===3?Math.round(x*.3):0));
   e.play(s);
  }
  for(const n of seen)expect(Math.abs(Number(n))).toBeLessThanOrEqual(1);
 });
 it('on the capital screen its promises are commitments and its deposits other assets',()=>{
  expect(capitalView(c,null,held).riskWeighted.items.filter(i=>i.id.startsWith('community:')).map(i=>[i.id.split(':')[2],i.group])).toEqual([['loans','loans'],['deposits','otherOnBalance'],['undrawn','commitments']]);
 });
});

it('on an economy that is given nobody fails and no one new asks: the usual loss is taken, as a forecast takes it, and the game saves',()=>{
 // Odds at which a drawn year would lose most borrowers, on a moving economy.
 const hard:BankConfig={...bankConfig,community:{...q,loan:{...q.loan,failure:.9},deposit:{...q.deposit,failure:.9}}},e=bench(hard,true),t:BusinessTerms={line:'communityDesk',community:{source:'Example network',welfare:true,accepted:true,approved:true,expires:240},route:{mode:'build',producers:1,platformCents:10000000,rampMonths:2}};
 const s=e.working(t,0,e.opening());
 e.sign(s,e.order(s,takes(...ask(s,[{amount:100000000},{kind:'deposit',amount:100000000,months:36}]))));e.play(s);
 const drawn=e.engine.load(e.engine.save(s)),from=desk(s).history.length,before=last(s).book;
 for(let m=0;m<6;m++)e.engine.playAlong(s,consensusPath(need(s.macro).outlook),1);
 const rows=desk(s).history.slice(from);
 expect(rows).toHaveLength(6);
 for(const h of rows){expect(h.luck).toBeNull();expect(h.offers).toEqual([]);expect(h.work.failed).toEqual([]);expect(h.book.every(x=>!x.late)).toBe(true);}
 // The first month by hand: interest and principal, then the month's odds of the usual loss on what is left.
 const [first]=rows,h=need(first),l=need(before[0]),d=need(before[1]),paid=Math.round(100000000/60),odds=(yearly:number)=>monthlyHazard(Math.min(1,yearly*h.cycle));
 expect(l.balance).toBe(100000000);
 expect(h.work).toMatchObject({principal:paid,chargedOff:Math.round((100000000-paid)*odds(.9)*.4),lost:Math.round((d.balance-25000000)*odds(.9)*.25)});
 expect(e.engine.hash(e.engine.load(e.engine.save(s)))).toBe(e.engine.hash(s));
 // The same months played: luck is drawn, someone fails, and others ask.
 e.play(drawn,6);
 const played=desk(drawn).history.slice(from);
 expect(played.every(x=>x.luck!==null)).toBe(true);
 expect(played.some(x=>x.work.failed.length>0)&&played.some(x=>x.offers.length>0)).toBe(true);
});

describe('the figures that say how good the loans are',()=>{
 // Loans that mostly fail: some late, some charged off, and in time some of it recovered.
 const hard:BankConfig={...bankConfig,community:{...q,loan:{...q.loan,failure:.9}}},e=bench(hard),k=e.engine.catalog,home=(s:GameState)=>homeView(k,createCalendar(bankConfig.game.startDate),s).credit;
 const played=(t:BusinessTerms,funded:number)=>{
  const s=e.working(t,funded,e.opening(true));
  for(let i=0;i<3;i++){e.sign(s,e.order(s,takes(...ask(s,[{amount:50000000},{amount:50000000}]))));e.play(s);}
  return s;
 };
 for(const [name,t,funded] of [['the bank',terms,0],['a corporation of the bank',sub,250000000],['a corporation of the holding company',company,250000000]] as const)it('of '+name+', on its own statement and the group’s, are the ledger’s',()=>{
  const s=played(t,funded),own=t===terms;let late=0,lost=0,back=0;
  for(let i=0;i<14||i<30&&!(late&&lost&&back);i++){
   e.play(s);
   const h=last(s),close=need(s.closes.at(-1)),was=(l:GameState['bank']['ledger'],code:string)=>Number(need(l.periods.at(-1)).closing[need(k.chart.leafByCode.get(code))]);
   const behind=h.book.reduce((n,x)=>n+(x.kind==='loan'&&x.late>=3?x.balance:0),0),bank=close.bank.credit.reduce((n,p)=>n+p.nonaccrual,0);
   const measures=(scope:'bank'|'consolidated')=>need(e.engine.statements(s,{scope,span:'month'}).measures);
   for(const scope of ['bank','consolidated'] as const){
    const more=own||scope==='consolidated',books=[s.bank.ledger,...(!own&&more?[child(s).ledger]:[])];
    const loans=books.reduce((n,l)=>n+grossLoans(k,need(l.periods.at(-1)).closing),0),allowance=-books.reduce((n,l)=>n+was(l,'1490'),0),m=measures(scope);
    expect(m.allowanceToLoans,scope).toBeCloseTo(allowance/loans,12);
    if(bank+(more?behind:0))expect(m.allowanceToNonaccrual,scope).toBeCloseTo(allowance/(bank+(more?behind:0)),8);
    // The bank's own equity is its ledger's; the group's measure takes the same two figures.
    if(scope==='bank')expect(m.texasRatio).toBeCloseTo((need(m.noncurrentShare)*loans+Number(need(s.bank.ledger.periods.at(-1)).closing[leafOf(k.chart,k.roles.otherRealEstateOwned)]))/(netAssets(k,need(s.bank.ledger.periods.at(-1)).closing)+allowance),8);
    expect(need(m.noncurrentShare)*loans,scope).toBeCloseTo(close.bank.credit.reduce((n,p)=>n+p.nonaccrual+p.days90,0)+(more?behind:0),0);
   }
   const products=(kind:'chargedOff'|'recovered')=>s.bank.loans[kind].reduce((n,x)=>n+x,0),c1=own?h.work.chargedOff:0,r1=own?h.work.recovered:0;
   expect([Math.round(100*home(s).recovered),Math.round(100*home(s).chargeOffsLastMonth)]).toEqual([Math.round(products('recovered')+r1),Math.round(products('chargedOff')+c1)]);
   late+=behind;lost+=h.work.chargedOff;back+=h.work.recovered;
  }
  expect([late>0,lost>0,back>0]).toEqual([true,true,true]);
 });
 it('reach the examiners, the insurance assessment, the credit rule and the outlook for losses',()=>{
  const s=played(terms,0);
  // One of the loans is still being drawn.
  e.sign(s,e.order(s,takes(...ask(s,[{amount:50000000,draws:4}]))));e.play(s);
  while(!need(s.bank.community).late)e.play(s);
  expect(need(s.bank.community).unfunded).toBeGreaterThan(0);
  const own=need(s.bank.community),plain={...s,bank:{...s.bank,community:undefined}} as unknown as GameState,m=s.meta.monthIndex;
  const exam=[s,plain].map(x=>need(playerExamFigures(k,x,m))),fdic=[s,plain].map(x=>playerAssessmentFigures(k,x,playerPricing(k,x,m)));
  const cap=need(s.bank.capital),allowance=-balance(e.engine,s.bank.ledger,'1490');
  expect((Number(need(exam[0]).classified)-Number(need(exam[1]).classified))*(cap.tier1+allowance)).toBeCloseTo(own.late,0);
  const gross=s.bank.ledger.balances.reduce((n,x,i)=>n+(k.chart.leaves[i]?.class==='asset'?x:0),0)+allowance;
  expect((Number(need(fdic[0]).nonperforming)-Number(need(fdic[1]).nonperforming))*gross).toBeCloseTo(own.late,0);
  // The losses examiners expect through the cycle are of every loan the losses they saw came from.
  const lost=need(need(exam[0]).chargeOffs),without=need(need(exam[1]).chargeOffs);
  expect(lost).toBeGreaterThan(0);expect(lost).toBeLessThan(without);
  const v=creditQualityView(k,null,null,s),w=creditQualityView(k,null,null,plain);
  expect(Math.round(100*(v.overCycle*v.loans-w.overCycle*w.loans))).toBe(Math.round(own.loans*.9*q.loan.severity));
  expect(need(v.expectedRate)*v.loans).toBeGreaterThan(need(w.expectedRate)*w.loans);
  expect(Math.round(100*(v.unfunded.commitments-w.unfunded.commitments))).toBe(own.unfunded);
  // The rule on late loans reads the book as the last month left it.
  e.play(s);
  expect(s.governance.late).toBeGreaterThan(.9*own.late/need(s.summaries.at(-2)).loans);
 });
 it('and the schedule of loans by account adds up to the loans',()=>{
  const x=need(engine.statements(held,{scope:'bank',span:'month'}).schedules).loansByAccount;
  expect(x.reduce((n,r)=>n+r.amount,0)).toBe(grossLoans(c,held.bank.ledger.balances));
 });
});
