import fc from 'fast-check';
import {describe,expect,it} from 'vitest';
import {allocate,fact,unpack,type Fact} from '../src/businesses/profit';
import {deskEconomics,indication} from '../src/businesses/economics';
import {servicingEconomics} from '../src/businesses/servicing-economics';
import {createEngine,type GameState} from '../src/index';
import {bankConfig} from '@denovo/config';
import {openAgency} from '../bin/agency';
import {bench as community,company as parentCdc,sub as cdc} from '../bin/community';
import {bench as muni,company as muniCompany} from '../bin/capital-markets';
import {openDesk as openSwaps,play as playSwaps,route as swapRoute,swap} from '../bin/customer-derivatives';
import {bench as processing,desk as processor} from '../bin/data-services';
import {openDealer} from '../bin/dealer';
import {lease,openLease,play as playLease,route as leaseRoute} from '../bin/equipment';
import {insurerBench} from '../bin/insurer';
import {bankBench} from '../bin/investment-bank';
import {competing} from '../bin/merchant';
import {play as playDesk} from '../bin/treasury';
import {engine as servicers,play as playServicer,setup as servicerSetup,sign} from '../bin/servicing';
import {arranger,openDesk as openTrusts,route as trustRoute} from '../bin/securitization';
import {busyBench,desk as titleDesk,route as titleRoute,sells} from '../bin/title-company';

/**
 * One rule for the bank's common costs (Stage 34, C5; 9.17.9): each company of the group at work weighs the bank's pools by its own people
 * and work, whoever owns it, and the row of its line at the bank carries the share. What a processor hosts for other banks is no work of the
 * bank's and weighs nothing (Stage 36, item 156). Worked here pool by pool, beside `allocate`.
 */
