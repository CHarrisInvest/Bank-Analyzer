import { ENFORCEMENT_ACTIONS, INCIDENT_KINDS } from '@denovo/config';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { shocks } from '../bin/long-play';
import { accounts, ownBooks } from '../bin/own-books';
import type { JournalEntry, Ledger } from '../src/accounting/ledger';
import type * as Storms from '../src/businesses/insurer-storms';
import { derivedRng, parseSeed, type Rng } from '../src/core/rng';
import { DISASTERS } from '../src/game/month/parts';
import type { GameState } from '../src/index';
import { need } from './syndication-fixture';

/**
 * Credits the bank leads, loans it has sold parts of by title and guaranteed loans whose covered part is sold, in one group with an
 * insurer, a title company and an agency, through every shock in one month (STATUS item 106): a storm over all three counties, a run, a
 * fraud, a recession, a consent order, another bank's failure and a branch sold. The books of the bank, its holding company and each
 * company are reckoned each month from their journals alone (`bin/own-books.ts`): cash, equity, what stands between them, and each loss once.
 */
const named = vi.hoisted(() => ({ storms: new Map<number, readonly unknown[]>() }));
vi.mock('../src/businesses/insurer-storms', async (load) => ({
  ...(await load<typeof Storms>()),
  drawEvents: (_ends: ArrayLike<number>, draw: Rng) => (named.storms.get(draw.uniform()) ?? []) as Storms.Event[],
}));
afterAll(() => named.storms.clear());

/** An August: the season of storms, with each kind of loan there and a branch left to sell, whose own draw meets a fraud at the highest odds there are. */
const SEED = 1, AT = 61, AFTER = 12;
const game = shocks(SEED, true, (month) => month === AT), { engine, s } = game;
const own = ownBooks(engine, game.config, s);
const closed = (x: GameState) => need(x.industry).closed.filter((n) => n >= 0).length;
const led = (x: GameState) => (x.entityBooks?.syndications ?? []).flatMap((d) => d.book.credits);
const files = (x: GameState) => x.bank.loans.material.loans;
const titles = (x: GameState) => need(need(x.industry).matched).rights.filter((r) => r.loan.listing.lot.owner === 'player');
const guaranteed = (x: GameState) => need(x.entityBooks?.sba?.[0]?.history.at(-1)).stock;
/** What the holders of a led credit have in it: their share of the bank's own piece, rounded down. */
const theirs = (placed: number, retained: number, piece: number) => Number((BigInt(placed) * BigInt(piece)) / BigInt(retained));
function month(faults: string[]) {
  const undo = game.orders(s);
  engine.advanceMonth(s);
  undo?.();
  faults.push(...own.close(s));
}

