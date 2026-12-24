// months.mts TREE ROUTE K PART PARTS [SECONDS]: (it starts no new game after SECONDS) every pair of an insurer's endings and changes of state, in the same month and a month apart. A game is played through a shore's storms; then, for each thing that happened in it, the same storms are played again with one more thing signed or befallen so that it lands the month before, the same month and the month after. Invariants are on, and a month in which something stands or changes is saved and loaded, and one in five of the others. At the end: which pairs were met, how far apart.
import {setUp} from './bench.mts';
const [,,tree,route='build',from='1',part='0',parts='1',limit='600']=process.argv,X=await setUp(tree!),R=tree+'/packages/sim/',{bankConfig}=await import(tree+'/packages/config/src/index.ts');
const {marketBench,stormAssets}=await import(R+'bin/insurer-market.ts'),{desk,line}=X,{statutoryAt}=await import(R+'src/businesses/insurer-capital.ts'),{shortfall}=await import(R+'src/businesses/insurer.ts');
const NAMES=['bill','bill met','late','late met','under minimum','seized','winding down','nobody covered','last claim','notice','ended','handed over','cover signed','cover over','reinsurer fails','agency gone','standing lost'] as const;
const met=new Map<string,number>(),bad:string[]=[];let games=0,months=0,skipped=0;
let turnNo=0;const k=Number(from);{
 const q=bankConfig.insurer,config=k%2?bankConfig:{...bankConfig,insurer:{...q,cover:{...q.cover,reinsurers:q.cover.reinsurers.map((x:any,i:number)=>({...x,default:([6,4,3][i] as number)/(k%4===2?1:4)}))}}};
 const b=marketBench(config,stormAssets(.3+.05*(k%14),.03+.008*(k%9))) as any,{engine}=b,c=engine.catalog,mo=(s:any)=>s.meta.monthIndex;
 const step=(s:any,cra=1)=>{X.fine(s,cra);b.play(s);const d=desk(s),h=d.history,[p,l]=h.slice(-2);if(months++%5===0||d.completed!==undefined||d.exit===mo(s)-1||d.seized!==undefined||l?.unpaid||l?.work?.late||p?.unpaid||!!p?.work?.force!==!!l?.work?.force||!!p?.work?.cession?.cover!==!!l?.work?.cession?.cover)engine.load(engine.save(s));};
 const say=(s:any,o:any)=>{try{return engine.submitDecisions(s,o).ok;}catch(e:any){throw Error('at the order: '+e.message);}};
 const sign12=(s:any)=>[80e8,40e8,20e8,8e8].some(limit=>{const o=engine.insurerCover(s,1,{retention:1e8,limit})[k%3];return !!o&&say(s,{insurer:{id:1,month:mo(s),cover:o}});});
 /** What happened in each month, from its closes and the group's. */
 const seen=(s:any,standing:number[])=>{const d=desk(s),at:[string,number][]=[],on=(n:string,m:number|undefined)=>{if(m!==undefined)at.push([n,m]);};
  const owed=(h:any)=>!!h?.work&&(h.work.force>0||h.work.reserves.some(Boolean)||h.work.due>0);
  d.history.forEach((h:any,i:number)=>{const p=d.history[i-1],w=h.work,v=p?.work,under=(m:number)=>{const x=statutoryAt(c,s.entityBooks,1,m);return !!x&&x.surplus<x.required;};
   if(h.unpaid&&!p?.unpaid)on('bill',h.month);if(!h.unpaid&&p?.unpaid)on('bill met',h.month);if(w?.late&&!v?.late)on('late',h.month);if(!w?.late&&v?.late)on('late met',h.month);
   if(p&&under(h.month)&&!under(p.month))on('under minimum',h.month);if(v?.force&&!w?.force)on('nobody covered',h.month);if(owed(p)&&!owed(h)&&h.estate===undefined)on('last claim',h.month);
   if(d.exit!==undefined&&h.month>=d.exit&&h.cost&&p&&!owed(p))on('notice',h.month);if(w?.cession?.cover&&(!v?.cession?.cover||w.cession.cover.from===h.month))on('cover signed',h.month);if(!w?.cession?.cover&&v?.cession?.cover)on('cover over',h.month);
   if(w?.cession?.failed)on('reinsurer fails',h.month);if(!w?.appointment&&v?.appointment)on('agency gone',h.month);if(h.estate!==undefined)on('handed over',h.month);});
  on('seized',d.seized);on('winding down',d.exit);if(d.seized===undefined)on('ended',d.completed);for(const m of standing)on('standing lost',m);
  for(let i=0;i<at.length;i++)for(let j=0;j<at.length;j++){const [x,m]=at[i]!,[y,n]=at[j]!;if(i!==j&&(m-n===-1||m===n&&NAMES.indexOf(x as any)<NAMES.indexOf(y as any)))met.set(x+(m===n?' = ':' < ')+y,(met.get(x+(m===n?' = ':' < ')+y)??0)+1);}
  return at;};
 /** On to its end, or three years. `cra` gives the months its owner is without its standing. */
 const finish=(s:any,label:string,lost:(m:number)=>boolean,before:Map<number,Uint8Array>|null,then?:(s:any)=>void)=>{
  const standing:number[]=[];games++;
  try{const until=mo(s)+(before?46:16);for(;mo(s)<until&&desk(s).completed===undefined;){if(before)before.set(mo(s),engine.save(s));then?.(s);if(process.env['ONLY']&&!before)console.log(mo(s),JSON.stringify({...desk(s),book:undefined,history:desk(s).history.slice(-1)}).slice(0,300));const was=s.organization.restrictedSince,m=mo(s);step(s,lost(m)?3:1);if(was===null&&s.organization.restrictedSince!==null)standing.push(m);}
   if(desk(s).completed!==undefined){step(s);step(s);}
   return seen(s,standing);}
  catch(e:any){bad.push(`${route} ${k} ${label}: month ${mo(s)} exit ${desk(s).exit} seized ${desk(s).seized}: ${String(e.message).replace(/\s+/g,' ').slice(0,4000)}`);return [];}};
 for(const more of [2e8,7e8]){
  let s:any;try{s=b.open({...X.terms,route:X.routes[route]},8e8);b.sign(s,b.bounds(s,{premium:(more>5e8?30:8)*1e8},{mode:'manual',...(k%3?{}:{invest:{share:.7,other:.3,months:18}})}));b.sign(s,b.fund(s,'capitalize',more));step(s);
   if(k%2)b.withAgency(s);if(k%2)say(s,b.appoint(s,.5));step(s);if(more>5e8)sign12(s);step(s);}catch(e:any){skipped++;console.log('SKIPPED',more,String(e.message).slice(0,120));continue;}
  if(desk(s).completed!==undefined||desk(s).seized!==undefined&&more<5e8&&k%4){skipped++;continue;}
  const saves=new Map<number,Uint8Array>(),base=finish(s,'base '+more,()=>false,saves);
  // The same with an end signed early, whose own events are then crowded in the same way.
  const early=[...saves.keys()][Math.min(3+k%5,saves.size-1)]!,saves2=new Map<number,Uint8Array>(),t=engine.load(saves.get(early)),ending=finish(t,'winding down from '+early,()=>false,saves2,x=>{if(mo(x)===early)say(x,b.act(x,'runoff',1));});
  const befall:Record<string,(x:any)=>void>={end:x=>{say(x,b.act(x,'runoff',1));},part:x=>{const n=shortfall(c,x,1,mo(x));if(n)say(x,b.fund(x,'capitalize',Math.max(1,Math.floor(n/3)),1));},whole:x=>{const n=shortfall(c,x,1,mo(x));if(n)say(x,b.fund(x,'capitalize',n,1));},
   cover:x=>{sign12(x);},agency:x=>{if(x.entityBooks?.services?.desks.some((d:any)=>d.pool==='insurance'))say(x,b.appoint(x,0));},agencyEnds:x=>{const a=x.entityBooks?.services?.desks.find((d:any)=>d.pool==='insurance');if(a)say(x,b.act(x,'runoff',a.id));},'':()=>{}};
  for(const [name,store,events] of [['open',saves,base],['ending',saves2,ending]] as const){
   const when=[...new Set(events.filter(([n])=>!['cover signed','agency gone'].includes(n)).map(([,m])=>m))].sort((x,y)=>x-y),done=new Set<string>();
   for(const m of when)for(const act of Object.keys(befall))for(const off of act==='cover'?[-13,-12,-11,0]:[-1,0,1]){
    const at=m+off,only=process.env['ONLY'];if(only&&only!==`${more} ${name} ${act||'standing'} in ${at}`)continue;if(done.has(act+at)||!store.has(at)||name==='ending'&&act==='end')continue;done.add(act+at);
    if(turnNo++%Number(parts)===Number(part)&&performance.now()<1000*Number(limit))finish(engine.load(store.get(at)),`${more} ${name} ${act||'standing'} in ${at}`,x=>act===''&&(x===at||x===at+1),null,x=>{if(mo(x)===at)befall[act]!(x);});}
  }
 }
}
const no:string[]=[];for(const [i,x] of NAMES.entries())for(const [j,y] of NAMES.entries()){if(i!==j&&!met.has(x+' < '+y))no.push(x+' < '+y);if(i<j&&!met.has(x+' = '+y))no.push(x+' = '+y);}
console.log('MONTHS',route,from,'part',part+'/'+parts,'games',games,'months',months,'skipped',skipped,'pairs met',met.size,'bad',bad.length);
for(const x of new Set(bad))console.log('BAD',x);
if(process.env['TABLE'])console.log('MET',JSON.stringify(Object.fromEntries(met)));
process.exit(0);
