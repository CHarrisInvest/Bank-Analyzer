/**
 * Every line that deals, places or leads, in one group at once (catalog 20, 27, 32 and 33; 9.28): each
 * client, fee, cost and holding stands on the books of one of them, and is there once.
 */
import {beforeAll,describe,expect,it} from 'vitest';
import {leafOf} from '../src/accounting/coa';
import {spreadMultiple} from '../src/bank/securities-book';
import type {GameState} from '../src/index';
import {CRA_RATINGS,type BusinessTerms} from '@denovo/config';
import {company,need,take as takeMunicipal,terms as department} from '../bin/capital-markets';
import {credit,engine,IDS,openGroup,play,sign} from '../bin/capital-markets-group';
import {bankBench,take} from '../bin/investment-bank';
import {route as swapRoute,swap} from '../bin/customer-derivatives';
import {arranger,ticket} from '../bin/securitization';
import {funded,engine as lender,play as lend,sign as instruct} from '../bin/servicing';
import {exposure} from '../src/businesses/powers';
import {trustAssets} from '../src/businesses/books';
import {costTrusts,lockTrusts,settleTrusts} from '../src/businesses/securitization';
import {groupStands} from '../src/businesses/settle';
import {clearUnderwriting,costUnderwriting,lockUnderwriting,settleUnderwriting} from '../src/businesses/capital-markets';
import {desk as syndicate,last as led} from '../bin/syndications';

const c=engine.catalog,at=(code:string)=>leafOf(c.chart,code);
let saved:Uint8Array;
beforeAll(()=>{
 const s=openGroup();
 sign(s,{modes:{staffing:'manual'},syndications:{month:s.meta.monthIndex,id:IDS.syndications,policy:{mode:'manual',lead:true,hold:c.config.syndications.hold.standard,fee:c.config.syndications.fees[1]}}});
 saved=engine.save(s);
},20000);
const open=()=>engine.load(saved);
const desks=(s:GameState)=>need(s.entityBooks?.underwriters),child=(s:GameState,id:number)=>s.entityBooks?.children.find(x=>x.scope===id);
const close=(s:GameState,id:number)=>need(desks(s).find(d=>d.id===id)?.history.at(-1));
const add=<T>(xs:readonly T[],f:(x:T)=>number)=>xs.reduce((n,x)=>n+f(x),0);
/** Clients the flow could send at the month's spreads, one or two a desk, numbered through as the market numbers them. */
function clients(s:GameState,i:number){
 const wide=(id:number,spread:number,by:number)=>Math.round(1e6*spread*(1+by*(spreadMultiple(c,close(s,id).rates)-1)))/1e6,month=s.meta.monthIndex,first=month*1000+1;
 const {department,company,banker}=IDS;
 close(s,company).offers=[{issuer:first,kind:'underwriting',security:'go',qualified:true,par:150000000,months:120,spread:wide(company,.006,.25)}];
 close(s,banker).offers=[i%2?{issuer:first+1,kind:'placement',security:'corporate',qualified:false,par:3000000000,months:84,spread:wide(banker,.015,.25)}
   :{issuer:first+1,kind:'underwriting',security:'corporate',qualified:false,par:600000000,months:120,spread:wide(banker,.01,.25)},
  {issuer:first+2,kind:'advice',security:'company',qualified:false,par:2500000000,months:6,spread:.026}];
 close(s,department).offers=[{issuer:first+3,kind:'underwriting',security:'go',qualified:true,par:300000000,months:120,spread:wide(department,.006,.25)}];
}
function order(s:GameState,ids:readonly number[]){
 for(const id of ids)sign(s,{underwriting:{id,month:s.meta.monthIndex,takes:close(s,id).offers.map(x=>id===IDS.banker?take(x):takeMunicipal(x))}});
}

