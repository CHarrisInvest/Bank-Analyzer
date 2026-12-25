import {beforeAll,describe,expect,it} from 'vitest';
import type {GameState} from '../src/index';
import {child,desk,last,terms as insurer} from '../bin/insurer';
import {ending,renewable} from '../src/businesses/insurer-book';
import {agencyDesk,marketAssets,marketBench,need,work} from '../bin/insurer-market';

const b=marketBench(),{engine,play,sign}=b,UNIT=200000;
/** Two years in: an agency with customers and a company with its team, which has been told to write nothing yet. */
let idle:Uint8Array,plain:Uint8Array;
beforeAll(()=>{
 const s=b.writer(undefined,undefined,{premium:0});
 plain=engine.save(s);
 b.withAgency(s);play(s,3);idle=engine.save(s);
},60000);
const branch=(...orders:((s:GameState)=>Parameters<typeof sign>[1])[])=>{const s=engine.load(idle);for(const o of orders){sign(s,o(s));play(s);}return s;};
const write=(s:GameState)=>b.bounds(s,{premium:3000000000}),mine=(s:GameState)=>need(s.entityBooks?.services?.markets.filter(p=>p.pool==='insurance'));
/** What the counties' agents sold in the last month and whose customers they are, without who stands behind the policies. */
const sold=(s:GameState)=>mine(s).map(({county,tam,ai,outside,unserved,awards})=>({county,tam,ai,outside,unserved,awards}));
const agencyRow=(s:GameState)=>need(agencyDesk(s).history.at(-1)?.agency);
/** In every county of the state: the agency's customers, the company's others and the rest make the one market. */
function ties(s:GameState,on=b){
 const {counties,pool,own,outside,agency}=need(desk(s).book),name='Example Insurance';
 counties.forEach((county,k)=>{
  const p=mine(s).find(p=>p.county===county),held=(p?.awards??[]).reduce((n,w)=>n+w.stock*UNIT,0);
  if(p)expect(Math.abs(Number(pool[k])-p.tam*UNIT)).toBeLessThan(1);
  expect(Number(own[k])).toBeGreaterThanOrEqual(0);expect(Number(own[k])+held).toBeLessThanOrEqual(Number(pool[k]));
 });
 expect(own.reduce((n,x)=>n+x,0)).toBe(outside.reduce((n,x)=>n+x.premium,0));
 const rows=agencyDesk(s).history.at(-1)?.agency?.rows.filter(r=>r.carrier===name)??[];
 expect(rows.reduce((n,r)=>n+r.premium,0)).toBe(agency.reduce((n,x)=>n+x.premium,0));
 expect(work(s).force).toBe([...outside,...agency].reduce((n,x)=>n+x.premium,0));
 const seen=need(on.engine.businesses(s).cases[0]?.insurer?.book);
 expect(seen.counties.reduce((n,x)=>n+x.premium,0)).toBe(work(s).force);
}

/** The same figures but for the rounding of a policy that is counted in two parts: a part in a hundred thousand, or two cents. */
function alike(x:unknown,y:unknown):void{
 if(typeof x==='number'&&typeof y==='number'){if(Math.abs(x-y)>Math.max(2,1e-5*Math.abs(y)))expect(x).toBe(y);return;}
 if(typeof x!=='object'||!x||!y){expect(x).toEqual(y);return;}
 expect(Object.keys(x)).toEqual(Object.keys(y));
 for(const [k,v] of Object.entries(x))alike(v,(y as Record<string,unknown>)[k]);
}

