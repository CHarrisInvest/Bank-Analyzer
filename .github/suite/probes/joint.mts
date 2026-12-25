/** joint.mts DENOVO pairs PART OF | random SEED MONTHS : one group with an insurer, a title company, two community development corporations and an agency at work. Every order alone and beside every other, from at work, short of cash and leaving; or seeded play with every statement and both ways of sharing costs read each month. */
import {pairs,random} from './probe.mts';
import {resolve} from 'node:path';
const P=resolve(process.argv[2]??'.')+'/packages/sim/',what=process.argv[3]??'pairs',one=Number(process.argv[4]??0),two=Number(process.argv[5]??1);
const t=await import(P+'bin/title-company.ts'),i=await import(P+'bin/insurer.ts'),m=await import(P+'bin/community.ts'),a=await import(P+'bin/agency.ts'),w=await import(P+'bin/wealth.ts');
const {exposure}=await import(P+'src/businesses/powers.ts'),{wanting}=await import(P+'src/businesses/community.ts'),{dueOf}=await import(P+'src/businesses/title-company.ts'),{shortfall}=await import(P+'src/businesses/insurer.ts');
const b=t.busyBench(),{engine:e,play,sign}=b,LINES=[i.terms,t.sells,m.company,m.sub,{line:'agency',agency:a.mandate,route:{...w.team,producers:1}}];
const mo=(s:any)=>s.meta.monthIndex;
const bat=(s:any,...xs:any[])=>({entityOrders:xs.map(([id,action,amount])=>({id,month:mo(s),action,amount}))});
function group(capital:number[]){
 const s=b.opening(true);for(const x of LINES)sign(s,b.launch(s,x));
 for(let k=0;s.businesses.cases.some((c:any)=>c.status!=='effective');k++){if(k>25)throw Error('Never effective');play(s);for(const c of s.businesses.cases)if(c.status==='expired')sign(s,b.act(s,'renew',c.id));}
 sign(s,bat(s,...capital.map((n,k)=>[k+1,'capitalize',n])));play(s);sign(s,bat(s,...LINES.map((x,k)=>[k+1,'commit',exposure(x.route as any)])));play(s,5);sign(s,{modes:{staffing:'manual'}});return s;
}
const plenty=[8e8,6e7,25e7,15e7,5e7];
const com=(s:any,k:number,o:any)=>({community:{id:s.entityBooks.communities[k].id,month:mo(s),...o}});
const O:any={
 titleOut:(s:any)=>b.act(s,'runoff',2),cdcOut:(s:any)=>b.act(s,'runoff',3),subOut:(s:any)=>b.act(s,'runoff',4),insOut:(s:any)=>b.act(s,'runoff',1),agOut:(s:any)=>b.act(s,'runoff',5),
 titleBack:(s:any)=>b.act(s,'restart',2),cdcBack:(s:any)=>b.act(s,'restart',3),subBack:(s:any)=>b.act(s,'restart',4),insBack:(s:any)=>b.act(s,'restart',1),
 titleConv:(s:any)=>b.convert(s,2),cdcConv:(s:any)=>b.convert(s,3),
 titlePol:(s:any)=>({titleCompany:{id:2,month:mo(s),policy:{...s.entityBooks.titleCompanies[0].policy,closers:1,price:'premium'}}}),
 take:(s:any)=>{const xs=s.entityBooks.communities[0].history.at(-1)?.offers??[];return com(s,0,m.takes(...xs.slice(0,1)));},
 takeSub:(s:any)=>{const xs=s.entityBooks.communities[1].history.at(-1)?.offers??[];return com(s,1,m.takes(...xs.slice(0,1)));},
 bounds:(s:any)=>com(s,0,{policy:{...m.bounds,mode:s.settings.modes.staffing}}),
 capAll:(s:any)=>bat(s,[1,'capitalize',5e7],[2,'capitalize',2e7],[3,'capitalize',2e7],[4,'capitalize',2e7],[5,'capitalize',1e7]),
 advAll:(s:any)=>bat(s,[2,'advance',1e6],[3,'advance',1e6],[5,'advance',1e6]),
 advSub:(s:any)=>bat(s,[2,'advance',1e6],[4,'advance',1e6]),
 mixed:(s:any)=>bat(s,[2,'advance',1e6],[3,'distribute',1e4],[1,'capitalize',1e7]),
 support:(s:any)=>bat(s,...[[1,shortfall(e.catalog,s,1,mo(s))],[2,dueOf(s,2,mo(s))],[3,wanting(e.catalog,s,3)],[4,wanting(e.catalog,s,4)]].filter(x=>x[1]).map(x=>[x[0],'capitalize',x[1]])),
 home:(s:any)=>bat(s,...e.businesses(s).cases.filter((c:any)=>c.entity&&c.entity.distributionCeiling>0).map((c:any)=>[c.id,'distribute',c.entity.distributionCeiling])),
 titleBlind:(s:any)=>({titleCompany:{id:2,month:mo(s),policy:{...s.entityBooks.titleCompanies[0].policy,review:false}}}),cdcBlind:(s:any)=>com(s,0,{policy:{...s.entityBooks.communities[0].policy,review:false}}),
 policy:()=>({modes:{staffing:'policy'}}),freeze:()=>({staffing:{hiringFreeze:true}}),
};
if(what==='pairs'){
 const s=group(plenty),starts:Record<string,Uint8Array>={working:e.save(s)};
 sign(s,O.titleOut(s));sign(s,O.cdcOut(s));play(s);starts.leaving=e.save(s);
 const poor=group([58e7,82e5,46e6,4e7,5e7]);sign(poor,com(poor,0,m.takes(...m.ask(poor,[{amount:25e6,draws:4}]))));
 for(let k=0;poor.businesses.cases.slice(0,3).some((c:any)=>c.status!=='suspended');k++){if(k>14)throw Error('Never short');play(poor);}
 starts.short=e.save(poor);
 const bad=pairs(b,starts,O,one,two);process.exit(bad.length?1:0);
}
const ok=random(b,group(plenty),O,{seed:one,months:two,chance:.3,after:(s:any)=>{for(const scope of ['consolidated','parent','company','bank'])e.statements(s,{scope});for(const method of ['revenue','rwa'])e.profitability(s,{method,span:'trailing'});}});
process.exit(ok?0:1);
