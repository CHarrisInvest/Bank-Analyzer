/**
 * Marketing and brand (11_customers_satisfaction_marketing.md §4-§6; 05 §4.3; appendix B §8;
 * OWNER_DECISIONS.md 7.P4, 7.P5): the settings and their checks; what a budget spends and where;
 * channel prices that rise with every bank's spend in a media market; a Hill response that brings
 * less than twice as much for twice the spend; brand stocks; the other banks' budgets as a change
 * from what they filed, which leaves a county at rest as it was; lead quality; retention; the
 * compliance overlay; what the bank sees of its results; the costs; and the save.
 */
import { bankConfig, cohortsConfig, creditConfig, industryConfig, loanProducts, MARKETING_CHANNELS, MARKETING_TARGETS, macroModelConfig, marketDynamicsConfig, marketStructureConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  createIndustryCosts,
  BANK,
  buildCatalog,
  buildIndustryModel,
  buildMarketModel,
  buildMediaModel,
  createDepositClearing,
  createEngine,
  createIndustryMarketing,
  createIndustryState,
  createMarketState,
  defaultSettings,
  findingOdds,
  industryCreditParts,
  marketingFactors,
  marketingStateProblem,
  marketRatesFromMacro,
  mediaPrices,
  money,
  plannedSpend,
  applyPatch,
  type GameState,
  type NewGameSetup,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const $ = money.fromDollars;
const catalog = buildCatalog(bankConfig);
const config = bankConfig.marketing;
const C = MARKETING_CHANNELS.length;
const T = MARKETING_TARGETS.length;
const W = T + 1;
const channel = (id: (typeof MARKETING_CHANNELS)[number]) => MARKETING_CHANNELS.indexOf(id);
const target = (id: (typeof MARKETING_TARGETS)[number]) => MARKETING_TARGETS.indexOf(id);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const industry = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture(), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }));
const model = buildMarketModel(marketStructureConfig, marketDynamicsConfig, industry, marketsFixture());
const engine = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
const setup: NewGameSetup = { seed: 'MKT-1', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), businessModel: 'consumer', style: 'handsOn' };
const total = (list: ArrayLike<number>) => Array.from(list).reduce((sum, value) => sum + value, 0);

