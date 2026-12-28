import {describe,expect,it} from 'vitest';
import {bankConfig,type BusinessTerms} from '@denovo/config';
import type {GameState} from '../src/index';
import {consensusPath} from '../src/index';
import {credit,debit,post} from '../src/accounting/ledger';
import {coverOf,invalidDataServices,lockDataServices,sharedCosts,shareOf} from '../src/businesses/data-services';
import {marginOf} from '../src/businesses/data-services-economics';
import {allocate,unpack} from '../src/businesses/profit';
import {cents} from '../src/core/money';
import {trial} from '../src/corporate/payout';
import {setup} from '../bin/servicing';
import {rent,ask,balance,bench,child,CAPITAL,desk,last,lifted,mandate,need,paper,QUIET,route,terms,windDown,with_} from '../bin/data-services';
import {COST_PARTS} from '../src/game/operations';

const b=bench(QUIET),{engine,play,sign,send}=b,c=engine.catalog;
const code=(leaf:number)=>need(c.chart.leaves[leaf]).code;
/** Net postings of a month on one ledger by source and account. */
function posted(l:GameState['bank']['ledger'],month:number,prefix='processing.'){
 const out:Record<string,Record<string,number>>={};
 for(const e of l.journal)if(e.period===month&&e.source.startsWith(prefix))for(const x of e.lines){const to=(out[e.source.slice(prefix.length)]??={});to[code(x.account)]=(to[code(x.account)]??0)+x.amount;}
 return out;
}
const again=(s:GameState)=>engine.load(engine.save(s));
/** One desk with its team and platform, and one that has two clients live. */
const base=b.working();
const live=again(base);
send(live,{policy:{mode:'manual',people:6,most:10,steps:3}});play(live,2);
send(live,{signs:ask(live,{accounts:60000,price:300},{accounts:33600,price:300}).map(paper)});play(live,8);
const fresh=(s:GameState=live)=>again(s);
/** The same with less money behind it, and with one client live on it. */
const thin=b.working(terms,240000000),worked=again(thin);
send(worked,{policy:{mode:'manual',people:5,most:9,steps:9}});play(worked,2);
send(worked,{signs:ask(worked,{accounts:60000}).map(paper)});play(worked,8);

describe('authority and money',()=>{
 it('asks for a holding company, no financial holding company and no license, then a notice, a plan and six months',()=>{
  const plain=engine.newGame({...setup,charter:'national'});
  play(plain);
  expect(engine.submitDecisions(plain,{business:{id:1,month:plain.meta.monthIndex,action:'launch',terms}}).ok).toBe(false);
  const s=b.launch(),x=need(s.businesses.cases[0]),filed=need(x.filed);
  expect(x.reviews.map(r=>[r.kind,r.due-filed])).toEqual([['plan',2],['notice',2]]);
  expect(x.earliest).toBe(filed+8);
  expect(s.organization.fhcSince).toBeNull();
  while(s.meta.monthIndex<=filed+7)play(s);
  // The last month under review: nothing can be funded.
  expect(need(s.businesses.cases[0]).effective).toBeNull();
  expect(engine.submitDecisions(s,{entityOrders:[{id:1,month:s.meta.monthIndex,action:'capitalize',amount:CAPITAL}]}).ok).toBe(false);
  b.clear(s);
  expect(need(s.businesses.cases[0]).effective).toBeGreaterThanOrEqual(filed+8);
 });
 it('takes the agreement only at the market’s price, with this line, and with the platform’s opening paid for',()=>{
  const s=b.opening(),go=(t:unknown)=>engine.submitDecisions(engine.load(engine.save(s)),{business:{id:1,month:s.meta.monthIndex,action:'launch',terms:t as BusinessTerms}}).ok;
  expect(go(terms)).toBe(true);
  expect(go({...terms,dataServices:{...mandate,person:899999}})).toBe(false);
  expect(go({...terms,dataServices:{...mandate,platform:2000001}})).toBe(false);
  expect(go({...terms,dataServices:{...mandate,approved:false}})).toBe(false);
  expect(go({...terms,route:{...route,platformCents:199999999}})).toBe(false);
  expect(go({...terms,line:'leasing'})).toBe(false);
  expect(go({...terms,route:{mode:'partner',counterparty:'other',bankShare:.2,setupCents:1}})).toBe(false);
  expect(go({...terms,route:lifted})).toBe(true);
  expect(go({line:'processing',route:{...route,platformCents:1}})).toBe(true);
 });
 it('stays a proposal when it is bought, and keeps today’s empty line without an agreement',()=>{
  const s=b.launch({...terms,route:{mode:'buy',seller:'other',priceCents:1000000,incomingBookCents:500000,integrationCents:1,integrationRisk:.1}});
  play(s,9);
  expect(['marketplace','expired','refused']).toContain(need(s.businesses.cases[0]).status);
  expect(s.entityBooks?.dataServices).toBeUndefined();
  const t=b.open({line:'processing',route});
  play(t,3);
  expect(t.entityBooks?.dataServices).toBeUndefined();
  expect(need(t.entityBooks?.children[0]).committed).not.toBeNull();
  expect(engine.businesses(t).cases[0]).not.toHaveProperty('dataServices');
 });
 it('borrows from the bank inside Regulation W, before it holds a client’s deposit, and never after',()=>{
  const s=fresh(base),shrink=(t:GameState,total:number)=>{for(const x of [need(t.bank.capital),need(t.closes.at(-1)).bank.capital])(x as {totalCapital:number}).totalCapital=total;};
  // 2026-12-25, Stage 34 (U4): what is signed is what settles. An advance past its collateral or the bank's limit is refused as it is signed; until then it was accepted, and refused at 11a for "Reg W".
  const go=(amount:number,t=again(s),total?:number)=>{if(total)shrink(t,total);if(!engine.submitDecisions({...t},{entityOrders:[{id:1,month:t.meta.monthIndex,action:'advance',amount}]}).ok)return 'refused';sign(t,{entityOrders:[{id:1,month:t.meta.monthIndex,action:'advance',amount}]});play(t);return child(t).history.at(-1)?.order?.action??t.businesses.events.at(-1)?.message;};
  // A tenth of the bank's $5,000,000 is $500,000, to the cent.
  expect(go(50000000,again(s),500000000)).toBe('advance');
  expect(go(50000001,again(s),500000000)).toBe('refused');
  // Pledged cash of its own must cover the loan by the haircut: a subsidiary that has spent its cash gets nothing.
  const cash=(t:GameState)=>balance(engine,child(t).ledger,'1120'),poor=again(s);
  while(cash(poor)>240000000)rent(b,poor);
  expect(cash(poor)).toBeGreaterThan(140000000);
  expect(go(Math.floor(cash(poor)*.95),poor)).toBe('refused');
  // One whose cash will not reach over the month's own bills is refused as it is signed.
  while(rent(b,poor));
  expect(engine.submitDecisions(poor,{entityOrders:[{id:1,month:poor.meta.monthIndex,action:'advance',amount:1000000}]}).ok).toBe(false);
  send(s,{signs:ask(s,{accounts:33600}).map(paper)});
  expect(last(s).held).toBeGreaterThan(0);
  expect(engine.submitDecisions(s,{entityOrders:[{id:1,month:s.meta.monthIndex,action:'advance',amount:1000000}]}).ok).toBe(false);
 });
});

