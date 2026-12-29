import { bankConfig } from '@denovo/config';
import type { EngineAssets, GameState } from '@denovo/sim';
import { companyBench, lineOf, need } from '../../../packages/sim/bin/company-lines';
import type { Played } from './business-games';

/** What the holding company keeps for its own bills of the months until its adviser runs dry, cents: a little is left over then, and it is less than the adviser lacks. */
const KEEPS = 7_500_000;
/** By orders alone: a holding company that has put all it has but a little into its settlement company, as its adviser, formed on little, runs dry (Stage 35, correction 2 of parts F to H). */
export function ownerGame(assets: EngineAssets): Played & { /** The adviser. */ readonly id: number; /** The settlement company. */ readonly other: number } {
  const b = companyBench(bankConfig, true, assets), { engine } = b, s = b.opening(), [id = 0, other = 0] = b.authorize(s, lineOf('ria'), lineOf('settlement'));
  b.form(s, id, 60_000_000);
  b.form(s, other);
  b.open(s, id);
  b.open(s, other);
  for (let month = 0; engine.businesses(s).cases.find((one) => one.id === id)?.entity?.asked?.what !== 'pay'; month++) {
    if (month > 30) throw new Error('it never ran dry');
    const most = engine.groupMoney(s).companies.find((one) => one.id === other)?.orders.capitalize?.most ?? 0, amount = Math.min(most, Math.floor((need(s.organization.parent?.review).capacity - KEEPS) / 100) * 100);
    if (amount > 0) b.sign(s, b.batch(s, [other, 'capitalize', amount]));
    engine.advance(s, { target: { months: 1 }, stopOn: [] });
  }
  return { engine, game: s as GameState, id, other };
}
