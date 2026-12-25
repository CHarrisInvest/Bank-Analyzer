import {describe,expect,it} from 'vitest';
import {bankConfig,type BankConfig} from '@denovo/config';
import {createEngine,type DecisionPatch,type GameState} from '../src/index';
import {leafOf} from '../src/accounting/coa';
import {credit,debit,post} from '../src/accounting/ledger';
import {taxLate} from '../src/businesses/books';
import {awaitingCommunity,earmarked,wanting} from '../src/businesses/community';
import {discharged} from '../src/businesses/agency-license';
import {entityProblem} from '../src/businesses/entity-validation';
import {exposure} from '../src/businesses/powers';
import {cents} from '../src/core/money';
import {beforeCommunity} from './previous-books';
import {ask,balance,bench,bounds,child,company,desk,last,need,partner,route,sub,takes,terms} from '../bin/community';

const b=bench(),{engine,play,sign}=b,c=engine.catalog;
const saver=(e:typeof engine)=>(make:()=>GameState)=>{let bytes:Uint8Array|undefined;return ()=>e.load(bytes??=e.save(make()));};
const saved=saver(engine),status=(s:GameState,i=0)=>need(s.businesses.cases[i]).status;
const bank=saved(()=>b.working()),cdc=saved(()=>b.working(sub,200000000)),parent=saved(()=>b.working(company,250000000));
/** Money leaves the corporation outside the engine's own steps, straight out of its capital, so that `left` cents remain. No cost, and no tax on it. */
function drain(s:GameState,left:number){
 const x=child(s),n=cents(balance(engine,x.ledger,'1120')-left);
 if(n>0)post(c.chart,x.ledger,{period:s.meta.monthIndex,phase:'opex',source:'community.office',lines:[debit(c.roles.surplus,n),credit('1120',n)]});
 return s;
}
/** The month's steps of the desk by hand, for a case the engine's own play reaches only after years. */
import {bookCommunity,clearCommunity,costCommunity,lockCommunity,settleCommunity} from '../src/businesses/community';
function month(s:GameState,owner:'bank'|'subsidiary',between=(_:GameState)=>{}){lockCommunity(c,s);clearCommunity(c,s,null);bookCommunity(c,s);between(s);costCommunity(c,s);settleCommunity(c,s,null,owner);return last(s);}