describe('a month on both books',()=>{
 it('ties a hand invoice to the postings and the balances, to the cent',()=>{
  const s=fresh(),before=child(s).ledger.balances.slice(),bank=balance(engine,s.bank.ledger,'1120');void bank;
  const month=s.meta.monthIndex,raise=1.03**Math.floor((month-need(s.businesses.cases[0]).signed)/12),{staffing}=bankConfig,scale=(s.staff.assets/staffing.pay.reference)**staffing.pay.elasticity,head=(k:number)=>Number(s.staff.headcount[k]);
  // By hand: operations are six tenths specialists and four tenths servicers, technology its own; salary, loading, size and raises.
  const salary=(id:string)=>need(staffing.roles[id]).salary*staffing.pay.loading*scale*s.staff.payIndex*100/12;
  const bankPay=Math.floor(head(4)*(.6*salary('opsSpecialist')+.4*salary('servicer'))+head(6)*salary('itSpecialist')),bankPeople=head(4)+head(6);
  play(s);
  const h=last(s),i=h.input,own=posted(child(s).ledger,month),theirs=posted(s.bank.ledger,month);
  // Two clients of 60,000 and 33,600 accounts: 100 and 56 new ones a month.
  const ages=h.book.clients.map(x=>month-need(x.live)),n=[60000+Math.floor(1200*Number(ages[0])/12),33600+Math.floor(672*Number(ages[1])/12)];
  expect(h.lines.map(l=>l.accounts)).toEqual(n);
  const bill=(n.reduce((a,v)=>a+v,0))*300,due=h.book.clients.reduce((a,x)=>a+x.bills.filter(z=>z.month===month).reduce((v,z)=>v+z.amount,0),0);
  const wages=Math.round(6*i.wage),platform=Math.round(i.prices*16000000),service=Math.round(i.prices*(n.reduce((a,v)=>a+v,0)*(45+32)));
  expect([h.gross,h.credit,h.costs.payroll,h.costs.platform,h.costs.service,h.cost]).toEqual([bill,0,wages,platform,service,wages+platform+service]);
  // What the bank lent is its operations and technology people's time at the market's $9,000, up to what it pays them, and its platforms at the signed price.
  const charge=h.charge;
  expect(charge).toBe(Math.min(bankPay,Math.floor(Math.min(2,bankPeople)*900000*raise))+Math.round(1000000*raise));
  expect(own).toEqual({bill:{'1690':bill,'7190':-bill},...(h.applied?{applied:{[c.roles.accruedExpenses]:h.applied,'1690':-h.applied}}:{}),...(h.collected?{collection:{'1120':h.collected,'1690':-h.collected}}:{}),
   costs:{'8110':wages,'8390':platform+service,[c.roles.accruedExpenses]:-h.cost},paid:{[c.roles.accruedExpenses]:h.cost,'1120':-h.cost},
   charge:{'8390':charge,[c.roles.accruedExpenses]:-h.charge},settled:{[c.roles.accruedExpenses]:h.charge,'1120':-h.charge}});
  expect(theirs).toEqual({charge:{'1690':h.charge,'7190':-h.charge},settled:{'1120':h.charge,'1690':-h.charge}});
  expect(balance(engine,child(s).ledger,'1690')).toBe(due);
  expect(Number(before.length)).toBe(child(s).ledger.balances.length);
  // External margin, worked again from the journal: the charge stands beside it.
  const rev=-need(need(own.bill)['7190']),cost=need(need(own.costs)['8110'])+need(need(own.costs)['8390']);
  expect(marginOf(h)).toEqual({revenue:rev,credits:0,direct:cost,margin:rev-cost,charge:h.charge});
 });
 it('takes the charge out of the group once: its income and expense are those of the outside bills alone',()=>{
  const s=fresh();
  for(const span of ['month','quarter','ytd','trailing'] as const){
   const view=engine.statements(s,{span,scope:'company'}),{from,to}=view,rows=desk(s).history.filter(h=>h.month>=from&&h.month<=to),entity=engine.entityStatements(s,child(s).id,span==='trailing'&&child(s).since>from?'month':span);
   expect(view.income.totals.netIncome).toBe(engine.profitability(s,{span}).totals.net);
   expect(entity.income.totals.noninterestIncome).toBe(rows.filter(h=>h.month>=entity.from).reduce((n,h)=>n+h.gross-h.credit+h.fees,0));
  }
  const group=engine.statements(s,{span:'month',scope:'company'}).income.totals,bankOnly=engine.statements(s,{span:'month',scope:'bank'}).income.totals,h=last(s);
  const own=engine.entityStatements(s,child(s).id,'month').income.totals;
  // The bank's own income holds the charge; the group's holds the subsidiary's outside income in its place.
  expect(group.noninterestIncome).toBe(bankOnly.noninterestIncome-h.charge+h.gross-h.credit);
  expect(own.noninterestExpense).toBe(h.cost+h.charge);
  const profit=engine.profitability(s,{span:'month'}),line=need(profit.health.find(x=>x.name==='processing'));
  // Economic capital: the target on bills and claims, and 15% of a year's fees.
  expect(line.operational).toBe(Math.round((h.gross-h.credit)*12*.15));
  expect(line.capital).toBe(Math.round(h.bills*s.settings.capitalTargets.cet1)+line.operational);
  expect(line.raroc).not.toBeNull();expect(line.roe).not.toBeNull();
 });
 it('changes nothing at the bank but its charge: core, vendors, people, incidents, customers, deposits and loans are the same to the cent',()=>{
  // The first month both open on the same books: every line of the bank's operations is the same to the cent but the charge.
  const names=(p:GameState['bank']['ledger'])=>{const x=need(p.periods.at(-1)).activity;return Object.fromEntries(c.chart.leaves.filter(a=>Number(x[a.leaf])&&['noninterestIncome','noninterestExpense','provision','interestExpense'].includes(a.class)).map(a=>[a.code,Number(x[a.leaf])]));};
  {
   const one=b.open({line:'processing',route}),two=b.open(terms);play(one);play(two);
   const x=names(one.bank.ledger),y=names(two.bank.ledger);
   for(const k of new Set([...Object.keys(x),...Object.keys(y)]))if(k!=='7190')expect(y[k],k).toBe(x[k]);
   expect(y['7190']).toBe(-last(two).charge);expect(two.staff).toEqual(one.staff);
  }
  // The same desk with two clients and with none: a year on, the bank and everyone it serves are the same to the last bit.
  const none=fresh(base),busy=fresh(base);
  for(const s of [none,busy]){send(s,{policy:{mode:'manual',people:6,most:6,steps:0}});play(s,2);}
  sign(busy,{dataServices:{id:1,month:busy.meta.monthIndex,signs:ask(busy,{accounts:60000},{accounts:33600}).map(paper)}});
  play(busy,12);play(none,12);
  expect(last(busy).accounts).toBeGreaterThan(93600);expect(last(none).accounts).toBe(0);
  for(const key of ['bank','technology','staff','operations','incidents','customers','premises','marketing','satisfaction','compliance'] as const)expect(busy[key],key).toEqual(none[key]);
 });
 it('keeps an unpaid charge as a claim on both books, pays its suppliers first, stops intake and the bank’s help, and is not rescued the same month',()=>{
  const s=broke(fresh(worked)),l=()=>child(s).ledger,h=last(s),bank=()=>posted(s.bank.ledger,s.meta.monthIndex-1);
  // The month it runs dry: suppliers first, the bank last, and the whole charge stands, covered by the clients' bills.
  expect(h.unpaid+h.paid).toBe(h.cost);expect(h.unpaid).toBeGreaterThan(0);
  expect([h.settled,h.owed,h.struck]).toEqual([0,h.charge,0]);expect(h.bills).toBeGreaterThan(h.owed*1.3);
  expect(balance(engine,l(),c.roles.accruedExpenses)).toBe(-h.unpaid-h.owed);
  expect(need(bank().charge)['1690']).toBe(h.charge);
  const claim=h.owed;
  // The rescue is signed for the coming month: the suppliers and the bank wait a month more, and it is spent on them the month after.
  sign(s,{entityOrders:[{id:1,month:s.meta.monthIndex,action:'capitalize',amount:100000000}]});play(s);
  const stuck=last(s);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  // The bank lends no more of its people while it is owed: nothing more is billed, and its income holds nothing of it.
  expect([stuck.charge,stuck.input.lent,stuck.owed]).toEqual([0,0,claim]);
  expect(bank()).toEqual({});
  expect(stuck.input.reason).toBe('suspended');
  expect(again(s).entityBooks).toEqual(s.entityBooks);
  expect(engine.submitDecisions(fresh(s),{business:{id:1,month:s.meta.monthIndex,action:'restart'}}).ok).toBe(false);
  play(s);
  expect(last(s)).toMatchObject({unpaid:0,owed:0,settled:claim,charge:0});
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'restart'}});play(s);
  expect(s.businesses.cases[0]?.status).toBe('effective');
  expect(last(s).input.reason).toBe('');
  expect(last(s).charge).toBeGreaterThan(0);
 });
 it('lets a claim stand only inside a tenth of the bank’s capital and the cover of the month’s bills, to the cent, and takes the rest back off both books',()=>{
  const ready=broke(fresh(worked),true),go=(total?:number)=>{
   const s=again(ready);
   if(total)for(const x of [need(s.bank.capital),need(s.closes.at(-1)).bank.capital])(x as {totalCapital:number}).totalCapital=total;
   play(s);
   return s;
  };
  const whole=last(go()).owed;
  expect(whole).toBe(last(go()).charge);
  // A tenth of ten times the charge is the charge. Ten cents less capital, a cent less credit.
  expect([last(go(whole*10)).owed,last(go(whole*10)).struck]).toEqual([whole,0]);
  const s=go(whole*10-10),h=last(s),month=h.month;
  expect([h.owed,h.struck]).toEqual([whole-1,1]);
  expect(posted(child(s).ledger,month).struck).toEqual({[c.roles.accruedExpenses]:1,'8390':-1});
  expect(posted(s.bank.ledger,month).struck).toEqual({'7190':1,'1690':-1});
  // The cover: other property at 130% (06 §4.4), of this month's bills alone.
  const x=need(h.book.clients[0]),cover=(amount:number,at=h.month)=>coverOf(c,3,1e12,[],{month:h.month,book:{...h.book,clients:[{...x,bills:[{month:at,amount}]}]}},1000);
  expect([cover(1300),cover(1299),cover(0),cover(1300,h.month-1)]).toEqual([1000,999,0,0]);
  // What other affiliates owe comes out of the fifth there is for all of them.
  const other={affiliate:4,amount:1500,kind:'credit' as const,marketTerms:true,lowQuality:false};
  expect(coverOf(c,3,10000,[other],{month:h.month,book:{...h.book,clients:[{...x,bills:[{month:h.month,amount:5000}]}]}},1000)).toBe(500);
  // A claim larger than its limit is refused on load, and so is one that was taken back too far.
  expect(invalidDataServices(c,s,false,false)).toBe(false);
  for(const by of [1,-1]){const bad=structuredClone(s);last(bad).owed+=by;last(bad).struck-=by;last(bad).book.charge+=by;expect(invalidDataServices(c,bad,false,false)).toBe(true);}
  // The limit it is held to is the one the bank's last close gives, ten cents of capital to the cent of credit.
  for(const by of [10,-10]){const bad=structuredClone(s);(need(bad.closes[month-1]).bank.capital as {totalCapital:number}).totalCapital+=by;expect(invalidDataServices(c,bad,false,false)).toBe(true);}
 });
 it('takes back a charge no client’s bill covers, never counts it as the bank’s income, and lends nobody until there is cash for the next',()=>{
  const s=again(thin);
  while(rent(b,s));
  while(!last(s).struck){const before=again(s);play(s);if(!last(s).struck)continue;
   // The month's whole charge comes back: the bank's income holds nothing of it.
   const h=last(s),own=(t:GameState)=>-Number(need(t.bank.ledger.periods.at(-1)).activity[need(c.chart.leafByCode.get('7190'))]);
   expect([h.struck,h.owed,h.settled]).toEqual([h.charge,0,0]);
   expect(own(s)).toBe(0);expect(own(before)).toBeGreaterThan(0);
  }
  expect(last(s).book.short).toBe(true);
  const total=()=>need(s.bank.capital).totalCapital,from=total();
  for(let i=0;i<2;i++){play(s);expect([last(s).charge,last(s).owed,last(s).struck,last(s).book.short]).toEqual([0,0,0,true]);}
  expect(total()).toBeLessThan(from);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(again(s).entityBooks).toEqual(s.entityBooks);
  // It owes the bank nothing, yet a restart waits for the cash, which its owner may send.
  const ask1=(action:'restart')=>engine.submitDecisions(again(s),{business:{id:1,month:s.meta.monthIndex,action}}).ok;
  expect(ask1('restart')).toBe(false);
  // Enough for its suppliers and some $80,000 over (two more steps of $40,000 a month arrive meanwhile) is not a month's costs: the bank still lends it nobody.
  const thinner=again(s);sign(thinner,{entityOrders:[{id:1,month:s.meta.monthIndex,action:'capitalize',amount:last(s).unpaid+2*last(s).cost+16000000}]});play(thinner,2);
  expect([last(thinner).unpaid,last(thinner).book.short]).toEqual([0,true]);
  const spare=balance(engine,child(thinner).ledger,'1120');expect(spare).toBeGreaterThan(0);expect(spare).toBeLessThan(last(thinner).cost);
  play(thinner);
  expect([last(thinner).charge,last(thinner).struck,last(thinner).book.short]).toEqual([0,0,true]);
  sign(s,{entityOrders:[{id:1,month:s.meta.monthIndex,action:'capitalize',amount:last(s).unpaid+4*last(s).cost}]});play(s,3);
  expect([last(s).charge>0,last(s).settled,last(s).book.short]).toEqual([true,last(s).charge,false]);
  expect(last(s).unpaid).toBe(0);
 });
 it('bills no more people than the bank has, nor more than it pays them, whatever was signed',()=>{
  const s=b.open({...terms,dataServices:{...mandate,people:200,person:1800000,platform:2000000}}),parts={catalog:c,markets:null};
  for(let i=0;i<6;i++){
   const cost=sharedCosts(parts,s),before=need(s.bank.ledger.periods.at(-1));
   play(s);
   const h=last(s),paid=(code:string)=>Number(before.activity[need(c.chart.leafByCode.get(code))]);
   expect(h.input.lent).toBeLessThanOrEqual(cost.people);
   expect(h.charge).toBeLessThanOrEqual(cost.pay+cost.platform);
   // Both are lines the bank had posted: its people's pay and its vendors of data processing.
   expect(cost.pay).toBeLessThan(paid('8110'));expect(cost.platform).toBeLessThanOrEqual(paid('8310'));
   expect([h.settled,h.struck]).toEqual([h.charge,0]);
  }
  // By hand. Three people who cost $7,000 each: two at the market's $9,000; at the signed price if that is less than they cost; a person's price is his cost where that is more.
  const cost=(people:number,each:number,platform=1500000)=>({people,pay:people*each,platform}),t={...mandate,people:2};
  expect(shareOf(c,t,0,cost(3,700000),1)).toEqual({people:1800000,platform:1000000,charge:2800000,lent:2});
  expect(shareOf(c,{...t,person:1200000},0,cost(3,1000000),1).people).toBe(2000000);
  expect(shareOf(c,{...t,person:1200000},0,cost(3,1300000),1).people).toBe(2400000);
  // Never more in all than it pays them, so fewer hours: 1.4 million is 1.555 people at $9,000. Nor more than its platforms cost it.
  expect(shareOf(c,t,0,cost(2,700000,999999),1)).toEqual({people:1400000,platform:999999,charge:2399999,lent:1.555});
  expect(shareOf(c,{...t,people:200},0,cost(1.5,1000000),1).lent).toBe(1.5);
  // A year on every price is 3% higher, the signed one with them.
  expect(shareOf(c,t,12,cost(3,1000000),1)).toMatchObject({people:1854000,platform:1030000});
  // Where prices have risen by a quarter the market asks $11,250, and more than the agreement's own raise does: what was signed is billed up to that, and no more than was signed.
  expect(shareOf(c,{...t,person:1200000},0,cost(3,700000),1.25)).toMatchObject({people:2100000,lent:1.866});
  expect(shareOf(c,{...t,person:1200000},0,cost(9,900000),1.25)).toMatchObject({people:2250000,lent:2});
  expect(shareOf(c,{...t,person:1125000},12,cost(9,900000),1.4)).toMatchObject({people:2317500,lent:2});
  // More people than were agreed are refused on load.
  const bad=again(s);last(bad).input.lent=201;
  expect([invalidDataServices(c,s,false,false),invalidDataServices(c,bad,false,false)]).toEqual([false,true]);
 });
 it('recovers the fees of the bank’s core and digital platforms alone, not of the one it makes loans on',()=>{
  const s=fresh(),put=(part:(typeof COST_PARTS)[number],v:number)=>{s.operations.month[COST_PARTS.indexOf(part)]=v;};
  put('core',700000);put('digital',80000);put('origination',9000);
  expect(sharedCosts({catalog:c,markets:null},s).platform).toBe(780000);
 });
 // 2026-12-25, Stage 34 (C5): the company’s own people and work weigh the pools too, beside the people lent; the row still bears it all.
 it('carries its part of the bank’s shared costs in the management accounts by the people lent, not by those agreed, and by its own',()=>{
  const s=fresh(),h=last(s),of=(method:'revenue'|'rwa')=>need(allocate(unpack(c,need(s.management.history.at(-1))),method).find(f=>f.product==='affiliate.1'));
  for(const method of ['revenue','rwa'] as const){
   const f=of(method);
   expect(f.fte).toBe(h.input.lent);expect(f.fte).toBeLessThan(2);
   expect(f.noninterestIncome).toBe(h.charge);
   // It bears them on the bank's row, and nothing of them reaches the subsidiary's own.
   expect(f.allocated).toBeGreaterThan(0);
   const own=need(allocate(unpack(c,need(s.management.history.at(-1))),method).find(f=>f.product==='business.1'));
   expect([own.allocated,own.overhead]).toEqual([0,0]);
  }
  expect(of('revenue').overhead).toBeGreaterThan(0);expect(of('rwa').rwa).toBe(0);expect(of('rwa').overhead).toBeGreaterThanOrEqual(0);
 });
 it('has an outage of its own and the bank’s in one month without a loss twice',()=>{
  const kinds=Object.fromEntries(Object.entries(bankConfig.incidents.kinds).map(([k,v])=>[k,'annual' in v?{...v,annual:.99}:v])) as unknown as typeof bankConfig.incidents.kinds;
  const hard=bench({...with_({outage:{annual:.99}}),incidents:{...bankConfig.incidents,kinds}}),s=hard.working(terms,undefined,'PROC-1');
  // 27 December 2026 (STATUS item 104): an incident of the bank's own in the month before stops it from signing, as it stops every line. None has been, here.
  s.incidents.tail=0;
  hard.send(s,{signs:ask(s,{accounts:60000}).map(paper)});
  let both=0,mine=0;
  for(let i=0;i<30;i++){
   const month=s.meta.monthIndex;
   hard.play(s);
   const h=last(s),theirs=s.incidents.history.filter(x=>x.month===month).length,losses=(l:GameState['bank']['ledger'])=>Object.keys(posted(l,month,'incidents.')).length;
   // The bank's losses are on its own books alone, and give no client a credit; the processor's are on its own.
   expect(Object.keys(posted(s.bank.ledger,month))).toEqual((['charge','settled','struck'] as const).filter(k=>h[k]));
   expect(losses(child(s).ledger)).toBe(0);
   expect(child(s).ledger.journal.filter(e=>e.period===month&&!e.source.startsWith('processing.')).every(e=>/^(entity|tax|close|incomeTax)/.test(e.source)||e.phase==='close'||e.phase==='tax')).toBe(true);
   expect(h.credit>0||h.costs.repair>0).toBe(h.hours>0);
   if(h.hours){mine++;expect(h.costs.repair).toBe(Math.round(h.input.prices*(15000000+50*h.accounts)));if(theirs)both++;}
  }
  expect(mine).toBeGreaterThan(1);expect(both).toBeGreaterThan(1);
 });
});

