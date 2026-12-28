import type { AdvanceRequest, EngineAssets, StopCondition } from '@denovo/sim';
import { homeUi } from '@denovo/config';
import { beforeAll, describe, expect, it } from 'vitest';
import { answerKey, waitingOf } from '../src/home-words';
import { createHost } from '../src/engine/host';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame } from './business-games';

/** Playing several months with the stop for a business that needs an answer (the owner, 2026-12-27), by the rule of Home's "Waits for you" and no other. */
const assets = new Map<boolean, EngineAssets>();
beforeAll(async () => { for (const clients of [true, false]) assets.set(clients, await marketAssets(clients)); }, 60_000);
const assetsOf = (name: BusinessGame) => { const made = assets.get(WITH_CLIENTS.has(name)); if (!made) throw new Error('no assets'); return made; };
const open = (name: BusinessGame) => {
  const { macro, regional, industry, markets, dataVersion } = assetsOf(name), { engine, game } = BUSINESS_GAMES[name](assetsOf(name)), host = createHost({ checkInvariants: true });
  host.setStartingData(macro, regional, industry, markets, dataVersion);
  expect(host.loadGame(engine.save(game))).toMatchObject({ ok: true });
  return { engine, game, host };
};
const run = (months: number, ...stopOn: StopCondition[]): AdvanceRequest => ({ target: { months }, stopOn });

describe('the stop for a business that needs an answer', () => {
  // The months each comes to wait in, from where the game stands: a set-up to pay for, approvals and an agreement run out, a business stopped, and one with nothing to answer.
  it.each([['payments', 9], ['proposing', 10], ['behind', 5], ['insured', 5], ['lessor', 5]] as const)('comes in the month Home first lists it, once, and changes no result: %s', (name, months) => {
    const { engine, game: s, host } = open(name), plain = engine.load(engine.save(s)), waiting = () => waitingOf(engine.businesses(s)).answers;
    const due: { month: number; what: string[] }[] = [];
    let before = waiting().map(answerKey);
    for (let m = 1; m <= months; m++) {
      engine.advanceMonth(s);
      const now = waiting(), come = now.filter((one) => !before.includes(answerKey(one)));
      if (come.length > 0) due.push({ month: m, what: come.map((one) => one.what) });
      before = now.map(answerKey);
    }
    const stopped: typeof due = [];
    for (let played = 0; played < months; ) {
      const { recap } = host.advance(run(months - played, 'businessAnswer'));
      played += recap.months;
      if (recap.answers.length > 0) stopped.push({ month: played, what: recap.answers.map((one) => one.what) });
      expect(recap.stoppedBy).toBe(recap.answers.length > 0 && played < months ? 'businessAnswer' : null);
      for (const one of recap.answers) expect(one.link).toBe(`#/play/businesses/line/${String(one.id)}`);
    }
    expect(stopped).toEqual(due);
    expect(due.length > 0).toBe(name !== 'lessor');
    // The same months in one run, with the stop never asked for.
    const { turns, stoppedBy } = engine.advance(plain, run(months));
    expect([turns.length, stoppedBy]).toEqual([months, null]);
    expect(turns.every((turn) => turn.answers === undefined)).toBe(true);
    expect(engine.hash(engine.load(host.saveGame('2026-12-27T00:00:00.000Z').bytes))).toBe(engine.hash(plain));
  });
  it('comes in the last month an approval can be renewed in, once where it is, and again as it runs out where it is left', () => {
    // Loan syndications built from nothing: the approval lasts no longer than to the month it may open in.
    const start = () => { const { macro, regional, industry, markets, dataVersion } = assetsOf('expired'), { engine, game } = BUSINESS_GAMES.expired(assetsOf('expired'), true), host = createHost({ checkInvariants: true }); host.setStartingData(macro, regional, industry, markets, dataVersion); return { engine, game, host }; };
    const { engine, game } = start(), id = game.businesses.cases.at(-1)?.id ?? 0, opens = game.meta.monthIndex, early = BUSINESS_GAMES.expired(assetsOf('expired'), true, 2);
    for (const renews of [true, false]) {
      const { host } = start(), stops: [number, string][] = [];
      expect(host.loadGame(early.engine.save(early.game))).toMatchObject({ ok: true });
      for (let at: number = early.game.meta.monthIndex; at < opens + 3; ) {
        const { recap } = host.advance(run(opens + 3 - at, 'businessAnswer'));
        at += recap.months;
        for (const one of recap.answers) stops.push([at, one.what]);
        if (renews && at === opens) expect(host.submitDecisions({ business: { id, month: opens, action: 'renew' } }).result).toMatchObject({ ok: true });
      }
      const last = [opens, homeUi.waits.renewalNow];
      expect(stops.slice(0, 2)).toEqual(renews ? [last, [opens + 1, expect.stringContaining('to set it up')]] : [last, [opens + 1, 'Its approval is to be renewed, or the proposal withdrawn']]);
    }
    expect(engine.hash(game)).toBe(engine.hash(start().game));
  });
  it('is left out where it is not chosen', () => {
    const { host } = open('payments'), { recap } = host.advance(run(9, 'redAlert'));
    expect([recap.months, recap.stoppedBy, recap.answers]).toEqual([9, null, []]);
  });
  it('takes a sum that grows for the same thing, and another thing or business for a new one', () => {
    const owes = (id: number, what: string) => answerKey({ id, what });
    expect(owes(1, 'Its owner is to pay in the $1,200 it owes: it cannot finish winding down before')).toBe(owes(1, 'Its owner is to pay in $32,500: it cannot finish winding down before'));
    expect(owes(1, 'It is to be restarted, or wound down')).not.toBe(owes(1, 'It is to be wound down: nothing starts it again'));
    expect(owes(1, 'It is to be restarted, or wound down')).not.toBe(owes(2, 'It is to be restarted, or wound down'));
  });
});
