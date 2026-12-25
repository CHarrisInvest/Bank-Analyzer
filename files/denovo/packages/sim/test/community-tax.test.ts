import {describe,expect,it} from 'vitest';
import {bankConfig} from '@denovo/config';
import {createEngine,type GameState} from '../src/index';
import {closePeriod,credit,debit,openPeriod,periodRecord,post} from '../src/accounting/ledger';
import {carriedCredits,type CreditFlows,type CreditYear} from '../src/bank/tax-credits';
import {restrict} from '../src/bank/limitations';
import {accrueIncomeTax,accrueParentTax,payIncomeTax,type TaxMonth} from '../src/bank/tax';
import {pretaxIncome} from '../src/bank/measures';
import {cents} from '../src/core/money';
import {creditFlows,lossesAhead} from '../src/businesses/community';
import {setup} from '../bin/servicing';
import {communityValuation} from '../src/businesses/community-economics';
import {ask,balance,bench,company,desk,last,need,sub,takes,taxedConfig,terms} from '../bin/community';

const c=createEngine(bankConfig,{checkInvariants:false}).catalog,rate=.21;
/** A bank's books at rest, its return cleared, so that every base below is given by hand. The game opens in July: month 6 is January 2027. */
function blank(){
 const s=createEngine(bankConfig,{checkInvariants:false}).newGame({...setup,charter:'national'}),{bank}=s,t=bank.tax;
 Object.assign(t,{nol:0,stateNol:0,nolAtYearStart:0,stateNolAtYearStart:0,ytdTaxableIncome:0,stateYtdTaxableIncome:0,dtaLossCarryforward:0,valuationAllowance:0,allowanceForLoansAtLastStep:0});
 bank.ledger.balances.fill(0);
 bank.loans.allowance.fill(0);bank.loans.unfunded.fill(0);
 while(openPeriod(bank.ledger)<6)closePeriod(c.chart,bank.ledger);
 return bank;
}
const flows=(o:Partial<CreditFlows>={}):CreditFlows=>({earned:0,taken:[],losses:0,impaired:0,amortized:0,...o});
const fee=c.roles.serviceCharges;
/** A month of the return with this taxable income before funds, in cents, closed as the game closes it. */
function step(bank:ReturnType<typeof blank>,m:number,base:number,credits?:CreditFlows,outlook?:TaxMonth['outlook']){
 const {chart}=c,cash=c.roles.cash;
 if(base)post(chart,bank.ledger,{period:m,phase:'tax',source:'test',lines:base>0?[debit(cash,cents(base)),credit(fee,cents(base))]:[credit(cash,cents(-base)),debit(fee,cents(-base))]});
 if(m%3===0)payIncomeTax(c,bank,m);
 const r=accrueIncomeTax(c,bank,m,{quarterEnd:m%3===2,yearEnd:m%12===5,...(credits?{credits}:{}),...(outlook?{outlook}:{})});
 closePeriod(chart,bank.ledger);
 return r;
}
const at=(bank:ReturnType<typeof blank>,code:string)=>Number(bank.ledger.balances[c.chart.leafByCode.get(code)??-1]);

