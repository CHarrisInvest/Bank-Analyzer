import {describe,expect,it} from 'vitest';
import {CRA_RATINGS} from '@denovo/config';
import {money as currency,type GameState} from '../src/index';
import {servicesBehind} from '../src/businesses/data-services';
import {exposure} from '../src/businesses/powers';
import {periodRecord} from '../src/accounting/ledger';
import {asking,bench,CAPITAL,child,desk,last,need,paper,QUIET,rent,route,terms,windDown,with_} from '../bin/data-services';
import {setup} from '../bin/servicing';

/** A processor paid ten times the usual price, so that it soon earns, in a world where nothing goes wrong but what the test does. */
const quiet={convert:{slip:1e-12},outage:{annual:1e-12},leave:{cause:1e-12,term:1e-12,recession:1e-12},failure:{annual:1e-12,stress:1e-12}} as const;
const dear=with_({...quiet,late:{monthly:1e-12,stress:1e-12},price:{account:3000}}),b=bench(dear),{engine,play,sign}=b,ask=asking(dear.dataServices);
const again=(s:GameState)=>engine.load(engine.save(s)),at=(s:GameState)=>s.meta.monthIndex;
const entity=(s:GameState)=>need(need(engine.businesses(s).cases[0]).entity),capacity=(s:GameState)=>need(need(engine.businesses(s).cases[0]).dataServices).free;
const money=(s:GameState,action:'capitalize'|'commit'|'advance'|'distribute',amount:number)=>engine.submitDecisions(s,{entityOrders:[{id:1,month:at(s),action,amount}]}).ok;
const close=(s:GameState,action:'runoff'|'restart')=>engine.submitDecisions(s,{business:{id:1,month:at(s),action}}).ok;
type Tax=ReturnType<typeof child>['history'][number]['tax'];
const due=(s:GameState)=>last(s).unpaid+last(s).owed;
const settled=(s:GameState)=>s.entityBooks?.children.find(x=>x.scope===1)?.history.at(-1)?.order;

/** Formed and funded, and not yet set up. */
const forming=b.clear(b.launch());
sign(forming,{entityOrders:[{id:1,month:at(forming),action:'capitalize',amount:CAPITAL}]});play(forming);
/** Two clients live and earnings kept. */
const working=b.working(terms,300000000);
sign(working,{dataServices:{id:1,month:at(working),policy:{mode:'manual',people:7,most:7,steps:1}}});play(working,2);
sign(working,{dataServices:{id:1,month:at(working),signs:ask(working,{accounts:60000},{accounts:33600}).map(paper)}});
for(let i=0;i<40&&entity(working).distributionCeiling<5000000;i++)play(working);
/** Nobody served, and all it had spent on platform: the first bill it could not pay, then stopped. */
const unpaid=b.working(terms,210000000);
while(rent(b,unpaid));
while(!last(unpaid).unpaid)play(unpaid);
const stopped=again(unpaid);play(stopped);
const closing=again(unpaid);close(closing,'runoff');play(closing);
const leaving=again(working);close(leaving,'runoff');play(leaving);
const gone=windDown(b,again(working));
const states:Record<string,GameState>={forming,working,unpaid,stopped,closing,leaving,gone};

