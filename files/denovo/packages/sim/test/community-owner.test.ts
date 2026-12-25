import {describe,expect,it} from 'vitest';
import {bankConfig,type BankConfig,type BusinessTerms,type EntityOrder} from '@denovo/config';
import {createEngine,type GameState} from '../src/index';
import {credit,debit,post} from '../src/accounting/ledger';
import {cents} from '../src/core/money';
import {taxLate} from '../src/businesses/books';
import {netAssets} from '../src/bank/measures';
import {finding,wanting} from '../src/businesses/community';
import {ask,balance,bench,company,desk,last,limits,need,sub,takes,terms} from '../bin/community';

/**
 * Money between a corporation and its owner, in every state the corporation can be in. What is accepted as it is
 * signed settles in the month: nothing is taken and then refused at 11a. Each state is reached by play alone, and
 * each month that settles is saved, loaded and goes on.
 */
const q=bankConfig.community,bounds={mode:'manual' as const,review:true,total:0,each:0,spread:0,loans:true,deposits:true};
/** A limit a bank reaches with a few small deposits, and a desk that can take them all in a month. */
const narrow:BankConfig={...bankConfig,community:{...q,limit:.03,deposit:{...q.deposit,sizes:[100000,1000000,10000000]},flow:{...q.flow,draws:60},team:{...q.team,closes:60,span:60}}};
const child=(s:GameState)=>need(s.entityBooks?.children[0]);
type State='formed'|'working'|'first bill'|'bill'|'first draw'|'draw'|'review'|'runoff'|'closed';