describe('credits on the bank’s return (17 §§2–4)',()=>{
 it('lower federal tax alone, up to three quarters of it, and the estimates that follow',()=>{
  const plain=blank(),bank=blank();
  for(let m=6;m<9;m++){
   const a=step(plain,m,1000000),z=step(bank,m,1000000,flows({earned:100000}));
   const n=m-5;
   // $10,000 of income a month is $2,100 of federal tax, of which $1,000 of credits pays its part.
   expect([a.federal.current,z.federal.current,z.credits?.used]).toEqual([210000*n,110000*n,100000*n]);
   expect(z.state).toEqual(a.state);
  }
  expect([plain.tax.payable,bank.tax.payable]).toEqual([(210000+60000)*3,(110000+60000)*3]);
  step(bank,9,0,flows({earned:900000}));
  // March's estimate is paid as April opens. Then credits of $12,000 meet $6,300 of tax: $4,725 are used, and $1,725 comes back in the estimate.
  expect(bank.tax.credits?.rows).toMatchObject([{year:2027,earned:1200000,now:472500}]);
  expect([bank.tax.federalCurrent,bank.tax.federalUnpaid,bank.tax.receivable]).toEqual([157500,157500-330000,172500]);
 });
 it('come back when a later loss lowers the tax, and are worth no refund of their own',()=>{
  const bank=blank();
  step(bank,6,1000000,flows({earned:100000}));
  step(bank,7,-2000000);
  expect(bank.tax.credits?.rows).toMatchObject([{earned:100000,now:0}]);
  expect([bank.tax.federalCurrent,bank.tax.payable,carriedCredits(need(bank.tax.credits).rows)]).toEqual([0,0,100000]);
 });
 it('are taken back in full as tax of the year, in a loss year too, and not again in January',()=>{
  const bank=blank();
  for(let m=6;m<18;m++)step(bank,m,1000000,flows({earned:50000}));
  // 2027: $25,200 of tax before credits, $6,000 of them used.
  expect(bank.tax.credits?.rows).toMatchObject([{year:2027,earned:600000,used:600000,now:0}]);
  const july=18+6;
  for(let m=18;m<july;m++)step(bank,m,-100000);
  const r=step(bank,july,-100000,flows({taken:[[2027,200000]]}));
  expect([r.federal.current,r.credits?.back,bank.tax.payable]).toEqual([200000,200000,200000]);
  step(bank,july+1,-100000);
  const september=step(bank,july+2,-100000);
  expect([september.federal.current,september.credits?.back,september.current]).toEqual([200000,200000,0]);
  // October pays it.
  step(bank,july+3,-100000);
  expect([bank.tax.payable,bank.tax.federalUnpaid]).toEqual([0,0]);
  step(bank,28,-100000);
  const december=step(bank,29,-100000);
  expect(december.credits).toMatchObject({back:200000,used:0});
  expect(bank.tax.credits).toMatchObject({back:0,losses:0,saved:0});
  const january=step(bank,30,0);
  expect([january.federal.current,january.credits?.back,january.current]).toEqual([0,0,0]);
  step(bank,31,0);step(bank,32,0);
  expect([step(bank,33,0).federal.unpaid,bank.tax.receivable]).toEqual([0,0]);
 });
 it('the losses funds pass through lower both returns, and a write-off neither',()=>{
  const plain=blank(),bank=blank();
  const a=step(plain,6,1000000),z=step(bank,6,1000000,flows({losses:300000}));
  expect([z.federal.base-a.federal.base,z.state.base-a.state.base]).toEqual([-300000,-300000]);
  expect(z.credits).toMatchObject({losses:300000,saved:Math.round(300000*.21)+Math.round(300000*.06)});
  expect(z.current).toBe(a.current-81000);
  // Impairment is in book income already: the return adds it back.
  const x=blank(),y=step(x,6,600000,flows({impaired:400000}));
  expect([y.federal.base,y.state.base,y.current]).toEqual([1000000,1000000,a.current]);
 });
});

