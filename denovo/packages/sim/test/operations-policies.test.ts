/**
 * Policy and Delegated modes for what Phase 7 added (26_automation_and_delegation.md §1, §2, §4;
 * OWNER_DECISIONS.md 7.P8, 7.P9): staffing, fees and features, marketing, the branch network, and
 * technology and the back office as decision areas, each rule on its own arithmetic and then in a game;
 * what always asks staying the player's own in every mode.
 */
import { bankConfig, BACK_OFFICE_FUNCTIONS, MARKETING_CHANNELS, MARKETING_TARGETS, playerDefaults, policiesConfig, SOURCINGS, STAFF_FUNCTIONS, technologyConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  cheaperPresets,
  createEngine,
  creativeToRefresh,
  cutSchedule,
  decisionsView,
  houseOrder,
  losingMoney,
  marginalPayback,
  marketRatesFromMacro,
  money,
  officesToRemodel,
  platformsToRefresh,
  presetSchedule,
  shareInForce,
  sourcingFor,
  staffingPostures,
  stepFeeCuts,
  stepMarketingShare,
  stepMarketingTilt,
  tiltInForce,
  type GameState,
  type MarketingSignals,
  type NewGameSetup,
  type TechnologySignals,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
/** A bank outside the county markets on frozen rates: it loses money for years, which is what the staffing rule turns on. */
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const setup: NewGameSetup = { seed: 'GOLDEN-1', bankName: 'Golden State Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1]): GameState => {
  const state = engine.newGame(setup);
  // Tests of the rules, not of the de novo plan's gates.
  state.plan = null;
  if (patch) expect(engine.submitDecisions(state, patch).issues).toEqual([]);
  for (let i = 0; i < months; i++) engine.advanceMonth(state);
  return state;
};
/** A bank in three invented counties, which its marketing can win customers in and its branches serve. */
const marketAssets = () => ({ ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() });
const among = createEngine(bankConfig, { checkInvariants: true, assets: marketAssets() });
const founded: NewGameSetup = { seed: 'OPS-POLICY-1', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), businessModel: 'consumer' };
const playedAmong = (on: typeof among, months: number, patch?: Parameters<typeof engine.submitDecisions>[1]): GameState => {
  const state = on.newGame(founded);
  state.plan = null;
  if (patch) expect(on.submitDecisions(state, patch).issues).toEqual([]);
  for (let i = 0; i < months; i++) on.advanceMonth(state);
  return state;
};
const AREAS = ['marketing', 'staffing', 'fees', 'branchNetwork', 'technology'] as const;
const STANDARD = 1;

describe('the five areas (7.P9)', () => {
  it('are run by hand in Hands-on, marketing and fees by policy and the rest by department heads in Balanced, and all delegated in the Chair’s', () => {
    const pick = (style: keyof typeof playerDefaults.styles) => Object.fromEntries(AREAS.map((area) => [area, playerDefaults.styles[style][area]]));
    expect(pick('handsOn')).toEqual({ marketing: 'manual', staffing: 'manual', fees: 'manual', branchNetwork: 'manual', technology: 'manual' });
    expect(pick('balanced')).toEqual({ marketing: 'policy', staffing: 'delegated', fees: 'policy', branchNetwork: 'delegated', technology: 'delegated' });
    expect(pick('chair')).toEqual({ marketing: 'delegated', staffing: 'delegated', fees: 'delegated', branchNetwork: 'delegated', technology: 'delegated' });
  });

  it('checks each policy, keeps it across a save, and reads it back in the decisions view', () => {
    const state = played(0);
    const refused = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(state, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);
    expect(refused({ feePolicy: { floor: 95 } })).toEqual(['feePolicy.floor: outOfRange']);
    expect(refused({ marketingPolicy: { paybackCeiling: 1 } })).toEqual(['marketingPolicy.paybackCeiling: outOfRange']);
    expect(refused({ networkPolicy: { remodelAt: 1.2 } })).toEqual(['networkPolicy.remodelAt: outOfRange']);
    expect(refused({ technologyPolicy: { refresh: 'whenever' } })).toEqual(['technologyPolicy.refresh: unknown']);
    expect(refused({ technologyPolicy: { sourcing: 'cheapest' as never } })).toEqual(['technologyPolicy.sourcing: unknown']);
    expect(refused({ staffingPolicy: { leanWhileLosing: 'yes' as never } })).toEqual(['staffingPolicy.leanWhileLosing: unknown']);
    const patch = { staffingPolicy: { leanWhileLosing: false }, feePolicy: { floor: 60 }, marketingPolicy: { paybackCeiling: 24 }, networkPolicy: { minimumContribution: 250_000, remodelAt: 0.9 }, technologyPolicy: { refresh: 'leadingEdge', sourcing: 'outsource' as const } };
    expect(refused(patch)).toEqual([]);
    const reopened = engine.load(engine.save(state));
    expect(engine.hash(reopened)).toBe(engine.hash(state));
    const view = decisionsView(catalog, reopened).policies;
    expect(view.staffing.rule).toEqual({ leanWhileLosing: false });
    expect(view.fees.rule).toEqual({ floor: 60 });
    expect(view.marketing.rule).toEqual({ paybackCeiling: 24 });
    expect(view.branchNetwork.rule).toEqual({ minimumContribution: 250_000, remodelAt: 0.9 });
    expect(view.technology.rule).toEqual({ refresh: 'leadingEdge', sourcing: 'outsource' });
    // The Balanced style runs fees and marketing by the player's policy, the rest by the house's.
    expect(view.fees.inForce).toEqual({ floor: 60 });
    expect(view.staffing.inForce).toEqual(policiesConfig.staffing.house);
    expect(view.technology.inForce).toEqual(policiesConfig.technology.house);
  });
});

