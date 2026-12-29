/** Times months and a forecast of 24 months on an invented bank in the invented counties, every check on, and prints the hashes of games with nothing of this unit in play. Argument: the tree's `denovo` folder. */
const D=process.argv[2]!+'/packages/sim/';const {createEngine}=await import(D+'src/index.ts'),{bankConfig}=await import(D+'../config/src/index.ts'),{fixtureAssets}=await import(D+'test/macro-fixture.ts'),{participantIndustry}=await import(D+'test/syndication-funding.ts'),{markets}=await import(D+'bin/treasury.ts'),{setup}=await import(D+'bin/servicing.ts');
const med=(x:number[])=>x.sort((a,b)=>a-b)[x.length>>1]!;const {rates,...rest}=setup;
const e=createEngine(bankConfig,{checkInvariants:true,assets:{...fixtureAssets(),industry:participantIndustry(),markets}}),s=e.newGame({...rest,homeCounty:0,seed:'SPEED-1'}),t:number[]=[],f:number[]=[];
for(let k=0;k<48;k++){const a=performance.now();e.advanceMonth(s);t.push(performance.now()-a);}
for(let k=0;k<15;k++){const a=performance.now();e.forecast(s,{months:24});f.push(performance.now()-a);}
const p=createEngine(bankConfig,{checkInvariants:false}),h:string[]=[];for(const seed of ['PLAIN-1','PLAIN-2']){const g=p.newGame({...setup,seed});for(let k=0;k<120;k++){p.advanceMonth(g);if(k===23||k===119)h.push(p.hash(g));}}
console.log('PLAY month',med(t).toFixed(1),'ms, forecast fastest',Math.min(...f).toFixed(1),'median',med(f).toFixed(1),'ms, save',e.save(s).length,'bytes, hashes',e.hash(s),h.join(' '));process.exit(0);
