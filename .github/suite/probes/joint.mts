/** joint.mts DENOVO pairs PART OF | random SEED MONTHS : one holding company with a processor, a title company, an insurer and a community development corporation. */
import {pairs,random} from './probe.mts';
import {args,at,D,month,orders,tally} from './kit.mts';
const [what='pairs',one='0',two='1']=args,t=await at('bin/title-company.ts'),i=await at('bin/insurer.ts'),m=await at('bin/community.ts'),{exposure}=await at('src/businesses/powers.ts');
const b=t.busyBench(),{engine:e,play,sign}=b,LINES=[i.terms,t.sells,m.company,D.terms],bat=(s:any,...xs:any[])=>({entityOrders:xs.map(([id,action,amount])=>({id,month:month(s),action,amount}))});
function group(capital:number[]){
 const s=b.opening(true);for(const x of LINES)sign(s,b.launch(s,x));
 for(let k=0;s.businesses.cases.some((c:any)=>c.status!=='effective');k++){if(k>30)throw Error('Never effective');play(s);for(const c of s.businesses.cases)if(c.status==='expired')sign(s,b.act(s,'renew',c.id));}
 sign(s,bat(s,...capital.map((n,k)=>[k+1,'capitalize',n])));play(s);
 if(s.entityBooks?.children.length!==LINES.length)throw Error(s.businesses.events.at(-1).message);
 sign(s,bat(s,...LINES.map((x,k)=>[k+1,'commit',exposure(x.route as any)])));play(s,5);sign(s,{modes:{staffing:'manual'}});
 return s;
}
const mine=orders(e,4),O:any={
 ...Object.fromEntries(['runoff','restart','cap','capDue','advance','home','sign','step','stop','hand','rule'].map(k=>['p_'+k,mine[k]])),
 titleOut:(s:any)=>b.act(s,'runoff',2),cdcOut:(s:any)=>b.act(s,'runoff',3),insOut:(s:any)=>b.act(s,'runoff',1),titleBack:(s:any)=>b.act(s,'restart',2),
 capAll:(s:any)=>bat(s,[1,'capitalize',2e7],[2,'capitalize',2e7],[3,'capitalize',2e7],[4,'capitalize',2e7]),advAll:(s:any)=>bat(s,[2,'advance',1e6],[3,'advance',1e6],[4,'advance',1e6]),
 home:(s:any)=>bat(s,...e.businesses(s).cases.filter((c:any)=>c.entity&&c.entity.distributionCeiling>0).map((c:any)=>[c.id,'distribute',c.entity.distributionCeiling])),policy:()=>({modes:{staffing:'policy'}}),freeze:()=>({staffing:{hiringFreeze:true}}),
};
const capital=[6e8,6e7,1e8,26e7];
if(what==='pairs'){
 const s=group(capital),saves:Record<string,Uint8Array>={working:e.save(s)};
 play(s,8);saves.short=e.save(s);sign(s,O.titleOut(s));sign(s,mine.runoff!(s));play(s);saves.leaving=e.save(s);
 const bad=pairs(b,saves,O,Number(one),Number(two));process.exit(bad.length?1:0);
}
process.exit(random(b,group(capital),O,{seed:Number(one),months:Number(two),chance:.2,after:(s:any)=>tally(b,s)})?0:1);
