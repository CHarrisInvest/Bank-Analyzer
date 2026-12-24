import {describe,expect,it} from 'vitest';
import {bankConfig,type UnderwriterOrder} from '@denovo/config';
import type {GameState} from '../src/index';
import {leafOf} from '../src/accounting/coa';
import {invalidUnderwriting} from '../src/businesses/capital-markets';
import type {Mandate} from '../src/businesses/capital-markets-book';
import {balance,bench,child,desk,last,need} from '../bin/capital-markets';
import {ask,bankBench,bounds,mandate,order,take} from '../bin/investment-bank';

const b=bankBench(),{engine,play,sign}=b,c=engine.catalog;
const m=bankBench(bankConfig,true);
const worked=engine.save(b.working()),fresh=()=>engine.load(worked);
const KINDS=['corporate','equity','placement','company'] as const;

describe('clients are not the group',()=>{
 it('changes nothing of the group’s own shares, debt, owners, filings or acquisitions in a year of client deals, nor anything at the bank',()=>{
  const s=m.working(),quiet=m.engine.load(m.engine.save(s)),from=s.meta.monthIndex;
  for(let i=0;i<12;i++){
   // The same clients ask both. One bank works for all of them, the other for none.
   const xs=ask(s,...[0,1,2,3].map(k=>({ask:need(KINDS[(i+k)%4])})));
   last(quiet).offers=structuredClone(xs);
   sign(s,order(s,{takes:xs.map(take)}));
   m.play(s);m.play(quiet);
  }
  const rows=desk(s).history.slice(-12);
  expect(rows.flatMap(h=>h.deals)).toHaveLength(48-rows.flatMap(h=>h.refusals).length);
  expect(rows.reduce((n,h)=>n+h.bought,0)).toBeGreaterThan(5000000000);
  expect(rows.reduce((n,h)=>n+Number(h.agency),0)).toBeGreaterThan(0);
  expect(desk(quiet).history.slice(-12).every(h=>!h.fee&&!h.bought)).toBe(true);
  // The whole of the common, the notes and preferred (in `trading` and the banks' own `finance`), distributions, the investors, the register, the Fed's cases, and what the boards were asked.
  const same=(f:(x:GameState)=>unknown)=>expect(f(s)).toEqual(f(quiet));
  same(x=>x.common);same(x=>x.trading);same(x=>x.distributions);same(x=>x.ratings);same(x=>x.access);same(x=>[x.organization.parent?.shares,x.organization.parent?.affiliates]);
  same(x=>x.governance.minutes.map(m=>[m.month,m.proposal.kind,m.accepted]));same(x=>x.businesses.cases);same(x=>x.industry);
  same(x=>[x.organization.entities,x.organization.issuer,x.organization.listing,x.organization.cases,x.organization.fhcSince,x.organization.restrictedSince]);
  same(x=>x.applications);same(x=>x.enforcement);same(x=>x.supervision);
  // The bank is the same to the cent: its loans and what is asked of it, its securities, its deposits, its ledger and its desks.
  same(x=>x.bank);same(x=>x.credit);same(x=>x.settings);
  same(x=>Object.keys(need(x.entityBooks)).sort());same(x=>[x.entityBooks?.syndications,x.entityBooks?.swaps,x.entityBooks?.services,x.entityBooks?.children.length]);
  // The holding company's books differ only by what its subsidiary earned: the investment and the pickup, and what they do to its tax.
  const parent=(x:GameState)=>need(x.organization.parent).ledger,sources=(x:GameState)=>new Set(parent(x).journal.filter(e=>e.period>=from).map(e=>e.source));
  expect(sources(s)).toEqual(sources(quiet));
  const differ=c.chart.leaves.filter(l=>parent(s).balances[l.leaf]!==parent(quiet).balances[l.leaf]).map(l=>l.code);
  expect(differ).toContain('1690');
  for(const code of ['1120','2246','3010','3110','3120'])expect(differ).not.toContain(code);
 });
 it('refuses a mandate for an issue of the bank, its holding company or a subsidiary, whoever signs it',()=>{
  const s=fresh();
  const [x]=ask(s,{ask:'equity'}),t=take(need(x)),group=[1,2,child(s).id];
  expect(group).toEqual([1,2,3]);
  for(const issuer of group)expect(engine.submitDecisions({...s},order(s,{takes:[{...t,issuer}]})).ok).toBe(false);
  // Not even if one of them stood on the list of clients: neither by order, nor in a save, nor by a policy.
  for(const issuer of group){
   const bad=fresh();
   ask(bad,{ask:'equity',issuer});
   expect(engine.submitDecisions({...bad},order(bad,{takes:[{...t,issuer}]})).ok).toBe(false);
   expect(()=>engine.load(engine.save(bad))).toThrow('Invalid underwriting close');
  }
  expect(engine.submitDecisions({...s},order(s,{takes:[t]})).ok).toBe(true);
 });
 it('refuses an order that calls a mandate by another kind, or by none, as it is given',()=>{
  const s=fresh();
  for(const [key,others] of [['corporate',['placement','advice']],['placement',['underwriting','advice']],['company',['underwriting','placement']]] as const){
   const [x]=ask(s,{ask:key}),t=take(need(x)),{kind,...bare}=t;
   expect(kind).toBe(need(x).kind);
   for(const other of others)expect(engine.submitDecisions({...s},order(s,{takes:[{...t,kind:other}]})).ok).toBe(false);
   expect(engine.submitDecisions({...s},order(s,{takes:[bare]})).ok).toBe(false);
   expect(engine.submitDecisions({...s},order(s,{takes:[t]})).ok).toBe(true);
  }
 });
 it('has no order that buys for itself, lends, or passes a client’s securities to the bank',()=>{
  const s=fresh(),t={issuer:1,security:'equity',par:100000};
  for(const extra of [{buy:[t]},{transfer:[t]},{sell:[{...t,to:1}]},{lend:[t]}])expect(engine.submitDecisions({...s},{underwriting:{id:1,month:s.meta.monthIndex,...extra}} as never).ok).toBe(false);
 });
});

