/** market.mts DENOVO : a title company and two corporations beside county markets, commits and forecasts pending together. */
import {resolve} from 'node:path';
const P=resolve(process.argv[2]??'.')+'/packages/sim/';const t=await import(P+'bin/title-company.ts'),m=await import(P+'bin/community.ts'),{marketAssets}=await import(P+'bin/insurer-market.ts'),{exposure}=await import(P+'src/businesses/powers.ts');
const {bankConfig,marketDynamicsConfig}=await import(resolve(process.argv[2]??'.')+'/packages/config/src/index.ts');
import {sound} from './probe.mts';
const b=t.titleBench({...bankConfig,marketDynamics:marketDynamicsConfig},true,marketAssets()),{engine:e,play,sign}=b;const s=b.opening(true);
const T=[t.sells,m.company,m.sub];for(const x of T)sign(s,b.launch(s,x));
for(let k=0;s.businesses.cases.some((c:any)=>c.status!=='effective');k++){if(k>25)throw Error('never');play(s);for(const c of s.businesses.cases)if(c.status==='expired')sign(s,b.act(s,'renew',c.id));}
const bat=(a:string,xs:number[][])=>({entityOrders:xs.map(([id,amount])=>({id,month:s.meta.monthIndex,action:a,amount}))});
sign(s,bat('capitalize',[[1,6e7],[2,1.5e8],[3,1.5e8]]));sound(b,s,0);play(s);
sign(s,bat('commit',[1,2,3].map(i=>[i,exposure(T[i-1].route)])));sound(b,s,1);
for(let k=0;k<6;k++)sound(b,s,1);sign(s,{community:{id:2,month:s.meta.monthIndex,policy:m.bounds},modes:{staffing:'policy'}});for(let k=0;k<8;k++)sound(b,s,1);
console.log('PLAY counties: sound to month',s.meta.monthIndex,JSON.stringify(s.entityBooks.titleCompanies[0].history.at(-1).places),s.entityBooks.communities.map((d:any)=>d.history.at(-1).stock));process.exit(0);
