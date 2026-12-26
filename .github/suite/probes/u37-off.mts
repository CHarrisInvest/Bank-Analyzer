/** off.mts TREE [months] [on]: with the switch off the game's hash is the base commit's. Run on both trees and compare the lines. */
import { shipped, switched } from './u37-bench.mts';
const tree = process.argv[2]!, months = Number(process.argv[3] ?? 24), on = process.argv[4] === 'on';
const b = await shipped(tree, switched(on), { checkInvariants: on }), s = b.idle('FAILURES-1');
for (let m = 1; m <= months; m++) { b.engine.advanceMonth(s); if (m === 1 || m % 12 === 0) console.log(`HASH ${m} ${b.engine.hash(s)} ${b.engine.hash({ ...s, industry: { ...s.industry, businesses: undefined } } as any)}`); }
process.exit(0);
