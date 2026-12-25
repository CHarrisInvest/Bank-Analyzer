// altered.mts TREE ROUTE PART PARTS FILTER [FIELDS]: each field of the company's record changed by itself, in the states whose name matches; the fields are dealt out over the parts.
// What still loads and is no fault, since nothing else in a save can prove it and it decides nothing on the books:
//  - `finding` in months already closed to policies: no save keeps the bank's compliance and incidents of a past month;
//  - `worst.0` of a company's very first close: the counties' pools of that month are not kept, and it had no quote to give;
//  - `hire`, the month a team is to come, before it comes: a hiring freeze may have put it off, and no save keeps past freezes;
//  - one cent on a storm's first estimate: 35% of it is a third of a cent on the books, and the estimate itself is a draw of chance.
import {setUp} from './bench.mts';
const known=/^(history\.\d+\.finding|history\.0\.work\.worst\.0|hire|history\.\d+\.work\.storms\.\d+\.1)$/;
const [,,tree,route='build',part='0',parts='1',only='',fields='']=process.argv,{engine,states}=await setUp(tree!),keys=(x:any,p:string[]=[]):string[][]=>x&&typeof x==='object'&&!ArrayBuffer.isView(x)?Object.keys(x).flatMap(k=>keys(x[k],[...p,k])):[p];
for(const [name,v] of Object.entries(states(route))){
 if(!new RegExp(only).test(name))continue;
 const s=engine.load(v),of=(x:any)=>x.entityBooks.insurers[0];let n=0,bad=0;const loads:string[]=[];
 for(const [i,p] of keys(of(s)).entries()){
  if(i%Number(parts)!==Number(part)||!new RegExp(fields).test(p.join('.')))continue;
  const t=structuredClone(s);let o=of(t);for(const k of p.slice(0,-1))o=o[k];const k=p.at(-1)!,was=o[k];
  if(ArrayBuffer.isView(was)||was===null||was===undefined)continue;
  o[k]=typeof was==='number'?was+1:typeof was==='boolean'?!was:was+'x';n++;
  try{engine.load(engine.save(t));}catch{continue;}
  if(known.test(p.join('.')))loads.push(p.join('.'));else{bad++;console.log('BAD',name,p.join('.'),'=',String(was).slice(0,30));}
 }
 console.log(`ALTERED ${name}: ${n} fields, ${bad} bad; known to load: ${loads.join(' ')||'none'}`);
}
process.exit(0);
