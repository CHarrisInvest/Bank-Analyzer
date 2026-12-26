import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { DecisionPatch, GameState, OfficeOrder } from '../src/index';
import { delegationDigest, monthChangeList, shellView } from '../src/index';
import { engine, launch as openTreasury, terms as clientTerms } from '../bin/treasury';
import { act, deskOf, everyWithdrawal, grown, inTurn, month, need, offer, play, refOf, service, sign, staffing } from './withdraw-fixture';

vi.setConfig({ testTimeout: 90_000 });

const boxes = (office: number, capacity: number) => (x: GameState): DecisionPatch => ({ treasury: { action: 'boxes', month: month(x), terms: { office, capacity, rent: 1000 + capacity, mode: 'policy' } } });
const terms = (adoption: number) => (x: GameState): DecisionPatch => ({ treasury: { action: 'terms', month: month(x), id: 1, terms: { ...clientTerms, adoption } } });
const people = (producers: number | null) => (x: GameState): DecisionPatch => service({ policy: { ...deskOf(x).policy, mode: producers === null ? x.settings.modes.staffing : 'manual', producers } })(x);
/** A treasury desk, its office's boxes, its clients' terms and a price for it, all of an earlier month. */
const before = (() => {
  const s = openTreasury();
  sign(engine, s, staffing('delegated'));
  play(engine, s, 2);
  sign(engine, s, boxes(0, 100), terms(0.5), offer());
  return engine.save(play(engine, s));
})();
/** The five kinds of order that replace what stands. */
const FIVE = { terms: terms(0.25), boxes: boxes(0, 60), offer: offer(), service: grown(9), people: people(2) };
const strip = (s: GameState) => ({ ...s, changes: s.changes.filter((entry) => !entry.control.startsWith('kept.')) });

describe('what an order replaced is kept until the month is locked, and is seen by nobody but its withdrawal', () => {
  it.each(Object.entries(FIVE))('no list of changes, view, projection or month knows of it: %s', (_, make) => {
    const s = engine.load(before), t = engine.load(before);
    sign(engine, s, make);
    expect(s.changes.length).toBe(t.changes.length + 1);
    const seen = (x: GameState) => [monthChangeList(x), delegationDigest(x), shellView(engine.catalog, engine.calendar, x).changes, engine.businesses(x).digest, engine.wholesale(x)];
    expect(seen(s)).toEqual(seen(t));
    const bare = engine.load(engine.save(strip(s)));
    expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 3 })).toEqual(engine.forecast(bare, { months: 3 }));
    // Played, the month is the same with what was kept and without it, and nothing of it is left.
    const saved = engine.load(engine.save(s)), played = play(engine, s);
    expect(engine.hash(play(engine, saved))).toBe(engine.hash(played));
    expect(engine.hash(play(engine, bare))).toBe(engine.hash(played));
    expect(strip(played).changes).toHaveLength(played.changes.length);
  });
  it('the engine reads the raw list only where it is made, kept or saved', () => {
    const dir = resolve(import.meta.dirname, '../src'), files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'));
    const readers = files.filter((file) => /\b(?:s|state|copy|draft|before|after|x)\.changes\b(?!\.push)/.test(readFileSync(resolve(dir, file), 'utf8'))).map((file) => file.replaceAll('\\', '/')).sort();
    // decide.ts makes it, lending.ts, regulation.ts and loop.ts hand it on within a month, once it has been made anew.
    expect(readers).toEqual(['businesses/withdraw.ts', 'game/kept.ts', 'game/loop.ts', 'game/month/decide.ts', 'game/month/lending.ts', 'game/month/regulation.ts']);
  });
});

