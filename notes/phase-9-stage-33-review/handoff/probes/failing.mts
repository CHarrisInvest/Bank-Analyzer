// failing.mts TREE LINE [ODDS] [MONTHS]: a line of business opened as its own worked example opens it, with no company failing; then outside companies fail this often in a
// year, and the game plays on with every check of the books, a save and a load each month from the tenth (a save proves its failures by the odds, which moved when they were raised). In each month a company is down, each order there is is signed on a copy, and a copy
// that took it plays three months on. Whatever it throws is a fault (BAD).
const R=process.argv[2]!+'/packages/',name=process.argv[3]!,odds=Number(process.argv[4]??.6),months=Number(process.argv[5]??22);
const {bankConfig}=await import(R+'config/src/index.ts');
const q=(bankConfig as any).shocks.suppliers;q.annual=0;
const {createEngine}=await import(R+'sim/src/index.ts');
const at=async(file:string)=>await import(R+'sim/bin/'+file+'.ts');
const LINES:Record<string,()=>Promise<any>>={
 swaps:async()=>(await at('customer-derivatives')).openDesk(),securitization:async()=>(await at('securitization')).openDesk(),baas:async()=>(await at('baas')).installed('baas_sponsor'),
 ndfi:async()=>(await at('ndfi')).opening(),abl:async()=>(await at('abl')).opening(),warehouse:async()=>(await at('warehouse')).opening(),correspondent:async()=>(await at('correspondent')).opening(),
 dealer:async()=>(await at('dealer')).openDealer(),brokerage:async()=>(await at('brokerage')).openBroker(),wealth:async()=>(await at('wealth')).openWealth(),trust:async()=>(await at('trust')).openTrust(),
 issuing:async()=>(await at('issuing')).launchIssuing(),payables:async()=>(await at('issuing')).payablesFixture(),cards:async()=>(await at('cards')).launchCards(),treasury:async()=>(await at('treasury')).launch(),
 sba:async()=>(await at('sba')).launch(),servicing:async()=>(await at('servicing')).funded(),servicingPartner:async()=>(await at('servicing')).funded(false,true),equipment:async()=>(await at('equipment')).openLease(),
 agency:async()=>(await at('agency')).openAgency(),syndications:async()=>(await at('syndications')).openDesk(),merchant:async()=>(await at('merchant')).install('own')};
const isState=(x:any)=>x&&typeof x==='object'&&x.meta&&x.bank&&x.businesses;
const found=(x:any,d=0):any=>isState(x)?x:x&&typeof x==='object'&&d<2?Object.values(x).map(v=>found(v,d+1)).find(Boolean):undefined;
try{
 const m=await LINES[name]!();const s=found(m);if(!s)throw Error('no game in '+Object.keys(m??{}).join());
 // The engine each line's example runs on.
 const files:Record<string,string>={swaps:'customer-derivatives',securitization:'customer-derivatives',payables:'issuing',baas:'ndfi',merchant:'ndfi',servicingPartner:'servicing'};
 const engine=m.engine??((await at(files[name]??name)) as any).engine??(await at('treasury')).engine;
 q.annual=odds;const orders:Record<string,number>={};let game=s,down=0,stop=0,cost=0;
 for(let i=0;i<months&&!game.failed;i++){
  engine.advance(game,{target:{months:1},stopOn:[]});down+=game.shocks?.suppliers?.length??0;cost+=game.shocks?.suppliers?.filter((x:any)=>x.month===game.meta.monthIndex-1).reduce((n:number,x:any)=>n+x.cost,0)??0;
  stop+=game.businesses.cases.filter((x:any)=>x.status==='suspended').length;
  if(game.shocks?.suppliers?.length)for(const c of game.businesses.cases)for(const action of ['renew','restart','cancel','runoff']){
   const y=structuredClone(game);
   if(!engine.submitDecisions(y,{business:{id:c.id,month:y.meta.monthIndex,action}} as any).ok)continue;
   const key=action+' '+c.status;orders[key]=(orders[key]??0)+1;
   for(let k=0;k<3&&y.status==='active';k++){engine.advance(y,{target:{months:1},stopOn:[]});if(i>8)engine.load(engine.save(y));}
  }
  engine.forecast(game,{months:3});if(i<9)continue;const back=engine.load(engine.save(game));if(engine.hash(back)!==engine.hash(game))throw Error('a save comes back another game');game=back;
 }
 console.log('PLAY',name,'month',game.meta.monthIndex,'down',down,'stopped',stop,'cost',Math.round(cost/100),game.failed?'the bank failed':'',JSON.stringify(orders));
}catch(e:any){console.log('BAD',name,String(e.message).slice(0,240),'\n',String(e.stack).split('\n').filter(l=>l.includes('/packages/')).slice(0,6).map(l=>l.trim().replace(R,'')).join('\n '));}
process.exit(0);
