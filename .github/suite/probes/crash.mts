// A company its owner is winding down, with a bill unpaid at one close and under its state's floor at the next: the game stops.
// crash.mts TREE FROM TO [SEED]: by the second reader of round 1 (24 shores, with help and without); SEED plays other storms on the same shores.
const [,,tree,first='1',end='12',seed]=process.argv,R=tree+'/packages/sim/',{bankConfig}=await import(tree+'/packages/config/src/index.ts');
const {desk,last,terms}=await import(R+'bin/insurer.ts'),{marketBench,stormAssets}=await import(R+'bin/insurer-market.ts'),{statutoryAt}=await import(R+'src/businesses/insurer-capital.ts');
const M=1e8,mo=(s:any)=>s.meta.monthIndex;let hit=0,games=0;
const from=Number(first),to=Number(end);
for(let k=from;k<=to;k++)for(const help of [false,true]){
 const b=marketBench(bankConfig,stormAssets(.3+.04*k,.06+.005*(k%7))),{engine,c}=b,s:any=b.writer(terms,700_000_000,{premium:30*M},{mode:'manual'},seed);
 const play=()=>{s.compliance.strength.fill(.95);b.play(s);};
 try{
  for(let i=0;i<4;i++)play();
  const o=engine.insurerCover(s,1,{retention:M,limit:80*M})[1];if(o)engine.submitDecisions(s,{insurer:{id:1,month:mo(s),cover:o}});
  play();if(desk(s).seized!==undefined||!engine.submitDecisions(s,b.act(s,'runoff',1)).ok)continue;
  games++;
  for(let i=0;i<70&&desk(s).completed===undefined;i++){
   if(help){const h=last(s),due=h.unpaid+(h.work?.late??0);if(due&&desk(s).seized===undefined&&engine.submitDecisions(s,b.fund(s,'capitalize',Math.max(1,Math.floor(due/3)),1)).ok);}
   play();engine.load(engine.save(s));
  }
  console.log('k',k,'help',help,'exit',desk(s).exit,'seized',desk(s).seized,'completed',desk(s).completed,'late months',desk(s).history.filter((h:any)=>h.work?.late).length);
 }catch(e:any){hit++;const m=mo(s),h=desk(s).history,x=(n:number)=>statutoryAt(c,s.entityBooks,1,n);
  console.log('k',k,'help',help,'BAD stopped at month',m,'|',String(e.message).replace(/\s+/g,' ').slice(0,140),'| exit',desk(s).exit,'seized',desk(s).seized,'| close before: unpaid',h.at(-2)?.unpaid,'late',h.at(-2)?.work?.late,'surplus',x(m-1)?.surplus,'floor',x(m-1)?.floor,'| this close: surplus',x(m)?.surplus,'floor',x(m)?.floor,'authorized',x(m)?.authorized,'required',x(m)?.required);}
}
console.log('games',games,'stopped',hit);process.exit(0);
