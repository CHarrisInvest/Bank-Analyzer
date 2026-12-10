/**
 * Enforcement, prompt corrective action's statutory limits and the de novo business plan
 * (10_capital_and_regulation.md §4.1, §5, §6.3; 14_ai_banks_and_competition.md §4.5): the ladder
 * worked by hand, raised by reports and by findings left past due and lifted a step at a time; a
 * consent order's penalty and capital directive; each capital category's limits; the month's hold
 * on growth, by hand and in a game; the plan built from the new game's projection, its quarters,
 * its band on assets and on wholesale funding, and what it covers; the gates on new lines of
 * business; and the other banks under enforcement turning around.
 */
import { bankConfig, capitalConfig, cohortsConfig, creditConfig, ENFORCEMENT_ACTIONS, enforcementConfig, examsConfig, industryConfig, loanProducts, macroModelConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  actionAfterReport,
  actionForComposite,
  actOnPastDue,
  actOnReport,
  buildIndustryModel,
  createEngine,
  createIndustryCapital,
  createIndustryMonth,
  createIndustryState,
  createIndustrySupervision,
  depositRateCap,
  FINDING,
  holdBinds,
  industryCreditParts,
  industryEnforcement,
  marketDepositRate,
  marketRatesFromMacro,
  money,
  monthHold,
  NO_CYCLE,
  plannedAt,
  planQuarters,
  RATING_SLOTS,
  RESULT_AT,
  RESULT_LINES,
  RESULT_MONTHS,
  restrictionsOf,
  type GameState,
  type NewGameSetup,
  type PlayerBank,
  type Ratings,
} from '../src/index';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'ENFORCEMENT-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const config = enforcementConfig;
const action = (id: (typeof ENFORCEMENT_ACTIONS)[number]) => ENFORCEMENT_ACTIONS.indexOf(id);
const played = (months: number, over: Partial<NewGameSetup> = {}): GameState => {
  const state = engine.newGame({ ...setup, ...over });
  for (let i = 0; i < months; i++) engine.advanceMonth(state);
  return state;
};
const rated = (composite: number): Ratings => ({ capital: composite, assetQuality: composite, management: composite, earnings: composite, liquidity: composite, sensitivity: composite, composite });
/** Capital as last measured, said to be in another category. */
const categorized = (state: GameState, category: NonNullable<PlayerBank['capital']>['category']) => {
  state.bank.capital = { ...(state.bank.capital as NonNullable<PlayerBank['capital']>), category, wellCapitalized: category === 'wellCapitalized' };
};