describe('the staffing rule', () => {
  it('runs every function but lending lean while the bank has lost money for a year past its de novo period', () => {
    const rule = policiesConfig.staffing.house;
    expect(losingMoney(rule, { yearIncome: -1, pastPlan: true })).toBe(true);
    expect(losingMoney(rule, { yearIncome: -1, pastPlan: false })).toBe(false);
    expect(losingMoney(rule, { yearIncome: null, pastPlan: true })).toBe(false);
    expect(losingMoney(rule, { yearIncome: 0, pastPlan: true })).toBe(false);
    expect(losingMoney({ leanWhileLosing: false }, { yearIncome: -1, pastPlan: true })).toBe(false);
    const generous = STAFF_FUNCTIONS.map(() => 2);
    STAFF_FUNCTIONS.forEach((id, at) => expect(staffingPostures(generous, true)[at]).toBe(id === 'lending' ? 2 : 0));
    expect(staffingPostures(generous, false)).toEqual(generous);
  });

  it('in a game: a department head runs a bank losing money lean from its 37th month, told under staffing; a policy keeps the player’s postures; lenders held are a control by hand', () => {
    const base = played(36, { staffing: { postures: { finance: 'generous' }, lenders: { consumer: 4 } } });
    expect(engine.policySignals(base).staffing?.yearIncome ?? 0).toBeLessThan(0);
    const saved = engine.save(base);
    // Delegated (the Balanced style's): every function at standard, then lean but lending.
    const delegated = engine.load(saved);
    const turn = engine.advanceMonth(delegated);
    expect(delegated.decisions?.staffingLean).toBe(true);
    STAFF_FUNCTIONS.forEach((id, at) => expect(delegated.decisions?.staffing.postures[at]).toBe(id === 'lending' ? STANDARD : 0));
    expect(delegated.decisions?.staffing.lenders.every((count) => count === -1)).toBe(true);
    expect(turn.changes).toContainEqual(expect.objectContaining({ area: 'staffing', mode: 'delegated', control: 'staffing.posture.finance', from: 'standard', to: 'lean', reason: expect.objectContaining({ code: 'losingMoney', limit: 0 }) }));
    // A policy that does not run lean keeps the player's postures; lenders follow the work.
    const policy = engine.load(saved);
    expect(engine.submitDecisions(policy, { modes: { staffing: 'policy' }, staffingPolicy: { leanWhileLosing: false } }).ok).toBe(true);
    engine.advanceMonth(policy);
    expect(policy.decisions?.staffingLean).toBe(false);
    expect(policy.decisions?.staffing.postures[STAFF_FUNCTIONS.indexOf('finance')]).toBe(2);
    expect(policy.decisions?.staffing.lenders.every((count) => count === -1)).toBe(true);
    // Taken back by hand, staffing starts from what was in force (lenders following the work), but for what the patch names: the player holds lenders by number, and nothing runs lean.
    const byHand = engine.load(saved);
    expect(engine.submitDecisions(byHand, { modes: { staffing: 'manual' }, staffing: { lenders: { consumer: 4 } } }).ok).toBe(true);
    expect(byHand.settings.staffing.lenders[catalog.families.indexOf('residential')]).toBe(-1);
    engine.advanceMonth(byHand);
    expect(byHand.decisions?.staffingLean).toBe(false);
    expect(byHand.decisions?.staffing.lenders[catalog.families.indexOf('consumer')]).toBe(4);
  });
});

