/** speed.mts TREE [months]: mean time of a month and the size of the save, shipped banks, invariants off. Run alone, trees turn about. */
import { shipped } from './u37-bench.mts';
const tree = process.argv[2]!, months = Number(process.argv[3] ?? 18), b = await shipped(tree, (c) => c, { checkInvariants: false }), s = b.idle('SPEED-1');
for (let m = 0; m < 3; m++) b.engine.advanceMonth(s);
const t = performance.now(); let most = 0; for (let m = 0; m < months; m++) { const a = performance.now(); b.engine.advanceMonth(s); most = Math.max(most, performance.now() - a); }
console.log(`SPEED ${((performance.now() - t) / months).toFixed(1)} ms a month, most ${most.toFixed(0)} ms, save ${b.engine.save(s).length} bytes`); process.exit(0);
