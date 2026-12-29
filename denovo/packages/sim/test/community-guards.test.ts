import {describe,expect,it} from 'vitest';
import {bankConfig,type BankConfig} from '@denovo/config';
import {createEngine,type GameState} from '../src/index';
import {credit,debit,post} from '../src/accounting/ledger';
import {netAssets} from '../src/bank/measures';
import {taxLate,taxMoved} from '../src/businesses/books';
import {bookCommunity,clearCommunity,costCommunity,lockCommunity,overWelfareLimit,settleCommunity,wanting,welfareCap,welfareCount} from '../src/businesses/community';
import {cents} from '../src/core/money';
import {ask,balance,bench,child,company,desk,last,limits,need,sub,takes,terms} from '../bin/community';

const q=bankConfig.community,plain=bench();
const saved=(make:()=>GameState,b=plain)=>{let bytes:Uint8Array|undefined;return ()=>b.engine.load(bytes??=b.engine.save(make()));};

describe('what stops a new holding because of the bank’s own state',()=>{
 /** The bank must hold this total capital against its weighted assets to be well capitalized. */
 const lineAt=(total:number):BankConfig=>({...bankConfig,capital:{...bankConfig.capital,pca:bankConfig.capital.pca.map(x=>x.category==='wellCapitalized'?{...x,total}:x)}});
 for(const [name,start] of [['the bank’s desk',saved(()=>plain.working(terms))],['the bank’s corporation',saved(()=>plain.working(sub,250000000))]] as const){
  const loan=(s:GameState,b=plain)=>{b.sign(s,b.order(s,takes(...ask(s,[{amount:100000000}]))));b.play(s);return last(s);};
  const none={lent:0,book:[]},ratio=()=>need(start().bank.capital).totalRatio;
  it(name+': nothing in the way, the loan is made',()=>{
   expect(loan(start())).toMatchObject({evidence:{reason:''},failed:'',lent:100000000});
  });
  it(name+': capital short before the order stops it at the lock',()=>{
   const h=loan(start(),bench(lineAt(ratio()+.0001)));
   expect(h).toMatchObject({evidence:{reason:'Pre-action capital or supervision'},deals:[],refusals:[{reason:'Pre-action capital or supervision'}],...none});
  });
  it(name+': capital that would fall short once the loan is funded stops it as it settles',()=>{
   const h=loan(start(),bench(lineAt(ratio()-.0001)));
   expect(h).toMatchObject({evidence:{reason:''},deals:[{amount:100000000}],failed:'Funded capital restriction',means:{stands:false},...none});
  });
  it(name+': a run on the bank stops it at the lock',()=>{
   // A score at which a run is certain: it begins as the month opens.
   const s=start();
   s.runs.player.score=bankConfig.runs.score.certain+1;
   const h=loan(s);
   expect(s.runs.player.fledInRun).toBeGreaterThan(0);
   expect(h).toMatchObject({evidence:{reason:'Funding interruption'},deals:[],refusals:[{reason:'Funding interruption'}],...none});
  });
  it(name+': a supervisory hold on growth stops it at the lock',()=>{
   const s=start();
   s.enforcement.held=1;
   expect(loan(s)).toMatchObject({evidence:{reason:'Supervisory hold'},deals:[],refusals:[{reason:'Supervisory hold'}],...none});
  });
 }
});