describe('a department, a municipal company, an investment bank, a broker-dealer and a syndications desk of one group',()=>{
 it('book each client, fee, cost and holding once, on the books that signed, and go on the same after every reload',()=>{
  let s=open(),leads=0,signed=0;
  const seen=new Map<number,number>(),ids=[IDS.department,IDS.company,IDS.banker];
  for(let i=0;i<5;i++){
   clients(s,i);order(s,ids);if(i%2===0)credit(s,2);
   const month=s.meta.monthIndex,copy=engine.load(engine.save(s)),packet=engine.loadForecast(engine.forecastPacket(s));
   if(i===2)expect(engine.forecast(packet,{months:3})).toEqual(engine.forecast(s,{months:3}));
   play(s);play(copy);
   expect(engine.hash(copy)).toBe(engine.hash(s));
   s=copy;
   const record=(l:GameState['bank']['ledger'])=>need(l.periods[month-(l.firstPeriod??-1)]),own=(id:number)=>child(s,id)?.ledger??s.bank.ledger;
   for(const id of ids){
    const h=close(s,id),r=record(own(id)),x=child(s,id);
    for(const d of h.deals){expect(seen.has(d.mandate.issuer)).toBe(false);seen.set(d.mandate.issuer,id);}
    expect([r.closing[at('1350')],-Number(r.activity[at('7188')]),-Number(r.activity[at('7189')]),-Number(r.activity[at('4227')])-Number(r.activity[at('4228')])].map(v=>Number(v)+0)).toEqual([h.inventory,h.fee,h.trading,h.interest]);
    // A subsidiary's whole bill is its own desk's.
    if(x)expect(Number(r.activity[at('8110')])+Number(r.activity[at('8390')])).toBe(h.cost+h.execution+h.payout);
    signed+=h.deals.length;
   }
   // The broker-dealer of catalog 27 has customers and no mandate, no holding and no fee of these.
   const retail=record(own(IDS.dealer));
   expect(['1350','7187','7188','7189'].map(code=>Number(retail.activity[at(code)])+0)).toEqual([0,0,0,0]);
   // The agent's fee is the syndications desk's alone, and what it leads is lent by the bank and by no other line.
   expect(-Number(record(s.bank.ledger).activity[at('7187')])+0).toBe(led(s).fee);
   leads+=led(s).led.length;
   // The group weighs each subsidiary's holdings beside the department's, once.
   const items=(xs:readonly {id:string;exposure:number}[])=>add(xs.filter(x=>x.id.startsWith('underwriting:')),x=>x.exposure);
   expect(items(need(s.bank.capital).items)).toBe(close(s,IDS.department).inventory);
   const group=need(s.organization.parent?.review).capital;
   expect([group.period,items(group.items)]).toEqual([month,add(ids,id=>close(s,id).inventory)]);
   const totals=(scope:'bank'|'consolidated')=>engine.statements(s,{scope,span:'month'}).income.totals,outside=add(need(s.entityBooks).children,x=>-add([...record(x.ledger).activity.entries()].filter(([k])=>c.chart.leaves[k]?.code.startsWith('7')),([,v])=>v));
   expect(totals('consolidated').noninterestIncome-totals('bank').noninterestIncome).toBe(outside);
  }
  expect(signed).toBeGreaterThan(12);
  expect(leads).toBeGreaterThan(0);
  expect(ids.every(id=>close(s,id).inventory>0)).toBe(true);
  // The accounts by line: each has its own fees and its own people, and the lines add up to the group.
  const view=engine.profitability(s,{method:'revenue',span:'month'});
  expect(add(view.health,x=>x.net)).toBe(view.statement.income.totals.netIncome);
  for(const [id,line] of [[IDS.department,'muniDealer'],[IDS.company,'muniDealerCompany'],[IDS.banker,'investmentBank']] as const){
   const h=close(s,id),x=child(s,id),row=need(engine.profitability(s,{method:'revenue',span:'month',...(x?{entity:x.id}:{})}).health.find(r=>r.name===line));
   expect([row.fees,row.direct]).toEqual([h.fee+h.trading,h.cost+h.execution+h.payout]);
  }
 });
 it('leave the broker-dealer, the syndications desk and the bank as they are, whatever the subsidiaries’ clients do',()=>{
  const s=open(),quiet=open();
  for(let i=0;i<5;i++){
   for(const x of [s,quiet]){clients(x,i);if(i%2===0)credit(x,2);}
   order(s,[IDS.company,IDS.banker]);
   play(s);play(quiet);
  }
  expect(close(s,IDS.banker).inventory).toBeGreaterThan(0);
  expect(add(need(desks(s).find(d=>d.id===IDS.banker)).history,h=>h.fee)).toBeGreaterThan(0);
  const same=(f:(x:GameState)=>unknown)=>expect(f(s)).toEqual(f(quiet));
  same(x=>x.bank);same(syndicate);same(x=>x.entityBooks?.services);same(x=>child(x,IDS.dealer));same(x=>desks(x).find(d=>d.id===IDS.department));same(x=>x.credit);same(x=>x.industry);
 });
});