describe('the settings', () => {
  it('open a consumer bank at 0.15% of its assets with a balanced emphasis and a commercial bank at 0.1% on loans', () => {
    const consumer = defaultSettings(catalog, catalog.deposits.map(() => 0), 'balanced', 'consumer');
    const commercial = defaultSettings(catalog, catalog.deposits.map(() => 0), 'balanced', 'commercial');
    expect(consumer.marketing).toEqual({ mode: 'simple', budget: 0.0015, emphasis: 'balanced', focus: [], lines: [] });
    expect([commercial.marketing.budget, commercial.marketing.emphasis]).toEqual([0.001, 'loanGrowth']);
  });

  it('refuses a budget out of bounds, an unknown emphasis, a line aimed at what its channel does not fit, a retention line aimed at anything, and named counties outside the markets', () => {
    const settings = defaultSettings(catalog, catalog.deposits.map(() => 0));
    const codes = (patch: Parameters<typeof applyPatch>[2], counties = 10) => applyPatch(catalog, settings, patch, { counties, underWay: 0, branchesAllowed: true }).result.issues.map((issue) => `${issue.control}:${issue.code}`);
    expect(codes({ marketing: { budget: 0.02 } })).toEqual(['marketing.budget:outOfRange']);
    expect(codes({ marketing: { emphasis: 'loud' as never } })).toEqual(['marketing.emphasis:unknown']);
    expect(codes({ marketing: { lines: [{ channel: 'tv', target: 'commercial', monthly: 1000 }] } })).toEqual(['marketing.lines.0.target:notAllowed']);
    expect(codes({ marketing: { lines: [{ channel: 'email', target: 'checking', monthly: 1000 }] } })).toEqual(['marketing.lines.0.target:notAllowed']);
    expect(codes({ marketing: { lines: [{ channel: 'search', target: 'checking', monthly: 1000, from: 12, to: 6 }] } })).toEqual(['marketing.lines.0.to:outOfRange']);
    expect(codes({ marketing: { focus: [3] } }, 0)).toEqual(['marketing.focus:outOfRange']);
    expect(codes({ marketing: { focus: [3, 3] } })).toEqual(['marketing.focus.1:notAllowed']);
    const fine = applyPatch(catalog, settings, { marketing: { mode: 'advanced', focus: [4, 2], lines: [{ channel: 'email', monthly: 500 }, { channel: 'search', target: 'savings', monthly: 2000, county: 2, from: 3, to: 5 }] }, creativeRefresh: ['search'] }, { counties: 10, underWay: 0, branchesAllowed: true });
    expect(fine.result.ok).toBe(true);
    expect(fine.settings.marketing.focus).toEqual([2, 4]);
    expect(fine.settings.marketing.lines[0]).toEqual({ channel: 'email', target: null, monthly: 500, county: -1, from: -1, to: -1 });
    expect(fine.settings.creativeRefresh).toEqual(['search']);
  });

  it('spends the simple budget over the emphasis’ channels and the targets each fits, and the advanced lines in their months', () => {
    const spend = new Float64Array(C * W);
    const pinned: { cell: number; county: number; amount: number }[] = [];
    const settings = defaultSettings(catalog, catalog.deposits.map(() => 0), 'balanced', 'consumer');
    plannedSpend(config, settings, 120_000_000, 0, spend, pinned);
    // 0.15% of $120 million a year, $15,000 a month, spread in full.
    expect(total(spend)).toBeCloseTo(15_000, 6);
    const emphasis = config.emphases.balanced;
    let tv = 0;
    for (let w = 0; w < W; w++) tv += spend[channel('tv') * W + w] as number;
    expect(tv).toBeCloseTo(15_000 * (emphasis.channels.tv ?? 0), 6);
    // Nothing goes where a channel does not fit: mass media wins no larger business.
    expect(spend[channel('tv') * W + target('commercial')]).toBe(0);
    // Email sells to the customers the bank has.
    expect(spend[channel('email') * W + T]).toBeCloseTo(15_000 * (emphasis.channels.email ?? 0), 6);
    const lines = { ...settings, marketing: { ...settings.marketing, mode: 'advanced' as const, lines: [{ channel: 'search' as const, target: 'savings' as const, monthly: 2000, county: 7, from: 3, to: 5 }, { channel: 'mail' as const, target: 'certificates' as const, monthly: 500, county: -1, from: -1, to: -1 }] } };
    plannedSpend(config, lines, 120_000_000, 2, spend, pinned);
    expect(total(spend)).toBe(500);
    plannedSpend(config, lines, 120_000_000, 4, spend, pinned);
    expect(total(spend)).toBe(2500);
    expect(pinned).toEqual([{ cell: channel('search') * W + target('savings'), county: 7, amount: 2000 }]);
    // Aimed only at what the bank offers: a bank that makes no home or household loans spends a loan emphasis on business lending, in full.
    const business = { ...settings, marketing: { ...settings.marketing, emphasis: 'loanGrowth' as const } };
    const offered = MARKETING_TARGETS.map((id) => id === 'businessLoans' || id === 'commercial' || id === 'checking');
    plannedSpend(config, business, 120_000_000, 0, spend, pinned, offered);
    expect(total(spend)).toBeCloseTo(15_000, 6);
    for (let c = 0; c < C; c++) for (const id of ['mortgage', 'consumerLoans'] as const) expect(spend[c * W + target(id)]).toBe(0);
    // Bought leads fit no business the bank offers but small business loans, and spend there alone.
    expect(spend[channel('leads') * W + target('businessLoans')]).toBeGreaterThan(0);
  });
});

