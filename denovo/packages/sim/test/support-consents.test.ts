// An answer to a request for support and a contribution of the holding company's own: two consents of one kind (review 1.3).
import { bankConfig, type Offering } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { createEngine, marketRatesFromMacro, money, type GameState, type NewGameSetup } from '../src/index';
import { companyBench, lineOf } from '../bin/company-lines';

// Same bank and parent financing as entity-books.test.ts.
const $ = money.fromDollars;
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363,
  interestOnReserves: 0.0365,
  sofr: 0.0363,
  primeRate: 0.0675,
  mortgage30y: 0.0649,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0411,
  treasury5y: 0.0421,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
});
const setup: NewGameSetup = {
  seed: 'APPLICATIONS-1',
  bankName: 'Test Bank',
  homeState: 'CA',
  countyDeposits: 2_000_000_000,
  commonStock: $(3_000_000),
  surplus: $(27_000_000),
  preOpeningCosts: $(1_500_000),
  rates,
};
const engine = createEngine(bankConfig, { checkInvariants: true });

const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
function offer(s: GameState, action: Offering['action'] = 'placement', shares = 300000): Offering {
  const q = engine.common(s).prices.find((p) => p.action === action)?.quote;
  if (!q) throw Error('Missing quote');
  return {
    authorized: true,
    action,
    shares,
    issuer: s.organization.parent ? 2 : 1,
    price: q.price,
    minimum: 1,
    settle: s.meta.monthIndex + 2,
  };
}

function funded(setupForGame: NewGameSetup) {
  const s = engine.newGame(setupForGame);
  expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
  play(s, 4);
  expect(engine.submitDecisions(s, { common: offer(s) }).ok).toBe(true);
  play(s, 4);
  return s;
}
const instrument = { entity: 2, action: 'contribute', authorized: true, amount: $(1000) } as const;

it('keeps an accepted response to a support request playable', () => {
  const s = funded({ ...setup, countyDeposits: 50_000_000_000 });
  play(s, 8);
  expect(s.organization.parent?.review?.request?.status).toBe('requested');
  expect(engine.submitDecisions(s, { filings: { support: $(1000) } }).ok).toBe(true);
  // The second command may safely be rejected. No combination should break the accepted response.
  const attempted = engine.submitDecisions(s, { instrument });
  const checks = {
    load: () => engine.load(engine.save(s)),
    forecast: () => engine.forecast(s, { months: 4 }),
    advance: () => engine.advanceMonth(s),
  };
  const failures: Record<string, string> = {};
  for (const [name, check] of Object.entries(checks)) {
    try { check(); } catch (e) { failures[name] = String(e); }
  }
  expect(failures, JSON.stringify(attempted)).toEqual({});
});

it('keeps a contribution mandate when filing to change charter', () => {
  const s = funded(setup);
  expect(engine.submitDecisions(s, { instrument }).ok).toBe(true);
  expect(engine.submitDecisions(s, { filings: { charter: 'national' } }).ok).toBe(true);
  expect(s.governance.minutes.findLast(m => m.proposal.terms.includes('contribute'))?.withdrawn).toBe(false);
});

/** The bank grows past its capital, and in month 15 its holding company is asked to support it: with an answer open, and the free cash there is. */
const base = (() => { let made: GameState | null = null; return () => { if (!made) { made = funded({ ...setup, countyDeposits: 50_000_000_000 }); play(made, 8); } return structuredClone(made); }; })();
const bare = createEngine(bankConfig, { checkInvariants: false });
const room = (s: GameState) => s.organization.parent?.review?.capacity ?? NaN;
/** The most either may be as the screens show it: what is free, less the other and every bill of the company's own that falls due before it is paid (item 167). */
const mostAnswer = (s: GameState) => engine.organization(s).responseLimit ?? NaN, mostOwn = (s: GameState) => engine.organization(s).contributionLimit ?? NaN;
/** A bill nobody knew of as the promise was signed: the holding company asks for a rating, whose yearly fee is due that month. */
const unforeseen = (s: GameState) => { expect(engine.submitDecisions(s, { rating: { entity: 2, action: 'request', authorized: true } }).ok).toBe(true); };
const SHORT = { status: 'denied', reason: 'Support cash committed or unavailable' };
/** Signs these in this order, each as a patch of its own; the filings editor always sends the whole queue. */
const answer = (s: GameState, amount: number, more: object = {}) => engine.submitDecisions(s, { filings: { support: amount, ...more } }).ok;
const own = (s: GameState, amount: number) => engine.submitDecisions(s, { instrument: { ...instrument, amount } }).ok;
const minute = (s: GameState, amount: number, contribution: boolean) => s.governance.minutes.findLast((m) => m.proposal.kind === 'support' && m.accepted && m.proposal.amount === amount && m.proposal.terms.includes('contribute') === contribution);
const parentCash = (s: GameState) => engine.organization(s).books?.parent.cash ?? NaN;
const surplus = (s: GameState) => -Number(s.bank.ledger.balances[engine.catalog.chart.leaves.findIndex((leaf) => leaf.code === engine.catalog.roles.surplus)]);
/** Saved and opened, sent to the forecaster, and played on by both copies alike, with the checks and as the web build plays, without. */
function sound(s: GameState, months: number) {
  const copy = engine.load(engine.save(s)), web = bare.load(engine.save(s));
  engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(s, { months: 4 }).months).toHaveLength(4);
  for (let k = 0; k < months; k++) {
    play(s); play(copy); bare.advance(web, { target: { months: 1 }, stopOn: [] });
    expect([engine.hash(copy), engine.hash(web)]).toEqual([engine.hash(s), engine.hash(s)]);
    engine.load(engine.save(s));
  }
}

