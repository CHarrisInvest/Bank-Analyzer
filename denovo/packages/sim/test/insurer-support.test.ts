import {beforeEach,describe,expect,it,vi} from 'vitest';
import {bankConfig,ENFORCEMENT_ACTIONS,insurerConfig as q} from '@denovo/config';
import type {GameState} from '../src/index';
import {credit,debit,post} from '../src/accounting/ledger';
import {cents} from '../src/core/money';
import {child,desk,last,liftout,line,partner,terms} from '../bin/insurer';
import {marketBench,need,stormAssets,work} from '../bin/insurer-market';
import {exposure,powers,profile,standingBars} from '../src/businesses/powers';
import {STANDING_LOST} from '../src/corporate/organization';
import {cureOf,INSURANCE,statutoryAt} from '../src/businesses/insurer-capital';
import type {Pair} from '../src/businesses/insurer-book';

// Storms written by hand, as in `insurer-stress`.
let storms:Record<number,Pair[]>={};
vi.mock('../src/businesses/insurer-catastrophe',()=>({stormsOf:(_p:unknown,_s:unknown,_d:unknown,month:number,draws:unknown)=>draws?storms[month]??[]:[]}));
beforeEach(()=>{storms={};});

const b=marketBench(),{engine,sign,c}=b,month=(s:GameState)=>s.meta.monthIndex,M=100_000_000;
const calm=(s:GameState,cra=1)=>{s.compliance.strength.fill(.95);s.supervision.ratings.fill(1);s.supervision.nextExam=400;s.supervision.reportDue=-1;s.cra.ratings[0]=cra;};
const play=(s:GameState,n=1,cra=1)=>{for(let i=0;i<n;i++){calm(s,cra);b.play(s);}return s;};
const sound=(s:GameState)=>{expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));};
const position=(s:GameState)=>need(statutoryAt(c,s.entityBooks,1,month(s)-1)),at=(s:GameState,k:string)=>b.balance(child(s).ledger,k);
const give=(s:GameState,n:number)=>b.allowed(s,b.fund(s,'capitalize',n,1));

describe('a company under its state that can pay everything (D2, E4)',()=>{
 it('pays its last claim, then its people once, then hands over what is left and ends; its last months load, and none of them can be told otherwise',()=>{
  // A partner's company, which costs little, in a state that asks for the whole of the formula and steps in just under it: what is left pays for three years of claims.
  const x_=marketBench({...bankConfig,insurer:{...q,capital:{...q.capital,authorized:1,takeover:.99}}}),{engine}=x_,position=(s:GameState)=>need(statutoryAt(x_.c,s.entityBooks,1,month(s)-1));
  const play=(s:GameState,n=1)=>{for(let i=0;i<n;i++){calm(s);x_.play(s);}return s;};
  const sound=(s:GameState)=>{expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));};
  const s=x_.writer({...terms,route:partner},400_000_000,{premium:10*M});play(s,12);
  const before=engine.save(s),m0=month(s),after=(loss:number)=>{const x=engine.load(before);storms={[m0]:[[loss,loss]]};return play(x);};
  let low=0,high=40*M;
  for(let i=0;i<24;i++){const mid=Math.floor((low+high)/2);if(desk(after(mid)).seized===undefined)low=mid;else high=mid;}
  const x=after(high);
  expect(desk(x).seized).toBe(m0);expect(position(x).surplus).toBeGreaterThan(2*M);
  let guard=0;while(desk(x).completed===undefined&&guard++<70)play(x);
  const rows=desk(x).history,end=need(rows.at(-1)),notice=need(rows.at(-2)),paid=rows.findLast(h=>h.work?.paid.some(n=>n>0));
  // No bill and no claim ever stood unpaid; an officer and an adjuster are given notice once, a month after the last claim, and it ends the month after that.
  expect(rows.filter(h=>h.month>m0).every(h=>!h.unpaid&&!h.work?.late)).toBe(true);
  expect(notice.month).toBe(need(paid).month+1);
  expect(notice.payroll).toBe(4*Math.round((22_000_000+6_500_000)*1.32/12));expect(notice.cost).toBe(notice.payroll+1_500_000);
  expect(end).toMatchObject({month:notice.month+1,officers:0,seats:0,cost:0,unpaid:0});expect(desk(x).completed).toBe(end.month);
  // All it still had is what the hand-over cost.
  expect(end.estate).toBeGreaterThan(M);expect(at(x,'1120')).toBe(child(x).tax.payable);
  for(const code of Object.values(INSURANCE).slice(0,6))expect(at(x,code)).toBe(0);
  expect(child(x).history.filter(h=>h.period>m0).every(h=>!h.order)).toBe(true);expect(x_.allowed(x,x_.fund(x,'distribute',1,1))).toBe(false);
  sound(x);play(x);sound(x);
  // A save that keeps it open, ends it a month early or late, or hands over another sum.
  for(const f of [(y:GameState)=>{delete desk(y).completed;},(y:GameState)=>{desk(y).completed=end.month-1;},(y:GameState)=>{delete need(desk(y).history.at(-1)).estate;},(y:GameState)=>{need(desk(y).history.at(-1)).estate=need(end.estate)-1;}]){
   const y=structuredClone(x);f(y);expect(()=>engine.load(engine.save(y)),f.toString()).toThrow();
  }
 });
});