describe('its books',()=>{
 it('reports holdings at HC 5, taxable coupons at 1.e, fees at 5.d.(2) and marks at 5.c, weighs bonds at 100% and shares at 300%, and ties each to the line',()=>{
  const s=fresh();
  b.send(s,{takes:ask(s,{ask:'corporate'},{ask:'equity'}).map(take)});
  ask(s,{ask:'placement'});
  sign(s,order(s,{takes:last(s).offers.map(take)}));play(s);
  const h=last(s),[bonds=0,shares=0]=['corporate','equity'].map(k=>h.book.filter(p=>p.security===k).reduce((n,p)=>n+p.value,0));
  expect(bonds).toBeGreaterThan(0);expect(shares).toBeGreaterThan(0);
  const group=need(s.organization.parent?.review).capital,items=group.items.filter(x=>x.id.startsWith('underwriting:'));
  expect(items).toEqual([{id:'underwriting:1:1',exposure:bonds,weight:1},{id:'underwriting:1:3',exposure:shares,weight:3}]);
  expect(h.rwa).toBeCloseTo(bonds+3*shares,6);
  expect(need(s.bank.capital).items.some(x=>x.id.startsWith('underwriting'))).toBe(false);
  const at=(code:string)=>-Number(need(child(s).ledger.periods.at(-1)).activity[leafOf(c.chart,code)]);
  expect([at('4228'),at('4227'),at('7188'),at('7189')]).toEqual([h.interest,-0,h.fee,h.trading]);
  expect(h.interest).toBeGreaterThan(0);
  expect(JSON.stringify(engine.statements(s,{scope:'consolidated',span:'month'}))).toContain('HI 5.d.(2)');
  // Ordinary income in both returns, and no gross-up in the group's margin.
  const tax=need(child(s).history.at(-1)).tax,before=need(child(s).history.at(-2)).tax;
  expect(tax.state.base).toBe(tax.federal.base);
  expect(tax.federal.base).toBe(h.interest+h.fee+h.trading-h.cost-h.execution-h.payout);
  expect(before.state.base).toBe(before.federal.base);
  expect(engine.statements(s,{scope:'consolidated',span:'month'}).measures.adjustment).toBe(0);
  // Economic capital is the larger of the target on risk-weighted assets and what net capital takes: $250,000 and the haircuts.
  for(const method of ['revenue','rwa'] as const){
   const view=engine.profitability(s,{method,span:'month'}),x=need(view.health.find(x=>x.name==='investmentBank'));
   expect(x).toMatchObject({interestIncome:h.interest,fees:h.fee+h.trading,payout:h.payout,direct:h.cost+h.execution+h.payout});
   const least=25000000+Math.ceil(Number((bonds*.07+shares*.15).toFixed(6)));
   expect(x.capital).toBe(Math.max(Math.round(h.rwa*s.settings.capitalTargets.cet1),least)+x.operational);
   expect(view.totals.ftp).toBe(0);
  }
  expect(engine.businesses(s).cases[0]?.banking?.netCapital).toEqual({equity:-['3110','3120','3210'].reduce((n,code)=>n+balance(engine,child(s).ledger,code),0),
   haircut:Math.ceil(Number((bonds*.07+shares*.15).toFixed(6))),required:25000000,excess:expect.any(Number) as number});
 });
});