describe('the enforcement ladder', () => {
  it('calls for an action by the composite: a memorandum at 3, a formal agreement at 4, a consent order at 5', () => {
    expect([1, 2, 3, 4, 5].map((composite) => actionForComposite(catalog, composite))).toEqual(['none', 'none', 'informal', 'formal', 'consent']);
  });

  it('raises an action at once and lifts it a step a report, and keeps a consent order while the bank is short of the capital it requires', () => {
    expect(actionAfterReport(catalog, action('none'), action('formal'), false)).toBe(action('formal'));
    expect(actionAfterReport(catalog, action('consent'), action('none'), false)).toBe(action('consent') - config.ladder.liftSteps);
    expect(actionAfterReport(catalog, action('formal'), action('informal'), false)).toBe(action('informal'));
    expect(actionAfterReport(catalog, action('consent'), action('informal'), true)).toBe(action('consent'));
    expect(actionAfterReport(catalog, action('formal'), action('none'), true)).toBe(action('informal'));
  });

  it('moves the action at a report, puts a bank rated a problem on the list and takes it off, and comes with a penalty and a capital directive at a consent order', () => {
    const state = played(3);
    const assets = (state.summaries.at(-1)?.totalAssets ?? 0) / 100;
    const formal = actOnReport(catalog, state, 3, rated(4));
    expect(formal).toMatchObject({ move: { from: 'none', to: 'formal', penalty: 0 }, listed: true, delisted: false });
    expect(state.enforcement).toMatchObject({ action: action('formal'), since: 3, problem: 1 });
    const consent = actOnReport(catalog, state, 4, rated(5));
    // A consent order's penalty: $100,000 and 0.05% of assets, in cents.
    expect(consent.move).toMatchObject({ from: 'formal', to: 'consent', penalty: Math.round((config.consentOrder.penalty.fixed + config.consentOrder.penalty.perAssets * assets) * 100) });
    expect(state.enforcement.penaltyDue).toBe(consent.move?.penalty);
    // A sound report lifts it a step, and takes the bank off the list.
    const eased = actOnReport(catalog, state, 5, rated(2));
    expect(eased).toMatchObject({ move: { from: 'consent', to: 'formal' }, listed: false, delisted: true });
    expect(state.enforcement.history.map((entry) => [entry.month, ENFORCEMENT_ACTIONS[entry.action]])).toEqual([[3, 'formal'], [4, 'consent'], [5, 'formal']]);
  });

  it('raises the action as findings pass their deadline, to a consent order for the Bank Secrecy Act, and holds an action while one is past due', () => {
    const state = played(3);
    expect(actOnPastDue(catalog, state, 3, [])).toBeNull();
    expect(actOnPastDue(catalog, state, 3, ['rateRiskLimits'])).toMatchObject({ from: 'none', to: config.ladder.pastDueAtLeast });
    expect(actOnPastDue(catalog, state, 4, ['liquidityLimits', 'allowance'])).toMatchObject({ from: 'informal', to: 'formal' });
    expect(actOnPastDue(catalog, state, 5, ['bsaAml'])).toMatchObject({ from: 'formal', to: 'consent' });
    expect(state.enforcement.penaltyDue).toBeGreaterThan(0);
    // A report that rates the bank sound lifts nothing below a memorandum while a finding stands past due.
    const other = played(3);
    other.enforcement.action = action('informal');
    other.supervision.findings.push({ id: 1, kind: 0, found: 1, opened: 2, deadline: 3, met: 0, status: FINDING.pastDue, closed: -1 });
    expect(actOnReport(catalog, other, 4, rated(1)).move).toBeNull();
    expect(other.enforcement.action).toBe(action('informal'));
    // Nor a consent order a step, though the bank's capital meets the order's (Phase 6 stage 12): it stands until the finding is met.
    other.enforcement.action = action('consent');
    expect(actOnReport(catalog, other, 5, rated(2)).move).toBeNull();
    expect(other.enforcement.action).toBe(action('consent'));
    for (const finding of other.supervision.findings) Object.assign(finding, { status: FINDING.met, closed: 5 });
    expect(actOnReport(catalog, other, 6, rated(2)).move).toMatchObject({ from: 'consent', to: 'formal' });
  });

  it('pays a consent order’s penalty the next month, kept out of taxable income, and holds the bank to adequately capitalized at best', () => {
    const state = played(3);
    actOnReport(catalog, state, 3, rated(5));
    const due = state.enforcement.penaltyDue;
    const turn = engine.advanceMonth(state);
    expect(state.enforcement.penaltyDue).toBe(0);
    expect(state.enforcement.penalties).toEqual([{ month: 3, amount: due }]);
    expect(state.compliance.penaltyPaid).toBe(due);
    // Its capital is ample, but the order's capital directive leaves it adequately capitalized: brokered deposits closed, its rates capped.
    expect(state.bank.capital?.leverageRatio).toBeGreaterThan(config.consentOrder.capital.leverage);
    expect(state.bank.capital).toMatchObject({ directive: true, category: 'adequatelyCapitalized', wellCapitalized: false });
    expect(turn.summary.category).toBe('adequatelyCapitalized');
    expect(engine.submitDecisions(state, { depositOrders: [{ product: 'brokered_cd', amount: $(1_000_000) }] }).issues[0]?.code).toBe('undercapitalized');
  });
});

