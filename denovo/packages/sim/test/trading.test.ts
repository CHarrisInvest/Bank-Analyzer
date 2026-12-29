import { bankConfig, disclosureCommand, tradingSchema, type Tier, type DisclosureCommand } from '@denovo/config';
import { it, expect, beforeAll } from 'vitest';
import fc from 'fast-check';
import { createEngine, credit, debit, post, money, marketRatesFromMacro, type GameState } from '../src/index';
import { derivedRng } from '../src/core/rng';
import { exp } from '../src/core/dmath';
import { activity, coverage, discover, rebalance, sectorReturn, tracking } from '../src/corporate/exchange';
import { credibility } from '../src/corporate/expectations';
import { payoutReaction, ratingReaction, signals, surprise } from '../src/corporate/news';
import { ballot, electorate, relations } from '../src/corporate/shareholders';
import { closeTrading } from '../src/corporate/trading';
import { tradingProblem } from '../src/corporate/trading-validation';

const $ = money.fromDollars;
const engine = createEngine(bankConfig, { checkInvariants: true }),
  r = bankConfig.trading;
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363,
  interestOnReserves: 0.0365,
  sofr: 0.0363,
  primeRate: 0.0675,
  mortgage30y: 0.0649,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0421,
  treasury5y: 0.0411,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
});
const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
function need<T>(x: T | null | undefined) {
  if (x === null || x === undefined) throw Error('Missing fixture evidence');
  return x;
}
const latest = (s: GameState) => need(s.trading.rows.at(-1));
const disclose = (s: GameState, disclosure: DisclosureCommand) => engine.submitDecisions(s, { disclosure }).ok;
const issue: DisclosureCommand = {
  issuer: 1,
  action: 'issue',
  year: 2029,
  authorized: true,
  ranges: { eps: [25, 32], nii: [0, 0.1], expense: [0.01, 0.06], loans: [0.05, 0.1], deposits: [0, 0.1] },
};
const base = engine.newGame({
  seed: 'GOLDEN-1',
  bankName: 'Golden State Bank',
  homeState: 'CA',
  countyDeposits: 2000000000,
  commonStock: $(10000000),
  surplus: $(230000000),
  preOpeningCosts: $(1500000),
  rates,
});
function listed(tier: Tier) {
  const s = structuredClone(base);
  const price = need(engine.common(s).prices.find((x) => x.action === 'ipo')?.quote?.price);
  expect(
    engine.submitDecisions(s, {
      common: { issuer: 1, action: 'ipo', tier, price, authorized: true, shares: 10000000, minimum: 1, settle: 26 },
    }).ok,
  ).toBe(true);
  play(s, 6);
  return s;
}
let january: GameState;
beforeAll(() => {
  play(base, 24);
  january = listed('premier');
});
function continueBoth(s: GameState, months: number) {
  const hash = engine.hash(s),
    copy = engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(hash);
  const worker = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(worker, { months })).toEqual(engine.forecast(s, { months }));
  expect(engine.hash(s)).toBe(hash);
  play(s, months);
  play(copy, months);
  expect(engine.hash(copy)).toBe(engine.hash(s));
}

