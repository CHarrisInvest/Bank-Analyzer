import {it,expect} from 'vitest';
import fc from 'fast-check';
import {DECISION_AREAS,swapSchema,swapOrder,type SwapOrder} from '@denovo/config';
import {engine,openDesk,play,sign,tickets,swap,route} from '../bin/customer-derivatives';
import {engine as national,opening,play as step,sign as apply} from '../bin/ndfi';
import {type DecisionPatch,type GameState,consensusPath,createEngine} from '../src/index';
import {leafOf} from '../src/accounting/coa';
import {clientValue,clientCoupon,clientPar} from '../src/bank/hedges';
import {shockedRates} from '../src/bank/rate-risk';
import {dealerCall} from '../src/bank/liquidity';
import {inventory,marks,registration,openPair,servicePair} from '../src/businesses/swap-book';
import {study} from '../src/businesses/swap-economics';
import {setup} from '../bin/servicing';

const c=engine.catalog,q=c.config.swaps;
function need<T>(v:T|undefined|null){if(v===undefined||v===null)throw Error('Missing swap evidence');return v;}
const desk=(s:GameState)=>need(s.entityBooks?.swaps?.[0]);
const last=(s:GameState)=>need(desk(s).history.at(-1));
function send(s:GameState,o:Omit<SwapOrder,'id'|'month'>){
 sign(s,{swaps:{id:1,month:s.meta.monthIndex,...o}});play(s);return last(s);
}
const r=need(setup.rates);
const ticket={loan:1,borrower:'client',dealer:swap.dealer,notional:100000000,creditLimit:1e7,months:60,
 approved:true,ecp:true,isda:true,confirmed:true,special:false,maxFixed:.2,maxFee:.01,firm:true} as const;