describe('a payment that falls due without the cash for it',()=>{
 it('a corporation’s bills wait, are owed, and stop intake at the next lock',()=>{
  const s=cdc(),h=month(s,'subsidiary',x=>{drain(x,100);});
  expect(h).toMatchObject({paid:100,unpaid:h.cost-100});
  expect(balance(engine,child(s).ledger,'1120')).toBe(0);
  expect(balance(engine,child(s).ledger,'2320')).toBe(-h.unpaid);
 });
 it('a draw waits whole, nothing new is taken on, and it is paid when there is cash again',()=>{
  const s=cdc();
  b.send(s,takes(...ask(s,[{amount:100000000,draws:4}])));play(s,2);
  const s2=engine.load(engine.save(s)),cost=2230000+5000;
  sign(s,b.order(s,takes(...ask(s,[{kind:'deposit',amount:10000000}]))));
  const interest=Math.round(25000000*need(last(s).book[0]).rate/12);
  const h=month(s,'subsidiary',x=>{drain(x,24999999+cost);});
  expect(h).toMatchObject({drawn:0,missed:25000000,failed:'Draws waiting for cash',placed:0});
  expect(need(h.book[0])).toMatchObject({funded:25000000,amount:100000000});
  expect(h.work.loanInterest).toBe(interest);
  // To the cent: the same month with one cent more pays it.
  expect(month(s2,'subsidiary',x=>{drain(x,25000000+cost);})).toMatchObject({drawn:25000000,missed:0});
 });
 it('income tax waits for cash as it falls due, apart from what is paid, and comes first when cash does',()=>{
  // A corporation that costs next to nothing owes tax on what its deposit pays. Its cash is taken away by hand, so this month's own checks are left out.
  const q=bankConfig.community,rich:BankConfig={...bankConfig,community:{...q,platform:{own:1,partner:1},review:1,monitor:1,team:{...q.team,officer:1,analyst:1}}};
  const e=bench(rich),loose=createEngine(rich,{checkInvariants:false}),s=e.working({...sub,route:{...route,platformCents:1}},200000000);
  e.sign(s,e.order(s,takes(...ask(s,[{kind:'deposit',amount:100000000,months:36}]))));e.play(s,4);
  while(s.meta.monthIndex%3)e.play(s);
  const {federal,state}=need(child(s).history.at(-1)).tax,owed=child(s).tax.payable,interest=Math.round(100000000*need(last(s).book[0]).rate/12);
  expect([owed>0,federal.unpaid+state.unpaid]).toEqual([true,owed]);
  const month=()=>loose.advance(s,{target:{months:1},stopOn:[]});
  drain(s,1000-interest);month();
  // Its bills yield to the tax already owed.
  expect(last(s)).toMatchObject({paid:0,unpaid:last(s).cost});
  // The federal part first, as far as the thousand cents go; the rest is told and stops intake.
  expect(child(s).history.at(-1)).toMatchObject({late:{federal:federal.unpaid-1000,state:state.unpaid},settlement:{federal:{paid:1000},state:{paid:0}}});
  expect(balance(loose,child(s).ledger,'1120')).toBe(0);
  expect(taxLate(child(s),s.meta.monthIndex-1)).toBe(owed-1000);
  month();
  // A month that is no quarter's start pays what waited, and only that.
  expect(child(s).history.at(-1)?.late).toBeUndefined();
  expect(need(child(s).history.at(-1)).settlement).toMatchObject({federal:{paid:federal.unpaid-1000},state:{paid:state.unpaid}});
  expect([last(s).finding,status(s)]).toEqual([true,'suspended']);
 });
 it('its owner may bring all it lacks as it winds down, by the last close, and not a cent more: signed for and settled in a month that takes in more than it spends',()=>{
  for(const t of [sub,company]){
   // A corporation with little money: its own costs eat what it had promised a fund.
   const s=b.open(t,48000000),cash=(x:GameState)=>balance(engine,child(x).ledger,'1120');
   play(s,5);b.send(s,takes(...ask(s,[{amount:25000000,draws:4}])));
   sign(s,b.act(s,'runoff'));play(s,2);
   const lacks=wanting(c,s,1),kid=child(s);
   // What it owes and has promised, less its cash, on the books of the last close.
   expect(lacks).toBe(earmarked(s.entityBooks,1)+last(s).unpaid+kid.tax.payable-cash(s));
   expect(lacks).toBeGreaterThan(0);
   expect(b.refused(s,b.fund(s,'capitalize',lacks+1,1))).toBe(true);
   for(const sum of [lacks,lacks-1]){
    const x=engine.load(engine.save(s));
    sign(x,b.fund(x,'capitalize',sum,1));play(x);
    const w=last(x);
    expect(w.work.principal+w.work.loanInterest).toBeGreaterThan(w.cost);
    expect(child(x).history.at(-1)?.order,x.businesses.events.at(-1)?.message).toMatchObject({action:'capitalize',amount:sum});
    engine.load(engine.save(x));
   }
  }
 });
 it('may bring nothing where nothing is lacking, and takes home nothing that was promised',()=>{
  const s=cdc();
  b.send(s,takes(...ask(s,[{amount:100000000,draws:4}])));
  sign(s,b.act(s,'runoff'));play(s);
  expect([earmarked(s.entityBooks,1),wanting(c,s,1)]).toEqual([75000000,0]);
  expect(b.refused(s,b.fund(s,'capitalize',1,1))).toBe(true);
  // What it has promised is no one's to take home or to pledge.
  const own=balance(engine,child(s).ledger,'1120');
  expect(own).toBeGreaterThan(75000000);
  expect(b.refused(s,b.fund(s,'distribute',own-74000000,1))).toBe(true);
 });
 it('the bank pays its draws out of cash it has, and waits like anyone else without it',()=>{
  const s=bank();
  b.send(s,takes(...ask(s,[{amount:100000000,draws:4}])));play(s,2);
  const h=month(s,'bank',x=>{const n=cents(balance(engine,x.bank.ledger,'1120'));post(c.chart,x.bank.ledger,{period:x.meta.monthIndex,phase:'opex',source:'community.office',lines:[debit('8390',n),credit('1120',n)]});});
  expect(h).toMatchObject({drawn:0,missed:25000000,unpaid:0});
 });
});

