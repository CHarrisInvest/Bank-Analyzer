/** What holds of every order that can be withdrawn, asked of any orders signed in one month of any game: for the tests of `businesses/withdraw.ts`. */
import { expect } from 'vitest';
import type { BusinessTerms, EntityOrder, ServiceEdits } from '@denovo/config';
import type { DecisionPatch, Engine, GameState, OrderRef, SignedOrder } from '../src/index';

export const nameOf = (o: OrderRef) => `${o.key}.${o.action}`;
export const refOf = ({ key, action, id }: OrderRef): OrderRef => ({ key, action, id });

/** The patch without one of its orders; null where nothing is left of it. */
export function lacking(patch: DecisionPatch, order: SignedOrder): DecisionPatch | null {
  const { key, action, id } = order;
  let rest: { -readonly [K in keyof DecisionPatch]: DecisionPatch[K] } = { ...patch };
  const drop = () => { rest = Object.fromEntries(Object.entries(rest).filter(([name]) => name !== key)); };
  if (key === 'business') {
    const own = patch.business, gone = order.patch.business;
    if (own?.action === action && own.id === gone?.id) drop();
  } else if (key === 'entityOrders') {
    const left = patch.entityOrders?.filter((o) => o.id !== id);
    if (left?.length) rest.entityOrders = left; else drop();
  } else if (key === 'service') {
    const left = patch.service?.lines.filter((line) => line.id !== id);
    if (patch.service && left?.length) rest.service = { ...patch.service, lines: left as unknown as typeof patch.service.lines }; else drop();
  } else if (key === 'treasury') {
    const own = patch.treasury;
    if (own && own.action === action && (own.action === 'boxes' ? own.terms.office : own.id) === id) drop();
  } else if (key === 'allocation' || (patch[key] as { id: number } | undefined)?.id === id) drop();
  return Object.keys(rest).length ? rest : null;
}

export interface Outcome { readonly order: SignedOrder; /** Why the order stood; null where it was taken back. */ readonly why: string | null; readonly first: string | null }

/** Whether the orders that are left were taken without this one as they were taken beside it. */
const same = (never: GameState, full: GameState, gone: SignedOrder) => {
  const proposed = full.businesses.cases.filter((b) => b.status === 'queued' && b.id !== gone.id).map((b) => b.id);
  const left = (s: GameState) => JSON.stringify([proposed.map((id) => s.businesses.cases.find((b) => b.id === id)), s.entityBooks?.pending.filter((o) => o.id !== gone.id)]);
  return left(never) === left(full);
};
/**
 * Signs `patches` one after another on a copy of the game, and asks of each order then signed that its withdrawal gives
 * the game that never signed it, to the bit: at once, from a save, and after the month is played, unless `played` says otherwise. Where it is refused,
 * nothing has moved, and the refusal is right: without the order the bank would not have taken the rest as they were signed, or
 * the order says itself that its past is not on record. An order the bank does not take is left out.
 */
export function everyWithdrawal(engine: Engine, opened: Uint8Array, patches: readonly DecisionPatch[], played = true): Outcome[] {
  const play = (s: GameState) => played && engine.advance(s, { target: { months: 1 }, stopOn: [] });
  const taken: DecisionPatch[] = [], full = engine.load(opened);
  expect(engine.signedOrders(full)).toEqual([]);
  for (const patch of patches) {
    const { governance } = full;
    if (engine.submitDecisions(full, patch).ok) taken.push(patch);
    // A board that says no leaves a minute. The game that never signed the order has none of it either.
    else full.governance = governance;
  }
  const signed = engine.save(full), hash = engine.hash(full);
  return engine.signedOrders(full).map((order) => {
    const label = `${nameOf(order)} of ${taken.map((p) => Object.keys(p).join('+')).join(', ')}`;
    const never = engine.load(opened);
    const rest = taken.flatMap((patch) => lacking(patch, order) ?? []);
    // The rule (`reach` in `businesses/withdraw.ts`): the bank takes the orders that are left in some order of signing, which need not be
    // the one they were signed in. So one refused here, for what another signed after it has since changed, is asked once more below.
    const late = rest.filter((patch) => {
      const { governance } = never, { ok } = engine.submitDecisions(never, patch);
      // What the bank does not take was never signed, so it leaves no minute either.
      if (!ok) never.governance = governance;
      return !ok;
    });
    const stands = late.length === 0;
    const now = engine.load(signed);
    // One of the copies is a save made between the signing and the withdrawal; the other has asked nothing of the disk since.
    const live = { ...full };
    const result = engine.withdraw(live, refOf(order)), later = engine.withdraw(now, refOf(order));
    expect(later, label).toEqual(result);
    if (result.ok) {
      expect(order.why, label).toBeNull();
      for (const patch of late) expect(engine.submitDecisions(never, patch), label + ', asked again').toMatchObject({ ok: true });
      for (const s of [live, now]) expect(engine.hash(s), label).toBe(engine.hash(never));
      expect(engine.withdraw(now, refOf(order)).ok, label + ', twice').toBe(false);
      // The game as it stands is one a save of it would open.
      engine.load(engine.save(now));
      play(now);
      play(never);
      expect(engine.hash(now), label + ', played').toBe(engine.hash(never));
    } else {
      expect(result.issues[0]?.reason, label).toMatch(/\S/);
      for (const s of [live, now]) expect(engine.hash(s), label).toBe(hash);
      if (order.why === null) expect(stands && same(never, full, order), label + ' was refused for nothing: ' + JSON.stringify(result)).toBe(false);
      else expect(result.issues[0]?.reason, label).toBe(order.why);
    }
    return { order, why: result.ok ? null : (result.issues[0]?.reason ?? ''), first: result.first ? nameOf(result.first) : null };
  });
}

