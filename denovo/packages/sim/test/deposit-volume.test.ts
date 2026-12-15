import { prepareDepositContest, productWeights } from '../src/game/franchise';
import { surveysAhead } from '../src/markets/clearing';
import { marketDynamicsConfig as config } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { beginDepositMonth, createDepositPlan, type SegmentTerms, addCounty, buildFranchiseModel, followPolicyRate, createDepositClearing, projectGuest, DEPOSIT_MARKET, DM, guestDepositGain, guestDepositPull } from '../src/index';
import { counties, engine, fixedField, measure, open } from './deposit-experiment';

const M = 1e6;
const plain = { rateShare: 0, attrition: 1, matched: 0, newMoney: 0, appeal: 1 };
function contest(bp: number, balance = 0, offices = 1, dispersion = 0, bring = 0, rivals = 10) {
  const market = new Float64Array(DEPOSIT_MARKET.length);
  market[DM.moving] = 10 * M;
  market[DM.pulls] = 200 * M;
  market[DM.total] = 200 * M;
  market[DM.branchHeld] = 150 * M;
  market[DM.presence] = rivals;
  market[DM.localRate] = 0.03;
  market[DM.dispersion] = dispersion;
  const answer = guestDepositPull(config, 'consumerTime', market, 0, balance, 0.03 + bp / 10000, offices, 1500 * M, plain, { bring, pull: 1 });
  return { ...answer, gain: guestDepositGain(market, 0, balance, answer) };
}

describe('price and distribution at fixed local supply', () => {
  it('does not gather new deposits through a closed counter or loan office, even with residual balances and leads', () => {
    const residual = contest(100, 10 * M, 0, 0, M);
    expect(residual.lost).toBeGreaterThan(0);
    expect(residual.gain).toBe(0);
  });
  it('has diminishing returns on rate-driven demand above the office allowance', () => {
    const steps = [0, 25, 50, 100, 225].map(bp => contest(bp).gain);
    expect(steps).toEqual([...new Set(steps)].sort((a, b) => a - b));
    const allowance = config.entrant.maxStanding.depositsPerBranch / 10;
    const increment = (bp: number) => contest(bp).pull - contest(0).pull;
    // Extra pull per dollar of raw demand falls as a single office fills.
    expect(increment(100)).toBeGreaterThan(allowance);
    const raw = contest(0).pull * Math.expm1(6);
    expect(increment(225)).toBeCloseTo(allowance * (1 + Math.log(raw / allowance)), 5);
    expect(increment(225)).toBeLessThan(raw);
    expect(contest(225).gain).toBeLessThan(contest(225, 0, 2).gain);
    expect(contest(225, 0, 3).gain - contest(225, 0, 2).gain).toBeLessThan(contest(225, 0, 2).gain - contest(225).gain);
  });
  it('limits feedback from the incumbent stock without removing its market-rate advantage', () => {
    const premium = (held: number) => contest(100, held).pull - contest(0, held).pull;
    expect(premium(100 * M)).toBeLessThan(2 * premium(50 * M));
    expect(contest(0, 100 * M).pull).toBe(100 * M);
    expect(contest(100, 1e12).gain).toBeGreaterThan(0);
  });
});

describe('bookable county flows', () => {
  it('leaves unoffered deposits with other providers', () => {
    const game = open('no bid', 1, 100);
    const at = engine.catalog.marketSegments + engine.catalog.depositSegments.findIndex(s => s.id === 'publicFunds');
    const before = game.markets?.segments[at] as number;
    engine.advanceMonth(game);
    expect(game.franchise?.deposits[at - engine.catalog.marketSegments]).toBe(0);
    expect(game.markets?.segments[at]).toBeCloseTo(before * (1 + config.deposits.fallbackGrowth / 12), 2);
  });
  it('never puts locked certificates back into motion as ordinary churn', () => {
    const game = open('locked', 0, 100);
    const at = engine.catalog.depositSegments.findIndex(s => s.id === 'consumerTime');
    engine.advanceMonth(game);
    const before = game.markets?.segments[at] as number;
    expect(game.franchise?.deposits[at]).toBeGreaterThan(0);
    engine.advanceMonth(game);
    expect(game.bank.deposits.matured.every(x => !x)).toBe(true);
    expect(game.bank.deposits.brokenEarly.every(x => !x)).toBe(true);
    expect(game.markets?.segments[at]).toBeCloseTo(before * (1 + config.deposits.fallbackGrowth / 12), 1);
  });
});