describe('failures',()=>{
 const hard:BankConfig={...bankConfig,community:{...bankConfig.community,loan:{...bankConfig.community.loan,failure:.9},deposit:{...bankConfig.community.deposit,failure:.9}}},e=bench(hard);
 it('are lost once, booked against the allowance, and end with the register, the ledger and the reports agreeing',()=>{
  const s=e.working(terms);
  e.sign(s,e.order(s,takes(...ask(s,[{amount:100000000,draws:4},{kind:'deposit',amount:50000000}]))));
  let off=0,back=0,cash=0;
  const from=s.meta.monthIndex;
  e.play(s);
  for(let m=0;m<40&&last(s).book.length;m++){
   const stay=e.engine.load(e.engine.save(s));
   e.play(s);e.play(stay);
   expect(e.engine.hash(stay)).toBe(e.engine.hash(s));
   const h=last(s);
   off+=h.work.chargedOff+h.work.lost;back+=h.work.recovered;cash+=h.work.principal+h.work.returned-h.drawn;
   expect(s.summaries.at(-1)?.netChargeOffs).toBe(need(s.bank.community).chargedOff-need(s.bank.community).recovered+s.bank.loans.chargedOff.reduce((n,x)=>n+x,0)-s.bank.loans.recovered.reduce((n,x)=>n+x,0));
   if(h.book.some(x=>x.kind==='loan'&&x.late>=3))expect(need(s.bank.capital).items.find(x=>x.id==='community:1:late')).toMatchObject({weight:1.5,exposure:need(s.bank.community).late});
   if(h.book.some(x=>x.kind==='deposit'&&x.late))expect(need(s.bank.capital).items.find(x=>x.id==='community:1:claims')).toMatchObject({weight:1});
  }
  const provision=desk(s).history.filter(h=>h.month>=from).reduce((n,h)=>n+h.provision,0);
  expect(last(s).book).toEqual([]);
  expect(off).toBeGreaterThan(0);
  // Everything paid out came back or was lost, once, and every loss was provided for.
  expect(25000000+50000000-off+0).toBe(cash);
  expect(provision).toBe(off-back);
  expect([balance(e.engine,s.bank.ledger,'1476'),balance(e.engine,s.bank.ledger,'1132')]).toEqual([0,0]);
 });
 it('a fund that fails takes no more draws, and a forecast sees no failure, only the usual loss',()=>{
  const s=e.working(terms);
  e.sign(s,e.order(s,takes(...ask(s,[{amount:100000000,draws:4}]))));e.play(s);
  const f=e.engine.forecast(s,{months:6}),hash=e.engine.hash(s);
  expect(f.months.length).toBe(6);
  expect(e.engine.hash(s)).toBe(hash);
  for(let m=0;m<12;m++)e.play(s);
  expect(last(s).book.every(h=>h.funded===h.amount)).toBe(true);
 });
});

