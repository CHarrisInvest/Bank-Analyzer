import { bankConfig, ratingCommand, ratings as r, ratingsSchema, type RatingCommand } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createEngine, credit, debit, marketRatesFromMacro, money, post, type GameState, type NewGameSetup } from '../src/index';
import { fedFundsLine, fedFundsRate, ORDINARY_STANDING } from '../src/bank/borrowing';
import { runScore, runChance, stepRun } from '../src/bank/runs';
import {
  band,
  confidence,
  DEFAULT,
  DISTRESS,
  gradeAt,
  IG,
  indications,
  investmentGrade,
  notch,
  review,
  scorecard,
  setback,
  type Inputs,
} from '../src/corporate/scorecard';
import { annualFee, feeDue } from '../src/corporate/ratings';
import { ratingProblem } from '../src/corporate/rating-validation';
import { newCoverage, publishIndustry } from '../src/industry/ratings';
import { guestDepositPull, DM, DEPOSIT_MARKET } from '../src/markets/guest';
import { fixtureAssets } from './macro-fixture';
import { industryFixture } from './industry-fixture';
import { marketsFixture } from './markets-fixture';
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
const { catalog } = engine;
const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
const file = (s: GameState, kind: 'bhc' | 'fhc') => engine.submitDecisions(s, { filings: { [kind]: true } }).ok;
const reload = (s: GameState) => {
  const copy = engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(engine.hash(s));
  return copy;
};
function required<T>(value: T | undefined | null): T {
  if (value === undefined || value === null) throw Error('Missing fixture value');
  return value;
}
const bank = { entity: 1, action: 'request', authorized: true } as const;
const parent = { ...bank, entity: 2 } as const;
const submit = (s: GameState, rating: RatingCommand) => engine.submitDecisions(s, { rating }).ok;
const strong: Inputs = {
  months: 12,
  assets: 60e9,
  cet1: 0.15,
  total: 0.17,
  leverage: 0.11,
  allIn: 0.11,
  npa: 0,
  nco: 0,
  concentration: 0.2,
  roa: 0.02,
  profitable: 1,
  ltd: 0.6,
  wholesale: 0,
  uninsured: 0.1,
  coverage: 1.6,
  counties: 20,
  businesses: 6,
  formal: false,
  failed: false,
  cycle: 0,
  stress: 0,
};
describe('Arbor & Vale', () => {
  it('validates config, mandates, weights and ranking', () => {
    expect(ratingsSchema.parse(r)).toEqual(r);
    expect(ratingsSchema.safeParse({ ...r, weights: { ...r.weights, capital: 0 } }).success).toBe(false);
    expect(ratingsSchema.safeParse({ ...r, scale: r.scale.toReversed() }).success).toBe(false);
    expect(ratingCommand.safeParse({ ...bank, authorized: false }).success).toBe(false);
    expect(ratingCommand.safeParse({ ...bank, entity: 3 }).success).toBe(false);
    expect(ratingCommand.safeParse({ ...bank, grade: 1 }).success).toBe(false);
  });
  it.each(r.scale.slice(1, -1))('checks both sides of %s and all indications', (label, minimum) => {
    const i = gradeAt(minimum);
    expect(band(i)[0]).toBe(label);
    expect(gradeAt(minimum + 0.001)).toBe(i);
    expect(gradeAt(minimum - 0.001)).toBe(Math.min(DISTRESS, i + 1));
    const q = indications(i);
    expect(q.investmentGrade).toBe(i <= IG);
    expect(q.deposits?.grade).toBe(band(Math.max(1, i - 1))[0]);
    expect(q.senior.grade).toBe(label);
    expect(q.subordinated.grade).toBe(band(Math.min(DISTRESS, i + 1))[0]);
    expect(q.preferred.grade).toBe(band(Math.min(DISTRESS, i + 2))[0]);
  });
  it('applies Appendix B to the issue indication, never creating an issue', () => {
    expect([2, 4, 7, 0].map((g) => indications(g).subordinated.spread_bps)).toEqual([140, 210, 330, 400]);
    expect(indications(0, true, 8)).toMatchObject({
      deposits: null,
      issuer: 'NR',
      subordinated: { grade: 'NR', spread_bps: 500 },
    });
    expect(indications(DEFAULT).senior).toEqual({ grade: 'D', spread_bps: null });
    expect(investmentGrade(0)).toBe(false);
  });
  it('bounds the scale and never rewards worse asset quality or capital', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: DISTRESS }),
        fc.integer({ min: -10, max: 10 }),
        fc.integer({ min: 0, max: 1000 }),
        (grade, moves, bps) => {
          expect(notch(grade, moves)).toBe(Math.min(DISTRESS, Math.max(1, grade + moves)));
          const weaker = scorecard({ ...strong, allIn: bps / 10000, npa: 0.02, nco: 0.01 });
          const better = scorecard({ ...strong, allIn: (bps + 1) / 10000, npa: 0.01, nco: 0 });
          expect(weaker.score).toBeLessThanOrEqual(better.score);
          expect(weaker.target).toBeGreaterThanOrEqual(better.target);
        },
      ),
    );
  });
  it('separates financial strength, data gaps, public orders, structural burden and payment default', () => {
    expect(scorecard(strong)).toMatchObject({ score: 100, target: 1, factors: { capital: 25, funding: 20 } });
    expect(scorecard({ ...strong, formal: true }).score).toBe(90);
    expect(scorecard({ ...strong, months: 11 }).target).toBeGreaterThan(IG);
    const gaps = scorecard({ ...strong, cet1: null, total: null, profitable: null, coverage: null, ltd: null });
    expect(gaps.factors.capital).toBe(18.75);
    expect(gaps.factors.earnings).toBe(11.25);
    expect(gaps.factors.funding).toBe(15);
    expect(scorecard({ ...strong, failed: true }).target).toBe(DEFAULT);
    expect(scorecard({ ...strong, allIn: 0.02 }).target).toBe(DISTRESS);
    const p = { unpaid: 0, overdue: false, order: false, supportGap: false, cashYears: 2 };
    expect(scorecard({ ...strong, parent: p }).target).toBe(2);
    expect(scorecard({ ...strong, parent: { ...p, cashYears: 0 } }).target).toBeGreaterThan(2);
    expect(scorecard({ ...strong, parent: { ...p, supportGap: true } }).target).toBeGreaterThan(2);
    expect(scorecard({ ...strong, parent: { ...p, unpaid: 1 } }).target).toBe(DISTRESS);
    expect(scorecard({ ...strong, parent: { ...p, overdue: true } }).target).toBe(DEFAULT);
  });
  it('watches a material gap, accelerates in stress and requires confirmed recovery', () => {
    expect(review(0, false, 4, 0)).toEqual({ grade: 4, outlook: 'stable', watch: false });
    expect(review(3, false, 9, 1)).toEqual({ grade: 6, outlook: 'negative', watch: true });
    expect(review(6, false, 9, 1)).toEqual({ grade: 9, outlook: 'stable', watch: false });
    expect(review(9, false, 5, 0)).toEqual({ grade: 9, outlook: 'positive', watch: false });
    expect(review(9, true, 5, 0)).toEqual({ grade: 8, outlook: 'stable', watch: false });
    expect(review(8, true, DEFAULT, 0).grade).toBe(DEFAULT);
    expect(review(DEFAULT, false, 5, 0).grade).toBe(DISTRESS);
    expect(review(DISTRESS, false, 5, 0).outlook).toBe('positive');
    expect(review(DISTRESS, true, 5, 0).grade).toBe(DISTRESS - 1);
  });
  it('keeps the regulator and market limits independent and prices the same overnight borrowing', () => {
    const b = engine.newGame(setup).bank;
    const line = fedFundsLine(catalog, b, ORDINARY_STANDING);
    b.borrowings.grade = 2;
    expect(fedFundsLine(catalog, b, ORDINARY_STANDING)).toBe(line);
    expect(fedFundsLine(catalog, b, { ...ORDINARY_STANDING, category: 'undercapitalized' })).toBe(0);
    b.borrowings.grade = 8;
    expect(fedFundsLine(catalog, b, ORDINARY_STANDING)).toBe(Math.round(0.6 * line));
    expect(fedFundsLine(catalog, b, { ...ORDINARY_STANDING, marketStress: 1 })).toBe(Math.round(0.5 * line));
    expect(fedFundsRate(catalog, rates, 8) - fedFundsRate(catalog, rates, 2)).toBeCloseTo(0.0027);
    b.borrowings.grade = DISTRESS;
    expect(fedFundsLine(catalog, b, ORDINARY_STANDING)).toBe(0);
  });
  it('separates a downgrade impulse, a stable low grade, recovery and the ordinary custody profile', () => {
    const traits = {
      uninsuredShare: 0.99,
      equityToAssets: 0.07,
      equityAllInToAssets: 0.068,
      lossShareOfEquity: 0,
      averageAccount: 3200000,
      relationshipShare: 0.94,
      assets: 413e9,
    };
    const score = (grade: number, hit = 0, age = 0) =>
      runScore(bankConfig.runs, { ...traits, confidence: confidence(grade, hit, age, 0.068) }, 0);
    const hit = setback(6, 9);
    expect(runChance(bankConfig.runs, score(3))).toBe(0);
    expect(score(3)).toBeLessThan(score(0));
    expect(score(9, hit)).toBeGreaterThan(score(9, hit, 3));
    expect(score(9, hit, 6)).toBe(score(9));
    expect(score(9)).toBeGreaterThan(score(3));
    expect(setback(9, 8)).toBe(0);
    expect(runChance(bankConfig.runs, score(9, hit))).toBeGreaterThan(0);
    expect(stepRun(bankConfig.runs, score(9, hit), 0, 0, null).began).toBe(false);
    expect(stepRun(bankConfig.runs, score(9, hit), 1, 0.4, null).months).toBe(2);
    const insured = { ...traits, uninsuredShare: 0 };
    expect(runScore(bankConfig.runs, { ...insured, confidence: -1 }, 0)).toBe(runScore(bankConfig.runs, insured, 0));
  });
  it('excludes restricted municipal bids and returns the departing cohort to the pool once', () => {
    const m = new Float64Array(DEPOSIT_MARKET.length);
    m[DM.localRate] = 0.03;
    m[DM.presence] = 10;
    const quote = (eligible: number, mandateLost: number) =>
      guestDepositPull(bankConfig.marketDynamics, 'publicFunds', m, 0, 100000, 0.03, 1, 1000000, {
        eligible,
        mandateLost,
        appeal: 1,
        matched: 0,
        rateShare: 0,
        newMoney: 0,
        attrition: 1,
      });
    const full = quote(1, 0),
      partial = quote(0.85, 0.15),
      steady = quote(0.85, 0);
    expect(partial.pull).toBeCloseTo(0.85 * full.pull);
    expect(partial.lost).toBeCloseTo(full.lost + 0.15 * (100000 - full.lost));
    expect(steady.lost).toBe(full.lost);
  });
});