describe('an order and what is signed after it in the same month',()=>{
 type Order=Omit<UnderwriterOrder,'id'|'month'>;
 function survives(s:GameState,months=2){
  const before=engine.hash(s),copy=engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(before);
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(engine.forecast(s,{months:2}));
  for(let i=0;i<months;i++){play(s);play(copy);expect(engine.hash(copy)).toBe(engine.hash(s));}
  engine.load(engine.save(s));
 }
 /** Bonds and shares held, a sale in hand, and one client of each kind waiting. */
 const bytes=(()=>{
  const s=fresh();
  b.send(s,{takes:ask(s,{ask:'corporate'},{ask:'equity'},{ask:'company'}).map(take)});
  ask(s,...KINDS.map(k=>({ask:k})));
  return engine.save(s);
 })();
 const orders:Record<string,(s:GameState)=>Order>={
  ...Object.fromEntries(KINDS.map((k,i)=>['take '+k,(s:GameState)=>({takes:[take(need(last(s).offers[i]))]})])),
  policy:()=>({policy:bounds}),renew:()=>({renew:{clearing:mandate.clearing,expires:300,accepted:true}}),clear:s=>({clear:last(s).book.map(p=>p.issuer)})};
 for(const act of ['runoff','convert'] as const)it('keeps every kind of order through a save and a forecast packet when a '+act+' follows it, which then ends it',()=>{
  for(const [kind,f] of Object.entries(orders)){
   const s=engine.load(bytes),month=s.meta.monthIndex;
   sign(s,order(s,f(s)));
   sign(s,{business:act==='runoff'?{id:1,month,action:act}:{id:1,month,action:act,counterparty:'lead',bankShare:.4,setupCents:10000000}});
   survives(s,1);
   const h=need(desk(s).history.find(h=>h.month===month));
   expect([kind,h.order,h.deals,h.evidence.reason,h.inventory,h.engagements?.length]).toEqual([kind,undefined,[],'runoff',0,1]);
  }
 });
 it('goes with new equity signed in the same month, in either order, and with a restart',()=>{
  for(const [i,f] of Object.values(orders).entries()){
   const s=engine.load(bytes),patches=[order(s,f(s)),b.order(s,'capitalize',1000000)];
   for(const p of i%2?patches:patches.reverse())sign(s,p);
   survives(s,1);
   expect(last(s).order).toBeDefined();
  }
  const s=engine.load(bytes);
  b.send(s,{policy:{...bounds,mode:'manual',review:false}});
  b.send(s,{policy:{...bounds,mode:'manual'}});
  expect(need(s.businesses.cases[0]).status).toBe('suspended');
  for(const kind of ['policy','renew','clear']){
   const x=engine.load(engine.save(s));
   sign(x,order(x,need(orders[kind])(x)));
   sign(x,{business:{id:1,month:x.meta.monthIndex,action:'restart'}});
   survives(x,1);
   expect(need(x.businesses.cases[0]).status).toBe('effective');
  }
 });
 it('goes on forecasting years after the desk has wound down',()=>{
  const s=engine.load(bytes);
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'runoff'}});
  play(s,48);
  expect(need(desk(s).completed)).toBeLessThan(s.meta.monthIndex-36);
  survives(s,1);
 });
});