it('includes a limited office in the survey on opening, at its counter weight, never an ATM or LPO', () => {
  const state = open('survey', 1, 0);
  const { markets, industry } = engine;
  const guest = state.franchise;
  if (!markets || !industry || !state.markets || !state.industry || !guest) throw Error('no markets');
  const ahead = surveysAhead(markets, industry, state.markets, state.industry, guest,
    ['lpo', 'atm', 'limited'].map(kind => ({ kind, county: 0, opens: 3 })));
  expect(ahead).toHaveLength(1);
  const projected = (guest.survey.savings as number) + (ahead[0]?.survey.savings as number);
  expect(ahead[0]?.survey.savings).not.toBe(0);
  addCounty(guest, 0, engine.catalog.marketSegments, markets.loanMarkets.length);
  guest.limited[0] = 1;
  const rates = new Float64Array(engine.catalog.marketSegments);
  const clearing = createDepositClearing(config, markets, industry);
  clearing.clear(state.markets, state.industry, null, { guest, rates });
  expect(guest.survey.savings).toBeCloseTo(projected, 4);
});

it('reproduces a contracting county in projection without liquidating locked principal', () => {
  const state = open('shrink', 1, 0);
  const { markets, industry } = engine;
  const guest = state.franchise;
  if (!markets || !industry || !state.markets || !state.industry || !guest) throw Error('no markets');
  const rates = new Float64Array(engine.catalog.marketSegments).fill(0.03);
  const terms = Array.from(rates, (_, s) => ({ ...plain, liquid: s === 2 ? 0 : 1 }));
  guest.deposits.fill(M);
  guest.perceivedRate.fill(0.03);
  createDepositClearing(config, markets, industry).clear(state.markets, state.industry, [0, -0.6, 0], { guest, rates, terms });
  const copy = structuredClone(guest);
  projectGuest(config, markets.segments, 0, copy, rates, [], terms);
  expect(guest.depositLost[2]).toBe(0);
  expect(guest.depositLost[1]).toBeGreaterThan(0);
  expect(copy.depositLost[1]).toBeCloseTo(guest.depositLost[1] as number, 5);
});

describe('paired 24-month policies followed by 12 months back at the median', () => {
  for (const { name, home } of counties) {
    it.each(['H2-A', 'H2-B'])(name + ' %s retains price competition, runoff and the cost of excess funds', seed => {
      const trials = [-50, 0, 25, 50, 100].map(bp => {
        const bank = open(seed, home, bp);
        const offered = measure(bank, 24);
        expect(offered.failure).toBeNull();
        expect(engine.submitDecisions(bank, { depositOffsetVsMarket: 0 }).ok).toBe(true);
        return { offered, reset: measure(bank, 12) };
      });
      const [low, middle, quarter, half, point] = trials;
      if (!low || !middle || !quarter || !half || !point) throw Error('incomplete pricing ladder');
      const base = middle.offered;
      const { offered: high, reset } = point;
      // Growth restrictions can flatten or reverse the last step. Check gross price
      // response separately from the constrained balance sheet.
      expect(low.offered.deposits).toBeLessThan(base.deposits);
      expect(quarter.offered.acquired).toBeGreaterThan(base.acquired);
      expect(half.offered.deposits).toBeGreaterThan(quarter.offered.deposits);
      expect(high.share).toBeGreaterThan(base.share);
      expect(high.expense).toBeGreaterThan(base.expense);
      expect(high.cost).toBeGreaterThan(base.cost as number);
      expect(high.cash + high.securities).toBeGreaterThan(base.cash + base.securities);
      expect(high.loans - base.loans).toBeLessThan(high.deposits - base.deposits);
      expect(high.leverage).toBeLessThan(base.leverage);
      expect(high.rateMoney).toBeGreaterThan(base.rateMoney);
      expect(high.pretax - high.tax).toBe(high.net);
      expect(high.byKind.reduce((a, b) => a + b, 0)).toBe(high.deposits);
      expect(reset.due).toBeGreaterThan(reset.renewed);
      expect(reset.runoff).toBeGreaterThan(middle.reset.runoff);
      expect(reset.rateMoney).toBeLessThan(high.rateMoney);
      expect(reset.deposits).toBeGreaterThan(middle.reset.deposits);
    });
  }
});