describe('one market (B4, M2)',()=>{
 it('covers the counties of its own state, at the shipped premium, and takes only part of what others there had',()=>{
  const s=engine.load(plain),book=need(desk(s).book);
  // Two of the three counties are in California. No agency has been cleared: the pool is the file's.
  expect(book.counties).toEqual([0,1]);
  expect(book.pool.map(x=>Math.round(x/1e8)/1e3)).toEqual(new Float64Array([.9,.3].map(x=>x)).map((x,i)=>Math.round(Number(book.pool[i])/1e8)/1e3));
  expect(Math.abs(Number(book.pool[0])/9e10-1)).toBeLessThan(.02);
  expect(s.entityBooks?.services).toBeUndefined();
  sign(s,write(s));play(s,3);
  const {pool}=need(desk(s).book),before=pool.reduce((n,x)=>n+x,0),ramp=(s.meta.monthIndex-Number(desk(s).paid))/6;
  play(s);
  // 40 agencies a team, as far as it has grown, of the 0.6 × market / $15M there are; each shows its customer eight companies; a tenth of the market changes in a year.
  const now=need(desk(s).book).pool.reduce((n,x)=>n+x,0),others=now-work(s).force+work(s).won+work(s).renewed-work(s).cancelled;
  const agents=.6*now/1.5e9,expected=others*.1/12*.6*Math.min(1,40*ramp/agents)/8;
  expect(Math.abs(work(s).offered-expected)).toBeLessThan(expected*.01);
  expect(before).toBeGreaterThan(0);
  expect(work(s).won).toBe(work(s).offered);
  engine.load(engine.save(s));
 });
 it('leaves every agent’s sales as they are, whether the agency, the company, both or neither is there',()=>{
  const alone=branch(s=>b.bounds(s,{premium:0})),insured=branch(write),both=branch(write);
  sign(both,b.appoint(both,.5));
  for(let i=0;i<6;i++){play(alone);play(insured);play(both);for(const s of [insured,both])ties(s);}
  // The agency's customers, county by county, are the same people in all three: a carrier adds nobody.
  expect(sold(insured)).toEqual(sold(alone));expect(insured.bank).toEqual(alone.bank);alike(sold(both),sold(alone));
  expect(agencyRow(insured)).toEqual(agencyRow(alone));
  const {rows,inputs,company,...one}=agencyRow(both),{rows:theirs,inputs:asked,...other}=agencyRow(alone);
  expect(asked.company).toBeUndefined();
  expect(need(company).billed).toBeGreaterThan(0);expect(need(inputs.company).name).toBe('Example Insurance');
  alike({...one,concentration:0,primaryVolume:0,primaryClaim:0},{...other,concentration:0,primaryVolume:0,primaryClaim:0});
  const premium=(xs:typeof rows)=>xs.reduce((n,r)=>n+r.premium,0);
  // The same policies, some of them now with the company: a cent a policy may round the other way where one becomes two.
  expect(Math.abs(premium(rows)-premium(theirs))).toBeLessThan(rows.length);
  expect(work(alone).force).toBe(0);expect(work(both).placed).toBeGreaterThan(0);
  // Where the company takes its own agency's customers, fewer are left for outside agents to bring: never the same one twice.
  expect(work(both).offered).toBe(work(insured).offered);
  expect(need(desk(both).book).agency.length).toBeGreaterThan(0);expect(need(desk(insured).book).agency).toEqual([]);
 });
 it('asks only for customers that neither the group’s agency nor the company already has, to the cent, in a market of a size they show in',()=>{
  // $4,000,000 of premium in the two counties: fewer agencies than a team can reach, so all of them.
  const small=marketBench(undefined,marketAssets([3e6,1e6,5e6])),s=small.withAgency(small.writer());
  small.play(s,8);
  for(let i=0;i<3;i++){
   const own=need(desk(s).book).own.slice();
   small.play(s);
   const {pool,counties}=need(desk(s).book),held=(k:number)=>(mine(s).find(p=>p.county===counties[k])?.awards??[]).reduce((n,w)=>n+w.stock*UNIT,0);
   const left=pool.reduce((n,x,k)=>n+x-held(k)-Number(own[k]),0),w=work(s),price=w.price==='premium'?.66:1;
   expect(Math.abs(w.offered-left*.1/12*.6/8*price)).toBeLessThanOrEqual(1);
   // Either left in would show: a tenth of a twelfth, 60% and an eighth of it is dollars, not a cent.
   expect(held(0)*.1/12*.6/8).toBeGreaterThan(1000);expect(Number(own[0])*.1/12*.6/8).toBeGreaterThan(1000);
   ties(s,small);
  }
  // The agency comes to sell all there is in its county: the company's policies there with outside agents are gone, with what was unearned given back.
  const p=need(mine(s).find(p=>p.county===0)),before=Number(need(desk(s).book).own[0]);
  p.tam-=p.ai+p.outside+p.unserved;p.ai=p.outside=p.unserved=0;p.providers.forEach(x=>{x.stock=0;});
  small.play(s);
  const w=work(s);
  expect(Number(need(desk(s).book).own[0])).toBeLessThan(before*.2);expect(w.moved).toBeGreaterThan(before*.5);expect(w.refunds[0]).toBeGreaterThan(0);
  ties(s,small);small.engine.load(small.engine.save(s));
 });
 it('gives an agency that opens later the market the company already knows',()=>{
  const s=engine.load(plain);
  need(desk(s).book).pool[0]=Number(need(desk(s).book).pool[0])*1.5;
  const before=need(desk(s).book).pool.slice();
  b.withAgency(s);
  const now=need(desk(s).book).pool;
  expect(Math.abs(Number(now[0])/Number(before[0])-1)).toBeLessThan(.05);
  ties(s);
 });
});