describe('what a save may say a close was',()=>{
 it('ties each saved field to the flow, the terms in force, the economy and the books',()=>{
  const s=m.working(),e=m.engine;
  m.sign(s,order(s,{policy:{...bounds,services:false,equity:false}}));m.play(s);
  for(let i=0;i<8;i++){sign(s,order(s,{takes:ask(s,{ask:need(KINDS[i%4])},{ask:'company'}).map(take)}));m.play(s);}
  ask(s,{ask:'corporate'},{ask:'company'});
  expect(invalidUnderwriting(e.catalog,s,false,false)).toBe(false);
  e.load(e.save(s));
  const spoil=(name:string,f:(rows:ReturnType<typeof desk>['history'],s:GameState)=>void)=>{
   const x=structuredClone(s),books=need(x.entityBooks);
   x.entityBooks={...books,underwriters:JSON.parse(JSON.stringify(books.underwriters)) as NonNullable<typeof books.underwriters>};
   f(desk(x).history,x);
   expect(invalidUnderwriting(e.catalog,x,false,false),name).toBe(true);
  };
  const end=(h:ReturnType<typeof desk>['history'])=>need(h.at(-1)),offer=(name:string,f:(x:Mandate)=>void,i=0)=>{spoil(name,h=>{f(need(end(h).offers[i]));});};
  offer('a municipal issue',x=>{x.security='go';});
  offer('another kind',x=>{x.kind='placement';x.spread=.01;x.par=600000000;x.months=84;x.security='equity';});
  offer('a size under the least',x=>{x.par=499900000;});
  offer('a size between two bonds',x=>{x.par+=50000;});
  offer('a spread of 3%',x=>{x.spread=.03;});
  offer('a term of its own',x=>{x.months=61;});
  offer('exempt interest',x=>{x.qualified=true;});
  offer('advice at 4%',x=>{x.spread=.04;},1);
  offer('a company’s size with a larger one’s fee',x=>{x.spread=.0125;},1);
  const with_=(k:'engagements'|'advised')=>(h:ReturnType<typeof desk>['history'])=>need(h.find(x=>x[k]?.length));
  for(const [name,f] of [['par',x=>{x.par+=100000;}],['fee',x=>{x.spread+=.001;}],['its end',x=>{x.due++;}],['its beginning',x=>{x.signed--;}],['the market it began in',x=>{x.index*=2;}],['its client',x=>{x.issuer++;}]] as [string,(x:NonNullable<ReturnType<typeof last>['engagements']>[number])=>void][]){
   spoil('a sale in hand: '+name,h=>{f(need(with_('engagements')(h).engagements?.[0]));});
   spoil('a sale in hand at the end: '+name,h=>{f(need(end(h).engagements?.[0]));});
  }
  spoil('a sale forgotten',h=>{end(h).engagements=[];});
  spoil('no list of sales',h=>{delete end(h).engagements;});
  spoil('a sale that closed after all',h=>{const x=need(with_('advised')(h).advised?.[0]);x.completed=!x.completed;});
  spoil('a fee for it',h=>{need(with_('advised')(h).advised?.[0]).fee+=1;});
  spoil('chance out of its range',h=>{const x=with_('advised')(h);x.noise[x.noise.length-1]=1.5;});
  spoil('chance left out',h=>{with_('advised')(h).noise.pop();});
  spoil('the fees of agency',h=>{end(h).agency=Number(end(h).agency)+1;});
  spoil('share prices now',h=>{end(h).rates={...end(h).rates,equity:1};});
  spoil('share prices once',h=>{const x=need(h.at(-4));x.rates={...x.rates,equity:Number(x.rates.equity)*1.001};});
  spoil('no share prices',h=>{const rates={...end(h).rates} as {equity?:number};delete rates.equity;end(h).rates=rates as ReturnType<typeof last>['rates'];});
  spoil('the price shares were sold at',h=>{const d=need(h.flatMap(x=>x.deals).find(d=>d.mandate.security==='equity'));d.index=Number(d.index)*1.01;});
  spoil('the price of shares held',h=>{const p=need(h.flatMap(x=>x.book).find(p=>p.security==='equity'));p.index=Number(p.index)*1.01;});
  spoil('bonds priced as shares',h=>{need(h.flatMap(x=>x.book).find(p=>p.security==='corporate')).index=1;});
  spoil('the equity net capital starts from',h=>{end(h).evidence.net=Number(end(h).evidence.net)+1;});
  spoil('no net capital',h=>{delete end(h).evidence.net;});
  spoil('places a sale takes up',h=>{end(h).evidence.slots++;});
  spoil('how busy the market was',h=>{need(h.at(-5)).busy+=1e-6;});
  spoil('the kind an order named',h=>{const x=need(h.findLast(x=>x.order?.takes));delete need(x.order?.takes?.[0]).kind;});
  spoil('what was placed',h=>{need(h.flatMap(x=>x.placed).find(p=>p.agent)).agent=100000;});
  spoil('last year’s volume',h=>{end(h).stock++;});
  spoil('shares in the standing bounds',(_,s)=>{desk(s).policy.equity=true;});
  spoil('advice in an old month’s bounds',h=>{need(h.at(-3)).policy.services=true;});
  spoil('coupons without tax',h=>{const x=need(h.flatMap(x=>x.sales).find(x=>x.taxed));delete x.taxed;});
  // The ledger's own account of its coupons.
  const x=structuredClone(s);
  need(child(x).ledger.periods.at(-1)).activity[leafOf(c.chart,'4228')]=-1;
  expect(invalidUnderwriting(e.catalog,x,false,false)).toBe(true);
 });
 it('refuses a municipal desk that claims any of it',()=>{
  const s=bench().working();
  expect(invalidUnderwriting(c,s,false,false)).toBe(false);
  for(const extra of [{engagements:[]},{advised:[]},{agency:0},{engagements:[{issuer:1001,par:100000,spread:.02,signed:1,due:90,index:1}]}]){
   const x=structuredClone(s);
   Object.assign(last(x),extra);
   expect(invalidUnderwriting(c,x,false,false)).toBe(true);
  }
 });
});

it('is the same game from the same seed, saved and reloaded each month, with all it can hold',()=>{
 const s=m.working();
 m.sign(s,order(s,{policy:{...bounds,mode:'policy'}}));
 const copy=m.engine.load(m.engine.save(s));let other=m.engine.load(m.engine.save(s));
 m.play(copy,12);
 for(let i=0;i<12;i++){m.play(s);m.play(other);other=m.engine.load(m.engine.save(other));}
 expect(m.engine.hash(s)).toBe(m.engine.hash(copy));
 expect(m.engine.hash(other)).toBe(m.engine.hash(copy));
 expect(desk(s).history.some(h=>h.offers.length)).toBe(true);
});
