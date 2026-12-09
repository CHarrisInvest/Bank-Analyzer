/**
 * The Community Reinvestment Act (10_capital_and_regulation.md §13): the share of a county's
 * households in low- and moderate-income geographies and the counties' incomes against their
 * areas' worked by hand; each criterion against its lines; the ratings of a small, an intermediate
 * small and a large bank as the regulation has them; the cycle; the player's evaluations in a
 * game, what its outreach, community development and credit standards do and cost; where its loans
 * fall inside and outside its assessment area; and the other banks' ratings at the start.
 */
import { bankConfig, capitalConfig, craConfig, CRA_RATINGS, type CraConfig } from '@denovo/config';
import type { GeoMsas } from '@denovo/data-schema';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addCounty,
  buildFranchiseModel,
  buildIncomeAreas,
  craCycle,
  craProducts,
  craSize,
  createClosings,
  createEngine,
  createIndustryCapital,
  createIndustryCra,
  criterionScore,
  lowModerateShare,
  marketRatesFromMacro,
  money,
  outreachLean,
  rateCra,
  recordCraMonth,
  CRA_SUMS,
  standardsLean,
  type CraFigures,
  type GameState,
  type MarketAssets,
  type NewGameSetup,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const $ = money.fromDollars;
const config: CraConfig = craConfig;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'CRA-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const sum = (state: GameState, id: (typeof CRA_SUMS)[number]) => state.cra.period[CRA_SUMS.indexOf(id)] as number;

/** A bank as examiners would measure it: lending at the market's pace, in its area, at the standard. */
const NEUTRAL: CraFigures = { loanToDeposit: 0.8, inArea: 1, geographic: 1, borrower: 1, development: 1, branches: 1, services: 1 };

/** The fixture's three counties with incomes: Fir $50,000 and Larch $100,000 (1,000 households each, state 0), Maple $80,000 (500, state 1). */
function withIncomes(markets: MarketAssets, metros?: GeoMsas): MarketAssets {
  return { ...markets, ...(metros ? { metros } : {}), incomes: { median: Float64Array.from([50_000, 100_000, 80_000]), households: Float64Array.from([1000, 1000, 500]) } };
}

describe('low- and moderate-income geographies on county figures', () => {
  it('puts half of a county’s households in them at 80% of its area’s median, fewer the richer it is', () => {
    expect(lowModerateShare(config.areas, 0.8)).toBeCloseTo(0.5, 12);
    expect(lowModerateShare(config.areas, 1)).toBeCloseTo(1 / (1 + 1.25 ** 4.2), 12);
    expect(lowModerateShare(config.areas, 0)).toBe(1);
    fc.assert(fc.property(fc.double({ min: 0.05, max: 5, noNaN: true }), fc.double({ min: 0.05, max: 5, noNaN: true }), (a, b) => (a <= b ? lowModerateShare(config.areas, a) >= lowModerateShare(config.areas, b) : true)));
  });

  it('sets a county’s median against its metropolitan area’s, or its state’s counties outside one, weighed by households', () => {
    const plain = withIncomes(marketsFixture());
    const areas = buildIncomeAreas(config.areas, plain);
    // Fir and Larch share state 0: (50,000 + 100,000) / 2 = 75,000. Maple is alone in state 1.
    expect(Array.from(areas?.relative ?? [])).toEqual([50_000 / 75_000, 100_000 / 75_000, 1].map((value) => expect.closeTo(value, 12)));
    expect(areas?.lowModerate[0]).toBeCloseTo(lowModerateShare(config.areas, 2 / 3), 12);
    // Fir in a metropolitan area of its own; Larch in a micropolitan one, which counts with its state's counties outside a metropolitan area.
    const geo = { ...plain.geo, counties: plain.geo.counties.map((county, c) => ({ ...county, cbsa: c === 0 ? 0 : c === 1 ? 1 : null })) };
    const metros = { schemaVersion: 1, cbsas: [{ idx: 0, code: '10000', title: 'Fir', type: 'metro', csa: null, counties: [0], centralCounties: [0], divisions: [] }, { idx: 1, code: '10001', title: 'Larch', type: 'micro', csa: null, counties: [1], centralCounties: [1], divisions: [] }], csas: [] } as GeoMsas;
    const split = buildIncomeAreas(config.areas, withIncomes({ ...plain, geo }, metros));
    expect(Array.from(split?.relative ?? [])).toEqual([1, 1, 1]);
    expect(buildIncomeAreas(config.areas, marketsFixture())).toBeNull();
  });
});