describe('every state by every order',()=>{
 /** What is accepted as it is signed is done when the month is played, and the month saves, loads and plays on alike; the rest is refused at once. */
 const TAKEN:Record<string,string[]>={
  forming:['capital','commit','advance','exit'],
  working:['capital','advance','dividend','exit','step','sign'],
  unpaid:['capital','exit'],stopped:['capital','exit'],closing:['due'],leaving:[],gone:['dividend'],
 };
 const orders:Record<string,(s:GameState)=>[()=>boolean,(before:GameState,s:GameState)=>void]>={
  // The board weighs what goes in against the parent's own equity: $2,000,000 at once here.
  capital:s=>[()=>money(s,'capitalize',Math.min(200000000,capacity(s))),(o,z)=>{expect(settled(z)).toMatchObject({action:'capitalize',amount:Math.min(200000000,capacity(o))});}],
  'capital over':s=>[()=>money(s,'capitalize',capacity(s)+1),()=>{}],
  due:s=>[()=>b.engine.businesses(s).cases[0]?.status==='runoff'&&!!s.entityBooks?.dataServices&&money(s,'capitalize',Math.max(1,due(s))),(o,z)=>{expect(settled(z)).toMatchObject({action:'capitalize',amount:due(o)});}],
  'due over':s=>[()=>b.engine.businesses(s).cases[0]?.status==='runoff'&&money(s,'capitalize',due(s)+1),()=>{}],
  commit:s=>[()=>money(s,'commit',exposure(route)),(_,z)=>{expect(desk(z).paid).toBe(at(z)-1);}],
  advance:s=>[()=>money(s,'advance',1000000),(_,z)=>{expect(settled(z)).toMatchObject({action:'advance'});}],
  dividend:s=>[()=>money(s,'distribute',Math.max(1,entity(s).distributionCeiling)),(o,z)=>{expect(settled(z)).toMatchObject({action:'distribute',amount:entity(o).distributionCeiling});}],
  'dividend over':s=>[()=>money(s,'distribute',entity(s).distributionCeiling+1),()=>{}],
  restart:s=>[()=>close(s,'restart'),(_,z)=>{expect(z.businesses.cases[0]?.status).toBe('effective');}],
  exit:s=>[()=>close(s,'runoff'),(_,z)=>{expect(z.businesses.cases[0]?.status).toBe('runoff');}],
  step:s=>[()=>engine.submitDecisions(s,{dataServices:{id:1,month:at(s),step:true}}).ok,(_,z)=>{expect(last(z).ordered).toBe(true);}],
  sign:s=>[()=>{const d=s.entityBooks?.dataServices?.[0];return !!d?.history.at(-1)?.input.draws&&d.exit===undefined&&engine.submitDecisions(s,{dataServices:{id:1,month:at(s),signs:ask(s,{accounts:5300}).map(paper)}}).ok;},(_,z)=>{expect(last(z).signs.length).toBe(1);}],
 };
 it.each(Object.keys(states))('%s',name=>{
  const from=need(states[name]),taken:string[]=[];
  for(const [order,make] of Object.entries(orders)){
   const s=again(from),before=again(from),[give,done]=make(s);
   if(!give())continue;
   taken.push(order);
   const kept=again(s);
   play(s);play(kept);
   done(before,s);
   expect(engine.hash(kept),order).toBe(engine.hash(s));
   expect(engine.hash(again(s)),order).toBe(engine.hash(s));
  }
  expect(taken).toEqual(TAKEN[name]);
 });
});

describe('the cure of a stop',()=>{
 it('is money for what is due, whatever happens to the debt meanwhile, and then a restart its owner need not pay the opening for again',()=>{
  const s=again(stopped);
  expect(close(again(s),'restart')).toBe(false);
  let caught=0;
  for(let i=0;servicesBehind(s,1);i++){
   if(i>9)throw Error('No cure');
   const alone=again(s),amount=Math.min(capacity(s),60000000);
   expect(money(s,'capitalize',amount)).toBe(true);
   play(s);play(alone);
   // Taken in the month too in which it catches up by its own cash: the order is judged by what was so as it was signed.
   expect(settled(s)).toMatchObject({action:'capitalize',amount});
   if(!servicesBehind(alone,1))caught++;
  }
  expect(caught).toBe(1);
  // What is left at the holding company would not open another platform, and need not.
  expect(capacity(s)).toBeLessThan(exposure(route));
  const parent=need(s.organization.parent);
  expect(parent.ledger.balances[need(engine.catalog.chart.leafByCode.get('1120'))]).toBeLessThan(exposure(route));
  expect(close(s,'restart')).toBe(true);
  const kept=again(s);play(s);play(kept);
  expect([s.businesses.cases[0]?.status,last(s).input.reason]).toEqual(['effective','']);
  expect(engine.hash(kept)).toBe(engine.hash(s));
 });
 it('is judged by the board without the opening it has paid, where that is over a tenth of the parent’s equity, and by nothing less',()=>{
  // A bank of $16 million and its holding company, which sells shares: over $20 million as it launches, under it once the opening and the first losses are gone.
  const x=bench(QUIET),s=x.engine.newGame({...setup,charter:'national',commonStock:currency.fromDollars(2000000),surplus:currency.fromDollars(14000000)}),month=()=>s.meta.monthIndex;
  x.sign(s,{modes:{securities:'manual',funding:'manual',staffing:'manual'},spareCash:'reserves',securitiesPolicy:{targetCashShareOfAssets:.25},filings:{bhc:true}});x.play(s,4);
  const price=need(x.engine.common(s).prices.find(p=>p.action==='placement')?.quote).price;
  x.sign(s,{common:{action:'placement',authorized:true,issuer:2,shares:12000000,price,minimum:1,settle:month()+2}});x.play(s,4);
  s.supervision.ratings.fill(1);s.cra.ratings[0]=CRA_RATINGS.indexOf('outstanding')+1;s.supervision.nextExam=200;s.supervision.reportDue=-1;
  x.sign(s,{business:{id:1,month:month(),action:'launch',terms}});x.play(s);x.clear(s);
  const free=()=>need(need(x.engine.businesses(s).cases[0]).dataServices).free,pay=(action:'capitalize'|'commit',amount:number)=>{x.sign(s,{entityOrders:[{id:1,month:month(),action,amount}]});x.play(s);};
  pay('capitalize',Math.min(200000000,free()));pay('capitalize',Math.min(200000000,free()));pay('commit',exposure(route));
  while(s.businesses.cases[0]?.status==='effective')x.play(s);
  for(let i=0;servicesBehind(s,1);i++){if(i>9)throw Error('No cure');pay('capitalize',Math.min(free(),60000000));}
  const load=()=>x.engine.load(x.engine.save(s)),restart=(t:GameState)=>x.engine.submitDecisions(t,{business:{id:1,month:month(),action:'restart'}}).ok;
  // The board's own confidence still counts: with none it refuses.
  const doubted=load();doubted.governance.sentiment=0;
  expect(restart(doubted)).toBe(false);
  expect(restart(s)).toBe(true);
  const minute=need(s.governance.minutes.at(-1));
  expect(minute.equity).toBeLessThan(10*exposure(route));
  // What it costs is told as it was, and the limit is a tenth of the parent's equity.
  expect([minute.proposal.cost,minute.decision,minute.accepted]).toEqual([exposure(route),'approved',true]);
  const kept=load();x.play(s);x.play(kept);
  expect([s.businesses.cases[0]?.status,x.engine.hash(kept)]).toEqual(['effective',x.engine.hash(s)]);
 });
});

