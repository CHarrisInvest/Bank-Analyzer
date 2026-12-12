/**
 * Technology (13_costs_staffing_operations.md §4; appendix B §9.3; OWNER_DECISIONS.md 7.P1): the
 * settings and their checks; a platform converted to another tier over its months, its one-time
 * cost paid and its odds of an outage raised while it converts; a refresh; an upgrade ordered, paid
 * and live; platforms that age; what the tiers and upgrades do to the bank's people, its lenders,
 * the loans that close, cross-sell, satisfaction and what marketing sees; and the save.
 */
import { bankConfig, PLATFORM_TIERS, PLATFORMS, STAFFED_FUNCTIONS, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  agingCost,
  agingHazard,
  applyPatch,
  COST_PARTS,
  createLoanPlan,
  createTechnologyState,
  createEngine,
  defaultSettings,
  lendingCapacityOf,
  marketRatesFromMacro,
  money,
  planLoans,
  technologyEffects,
  technologyStateProblem,
  type GameState,
  type NewGameSetup,
} from '../src/index';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'TECH-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, style: 'handsOn' };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const config = bankConfig.technology;
const part = (game: GameState, id: (typeof COST_PARTS)[number]) => (game.operations.month[COST_PARTS.indexOf(id)] as number) / 100;
/** What the month's conversions, refreshes and upgrades bought, dollars: software, capitalized. */
const bought = (game: GameState) => game.technology.due / 100;
const at = (platform: (typeof PLATFORMS)[number]) => PLATFORMS.indexOf(platform);
const upgrade = (id: string) => config.upgrades.findIndex((entry) => entry.id === id);
const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1]): GameState => {
  const state = engine.newGame(setup);
  if (patch) expect(engine.submitDecisions(state, patch).ok).toBe(true);
  for (let i = 0; i < months; i++) engine.advanceMonth(state);
  return state;
};

describe('the settings', () => {
  it('open every platform on the basic tier, with no upgrade and nothing to refresh', () => {
    const settings = defaultSettings(catalog, catalog.deposits.map(() => 0));
    expect(settings.platformTiers).toEqual(PLATFORMS.map(() => PLATFORM_TIERS.indexOf('basic')));
    expect(settings.upgrades).toEqual(config.upgrades.map(() => false));
    expect(settings.platformRefresh).toEqual([]);
  });

  it('refuses an unknown platform, tier or upgrade, and keeps the rest of a good patch', () => {
    const settings = defaultSettings(catalog, catalog.deposits.map(() => 0));
    const codes = (patch: Parameters<typeof applyPatch>[2]) => applyPatch(catalog, settings, patch).result.issues.map((issue) => `${issue.control}:${issue.code}`);
    expect(codes({ platformTiers: { core: 'gold' as never } })).toEqual(['platformTiers.core:unknown']);
    expect(codes({ platformTiers: { mainframe: 'basic' } as never })).toEqual(['platformTiers.mainframe:unknown']);
    expect(codes({ upgrades: { blockchain: true } })).toEqual(['upgrades.blockchain:unknown']);
    expect(codes({ platformRefresh: ['fax' as never] })).toEqual(['platformRefresh.fax:unknown']);
    const fine = applyPatch(catalog, settings, { platformTiers: { digital: 'premium' }, upgrades: { dataWarehouse: true }, platformRefresh: ['core', 'core'] });
    expect(fine.result.ok).toBe(true);
    expect(fine.settings.platformTiers[at('digital')]).toBe(PLATFORM_TIERS.indexOf('premium'));
    expect(fine.settings.upgrades[upgrade('dataWarehouse')]).toBe(true);
    expect(fine.settings.platformRefresh).toEqual([at('core')]);
  });
});

