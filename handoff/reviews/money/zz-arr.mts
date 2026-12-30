import {openDesk,ticket,arranger,route} from './bin/securitization';
import {engine,play} from './bin/servicing';
import {createEngine,bankConfig as _} from './src/index';
const off=engine;
const base=openDesk({line:'securitizationOffice',arranger,route} as any);
const kid=(s:any)=>s.entityBooks.children[0], cash=(s:any)=>{const c=engine.catalog;return kid(s).ledger.balances[c.chart.leafByCode.get(c.roles.cash) as number]};
console.log('month',base.meta.monthIndex,'status',base.businesses.cases[0]?.status,'cash',cash(base),'unpaid',(base.entityBooks as any).trusts[0].history.at(-1).unpaid);
const run=(name:string,...patches:((s:any)=>any)[])=>{
  const s=structuredClone(base);const out:string[]=[];
  for(const p of patches){const r=engine.submitDecisions(s,p(s));out.push(r.ok?'ok':JSON.stringify((r as any).issues[0].reason??r));}
  let l:any;try{l=engine.load(engine.save(s));engine.loadForecast(engine.forecastPacket(s));}catch(e){console.log(name,out,'LOAD FAILS',(e as Error).message);return;}
  try{for(let k=0;k<3;k++){engine.advanceMonth(s);engine.advanceMonth(l);if(engine.hash(s)!==engine.hash(l))out.push('DIFFER');l=engine.load(engine.save(s));engine.loadForecast(engine.forecastPacket(s));}}catch(e){console.log(name,out,'THROWS',(e as Error).message);return;}
  console.log(name,out.join(' | '),'cash',cash(s),s.businesses.cases[0]?.status,JSON.stringify(s.businesses.events.slice(base.businesses.events.length).map((e:any)=>e.message)).slice(0,400),'hist',JSON.stringify(kid(s).history.slice(-3).map((h:any)=>h.order)));
};
const ent=(action:string,amount:number)=>(s:any)=>({entityOrders:[{id:1,action,month:s.meta.monthIndex,amount}]});
const issue=(s:any)=>({securitization:{id:1,month:s.meta.monthIndex,issue:ticket(s)}});
const act=(action:string)=>(s:any)=>({business:{action,id:1,month:s.meta.monthIndex}});
run('nothing');run('capital 100k',ent('capitalize',10_000_000));run('capital 1c',ent('capitalize',1));
for(const a of [1_000_000,20_000_000,cash(base)-20_000_000,cash(base)]){run('distribute '+a,ent('distribute',a));run('advance '+a,ent('advance',a));}
run('issue',issue);
for(const x of [ent('capitalize',10_000_000),ent('distribute',20_000_000),ent('distribute',cash(base)-10_000_000),ent('advance',20_000_000)]){run('issue then',issue,x);run('then issue',x,issue);}
run('cap,runoff',ent('capitalize',10_000_000),act('runoff'));run('runoff,cap',act('runoff'),ent('capitalize',10_000_000));
process.exit(0);