it('validates judgment bounds, unsupported disclosures and strict command authority', () => {
  expect(tradingSchema.safeParse({ ...r, news: { ...r.news, duration: 11 } }).success).toBe(false);
  for (const bad of [
    { authorized: false },
    { ranges: {} },
    { ranges: { eps: [1, 0] } },
    { ranges: { nii: [-2, 1] } },
    { ranges: { eps: [NaN, 1] } },
    { backdate: true },
  ])
    expect(disclosureCommand.safeParse({ ...issue, ...bad }).success).toBe(false);
  expect(disclose(structuredClone(base), issue)).toBe(false);
  expect(disclose(structuredClone(january), { ...issue, issuer: 2 })).toBe(false);
  expect(disclose(structuredClone(january), { ...issue, year: 2028 })).toBe(false);
});
it('exposes the directional equity, slope, credit, stress and failure bridge without stacking contagion', () => {
  const flat = { equity: 0, slope: 0, credit: 0, stress: 0, failures: 0 };
  const price = (patch: Partial<typeof flat>) => sectorReturn(r.sector, { ...flat, ...patch }, flat);
  expect(price({ equity: 0.1 })).toBeCloseTo(0.105);
  expect(price({ slope: 0.01 })).toBeGreaterThan(0);
  expect(price({ credit: 0.01 })).toBeLessThan(0);
  expect(price({ failures: 19 })).toBeLessThan(0);
  expect(price({ stress: 1, failures: 19 })).toBe(price({ stress: 1 }));
  expect(price({ equity: -1 })).toBe(-r.sector.maximum);
});
it('bounds log moves and converges faster on liquid venues without a residual floor', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 1e7 }), fc.integer({ min: 1, max: 1e7 }), (base, target) => {
      const price = (speed: number) => need(discover(r.market, base, target, speed, 0, 0, 0, 0, 0, 0, 1).price);
      const x = price(r.premier.speed);
      expect(x).toBeGreaterThan(0);
      expect(Number.isFinite(x)).toBe(true);
      expect(Math.abs(x - target)).toBeLessThanOrEqual(Math.abs(price(r.otc.speed) - target));
    }),
  );
  const noAnchor = discover(r.market, 23, null, 1, -100, 0, 0, 0, 0, 0, 1000);
  expect(noAnchor.convergence).toBe(0);
  expect(noAnchor.price).toBeCloseTo(23 * exp(-r.market.move));
  expect(discover(r.market, 23, null, 1, 0, 0, 0, 0, 0, 24, 1000).price).toBeNull();
  expect(activity(r, 'otc', 0, 1000, false, true, derivedRng(1n, 'markets', 1, 1)).volume).toBe(0);
});
it.each(['otc', 'national', 'premier'] as const)(
  'settles and discovers %s independently of the issuer cash and prior float',
  (tier) => {
    const s = listed(tier),
      first = need(s.trading.rows[0]),
      register = need(s.common.registers.at(-1));
    expect(base.trading.rows).toEqual([]);
    expect(first.offer).toBe(336);
    expect(first.price).not.toBe(first.offer);
    expect(first.liquidity?.sigma).toBe(r[tier].sigma);
    expect(first.liquidity?.speed).toBe(r[tier].speed);
    expect(s.access.find((x) => x.month === 26)?.evidence.float).toBeNull();
    // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 1595894664, 14999670; with
    // repair 1 alone 1595560462, 14998623. The bank is valued 0.02% lower, on slightly lower earnings and capital, so investors ask for 943 fewer shares at
    // the same offer.
    expect(s.common.orders[0]?.result?.net).toBe(1595593658);
    expect(register.shares).toBe(14998727);
    expect(s.access.at(-1)?.records).toBe(4088);
    const before = structuredClone(register);
    play(s, 8);
    expect(s.common.registers.at(-1)).toEqual(before);
    for (const x of s.trading.rows) {
      expect(x.volume).toBeLessThanOrEqual(x.available);
      const evidence = s.access.find((y) => y.month === x.month + 1)?.evidence;
      if (evidence) {
        expect(evidence.quote).toBe(x.price);
        expect(evidence.float).toBe(x.price ? Math.round(x.price * x.available) : null);
      }
    }
    expect(latest(s).analysts).toBe(tier === 'otc' ? 0 : r[tier].coverage);
    expect(engine.trading(s).dailyVolume).toBeGreaterThan(0);
    expect(s.governance.quarters.at(-1)?.returnBasis).toBe('market');
  },
);
it('distinguishes microcaps, new coverage, loss of liquidity and large issuers', () => {
  expect(coverage(r, 'otc', $(99e6), true, false)).toBe(0);
  expect(coverage(r, 'national', $(120e6), true, false)).toBeGreaterThanOrEqual(2);
  expect(coverage(r, 'premier', $(110e6), true, false)).toBeLessThanOrEqual(6);
  expect(coverage(r, 'premier', $(1e9), true, false)).toBeGreaterThanOrEqual(10);
  expect(coverage(r, 'premier', $(1e9), false, false)).toBe(0);
  expect(coverage(r, 'national', $(120e6), true, true)).toBeLessThan(coverage(r, 'national', $(120e6), true, false));
});
it('locks prior quarterly estimates before either future close and uses weighted shares for the IPO quarter', () => {
  const s = structuredClone(january),
    other = structuredClone(s);
  const estimate = need(s.trading.rows.at(-2)?.consensus?.quarter);
  expect(estimate).toMatchObject({ formed: 28, filing: 26, through: 29 });
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): the shares sold were 14999670; with
  // repair 1 alone 14998623.
  expect(s.trading.releases[0]?.quarter.weighted).toBe((2 * 10000000 + 14998727) / 3);
  const window = need(other.valuation.window.at(-1));
  window.reported += 14999670;
  const fake = engine.forecast(other, { months: 1 }).trading?.[0];
  expect(fake?.earningsEffect).toBeGreaterThan(Number(engine.forecast(s, { months: 1 }).trading?.[0]?.earningsEffect));
  play(s);
  const release = need(s.trading.releases.at(-1));
  expect(release.month).toBe(30);
  expect(release.quarter.prior).toEqual(estimate);
  expect(release.quarter.surprise).toBe(release.quarter.eps - estimate.eps);
  expect(release.annual?.common).toBe(s.valuation.history[29]?.power.reportedCommon);
  expect(latest(s).consensus?.quarter.formed).toBe(30);
  expect(latest(s).consensus?.quarter.through).toBe(32);
  const old = structuredClone(release);
  play(s, 4);
  expect(s.trading.releases.find((x) => x.month === 30)).toEqual(old);
});
it('keeps the one-time allowance release visible in reported EPS with smaller pass-through', () => {
  const q = need(january.trading.releases[0]).quarter;
  const exceptional = 41821947 / 3000000;
  const beat = surprise(r.news, { ...q, surprise: exceptional, coreSurprise: 0 }, 839, 1);
  expect(beat).toBeCloseTo((exceptional * r.news.beat * r.news.oneOff) / 839);
  expect(surprise(r.news, { ...q, surprise: -1, coreSurprise: -1 }, 839, 1)).toBeLessThan(
    -surprise(r.news, { ...q, surprise: 1, coreSurprise: 1 }, 839, 1),
  );
});
it('previews guidance on copies, retains earlier vintages through withdrawal and scores each at expiry', () => {
  const s = structuredClone(january);
  const hash = engine.hash(s);
  const preview = engine.previewDisclosure(s, issue, { months: 4 });
  expect(preview.result.ok).toBe(true);
  expect(preview.baseline?.trading?.[0]?.consensus?.annual.eps).not.toBe(
    preview.forecast?.trading?.[0]?.consensus?.annual.eps,
  );
  expect(preview.forecast?.trading?.every((x) => x?.scenario && x.price === null && !x.volume && !x.shock)).toBe(true);
  expect(engine.hash(s)).toBe(hash);
  expect(disclose(s, issue)).toBe(true);
  const revise = {
    ...issue,
    action: 'revise' as const,
    ranges: { ...issue.ranges, eps: [40, 41] as [number, number] },
  };
  expect(disclose(s, revise)).toBe(false);
  continueBoth(s, 3);
  const first = latest(s).credibility.trust;
  expect(disclose(s, revise)).toBe(true);
  continueBoth(s, 2);
  expect(latest(s).credibility.trust).toBeLessThan(first);
  expect(disclose(s, { issuer: 1, authorized: true, year: 2029, action: 'withdraw' })).toBe(true);
  continueBoth(s, 1);
  expect(latest(s).credibility.trust).toBeCloseTo(first - r.research.revision - r.research.withdraw);
  expect(disclose(s, issue)).toBe(false);
  continueBoth(s, 7);
  expect(latest(s).credibility.scores.map((x) => x.issued)).toEqual([30, 33]);
  expect(engine.trading(s).guidance).toBeNull();
  expect(s.trading.meetings[0]?.recordDate).toBe(33);
  expect(s.trading.rows.find((x) => x.month === 35)?.index.flow).toBe(0.03);
});
it('credits precise in-range EPS, discounts a very wide range and retains a miss even on withdrawal', () => {
  const s = structuredClone(january);
  play(s);
  const release = need(s.trading.releases.at(-1)),
    eps = need(release.annual).eps;
  const score = (lo: number, hi: number) =>
    credibility(
      r.research,
      [{ month: 18, command: { ...issue, year: 2028, ranges: { eps: [lo, hi] } } }],
      0.6,
      30,
      2029,
      release,
    ).trust;
  expect(score(eps, eps)).toBeGreaterThan(0.6);
  expect(score(-100, 100)).toBeLessThan(0.6);
  expect(score(eps + 1, eps + 2)).toBeLessThan(0.6);
});
it('isolates the price shock from live legal balances, market RNG and original votes', () => {
  const s = structuredClone(january),
    other = structuredClone(s);
  const { roles, chart } = engine.catalog;
  post(chart, s.bank.ledger, {
    period: 30,
    phase: 'accrual',
    source: 'fixture.charge',
    lines: [debit(roles.cash, $(1000)), credit(roles.serviceCharges, $(1000))],
  });
  post(chart, other.bank.ledger, {
    period: 30,
    phase: 'accrual',
    source: 'fixture.charge',
    lines: [debit(roles.cash, $(1000)), credit(roles.serviceCharges, $(1000))],
  });
  expect(disclose(s, { ...issue, ranges: { eps: [120, 122] } })).toBe(true);
  play(s);
  play(other);
  expect(latest(s).price).not.toBe(latest(other).price);
  expect(s.bank.ledger).toEqual(other.bank.ledger);
  expect(s.meta.rng).toEqual(other.meta.rng);
  expect(s.bank.capital).toEqual(other.bank.capital);
  expect(s.bank.tax).toEqual(other.bank.tax);
  expect(s.common).toEqual(other.common);
});