describe('a solvent company short of cash while its reinsurer is slow (D2)',()=>{
 /** $50,000,000 of a storm over $1,000,000 kept: more falls due than it has, and the reinsurer pays from the third month on. */
 const slow=(cra=1)=>{
  const s=b.writer(terms,750_000_000,{premium:30*M},{mode:'manual'});play(s,6);
  sign(s,{insurer:{id:1,month:month(s),cover:need(engine.insurerCover(s,1,{retention:M,limit:60*M})[1])}});play(s);
  sign(s,b.act(s,'runoff',1));storms={[month(s)]:[[50*M,50*M]]};
  return play(s,1,cra);
 };
 it('may be given what is due and unpaid as it winds down, bills and claims, and not a cent more',()=>{
  const s=slow(),due=last(s).unpaid+work(s).late;
  expect(work(s).late).toBeGreaterThan(M);expect(last(s).unpaid).toBeGreaterThan(0);
  expect(position(s).excess).toBeGreaterThan(5*M);expect(desk(s).seized).toBeUndefined();expect(cureOf(c,s.entityBooks,1,month(s)-1)).toBe(0);
  const told=s.businesses.events.filter(e=>e.message.includes('due and not paid')).at(-1)?.message;
  expect(told).toContain('the holding company may pay in what is due');expect(told).not.toContain('New policies stop');
  expect(give(s,due)).toBe(true);expect(give(s,due+1)).toBe(false);expect(give(s,last(s).unpaid+1)).toBe(true);
  const twin=engine.load(engine.save(s));play(twin);
  sign(s,b.fund(s,'capitalize',due,1));sound(s);play(s);
  // The money comes after the month's claims were paid: the next month's reach that much further.
  play(s);play(twin);
  expect(work(s).late).toBeLessThan(work(twin).late);sound(s);
  // It comes through: the reinsurer pays, every claim is met, and nobody took it over.
  let n=0;while((work(s).late||last(s).unpaid)&&n++<14)play(s);
  expect(work(s).late).toBe(0);expect(desk(s).seized).toBeUndefined();
 });
 it('without its owner’s standing may be given nothing for them: it has its legal minimum, and the owner’s word stops there',()=>{
  const s=slow(3);
  expect(s.organization.restrictedSince).toBe(month(s)-1);expect(work(s).late).toBeGreaterThan(0);expect(position(s).excess).toBeGreaterThan(0);
  expect(give(s,1)).toBe(false);expect(give(s,last(s).unpaid)).toBe(false);
 });
 it('may sign cover in a runoff while anybody is covered, and none once nobody is',()=>{
  const s=b.writer();play(s,8);sign(s,b.act(s,'runoff',1));play(s,2);
  const offered=()=>engine.insurerCover(s,1,{retention:M/2,limit:M}),taken=()=>offered().some(o=>b.allowed(s,{insurer:{id:1,month:month(s),cover:o}}));
  expect(work(s).force).toBeGreaterThan(0);expect(taken()).toBe(true);
  let n=0;while(work(s).force&&n++<14)play(s);
  expect(work(s).force).toBe(0);expect(desk(s).completed).toBeUndefined();expect(offered().length).toBe(3);expect(taken()).toBe(false);
 });
});

