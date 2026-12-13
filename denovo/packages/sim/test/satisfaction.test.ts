/**
 * Customer satisfaction (11_customers_satisfaction_marketing.md §2; OWNER_DECISIONS.md 7.P4): the
 * target from its drivers with diminishing returns; the pace, 4.4% of the gap a month rising and
 * 7.2% falling; shocks at once, fading from the target; the thresholds told; what a score does to
 * attrition, attraction, cross-sell, a rate gap, loans, runs and complaints; and the other banks'
 * satisfaction as a change from the start, which leaves a county at rest as it was.
 */
import { bankConfig, cohortsConfig, creditConfig, industryConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, SATISFACTION_DRIVERS, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  attractionEffect,
  BANK,
  buildCatalog,
  buildIndustryModel,
  buildMarketModel,
  complaintsAt,
  createDepositClearing,
  createEngine,
  createIndustryState,
  createMarketState,
  crossSellEffect,
  DEPOSIT_MARKET,
  DM,
  guestDepositPull,
  customerTerms,
  industryCreditParts,
  loanRetentionEffect,
  marketRatesFromMacro,
  money,
  plainDepositTerms,
  retentionEffect,
  runEffect,
  satisfactionStateProblem,
  segmentSatisfaction,
  segmentTerms,
  sensitivityEffect,
  shockSatisfaction,
  stepOtherBanks,
  targetFrom,
  type GameState,
  type NewGameSetup,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const $ = money.fromDollars;
const catalog = buildCatalog(bankConfig);
const config = bankConfig.satisfaction;
const D = SATISFACTION_DRIVERS.length;
const segment = (id: string) => catalog.depositSegments.findIndex((entry) => entry.id === id);
const driver = (id: (typeof SATISFACTION_DRIVERS)[number]) => SATISFACTION_DRIVERS.indexOf(id);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const alone: NewGameSetup = { seed: 'SAT-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, style: 'handsOn' };
const engine = createEngine(bankConfig, { checkInvariants: true });

describe('what a score does', () => {
  it('leaves customers as they are at the neutral score, and moves them along 11 §2.3’s curves either side', () => {
    expect([retentionEffect(config, 65), attractionEffect(config, 65), crossSellEffect(config, 65), sensitivityEffect(config, 65), loanRetentionEffect(config, 65), runEffect(config, 65)]).toEqual([1, 1, 1, 1, 1, 1]);
    // Customers leave faster as they are less satisfied: 1.15 times as fast at 50, 1.35 at 35, 1.8 at 0; 0.85 at 100.
    expect(retentionEffect(config, 50)).toBeCloseTo(1.15, 12);
    expect(retentionEffect(config, 35)).toBeCloseTo(1.35, 12);
    expect(retentionEffect(config, 0)).toBeCloseTo(1.8, 12);
    expect(retentionEffect(config, 100)).toBeCloseTo(0.85, 12);
    expect(retentionEffect(config, 57.5)).toBeCloseTo(1.075, 12);
    // Attraction is the logit's term: e to β for each ten points (05 §5).
    expect(attractionEffect(config, 85)).toBeCloseTo(Math.exp(config.effects.beta * 2), 12);
    // Cross-sell moves up to 40% and a rate gap's effect up to 30%, either way, reached 35 points from 65.
    expect([crossSellEffect(config, 100), crossSellEffect(config, 30), crossSellEffect(config, 0)]).toEqual([1.4, 0.6, 0.6]);
    expect(sensitivityEffect(config, 100)).toBeCloseTo(0.7, 12);
    expect(sensitivityEffect(config, 30)).toBeCloseTo(1.3, 12);
    // Borrowers refinance elsewhere half as much faster as depositors leave; runs are harder on an unhappy bank.
    expect(loanRetentionEffect(config, 0)).toBeCloseTo(1.4, 12);
    expect(runEffect(config, 0)).toBeCloseTo(1.3, 12);
    expect(runEffect(config, 100)).toBeCloseTo(0.85, 12);
    expect(complaintsAt(config, 65)).toBe(2);
    expect(complaintsAt(config, 40)).toBeCloseTo(2 * Math.exp(25 * 0.04), 12);
    expect(complaintsAt(config, 90)).toBe(2);
  });

  it('counts what drivers add in full to 20 points and half past it, within 0 and 100', () => {
    expect(targetFrom(config, 0)).toBe(65);
    expect(targetFrom(config, 12)).toBe(77);
    expect(targetFrom(config, 30)).toBe(90);
    expect(targetFrom(config, 60)).toBe(100);
    expect(targetFrom(config, -30)).toBe(35);
    expect(targetFrom(config, -90)).toBe(0);
  });

  it('multiplies what the clearing reads of each kind of depositor: how fast they leave, how hard a gap speeds it, the pull on what comes for the bank', () => {
    const game = engine.newGame(alone);
    const terms = segmentTerms(catalog, game.bank.deposits, plainDepositTerms(catalog), new Float64Array(catalog.deposits.length), []);
    const neutral = customerTerms(catalog, game.customers, structuredClone(terms), null, false, segmentSatisfaction(catalog, game.satisfaction)).map((entry) => ({ ...entry }));
    game.satisfaction.score[0] = 40;
    game.satisfaction.score[1] = 90;
    const moved = customerTerms(catalog, game.customers, structuredClone(terms), null, false, segmentSatisfaction(catalog, game.satisfaction));
    for (const [id, score] of [['consumerTransaction', 40], ['smallBusiness', 40], ['commercial', 90], ['highBalanceWealth', 90]] as const) {
      const s = segment(id);
      expect(moved[s]?.attrition, id).toBeCloseTo((neutral[s]?.attrition ?? 0) * retentionEffect(config, score), 12);
      expect(moved[s]?.appeal, id).toBe(neutral[s]?.appeal);
      expect(moved[s]?.satisfied, id).toBeCloseTo(attractionEffect(config, score), 12);
      expect(moved[s]?.sensitivity, id).toBeCloseTo((neutral[s]?.sensitivity ?? 0) * sensitivityEffect(config, score), 12);
    }
  });
});

describe('what satisfaction draws in a county', () => {
  it('multiplies the pull on money that comes for the bank, not on what comes for a rate over the market’s', () => {
    // A county of $100 million, $5 million of it in motion, the bank paying the market's rate or over it.
    const market = new Float64Array(DEPOSIT_MARKET.length);
    market[DM.moving] = 5e6;
    market[DM.pulls] = 99e6;
    market[DM.total] = 99e6;
    market[DM.branchHeld] = 99e6;
    market[DM.presence] = 10;
    market[DM.localRate] = 0.02;
    market[DM.dispersion] = 0.005;
    const plain = { rateShare: 0, attrition: 1, matched: 0, newMoney: 0, appeal: 1 };
    const at = (rate: number, satisfied: number) => guestDepositPull(marketDynamicsConfig, 'consumerSavings', market, 0, 1e6, rate, 1, 1e8, { ...plain, satisfied });
    // At the market's rate every dollar comes for the bank.
    expect(at(0.02, 1.2).pull / at(0.02, 1).pull).toBeCloseTo(1.2, 12);
    expect(at(0.02, 1.2).drawn).toBe(0);
    // Over it, satisfaction adds to what comes for the bank alone, and what came for the rate is the same money.
    const over = at(0.03, 1);
    const happy = at(0.03, 1.2);
    // The bank's standing (its balances, or what its office is worth there) is what the pull is reckoned on: what comes at the market's rate.
    expect(happy.pull - over.pull).toBeCloseTo(0.2 * at(0.02, 1).pull, 3);
    expect(happy.pull * happy.drawn).toBeCloseTo(over.pull * over.drawn, 3);
  });
});

describe('a score through the months', () => {
  /** A month end of the game's satisfaction alone: its drivers measured and the scores moved. */
  const step = (game: GameState) => engine.advanceMonth(game);

  it('closes 4.4% of its gap to its target a month rising and 7.2% falling', () => {
    const game = engine.newGame(alone);
    step(game);
    const { score, target } = game.satisfaction;
    // From where it starts, the neutral score, toward a target the drivers set.
    for (let r = 0; r < 2; r++) {
      const was = 65;
      const t = target[r] as number;
      expect(score[r], `score ${r}`).toBeCloseTo(was + (t - was) * (t > was ? 0.044 : 0.072), 9);
    }
    game.satisfaction.score[0] = 30;
    game.satisfaction.score[1] = 95;
    step(game);
    expect(game.satisfaction.score[0]).toBeCloseTo(30 + ((game.satisfaction.target[0] as number) - 30) * 0.044, 9);
    expect(game.satisfaction.score[1]).toBeCloseTo(95 + ((game.satisfaction.target[1] as number) - 95) * 0.072, 9);
    // Every driver within its range; the target what they add.
    for (let r = 0; r < 2; r++) {
      let sum = 0;
      SATISFACTION_DRIVERS.forEach((id, k) => {
        const points = game.satisfaction.drivers[r * D + k] as number;
        expect(points, id).toBeGreaterThanOrEqual(config.drivers[id].least);
        expect(points, id).toBeLessThanOrEqual(config.drivers[id].most);
        sum += points;
      });
      expect(game.satisfaction.target[r]).toBeCloseTo(targetFrom(config, sum), 12);
    }
  });

  it('takes a shock at once, and keeps it on the target as an incident that fades a tenth a month', () => {
    const game = engine.newGame(alone);
    step(game);
    const before = Array.from(game.satisfaction.score);
    shockSatisfaction(catalog, game.satisfaction, 'consentOrder');
    expect(Array.from(game.satisfaction.score)).toEqual(before.map((score) => score - config.drivers.incidents.shocks.consentOrder));
    expect(Array.from(game.satisfaction.incidents)).toEqual([-6, -6]);
    step(game);
    expect(game.satisfaction.drivers[driver('incidents')]).toBeCloseTo(-6 * 0.9, 12);
    step(game);
    expect(game.satisfaction.drivers[driver('incidents')]).toBeCloseTo(-6 * 0.81, 12);
    // Shocks pile up no further than the driver's range.
    for (let k = 0; k < 6; k++) shockSatisfaction(catalog, game.satisfaction, 'consentOrder');
    expect(game.satisfaction.incidents[0]).toBe(config.drivers.incidents.least);
  });

  it('tells the player as a score falls under 50 and under 35, and once it is back over 60', () => {
    const game = engine.newGame(alone);
    const seen: { kind: string; policy?: string; severity: string }[] = [];
    const step = (state: GameState) => seen.push(...engine.advanceMonth(state).alerts.filter((alert) => alert.kind.startsWith('satisfaction')));
    const told = () => seen.map((alert) => `${alert.kind}:${alert.policy ?? ''}`);
    game.satisfaction.score[0] = 50.4;
    // Incidents month after month hold the target down.
    const troubled = () => {
      game.satisfaction.incidents.fill(-20);
      step(game);
    };
    for (let k = 0; k < 6; k++) troubled();
    expect(told()).toEqual(['satisfactionLow:retail']);
    expect(game.satisfaction.band[0]).toBe(1);
    // Under 35: they flee; told once.
    game.satisfaction.score[0] = 34;
    troubled();
    troubled();
    expect(told()).toEqual(['satisfactionLow:retail', 'satisfactionFlight:retail']);
    // Won back over 60.
    game.satisfaction.incidents.fill(0);
    game.satisfaction.score[0] = 59.9;
    step(game);
    expect(told().at(-1)).toBe('satisfactionRecovered:retail');
    expect(game.satisfaction.band[0]).toBe(0);
    expect(seen.find((alert) => alert.kind === 'satisfactionFlight')?.severity).toBe('red');
  });

  it('rises with features, ATM fees reimbursed and a generous staff, and falls with fees over the market’s', () => {
    const play = (patch: Parameters<typeof engine.submitDecisions>[1]) => {
      const game = engine.newGame(alone);
      expect(engine.submitDecisions(game, patch).issues).toEqual([]);
      engine.advance(game, { target: { months: 12 }, stopOn: [] });
      return game;
    };
    const base = play({});
    const points = (game: GameState, id: (typeof SATISFACTION_DRIVERS)[number]) => game.satisfaction.drivers[driver(id)] as number;
    const featured = play({ features: Object.fromEntries(bankConfig.fees.features.map((feature) => [feature.id, true])), feeSchedules: { household: { atmReimbursement: 100 } } });
    expect(points(featured, 'features')).toBeGreaterThan(points(base, 'features') + 4);
    expect(points(featured, 'convenience')).toBeGreaterThan(points(base, 'convenience') + 2.5);
    const generous = play({ staffing: { postures: { branches: 'generous', operations: 'generous' } } });
    expect(points(generous, 'service')).toBeGreaterThan(points(base, 'service') + 1);
    const lean = play({ staffing: { postures: { branches: 'lean', operations: 'lean' } } });
    expect(points(lean, 'service')).toBeLessThan(points(base, 'service') - 1);
    const dear = play({ feeLevels: { household: 'high', business: 'high' } });
    expect(points(dear, 'fees')).toBeLessThan(-3);
    expect(dear.satisfaction.target[0]).toBeLessThan(base.satisfaction.target[0] as number);
    expect(dear.satisfaction.score[0]).toBeLessThan(base.satisfaction.score[0] as number);
    // A view of it all.
    const view = engine.satisfaction(dear);
    expect(view.scores.map((score) => score.id)).toEqual(['retail', 'commercial']);
    expect(view.scores[0]?.history).toHaveLength(12);
    expect(view.scores[0]?.history.at(-1)).toBe(dear.satisfaction.score[0]);
    expect(view.scores[0]?.effects.attrition).toBeGreaterThan(1);
  });

  it('sells more to happier customers', () => {
    const game = engine.newGame(alone);
    engine.advance(game, { target: { months: 18 }, stopOn: [] });
    const sold = (state: GameState) => Array.from(state.customers.sold).reduce((sum, value) => sum + value, 0);
    const happy = engine.load(engine.save(game));
    happy.satisfaction.score.fill(100);
    const glum = engine.load(engine.save(game));
    glum.satisfaction.score.fill(30);
    for (const state of [game, happy, glum]) engine.advanceMonth(state);
    // Not exactly 1.4 and 0.6: a month's satisfaction moves before the next month's sales are set.
    expect(sold(happy) / sold(game)).toBeGreaterThan(1.25);
    expect(sold(glum) / sold(game)).toBeLessThan(0.75);
  });

  it('is kept in a save, and a save of another shape is refused', () => {
    const game = engine.newGame(alone);
    engine.advance(game, { target: { months: 3 }, stopOn: [] });
    shockSatisfaction(catalog, game.satisfaction, 'run');
    const opened = engine.load(engine.save(game));
    expect(opened.satisfaction).toEqual(game.satisfaction);
    expect(engine.hash(opened)).toBe(engine.hash(game));
    expect(satisfactionStateProblem(game.satisfaction)).toBeNull();
    expect(satisfactionStateProblem({ ...game.satisfaction, drivers: new Float64Array(3) })).toMatch(/another shape/);
    expect(satisfactionStateProblem({ ...game.satisfaction, score: Float64Array.of(120, 50) })).toMatch(/not valid/);
  });
});

describe('the other banks’ satisfaction', () => {
  const industry = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture(), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }));
  const model = buildMarketModel(marketStructureConfig, marketDynamicsConfig, industry, marketsFixture());
  const fresh = () => {
    const banks = createIndustryState(industry, rates);
    banks.depositGrowth.fill(0.04);
    return { banks, held: createMarketState(model, industry, banks) };
  };

  it('starts where each bank stood, takes the action it opens under as its standing, and moves with a public action and a run', () => {
    const { banks } = fresh();
    banks.enforcement[0] = 3;
    stepOtherBanks(config, banks);
    expect(Array.from(banks.satisfaction)).toEqual(Array.from(banks.satisfaction, () => 0));
    // A formal agreement issued to a bank in the game, and a run begun at another.
    banks.enforcement[1] = 2;
    banks.runMonths[2] = 1;
    stepOtherBanks(config, banks);
    expect(banks.satisfaction[0]).toBe(0);
    // Each lands on the score and its target at once: the score has nothing to close.
    expect(banks.satisfaction[1]).toBe(-config.drivers.incidents.shocks.formalAgreement);
    expect(banks.satisfaction[2]).toBe(-config.drivers.incidents.shocks.run);
    // It fades back toward where the bank stood: the incident from its target, and the score after it, rising at its pace.
    banks.runMonths[2] = 2;
    for (let k = 0; k < 60; k++) stepOtherBanks(config, banks);
    expect(banks.satisfactionIncidents[1]).toBeGreaterThan(-0.01);
    expect(banks.satisfaction[2]).toBeLessThan(0);
    expect(banks.satisfaction[2]).toBeGreaterThan(-1);
  });

  it('leaves a county at rest as it was, and a bank whose customers are less satisfied than they were loses its share', () => {
    const a = fresh();
    const b = fresh();
    const plain = createDepositClearing(marketDynamicsConfig, model, industry);
    const satisfied = createDepositClearing(marketDynamicsConfig, model, industry, config);
    for (let k = 0; k < 3; k++) {
      plain.clear(a.held, a.banks, null);
      satisfied.clear(b.held, b.banks, null);
    }
    expect(Array.from(b.held.deposits)).toEqual(Array.from(a.held.deposits));
    // One bank's customers well short of where they were.
    b.banks.satisfaction[0] = -15;
    const owned = (state: typeof a.held) => {
      let held = 0;
      for (let h = 0; h < model.holders; h++) if (model.holderKind[h] === BANK && state.owner[model.holderOwner[h] as number] === 0) for (let s = 0; s < model.segments.length; s++) held += state.deposits[h * model.segments.length + s] as number;
      return held;
    };
    const before = owned(b.held);
    for (let k = 0; k < 12; k++) {
      plain.clear(a.held, a.banks, null);
      satisfied.clear(b.held, b.banks, null);
    }
    expect(owned(b.held) / before).toBeLessThan(owned(a.held) / before - 0.005);
    // The markets still tie: what one bank loses the others take.
    const total = (state: typeof a.held) => Array.from(state.segments).reduce((sum, value) => sum + value, 0);
    expect(Math.abs(total(b.held) / total(a.held) - 1)).toBeLessThan(1e-9);
  });
});

describe('satisfaction in a game in the county markets', () => {
  const marketsEngine = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
  const setup: NewGameSetup = { seed: 'SAT-2', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), businessModel: 'consumer', style: 'handsOn' };

  it('measures rates and convenience against the bank’s counties, and draws less to a bank whose customers are unhappy', () => {
    const game = marketsEngine.newGame(setup);
    marketsEngine.advance(game, { target: { months: 12 }, stopOn: [] });
    const happy = marketsEngine.load(marketsEngine.save(game));
    const glum = marketsEngine.load(marketsEngine.save(game));
    happy.satisfaction.score.fill(90);
    glum.satisfaction.score.fill(35);
    for (const state of [happy, glum]) marketsEngine.advance(state, { target: { months: 12 }, stopOn: [] });
    const deposits = (state: GameState) => state.summaries.at(-1)?.deposits ?? 0;
    expect(deposits(happy)).toBeGreaterThan(deposits(glum) * 1.03);
    // One branch against the average bank's offices in its county.
    expect(game.satisfaction.drivers[driver('convenience')]).not.toBe(0);
    expect(Math.abs(game.satisfaction.drivers[driver('rate')] as number)).toBeLessThanOrEqual(10);
  });
});
