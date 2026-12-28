import { bankConfig, businessOrdersUi, homeUi } from '@denovo/config';
import type { GameState } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { companyBench, lineOf } from '../../../packages/sim/bin/company-lines';
import { handOn } from '../../../packages/sim/src/businesses/hand-on';
import { commonPrices } from '../../../packages/sim/src/corporate/common';
import { mostAtOnce } from '../../../packages/sim/src/businesses/settle';
import { alertLines, answerKey, billsWait, waitingOf } from '../src/home-words';
import { leftText } from '../src/screens/businesses/family/company-orders';
import { payTexts } from '../src/screens/businesses/restart-words';
import { askedText, verdictOf, waitsOf, type BusinessesView } from '../src/screens/businesses/words';
import { WaitsForYou } from '../src/screens/Home';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame } from './business-games';
import { ownerGame } from './owner-game';

/** What only the owner of a company can do with its money, and Home tells once: bills of one at work that it cannot pay, and what is left in one that is over (Stage 35, correction 1 of parts F to H). */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
let b: ReturnType<typeof companyBench>, dry: { readonly bytes: Uint8Array; readonly id: number; readonly other: number };
const viewOf = (s: GameState, engine = b.engine) => engine.businesses(s) as unknown as BusinessesView;
/** As Home asks: what the businesses wait for, with what can be done about the bills of those that wait for their owner. */
const waiting = (s: GameState, engine = b.engine, brief = false) => { const view = viewOf(s, engine); return waitingOf(view, engine.owing(s, billsWait(view), brief)).answers; };
const asked = (s: GameState, id: number, engine = b.engine) => waiting(s, engine).filter((one) => one.id === id);
const month = (s: GameState) => { b.engine.advance(s, { target: { months: 1 }, stopOn: [] }); };
beforeAll(async () => {
  b = companyBench(bankConfig, true, await marketAssets(true));
  // An adviser formed on little, that runs dry and goes on working, beside a swap company with money enough.
  const s = b.opening(), [id = 0, other = 0] = b.authorize(s, lineOf('ria'), lineOf('swapOffice'));
  b.form(s, id, 60_000_000);
  b.form(s, other);
  b.open(s, id);
  for (let k = 0; !viewOf(s).cases.find((one) => one.id === id)?.standing.close?.unpaid; k++) { if (k > 30) throw new Error('it never ran dry'); expect(asked(s, id)).toEqual([]); month(s); }
  dry = { bytes: b.engine.save(s), id, other };
}, 90_000);

