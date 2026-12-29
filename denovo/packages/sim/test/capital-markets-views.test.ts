/**
 * What the reports and the forecast say of the capital markets lines (catalog 32 and 33; 9.P1): closed
 * views of a month, a quarter, the year to date, a year and the last twelve months tie to the statements
 * of every entity, and a forecast goes on with what is held, asks nobody and changes nothing.
 */
import {bankConfig} from '@denovo/config';
import {describe,expect,it} from 'vitest';
import {leafOf} from '../src/accounting/coa';
import {credit,debit,openPeriod,post} from '../src/accounting/ledger';
import {cents} from '../src/core/money';
import type {GameState} from '../src/index';
import {COSTLY} from './costly-config';
import {ask as askMunicipal,balance,bench,bounds as municipalBounds,child,company,desk,last,need,take as takeMunicipal} from '../bin/capital-markets';
import {ask,bankBench,bounds,order,take} from '../bin/investment-bank';

const muni=bench(),bank=bankBench(),{engine}=muni,c=engine.catalog;
const cached=(make:()=>GameState)=>{let bytes:Uint8Array|undefined;return ()=>engine.load(bytes??=engine.save(make()));};
type Close=ReturnType<typeof last>;
/** Fourteen months of work of each line, a sale that ends, a loss, and months of nothing. */
const worked=(name:'muniDealer'|'muniDealerCompany'|'investmentBank')=>cached(()=>{
 const s=name==='investmentBank'?bank.working():muni.working(name==='muniDealer'?undefined:company);
 for(let i=0;i<14;i++){
  if(name==='investmentBank')bank.sign(s,order(s,{takes:ask(s,...i%3===0?[{ask:'corporate' as const},{ask:'company' as const}]:i%3===1?[{ask:'placement' as const},{ask:'equity' as const}]:[{ask:'placement' as const}]).map(take)}));
  else if(i%3<2)muni.sign(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:askMunicipal(s,{security:'go',par:150000000}).map(takeMunicipal)}});
  else askMunicipal(s);
  muni.play(s);
 }
 return s;
});
const games={muniDealer:worked('muniDealer'),muniDealerCompany:worked('muniDealerCompany'),investmentBank:worked('investmentBank')};