const held = (x: GameState) => x.governance.minutes.filter((m) => m.month === x.meta.monthIndex && m.accepted && !m.withdrawn && m.effective === null).map((m) => [m.proposal.kind, m.proposal.amount ?? null]);

describe('an answer to a request for support and a contribution of the company’s own', () => {
  const A = $(400_000), B = $(300_000);
  it.each([
    ['the answer first', (s: GameState) => answer(s, A) && own(s, B)],
    ['the contribution first', (s: GameState) => own(s, B) && answer(s, A)],
    ['both at once', (s: GameState) => engine.submitDecisions(s, { filings: { support: A }, instrument: { ...instrument, amount: B } }).ok],
  ] as const)('are both signed and both paid, %s, each on its own consent and out of the company’s cash', (_, signs) => {
    const s = base(), without = base(), month = s.meta.monthIndex;
    expect(signs(s)).toBe(true);
    expect([minute(s, A, false)?.withdrawn, minute(s, B, true)?.withdrawn]).toEqual([false, false]);
    sound(s, 2); play(without, 2);
    // Its own is paid once the Federal Reserve has looked at it, the answer a month after it is approved.
    expect(s.bank.finance.orders.at(-1)?.status).toBe('settled');
    expect([parentCash(without) - parentCash(s), surplus(s) - surplus(without)]).toEqual([B, B]);
    expect([minute(s, A, false)?.effective, minute(s, B, true)?.effective]).toEqual([null, month + 1]);
    sound(s, 1); play(without);
    expect(s.organization.parent?.review?.settled).toBe(A);
    expect([parentCash(without) - parentCash(s), surplus(s) - surplus(without)]).toEqual([A + B, A + B]);
    expect([minute(s, A, false)?.effective, minute(s, B, true)?.effective]).toEqual([month + 2, month + 1]);
  });
  it('are held to one purse, to the cent: what is taken is paid, and a cent more is refused as it is signed', () => {
    for (const [first, second, most] of [[answer, own, mostOwn], [own, answer, mostAnswer]] as const) {
      for (const over of [-1, 0, 1]) {
        const s = base();
        expect(first(s, A)).toBe(true);
        const amount = most(s) + over, taken = second(s, amount);
        expect(taken).toBe(over <= 0);
        // What was signed first stands, and what was refused left nothing behind.
        expect(minute(s, A, first === own)?.withdrawn).toBe(false);
        if (over < 0) { play(s, 3); } else sound(s, 3);
        const [answered, given] = first === answer ? [A, taken ? amount : 0] : [taken ? amount : 0, A];
        expect([s.organization.parent?.review?.settled, s.bank.finance.orders.filter((o) => o.command.action === 'contribute').map((o) => [o.status, o.command.amount])]).toEqual([answered, given ? [['settled', given]] : []]);
      }
    }
  });
  it.each([['an answer', answer, mostAnswer], ['a contribution', own, mostOwn]] as const)('may each be all there is once the company’s own bills are paid, and no cent more: %s', (_, signs, most) => {
    for (const over of [-1, 0, 1]) {
      const s = base(), amount = most(s) + over;
      expect(signs(s, amount)).toBe(over <= 0);
      if (over > 0) continue;
      sound(s, 3);
      expect(signs === answer ? s.organization.parent?.review?.settled : s.bank.finance.orders.at(-1)).toEqual(signs === answer ? amount : expect.objectContaining({ status: 'settled' }));
      // Nothing was left over that the reckoning kept back: a month's own bills, and no more than that.
      expect(room(s)).toBeLessThan($(5_000));
    }
  });
  it('counts what the company’s own debt costs, and what of it comes due, among its bills', () => {
    const s = funded(setup);
    expect(engine.submitDecisions(s, { instrument: { authorized: true, entity: 2, action: 'issue', kind: 'term', rate: 'fixed', months: 12, amount: $(2_000_000) } }).ok).toBe(true);
    play(s, 2);
    expect(s.bank.finance.issues.at(-1)?.terms.entity).toBe(2);
    const from = s.meta.monthIndex;
    // Over a quarter's payment of interest, and over the month the loan itself is due.
    for (const at of [0, 1, 2, 9, 10, 11]) {
      while (s.meta.monthIndex < from + at) play(s);
      const x = structuredClone(s), most = mostOwn(x);
      if (most <= 0) continue;
      expect(own(structuredClone(x), most + 1)).toBe(false);
      expect(own(x, most)).toBe(true);
      play(x, 2);
      expect([at, x.bank.finance.orders.at(-1)?.status]).toEqual([at, 'settled']);
    }
  });
  it('leaves the answer its cash while it waits, and pays both where both are signed for what there is', () => {
    const s = base(), month = s.meta.monthIndex;
    expect(answer(s, A)).toBe(true);
    play(s);
    expect(s.organization.parent?.review?.request?.status).toBe('pending');
    const at = mostOwn(s);
    expect(own(structuredClone(s), at + 1)).toBe(false);
    expect(own(s, at)).toBe(true);
    sound(s, 2);
    expect(s.organization.parent?.review?.settled).toBe(A);
    expect([s.bank.finance.orders.at(-1)?.status, minute(s, A, false)?.effective]).toEqual(['settled', month + 2]);
  });
  it('withdraws the consent of a filing that is changed or taken back, and no other', () => {
    const s = base();
    expect(own(s, B)).toBe(true);
    expect(answer(s, A)).toBe(true);
    // A filing the board is not asked about, beside the two, and taken back.
    expect(answer(s, A, { planAmendment: { assets: 1.2 } })).toBe(true);
    expect(held(s)).toEqual([['support', B], ['support', A]]);
    sound(structuredClone(s), 2);
    expect(answer(s, A)).toBe(true);
    expect(held(s)).toEqual([['support', B], ['support', A]]);
    // The answer changed, then taken back altogether.
    expect(answer(s, A + 100)).toBe(true);
    expect(held(s)).toEqual([['support', B], ['support', A + 100]]);
    sound(structuredClone(s), 1);
    expect(engine.submitDecisions(s, { filings: {} }).ok).toBe(true);
    expect(held(s)).toEqual([['support', B]]);
    sound(s, 2);
    expect(s.bank.finance.orders.at(-1)?.status).toBe('settled');
  });  it('leaves a contribution alone where another charter is filed for, and where that is taken back', () => {
    const s = funded(setup), month = s.meta.monthIndex;
    expect(own(s, B)).toBe(true);
    expect(engine.submitDecisions(s, { filings: { charter: 'national' } }).ok).toBe(true);
    expect(held(s)).toEqual([['support', B], ['charter', null]]);
    const filed = structuredClone(s);
    expect(engine.submitDecisions(s, { filings: {} }).ok).toBe(true);
    expect(held(s)).toEqual([['support', B]]);
    for (const x of [s, filed]) {
      sound(x, 2);
      expect([x.bank.finance.orders.at(-1)?.status, minute(x, B, true)?.effective]).toEqual(['settled', month + 1]);
    }
  });
  const order = (s: GameState) => s.bank.finance.orders.at(-1), paid = (s: GameState) => s.organization.parent?.review?.settled;
  it('keeps the answer’s cash where a bill comes that nobody knew of, and says so of the contribution', () => {
    const s = base();
    expect(answer(s, A) && own(s, mostOwn(s))).toBe(true);
    unforeseen(s);
    // Known of now, it takes away nothing that was signed: the filings may be sent again with the answer as it is, and not with a cent more.
    expect([answer(structuredClone(s), A, { planAmendment: { assets: 1.2 } }), answer(structuredClone(s), A + 1)]).toEqual([true, false]);
    sound(s, 2);
    // Told as it is: the cash was short, and the board's consent had not run out.
    expect(order(s)).toMatchObject(SHORT);
    play(s);
    expect([paid(s), minute(s, A, false)?.effective]).toEqual([A, s.meta.monthIndex - 1]);
  });
  it('is refused for want of cash, not of a consent, where such a bill comes beside it alone', () => {
    const s = base();
    expect(own(s, mostOwn(s))).toBe(true);
    unforeseen(s);
    play(s, 2);
    expect(order(s)).toMatchObject(SHORT);
  });
  it('pays both in one month where both are due then, though the company could not pay the answer twice', () => {
    const s = base(), without = base(), most = $(600_000);
    expect(answer(s, most)).toBe(true);
    play(s); play(without);
    expect(own(s, $(300_000))).toBe(true);
    sound(s, 1); play(without);
    expect(paid(s)).toBe(0);
    play(s); play(without);
    expect([order(s)?.status, paid(s), parentCash(without) - parentCash(s)]).toEqual(['settled', most, most + $(300_000)]);
  });
  it('holds a contribution to what an approved answer leaves, in the month before it is paid', () => {
    const s = base();
    expect(answer(s, A)).toBe(true);
    play(s, 2);
    expect(s.organization.parent?.review?.request?.status).toBe('approved');
    const most = mostOwn(s);
    expect(most).toBeLessThan(room(s) - A);
    expect([own(structuredClone(s), most), own(structuredClone(s), most + 1)]).toEqual([true, false]);
    expect(own(s, most)).toBe(true);
    play(s, 2);
    expect([order(s)?.status, minute(s, A, false)?.effective]).toEqual(['settled', s.meta.monthIndex - 2]);
  });
  it('counts no contribution that is paid or refused already against a later answer', () => {
    for (const refused of [false, true]) {
      const s = base();
      expect(own(s, refused ? mostOwn(s) : B)).toBe(true);
      if (refused) unforeseen(s);
      play(s, 2);
      expect(order(s)?.status).toBe(refused ? 'denied' : 'settled');
      expect(engine.organization(s).contribution).toBe(0);
      const most = mostAnswer(s);
      expect(room(s) - most).toBeLessThan($(10_000));
      expect([answer(structuredClone(s), most), answer(structuredClone(s), most + 1)]).toEqual([true, false]);
    }
  });
  it('pays a small contribution though the answer beside it lapses for want of cash', () => {
    const s = base();
    expect(answer(s, mostAnswer(s) - $(6_000))).toBe(true);
    play(s);
    expect(own(s, 1_000)).toBe(true);
    unforeseen(s);
    play(s, 2);
    expect([s.organization.parent?.review?.request?.status, order(s)?.status]).toEqual(['lapsed', 'settled']);
  });
});