describe('each capital category’s limits', () => {
  it('hold nothing of a well or adequately capitalized bank, and from undercapitalized hold its assets to the last quarter’s average and bar new activities', () => {
    const state = played(4);
    state.enforcement.quarterAssets = $(40_000_000);
    state.plan = null;
    expect(restrictionsOf(catalog, state, 4)).toMatchObject({ growthCap: null, activitiesBarredBy: null, prevailingRates: false, capitalDirective: false });
    categorized(state, 'adequatelyCapitalized');
    expect(restrictionsOf(catalog, state, 4)).toMatchObject({ growthCap: null, activitiesBarredBy: null });
    categorized(state, 'undercapitalized');
    expect(restrictionsOf(catalog, state, 4)).toMatchObject({ growthCap: $(40_000_000), growthBy: 'pca', activitiesBarredBy: 'pca', prevailingRates: false });
    categorized(state, 'significantlyUndercapitalized');
    expect(restrictionsOf(catalog, state, 4)).toMatchObject({ growthCap: $(40_000_000), prevailingRates: true });
  });

  it('pay a significantly undercapitalized bank’s depositors no more than the market’s rate', () => {
    const savings = catalog.deposits.findIndex((p) => p.id === 'savings');
    expect(depositRateCap(catalog, rates, savings, undefined, true)).toBe(marketDepositRate(catalog, rates, savings));
    expect(depositRateCap(catalog, rates, savings)).toBeGreaterThan(marketDepositRate(catalog, rates, savings));
  });

  it('hold the growth of a bank under a formal agreement to 5% a year of the last quarter’s average, and under a consent order to none', () => {
    const state = played(4);
    state.plan = null;
    state.enforcement.quarterAssets = $(40_000_000);
    state.enforcement.action = action('formal');
    // $40M grown a quarter's share of 5%.
    expect(restrictionsOf(catalog, state, 4)).toMatchObject({ growthCap: $(40_500_000), growthBy: 'formal', activitiesBarredBy: 'formal', capitalDirective: false });
    state.enforcement.action = action('consent');
    expect(restrictionsOf(catalog, state, 4)).toMatchObject({ growthCap: $(40_000_000), growthBy: 'consent', capitalDirective: true });
    state.enforcement.action = action('informal');
    expect(restrictionsOf(catalog, state, 4)).toMatchObject({ growthCap: null, activitiesBarredBy: null });
  });
});

describe('the month’s hold on growth', () => {
  it('is the room under the cap, which binds where last month brought more new money', () => {
    const state = played(2);
    const assets = state.summaries.at(-1)?.totalAssets ?? 0;
    const limits = { ...restrictionsOf(catalog, state, 2), growthCap: assets + 1_000, growthBy: 'pca' as const, wholesaleCap: null };
    // Room of $10: it binds against $20 of new money last month, not against $4.
    expect(monthHold(catalog, state, limits, 2_000)).toMatchObject({ room: 1_000, borrowRoom: 1_000, binds: true, by: 'pca' });
    expect(monthHold(catalog, state, limits, 400)).toMatchObject({ room: 1_000, borrowRoom: 1_000, binds: false });
    expect(holdBinds(monthHold(catalog, state, limits, 2_000))).toBe(true);
    // Over the cap there is no room.
    expect(monthHold(catalog, state, { ...limits, growthCap: assets - 1 }, 0)).toMatchObject({ room: -1, borrowRoom: 0, binds: true });
    // Nothing holds it.
    expect(monthHold(catalog, state, { ...limits, growthCap: null, growthBy: null }, 400)).toMatchObject({ room: null, borrowRoom: Number.POSITIVE_INFINITY, termRoom: Number.POSITIVE_INFINITY, binds: false });
  });

  it('takes no more new money in the county markets than the room, and the county’s other holders take the rest', () => {
    const market = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
    const founded = { seed: 'ENFORCEMENT-3', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), businessModel: 'consumer' as const, style: 'handsOn' as const };
    const held = market.newGame(founded);
    const free = market.newGame(founded);
    for (const game of [held, free]) {
      game.plan = null;
      for (let i = 0; i < 6; i++) market.advanceMonth(game);
    }
    const cap = held.summaries.at(-1)?.totalAssets ?? 0;
    held.enforcement.quarterAssets = cap;
    held.enforcement.action = action('consent');
    let most = 0;
    for (let i = 0; i < 6; i++) {
      market.advanceMonth(held);
      market.advanceMonth(free);
      const quarter = held.enforcement.quarterAssets;
      most = Math.max(most, (held.summaries.at(-1)?.totalAssets ?? 0) / quarter - 1);
    }
    // Every invariant held, the markets' among them; the held bank stays within a small margin of what it may come to (interest credited and earnings are not new money), its twin grows.
    expect(most).toBeLessThan(0.005);
    expect((free.summaries.at(-1)?.totalAssets ?? 0) / cap - 1).toBeGreaterThan(0.02);
  });

  it('keeps a bank under a consent order near the last quarter’s average while its twin grows, and tells the player', () => {
    const held = played(6);
    const free = played(6);
    held.plan = null;
    free.plan = null;
    const cap = held.summaries.at(-1)?.totalAssets ?? 0;
    held.enforcement.quarterAssets = cap;
    held.enforcement.action = action('consent');
    const alerts: string[] = [];
    for (let i = 0; i < 6; i++) {
      alerts.push(...engine.advanceMonth(held).alerts.map((alert) => alert.kind));
      engine.advanceMonth(free);
    }
    expect(alerts).toContain('growthHeld');
    expect(alerts.filter((kind) => kind === 'growthHeld')).toHaveLength(1);
    const grown = (state: GameState) => (state.summaries.at(-1)?.totalAssets ?? 0) / cap - 1;
    expect(grown(free)).toBeGreaterThan(0.05);
    expect(grown(held)).toBeLessThan(0.01);
  });
});