describe('the fee rule', () => {
  const household = catalog.config.fees.families.findIndex((family) => family.id === 'household');
  const business = catalog.config.fees.families.findIndex((family) => family.id === 'business');

  it('cuts a family a preset at a time while its customers stand under the floor, as far as there are cheaper presets, and gives it back as they recover', () => {
    const most = [3, 3];
    const step = (cuts: number[], retail: number, commercial: number) => stepFeeCuts(catalog, { floor: 55 }, cuts, { scores: [retail, commercial], cheaper: most }, most);
    // Households are counted in the retail score; businesses in both (small ones retail, larger commercial), judged on the lower.
    expect(step([0, 0], 50, 70)).toEqual([1, 1]);
    expect(step([0, 0], 70, 50)).toEqual([0, 1]);
    expect(step([3, 3], 40, 40)).toEqual([3, 3]);
    // Over the floor but short of it by the margin to recover, fees hold; once there, they come back a step.
    expect(step([2, 2], 58, 58)).toEqual([2, 2]);
    expect(step([2, 2], 60, 60)).toEqual([1, 1]);
    expect(stepFeeCuts(catalog, { floor: 55 }, [2, 2], null, most)).toEqual([2, 2]);
  });

  it('cuts to the presets that charge less: from a preset the one below, from the player’s own schedule the dearest that charges less', () => {
    const high = presetSchedule(catalog, household, 3);
    expect(cutSchedule(catalog, household, high, 0, 0.04)).toEqual(high);
    expect(cutSchedule(catalog, household, high, 1, 0.04)).toEqual(presetSchedule(catalog, household, 2));
    expect(cutSchedule(catalog, household, high, 9, 0.04)).toEqual(presetSchedule(catalog, household, 0));
    const between = { ...presetSchedule(catalog, household, 2), overdraftFee: 30 };
    expect(cheaperPresets(catalog, household, between, 0.04)).toBe(3);
    expect(cutSchedule(catalog, household, between, 1, 0.04)).toEqual(presetSchedule(catalog, household, 2));
    expect(cheaperPresets(catalog, household, presetSchedule(catalog, household, 0), 0.04)).toBe(0);
    for (let p = 0; p < catalog.config.fees.presets.length; p++) expect(cheaperPresets(catalog, business, presetSchedule(catalog, business, p), 0.04), `business preset ${p}`).toBe(p);
  });

  it('in a game: a policy whose floor stands over its customers cuts fees at its reviews, told under fees; a department head keeps the house’s preset and flags a score near its floor', () => {
    const state = played(0, { feeLevels: { household: 'high', business: 'high' }, features: { cardControls: true }, feePolicy: { floor: 80 } });
    for (let i = 0; i < 3; i++) engine.advanceMonth(state);
    // Reviewed in the months that open a quarter, the first of them the bank's first month: two cuts by its fourth.
    const turn = engine.advanceMonth(state);
    expect(state.decisions?.feeCuts[household]).toBe(2);
    expect(state.decisions?.feeSchedules[household]).toEqual(presetSchedule(catalog, household, 1));
    expect(state.decisions?.features[catalog.config.fees.features.findIndex((feature) => feature.id === 'cardControls')]).toBe(true);
    expect(turn.changes).toContainEqual(expect.objectContaining({ area: 'fees', mode: 'policy', control: 'feeLevel.household', from: 'medium', to: 'low', reason: expect.objectContaining({ code: 'satisfactionUnderFloor', limit: 80 }) }));
    // Handed to a department head: the house's preset for a bank without a business model, no feature, and a flag where a score nears its floor.
    expect(engine.submitDecisions(state, { modes: { fees: 'delegated' } }).ok).toBe(true);
    const handed = engine.advanceMonth(state);
    expect(state.decisions?.feeSchedules[household]).toEqual(presetSchedule(catalog, household, catalog.config.fees.presets.findIndex((preset) => preset.id === catalog.config.fees.opening.default)));
    expect(state.decisions?.features.every((bought) => !bought)).toBe(true);
    expect(handed.changes).toContainEqual(expect.objectContaining({ area: 'fees', mode: 'delegated', control: 'feeLevel.household', reason: { code: 'tookCharge' } }));
    while (state.meta.monthIndex % policiesConfig.fees.everyMonths !== 0) engine.advanceMonth(state);
    state.satisfaction.score[0] = policiesConfig.fees.house.floor - 1;
    const flagged = engine.advanceMonth(state);
    expect(flagged.alerts).toContainEqual(expect.objectContaining({ kind: 'feesAtRisk', severity: 'red', policy: 'retail', assumed: policiesConfig.fees.house.floor }));
  });
});