const {catalog:c}=createEngine(bankConfig,{checkInvariants:false}),METHODS=['revenue','rwa'] as const;
function need<T>(v:T|null|undefined):T{if(v===undefined||v===null)throw Error('Missing');return v;}
type Out=ReturnType<typeof allocate>[number];
const id=(f:Pick<Fact,'product'>)=>f.product.slice(f.product.indexOf('.')+1),companies=(rows:readonly Fact[])=>rows.filter(f=>f.entity>2&&/^business\./.test(f.product));
const busy=(f:Fact)=>f.fte+f.transactions+f.accounts+f.originations+f.platform>0;
/** A servicing company of the holding company's, as `servicing.test.ts` opens one. */
function servicer(){
 const s=servicers.newGame({...servicerSetup,charter:'national'});
 sign(s,{filings:{bhc:true}});playServicer(s,4);
 const price=need(servicers.common(s).prices.find(x=>x.action==='placement')?.quote).price;
 sign(s,{common:{authorized:true,action:'placement',issuer:2,minimum:1,shares:300000,price,settle:6}});playServicer(s,4);
 s.supervision.ratings.fill(1);s.supervision.nextExam=99;s.supervision.reportDue=-1;
 sign(s,{business:{month:8,id:1,action:'launch',terms:{line:'servicingOffice',servicing:{fairValue:false,government:false},route:{mode:'liftout',producers:1,rampMonths:1,signingCents:10000,guaranteesCents:10000,portableClients:50,attrition:.2,disputeRisk:.25}}}});
 playServicer(s,10);sign(s,{business:{month:18,id:1,action:'renew'}});playServicer(s);
 for(const [action,amount] of [['capitalize',10000000],['commit',20000]] as const){sign(s,{entityOrders:[{action,id:1,month:s.meta.monthIndex,amount}]});playServicer(s);}
 playServicer(s,3);sign(s,{servicing:{month:24,id:1,policy:{retain:false,utilization:1,limit:200000000},contract:200000000}});playServicer(s,3);
 return s;
}
/** What each line of the bank, and each company, is due of the pools, in cents and parts of one. */
function byHand(rows:readonly Fact[],method:'revenue'|'rwa'){
 const bank=rows.filter(f=>f.entity===1&&!['tax','legacy','shared'].includes(f.line)),mine=(x:Fact)=>bank.find(f=>f.line===x.line&&/\./.test(f.product)&&id(f)===id(x)),at=companies(rows).filter(x=>busy(x)||bank.some(f=>f===mine(x)&&busy(f)));
 const due=new Map<Fact,number>();let given=0;
 for(const pool of rows){
  const d=pool.driver;if(!d)continue;
  const count=(f:Fact,company:boolean)=>company&&f.line==='processing'&&(d==='accounts'||d==='transactions')?0:d==='overhead'?Math.max(0,method==='rwa'?f.rwa:f.interestIncome-f.interestExpense+f.noninterestIncome+f.securitiesGains+f.ftp):d==='platform'&&company?Math.min(1,f.platform):f[d];
  const all=bank.reduce((n,f)=>n+count(f,false),0)+at.reduce((n,f)=>n+count(f,true),0);
  if(!all)continue;
  given+=pool.noninterestExpense;
  for(const f of bank)due.set(f,(due.get(f)??0)+pool.noninterestExpense*count(f,false)/all);
  for(const f of at)due.set(f,(due.get(f)??0)+pool.noninterestExpense*count(f,true)/all);
 }
 return {due,given,at,mine};
}
/** Holds a month to it, and returns how many companies were at work in it. */
function hold(rows:readonly Fact[]){
 let working=0;
 for(const method of METHODS){
  const {due,given,at,mine}=byHand(rows,method),out=allocate([...rows],method),took=(f:Out)=>f.allocated+f.overhead,pools=rows.filter(f=>f.driver).length;
  working=at.length;
  // The rows of each pool sum to the pool, whatever companies there are.
  const lines=out.filter(f=>!f.driver);
  expect(lines.reduce((n,f)=>n+took(f),0)).toBe(given);
  expect(out.reduce((n,f)=>n+took(f),0)).toBe(0);
  // No company's own row takes any of it: its result is its own books'.
  for(const f of companies(out).map(f=>f as Out)){
   expect([f.allocated,f.overhead,f.taxShare]).toEqual([0,0,0]);
   expect(f.net).toBe(f.interestIncome-f.interestExpense+f.noninterestIncome+f.securitiesGains+f.ftp-f.provision-f.noninterestExpense-f.incomeTax);
  }
  for(const x of at){
   const own=mine(x),rowsOf=out.filter(f=>f.entity===1&&f.line===x.line&&id(f)===id(x)&&/\./.test(f.product));
   expect(rowsOf,x.line).toHaveLength(1);
   expect(Math.abs(took(need(rowsOf[0]))-(due.get(x)??0)-(own?need(due.get(own)??0):0)),x.line+' '+method).toBeLessThanOrEqual(pools);
  }
  // The rows of the bank are the ones it had, and one for each company at work whose line had none.
  expect(out.length-rows.length).toBe(at.filter(x=>!mine(x)).length);
  const kept=out.slice(0,rows.length);expect(kept.map(f=>[f.entity,f.line,f.product])).toEqual(rows.map(f=>[f.entity,f.line,f.product]));
 }
 return working;
}
const open:Record<string,()=>GameState>={
 merchantSub:()=>competing(false),merchantCompany:()=>competing(true),
 leasing:()=>{const s=openLease({line:'leasing',lease,route:leaseRoute});playLease(s,6);return s;},
 securitizationOffice:()=>{const s=openTrusts({line:'securitizationOffice',arranger,route:trustRoute});community().play(s,3);return s;},
 swapOffice:()=>{const s=openSwaps({line:'swapOffice',swap,route:swapRoute});playSwaps(s,4);return s;},
 cdc:()=>community().working(cdc,200000000),
 cdcCompany:()=>{const b=community();return b.working(parentCdc,200000000,b.opening(true));},
 muniDealerCompany:()=>muni().working(muniCompany),
 investmentBank:()=>bankBench().working(),insurer:()=>insurerBench().working(),
 title:()=>busyBench().start({...sells,route:{...titleRoute,producers:1}},undefined,9),
 processing:()=>{const b=processing(),s=b.working();b.play(s,3);return s;},
 brokerDealer:()=>{const s=openDealer();playDesk(s,6);return s;},servicingOffice:servicer,
 limitedAgency:()=>{const s=openAgency();playDesk(s,6);return s;},
};
const kept=new Map<string,GameState>(),game=(line:string)=>{const s=kept.get(line)??need(open[line])();kept.set(line,s);return s;};
describe('each kind of company of the group',()=>{
 it.each(Object.keys(open))('%s: weighs the bank’s pools in every month it is at work, and its line’s row at the bank carries it',line=>{
  const s=game(line);let working=0,carried=0;
  for(const h of s.management.history){
   const rows=unpack(c,h);
   if(!companies(rows).length)continue;
   if(hold(rows))working++;
   carried+=allocate(rows,'revenue').filter(f=>f.entity===1&&companies(rows).some(x=>x.line===f.line&&id(x)===id(f))).reduce((n,f)=>n+f.allocated,0);
  }
  expect(companies(unpack(c,need(s.management.history.at(-1)))).length).toBeGreaterThan(0);
  expect(working).toBeGreaterThan(1);expect(carried).toBeGreaterThan(0);
 },60_000);
 it('has the people of an office of the bank’s for swaps or securitizations on the company’s own row, and nobody twice',()=>{
  for(const [line,seats] of [['swapOffice',(s:GameState)=>s.entityBooks?.swaps?.[0]?.history.at(-1)?.seats],['securitizationOffice',(s:GameState)=>s.entityBooks?.trusts?.[0]?.history.at(-1)?.seats]] as const){
   const s=game(line),rows=unpack(c,need(s.management.history.at(-1))).filter(f=>f.line===line&&id(f)==='1');
   expect(need(seats(s))).toBeGreaterThan(0);
   expect(rows.map(f=>[f.entity>2,f.fte]).sort()).toEqual([[false,0],[true,need(seats(s))]]);
  }
 });
});
describe('any mix of companies',()=>{
 /** The bank of one game with the companies of all the others beside its own. */
 function mixed(){
  const all=Object.keys(open).flatMap(line=>companies(unpack(c,need(game(line).management.history.at(-1))))),bank=unpack(c,need(game('merchantSub').management.history.at(-1))).filter(f=>f.entity<=2);
  return {bank,all:all.map((f,k)=>({...f,entity:3+k,product:'business.'+(100+k)}))};
 }
 it('shares each pool once over all of them together, one user each of the desks’ shared platform',()=>{
  const {bank,all}=mixed();
  expect(all.length).toBeGreaterThan(13);
  expect(bank.some(f=>f.driver==='platform'&&f.noninterestExpense>0)).toBe(true);
  expect(hold([...bank,...all])).toBeGreaterThan(10);
 });
 it('leaves out one that has closed, been handed over or not yet begun, though it holds money and earns interest',()=>{
  const {bank,all}=mixed(),still={...fact('insurer','business.900','',99),interestIncome:5_000_000,balance:900_000_000,rwa:900_000_000};
  for(const method of METHODS){
   const with_=allocate([...bank,...all,still],method),without=allocate([...bank,...all],method);
   expect(with_.filter(f=>f.entity===1)).toEqual(without.filter(f=>f.entity===1));
  }
  hold([...bank,...all,still]);
 });
 it('gives nothing out where no line and no company has any of what a pool is shared by',()=>{
  const rows=[fact('alm'),{...fact('shared','fte'),driver:'fte' as const,noninterestExpense:1000},{...fact('title','business.1','',3),transactions:5}];
  hold(rows);
  expect(allocate(rows,'revenue').every(f=>!f.allocated&&!f.overhead)).toBe(true);
 });
 it('ties for any companies, two of one line and a bank with nothing to weigh among them',()=>{
  const n=fc.integer({min:0,max:5_000_000}),few=fc.integer({min:0,max:30}),line=fc.constantFrom('title','insurer','cdc','brokerDealer','leasing');
  const company=fc.record({line,fte:few,transactions:few,accounts:n,originations:n,platform:n,rwa:n,noninterestIncome:fc.integer({min:-100_000,max:5_000_000}),has:fc.boolean()});
  const pool=fc.record({driver:fc.constantFrom('accounts','transactions','fte','originations','overhead','platform' as const),noninterestExpense:fc.integer({min:-1000,max:90_000_000})});
  fc.assert(fc.property(fc.array(company,{maxLength:6}),fc.array(pool,{minLength:1,maxLength:6}),few,n,(xs,pools,fte,accounts)=>{
   const rows=[{...fact('commercial','ci_term'),fte,accounts,rwa:accounts},fact('alm'),
    ...pools.map((p,k)=>({...fact('shared',p.driver+k),...p})) as Fact[],
    ...xs.flatMap(({has,...x},k)=>[...(has?[{...fact(x.line,'referrals.'+(k+1)),noninterestExpense:1000}]:[]),{...fact(x.line,'business.'+(k+1),'',3+k),...x}])];
   hold(rows);
  }),{numRuns:300});
 });
 it('goes on tying through a wind-down and after the last bill is paid, when the company carries nothing',()=>{
  const b=busyBench(),s=b.start({...sells,route:{...titleRoute,producers:1}},undefined,6);
  b.sign(s,b.act(s,'runoff'));
  for(let i=0;titleDesk(s).completed===undefined;i++){expect(i).toBeLessThan(24);b.play(s);}
  b.play(s,2);
  const months=s.management.history.slice(-24).map(h=>unpack(c,h)),at=months.map(hold);
  expect(at.filter(Boolean).length).toBeGreaterThan(6);expect(at.at(-1)).toBe(0);
  expect(allocate(need(months.at(-1)),'revenue').filter(f=>f.line==='title').map(f=>[f.entity>2,f.allocated+f.overhead])).toEqual([[true,0]]);
 });
});
describe('who reads it',()=>{
 it('leaves a company’s own accounts as they were, and shows its line with the share',()=>{
  const b=community(),s=b.working(cdc,200000000),kid=need(s.entityBooks?.children[0]);
  for(const method of METHODS){
   const own=need(b.engine.profitability(s,{method,entity:kid.id,span:'month'}).health[0]),line=need(b.engine.profitability(s,{method,span:'month'}).health.find(x=>x.name==='cdc'));
   expect([own.allocated,own.overhead]).toEqual([0,0]);
   expect(line.allocated+line.overhead).toBeGreaterThan(0);
   expect(line.pretax).toBe(own.pretax-line.allocated-line.overhead);
  }
 });
 it('shows the share once in the economics of a desk, a servicer and a processor',()=>{
  const s=game('merchantSub'),sub=need(s.entityBooks?.services?.desks.find(d=>!d.bank)),rows=allocate(unpack(c,need(s.management.history.at(-1))),'revenue'),mine=need(rows.find(f=>f.entity===1&&f.product==='business.'+sub.id));
  expect(mine.line).toBe('merchantSub');
  const h=need(sub.history.at(-1)),x=need(deskEconomics(c,s,sub,'revenue'));
  expect(x.model.fixed).toBe(h.payroll+h.fixed+h.shared+mine.allocated+mine.overhead);
  const t=game('processing'),last=need(processor(t).history.at(-1)),row=need(allocate(unpack(c,need(t.management.history.at(-1))),'revenue').find(f=>f.product==='affiliate.1'));
  // What the processor pays the bank stands against its share, once: the row's result is the charge less the share.
  expect(last.charge).toBeGreaterThan(0);
  expect(row.pretax).toBe(last.charge-last.struck-row.allocated-row.overhead);
 });
 it('annualizes a servicer’s year by its months, though each has two rows: the company’s and the one with its share',()=>{
  const s=game('servicingOffice'),d=need(s.entityBooks?.servicing?.[0]),months=d.history.slice(-12),h=need(months.at(-1));
  const rows=months.flatMap(x=>allocate(unpack(c,need(s.management.history[x.month])),s.management.method).filter(f=>f.product==='business.1'&&f.entity>0));
  expect(rows.length).toBe(2*months.length);
  const yearly=(f:(x:Out)=>number)=>Math.round(12/months.length*rows.reduce((n,x)=>n+f(x),0)),first=need(months[0]).stock;
  for(const stress of [false,true])expect(servicingEconomics(c,s,need(s.businesses.cases[0]),d)[stress?'adverse':'indication']).toBe(
   indication(c.config.profit,yearly(f=>f.noninterestIncome),yearly(f=>f.pretax),h.stock?1-h.late/h.stock:0,first?h.stock/first-1:0,stress));
 });
});