describe('two events in one month, or a month apart',()=>{
 function survives(s:GameState,months=2){
  const before=engine.hash(s),copy=engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(before);
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(engine.forecast(s,{months:2}));
  expect(engine.hash(s)).toBe(before);
  for(let i=0;i<months;i++){play(s);play(copy);expect(engine.hash(copy)).toBe(engine.hash(s));engine.load(engine.save(s));}
 }
 const orders:Record<string,(s:GameState)=>DecisionPatch>={
  take:s=>b.order(s,takes(need(last(s).offers[0]))),policy:s=>b.order(s,{policy:bounds}),renew:s=>b.order(s,{renew:{source:'Example network',expires:300,accepted:true}}),
  runoff:s=>b.act(s,'runoff',1),convert:s=>({business:{id:1,month:s.meta.monthIndex,action:'convert',counterparty:'lead',bankShare:.4,setupCents:1000000}})};
 const money:typeof orders={capitalize:s=>b.fund(s,'capitalize',50000000,1),advance:s=>b.fund(s,'advance',5000000,1)};
 const starts={bank:saved(()=>{const s=bank();b.send(s,takes(...ask(s,[{amount:50000000,draws:4}])));ask(s,[{amount:25000000}]);return s;}),
  cdc:saved(()=>{const s=cdc();b.send(s,takes(...ask(s,[{amount:50000000,draws:4}])));ask(s,[{amount:25000000}]);return s;})};
 const counts={bank:0,cdc:0};
 // A corporation takes seven orders: in three parts by the one given first, since a slow machine plays them all too slowly for one test.
 for(const [owner,part,parts] of [['bank',0,1],['cdc',0,3],['cdc',1,3],['cdc',2,3]] as const)it('at the '+owner+(parts>1?', part '+(part+1)+' of '+parts:'')+': every pair of orders is refused or plays on, saved and loaded',()=>{
  const all={...orders,...(owner==='cdc'?money:{})};
  let played=0;
  for(const [k,[x,one]] of Object.entries(all).entries())if(k%parts===part)for(const [y,two] of Object.entries(all)){
   if(x===y)continue;
   const s=starts[owner]();
   if(b.refused(s,one(s))||b.refused(s,two(s)))continue;
   played++;survives(s);
   // An exit signed with an order for more takes nothing on; what was promised before is still drawn.
   if((x==='runoff'||y==='runoff')&&(x==='take'||y==='take'))expect(desk(s).history.at(-2)?.deals).toEqual([]);
  }
  counts[owner]+=played;
  expect(played).toBeGreaterThan(owner==='bank'?5:1);
  if(part===parts-1)expect(counts[owner]).toBeGreaterThan(owner==='bank'?5:14);
 });
 it('a runoff in the month after a purchase, and one before anyone was hired',()=>{
  const s=bank();
  b.send(s,takes(...ask(s,[{amount:100000000,draws:4}])));sign(s,b.act(s,'runoff'));play(s);
  expect(last(s)).toMatchObject({evidence:{reason:'runoff'},seats:1,offers:[]});
  survives(s);play(s,2);
  expect(need(last(s).book[0]).funded).toBe(50000000);
  const early=b.open(terms);
  sign(early,b.act(early,'runoff'));play(early);
  expect(last(early)).toMatchObject({seats:0,payroll:0});
  play(early);
  expect(desk(early).completed).toBe(early.meta.monthIndex-1);
  expect(discharged(early,need(early.businesses.cases[0]),early.meta.monthIndex)).toBe(true);
 });
});

