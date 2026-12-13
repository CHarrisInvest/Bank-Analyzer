import { bankConfig, industryConfig, workoutsConfig, policiesConfig, rateRiskConfig, tiersConfig, CONTROL_MODES, DECISION_AREAS, RATE_RISK_MEASURES, STAFF_FUNCTIONS, STAFF_POSTURES, BACK_OFFICE_FUNCTIONS, SOURCINGS, PLATFORMS, PLATFORM_TIERS, technologyConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  allowanceOverlay,
  mixText,
  createEngine,
  decideAllowance,
  decideLoanActions,
  decideLoanStandards,
  decideLoanTerms,
  decideMaterial,
  decideMortgageShare,
  decideTierLimits,
  decideWorkouts,
  decisionsView,
  defaultSettings,
  delegationDigest,
  materialRuleActions,
  money,
  MORTGAGE_TRIGGER,
  mortgageTrigger,
  NO_AUTOMATION,
  squeezedLimit,
  standardsCalls,
  standardsLevel,
  standardsWanted,
  stepAutomation,
  stepFloorMoves,
  stepHeld,
  stepSqueeze,
  stepStandards,
  workoutCosts,
  type ChangeEntry,
  type GameState,
  type NewGameSetup,
  type PolicySignals,
  type RuledLoan,
} from '../src/index';
import { fixtureAssets } from './macro-fixture';

const config = bankConfig;
const $ = money.fromDollars;
const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
const { catalog } = engine;
const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'RULES-1', bankName: 'Hawthorn Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), ...over });
const loan = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const { lending, creditAdministration, mortgageSales, allowance } = policiesConfig;
const appetite = (id: string) => {
  const found = lending.appetites.find((entry) => entry.id === id);
  if (!found) throw new Error(`no appetite ${id}`);
  return found;
};
const settingsWith = (change: (settings: ReturnType<typeof defaultSettings>) => void, style: 'handsOn' | 'balanced' | 'chair' = 'balanced') => {
  const settings = defaultSettings(catalog, catalog.deposits.map(() => 0.01), style);
  change(settings);
  return settings;
};
const T = catalog.tiers;
const families = catalog.families;
const signalsWith = (over: Partial<PolicySignals> = {}): PolicySignals => ({ month: 0, delinquency: families.map(() => 0), delinquencyAll: 0, tightening: families.map(() => 0), waitingMonths: families.map(() => 0), returnsReckoned: true, returns: catalog.loans.map(() => null), returnsOneCheaper: catalog.loans.map(() => null), mortgagesHeld: 0, material: [], ...over });
const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1], over: Partial<NewGameSetup> = {}): GameState => {
  const game = engine.newGame(setup(over));
  if (patch) expect(engine.submitDecisions(game, patch).issues).toEqual([]);
  if (months > 0) engine.advance(game, { target: { months }, stopOn: [] });
  return game;
};

describe('the rule for credit standards', () => {
  const moderate = appetite('moderate');
  const reference = lending.delinquencyReference.consumer;

  it('is the other banks’ rule, with the bank’s late loans where they have their charge-offs', () => {
    // 14 §4.1 and 26 §1: one rule for both. The moderate appetite moves as far for lenders' tightening, and as fast, as every other bank does.
    const theirs = industryConfig.behavior.credit.standards;
    expect(moderate.perTightening).toBe(theirs.perTightening);
    expect(lending.adjustmentPerMonth).toBe(theirs.adjustmentPerMonth);
    expect(moderate.mostTighter).toBe(theirs.mostMove);
  });

  it('tightens for lenders’ tightening and for late loans over their usual share, never eases past where standards were set, and stops at the appetite’s limit', () => {
    expect(standardsWanted(moderate, { tightening: 0, delinquency: reference, reference })).toBe(0);
    // Late loans below their usual share call for nothing: standards are held.
    expect(standardsWanted(moderate, { tightening: -0.4, delinquency: 0, reference })).toBe(0);
    const calls = standardsCalls(moderate, { tightening: 0.3, delinquency: reference + 0.02, reference });
    expect(calls.lenders).toBeCloseTo(0.3 * moderate.perTightening, 12);
    expect(calls.own).toBeCloseTo(2 * moderate.perDelinquencyPoint, 12);
    expect(standardsWanted(moderate, { tightening: 0.3, delinquency: reference + 0.02, reference })).toBeCloseTo(Math.min(moderate.mostTighter, 0.3 * moderate.perTightening + 2 * moderate.perDelinquencyPoint), 12);
    expect(standardsWanted(moderate, { tightening: 2, delinquency: 0.5, reference })).toBe(moderate.mostTighter);
    // A conservative bank tightens further for the same signs, a growth bank less.
    const signal = { tightening: 0.2, delinquency: reference + 0.01, reference };
    expect(standardsWanted(appetite('conservative'), signal)).toBeGreaterThan(standardsWanted(moderate, signal));
    expect(standardsWanted(appetite('growth'), signal)).toBeLessThan(standardsWanted(moderate, signal));
  });

  it('moves part of the way each month and is in force by whole levels', () => {
    // Late loans 2.4 points over their usual share: 1.2 levels at the moderate appetite, which is one whole level in force.
    const signal = { tightening: 0, delinquency: reference + 0.024, reference };
    let at = 0;
    let held = 0;
    const seen: number[] = [];
    for (let month = 0; month < 40; month++) {
      const next = stepStandards(moderate, at, signal, lending.adjustmentPerMonth);
      expect(next).toBeGreaterThanOrEqual(at);
      expect(next).toBeLessThanOrEqual(standardsWanted(moderate, signal) + 1e-12);
      at = next;
      held = stepHeld(held, at, lending.hysteresis);
      seen.push(standardsLevel(3, held, 5));
    }
    expect(at).toBeCloseTo(standardsWanted(moderate, signal), 2);
    // Level 3 becomes 4 on the way, once a little more than half a level has been carried.
    expect(seen[0]).toBe(3);
    expect(seen.at(-1)).toBe(4);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(standardsLevel(5, 1, 5)).toBe(5);
    expect(standardsLevel(1, 0, 5)).toBe(1);
  });

  it('holds a level until what is called for is clearly past its halfway point, either way', () => {
    const h = lending.hysteresis;
    expect(h).toBeGreaterThan(0);
    // Not yet tightened: half a level is not enough, a little more is.
    expect(stepHeld(0, 0.5, h)).toBe(0);
    expect(stepHeld(0, 0.5 + h - 0.01, h)).toBe(0);
    expect(stepHeld(0, 0.5 + h + 0.01, h)).toBe(1);
    // Tightened: it is not taken back at half a level, only clearly under it.
    expect(stepHeld(1, 0.5, h)).toBe(1);
    expect(stepHeld(1, 0.5 - h + 0.01, h)).toBe(1);
    expect(stepHeld(1, 0.5 - h - 0.01, h)).toBe(0);
    // A large move is taken at once, and with no hysteresis this is rounding.
    expect(stepHeld(0, 1.9, h)).toBe(2);
    expect(stepHeld(2, 0.1, h)).toBe(0);
    fc.assert(
      fc.property(fc.double({ min: 0, max: 3, noNaN: true }), fc.integer({ min: 0, max: 3 }), (carried, was) => {
        const now = stepHeld(was, carried, h);
        // Never further from what is carried than a level and the margin, and a figure that hovers changes nothing.
        expect(Math.abs(now - carried)).toBeLessThanOrEqual(0.5 + h + 1e-9);
        expect(stepHeld(now, carried, h)).toBe(now);
        if (carried % 1 !== 0.5) expect(stepHeld(was, carried, 0)).toBe(Math.round(carried));
        expect(Object.is(now, -0)).toBe(false);
      }),
    );
  });

  it('never leaves the levels there are, and is never easier than the level set', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: 0, max: 0.5, noNaN: true }), fc.constantFrom(...lending.appetites), (base, tightening, delinquency, chosen) => {
        const level = standardsLevel(base, stepHeld(0, standardsWanted(chosen, { tightening, delinquency, reference }), lending.hysteresis), 5);
        expect(level).toBeGreaterThanOrEqual(base);
        expect(level).toBeLessThanOrEqual(5);
      }),
    );
  });

  it('gives each loan type its own level, tightened by what its kind of loan carries', () => {
    const consumer = families.indexOf('consumer');
    const carried = families.map((_, f) => (f === consumer ? 1 : 0));
    const policy = settingsWith((settings) => {
      settings.loanStandardsLevel[loan('auto_direct')] = 2;
      settings.takenOver.loans[loan('personal_installment')] = true;
    });
    const levels = decideLoanStandards(catalog, 'policy', policy, carried);
    // A policy starts from the player's level; a product taken over keeps the player's own.
    expect(levels[loan('auto_direct')]).toBe(3);
    expect(levels[loan('personal_installment')]).toBe(tiersConfig.defaultStandardsLevel);
    expect(levels[loan('ci_term')]).toBe(tiersConfig.defaultStandardsLevel);
    // A department head starts from the house level, whatever the player had set; by hand nothing moves.
    expect(decideLoanStandards(catalog, 'delegated', policy, carried)[loan('auto_direct')]).toBe(tiersConfig.defaultStandardsLevel + 1);
    expect(decideLoanStandards(catalog, 'manual', policy, carried)).toEqual(policy.loanStandardsLevel);
  });
});

