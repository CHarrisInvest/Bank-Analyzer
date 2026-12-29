/** Shared probes for a business line. A script of yours supplies a bench: an engine with invariants on, named starting saves and named orders. Everything here only reads the engine's public calls.
 *  import {pairs,play,altered} from '/tmp/claude-0/s/672673455311/scratchpad/tools/kit/probe.mts' */
type State=any; type Order=(s:State)=>any;
export interface Bench {engine:any;play(s:State,n?:number):unknown}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
/** Save, load, forecast packet and an identical continuation. Throws where the engine disagrees with itself. */
export function sound({engine,play}:Bench,s:State,months=2,forecast=true){
 const h=engine.hash(s),t=engine.load(engine.save(s));if(engine.hash(t)!==h)throw Error('reload differs');
 const p=engine.loadForecast(engine.forecastPacket(s));
 if(forecast&&!same(engine.forecast(p,{months:2}),engine.forecast(s,{months:2})))throw Error('packet forecasts another future');
 if(engine.hash(s)!==h)throw Error('a forecast changed the game');
 for(let k=0;k<months&&s.status==='active';k++){play(s);play(t);if(engine.hash(t)!==engine.hash(s))throw Error('continuation differs in month '+(k+1));engine.load(engine.save(s));}
}
/** Every order alone and beside every other, both ways round, from every start. Name starts from the FIRST months of the line's life as well as later ones. part/parts split the work over processes. */
export function pairs(b:Bench,starts:Record<string,Uint8Array>,orders:Record<string,Order>,part=0,parts=1){
 const bad:string[]=[];let tried=0,i=0;const names=Object.keys(orders),never=new Set(names),{engine}=b;
 for(const [at,save] of Object.entries(starts))for(const x of names)for(const y of ['',...names]){
  if(i++%parts!==part||x===y)continue;
  const s=engine.load(save);let ok=false;
  try{ok=engine.submitDecisions(s,orders[x]!(s)).ok&&(!y||engine.submitDecisions(s,orders[y]!(s)).ok);}catch(e:any){bad.push(`${at}: ${x}+${y} threw at the order: ${e.message}`);continue;}
  if(!ok)continue;never.delete(x);if(y)never.delete(y);tried++;
  try{sound(b,s,2,tried%3===0);}catch(e:any){bad.push(`${at}: ${x}+${y||'alone'}: ${String(e.message).slice(0,240)}`);}
 }
 console.log(`PAIRS part ${part+1}/${parts}: ${tried} accepted and played, ${bad.length} bad; never accepted in this part: ${[...never].join(', ')||'none'}`);for(const x of bad)console.log('BAD',x);return bad;
}
/** Random play: each month up to three random orders, then the checks of `sound`; `after` holds your own reckoning of the month. Seeded, so a failure repeats. */
export function random(b:Bench,start:State,orders:Record<string,Order>,{seed=1,months=60,chance=.35,after=(_:State)=>{}}={}){
 let z=seed*7919+17;const u=()=>{z=(z*48271)%2147483647;return z/2147483647;},names=Object.keys(orders),count:Record<string,number>={},{engine,play}=b;let s=start,m=0;
 try{for(;m<months&&s.status==='active';m++){
  for(let k=0;k<3;k++)if(u()<chance){const n=names[Math.floor(u()*names.length)]!;const ok=engine.submitDecisions(s,orders[n]!(s)).ok;count[(ok?'ok ':'no ')+n]=(count[(ok?'ok ':'no ')+n]??0)+1;}
  sound(b,s,1,m%4===0);after(s);
 }}catch(e:any){console.log(`BAD seed ${seed} month ${m}: ${String(e.stack).slice(0,600)}`);console.log(JSON.stringify(count));return false;}
 console.log(`PLAY seed ${seed}: ${m} months, ${s.status}`,JSON.stringify(count));return true;
}
/** Alters each number, text and flag under `path` of a copy, one at a time, and lists those a load accepts. Judge each: harmless, bounded, or a hole. */
export function altered(b:Bench,s:State,path:(s:State)=>any,limit=2000){
 const {engine}=b,out:string[]=[];let n=0;const keys=(x:any,p:string[]=[]):string[][]=>x&&typeof x==='object'&&!ArrayBuffer.isView(x)?Object.keys(x).flatMap(k=>keys(x[k],[...p,k])):[p];
 for(const p of keys(path(s)).slice(0,limit)){const t=structuredClone(s);let o=path(t);for(const k of p.slice(0,-1))o=o[k];const k=p.at(-1)!,v=o[k];
  if(ArrayBuffer.isView(v)||v===null||v===undefined)continue;o[k]=typeof v==='number'?v+1:typeof v==='boolean'?!v:v+'x';n++;
  try{engine.load(engine.save(t));out.push(p.join('.')+' = '+String(v).slice(0,30));}catch{/* refused, as it should be */}}
 console.log(`ALTERED ${n} fields, ${out.length} still load`);for(const x of out)console.log('LOADS',x);return out;
}