describe('money for bills in a month in which something new is taken on',()=>{
 // Shipped rules with lots down to a cent, so that the limit can be filled to it.
 const lots=[1e8,1e7,1e6,1e5,1e4,1e3,100,10,1].flatMap(n=>n===1e8?[n]:[5*n,2*n,n]);
 const b=bench({...bankConfig,community:{...q,unit:1,deposit:{...q.deposit,sizes:[...lots].reverse()},flow:{...q.flow,draws:60},team:{...q.team,closes:60,span:200}}}),{engine:e,play,sign}=b;
 /** The bank's own desk, and a corporation of the bank with its first bill unpaid. */
 const start=saved(()=>{
  const s=b.open({...sub,route:{mode:'build',producers:1,platformCents:10000000,rampMonths:2}},44000000,b.open(terms,0,b.opening(false,'OWNER-0')));
  play(s);while(!last(s,1).unpaid)play(s);
  return s;
 },b);
 const fresh=()=>{const s=start();ask(s,[],0);ask(s,[],1);return s;};
 const fill=(s:GameState,to:number,housing=false)=>{
  const xs:{kind:'deposit'|'lihtc';amount:number;months?:number}[]=housing?[{kind:'lihtc',amount:50000000}]:[];
  let left=to-(housing?50000000:0);
  for(const amount of lots)while(left>=amount){xs.push({kind:'deposit',amount,months:36});left-=amount;}
  return ask(s,xs,0);
 };
 const measure=()=>{
  const s=fresh(),id=desk(s,1).id,lacks=wanting(e.catalog,s,id),{room,cap}=limits(b,s),worth=netAssets(e.catalog,child(s,1).ledger.balances);
  // What the money adds to the count: the corporation holds nothing itself, and counts at what it is worth.
  return {id,lacks,room,cap,adds:Math.max(0,worth+lacks)-Math.max(0,worth)};
 };
 const order=(s:GameState)=>child(s,1).history.at(-1)?.order;
 for(const housing of [false,true])it('counts like any other: the two together reach the limit and not a cent more, whichever is signed first'+(housing?', a housing fund among them':''),()=>{
  const {id,lacks,room,cap,adds}=measure();
  expect(adds).toBeGreaterThan(2000000);
  for(const over of [0,1])for(const first of ['money','holding']){
   const s=fresh(),money=b.fund(s,'capitalize',lacks,id),holding=b.order(s,takes(...fill(s,room-adds+over,housing)),0),label=first+' '+String(over);
   sign(s,first==='money'?money:holding);
   expect(e.submitDecisions(s,first==='money'?holding:money).ok,label).toBe(!over);
   play(s);
   const settled=order(s)?.amount??0,taken=last(s,0).deals.reduce((n,x)=>n+x.amount,0);
   expect([last(s,0).failed,settled,taken],label).toEqual(['',!over||first==='money'?lacks:0,!over||first==='holding'?room-adds+over:0]);
   ask(s,[],0);ask(s,[],1);
   // A month on, by the books: what the bank holds, and what its corporation is worth.
   const count=limits(b,s).count;
   expect(count,label).toBe(last(s,0).stock+last(s,0).book.reduce((n,x)=>n+x.amount-x.funded,0)+Math.max(0,netAssets(e.catalog,child(s,1).ledger.balances)));
   expect(count,label).toBeLessThanOrEqual(cap);
   expect(e.hash(e.load(e.save(s))),label).toBe(e.hash(s));
  }
 });
 it('counts the same as it is signed, at the lock and once the holding has settled',()=>{
  const {id,lacks,room,cap,adds}=measure(),s=fresh(),c=e.catalog,count=()=>welfareCount(c,s).total;
  sign(s,b.order(s,takes(...fill(s,room-adds)),0));sign(s,b.fund(s,'capitalize',lacks,id));
  expect(count()).toBe(cap);
  lockCommunity(c,s);
  expect([count(),overWelfareLimit(c,s,need(s.entityBooks).pending)]).toEqual([cap,false]);
  clearCommunity(c,s,null);bookCommunity(c,s);costCommunity(c,s);settleCommunity(c,s,null,'subsidiary');settleCommunity(c,s,null,'bank');
  expect(last(s,0)).toMatchObject({month:s.meta.monthIndex,failed:''});
  expect(count()).toBe(cap);
 });
 it('does not count in a month with nothing new, though the limit is full',()=>{
  const s=fresh(),{room,id}=measure();
  sign(s,b.order(s,takes(...fill(s,room)),0));play(s);
  ask(s,[],0);ask(s,[],1);
  const lacks=wanting(e.catalog,s,id);
  expect(lacks).toBeGreaterThan(limits(b,s).room);
  sign(s,b.fund(s,'capitalize',lacks,id));play(s);
  expect(order(s)).toMatchObject({action:'capitalize',amount:lacks});
  e.load(e.save(s));
 });
 for(const mode of ['policy','delegated'] as const)it('comes before what '+(mode==='policy'?'a policy':'a department head')+' would take, which has only the room it leaves',()=>{
  const {id,lacks,room,cap,adds}=measure(),s=fresh();
  sign(s,b.order(s,{policy:{mode,review:true,total:1000000000,each:250000000,spread:0,loans:true,deposits:true}},0));play(s);
  // The month before took nothing: nothing was on offer.
  expect(last(s,0)).toMatchObject({policy:{mode},deals:[]});
  const now=wanting(e.catalog,s,id),left=limits(b,s).room;
  fill(s,room);
  sign(s,b.fund(s,'capitalize',now,id));play(s);
  expect(order(s),s.businesses.events.at(-1)?.message).toMatchObject({action:'capitalize',amount:now});
  const h=last(s,0),taken=h.deals.reduce((n,x)=>n+x.amount,0);
  expect(h).toMatchObject({failed:''});
  expect(taken).toBeGreaterThan(0);
  expect(taken).toBeLessThan(left);
  expect(h.evidence.room).toBeLessThan(left);
  expect(h.refusals.length).toBeGreaterThan(0);
  ask(s,[],0);ask(s,[],1);
  expect(limits(b,s).count).toBeLessThanOrEqual(cap);
  expect([lacks>0,adds>0]).toEqual([true,true]);
 });
 it('is not made to count by what a corporation of the holding company takes on, and is by the bank’s',()=>{
  // Three owners: the bank, its corporation with a bill to pay, and the holding company's corporation.
  const p=plain,s=p.open(terms,0,p.open(company,250000000,p.open(sub,48000000,p.opening(true))));
  p.play(s);
  while(!last(s,0).unpaid)p.play(s);
  for(const i of [0,1,2])ask(s,[],i);
  const c=p.engine.catalog,id=desk(s,0).id,lacks=wanting(c,s,id),bytes=p.engine.save(s);
  for(const [i,ok] of [[1,true],[2,false]] as const){
   const x=p.engine.load(bytes),capital=need(x.bank.capital as {totalCapital:number}|null);
   // The bank's limit is what its corporation is worth and the loan: nothing is left for the bill.
   sign(x,p.order(x,takes(...ask(x,[{amount:25000000}],i)),i));
   const count=limits(p,x).count;
   capital.totalCapital=Math.ceil(count/q.limit);
   expect(welfareCap(c,capital.totalCapital)).toBe(count);
   expect(p.refused(x,p.fund(x,'capitalize',lacks,id))).toBe(!ok);
  }
 });
});

