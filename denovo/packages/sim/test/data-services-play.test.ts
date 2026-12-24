import {expect,it} from 'vitest';
import type {ServicesPolicy} from '@denovo/config';
import type {GameState} from '../src/index';
import {allocate,unpack} from '../src/businesses/profit';
import {bench,desk,last,lifted,need,paper,terms,with_} from '../bin/data-services';

/** A small generator of the test's own: the games under it draw from their streams. */
const dice=(seed:number)=>()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
const rough=with_({flow:{monthly:3.6},outage:{annual:.6},failure:{annual:.2},late:{monthly:.25},leave:{cause:.4,term:.5,recession:.9},convert:{slip:.3}});
const b=bench(rough),{engine,play}=b;

/** Ten months under random orders, none of them steered away from: each is offered, and taken or refused; every month every invariant, a save and a reload. */
function wander(s:GameState,seed:number,months=10){
 const u=dice(seed),pick=<T>(xs:readonly T[])=>xs[Math.floor(u()*xs.length)] as T;
 let taken=0;
 for(let i=0;i<months&&s.status==='active';i++){
  const month=s.meta.monthIndex,d=s.entityBooks?.dataServices?.at(-1),h=d?.history.at(-1),id=s.businesses.cases.at(-1)?.id??1;
  const policy=():ServicesPolicy=>({mode:pick(['manual','policy','delegated']),people:Math.floor(u()*9),most:Math.floor(u()*12),steps:Math.floor(u()*4)});
  const amount=()=>Math.ceil(u()*10**(4+Math.floor(u()*6)));
  const orders=[
   ()=>engine.submitDecisions(s,{dataServices:{id,month,...(h?.offers.length&&u()<.9?{signs:h.offers.map(paper)}:{}),...(u()<.4?{policy:policy()}:{}),...(u()<.15?{step:true as const}:{}),...(h?.book.clients.length&&u()<.1?{stop:[pick(h.book.clients).client]}:{})}}),
   ()=>engine.submitDecisions(s,{entityOrders:[{id,month,action:pick(['capitalize','commit','advance','distribute'] as const),amount:amount()}]}),
   ()=>engine.submitDecisions(s,{business:{id,month,action:pick(u()<.9?['restart','restart','renew'] as const:['runoff','cancel'] as const)}}),
   ()=>engine.submitDecisions(s,{business:{id,month,action:'offer',askingCents:amount(),share:u()}}),
   ()=>engine.submitDecisions(s,{modes:{staffing:pick(['manual','policy','delegated'] as const)}}),
   ()=>engine.submitDecisions(s,{business:{id:s.businesses.next,month,action:'launch',terms:{...terms,route:u()<.5?terms.route:lifted}}}),
  ];
  for(const o of orders)if(u()<.55&&o().ok)taken++;
  const again=engine.load(engine.save(s));
  play(s);play(again);
  expect(engine.hash(again)).toBe(engine.hash(s));
 }
 return taken;
}
// Six openings, each played to a working desk once.
const opened=new Map<string,ReturnType<typeof engine.save>>();
function working(built:boolean,name:string){
 const key=name+built,kept=opened.get(key)??engine.save(b.working(built?terms:{...terms,route:lifted},undefined,name));
 opened.set(key,kept);
 return engine.load(kept);
}
it.each(Array.from({length:24},(_,k)=>k+11))('holds every invariant through ten months of random orders on a lift-out or a built desk: %i',seed=>{
 const s=working(seed%2===1,'PROC-'+seed%3);
 expect(wander(s,seed)).toBeGreaterThan(5);
 const rows=s.management.history.flatMap(h=>(['revenue','rwa'] as const).map(m=>allocate(unpack(engine.catalog,h),m).reduce((n,r)=>n+r.allocated+r.overhead,0)));
 expect(rows.every(v=>Math.abs(v)<1e-6)).toBe(true);
});
it('plays a long book: five years of clients who come and go, bounded packets and one run of events',()=>{
 const s=b.working();
 s.entityBooks={...need(s.entityBooks)};
 engine.submitDecisions(s,{dataServices:{id:1,month:s.meta.monthIndex,policy:{mode:'delegated',people:4,most:40,steps:6}}});
 for(let i=0;i<60;i++){
  const h=last(s);
  if(h.offers.length)engine.submitDecisions(s,{dataServices:{id:1,month:s.meta.monthIndex,signs:h.offers.map(paper)}});
  if(s.businesses.cases[0]?.status==='suspended')engine.submitDecisions(s,{business:{id:1,month:s.meta.monthIndex,action:'restart'}});
  play(s);
 }
 const d=desk(s);
 expect(d.history.some(h=>h.news.some(n=>n.cause==='failure'))).toBe(true);
 const packet=engine.loadForecast(engine.forecastPacket(s));
 expect(desk(packet).history.length).toBeLessThan(d.history.length);
 expect(engine.forecast(packet,{months:6})).toEqual(engine.forecast(s,{months:6}));
 const t=engine.load(engine.save(s));play(s,2);play(t,2);
 expect(engine.hash(t)).toBe(engine.hash(s));
});