describe('bills of a company at work past their date', () => {
  it('wait for its owner on Home with no sum, as one thing for as long as they go on, and its page names them with the order that pays them', () => {
    const s = b.engine.load(dry.bytes), { id } = dry, keys = new Set<string>();
    for (let k = 0; k < 4; k++) {
      const c = need(viewOf(s).cases.find((one) => one.id === id)), [one, ...more] = asked(s, id), pay = need(b.engine.payIn(s, id));
      expect([c.status, more.length]).toEqual(['effective', 0]);
      expect(one).toMatchObject({ what: homeUi.waits.unpaid, link: `#/play/businesses/line/${String(id)}` });
      expect(need(one).what).not.toMatch(/\$/);
      keys.add(answerKey(need(one)));
      // Its page says the same, and holds the order with the one sum there is.
      expect(waitsOf(viewOf(s), c, s.meta.monthIndex, pay).map((row) => row.what)).toContain(homeUi.waits.unpaidHere);
      expect(pay.amount).toBeGreaterThan(0);
      expect(payTexts(pay, false).join(' ')).toContain('paid in now');
      month(s);
    }
    expect(keys.size).toBe(1);
  }, 60_000);
  it('wait no longer once the payment its page proposes is signed, nor while it holds what will pay them', () => {
    const s = b.engine.load(dry.bytes), { id } = dry;
    b.sign(s, b.batch(s, [id, 'capitalize', need(b.engine.payIn(s, id)).proposed]));
    expect(asked(s, id)).toEqual([]);
    for (let k = 0; k < 2; k++) { month(s); expect(asked(s, id)).toEqual([]); }
  });
  it('stop a run of months once, in the month they come', () => {
    const s = b.engine.load(dry.bytes), { id } = dry, keys = (x: GameState) => waiting(x, b.engine, true).map(answerKey);
    b.sign(s, b.batch(s, [id, 'capitalize', need(b.engine.payIn(s, id)).proposed]));
    const came = Array.from({ length: 10 }, () => b.engine.advance(s, { target: { months: 1 }, stopOn: ['businessAnswer'] }, keys).turns.some((turn) => turn.answers?.includes(`${String(id)} pay`)));
    // Paid, it falls short again months later, and goes on so: that is told once.
    expect(came.filter(Boolean)).toHaveLength(1);
    expect(came[0]).toBe(false);
    expect(keys(s)).toContain(`${String(id)} pay`);
  });
  it('are told for next month, as the same thing, where the month’s orders are signed without them', () => {
    const s = b.engine.load(dry.bytes), { id, other } = dry, before = need(asked(s, id)[0]);
    b.sign(s, b.batch(s, [other, 'capitalize', 1_000_000]));
    const now = need(asked(s, id)[0]);
    expect(now.what).toBe(homeUi.waits.unpaidLater);
    expect(answerKey(now)).toBe(answerKey(before));
    expect(payTexts(need(b.engine.payIn(s, id)), false).join(' ')).toContain('As things stand its owner can pay in what it lacks next month.');
  });
  it('are paid by what the next month’s page proposes, where next month is named', () => {
    const s = b.engine.load(dry.bytes), { id, other } = dry;
    b.sign(s, b.batch(s, [other, 'capitalize', 1_000_000]));
    expect(need(b.engine.payIn(s, id)).nextMonth).toBe(true);
    month(s);
    const pay = need(b.engine.payIn(s, id));
    expect([pay.payments, asked(s, id)[0]?.what]).toEqual([1, homeUi.waits.unpaid]);
    b.sign(s, b.batch(s, [id, 'capitalize', pay.proposed]));
    while (s.meta.monthIndex < need(pay.clears)) month(s);
    expect([viewOf(s).cases.find((one) => one.id === id)?.standing.close?.unpaid, asked(s, id)]).toEqual([0, []]);
  });
  it.each([false, true])('are put to the board’s confidence where it lets no sum in, however small (an order for another signed: %s)', (busy) => {
    const s = b.engine.load(dry.bytes), { id, other } = dry, { concern } = bankConfig.governance;
    if (busy) b.sign(s, b.batch(s, [other, 'capitalize', 100_000]));
    s.governance = { ...s.governance, sentiment: concern - 1 };
    if (!busy) expect(b.engine.submitDecisions({ ...s }, b.batch(s, [id, 'capitalize', 100]))).toMatchObject({ ok: false, issues: [{ reason: 'Risk exceeds mandate' }] });
    const form = payTexts(need(b.engine.payIn(s, id)), false).join(' '), home = need(asked(s, id)[0]).what;
    expect(form).toContain('The board’s confidence in you is too low: it agrees to no sum, however small.');
    expect(`${form} ${home}`).not.toMatch(/smaller sum|too large|next month/);
  });
  // One without any cash for good is played below, by orders alone: books altered by hand cannot be played forward.
  it('are not said to be payable now by an owner who can pay nothing this month, restricted or with nothing free, nor passed over in silence; with its closing signed they are asked of nobody', () => {
    const open = () => b.engine.load(dry.bytes), { id } = dry, held = open(), poor = open(), closes = open();
    need(held.organization.parent?.review).restricted = true;
    need(poor.organization.parent?.review).capacity = 0;
    b.sign(closes, b.act(closes, 'runoff', id));
    expect(asked(closes, id).filter((one) => one.money)).toEqual([]);
    for (const [s, what] of [[held, homeUi.waits.soon], [poor, homeUi.waits.soon]] as const) {
      expect(asked(s, id).filter((one) => one.money)).toMatchObject([{ what: what.replace('{by}', homeUi.waits.by.page), money: 'pay' }]);
      const pay = need(b.engine.payIn(s, id));
      expect([pay.amount, pay.payments]).toEqual([0, null]);
      expect(b.engine.submitDecisions(b.engine.load(b.engine.save(open())), b.batch(s, [id, 'capitalize', 1_000_000])).ok).toBe(true);
      expect(b.engine.submitDecisions({ ...s }, b.batch(s, [id, 'capitalize', 1_000_000])).ok).toBe(false);
    }
  });
});