describe('the way out',()=>{
 it('pays severance and notice once, follows what is left at a price, and ends when the last dollar is back',()=>{
  const s=cdc();
  b.send(s,takes(...ask(s,[{amount:25000000},{kind:'deposit',amount:10000000}])));
  const wages=last(s).payroll;
  sign(s,b.act(s,'runoff'));play(s);
  expect(last(s)).toMatchObject({payroll:wages*(1+c.config.staffing.hiring.severanceMonths),cost:wages*4+150000*c.config.profit.terminationMonths+Math.round(35000000*.0025/12)});
  play(s);
  expect(last(s)).toMatchObject({payroll:0,cost:Math.round(last(s).work.principal+last(s).stock===0?0:need(desk(s).history.at(-2)).stock*.0025/12)});
  expect(b.refused(s,b.order(s,{policy:bounds}))).toBe(true);
  for(let m=0;m<130&&desk(s).completed===undefined;m++)play(s);
  expect(last(s)).toMatchObject({stock:0,unpaid:0});
  engine.load(engine.save(s));
  play(s);
  // All it has left, less what it owes, goes home on a fresh order.
  const x=child(s),free=balance(engine,x.ledger,'1120')-x.tax.payable;
  sign(s,b.fund(s,'distribute',free,1));play(s);
  expect(child(s).history.at(-1)?.order).toMatchObject({action:'distribute',amount:free});
 });
 it('to a partner: the old desk winds down with its loans and the new one starts with none',()=>{
  const x=bank();
  b.send(x,takes(...ask(x,[{amount:25000000}])));
  sign(x,{business:{id:1,month:x.meta.monthIndex,action:'convert',counterparty:'lead',bankShare:.4,setupCents:partner.setupCents}});
  play(x);
  while(!['effective','refused','cancelled'].includes(status(x,1))){if(status(x,1)==='expired')sign(x,b.act(x,'renew',2));play(x);}
  // This game's supervisor lets the partner in. Where one would not, there is nothing below to look at: another seed is needed.
  expect(status(x,1)).toBe('effective');
  sign(x,b.fund(x,'commit',partner.setupCents,2));play(x,2);
  expect(desk(x,1)).toMatchObject({id:2,history:[{book:[]}]});
  expect(desk(x,0).history.at(-1)?.book).toHaveLength(1);
  expect(desk(x,0).exit).toBeDefined();
  engine.load(engine.save(x));
 });
 it('stays open while a bill waits, with nothing left to hold',()=>{
  // Its cash is taken out of its capital by hand, so these months' own checks are left out.
  const loose=createEngine(bankConfig,{checkInvariants:false}),s=cdc(),month=()=>loose.advance(s,{target:{months:1},stopOn:[]});
  sign(s,b.act(s,'runoff'));drain(s,0);month();
  expect(last(s)).toMatchObject({book:[],paid:0,unpaid:last(s).cost});
  month();
  expect(last(s)).toMatchObject({cost:0,unpaid:need(desk(s).history.at(-2)).unpaid});
  expect(desk(s).completed).toBeUndefined();
  expect(discharged(s,need(s.businesses.cases[0]),s.meta.monthIndex)).toBe(false);
  // The owner brings what the bills come to: they are paid the month after, and only then is it closed.
  expect(wanting(c,s,1)).toBe(last(s).unpaid);
  const n=cents(last(s).unpaid);
  post(c.chart,child(s).ledger,{period:s.meta.monthIndex,phase:'opex',source:'community.office',lines:[debit('1120',n),credit(c.roles.surplus,n)]});
  month();
  expect(last(s).unpaid).toBe(0);
  expect(desk(s).completed).toBe(s.meta.monthIndex-1);
 });
 it('notes a sale nobody makes, on the book as it stood',()=>{
  const s=bank();
  b.send(s,takes(...ask(s,[{amount:25000000}])));
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'offer',share:1,askingCents:20000000}});
  expect(need(s.businesses.cases[0]).offer).toMatchObject({stock:25000000});
  play(s);engine.load(engine.save(s));
 });
});

it('a desk at the bank and a corporation of its holding company work side by side, each on its own books, and the group adds up',()=>{
 const s=b.open(terms,0,b.open(company,200000000,b.opening(true)));
 play(s,5);
 const at=(line:string)=>need(s.entityBooks?.communities).findIndex(d=>s.businesses.cases.find(x=>x.id===d.id)?.terms.line===line),own=at('communityDesk'),far=at('cdcCompany');
 sign(s,b.order(s,takes(...ask(s,[{amount:50000000,draws:4}],own)),own));sign(s,b.order(s,takes(...ask(s,[{amount:25000000},{kind:'deposit',amount:25000000}],far)),far));
 const cash=balance(engine,s.bank.ledger,'1120');
 play(s);
 expect([last(s,own).lent,last(s,far).lent+last(s,far).placed]).toEqual([12500000,50000000]);
 expect(cash).toBeGreaterThan(0);
 expect(balance(engine,s.bank.ledger,'1476')).toBe(12500000);
 const group=need(s.organization.parent?.review).capital.items.filter(x=>x.id.startsWith('community:')&&!x.offBalance).reduce((n,x)=>n+x.exposure,0);
 expect(group).toBe(62500000);
 play(s,4);
 const x=need(engine.statements(s,{scope:'consolidated',span:'quarter'}).schedules);
 const loans=[own,far].reduce((n,i)=>n+last(s,i).book.reduce((v,h)=>h.kind==='loan'?v+h.balance:v,0),0);
 expect(need(x.detail.find(a=>a.account==='1476'))).toMatchObject({line:'HC 4.b',amount:loans});
 engine.load(engine.save(s));
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));
});