it('reconstitutes solely in June, unwinds demand and reverses deletion without fabricating ranks', () => {
  const d = r.market,
    peers = [20e6, 70e6, 180e6, 220e6];
  const reb = (prev: ReturnType<typeof rebalance> | undefined, june: boolean, eligible = true) =>
    rebalance(d, prev, june, eligible, $(50e6), true, peers, 32);
  const may = reb(undefined, false),
    june = reb(may, true);
  expect(may.members).toEqual([]);
  expect(june).toMatchObject({ members: [0, 1, 2], rank: 4, through: 32, premium: 0.015, flow: 0.03 });
  const july = reb(june, false);
  expect(july.temporary).toBeCloseTo(0.02);
  expect(july.flow).toBe(0);
  const normal = reb(reb(july, false), false);
  expect(normal.temporary).toBeCloseTo(0);
  expect(normal.premium).toBe(0.015);
  const gone = reb(normal, false, false);
  expect(gone).toMatchObject({ members: [], premium: 0, flow: -0.03 });
  expect(rebalance(d, undefined, true, true, $(3e9), false, [], null)).toMatchObject({
    members: [3],
    sample: 0,
    rank: null,
  });
});
it('separates paid special, lower ordinary, an omitted quarter and restart. The cut decays once', () => {
  const s = structuredClone(january);
  const policy = (cents: number) =>
    ({
      action: 'policy',
      authorized: true,
      entity: 1,
      lag: 1,
      seekExcess: true,
      mode: 'policy',
      limit: $(500000),
      policy: cents ? { kind: 'fixed' as const, cents } : { kind: 'none' as const },
    }) as const;
  const set = (cents: number) => expect(engine.submitDecisions(s, { dividend: policy(cents) }).ok).toBe(true);
  set(2);
  play(s, 6);
  const control = structuredClone(s);
  set(1);
  play(s, 3);
  play(control, 3);
  const cut = need(s.trading.rows.find((x) => x.dividend.kind === 'cut'));
  expect(cut.dividend.reaction).toBeCloseTo(-0.1);
  expect(latest(s).price).toBeLessThan(need(latest(control).price));
  expect(payoutReaction(r.news, 2, 1, false, true).reaction).toBeGreaterThan(cut.dividend.reaction);
  set(0);
  expect(
    engine.submitDecisions(s, {
      dividend: {
        action: 'special',
        authorized: true,
        entity: 1,
        lag: 1,
        amount: $(10000),
        declare: s.meta.monthIndex,
        seekExcess: true,
      },
    }).ok,
  ).toBe(true);
  continueBoth(s, 3);
  expect(s.trading.rows.some((x) => x.dividend.special > 0)).toBe(true);
  expect(latest(s).dividend.kind).toBe('suspension');
  expect(latest(s).dividend.reaction).toBeCloseTo(-0.15);
  set(1);
  play(s, 3);
  expect(s.trading.rows.slice(-3).some((x) => x.dividend.kind === 'resumption')).toBe(true);
  play(s, 15);
  expect(latest(s).dividend.penalty).toBeCloseTo(0);
  expect(engine.load(engine.save(s)).trading).toEqual(s.trading);
});
it('prices only a new Arbor & Vale opinion and only the strongest concurrent loss', () => {
  const old = { grade: 3, published: 27, watch: false, outlook: 'stable' } as const;
  const warning = { grade: 3, published: 30, watch: true, outlook: 'negative' } as const;
  const change = ratingReaction(r.news, old, warning, 30);
  expect(change).toBeLessThan(0);
  expect(ratingReaction(r.news, old, warning, 31)).toBe(0);
  const more = ratingReaction(r.news, warning, { ...warning, grade: 6, published: 33 }, 33);
  expect(more).toBeLessThan(change);
  expect(ratingReaction(r.news, warning, { ...warning, grade: 11, published: 33 }, 33)).toBe(-r.news.default);
  expect(signals(r.news, -0.05, -0.03, more, -0.04, false)).toBe(-0.05);
  expect(signals(r.news, -0.05, -0.03, more, -0.04, true)).toBe(0);
  const s = structuredClone(january);
  expect(engine.submitDecisions(s, { rating: { action: 'request', entity: 1, authorized: true } }).ok).toBe(true);
  play(s, 3);
  expect(latest(s).rating.bank.published).toBeNull();
  continueBoth(s, 1);
  expect(latest(s).rating.bank.published).toBe(33);
});
it('freezes the record electorate and denies automatic action even after a successful proposal', () => {
  const s = structuredClone(january);
  const row = need(s.common.registers.at(-1)),
    record = electorate(row, r.market.passive);
  expect(record.groups.passive).toBeGreaterThan(0);
  expect(Object.values(record.groups).reduce((a, x) => a + x, 0)).toBe(row.shares);
  const vote = ballot(r.votes, record, 7, -0.8, true, 'sale', false);
  expect(vote.directors).toHaveLength(7);
  expect(vote.proposal?.passed).toBe(true);
  expect(vote.review).toBe(true);
  expect(vote.sayOnPay.favor + vote.sayOnPay.against).toBe(vote.participation);
  expect(vote.participation).toBeLessThanOrEqual(row.shares);
  expect(ballot(r.votes, record, 7, 0, false, 'sale', true).sayOnPay.favor).toBeGreaterThan(vote.sayOnPay.favor);
  const owners = structuredClone(row);
  play(s, 12);
  const gap = s.trading.rows.slice(-13, -1);
  for (const t of gap) t.tsr = -0.05;
  expect(tracking(gap).total).toBeLessThan(-0.4);
  relations(s, 41, 12, r);
  const campaign = need(s.trading.campaigns.at(-1));
  const response = {
    authorized: true,
    issuer: 1,
    action: 'respond',
    campaign: campaign.month,
    response: 'engage',
  } as const;
  expect(disclose(s, response)).toBe(true);
  expect(disclose(s, response)).toBe(false);
  play(s, 5);
  expect(s.common.registers.at(-1)).toEqual(owners);
  expect(s.common.orders).toHaveLength(1);
  expect(s.trading.meetings.at(-1)).toMatchObject({ recordDate: 45, month: 46, engaged: true });
});
it('records failure as terminal loss without a trade and refuses forged closes, expectations, ballots and dates', () => {
  const s = structuredClone(january);
  play(s, 6);
  const last = latest(s);
  expect(last.index.members).toContain(0);
  const bad = (change: (t: GameState) => void) => {
    const copy = structuredClone(s);
    change(copy);
    expect(tradingProblem(engine.catalog, copy, copy.meta.monthIndex, false, false)).toBeTruthy();
    expect(() => engine.load(engine.save(copy))).toThrow();
  };
  bad((t) => {
    latest(t).price = 1;
  });
  bad((t) => {
    need(t.trading.releases.at(-1)).quarter.surprise = 999;
  });
  bad((t) => {
    need(t.trading.meetings.at(-1)).result.participation = 1;
  });
  bad((t) => {
    latest(t).month++;
  });
  s.status = 'failed';
  closeTrading(engine.catalog, s, engine.calendar, 36, null, null);
  expect(latest(s)).toMatchObject({ price: 0, volume: 0, tier: null, tsr: -1, terminal: true, analysts: 0 });
  expect(latest(s).index.members).toEqual([]);
});