describe('orders of one month that would undo each other',()=>{
 const refused=(from:GameState,...orders:((s:GameState)=>boolean)[])=>{const s=again(from);return orders.map(o=>o(s));};
 it('are refused whichever comes second: a loan and a contract with a deposit, a dividend and what would spend its cash',()=>{
  const loan=(s:GameState)=>money(s,'advance',1000000),contract=(s:GameState)=>engine.submitDecisions(s,{dataServices:{id:1,month:at(s),signs:ask(s,{accounts:5300}).map(paper)}}).ok;
  expect(refused(working,loan,contract)).toEqual([true,false]);expect(refused(working,contract,loan)).toEqual([true,false]);
 });
 it('keeps the coming month’s costs out of a dividend where cash is the lesser, and takes no step beside it',()=>{
  // At twenty times the usual price a month's bills are most of what it has earned, and are not paid yet.
  const high=with_({...quiet,late:{monthly:1e-12,stress:1e-12},price:{account:6000}}),x=bench(high),s=x.working(terms,210000000),view=()=>need(need(x.engine.businesses(s).cases[0]).entity);
  x.sign(s,{dataServices:{id:1,month:at(s),policy:{mode:'manual',people:7,most:7,steps:1}}});x.play(s,2);
  x.sign(s,{dataServices:{id:1,month:at(s),signs:asking(high.dataServices)(s,{accounts:60000},{accounts:33600}).map(paper)}});
  for(let i=0;i<30&&!(view().distributionCeiling>0&&view().distributionCeiling<view().retained);i++)x.play(s);
  const {distributionCeiling:most,retained,available}=view(),load=()=>x.engine.load(x.engine.save(s)),ask1=(t:GameState,o:Parameters<typeof x.engine.submitDecisions>[1])=>x.engine.submitDecisions(t,o).ok;
  const home=(amount:number)=>({entityOrders:[{id:1,month:at(s),action:'distribute' as const,amount}]}),step={dataServices:{id:1,month:at(s),step:true as const}};
  expect(most).toBeGreaterThan(0);expect(most).toBeLessThan(Math.min(retained,available));
  expect(ask1(load(),home(most+1))).toBe(false);
  const t=load();
  expect(ask1(t,home(most))).toBe(true);
  expect(ask1(t,step)).toBe(false);
  x.play(t);
  expect(settled(t)).toMatchObject({action:'distribute',amount:most});
  const other=load();
  expect(ask1(other,step)).toBe(true);expect(ask1(other,home(most))).toBe(false);
 });
 it('takes from its owner what is free there to the cent, after the month’s bills of its own',()=>{
  const s=again(working),free=capacity(s);
  expect(free).toBeLessThan(need(s.organization.parent?.review).capacity);
  expect(money(again(s),'capitalize',free+1)).toBe(false);
  expect(money(s,'capitalize',free)).toBe(true);
  play(s);
  expect(settled(s)).toMatchObject({action:'capitalize',amount:free});
 });
 it('refuses as it is signed a contract with no room, no cash or no people, and a commitment it cannot pay',()=>{
  const sized=(s:GameState,accounts:number)=>engine.submitDecisions(s,{dataServices:{id:1,month:at(s),signs:ask(s,{accounts}).map(paper)}}).ok;
  expect([sized(again(working),5300),sized(again(working),9100)]).toEqual([true,false]);
  const early=b.open(terms,210000000);play(early);
  expect(last(early).input.reason).toBe('Hiring');
  expect(engine.submitDecisions(early,{dataServices:{id:1,month:at(early),step:true}}).ok).toBe(false);
  // All it was given may be committed, and not after a loan's fee has taken the last of it.
  const poor=b.clear(b.launch());
  money(poor,'capitalize',exposure(route)+1000);play(poor);
  expect(money(again(poor),'commit',exposure(route))).toBe(true);
  expect(money(poor,'advance',10000000)).toBe(true);play(poor);
  expect(settled(poor)).toMatchObject({action:'advance'});
  expect(money(poor,'commit',exposure(route))).toBe(false);
 });
});

