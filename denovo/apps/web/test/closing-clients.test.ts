import { bankConfig } from '@denovo/config';
import type { Engine, GameState, PayIn } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { companyBench, lineOf } from '../../../packages/sim/bin/company-lines';
import { handOn, serves } from '../../../packages/sim/src/businesses/hand-on';
import { owedBefore } from '../../../packages/sim/src/businesses/companies';
import { payTexts } from '../src/screens/businesses/restart-words';
import { answersOf, waitsOf, type Business, type BusinessesView } from '../src/screens/businesses/words';
import { marketAssets } from './business-games';

/** A company closed in debt while it still serves clients (Stage 35, corrections of part E, round 2: reviewer 3's finding 1): paid as its page says and nothing else, its clients handed on when the page says they can be, and played to its end. */
const need = <T>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error('missing');
  return value;
};
/** What each is formed on, cents: little enough that it runs dry with clients to serve. */
const FORMED: Readonly<Record<string, number>> = { merchantSub: 6_000_000, merchantCompany: 6_000_000, brokerDealer: 60_000_000, ria: 60_000_000, advisory: 60_000_000, agency: 20_000_000, settlement: 15_000_000, title: 15_000_000 };
/** Those whose clients an order of the page moves; the files of a closing are closed. Credit insurance on the bank's loans has a test of its own. */
const HANDED = ['merchantSub', 'merchantCompany', 'brokerDealer', 'ria', 'advisory', 'agency'];
let b: ReturnType<typeof companyBench>, engine: Engine;
beforeAll(async () => {
  b = companyBench(bankConfig, true, await marketAssets(true));
  engine = b.engine;
}, 60_000);
function closed(line: string, late = 3): { readonly s: GameState; readonly id: number } {
  const s = b.opening(), id = need(b.authorize(s, lineOf(line))[0]);
  b.form(s, id, FORMED[line] ?? 20_000_000);
  b.open(s, id);
  for (let k = 0; k < 30 && !(owedBefore(s, id, s.meta.monthIndex) > 0 && serves(s, id)); k++) b.play(s);
  b.play(s, late);
  b.sign(s, b.act(s, 'runoff', id));
  b.play(s);
  return { s, id };
}
const page = (s: GameState, id: number, pay: PayIn | null) => {
  const view = engine.businesses(s) as unknown as BusinessesView, c: Business = need(view.cases.find((one) => one.id === id));
  return { c, funded: answersOf(view, c).find((row) => row.asks === 'Funded'), waits: waitsOf(view, c, view.month, pay).map((row) => row.what).join(' ') };
};

describe('a company that closes in debt while it still serves clients', () => {
  it.each(Object.keys(FORMED).flatMap((line) => [[line, 3], [line, 0]] as const))('is over in the month told, paid and handed on as told and not otherwise: %s, closed %d months after it ran dry', (line, late) => {
    const { s, id } = closed(line, late), before = engine.hash(s), told = need(engine.payIn(s, id)), start = s.meta.monthIndex;
    expect(engine.hash(s)).toBe(before);
    expect(told).toMatchObject({ winding: true, busy: false, held: null });
    expect(need(told.ends) - start, line).toBeLessThanOrEqual(12);
    expect(told.hands !== null, line).toBe(HANDED.includes(line));
    let payments = 0, handed: number | null = null;
    for (;;) {
      const now = s.meta.monthIndex, pay = engine.payIn(s, id), { c, funded, waits } = page(s, id, pay);
      if (c.standing.finished) break;
      expect(now - start, line).toBeLessThan(20);
      if (pay) {
        const text = payTexts(pay, false).join(' ');
        // The panels ask for one sum, and for none where none is asked.
        expect(/Its owner is to pay in (the )?\$[\d,]+( it owes)?: it cannot/.test(waits), text).toBe(pay.amount > 0);
        if (pay.owes > 0) expect(funded?.answer, text).toBe(pay.holds >= pay.owes ? 'Not yet' : 'No');
        expect(text).not.toContain('Even so');
        if (pay.hands === now) expect(text).toContain('Hand those it serves to a successor this month');
        expect([pay.hands ?? handed, pay.ends], line).toEqual([told.hands, told.ends]);
      }
      const order = handOn(b.c, s, need(s.businesses.cases.find((one) => one.id === id)));
      if (told.hands !== null && now < told.hands && order) {
        // Before that the order is refused, or, of merchants, signed and not carried out for want of money.
        const early = engine.load(engine.save(s));
        if (engine.submitDecisions(early, order.order).ok) {
          b.play(early);
          expect(serves(early, id), `${line} ${String(now)}`).toBe(true);
        }
      }
      if (now === told.hands) {
        expect(engine.submitDecisions(s, need(order).order).ok, line).toBe(true);
        handed = now;
      }
      if (pay && pay.amount > 0) {
        b.sign(s, b.batch(s, [id, 'capitalize', pay.proposed]));
        payments++;
      }
      b.play(s);
    }
    expect(handed).toBe(told.hands);
    expect([s.meta.monthIndex, payments], line).toEqual([told.ends, told.payments]);
  }, 60_000);

  it('is told no month where what it serves ends with loans of the bank, and is over once it is paid as its bills come', () => {
    const { s, id } = closed('limitedAgency');
    expect(need(engine.payIn(s, id))).toMatchObject({ tied: true, ends: null, hands: null, later: [] });
    for (let k = 0; !page(s, id, null).c.standing.finished; k++) {
      expect(k).toBeLessThan(24);
      const pay = engine.payIn(s, id);
      if (pay?.tied) expect(payTexts(pay, false).join(' ')).toMatch(/no month can be told for its end/);
      if (pay && pay.amount > 0) b.sign(s, b.batch(s, [id, 'capitalize', pay.proposed]));
      b.play(s);
    }
  }, 60_000);

  it('is asked for no more than would end it: a payment less, or one missed, does not', () => {
    const { s, id } = closed('brokerDealer'), told = need(engine.payIn(s, id));
    b.sign(s, b.batch(s, [id, 'capitalize', told.proposed]));
    for (let k = 0; k < 12; k++) b.play(s);
    expect(page(s, id, null).c.standing.finished).toBe(false);
  }, 60_000);
});
