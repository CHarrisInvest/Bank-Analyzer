/** Random play with a group of several companies on one small purse: orders for their money in batches, restarts, exits, who decides; a save and a reload each month.
 *  group.mts TREE seed months [moving] */
const R=process.argv[2]!+'/packages/sim/',seed=Number(process.argv[3]??1),months=Number(process.argv[4]??36),moving=process.argv[5]==='moving';
const {companyBench,LINES}=await import(R+'bin/company-lines.ts');const {exposure}=await import(R+'src/businesses/powers.ts');const {owedBefore,woundDown}=await import(R+'src/businesses/companies.ts');
type S=any;let z=seed*7919+17;const u=()=>{z=(z*48271)%2147483647;return z/2147483647;},pick=<T,>(xs:readonly T[])=>xs[Math.floor(u()*xs.length)]!;
const b=companyBench(undefined,moving),{engine}=b,count:Record<string,number>={},n=(k:string)=>{count[k]=(count[k]??0)+1;};let bad=0;const say=(x:string)=>{bad++;console.log('BAD seed '+seed+' '+x);};
/** What only the month could bring: nobody could know it as the order was signed. */
const NEWS=['Pre-action capital','Funded capital','Bank liquidity','Cash reserved','Insufficient free cash','Statutory capital','Trapped cash'];
let s:S=b.opening('GROUP-'+seed),ids:number[]=[];
// Five lines, no two that may not stand beside each other.
const chosen:any[]=[];while(chosen.length<5){const x=pick(LINES),pool=(id:string)=>/^leas/.test(id)?'lease':/gency$/.test(id)?'agency':['ria','advisory','brokerDealer'].includes(id)?'wealth':/^merchant/.test(id)?'merchant':['settlement','title'].includes(id)?'title':id;
 if(!chosen.some(y=>pool(y.id)===pool(x.id)))chosen.push(x);}
try{for(const x of chosen){try{const [id]=b.authorize(s,x);b.form(s,id!,x.terms.insurer||x.terms.wealth?.dealer||x.id==='investmentBank'?x.capital:Math.max(exposure(x.terms.route)+4000000,Math.floor(x.capital*u()*.6)));ids.push(id!);}catch(e:any){n('not opened '+x.id);}}
}catch(e:any){say('opening: '+e.message);}
console.log(chosen.map(x=>x.id).join(', '));
const child=(id:number)=>s.entityBooks?.children.find((y:S)=>y.scope===id),kase=(id:number)=>s.businesses.cases.find((y:S)=>y.id===id);
let m=0;
try{for(;m<months&&s.status==='active';m++){
 const parts:[number,string,number][]=[];
 for(const id of ids)if(u()<.45){
  const x=child(id);if(!x)continue;const e=b.entity(s,id),due=owedBefore(s,id,s.meta.monthIndex),cash=b.cash(s,id);
  const a=x.committed===null&&kase(id).status==='effective'?['commit',exposure(kase(id).terms.route)]:kase(id).status==='runoff'?(woundDown(s,kase(id),s.meta.monthIndex)?['distribute',u()<.7?e.distributionCeiling:e.distributionCeiling+1]:['capitalize',u()<.7?due:due+1]):
   u()<.35?['capitalize',Math.floor(u()*60000000)+1]:u()<.6?['advance',Math.floor(u()*cash)+1]:['distribute',u()<.6?e.distributionCeiling:Math.floor(u()*cash)];
  if(Number(a[1])>0||a[0]==='commit')parts.push([id,a[0] as string,Number(a[1])]);
 }
 const signs:[string,any][]=[];
 if(parts.length)signs.push(['money',b.batch(s,...parts as any)],...parts.map(p=>['money alone',b.batch(s,p as any)] as [string,any]));
 for(const id of ids){if(u()<.03)signs.push(['runoff',b.act(s,'runoff',id)]);if(kase(id).status==='suspended'&&u()<.7)signs.push(['restart',b.act(s,'restart',id)]);}
 if(u()<.15)signs.push(['who decides',{modes:{staffing:pick(['manual','policy','delegated'])}}]);
 if(u()<.05){s.compliance.strength.fill(.3);n('weak compliance');}else s.compliance.strength.fill(.95);
 for(const [k,o] of signs.sort(()=>u()-.5)){const ok=engine.submitDecisions(s,o).ok;n((ok?'ok ':'no ')+k);}
 const pending=structuredClone(s.entityBooks?.pending??[]),going=s.businesses.cases.filter((y:S)=>y.pending).map((y:S)=>[y.id,y.pending]);
 const t=engine.load(engine.save(s));if(m%4===0)engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2});
 engine.advance(s,{target:{months:1},stopOn:[]});engine.advance(t,{target:{months:1},stopOn:[]});if(engine.hash(s)!==engine.hash(t))say('month '+m+': a save goes on differently');
 s.supervision.nextExam=900;s.supervision.reportDue=-1;s.incidents.tail=0;
 const settled=pending.filter((o:S)=>child(o.id)?.history.at(-1)?.order?.amount===o.amount);
 if(pending.length&&settled.length!==pending.length){const why=s.businesses.events.at(-1).message;n('news: '+(NEWS.find(x=>why.includes(x))??why));if(!NEWS.some(x=>why.includes(x)))say('month '+m+': signed and not settled: '+why);}
 else if(pending.length)n('settled');
 for(const [id,what] of going)if(what==='restart'?kase(id).status!=='effective':kase(id).status!=='runoff')say('month '+m+': '+what+' of '+kase(id).terms.line+' came to '+kase(id).status);
 for(const x of s.entityBooks?.children??[])if(b.balance(x.ledger,'1120')<0)say('month '+m+': cash under nothing');
}}catch(e:any){say('month '+m+': '+String(e.stack).slice(0,500));}
console.log(`PLAY seed ${seed}: ${m} months, ${s.status}, ${ids.length} companies, ${bad} bad`,JSON.stringify(count));process.exit(bad?1:0);