describe('a conversion', () => {
  it('is not needed for the tiers a bank chooses before it opens', () => {
    const game = played(1, { platformTiers: { core: 'premium', digital: 'standard' } });
    expect(game.technology.tiers[at('core')]).toBe(PLATFORM_TIERS.indexOf('premium'));
    expect(game.technology.tiers[at('digital')]).toBe(PLATFORM_TIERS.indexOf('standard'));
    expect(Array.from(game.technology.converting)).toEqual(PLATFORMS.map(() => -1));
    expect(bought(game)).toBe(0);
  });

  it('pays once, converts over its months with the odds of an outage raised, and puts its tier in force anew', () => {
    const game = played(2);
    const before = technologyEffects(catalog, game.technology).outage;
    expect(engine.submitDecisions(game, { platformTiers: { core: 'standard' } }).ok).toBe(true);
    engine.advanceMonth(game);
    const month = game.meta.monthIndex - 1;
    expect(game.technology.converting[at('core')]).toBe(PLATFORM_TIERS.indexOf('standard'));
    expect(game.technology.ready[at('core')]).toBe(month + config.conversion.core.months);
    // Its one-time cost is software, paid for as it is ordered and capitalized (Phase 7 stage 7): the fixed fee and a fee for each deposit account.
    expect(bought(game)).toBeGreaterThan(config.conversion.core.fixed);
    expect(technologyEffects(catalog, game.technology).outage).toBeCloseTo(before * config.conversion.outage, 12);
    // Nothing more to pay in the months it takes, and the basic tier until it is done.
    engine.advanceMonth(game);
    expect(bought(game)).toBe(0);
    expect(game.technology.tiers[at('core')]).toBe(PLATFORM_TIERS.indexOf('basic'));
    while (game.meta.monthIndex <= month + config.conversion.core.months) engine.advanceMonth(game);
    expect(game.technology.tiers[at('core')]).toBe(PLATFORM_TIERS.indexOf('standard'));
    expect(game.technology.converting[at('core')]).toBe(-1);
    expect(game.technology.ages[at('core')]).toBe(0);
    expect(game.alerts.some((alert) => alert.kind === 'technologyLive' && alert.policy === 'core:standard')).toBe(true);
    // The core's fee is the standard tier's from then.
    expect(engine.operations(game).platforms.tiers[at('core')]).toBe('standard');
  });

  it('stops where the platform is set back to its tier, what it cost written off; and refreshes a platform at its tier in half the months', () => {
    const game = played(2);
    expect(engine.submitDecisions(game, { platformTiers: { digital: 'premium' } }).ok).toBe(true);
    engine.advanceMonth(game);
    expect(engine.submitDecisions(game, { platformTiers: { digital: 'basic' } }).ok).toBe(true);
    engine.advanceMonth(game);
    expect(game.technology.converting[at('digital')]).toBe(-1);
    expect(bought(game)).toBe(0);
    expect(game.premises.assets.some((asset) => asset.kind === 'software')).toBe(false);
    expect(engine.submitDecisions(game, { platformRefresh: ['origination'] }).ok).toBe(true);
    engine.advanceMonth(game);
    expect(game.settings.platformRefresh).toEqual([]);
    const month = game.meta.monthIndex - 1;
    expect(game.technology.converting[at('origination')]).toBe(PLATFORM_TIERS.indexOf('basic'));
    expect(game.technology.ready[at('origination')]).toBe(month + Math.max(1, Math.round(config.conversion.origination.months * config.conversion.refresh.monthsShare)));
    expect(bought(game)).toBeGreaterThan(0);
  });
});

describe('platforms that age', () => {
  it('cost more and fail more often past their fresh years, within the most', () => {
    const fresh = config.aging.freshMonths;
    expect(agingCost(config, fresh)).toBe(1);
    expect(agingHazard(config, fresh)).toBe(1);
    expect(agingCost(config, fresh + 24)).toBeCloseTo(1 + 2 * config.aging.costPerYear, 12);
    expect(agingHazard(config, fresh + 24)).toBeCloseTo(1 + 2 * config.aging.hazardPerYear, 12);
    expect(agingCost(config, fresh + 1200)).toBeCloseTo(1 + config.aging.costMost, 12);
    expect(agingHazard(config, fresh + 1200)).toBe(config.aging.hazardMost);
  });

  it('tell the player once a platform has grown old, and charge its fees at its age', () => {
    const game = played(2);
    game.technology.ages.fill(config.aging.toldAtMonths - 1);
    engine.advanceMonth(game);
    expect(game.alerts.filter((alert) => alert.kind === 'platformAging').map((alert) => alert.policy)).toEqual([...PLATFORMS]);
    const core = part(game, 'core');
    const twin = engine.load(engine.save(game));
    twin.technology.ages.fill(0);
    engine.advanceMonth(game);
    engine.advanceMonth(twin);
    expect(game.alerts.some((alert) => alert.kind === 'platformAging')).toBe(false);
    expect(part(game, 'core') / part(twin, 'core')).toBeCloseTo(agingCost(config, config.aging.toldAtMonths + 1) / agingCost(config, 1), 2);
    expect(core).toBeGreaterThan(0);
  });
});

describe('an upgrade', () => {
  it('is paid once as it is ordered and a year from then, and goes live after its months', () => {
    const game = played(2);
    const u = upgrade('autoUnderwriting');
    expect(engine.submitDecisions(game, { upgrades: { autoUnderwriting: true } }).ok).toBe(true);
    engine.advanceMonth(game);
    const month = game.meta.monthIndex - 1;
    expect(game.technology.upgrades[u]).toBe(month + (config.upgrades[u]?.months ?? 0));
    expect(game.technology.live[u]).toBe(0);
    expect(bought(game)).toBeGreaterThan(config.upgrades[u]?.oneTime.fixed ?? 0);
    expect(part(game, 'upgrades') * 12).toBeGreaterThan(config.upgrades[u]?.yearly.fixed ?? 0);
    while (game.meta.monthIndex <= month + (config.upgrades[u]?.months ?? 0)) engine.advanceMonth(game);
    expect(game.technology.live[u]).toBe(1);
    // A consumer lender closes more.
    const consumer = catalog.families.indexOf('consumer');
    const effects = technologyEffects(catalog, game.technology);
    expect(effects.lenders[consumer]).toBeCloseTo(config.upgrades[u]?.effects.lenders?.consumer ?? 1, 12);
    expect(game.staff.lenders[consumer] as number).toBeGreaterThan(0);
    expect((lendingCapacityOf(catalog, game)[consumer] as number) / (game.staff.lenders[consumer] as number)).toBeCloseTo(bankConfig.staffing.lenders.closesPerMonth.consumer * (config.upgrades[u]?.effects.lenders?.consumer ?? 1) * game.staff.prices * 100, 4);
    // Dropped, it stops, its effect gone.
    expect(engine.submitDecisions(game, { upgrades: { autoUnderwriting: false } }).ok).toBe(true);
    engine.advanceMonth(game);
    expect([game.technology.upgrades[u], game.technology.live[u], part(game, 'upgrades')]).toEqual([-1, 0, 0]);
  });
});