it('rewards a beat and raise only when both are public and leaves the pre-release consensus untouched', () => {
  const s = structuredClone(january);
  // A dated, invented publication sensitivity on a private projection copy.
  const known = structuredClone(need(s.trading.rows.at(-2)?.consensus));
  const sample = need(s.valuation.window.at(-1));
  sample.reported += 14999670 * 4;
  const preview = engine.previewDisclosure(s, { ...issue, ranges: { eps: [90, 91] } }, { months: 3 });
  const first = need(preview.forecast?.trading?.[0]);
  expect(first.release?.quarter.prior).toEqual(known.quarter);
  expect(first.earningsEffect).toBeGreaterThan(0);
  expect(first.guidanceEffect).toBeGreaterThan(0);
  expect(first.beats).toBe(r.news.raise);
  expect(preview.baseline?.trading?.[0]?.beats).toBe(0);
  expect(preview.forecast?.trading?.[1]?.consensus?.quarter.formed).toBe(31);
  expect(latest(s).consensus).toEqual(known);
});
it('publishes neither a quote nor volume without support. A delisting ends price discovery but retains reporting', () => {
  const s = structuredClone(base);
  expect(
    engine.submitDecisions(s, {
      common: {
        authorized: true,
        issuer: 1,
        action: 'list',
        tier: 'national',
        settle: 26,
        shares: 0,
        minimum: 0,
        price: 0,
      },
    }).ok,
  ).toBe(true);
  play(s, 3);
  expect(latest(s).offer).toBeNull();
  expect(latest(s).price).toBeGreaterThan(0);
  expect(
    engine.submitDecisions(s, {
      common: { authorized: true, issuer: 1, action: 'delist', settle: 29, shares: 0, minimum: 0, price: 0 },
    }).ok,
  ).toBe(true);
  play(s, 4);
  expect(s.access.at(-1)).toMatchObject({
    registered: true,
    listing: 'unlisted',
    evidence: { quote: null, float: null },
  });
  expect(latest(s)).toMatchObject({ price: null, volume: 0, tier: null, analysts: 0 });
  expect(s.trading.releases.at(-1)?.month).toBe(30);
  const unsupported = structuredClone(s);
  unsupported.trading.rows = [];
  const valuation = need(unsupported.valuation.history.at(-1));
  valuation.result.price = null;
  const book = need(unsupported.access.at(-1));
  book.listing = 'otc';
  closeTrading(
    engine.catalog,
    unsupported,
    engine.calendar,
    31,
    derivedRng(1n, 'markets', 1, 31),
    derivedRng(1n, 'markets', 2, 31),
  );
  expect(latest(unsupported)).toMatchObject({ price: null, volume: 0, cap: null, base: null });
});