/** A desk with live clients that has spent what it had on platform nobody asked for, to the month it cannot pay the bank; or the month before it. */
function broke(s:GameState,before=false){
 for(let i=0;i<60;i++){
  const kept=again(s);
  if(!rent(b,s)&&last(s).owed)return before?kept:s;
 }
 throw Error('Never short');
}
/** The same two months on, when the first bills have used up the deposits: with one in hand the bank may lend it nothing. */
const idle=again(live);play(idle,2);
const ask1=(s:GameState)=>ask(s,{accounts:5300}).map(paper),at=(s:GameState)=>s.meta.monthIndex;
const orders:Record<string,(s:GameState)=>Parameters<typeof sign>[1]>={
 sign:s=>({dataServices:{id:1,month:at(s),signs:ask1(s)}}),step:s=>({dataServices:{id:1,month:at(s),step:true}}),
 stop:s=>({dataServices:{id:1,month:at(s),stop:[need(desk(s).history.at(-1)?.book.clients[0]).client]}}),policy:s=>({dataServices:{id:1,month:at(s),policy:{mode:'delegated',people:4,most:9,steps:2}}}),
 runoff:s=>({business:{id:1,month:at(s),action:'runoff'}}),offer:s=>({business:{id:1,month:at(s),action:'offer',askingCents:5,share:1}}),
 capital:s=>({entityOrders:[{id:1,month:at(s),action:'capitalize',amount:1000000}]}),advance:s=>({entityOrders:[{id:1,month:at(s),action:'advance',amount:1000000}]}),
 modes:()=>({modes:{staffing:'policy'}}),
};
const TAKEN:Record<string,readonly [number,number]>={sign:[1,3],step:[2,3],stop:[2,3],policy:[2,3],runoff:[0,1],offer:[4,4],capital:[2,4],advance:[1,4],modes:[4,4]};
describe('contracts and orders',()=>{
 it('refuses a paper that is altered, stale, signed twice or not asked for, and signs nothing by itself in any mode',()=>{
  const s=fresh(base),[x,y]=ask(s,{accounts:33600},{accounts:12900}),month=s.meta.monthIndex,p=paper(need(x)),go=(o:object)=>engine.submitDecisions(again(s),{dataServices:{id:1,month,...o} as never}).ok;
  expect(go({signs:[p]})).toBe(true);
  for(const [k,v] of Object.entries({accounts:p.accounts+1,price:p.price+1,minimum:p.minimum-1,term:61,notice:5,target:5,deposit:p.deposit+1,transactions:15,client:p.client+50,approved:false}))expect(go({signs:[{...p,[k]:v}]}),k).toBe(false);
  expect(go({signs:[p,p]})).toBe(false);
  expect(go({signs:[p],month:month-1})).toBe(false);
  expect(go({})).toBe(false);
  for(const mode of ['policy','delegated'] as const){const t=again(s);send(t,{policy:{mode,people:2,most:50,steps:5}});expect(last(t).signs).toEqual([]);}
  send(s,{signs:[p]});
  expect(last(s).signs.map(z=>z.client)).toEqual([p.client]);
  // A month later the same paper is spent, and the one left unsigned is stale.
  for(const z of [p,paper(need(y))])expect(engine.submitDecisions(again(s),{dataServices:{id:1,month:s.meta.monthIndex,signs:[z]}}).ok).toBe(false);
 });
 // In two parts, to stay well under the time a test may take.
 it.each(Object.keys(orders).flatMap(one=>[[one,1],[one,2]] as const))('takes %s beside each other order of the same month, and saves, packs and plays on alike, part %i',(one,part)=>{
  let taken=0;
  for(const two of Object.keys(orders).filter(x=>x!==one).filter((_,k)=>k%2===part-1)){
   const s=again(idle);
   sign(s,need(orders[one])(s));
   const r=engine.submitDecisions(s,need(orders[two])(s));
   if(!r.ok)continue;
   taken++;
   const t=again(s),packed=engine.loadForecast(engine.forecastPacket(s));
   expect(engine.forecast(packed,{months:2}).businesses,one+two).toEqual(engine.forecast(s,{months:2}).businesses);
   play(s,2);play(t,2);
   expect(engine.hash(t),one+two).toBe(engine.hash(s));
  }
  // Only a second order to the same desk or entity, one after the business was told to close, or a loan beside a contract that brings a deposit is turned away.
  expect(taken).toBe(TAKEN[one]?.[part-1]);
 });
 it('warns of a weak compliance program with what it may cost, once, and bars nothing',()=>{
  const s=fresh(),told=()=>s.businesses.events.filter(e=>e.message.includes('Control warning')).map(e=>e.month),papers=ask1(s);
  s.compliance.strength[3]=.74;
  sign(s,{dataServices:{id:1,month:s.meta.monthIndex,step:true,signs:papers}});play(s);
  // The paper is signed and the step ordered all the same.
  expect([s.businesses.cases[0]?.status,last(s).input.reason,last(s).signs.length,last(s).ordered]).toEqual(['effective','',1,true]);
  expect(told()).toEqual([last(s).month]);
  expect(s.businesses.events.find(e=>e.message.includes('Control warning'))?.message).toMatch(/Third-party risk stands at 74% .* under 75%\. New clients may still be signed\..*penalty 30 times in a hundred.*hold/);
  s.compliance.strength.fill(1);s.compliance.strength[0]=.5;
  const v=need(engine.businesses(s).cases[0]?.dataServices).controls;
  expect(v).toMatchObject({least:.75,weak:[{id:'bsaAml',strength:.5}]});expect(v.consequence).toContain('civil money penalty');
  play(s);
  expect([told().length,s.businesses.cases[0]?.status]).toEqual([1,'effective']);
  s.compliance.strength.fill(1);play(s);
  expect(told().length).toBe(2);
  expect(engine.businesses(s).cases[0]?.dataServices?.controls).toEqual({least:.75,weak:[],consequence:null});
 });
 it('takes nothing on under a supervisory hold, nor where the bank’s capital would not pass before the step, to the cent',()=>{
  const s=fresh(base),month=s.meta.monthIndex;
  sign(s,{dataServices:{id:1,month,step:true,signs:ask(s,{accounts:33600}).map(paper)}});
  const held=again(s);held.enforcement.held=1;play(held);
  expect([last(held).input.reason,last(held).signs.length,last(held).ordered]).toEqual(['Supervisory hold',0,false]);
  expect(last(held).refusals.map(x=>x.reason)).toEqual(['Supervisory hold']);
  // A loss on the bank's open books: up to a cent, where its leverage meets the 8% a new bank must keep, the order stands.
  const lose=(loss:number)=>{const t=structuredClone(s);if(loss)post(c.chart,t.bank.ledger,{period:month,phase:'opex',source:'test.loss',lines:[debit('8390',cents(loss)),credit('1120',cents(loss))]});return t;};
  const after=(loss:number)=>{
   const t=lose(loss);
   lockDataServices({catalog:c,markets:null},t);
   return {reason:need(desk(t).plan).input.reason,leverage:trial(c,t,month,{entity:1,amount:0,internal:false},false,false,false).cap.leverageRatio};
  };
  let low=0,high=2500000000;
  while(high-low>1){const mid=Math.floor((low+high)/2);if(after(mid).reason)high=mid;else low=mid;}
  const [stands,falls]=[after(low),after(high)];
  expect([stands.reason,falls.reason]).toEqual(['','Pre-action capital or supervision']);
  expect(stands.leverage).toBeGreaterThanOrEqual(.08);expect(falls.leverage).toBeLessThan(.08);
  // Played on: the paper and the step both stand at the one, and neither at the other.
  const [taken,refused]=[lose(low),lose(high)];play(taken);play(refused);
  expect([last(taken).input.reason,last(taken).signs.length,last(taken).ordered]).toEqual(['',1,true]);
  expect([last(refused).input.reason,last(refused).signs.length,last(refused).ordered,last(refused).costs.setup]).toEqual(['Pre-action capital or supervision',0,false,0]);
 });
 it('draws no client, conversion event or outage in a game made to follow a given economy',()=>{
  const x=bench(with_({outage:{annual:.99},late:{monthly:.9},convert:{slip:.9},failure:{annual:.9},flow:{monthly:4}}),true),s=x.working(terms,300000000,'PROC-2');
  const papers=ask(s,{accounts:33600}).map(paper);
  x.sign(s,{dataServices:{id:1,month:s.meta.monthIndex,signs:papers}});
  const free=x.engine.load(x.engine.save(s)),n=desk(s).history.length;
  x.engine.playAlong(s,consensusPath(need(s.macro).outlook),3);x.play(free,24);
  const rows=desk(s).history.slice(n);
  expect(rows.map(h=>[h.input.draws,h.hours,h.offers.length,h.slips,h.news])).toEqual(rows.map(()=>[null,0,0,0,[]]));
  // The contract signed goes on converting, and an outage costs what it does on average.
  expect(rows.map(h=>h.book.clients[0]?.left)).toEqual([6,5,4]);
  expect(rows.every(h=>h.costs.repair===Math.round(.99/12*15000000*h.input.prices))).toBe(true);
  // The same months in the game itself draw every one of them.
  const drawn=desk(free).history.slice(n);
  expect(drawn.every(h=>!!h.input.draws)).toBe(true);expect(drawn.slice(0,3).every(h=>h.offers.length>0)).toBe(true);expect(drawn.some(h=>h.hours>0)).toBe(true);expect(drawn.some(h=>h.slips>0)).toBe(true);
 });
 it('refuses a second notice to a client on its way out as it is signed, and still takes one for another',()=>{
  const s=fresh(),[x,y]=last(s).book.clients.map(z=>z.client),stop=(client:number)=>({dataServices:{id:1,month:s.meta.monthIndex,stop:[client]}});
  sign(s,stop(need(x)));play(s);
  expect(last(s).book.clients.map(z=>z.leaves?.cause)).toEqual(['stopped',undefined]);
  expect([x,y].map(z=>engine.submitDecisions(again(s),stop(need(z))).ok)).toEqual([false,true]);
 });
 it('gives a built team its feet over the ramp of its launch: half in the first month after the opening, whole from the second',()=>{
  expect(desk(base).history.slice(0,3).map(h=>[h.month-desk(base).paid,h.input.ramp])).toEqual([[1,.5],[2,1],[3,1]]);
 });
 it('opens with a hired team: its platform paid for in the first month, its clients asking once',()=>{
  const s=b.open({...terms,route:lifted}),n=Math.floor(3*.8*.9);
  play(s);
  expect(last(s).costs.setup).toBe(Math.round(200000000*last(s).input.prices));
  expect(last(s).book.hires).toEqual([{due:s.meta.monthIndex+1,people:4}]);
  play(s,2);
  expect(last(s).offers.filter(x=>x.portable).length).toBe(n);
  const again_=again(s);
  play(again_);
  expect(last(again_).offers.some(x=>x.portable)).toBe(false);
 });
 it('shows how much rests on one client, and what the month is without it',()=>{
  const s=fresh(),v=need(need(engine.businesses(s).cases[0]).dataServices),h=last(s);
  expect(need(v.largest).share).toBeCloseTo(need(h.lines[0]).gross/h.gross,12);
  expect(need(v.largest).without).toBeLessThan(need(v.margin.month).margin);
  const one=b.working();
  send(one,{signs:ask(one,{accounts:60000}).map(paper)});play(one,8);
  expect(need(engine.businesses(one).cases[0]?.dataServices?.largest).share).toBe(1);
  // It leaves: the bills stop, the platform's cost stays.
  send(one,{stop:[need(last(one).book.clients[0]).client]});play(one,6);
  expect([last(one).gross,last(one).accounts]).toEqual([0,0]);
  expect(last(one).costs.platform).toBe(16000000);
 });
});

