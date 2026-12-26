import {expect,it} from 'vitest';
import {bankConfig,CRA_RATINGS,type EntityOrder} from '@denovo/config';
import type {GameState} from '../src/index';
import {mandate as agency} from '../bin/agency';
import {ask,bounds,company,sub,takes,terms} from '../bin/community';
import {terms as insurer} from '../bin/insurer';
import {busy,busyBench,need,sells} from '../bin/title-company';
import {team} from '../bin/wealth';
import {discharged} from '../src/businesses/agency-license';
import {earmarked,wanting,welfareCap,welfareCount} from '../src/businesses/community';
import {shortfall} from '../src/businesses/insurer';
import {exposure} from '../src/businesses/powers';
import {dueOf,keptFor} from '../src/businesses/title-company';

/**
 * Stages 30 and 31 where they meet: an insurer, a title company, a community development corporation of the holding
 * company, one of the bank and an agency under one parent, every invariant on, saved, loaded and forecast from its
 * packet each month.
 */
const b=busyBench(),{engine:e,sign}=b,c=e.catalog,at=(s:GameState)=>s.meta.monthIndex;
const LINES=[insurer,sells,company,sub,{line:'agency',agency,route:{...team,producers:1}} as const];
const [INSURER,TITLE,COMPANY,SUB,AGENCY]=[1,2,3,4,5] as const,ALL=[INSURER,TITLE,COMPANY,SUB,AGENCY];
/** A month at a time, each saved, loaded and played on alike. */
function play(s:GameState,months=1){
 for(let i=0;i<months;i++){
  const copy=e.load(e.save(s));
  b.play(copy);b.play(s);
  expect(e.hash(copy)).toBe(e.hash(s));
 }
 return s;
}
const foreseen=(s:GameState)=>expect(e.forecast(e.loadForecast(e.forecastPacket(s)),{months:2})).toEqual(e.forecast(s,{months:2}));
const of=(s:GameState,id:number)=>need(s.businesses.cases.find(x=>x.id===id)),child=(s:GameState,id:number)=>need(s.entityBooks?.children.find(x=>x.scope===id));
const batch=(s:GameState,action:EntityOrder['action'],xs:readonly (readonly [number,number])[])=>({entityOrders:xs.map(([id,amount])=>({id,month:at(s),action,amount}))});
const cash=(s:GameState,id:number)=>b.balance(child(s,id).ledger,'1120'),owed=(s:GameState,id:number)=>0-b.balance(child(s,id).ledger,'2320');
const settled=(s:GameState)=>s.businesses.events.filter(x=>x.month===at(s)-1&&x.message.endsWith('cents settled')).map(x=>x.id);
const titles=(s:GameState)=>need(s.entityBooks?.titleCompanies?.[0]),fund=(s:GameState,i=0)=>need(s.entityBooks?.communities?.[i]);
const community=(s:GameState,o:object,i=0)=>({community:{id:fund(s,i).id,month:at(s),...o}});
/** What each company owes and may spend stands on its own books, and every statement and both ways of sharing costs tie. */
function ties(s:GameState){
 const m=at(s)-1,advance=(id:number)=>{const o=child(s,id).history.at(-1)?.order;return o?.action==='advance'?o.amount:0;};
 const h=titles(s).history.at(-1);
 expect(owed(s,TITLE)).toBe(keptFor(s.entityBooks,TITLE,m)+(h?.unpaid??0)+advance(TITLE));
 expect(cash(s,TITLE)).toBeGreaterThanOrEqual(h?.held??0);
 // What the view calls free to use leaves out all of it, tax and what secures an advance.
 const {tax,history}=child(s,TITLE);
 expect(need(e.businesses(s).cases.find(x=>x.id===TITLE)?.entity).available).toBe(Math.max(0,cash(s,TITLE)-tax.payable-owed(s,TITLE)-(history.at(-1)?.collateral??0)));
 for(const [i,id] of [[0,COMPANY],[1,SUB]] as const)expect(owed(s,id)).toBe((fund(s,i).history.at(-1)?.unpaid??0)+advance(id));
 for(const scope of ['consolidated','company','parent','bank'] as const)e.statements(s,{scope});
 const net=(['revenue','rwa'] as const).map(method=>{
  const rows=e.profitability(s,{method,span:'month',scope:'consolidated'}).health;
  // 2026-12-25, Stage 34 (C5): the line of a company at work bears a share of the bank's common costs; the company's own return still has its own bills alone.
  for(const x of s.entityBooks?.children??[])expect(e.profitability(s,{method,span:'month',entity:x.id}).health.map(r=>[r.allocated,r.overhead])).toEqual([[0,0]]);
  const of=(name:string)=>rows.filter(r=>r.name===name);
  for(const name of ['title','insurer','cdcCompany','cdc','agency'])expect(of(name).map(r=>r.allocated>=0&&r.overhead>=0)).toEqual([true]);
  if(h?.month===m&&h.seats)expect(need(of('title')[0]).allocated).toBeGreaterThan(0);
  return rows.reduce((n,r)=>n+r.net,0);
 });
 expect(net[0]).toBe(net[1]);
}
/** All five signed in one month and in force, none with money yet. */
const ready=e.save((()=>{
 const s=b.opening(true);
 for(const t of LINES)sign(s,b.launch(s,t));
 for(let i=0;ALL.some(id=>of(s,id).status!=='effective');i++){
  if(i>20)throw Error('Never effective');
  b.play(s);
  for(const x of s.businesses.cases)if(x.status==='expired')sign(s,b.act(s,'renew',x.id));
 }
 return s;
})());
function open(capital:readonly number[]){
 const s=e.load(ready);
 sign(s,batch(s,'capitalize',ALL.map((id,i)=>[id,need(capital[i])])));play(s);
 sign(s,batch(s,'commit',ALL.map((id,i)=>[id,exposure(need(LINES[i]).route)])));play(s);
 expect(s.entityBooks?.children.map(x=>[x.scope,x.owner,x.committed])).toEqual(ALL.map(id=>[id,id===SUB?1:2,at(s)-1]));
 return s;
}
const plenty=[800_000_000,60_000_000,250_000_000,150_000_000,50_000_000] as const;

