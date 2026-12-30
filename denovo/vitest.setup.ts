import { watchPostings } from './packages/sim/src/accounting/ledger';
import { cashPlaced, unplaced } from './packages/sim/src/corporate/cash-sources';

/**
 * Every posting of every test passes here. One of the engine's that moves cash must have a place in the statement of cash flows
 * (`corporate/cash-sources.ts`), or it is refused, whether the game checks its invariants or not. What a test posts by hand is its own.
 */
const CASH = '1120';
watchPostings((chart, entry) => {
  if (cashPlaced(entry.source) || !entry.lines.some((line) => chart.leaves[line.account]?.code === CASH)) return;
  // The first caller of `post`: the engine's source, or a test's.
  const caller = (new Error().stack ?? '').split('\n').slice(1).find((line) => !/vitest\.setup|accounting\/ledger/.test(line)) ?? '';
  if (/packages\/sim\/src\//.test(caller)) throw new Error(unplaced(entry.source));
});