describe('the de novo business plan', () => {
  it('is the new game’s projection, quarter by quarter through the de novo period, and covers what the bank opened offering', () => {
    const state = engine.newGame({ ...setup, businessModel: 'consumer' });
    const plan = state.plan;
    if (!plan) throw new Error('a new game has a plan');
    expect(planQuarters(catalog)).toBe(capitalConfig.deNovo.months / 3);
    expect(Array.from(plan.endsAt)).toEqual(Array.from({ length: planQuarters(catalog) }, (_, q) => 3 * q + 2));
    // The plan's bank grows; its projection is the same as the engine's own.
    const projected = engine.forecast(engine.newGame({ ...setup, businessModel: 'consumer' }), { months: 36 }).months;
    for (let q = 0; q < planQuarters(catalog); q++) expect(plannedAt(plan, q, 'assets')).toBe(projected[3 * q + 2]?.totalAssets);
    expect(plannedAt(plan, 11, 'assets')).toBeGreaterThan(plannedAt(plan, 0, 'assets'));
    expect(plan.reported).toBe(0);
    expect(Array.from(plan.loans)).toEqual(state.settings.loanOffered.map((offered) => (offered ? 1 : 0)));
    expect(plan.partners).toBe(0);
    // A bank opened with no business model offers everything, partners too.
    expect(engine.newGame(setup).plan?.partners).toBe(1);
  });

  it('sets each quarter end’s figures beside the plan’s, and holds the bank to its band', () => {
    const state = engine.newGame({ ...setup, businessModel: 'consumer' });
    for (let i = 0; i < 6; i++) engine.advanceMonth(state);
    const plan = state.plan;
    if (!plan) throw new Error('a new game has a plan');
    expect(plan.reported).toBe(2);
    const view = engine.businessPlan(state);
    expect(view.quarters[1]?.actual?.assets).toBe((state.summaries.at(-1)?.totalAssets ?? 0) / 100);
    expect(view.quarters[2]?.actual).toBeNull();
    expect(view.limits?.assets).toBe(Math.round(plannedAt(plan, 2, 'assets') * (1 + config.deNovoPlan.assetBand)) / 100);
    expect(restrictionsOf(catalog, state, 6)).toMatchObject({ growthBy: 'plan', growthCap: Math.round(plannedAt(plan, 2, 'assets') * (1 + config.deNovoPlan.assetBand)) });
    expect(view.deviation).toBeCloseTo(Math.abs((view.quarters[1]?.departure?.assets ?? 0)), 12);
  });

  it('takes what the bank decides before it opens into the plan', () => {
    const state = engine.newGame({ ...setup, businessModel: 'consumer' });
    const before = state.plan;
    expect(before?.partners).toBe(0);
    expect(engine.submitDecisions(state, { loanOffered: { ci_term: true }, partners: { development: 'active' } }).ok).toBe(true);
    expect(state.plan).not.toBe(before);
    expect(state.plan?.loans[catalog.loans.findIndex((p) => p.id === 'ci_term')]).toBe(1);
    expect(state.plan?.partners).toBe(1);
    // A game with no plan keeps none.
    state.plan = null;
    expect(engine.submitDecisions(state, { loanOffered: { ci_line: true } }).ok).toBe(true);
    expect(state.plan).toBeNull();
  });

  it('refuses a new kind of lending or a partner once the bank has opened, and not another product of a kind it lends in', () => {
    const engineWithOffers = createEngine(bankConfig, { checkInvariants: true });
    const state = engineWithOffers.newGame({ ...setup, businessModel: 'consumer' });
    engineWithOffers.advanceMonth(state);
    expect(engineWithOffers.submitDecisions(state, { loanOffered: { ci_term: true } }).issues).toEqual([{ control: 'loanOffered.ci_term', code: 'notInPlan' }]);
    expect(engineWithOffers.submitDecisions(state, { loanOffered: { res_jumbo: true } }).ok).toBe(true);
    // Deposit products carry no risk the plan weighs.
    expect(engineWithOffers.submitDecisions(state, { depositOffered: { ira_cd: true } }).ok).toBe(true);
    // Past the de novo period the plan holds nothing.
    state.meta.monthIndex = 36 as typeof state.meta.monthIndex;
    expect(engineWithOffers.submitDecisions(state, { loanOffered: { ci_term: true } }).ok).toBe(true);
  });

  it('holds wholesale funding for a term to the plan’s share and its band', () => {
    const state = engine.newGame({ ...setup, businessModel: 'consumer' });
    engine.advanceMonth(state);
    expect(engine.submitDecisions(state, { modes: { funding: 'manual' }, depositOrders: [{ product: 'brokered_cd', amount: $(5_000_000) }] }).ok).toBe(true);
    const assets = state.summaries.at(-1)?.totalAssets ?? 0;
    const turn = engine.advanceMonth(state);
    const sold = turn.changes.find((entry) => entry.control === 'deposits.sold.brokered_cd')?.to as number;
    // (w + x) / (a + x) = 10%: x = a / 9, the plan's share being none.
    expect(sold).toBe(Math.floor((config.deNovoPlan.fundingBand * assets) / (1 - config.deNovoPlan.fundingBand)));
    expect(sold).toBeLessThan($(5_000_000));
  });
});

