/** Paired strategy panel on invented markets. See 22 §5 and denovo/README. */
import { cycles, experiment, strategies } from '../test/earnings-experiment';
import { bridge, earnings } from './earnings';

const { start, play } = experiment();
for (const seed of ['H5-A', 'H5-B']) {
  for (const cycle of cycles) {
    const base: ReturnType<typeof earnings>[] = [];
    for (const strategy of strategies) {
      const months = cycle === 'game' ? 120 : 60;
      const run = play(start(seed, strategy, cycle, months), strategy, months);
      for (let at = 0; at < run.player.length; at += 12) {
        const rows = run.player.slice(at, at + 12);
        const year = at / 12 + 1;
        const period = earnings(rows);
        if (strategy === 'consumer') base.push(period);
        const before = base[year - 1];
        console.log(JSON.stringify({ seed, cycle, strategy, year, period, credit: rows.map(c => c.credit),
          changes: before && before.months === period.months ? bridge(before, period) : null,
          industry: earnings(run.rivals.slice(at, at + 12)), policy: rows.map(c => c.policy),
          recession: rows.filter(c => c.recession).length, held: rows.filter(c => c.held).length,
          end: rows.at(-1), ...(at + 12 >= run.player.length && {
            status: run.status, removed: run.removed, failure: run.failure, closures: run.closures, orders: run.orders }) }));
      }
    }
  }
}