describe('what is carried (17 §4, 10 §2)',()=>{
 /** Three years of income, then credits no tax can yet use. */
 function supported(outlook:NonNullable<TaxMonth['outlook']>,start=0){
  const bank=blank();
  for(let m=6;m<42;m++)step(bank,m,1000000);
  if(start)step(bank,42,1000000,flows({earned:start}));
  return {bank,review:()=>{for(let m=43;m<44;m++)step(bank,m,1000000);return step(bank,44,1000000,undefined,outlook);}};
 }
 const year={pretax:12000000,exempt:0};
 it('is reserved in full until a review, then supported by next year’s tax, in cents',()=>{
  const {bank,review}=supported(()=>year,5000000);
  // $50,000 in January against $2,100 of tax: $1,575 used, the rest carried and reserved.
  expect([carriedCredits(need(bank.tax.credits).rows),bank.tax.valuationAllowance,bank.tax.credits?.support]).toEqual([5000000-157500,5000000-157500,0]);
  const r=review(),carried=5000000-157500*3;
  // $120,000 of income is $25,200 of tax, of which credits may pay $18,900.
  expect(r.credits).toMatchObject({carried,support:1890000});
  expect([bank.tax.valuationAllowance,-at(bank,'1625'),at(bank,'1620')]).toEqual([carried-1890000,carried-1890000,carried]);
  // The release is the month's deferred benefit: what was recognized.
  expect(r.deferred).toBe(-1890000);
  expect(bank.tax.valuationAllowanceInPlace).toBe(false);
  // Between reviews it only falls, by what is used.
  const next=step(bank,45,1000000);
  expect([next.credits?.carried,next.credits?.support]).toEqual([carried-157500,1890000-157500]);
 });
 it('gives timing differences and losses the forward income first, and the losses funds will pass through off it',()=>{
  const {review}=supported(()=>({...year,passed:2000000}),5000000);
  expect(review().credits?.support).toBe(Math.round(10000000*rate*.75));
  expect(supported(()=>({pretax:-1,exempt:0}),5000000).review().credits?.support).toBe(0);
  const s=supported(()=>year,5000000),deductions=1000000;
  s.bank.loans.allowance[0]=deductions;
  s.bank.tax.allowanceForLoansAtLastStep=deductions;
  expect(s.review()).toMatchObject({credits:{support:Math.round(11000000*rate*.75)},federal:{supportedTiming:deductions}});
 });
 it('lapses in December of the twentieth year before anything is measured: no asset, no support, and the loss in that month',()=>{
  const {bank}=supported(()=>year),old=(y:number):CreditYear=>({year:y,earned:3000000,used:0,now:0,lost:0,expired:0,back:0});
  // Carried by hand from 2010, which December 2030 ends, and from 2011.
  bank.tax.credits={rows:[old(2010),old(2011)],back:0,losses:0,saved:0,support:0,expense:0,desks:[]};
  bank.tax.valuationAllowance=6000000;
  post(c.chart,bank.ledger,{period:42,phase:'tax',source:'test',lines:[debit('1620',cents(6000000)),credit('1625',cents(6000000))]});
  for(let m=42;m<53;m++)step(bank,m,m===42?0:-1);
  const before=carriedCredits(need(bank.tax.credits).rows),r=step(bank,53,0,undefined,()=>year);
  expect(before).toBe(6000000);
  expect(bank.tax.credits.rows).toMatchObject([{year:2010,expired:3000000},{year:2011,expired:0}]);
  expect([r.credits?.carried,at(bank,'1620'),-at(bank,'1625')]).toEqual([3000000,3000000+bank.tax.dtaLossCarryforward,bank.tax.valuationAllowance]);
  expect(need(r.credits).support).toBeLessThanOrEqual(3000000);
 });
 it('under a change of owners uses the room losses leave, at 21%, over two years, and carries no room twice',()=>{
  const bank=blank(),t=bank.tax;
  // $5,000 of losses and $4,000 of credits stand as January opens; the owners change that month at a value that gives $6,000 a year.
  Object.assign(t,{nol:500000,nolAtYearStart:500000,stateNol:500000,stateNolAtYearStart:500000,dtaLossCarryforward:135000,valuationAllowance:535000});
  t.credits={rows:[{year:2026,earned:400000,used:0,now:0,lost:0,expired:0,back:0}],back:0,losses:0,saved:0,support:0,expense:0,desks:[]};
  post(c.chart,bank.ledger,{period:6,phase:'tax',source:'test',lines:[debit('1620',cents(535000)),credit('1625',cents(535000))]});
  const value=Math.round(600000/c.config.common.taxExemptRate),limit=restrict(c,t,6,value);
  expect([limit.available,limit.credits]).toEqual([limit.annual,{year:2027,held:0,prior:0,used:0,rest:0}]);
  const spare=limit.annual-500000;
  for(let m=6;m<18;m++)step(bank,m,1000000,m===7?flows({earned:50000}):undefined);
  // Losses take $5,000 of the room first; the rest covers 21% of itself in old credits. The new $500 is free.
  const old=Math.floor(spare*rate+1e-6);
  expect(t.credits.rows).toMatchObject([{year:2026,used:old},{year:2027,used:50000}]);
  expect(need(t.limits)[0]?.federal.carry).toBe(spare-Math.ceil(old/rate-1e-6));
  for(let m=18;m<30;m++)step(bank,m,1000000);
  const second=Math.floor((limit.annual+spare-Math.ceil(old/rate-1e-6))*rate+1e-6);
  expect(t.credits.rows[0]).toMatchObject({used:old+second});
 });
 it('never reaches a parent',()=>{
  const bank=blank();
  const parent={ledger:bank.ledger,tax:structuredClone(bank.tax)};
  const r=accrueParentTax(c,parent,6,6,{quarterEnd:false,yearEnd:false});
  expect([r.credits,parent.tax.credits]).toEqual([undefined,undefined]);
 });
});