export function need<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw Error('Missing evidence');
  return v;
}
export type Orders = Readonly<Record<string, (s: GameState) => DecisionPatch>>;
export const month = (s: GameState) => s.meta.monthIndex;
export const deskOf = (s: GameState, id = 1) => need(s.entityBooks?.services?.desks.find((d) => d.id === id));
export const act = (action: 'runoff' | 'restart' | 'renew' | 'cancel', id = 1) => (s: GameState): DecisionPatch => ({ business: { id, month: month(s), action } });
export const offer = (id = 1) => (s: GameState): DecisionPatch => ({ business: { id, month: month(s), action: 'offer', share: 0.5, askingCents: 1_000_000 } });
export const launch = (terms: BusinessTerms) => (s: GameState): DecisionPatch => ({ business: { id: s.businesses.next, month: month(s), action: 'launch', terms } });
export const convert = (more: object = {}, id = 1) => (s: GameState): DecisionPatch => ({ business: { id, month: month(s), action: 'convert', counterparty: 'lead', bankShare: 0.4, setupCents: 1_000_000, ...more } as never });
export const money = (...orders: [number, EntityOrder['action'], number][]) => (s: GameState): DecisionPatch => ({ entityOrders: orders.map(([id, action, amount]) => ({ id, month: month(s), action, amount })) });
export const service = (row: Partial<ServiceEdits['lines'][number]> = {}, id = 1) => (s: GameState): DecisionPatch => ({ service: { month: month(s), lines: [{ id, policy: deskOf(s, id).policy, ...row }] } });
export const grown = (growth: number, id = 1) => (s: GameState): DecisionPatch => ({ service: { month: month(s), lines: [{ id, policy: { ...deskOf(s, id).policy, growth } }] } });
export const transfer = (key: 'agencyTransfer' | 'trustTransfer' | 'wealthTransfer') => (s: GameState): DecisionPatch => ({
  [key]: { action: 'transfer', id: 1, month: month(s), counterparty: 'successor', cost: 0, clientConsent: true, successorQualified: true },
});
export const sign = (e: Engine, s: GameState, ...makes: ((s: GameState) => DecisionPatch)[]) => {
  for (const make of makes) expect(e.submitDecisions(s, make(s)), JSON.stringify(make(s))).toMatchObject({ ok: true });
};
export const play = (e: Engine, s: GameState, months = 1) => (e.advance(s, { target: { months }, stopOn: [] }), s);
export const staffing = (mode: 'manual' | 'policy' | 'delegated') => (): DecisionPatch => ({ modes: { staffing: mode } });

/** Asks each order alone, and beside every other in both orders of signing: what came of each, by its kind. The month is played after each alone, and after one pair of each. */
export function eachAndEveryPair(e: Engine, s: GameState, orders: Orders) {
  const bytes = e.save(s), base = e.load(bytes), out: Outcome[] = [];
  // Nobody is asked to buy a desk that has no customers yet.
  const given = Object.entries(orders).filter(([name, make]) => name !== 'offer' || e.submitDecisions(e.load(bytes), make(base)).ok).map(([, make]) => make(base));
  for (const [i, a] of given.entries()) {
    const alone = everyWithdrawal(e, bytes, [a]);
    expect(alone.length, JSON.stringify(a)).toBeGreaterThan(0);
    out.push(...alone);
    for (const [j, b] of given.entries()) if (i !== j) out.push(...everyWithdrawal(e, bytes, [a, b], j === i + 1));
  }
  return (kind: string) => {
    const of = out.filter((o) => nameOf(o.order) === kind);
    expect(of.length, kind).toBeGreaterThan(0);
    return { back: of.filter((o) => o.why === null).length, firsts: [...new Set(of.flatMap((o) => o.first ?? []))], whys: [...new Set(of.flatMap((o) => (o.order.why ? [o.order.why] : [])))] };
  };
}
/** Kinds that are taken back whatever stands beside them here. */
export const allBack = (of: ReturnType<typeof eachAndEveryPair>, ...kinds: string[]) => {
  for (const kind of kinds) expect([kind, of(kind).firsts, of(kind).whys, of(kind).back > 0]).toEqual([kind, [], [], true]);
};

/** The patches of these orders, each made out for the game as the ones before it left it: a proposal takes the number then free. */
export function inTurn(engine: Engine, opened: Uint8Array, makes: readonly ((s: GameState) => DecisionPatch)[]): DecisionPatch[] {
  const s = engine.load(opened);
  return makes.map((make) => {
    const patch = make(s);
    engine.submitDecisions(s, patch);
    return patch;
  });
}
/** Takes every order of the month back, each as the refusals before it advise, and ends with the game that signed none. */
export function backToTheOpening(engine: Engine, opened: Uint8Array, patches: readonly DecisionPatch[]) {
  const s = engine.load(opened);
  for (const patch of patches) engine.submitDecisions(s, patch);
  const count = engine.signedOrders(s).length;
  for (let k = 0; engine.signedOrders(s).length > 0; k++) {
    let [order] = engine.signedOrders(s), hops = 0;
    for (let result = engine.withdraw(s, refOf(need(order))); !result.ok; result = engine.withdraw(s, refOf(need(order)))) {
      order = need(result.first);
      expect(hops++, 'advice in a circle').toBeLessThan(count);
    }
    expect(k).toBeLessThan(count);
  }
  expect(engine.hash(s)).toBe(engine.hash(engine.load(opened)));
}