describe('what holds a desk back',()=>{
 it('hires nobody during a freeze, and the usual months after it ends',()=>{
  const s=b.open(terms),lag=c.config.staffing.hiring.producerMonths;
  sign(s,{modes:{staffing:'manual'},staffing:{hiringFreeze:true}});play(s,lag+2);
  expect(desk(s)).toMatchObject({seats:0});
  expect(desk(s).hire).toBeUndefined();
  expect(last(s).evidence.reason).toBe('Hiring');
  sign(s,{staffing:{hiringFreeze:false}});play(s,lag);
  expect(desk(s)).toMatchObject({seats:0,hire:s.meta.monthIndex});
  play(s);
  expect(desk(s).seats).toBe(1);
 });
 it('starts again only once every draw that waited is paid',()=>{
  const s=bank();
  b.send(s,{policy:{...bounds,mode:'manual',review:false}});
  b.send(s,{policy:{...bounds,mode:'manual'}});
  expect(status(s)).toBe('suspended');
  const waits=engine.load(engine.save(s));
  last(waits).missed=1;
  expect(b.refused(waits,b.act(waits,'restart'))).toBe(true);
  expect(b.refused(s,b.act(s,'restart'))).toBe(false);
 });
 it('says in the change list that nothing was signed',()=>{
  const s=bank();
  ask(s,[{amount:25000000}]);
  b.send(s,{policy:{...bounds,loans:false}});
  expect(String(s.changes.findLast(x=>x.control==='business.community.1')?.to)).toMatch(/Signed nothing\. Left \d+: Kind left out/);
 });
});

it('may not be set up on an agreement about to end',()=>{
 // Its authority takes effect in month 11, the month its costs may first be signed for.
 for(const [expires,refused] of [[12,true],[13,false]] as const){
  const s=b.clear(b.launch({...terms,community:{...need(terms.community),expires}}));
  expect(s.meta.monthIndex).toBe(11);
  expect(b.refused(s,b.fund(s,'commit',exposure(terms.route)))).toBe(refused);
 }
});
it('stands in a trial of the group with the bills the month leaves unpaid',()=>{
 const d=desk(cdc()),h=last(cdc());
 const plan={unpaid:123,work:{book:h.book}} as unknown as NonNullable<typeof d.plan>;
 expect(need(awaitingCommunity({...d,plan},h.month+1).history.at(-1))).toMatchObject({month:h.month+1,unpaid:123});
 expect(awaitingCommunity(d,h.month+1)).toBe(d);
});