it('asks the holding company’s board for several of them in one month, and settles a batch whole or not at all',()=>{
 const s=e.load(ready),filed=s.businesses.cases.map(x=>x.signed);
 expect(new Set(filed).size).toBe(1);
 // The 15% limit is the bank's: to the cent it passes, and a cent past it refuses the whole batch, the title company's part with it. The holding company's corporation is not asked.
 const x=e.load(e.save(s)),room=()=>welfareCap(c,need(x.bank.capital).totalCapital)-welfareCount(c,x).total;
 sign(x,batch(x,'capitalize',[[SUB,Math.round(room()/2)]]));play(x);const left=room();
 expect(b.allowed(x,batch(x,'capitalize',[[TITLE,60_000_000],[SUB,left]]))).toBe(true);
 expect(b.allowed(x,batch(x,'capitalize',[[TITLE,60_000_000],[SUB,left+1]]))).toBe(false);
 expect(b.allowed(x,batch(x,'capitalize',[[TITLE,60_000_000],[COMPANY,left+1]]))).toBe(true);
 const votes=s.governance.minutes.length;
 sign(s,batch(s,'capitalize',[[TITLE,60_000_000],[COMPANY,250_000_000]]));
 expect(s.governance.minutes.slice(votes).map(x=>x.accepted)).toEqual([true,true]);
 // The board's word for one does not carry the other: with the holding company's money gone by 11a neither is formed.
 const poor=e.load(e.save(s));need(need(poor.organization.parent).review).capacity=0;
 play(s);expect(s.entityBooks?.children.map(x=>x.scope)).toEqual([TITLE,COMPANY]);
 b.play(poor);expect(poor.entityBooks?.children??[]).toEqual([]);
});