/** Signed at the most the screen shows, a contribution is paid, and a cent more is refused. */
function exact(s: GameState, e = engine) {
  const at = (x: GameState) => e.organization(x).contributionLimit ?? NaN, give = (x: GameState, amount: number) => e.submitDecisions(x, { instrument: { ...instrument, amount } }), most = at(s);
  expect(most).toBeGreaterThan(0);
  expect(give(structuredClone(s), most + 1).ok).toBe(false);
  expect(give(s, most).ok).toBe(true);
  const copy = e.load(e.save(s));
  for (const x of [s, copy]) e.advance(x, { target: { months: 2 }, stopOn: [] });
  expect(e.hash(copy)).toBe(e.hash(s));
  expect(s.bank.finance.orders.findLast((o) => o.command.action === 'contribute')).toMatchObject({ status: 'settled', command: { amount: most } });
}
/** An open request for support, as the Federal Reserve would put it: for what an answer is told, where nothing is played on. */
const asked = (s: GameState) => {
  const review = s.organization.parent?.review;
  if (!review) throw Error('No review');
  review.request = { bank: 1, opened: s.meta.monthIndex - 1, due: s.meta.monthIndex + 1, need: review.capacity, response: null, amount: 0, decides: null, status: 'requested' };
  return s;
};
describe('what is signed first out of the same cash comes off the most a promise may be (item 167)', () => {
  const MONEY = 200_000_000;
  it('is capital for a company of the holding company’s own, beside a contribution and beside an answer', () => {
    const b = companyBench(), s = b.opening(), [own_ = 0, banks = 0] = b.authorize(s, lineOf('ria'), lineOf('merchantSub')), before = mostOwn(s), other = structuredClone(s);
    b.sign(s, b.batch(s, [own_, 'capitalize', MONEY]));
    expect(mostOwn(s)).toBe(before - MONEY);
    // An insurer's capital goes the same road, and is let through while a request is open.
    expect(mostAnswer(asked(structuredClone(s)))).toBe(before - MONEY);
    const x = structuredClone(s);
    exact(x, b.engine);
    expect(b.child(x, own_).history[0]?.order).toMatchObject({ action: 'capitalize', amount: MONEY });
    // The bank pays for its own companies.
    b.sign(other, b.batch(other, [banks, 'capitalize', MONEY]));
    expect(mostOwn(other)).toBe(before);
  });
  it('is what a listing costs: to prepare as it is signed, to enter as it takes effect, and by the year from then on', () => {
    const s = funded({ ...setup, surplus: $(100_000_000) }), before = mostOwn(s);
    expect(engine.submitDecisions(s, { common: { authorized: true, action: 'list', tier: 'otc', shares: 0, issuer: 2, price: 0, minimum: 0, settle: s.meta.monthIndex + 2 } }).ok).toBe(true);
    expect(mostOwn(s)).toBe(before - $(bankConfig.access.application));
    for (let k = 0; k < 5; k++) {
      exact(structuredClone(s));
      play(s);
    }
    expect(s.organization.listing).toBe('otc');
    expect(s.access.at(-1)?.recurring).toBeGreaterThan(0);
  });
  it('is a dividend and shares bought back, unless an open request holds them', () => {
    const s = funded({ ...setup, surplus: $(100_000_000), countyDeposits: 5_000_000_000 });
    play(s, 18);
    const price = engine.common(s).prices.find((one) => one.action === 'repurchase')?.quote?.price ?? 0, SHARES = 1_000;
    const dividend = structuredClone(s), before = mostOwn(s);
    expect(engine.submitDecisions(dividend, { dividend: { authorized: true, entity: 2, action: 'special', amount: $(50_000), declare: s.meta.monthIndex, lag: 0, seekExcess: false } }).ok).toBe(true);
    expect([mostOwn(dividend), mostAnswer(asked(structuredClone(dividend)))]).toEqual([before - $(50_000), before]);
    exact(dividend);
    expect(dividend.distributions.orders.at(-1)?.status).toBe('paid');
    // One declared in the month the contribution is paid comes after it.
    const later = structuredClone(s);
    expect(engine.submitDecisions(later, { dividend: { authorized: true, entity: 2, action: 'special', amount: $(50_000), declare: s.meta.monthIndex + 1, lag: 0, seekExcess: false } }).ok).toBe(true);
    expect(mostOwn(later)).toBe(before);
    const bid = Math.ceil(price * 1.02);
    expect(engine.submitDecisions(s, { common: { authorized: true, action: 'repurchase', shares: SHARES, issuer: 2, price: bid, minimum: 1, settle: s.meta.monthIndex + 2 } }).ok).toBe(true);
    expect(mostOwn(s)).toBe(before);
    play(s, 2);
    const held = mostOwn(s), without = structuredClone(s);
    without.common.orders = without.common.orders.slice(0, -1);
    expect(mostOwn(without) - held).toBe(SHARES * bid);
    exact(s);
  });
  it('is a loan paid back before an answer is', () => {
    const s = funded(setup);
    expect(engine.submitDecisions(s, { instrument: { authorized: true, entity: 2, action: 'issue', kind: 'term', rate: 'fixed', months: 12, amount: $(500_000) } }).ok).toBe(true);
    play(s, 2);
    const id = s.bank.finance.issues.at(-1)?.id ?? 0, before = mostAnswer(asked(structuredClone(s)));
    expect(engine.submitDecisions(s, { instrument: { authorized: true, entity: 2, action: 'repay', id, amount: $(100_000) } }).ok).toBe(true);
    expect(mostAnswer(asked(s))).toBe(before - $(100_000));
  });
});
it('shows the most an answer in place of the signed one could be, where a bill has come since, and keeps the signed one', () => {
  const s = base(), most = mostAnswer(s);
  expect(answer(s, most)).toBe(true);
  expect(mostAnswer(s)).toBe(most);
  unforeseen(s);
  const now = mostAnswer(s);
  expect(now).toBeLessThan(most);
  // What is shown is taken and not a cent more, while the signed sum may be sent again as it is.
  expect([now, now + 1, most - 1, most].map((amount) => answer(structuredClone(s), amount))).toEqual([true, false, false, true]);
});
it('says why a contribution of more than the most is refused', () => {
  const s = base();
  expect(engine.submitDecisions(s, { instrument: { ...instrument, amount: mostOwn(s) + 1 } })).toEqual({ ok: false, issues: [{ control: 'instrument', code: 'notAllowed', reason: 'Lacks unencumbered parent cash' }] });
});