describe('a bill unpaid, a takeover and an end signed, in every order (D2, E4)',()=>{
 /** At work with cover that a slow reinsurer pays, by route: the first storm leaves it solvent and unable to pay, one more month's storm takes it under the floor. */
 const base=(route:typeof terms.route)=>{
  const s=b.writer({...terms,route},750_000_000,{premium:30*M},{mode:'manual'});play(s,6);
  sign(s,{insurer:{id:1,month:month(s),cover:need(engine.insurerCover(s,1,{retention:M,limit:60*M})[1])}});play(s);
  return engine.save(s);
 };
 const saves={Build:base(terms.route),'Lift-out':base(liftout),Partner:base(partner)};
 describe.each(['Build','Lift-out','Partner'] as const)('%s',route=>{
  // Months from the first unpaid bill to the takeover, and to the month the end is signed in (null: its state signs it).
  it.each([[1,-1],[1,0],[1,1],[1,null],[2,1],[2,null],[0,-1],[0,0],[0,null]] as const)('taken over %i months after the bill, its end signed at %s',(gap,signed)=>{
   const s=engine.load(saves[route]);
   if(signed!==-1)play(s);else{sign(s,b.act(s,'runoff',1));play(s);}
   const bill=month(s);storms={[bill]:[[(gap?58:200)*M,(gap?58:200)*M]]};
   if(gap)storms[bill+gap]=[[200*M,200*M]];
   for(let i=0;i<=gap+1;i++){
    if(i===signed)sign(s,b.act(s,'runoff',1));
    play(s);expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
    const h=last(s),m=bill+i;
    // Unpaid from the first storm, taken over with the last, handed over the month after and never sooner.
    expect(h.unpaid>0).toBe(i<=gap);expect(desk(s).seized).toBe(i<gap?undefined:bill+gap);
    expect(h.estate!==undefined).toBe(i===gap+1);expect(desk(s).completed).toBe(i===gap+1?m:undefined);
   }
   expect(desk(s).exit).toBe(signed===-1?bill-1:signed===null?bill+gap+1:bill+signed);
   play(s);sound(s);
   // A save that ends it with the takeover, as a company that owed a bill the month before.
   const y=structuredClone(s);desk(y).completed=bill+gap;desk(y).history.pop();expect(()=>engine.load(engine.save(y))).toThrow();
  });
 });
});

describe('a company its state ends in the month its tax grew past its cash (E4)',()=>{
 it('hands over that lack too, pays its tax to the cent and closes with nothing',()=>{
  // A storm first put at $13,700,000 costs $11,000,000: what is let go of the first estimate is a later year's income, and four fifths of it at most may be set against the loss.
  const s=b.writer({...terms,route:partner},200_000_000,{premium:8*M},{mode:'manual'});play(s,4);
  storms={[month(s)]:[[11*M,1_370_000_000]]};
  let was=engine.save(s),n=0;
  while(desk(s).completed===undefined&&n++<20){was=engine.save(s);play(s);expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));}
  const x=engine.load(was),owes=child(x).tax.payable,lack=owes-at(x,'1120');
  expect(desk(x).seized).toBeLessThan(month(x)-1);expect(lack).toBeGreaterThan(0);
  // What others now pay: every policy, claim and bill it owed, and the tax it had no cash for.
  expect(last(s).estate).toBe(-(work(x).unearned+work(x).reserves[0]+work(x).reserves[1]+last(x).unpaid+lack));
  // The tax stays behind with the cash for it, and is paid when the quarter's is due.
  expect(at(s,'1120')).toBe(owes);expect(child(s).tax.payable).toBe(owes);sound(s);
  play(s,4);expect(at(s,'1120')).toBe(0);expect(child(s).tax.payable).toBe(0);sound(s);
 });
});