describe('a criterion against its lines', () => {
  it('scores 1.5 to 4.5 on the lines between ratings, straight between, held to 1 and 5', () => {
    const lines = config.measures.geographic;
    expect(criterionScore(lines, lines[0])).toBeCloseTo(1.5, 12);
    expect(criterionScore(lines, lines[1])).toBeCloseTo(2.5, 12);
    expect(criterionScore(lines, lines[2])).toBeCloseTo(3.5, 12);
    expect(criterionScore(lines, lines[3])).toBeCloseTo(4.5, 12);
    expect(criterionScore(lines, (lines[0] + lines[1]) / 2)).toBeCloseTo(2, 12);
    expect(criterionScore(lines, 10)).toBe(1);
    expect(criterionScore(lines, 0)).toBe(5);
    fc.assert(fc.property(fc.double({ min: 0, max: 3, noNaN: true }), fc.double({ min: 0, max: 3, noNaN: true }), (a, b) => (a <= b ? criterionScore(lines, a) >= criterionScore(lines, b) : true)));
  });

  it('sizes a bank by its assets: intermediate from $402 million, large from $1.609 billion', () => {
    expect(craSize(config, 401_999_999)).toBe('small');
    expect(craSize(config, 402_000_000)).toBe('intermediate');
    expect(craSize(config, 1_608_999_999)).toBe('intermediate');
    expect(craSize(config, 1_609_000_000)).toBe('large');
  });
});

describe('ratings', () => {
  it('rates a small bank on its lending, worked by hand', () => {
    // Loans over deposits 0.8 scores 2.3, lending in the area 1.0, the two spreads at the market's 2.3 each: mean 1.975, worst 2.3, the test 0.7 × 1.975 + 0.3 × 2.3.
    const result = rateCra(config, 'small', NEUTRAL);
    expect(result?.measures.loanToDeposit).toBeCloseTo(2.3, 12);
    expect(result?.measures.inArea).toBeCloseTo(1, 12);
    expect(result?.tests.lending).toBeCloseTo(0.7 * 1.975 + 0.3 * 2.3, 12);
    expect(result?.testRatings.lending).toBe('highSatisfactory');
    expect(result?.rating).toBe('satisfactory');
    expect(result?.points).toBeNull();
  });

  it('lets a small bank’s community development lift a satisfactory record, never one below it', () => {
    // The spreads at 1.3 score 1.1: the test 0.7 × 1.375 + 0.3 × 2.3 = 1.6525, satisfactory; community development at twice the standard (1) lifts it to 0.75 × 1.6525 + 0.25 = 1.489.
    const strong = { ...NEUTRAL, geographic: 1.3, borrower: 1.3 };
    expect(rateCra(config, 'small', strong)?.rating).toBe('satisfactory');
    expect(rateCra(config, 'small', { ...strong, development: 2 })?.rating).toBe('outstanding');
    const weak: CraFigures = { ...NEUTRAL, loanToDeposit: 0.3, inArea: 0.4, geographic: 0.6, borrower: 0.6 };
    expect(rateCra(config, 'small', weak)?.rating).toBe('needsToImprove');
    expect(rateCra(config, 'small', { ...weak, development: 2 })?.rating).toBe('needsToImprove');
  });

  it('rates an intermediate small bank satisfactory only where both its tests are', () => {
    const lending: CraFigures = { ...NEUTRAL, loanToDeposit: 1.1, geographic: 1.3, borrower: 1.3 };
    const both = rateCra(config, 'intermediate', lending);
    expect(both?.testRatings.lending).toBe('outstanding');
    expect(both?.rating).toBe('satisfactory');
    // Community development at 0.3 of what is expected scores 4.3: needs to improve, and so is the bank, its lending outstanding.
    const short = rateCra(config, 'intermediate', { ...lending, development: 0.3 });
    expect(short?.testRatings.development).toBe('needsToImprove');
    expect(short?.rating).toBe('needsToImprove');
  });

  it('adds a large bank’s points by test, and holds a bank below low satisfactory on lending to needs to improve', () => {
    const plain = rateCra(config, 'large', NEUTRAL);
    // High satisfactory on each test: 9 + 4 + 4 points.
    expect(plain?.testRatings).toEqual({ lending: 'highSatisfactory', investment: 'highSatisfactory', service: 'highSatisfactory' });
    expect(plain?.points).toBe(17);
    expect(plain?.rating).toBe('satisfactory');
    // Needs to improve on lending (3), outstanding on investment and service (6 and 6): 15 points, satisfactory by the table, held to needs to improve.
    const lopsided = rateCra(config, 'large', { loanToDeposit: 0.3, inArea: 0.4, geographic: 0.6, borrower: 0.6, development: 2, branches: 1.5, services: 2 });
    expect(lopsided?.testRatings).toEqual({ lending: 'needsToImprove', investment: 'outstanding', service: 'outstanding' });
    expect(lopsided?.points).toBe(15);
    expect(lopsided?.rating).toBe('needsToImprove');
  });

  it('rates a limited-purpose bank on community development alone, and leans every test as told', () => {
    const limited = rateCra(config, 'large', { ...NEUTRAL, loanToDeposit: 0, inArea: 0 }, 0, true);
    expect(Object.keys(limited?.tests ?? {})).toEqual(['development']);
    expect(limited?.rating).toBe('satisfactory');
    expect(rateCra(config, 'small', NEUTRAL, -0.6)?.rating).toBe('outstanding');
    expect(rateCra(config, 'small', NEUTRAL, 2)?.rating).toBe('needsToImprove');
    expect(rateCra(config, 'small', { ...NEUTRAL, loanToDeposit: null, inArea: null, geographic: null, borrower: null })).toBeNull();
  });

  it('evaluates a small bank again in four years at satisfactory and five at outstanding, sooner below; a large bank in three', () => {
    expect(craCycle(config, 'small', 'satisfactory')).toBe(48);
    expect(craCycle(config, 'intermediate', 'outstanding')).toBe(60);
    expect(craCycle(config, 'small', 'needsToImprove')).toBe(24);
    expect(craCycle(config, 'large', 'satisfactory')).toBe(36);
  });
});