it('works all at once: files, loans, an advance to each in one batch, books that tie and a change list that names both',()=>{
 const s=open(plenty),named=new Set<string>();b.play(s,4);
 sign(s,community(s,takes(...ask(s,[{amount:100_000_000,draws:4}]))));play(s);
 sign(s,{...community(s,{policy:bounds}),modes:{staffing:'policy'}});
 for(let i=0;i<6;i++){
  if(i)sign(s,batch(s,i%2?'advance':'capitalize',[[TITLE,2_000_000],[COMPANY,2_000_000],[SUB,1_000_000]]));
  play(s);ties(s);
  for(const x of s.changes)named.add(x.control);
  if(i)expect(settled(s)).toEqual([TITLE,COMPANY,SUB]);
 }
 foreseen(s);
 expect(need(titles(s).history.at(-1)).closed).not.toEqual([0,0]);expect(fund(s).history.some(h=>h.lent>0)).toBe(true);
 expect([named.has('business.titleCompany.'+TITLE),named.has('business.community.'+COMPANY)]).toEqual([true,true]);
 expect(earmarked(s.entityBooks,COMPANY)).toBeGreaterThan(0);expect(keptFor(s.entityBooks,TITLE,at(s)-1)).toBeGreaterThan(0);
 // What each has to pledge is its own cash less its own bills, and less what it holds for the title insurer or has promised a fund.
 for(const id of [TITLE,COMPANY,SUB]){
  const [before,h]=child(s,id).history.slice(-2).map(x=>need(x)),{federal,state}=need(h).settlement,tax=need(before).tax.payable-federal.paid-state.paid;
  expect(need(h).order).toMatchObject({action:'advance'});
  expect(need(h).collateral).toBe(cash(s,id)-need(need(h).order).amount-tax-keptFor(s.entityBooks,id,at(s)-1)-earmarked(s.entityBooks,id));
 }
});

it('asks each company’s own rules of its own order: another’s refuse the batch, and nothing beside it',()=>{
 const s=open(plenty);sign(s,{modes:{staffing:'manual'}});play(s,5);
 const top=(x:GameState,id:number)=>need(e.businesses(x).cases.find(y=>y.id===id)?.entity).distributionCeiling;
 const order=(x:GameState,...xs:[number,EntityOrder['action'],number][])=>({entityOrders:xs.map(([id,action,amount])=>({id,month:at(x),action,amount}))});
 const review=(x:GameState,id:number)=>{const {policy}=id===TITLE?titles(x):fund(x);return {[id===TITLE?'titleCompany':'community']:{id,month:at(x),policy:{...policy,review:false}}};};
 // A dividend nobody has earned refuses the batch, whichever company it is of and wherever it stands in it.
 for(const id of [TITLE,COMPANY])for(const first of [true,false]){
  const mine=[id,'distribute',top(s,id)+1] as [number,'distribute',number],other=[INSURER,'capitalize',10_000_000] as [number,'capitalize',number];
  expect(b.allowed(s,order(s,...(first?[mine,other]:[other,mine])))).toBe(false);expect(b.allowed(s,order(s,other))).toBe(true);
 }
 // The holding company's own cash bounds what it may sign for the title company, and is no concern of the bank's corporation.
 const spent=e.load(e.save(s));need(need(spent.organization.parent).review).capacity=1_000_000;
 expect([TITLE,SUB].map(id=>b.allowed(spent,order(spent,[id,'capitalize',2_000_000])))).toEqual([false,true]);
 for(const [id,other] of [[TITLE,COMPANY],[COMPANY,TITLE]] as const){
  // One is about to be stopped for want of reviews. An advance to it is refused; the same to the other goes on, signed in either order, and settles.
  const x=e.load(e.save(s));sign(x,review(x,id));
  expect(b.allowed(x,order(x,[id,'advance',2_000_000]))).toBe(false);expect(b.allowed(x,order(x,[other,'advance',2_000_000],[id,'advance',2_000_000]))).toBe(false);
  sign(x,order(x,[other,'advance',2_000_000],[INSURER,'capitalize',10_000_000]));
  const y=e.load(e.save(s));sign(y,order(y,[other,'advance',2_000_000],[INSURER,'capitalize',10_000_000]));sign(y,review(y,id));
  for(const z of [x,y]){play(z);ties(z);expect(settled(z)).toEqual([other,INSURER]);expect([of(z,id).status,of(z,other).status]).toEqual(['suspended','effective']);}
  // And the terms that would undo an order are refused beside it.
  const z=e.load(e.save(s));sign(z,order(z,[other,'advance',2_000_000],[id,'advance',2_000_000]));expect(b.allowed(z,review(z,id))).toBe(false);
 }
});