describe('an order goes back to what would stand had it never been signed, when', () => {
  it.each(Object.entries(FIVE))('who decides changes before it, after it or with it: %s', (_, make) => {
    const hands: DecisionPatch[][] = [[{ modes: { staffing: 'manual' } }], [{ style: 'chair' }], [{ modes: { staffing: 'policy' } }, { modes: { staffing: 'delegated' } }], [{ style: 'handsOn' }, { modes: { staffing: 'policy' } }]];
    const s = engine.load(before), order = make(s);
    for (const change of hands) {
      const [first = {}] = change;
      for (const patches of [[...change, order], [order, ...change], [{ ...order, ...first }, ...change.slice(1)]]) expect(everyWithdrawal(engine, before, patches)).toMatchObject([{ why: null }]);
    }
  });
  it('the desk was run apart from staffing, or with a number of people of its own', () => {
    for (const make of [people(2), (x: GameState) => service({ policy: { ...deskOf(x).policy, mode: 'policy', growth: 3 } })(x)]) {
      const s = engine.load(before);
      sign(engine, s, make);
      play(engine, s);
      const bytes = engine.save(s), order = grown(11)(s);
      for (const patches of [[order], [order, { modes: { staffing: 'manual' as const } }, { modes: { staffing: 'delegated' as const } }], [{ style: 'chair' as const }, order]]) expect(everyWithdrawal(engine, bytes, patches)).toMatchObject([{ why: null }]);
    }
  });
  it('it was signed twice: the first of the month is what comes back', () => {
    const s = engine.load(before), first = deskOf(s).policy.growth;
    expect(everyWithdrawal(engine, before, inTurn(engine, before, [grown(9), grown(12), people(3), grown(first)]))).toMatchObject([{ why: null }]);
    sign(engine, s, grown(9), grown(12));
    expect(s.changes.filter((entry) => entry.control.startsWith('kept.'))).toHaveLength(1);
    engine.withdraw(s, refOf(need(engine.signedOrders(s)[0])));
    expect(engine.hash(s)).toBe(engine.hash(engine.load(before)));
  });
  it('it was one of the five beside every other', () => {
    const all = Object.values(FIVE).slice(0, 4);
    for (const makes of [all, [...all].reverse(), [...all, act('runoff')]]) for (const { why } of everyWithdrawal(engine, before, inTurn(engine, before, makes))) expect(why).toBeNull();
  });
  it('offices’ contracts were signed in any order: each keeps its place in the list', () => {
    const s = engine.load(before), county = need(s.franchise).counties[0] ?? 0;
    sign(engine, s, () => ({ offices: [{ county, kind: 'branch' }, { county, kind: 'branch' }] as OfficeOrder[], modes: { funding: 'manual' } }));
    const open = () => s.premises.offices.filter((o) => o.kind === 'branch' && o.closes < 0).map((o) => o.id);
    for (let k = 0; open().length < 3 && k < 30; k++) play(engine, s);
    const [a = 0, b = 0, c = 0] = open();
    expect(open()).toHaveLength(3);
    sign(engine, s, boxes(b, 40));
    play(engine, s);
    const bytes = engine.save(s);
    for (const offices of [[a, b, c], [b, a], [c, b, a], [b, c]]) {
      const outcomes = everyWithdrawal(engine, bytes, inTurn(engine, bytes, offices.map((office, k) => boxes(office, 20 + k))));
      expect(outcomes.map((o) => o.why)).toEqual(offices.map(() => null));
    }
  });
});

describe('a save', () => {
  it('made by a build that kept nothing leaves those orders standing, with the reason', () => {
    for (const make of Object.values(FIVE)) {
      const s = engine.load(before);
      sign(engine, s, make);
      const old = engine.load(engine.save(strip(s))), hash = engine.hash(old), orders = engine.signedOrders(old);
      // Its terms alone leave no trace on a service desk.
      expect(orders).toHaveLength(make === FIVE.service || make === FIVE.people ? 0 : 1);
      for (const order of orders) expect(engine.withdraw(old, refOf(order)).issues[0]?.reason).toMatch(/record of what came before it is not complete/);
      expect(engine.hash(old)).toBe(hash);
    }
  });
  it('is refused where what it kept was altered', () => {
    const s = engine.load(before);
    sign(engine, s, ...Object.values(FIVE).slice(0, 4));
    engine.load(engine.save(s));
    const kept = s.changes.filter((entry) => entry.control.startsWith('kept.'));
    expect(kept).toHaveLength(4);
    const altered = kept.flatMap((row) => [{ ...row, control: 'kept.desk.99' }, { ...row, control: 'kept.else.1' }, { ...row, month: row.month - 1 }, { ...row, to: 1 }, { ...row, to: '{' }, { ...row, to: '{"other":1}' }]);
    for (const wrong of altered) expect(() => engine.load(engine.save({ ...strip(s), changes: [wrong] })), JSON.stringify(wrong)).toThrow(/signed orders replaced/);
    expect(() => engine.load(engine.save({ ...s, changes: [...s.changes, need(kept[0])] }))).toThrow(/signed orders replaced/);
  });
});