/**
 * A subsidiary that keeps bonds has the group's capital tested at once (9.28.30), in the middle of the
 * step: other desks have paid their month's costs by then and not closed their month.
 */
describe('a subsidiary’s closing, tested before the other desks of the group have closed',()=>{
 const bonds=(s:GameState,id:number,x:{security:'go'|'corporate';par:number;spread:number})=>{
  const offer={issuer:s.meta.monthIndex*1000+1,kind:'underwriting' as const,qualified:x.security==='go',months:120,...x};
  for(const d of desks(s))need(d.history.at(-1)).offers=d.id===id?[offer]:[];
  return {underwriting:{id,month:s.meta.monthIndex,takes:[x.security==='go'?takeMunicipal(offer):take(offer)]}};
 };
 it('weighs the shares the investment bank still holds at their own 300%, to the cent',()=>{
  const s=open(),{company,banker}=IDS;
  for(const d of desks(s))need(d.history.at(-1)).offers=[];
  const shares={issuer:s.meta.monthIndex*1000+1,kind:'underwriting' as const,security:'equity' as const,qualified:false,par:600000000,months:0,spread:.06};
  close(s,banker).offers=[shares];
  sign(s,{underwriting:{id:banker,month:s.meta.monthIndex,takes:[take(shares)]}});
  play(s);
  expect(close(s,banker).book).toMatchObject([{security:'equity'}]);
  sign(s,bonds(s,company,{security:'go',par:150000000,spread:.006}));
  const bytes=engine.save(s),before=need(s.organization.parent?.review).capital;
  // The holding company taken for a large one, whose capital is tested whole, against a least ratio of common equity.
  const settle=(cet1?:number)=>{
   const x=engine.load(bytes),k=cet1===undefined?c:{...c,thresholds:c.thresholds.map(t=>t.id==='midsize'?{...t,assets:1}:t),
    config:{...c.config,capital:{...c.config.capital,pca:c.config.capital.pca.map(r=>r.category==='adequatelyCapitalized'?{...r,cet1}:r)}}} as typeof c;
   lockUnderwriting(c,x);clearUnderwriting(x,null);costUnderwriting(c,x);
   const costs=add(desks(x),d=>need(d.plan).cost);
   settleUnderwriting(k,x,null,'subsidiary');
   return {h:close(x,company),costs};
  };
  const {h,costs}=settle();
  expect(h).toMatchObject({forced:false,failed:''});
  expect(h.inventory).toBeGreaterThan(0);
  // By hand: the last close's common equity, less the month's costs of all three desks and with what the closing earned; its risk-weighted assets, with the company's bonds at a fifth.
  // The shares are in that figure at three times what they are worth, and nothing else has moved but cash, which weighs nothing.
  const held=close(s,banker).inventory;
  expect(before.items.filter(i=>i.id.startsWith('underwriting:'))).toEqual([{id:'underwriting:'+banker+':3',exposure:held,weight:3}]);
  const equity=before.cet1-costs+h.fee+h.interest+h.trading-h.execution-h.payout,weighted=before.riskWeightedAssets+.2*h.inventory;
  // Half a cent of risk weight either side of a least ratio that is met exactly.
  expect([settle(equity/(weighted+.5)).h.forced,settle(equity/(weighted-.5)).h.forced]).toEqual([false,true]);
 });
 /** Files, funds and pays for a line, each in its months. */
 function establish(b:Pick<ReturnType<typeof bankBench>,'sign'|'play'|'clear'>,s:GameState,t:BusinessTerms,amounts:number[]){
  const id=s.businesses.next,order=(action:'capitalize'|'commit',amount:number)=>{b.sign(s,{entityOrders:[{id,month:s.meta.monthIndex,action,amount}]});b.play(s);};
  b.sign(s,{business:{id,month:s.meta.monthIndex,action:'launch',terms:t}});b.play(s);b.clear(s);
  for(const n of amounts)order('capitalize',n);
  order('commit',exposure(t.route));
  return id;
 }
 /** An investment bank at work, beside a municipal company and the bank's swaps office that each owe part of their bills. */
 function indebted(){
  const b=bankBench(),s=b.working(),poor=establish(b,s,company,[45000000]),office=establish(b,s,{line:'swapOffice',swap,route:swapRoute},[swapRoute.platformCents]);
  const owes=(x=s)=>[need(desks(x).find(d=>d.id===poor)?.history.at(-1)).unpaid,need(x.entityBooks?.swaps?.[0]?.history.at(-1)).unpaid];
  b.play(s);
  expect([poor,office]).toEqual([2,3]);
  expect(Math.min(...owes())).toBeGreaterThan(0);
  return {b,s,poor,office,owes};
 }
 it('goes on while a municipal company or the swaps office that closes after it owes part of its month’s bill',()=>{
  const {b,s,owes}=indebted();
  b.sign(s,bonds(s,1,{security:'corporate',par:600000000,spread:.01}));
  const copy=b.engine.load(b.engine.save(s));
  b.play(s);b.play(copy);
  expect(b.engine.hash(copy)).toBe(b.engine.hash(s));
  expect(close(s,1)).toMatchObject({forced:false,failed:'',deals:[{allotment:600000000}]});
  expect(close(s,1).inventory).toBeGreaterThan(0);
  expect(Math.min(...owes())).toBeGreaterThan(0);
  // The group's close of the month counts each once, as the trial did.
  expect(need(s.organization.parent?.review).capital.items.filter(i=>i.id.startsWith('underwriting:')).map(i=>i.exposure)).toEqual([close(s,1).inventory]);
 });
 /** A bank under a holding company that sold a trust and kept its servicing rights, beside a municipal company at work. */
 function servicing(){
  const s=funded(true),month=()=>s.meta.monthIndex,b={sign:instruct,play:lend,clear:(x:GameState)=>{const at=()=>need(x.businesses.cases.at(-1));while(at().status!=='effective'){if(month()>60||at().status==='refused')throw Error('Never effective');if(at().status==='expired')instruct(x,{business:{id:at().id,month:month(),action:'renew'}});lend(x);}return x;}};
  instruct(s,{filings:{bhc:true},loanSales:{mortgageShare:{res_1st_fixed30:0}}});lend(s,4);
  const price=need(lender.common(s).prices.find(p=>p.action==='placement')?.quote).price;
  instruct(s,{common:{action:'placement',authorized:true,issuer:2,shares:4500000,price,minimum:1,settle:month()+2}});lend(s,4);
  s.supervision.ratings.fill(1);s.cra.ratings[0]=CRA_RATINGS.indexOf('outstanding')+1;s.supervision.nextExam=200;s.supervision.reportDue=-1;
  for(const x of s.businesses.cases)if(x.status==='expired')instruct(s,{business:{id:x.id,month:month(),action:'renew'}});
  lend(s);
  const trusts=establish(b,s,{line:'securitization',arranger,route:{mode:'partner',bankShare:.7,setupCents:10000,counterparty:'arranger'}},[]);
  const dealer=establish(b,s,company,[300000000,300000000,300000000]);
  lend(s,6);
  instruct(s,{securitization:{month:month(),id:trusts,issue:{...ticket(s,'res_1st_fixed30'),servicing:'retained'}}});lend(s);
  expect(trustAssets(need(s.entityBooks),month()-1)).toBeGreaterThan(0);
  return {s,dealer,month};
 }
 for(const later of [0,4])it('goes on while the bank keeps the servicing rights of a trust it sold '+(later?'months before':'the month before'),()=>{
  const {s,dealer}=servicing();
  // From the second month on the rights stand in what the trust remitted, and no longer in what was placed.
  if(later)lend(s,later);
  const row=need(s.entityBooks?.trusts?.[0]?.history.at(-1));
  expect([!!row.placed?.rights,row.receipts.some(x=>x.rights?.right)]).toEqual([!later,!!later]);
  instruct(s,bonds(s,dealer,{security:'go',par:150000000,spread:.006}));
  const copy=lender.load(lender.save(s));
  lend(s);lend(copy);
  expect(lender.hash(copy)).toBe(lender.hash(s));
  expect(close(s,dealer)).toMatchObject({forced:false,failed:'',deals:[{allotment:150000000}]});
  expect(close(s,dealer).inventory).toBeGreaterThan(0);
 });
 /** The trial of an entity order closes the group as early: before the bank's own desks have closed their month. */
 const settled=(s:GameState,id:number,m:number)=>need(s.businesses.events.findLast(e=>e.id===id&&e.month===m)).message;
 it('gives the swaps office that owes the money it needs, and carries out an order for any other subsidiary’s beside it',()=>{
  const {b,s,poor,office,owes}=indebted(),bytes=b.engine.save(s),amount=100000000;
  for(const [id,action] of [[poor,'capitalize'],[office,'capitalize'],[1,'capitalize']] as const){
   const x=b.engine.load(bytes),month=x.meta.monthIndex;
   b.sign(x,{entityOrders:[{id,month,action,amount}]});
   const copy=b.engine.load(b.engine.save(x)),packet=b.engine.loadForecast(b.engine.forecastPacket(x));
   expect(b.engine.forecast(packet,{months:1})).toEqual(b.engine.forecast(x,{months:1}));
   b.play(x);b.play(copy);
   expect(b.engine.hash(copy)).toBe(b.engine.hash(x));
   expect(settled(x,id,month)).toContain(action+' '+amount+' cents settled');
   expect(owes(x)[1]).toBeGreaterThan(0);
   // Money given to the office pays its arrears in the month after.
   b.play(x);
   expect(owes(x)[1]===0).toBe(id===office);
  }
 });
 it('opens a department at the bank while the swaps office owes part of its bill',()=>{
  const {b,s,owes}=indebted(),id=establish(b,s,department,[]);
  expect(owes()[1]).toBeGreaterThan(0);
  expect(settled(s,id,s.meta.monthIndex-1)).toContain('commit '+exposure(department.route)+' cents settled');
  expect(desks(s).map(d=>d.id)).toContain(id);
 });
 for(const later of [0,4])it('makes the same trial before the trusts have closed their month and after it, with rights kept '+(later?'months before':'the month before'),()=>{
  const {s,month}=servicing(),k=lender.catalog;
  if(later)lend(s,later);
  // With another issue signed for the month, so that rights stand in what is remitted and in what is placed.
  const order=ticket(s,'res_1st_fixed30');
  if(order.picks.length)instruct(s,{securitization:{month:month(),id:need(s.entityBooks?.trusts?.[0]).id,issue:{...order,servicing:'retained'}}});
  lockTrusts(k,s);costTrusts(k,s);
  const held=trustAssets(need(s.entityBooks),month()-1),bytes=JSON.stringify(s.entityBooks?.trusts);
  expect(groupStands(k,s,month(),()=>{})).toBe(true);
  expect(JSON.stringify(s.entityBooks?.trusts)).toBe(bytes);
  settleTrusts(k,s,null);
  expect(trustAssets(need(s.entityBooks),month())).not.toBe(held);
  expect(groupStands(k,s,month(),()=>{})).toBe(true);
 });
 for(const later of [0,4])it('carries out an order for a subsidiary’s money while the bank keeps the servicing rights of a trust it sold '+(later?'months before':'the month before'),()=>{
  const {s,dealer,month}=servicing(),amount=10000000;
  if(later)lend(s,later);
  for(const action of ['capitalize','advance'] as const){
   const m=month();
   instruct(s,{entityOrders:[{id:dealer,month:m,action,amount}]});
   const copy=lender.load(lender.save(s));
   lend(s);lend(copy);
   expect(lender.hash(copy)).toBe(lender.hash(s));
   expect(settled(s,dealer,m)).toContain(action+' '+amount+' cents settled');
  }
 });
});
