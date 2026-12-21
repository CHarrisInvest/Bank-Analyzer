import {it,expect} from 'vitest';
import {engine,swap,sign,play,openDesk,tickets} from '../bin/customer-derivatives';
import {oneSwap,participation,prepay,bothOffices,twoOrders,sold,breakOffset,failedDealer,requireValue as need} from '../bin/swap-corrections';
import type {GameState} from '../src/index';
import {leafOf} from '../src/accounting/coa';
import {execute} from '../src/businesses/swaps';

const c=engine.catalog;
const desk=(s:GameState,i=0)=>need(s.entityBooks?.swaps?.[i]);
const last=(s:GameState,i=0)=>need(desk(s,i).history.at(-1));
const pair=(s:GameState)=>need(desk(s).book.pairs[0]);
function reconcile(s:GameState){
 const closing=[0,0,0],codes=['1345','2375','1645'];
 for(const h of desk(s).history){
  const rows=s.bank.ledger.journal.filter(x=>x.period===h.month&&x.source==='swaps.trading');
  const posted=(code:string)=>rows.flatMap(x=>x.lines).reduce((n,l)=>l.account===leafOf(c.chart,code)?n+l.amount:n,0);
  expect(posted('1120')).toBe(h.cash);
  expect(-posted('7186')||0).toBe(h.revenue);
  for(const [i,code] of codes.entries())closing[i]=need(closing[i])+posted(code);
  expect(closing).toEqual([h.assets,-h.liabilities||0,h.margin]);
 }
 expect(codes.map(code=>s.bank.ledger.balances[leafOf(c.chart,code)])).toEqual(closing);
}
it('keeps the entire offset and margin after successive participations, including uneven cents',()=>{
 const s=oneSwap(),control=engine.load(engine.save(s));
 for(const owned of [42955374,21477687,10738843]){
  participation(s,.5);play(control);
  expect(pair(s).underlying).toMatchObject({owned,principal:85910748});
  expect(pair(s).underlying?.share).toBeCloseTo(owned/85910748,12);
  expect(last(s)).toMatchObject({stock:68728598,realized:0,execution:0,fee:0,
   flows:[{clientClose:0,dealerClose:0}],values:last(control).values,margin:last(control).margin});
  if(owned===42955374)expect(last(s)).toMatchObject({margin:1409544,assets:34937,liabilities:34972,cash:-1319,mark:-1});
 }
 reconcile(s);
 engine.load(engine.save(s));
});
it('keeps the borrower and dealer after an early payoff until a separately confirmed termination',()=>{
 const s=oneSwap();
 prepay(s);
 expect(s.bank.loans.material.month.left).toBe(85910748);
 expect(pair(s)).toMatchObject({detached:true,underlying:null,client:{notional:68728598},hedge:{notional:68728598}});
 expect(last(s)).toMatchObject({realized:0,margin:1409544});
 sign(s,{swaps:{month:19,id:1,close:{loan:3,customerConsent:true,dealerConsent:true}}});
 play(s);
 expect(last(s)).toMatchObject({stock:0,margin:0,realized:0,cash:1409544});
 reconcile(s);
});
it('expires at the original maturity before a refinanced file becomes eligible for fresh approval',()=>{
 const s=openDesk(),a=need(tickets(s).find(x=>x.loan===7));
 expect(a).toMatchObject({months:3,notional:37896732});
 expect(engine.submitDecisions(s,{swaps:{month:17,id:1,tickets:[{...a,months:4}]}}).ok).toBe(false);
 sign(s,{swaps:{month:17,id:1,tickets:[a]}});
 play(s,3);
 expect(pair(s)).toMatchObject({cohort:4,underlying:{owned:47370916}});
 play(s);
 expect(last(s)).toMatchObject({month:20,stock:0,margin:0,loss:0});
 play(s);
 expect(s.bank.loans.material.loans.find(x=>x.id===7)).toMatchObject({balance:40265279,cohort:8});
 expect(tickets(s).find(x=>x.loan===7)?.notional).toBe(32212223);
 expect(last(s)).toMatchObject({stock:0,signed:0,fee:0});
 reconcile(s);
});
it('reserves borrower exposure once across desks at both one-cent boundaries regardless of input order',()=>{
 const bytes=engine.save(bothOffices());
 for(const delta of [-1,0,1]){
  const cap=154954770+delta;
  const rows=twoOrders(engine.load(bytes),cap);
  expect(rows).toEqual(twoOrders(engine.load(bytes),cap,true));
  const [first,second]=rows;
  expect(first).toMatchObject({signed:68728598,values:[{customer:33653,addon:0}]});
  expect(second?.tape.loans).toMatchObject([{principal:154900749,relationship:154934402}]);
  for(const h of [second,twoOrders(engine.load(bytes),2e8,false,54021+delta)[1]]){
   if(delta<0)expect(h).toMatchObject({signed:0,fee:0,execution:0,refusals:[{loan:12,reason:'Credit'}]});
   else expect(h).toMatchObject({signed:55192000,values:[{customer:20368,addon:0}]});
  }
 }
});
it('reprices a later desk before admission and rejects corrupt exposure, ownership and hazard observations',()=>{
 const s=bothOffices();
 sign(s,{swaps:{id:2,month:17,tickets:[need(tickets(s)[1])]}});
 play(s);
 sign(s,{swaps:{id:1,month:18,tickets:[need(tickets(s)[0])]}});
 play(s);
 expect(last(s,1).values).toMatchObject([{customer:20536}]);
 expect(last(s).tape.loans).toMatchObject([{principal:154900749,relationship:154921285}]);
 const bytes=engine.save(s);
 for(const field of ['principal','relationship'] as const){
  const broken=engine.load(bytes);
  need(last(broken).tape.loans[0])[field]++;
  expect(()=>engine.load(engine.save(broken))).toThrow();
 }
 for(const field of ['share','hazard'] as const){
  const broken=engine.load(bytes);
  need(last(broken,1).tape.observations[0])[field]=.125;
  expect(()=>engine.load(engine.save(broken))).toThrow();
 }
});
it('keeps a sold borrower at risk with a seeded continuation and no fresh forecast draws',()=>{
 const s=sold(),before=engine.save(s),copy=engine.load(before);
 expect(s.bank.loans.material.loans.some(l=>l.id===11)).toBe(false);
 expect(pair(s).detached).toBe(true);
 expect(pair(s).hazard).toBeCloseTo(.0004621524,9);
 expect(last(s)).toMatchObject({stock:62816248,margin:1313631,values:[{addon:314081,potential:314081}]});
 const projected=engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:1});
 expect(projected.businesses).toMatchObject([[{swaps:{stock:62816248,loss:0,tape:{customerFailures:[]}}}]]);
 expect(engine.save(s)).toEqual(before);
 play(s);play(copy);
 expect(last(s)).toMatchObject({month:19,flows:[{customerDefault:true,bankDefault:false,
  customerCoupon:12954,clientClose:67326,dealerClose:-67326}],loss:80280,mark:57,revenue:-80223,
  cash:1233351,stock:0,margin:0,rwa:0,book:{recoveries:[{amount:32112,due:22}]}});
 play(s,4);play(copy,4);
 expect(desk(s).history.slice(-5).map(x=>x.recovery)).toEqual([0,0,0,32112,0]);
 expect(desk(s)).toEqual(desk(copy));
 reconcile(s);
});
it('nets the posted claim once on joint failure and recovers separately at the contractual delay',()=>{
 const s=sold();
 failedDealer.advance(s,{target:{months:1},stopOn:[]});
 expect(last(s)).toMatchObject({loss:1313631,cash:0,revenue:-1313574,mark:57,assets:0,liabilities:0,margin:0,rwa:0,
  flows:[{customerDefault:true,bankDefault:true,customerCash:0,dealerCash:0}],
  book:{recoveries:[{party:'Silverleaf Development Group',amount:32112,due:22},{party:'clearing',amount:493340,due:22}]}});
 const copy=failedDealer.load(failedDealer.save(s));
 play(copy,5);
 expect(desk(copy).history.slice(-6).map(x=>x.recovery)).toEqual([0,0,0,525452,0,0]);
 reconcile(copy);
});
for(const mode of ['runoff','convert','suspended'] as const)it('restores only a missing offset under '+mode,()=>{
 const s=oneSwap();
 breakOffset(s,mode);
 const m=s.meta.monthIndex,status=mode==='suspended'?'suspended':'runoff';
 const prior=last(s);
 expect(prior).toMatchObject({loss:m===19?1364698:1365429,margin:0,stock:68728598});
 expect(pair(s).hedge).toBeNull();
 expect(engine.submitDecisions(s,{swaps:{id:1,month:m,tickets:[need(tickets(s)[0])]}}).ok).toBe(false);
 const dealer={...swap,dealer:'reserve'};
 expect(engine.submitDecisions(s,{swaps:{id:1,month:m,replace:{loan:3,dealer:{...dealer,reset:3}}}}).ok).toBe(false);
 sign(s,{swaps:{id:1,month:m,replace:{loan:3,dealer}}});
 play(s);
 const h=last(s);
 expect(h).toMatchObject({stock:68728598,fee:0,signed:0,capacity:0,execution:77491,volume:{gross:68728598},
  book:{pairs:[{client:{opened:17,end:29,party:need(prior.book.pairs[0]).client.party},hedge:{opened:m,end:29,party:'reserve',notional:68728598}}]}});
 if(m===19)expect(h).toMatchObject({mark:-27549,assets:35524,liabilities:28136,cash:-1471644,margin:1402708,revenue:-96485});
 const short=execute(c,h,{...h.tape,cash:-h.cash-1},swap,1,prior.book,prior,[]);
 expect(short).toMatchObject({execution:0,margin:0,refusals:[{reason:'Cash or margin'}],book:{pairs:[{hedge:null}]}});
 expect(s.businesses.cases[0]?.status).toBe(status);
 play(s,15);
 expect(desk(s).book).toEqual({pairs:[],recoveries:[],arrears:0});
 expect(s.businesses.cases[0]?.status).toBe(status);
 if(status==='runoff')expect(desk(s).completed).toBeDefined();
 reconcile(s);
 engine.load(engine.save(s));
});