describe('new activities under an action or short of capital', () => {
  it('are barred: a new kind of lending, an approval, a partner and an office', () => {
    const market = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
    const state = market.newGame({ seed: 'ENFORCEMENT-2', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), businessModel: 'consumer', style: 'handsOn' });
    market.advanceMonth(state);
    state.plan = null;
    expect(market.submitDecisions(state, { offices: [{ county: 0, kind: 'lpo' }] }).ok).toBe(true);
    expect(market.submitDecisions(state, { offices: [] }).ok).toBe(true);
    state.enforcement.action = action('formal');
    const codes = (patch: Parameters<typeof market.submitDecisions>[1]) => market.submitDecisions(state, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);
    expect(codes({ loanOffered: { ci_term: true } })).toEqual(['loanOffered.ci_term: restricted']);
    expect(codes({ approvals: ['sbaLender'] })).toEqual(['approvals.sbaLender: restricted']);
    expect(codes({ offices: [{ county: 0, kind: 'lpo' }] })).toEqual(['offices.0: restricted']);
    // Another product of a kind it lends in is no new line.
    expect(codes({ loanOffered: { res_jumbo: true } })).toEqual([]);
    state.enforcement.action = action('none');
    categorized(state, 'undercapitalized');
    expect(codes({ loanOffered: { ci_term: true } })).toEqual(['loanOffered.ci_term: restricted']);
  });
});