describe('what the tiers and upgrades do', () => {
  it('lets each person carry more on a better platform, and each lender close more', () => {
    const tech = createTechnologyState(config);
    const basic = technologyEffects(catalog, tech);
    expect(Array.from(basic.staff)).toEqual(STAFFED_FUNCTIONS.map(() => 1));
    tech.tiers.fill(PLATFORM_TIERS.indexOf('premium'));
    const premium = technologyEffects(catalog, tech);
    expect(premium.staff[STAFFED_FUNCTIONS.indexOf('operations')]).toBe(config.staff.operations?.tiers.premium);
    expect(premium.staff[STAFFED_FUNCTIONS.indexOf('branches')]).toBe(config.staff.branches?.tiers.premium);
    expect(premium.lenders[0]).toBe(config.lenders.premium);
    expect(premium.crossSell).toBe(config.crossSell.premium);
    expect(premium.outage).toBeCloseTo(config.outage.premium, 12);
    // The same bank on the premium tiers needs fewer operations staff for the same work.
    const game = played(6);
    const twin = engine.load(engine.save(game));
    twin.technology.tiers.fill(PLATFORM_TIERS.indexOf('premium'));
    engine.advanceMonth(game);
    engine.advanceMonth(twin);
    const ops = STAFFED_FUNCTIONS.indexOf('operations');
    expect(twin.staff.required[ops] as number).toBeLessThan(game.staff.required[ops] as number);
  });

  it('closes more of the loans approved, never more than the most', () => {
    const plan = createLoanPlan(catalog);
    const faster = createLoanPlan(catalog);
    const lending = { pricingLevel: catalog.loans.map(() => 3), standardsLevel: catalog.loans.map(() => 3) };
    const market = { countyDeposits: 500_000_000, monthsOpen: 24 };
    planLoans(catalog, rates, market, lending, plan);
    planLoans(catalog, rates, market, { ...lending, through: catalog.loans.map(() => 1.06) }, faster);
    const row = plan.volume.findIndex((value) => value > 1e6);
    expect((faster.volume[row] as number) / (plan.volume[row] as number)).toBeCloseTo(1.06, 4);
    planLoans(catalog, rates, market, { ...lending, through: catalog.loans.map(() => 5) }, faster);
    expect((faster.volume[row] as number) / (plan.approved[row] as number)).toBeCloseTo(bankConfig.funnel.mostPullThrough, 4);
  });

  it('pleases customers on a better digital tier, and gives marketing its true incremental view with a data warehouse', () => {
    const game = played(3);
    const twin = engine.load(engine.save(game));
    twin.technology.tiers[at('digital')] = PLATFORM_TIERS.indexOf('premium');
    // Ordered long ago, and live.
    expect(engine.submitDecisions(twin, { upgrades: { dataWarehouse: true } }).ok).toBe(true);
    twin.technology.upgrades[upgrade('dataWarehouse')] = 0;
    engine.advanceMonth(game);
    engine.advanceMonth(twin);
    const features = (state: GameState) => engine.satisfaction(state).scores[0]?.drivers.find((driver) => driver.id === 'features')?.points ?? 0;
    const { tiers } = bankConfig.satisfaction.drivers.features;
    expect(features(twin) - features(game)).toBeCloseTo(tiers.premium - tiers.basic, 9);
    expect(engine.marketing(game).incremental).toBeNull();
    expect(engine.marketing(twin).incremental?.targets.length).toBeGreaterThan(0);
  });

  it('is kept in a save, and a save of another shape is refused', () => {
    const game = played(2, { platformTiers: { core: 'premium' }, upgrades: { automation: true } });
    const back = engine.load(engine.save(game));
    expect(back.technology).toEqual(game.technology);
    expect(technologyStateProblem(config, back.technology)).toBeNull();
    expect(technologyStateProblem({ ...config, upgrades: config.upgrades.slice(1) } as BankConfig['technology'], back.technology)).not.toBeNull();
  });

});