function states(t:BusinessTerms,over:boolean){
 const b=bench(over?narrow:bankConfig),{engine:e,play,sign}=b,out=new Map<State,Uint8Array>(),at=()=>over?1:0;
 const keep=(name:State,s:GameState)=>out.set(name,e.save(s)),copy=(s:GameState)=>e.load(e.save(s));
 const start=()=>over?b.open(terms,0,b.opening(false,'OWNER-0')):undefined,status=(s:GameState)=>need(s.businesses.cases.find(x=>x.id===desk(s,at()).id)).status;
 /** The bank takes deposits up to its limit, within a thousand dollars: as its capital falls it then stands over it. */
 const fill=(s:GameState)=>{
  if(!over)return;
  const xs:{kind:'deposit';amount:number;months:number}[]=[];
  let room=limits(b,s).room;
  for(const amount of [10000000,1000000,100000])while(room>=amount&&xs.length<30){xs.push({kind:'deposit',amount,months:36});room-=amount;}
  ask(s,[],1);
  if(xs.length)sign(s,b.order(s,takes(...ask(s,xs)),0));
 };
 /** One offer for the corporation, and none for the bank's own desk beside it. */
 const mine=(s:GameState,x:{amount:number;draws?:number})=>{if(over)ask(s,[],0);return ask(s,[x],at());};
 const open=(capital:number)=>{
  const s=b.clear(b.launch(t,start()??b.opening(t===company))),id=need(s.businesses.cases.at(-1)).id;
  sign(s,b.fund(s,'capitalize',capital,id));play(s);
  if(capital===48000000)keep('formed',s);
  sign(s,b.fund(s,'commit',10000000,id));play(s,6);
  return s;
 };
 // A promise it cannot keep: the first draw to find no cash, and the month after.
 const s=open(48000000);
 keep('working',s);
 const gone=copy(s);
 sign(gone,b.act(gone,'runoff',desk(gone,at()).id));play(gone,3);keep('closed',gone);
 const idle=copy(s);
 sign(idle,b.order(idle,{policy:{...bounds,review:false}},at()));play(idle);keep('review',idle);
 sign(s,b.order(s,takes(...mine(s,{amount:25000000,draws:4})),at()));play(s,4);fill(s);play(s);
 while(!last(s,at()).missed)play(s);
 keep('first draw',s);play(s);
 expect(status(s)).toBe('suspended');keep('draw',s);
 const leaving=copy(s);
 sign(leaving,b.act(leaving,'runoff',desk(leaving,at()).id));play(leaving,2);keep('runoff',leaving);
 // Bills it cannot pay: the first, and the month after.
 const poor=open(51000000);
 sign(poor,b.order(poor,takes(...(over?(ask(poor,[],0),ask(poor,[1,2,3].map(()=>({kind:'deposit' as const,amount:10000000,months:36})),at())):mine(poor,{amount:25000000}))),at()));play(poor);
 while(!last(poor,at()).unpaid){fill(poor);play(poor);}
 keep('first bill',poor);fill(poor);play(poor);
 expect(status(poor)).toBe('suspended');keep('bill',poor);
 return {b,out,at:at()};
}
const LARGE=30000000;
for(const [name,t,over] of [['the bank’s corporation',sub,false],['the holding company’s corporation',company,false],['the bank’s corporation while the bank stands over its 15%',sub,true]] as const)describe(name,()=>{
 let cached:ReturnType<typeof states>|undefined;
 const made=()=>cached??=states(t,over);
 it('reaches every state by play alone',()=>{
  expect([...made().out.keys()].sort()).toEqual(['bill','closed','draw','first bill','first draw','formed','review','runoff','working']);
 });
 for(const group of [['formed','working','review'],['first bill','bill','first draw'],['draw','runoff','closed']])it('whatever sum is signed for settles, and the rest is refused at the signature: '+group.join(', '),()=>{
  const {b,out,at}=made(),{engine:e,play}=b,seen:Record<string,string>={};
  for(const state of group){
   const bytes=need(out.get(state as State)),s=e.load(bytes),id=s.entityBooks?.children[0]?.scope??0,lacks=wanting(e.catalog,s,id),view=need(e.businesses(s).cases.find(x=>x.id===id)?.entity),room=limits(b,s).room;
   const out_=['runoff','closed'].includes(state),tight=over&&room<0;
   // The bank really stands over its limit in the months the third case is about.
   if(over&&['bill','first draw','draw','runoff'].includes(state))expect(tight,state).toBe(true);
   expect(lacks>0,state).toBe(['first bill','bill','first draw','draw','runoff'].includes(state));
   const free=balance(e,child(s).ledger,'1120')-child(s).tax.payable;
   // What the rule allows, by hand: any sum but in a runoff, where only what is lacking. Over the limit what only pays bills and draws:
   // to what is lacking come the bills of this month and the next, an officer, an analyst, systems, review and $50 a holding. Over it, too, a sum that leaves the bank no more in the corporation than that holds and has promised changes nothing.
   const worth=netAssets(e.catalog,child(s).ledger.balances),d=s.entityBooks?.communities?.[at],book=d?.history.at(-1)?.book??[],held=book.reduce((n,x)=>n+x.balance+x.amount-x.funded,0);
   const promised=book.reduce((n,x)=>n+x.amount-x.funded,0),pays=d&&!out_?Math.max(0,promised+(d.history.at(-1)?.unpaid??0)-free+2*(1980000+150000+100000+5000*book.length)):0;
   const within=(n:number)=>t===company||room>=Math.max(0,worth+n,held)-Math.max(0,worth,held)||worth+n<=held,capital=(n:number)=>n<=lacks||!out_&&(n<=pays||within(n));
   if(pays)expect(lacks,state).toBe(pays);
   const orders:[string,EntityOrder['action'],number,boolean][]=[
    ['a cent','capitalize',1,capital(1)],['what is lacking','capitalize',lacks,lacks>0],['a cent over it','capitalize',lacks+1,capital(lacks+1)],['what pays its bills and draws','capitalize',pays,pays>0],['a cent over that','capitalize',pays+1,capital(pays+1)],['a large sum','capitalize',LARGE,capital(LARGE)],
    ['a small advance','advance',2000000,['formed','working'].includes(state)&&within(2000000)],['an advance on all its cash','advance',Math.max(1,free),['formed','working'].includes(state)&&within(Math.max(1,free))],
    ['a dividend of a cent','distribute',1,state==='closed'],['all it has','distribute',Math.max(1,free),state==='closed'],['a cent more than it has','distribute',Math.max(1,free)+1,false]];
   for(const [what,action,amount,allowed] of orders){
    if(!amount)continue;
    const x=e.load(bytes),label=state+': '+what,ok=e.submitDecisions(x,b.fund(x,action,amount,id)).ok;
    seen[label]=ok?'settles':'refused';
    expect(ok,label).toBe(allowed);
    if(!ok)continue;
    play(x);
    if(what==='an advance on all its cash'){
     // As in every line, what secures an advance is measured as it settles: it is refused then, the player is told, and the books are those of a game that never asked.
     const never=e.load(bytes);play(never);
     expect(child(x).history.at(-1)?.order,label).toBeNull();
     expect(x.businesses.events.at(-1)?.message,label).toContain('Reg W');
     const books=(g:GameState)=>[child(g).ledger.balances,child(g).tax,g.bank.ledger.balances,g.organization.parent?.ledger.balances,g.entityBooks?.communities?.map(d=>d.history.at(-1)?.book),g.organization.parent?.affiliates];
     expect(books(x),label).toEqual(books(never));
     continue;
    }
    expect(child(x).history.at(-1)?.order,label+' '+x.businesses.events.at(-1)?.message).toMatchObject({action,amount});
    // Over its limit the bank takes nothing new by it, and no draw or bill is counted against it.
    if(tight)expect(last(x,at).deals).toEqual([]);
    expect(e.hash(e.load(e.save(x)))).toBe(e.hash(x));
   }
   // The screen's ceiling is what the engine takes: that sum and not a cent more.
   expect(view.distributionCeiling,state).toBe(state==='closed'?free:0);
  }
  expect(Object.keys(seen).length).toBeGreaterThan(20);
 });
 it('whatever suspended it can be cured with one order, and a restart then lasts',()=>{
  const {b,out,at}=made(),{engine:e,play,sign}=b;
  for(const state of ['bill','draw','review'] as const){
   const s=e.load(need(out.get(state))),id=desk(s,at).id;
   expect(b.refused(s,b.act(s,'restart',id)),state).toBe(true);
   if(state==='review')sign(s,b.order(s,{policy:bounds},at));
   else{
    // Over its limit the bank may bring no more than pays the bills and the draws. That is enough.
    sign(s,b.fund(s,'capitalize',over?wanting(e.catalog,s,id):LARGE,id));play(s);
    expect(b.refused(s,b.act(s,'restart',id)),state).toBe(true);play(s);
    expect([last(s,at).unpaid,last(s,at).missed],state).toEqual([0,0]);
   }
   expect(finding(e.catalog,s,desk(s,at)),state).toBe(false);
   sign(s,b.act(s,'restart',id));play(s,over?1:2);
   expect(need(s.businesses.cases.find(x=>x.id===id)).status,state).toBe('effective');
   e.load(e.save(s));
  }
 });
});

