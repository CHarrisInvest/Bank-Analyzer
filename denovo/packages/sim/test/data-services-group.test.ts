import {describe,expect,it} from 'vitest';
import type {BusinessTerms,ServicesPolicy} from '@denovo/config';
import type {GameState} from '../src/index';
import {unpack} from '../src/businesses/profit';
import {conversionDue} from '../src/businesses/data-services-book';
import {servicesCredit} from '../src/businesses/data-services';
import {company,terms as dealer} from '../bin/capital-markets';
import {rent,ask,balance,bench,child,desk,last,need,paper,QUIET,route,terms,windDown,with_} from '../bin/data-services';

const b=bench(QUIET),{engine,play,sign,send}=b;
const again=(s:GameState)=>engine.load(engine.save(s));
const behind=(s:GameState)=>last(s).unpaid+last(s).owed+last(s).struck>0;
/** Spends what the subsidiary has on platform nobody asked for, until it cannot pay its bills. */
function broke(s:GameState){
 for(let i=0;i<60&&!behind(s);i++)rent(b,s);
 if(!behind(s))throw Error('Never short');
 return s;
}

describe('the group',()=>{
 it('ties the line and the entity to every statement of the company, the parent and the consolidation, by month, quarter, year to date and trailing',()=>{
  const s=b.working();
  send(s,{signs:ask(s,{accounts:60000}).map(paper)});play(s,14);
  const id=child(s).id,rows=desk(s).history;
  for(const span of ['month','quarter','ytd','trailing'] as const){
   for(const scope of ['company','bank','parent','consolidated'] as const){
    const view=engine.statements(s,{scope,span});
    expect(engine.profitability(s,{scope,span}).totals.net,scope+span).toBe(view.income.totals.netIncome);
    expect(view.cashFlow.closing-view.cashFlow.opening).toBe(view.cashFlow.operating+view.cashFlow.investing+view.cashFlow.financing);
   }
   const own=engine.entityStatements(s,id,span),kept=rows.filter(h=>h.month>=own.from&&h.month<=own.to);
   expect(engine.profitability(s,{entity:id,span}).totals.net).toBe(own.income.totals.netIncome);
   expect(own.income.totals.noninterestIncome).toBe(kept.reduce((n,h)=>n+h.gross-h.credit+h.fees,0));
   expect(own.income.totals.noninterestExpense).toBe(kept.reduce((n,h)=>n+h.cost+h.charge+h.lost,0));
   const service=engine.profitability(s,{span}).dataServices;
   expect(service?.map(h=>h.service.margin)).toEqual(kept.map(h=>h.gross+h.fees-h.credit-h.cost-h.lost));
  }
  // A return of its own: the loss stays in the subsidiary, with its asset reserved in full.
  const tax=child(s).tax;
  expect(tax.nol).toBeGreaterThan(0);expect(tax.valuationAllowance).toBeGreaterThan(0);expect(tax.payable).toBe(0);
 });
 it('counts a charge the bank has not been paid against what it may lend to all its affiliates',()=>{
  const s=b.working(),month=()=>s.meta.monthIndex;
  send(s,{signs:ask(s,{accounts:60000}).map(paper),policy:{mode:'manual',people:5,most:9,steps:0}});
  // Two more subsidiaries with cash of their own to pledge.
  const open=(id:number,t:BusinessTerms)=>{
   sign(s,{business:{id,month:month(),action:'launch',terms:t}});
   for(let i=0;i<20&&s.businesses.cases[id-1]?.status!=='effective';i++){if(s.businesses.cases[id-1]?.status==='expired')sign(s,{business:{id,month:month(),action:'renew'}});play(s);}
   sign(s,{entityOrders:[{id,month:month(),action:'capitalize',amount:20000000}]});play(s);
  };
  open(2,{line:'leasing',route:{...route,platformCents:1000000}});open(3,company);
  broke(s);
  while(last(s).owed===0)play(s);
  expect(servicesCredit(s.entityBooks,last(s).month)).toEqual([{affiliate:3,amount:last(s).owed,kind:'credit',marketTerms:true,lowQuality:false}]);
  // It stands on the bank's row of the line at its weight, taken out of what Treasury carries.
  const shared=need(unpack(engine.catalog,need(s.management.history.at(-1))).find(f=>f.product==='affiliate.1'));
  expect([shared.balance,shared.rwa,shared.cash,shared.noninterestIncome]).toEqual([last(s).owed,last(s).owed,last(s).settled,last(s).charge]);
  // Capital at which the claim is a tenth: one more affiliate may have its tenth, and nothing is left of the fifth for the third.
  const owed=last(s).owed,total=owed*10,lend=(one:number,two:number)=>{
   const t=again(s);
   for(const x of [need(t.bank.capital),need(t.closes.at(-1)).bank.capital])(x as {totalCapital:number}).totalCapital=total;
   // 2026-12-25, Stage 34 (U4): what is signed is what settles. Until then a cent over was accepted, and refused at 11a for "Reg W".
   if(!engine.submitDecisions(t,{entityOrders:[{id:2,month:t.meta.monthIndex,action:'advance',amount:one},...(two?[{id:3,month:t.meta.monthIndex,action:'advance' as const,amount:two}]:[])]}).ok)return 'refused';
   play(t);
   expect(last(t).owed).toBe(owed);
   const done=t.entityBooks?.children.find(x=>x.scope===2)?.history.at(-1)?.order?.action;
   return done??t.businesses.events.at(-1)?.message;
  };
  const half=Math.floor(owed/2);
  expect(lend(owed,0)).toBe('advance');expect(lend(owed+1,0)).toBe('refused');
  expect(lend(half,owed-half)).toBe('advance');expect(lend(half,owed-half+1)).toBe('refused');
 });
 it('stands beside the bank’s own dealer under one parent: both settle in one month, and every trial of the group reads the other’s books as they stand',()=>{
  const s=b.open(terms,210000000);
  sign(s,{business:{id:2,month:s.meta.monthIndex,action:'launch',terms:dealer}});b.clear(s);
  sign(s,{entityOrders:[{id:2,month:s.meta.monthIndex,action:'commit',amount:10000000}]});play(s,3);
  sign(s,{dataServices:{id:1,month:s.meta.monthIndex,signs:ask(s,{accounts:33600}).map(paper)}});
  let deals=0;
  for(let i=0;i<16;i++){
   const x=need(s.entityBooks?.underwriters?.[0]).history.at(-1)?.offers.find(o=>o.security==='go'&&o.par<400000000);
   if(x&&engine.submitDecisions(s,{underwriting:{id:2,month:s.meta.monthIndex,takes:[{issuer:x.issuer,security:x.security,par:x.par,spread:x.spread,approved:true}]}}).ok)deals++;
   play(s);
  }
  expect(deals).toBeGreaterThan(3);
  expect(last(s).accounts).toBeGreaterThan(33600);
  expect(engine.hash(again(s))).toBe(engine.hash(s));
 });
 it('lets capital pay the debts of a wind-down and no more than they are, and only then sends money home',()=>{
  const s=broke(b.working(terms,240000000));
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'runoff'}});play(s);
  const h=last(s),debts=h.unpaid+h.owed,go=(amount:number)=>engine.submitDecisions(again(s),{entityOrders:[{id:1,month:s.meta.monthIndex,action:'capitalize',amount}]}).ok;
  expect(h.costs.severance).toBeGreaterThan(0);expect(h.costs.termination).toBeGreaterThan(0);
  expect([go(debts),go(debts+1)]).toEqual([true,false]);
  expect(desk(s).completed).toBeUndefined();
  sign(s,{entityOrders:[{id:1,month:s.meta.monthIndex,action:'capitalize',amount:debts}]});play(s,2);
  expect(desk(s).completed).toBe(s.meta.monthIndex-1);
  expect(last(s)).toMatchObject({unpaid:0,owed:0});
  expect(balance(engine,child(s).ledger,'1690')).toBe(0);
  play(s,3);
  expect(again(s).entityBooks).toEqual(s.entityBooks);
 });
});