it('has each in trouble at once: what is due waits in each, one batch brings what each lacks, and all open again in one month',()=>{
 const s=open([580_000_000,8_200_000,46_000_000,40_000_000,50_000_000]);b.play(s,4);
 // The holding company's corporation promises a fund more than its people leave it.
 sign(s,community(s,takes(...ask(s,[{amount:25_000_000,draws:4}]))));
 for(let i=0;[INSURER,TITLE,COMPANY].some(id=>of(s,id).status!=='suspended')||!fund(s).history.at(-1)?.missed;i++){if(i>14)throw Error('Never short');play(s);}
 ties(s);foreseen(s);
 expect(cash(s,TITLE)).toBe(child(s,TITLE).tax.payable+(titles(s).history.at(-1)?.held??0));expect(earmarked(s.entityBooks,COMPANY)).toBeGreaterThan(cash(s,COMPANY));
 const lacks=[[INSURER,shortfall(c,s,INSURER,at(s))],[TITLE,dueOf(s,TITLE,at(s))],[COMPANY,wanting(c,s,COMPANY)]] as const,[a,t,w]=lacks;
 for(const [,n] of lacks)expect(n).toBeGreaterThan(0);
 // While they are suspended the owner may bring each any sum, more than it lacks included.
 expect(b.allowed(s,batch(s,'capitalize',[[INSURER,a[1]+1],[TITLE,t[1]+1],[COMPANY,w[1]+1]]))).toBe(true);
 // The holding company's standing lost: nothing for the company that sells policies, the insurer up to its minimum, the corporation as before, which never asked for that standing.
 const lost=e.load(e.save(s));lost.cra.ratings[0]=CRA_RATINGS.indexOf('needsToImprove')+1;b.play(lost);
 const now=[[INSURER,shortfall(c,lost,INSURER,at(lost))],[TITLE,dueOf(lost,TITLE,at(lost))],[COMPANY,wanting(c,lost,COMPANY)]] as const;
 expect(now.map(x=>b.allowed(lost,batch(lost,'capitalize',[x])))).toEqual([true,false,true]);
 expect(b.allowed(lost,batch(lost,'capitalize',now))).toBe(false);expect(b.allowed(lost,batch(lost,'capitalize',[[INSURER,now[0][1]+1]]))).toBe(false);
 sign(lost,batch(lost,'capitalize',[now[0],now[2]]));play(lost);ties(lost);expect(settled(lost)).toEqual([INSURER,COMPANY]);
 // With it kept, one batch brings all three what they lack: the bills and the draw are paid, and all open again in one month and stay open.
 sign(s,batch(s,'capitalize',[[INSURER,a[1]+100_000_000],[TITLE,t[1]+20_000_000],w]));play(s);ties(s);
 expect(settled(s)).toEqual([INSURER,TITLE,COMPANY]);
 play(s);expect([dueOf(s,TITLE,at(s)),fund(s).history.at(-1)?.unpaid,fund(s).history.at(-1)?.missed]).toEqual([0,0,0]);
 for(const id of [INSURER,TITLE,COMPANY])sign(s,b.act(s,'restart',id));play(s);ties(s);
 expect([INSURER,TITLE,COMPANY].map(id=>of(s,id).status)).toEqual(['effective','effective','effective']);
 // The corporation begins to wind down: now a cent over what it lacks refuses the batch whole, the others' part with it.
 sign(s,b.act(s,'runoff',COMPANY));play(s);const n=wanting(c,s,COMPANY);
 expect(b.allowed(s,batch(s,'capitalize',[[TITLE,1_000_000],[COMPANY,n+1]]))).toBe(false);
 sign(s,batch(s,'capitalize',[[TITLE,1_000_000],...(n?[[COMPANY,n]] as const:[])]));play(s);ties(s);foreseen(s);
 expect([INSURER,TITLE].map(id=>of(s,id).status)).toEqual(['effective','effective']);
});

