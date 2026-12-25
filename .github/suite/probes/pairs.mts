// pairs.mts TREE ROUTE PART PARTS [state filter]: every order beside every other, both ways round, from the states of a company opened by build, liftout or partner.
import {pairs} from './probe.mts';
import {setUp} from './bench.mts';
const [,,tree,route='build',part='0',parts='1',only='']=process.argv,x=await setUp(tree!),all=x.states(route),S=Object.fromEntries(Object.entries(all).filter(([k])=>!only||new RegExp(only).test(k)));
console.log('STATES',Object.keys(S).join(' | '));
pairs({engine:x.engine,play:x.play},S,x.orders,Number(part),Number(parts));
process.exit(0);
