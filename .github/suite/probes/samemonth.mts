/** Money for a corporation's bills and new holdings of the bank's own desk in the same months, at random, near the limit: signing and 11a agree, and a month on the count is never over the limit it was signed on by a cent. args: TREE TEAMS [ROUNDS] (from r2's script of the same name) */
const [,,tree='/home/user/Bank-Analyzer/denovo',teams='1',rounds='12']=process.argv,R=tree+'/packages/sim/';
const {bench,sub,terms,ask,takes,last,limits,desk,child}=await import(R+'bin/community.ts');const {wanting}=await import(R+'src/businesses/community.ts');const {netAssets}=await import(R+'src/bank/measures.ts');const {bankConfig}=await import(tree+'/packages/config/src/index.ts');
const q=bankConfig.community,lots=[1e8,1e7,1e6,1e5,1e4,1e3,100,10,1].flatMap(n=>n===1e8?[n]:[5*n,2*n,n]),n=Number(teams);
const b=bench({...bankConfig,community:{...q,unit:1,deposit:{...q.deposit,sizes:[...lots].reverse()},flow:{...q.flow,draws:60},team:{...q.team,closes:60,span:400}}}),e=b.engine;
let s:any;for(let k=0;;k++)try{s=b.open(terms,0,b.opening(false,'OWNER-'+k));s=b.open({...sub,route:{mode:'build',producers:n,platformCents:1e7,rampMonths:2}},4e7+4e6*n,s);break;}catch(x){if(k>9)throw x;}
b.play(s);while(!last(s,1).unpaid)b.play(s);
const id=desk(s,1).id,clear=(x:any)=>{for(const d of x.entityBooks.communities)d.history.at(-1).offers=[];},fill=(x:any,to:number)=>{const xs:any[]=[];let r=to;for(const a of lots)while(r>=a&&xs.length<32){xs.push({kind:'deposit',amount:a,months:36});r-=a;}return ask(x,xs,0);};
let bad=0,both=0,refused=0;
for(let i=0;i<Number(rounds);i++){
 clear(s);if(s.businesses.cases[0].status!=='effective'){e.submitDecisions(s,b.act(s,'restart',s.businesses.cases[0].id));b.play(s);continue;}const bytes=e.save(s),lacks=wanting(e.catalog,s,id),{room,cap}=limits(b,s),worth=netAssets(e.catalog,child(s,1).ledger.balances),adds=lacks?Math.max(0,worth+lacks)-Math.max(0,worth):0;
 for(const over of [0,1])for(const first of ['money','holding'])for(const mode of ['manual','policy']){
  if(room-adds+over<=0||!lacks||mode==='policy'&&over)continue;
  const x=e.load(bytes);
  if(mode==='policy'){e.submitDecisions(x,b.order(x,{policy:{mode:'policy',review:true,total:1e12,each:1e10,spread:0,loans:true,deposits:true}},0));fill(x,room);if(!e.submitDecisions(x,b.fund(x,'capitalize',lacks,id)).ok){bad++;console.log(i,'money refused beside a policy');}}
  else{const m=b.fund(x,'capitalize',lacks,id),h=b.order(x,takes(...fill(x,room-adds+over)),0);const one=e.submitDecisions(x,first==='money'?m:h).ok,two=e.submitDecisions(x,first==='money'?h:m).ok;if(!one||two!==!over){bad++;console.log(i,first,over,'signing',one,two);}two?both++:refused++;}
  b.play(x);const o=child(x,1).history.at(-1).order;if((mode==='policy'||!over||first==='money')&&o?.amount!==lacks||last(x,0).failed){bad++;console.log(i,first,over,mode,'11a',o,last(x,0).failed,x.businesses.events.at(-1).message);}
  clear(x);const c=limits(b,x).count;if(c>cap&&c>limits(b,s).count){bad++;console.log(i,first,over,mode,'count over the limit signed on by',c-cap);}
  e.load(e.save(x));
 }
 for(const k of [0,1])if(s.businesses.cases[k].status==='suspended')e.submitDecisions(s,b.act(s,'restart',s.businesses.cases[k].id));
 if(i%2&&lacks)e.submitDecisions(s,b.fund(s,'capitalize',lacks,id));else if(room>5e7)e.submitDecisions(s,b.order(s,takes(...fill(s,Math.round(room*.3))),0));
 b.play(s);
}
console.log('teams',teams,'rounds',rounds,'both taken',both,'second refused',refused,'bad',bad);process.exit(bad?1:0);