describe('a save',()=>{
 const base=saved(()=>{const s=parent();b.send(s,takes(...ask(s,[{amount:50000000,draws:4},{kind:'deposit',amount:10000000}])));play(s,2);return s;});
 const broken=(change:(s:GameState)=>void)=>{const s=base();change(s);let code='';try{engine.load(engine.save(s));}catch(error){code=String((error as {code?:string}).code??error);}return code;};
 it('is refused where a close, the register or what is kept beside them was altered',()=>{
  expect(broken(()=>{})).toBe('');
  const row=(s:GameState)=>need(desk(s).history.at(-2)),item=(s:GameState)=>need(last(s).book[0]);
  const changes:Record<string,(s:GameState)=>void>={
   balance:s=>{item(s).balance+=1;},funded:s=>{item(s).funded+=1;},rate:s=>{item(s).rate+=.001;},months:s=>{item(s).months+=1;},opened:s=>{item(s).opened-=1;},late:s=>{item(s).late=1;},
   luck:s=>{row(s).luck=[0,0];},interest:s=>{row(s).work.loanInterest+=1;},cost:s=>{row(s).cost+=1;},reserve:s=>{row(s).reserve+=1;},cycle:s=>{row(s).cycle=3;},missed:s=>{row(s).missed=1;},
   offer:s=>{last(s).offers=[{offer:1,kind:'loan',amount:25000000,rate:.04,months:60,draws:1}];},paid:s=>{desk(s).paid-=1;},seats:s=>{desk(s).seats=2;},expires:s=>{desk(s).expires+=1;},exit:s=>{desk(s).exit=s.meta.monthIndex-1;},completed:s=>{desk(s).completed=s.meta.monthIndex-1;},
   dropped:s=>{desk(s).history.pop();},gone:s=>{delete need(s.entityBooks).communities;},twice:s=>{need(s.entityBooks?.communities).push(desk(s));},late_tax:s=>{need(child(s).history.at(-1)).late={federal:1,state:0};},
   published:s=>{s.bank.community={loans:0,deposits:0,funds:0,late:0,days30:0,days60:0,allowance:0,unfunded:0,promisedBelow:0,chargedOff:0,recovered:0,provision:0,items:[],below:0,holdings:[]};},
   pending:s=>{desk(s).pending={id:1,month:s.meta.monthIndex,takes:takes({offer:9,kind:'loan',amount:25000000,rate:.04,months:60,draws:1}).takes};}};
  for(const [name,change] of Object.entries(changes))expect(broken(change),name).toBe('corrupt');
 });
 it('is refused where a desk, a close or a holding carries a field nobody wrote, or the agreement’s date in an older close was moved',()=>{
  const changes:Record<string,(s:GameState)=>void>={
   desk:s=>{Object.assign(desk(s),{note:1});},close:s=>{Object.assign(need(desk(s).history.at(-2)),{note:1});},last:s=>{Object.assign(last(s),{note:undefined});},holding:s=>{Object.assign(need(last(s).book[0]),{note:1});},
   expires:s=>{need(desk(s).history.at(-2)).expires+=1;}};
  for(const [name,change] of Object.entries(changes))expect(broken(change),name).toBe(name==='last'?'':'corrupt');
 });
 it('is refused where tax is said to wait while there is cash for it',()=>{
  // A corporation that owes tax and has the cash: five cents of it are moved from paid to waiting, on every book that says so.
  const q=bankConfig.community,rich:BankConfig={...bankConfig,community:{...q,platform:{own:1,partner:1},review:1,monitor:1,team:{...q.team,officer:1,analyst:1}}},e=bench(rich);
  const s=e.working({...sub,route:{...route,platformCents:1}},200000000);
  e.sign(s,e.order(s,takes(...ask(s,[{kind:'deposit',amount:100000000,months:36}]))));e.play(s,4);
  while(!need(child(s).history.at(-1)).settlement.federal.paid)e.play(s);
  const kid=child(s),row=need(kid.history.at(-1)),k=e.engine.catalog;
  expect([row.settlement.federal.paid>5,balance(e.engine,kid.ledger,'1120')>5]).toEqual([true,true]);
  expect(entityProblem(k,s)).toBeFalsy();
  row.settlement.federal.paid-=5;row.late={federal:5,state:0};
  row.tax.federal.unpaid+=5;kid.tax.payable+=5;
  const move=(x:{[n:number]:number})=>{x[leafOf(k.chart,k.roles.cash)]=Number(x[leafOf(k.chart,k.roles.cash)])+5;};
  move(kid.ledger.balances);move(need(kid.ledger.periods.at(-1)).closing);
  expect(entityProblem(k,s)).toBeTruthy();
 });
 it('with no desk has seven idle accounts and nothing else',()=>{
  const s=b.opening();
  expect(s.bank.community).toBeUndefined();
  expect(s.entityBooks).toBeUndefined();
  expect(beforeCommunity(s).bank.ledger.balances).toHaveLength(s.bank.ledger.balances.length-7);
  expect(()=>beforeCommunity(base())).toThrow('community development');
 });
 it('previews an order without changing the game, and says what is held and what is left of the limit',()=>{
  const s=bank(),before=engine.hash(s),p=engine.previewCommunity(s,{id:1,month:s.meta.monthIndex,policy:bounds},{months:3});
  expect(p.result.ok).toBe(true);
  expect(engine.hash(s)).toBe(before);
  b.send(s,takes(...ask(s,[{amount:25000000}])));
  const x=need(engine.businesses(s).cases[0]) as unknown as {community:{limit:{cap:number;total:number;room:number;binds:boolean};held:number;guidance:string;breakEven:{balance:number|null}}};
  expect(x.community).toMatchObject({held:25000000,limit:{total:25000000,binds:true,room:x.community.limit.cap-25000000}});
  expect(x.community.guidance).toContain('15%');
  expect(engine.businesses(s).cases[0]?.community?.kpis).toMatchObject({held:25000000,promised:0,yield:0,lossRate:0,toLimit:x.community.limit.room});
  // Over what the accounts charge for the money, loans alone never cover the desk.
  expect(x.community.breakEven.balance).toBeNull();
 });
});
