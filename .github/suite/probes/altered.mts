// altered.mts TREE ROUTE FILTER [limit]: each field of the company's record changed by itself, in the states whose name matches. Known to load, and harmless: `finding` in months already closed to policies, `worst.0` of a company's very first close.
import {altered} from './probe.mts';
import {setUp} from './bench.mts';
const [,,tree,route='build',only='',limit='2500']=process.argv,x=await setUp(tree!);
for(const [k,v] of Object.entries(x.states(route))){if(!new RegExp(only).test(k))continue;console.log('==',k);
 for(const y of altered({engine:x.engine,play:x.play},x.engine.load(v),s=>s.entityBooks.insurers[0],Number(limit)))if(!/^history\.\d+\.finding|^history\.0\.work\.worst\.0/.test(y))console.log('BAD',k,y);}
process.exit(0);