describe('led, titled and guaranteed loans in one group, through every shock in one month', () => {
  const faults: string[] = [];
  named.storms.set(derivedRng(parseSeed(`SHOCKS-${SEED}`), 'disasters', DISASTERS, AT).uniform(), [{ hazard: 'hurricane', damage: [[0, 0.2], [1, 0.2], [2, 0.1]] }]);
  while (s.meta.monthIndex < AT) month(faults);
  const opened = structuredClone(s), failed = closed(s);
  month(faults);
  const struck = structuredClone(s);

  it('has all three kinds of loan at work as the month opens, and every shock lands in it', () => {
    expect(faults).toEqual([]);
    expect(led(opened).length).toBeGreaterThan(2);
    expect(titles(opened).length).toBeGreaterThan(led(opened).length);
    expect(guaranteed(opened)).toBeGreaterThan(0);
    expect(need(struck.shocks?.struck).filter((x) => x.month === AT).map((x) => x.county)).toEqual([0, 1, 2]);
    expect(struck.runs.player.months).toBeGreaterThan(0);
    expect(struck.incidents.history.filter((x) => x.month === AT).map((x) => INCIDENT_KINDS[x.kind])).toContain('fraud');
    expect(need(struck.macro).inRecession).toBe(true);
    expect(struck.enforcement.action).toBe(ENFORCEMENT_ACTIONS.indexOf('consent'));
    expect(closed(struck)).toBe(failed + 1);
    expect(struck.premises.offices.length).toBe(opened.premises.offices.length - 1);
    expect(struck.premises.month.sold).toBeGreaterThan(0);
  });

  it('ties every book and the group for a year after it, each loss once, and holds the others’ share of each credit to the cent', () => {
    for (let k = 0; k < AFTER && s.status === 'active'; k++) {
      month(faults);
      for (const credit of led(s)) {
        const file = files(s).find((l) => l.id === credit.loan), title = need(need(s.industry).matched).rights.find((r) => r.loan.primary?.loan === credit.loan)?.loan;
        if (file && title && !credit.placements?.length) expect(title.balance - file.balance).toBe(theirs(credit.placed, credit.retained, file.balance));
      }
    }
    expect(faults).toEqual([]);
  });

  /** The month of the shocks again, with one thing made false in its books. */
  it.each<[string, (x: GameState) => void, RegExp]>([
    ['a cent of the bank’s cash', (x) => { move(x.bank.ledger, '1120', 1); }, /^month 61: bank: account 1120/],
    ['a cent of a company’s cash', (x) => { move(need(x.entityBooks?.children[0]).ledger, '1110', -1); }, /: account 1110/],
    ['storm repairs posted a second time, and closed into equity', (x) => { twice(x, 'operations.storms'); }, /repairs after storms/],
    ['the fraud posted a second time, and closed into equity', (x) => { twice(x, 'operations.losses'); }, /losses of \d+, everyday ones and incidents/],
    ['a cent of the participants’ money kept, as a fee', (x) => { const { ledger } = x.bank, { loanServicingFees: fee, cash } = engine.catalog.roles; post(ledger, 'syndications.remitted', [[cash, 1], [fee, -1]]); post(ledger, 'close.again', [[fee, 1], [EARNINGS, -1]], 'close'); }, /of the participants’ money passed on/],
    ['a claim an insurer owes made a cent less, and its cash with it', (x) => { const { ledger } = need(x.entityBooks?.children.find((c) => c.scope === x.entityBooks?.insurers?.[0]?.id)); post(ledger, 'insurer.claims', [['2382', 1], ['8396', -1]]); post(ledger, 'close.x', [['8396', 1], [EARNINGS, -1]], 'close'); }, /it is worth|written down/],
    ['a company worth a dollar more to its owner than it is', (x) => { const owner = need(x.organization.parent).ledger, id = need(x.entityBooks?.children.find((c) => c.owner !== 1)).id; post(owner, 'entity.pickup', [['1690', 100], ['1110', -100]], 'opex', id); }, /its owner has it at/],
  ])('finds %s', (_, falsify, says) => {
    const again = structuredClone(struck), fresh = ownBooks(engine, game.config, opened);
    expect(fresh.close(structuredClone(struck))).toEqual([]);
    falsify(again);
    expect(ownBooks(engine, game.config, opened).close(again).join('\n')).toMatch(says);
  });
});

const codes = accounts(engine);
const EARNINGS = '3210';
const leaf = (code: string) => codes.indexOf(code);
const move = (ledger: Ledger, code: string, amount: number) => { ledger.balances[leaf(code)] = Number(ledger.balances[leaf(code)]) + amount; };
function post(ledger: Ledger, source: string, lines: [string, number][], phase = 'opex', subsidiary?: number) {
  for (const [code, amount] of lines) move(ledger, code, amount);
  const entry = { ...need(ledger.journal.at(-1)), period: AT, phase, source, lines: lines.map(([code, amount]) => ({ account: leaf(code), amount, ...(subsidiary !== undefined && { dims: { subsidiary } }) })) };
  (ledger.journal as unknown as JournalEntry[]).push(entry as unknown as JournalEntry);
}
/** An entry of the month a second time as an honest book would carry it: its accounts move, and its cost is closed into retained earnings. */
function twice(x: GameState, source: string) {
  const { ledger } = x.bank, entry = need(ledger.journal.find((e) => e.period === AT && e.source === source));
  const lines = entry.lines.map((l): [string, number] => [need(codes[l.account]), Number(l.amount)]);
  post(ledger, source, lines);
  const cost = lines.filter(([code]) => !'123'.includes(code.charAt(0))).reduce((n, [, amount]) => n + amount, 0);
  post(ledger, 'close.again', [['8395', -cost], [EARNINGS, cost]], 'close');
}
