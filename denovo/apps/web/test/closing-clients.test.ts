import { bankConfig } from '@denovo/config';
import type { Engine, GameState, PayIn } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { companyBench, lineOf } from '../../../packages/sim/bin/company-lines';
import { handOn, serves, settleOf } from '../../../packages/sim/src/businesses/hand-on';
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

/** One month as the page has it: what stands first is settled, those it serves are handed on, and the sum it asks for is paid in. `late`: months the player lets go by before the handing over is signed. */
function doAsTold(s: GameState, id: number, late = { months: 0 }) {
  const pay = engine.payIn(s, id), text = pay ? payTexts(pay, false).join(' ') : '', { way, amount = 0 } = pay ?? {}, c = need(s.businesses.cases.find((one) => one.id === id));
  // The order that comes first is always one the page has, said in the month it is open, and never said to be done in another.
  expect(text.includes('First settle the processor’s statement')).toBe(way?.settle === 'now');
  expect(text.includes('to a successor this month, by the order for that')).toBe(way?.hand === 'now');
  expect(/within two years|Even so/.test(text)).toBe(false);
  // One page, one sum: where more is asked for than is lacking, or something is although nothing is, both panels say what it is for.
  if (pay && amount > 0 && pay.holds > 0) {
    const short = pay.owes - pay.holds, { funded, waits } = page(s, id, pay);
    expect(/bills of the months to come/.test(text)).toBe(amount > short);
    expect(/for bills to come/.test(waits)).toBe(amount > short);
    expect(funded?.why.includes('holds enough to pay it')).toBe(short <= 0);
  }
  if (way?.settle === 'now') b.sign(s, need(settleOf(s, c)));
  let handed = false;
  if (way?.hand === 'now' && late.months-- <= 0) { b.sign(s, need(handOn(b.c, s, c)).order); handed = true; }
  if (amount > 0) b.sign(s, b.batch(s, [id, 'capitalize', amount]));
  if (handed) expect(payTexts(need(engine.payIn(s, id)), false).join(' ')).toMatch(/^(?!.*leave by themselves).*The order that hands those it serves to a successor is signed/);
  b.play(s);
  return { pay, text, handed };
}
const over = (s: GameState, id: number) => page(s, id, null).c.standing.finished;
describe('a closing followed by its page alone, month by month (Stage 35, F1a)', () => {
  it.each([['merchantSub', 0], ['brokerDealer', 0], ['ria', 2], ['agency', 0]] as const)('ends in the month told in every month of it, and is told again to hand on those it serves until that is signed: %s', (line, late) => {
    const { s, id } = closed(line, late), left = { months: 0 }, ends = new Set<number>();
    for (let k = 0; !over(s, id); k++) {
      expect(k).toBeLessThan(20);
      const { pay } = doAsTold(s, id, left);
      if (pay?.ends) ends.add(pay.ends);
    }
    expect([...ends], line).toEqual([s.meta.monthIndex]);
    const slow = closed(line, late), wait = { months: 1 };
    let said = 0, signed = 0;
    for (let k = 0; !over(slow.s, slow.id); k++) {
      expect(k).toBeLessThan(24);
      const { pay, handed } = doAsTold(slow.s, slow.id, wait);
      if (pay?.way?.hand === 'now') said++;
      if (handed) signed++;
    }
    expect([said, signed]).toEqual([2, 1]);
  }, 120_000);

  it('names the statement that has to be settled first, and ends once it is, which it does not without', () => {
    const start = () => {
      const { s, id } = closed('merchantSub'), last = need(s.entityBooks?.services?.desks.find((d) => d.id === id)?.history.at(-1)?.merchant);
      last.carry.held = true;
      return { s, id };
    };
    const { s, id } = start(), first = doAsTold(s, id);
    expect(first.pay?.way?.settle).toBe('now');
    const told = need(first.pay?.ends);
    while (!over(s, id)) { expect(s.meta.monthIndex).toBeLessThan(told); doAsTold(s, id); }
    expect(s.meta.monthIndex).toBe(told);
    const left = start();
    for (let k = 0; k < 12; k++) {
      const pay = engine.payIn(left.s, left.id);
      expect(pay?.way?.settle).toBe('now');
      if (pay && pay.amount > 0) b.sign(left.s, b.batch(left.s, [left.id, 'capitalize', pay.amount]));
      b.play(left.s);
    }
    expect(over(left.s, left.id)).toBe(false);
  }, 60_000);

  it('tells nothing of its end in a month with an incident, and does again once that has passed', () => {
    const { s, id } = closed('ria');
    while (engine.payIn(s, id)?.way?.hand !== 'now') { expect(over(s, id)).toBe(false); doAsTold(s, id); }
    s.incidents.tail = 1;
    const pay = need(engine.payIn(s, id)), text = payTexts(pay, false).join(' ');
    expect(pay).toMatchObject({ ends: null, hands: null, later: [], way: { hand: null, untold: 'incident' } });
    expect(text).toMatch(/interrupts its work\. Nothing can be told of its end while that lasts\./);
    expect(engine.submitDecisions({ ...s }, need(handOn(b.c, s, need(s.businesses.cases.find((one) => one.id === id)))).order).ok).toBe(false);
    b.play(s);
    expect(engine.payIn(s, id)?.way).toMatchObject({ hand: 'now', untold: null });
    for (let k = 0; !over(s, id); k++) { expect(k).toBeLessThan(6); doAsTold(s, id); }
  }, 60_000);
});