describe('prices in a media market', () => {
  const media = buildMediaModel(config, model, industry);
  it('rise with every bank’s spend there by each channel’s congestion exponent, within their bounds', () => {
    const banks = createIndustryState(industry, rates);
    const own = new Float64Array(C);
    const at = new Float64Array(C);
    const twice = new Float64Array(C);
    const budget = (b: number) => ((banks.marketingRate[b] as number) * 1e9) / 12;
    mediaPrices(config, media, 1, budget, own, 1, at);
    mediaPrices(config, media, 1, (b) => 2 * budget(b), own, 1, twice);
    const search = channel('search');
    const raw = (twice[search] as number) / (at[search] as number);
    // Where neither end is at a bound, twice the spend costs 2 to the 0.6 as much a click.
    if ((at[search] as number) > config.prices.lowest && (twice[search] as number) < config.prices.highest) expect(raw).toBeCloseTo(2 ** config.channels.search.congestion, 9);
    // A channel that does not congest costs the nation's price however much is spent.
    expect(at[channel('mail')]).toBe(1);
    for (const value of [...at, ...twice]) {
      expect(value).toBeGreaterThanOrEqual(config.prices.lowest);
      expect(value).toBeLessThanOrEqual(config.prices.highest);
    }
    // The player's own spend there raises it too.
    own[search] = 1e9;
    const more = new Float64Array(C);
    mediaPrices(config, media, 1, budget, own, 1, more);
    expect(more[search]).toBeGreaterThan(at[search] as number);
  });
});

describe('the other banks’ marketing', () => {
  const fresh = () => {
    const banks = createIndustryState(industry, rates);
    banks.depositGrowth.fill(0.04);
    return { banks, held: createMarketState(model, industry, banks) };
  };

  it('starts at what each bank filed and multiplies nothing, so a county at rest is as it was to the bit', () => {
    const { banks } = fresh();
    const out = new Float64Array(industry.count);
    expect(marketingFactors(config, industry, banks, out)).toBe(false);
    expect(Array.from(banks.marketingRate)).toEqual(Array.from(industry.marketingRate));
    const a = fresh();
    const b = fresh();
    const plain = createDepositClearing(marketDynamicsConfig, model, industry, bankConfig.satisfaction);
    const marketed = createDepositClearing(marketDynamicsConfig, model, industry, bankConfig.satisfaction, config);
    for (let k = 0; k < 3; k++) {
      plain.clear(a.held, a.banks, null);
      marketed.clear(b.held, b.banks, null);
    }
    expect(Array.from(b.held.deposits)).toEqual(Array.from(a.held.deposits));
  });

  it('moves a budget toward what earnings call for by no more than 15% a month, with its costs, and a bank spending more draws more', () => {
    const { banks } = fresh();
    const rule = createIndustryMarketing(config, industry);
    const start = banks.marketingRate[0] as number;
    // What it spends is a line of its costs (industry/costs.ts).
    const costs = createIndustryCosts(industry, bankConfig.industryCosts);
    const cost = costs.yearly(banks, 0, 1e9);
    // A turnaround halves what it wants: the first month takes no more than 15% off.
    rule.step(banks, null, (b) => b === 0);
    expect(banks.marketingRate[0]).toBeCloseTo(start * (1 - config.otherBanks.adjustment), 6);
    expect(costs.yearly(banks, 0, 1e9) - cost).toBeCloseTo(((banks.marketingRate[0] as number) - start) * 1e9, 2);
    expect(banks.brand[0]).toBeLessThan(0);
    // One bank spending twice what it filed draws more of what moves, the markets still tying.
    const a = fresh();
    const b = fresh();
    b.banks.marketingRate[0] = Math.fround(2 * (industry.marketingRate[0] as number));
    b.banks.brand[0] = Math.log(2);
    const factors = new Float64Array(industry.count);
    expect(marketingFactors(config, industry, b.banks, factors)).toBe(true);
    expect(factors[0]).toBeGreaterThan(1);
    expect(factors[1]).toBe(1);
    const clearing = createDepositClearing(marketDynamicsConfig, model, industry, bankConfig.satisfaction, config);
    const owned = (state: typeof a.held) => {
      let held = 0;
      for (let h = 0; h < model.holders; h++) if (model.holderKind[h] === BANK && state.owner[model.holderOwner[h] as number] === 0) for (let s = 0; s < model.segments.length; s++) held += state.deposits[h * model.segments.length + s] as number;
      return held;
    };
    const before = owned(b.held);
    for (let k = 0; k < 12; k++) {
      clearing.clear(a.held, a.banks, null);
      clearing.clear(b.held, b.banks, null);
    }
    expect(owned(b.held) / before).toBeGreaterThan(owned(a.held) / before + 0.002);
    expect(Math.abs(total(b.held.segments) / total(a.held.segments) - 1)).toBeLessThan(1e-9);
  });
});