/** What is told of a company's bills on Home, on its page and in the order to pay in: one judgment. */
function told(s: GameState, id: number) {
  const pay = need(b.engine.payIn(s, id)), c = need(viewOf(s).cases.find((one) => one.id === id)), [home, ...more] = asked(s, id), form = payTexts(pay, false).join(' '), page = waitsOf(viewOf(s), c, s.meta.monthIndex, pay).map((row) => row.what), verdict = verdictOf(pay);
  expect([more.length, home?.money]).toEqual([0, 'pay']);
  expect(home?.what).toBe(askedText(c, false, pay));
  expect(page).toContain(askedText(c, true, pay));
  // Home knows only that it waits where nothing has judged it, and says the same thing by the same key.
  expect(answerKey(need(waitingOf(viewOf(s)).answers.find((one) => one.id === id)))).toBe(answerKey(need(home)));
  const { ways } = businessOrdersUi.payIn;
  if (['owner', 'close', 'shut'].includes(verdict)) expect([home?.what, ...page].join(' ')).not.toMatch(/can pay in what it lacks/);
  for (const [key, way] of Object.entries(ways)) if (!['owner', 'close', 'shut'].includes(verdict)) expect([key, form.includes(way)]).toEqual([key, key === verdict]);
  return { pay, verdict, form, home: need(home).what };
}
describe('bills an owner has not the money for', () => {
  let poor: Uint8Array, id = 0, other = 0;
  beforeAll(async () => {
    const made = ownerGame(await marketAssets(true));
    ({ id, other } = made);
    poor = made.engine.save(made.game);
  }, 110_000);
  const open = () => b.engine.load(poor);
  /** New shares of the holding company to a few investors, for so many cents. */
  const sell = (s: GameState, cents: number) => {
    for (let shares = 1000; shares < 1e8; shares = Math.ceil(shares * 1.5)) {
      const quote = commonPrices(b.c, s, shares).find((one) => one.action === 'placement')?.quote;
      if (quote && shares * quote.price >= cents) { b.sign(s, { common: { authorized: true, action: 'placement', issuer: 2, shares, price: quote.price, minimum: 1, settle: s.meta.monthIndex + b.c.config.access.review } }); return; }
    }
    throw new Error('no price');
  };
  it('are never said to be paid by it, in any month, also once it has nothing left', () => {
    const s = open(), keys = new Set<string>(), cash: number[] = [];
    for (let k = 0; k < 6; k++) {
      const { pay, verdict, form } = told(s, id), { payIn } = businessOrdersUi;
      expect([verdict, pay.owner, pay.closes]).toEqual(['owner', 'parent', false]);
      for (const text of [payIn.ways.parent, payIn.ways.closing]) expect(form).toContain(text);
      keys.add(answerKey(need(asked(s, id)[0])));
      cash.push(pay.amount);
      month(s);
    }
    expect(keys.size).toBe(1);
    expect([(cash[0] ?? 0) > 0, cash.at(-1)]).toEqual([true, 0]);
    // The news of such a company leads to its page.
    expect(alertLines([{ month: s.meta.monthIndex, kind: 'organization', severity: 'amber', policy: `ria #${String(id)} queue 1.00, refused 0.00 — cash short` }], viewOf(s), b.engine.owing(s, [id]))[0]).toMatchObject({ kind: 'answer' });
  }, 60_000);
  it('are paid once its owner has been brought money, as told', () => {
    const s = open();
    sell(s, 150_000_000);
    for (let k = 0; asked(s, id).length > 0; k++) {
      expect(k).toBeLessThan(8);
      const { pay, verdict } = told(s, id);
      // As long as the money is on its way that is counted: payments from the month it comes do it.
      expect(['once', 'months', 'soon']).toContain(verdict);
      if (pay.proposed > 0) b.sign(s, b.batch(s, [id, 'capitalize', pay.proposed]));
      month(s);
    }
    expect(b.engine.payIn(s, id)?.payments ?? 0).toBe(0);
    month(s);
    expect([viewOf(s).cases.find((one) => one.id === id)?.standing.close?.unpaid, asked(s, id)]).toEqual([0, []]);
  }, 60_000);
  it.each(['for another company', 'for itself'] as const)('name no month where shares are sold and the month’s order is signed %s: the next brings no money yet, and the months after it do', (whose) => {
    const s = open();
    sell(s, 150_000_000);
    b.sign(s, whose === 'for itself' ? b.batch(s, [id, 'capitalize', need(b.engine.payIn(s, id)).proposed]) : b.batch(s, [other, 'capitalize', 100_000]));
    const pay = need(b.engine.payIn(s, id)), form = payTexts(pay, false).join(' ');
    expect([pay.busy, pay.next, pay.nextMonth, verdictOf(pay)]).toEqual([true, true, false, 'soon']);
    if (whose !== 'for itself') expect(told(s, id).home).toBe(homeUi.waits.soon.replace('{by}', homeUi.waits.by.page));
    expect(form).toContain(businessOrdersUi.payIn.ways.soon);
    expect(form).not.toContain('next month');
    month(s);
    expect(need(b.engine.payIn(s, id)).amount).toBe(0);
    for (let k = 0; asked(s, id).length > 0; k++) {
      expect(k).toBeLessThan(8);
      const { proposed } = need(b.engine.payIn(s, id));
      if (proposed > 0) b.sign(s, b.batch(s, [id, 'capitalize', proposed]));
      month(s);
    }
  }, 60_000);
  /** Closed now, and each month done what its page says: whether it is over after so many. */
  const closed = (s: GameState, months: number) => {
    b.sign(s, b.act(s, 'runoff', id));
    month(s);
    for (let k = 0; k < months; k++) {
      const pay = b.engine.payIn(s, id);
      if (pay?.way?.hand === 'now') b.sign(s, need(handOn(b.c, s, b.caseOf(s, id))).order);
      if (pay && pay.amount > 0) b.sign(s, b.batch(s, [id, 'capitalize', pay.proposed]));
      month(s);
    }
    return need(viewOf(s).cases.find((one) => one.id === id)).standing.finished;
  };
  it('and closing it alone does not end them, but with its owner’s new money does, as told', () => {
    expect(closed(open(), 14)).toBe(false);
    const s = open();
    sell(s, 150_000_000);
    expect(closed(s, 14)).toBe(true);
  }, 90_000);
  it('are judged for the months to come where the month’s orders are signed for another', () => {
    const s = open();
    b.sign(s, b.batch(s, [other, 'capitalize', 100_000]));
    const { pay, verdict, form } = told(s, id);
    expect([verdict, pay.busy, pay.next, pay.closes]).toEqual(['owner', true, false, false]);
    expect(form).toContain(businessOrdersUi.payIn.busyNever);
  });
});
describe('bills of a company the bank itself owns', () => {
  it('wait for more to spare at the bank, or for its closing, each of which does it as told', () => {
    const s = b.opening(), [id = 0] = b.authorize(s, lineOf('swapOffice')), { ways } = businessOrdersUi.payIn;
    b.form(s, id, 60_000_000);
    b.open(s, id);
    for (let k = 0; asked(s, id).length === 0; k++) { if (k > 30) throw new Error('it never ran dry'); month(s); }
    const bytes = b.engine.save(s);
    /** The same with the board keeping so much liquid that the bank has about this much to spare. */
    const sparing = (cents: number) => {
      for (let low = 0.3, high = 0.6; ; ) {
        const floor = (low + high) / 2, x = b.engine.load(bytes);
        b.sign(x, { liquidityLimits: { liquidity: floor } });
        const { cash } = mostAtOnce(b.c, x, b.caseOf(x, id));
        if (Math.abs(cash - cents) < 200_000) return x;
        if (cash > cents) low = floor;
        else high = floor;
      }
    };
    /** The same with the board's floor at this share of what the bank has. */
    const under = (floor: number) => { const x = b.engine.load(bytes); b.sign(x, { liquidityLimits: { liquidity: floor } }); return x; };
    expect(told(s, id).verdict).toBe('once');
    // A little to spare now and more later, as the bank grows: that is counted, signed for or not. What it has over its floor moves with
    // its customers' money, so that no month is named: a payment may fail at the settlement, and one of the months after it does it.
    const little = sparing(1_000_000), some = need(b.engine.payIn(little, id));
    expect([told(little, id).verdict, need(some.payments) > 1, some.held]).toEqual(['months', true, 'cash']);
    b.sign(little, b.batch(little, [id, 'capitalize', 100_000]));
    const signed = need(b.engine.payIn(little, id)), form = payTexts(signed, false).join(' ');
    expect([signed.next, signed.nextMonth]).toEqual([true, false]);
    expect(form).toContain(ways.soon);
    expect(form).not.toContain('next month');
    for (let k = 0; b.engine.payIn(little, id)?.payments !== 0; k++) {
      expect(k).toBeLessThan(12);
      month(little);
      const { proposed = 0 } = b.engine.payIn(little, id) ?? {};
      if (proposed > 0) b.sign(little, b.batch(little, [id, 'capitalize', proposed]));
    }
    const short = under(0.5), least = told(short, id);
    expect([least.verdict, least.pay.owner, least.pay.held]).toEqual(['owner', 'bank', 'cash']);
    expect(least.form).toContain(ways.bank);
    b.sign(short, { liquidityLimits: { liquidity: s.settings.liquidityLimits.liquidity } });
    expect(told(short, id).verdict).toBe('once');
    // Where the bank will have somewhat more to spare it is not carried on, but it is closed.
    const near = under(0.446), close = told(near, id);
    expect([close.verdict, close.pay.closes]).toEqual(['close', true]);
    expect(close.form).toContain(ways.close);
    b.sign(near, b.act(near, 'runoff', id));
    month(near);
    for (let k = 0; !viewOf(near).cases.find((one) => one.id === id)?.standing.finished; k++) {
      expect(k).toBeLessThan(12);
      const pay = b.engine.payIn(near, id);
      if (pay && pay.amount > 0) b.sign(near, b.batch(near, [id, 'capitalize', pay.proposed]));
      month(near);
    }
  }, 90_000);
});