const pair=openPair(r,0,ticket,swap,.01,0,clientPar(c,r,60),{owned:ticket.notional,share:1,hazard:0});
it('checks strict authority, configuration, duplicate demand and conservative rolling boundaries',()=>{
 for(const x of [{...q,window:11},{...q,special:q.special+1},{...q,extra:1},{...q,schemaVersion:1}])expect(swapSchema.safeParse(x).success).toBe(false);
 for(const a of [[ticket,ticket],[{...ticket,ecp:false}],[{...ticket,notional:.5}],[{...ticket,exemption:true}]])
  expect(swapOrder.safeParse({month:0,id:1,tickets:a}).success).toBe(false);
 const history=[{month:0,gross:q.general-2,special:q.special-1}];
 expect(registration(c,history,12,2,1)).toMatchObject({review:false,headroom:0,specialRoom:0});
 expect(registration(c,history,12,3,1).review).toBe(true);
 expect(registration(c,history,12,2,2).review).toBe(true);
 expect(registration(c,history,13,2,2).total).toBe(2);
});
it('ties opposite prime coupons and clean values on twists and both sides of zero to the cent',()=>{
 fc.assert(fc.property(fc.integer({min:1,max:1e9}),fc.integer({min:1,max:180}),fc.integer({min:-400,max:400}),(notional,end,bps)=>{
  const a={...pair.client,notional,end},b={...a,receiveFixed:false};
  const rates=shockedRates(c,r,{id:'stress',label:'stress',kind:'twist',short:bps/10000,long:-bps/10000});
  expect(clientValue(c,rates,a,0)+clientValue(c,rates,b,0)).toBe(0);
  expect(clientCoupon(a,1,rates.prime).due+clientCoupon(b,1,rates.prime).due).toBe(0);
 }));
 for(const [end,addon] of [[12,0],[13,500000],[60,500000],[61,1500000]] as const)
  expect(marks(c,r,0,{...pair,client:{...pair.client,end}})).toMatchObject({addon,potential:addon});
 expect(clientCoupon({...pair.client,notional:100,fixed:.06},1,0).due).toBe(1);
});
it('recognizes only perfected margin and handles correlated failures, missing loans and partial amortization',()=>{
 const up=shockedRates(c,r,{id:'stress',label:'stress',kind:'parallel',shift:.04});
 const x={...pair,posted:2000000,held:1000000};
 const a=marks(c,up,0,x);
 expect(a.dealer).toBeGreaterThan(x.held);
 expect(a.bank).toBe(a.dealer-x.held+x.posted);
 expect(marks(c,up,0,{...x,terms:{...swap,netting:false}}).bank).toBe(a.dealer+x.posted);
 const obs={loan:1,balance:50000000,share:1,hazard:0,defaulted:false,cohort:0};
 const partial=servicePair(c,up,1,x,obs,false,false);
 expect(partial.pair?.client.notional).toBe(obs.balance);
 expect(partial.clientClose+partial.dealerClose).toBe(0);
 for(const seen of [undefined,{...obs,cohort:1}])
  expect(servicePair(c,up,1,x,seen,false,false).pair?.client.notional).toBe(ticket.notional);
 const both=servicePair(c,up,1,x,{...obs,defaulted:true},true,false);
 expect(both.pair).toBeNull();
 expect(both.loss).toBe(both.dealerCoupon+both.dealerClose+x.posted-x.held);
 expect(both.recoveries).toEqual([{loan:1,due:4,party:swap.dealer,amount:Math.round(both.loss*.4)}]);
 const down=shockedRates(c,r,{id:'stress',label:'stress',kind:'parallel',shift:-.04});
 const bad=servicePair(c,down,1,pair,{...obs,defaulted:true},false,false);
 expect(bad.loss).toBe(bad.clientClose+bad.customerCoupon);
 expect(bad.dealerCash).toBe(-bad.loss);
});
it('books existing ownership once and independently reconstructs gross marks, journal, CEM, margin, FTP and continuation',()=>{
 const s=openDesk(),ts=tickets(s).slice(0,3),a=need(ts[0]);
 const orig=s.bank.hedges.held.length;
 const order={id:1,month:17,tickets:ts};
 for(const invalid of [{...a,notional:1e10},{...a,borrower:'wrong'},{...a,months:36}]){
  expect(engine.submitDecisions(s,{swaps:{...order,tickets:[invalid]}}).ok).toBe(false);
 }
 sign(s,{swaps:order});
 expect(engine.submitDecisions(s,{swaps:order}).ok).toBe(false);
 const copy=engine.load(engine.save(s));
 play(s);play(copy);
 expect(engine.hash(s)).toBe(engine.hash(copy));
 const h=last(s),l=s.bank.ledger;
 expect(h.signed).toBe(143713277);
 expect(h.fee).toBe(502996);
 expect(h.execution).toBe(207485);
 expect(h.mark).toBe(-59);
 expect(h.cash).toBe(-2637669);
 expect(h.values.map(x=>x.client)).toEqual([33653,20368,4893]);
 expect(h.values.reduce((n,x)=>n+x.initial,0)).toBe(2874266);
 expect(s.bank.hedges.held).toHaveLength(orig);
 expect(inventory(c,s).filter(x=>x.eligible&&ts.some(t=>t.loan===x.loan))).toEqual([]);
 const entries=l.journal.filter(x=>x.period===17&&x.source==='swaps.trading');
 expect(entries.length).toBe(1);
 const sum=(code:string)=>need(entries[0]).lines.reduce((n,x)=>n+(x.account===leafOf(c.chart,code)?x.amount:0),0);
 expect(['1120','1345','2375','1645','7186'].map(sum)).toEqual([-2637669,58855,-58914,2933180,-295452]);
 for(const code of ['1345','2375','1645'])expect(l.balances[leafOf(c.chart,code)]).toBe(sum(code));
 expect(need(s.bank.capital).items.filter(x=>x.id.startsWith('swap:')).reduce((n,x)=>n+x.exposure*x.weight,0)).toBeCloseTo(58855+2933180*.2,6);
 expect(dealerCall(c,s.bank,s.rates,.04)).toBe(4908995);
 play(s,3);
 for(const span of ['month','quarter','ytd','trailing'] as const)for(const method of ['revenue','rwa'] as const){
  const report=engine.profitability(s,{span,method});
  expect(report.totals.ftp).toBe(0);
  expect(report.health.find(x=>x.name==='customerSwaps')?.rwa).toBeGreaterThan(0);
 }
 const bytes=engine.save(s);
 for(const field of ['assets','margin','mark','cash','signed','rwa','fee','loss'] as const){
  const broken=engine.load(bytes);
  last(broken)[field]++;
  expect(()=>engine.load(engine.save(broken))).toThrow();
 }
 const corrupt=engine.load(bytes);
 need(desk(corrupt).book.pairs[0]).client.fixed+=.01;
 expect(()=>engine.load(engine.save(corrupt))).toThrow();
});
it('holds approvals and risk through projection, conversion, proposal, runoff and verified expiry',()=>{
 const s=openDesk(),order={id:1,month:17,tickets:tickets(s).slice(0,2)},before=engine.hash(s);
 const preview=engine.previewSwaps(s,order,{months:2});
 expect(engine.hash(s)).toBe(before);
 sign(s,{swaps:order});
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(preview.forecast);
 play(s);
 sign(s,{business:{id:1,action:'offer',month:18,askingCents:1e6,share:1}});
 play(s);
 sign(s,{business:{id:1,action:'convert',month:19,counterparty:'other',bankShare:.6,setupCents:10000}});
 play(s);
 expect(s.businesses.cases[0]?.status).toBe('runoff');
 expect(desk(s).book.pairs.length).toBe(2);
 play(s,15);
 expect(desk(s).completed).toBeDefined();
 expect(s.bank.clientSwaps).toEqual([]);
 engine.load(engine.save(s));
});
it('retains the desk through monitoring failure, renewal, restart and set-all, including long packets',()=>{
 const s=openDesk({line:'customerSwaps',route,swap:{...swap,expires:19}});
 const policy={mode:'manual',fee:.003,utilization:.8,review:false,override:false} as const;
 send(s,{policy});expect(s.businesses.cases[0]?.status).toBe('suspended');
 send(s,{policy:{...policy,mode:'policy',review:true}});
 play(s);
 expect(engine.submitDecisions(s,{business:{month:20,id:1,action:'restart'}}).ok).toBe(false);
 send(s,{renew:{dealer:swap.dealer,accepted:true,expires:180}});
 sign(s,{business:{id:1,month:21,action:'restart'}});play(s);
 expect(s.businesses.cases[0]?.status).toBe('effective');
 sign(s,{style:'chair'});play(s);
 expect(desk(s).policy.mode).toBe('delegated');
 sign(s,{modes:Object.fromEntries(DECISION_AREAS.map(k=>[k,'policy']))});play(s);
 expect(engine.businesses(s).digest.some(x=>x.control==='business.swaps.1')).toBe(true);
 expect(desk(s).policy.mode).toBe('policy');
 play(s,32);
 const packet=engine.loadForecast(engine.forecastPacket(s));
 expect(desk(packet).history).toHaveLength(36);
 expect(engine.forecast(packet,{months:2})).toEqual(engine.forecast(s,{months:2}));
});
it('declines interrupted and overloaded orders without fees, then closes both legs with consent',()=>{
 const s=openDesk();
 expect(send(s,{tickets:[{...need(tickets(s)[0]),firm:false}]})).toMatchObject({fee:0,execution:0,signed:0});
 send(s,{policy:{mode:'manual',review:true,fee:.0035,override:false,utilization:0}});
 expect(send(s,{tickets:tickets(s).slice(0,1)}).refusals[0]?.reason).toBe('Capacity');
 send(s,{policy:{mode:'manual',review:true,fee:.0035,override:false,utilization:1}});
 const offers=tickets(s),a=need(offers[1]);
 const h4=send(s,{tickets:[need(offers[0]),a]});
 expect(h4.refusals).toEqual([{loan:18,reason:'Credit'}]);
 expect(h4.signed).toBe(a.notional);
 const h=send(s,{close:{loan:a.loan,customerConsent:true,dealerConsent:true}});
 expect(h.stock+h.margin+h.liabilities+h.assets).toBe(0);
});
it('keeps office capital, tax and earnings separate and never puts principal in both entities',()=>{
 const s=openDesk({line:'swapOffice',route,swap});
 const h=send(s,{tickets:tickets(s).slice(0,2)});
 expect(h.signed).toBeGreaterThan(0);
 const sub=need(s.entityBooks?.children[0]);
 expect(sub.ledger.balances[leafOf(c.chart,'1345')]).toBe(0);
 expect(s.bank.ledger.balances[leafOf(c.chart,'1345')]).toBe(h.assets);
 expect(engine.profitability(s,{span:'quarter'}).totals.ftp).toBe(0);
 engine.load(engine.save(s));
});
it('keeps proposals and refusals unfunded and respects forced paths and lift-out review',()=>{
 for(const buy of [true,false]){
  const s=opening({line:'customerSwaps',swap:{...swap,accepted:buy},route:buy?
   {mode:'buy',seller:'seller',priceCents:1e6,incomingBookCents:1e8,integrationCents:1e5,integrationRisk:.1}:route});
  expect(s.businesses.cases[0]?.status).toBe(buy?'marketplace':'refused');
  expect(s.entityBooks?.swaps).toBeUndefined();
  national.load(national.save(s));
 }
 const s=opening({line:'customerSwaps',swap,route:{mode:'liftout',producers:1,signingCents:5e6,guaranteesCents:5e6,
  portableClients:4,disputeRisk:.1,attrition:.2,rampMonths:2}});
 step(s,7);expect(last(s).stock).toBe(0);
 apply(s,{style:'chair'});national.playAlong(s,consensusPath(need(s.macro).outlook),1);
 national.load(national.save(s));
});