describe('the term sheet and the tier limits', () => {
  it('lends on the standard terms when a department head has the area, and on the player’s otherwise', () => {
    const settings = settingsWith((made) => {
      made.loanTerms = made.loanTerms.map((option, at) => (catalog.terms[at % catalog.terms.length]?.applies[Math.floor(at / catalog.terms.length)] ? 0 : option));
      made.takenOver.loans[loan('ci_term')] = true;
    });
    expect(decideLoanTerms(catalog, 'manual', settings)).toEqual(settings.loanTerms);
    expect(decideLoanTerms(catalog, 'policy', settings)).toEqual(settings.loanTerms);
    const house = decideLoanTerms(catalog, 'delegated', settings);
    const K = catalog.terms.length;
    catalog.terms.forEach((term, k) => {
      expect(house[loan('auto_direct') * K + k]).toBe(term.standard);
      // A loan type the player has taken over keeps the player's terms.
      expect(house[loan('ci_term') * K + k]).toBe(settings.loanTerms[loan('ci_term') * K + k]);
    });
  });

  it('gives up the weakest credit tiers first when the pipeline is full, and never the strongest', () => {
    const { capacity } = lending;
    for (let t = 0; t < T; t++) expect(squeezedLimit(capacity, 0, t, T)).toBe(1);
    const full = Array.from({ length: T }, (_, t) => squeezedLimit(capacity, 1, t, T));
    expect(full.slice(0, capacity.tiersKept)).toEqual(new Array(capacity.tiersKept).fill(1));
    expect(full.slice(capacity.tiersKept)).toEqual(new Array(T - capacity.tiersKept).fill(0));
    // Part of the way, the weakest tier is closed before the next one is touched.
    const some = Array.from({ length: T }, (_, t) => squeezedLimit(capacity, 1 / (T - capacity.tiersKept), t, T));
    expect(some[T - 1]).toBe(0);
    expect(some.slice(0, T - 1)).toEqual(new Array(T - 1).fill(1));
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), (squeeze) => {
        const limits = Array.from({ length: T }, (_, t) => squeezedLimit(capacity, squeeze, t, T));
        limits.forEach((limit, t) => {
          expect(limit).toBeGreaterThanOrEqual(0);
          expect(limit).toBeLessThanOrEqual(1);
          expect(Math.abs(limit / capacity.step - Math.round(limit / capacity.step))).toBeLessThan(1e-9);
          if (t > 0) expect(limit).toBeLessThanOrEqual(limits[t - 1] as number);
        });
      }),
    );
    // The squeeze grows while approved loans wait longer than the offices take to close them, and eases once they do not.
    let squeeze = 0;
    for (let month = 0; month < 6; month++) squeeze = stepSqueeze(capacity, squeeze, capacity.waitingMonths + 1);
    expect(squeeze).toBeGreaterThan(0.5);
    expect(stepSqueeze(capacity, squeeze, capacity.waitingMonths)).toBeLessThan(squeeze);
  });

  it('takes no more of a tier than the player and the risk appetite both allow in Policy, and the house appetite’s when Delegated', () => {
    const conservative = lending.appetites.findIndex((entry) => entry.id === 'conservative');
    const settings = settingsWith((made) => {
      made.lendingPolicy.appetite = conservative;
      made.loanTierLimits[loan('auto_direct') * T + 2] = 0.4;
      made.takenOver.loans[loan('ci_term')] = true;
    });
    const limits = decideTierLimits(catalog, 'policy', settings);
    const ceiling = appetite('conservative').tierLimits;
    expect(Array.from({ length: T }, (_, t) => limits[loan('auto_direct') * T + t])).toEqual(ceiling.map((limit, t) => Math.min(limit, t === 2 ? 0.4 : 1)));
    expect(Array.from({ length: T }, (_, t) => limits[loan('ci_term') * T + t])).toEqual(new Array(T).fill(1));
    expect(decideTierLimits(catalog, 'manual', settings)).toEqual(settings.loanTierLimits);
    // A department head has the house appetite, and gives tiers up for want of capacity by the kind of loan.
    const consumer = families.indexOf('consumer');
    const squeezed = decideTierLimits(catalog, 'delegated', settings, families.map((_, f) => (f === consumer ? 1 : 0)));
    const house = appetite(lending.houseAppetite).tierLimits;
    expect(Array.from({ length: T }, (_, t) => squeezed[loan('auto_direct') * T + t])).toEqual(house.map((limit, t) => Math.min(limit, t < lending.capacity.tiersKept ? 1 : 0)));
    expect(Array.from({ length: T }, (_, t) => squeezed[loan('res_1st_fixed30') * T + t])).toEqual([...house]);
    fc.assert(
      fc.property(fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: T, maxLength: T }), fc.integer({ min: 0, max: lending.appetites.length - 1 }), (own, chosen) => {
        const made = settingsWith((next) => {
          next.lendingPolicy.appetite = chosen;
          own.forEach((limit, t) => (next.loanTierLimits[t] = limit));
        });
        decideTierLimits(catalog, 'policy', made).slice(0, T).forEach((limit, t) => {
          expect(limit).toBeLessThanOrEqual(own[t] as number);
          expect(limit).toBeLessThanOrEqual(lending.appetites[chosen]?.tierLimits[t] as number);
        });
      }),
    );
  });
});