describe('the tax record of a corporation',()=>{
 const rich=(deposit:Partial<typeof q.deposit>={}):BankConfig=>({...bankConfig,community:{...q,deposit:{...q.deposit,...deposit},platform:{own:1,partner:1},review:1,monitor:1,team:{...q.team,officer:1,analyst:1}}});
 const earning=(b:ReturnType<typeof bench>,seed?:string)=>{const s=b.working({...sub,route:{mode:'build',producers:1,platformCents:1,rampMonths:2}},200000000,b.opening(false,seed));b.send(s,takes(...ask(s,[{kind:'deposit',amount:100000000,months:36}])));return s;};
 it('is refused on load where what is unpaid or due back is not what the last return left',()=>{
  const b=bench(rich()),e=b.engine,s=earning(b);
  b.play(s,4);while(s.meta.monthIndex%3||!child(s).tax.payable)b.play(s);
  const bytes=e.save(s),code=(change:(x:ReturnType<typeof child>)=>void)=>{const y=e.load(bytes);change(child(y));try{e.load(e.save(y));}catch(error){return String((error as {code?:string}).code??error);}return '';};
  const filed=(x:ReturnType<typeof child>)=>need(x.history.at(-1)).tax;
  expect(code(()=>{})).toBe('');
  const changes:Record<string,(x:ReturnType<typeof child>)=>void>={
   'federal none':x=>{filed(x).federal.unpaid=0;},'both none':x=>{filed(x).federal.unpaid=0;filed(x).state.unpaid=0;},'a cent more':x=>{filed(x).federal.unpaid+=1;},'state':x=>{filed(x).state.unpaid-=1;},
   'refund':x=>{x.tax.refundDue+=1;},'book, federal':x=>{x.tax.federalUnpaid-=1;},'book, state':x=>{x.tax.stateUnpaid+=1;},'moved between them':x=>{x.tax.stateUnpaid+=5;x.tax.federalUnpaid-=5;}};
  for(const [name,change] of Object.entries(changes))expect(code(change),name).toBe('corrupt');
 });
 it('is never refused where the engine wrote it: at a year’s end, in a loss year, with a refund due, after a close, and in a forecast packet',()=>{
  const b=bench(rich({failure:.7})),e=b.engine,s=earning(b,'R0'),seen={yearEnd:0,loss:0,refund:0,closed:0};
  const month=()=>{
   b.play(s);
   const x=child(s),row=need(x.history.at(-1));
   if(s.meta.monthIndex%12===6)seen.yearEnd+=1;
   if(row.tax.federal.loss>0)seen.loss+=1;
   if(x.tax.refundDue>0||row.tax.receivable>0)seen.refund+=1;
   if(desk(s).completed!==undefined)seen.closed+=1;
   expect(e.hash(e.load(e.save(s)))).toBe(e.hash(s));
   if(s.meta.monthIndex%4===0)e.loadForecast(e.forecastPacket(s));
  };
  for(let i=0;i<20;i++)month();
  b.sign(s,b.act(s,'runoff'));
  for(let i=0;i<50&&seen.closed<8;i++)month();
  expect(Object.entries(seen).filter(([,n])=>!n)).toEqual([]);
 });
 it('is as the return left it while tax waits past its date',()=>{
  const b=bench(rich()),e=b.engine,s=earning(b),loose=createEngine(rich(),{checkInvariants:false});
  b.play(s,4);while(s.meta.monthIndex%3)b.play(s);
  // Its cash is taken away by hand but for ten dollars.
  const h=need(last(s).book[0]),out=cents(balance(e,child(s).ledger,'1120')-1000+Math.round(h.balance*need(h.rate)/12));
  post(e.catalog.chart,child(s).ledger,{period:s.meta.monthIndex,phase:'opex',source:'community.office',lines:[debit(e.catalog.roles.surplus,out),credit('1120',out)]});
  loose.advance(s,{target:{months:1},stopOn:[]});
  expect(taxLate(child(s),s.meta.monthIndex-1)).toBeGreaterThan(0);
  expect(taxMoved(child(s),false)).toBe(false);
 });
});