it('defaults a common dealer once, leaves residual prime risk and never auto-replaces or recovers twice',()=>{
 const s=openDesk({line:'customerSwaps',route:{mode:'partner',counterparty:'provider',bankShare:.8,setupCents:1e6},swap});
 const ts=tickets(s).slice(0,2);
 const h=send(s,{tickets:ts});
 expect(h.partner).toBeGreaterThan(0);
 const stress=createEngine({...c.config,swaps:{...q,dealerDefault:.99999999}},{checkInvariants:true});
 const advance=()=>stress.advance(s,{target:{months:1},stopOn:[]});
 advance();
 const bad=last(s);
 expect(bad.flows.filter(f=>f.bankDefault)).toHaveLength(2);
 expect(bad.loss).toBeGreaterThan(0);
 expect(desk(s).book.pairs.every(x=>!x.hedge)).toBe(true);
 const due=bad.book.recoveries.reduce((n,x)=>n+x.amount,0);
 expect(s.businesses.cases[0]?.status).toBe('suspended');
 const issue=(o:DecisionPatch)=>expect(stress.submitDecisions(s,o).ok).toBe(true);
 issue({business:{id:1,month:19,action:'restart'}});advance();
 const loan=need(ts[0]).loan;
 issue({swaps:{id:1,month:20,replace:{loan,dealer:{...swap,dealer:'reserve',accepted:false}}}});advance();
 expect(last(s).refusals[0]?.reason).toBe('Documentation');
 issue({swaps:{id:1,month:21,replace:{loan,dealer:{...swap,dealer:'reserve',reset:3}}}});advance();
 expect(last(s).recovery).toBe(due);
 expect(last(s).book.pairs[0]?.hedge?.party).toBe('reserve');
 advance();
 expect(last(s).recovery).toBe(0);
 stress.load(stress.save(s));
});
it('checks every annual point and every cumulative ramp against an independent monthly prime strip',()=>{
 const a=q.study;
 let points=0,months=0;
 // Interpolate the three Treasury points in this fixture. Forward prime
 // equals spot prime plus the forward Treasury rate less the three-month yield.
 const discounts:number[]=[],floating:number[]=[];
 let prior=0;
 for(let m=1;m<=12;m++){
  const y=m<=3?.0381:m<=6?.0381+(m-3)*.0002:.0387+(m-6)*.0004/6;
  discounts.push((1+y/12)**(-m));
  floating.push(.0675+m*y-prior-.0381);
  prior=m*y;
 }
 const par=discounts.reduce((v,d,i)=>v+d*need(floating[i]),0)/discounts.reduce((v,d)=>v+d,0);
 for(const assets of a.assets)for(const ticket of a.tickets)for(const fee of a.fees)for(const staff of a.staff)
 for(const ask of a.costs)for(const stress of [1,3]){
  const funds={assets,eligible:assets/5,cash:1e8,capital:1e8,setup:1e6,shared:2342307};
  const z=study(c,funds,{ticket,fee,staff,ask,stress},r);
  expect(z.fixedRate).toBeCloseTo(par+ask,12);
  const execution=Math.round(ticket*.0004)+50000;
  const per=Math.round(ticket*fee)-execution;
  const strip=discounts.map((_,i)=>{
   const mark=Math.round(ticket/12*discounts.slice(0,12-i).reduce((v,d,j)=>v+d*(par+ask-need(floating[j])),0));
   const margin=Math.ceil(ticket*.02*stress)+mark;
   const cost=Math.round(margin*.045/12)+Math.round(ticket*.0002*stress/12);
   const cva=Math.round(.001*mark);
   return {clean:mark,margin,cost,cva,rwa:mark-cva+.2*margin};
  });
  expect(z.schedule).toEqual(strip);
  const fixed=(n:number)=>1500000*(1+staff)+2342307+500000*Math.floor(n/40)+4500*n;
  const annual=per-strip.reduce((v,t)=>v+t.cost,0);
  for(const row of z.curve){
   expect(row.annual).toBe(annual*row.count-12*fixed(row.count));points++;
  }
  const cap=Math.min(Math.floor(staff*12.8),Math.floor(funds.eligible/ticket));
  expect(z.available).toBe(cap);
  let value=-1e6,low=value,peak=0,posted=0,required=0,losses=0,last=0;
  for(let m=0;m<120;m++){
   const n=Math.floor(cap*Math.min(12,m+1)/12);
   let add=0,carry=0,margin=0,cva=0,rwa=0;
   for(let i=0;i<12&&i<=m;i++){
    const k=(m-i)%12,t=need(strip[i]);
    const count=Math.floor(cap*(k+1)/12)-Math.floor(cap*k/12);
    if(i===0)add=count;
    margin+=count*t.margin;carry+=count*t.cost;cva+=count*t.cva;rwa+=count*t.rwa;
   }
   posted=Math.max(posted,margin);
   peak=Math.max(peak,margin+fixed(n)+carry+add*execution-value);
   const net=per*add-fixed(n)-carry;
   const income=net+last-cva;
   losses-=Math.min(0,income);last=cva;
   value+=net-Math.round(Math.max(0,income)*.21)-Math.round(Math.max(0,income)*.06);
   required=Math.max(required,Math.ceil(rwa*.12)-value+cva);
   low=Math.min(low,value);months++;
  }
  expect(z).toMatchObject({trough:low,cumulative:value,peak,peakMargin:posted,capitalNeed:required,losses,
   cashGap:Math.max(0,peak-funds.cash),capitalGap:Math.max(0,required-funds.capital),crossings:[],funded:null});
 }
 expect(months).toBe(58320);expect(points).toBe(16038);
});
import {execute} from '../src/businesses/swaps';
import {hedgedItems,ratePositions,houseDepositAssumptions} from '../src/bank/rate-positions';
import {staticIncome,incomeWork} from '../src/bank/rate-risk';
it('rations already pledged funds, keeps missed margin visible and reprices only residual resets',()=>{
 const s=openDesk({line:'customerSwaps',route,swap:{...swap,reset:3}});
 const ts=tickets(s).slice(0,2),h=send(s,{tickets:ts}),prior=need(desk(s).history.at(-2));
 const constrained=execute(c,h,{...h.tape,cash:0},swap,1,prior.book,prior,[]);
 expect(constrained.refusals.map(x=>x.reason)).toEqual(['Cash or margin','Cash or margin']);
 expect(constrained.fee+constrained.signed).toBe(0);
 const cap=execute(c,h,{...h.tape,concentration:{clearing:swap.dealerLimit}},swap,1,prior.book,prior,[]);
 expect(cap.refusals[0]?.reason).toBe('Dealer concentration');
 const limited=execute(c,h,h.tape,swap,1,prior.book,prior,[{month:16,gross:q.general,special:0}]);
 expect(limited.refusals[0]?.reason).toBe('Registration review');
 play(s);
 const p=last(s),scenario={id:'stress',kind:'parallel',label:'down',shift:-.04} as const;
 const rates=shockedRates(c,p.tape.rates,scenario);
 const missed=execute(c,p,{...p.tape,rates,cash:0},swap,1,h.book,h,[h.volume]);
 expect(missed.gap).toBeGreaterThan(0);
 expect(missed.cash).toBeGreaterThanOrEqual(0);
 expect(missed.margin+missed.gap).toBe(missed.values.reduce((n,v)=>n+v.initial+v.vm,0));
 const positions=ratePositions(c,s.bank,s.rates,s.meta.monthIndex,houseDepositAssumptions(c),12);
 const client=positions.filter(x=>x.client);
 expect(client).toHaveLength(8);
 expect(hedgedItems(c,s.bank,client).amounts.every(x=>x===0)).toBe(true);
 const work=incomeWork(client,12);
 const delta=staticIncome(c,client,work,s.rates,1,scenario)-staticIncome(c,client,work,s.rates,1,null);
 expect(delta).toBeCloseTo(.04*p.stock/12,5);
});