it('keeps changing prices, ladder runoff and the forecast isolated across reload', () => {
  const game = open('reload', 0, 100);
  measure(game, 9);
  const before = engine.hash(game);
  const other = engine.load(engine.save(game));
  expect(engine.forecast(game, { months: 12 })).toEqual(engine.forecast(other, { months: 12 }));
  expect(engine.hash(game)).toBe(before);
  for (const bank of [game, other]) {
    expect(engine.submitDecisions(bank, { depositOffsetVsMarket: -0.005 }).ok).toBe(true);
    measure(bank, 12);
  }
  expect(engine.hash(game)).toBe(engine.hash(other));
});

it('tracks the lag across flat, rising and falling surveys', () => {
  const state = open('cycle', 0, 0);
  const guest = state.franchise;
  if (!guest || !engine.markets) throw Error('no county');
  const franchise = buildFranchiseModel(engine.catalog, engine.markets);
  const rate = () => guest.surveyRange.time?.median as number;
  const start = rate();
  followPolicyRate(engine.catalog, franchise, guest, 0);
  expect(rate()).toBe(start);
  followPolicyRate(engine.catalog, franchise, guest, 0.01);
  const peak = rate();
  expect(peak).toBeGreaterThan(start);
  followPolicyRate(engine.catalog, franchise, guest, -0.01);
  expect(rate()).toBeLessThan(peak);
  expect(rate()).toBeGreaterThan(start);
});

it('distinguishes a manual quote, the player posture and delegated pricing on the same survey', () => {
  const quotes = (['manual', 'policy', 'delegated'] as const).map(mode => {
    const bank = open('modes', 0, 100, { modes: { depositPricing: mode }, depositRates: { savings: 0.045 } });
    return measure(bank, 1).quotes.savings as number;
  });
  expect(quotes[0]).toBe(0.045);
  // The house responds to funding need in Delegated even with a wide player band.
  expect(quotes[1]).toBeGreaterThan(quotes[2] as number);
  expect(quotes[1]).toBeLessThan(quotes[0] as number);
});

it('preserves the dispersion floor, gap bound and response to competing distribution', () => {
  expect(contest(50)).toEqual(contest(50, 0, 1, 1e-9));
  expect(contest(50, 0, 1, 0.02).gain).toBeLessThan(contest(50).gain);
  expect(contest(500).gain).toBeCloseTo(contest(225).gain, 6);
  expect(contest(50, 0, 1, 0, 0, 100).gain).toBeLessThan(contest(50).gain);
  expect(contest(50, 0, 1, 0, 5000).gain).toBeGreaterThan(contest(50).gain);
  expect(contest(-100, M).lost).toBeGreaterThan(contest(0, M).lost);
});

it.each(counties)('wins more contestable CD money at every step with $name peers held fixed', ({ home }) => {
  const gains = fixedField('H2-A', home).map(entry => entry.gain);
  for (const [i, gain] of gains.entries()) expect(gain).toBeGreaterThan(gains[i - 1] ?? 0);
});

