import { bankConfig } from '@denovo/config';
import type { Engine, GameState, PayIn } from '@denovo/sim';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { companyBench, lineOf } from '../../../packages/sim/bin/company-lines';
import { handOn, serves, settleOf } from '../../../packages/sim/src/businesses/hand-on';
import { owedBefore } from '../../../packages/sim/src/businesses/companies';
import { mostAtOnce } from '../../../packages/sim/src/businesses/settle';
import { answerKey, waitingOf } from '../src/home-words';
import { Waits } from '../src/screens/businesses/BusinessPage';
import { payTexts } from '../src/screens/businesses/restart-words';
import { answersOf, dollars, waitsOf, type Business, type BusinessesView } from '../src/screens/businesses/words';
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
/** A month as the game plays it: `b.play` also wipes what an incident left behind and keeps the examiners away. */
const asPlayed = (s: GameState) => { engine.advance(s, { target: { months: 1 }, stopOn: [] }); };
/** `ready` is done to the state as the closing is signed; `month` plays every month once the company is open. */
function closed(line: string, late = 3, month: (s: GameState) => void = b.play, ready: (s: GameState, id: number) => void = () => undefined): { readonly s: GameState; readonly id: number } {
  const s = b.opening(), id = need(b.authorize(s, lineOf(line))[0]);
  b.form(s, id, FORMED[line] ?? 20_000_000);
  b.open(s, id);
  for (let k = 0; k < 30 && !(owedBefore(s, id, s.meta.monthIndex) > 0 && serves(s, id)); k++) month(s);
  for (let k = 0; k < late; k++) month(s);
  b.sign(s, b.act(s, 'runoff', id));
  ready(s, id);
  month(s);
  return { s, id };
}
const deskIn = (s: GameState, id: number) => need(s.entityBooks?.services?.desks.find((d) => d.id === id));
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
    // Closed as it runs dry it owes too little to be paid yet. Nobody can take its policies over, and its page does not speak of it.
    const dry = closed('limitedAgency', 0), idle = need(engine.payIn(dry.s, dry.id)), said = payTexts(idle, false).join(' ');
    expect(idle).toMatchObject({ amount: 0, tied: true, way: { waits: true } });
    expect(said).toContain('Pay in nothing this month.');
    expect(`${said} ${page(dry.s, dry.id, idle).waits}`).not.toMatch(/successor|handed/);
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

