/** Over the table of sums between a corporation and its owner: random orders, months on end, near and over the limit. args: LINE SEED MONTHS (TREE from env or probe.mts) */
const tree=process.env.TREE??'/home/user/Bank-Analyzer/denovo',R=tree+'/packages/sim/',[line='cdc',seed='1',months='60']=process.argv.slice(2);
const {bench,sub,company,ask,takes,child,last,desk}=await import(R+'bin/community.ts');const {wanting}=await import(R+'src/businesses/community.ts');const {bankConfig}=await import(tree+'/packages/config/src/index.ts');
let x=Number(seed)*7919+17;const r=()=>(x=(x*48271)%2147483647)/2147483647,pick=<X,>(a:readonly X[])=>a[Math.floor(r()*a.length)] as X;
const q=bankConfig.community,b=bench({...bankConfig,community:{...q,limit:Number(seed)%2?.03:.15}}),e=b.engine,t=line==='cdc'?sub:company;
let s=b.open(t,pick([48,51])*1e6),bad=0;b.play(s,5);const seen:Record<string,number>={};
for(let i=0;i<Number(months);i++){
 const c=s.businesses.cases.at(-1)!;if(!child(s))break;
 if(r()<.35&&c.status==='effective')e.submitDecisions(s,b.order(s,takes(...ask(s,[r()<.7?{amount:2.5e7,draws:pick([1,4])}:{kind:'deposit',amount:1e7,months:36}]))));
 if(c.status==='suspended'&&r()<.5)e.submitDecisions(s,b.act(s,'restart',c.id));
 const lacks=wanting(e.catalog,s,c.id),ceiling=(e.businesses(s).cases.at(-1) as any).entity.distributionCeiling,a=pick(['capitalize','capitalize','advance','distribute'] as const);
 const n=Math.max(1,Math.round(a==='distribute'?pick([ceiling,ceiling+1,1]):a==='advance'?2e6:pick([1,lacks,lacks+1,lacks+3e7]))),state=c.status+(last(s).unpaid?'+bill':'')+(last(s).missed?'+draw':'');
 const ok=r()<.6&&e.submitDecisions(s,b.fund(s,a,n,c.id)).ok;
 if(a==='distribute'&&ok&&n>ceiling){bad++;console.log('OVER CEILING',i,state,n,ceiling);}
 if(i===Number(months)-15)e.submitDecisions(s,b.act(s,'runoff',c.id));
 b.play(s);s=e.load(e.save(s));
 const done=child(s).history.at(-1)?.order;
 if(ok){const k=state+' '+a+(done?'':' refused at 11a');seen[k]=(seen[k]??0)+1;if(!done&&!s.businesses.events.at(-1)?.message.includes('Reg W')){bad++;console.log('MISMATCH',i,state,a,n,s.businesses.events.at(-1)?.message);}}
}
console.log(line,'seed',seed,'months',months,'bad',bad,JSON.stringify(seen));process.exit(bad?1:0);