describe('who decides',()=>{
 it('works by hand, by policy and by a department head at the lock, inside the bounds, and says what it did and why',()=>{
  const s=b.working();
  send(s,{policy:{mode:'manual',people:6,most:6,steps:0}});play(s,2);
  send(s,{signs:ask(s,{accounts:60000},{accounts:33600}).map(paper)});play(s,7);
  const run=(mode:'manual'|'policy'|'delegated')=>{const t=again(s);sign(t,{dataServices:{id:1,month:t.meta.monthIndex,policy:{mode,people:6,most:20,steps:2}}});const from=t.meta.monthIndex,told:GameState['changes'][number][]=[];for(let i=0;i<3;i++){play(t);told.push(...t.changes.filter(x=>x.control==='business.processing.1.capacity'));}return {t,rows:desk(t).history.filter(h=>h.month>=from),told};};
  const hand=run('manual'),policy=run('policy'),head=run('delegated');
  expect(hand.rows.map(h=>[h.ordered,h.target])).toEqual([[false,6],[false,6],[false,6]]);expect(hand.told).toEqual([]);
  for(const x of [policy,head]){
   expect(x.rows.filter(h=>h.ordered).length).toBe(1);
   expect(x.told[0]).toMatchObject({mode:x===policy?'policy':'delegated',kind:'action'});
   expect(x.told[0]?.to).toContain('Platform step ordered, platform nearly spoken for');
   expect(x.rows.every(h=>!h.signs.length&&h.book.steps+h.book.building.length<=2)).toBe(true);
  }
  // A department head keeps a tenth more people than the accounts need.
  expect(need(head.rows[1]).target).toBeGreaterThanOrEqual(need(policy.rows[1]).target);
  // Who decides is set for every desk at once with the area's mode; the player's bounds stay.
  sign(s,{modes:{staffing:'delegated'}});
  expect(desk(s).policy).toEqual({mode:'delegated',people:6,most:6,steps:0});
 });
 it('starts the hand’s setting from the team in force when staffing is taken back, by the area or by a style, and lets nobody go',()=>{
  const s=b.working(),policy=(p:ServicesPolicy)=>({dataServices:{id:1,month:s.meta.monthIndex,policy:p}});
  sign(s,{modes:{staffing:'policy'}});sign(s,policy({mode:'policy',people:2,most:12,steps:2}));play(s);
  for(const accounts of [33600,33600]){sign(s,{dataServices:{id:1,month:s.meta.monthIndex,signs:ask(s,{accounts}).map(paper)}});play(s);}
  play(s,14);
  // Four people: the policy's, not the two last set by hand.
  const h=last(s);
  expect([h.book.people,h.book.hires,h.queue,desk(s).policy.people]).toEqual([4,[],0,2]);
  for(const patch of [{modes:{staffing:'manual' as const}},{style:'handsOn' as const}]){
   const t=again(s);
   sign(t,patch);
   expect(desk(t).policy).toEqual({mode:'manual',people:4,most:12,steps:2});
   const kept=again(t);
   play(t);play(kept);
   expect(last(t)).toMatchObject({cuts:0,queue:0,target:4,book:{people:4}});expect(last(t).costs.severance).toBe(0);
   expect(engine.hash(kept)).toBe(engine.hash(t));
   // It then stands until it is changed, whatever the accounts come to.
   play(t,3);expect(last(again(t)).input.policy).toEqual({mode:'manual',people:4,most:12,steps:2});
  }
  // Given back in the same month, the figure is what it was. What is said in the patch or after it holds.
  const t=again(s);
  sign(t,{modes:{staffing:'manual'}});sign(t,{modes:{staffing:'policy'}});expect(desk(t).policy).toEqual(desk(s).policy);again(t);
  const said=again(s);
  sign(said,{modes:{staffing:'manual'},...policy({mode:'manual',people:3,most:12,steps:2})});play(said);
  expect([last(said).target,last(said).cuts]).toEqual([3,1]);
  // People on their way count: they were hired already.
  const more=again(s);
  sign(more,{dataServices:{id:1,month:more.meta.monthIndex,signs:ask(more,{accounts:5300}).map(paper)}});play(more,2);
  const {people,hires}=last(more).book,team=people+hires.reduce((n,x)=>n+x.people,0);
  expect(hires.length).toBeGreaterThan(0);
  sign(more,{modes:{staffing:'manual'}});expect(desk(more).policy.people).toBe(team);play(more);expect(last(more).cuts).toBe(0);
  // Another figure than those is no such switch, and is refused on load.
  const bad=again(s);sign(bad,{modes:{staffing:'manual'}});desk(bad).policy={...desk(bad).policy,people:5};
  expect(()=>again(bad)).toThrow();
 });
 it('holds the terms of each month to those of the month before, where no order changed them',()=>{
  // Under a policy the hand's figure moves nothing in the month's work: changed in the desk and in its last close alike, only the close before says so.
  const s=b.working();
  sign(s,{dataServices:{id:1,month:s.meta.monthIndex,policy:{mode:'policy',people:2,most:12,steps:0}}});play(s,2);
  const put=(people:number)=>{const t=again(s);desk(t).policy={...desk(t).policy,people};last(t).input.policy={...last(t).input.policy,people};return ()=>again(t);};
  expect(put(2)).not.toThrow();expect(put(3)).toThrow('Invalid processing close');
 });
 it('shows funding, people, platform and readiness each on its own',()=>{
  const s=b.open(),seen=()=>need(engine.businesses(s).cases[0]).constraints as unknown as Record<string,unknown>;
  expect(seen()).toMatchObject({authority:true,funding:true,staffing:false,intake:false});
  play(s,3);
  expect(seen()).toMatchObject({staffing:true,operational:true,intake:true,capacity:100000});
  const v=need(engine.businesses(s).cases[0]?.dataServices);
  expect(v).toMatchObject({recommended:false,advice:1000000000000});
  // What the bank lends beside what was agreed, and the tenth of its capital a charge left unpaid may come to.
  expect(v.affiliate).toMatchObject({agreed:2,charged:last(s).charge,lent:last(s).input.lent,owed:0,takenBack:0,limit:Math.floor(need(s.bank.capital).totalCapital/10)});
  expect(need(v.affiliate).now.charge).toBeLessThanOrEqual(need(v.affiliate).has.pay+need(v.affiliate).has.platform);
  // Every thing that stops new clients is named, and the warning that does not.
  for(const word of ['a bill left unpaid','a hold by the bank’s supervisors','capital that would not pass','no people yet','warns and stops nothing','6 months or more','holds 100,000 accounts','takes 4 months','at least $9,000 a month for a person and $10,000 for the platform, and at most 2 times that','the highest of three prices: the market’s today, the market’s as the game opened raised 3% for each full year since you signed, and what the person costs the bank','never billed over the price you signed','leaves it a gain on the hours it lends'])expect(v.guidance).toContain(word);
  // A paper on the desk shows its conversion at the month’s prices.
  const asked=ask(s,{accounts:33600});s.staff.prices=1.34;
  expect(engine.businesses(s).cases[0]?.dataServices?.requests[0]).toMatchObject({client:need(asked[0]).client,conversion:conversionDue(engine.catalog.config.dataServices,33600,1.34),fits:true});
  expect(v.valuation.sale).toMatchObject({buyer:null,proceeds:0});
  expect(v.valuation.conversion).toMatchObject({available:false,proceeds:0});
  expect(engine.businesses(s).profiles.find(p=>p.id==='processing')?.modes).toEqual(['build','liftout','buy']);
 });
});