it('refuses a dealer mandate expiring on the renewed board date and reloads both sides of the decision',()=>{
 const s=engine.newGame(setup);
 play(s);
 sign(s,{business:{month:1,id:1,action:'launch',terms:{line:'customerSwaps',route,swap:{...swap,expires:10}}}});
 play(s,9);
 expect(s.businesses.cases[0]?.status).toBe('expired');
 sign(s,{business:{month:10,id:1,action:'renew'}});
 const copy=engine.load(engine.save(s));
 play(copy);
 expect(copy.businesses.cases[0]?.status).toBe('refused');
 expect(engine.load(engine.save(copy)).entityBooks?.swaps).toBeUndefined();
});
it('overrides a signed batch once without changing standing policy or conferring consent',()=>{
 const s=openDesk(),standing=desk(s).policy,order=need(tickets(s)[0]);
 const policy={...standing,mode:'manual' as const,fee:.002,override:true};
 const h=send(s,{tickets:[order],policy});
 expect(h.signed).toBe(order.notional);
 expect(h.fee).toBe(Math.round(order.notional*.002));
 expect(desk(s).policy).toEqual(standing);
 play(s);
 expect(last(s).policy).toEqual(standing);
 expect(last(s).signed).toBe(0);
 engine.load(engine.save(s));
});
it('requires explicit cash to cure an unpaid operating subsidiary and a separate restart',()=>{
 const s=engine.newGame(setup);
 play(s);
 sign(s,{business:{month:1,id:1,action:'launch',terms:{line:'swapOffice',route,swap}}});
 play(s,9);
 sign(s,{business:{month:10,id:1,action:'renew'}});play(s);
 sign(s,{entityOrders:[{id:1,action:'capitalize',month:11,amount:route.platformCents}]});play(s);
 sign(s,{entityOrders:[{id:1,action:'commit',month:12,amount:route.platformCents}]});play(s,3);
 expect(s.businesses.cases[0]?.status).toBe('suspended');
 expect(last(s).unpaid).toBeGreaterThan(0);
 sign(s,{entityOrders:[{id:1,action:'capitalize',month:15,amount:2e7}]});
 const copy=engine.load(engine.save(s));
 play(copy,3);
 expect(last(copy).unpaid).toBe(0);
 expect(copy.businesses.cases[0]?.status).toBe('suspended');
 sign(copy,{business:{month:18,id:1,action:'restart'}});play(copy);
 expect(copy.businesses.cases[0]?.status).toBe('effective');
 engine.load(engine.save(copy));
});

// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 862798, -18049375, -18470610.
it('consolidates the funded office once through holding-company formation, including the 5.l pickup elimination',()=>{
 const s=openDesk({line:'swapOffice',route,swap});
 sign(s,{filings:{bhc:true},swaps:{month:18,id:1,tickets:tickets(s).slice(0,2)}});
 play(s,4);
 const child=need(s.entityBooks?.children[0]);
 const h=last(s);
 expect(h).toMatchObject({month:21,assets:50430,margin:2528893,liabilities:50481,revenue:-2,cost:3009000});
 expect(child.ledger.periods.at(-1)?.netIncome).toBe(-3009000);
 for(const span of ['month','quarter','ytd','trailing'] as const)for(const method of ['revenue','rwa'] as const){
  for(const scope of ['bank','parent','consolidated'] as const)for(const dimension of ['entity','product','line'] as const){
   const r=engine.profitability(s,{scope,method,span,dimension});
   expect(r.totals.net).toBe(r.statement.income.totals.netIncome);
   expect(r.totals.ftp).toBe(0);
   expect(r.totals.overhead+r.totals.allocated).toBe(0);
   if(scope==='parent'||span!=='month')continue;
   if(!("schedules" in r.statement))throw Error("Missing consolidated schedules");
   const form=need(r.statement.schedules),prefix=scope==='bank'?'R':'H';
   const line=(n:string)=>need(form.lines.find(x=>x.line===prefix+n)).amount;
   expect(line('C 5')).toBe(h.assets);
   expect(line('C 15')).toBe(h.liabilities);
   expect(form.detail.filter(x=>x.account==='1645')).toMatchObject([{line:prefix+'C 11',amount:h.margin}]);
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
   expect(line('I 5.l')).toBe(862798+h.revenue-(scope==='bank'?h.cost:0));
   // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was -18049375 and -18470610; with
   // repair 1 alone -18142695 and -18563930. The office is unmoved. The bank's month sets aside $934 more for loan losses, on loans that have missed a
   // payment, and earns $308 more interest that borrowers behind now pay.
   expect(r.totals.net).toBe(scope==='bank'?-18111270:-18532505);
=======
   expect(line('I 5.l')).toBe(862005+h.revenue-(scope==='bank'?h.cost:0));
   expect(r.totals.net).toBe(scope==='bank'?-18056207:-18477442);
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
  }
  const office=engine.profitability(s,{entity:child.id,method,span,dimension:'product'});
  expect(office.totals.net).toBe(office.statement.income.totals.netIncome);
  expect(office.totals.fees).toBe(0);
 }
 engine.load(engine.save(s));
});
