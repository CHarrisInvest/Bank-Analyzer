import { bankConfig } from '@denovo/config';
import { afterEach, describe, expect, it } from 'vitest';
import { engine, openDesk, play, sign, tickets } from '../bin/customer-derivatives';
import { terms as municipal } from '../bin/capital-markets';
import { failing } from '../bin/shocks';
import { exposure } from '../src/businesses/powers';
import type { GameState } from '../src/index';
import { parseSeed, derivedRng } from '../src/core/rng';
import { register } from '../src/shocks/companies';
import { shocksProblem } from '../src/shocks/shocks-validation';
import { supplierEntity } from '../src/shocks/suppliers';

/** A swap dealer fails once (Stage 33, M11 and M12): by its own line's draw or as somebody's supplier, and never by both. Only odds are moved, here and in no other file. */
const need = <T>(x: T | undefined | null): T => { if (x === undefined || x === null) throw Error('Missing swap evidence'); return x; };
const { suppliers } = bankConfig.shocks as { suppliers: { annual: number } };
const swaps = bankConfig.swaps as { dealerDefault: number };
const plain = swaps.dealerDefault;
/** The months a failure may last: a save is asked for every one of that many months back. */
const LASTS = bankConfig.shocks.suppliers.months[1];
suppliers.annual = 0;
afterEach(() => { suppliers.annual = 0; swaps.dealerDefault = plain; });
const DEALER = 'clearing', /** The most the formula takes: about a third of them fail each month. */
  SURE = 0.99;
const again = (s: GameState) => { const t = engine.load(engine.save(s)); expect(engine.hash(t)).toBe(engine.hash(s)); return t; };
const last = (s: GameState) => need(need(s.entityBooks?.swaps?.[0]).history.at(-1));
const rows = (s: GameState) => (s.shocks?.suppliers ?? []).filter((row) => row.name === DEALER);
const view = (s: GameState) => engine.shocks(s).suppliers.find((row) => row.name === DEALER);
/** Whether a company's own draw of this month lets it fail at those odds, worked out beside the engine. */
const drawn = (s: GameState, month: number) => derivedRng(parseSeed(s.meta.seed), 'events', supplierEntity(DEALER), month).uniform() < 1 - (1 - SURE) ** (1 / 12);
const booked = (s: GameState) => s.bank.ledger.journal.flatMap((entry) => (entry.source === 'operations.suppliers' ? entry.lines : [])).filter((line) => line.dims?.kind === DEALER);
swaps.dealerDefault = 0;
/** The longest swap a borrower may have is signed and hedged; the save is made on a copy, a month on. */
function hedged(from: GameState): Uint8Array {
  const s = engine.load(engine.save(from));
  const ticket = need(tickets(s).sort((a, b) => b.months - a.months)[0]);
  sign(s, { swaps: { id: 1, month: s.meta.monthIndex, tickets: [ticket] } });
  play(s);
  if (!need(s.entityBooks?.swaps?.[0]).book.pairs[0]?.hedge) throw Error('No hedge');
  return engine.save(s);
}
/** A desk with one hedged swap on its book, and beside it a dealer in municipal bonds that clears through the same company. */
const [alone, shared] = (() => {
  const s = openDesk();
  const bytes = hedged(s);
  const { underwriter } = municipal;
  sign(s, { business: { id: 2, month: s.meta.monthIndex, action: 'launch', terms: { ...municipal, line: 'muniDealer', underwriter: { ...need(underwriter), clearing: DEALER } } as typeof municipal } });
  for (let k = 0; need(s.businesses.cases[1]).status !== 'effective'; k++) {
    if (k > 20) throw Error('Never effective');
    if (need(s.businesses.cases[1]).status === 'expired') sign(s, { business: { id: 2, month: s.meta.monthIndex, action: 'renew' } });
    play(s);
  }
  // A line relies on a company once its opening is paid for.
  play(s);
  sign(s, { entityOrders: [{ id: 2, month: s.meta.monthIndex, action: 'commit', amount: exposure(municipal.route) }] });
  play(s);
  if (!s.entityBooks?.underwriters?.length) throw Error('Never opened');
  return [bytes, hedged(s)] as const;
})();
/** The dealer fails by the swap line's own draw. */
function byItself(bytes: Uint8Array) {
  const s = engine.load(bytes);
  swaps.dealerDefault = 1;
  play(s);
  swaps.dealerDefault = 0;
  expect(last(s).tape.failed).toEqual([DEALER]);
  expect(last(s).flows.some((flow) => flow.bankDefault)).toBe(true);
  return s;
}