describe('exit, forecasts and saves',()=>{
 it('gives notice, moves clients off, pays off the team and the contracts once, and sends the rest home',()=>{
  const s=fresh();
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'offer',askingCents:500000000,share:1}});
  const cash=balance(engine,child(s).ledger,'1120');
  play(s);
  expect(s.businesses.events.some(e=>e.message.includes('no buyer'))).toBe(true);
  expect(balance(engine,child(s).ledger,'1120')-cash).toBe(last(s).collected-last(s).cost-last(s).charge);
  const from=s.meta.monthIndex,may=(t:GameState)=>[engine.submitDecisions(again(t),{business:{id:2,month:t.meta.monthIndex,action:'launch',terms}}).ok,engine.submitDecisions(again(t),{entityOrders:[{id:1,month:t.meta.monthIndex,action:'distribute',amount:1000}]}).ok,
   engine.submitDecisions(again(t),{entityOrders:[{id:1,month:t.meta.monthIndex,action:'capitalize',amount:1000}]}).ok];
  sign(s,{business:{id:1,month:from,action:'runoff'}});play(s,2);
  // While clients are still served nothing goes home, the line does not open again, and a business that owes nobody is sent no capital.
  expect(desk(s).completed).toBeUndefined();expect(may(s)).toEqual([false,false,false]);
  while(desk(s).completed===undefined)play(s);
  const d=desk(s),out=d.history.filter(h=>h.month>=from);
  expect(d.exit).toBe(from);expect(d.completed).toBeDefined();
  expect(out.filter(h=>h.costs.severance).length).toBe(1);expect(out.filter(h=>h.costs.termination).length).toBe(1);
  expect(out.filter(h=>h.accounts).length).toBe(6);
  expect(out.at(-1)).toMatchObject({bills:0,held:0,unpaid:0,owed:0,accounts:0});
  const left=need(engine.businesses(s).cases[0]?.entity);
  sign(s,{entityOrders:[{id:1,month:s.meta.monthIndex,action:'distribute',amount:left.distributionCeiling}]});play(s);
  expect(balance(engine,child(s).ledger,'1120')).toBe(left.cash-left.distributionCeiling-need(child(s).history.at(-1)).settlement.federal.paid);
  expect(again(s).entityBooks).toEqual(s.entityBooks);
  // The line may open again as a new case.
  expect(engine.submitDecisions(s,{business:{id:2,month:s.meta.monthIndex,action:'launch',terms}}).ok).toBe(true);
 });
 it('loads with a second processor beside the first, which has closed: as it is signed, in review and in force',()=>{
  const s=windDown(b,fresh()),again_=()=>{expect(engine.hash(again(s))).toBe(engine.hash(s));};
  // The line is open again once a month has passed since it closed. What it has left goes home meanwhile.
  sign(s,{entityOrders:[{id:1,month:s.meta.monthIndex,action:'distribute',amount:need(engine.businesses(s).cases[0]?.entity).distributionCeiling}]});play(s);
  sign(s,{business:{id:2,month:s.meta.monthIndex,action:'launch',terms}});again_();
  play(s);again_();
  b.clear(s);again_();
  expect(s.businesses.cases.map(x=>[x.terms.line,x.status])).toEqual([['processing','runoff'],['processing','effective']]);
 });
 it('is in a forecast up to the month it closes in, and not again after it',()=>{
  const s=fresh();
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'runoff'}});
  const from=s.meta.monthIndex,rows=engine.forecast(s,{months:12}).businesses.map((m,k)=>[from+k,m[0]?.dataServices?.month??null] as const),done=need(rows.findLast(x=>x[1]!==null))[0];
  expect(done).toBeLessThan(from+11);
  expect(rows).toEqual(rows.map(([month])=>[month,month<=done?month:null]));
 });
 it('counts no client’s deposit as cash of its own, and sends a suspended business that owes nobody no capital',()=>{
  const s=fresh(base);
  send(s,{signs:ask(s,{accounts:33600}).map(paper)});
  const h=last(s),v=need(engine.businesses(s).cases[0]?.entity);
  expect(h.held).toBeGreaterThan(0);
  expect(v.cash-v.available).toBe(h.held+child(s).tax.payable);
  need(s.businesses.cases[0]).status='suspended';
  expect(engine.submitDecisions(s,{entityOrders:[{id:1,month:s.meta.monthIndex,action:'capitalize',amount:1000000}]}).ok).toBe(false);
 });
 it('refuses a save with a field the engine does not write, wherever it stands',()=>{
  const s=fresh();
  const bad=(f:(d:ReturnType<typeof desk>)=>object)=>{const t=structuredClone(s);Object.assign(f(desk(t)),{extra:1});try{engine.load(engine.save(t));return true;}catch{return false;}};
  const h=(d:ReturnType<typeof desk>)=>need(d.history.at(-1));
  expect([bad(d=>d),bad(d=>d.policy),bad(h),bad(d=>h(d).input),bad(d=>need(h(d).input.draws)),bad(d=>h(d).book),bad(d=>need(h(d).book.clients[0])),bad(d=>h(d).costs)]).toEqual(Array.from({length:8},()=>false));
 });
 it('forecasts signed work alone, by the same engine and from a bounded packet, and changes nothing',()=>{
  const s=fresh();
  send(s,{step:true,signs:ask(s,{accounts:5300}).map(paper)});
  const hash=engine.hash(s),here=engine.forecast(s,{months:12}),there=engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:12});
  expect(there).toEqual(here);expect(engine.hash(s)).toBe(hash);
  const rows=here.businesses.map(m=>need(m[0]?.dataServices));
  expect(rows.every(h=>!h.offers.length&&!h.signs.length&&!h.hours&&!h.news.some(n=>!['live'].includes(n.cause)))).toBe(true);
  expect(rows.at(-1)?.accounts).toBeGreaterThan(93600);
  const draft=engine.previewDataServices(s,{id:1,month:s.meta.monthIndex,step:true},{months:6});
  expect(draft.result.ok).toBe(true);expect(engine.hash(s)).toBe(hash);
  expect(need(need(draft.forecast).businesses[0]?.[0]?.dataServices).costs.setup).toBeGreaterThan(0);
  expect(need(need(draft.baseline).businesses[0]?.[0]?.dataServices).costs.setup).toBe(0);
 });
 it.each(['desk','close 0','close 1','close 2','close 3','close 4','book 0','book 1','others','inputs'])('refuses a save in which any kept field was changed: %s',part=>{
  const s=fresh();
  play(s);
  const bad=(f:(d:ReturnType<typeof desk>,s:GameState)=>void)=>{const t=structuredClone(s);f(desk(t),t);let ok=true;try{engine.load(engine.save(t));}catch{ok=false;}return ok;};
  expect(bad(()=>{})).toBe(true);
  let seen=0;const loads:string[]=[],visit=(value:unknown,path:(string|number)[])=>{
   if(value===null||['number','string','boolean'].includes(typeof value)){
    // The closes' fields are shared out one by one, each a save and a load.
    if(part.startsWith('close')&&seen++%5!==Number(part.at(-1)))return;
    const next=typeof value==='number'?value+1:typeof value==='string'?value+'x':typeof value==='boolean'?!value:1;
    if(bad(d=>{let o=d as unknown as Record<string|number,unknown>;for(const k of path.slice(0,-1))o=o[k] as typeof o;o[path.at(-1) as string]=next;}))loads.push(path.join('.'));
    return;
   }
   if(typeof value==='object'&&value)for(const [k,v] of Object.entries(value))visit(v,[...path,Array.isArray(value)?Number(k):k]);
  };
  const d=desk(s),k=d.history.length-1,{input,book,...rest}=need(d.history[k]);
  if(part==='desk'){for(const key of ['id','paid'] as const)visit(d[key],[key]);for(const key of ['people','most','steps'] as const)visit(d.policy[key],['policy',key]);}
  if(part.startsWith('close')){visit(rest,['history',k]);expect(seen).toBeGreaterThan(50);}
  const {clients,...others}=book;
  expect(clients.length).toBe(2);
  if(part==='book 0')visit(clients[0],['history',k,'book','clients',0]);
  if(part==='book 1')visit(clients[1],['history',k,'book','clients',1]);
  if(part==='others')visit(others,['history',k,'book']);
  if(part==='inputs'){visit(input.policy,['history',k,'input','policy']);for(const key of ['month','reason','cash','first','runoff','step','least','ramp','portable','launch','wage','prices','charge','lent'] as const)visit(input[key],['history',k,'input',key]);}
  expect(loads).toEqual([]);
  expect(bad(d=>{d.history.pop();})).toBe(false);
  expect(bad((_,t)=>{delete need(t.entityBooks).dataServices;})).toBe(false);
 });
});