describe('the player’s bank', () => {
  const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1]): GameState => {
    const state = engine.newGame(setup);
    // A bank opens with compliance in a department head's hands: outreach and community development are set here by hand.
    expect(engine.submitDecisions(state, { modes: { compliance: 'manual' } }).ok).toBe(true);
    if (patch) expect(engine.submitDecisions(state, patch).ok).toBe(true);
    for (let i = 0; i < months; i++) engine.advanceMonth(state);
    return state;
  };

  it('is first evaluated in its 25th month, reported two months after, and next at its cycle', () => {
    const state = played(config.cycle.firstExamMonth + config.cycle.reportMonthsAfter + 1);
    const report = state.alerts.find((alert) => alert.kind === 'craReport');
    expect(report?.month).toBe(config.cycle.firstExamMonth + config.cycle.reportMonthsAfter);
    const view = engine.cra(state);
    expect(view.ratings?.rating).toBe('satisfactory');
    expect(view.history).toHaveLength(1);
    expect(view.lastExam).toBe(config.cycle.firstExamMonth);
    expect(view.nextExam).toBe(config.cycle.firstExamMonth + craCycle(config, 'small', 'satisfactory'));
    expect(report?.policy).toBe(`satisfactory;small;lending:${view.history[0]?.ratings.tests.lending}`);
    // The record began again with the evaluation: the months since.
    expect(sum(state, 'months')).toBe(config.cycle.reportMonthsAfter + 1);
    // Outside the county markets its one office is its area, and every loan of its own is made there.
    expect(view.area).toHaveLength(1);
    expect(view.today?.figures.inArea).toBe(1);
    expect(view.today?.figures.geographic).toBeCloseTo(1, 12);
  });

  it('reaches more low- and moderate-income neighborhoods and borrowers with outreach, at a cost, and rates better for it', () => {
    const months = config.cycle.firstExamMonth;
    const plain = played(months);
    const active = played(months, { communityReinvestment: { outreach: 2, development: 2 } });
    const none = played(months, { communityReinvestment: { outreach: 0, development: 0 } });
    const figures = (state: GameState) => engine.cra(state).today?.figures;
    // Outside the markets, the spread of lending is what outreach leans it by: 1.3 at twice the standard, 0.7 at none.
    expect(figures(active)?.geographic).toBeCloseTo(outreachLean(catalog, 2), 12);
    expect(figures(none)?.geographic).toBeCloseTo(outreachLean(catalog, 0), 12);
    expect(figures(active)?.borrower).toBeCloseTo(1.3, 12);
    expect(figures(active)?.development).toBe(2);
    // The lending test scores better with outreach (lower is better), worse without it.
    const lending = (state: GameState) => engine.cra(state).today?.result.tests.lending ?? 0;
    expect(lending(active)).toBeLessThan(lending(plain));
    expect(lending(none)).toBeGreaterThan(lending(plain));
    const rank = (state: GameState) => CRA_RATINGS.indexOf(engine.cra(state).today?.result.rating ?? 'satisfactory');
    expect(rank(active)).toBeLessThanOrEqual(rank(plain));
    expect(rank(none)).toBeGreaterThanOrEqual(rank(plain));
    // What it spends: above the standard costs more than the lines hold, under it less.
    const spent = (state: GameState) => state.summaries.reduce((total, s) => total + s.noninterestExpense, 0);
    expect(spent(active)).toBeGreaterThan(spent(plain));
    expect(spent(none)).toBeLessThan(spent(plain));
    const view = engine.cra(active).programs;
    expect(view.outreachCost).toBeGreaterThan(engine.cra(plain).programs.outreachCost);
    expect(view.developmentHeld).toBeCloseTo(2 * config.programs.development.ofTier1 * ((active.bank.capital?.tier1 ?? 0) / 100), 6);
  });

  it('lends to more such borrowers at looser standards', () => {
    const ci = catalog.loans.findIndex((product) => product.id === 'ci_term');
    const mortgage = catalog.loans.findIndex((product) => product.id === 'res_1st_fixed30');
    for (const product of [ci, mortgage]) {
      expect(standardsLean(catalog, product, catalog.config.tiers.defaultStandardsLevel)).toBeCloseTo(1, 12);
      expect(standardsLean(catalog, product, 1)).toBeGreaterThan(1);
      expect(standardsLean(catalog, product, 5)).toBeLessThan(1);
    }
  });

  it('refuses a level outside the range, and lists a change of level', () => {
    const state = played(1);
    const codes = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(state, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);
    expect(codes({ communityReinvestment: { outreach: 2.5 } })).toEqual(['communityReinvestment.outreach: outOfRange']);
    expect(codes({ communityReinvestment: { grants: 1 } as never })).toEqual(['communityReinvestment.grants: unknown']);
    expect(engine.submitDecisions(state, { communityReinvestment: { development: 1.5 } }).ok).toBe(true);
    engine.advanceMonth(state);
    expect(state.changes.find((change) => change.control === 'communityReinvestment.development')).toMatchObject({ from: 1, to: 1.5, area: 'compliance', mode: 'manual' });
  });

  it('keeps its record and ratings through a save', () => {
    const state = played(config.cycle.firstExamMonth + config.cycle.reportMonthsAfter + 1);
    const loaded = engine.load(engine.save(state));
    expect(engine.hash(loaded)).toBe(engine.hash(state));
    expect(Array.from(loaded.cra.ratings)).toEqual(Array.from(state.cra.ratings));
    expect(Array.from(loaded.cra.period)).toEqual(Array.from(state.cra.period));
  });
});