describe('closed views',()=>{
 for(const [line,make] of Object.entries(games))it('tie the line to the statements, cash, equity, tax and capital of every entity over every span: '+line,()=>{
  const s=make(),sub=line!=='muniDealer',at=(l:GameState['bank']['ledger'],m:number)=>need(l.periods[m-(l.firstPeriod??-1)]);
  for(const span of ['month','quarter','ytd','year','trailing'] as const)for(const method of ['revenue','rwa'] as const){
   // A year is a calendar year closed; the last one the desk worked through ended in December.
   const to=span==='year'?s.meta.monthIndex-1-((s.meta.monthIndex-1-5)%12):s.meta.monthIndex-1;
   const view=engine.profitability(s,{method,span,to}),rows=desk(s).history.filter(h=>h.month>=view.from&&h.month<=view.to),months=view.to-view.from+1;
   const x=need(view.health.find(x=>x.name===line)),sum=(f:(h:Close)=>number)=>rows.reduce((n,h)=>n+f(h),0);
   // The desk's own closes, added up here. A subsidiary's row also has what it paid for its setup; its owner's share of the result stands against it.
   const own=sub?need(engine.profitability(s,{method,span,to,entity:child(s).id}).health.find(x=>x.name===line)):x,setup=sub?child(s).history.filter(h=>h.period>=view.from&&h.period<=view.to&&h.order?.action==='commit').reduce((n,h)=>n+Number(h.order?.amount),0):
    s.entityBooks?.underwriters?.[0]?.paid!==undefined&&Number(s.entityBooks.underwriters[0].paid)>=view.from&&Number(s.entityBooks.underwriters[0].paid)<=view.to?10000000:0;
   expect(own).toMatchObject({fees:sum(h=>h.fee+h.trading),interestIncome:sum(h=>h.interest),direct:sum(h=>h.cost+h.execution+h.payout)+setup,payout:sum(h=>h.payout)});
   expect(own.rwa).toBeCloseTo(sum(h=>h.rwa)/months,0);
   // Nothing is left over: line by line the view is the statement (it refuses to be drawn otherwise), and transfer prices and shared costs come to nothing across it.
   expect([view.totals.ftp,view.totals.allocated,view.totals.overhead]).toEqual([0,0,0]);
   expect(view.health.reduce((n,x)=>n+x.net,0)).toBe(view.statement.income.totals.netIncome);
   expect(view.health.reduce((n,x)=>n+x.tax,0)).toBe(view.statement.income.totals.incomeTax);
   // Return on capital is the year's pace of its net over its capital, set beside the cost of equity.
   expect(x.raroc).toBeCloseTo(x.net*12/months/x.capital,12);
   if(x.roe!==null)expect(x.roe).toBeCloseTo(x.net*12/months/(x.capital-x.operational),12);
   expect(x.spread).toBe(x.coe===null||x.raroc===null?null:x.raroc-x.coe);
   if(!sub)continue;
   // The subsidiary's own statements: its cash and equity moved by what the desk did, its orders and its tax, and by nothing else.
   const books=engine.profitability(s,{method,span,to,entity:child(s).id}).statement,l=child(s).ledger,orders=child(s).history.filter(h=>h.period>=view.from&&h.period<=view.to).reduce((n,h)=>n+(h.order?.action==='capitalize'?h.order.amount:0),0);
   const eq=(m:number)=>['3110','3120','3210'].reduce((n,code)=>n-Number(at(l,m).closing[leafOf(c.chart,code)]),0);
   expect(eq(view.to)-eq(view.from-1)).toBe(orders+books.income.totals.netIncome);
   const paid=sum(h=>h.paid),moved=sum(h=>h.interest+h.fee+h.sales.reduce((n,v)=>n+v.proceeds,0)+h.placed.reduce((n,v)=>n+v.proceeds+v.dumped,0)-h.bought-h.execution-h.payout);
   expect(books.cashFlow.closing-books.cashFlow.opening).toBe(orders-setup+moved-paid-child(s).history.filter(h=>h.period>=view.from&&h.period<=view.to).reduce((n,h)=>n+h.flows.paid-h.flows.refunded,0));
  }
  // The group is the bank, the holding company and the subsidiary, and nothing is counted twice.
  const book=(scope:'bank'|'consolidated'|'parent')=>engine.statements(s,{scope,span:'trailing'});
  const own=sub?engine.profitability(s,{method:'revenue',span:'trailing',entity:child(s).id}).statement.income.totals:null;
  if(own){
   expect(book('consolidated').income.totals.noninterestIncome-book('bank').income.totals.noninterestIncome).toBe(own.noninterestIncome);
   expect(book('consolidated').income.totals.interestIncome-book('bank').income.totals.interestIncome).toBe(own.interestIncome);
   expect(book('consolidated').income.totals.netIncome).toBe(book('parent').income.totals.netIncome);
  }
  expect(JSON.stringify(book(sub?'consolidated':'bank'))).toContain(sub?'HI 5.d.(2)':'RI 5.d.(2)');
  // What the bank is charged for a department's bonds is Treasury's income, and a subsidiary is charged nothing.
  const charge=desk(s).history.slice(-12).map(h=>need(engine.profitability(s,{method:'revenue',span:'month',to:h.month}).health.find(x=>x.name===line))).reduce((n,x)=>n+x.ftp,0);
  if(sub)expect(charge).toBe(0);else expect(charge).toBeLessThan(0);
 });
});