describe('a corporation that earns',()=>{
 const rich:BankConfig={...bankConfig,community:{...q,platform:{own:1,partner:1},review:1,monitor:1,team:{...q.team,officer:1,analyst:1}}},b=bench(rich),{engine:e,play,sign}=b;
 const earning=(()=>{const s=b.working({...sub,route:{mode:'build',producers:1,platformCents:1,rampMonths:2}},200000000);b.send(s,takes(...ask(s,[{kind:'deposit',amount:100000000,months:36}])));play(s,3);return e.save(s);})();
 const ceiling=(s:GameState)=>need(need(e.businesses(s).cases[0]).entity).distributionCeiling;
 it('may send home what it has earned to the cent, and no more',()=>{
  const s=e.load(earning),most=ceiling(s);
  expect(most).toBe(-Number(child(s).ledger.balances[e.catalog.chart.retainedEarnings]));
  expect(most).toBeGreaterThan(500000);
  expect(b.refused(s,b.fund(s,'distribute',most+1,1))).toBe(true);
  sign(s,b.fund(s,'distribute',most,1));play(s);
  expect(child(s).history.at(-1)?.order).toMatchObject({action:'distribute',amount:most});
  play(e.load(e.save(s)));
 });
 it('lends none of the cash it is to send home in the same month, whichever was signed first',()=>{
  for(const first of ['order','take']){
   const s=e.load(earning),most=ceiling(s),take=b.order(s,takes(...ask(s,[{kind:'deposit',amount:50000000}]))),order=b.fund(s,'distribute',most,1);
   sign(s,first==='take'?take:order);sign(s,first==='take'?order:take);play(s);
   const h=last(s),at=(x:GameState)=>balance(e,child(x).ledger,'1120');
   expect(child(s).history.at(-1)?.order,first).toMatchObject({action:'distribute',amount:most});
   // Its cash of the last close, less the month's bills and the dividend.
   expect(h.evidence.cash).toBe(at(e.load(earning))-child(e.load(earning)).tax.payable-h.cost-most);
   e.load(e.save(s));
  }
 });
 it('settles whatever was signed for beside an exit, a policy without a review or a new holding, whichever was signed first',()=>{
  const most=ceiling(e.load(earning));
  for(const act of ['exit','no review'] as const)for(const [action,amount] of [['capitalize',30000000],['advance',2000000],['distribute',most]] as const)for(const money of [true,false]){
   const s=e.load(earning),order=b.fund(s,action,amount,1),other=act==='exit'?b.act(s,'runoff',1):b.order(s,{policy:{...bounds,review:false}}),label=[act,action,money].join(' ');
   sign(s,money?order:other);
   const both=e.submitDecisions(s,money?other:order).ok;
   // Only capital goes with a policy that is about to suspend the desk; nothing goes with an exit.
   expect(both,label).toBe(act==='no review'&&action==='capitalize');
   play(s);
   if(money||both)expect(child(s).history.at(-1)?.order,label).toMatchObject({action,amount});
   e.load(e.save(s));
  }
 });
 it('whose tax waits may be given any sum, takes nothing home, and starts again once it is paid',()=>{
  // Its cash is taken away by hand, so the checks of these months are left out.
  const loose=createEngine(rich,{checkInvariants:false}),s=e.load(earning),go=()=>loose.advance(s,{target:{months:1},stopOn:[]}),c=e.catalog,status=()=>need(s.businesses.cases[0]).status;
  while(s.meta.monthIndex%3)play(s);
  // What is left, with the month's interest, is ten dollars.
  const h=need(last(s).book[0]),cash=cents(balance(e,child(s).ledger,'1120')-1000+Math.round(h.balance*need(h.rate)/12));
  post(c.chart,child(s).ledger,{period:s.meta.monthIndex,phase:'opex',source:'community.office',lines:[debit(c.roles.surplus,cash),credit('1120',cash)]});
  go();
  const late=()=>taxLate(child(s),s.meta.monthIndex-1);
  if(!late())throw Error('Its tax was paid');
  // Late tax alone is enough to stop the desk, with no bill and no draw waiting.
  expect(finding(c,s,{...desk(s),history:[{...last(s),unpaid:0,missed:0}]})).toBe(true);
  expect([ceiling(s),b.refused(s,b.fund(s,'distribute',1,1)),b.refused(s,b.fund(s,'advance',2000000,1)),b.refused(s,b.act(s,'restart',1))]).toEqual([0,true,true,true]);
  sign(s,b.fund(s,'capitalize',LARGE,1));go();
  expect([child(s).history.at(-1)?.order?.amount,status()]).toEqual([LARGE,'suspended']);
  while(finding(c,s,desk(s))&&s.meta.monthIndex<60)go();
  expect(late()).toBe(0);
  sign(s,b.act(s,'restart',1));go();
  expect(status()).toBe('effective');
 });
 it('takes nothing home in the month its agreement runs out',()=>{
  const s=e.load(earning);
  desk(s).expires=s.meta.monthIndex;
  expect([ceiling(s),b.refused(s,b.fund(s,'distribute',1,1)),b.refused(s,b.fund(s,'advance',2000000,1))]).toEqual([0,true,true]);
 });
});