describe('marketing in a game in the county markets', () => {
  const played = (() => {
    const game = engine.newGame(setup);
    engine.advance(game, { target: { months: 12 }, stopOn: [] });
    return game;
  })();
  const copy = () => engine.load(engine.save(played));

  it('wins customers who bring their money through the bank’s pull, prices its channels and builds its brand', () => {
    const view = engine.marketing(played);
    expect(view.spentYear).toBeGreaterThan(0);
    const won = view.targets.reduce((sum, entry) => sum + entry.yearWon, 0);
    expect(won).toBeGreaterThan(0);
    const checking = view.targets.find((entry) => entry.id === 'checking');
    expect(checking?.cac).not.toBeNull();
    // Each channel's price in the bank's county is taken from every bank's spend there.
    expect(view.channels.find((entry) => entry.id === 'search')?.prices.length).toBeGreaterThan(0);
    // Brand: the county's own stock is up, and its offices alone make a part of it known.
    const home = view.brand.counties.find((entry) => entry.county === setup.homeCounty);
    expect(home?.local).toBeGreaterThan(0);
    expect(home?.presence).toBeGreaterThan(0);
    expect(home?.awareness).toBeGreaterThanOrEqual(home?.local ?? 1);
  });

  it('brings fewer than twice the customers for twice the budget (11 §4.2), and none for none', () => {
    const won = (budget: number) => {
      const game = copy();
      engine.submitDecisions(game, { marketing: { budget } });
      engine.advance(game, { target: { months: 6 }, stopOn: [] });
      return engine.marketing(game).targets.reduce((sum, entry) => sum + entry.won, 0);
    };
    const one = won(0.003);
    const two = won(0.006);
    expect(two).toBeGreaterThan(one);
    expect(two).toBeLessThan(2 * one);
    // Stopping leaves only what last months' spend carries (local television, content); a bank that never spends wins no one.
    const stopped = won(0);
    expect(stopped).toBeGreaterThan(0);
    expect(stopped).toBeLessThan(one / 2);
    const never = engine.newGame(setup);
    engine.submitDecisions(never, { marketing: { budget: 0 } });
    engine.advance(never, { target: { months: 6 }, stopOn: [] });
    expect(engine.marketing(never).targets.reduce((sum, entry) => sum + entry.yearWon, 0)).toBe(0);
  });

  it('is paid on the marketing line, its disclosure reviews on professional fees, and the line holds nothing of its own', () => {
    expect(bankConfig.opex.lines.find((line) => line.id === 'marketing')).toMatchObject({ annualFixed: 0, perDollar: {} });
    const game = copy();
    engine.advance(game, { target: { months: 1 }, stopOn: [] });
    const expense = (code: string) => (game.bank.ledger.periods.at(-1)?.activity[catalog.chart.leafByCode.get(code) as number] ?? 0) as number;
    let spent = 0;
    for (const value of game.marketing.spend) spent += value;
    expect(spent).toBeGreaterThan(0);
    // The month's spend, and its outreach under the Community Reinvestment Act, which posts there too: this bank pays no opening bonus.
    const outreach = engine.cra(game).programs.outreachCost / 12;
    expect(expense('8320') / 100 - spent).toBeCloseTo(outreach, -1);
    expect(game.marketing.disclosurePaid).toBeGreaterThan(0);
  });

  it('keeps its customers and sells them more where it spends on retention', () => {
    const at = (monthly: number) => {
      const game = copy();
      engine.submitDecisions(game, { marketing: { mode: 'advanced', lines: monthly > 0 ? [{ channel: 'email', monthly }] : [] } });
      engine.advance(game, { target: { months: 1 }, stopOn: [] });
      return engine.marketing(game).retention;
    };
    const none = at(0);
    const some = at(5000);
    expect(none).toMatchObject({ crossSell: 1, attrition: 1 });
    expect(some.crossSell).toBeGreaterThan(1);
    expect(some.attrition).toBeLessThan(1);
    expect(some.crossSell).toBeLessThanOrEqual(1 + config.retention.crossSell);
  });

  it('sees its results by last touch, crediting the bottom of the funnel over brand, and with noise in the game', () => {
    const game = copy();
    engine.submitDecisions(game, { marketing: { mode: 'advanced', lines: [{ channel: 'tv', target: 'checking', monthly: 20_000 }, { channel: 'search', target: 'checking', monthly: 2_000 }] } });
    engine.advance(game, { target: { months: 3 }, stopOn: [] });
    const cells = engine.marketing(game).cells.filter((cell) => cell.target === 'checking');
    const tv = cells.find((cell) => cell.channel === 'tv');
    const search = cells.find((cell) => cell.channel === 'search');
    expect(tv && search).toBeTruthy();
    // Search's share of what is seen is over its share of what was won.
    const seen = (tv?.observed ?? 0) + (search?.observed ?? 0);
    const won = (tv?.won ?? 0) + (search?.won ?? 0);
    expect((search?.observed ?? 0) / seen).toBeGreaterThan((search?.won ?? 0) / won);
    expect(engine.marketing(game).incremental).toBeNull();
  });

  it('flags lending marketing that avoids the area’s low- and moderate-income counties, and teasers raise consumer compliance’s odds alone', () => {
    const strength = [1, 1, 1, 1, 1];
    const plain = findingOdds(catalog, strength);
    const raised = findingOdds(catalog, strength, 1.5);
    expect(raised.map((odds, i) => odds / (plain[i] as number))).toEqual([1, 1.5, 1, 1, 1].map((value, i) => (i === 1 ? Math.min(bankConfig.compliance.odds.highest / (plain[1] as number), value) : value)));
    const game = copy();
    engine.submitDecisions(game, { marketing: { mode: 'advanced', lines: [{ channel: 'creators', target: 'savings', monthly: 10_000 }] } });
    engine.advance(game, { target: { months: 1 }, stopOn: [] });
    expect(game.marketing.teaser).toBeCloseTo(config.channels.creators.udaap, 9);
    expect(game.marketing.odds).toBeGreaterThan(1);
  });

  it('weakens the borrowers bought leads bring', () => {
    const approvals = (channelId: 'leads' | 'referral') => {
      const game = copy();
      engine.submitDecisions(game, { marketing: { mode: 'advanced', lines: [{ channel: channelId, target: 'mortgage', monthly: 50_000 }, { channel: channelId, target: 'consumerLoans', monthly: 50_000 }] } });
      engine.advance(game, { target: { months: 2 }, stopOn: [] });
      const view = engine.marketing(game);
      return view.targets.filter((entry) => entry.id === 'mortgage' || entry.id === 'consumerLoans').reduce((sum, entry) => sum + entry.won, 0) > 0 ? game : null;
    };
    const leads = approvals('leads');
    const referral = approvals('referral');
    expect(leads && referral).toBeTruthy();
    expect(config.channels.leads.leadQuality).toBeGreaterThan(config.channels.referral.leadQuality);
  });

  it('keeps its marketing in a save, and refuses a save whose record of it is broken', () => {
    const loaded = engine.load(engine.save(played));
    expect(Array.from(loaded.marketing.adstock)).toEqual(Array.from(played.marketing.adstock));
    expect(Array.from(loaded.marketing.brandCounties)).toEqual(Array.from(played.marketing.brandCounties));
    expect(marketingStateProblem(loaded.marketing)).toBeNull();
    const broken = { ...loaded.marketing, brandCounty: new Float64Array(0) } as GameState['marketing'];
    expect(marketingStateProblem(broken)).not.toBeNull();
  });
});