describe('money left in a company that is over', () => {
  it('waits on Home until it is ordered home, though no other business is left, and its page has the order', async () => {
    const { engine, game: s } = BUSINESS_GAMES.windingDown(await marketAssets(false)), id = 2;
    for (let k = 0; !viewOf(s, engine).cases.find((one) => one.id === id)?.standing.finished; k++) { if (k > 24) throw new Error('it never ended'); expect(asked(s, id, engine).filter((one) => one.money)).toEqual([]); engine.advance(s, { target: { months: 1 }, stopOn: [] }); }
    const view = viewOf(s, engine), c = need(view.cases.find((one) => one.id === id)), now = { year: 2029, monthOfYear: 1, period: s.meta.monthIndex }, sum = need(c.entity).distributionCeiling;
    expect(sum).toBeGreaterThan(0);
    expect(asked(s, id, engine)).toMatchObject([{ what: homeUi.waits.left, money: 'send' }]);
    // Of this one alone, with no business left at work.
    expect(textOf(renderToStaticMarkup(<WaitsForYou view={{ ...view, cases: [c] } as BusinessesView} now={now} />))).toContain('It is over, and what is left in it can be sent home, by an order on its page.');
    expect(leftText(c)).toContain('$');
    const key = answerKey(need(asked(s, id, engine)[0])), poor = engine.load(engine.save(s));
    // Asked for as well while the holding company is restricted (27 December 2026, row 31: until then the money waited, and so did this); not while the board lets nothing go.
    need(poor.organization.parent?.review).restricted = true;
    expect(asked(poor, id, engine)).toMatchObject([{ what: homeUi.waits.left, money: 'send' }]);
    poor.governance.sentiment = 0;
    expect(asked(poor, id, engine)).toEqual([]);
    engine.advance(s, { target: { months: 1 }, stopOn: [] });
    expect(answerKey(need(asked(s, id, engine)[0]))).toBe(key);
    expect(engine.submitDecisions(s, { entityOrders: [{ id, month: s.meta.monthIndex, action: 'distribute', amount: sum }] })).toMatchObject({ ok: true });
    expect(asked(s, id, engine)).toEqual([]);
    engine.advance(s, { target: { months: 1 }, stopOn: [] });
    expect(asked(s, id, engine)).toEqual([]);
  }, 90_000);
});

it.each(['group', 'behind', 'owing', 'ownerOwes', 'suspended', 'windingDown', 'dealerCompany', 'smallDealer'] as const satisfies readonly BusinessGame[])('asks for nothing the game would not take: %s', async (name) => {
  const { engine, game: s } = BUSINESS_GAMES[name](await marketAssets(WITH_CLIENTS.has(name)));
  for (let k = 0; k < 8; k++) {
    for (const { id, money } of waiting(s, engine)) if (money) {
      // Where no payment is told to do it, none is asked for.
      if (money === 'pay' && !['once', 'months', 'later'].includes(verdictOf(need(engine.payIn(s, id))))) continue;
      const copy = engine.load(engine.save(s)), most = money === 'send' ? need(viewOf(copy, engine).cases.find((one) => one.id === id)?.entity).distributionCeiling : need(engine.payIn(copy, id)).amount;
      expect([name, id, engine.submitDecisions(copy, { entityOrders: [{ id, month: copy.meta.monthIndex, action: money === 'send' ? 'distribute' : 'capitalize', amount: most }] }).ok]).toEqual([name, id, true]);
    }
    engine.advance(s, { target: { months: 1 }, stopOn: [] });
  }
}, 60_000);