it('keeps a split neutral for locked guidance, released surprise and near-zero research estimates', () => {
  const control = structuredClone(january);
  expect(disclose(control, issue)).toBe(true);
  const split = structuredClone(control);
  expect(engine.submitDecisions(split, { common: {
    action: 'split', issuer: 1, authorized: true, shares: latest(split).shares, price: 0, minimum: 0, settle: 32,
  } }).ok).toBe(true);
  for (const s of [control, split]) play(s, 4);
  const before = need(control.trading.releases.at(-1)).quarter;
  const after = need(split.trading.releases.at(-1)).quarter;
  expect(after.surprise).toBe(need(before.surprise) / 2);
  expect(latest(split).earningsEffect).toBeCloseTo(latest(control).earningsEffect, 12);
  expect(latest(split).tsr).toBeCloseTo(need(latest(control).tsr), 12);
  expect(split.trading.instructions).toEqual(control.trading.instructions);
  // Keep the same released book, date, guidance and cycle on both paths.
  // With no earnings to anchor the band, the precision floor sets the blend.
  for (const s of [control, split]) {
    Object.assign(need(s.trading.releases.at(-1)), { sustainable: 0, trailing: 0, earned: 0 });
    play(s);
  }
  const a = need(latest(control).consensus), b = need(latest(split).consensus);
  expect(a.annual.eps).toBeGreaterThan(0);
  expect(b.annual.eps).toBe(a.annual.eps / 2);
  expect(b.quarter.error).toBe(a.quarter.error / 2);
});