describe('the floor on what a new loan returns', () => {
  it('prices a level dearer while a loan returns less than the floor, and comes back once a level cheaper would still meet it', () => {
    expect(stepFloorMoves(0, 0.1, 0.08, 0.05, 2)).toBe(1);
    expect(stepFloorMoves(1, 0.1, 0.08, 0.05, 2)).toBe(2);
    expect(stepFloorMoves(2, 0.1, 0.08, 0.05, 2)).toBe(2);
    // The floor is met: held where it is while a level cheaper would fall short of it.
    expect(stepFloorMoves(2, 0.1, 0.12, 0.09, 2)).toBe(2);
    expect(stepFloorMoves(2, 0.1, 0.16, 0.12, 2)).toBe(1);
    // Nothing is asked without a floor, or of a product with no return to read.
    expect(stepFloorMoves(2, 0, 0.01, 0.01, 2)).toBe(0);
    expect(stepFloorMoves(2, 0.1, null, null, 2)).toBe(0);
  });

  it('raises loan pricing by so many levels, within the room the area has', () => {
    const settings = settingsWith((made) => (made.lendingPolicy.returnFloor = 0.3));
    const ci = loan('ci_term');
    const returns = catalog.loans.map((_, i) => (i === ci ? 0.05 : null));
    let automation = { ...NO_AUTOMATION };
    for (let month = 0; month < 6; month++) automation = stepAutomation(catalog, settings, automation, 0.7, signalsWith({ returns, returnsOneCheaper: returns }));
    expect(automation.floorMoves[ci]).toBe(settings.loanPricingMoves.up);
    expect(automation.floorMoves[loan('auto_direct')]).toBe(0);
    // In a month with no review, pricing stays where the last review put it.
    expect(stepAutomation(catalog, settings, automation, 0.7, signalsWith({ returnsReckoned: false })).floorMoves).toEqual(automation.floorMoves);
    // With the floor taken away there is nothing to hold pricing up.
    expect(stepAutomation(catalog, settingsWith((made) => (made.lendingPolicy.returnFloor = 0)), automation, 0.7, signalsWith({ returnsReckoned: false })).floorMoves).toEqual(catalog.loans.map(() => 0));
    // By hand there is no floor; a department head asks the house's.
    expect(stepAutomation(catalog, settingsWith(() => undefined, 'handsOn'), automation, 0.7, signalsWith({ returns })).floorMoves).toEqual([]);
    const chair = stepAutomation(catalog, settingsWith(() => undefined, 'chair'), NO_AUTOMATION, 0.7, signalsWith({ returns: catalog.loans.map(() => lending.returnFloor.house - 0.01) }));
    expect(chair.floorMoves).toEqual(catalog.loans.map(() => 1));
  });
});

describe('the rules of credit administration, mortgage sales and the allowance', () => {
  it('offers each loan type the first program of the stance that is for its kind, and disposes of property the stance’s way or the player’s', () => {
    const programs = workoutsConfig.programs.map((entry) => entry.id);
    const ways = workoutsConfig.dispositions.map((entry) => entry.id);
    const stanceAt = (id: string) => creditAdministration.stances.findIndex((entry) => entry.id === id);
    const of = (id: string, change?: (settings: ReturnType<typeof defaultSettings>) => void) =>
      decideWorkouts(
        catalog,
        'policy',
        settingsWith((made) => {
          made.workoutPolicy.stance = stanceAt(id);
          change?.(made);
        }),
      );
    const patient = of('patient');
    const aggressive = of('aggressive');
    const home = loan('res_1st_fixed30');
    expect(programs[patient.program[home] as number]).toBe(creditAdministration.stances[stanceAt('patient')]?.programs[0]);
    expect(programs[aggressive.program[home] as number]).toBe('none');
    expect(ways[aggressive.disposition[home] as number]).toBe('priceToSell');
    // Loans on no real property have nothing to dispose of: they keep the usual way.
    expect(ways[aggressive.disposition[loan('auto_direct')] as number]).toBe(workoutsConfig.defaultDisposition);
    // One way named for every loan type it can be used for.
    const bulk = of('patient', (made) => (made.workoutPolicy.disposition = ways.indexOf('bulk')));
    expect(ways[bulk.disposition[home] as number]).toBe('bulk');
    // A department head has the house stance; by hand the settings are the player's own.
    const house = decideWorkouts(catalog, 'delegated', settingsWith(() => undefined));
    expect(programs[house.program[home] as number]).toBe(creditAdministration.stances[stanceAt(creditAdministration.houseStance)]?.programs[0]);
    const own = settingsWith((made) => (made.workouts.program[home] = programs.indexOf('forgiveness')));
    expect(decideWorkouts(catalog, 'manual', own)).toEqual(own.workouts);
  });

  it('sells every new saleable mortgage while those held are over the cap, or while loans have outgrown funding where the rule says so', () => {
    const band = { low: 0.6, high: 0.85 };
    expect(mortgageTrigger({ holdCap: 0.3, sellWhenFundingShort: true }, 0.31, 0.5, band)).toBe(MORTGAGE_TRIGGER.overCap);
    expect(mortgageTrigger({ holdCap: 0.3, sellWhenFundingShort: true }, 0.2, 0.9, band)).toBe(MORTGAGE_TRIGGER.fundingShort);
    expect(mortgageTrigger({ holdCap: 0.3, sellWhenFundingShort: false }, 0.2, 0.9, band)).toBe(MORTGAGE_TRIGGER.none);
    expect(mortgageTrigger({ holdCap: 0.3, sellWhenFundingShort: true }, 0.2, null, band)).toBe(MORTGAGE_TRIGGER.none);
    const settings = settingsWith((made) => (made.loanSales.mortgageShare[loan('res_1st_fixed30')] = 0.25));
    const home = loan('res_1st_fixed30');
    const arm = loan('res_1st_arm');
    // In Policy the player's share is the rule's base; a department head holds what it makes.
    expect(decideMortgageShare(catalog, 'policy', settings, MORTGAGE_TRIGGER.none)[home]).toBe(0.25);
    expect(decideMortgageShare(catalog, 'delegated', settings, MORTGAGE_TRIGGER.none)[home]).toBe(0);
    expect(decideMortgageShare(catalog, 'policy', settings, MORTGAGE_TRIGGER.overCap)[home]).toBe(1);
    expect(decideMortgageShare(catalog, 'delegated', settings, MORTGAGE_TRIGGER.fundingShort)[home]).toBe(1);
    // A mortgage buyers do not take is never made to be sold.
    expect(decideMortgageShare(catalog, 'delegated', settings, MORTGAGE_TRIGGER.overCap)[arm]).toBe(0);
    expect(decideMortgageShare(catalog, 'manual', settings, MORTGAGE_TRIGGER.overCap)).toEqual(settings.loanSales.mortgageShare);
    expect(mortgageSales.house.holdCap).toBeGreaterThan(0);
  });

  it('reckons the allowance by the rule’s weights and adds for late loans, every so many months', () => {
    const cautious = allowance.rules.find((entry) => entry.id === 'cautious');
    const model = allowance.rules.find((entry) => entry.id === 'model');
    if (!cautious || !model) throw new Error('rules missing');
    expect(allowanceOverlay(allowance, model, 0.2)).toBe(0);
    expect(allowanceOverlay(allowance, cautious, allowance.delinquencyReference)).toBe(0);
    expect(allowanceOverlay(allowance, cautious, allowance.delinquencyReference + 0.02)).toBeCloseTo(2 * cautious.overlayPerDelinquencyPoint, 9);
    expect(allowanceOverlay(allowance, cautious, 0.9)).toBe(cautious.mostOverlay);
    const settings = settingsWith((made) => {
      made.modes.allowance = 'policy';
      made.allowancePolicy.rule = allowance.rules.indexOf(cautious);
      made.allowance = { overlay: 0.4, adverseWeight: 0.1, severelyAdverseWeight: 0 };
    });
    expect(decideAllowance(catalog, 'policy', settings, 0.07)).toEqual({ overlay: 0.07, adverseWeight: cautious.adverseWeight, severelyAdverseWeight: cautious.severelyAdverseWeight });
    expect(decideAllowance(catalog, 'manual', settings, 0.07)).toEqual(settings.allowance);
    expect(decideAllowance(catalog, 'delegated', settings, 0)).toEqual({ overlay: 0, adverseWeight: allowance.rules.find((entry) => entry.id === allowance.houseRule)?.adverseWeight, severelyAdverseWeight: allowance.rules.find((entry) => entry.id === allowance.houseRule)?.severelyAdverseWeight });
    // Applied in the months the rule is due, and carried between them.
    const late = signalsWith({ delinquencyAll: allowance.delinquencyReference + 0.03 });
    const due = stepAutomation(catalog, settings, NO_AUTOMATION, 0.5, { ...late, month: allowance.everyMonths });
    expect(due.allowanceOverlay).toBeCloseTo(3 * cautious.overlayPerDelinquencyPoint, 9);
    expect(stepAutomation(catalog, settings, NO_AUTOMATION, 0.5, { ...late, month: allowance.everyMonths + 1 }).allowanceOverlay).toBe(0);
    expect(stepAutomation(catalog, settings, due, 0.5, { ...signalsWith(), month: allowance.everyMonths + 1 }).allowanceOverlay).toBe(due.allowanceOverlay);
  });
});