describe('issuer engagement and completed closes', () => {
  it('publishes only filed results and charges the right period once across reload, exchange and December', () => {
    let s = engine.newGame(setup);
    expect(submit(s, parent)).toBe(false);
    expect(file(s, 'bhc')).toBe(true);
    expect(submit(s, bank)).toBe(true);
    expect(submit(s, bank)).toBe(false);
    s = reload(s);
    expect(feeDue(s, 1, 0)).toBe(annualFee);
    play(s, 3);
    expect(engine.ratings(s).bank.current).toBeNull();
    expect(s.ratings.bank.pending?.through).toBe(2);
    const input = required(s.ratings.bank.pending).card.input;
    const row = required(s.summaries.at(-1));
    expect(input.assets).toBe(row.totalAssets / 100);
    expect(input.ltd).toBe(row.loans / row.deposits);
    expect(input.leverage).toBe(row.leverageRatio);
    expect(input.allIn).toBe(s.bank.capital?.tangibleEquityAllInRatio);
    expect(input.roa).toBe((12 * s.ratings.core.reduce((a, b) => a + b, 0)) / s.summaries.reduce((a, b) => a + b.totalAssets, 0));
    s = reload(s);
    play(s);
    expect(engine.ratings(s).bank).toMatchObject({ subsidiary: true, current: { month: 3, through: 2, card: { input } } });
    expect(submit(s, parent)).toBe(true);
    const compared = reload(s);
    play(s, 9);
    play(compared, 9);
    expect(engine.hash(compared)).toBe(engine.hash(s));
    expect(s.ratings.bank.events.filter((e) => e.action === 'fee').map((e) => e.month)).toEqual([0, 12]);
    expect(s.ratings.bank.history.map((h) => h.month)).toEqual([3, 6, 9, 12]);
    expect(engine.ratings(s).parent?.pricing.issuer).toBe('D');
    expect(engine.ratings(s).bank.pricing.issuer).not.toBe('D');
    expect(s.organization.parent?.review?.capacity).toBe(0);
    reload(s);
  });
  // 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: -4275.
  it('isolates issuer expenses, payable, taxes and equity in paired games', () => {
    const a = engine.newGame(setup),
      b = structuredClone(a);
    expect(submit(b, bank)).toBe(true);
    play(a);
    play(b);
    const first = required(b.summaries[0]),
      control = required(a.summaries[0]);
    expect(first.noninterestExpense - control.noninterestExpense).toBe(annualFee);
    // The fee also removes earning cash before the half-month funding close.
    expect(first.netInterestIncome - control.netInterestIncome).toBe(-4274);
    expect(first.pretaxIncome - control.pretaxIncome).toBe(-annualFee - 4274);
    expect(b.bank.tax.nol - a.bank.tax.nol).toBe(annualFee + 4274);
    const group = engine.newGame(setup);
    expect(file(group, 'bhc')).toBe(true);
    play(group, 4);
    const rated = structuredClone(group);
    expect(submit(rated, parent)).toBe(true);
    play(group);
    play(rated);
    const x = required(engine.organization(group).books),
      y = required(engine.organization(rated).books);
    expect(y.bank).toEqual(x.bank);
    expect(y.parent.cash).toBe(0);
    expect(y.parent.liabilities - x.parent.liabilities).toBe(annualFee);
    expect(y.consolidated.equity - x.consolidated.equity).toBe(-annualFee);
    expect(y.consolidated.noninterestExpense - x.consolidated.noninterestExpense).toBe(annualFee);
    expect(required(rated.organization.parent).tax.nol - required(group.organization.parent).tax.nol).toBe(annualFee);
    expect(
      required(rated.organization.parent).tax.valuationAllowance - required(group.organization.parent).tax.valuationAllowance,
    ).toBe($(6750));
    reload(rated);
  });
  it('keeps authorization, previews and projected reviews private and does not renew a withdrawn mandate', () => {
    const s = engine.newGame(setup);
    play(s, 2);
    const before = engine.hash(s);
    const preview = engine.previewRating(s, bank);
    expect(preview.result.ok).toBe(true);
    expect(preview.forecast?.ratings[1]?.bank.published).toBe(3);
    expect(engine.hash(s)).toBe(before);
    expect(submit(s, bank)).toBe(true);
    play(s, 12);
    const f = engine.forecast(s, { months: 6 });
    const packet = engine.loadForecast(engine.forecastPacket(s));
    expect(packet.ratings.bank.history).toHaveLength(1);
    expect(engine.forecast(packet, { months: 6 })).toEqual(f);
    expect(submit(s, { ...bank, action: 'withdraw' })).toBe(true);
    const copy = reload(s);
    play(copy, 2);
    expect(engine.ratings(copy).bank.pricing.issuer).toBe('NR');
    expect(copy.ratings.bank.events.filter((e) => e.action === 'fee')).toHaveLength(1);
    reload(copy);
    for (const status of ['removed', 'failed'] as const) expect(submit({ ...copy, status }, bank)).toBe(false);
  });
  it('rejects corrupt grades, invoices, inputs and dates even under a fresh hash', () => {
    const s = engine.newGame(setup);
    expect(submit(s, bank)).toBe(true);
    play(s, 7);
    for (const edit of [
      (g: GameState) => {
        g.bank.borrowings.grade = 1;
      },
      (g: GameState) => {
        g.ratings.bank.events.pop();
      },
      (g: GameState) => {
        required(g.ratings.bank.history[0]).card.score++;
      },
      (g: GameState) => {
        required(g.ratings.bank.history[0]).month++;
      },
    ]) {
      const copy = structuredClone(s);
      edit(copy);
      expect(ratingProblem(copy)).toBeTruthy();
      expect(() => engine.load(engine.save(copy))).toThrow();
    }
  });
  it('leaves completed default irreversible, even with agency coverage', () => {
    const s = engine.newGame(setup);
    expect(submit(s, bank)).toBe(true);
    play(s, 4);
    post(catalog.chart, s.bank.ledger, {
      period: 4,
      phase: 'opex',
      source: 'fixture.loss',
      lines: [debit('8390', $(50e6)), credit(catalog.roles.cash, $(50e6))],
    });
    play(s);
    expect(s.status).toBe('failed');
    expect(engine.ratings(s).bank.pricing.issuer).toBe('D');
    expect(submit(s, { ...bank, action: 'withdraw' })).toBe(false);
    reload(s);
  });
  it('persists other banks’ public coverage separately from confidential ratings and from the forecast', () => {
    const peers = createEngine(bankConfig, {
      checkInvariants: true,
      assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() },
    });
    const s = peers.newGame({
      seed: 'OTHER',
      bankName: 'Elm',
      homeState: 'CA',
      homeCounty: 1,
      countyDeposits: 316e6,
      commonStock: $(3e6),
      surplus: $(27e6),
      preOpeningCosts: $(1.5e6),
    });
    const industry = required(s.industry);
    const f = (industry.agency = newCoverage(industry.closed.length));
    f.target[0] = 3;
    publishIndustry(industry, -1);
    const alternate = structuredClone(industry);
    alternate.camels.fill(5);
    f.target[0] = 9;
    required(alternate.agency).target[0] = 9;
    publishIndustry(industry, 3);
    publishIndustry(alternate, 3);
    expect(f).toEqual(alternate.agency);
    expect(f.grade[0]).toBe(6);
    publishIndustry(industry, 6);
    expect(f.lost[0]).toBe(1);
    expect(f.shock[0]).toBeCloseTo(0.54);
    expect(peers.forecastState(s).industry).toBeNull();
  });
});