describe('the last records of a company that has ended (E8)',()=>{
 // A shore: the storm of a hundred years counts in what a company needs, and nothing but the counties can prove it.
 const x=marketBench(undefined,stormAssets()),{engine}=x,on=(s:GameState,n=1)=>{for(let i=0;i<n;i++){calm(s);x.play(s);}return s;};
 const refused=(s:GameState,f:(y:GameState)=>void)=>{const y=structuredClone(s);f(y);expect(()=>engine.load(engine.save(y)),f.toString()).toThrow();};
 const same=(s:GameState)=>{expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));};
 it.each([['with outside agents alone',false],['with an agency of the group beside them',true]] as const)('proves the storm it last faced by where the policies its state handed over lie, %s',(_name,agent)=>{
  let s=x.writer(terms,750_000_000,{premium:30*M},{mode:'manual'});on(s,5);
  if(agent){s=x.withAgency(s);on(s);calm(s);x.sign(s,x.appoint(s,.5));on(s,3);expect(work(s).placed).toBeGreaterThan(0);}
  storms={[month(s)]:[[60*M,60*M]]};on(s);
  const {force}=work(s);expect(desk(s).seized).toBe(month(s)-1);expect(last(s).unpaid).toBeGreaterThan(0);expect(force).toBeGreaterThan(0);
  on(s);
  const {places,estate}=last(s),before=(y:GameState)=>need(need(desk(y).history.at(-2)).work);
  expect(estate).toBeDefined();expect(desk(s).completed).toBe(month(s)-1);
  expect(places).toHaveLength(2);expect(need(places).every(n=>n>0)).toBe(true);expect(need(places).reduce((n,p)=>n+p,0)).toBe(force);
  same(s);on(s,2);same(s);
  for(const k of [1+1e-12,1.01,0])refused(s,y=>{need(before(y).worst)[1]*=k;});
  refused(s,y=>{delete before(y).worst;});
  // Nor may the policies be said to lie elsewhere, be more than there were, or be left out.
  refused(s,y=>{const p=need(last(y).places);p[0]=Number(p[0])+1e6;p[1]=Number(p[1])-1e6;});
  refused(s,y=>{const p=need(last(y).places);p[0]=Number(p[0])+1;});
  refused(s,y=>{last(y).places=need(places).map(n=>2*n);});
  refused(s,y=>{delete last(y).places;});refused(s,y=>{need(last(y).places).push(0);});
  refused(s,y=>{need(desk(y).history.at(-2)).places=need(places).slice();});
  // There are no policies in its last record, in force or waiting.
  refused(s,y=>{last(y).stock=1;});refused(s,y=>{last(y).queue=1;});
 });
 it('records no storm once it winds down with nobody covered, so that nothing is left to prove',()=>{
  const s=x.writer();on(s,1);x.sign(s,x.act(s,'runoff',1));
  let n=0;while(desk(s).completed===undefined&&n++<40){on(s);if(!work(s).force)expect(work(s).worst?.[1]??0).toBe(0);else expect(need(work(s).worst)[1]).toBeGreaterThan(0);}
  expect(desk(s).completed).toBe(month(s)-1);same(s);on(s);same(s);
  for(const row of desk(s).history.keys())refused(s,y=>{const w=need(need(desk(y).history[row]).work);w.worst=[w.worst?.[0]??0,(w.worst?.[1]??0)+1e-9];});
 });
});

