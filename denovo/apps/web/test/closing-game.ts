import { bankConfig } from '@denovo/config';
import type { EngineAssets, GameState } from '@denovo/sim';
import { companyBench, lineOf, need } from '../../../packages/sim/bin/company-lines';
import { owedBefore } from '../../../packages/sim/src/businesses/companies';
import { serves } from '../../../packages/sim/src/businesses/hand-on';
import type { Played } from './business-games';

/** What each closing shows: customers who still wait to be served; an owner whose board leaves it too little; the same some months on, with nothing to be done this month. */
export type Closing = 'queued' | 'short' | 'later';
/** An adviser formed on little, that ran dry and was told to close while it still serves its clients, played as the game plays it and followed by its page. */
export function closingGame(assets: EngineAssets, what: Closing): Played & { readonly id: number } {
  const b = companyBench(bankConfig, true, assets), { engine } = b, s = b.opening(), play = () => { engine.advance(s, { target: { months: 1 }, stopOn: [] }); };
  const id = need(b.authorize(s, lineOf(what === 'queued' ? 'ria' : 'advisory'))[0]), dry = () => owedBefore(s, id, s.meta.monthIndex) > 0 && serves(s, id);
  b.form(s, id, 60_000_000);
  b.open(s, id);
  for (let month = 0; month < 30 && !dry(); month++) play();
  for (let month = 0; month < (what === 'queued' ? 1 : 12); month++) play();
  b.sign(s, b.act(s, 'runoff', id));
  if (what === 'queued') {
    // One of its two people is gone, and an incident has left work behind.
    need(s.entityBooks?.services?.desks.find((desk) => desk.id === id)).team.producers = 1;
    s.incidents.tail = 1;
  }
  play();
  // The board keeps near half of the group's assets liquid.
  if (what !== 'queued') b.sign(s, { liquidityLimits: { liquidity: 0.45 } });
  if (what === 'later')
    for (let month = 0; ; month++) {
      if (month > 24) throw new Error('it was never told to wait');
      const pay = need(engine.payIn(s, id));
      if (pay.owes > 0 && pay.amount === 0 && pay.ends === null) break;
      if (pay.amount > 0) b.sign(s, b.batch(s, [id, 'capitalize', pay.proposed]));
      play();
    }
  return { engine, game: s as GameState, id };
}
