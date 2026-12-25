/** altered.mts DENOVO START WHAT : which changed fields a load still takes. Expected to load: draws, the hiring freeze and `stress` of a month they did not change; the split of the bank's charge inside its bounds; a policy’s mode; the tax rate, worked out again before it is used; pay while nobody is on it; the parent's agency flows on any subsidiary's record, which no line checks. */
import {altered} from './probe.mts';
import {args,starts} from './kit.mts';
const [start='earning',what='last']=args,{b,saves}=starts(start),s=b.engine.load(saves[start]!),desk=(x:any)=>x.entityBooks.dataServices[0],child=(x:any)=>x.entityBooks.children[0];
const paths:Record<string,(x:any)=>any>={last:x=>desk(x).history.at(-1),before:x=>desk(x).history.at(-2),desk:x=>({...desk(x),history:undefined}),tax:x=>child(x).tax,row:x=>child(x).history.at(-1),rowBefore:x=>child(x).history.at(-2)};
if(what==='desk')paths.desk=x=>desk(x).policy;
// What is known to load, and why it is harmless, is in s32/m-handoff.md and s32/f2-handoff.md.
const known=/^(input\.(draws\..*|freeze|stress|lent)|mode|rate|flows\.agency)/,idle=!desk(s).history.at(-1).book.people,out=altered(b,s,paths[what]!).filter(x=>!known.test(x)&&!(idle&&x.startsWith('input.wage')));
for(const x of out)console.log('BAD',x);
process.exit(out.length?1:0);
