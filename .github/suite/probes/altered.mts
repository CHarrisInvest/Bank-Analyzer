import {args,T} from './kit.mts';
/** altered.mts DENOVO PART OF KIND : one saved field of the company at a time made one more, or its opposite. LOADS names what is still taken; the known ones are in the handoff. */
const part=Number(args[0]??0),of=Number(args[1]??1),wild={...T.busy,titleCompany:{...T.busy.titleCompany,errors:{...T.busy.titleCompany.errors,odds:.3}}},b=T.busyBench(args[2]==='erring'?wild:undefined),e=b.engine;
const s0=b.start(undefined,300000000,args[2]==='erring'?9:7),bytes=e.save(s0),paths:(string|number)[][]=[];
const walk=(x:any,at:(string|number)[])=>{if(x&&typeof x==='object')for(const k of Array.isArray(x)?x.keys():Object.keys(x))walk(x[k],[...at,k]);else paths.push(at);};
walk(e.load(bytes).entityBooks.titleCompanies[0],[]);
let n=0;const loads=new Set<string>();
for(const [i,path] of paths.entries()){
 if(i%of!==part)continue;
 const s=e.load(bytes);let x=s.entityBooks.titleCompanies[0];
 for(const k of path.slice(0,-1))x=x[k];
 const k=path.at(-1)!,v=x[k];x[k]=typeof v==='number'?v+1:typeof v==='boolean'?!v:typeof v==='string'?v+'x':0;n++;
 try{e.load(e.save(s));loads.add(path.filter(p=>typeof p==='string').join('.'));}catch{/* refused */}
}
console.log('ALTERED',args[2]??'','tried',n);for(const p of loads)console.log('LOADS',p);
process.exit(0);