// In the game: a bank whose desk holds a share of each fund.
const b=bench(),{engine,play}=b;
const saved=(make:()=>GameState)=>{let bytes:Uint8Array|undefined;return ()=>engine.load(bytes??=engine.save(make()));};
const ready=saved(()=>b.working());
const hold=saved(()=>{const s=ready();b.send(s,takes(...ask(s,[{kind:'nmtc',amount:250000000}])));b.send(s,takes(...ask(s,[{kind:'lihtc',amount:100000000}])));play(s,14);return s;});

describe('a bank that holds two funds',()=>{
 it('ties its register, its ledger, its return and its capital every month, and a load works them again',()=>{
  const s=hold();
  for(let k=0;k<4;k++){
   play(s);
   const h=last(s),m=s.meta.monthIndex-1,record=periodRecord(s.bank.ledger,m),act=(code:string)=>Number(record.activity[c.chart.leafByCode.get(code)??-1]),t=need(s.closes[m]).bank.tax;
   expect(act('9030')).toBe(h.work.amortized);
   expect(h.work.amortized).toBeGreaterThan(0);
   expect(balance(engine,s.bank.ledger,'1478')).toBe(h.stock);
   expect(t.credits).toMatchObject({earned:h.work.credits,amortized:h.work.amortized});
   expect(s.bank.capitalBasis?.dta.lossCarryforward).toBe(s.bank.tax.recognizedLoss+need(s.bank.tax.credits).support);
   // A bank with no tax to pay uses nothing and reserves it all: its result carries the cost alone.
   expect(t.credits).toMatchObject({used:0,support:0,expense:0});
   expect(t.federal.current).toBe(0);
   expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  }
 });
 it('shows credits, amortization and what they did to tax on the desk’s own row',()=>{
  const s=hold(),m=s.meta.monthIndex-1,r=need(engine.profitability(s,{method:'revenue',span:'month'}).health.find(x=>x.name==='communityDesk'));
  expect(r.tax).toBeGreaterThanOrEqual(last(s).work.amortized+need(need(s.closes[m]).bank.tax.credits).expense);
 });
 it('counts the losses its funds have still to pass through, once',()=>{
  const s=hold(),m=s.meta.monthIndex-1,x=need(last(s).book.find(h=>h.kind==='lihtc')?.fund);
  expect(lossesAhead(c,s,m,400)).toBe(x.losses);
  expect(lossesAhead(c,s,m,12)).toBeGreaterThan(0);
  expect(creditFlows(s,m)?.losses).toBe(last(s).work.losses);
 });
 it('goes on in a forecast, takes no new fund there and shows the write-off it should expect',()=>{
  const s=hold(),before=engine.hash(s),f=engine.forecast(s,{months:12});
  expect(engine.hash(s)).toBe(before);
  const closes=f.businesses.map(x=>need(x.find(y=>y.community)?.community));
  expect(closes).toHaveLength(12);
  expect(closes.every(h=>!h.offers.length&&!h.deals.length&&!h.work.failed.length)).toBe(true);
  expect(closes.every(h=>h.work.impaired>0&&h.work.amortized>0)).toBe(true);
  // What would be lost whole, times the month's odds: a new markets fund alone, one in two hundred a year in ordinary times.
  const x=need(last(s).book.find(h=>h.kind==='nmtc')).balance,first=need(closes[0]);
  expect(first.work.impaired).toBeCloseTo(x*(1-Math.pow(1-.005*first.cycle,1/12)),-2);
  const w=engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(w,{months:12})).toEqual(f);
 });
 it('is refused when a save changes a credit, its year, its use, what was recognized or whose it is',()=>{
  const s=hold(),bytes=engine.save(s);
  const broken=(f:(x:GameState)=>void)=>{const x=engine.load(bytes);f(x);try{engine.load(engine.save(x));return false;}catch{return true;}};
  const book=(x:GameState)=>need(x.bank.tax.credits),row=(x:GameState)=>need(book(x).rows[0]),close=(x:GameState)=>need(x.closes.at(-1)?.bank.tax.credits) as Record<string,number>;
  const changes:((x:GameState)=>void)[]=[x=>{row(x).earned++;},x=>{row(x).year--;},x=>{row(x).used++;row(x).earned++;},x=>{row(x).lost++;},x=>{book(x).support++;},x=>{book(x).back++;},x=>{book(x).losses++;},x=>{book(x).saved++;},x=>{book(x).expense++;},
   x=>{delete x.bank.tax.credits;},x=>{close(x).used=Number(close(x).used)+1;},x=>{close(x).carried=Number(close(x).carried)+1;},x=>{close(x).expense=Number(close(x).expense)+1;},
   x=>{const y=need(x.closes.at(-3)?.bank.tax.credits) as Record<string,number>;y.used=Number(y.used)-1;},x=>{last(x).work.credits++;},x=>{last(x).work.taken=[[2027,1]];},x=>{last(x).work.impaired=5;}];
  for(const f of changes)expect(broken(f),f.toString()).toBe(true);
 });
});