/** Home beside the page, in any month of a closing: one line while the page has something, with the sum owed that the page tells, and no sum to pay. */
function homeBeside(s: GameState, id: number, pay: PayIn | null) {
  const view = engine.businesses(s) as unknown as BusinessesView, { answers, dates } = waitingOf(view), mine = answers.filter((one) => one.id === id), c = need(view.cases.find((one) => one.id === id));
  expect(dates.filter((one) => one.id === id)).toEqual([]);
  expect(mine.map((one) => one.what), `month ${String(s.meta.monthIndex)}`).toEqual(!pay ? [] : [`It is winding down and owes ${pay.owes > 0 ? dollars(pay.owes) : 'nothing now'}. Its page says what to do this month`]);
  const panel = renderToStaticMarkup(createElement(Waits, { view, business: c, now: { year: 2030, monthOfYear: 1, period: s.meta.monthIndex }, pay }));
  if (pay && pay.owes > 0) expect(panel).not.toContain('Nothing has a date');
  return { panel, key: mine[0] ? answerKey(mine[0]) : null };
}
/** One month as the page has it: what stands first is settled, those it serves are handed on, and the sum it asks for is paid in. `late`: months the player lets go by before the handing over is signed; `month` plays one. */
function doAsTold(s: GameState, id: number, late = { months: 0 }, month: (s: GameState) => void = b.play) {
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
  // Payments to come are named only where they were seen to end it, and no month for those it serves while others wait to be served first.
  const { waits: listed } = page(s, id, pay);
  if (pay?.ends === null) expect(text + listed).not.toMatch(/It will need more|pay in about \$|about \$[\d,.]+ in |, the last in|can be handed to a successor|It has then wound down/);
  if (s.entityBooks?.services?.desks.find((d) => d.id === id)?.history.at(-1)?.queue && !pay?.tied) {
    expect(text).toContain('Customers still wait to be served, and they come first');
    expect(text).not.toContain('those it serves can be handed to a successor');
    expect(listed.includes('can be handed to a successor')).toBe(pay?.hands !== null);
    expect(listed.includes('once no customer waits to be served')).toBe(pay?.hands !== null);
  } else expect(text + listed).not.toMatch(/wait to be served|waits to be served/);
  homeBeside(s, id, pay);
  if (way?.settle === 'now') b.sign(s, need(settleOf(s, c)));
  let handed = false;
  if (way?.hand === 'now' && late.months-- <= 0) { b.sign(s, need(handOn(b.c, s, c)).order); handed = true; }
  if (amount > 0) b.sign(s, b.batch(s, [id, 'capitalize', amount]));
  if (handed) expect(payTexts(need(engine.payIn(s, id)), false).join(' ')).toMatch(/^(?!.*leave by themselves).*The order that hands those it serves to a successor is signed/);
  month(s);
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

  it('names no payment to come, no count and no last month where its owner is short of cash, only the sum of this month and why no end is told', () => {
    const { s, id } = closed('advisory', 12, asPlayed), c = need(s.businesses.cases.find((one) => one.id === id)), usual = s.settings.liquidityLimits;
    // The board keeps nearly all of the group's cash, but for some $60,000.
    const spare = (liquidity: number) => { s.settings.liquidityLimits = { ...usual, liquidity }; return mostAtOnce(b.c, s, c).cash; };
    let low = 0.05, high = 0.99;
    for (let k = 0; k < 40; k++) { const middle = (low + high) / 2; if (spare(middle) > 6_000_000) low = middle; else high = middle; }
    expect(spare(low)).toBeLessThan(6_100_000);
    const pay = need(engine.payIn(s, id)), text = payTexts(pay, false).join(' ');
    expect(pay).toMatchObject({ held: 'cash', ends: null, payments: null, hands: null, later: [], way: { untold: 'owner' } });
    expect(text).toMatch(/Its owner can spare no more than \$(59|60),\d{3}(\.\d\d)? now\. No end can be told yet: played on as things stand, its owner could not pay in all it needs in time\. It may be able to pay in more than that shows\./);
    expect(text).not.toMatch(/It will need more|about \$[\d,]+ in |, the last in|payments/);
    // "What waits" on its page has one sum, and none after it; Home has none to pay.
    expect(page(s, id, pay).waits.match(/is to pay in/g)).toHaveLength(1);
    expect(page(s, id, pay).waits).not.toMatch(/pay in about/);
    homeBeside(s, id, pay);
    // With nothing to spare at all nothing is to be done this month: the panel says what it owes and the form's reason.
    s.settings.liquidityLimits = { ...usual, liquidity: 0.99 };
    const none = need(engine.payIn(s, id)), { panel } = homeBeside(s, id, none);
    expect([none.amount, page(s, id, none).waits]).toEqual([0, '']);
    expect(panel).toMatch(/It owes \$[\d,.]+ past its date, and holds \$0 of its own\. Its owner can put nothing in now: the board does not consent, or there is no cash to spare\./);
    spare(low);
    // Every month of it says so until an end is seen, and then names what is to come.
    for (let k = 0; k < 3; k++) doAsTold(s, id, { months: 0 }, asPlayed);
    s.settings.liquidityLimits = usual;
    const told = need(engine.payIn(s, id));
    expect(told.ends).not.toBeNull();
    for (let k = 0; !over(s, id); k++) { expect(k).toBeLessThan(24); doAsTold(s, id, { months: 0 }, asPlayed); }
    expect(s.meta.monthIndex).toBe(told.ends);
  }, 60_000);

  /**
   * What each month took from a company closed 12 months after it ran dry, read from its ledger once the month was played, against
   * the last sum its page asked for that was no longer all it owed: that one has to carry it to its end.
   */
  const lastSum = (ready?: (s: GameState, id: number) => void) => {
    const { s, id } = closed('ria', 12, asPlayed, ready), took: number[] = [];
    let last: { readonly owes: number; readonly holds: number; readonly amount: number } | null = null, more = 0, waited = 0, short = 0;
    for (let k = 0; !over(s, id); k++) {
      expect(k).toBeLessThan(24);
      const { team, history } = deskIn(s, id);
      if (history.at(-1)?.queue) waited++;
      if (team.producers < 2 && history.at(-1)?.stock) short++;
      const { pay } = doAsTold(s, id, { months: 0 }, asPlayed);
      if (last) { took.push(-need(b.child(s, id).ledger.periods.at(-1)).netIncome); more += pay?.amount ?? 0; }
      else if (pay && pay.amount > 0 && pay.amount < pay.owes) { last = pay; took.push(-need(b.child(s, id).ledger.periods.at(-1)).netIncome); }
    }
    return { ...need(last), took, more, waited, short, left: b.cash(s, id) };
  };
  it.each([['its people are there: the bills until those it serves are handed on, and those after', undefined, 4], ['one of its two people has left: the months until another comes as well', (s: GameState, id: number) => { deskIn(s, id).team.producers = 1; }, 5]] as const)('asks for what its months then cost, and for no more than a tenth over: %s', (_, ready, months) => {
    const { owes, holds, amount, took, more, waited, short, left } = lastSum(ready), all = took.reduce((sum, one) => sum + one, 0);
    expect([took.length, more, waited > 0, short > 0]).toEqual([months, 0, ready !== undefined, ready !== undefined]);
    // By hand: what it owes, and every month's bills to the last, less what it holds. That much was asked for, and what was over is what is left.
    const needed = owes + all - holds;
    expect(amount - needed).toBe(left);
    expect(left).toBeGreaterThanOrEqual(0);
    expect(left).toBeLessThan((owes + all) / 10);
  }, 60_000);

  it('asks for nothing before those who wait can be served: with too few people it is over by four payments, not by paying for all of it twice', () => {
    const { s, id } = closed('ria', 1, asPlayed, (x, one) => { deskIn(x, one).team.producers = 1; x.incidents.tail = 1; });
    let payments = 0, paid = 0, waited = 0, until: number | null = null;
    for (let k = 0; !over(s, id); k++) {
      expect(k).toBeLessThan(24);
      const { pay } = doAsTold(s, id, { months: 0 }, asPlayed);
      if (pay?.way?.lacks === 'service') waited++;
      if (pay && pay.amount > 0) { payments++; paid += pay.amount; }
      until = pay?.ends ?? until;
    }
    expect(waited).toBeGreaterThan(3);
    expect(payments).toBe(4);
    expect(paid).toBeLessThan(70_000_000);
    expect(until).toBe(s.meta.monthIndex);
  }, 60_000);

  it('is told to pay nothing and to hand on nobody while depositors run on the bank, and is told again once they do not', () => {
    const { s, id } = closed('ria', 12, asPlayed), { months, score, severity } = s.runs.player;
    const during = () => {
      Object.assign(s.runs.player, { months: 1, score: 100, severity: 0.02 });
      const pay = need(engine.payIn(s, id)), text = payTexts(pay, false).join(' ');
      Object.assign(s.runs.player, { months, score, severity });
      expect(pay).toMatchObject({ amount: 0, ends: null, hands: null, later: [], way: { hand: null, untold: 'run' } });
      expect(text).toContain('Depositors are leaving the bank.');
      expect(text).not.toMatch(/Pay in \$|Hand those it serves/);
      return text;
    };
    // It owes, and would be asked for all of it otherwise.
    expect(need(engine.payIn(s, id)).amount).toBeGreaterThan(0);
    expect(during()).toContain('Pay in nothing until that has passed.');
    while (engine.payIn(s, id)?.way?.hand !== 'now') { expect(over(s, id)).toBe(false); doAsTold(s, id, { months: 0 }, asPlayed); }
    expect(during()).toContain('It owes nothing past its date, so nothing is to be paid in this month.');
    for (let k = 0; !over(s, id); k++) { expect(k).toBeLessThan(6); doAsTold(s, id, { months: 0 }, asPlayed); }
  }, 60_000);

  it.each([['ria', 12, 1], ['brokerDealer', 0, 2], ['merchantSub', 3, 2], ['agency', 0, 2], ['title', 3, 2]] as const)('is one thing that waits on Home from its closing to its end, whatever it owes, and stops the months once: %s, %d months late, with %d people', (line, late, people) => {
    // Closed and not yet played: the stop reads Home's own list after each month, as the game's host does.
    const s = b.opening(), id = need(b.authorize(s, lineOf(line))[0]), keys = (x: GameState) => waitingOf(engine.businesses(x) as unknown as BusinessesView).answers.map(answerKey);
    b.form(s, id, FORMED[line] ?? 20_000_000);
    b.open(s, id);
    for (let k = 0; k < 30 && !(owedBefore(s, id, s.meta.monthIndex) > 0 && serves(s, id)); k++) asPlayed(s);
    for (let k = 0; k < late; k++) asPlayed(s);
    expect(keys(s)).not.toContain(`${String(id)} closing`);
    b.sign(s, b.act(s, 'runoff', id));
    if (people === 1) deskIn(s, id).team.producers = 1;
    let stops = 0;
    const month = (x: GameState) => { stops += engine.advance(x, { target: { months: 1 }, stopOn: ['businessAnswer'] }, keys).turns.filter((turn) => turn.answers?.includes(`${String(id)} closing`)).length; };
    month(s);
    expect(stops).toBe(1);
    for (let k = 0; !over(s, id); k++) { expect(k).toBeLessThan(24); doAsTold(s, id, { months: 0 }, month); }
    expect(stops).toBe(1);
    expect(keys(s)).not.toContain(`${String(id)} closing`);
  }, 60_000);
});
