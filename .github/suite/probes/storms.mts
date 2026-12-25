// storms.mts TREE ROUTE FROM TO: one storm in every month from the first policy to month 60, by ROUTE: under the retention, inside the cover, over its limit; the reinsurer slow or failing the month after; the company at work or winding down since three months before. Build and Lift-out have their first customers in month 34. Invariants on, every month saved and loaded, played on for a year or to its end. A run that places no storm is BAD.
import './storm-hook.mts';
const [,,tree,route='build',from=route==='partner'?'25':'34',to='60']=process.argv,R=tree+'/packages/sim/',{bankConfig}=await import(tree+'/packages/config/src/index.ts');
const {marketBench}=await import(R+'bin/insurer-market.ts'),{terms,partner,liftout,desk,last,child,line}=await import(R+'bin/insurer.ts');
const M=1e8,config=structuredClone(bankConfig) as any,b=marketBench(config) as any,{engine}=b,q=config.insurer,odds=q.cover.reinsurers.map((x:any)=>x.default),mo=(s:any)=>s.meta.monthIndex;
/** What a reinsurer's failure in a month comes to: certain, or never. */
const fail=(yes:boolean)=>q.cover.reinsurers.forEach((x:any)=>{x.default=yes?12:0;});fail(false);void odds;
const calm=(s:any)=>{s.compliance.strength.fill(.95);s.supervision.ratings.fill(1);s.supervision.nextExam=900;s.supervision.reportDue=-1;s.cra.ratings[0]=1;};
const G=globalThis as any,bad:string[]=[],seen:Record<string,number>={},hit=(k:string)=>{seen[k]=(seen[k]??0)+1;};let games=0;
/** Cover is signed again in the very month the last is over, at work or winding down. */
const insure=(s:any)=>{const c=desk(s).cover;if(desk(s).seized===undefined&&(!c||mo(s)>=c.from+12)){const o=engine.insurerCover(s,1,{retention:.3*M,limit:60*M})[0];if(o)engine.submitDecisions(s,{insurer:{id:1,month:mo(s),cover:o}});}};
/** Its reopening and its cover are seen to each month, as a careful owner would. */
const tend=(s:any)=>{calm(s);if(desk(s).exit!==undefined||desk(s).seized!==undefined)return;if(line(s,1).status==='suspended')engine.submitDecisions(s,b.act(s,'restart',1)); insure(s);};
const s=b.writer({...terms,route:{build:terms.route,liftout,partner}[route]},750_000_000,{premium:30*M,price:'premium'},{mode:'manual'}),saves=new Map<number,Uint8Array>();G.STORMS={};
while(mo(s)<=Number(to)){saves.set(mo(s),engine.save(s));tend(s);b.play(s);}
for(let m=Math.max(Number(from),...[...saves.keys()].slice(0,1));m<=Number(to);m++)for(const end of [false,true])for(const [size,cost] of [['under the retention',.25],['inside the cover',58],['over its limit',75]] as const)for(const failing of [false,true]){
 if(failing&&cost<1)continue;
 const label=`${route} ${m} ${size} ${failing?'failing':'slow'} ${end?'winding down':'at work'}`,at=end?m-3:m;if(!saves.has(at))continue;
 const x=engine.load(saves.get(at)!);G.STORMS={};fail(false);
 try{
  if(end){calm(x);if(!engine.submitDecisions(x,b.act(x,'runoff',1)).ok)continue;}
  while(mo(x)<m){calm(x);insure(x);b.play(x);}insure(x);
  // No storm costs more than the buildings it stands for.
  const base=last(x).work?.base??0;if(!base)continue;
  const n=Math.floor(Math.min(cost*M,.8*base*q.policies.mix.property*q.catastrophe.values*q.catastrophe.insured));G.STORMS={[m]:[[n,n]]};games++;
  for(let i=0;i<14&&desk(x).completed===undefined;i++){
   calm(x);
   fail(failing&&i===1);b.play(x);fail(false);engine.load(engine.save(x));
   const h=last(x),c=child(x),row=c.history.at(-1),cash=b.balance(c.ledger,'1120');
   if(cash<0)throw Error('cash under nothing');
   if(row.late&&line(x,1).status==='effective'&&mo(x)-1>m&&c.history.at(-2)?.late)throw Error('open with its tax overdue');
   for(const [k,yes] of [['months',true],['tax waits',row.late],['bill unpaid',h.unpaid],['claims late',h.work?.late],['cover or refunds owed',h.work?.short],['a refund with the hand-over',h.estate!==undefined&&c.history.at(-2)?.tax.receivable],['taken over',desk(x).seized===h.month],['a reinsurer fails',h.work?.cession?.failed],['ended',desk(x).completed!==undefined]] as const)if(yes)hit(k);
  }
 }catch(e:any){bad.push(label+' month '+mo(x)+': '+String(e.message).replace(/\s+/g,' ').slice(0,260));}
}
if(!games)bad.push('no storm was placed');
console.log('STORMS',route,from+'-'+to,'games',games,JSON.stringify(seen),'bad',bad.length);for(const x of bad)console.log('BAD',x);
process.exit(0);