describe('the rule for the loans kept one by one', () => {
  const grade = { pass: 2, special: T, substandard: T + 1, doubtful: T + 2 };
  const held = (over: Partial<RuledLoan>): RuledLoan => ({ id: 1, rating: 0, watch: false, secured: false, exit: false, stage: -1, lead: '', balance: 100, ...over });
  const rule = { watchAt: grade.special, secureAt: grade.substandard, exitAt: grade.substandard };

  it('watches, asks for collateral and marks a loan not to be renewed from the grades it is given, once each', () => {
    const loans = [held({ id: 1, rating: grade.pass }), held({ id: 2, rating: grade.special }), held({ id: 3, rating: grade.substandard }), held({ id: 4, rating: grade.doubtful, watch: true, secured: true, exit: true })];
    expect(materialRuleActions(rule, loans, [])).toEqual([
      { loan: 2, action: 'watch' },
      { loan: 3, action: 'watch' },
      { loan: 3, action: 'secure' },
      { loan: 3, action: 'exitAtMaturity' },
    ]);
    // Never, for a grade of -1.
    expect(materialRuleActions({ watchAt: -1, secureAt: -1, exitAt: -1 }, loans, [])).toEqual([]);
  });

  it('only watches a part of another bank’s loan, and leaves alone a loan the player has queued something for', () => {
    const loans = [held({ id: 5, rating: grade.doubtful, lead: 'nearby:3' }), held({ id: 6, rating: grade.doubtful })];
    expect(materialRuleActions(rule, loans, [{ loan: 6, action: 'sell' }])).toEqual([{ loan: 5, action: 'watch' }]);
  });

  it('is the player’s rule in Policy, the house’s when Delegated, and nothing by hand', () => {
    const loans = [held({ id: 7, rating: grade.special })];
    const settings = settingsWith((made) => (made.materialPolicy = { watchAt: -1, secureAt: grade.special, exitAt: -1 }));
    expect(decideLoanActions(catalog, 'manual', settings, loans)).toEqual([]);
    expect(decideLoanActions(catalog, 'policy', settings, loans)).toEqual([{ loan: 7, action: 'secure' }]);
    expect(decideLoanActions(catalog, 'delegated', settings, loans)).toEqual(materialRuleActions(catalog.policy.material.houseRule, loans, []));
    // The review program and the bank's own limit are the house's only when a department head has the loans.
    const own = settingsWith((made) => (made.material = { program: 0, houseLimitShare: 0.5, participate: false }));
    expect(decideMaterial(catalog, 'policy', own)).toEqual(own.material);
    expect(decideMaterial(catalog, 'delegated', own)).toEqual(catalog.policy.material.house);
  });
});