describe('a hard world beside a calm one',()=>{
 it('leaves the same book with fewer clients, unpaid bills and a platform that still costs',()=>{
  const run=(hard:boolean)=>{
   const x=hard?bench(with_({failure:{annual:.9},late:{monthly:.5},convert:{slip:1e-12},outage:{annual:.9}})):b,s=x.working(terms,300000000,'PROC-2');
   x.send(s,{policy:{mode:'manual',people:6,most:6,steps:0}});x.play(s,2);
   x.send(s,{signs:ask(s,{accounts:60000},{accounts:33600}).map(paper)});x.play(s,20);
   return desk(s).history.slice(-21);
  };
  const calm=run(false),hard=run(true),sum=(xs:typeof calm,f:(h:(typeof calm)[number])=>number)=>xs.reduce((n,h)=>n+f(h),0);
  expect(sum(calm,h=>h.lost+h.credit)).toBe(0);
  expect(sum(hard,h=>h.lost)).toBeGreaterThan(0);
  expect(hard.some(h=>h.news.some(n=>n.cause==='failure'))).toBe(true);
  expect(sum(hard,h=>h.gross)).toBeLessThan(sum(calm,h=>h.gross)*.7);
  expect(need(hard.at(-1)).steps).toBe(need(calm.at(-1)).steps);
  expect(sum(hard,h=>h.fees)).toBe(0);
 });
 it('follows the economy: when demand falls clients leave in their term, and what they owe for it is income as it is paid',()=>{
  const odds={failure:{annual:1e-12,stress:1e-12},late:{monthly:1e-12,stress:1e-12},convert:{slip:1e-12},outage:{annual:1e-12},leave:{recession:.99,term:1e-12,cause:1e-12}},cfg=with_(odds),swing={...cfg.standin,cycle:{...cfg.standin.cycle,demandPerOutputGap:400}};
  const x=bench({...cfg,standin:swing},true),s=x.working(terms,300000000,'PROC-2');
  x.send(s,{policy:{mode:'manual',people:6,most:6,steps:0}});x.play(s,2);
  x.send(s,{signs:ask(s,{accounts:60000},{accounts:33600}).map(paper)});x.play(s,40);
  const rows=desk(s).history,gone=rows.flatMap(h=>h.news.filter(n=>n.cause==='recession').map(n=>({month:h.month,...n}))),down=rows.filter(h=>h.input.stress>0);
  expect(down.length).toBeGreaterThan(5);
  expect(gone.length).toBeGreaterThan(0);
  // First the notice, in a month demand is down; six months later the fee, posted as the client pays it.
  for(const n of gone.filter(n=>!n.amount))expect(need(rows.find(h=>h.month===n.month)).input.stress).toBeGreaterThan(0);
  const fees=rows.reduce((n,h)=>n+h.fees,0),asked=gone.reduce((n,g)=>n+g.amount,0);
  expect(fees).toBe(asked);expect(fees).toBeGreaterThan(0);
  expect(x.engine.hash(x.engine.load(x.engine.save(s)))).toBe(x.engine.hash(s));
 });
 it('goes on through a run on the bank: its clients are none of the bank’s depositors, and a forecast from it is the packet’s',()=>{
  const s=b.working();
  send(s,{signs:ask(s,{accounts:33600}).map(paper)});play(s,8);
  s.runs.player.months=1;s.runs.player.severity=.5;s.runs.player.score=1;
  const hash=engine.hash(s),here=engine.forecast(s,{months:4});
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:4})).toEqual(here);
  expect(engine.hash(s)).toBe(hash);
  expect(here.businesses.map(m=>need(m[0]?.dataServices).gross).every(v=>v>0)).toBe(true);
  play(s);
  expect(last(s).gross).toBeGreaterThan(0);expect(last(s).lost).toBe(0);
 });
 it('winds down while bills are late, collecting or losing each once',()=>{
  const x=bench(with_({late:{monthly:.6},failure:{annual:1e-12},outage:{annual:1e-12},convert:{slip:1e-12}})),s=x.working();
  x.send(s,{signs:ask(s,{accounts:60000}).map(paper)});x.play(s,9);
  windDown(x,s);
  const h=desk(s).history,total=(f:(z:(typeof h)[number])=>number)=>h.reduce((n,z)=>n+f(z),0);
  expect(desk(s).completed).toBeDefined();
  expect(total(z=>z.gross-z.credit)).toBe(total(z=>z.collected+z.lost+z.applied));
  expect(total(z=>z.received)).toBe(total(z=>z.applied+z.refunded));
  expect(total(z=>z.charge)).toBe(total(z=>z.settled+z.struck));
  expect(total(z=>z.cost+z.refunded)).toBe(total(z=>z.paid));
 });
});