describe('the marketing rule', () => {
  const T = MARKETING_TARGETS.length;
  const C = MARKETING_CHANNELS.length;
  const signals = (over: Partial<MarketingSignals> = {}): MarketingSignals => ({ spend: Array(T).fill(0), marginal: Array(T).fill(0), margin: Array(T).fill(null), value: Array(T).fill(null), channelSpend: Array(C).fill(0), creativeMonths: Array(C).fill(0), refreshCost: 12_000, ...over });
  const at = (target: (typeof MARKETING_TARGETS)[number]) => MARKETING_TARGETS.indexOf(target);
  const with2 = (a: number, b: number, fill = 0) => MARKETING_TARGETS.map((_, t) => (t === at('checking') ? a : t === at('savings') ? b : fill));
  const policy = policiesConfig.marketing;

  it('reads the months a customer won at the margin takes to pay back, over every target spent on', () => {
    expect(marginalPayback(null)).toBeNull();
    expect(marginalPayback(signals())).toBeNull();
    // A tenth more of $10,000 wins five customers who each earn $50 a month: four months.
    expect(marginalPayback(signals({ spend: with2(10_000, 0), marginal: with2(5, 0), margin: with2(50, 0) }))).toBeCloseTo(4, 12);
    expect(marginalPayback(signals({ spend: with2(10_000, 10_000), marginal: with2(5, 1), margin: with2(50, 50) }))).toBeCloseTo(2000 / 300, 12);
    expect(marginalPayback(signals({ spend: with2(10_000, 0), marginal: with2(5, 0), margin: with2(-10, 0) }))).toBe(Number.POSITIVE_INFINITY);
  });

  it('spends less of the budget while the payback runs over the ceiling, part of the way each month, never under its least, and gives it back', () => {
    const slow = signals({ spend: with2(10_000, 0), marginal: with2(1, 0), margin: with2(50, 0) });
    expect(marginalPayback(slow)).toBeCloseTo(20, 12);
    const first = stepMarketingShare(policy, { paybackCeiling: 5 }, 1, slow);
    expect(first).toBeCloseTo(1 + (Math.sqrt(5 / 20) - 1) * policy.adjustmentPerMonth, 12);
    let share = 1;
    for (let i = 0; i < 200; i++) share = stepMarketingShare(policy, { paybackCeiling: 5 }, share, slow);
    expect(share).toBeCloseTo(policy.leastBudget, 6);
    // Inside the ceiling it comes back, never over the whole budget.
    const quick = signals({ spend: with2(10_000, 0), marginal: with2(10, 0), margin: with2(50, 0) });
    let back = 0.5;
    for (let i = 0; i < 200; i++) back = stepMarketingShare(policy, { paybackCeiling: 36 }, back, quick);
    expect(back).toBeCloseTo(1, 6);
    expect(stepMarketingShare(policy, { paybackCeiling: 36 }, 0.6, null)).toBe(0.6);
    // In force in steps.
    expect(shareInForce(policy, 0.93)).toBeCloseTo(0.95, 12);
    expect(shareInForce(policy, 0.1)).toBe(policy.leastBudget);
  });

  it('moves a department head’s weights toward the targets worth most for what they cost at the margin, within bounds, in steps', () => {
    // Checking's customers are worth four times what savings' are for the same spend and the same customers won.
    const worth = signals({ spend: with2(10_000, 10_000), marginal: with2(5, 5), value: with2(4_000, 1_000) });
    const tilt = stepMarketingTilt(policy, [], worth);
    expect(tilt[at('checking')]).toBeGreaterThan(1);
    expect(tilt[at('savings')]).toBeLessThan(1);
    expect(tilt[at('mortgage')]).toBe(1);
    let held: number[] = [];
    for (let i = 0; i < 300; i++) held = stepMarketingTilt(policy, held, worth);
    expect(held[at('checking')]).toBeCloseTo(policy.tilt.highest, 6);
    expect(held[at('savings')]).toBeCloseTo(policy.tilt.lowest, 6);
    expect(tiltInForce(policy, [1.13, 0.87])[0]).toBe(1.25);
    expect(tiltInForce(policy, [1.13, 0.87])[1]).toBe(0.75);
  });

  it('refreshes a channel’s creative once a year of what fatigue takes from it is worth more than a refresh', () => {
    const search = MARKETING_CHANNELS.indexOf('search');
    const months = (n: number) => MARKETING_CHANNELS.map((_, c) => (c === search ? n : 0));
    const spend = MARKETING_CHANNELS.map((_, c) => (c === search ? 10_000 : 0));
    // 1% a month: ten months take $1,200 a year of a $10,000 channel's response; a refresh costs $12,000.
    expect(creativeToRefresh(policy, catalog.config.marketing.fatigue, signals({ creativeMonths: months(9), channelSpend: spend }))).toEqual([]);
    expect(creativeToRefresh(policy, catalog.config.marketing.fatigue, signals({ creativeMonths: months(11), channelSpend: spend }))).toEqual([search]);
  });

  it('in a game in the county markets: a policy whose ceiling the bank does not meet spends less, told under marketing; a department head weighs the targets; outside the markets it reads nothing', () => {
    const low: BankConfig = { ...bankConfig, policies: { ...bankConfig.policies, marketing: { ...policiesConfig.marketing, lowestCeiling: 1 } } };
    const tight = createEngine(low, { checkInvariants: true, assets: marketAssets() });
    const state = playedAmong(tight, 0, { marketingPolicy: { paybackCeiling: 1 } });
    const turns = Array.from({ length: 6 }, () => tight.advanceMonth(state));
    expect(state.decisions?.marketingShare ?? 1).toBeLessThan(1);
    expect(state.decisions?.marketing.budget ?? 1).toBeLessThan(state.settings.marketing.budget);
    expect(turns.flatMap((turn) => turn.changes)).toContainEqual(expect.objectContaining({ area: 'marketing', mode: 'policy', control: 'marketing.budget', reason: expect.objectContaining({ code: 'paybackOverCeiling', limit: 1 }) }));
    // A department head runs the house's budget and moves its weights; nothing over the whole budget.
    const chair = playedAmong(among, 12, { modes: { marketing: 'delegated' } });
    expect(chair.decisions?.marketing).toMatchObject({ mode: 'simple', budget: bankConfig.marketing.budget.opening.consumer, emphasis: bankConfig.marketing.budget.emphasis.consumer, focus: [] });
    expect(chair.decisions?.marketingTilt.some((weight) => weight !== 1)).toBe(true);
    // A bank outside the county markets wins no one by marketing: the rule reads nothing and holds the budget.
    expect(engine.policySignals(played(3)).marketing).toBeNull();
    expect(played(3).decisions?.marketingShare).toBe(1);
  });
});

