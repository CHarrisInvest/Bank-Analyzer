import { describe, expect, it, vi } from 'vitest';
import { withdraw } from '../src/businesses/withdraw';
import type { DecisionPatch, GameState } from '../src/index';
import { lineOf } from '../bin/company-lines';
import { engine, openTreasury } from '../bin/treasury';
import { act, backToTheOpening, convert, deskOf, everyWithdrawal, inTurn, launch, need, offer, play, refOf, service, sign, staffing } from './withdraw-fixture';

// Every order of signing of each set is signed, saved, taken back and played.
vi.setConfig({ testTimeout: 90_000 });

const route = { mode: 'build', producers: 2, rampMonths: 1, platformCents: 10_000 } as const;
const addon = (line: string) => launch({ line, route });
const apart = launch(lineOf('cdc').terms);
type Make = (s: GameState) => DecisionPatch;
const orders = <T,>(xs: readonly T[]): T[][] => (xs.length < 2 ? [[...xs]] : xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest])));
/** A bank with a treasury desk at work and none of the services that are part of one. */
const treasury = () => engine.save(play(engine, openTreasury(), 1));

describe('a service proposed for a desk, the desk’s own end and a proposal that has nothing to do with them', () => {
  it.each<[string, readonly Make[]]>([
    ['closed', [apart, addon('lockbox'), act('runoff')]],
    ['handed to a partner', [apart, addon('lockbox'), convert({ counterparty: 'closer' })]],
    ['closed, with two services proposed', [addon('lockbox'), addon('achOrigin'), act('runoff')]],
    ['closed, with its price asked and money beside it', [addon('lockbox'), offer(), act('runoff'), apart]],
  ])('are each taken back to the game that never signed it, in every order of signing: %s', (name, makes) => {
    const bytes = treasury();
    let closings = 0;
    for (const [k, turn] of orders(makes).entries()) {
      const patches = inTurn(engine, bytes, turn);
      for (const { order, why } of everyWithdrawal(engine, bytes, patches, k % 3 === 0)) if (order.action === 'runoff') {
        // Nothing is ever signed on the strength of a closing.
        expect(why).toBeNull();
        closings++;
      }
      backToTheOpening(engine, bytes, patches);
    }
    // In every order in which the bank took the closing it can be taken back.
    if (name !== 'handed to a partner') expect(closings).toBe(orders(makes).length);
  });
  it('an earlier proposal waits for the last of the month, whatever stands between them', () => {
    const s = engine.load(treasury());
    sign(engine, s, apart, addon('lockbox'), act('runoff'));
    const before = engine.hash(s), take = (action: string, id: number) => engine.withdraw(s, { key: 'business', action, id });
    expect(take('launch', 2)).toMatchObject({ ok: false, first: { action: 'launch', id: 3 } });
    expect(engine.hash(s)).toBe(before);
    expect(take('runoff', 1).ok).toBe(true);
    expect([take('launch', 3).ok, take('launch', 2).ok, s.businesses.next]).toEqual([true, true, 2]);
    expect(engine.hash(s)).toBe(engine.hash(engine.load(treasury())));
  });
});

describe('nothing is taken back on a doubt:', () => {
  const told = 'It cannot be shown that the other orders of the month would stand without it, so it stands too.';
  it('a game that a save would not be opened for is not left by a withdrawal', () => {
    const s = engine.load(treasury());
    sign(engine, s, act('runoff'));
    // Broken elsewhere, as no order can: only the checks of a save see it.
    s.settings = { ...s.settings, depositRates: s.settings.depositRates.slice(1) };
    expect(() => engine.load(engine.save(s))).toThrow(/setting for every product/);
    const before = engine.hash(s);
    expect(engine.withdraw(s, { key: 'business', action: 'runoff', id: 1 }).issues).toMatchObject([{ reason: told }]);
    expect(engine.hash(s)).toBe(before);
  });
  it('a month whose orders no copy brings about again shows nothing, and the refusal names no order', () => {
    const s = engine.load(treasury()), ref = { key: 'business', action: 'runoff', id: 1 } as const;
    sign(engine, s, addon('lockbox'), act('runoff'));
    const before = engine.hash(s), never = { sign: () => false, holds: () => true, opens: () => true };
    expect(withdraw(engine.catalog, s, ref, never)).toEqual({ why: told });
    expect(engine.hash(s)).toBe(before);
  });
});

describe('what the list of signed orders says is true:', () => {
  it('a desk with a mode or a number of people of its own has no row for a change of who decides on staffing or of style', () => {
    const s = engine.load(treasury()), own = (policy: object) => service({ policy: { ...deskOf(s).policy, ...policy } });
    for (const policy of [{ mode: 'manual', producers: 2 }, { mode: 'policy', producers: null }]) {
      sign(engine, s, staffing('delegated'), own(policy));
      play(engine, s);
      for (const change of [{ style: 'chair' }, { style: 'handsOn' }, { modes: { staffing: 'policy' } }, { modes: { staffing: 'manual' } }] as DecisionPatch[]) {
        const copy = engine.load(engine.save(s));
        sign(engine, copy, () => change);
        expect(engine.signedOrders(copy)).toEqual([]);
        sign(engine, copy, staffing('delegated'), staffing('manual'));
        expect(engine.signedOrders(copy)).toEqual([]);
      }
    }
  });
  it('a change of a desk’s own mode alone has one, and goes back', () => {
    const s = engine.load(treasury());
    sign(engine, s, staffing('delegated'), service({ policy: { ...deskOf(s).policy, mode: 'manual', producers: null } }));
    play(engine, s);
    sign(engine, s, service({ policy: { ...deskOf(s).policy, mode: 'policy' } }));
    const [order] = engine.signedOrders(s);
    expect(order).toMatchObject({ key: 'service', why: null });
    expect([engine.withdraw(s, refOf(need(order))).ok, deskOf(s).policy.mode]).toEqual([true, 'manual']);
  });
});