describe('the group’s own agency as its agent (B4)',()=>{
 it('is one premium and one commission, the same cents on both books, and none of it the group’s',()=>{
  const s=branch(write),line=(name:string,scope:'consolidated'|'company'='consolidated')=>need(engine.statements(s,{scope}).schedules).lines.find(l=>l.line===name)?.amount??0;
  sign(s,b.appoint(s,.5));play(s,3);
  const w=work(s),a=agencyRow(s),own=need(a.company),rows=a.rows.filter(r=>r.carrier==='Example Insurance'&&r.effective===s.meta.monthIndex-1);
  // Half of the agency's new home, car and business cover; its life policies go to the outside carriers.
  expect(rows.reduce((n,r)=>n+r.premium,0)).toBe(w.placed);
  expect(new Set(rows.map(r=>r.product))).toEqual(new Set(['personal','commercial']));
  expect(Math.abs(w.placed/a.placed-.45)).toBeLessThan(.001);
  const commission=rows.reduce((n,r)=>n+r.commission,0);
  expect(own.gross).toBe(commission);expect(own.billed).toBe(commission);
  expect(own.immediate).toBe(Math.round(commission*.8));expect(own.claim).toBe(commission-own.immediate);
  expect(w.group).toEqual({commission:own.billed-own.reversal-own.returned,claim:own.claim});
  // Outside the group: the agency's commission from others, and the company's to outside agents. The rest is on neither line.
  const agencyIncome=need(agencyDesk(s).history.at(-1)).revenue,l=child(s).ledger,of=(code:string)=>Number(l.periods.at(-1)?.activity[b.c.chart.leafByCode.get(code) as number]);
  expect(line('HI 5.d.(5)')).toBe(agencyIncome-w.group.commission);
  expect(line('HI 5.d.(4)')).toBe(w.earned);expect(of('7192')).toBe(-w.earned);
  expect(of('8398')).toBe(w.commission+w.tax);
  // On its own the agency shows all it was paid, and what is still owed it; the group's balance sheet has neither the claim nor the debt.
  const totals=need(engine.statements(s,{scope:'consolidated'}).balance),account=(k:string)=>need(need(engine.statements(s,{scope:'consolidated'}).schedules).detail.find(x=>x.account===k)).amount;
  expect(totals.totalAssets).toBe(totals.totalLiabilities+totals.totalEquity);
  const theirs=need(s.entityBooks?.children.find(x=>x.scope===agencyDesk(s).id)).ledger,claim=b.balance(theirs,'1690');
  expect(claim).toBe(a.claim);expect(own.claim).toBeGreaterThan(0);
  expect(account('1690')).toBe(claim-own.claim);expect(account('1660')).toBe(b.balance(l,'1660')+own.claim);
  const management=engine.profitability(s,{method:'revenue',span:'month'});
  const fees=(name:string)=>need(management.health.find(x=>x.name===name)).fees;
  expect([fees('insurer'),fees('agency')]).toEqual([w.earned,agencyIncome]);
  // The group's own income has the commission on neither side.
  const {income}=engine.statements(s,{scope:'consolidated'});
  expect(management.totals.fees).toBe(income.totals.noninterestIncome);
  engine.load(engine.save(s));
 });
 it('ends when the player says so, or when the agency does: its customers are covered to the end of their year and placed elsewhere',()=>{
  for(const end of [(s:GameState)=>b.appoint(s,0),(s:GameState)=>b.act(s,'runoff',agencyDesk(s).id)]){
   const s=branch(write);
   sign(s,b.appoint(s,1));play(s,2);
   const held=need(desk(s).book).agency.length;
   expect(held).toBe(2);
   sign(s,end(s));play(s);
   expect(work(s).placed).toBe(0);expect(need(desk(s).book).agency).toHaveLength(2);
   play(s,11);engine.load(engine.save(s));ties(s);
   play(s,2);
   expect(need(desk(s).book).agency).toEqual([]);expect(desk(s).appointment).toBeUndefined();
   expect(work(s).group.claim).toBe(0);
  }
 });
 it('places no more with the company than there is room for, renewals first, and the rest with its other carriers',()=>{
  const s=branch(write);
  sign(s,b.appoint(s,1));play(s,2);
  const free=work(s).placed;
  // Bound the company to $1,000 of new premium beyond what it already covers.
  sign(s,b.bounds(s,{premium:work(s).force+100000}));play(s);
  const w=work(s),a=agencyRow(s);
  expect(w.room).toBe(100000);expect(w.placed).toBeLessThanOrEqual(100000);expect(w.placed).toBeGreaterThan(99000);expect(free).toBeGreaterThan(w.placed);
  expect(w.won).toBe(100000-w.placed);
  expect(a.placed).toBeGreaterThan(w.placed);
  expect(a.rows.filter(r=>r.effective===s.meta.monthIndex-1).reduce((n,r)=>n+r.premium,0)).toBe(a.placed);
  engine.load(engine.save(s));
 });
 it('renews its agency’s customers as far as the room goes, a policy in part with it and in part with another carrier',()=>{
  const s=branch(write);
  sign(s,b.appoint(s,1));play(s);
  const first=s.meta.monthIndex-1;
  expect(work(s).placed).toBeGreaterThan(0);
  play(s,11);
  const book=need(desk(s).book),due=need(book.agency.find(x=>x.month===first)).premium,kept=work(s).force-ending(book.outside,first+12)-due,price=work(s).price;
  sign(s,b.bounds(s,{premium:kept+renewable(b.c.config,book,first+12,price)+Math.round(due/2)},{mode:'manual'}));play(s);
  const w=work(s),a=agencyRow(s),again=a.rows.filter(r=>r.effective===first+12);
  // Room for half of what was due: a little less than nine tenths would have stayed. Nothing is left for a new customer.
  expect(w.placed).toBe(w.room-w.renewed);expect(Math.abs(w.placed-due/2)).toBeLessThanOrEqual(1);expect(w.won).toBe(0);
  expect(again.filter(r=>r.carrier==='Example Insurance').reduce((n,r)=>n+r.premium,0)).toBe(w.placed);
  expect(again.filter(r=>r.carrier!=='Example Insurance'&&r.product!=='life').reduce((n,r)=>n+r.premium,0)).toBeGreaterThan(.3*due);
  expect(a.replaced).toBeGreaterThan(0);
  ties(s);engine.load(engine.save(s));
 });
 it('is refused to an agency that cannot serve, that a carrier of the same name supplies, or that another company holds, and names stand for one company',()=>{
  const s=engine.load(idle),id=agencyDesk(s).id;
  expect([b.allowed(s,b.appoint(s,.5)),b.allowed(s,b.appoint(s,0)),b.allowed(s,b.appoint(s,1.1)),b.allowed(s,b.appoint(s,.5,desk(s).id)),b.allowed(s,b.appoint(s,.5,99))]).toEqual([true,false,false,false,false]);
  const other=(f:(x:GameState)=>void)=>{const x=engine.load(idle);f(x);return b.allowed(x,b.appoint(x,.5));};
  const terms=(x:GameState)=>need(x.businesses.cases.find(y=>y.id===id)?.terms.agency);
  expect([other(x=>{terms(x).carrier='Example Insurance';}),other(x=>{need(terms(x).alternate).carrier='Example Insurance';}),other(x=>{terms(x).mix=[{product:'life',share:1}];}),
   other(x=>{need(x.businesses.cases.find(y=>y.id===id)).status='suspended';}),other(x=>{need(x.businesses.cases.find(y=>y.id===id)).pending='runoff';}),other(x=>{terms(x).state='NV';})]).toEqual(Array(6).fill(false));
  // An agency may not open with an outside carrier called what the group's own company is, nor the company take a carrier's name.
  const again=engine.load(plain),t={...need(engine.load(idle).businesses.cases.find(y=>y.id===id)).terms};
  expect(b.allowed(again,b.launch(again,t))).toBe(true);
  expect(b.allowed(again,b.launch(again,{...t,agency:{...need(t.agency),carrier:'Example Insurance'}}))).toBe(false);
  const first=b.opening(true);sign(first,b.launch(first,t));b.play(first);
  const called=(company:string)=>b.allowed(first,b.launch(first,{...insurer,insurer:{...need(insurer.insurer),company}}));
  expect([called('Example Insurance'),called('First outside carrier'),called('Second outside carrier')]).toEqual([true,false,false]);
  // The order lasts one month, and one is enough.
  sign(s,b.appoint(s,.5));expect(b.allowed(s,b.appoint(s,.6))).toBe(false);
  play(s);expect(last(s).order?.appointment).toEqual({agency:id,share:.5});
 });
});