const paid=bench(taxedConfig);
let years:Uint8Array[]|undefined;
/** The bank at the end of June of each of four years, a new markets fund signed each July from 2028. */
function taxed(k:number){
 if(!years){
  const s=paid.working();
  paid.play(s,7);years=[];
  for(let i=0;i<4;i++){paid.send(s,takes(...ask(s,[{kind:'nmtc',amount:50000000}])));paid.play(s,11);years.push(paid.engine.save(s));}
 }
 return paid.engine.load(years[k] as Uint8Array);
}
describe('a group with a desk at the bank, one in its corporation and one in the holding company’s',()=>{
 it('ties by month, quarter, year and trailing year, with every credit on the bank’s own return',()=>{
  // A seed whose reviews grant all three.
  const build=()=>b.open(company,250000000,b.open(sub,100000000,b.open(terms,0,b.opening(true,'GROUP-2'))));
  const s=build(),at=(line:string)=>need(s.businesses.cases.find(x=>x.terms.line===line&&x.status==='effective')).id;
  play(s,5);
  const i=need(s.entityBooks?.communities).findIndex(d=>d.id===at('communityDesk'));
  // One list a month for the group: the others hear nothing in this one.
  for(const k of [0,1,2])ask(s,[],k);
  b.sign(s,b.order(s,takes(...ask(s,[{kind:'nmtc',amount:50000000}],i)),i));
  play(s,14);
  const m=s.meta.monthIndex-1;
  expect(need(s.closes[m]).bank.tax.credits?.carried).toBeGreaterThan(0);
  expect(need(s.closes[m]).parent?.tax.credits).toBeUndefined();
  for(const x of need(s.entityBooks).children){expect(x.tax.credits).toBeUndefined();expect(x.history.every(h=>!h.tax.credits)).toBe(true);}
  for(const scope of ['bank','parent','consolidated'] as const)for(const span of ['month','quarter','ytd','trailing'] as const){
   const r=engine.statements(s,{scope,span}),returns=r.returns.reduce((n,t)=>n+t.current+t.deferred+(t.credits?.amortized??0),0);
   expect(returns,scope+span).toBe(r.income.totals.incomeTax);
   expect(r.balance.totalAssets).toBe(r.balance.totalLiabilities+r.balance.totalEquity);
  }
  const bank=engine.statements(s,{scope:'bank',span:'month'}),group=engine.statements(s,{scope:'consolidated',span:'month'});
  const line=(r:typeof bank,name:string)=>need(need(r.schedules).lines.find(x=>x.line===name)).amount;
  expect(line(group,'HI 9')).toBe(group.income.totals.incomeTax);
  expect(line(bank,'RI 9')).toBe(bank.income.totals.incomeTax);
  // Both ways of sharing overhead leave the entity’s own totals alone.
  for(const method of ['revenue','rwa'] as const)expect(engine.profitability(s,{method,span:'month'}).health.length).toBeGreaterThan(3);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  const review=need(s.organization.parent?.review),basis=need(s.bank.capitalBasis);
  expect(review.capital.deductedLossCarryforwardDta).toBeGreaterThanOrEqual(basis.dta.lossCarryforward);
  // The same credit on another return is refused.
  const bytes=engine.save(s);
  for(const move of [(x:GameState)=>{need(x.organization.parent).tax.credits=need(x.bank.tax.credits);},(x:GameState)=>{need(need(x.entityBooks).children[0]).tax.credits=need(x.bank.tax.credits);},
   (x:GameState)=>{const t=need(need(x.closes[m]).parent).tax as {credits?:unknown};t.credits=need(x.closes[m]).bank.tax.credits;}]){
   const x=engine.load(bytes);move(x);
   expect(()=>engine.load(engine.save(x)),move.toString()).toThrow();
  }
 });
});
/** A bank whose desk holds two new markets funds, that then hands its intake to a second desk: a partner's by conversion, or one of its own signed as the first runs off. */
function handed(how:'convert'|'relaunch'){
 const F=taxedConfig.community,calm=bench({...taxedConfig,community:{...F,funds:{...F.funds,monthly:.0001,nmtc:{...F.funds.nmtc,failure:.0001}}}}),s=calm.working();
 calm.play(s,7);
 for(let k=0;k<2;k++){calm.send(s,takes(...ask(s,[{kind:'nmtc',amount:100000000}])));calm.play(s,2);}
 calm.sign(s,how==='convert'?{business:{id:desk(s).id,month:s.meta.monthIndex,action:'convert',counterparty:'lead',bankShare:.4,setupCents:1000000}}:calm.act(s,'runoff',desk(s).id));
 if(how==='relaunch'){calm.play(s);calm.launch(terms,s);}
 calm.clear(s);
 calm.sign(s,calm.fund(s,'commit',how==='convert'?1000000:10000000));
 calm.play(s,6);
 return {calm,s};
}
describe('two desks of the bank',()=>{
 it.each(['convert','relaunch'] as const)('after a %s each shows the credits of its own funds, and is valued on them',how=>{
  const {calm,s}=handed(how),e=calm.engine,at=(i:number)=>desk(s,i),id=at(0).id;
  expect(at(0).exit).toBeDefined();
  calm.sign(s,calm.order(s,takes(...ask(s,[{amount:50000000,months:120}],1)),1));
  calm.play(s,12);
  let tax=0;
  for(let m=s.meta.monthIndex-12;m<s.meta.monthIndex;m++){
   const x=need(need(s.closes[m]).bank.tax.credits);
   expect(x.desks).toEqual([[id,x.expense]]);
   tax+=x.expense;
  }
  expect(tax).toBeLessThan(0);
  const worth=(i:number)=>communityValuation(c,s,need(s.businesses.cases.find(x=>x.id===at(i).id)),at(i));
  const [first,second]=[worth(0),worth(1)];
  // The new desk has one loan and its costs: it loses money, and no credit makes up for it.
  expect(second.net).toBeLessThan(0);
  expect([first.sale.funds>0,second.sale.funds]).toEqual([true,0]);
  expect(e.hash(e.load(e.save(s)))).toBe(e.hash(s));
  if(how==='convert')return;
  // Then the second signs a fund of its own: each bears what its own bring, and the shares are the whole every month.
  calm.sign(s,calm.order(s,takes(...ask(s,[{kind:'nmtc',amount:50000000}],1)),1));
  let both=0;
  for(let k=0;k<14;k++){
   calm.play(s);
   const x=need(need(s.closes[s.meta.monthIndex-1]).bank.tax.credits);
   expect(x.desks.reduce((n,d)=>n+d[1],0)).toBe(x.expense);
   if(x.desks.filter(d=>d[1]).length===2)both++;
  }
  expect(both).toBeGreaterThan(0);
  const z=e.load(e.save(s));
  need(need(z.bank.tax.credits).desks[0]).value++;
  expect(()=>e.load(e.save(z))).toThrow();
 });
});
describe('a bank with tax to pay',()=>{
 it('recognizes what its record supports, takes it out of CET1 in full at the bank, and out of risk weights and leverage',()=>{
  let seen=0;
  for(const k of [0,1,2,3]){
   const s=taxed(k),t=s.bank.tax,x=need(t.credits),cap=need(s.bank.capital),basis=need(s.bank.capitalBasis);
   if(!x.support)continue;
   seen++;
   expect(basis.dta.lossCarryforward).toBe(t.recognizedLoss+x.support);
   expect(cap.deductedLossCarryforwardDta).toBe(t.recognizedLoss+x.support);
   const before=cap.commonStockAndSurplus+cap.retainedEarnings+cap.accumulatedOciIncluded-t.recognizedLoss-x.support-cap.deductedTimingDta;
   expect(cap.cet1).toBe(before-(cap.deductedInvestments??0));
   expect(cap.items.reduce((n,i)=>n+(i.offBalance?0:i.exposure),0)).toBe(cap.totalAssets+basis.allowance-basis.excludedFromAssets-cap.deductedLossCarryforwardDta-cap.deductedTimingDta-(cap.deductedInvestments??0));
   expect(s.bank.tax.valuationAllowance).toBe(t.dtaLossCarryforward+t.dtaTimingDifferences+carriedCredits(x.rows)-t.recognizedLoss-t.recognizedTiming-x.support);
  }
  expect(seen).toBeGreaterThan(0);
 });
 it('gives credits back as tax when a fund fails, pays it with the next estimate, and is worked again on a load',()=>{
  const s=taxed(2);
  let back=0,failed=-1,settled=false;
  for(let m=0;m<24;m++){
   const allowed=s.bank.tax.allowanceForLoansAtLastStep;
   paid.play(s);
   const h=last(s),at=s.meta.monthIndex-1,t=need(s.closes[at]).bank;
   if(h.work.failed.length&&failed<0){
    failed=at;
    expect(h.work.impaired).toBeGreaterThan(0);
    // The write-off is in the month's income and not in its tax base: between the two are the allowance and the funds' losses.
    const pretax=pretaxIncome(paid.engine.catalog,periodRecord(s.bank.ledger,at).activity);
    expect(t.tax.state.base-pretax).toBe(h.work.impaired-h.work.losses+s.bank.tax.allowanceForLoansAtLastStep-allowed);
    const gone=h.work.taken.reduce((n,x)=>n+x[1],0);
    back=need(t.tax.credits).back;
    expect(gone).toBeGreaterThan(0);
    // What no closed year had used is lost; the rest is tax.
    expect(back+need(s.bank.tax.credits).rows.reduce((n,r)=>n+r.lost,0)).toBe(gone);
    expect(t.tax.federal.current).toBeGreaterThanOrEqual(back);
   }
   // The next quarter opens with the payment of all that stood unpaid, what was taken back in it.
   if(failed>=0&&at>failed&&at%3===0&&!settled){
    const {federal,state}=need(s.closes[at-1]).bank.tax;
    expect(federal.unpaid+Math.max(0,state.unpaid)).toBeGreaterThan(0);
    expect(t.flows.paid).toBe(Math.max(0,federal.unpaid)+Math.max(0,state.unpaid));
    settled=true;
   }
   if(failed>=0)expect(paid.engine.hash(paid.engine.load(paid.engine.save(s)))).toBe(paid.engine.hash(s));
   if(failed>=0&&at===failed+4)break;
  }
  expect(failed).toBeGreaterThan(0);
  expect(back).toBeGreaterThan(0);
  expect(settled).toBe(true);
 });
 it('holds old credits to the limit once its owners change, whatever is asked before',()=>{
  const s=taxed(1),{engine:e}=paid,quote=()=>need(e.common(s).prices.find(p=>p.action==='placement')?.quote).price;
  const before=e.hash(s);
  quote();quote();
  expect(e.hash(s)).toBe(before);
  paid.sign(s,{common:{action:'placement',authorized:true,issuer:1,shares:9000000,price:quote(),minimum:1,settle:s.meta.monthIndex+2}});
  paid.play(s,3);
  const [l]=need(s.bank.tax.limits),held=need(l?.credits);
  expect(s.common.registers.at(-1)?.change).toBe(true);
  expect(held.held).toBeGreaterThan(0);
  expect(s.bank.tax.limits).toHaveLength(1);
  for(let m=0;m<14;m++){
   paid.play(s);
   const x=need(need(s.bank.tax.limits)[0]);
   expect(x.credits?.used).toBeLessThanOrEqual(Number(x.credits?.prior)+Math.floor((x.available+x.federal.carry-Math.max(0,x.federal.used-x.federal.priorUse))*rate+1e-6));
   // Now and then, a December and the month after it among them.
   if([0,6,7,13].includes(m))expect(e.hash(e.load(e.save(s)))).toBe(e.hash(s));
  }
  const bytes=e.save(s),z=e.load(bytes),c0=need(need(z.bank.tax.limits)[0]?.credits);
  c0.held++;
  expect(()=>e.load(e.save(z))).toThrow();
 });
 it('takes the losses its funds have still to pass through off the year ahead at each review, on both returns',()=>{
  const s=taxed(3);
  paid.sign(s,paid.order(s,takes(...ask(s,[{kind:'lihtc',amount:250000000}]))));
  let seen=0;
  for(let k=0;k<9;k++){
   paid.play(s);
   const m=s.meta.monthIndex-1,t=s.bank.tax;
   if(m%3!==2||t.forecastPretax===null)continue;
   const passed=lossesAhead(c,s,m,12);
   if(passed)seen++;
   expect(t.forecastPretax-need(t.stateEvidence.forecast)).toBe(passed);
  }
  expect(seen).toBeGreaterThan(0);
 });
 it('packs its open credit years for a forecast, and the forecast goes on from them',()=>{
  const s=taxed(3),e=paid.engine,packed=e.loadForecast(e.forecastPacket(s));
  expect(packed.bank.tax.credits).toEqual(s.bank.tax.credits);
  expect(e.forecast(packed,{months:14})).toEqual(e.forecast(s,{months:14}));
 });
});