it('shares the county with a channel-only rival, and returns refused funds to the field', () => {
  const price = (premium: number, room: number) => {
    const state = open('pool', 1, 0);
    const { markets, industry } = engine;
    const guest = state.franchise;
    if (!markets || !industry || !state.markets || !state.industry || !guest) throw Error('no markets');
    // Birch reaches Larch only through the digital and corporate pools.
    state.industry.depositPremium[1] = premium;
    const rates = new Float64Array(engine.catalog.marketSegments).fill(0.04);
    guest.perceivedRate.fill(0.04);
    const before = state.markets.segments.slice();
    createDepositClearing(config, markets, industry).clear(state.markets, state.industry, [0, 0, 0], { guest, rates, room });
    for (const [i, total] of before.entries()) expect(state.markets.segments[i]).toBeCloseTo(total, 2);
    const won = guest.depositGained.reduce((a, b) => a + b, 0);
    let moving = 0;
    for (let i = DM.moving; i < guest.depositMarket.length; i += DEPOSIT_MARKET.length) moving += guest.depositMarket[i] as number;
    return { won, moving, share: won / moving };
  };
  const neutral = price(0, Infinity);
  const rival = price(0.005, Infinity);
  // The rival wins share but induces switching, so more dollars can reach both banks.
  expect(rival.moving).toBeGreaterThan(neutral.moving);
  expect(rival.share).toBeLessThan(neutral.share);
  expect(rival.won).toBeGreaterThan(neutral.won);
  expect(price(0, 1000).won).toBeCloseTo(1000, 6);
});

it('applies partial availability before room in live clearing and returns every refused cent to peers', () => {
  const clear = (available: number, room: number) => {
    const state = open('partial', 1, 0);
    const { markets, industry, catalog } = engine;
    const guest = state.franchise;
    if (!markets || !industry || !state.markets || !state.industry || !guest) throw Error('no markets');
    const rates = new Float64Array(catalog.marketSegments).fill(0.04);
    const terms = Array.from(rates, (_, s) => ({ ...plain, available: s === 0 ? available : 1 }));
    const before = state.markets.segments.slice();
    createDepositClearing(config, markets, industry).clear(state.markets, state.industry, [0, 0, 0], { guest, rates, room, terms });
    for (const [i, total] of before.entries()) expect(Math.round(100 * (state.markets.segments[i] as number))).toBe(Math.round(100 * total));
    return guest.depositGained;
  };
  const full = clear(1, Infinity)[0] as number;
  expect(full).toBeGreaterThan(0);
  const partial = clear(0.25, full / 2);
  expect(partial[0]).toBeCloseTo(full / 4, 6);
  expect(partial.reduce((a, b) => a + b)).toBeCloseTo(full / 2, 6);
});

it('includes maturing certificates in franchise exits exactly once, keeping renewals and locked principal', () => {
  const game = open('maturity', 0, 0);
  const { catalog } = engine;
  const guest = game.franchise;
  if (!guest) throw Error('no markets');
  for (let m = 0; m < 3; m++) engine.advanceMonth(game);
  const book = game.bank.deposits;
  const plan = createDepositPlan(catalog);
  const offered = catalog.deposits.map(p => p.source === 'customers');
  const weights = productWeights(catalog, book, game.rates, guest.survey, offered, new Float64Array(offered.length));
  const terms: SegmentTerms[] = Array.from(guest.deposits, () => ({ ...plain, sensitivity: 1, bring: 0, bringBase: 0, satisfied: 1 }));
  const before = book.segmentBalance.slice();
  prepareDepositContest(catalog, guest, book, game.rates, plan, offered, weights, catalog.segmentLines, terms);
  expect(book.segmentBalance).toEqual(before);
  beginDepositMonth(catalog, book, game.bank.ledger, 3, plan.renewalShare, {
    rateRenewalShare: plan.rateRenewalShare, breakRate: plan.breakRate, breakStays: plan.renewalShare,
  });
  const total = (values: Float64Array) => values.reduce((a, b) => a + b);
  expect(total(book.matured)).toBeGreaterThan(total(book.renewed));
  expect(total(book.renewed)).toBeGreaterThan(0);
  expect(total(book.brokenEarly)).toBe(0);
  let exits = 0;
  terms.forEach((term, s) => {
    let held = 0;
    let paid = 0;
    catalog.deposits.forEach((product, i) => {
      const cell = i * catalog.depositSegments.length + s;
      held += before[cell] as number;
      if (product.type === 'time') paid += (before[cell] as number) - (book.segmentBalance[cell] as number);
    });
    expect(Math.round(held * (term.exiting as number))).toBe(paid);
    exits += paid;
  });
  expect(exits).toBe(total(book.matured) - total(book.renewed));
});
