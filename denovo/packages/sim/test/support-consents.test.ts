// An answer to a request for support and a contribution of the holding company's own: two consents of one kind (review 1.3).
import { bankConfig, type Offering } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { createEngine, marketRatesFromMacro, money, type GameState, type NewGameSetup } from '../src/index';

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
const room = (s: GameState) => { const { capacity } = s.organization.parent?.review ?? {}; if (!capacity) throw Error('No free cash'); return capacity; };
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
  it('are held to one purse: the second is refused as it is signed, to the cent', () => {
    const s = base(), free = room(s);
    for (const [first, second] of [[answer, own], [own, answer]] as const) {
      for (const [over, taken] of [[0, true], [1, false]] as const) {
        const x = structuredClone(s);
        expect(first(x, A)).toBe(true);
        expect(second(x, free - A + over)).toBe(taken);
        // What was signed first stands, and what was refused left nothing behind.
        expect(minute(x, A, first === own)?.withdrawn).toBe(false);
        sound(x, 1);
      }
    }
  });
  it('leaves the answer its cash while it waits, and pays an approved one first', () => {
    const s = base(), month = s.meta.monthIndex;
    expect(answer(s, A)).toBe(true);
    play(s);
    expect(s.organization.parent?.review?.request?.status).toBe('pending');
    const at = room(s);
    expect(own(structuredClone(s), at - A + 1)).toBe(false);
    // Its own bills take some of the cash meanwhile: what is short then is the company's own contribution, never the answer.
    expect(own(s, at - A)).toBe(true);
    sound(s, 2);
    expect(s.organization.parent?.review?.settled).toBe(A);
    expect([s.bank.finance.orders.at(-1)?.status, minute(s, A, false)?.effective]).toEqual(['denied', month + 2]);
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
  it('keeps the answer’s cash from a contribution the month’s bills leave too little for', () => {
    const s = base();
    // Enough by what was free as the month before closed, so that the consent stands; the bills of the month itself take the rest.
    expect(answer(s, A) && own(s, room(s) - A - $(6_000))).toBe(true);
    play(s, 2);
    // Told as it is: the cash was short, and the board's consent had not run out.
    expect(order(s)).toMatchObject({ status: 'denied', reason: 'Support cash committed or unavailable' });
    play(s);
    expect([paid(s), minute(s, A, false)?.effective]).toEqual([A, s.meta.monthIndex - 1]);
  });
  it('is told of short cash, not of a lapsed consent, for a contribution of all there is', () => {
    const s = base();
    expect(own(s, room(s))).toBe(true);
    play(s, 2);
    expect(order(s)).toMatchObject({ status: 'denied', reason: 'Support cash committed or unavailable' });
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
    expect([own(structuredClone(s), room(s) - A), own(structuredClone(s), room(s) - A + 1)]).toEqual([true, false]);
  });
  it('counts no contribution that is paid or refused already against a later answer', () => {
    for (const amount of [B, room(base())]) {
      const s = base();
      expect(own(s, amount)).toBe(true);
      play(s, 2);
      expect(order(s)?.status).toBe(amount === B ? 'settled' : 'denied');
      expect(engine.organization(s).contribution).toBe(0);
      expect([answer(structuredClone(s), room(s)), answer(structuredClone(s), room(s) + 1)]).toEqual([true, false]);
    }
  });
  it('pays a small contribution though the answer beside it lapses for want of cash', () => {
    const s = base();
    expect(answer(s, room(s) - $(4_200))).toBe(true);
    play(s);
    expect(own(s, 1_000)).toBe(true);
    play(s, 2);
    expect([s.organization.parent?.review?.request?.status, order(s)?.status]).toEqual(['lapsed', 'settled']);
  });
});