describe('in the county markets', () => {
  const assets = { ...fixtureAssets(), industry: industryFixture(), markets: withIncomes(marketsFixture()) };
  const market = createEngine(bankConfig, { checkInvariants: true, assets });
  const founded: NewGameSetup = { seed: 'CRA-2', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), businessModel: 'commercial', style: 'handsOn' };

  it('places the month’s loans by what each county asked, outside the area where the bank lends from a loan production office or through partners', () => {
    const state = market.newGame(founded);
    state.plan = null;
    market.advanceMonth(state);
    const markets = market.markets;
    const guest = state.franchise;
    if (!markets || !guest) throw new Error('the game is in the county markets');
    const franchise = buildFranchiseModel(market.catalog, markets);
    const areas = buildIncomeAreas(bankConfig.cra.areas, assets.markets);
    const S = franchise.segments.length;
    const M = franchise.loanMarkets;
    // A loan production office in Fir, outside the area; Larch, the home county, has the bank's branch.
    const fir = addCounty(guest, 0, S, M);
    guest.loanOffices[fir] = 1;
    const larch = guest.counties.indexOf(1);
    const ci = market.catalog.loans.findIndex((product) => product.id === 'ci_term');
    const m = franchise.marketOf[ci] as number;
    for (let k = 0; k < guest.counties.length; k++) for (let n = 0; n < M; n++) guest.lending[k * M + n] = 0;
    guest.lending[larch * M + m] = 3;
    guest.lending[fir * M + m] = 1;
    const closing = createClosings(market.catalog);
    closing.volume[ci * market.catalog.tiers] = 1_000_000;
    const sales = state.bank.loans.sales.month;
    sales.made.fill(0);
    sales.partnerLent.fill(0);
    sales.partnerLent[ci] = 200_000;
    state.cra.period.fill(0);
    recordCraMonth(market.catalog, { franchise, markets, areas }, state, closing, craProducts(market.catalog));
    // A million counted; the partner's 200,000 outside; of the bank's own 800,000, Larch's three quarters inside.
    expect(sum(state, 'counted')).toBe(1_000_000);
    expect(sum(state, 'inArea')).toBeCloseTo(600_000, 6);
    const larchShare = areas?.lowModerate[1] as number;
    expect(sum(state, 'lowModerate')).toBeCloseTo(600_000 * larchShare, 6);
    expect(sum(state, 'benchmark')).toBeCloseTo(600_000 * larchShare, 6);
    const view = market.cra(state);
    expect(view.area.map((county) => county.label)).toEqual([expect.stringMatching(/^Larch/)]);
    expect(view.outside.map((county) => county.label)).toEqual([expect.stringMatching(/^Fir/)]);
  });

  it('rates the other banks from their filings as the game opens, the same in every game, and evaluates each on its cycle', () => {
    const one = market.newGame(founded);
    const two = market.newGame({ ...founded, seed: 'CRA-3' });
    one.plan = null;
    two.plan = null;
    market.advanceMonth(one);
    market.advanceMonth(two);
    const industry = market.industry;
    if (!industry || !one.industry || !two.industry) throw new Error('the game has other banks');
    expect(Array.from(one.industry.craRating)).toEqual(Array.from(two.industry.craRating));
    for (let b = 0; b < industry.count; b++) {
      if (industry.filed[b] !== 1) continue;
      expect(one.industry.craRating[b]).toBeGreaterThan(0);
      expect(one.industry.craNext[b]).toBeGreaterThan(0);
    }
    const counts = market.cra(one).industry;
    expect(CRA_RATINGS.reduce((total, id) => total + (counts?.[id] ?? 0), 0)).toBe(Array.from(industry.filed).filter((filed) => filed === 1).length);
    // A bank whose evaluation falls in the coming month is evaluated, and its next set by its cycle.
    one.industry.craNext[0] = one.meta.monthIndex;
    market.advanceMonth(one);
    expect(one.industry.craNext[0]).toBeGreaterThanOrEqual(one.meta.monthIndex - 1 + config.cycle.small.below);
  });

  it('counts a bank’s consumer loans where they are all it lends, and rates a bank that makes none of the loans the test counts on community development alone', () => {
    const state = market.newGame(founded);
    state.plan = null;
    market.advanceMonth(state);
    const industry = market.industry;
    if (!industry || !state.industry || !market.markets) throw new Error('the game has other banks');
    const cra = createIndustryCra(industry, market.markets, buildIncomeAreas(config.areas, assets.markets), config, createIndustryCapital(industry, capitalConfig));
    const counted = industry.books.filter((book) => config.lending.books.includes(book.id));
    const L = industry.sheet.count;
    const lender = Array.from({ length: industry.count }, (_, b) => b).find((b) => industry.filed[b] === 1 && counted.some((book) => (state.industry?.sheet[b * L + book.line] as number) > 0)) ?? 0;
    expect(cra.figures(state.industry, state.markets, lender)?.limitedPurpose).toBe(false);
    for (const book of counted) state.industry.sheet[lender * L + book.line] = 0;
    // Its consumer loans, now all it lends, are counted in their place; without them it is a limited-purpose bank.
    const consumer = industry.books.filter((book) => config.lending.consumer.books.includes(book.id));
    const lendsToConsumers = consumer.some((book) => (state.industry?.sheet[lender * L + book.line] as number) > 0);
    expect(cra.figures(state.industry, state.markets, lender)?.limitedPurpose).toBe(!lendsToConsumers);
    for (const book of consumer) state.industry.sheet[lender * L + book.line] = 0;
    expect(cra.figures(state.industry, state.markets, lender)?.limitedPurpose).toBe(true);
    expect(Object.keys(cra.evaluate(state.industry, state.markets, lender)?.tests ?? {})).toEqual(['development']);
  });
});