describe('support without the standing, whatever cost it (9.29.41; the owner, 24 December 2026)',()=>{
 // Formed with $10 over its minimum: a month's bills later it is short, and suspended.
 const short=(()=>{const s=b.open(terms,500_000_000+exposure(terms.route)+1000);play(s);return engine.save(s);})(),A=(k:(typeof ENFORCEMENT_ACTIONS)[number])=>ENFORCEMENT_ACTIONS.indexOf(k);
 /** A month in which this happens to the bank, and what the company then lacks. */
 const after=(f:(s:GameState)=>void)=>{const s=engine.load(short);calm(s);f(s);b.play(s);return {s,lack:cureOf(c,s.entityBooks,1,month(s)-1)};};
 /** A loss at the bank, booked in the open month like any other cost. */
 const loss=(s:GameState,n:number)=>{post(c.chart,s.bank.ledger,{period:month(s),phase:'opex',source:'test.loss',lines:[debit('8390',cents(n)),credit('1120',cents(n))]});};
 it.each([['its record under the Community Reinvestment Act',(s:GameState)=>{s.cra.ratings[0]=3;}],['its examiners’ rating',(s:GameState)=>{s.supervision.ratings.fill(3);}],
  ['a formal agreement',(s:GameState)=>{s.enforcement.action=A('formal');}],['its own capital',(s:GameState)=>{loss(s,2_200_000_000);}]] as const)('goes in to the cent when the bank lost it by %s',(_name,f)=>{
  const {s,lack}=after(f);
  expect(s.organization.restrictedSince).toBe(month(s)-1);expect(line(s).status).toBe('suspended');expect(lack).toBeGreaterThan(0);
  expect(give(s,lack+1)).toBe(false);expect(b.allowed(s,b.fund(s,'advance',1,1))).toBe(false);
  sign(s,b.fund(s,'capitalize',lack,1));
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  const equity=at(s,'3120');
  // The cause is still there as the money settles.
  s.compliance.strength.fill(.95);b.play(s);
  expect(s.businesses.events.at(-1)?.message).toBe('insurer #1 capitalize '+lack+' cents settled');
  expect(equity-at(s,'3120')).toBe(lack);
  expect(line(s).status).toBe('suspended');expect(b.allowed(s,b.act(s,'restart',1))).toBe(false);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
 });
 it('finds a bank short of capital by its own ratios, and lets nothing else through with it',()=>{
  const {s,lack}=after(x=>{loss(x,2_200_000_000);});
  expect(need(s.bank.capital)).toMatchObject({wellCapitalized:false,category:'adequatelyCapitalized'});
  expect(need(s.organization.parent?.review).request).not.toBeNull();
  // Not the bank's money, and no other company's.
  expect(give(s,lack)).toBe(true);expect(b.allowed(s,b.launch(s,terms))).toBe(false);expect(b.allowed(s,b.fund(s,'distribute',1,1))).toBe(false);
 });
 /** What stands against the money: every bar there is but those it goes in through. */
 const against=(s:GameState)=>powers(c,null,s,profile(c,'insurer'),'build').filter(bar=>!standingBars(c,s).includes(bar));
 const told=(s:GameState)=>s.businesses.events.filter(e=>e.month===month(s)-1).map(e=>e.message);
 it('stays out under a consent order on the bank, at the order and at the settlement, and under a restriction on the parent itself',()=>{
  const {s,lack}=after(x=>{x.enforcement.action=A('consent');});
  expect(s.organization.restrictedSince).toBe(month(s)-1);expect(lack).toBeGreaterThan(0);expect(give(s,lack)).toBe(false);
  // The loss of the standing itself is let through. It is the order that is not.
  expect(standingBars(c,s)).toEqual([STANDING_LOST]);expect(against(s)).toEqual(['consent']);
  const y=after(x=>{x.cra.ratings[0]=3;});
  expect(against(y.s)).toEqual([]);
  sign(y.s,b.fund(y.s,'capitalize',y.lack,1));y.s.enforcement.action=A('consent');
  expect(against(y.s)).toEqual(['consent']);
  const equity=at(y.s,'3120');b.play(y.s);
  expect(told(y.s)).toContain('insurer #1 capitalize '+y.lack+' cents Authority unavailable');expect(at(y.s,'3120')).toBe(equity);
  const z=after(x=>{x.cra.ratings[0]=3;});
  need(z.s.organization.parent?.review).restricted=true;
  expect(give(z.s,z.lack)).toBe(false);expect(standingBars(c,z.s)).toEqual([STANDING_LOST]);expect(against(z.s)).toEqual(['Parent restricted']);
 });
 const WEAK=2_300_000_000;
 it('stays out while the bank is undercapitalized, alone or under an order as well, whichever came first',()=>{
  const {s,lack}=after(x=>{loss(x,WEAK);});
  expect(need(s.bank.capital).category).toBe('undercapitalized');expect(ENFORCEMENT_ACTIONS[s.enforcement.action]).not.toBe('consent');expect(lack).toBeGreaterThan(0);
  expect(standingBars(c,s)).toEqual([STANDING_LOST]);expect(against(s)).toEqual(['pca']);expect(give(s,lack)).toBe(false);expect(give(s,1)).toBe(false);
  // An order beside it is hidden behind its capital, and changes nothing; so does a formal agreement, which alone would let the money through.
  for(const k of ['consent','formal'] as const){
   const first=after(x=>{x.enforcement.action=A(k);loss(x,WEAK);}).s,then=engine.load(engine.save(s));then.enforcement.action=A(k);
   for(const y of [first,then]){expect(ENFORCEMENT_ACTIONS[y.enforcement.action]).toBe(k);expect(against(y)).toEqual(['pca']);expect(give(y,lack)).toBe(false);}
  }
  // Beside its record and its examiners' rating.
  const z=after(x=>{x.cra.ratings[0]=3;x.supervision.ratings.fill(3);x.enforcement.action=A('consent');});
  expect(against(z.s)).toEqual(['consent']);expect(give(z.s,z.lack)).toBe(false);
 });
 it('goes in at the last cent of an adequately capitalized bank, and not at the first cent under it',()=>{
  let fine=2_200_000_000,under=WEAK;
  while(under-fine>1){const mid=Math.floor((fine+under)/2);if(need(after(x=>{loss(x,mid);}).s.bank.capital).category==='adequatelyCapitalized')fine=mid;else under=mid;}
  const y=after(x=>{loss(x,fine);}),n=after(x=>{loss(x,under);});
  expect(need(y.s.bank.capital).category).toBe('adequatelyCapitalized');expect(need(n.s.bank.capital).category).toBe('undercapitalized');
  expect(against(y.s)).toEqual([]);expect(give(y.s,y.lack)).toBe(true);
  expect(against(n.s)).toEqual(['pca']);expect(give(n.s,n.lack)).toBe(false);
 });
 it.each([['a consent order',(s:GameState)=>{s.enforcement.action=A('consent');},'Authority unavailable'],
  ['the bank undercapitalized',(s:GameState)=>{s.bank.capital=after(x=>{loss(x,WEAK);}).s.bank.capital;},'Authority unavailable'],
  ['a restriction on the parent',(s:GameState)=>{need(s.organization.parent?.review).restricted=true;},'Pre-action capital or supervisory restriction']] as const)('is cancelled with its consent when it was signed before %s and would settle after',(_name,f,why)=>{
  const {s,lack}=after(x=>{x.cra.ratings[0]=3;});
  expect(against(s)).toEqual([]);sign(s,b.fund(s,'capitalize',lack,1));f(s);
  const equity=at(s,'3120');s.compliance.strength.fill(.95);b.play(s);
  expect(told(s)).toContain('insurer #1 capitalize '+lack+' cents '+why);expect(at(s,'3120')).toBe(equity);
  expect(s.governance.minutes.at(-1)).toMatchObject({withdrawn:true,effective:null});
 });
 it('is measured again as it settles, on the month’s own books: at the last cent of an adequately capitalized bank it goes in, a cent on and far beyond it does not',()=>{
  const {s,lack}=after(x=>{x.cra.ratings[0]=3;});
  expect(need(s.bank.capital).category).toBe('wellCapitalized');expect(against(s)).toEqual([]);
  sign(s,b.fund(s,'capitalize',lack,1));
  const signed=engine.save(s),settle=(n:number)=>{const x=engine.load(signed);x.compliance.strength.fill(.95);loss(x,n);b.play(x);
   const went=told(x).includes('insurer #1 capitalize '+lack+' cents settled');
   if(!went)expect(told(x)).toContain('insurer #1 capitalize '+lack+' cents Pre-action capital or supervisory restriction');
   return {x,went,category:need(x.bank.capital).category};};
  let fine=2_200_000_000,under=WEAK;
  expect(settle(fine)).toMatchObject({went:true,category:'adequatelyCapitalized'});expect(settle(under)).toMatchObject({went:false,category:'undercapitalized'});
  while(under-fine>1){const mid=Math.floor((fine+under)/2);if(settle(mid).went)fine=mid;else under=mid;}
  const y=settle(fine),n=settle(under);
  // The line is the 4% of assets an adequately capitalized bank must hold, as the books stand when the money would move: what the month still earns after that moves the close a few basis points.
  expect([y.went,y.category,n.went]).toEqual([true,'adequatelyCapitalized',false]);
  expect(Math.abs(need(n.x.bank.capital).leverageRatio-.04)).toBeLessThan(.001);expect(need(n.x.bank.capital).totalRatio).toBeGreaterThan(.085);
  expect(at(s,'3120')-at(y.x,'3120')).toBe(lack);expect(at(n.x,'3120')).toBe(at(s,'3120'));expect(n.x.governance.minutes.at(-1)).toMatchObject({withdrawn:true,effective:null});
  expect(settle(2_700_000_000)).toMatchObject({went:false,category:'criticallyUndercapitalized'});
  engine.load(engine.save(n.x));
 });
 it.each([['its record',(s:GameState)=>{s.cra.ratings[0]=3;}],['a formal agreement',(s:GameState)=>{s.enforcement.action=A('formal');}],['its bank slipping to adequately capitalized',(s:GameState)=>{loss(s,2_200_000_000);}],['its bank undercapitalized',(s:GameState)=>{loss(s,WEAK);}],
  ['a consent order',(s:GameState)=>{s.enforcement.action=A('consent');}]] as const)('stays out under a restriction on the parent beside %s',(name,f)=>{
  const {s,lack}=after(f),free=engine.load(engine.save(s)),own=name==='a consent order'?['consent']:name==='its bank undercapitalized'?['pca']:[];
  need(s.organization.parent?.review).restricted=true;
  expect(against(s)).toEqual([...own,'Parent restricted']);expect(give(s,lack)).toBe(false);
  // Without the restriction only the bank's own order or want of capital still stands in the way.
  expect(give(free,lack)).toBe(!own.length);
 });
 it('says so in the guidance',()=>{
  const text=need(engine.businesses(engine.load(short)).cases[0]?.insurer).guidance;
  for(const words of ['but for three cases: a consent order on the bank, a bank that is undercapitalized or worse, and a supervisor’s restriction on the holding company itself','only slipped from well to adequately capitalized does not stop it','bills and claims alike','refused as a whole'])expect(text).toContain(words);
 });
});