it('winds all of them down from one month on, and one batch sends home what each has left',()=>{
 const s=open(plenty);b.play(s,4);
 sign(s,community(s,takes(...ask(s,[{kind:'deposit',amount:10_000_000,months:12}]))));play(s);expect(fund(s).history.at(-1)?.placed).toBe(10_000_000);
 for(const id of ALL)sign(s,b.act(s,'runoff',id));
 const left=()=>ALL.filter(id=>!discharged(s,of(s,id),at(s)));
 for(let i=0;left().some(id=>id!==AGENCY);i++){if(i>20)throw Error('Never closed: '+left());play(s);}
 ties(s);foreseen(s);
 const ids=[INSURER,TITLE,COMPANY,SUB],home=ids.map(id=>[id,cash(s,id)-child(s,id).tax.payable] as const);
 for(const [id,n] of home){
  expect(n).toBeGreaterThan(0);
  // The view says the same of each.
  expect(need(e.businesses(s).cases.find(x=>x.id===id)?.entity).distributionCeiling).toBe(n);
 }
 sign(s,batch(s,'distribute',home));play(s);ties(s);
 for(const id of ids)expect(cash(s,id)).toBe(child(s,id).tax.payable);
 play(s,2);
});

it('adds nothing to a total of loans: every total on a screen is the ledger’s and the register’s with a title company beside the bank’s own community development desk',()=>{
 // Loans to community development funds mostly fail here.
 const q=bankConfig.community,x=busyBench({...busy,community:{...q,loan:{...q.loan,failure:.9}}}),g=x.engine,s=x.start(),seen={late:0,drawn:0,files:0};
 x.sign(s,x.launch(s,terms));x.play(s);x.clear(s);x.sign(s,x.fund(s,'commit',exposure(terms.route),2));x.play(s,5);
 for(let i=0;i<14;i++){
  if(i<3)x.sign(s,community(s,takes(...ask(s,[{amount:50_000_000},{amount:50_000_000,draws:4}]))));
  x.play(s);
  const at=(code:string)=>x.balance(s.bank.ledger,code),all=[...new Set(g.catalog.loans.map(p=>p.ledger.balance))].reduce((n,code)=>n+at(code),0)+at(q.accounts.loans),h=need(fund(s).history.at(-1));
  const late=(least:number,most=99)=>h.book.reduce((n,y)=>n+(y.kind==='loan'&&y.late>=least&&y.late<=most?y.balance:0),0);
  const is=(name:string,dollars:number,cents:number)=>expect(Math.abs(100*dollars-cents),name+' in month '+String(s.meta.monthIndex-1)).toBeLessThan(2);
  const credit=g.creditQuality(s),work=g.workouts(s).totals,products=credit.products;
  is('summary',need(s.summaries.at(-1)).loans/100,all);is('credit',credit.loans,all);is('by kind',credit.byKind.reduce((n,y)=>n+y.balance,0),all);is('workouts',work.loans,all);
  is('late',credit.days30+credit.days60+credit.days90+credit.nonaccrual,Math.round(100*products.reduce((n,p)=>n+p.days30+p.days60+p.days90+p.nonaccrual,0))+late(1));
  is('drawn',credit.unfunded.drawn,s.bank.loans.drawn.reduce((n,y)=>n+y,0)+h.drawn);
  // The title company's own books hold no loan, so the group's loans are the bank's.
  for(const scope of ['bank','consolidated'] as const)is(scope,need(g.statements(s,{scope,span:'month'}).schedules).loansByAccount.reduce((n,y)=>n+y.amount,0)/100,all);
  seen.late+=h.book.some(y=>y.late)?1:0;seen.drawn+=h.drawn?1:0;seen.files+=need(titles(s).history.at(-1)).stock?1:0;
 }
 expect(g.hash(g.load(g.save(s)))).toBe(g.hash(s));
 expect(Object.entries(seen).filter(([,n])=>!n)).toEqual([]);
});
