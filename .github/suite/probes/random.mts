/** random.mts DENOVO SEED MONTHS [moving] : seeded play in a rough world, a built or a hired processor, its money reckoned again each month. */
import {random} from './probe.mts';
import {args,D,orders,rough,tally} from './kit.mts';
const seed=Number(args[0]??1),b=D.bench(rough,args[2]==='moving'),s=b.open(seed%2?D.terms:{...D.terms,route:D.lifted},[300000000,220000000][seed%3?0:1],undefined);
// One seed in four may tell it to close; money, contracts and restarts come oftener than the rest, so that it lives.
const O=orders(b.engine);if(seed%4)delete O.runoff;for(let k=0;k<4;k++)Object.assign(O,{['cap'+k]:O.cap,['sign'+k]:O.sign,['restart'+k]:O.restart,['head'+k]:O.head});
process.exit(random(b,s,O,{seed,months:Number(args[1]??60),chance:.4,after:(x:any)=>tally(b,x)})?0:1);