describe('the other banks under enforcement', () => {
  const model = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture({ banks: FIXTURE_BANKS }), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }), true);
  const capital = createIndustryCapital(model, capitalConfig);
  const supervision = createIndustrySupervision(model, capital, examsConfig, creditConfig.concentration, loanProducts, enforcementConfig);
  const retained = model.sheet.retainedEarnings;
  const composite = (state: ReturnType<typeof createIndustryState>, b: number) => state.camels[b * RATING_SLOTS + RATING_SLOTS - 1] as number;

  it('stand under what their rating calls for as the game opens, and the public actions are listed', () => {
    const state = createIndustryState(model, rates);
    // Alder loses most of its capital before it is first rated.
    state.sheet[retained] = (state.sheet[retained] as number) - 92e6;
    supervision.step(state, 0, null);
    for (let b = 0; b < model.count; b++) {
      if (model.filed[b] !== 1) continue;
      expect(ENFORCEMENT_ACTIONS[state.enforcement[b] as number]).toBe(enforcementConfig.ladder.byComposite[composite(state, b) - 1]);
    }
    expect(composite(state, 0)).toBeGreaterThanOrEqual(4);
    const listed = industryEnforcement(model, state, enforcementConfig);
    expect(listed.public.map((entry) => entry.bank)).toContain(0);
    expect(listed.byAction.none + listed.byAction.informal + listed.byAction.formal + listed.byAction.consent).toBe(model.count);
  });

  it('turn around under a formal agreement: tighter standards, no growth and no dividends', () => {
    const month = createIndustryMonth(model, { runs: bankConfig.runs, borrowing: bankConfig.borrowing, capital: capitalConfig, loans: bankConfig.loanProducts, enforcement: enforcementConfig });
    const plain = createIndustryMonth(model, { runs: bankConfig.runs, borrowing: bankConfig.borrowing, capital: capitalConfig, loans: bankConfig.loanProducts });
    const turning = createIndustryState(model, rates);
    const carrying = createIndustryState(model, rates);
    turning.enforcement[0] = action('formal');
    carrying.enforcement[0] = action('formal');
    turning.loanGrowth[0] = 0.08;
    carrying.loanGrowth[0] = 0.08;
    month.decide(turning, rates);
    plain.decide(carrying, rates);
    expect(turning.standards[0]).toBeGreaterThan(carrying.standards[0] as number);
    expect(turning.loanGrowth[0]).toBeLessThanOrEqual(enforcementConfig.otherBanks.growthAtMost);
    expect(turning.depositGrowth[0]).toBeLessThanOrEqual(enforcementConfig.otherBanks.growthAtMost);
    expect(carrying.loanGrowth[0]).toBeGreaterThan(0.05);
    month.resolve(turning, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: true });
    plain.resolve(carrying, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: true });
    const R = RESULT_LINES.length;
    const paid = (state: typeof turning) => state.results[(((state.resultsAt + RESULT_MONTHS - 1) % RESULT_MONTHS) * model.count + 0) * R + RESULT_AT.dividends] as number;
    expect(paid(carrying)).toBeGreaterThan(0);
    expect(paid(turning)).toBe(0);
  });
});

describe('a save', () => {
  it('keeps the action, the problem bank list and the plan', () => {
    const state = played(4, { businessModel: 'consumer' });
    actOnReport(catalog, state, 4, rated(4));
    const reopened = engine.load(engine.save(state));
    expect(engine.hash(reopened)).toBe(engine.hash(state));
    expect(reopened.enforcement).toEqual(state.enforcement);
    expect(reopened.plan).toEqual(state.plan);
    expect(engine.enforcement(reopened)).toMatchObject({ action: 'formal', problemBank: true, since: 4 });
  });
});