describe('a dealer that a swap line alone names', () => {
  it('is no supplier, whatever the odds: its own line draws its failure, and nothing of it is shown as working', () => {
    const s = engine.load(alone);
    expect(register(s, s.meta.monthIndex).some((row) => row.name === DEALER)).toBe(false);
    let would = 0;
    suppliers.annual = SURE;
    for (let k = 0; k < 12; k++) { if (drawn(s, s.meta.monthIndex)) would++; play(s); expect([rows(s), booked(s), view(s), last(s).tape.failed]).toEqual([[], [], undefined, []]); }
    expect(would).toBeGreaterThan(0);
    again(s);
  });
  it('does not fail again as a supplier once its own draw has failed it, and costs nothing more', () => {
    const s = byItself(alone);
    suppliers.annual = SURE;
    let would = 0;
    for (let k = 0; k < 12; k++) { if (drawn(s, s.meta.monthIndex)) would++; play(s); expect([rows(s), booked(s), view(s)]).toEqual([[], [], undefined]); expect(last(s).tape.failed).toEqual([DEALER]); if (k > LASTS) again(s); }
    expect(would).toBeGreaterThan(0);
  });
});
describe('a dealer that another line names too', () => {
  it('failed by the swap line’s draw, is shown as failed, does not fail for the other line, and stops neither', () => {
    const s = byItself(shared);
    expect(view(s)).toMatchObject({ lines: [2], back: null, failed: true });
    suppliers.annual = SURE;
    let would = 0;
    for (let k = 0; k < 12; k++) { if (drawn(s, s.meta.monthIndex)) would++; play(s); expect([rows(s), booked(s)]).toEqual([[], []]); if (k > LASTS) again(s); }
    // Drawn for as the other line's supplier it would have failed again.
    expect(would).toBeGreaterThan(0);
    expect(view(s)?.failed).toBe(true);
  });
  it('failed as the other line’s supplier, does not fail for the swap line while it is down, whose swaps go on', () => {
    const s = engine.load(shared), pairs = () => need(s.entityBooks?.swaps?.[0]).book.pairs.length, until = s.meta.monthIndex + 3;
    // Its failure is written by hand, while the swap is open: down last month, back in three.
    s.shocks = { struck: [], ...s.shocks, suppliers: [{ name: DEALER, month: s.meta.monthIndex - 1, until, cost: 0 }] };
    expect(pairs()).toBe(1);
    expect(view(s)).toMatchObject({ lines: [2], back: until });
    expect(view(s)?.failed).toBeUndefined();
    swaps.dealerDefault = 1;
    while (s.meta.monthIndex < until) { play(s); expect([last(s).tape.failed, pairs()]).toEqual([[], 1]); }
    // Its successor is a company like any other: from then on the swap line's own draw may fail it, once.
    play(s);
    expect(last(s).tape.failed).toEqual([DEALER]);
  });
  it('failed in the very month as the other line’s supplier, does not fail for the swap line in it, and the save says so', () => {
    const s = engine.load(shared);
    let open = 0;
    // As `failing` finds its month, but asking of no more months than a load does: a swap that has run out meanwhile is followed by another.
    const luck = (name: string, at: number) => derivedRng(parseSeed(s.meta.seed), 'events', supplierEntity(name), at).uniform();
    let month = -1;
    for (let k = 0; month < 0; k++) {
      if (k > 60) throw Error('Never fails alone');
      const at = s.meta.monthIndex, names = register(s, at).map((row) => row.name), mine = luck(DEALER, at);
      const next = Math.min(0.31, ...names.flatMap((name) => Array.from({ length: LASTS + 1 }, (_, back) => luck(name, at - 1 - back))), ...names.filter((name) => name !== DEALER).map((name) => luck(name, at)));
      const pairs = need(s.entityBooks?.swaps?.[0]).book.pairs.length, ticket = tickets(s).sort((a, b) => b.months - a.months)[0];
      if (mine < next) { month = at; open = pairs; suppliers.annual = 1 - (1 - (mine + next) / 2) ** 12; swaps.dealerDefault = 1; }
      else if (!pairs && ticket) sign(s, { swaps: { id: 1, month: at, tickets: [ticket] } });
      play(s);
    }
    swaps.dealerDefault = 0;
    // There was a swap for the dealer to fail on.
    expect(open).toBe(1);
    expect([rows(s)[0]?.month, last(s).tape.failed]).toEqual([month, []]);
    again(s);
  });
  it('is refused in a save that has it fail a second time', () => {
    const s = engine.load(shared);
    failing(s, suppliers, DEALER, (x) => play(x), true);
    again(s);
    const x = structuredClone(s), history = need(x.entityBooks?.swaps?.[0]).history;
    // The swap line had seen it fail the month before.
    need(history.at(-2)).tape.failed = [DEALER];
    expect(() => engine.load(engine.save(x))).toThrow();
    // By this rule, whatever else is wrong with such a save.
    const problem = (y: GameState) => shocksProblem(null, engine.catalog.config.shocks, engine.calendar, y, false);
    expect([problem(s), problem(x)]).toEqual([null, 'the outside companies of the save did not fail as it says']);
  });
});