it('applies the same filed downgrade to lines, municipal capacity, costs and the next run score', () => {
  const stable = engine.newGame(setup);
  play(stable, 14);
  expect(submit(stable, bank)).toBe(true);
  play(stable);
  // Identical books, replace the staged opinions with two known profiles.
  // Neither changes that quarter, the live release or its run assessment.
  required(stable.ratings.bank.pending).card = scorecard(strong);
  play(stable, 3);
  const hit = structuredClone(stable);
  const weak = { ...strong, stress: 1, allIn: 0 };
  required(hit.ratings.bank.pending).card = scorecard(weak);
  required(stable.ratings.bank.pending).card = scorecard(strong);
  expect(engine.ratings(stable).bank.current).toEqual(engine.ratings(hit).bank.current);
  play(hit);
  play(stable);
  expect(hit.summaries.at(-1)).toEqual(stable.summaries.at(-1));
  expect(hit.ratings.bank.history.at(-1)).toMatchObject({ previous: 1, grade: 4, watch: true });
  expect(hit.runs.player.score).toBeGreaterThan(stable.runs.player.score);
  play(stable, 2);
  play(hit, 2);
  required(hit.ratings.bank.pending).card = scorecard(weak);
  required(stable.ratings.bank.pending).card = scorecard(strong);
  play(hit);
  play(stable);
  expect(engine.wholesale(hit).publicFunds?.eligibleForRestricted).toBe(false);
  expect(engine.wholesale(stable).publicFunds?.eligibleForRestricted).toBe(true);
  expect(hit.ratings.bank.lostAt).toBe(21);
  const quote = (s: GameState) => fedFundsRate(catalog, s.rates, s.bank.borrowings.grade);
  expect(quote(hit)).toBeGreaterThan(quote(stable));
  expect(fedFundsLine(catalog, hit.bank, ORDINARY_STANDING)).toBeLessThan(fedFundsLine(catalog, stable.bank, ORDINARY_STANDING));
  reload(hit);
});