describe('a game run by policies and department heads', () => {
  const changesOver = (game: GameState, months: number) => {
    const all: ReturnType<typeof engine.advanceMonth>['changes'][number][] = [];
    for (let month = 0; month < months && game.status === 'active'; month++) all.push(...engine.advanceMonth(game).changes);
    return all;
  };

  it('opens with every policy at the department head’s figures', () => {
    const game = engine.newGame(setup());
    const view = decisionsView(catalog, game).policies;
    expect(view.lending).toMatchObject({ appetite: lending.houseAppetite, returnFloor: lending.returnFloor.house, house: { appetite: lending.houseAppetite, returnFloor: lending.returnFloor.house } });
    expect(view.creditAdministration).toMatchObject({ stance: creditAdministration.houseStance, disposition: null });
    expect(view.materialLoans.rule).toEqual(view.materialLoans.house.rule);
    const { forwardShare, ...mortgageRule } = mortgageSales.house;
    expect(view.mortgageSales).toMatchObject({ ...mortgageRule, house: mortgageRule, forwardShare, houseForwardShare: forwardShare, forwardShareInForce: forwardShare });
    expect(view.allowance).toMatchObject({ rule: allowance.houseRule, everyMonths: allowance.everyMonths });
    // The treasury's policies too (Phase 5): the posture of every kind of account, the funding rule, the securities rule's size and split, and the band for the share hedged.
    expect(new Set(Object.values(view.depositPricing.posture))).toEqual(new Set([policiesConfig.depositPricing.housePosture]));
    expect(view.depositPricing).toMatchObject({ newMoneyOnly: policiesConfig.depositPricing.newMoney.house, house: { posture: policiesConfig.depositPricing.housePosture } });
    expect(view.funding.rule).toEqual(policiesConfig.funding.house);
    expect(view.funding.inForce.rule).toEqual(policiesConfig.funding.house);
    expect(view.securities.house).toEqual({ targetShareOfAssets: game.settings.securitiesPolicy.targetShareOfAssets, heldToMaturityShare: game.settings.securitiesPolicy.heldToMaturityShare });
    expect(view.rateRisk.rule).toEqual(policiesConfig.rateRisk.house);
    expect(view.rateRisk.inForce).toEqual(policiesConfig.rateRisk.house);
    expect(Object.keys(game.settings.modes)).toEqual([...DECISION_AREAS]);
  });

  it('tightens credit standards as its loans fall behind, says why and what it expects, and eases them again', () => {
    const game = played(0, { lendingPolicy: { appetite: 'conservative' } });
    const changes = changesOver(game, 72).filter((entry) => entry.control.startsWith('loanStandardsLevel.'));
    const tightened = changes.filter((entry) => (entry.to as number) > (entry.from as number));
    expect(tightened.length).toBeGreaterThan(0);
    for (const entry of tightened) {
      expect(entry).toMatchObject({ area: 'loanPricing', mode: 'policy', kind: 'setting', unit: 'level' });
      expect(['loansFallingBehind', 'lendersTightening']).toContain(entry.reason?.code);
      // Tighter standards approve fewer applicants.
      expect(entry.effect?.kind).toBe('newLendingShare');
      expect(entry.effect?.amount ?? 0).toBeLessThan(0);
    }
    const behind = tightened.find((entry) => entry.reason?.code === 'loansFallingBehind');
    if (behind) expect(behind.reason?.value ?? 0).toBeGreaterThan(behind.reason?.limit ?? 1);
    // The levels in force are never easier than the ones the player set, and the screen shows the level the month uses.
    const view = decisionsView(catalog, game, engine.policySignals(game));
    engine.advanceMonth(game);
    catalog.loans.forEach((_, i) => {
      expect(game.decisions?.loanStandardsLevel[i]).toBeGreaterThanOrEqual(game.settings.loanStandardsLevel[i] as number);
      expect(view.loans[i]?.decidedStandards).toBe(game.decisions?.loanStandardsLevel[i]);
    });
    // A bank that holds its standards by hand lends on the level it set throughout.
    const byHand = played(72, { modes: { loanPricing: 'manual' } });
    expect(byHand.decisions?.loanStandardsLevel).toEqual(byHand.settings.loanStandardsLevel);
    expect(byHand.automation.standards).toEqual([]);
  });

  it('prices loans dearer to meet a floor on their return, within the room the policy has', () => {
    const game = played(0, { lendingPolicy: { returnFloor: lending.returnFloor.highest }, fundingBand: { low: 0, high: 2 } });
    // Pricing is reviewed against the floor each quarter, a level at a time.
    const changes = changesOver(game, 3 * lending.returnFloor.everyMonths + 1);
    const floored = changes.filter((entry) => entry.reason?.code === 'returnBelowFloor');
    for (const entry of floored) expect(entry.month % lending.returnFloor.everyMonths).toBe(0);
    expect(floored.length).toBeGreaterThan(0);
    expect(floored[0]).toMatchObject({ area: 'loanPricing', mode: 'policy', unit: 'level', reason: { limit: lending.returnFloor.highest } });
    expect(floored[0]?.reason?.value ?? 1).toBeLessThan(lending.returnFloor.highest);
    // Every loan type that still returns less than the floor is at the top of the policy's room, and none is priced below where it was set.
    const top = Math.min(tiersConfig.pricingLevels.length, tiersConfig.defaultPricingLevel + game.settings.loanPricingMoves.up);
    const returns = engine.lending(game).products;
    let atTop = 0;
    catalog.loans.forEach((_, i) => {
      const level = game.decisions?.loanPricingLevel[i] as number;
      const made = returns[i]?.returns;
      expect(level).toBeGreaterThanOrEqual(tiersConfig.defaultPricingLevel);
      if (!made || made.returnOnCapital >= lending.returnFloor.highest) return;
      expect(level).toBe(top);
      atTop += 1;
    });
    expect(atTop).toBeGreaterThan(0);
    // With no floor, in a band the bank is always inside, pricing stays where it was set.
    const free = played(6, { lendingPolicy: { returnFloor: 0 }, fundingBand: { low: 0, high: 2 } });
    expect(free.decisions?.loanPricingLevel).toEqual(free.settings.loanPricingLevel);
  });

  it('hands credit administration over and takes it back without a setting moving unseen', () => {
    const game = played(3, { modes: { creditAdministration: 'manual' } });
    const home = loan('res_1st_fixed30');
    const none = workoutsConfig.programs.findIndex((entry) => entry.id === 'none');
    expect(game.decisions?.workouts.program[home]).toBe(none);
    // Handed to the department head: each loan type takes the house stance's program, and the change list says who did it and why.
    engine.submitDecisions(game, { modes: { creditAdministration: 'delegated' } });
    const handed = engine.advanceMonth(game).changes;
    expect(handed).toContainEqual(expect.objectContaining({ kind: 'mode', control: 'mode.creditAdministration', from: 'manual', to: 'delegated' }));
    const program = handed.find((entry) => entry.control === 'workouts.program.res_1st_fixed30');
    expect(program).toMatchObject({ area: 'creditAdministration', mode: 'delegated', reason: { code: 'tookCharge' } });
    expect(game.decisions?.workouts.program[home]).not.toBe(none);
    expect(delegationDigest(game).some((entry) => entry.control === 'workouts.program.res_1st_fixed30')).toBe(true);
    // The player's own setting is untouched while the department head has the area.
    expect(game.settings.workouts.program[home]).toBe(none);
    // Taken back, the area starts from what was in force: nothing changes but the mode.
    const inForce = [...(game.decisions?.workouts.program ?? [])];
    engine.submitDecisions(game, { modes: { creditAdministration: 'manual' } });
    expect(game.settings.workouts.program).toEqual(inForce);
    expect(engine.advanceMonth(game).changes.filter((entry) => entry.area === 'creditAdministration').map((entry) => entry.control)).toEqual(['mode.creditAdministration']);
    // A stance changed in Policy is the player's own change.
    engine.submitDecisions(game, { modes: { creditAdministration: 'policy' }, workoutPolicy: { stance: 'aggressive' } });
    engine.advanceMonth(game);
    engine.submitDecisions(game, { workoutPolicy: { stance: 'patient' } });
    const restanced = engine.advanceMonth(game).changes.find((entry) => entry.control === 'workouts.program.res_1st_fixed30');
    expect(restanced).toMatchObject({ area: 'creditAdministration', mode: 'manual' });
    expect(restanced?.reason).toBeUndefined();
  });

  it('makes its mortgages to be sold while it holds more of them than its rule allows', () => {
    const game = played(0, { mortgagePolicy: { holdCap: 0, sellWhenFundingShort: false } });
    const home = loan('res_1st_fixed30');
    const changes = changesOver(game, 6);
    const sold = changes.find((entry) => entry.control === 'loanSales.mortgageShare.res_1st_fixed30');
    expect(sold).toMatchObject({ area: 'mortgageSales', mode: 'policy', from: 0, to: 1, unit: 'share', reason: { code: 'mortgagesOverCap', limit: 0 } });
    expect(sold?.reason?.value ?? 0).toBeGreaterThan(0);
    expect(game.decisions?.loanSales.mortgageShare[home]).toBe(1);
    expect(game.automation.mortgageTrigger).toBe(MORTGAGE_TRIGGER.overCap);
    // The player's own share is not touched, and the screen says the rule is selling.
    expect(game.settings.loanSales.mortgageShare[home]).toBe(0);
    expect(decisionsView(catalog, game, engine.policySignals(game)).policies.mortgageSales).toMatchObject({ selling: 'overCap', inForce: { res_1st_fixed30: 1 } });
    // With no cap to pass and no sale for want of funding, a policy holds what the player set.
    const holds = played(6, { mortgagePolicy: { holdCap: 1, sellWhenFundingShort: false }, loanSales: { mortgageShare: { res_1st_fixed30: 0.5 } } });
    expect(holds.decisions?.loanSales.mortgageShare[home]).toBe(0.5);
  });

  it('applies the allowance’s rule each quarter and reckons the allowance on it', () => {
    const cautious = allowance.rules.find((entry) => entry.id === 'cautious');
    if (!cautious) throw new Error('no cautious rule');
    const game = played(13, { modes: { allowance: 'policy' }, allowancePolicy: { rule: 'cautious' } });
    expect(game.decisions?.allowance).toMatchObject({ adverseWeight: cautious.adverseWeight, severelyAdverseWeight: cautious.severelyAdverseWeight });
    // The player's own overlay and weights are kept for the day the area is taken back.
    expect(game.settings.allowance).toEqual({ overlay: 0, adverseWeight: 0, severelyAdverseWeight: 0 });
    const plain = played(13, { modes: { allowance: 'policy' }, allowancePolicy: { rule: 'model' } });
    expect(engine.creditQuality(game).allowance.end).toBeGreaterThan(engine.creditQuality(plain).allowance.end);
    // The overlay moves only in the months the rule is applied.
    const moved = changesOver(game, 48).filter((entry) => entry.control === 'allowance.overlay');
    for (const entry of moved) {
      expect(entry.month % allowance.everyMonths).toBe(0);
      expect(entry).toMatchObject({ area: 'allowance', mode: 'policy' });
      expect(['loansFallingBehind', 'creditEased']).toContain(entry.reason?.code);
    }
  });

  it('watches the loans kept one by one by its rule, and says which grade called for it', () => {
    // A rule that watches from the weakest passing grade: every such loan is then reviewed each quarter.
    const rule = { watchAt: T - 1, secureAt: T, exitAt: T + 1 };
    const game = played(0, { modes: { materialLoans: 'policy' }, materialPolicy: rule }, { seed: 'LARGE-1' });
    const ruled = changesOver(game, 72).filter((entry) => entry.control.startsWith('loan.') && entry.mode !== 'manual');
    expect(ruled.length).toBeGreaterThan(0);
    for (const entry of ruled) {
      expect(entry).toMatchObject({ area: 'materialLoans', mode: 'policy', kind: 'action', unit: 'text', reason: { code: 'loanGrade' } });
      expect(entry.reason?.value ?? -1).toBeGreaterThanOrEqual(rule.watchAt);
    }
    expect(ruled.some((entry) => entry.control === 'loan.watch')).toBe(true);
    // Every loan still on the books whose file carries a grade the rule watches is on the watch list.
    // A department head's rule waits for a criticized grade.
    expect(catalog.policy.material.houseRule.watchAt).toBeGreaterThanOrEqual(T);
    // (A grade given in the month just played is acted on in the next.)
    for (const held of game.bank.loans.material.loans) if (held.rating >= rule.watchAt && held.reviewed < game.meta.monthIndex - 1) expect(held.watch, held.borrower).toBe(true);
    // The same game with the loans in the player's own hands has no such entry, and nothing is watched unasked.
    const byHand = played(0, { modes: { materialLoans: 'manual' } }, { seed: 'LARGE-1' });
    expect(changesOver(byHand, 72).filter((entry) => entry.control.startsWith('loan.'))).toEqual([]);
    expect(byHand.bank.loans.material.loans.some((held) => held.watch)).toBe(false);
  });

  it('checks what a policy is given', () => {
    const game = engine.newGame(setup());
    const refused = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}:${issue.code}`);
    expect(refused({ lendingPolicy: { appetite: 'reckless' } })).toEqual(['lendingPolicy.appetite:unknown']);
    expect(refused({ lendingPolicy: { returnFloor: lending.returnFloor.highest + 0.01 } })).toEqual(['lendingPolicy.returnFloor:outOfRange']);
    expect(refused({ workoutPolicy: { stance: 'ruthless' } })).toEqual(['workoutPolicy.stance:unknown']);
    expect(refused({ workoutPolicy: { disposition: 'raffle' } })).toEqual(['workoutPolicy.disposition:unknown']);
    expect(refused({ materialPolicy: { watchAt: catalog.policy.grades } })).toEqual(['materialPolicy.watchAt:outOfRange']);
    expect(refused({ materialPolicy: { secureAt: 1.5 } })).toEqual(['materialPolicy.secureAt:notWholeNumber']);
    expect(refused({ mortgagePolicy: { holdCap: 1.2 } })).toEqual(['mortgagePolicy.holdCap:outOfRange']);
    expect(refused({ allowancePolicy: { rule: 'hopeful' } })).toEqual(['allowancePolicy.rule:unknown']);
    expect(refused({ modes: { creditAdministration: 'policy', materialLoans: 'policy', mortgageSales: 'delegated', allowance: 'policy' }, workoutPolicy: { stance: 'patient', disposition: null }, materialPolicy: { watchAt: 0, secureAt: null, exitAt: T }, allowancePolicy: { rule: 'cautious' } })).toEqual([]);
    expect(game.settings.materialPolicy).toEqual({ watchAt: 0, secureAt: -1, exitAt: T });
  });

  it('saves its policies and what they carry', () => {
    const game = played(9, { lendingPolicy: { appetite: 'conservative', returnFloor: 0.2 }, mortgagePolicy: { holdCap: 0.1 }, modes: { allowance: 'policy' }, allowancePolicy: { rule: 'cautious' } });
    const opened = engine.load(engine.save(game));
    expect(opened.settings).toEqual(game.settings);
    expect(opened.automation).toEqual(game.automation);
    engine.advance(game, { target: { months: 6 }, stopOn: [] });
    engine.advance(opened, { target: { months: 6 }, stopOn: [] });
    expect(engine.hash(opened)).toBe(engine.hash(game));
  });
});

describe('what a modification program costs', () => {
  const free = createEngine({ ...config, workouts: { ...workoutsConfig, programs: workoutsConfig.programs.map((program) => ({ ...program, cost: 0, induced: 0 })) } }, { checkInvariants: true, assets: fixtureAssets() });
  const run = (with_: typeof engine, months: number) => {
    const game = with_.newGame(setup({ seed: 'WORKOUT-1' }));
    expect(with_.submitDecisions(game, { modes: { creditAdministration: 'manual', loanPricing: 'manual', mortgageSales: 'manual' }, workouts: { program: Object.fromEntries(catalog.loans.flatMap((p, i) => (game.settings.loanOffered[i] ? [[p.id, 'rateReduction']] : []))) } }).issues).toEqual([]);
    let modified = 0;
    let spent = 0;
    for (let month = 0; month < months; month++) {
      with_.advanceMonth(game);
      const { done } = game.bank.loans.workouts;
      modified += done.modified.reduce((sum, value) => sum + value, 0);
      spent += workoutCosts(with_.catalog, game.bank.loans.workouts, game.decisions?.workouts ?? game.settings.workouts)?.oneTime[workoutsConfig.programCostLine] ?? 0;
    }
    return { game, modified, spent };
  };

  it('takes staff time for every loan worked out, and draws in borrowers who would have caught up', () => {
    const costly = run(engine, 60);
    const costless = run(free, 60);
    const program = workoutsConfig.programs.find((entry) => entry.id === 'rateReduction');
    expect(program?.cost ?? 0).toBeGreaterThan(0);
    expect(program?.induced ?? 0).toBeGreaterThan(0);
    // More loans end on modified terms where staying behind is rewarded.
    expect(costly.modified).toBeGreaterThan(costless.modified);
    // The staff time is the program's share of what was modified, in dollars, and nothing where the program costs nothing.
    expect(costless.spent).toBe(0);
    expect(costly.spent).toBeGreaterThan(0);
    expect(costly.spent).toBeCloseTo((costly.modified / 100) * (program?.cost ?? 0), -1);
    expect(costly.game.summaries.at(-1)?.equity ?? 0).toBeLessThan(costless.game.summaries.at(-1)?.equity ?? 0);
    // No program, no cost: a bank that offers none is where it was.
    expect(workoutsConfig.programs.find((entry) => entry.id === 'none')).toMatchObject({ cost: 0, induced: 0 });
  });
});

describe('switching who decides, mid-game (26 §11)', () => {
  type Decided = NonNullable<GameState['decisions']>;
  /**
   * Every setting a month ran with, by the name the change list gives it. Written out here from
   * the decisions themselves, not taken from the engine's own comparison, so that a setting the
   * engine forgot to compare is found.
   */
  const inForce = (decided: Decided): Map<string, number | string | boolean> => {
    const out = new Map<string, number | string | boolean>();
    const K = catalog.terms.length;
    for (const area of DECISION_AREAS) out.set(`mode.${area}`, decided.modes[area]);
    // The rate of a product the bank does not offer is carried at the market's and is nobody's setting; nor is the market's rate on what is raised in Treasury.
    catalog.deposits.forEach((p, i) => (decided.depositOffered[i] && !catalog.depositFunding[i] ? out.set(`depositRate.${p.id}`, decided.depositRates[i] as number) : out));
    catalog.loans.forEach((p, i) => {
      out.set(`loanPricingLevel.${p.id}`, decided.loanPricingLevel[i] as number);
      out.set(`loanStandardsLevel.${p.id}`, decided.loanStandardsLevel[i] as number);
      catalog.terms.forEach((term, k) => out.set(`loanTerm.${p.id}.${term.id}`, decided.loanTerms[i * K + k] as number));
      for (let t = 0; t < T; t++) out.set(`loanTierLimit.${p.id}.${tiersConfig.labels[t] as string}`, decided.loanTierLimits[i * T + t] as number);
      out.set(`workouts.program.${p.id}`, decided.workouts.program[i] as number);
      out.set(`workouts.disposition.${p.id}`, decided.workouts.disposition[i] as number);
      if (catalog.loanSale[i]) out.set(`loanSales.mortgageShare.${p.id}`, decided.loanSales.mortgageShare[i] as number);
    });
    // Deposit pricing beyond the rates: tiers, rates for new money, the special, a relationship rate, exception pricing.
    const terms = decided.depositTerms;
    catalog.deposits.forEach((p, i) => {
      (terms.tierSpreads[i] ?? []).forEach((spread, t) => out.set(`depositTier.${p.id}.${t}`, spread));
      out.set(`depositPromotion.${p.id}`, terms.promoAdd[i] as number);
      if ((terms.promoAdd[i] as number) > 0) out.set(`depositPromotion.${p.id}.months`, terms.promoMonths[i] as number);
    });
    out.set('depositSpecial', terms.special !== null);
    if (terms.special) {
      out.set('depositSpecial.rate', terms.special.rate);
      out.set('depositSpecial.termMonths', terms.special.termMonths);
    }
    out.set('relationshipRate', terms.relationshipBonus);
    out.set('exceptionPricing', terms.exceptionPricing);
    // Fees on accounts, and what is raised in Treasury.
    catalog.config.fees.families.forEach((family, f) => out.set(`feeLevel.${family.id}`, JSON.stringify(decided.feeSchedules[f])));
    for (const [id, setting] of Object.entries(decided.wholesale.certificates)) {
      out.set(`certificates.renew.${id}`, setting.renew);
      out.set(`certificates.termMonths.${id}`, setting.termMonths);
    }
    out.set('publicFunds.bid', decided.wholesale.publicFunds.bid);
    if (decided.wholesale.publicFunds.bid) out.set('publicFunds.spread', decided.wholesale.publicFunds.spread);
    out.set('reciprocal', decided.wholesale.reciprocal);
    out.set('autoInvest', decided.autoInvest !== null);
    if (decided.autoInvest) {
      out.set('autoInvest.targetCashShareOfAssets', decided.autoInvest.targetCashShareOfAssets);
      out.set('autoInvest.class', mixText(engine.catalog, decided.autoInvest.mix));
      out.set('autoInvest.method', decided.autoInvest.method);
      out.set('autoInvest.maturityMonths', decided.autoInvest.maturityMonths);
      if (decided.autoInvest.method === 'ladder') out.set('autoInvest.ladderStepMonths', decided.autoInvest.ladderStepMonths);
      if (decided.autoInvest.method === 'duration') out.set('autoInvest.durationYears', String(decided.autoInvest.durationYears));
      out.set('autoInvest.targetShareOfAssets', decided.autoInvest.targetShareOfAssets);
      out.set('autoInvest.heldToMaturityShare', decided.autoInvest.heldToMaturityShare);
    }
    else out.set('cashTargetShareOfAssets', decided.cashTargetShareOfAssets);
    out.set('minimumCashShareOfDeposits', decided.minimumCashShareOfDeposits);
    // Funding: membership of the Home Loan Bank, the waterfall, what spare cash does and the limits on liquidity.
    out.set('homeLoanBank', decided.homeLoanBank);
    out.set('waterfall.order', decided.waterfall.map((entry) => entry.step).join(', '));
    for (const entry of decided.waterfall) out.set(`waterfall.use.${entry.step}`, entry.use);
    out.set('waterfall.advanceMonths', decided.fundingTerms.advanceMonths);
    out.set('waterfall.brokeredMonths', decided.fundingTerms.brokeredMonths);
    out.set('spareCash', decided.spareCash);
    for (const [limit, value] of Object.entries(decided.liquidityLimits)) out.set(`liquidityLimit.${limit}`, value);
    // The investment policy.
    out.set('investmentLimit.duration', String(decided.investmentLimits.durationYears));
    for (const [sector, value] of Object.entries(decided.investmentLimits.sectors)) out.set(`investmentLimit.sector.${sector}`, value);
    catalog.securities.forEach((c, i) => out.set(`investmentLimit.class.${c.id}`, decided.investmentLimits.allowed[i] === true));
    for (const measure of RATE_RISK_MEASURES) rateRiskConfig.limits.shocks.forEach((shock, i) => out.set(`rateRiskLimit.${measure}.${Math.round(shock * 10_000)}`, decided.rateRiskLimits[measure][i] as number));
    catalog.depositSegments.forEach((segment, s) => {
      out.set(`depositAssumption.lifeYears.${segment.id}`, decided.depositAssumptions.lifeYears[s] as number);
      out.set(`depositAssumption.betaRising.${segment.id}`, decided.depositAssumptions.betaRising[s] as number);
      out.set(`depositAssumption.betaFalling.${segment.id}`, decided.depositAssumptions.betaFalling[s] as number);
    });
    out.set('loanSales.forwardShare', decided.mortgageForwardShare);
    out.set('cblrElected', decided.cblrElected);
    out.set('material.program', decided.material.program);
    out.set('material.houseLimitShare', decided.material.houseLimitShare);
    out.set('material.participate', decided.material.participate);
    out.set('partners.development', decided.partners.development);
    out.set('allowance.overlay', decided.allowance.overlay);
    out.set('allowance.adverseWeight', decided.allowance.adverseWeight);
    out.set('allowance.severelyAdverseWeight', decided.allowance.severelyAdverseWeight);
    // The compliance programs and the Community Reinvestment Act's levels; the cap lending is held to while it is automated.
    for (const [id, level] of Object.entries(decided.compliancePrograms)) out.set(`complianceProgram.${id}`, level);
    for (const [id, level] of Object.entries(decided.communityReinvestment)) out.set(`communityReinvestment.${id}`, level);
    if (decided.growthGate) out.set('growthGate.concentrationCap', decided.growthGate.concentrationCap);
    // Staffing: each function's posture, a hiring freeze and the lenders held.
    STAFF_FUNCTIONS.forEach((id, at) => out.set(`staffing.posture.${id}`, STAFF_POSTURES[decided.staffing.postures[at] ?? 1] ?? 'standard'));
    out.set('staffing.hiringFreeze', decided.staffing.hiringFreeze);
    catalog.families.forEach((family, f) => out.set(`staffing.lenders.${family}`, (decided.staffing.lenders[f] ?? -1) >= 0 ? String(decided.staffing.lenders[f]) : 'rule'));
    BACK_OFFICE_FUNCTIONS.forEach((id, at) => out.set(`backOffice.${id}`, SOURCINGS[decided.backOffice[at] ?? 0] ?? 'outsourced'));
    PLATFORMS.forEach((id, at) => out.set(`technology.tier.${id}`, PLATFORM_TIERS[decided.platformTiers[at] ?? 0] ?? 'basic'));
    technologyConfig.upgrades.forEach((upgrade, at) => out.set(`technology.upgrade.${upgrade.id}`, decided.upgrades[at] === true));
    out.set('headOffice.growth', decided.headOffice);
    // Marketing's settings and the features bought.
    out.set('marketing.mode', decided.marketing.mode);
    out.set('marketing.budget', decided.marketing.budget);
    out.set('marketing.emphasis', decided.marketing.emphasis);
    out.set('marketing.focus', decided.marketing.focus.join(','));
    out.set('marketing.lines', decided.marketing.lines.length);
    catalog.config.fees.features.forEach((feature, i) => out.set(`feature.${feature.id}`, decided.features[i] === true));
    return out;
  };
  /** The settings that differ between two months and have no entry in the later month's change list. */
  const unseen = (before: Decided, after: Decided, changes: readonly ChangeEntry[]): string[] => {
    const listed = new Set(changes.filter((entry) => entry.kind !== 'action').map((entry) => entry.control));
    const was = inForce(before);
    const missing: string[] = [];
    for (const [control, value] of inForce(after)) {
      // What spare cash is invested in has nothing to be compared with in the month investing begins: that month's entry is "autoInvest" itself.
      if (!was.has(control)) continue;
      if (was.get(control) !== value && !listed.has(control)) missing.push(control);
    }
    return missing;
  };
  // Two banks a few years in, so that there are late loans, a pipeline and mortgages for the rules to turn on: one that lends to households and one that keeps large loans one by one.
  // The household lender prices its deposits with every device there is, so that handing the area to a department head has something to put back.
  const consumer = engine.save(played(30, { depositTerms: { tierSpreads: { mmda: [-0.002, 0, 0.003] }, promotions: { savings: { add: 0.005, months: 6 } }, special: { termMonths: 7, rate: 0.045 }, relationshipBonus: 0.001, exceptionPricing: true } }, { seed: 'SWITCH-1', businessModel: 'consumer' }));
  const commercial = engine.save(played(30, undefined, { seed: 'SWITCH-2', businessModel: 'commercial' }));
  const banks = { consumer, commercial };
  const anyBank = fc.constantFrom('consumer' as const, 'commercial' as const);
  const anyModes = fc.dictionary(fc.constantFrom(...DECISION_AREAS), fc.constantFrom(...CONTROL_MODES), { maxKeys: DECISION_AREAS.length });

  it('names every setting the comparison is made on', () => {
    // The check below is only as good as its list: every setting of a month's decisions is in it, or is an order for the one month.
    const game = engine.load(consumer);
    const orders = ['month', 'orders', 'depositOrders', 'advanceOrders', 'hedgeOrders', 'loanActions', 'ruledLoanActions', 'propertyActions', 'poolSales', 'applications', 'partnerActions', 'participationOrders', 'offices', 'ruledDepositOrders', 'ruledHedgeOrders', 'ruledAdvance', 'filings', 'creativeRefresh', 'platformRefresh', 'officeActions', 'headOfficeOrders'];
    // What is offered has its own lines; that rates were held to the cap on a bank short of capital is told by an alert.
    // What a rule of the treasury's did for the one month is told by its actions, with the reason kept beside them; that lending is held to the limits follows from who runs funding.
    // Why the compliance rule raised a program is told by the reason on its line.
    // What Phase 7's rules did beside the settings (a fee policy's cut, the budget's share and a department head's weights, the refreshes and orders they made, whether staffing ran lean and the back office was sourced by preference) is told by the reasons on their lines.
    const added = ['loanOffered', 'depositOffered', 'loanOpens', 'depositRatesCapped', 'ruledJoin', 'ruledFundingReason', 'ruledHedgeReason', 'limitsBind', 'complianceCalls', 'feeCuts', 'marketingShare', 'marketingTilt', 'ruledCreative', 'ruledRefresh', 'ruledTechnology', 'staffingLean', 'backOfficeRuled'];
    const compared = ['modes', 'depositRates', 'depositTerms', 'feeSchedules', 'features', 'wholesale', 'loanPricingLevel', 'loanStandardsLevel', 'loanTerms', 'loanTierLimits', 'workouts', 'loanSales', 'mortgageForwardShare', 'autoInvest', 'cashTargetShareOfAssets', 'minimumCashShareOfDeposits', 'homeLoanBank', 'waterfall', 'fundingTerms', 'spareCash', 'liquidityLimits', 'investmentLimits', 'rateRiskLimits', 'depositAssumptions', 'cblrElected', 'capitalTargets', 'material', 'partners', 'allowance', 'compliancePrograms', 'communityReinvestment', 'growthGate', 'staffing', 'backOffice', 'platformTiers', 'upgrades', 'marketing', 'headOffice'];
    expect(Object.keys(game.decisions ?? {}).sort()).toEqual([...orders, ...added, ...compared].sort());
  });

  it('never changes a setting without an entry in the change list', () => {
    fc.assert(
      fc.property(anyBank, fc.array(anyModes, { minLength: 2, maxLength: 4 }), (bank, switches) => {
        const game = engine.load(banks[bank]);
        for (const modes of switches) {
          const before = game.decisions as Decided;
          expect(engine.submitDecisions(game, { modes }).ok).toBe(true);
          const turn = engine.advanceMonth(game);
          expect(unseen(before, game.decisions as Decided, turn.changes)).toEqual([]);
          // An area whose mode changed says so, and one taken back by hand moves nothing else of its own that month.
          for (const area of DECISION_AREAS) {
            if (before.modes[area] === game.decisions?.modes[area]) continue;
            expect(turn.changes).toContainEqual(expect.objectContaining({ kind: 'mode', control: `mode.${area}` }));
          }
        }
      }),
      { numRuns: 25, seed: 26_11 },
    );
  });

  it('starts an area taken back by hand from what was in force', () => {
    fc.assert(
      fc.property(anyBank, fc.constantFrom('creditAdministration', 'materialLoans', 'mortgageSales', 'allowance', 'loanPricing', 'compliance', 'marketing', 'staffing', 'fees', 'branchNetwork', 'technology') as fc.Arbitrary<(typeof DECISION_AREAS)[number]>, fc.constantFrom('policy', 'delegated') as fc.Arbitrary<'policy' | 'delegated'>, (bank, area, mode) => {
        const game = engine.load(banks[bank]);
        expect(engine.submitDecisions(game, { modes: { [area]: mode } }).ok).toBe(true);
        engine.advance(game, { target: { months: 4 }, stopOn: [] });
        expect(engine.submitDecisions(game, { modes: { [area]: 'manual' } }).ok).toBe(true);
        const turn = engine.advanceMonth(game);
        // Nothing of the area's moves in the month it is taken back but its mode (26 §1: no reset).
        expect(turn.changes.filter((entry) => entry.area === area && entry.kind === 'setting')).toEqual([]);
      }),
      { numRuns: 20, seed: 26_1 },
    );
  });
});