describe('forecasts',()=>{
 const patch=(s:GameState,banking:boolean)=>({underwriting:{id:1,month:s.meta.monthIndex,policy:banking?bounds:municipalBounds}});
 for(const [line,make] of Object.entries(games))it('go on with what is held and in hand to its end, ask nobody, and are the same from the worker’s copy: '+line,()=>{
  const s=make(),banking=line==='investmentBank',h=last(s),before=engine.hash(s),bytes=engine.save(s);
  expect(h.inventory).toBeGreaterThan(0);
  expect(h.engagements?.length??0).toBe(banking?2:0);
  const here=engine.forecast(s,{months:12}),there=engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:12});
  expect(there).toEqual(here);
  // Nothing of the game moved: neither its state nor what it plays next.
  expect(engine.hash(s)).toBe(before);
  expect(engine.save(s)).toEqual(bytes);
  const seen=here.businesses.map(m=>need(m[0]?.underwriting));
  expect(seen).toHaveLength(12);
  for(const m of seen)expect(m).toMatchObject({offers:[],payroll:banking?13200000:9350000,noise:m.noise.map(()=>0),luck:m.luck.map(()=>1)});
  expect(seen.flatMap(m=>m.deals)).toEqual([]);
  // The book runs down as it does in the game when nobody asks, to nothing.
  const twin=engine.load(bytes);
  if(banking)ask(twin);else askMunicipal(twin);
  need(desk(twin).history.at(-1)).offers=[];
  muni.play(twin);
  expect(need(seen[0])).toMatchObject({inventory:last(twin).inventory,trading:last(twin).trading,interest:last(twin).interest});
  expect(seen.at(-1)?.inventory).toBe(0);
  if(banking)expect(seen.flatMap(m=>m.advised??[])).toHaveLength(2);
 });
 it('set a draft beside the settings in force on the same months, and sign what is on the table only inside its bounds',()=>{
  for(const [line,make] of Object.entries(games)){
   const s=make(),banking=line==='investmentBank';
   const xs=banking?ask(s,{ask:'corporate'},{ask:'placement'}):askMunicipal(s,{security:'go',par:150000000});
   const before=engine.hash(s),mode=desk(s).policy,applied=engine.forecast(s,{months:4}),draft=engine.previewUnderwriting(s,patch(s,banking).underwriting,{months:4});
   expect(draft.result.ok).toBe(true);
   expect(engine.hash(s)).toBe(before);
   const months=(f:typeof applied)=>f.businesses.map(m=>need(m[0]?.underwriting));
   expect(months(applied)[0]?.deals).toEqual([]);
   expect(months(need(draft.forecast))[0]?.deals.map(d=>d.mandate.issuer).sort()).toEqual(xs.map(x=>x.issuer).sort());
   // It earns the fee once, and what is not sold stays a month or two; the settings themselves are not changed.
   const fee=months(need(draft.forecast)).reduce((n,m)=>n+m.fee,0)-months(applied).reduce((n,m)=>n+m.fee,0);
   expect(fee).toBe(months(need(draft.forecast))[0]?.fee);
   expect(desk(s).policy).toEqual(mode);
   muni.sign(s,patch(s,banking));
   expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:4})).toEqual(draft.forecast);
  }
 });
 it('sign nothing while a run goes on, and end with the bank where it fails',()=>{
  const s=games.muniDealer(),xs=askMunicipal(s,{security:'go',par:150000000});
  muni.sign(s,patch(s,false));
  s.runs.player.months=1;s.runs.player.severity=.5;s.runs.player.score=bankConfig.runs.score.certain;
  const seen=engine.forecast(s,{months:3}).businesses.map(m=>need(m[0]?.underwriting));
  expect(xs).toHaveLength(1);
  expect(seen[0]?.evidence.reason).toBe('Funding interruption');
  expect(seen[0]?.deals).toEqual([]);
  // The run the bank is in goes on; it starts none of its own.
  expect(s.runs.player.months).toBe(1);
  // A bank that burns its money, after a loss: the forecast stops in the month it fails, with the desk's month in it, and the worker's copy says the same.
  const costly=bench(COSTLY),x=costly.working();
  costly.send(x,{takes:askMunicipal(x,{security:'go',par:150000000}).map(takeMunicipal)});
  const lose=(y:GameState,amount:number)=>post(c.chart,y.bank.ledger,{period:openPeriod(y.bank.ledger),phase:'opex',source:'test.loss',lines:[debit('8390',cents(amount)),credit(c.roles.cash,cents(amount))]});
  const weak=costly.engine.load(costly.engine.save(x));
  lose(weak,Math.round(need(weak.bank.capital).tier1*.88));costly.play(weak);
  expect(weak.status).toBe('active');
  const ahead=costly.engine.forecast(weak,{months:24}),failure=need(ahead.failure);
  const months=failure.month-weak.meta.monthIndex+1;
  expect(months).toBeGreaterThan(1);expect(months).toBeLessThan(24);
  expect(ahead.months).toHaveLength(months);
  expect(ahead.businesses).toHaveLength(months);
  expect(need(ahead.businesses.at(-1))[0]?.underwriting?.month).toBe(failure.month);
  expect(costly.engine.forecast(costly.engine.loadForecast(costly.engine.forecastPacket(weak)),{months:24})).toEqual(ahead);
  // In the game the same: the month is whole, the bonds are on the books of the bank that failed, and nobody plays on.
  lose(x,need(x.bank.capital).tier1);costly.play(x);
  expect(x.status).toBe('failed');
  expect(last(x).month).toBe(x.meta.monthIndex-1);
  expect(balance(costly.engine,x.bank.ledger,'1350')).toBe(last(x).inventory);
  const over=costly.engine.load(costly.engine.save(x));
  expect(()=>costly.engine.advanceMonth(over)).toThrow(/game is over/);
 });
 it('leaves a bank’s forecast alone for whatever its nonbank subsidiary holds, but for the group',()=>{
  const s=games.investmentBank(),none=engine.load(engine.save(s));
  muni.sign(s,{business:{id:1,month:s.meta.monthIndex,action:'runoff'}});
  const [a,b]=[engine.forecast(s,{months:3}),engine.forecast(none,{months:3})];
  expect(a.months.map(m=>m.totalAssets)).toEqual(b.months.map(m=>m.totalAssets));
  expect(bankConfig.investmentBank.team.own).toEqual([1,2,2]);
 });
});