describe('the branch network’s rule', () => {
  it('remodels an office worn under its level, not one with something under way or an ATM site, and none the player has named', () => {
    const offices = { offices: [ { id: 0, kind: 'branch' as const, busy: false, condition: 0.9 }, { id: 1, kind: 'atm' as const, busy: false, condition: 0.8 }, { id: 2, kind: 'branch' as const, busy: true, condition: 0.8 }, { id: 3, kind: 'lpo' as const, busy: false, condition: 0.96 } ] };
    expect(officesToRemodel({ minimumContribution: 0, remodelAt: 0.95 }, offices, [])).toEqual([0]);
    expect(officesToRemodel({ minimumContribution: 0, remodelAt: 0.95 }, offices, [0])).toEqual([]);
    expect(officesToRemodel({ minimumContribution: 0, remodelAt: 0 }, offices, [])).toEqual([]);
    expect(officesToRemodel({ minimumContribution: 0, remodelAt: 0.95 }, null, [])).toEqual([]);
  });

  it('in a game: a department head remodels a worn main office, told as its own; a policy flags the branches that contribute too little and closes none', () => {
    const state = playedAmong(among, 2);
    const main = state.premises.offices[0] as GameState['premises']['offices'][number];
    // Fourteen years old: its appeal is under the house's level.
    main.freshened = state.meta.monthIndex - 14 * 12;
    const turn = among.advanceMonth(state);
    expect(state.decisions?.officeActions).toContainEqual(expect.objectContaining({ office: 0, action: 'remodel', ruled: expect.objectContaining({ limit: policiesConfig.branchNetwork.house.remodelAt }) }));
    expect(turn.changes).toContainEqual(expect.objectContaining({ area: 'branchNetwork', mode: 'delegated', control: 'office.remodelling.branch', reason: expect.objectContaining({ code: 'officeWorn' }) }));
    expect(main.remodelDone).toBeGreaterThan(state.meta.monthIndex - 1);
    // A second branch, open a year, under a policy asking more of it than it makes.
    const flagged = playedAmong(among, 0, { offices: [{ county: 1, kind: 'branch' }], modes: { branchNetwork: 'policy' }, networkPolicy: { minimumContribution: policiesConfig.branchNetwork.highestContribution } });
    const alerts: string[] = [];
    for (let i = 0; i < 24; i++) alerts.push(...among.advanceMonth(flagged).alerts.filter((alert) => alert.kind === 'branchesShort').map((alert) => alert.policy ?? ''));
    expect(flagged.premises.offices).toHaveLength(2);
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts.every((ids) => ids === String(flagged.premises.offices[1]?.id))).toBe(true);
  });
});

