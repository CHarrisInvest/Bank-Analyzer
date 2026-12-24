/**
 * Every line that deals, places or leads, in one group at once (catalog 20, 27, 32 and 33; 9.28): each
 * client, fee, cost and holding stands on the books of one of them, and is there once.
 */
import {beforeAll,describe,expect,it} from 'vitest';
import {leafOf} from '../src/accounting/coa';
import {spreadMultiple} from '../src/bank/securities-book';
import type {GameState} from '../src/index';
import {need,take as takeMunicipal} from '../bin/capital-markets';
import {credit,engine,IDS,openGroup,play,sign} from '../bin/capital-markets-group';
import {take} from '../bin/investment-bank';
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