it('takes no save with a step signed for a desk that owes: no such order can have been given',()=>{
 const put=(from:GameState)=>{const t=structuredClone(from);desk(t).pending={id:1,month:at(t),step:true};try{engine.load(engine.save(t));return 'loads';}catch{return 'refused';}};
 expect(unpaid.businesses.cases[0]?.status).toBe('effective');
 expect([put(working),put(unpaid),put(stopped)]).toEqual(['loads','refused','refused']);
});
describe('income tax',()=>{
 // Clients who pay late, and leave six months' minimum on signing: it has earned, owes tax on it, has not been paid, and holds another client's money while it converts.
 const late=with_({...quiet,late:{monthly:.9,stress:1e-12,lost:40},price:{account:3000,deposit:6}}),slow=bench(late),s=slow.working(terms,210000000);
 const load=(x:GameState)=>slow.engine.load(slow.engine.save(x));
 slow.sign(s,{dataServices:{id:1,month:at(s),signs:asking(late.dataServices)(s,{accounts:33600}).map(paper)}});slow.play(s,2);
 const waiting:GameState[]=[];
 rent(slow,s);
 while(!last(s).accounts||last(s).held>=160000000)slow.play(s);
 // The second signs as the first has used up what it left; its own waits for people, and all the rest is spent on platform.
 slow.sign(s,{dataServices:{id:1,month:at(s),signs:asking(late.dataServices)(s,{accounts:85200}).map(paper)}});slow.play(s);
 for(let i=0;i<19;i++){rent(slow,s);if(child(s).history.at(-1)?.late)waiting.push(load(s));}
 it('waits for cash where bills are still to be paid, never takes a client’s deposit, and is paid as cash comes',()=>{
  const paid=child(s).ledger.periods.length;
  expect(paid).toBeGreaterThan(30);
  // Its clients pay at last: the bills and the tax are paid, and what was left on signing is all there.
  expect([child(s).history.at(-1)?.late,last(s).unpaid]).toEqual([undefined,0]);expect(last(s).held).toBeGreaterThan(0);
  expect(waiting.length).toBeGreaterThan(0);expect(waiting.some(x=>last(x).held>0)).toBe(true);
  for(const x of waiting){
   const row=need(child(x).history.at(-1)),late=need(row.late),cash=Number(periodRecord(child(x).ledger,row.period).closing[need(engine.catalog.chart.leafByCode.get('1120'))]);
   expect(late.federal+late.state).toBeGreaterThan(0);
   // Not a cent was left but what is its clients'.
   expect(cash).toBe(last(x).held);
   expect(servicesBehind(x,1)).toBe(true);
  }
  expect(child(s).tax.payable).toBeGreaterThanOrEqual(0);
  for(const x of child(s).history)expect(Number(periodRecord(child(s).ledger,x.period).closing[need(engine.catalog.chart.leafByCode.get('1120'))])).toBeGreaterThanOrEqual(0);
 });
 it('is part of what its owner may bring while it winds down, to the cent',()=>{
  const x=load(need(waiting[0]));
  slow.sign(x,{business:{id:1,month:at(x),action:'runoff'}});slow.play(x);
  // A client whose conversion is given up has all it left back, though the company cannot pay its suppliers or its tax.
  expect([last(x).refunded,last(x).held]).toEqual([last(need(waiting[0])).held,0]);expect(last(x).paid).toBe(last(x).refunded);
  const {late}=need(child(x).history.at(-1)),{unpaid,owed}=last(x),tax=need(late).federal+need(late).state,bring=(amount:number)=>slow.engine.submitDecisions(load(x),{entityOrders:[{id:1,month:at(x),action:'capitalize',amount}]}).ok;
  expect(tax).toBeGreaterThan(0);
  expect([bring(unpaid+owed+tax),bring(unpaid+owed+tax+1)]).toEqual([true,false]);
 });
 it('is checked on load and in a packet: every figure of its record that was changed is refused',()=>{
  const good=load(s),packet=slow.engine.loadForecast(slow.engine.forecastPacket(s));
  expect(slow.engine.hash(good)).toBe(slow.engine.hash(s));expect(packet.meta.monthIndex).toBe(at(s));
  const bad=(f:(x:ReturnType<typeof child>)=>void)=>{const t=structuredClone(s);f(child(t));try{load(t);return 'loads';}catch{return 'refused';}};
  expect(bad(()=>{})).toBe('loads');
  for(const k of ['federalUnpaid','stateUnpaid','refundDue','payable','receivable','nol','stateNol','ytdTaxableIncome','stateYtdTaxableIncome','ytdCurrentTax','federalCurrent','stateCurrent','nolAtYearStart','stateNolAtYearStart','taxableIncome','currentExpense','recognizedLoss','allowanceForLoansAtLastStep'] as const)expect(bad(x=>{x.tax[k]+=1;}),k).toBe('refused');
  for(const k of ['federalUnpaid','stateUnpaid'] as const)expect(bad(x=>{x.tax[k]-=1;}),k).toBe('refused');
  expect(bad(x=>{x.tax.federalUnpaid+=100;x.tax.stateUnpaid-=100;})).toBe('refused');
  expect(bad(x=>{need(x.history.at(-1)).late={federal:1,state:0};})).toBe('refused');
 });
 it('holds no support, carry or premium in a return of any month: it has no forecast that would release its reserve, and no bonds',()=>{
  const bad=(f:(t:Tax)=>void)=>{const t=structuredClone(s);f(need(child(t).history.at(-9)).tax);try{load(t);return 'loads';}catch{return 'refused';}};
  expect(bad(()=>{})).toBe('loads');
  for(const f of [(t:Tax)=>{t.reserved=false;},(t:Tax)=>{t.carry=1;},(t:Tax)=>{t.premium=1;},(t:Tax)=>{t.federal.forecast=1;},...(['federal','state'] as const).flatMap(k=>[(t:Tax)=>{t[k].supportedLoss=1;},(t:Tax)=>{t[k].supportedTiming=1;}])])expect(bad(f),String(f)).toBe('refused');
 });
});
it('keeps the income of the last three years as their returns give it: a changed figure of any month is refused',()=>{
 const s=again(working);
 while(child(s).history.length<41)play(s);
 const rows=child(s).history,looked=rows.flatMap((r,k)=>r.tax.trailing===null?[]:[k]);
 // None before the 36th close, then the sum of 36 returns, taken at each quarter's end.
 expect(looked[0]).toBeGreaterThanOrEqual(35);
 for(const k of looked){const end=rows.findLastIndex((r,i)=>i<=k&&r.period%3===2);expect(need(rows[k]).tax.trailing).toBe(rows.slice(end-35,end+1).reduce((n,r)=>n+r.tax.federal.base,0));}
 const bad=(k:number)=>{const t=structuredClone(s),{tax}=need(child(t).history[k]);tax.trailing=(tax.trailing??0)+1;try{again(t);return 'loads';}catch{return 'refused';}};
 expect([20,...looked].map(bad)).toEqual([20,...looked].map(()=>'refused'));
 expect(engine.hash(again(s))).toBe(engine.hash(s));
 expect(engine.loadForecast(engine.forecastPacket(s)).meta.monthIndex).toBe(at(s));
});
it('stands in a home state no other table of the game lists',()=>{
 const x=bench(with_(quiet)),s=x.opening();
 s.setup.homeState='PW';
 sign(s,{business:{id:1,month:at(s),action:'launch',terms}});
 x.play(s);x.clear(s);
 expect(s.businesses.cases[0]?.jurisdiction).toBe('PW');
 expect(x.engine.load(x.engine.save(s)).businesses).toEqual(s.businesses);
});