describe('the technology rule', () => {
  const policy = policiesConfig.technology;
  const tech = (over: Partial<TechnologySignals> = {}): TechnologySignals => ({ ages: [0, 0, 0], tiers: [0, 0, 0], converting: [-1, -1, -1], upgrades: technologyConfig.upgrades.map(() => false), assets: 100_000_000, yearIncome: 1, lendsIn: ['consumer', 'residential'], sourcing: BACK_OFFICE_FUNCTIONS.map(() => 0), inHouse: BACK_OFFICE_FUNCTIONS.map(() => 0.5), vendor: BACK_OFFICE_FUNCTIONS.map(() => 0.75), ...over });

  it('refreshes a platform at its policy’s age, never one being converted, nor where the policy runs to failure', () => {
    const scheduled = policy.refresh.find((entry) => entry.id === 'scheduled')?.months ?? 0;
    expect(platformsToRefresh(policy, policy.house, tech({ ages: [scheduled - 1, 10, scheduled - 1], converting: [-1, -1, 1] }), [])).toEqual([0]);
    expect(platformsToRefresh(policy, policy.house, tech({ ages: [scheduled - 2, 10, 10] }), [])).toEqual([]);
    expect(platformsToRefresh(policy, { ...policy.house, refresh: 'runToFailure' }, tech({ ages: [500, 500, 500] }), [])).toEqual([]);
    expect(platformsToRefresh(policy, { ...policy.house, refresh: 'leadingEdge' }, tech({ ages: [59, 0, 0] }), [])).toEqual([0]);
    expect(platformsToRefresh(policy, policy.house, tech({ ages: [scheduled, 0, 0] }), [0])).toEqual([]);
  });

  it('brings a back-office function in-house once the bank would do it as well as a vendor by the margin, and sends it out only once it would not by as much', () => {
    const inHouse = SOURCINGS.indexOf('inHouse');
    const outsourced = SOURCINGS.indexOf('outsourced');
    const margin = policy.qualityMargin;
    const near = tech({ inHouse: BACK_OFFICE_FUNCTIONS.map(() => 0.75 + margin / 2) });
    expect(sourcingFor(policy, policy.house, near, [])).toEqual(BACK_OFFICE_FUNCTIONS.map(() => outsourced));
    expect(sourcingFor(policy, policy.house, tech({ inHouse: BACK_OFFICE_FUNCTIONS.map(() => 0.75 + margin) }), [])).toEqual(BACK_OFFICE_FUNCTIONS.map(() => inHouse));
    // In-house already, it stays until it would be short of a vendor by the margin.
    expect(sourcingFor(policy, policy.house, tech({ sourcing: BACK_OFFICE_FUNCTIONS.map(() => inHouse), inHouse: BACK_OFFICE_FUNCTIONS.map(() => 0.75 - margin / 2) }), [])).toEqual(BACK_OFFICE_FUNCTIONS.map(() => inHouse));
    expect(sourcingFor(policy, { ...policy.house, sourcing: 'outsource' }, near, BACK_OFFICE_FUNCTIONS.map(() => inHouse))).toEqual(BACK_OFFICE_FUNCTIONS.map(() => outsourced));
    expect(sourcingFor(policy, { ...policy.house, sourcing: 'asSet' }, near, [inHouse, outsourced, inHouse, outsourced, inHouse])).toEqual([inHouse, outsourced, inHouse, outsourced, inHouse]);
  });

  it('has a department head order one thing a month as the bank grows into it, the smallest first, while it earns money and nothing is being converted', () => {
    const order = (over: Partial<TechnologySignals>) => houseOrder(policy, technologyConfig, tech(over), [0, 0, 0]);
    const upgrade = (id: string) => technologyConfig.upgrades.findIndex((entry) => entry.id === id);
    expect(order({ assets: 100_000_000 })).toBeNull();
    expect(order({ assets: 400_000_000 })).toMatchObject({ kind: 'upgrade', at: upgrade('digitalOpening') });
    expect(order({ assets: 400_000_000, upgrades: technologyConfig.upgrades.map((entry) => entry.id === 'digitalOpening' || entry.id === 'automation') })).toMatchObject({ kind: 'tier', tier: 1, size: policy.tiers.digital.standard });
    expect(order({ assets: 400_000_000, yearIncome: -1 })).toBeNull();
    expect(order({ assets: 400_000_000, yearIncome: null })).toBeNull();
    expect(order({ assets: 400_000_000, converting: [-1, 0, -1] })).toBeNull();
    // Automated underwriting is for a bank that lends to households: a bank that lends only to businesses skips it.
    const done = technologyConfig.upgrades.map((entry) => entry.id !== 'autoUnderwriting' && entry.id !== 'dataWarehouse');
    expect(houseOrder(policy, technologyConfig, tech({ assets: 400_000_000, upgrades: done, lendsIn: ['commercial'] }), [0, 1, 1])).toBeNull();
    expect(houseOrder(policy, technologyConfig, tech({ assets: 400_000_000, upgrades: done }), [0, 1, 1])).toMatchObject({ kind: 'upgrade', at: upgrade('autoUnderwriting') });
  });

  it('in a game: a department head refreshes aged platforms, told as its own; the core’s tier stays the player’s in every mode', () => {
    const state = played(2);
    const scheduled = policy.refresh.find((entry) => entry.id === policy.house.refresh)?.months ?? 0;
    state.technology.ages.fill(scheduled - 1);
    // The player sets the core on standard and digital banking on premium while a department head runs technology.
    expect(engine.submitDecisions(state, { platformTiers: { core: 'standard', digital: 'premium' } }).ok).toBe(true);
    const turn = engine.advanceMonth(state);
    expect(state.decisions?.ruledRefresh).toEqual([1, 2]);
    expect(turn.changes).toContainEqual(expect.objectContaining({ area: 'technology', mode: 'delegated', control: 'technology.refresh.digital', reason: expect.objectContaining({ code: 'platformAged', value: scheduled, limit: scheduled }) }));
    // The core is converted at the player's word, its line the player's own; digital banking stays where the department head keeps it.
    expect(state.decisions?.platformTiers).toEqual([1, 0, 0]);
    expect(turn.changes).toContainEqual(expect.objectContaining({ area: 'technology', mode: 'manual', control: 'technology.tier.core', from: 'basic', to: 'standard' }));
    expect(state.technology.converting[0]).toBe(1);
  });
});
