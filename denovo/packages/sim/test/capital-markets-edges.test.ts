/**
 * Capital markets (catalog 32 and 33; 9.28): small cases, each of which rests on one line of the engine
 * that the other tests of the stage pass without.
 */
import {bankConfig} from '@denovo/config';
import {exampleMortgage} from '@denovo/config/business-example';
import {describe,expect,it} from 'vitest';
import type {GameState} from '../src/index';
import {credit,debit,post} from '../src/accounting/ledger';
import {close,type Deal} from '../src/businesses/capital-markets-book';
import {clearUnderwriting,costUnderwriting,invalidUnderwriting,lockUnderwriting,settleUnderwriting} from '../src/businesses/capital-markets';
import {businessCatalog} from '../src/businesses/catalog';
import {groupStands} from '../src/businesses/settle';
import {cents} from '../src/core/money';
import {references} from '../bin/business-example';
import {ask as askMunicipal,balance,bench,child,company,desk,last,mandate,need,take as takeMunicipal,terms} from '../bin/capital-markets';
import {ask,bankBench,order,take} from '../bin/investment-bank';
import {setup} from '../bin/servicing';

const muni=bench(),bank=bankBench(),{engine}=muni,c=engine.catalog;

it('taxes a desk that has not closed its month, in a trial of the group, on this month’s costs and none of last month’s coupons, exempt or not',()=>{
 for(const banking of [false,true]){
  const b=banking?bank:muni,s=banking?bank.working():muni.working(company),none=()=>{if(banking)ask(s);else askMunicipal(s);};
  b.send(s,{takes:banking?ask(s,{ask:'corporate'}).map(take):askMunicipal(s,{security:'go',par:150000000}).map(takeMunicipal)});
  // The month after the closing earns the first coupon on what was left over: a municipal bond's leaves the federal base and not the state's.
  none();b.play(s);none();
  const earned=last(s).interest,tax=need(child(s).history.at(-1)).tax;
  expect(earned).toBeGreaterThan(0);
  expect(tax.state.base-tax.federal.base).toBe(banking?0:earned);
  lockUnderwriting(c,s);clearUnderwriting(s,null);costUnderwriting(c,s);
  const month=s.meta.monthIndex,bill=need(desk(s).plan).cost;
  let copy:GameState|undefined;
  groupStands(c,s,month,x=>{copy=x;});
  const row=need(child(need(copy)).history.at(-1));
  expect(row.period).toBe(month);
  expect([row.tax.federal.base,row.tax.state.base]).toEqual([-bill,-bill]);
 }
});

it('gives each of two sales due in the month of a failed closing its own chance, not the one the lost issue drew',()=>{
 const b=bank,s=b.working();
 b.send(s,{takes:ask(s,{ask:'company'},{ask:'company'}).map(take)});
 const due=need(last(s).engagements).map(e=>e.due);
 expect(due).toEqual([need(due[0]),need(due[0])]);
 while(s.meta.monthIndex<need(due[0])){ask(s);b.play(s);}
 b.sign(s,order(s,{takes:ask(s,{ask:'corporate'}).map(take)}));
 const bytes=b.engine.save(s);
 // A sale closes six times in ten: at a tenth it does, at nine tenths it does not. The bond issue draws first.
 const settle=(...draws:number[])=>{
  const x=b.engine.load(bytes),l=child(x).ledger;
  lockUnderwriting(c,x);clearUnderwriting(x,()=>need(draws.shift()));costUnderwriting(c,x);
  expect(draws).toEqual([]);
  const gone=balance(b.engine,l,'1120');
  post(c.chart,l,{period:x.meta.monthIndex,phase:'opex',source:'test.loss',lines:[debit('8390',cents(gone)),credit('1120',cents(gone))]});
  // Yields jump six points after the signature: the bonds lose more than the fees of both sales bring in.
  x.rates={...x.rates,curveYields:x.rates.curveYields.map(y=>y+.06)};
  settleUnderwriting(c,x,null);
  return last(x);
 };
 for(const [issue,first,second] of [[.1,.9,.1],[.9,.1,.9],[.1,.9,.9],[.9,.1,.1]] as const){
  const h=settle(issue,first,second);
  expect(h).toMatchObject({failed:'Closing failed for want of cash',deals:[],bought:0,engagements:[]});
  expect(h.advised?.map(x=>x.completed)).toEqual([first<.5,second<.5]);
  expect(h.noise).toEqual([2*first-1,2*second-1]);
  // 2.6% of $25,000,000 for each that closed.
  expect(h.fee).toBe(65000000*[first,second].filter(u=>u<.5).length);
 }
});

describe('what a save may say of an old month',()=>{
 for(const t of [terms,company])it('keeps the date its clearing agreement ran to, as signed or as renewed by then: '+t.line,()=>{
  const s=muni.working(t),month=s.meta.monthIndex;
  askMunicipal(s);
  muni.send(s,{renew:{clearing:mandate.clearing,expires:300,accepted:true}});
  for(let i=0;i<3;i++){askMunicipal(s);muni.play(s);}
  askMunicipal(s);
  const at=(x:GameState,m:number)=>need(desk(x).history.find(h=>h.month===m));
  expect([month-1,month,month+1].map(m=>at(s,m).expires)).toEqual([mandate.expires,300,300]);
  expect(invalidUnderwriting(c,s,false,false)).toBe(false);
  for(const m of [month-1,month,month+1])for(const by of [-1,1]){
   const x=structuredClone(s);
   at(x,m).expires+=by;
   expect(invalidUnderwriting(c,x,false,false),m+' '+by).toBe(true);
   expect(()=>engine.load(engine.save(x))).toThrow('Invalid underwriting close');
  }
 });
});

it('places a share that comes to whole denominations whole, whatever the last bit of the product says',()=>{
 const {placement,flow}=bankConfig.investmentBank,rates={...need(setup.rates),equity:1};
 expect([placement.placed,placement.noise,flow.denomination]).toEqual([.85,.4,100000]);
 const placed=(par:number,noise:number)=>{
  const deal:Deal={allotment:par,coupon:0,by:'order',mandate:{issuer:5001,kind:'placement',security:'corporate',qualified:false,par,months:84,spread:.02}};
  return need(close(c,{line:'investmentBank',month:5,deals:[deal],partner:false,clears:[],all:false,rates,noise:[noise],forced:false},[]).placed[0]).agent;
 };
 // 85% less two fifths of the draw: 53%, 65% and 69% of the issue, each a whole number of thousands of dollars.
 expect([placed(500000000,-.8),placed(502000000,-.5),placed(560000000,-.4)]).toEqual([265000000,326300000,386400000]);
 // A thousand dollars that is not whole is still left out.
 expect(placed(500100000,-.8)).toBe(265000000);
});

it('lets a line of the capital markets family name a class of security, and a line of no other family',()=>{
 const engine=need(references.engines.get(exampleMortgage.revenueModel.engine)),register=(family:string)=>businessCatalog([{...exampleMortgage,family,products:['muni_go']}],bankConfig,c.chart,
  {...references,engines:new Map([[exampleMortgage.revenueModel.engine,{...engine,family,products:['muni_go'],validate:()=>undefined}]])});
 expect(register('capitalMarkets')).toHaveLength(1);
 expect(()=>register(exampleMortgage.family)).toThrow('unknown or incompatible product muni_go');
});
