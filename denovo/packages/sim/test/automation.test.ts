import { bankConfig, cohortsConfig, industryConfig, loanProducts, macroModelConfig, marketDynamicsConfig, playerDefaults, standinConfig, creditConfig, staffingConfig, tiersConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  bandGap,
  bandOf,
  buildIndustryModel, industryCreditParts,
  createEngine,
  createIndustryMonth,
  createIndustryState,
  decideDepositRates,
  decideLoanPricing,
  decisionsView,
  defaultSettings,
  delegationDigest,
  fundingRatio,
  lendingCapacity,
  marketDepositRate,
  marketRatesFromMacro,
  money,
  monthChangeList,
  moveToward,
  NO_AUTOMATION,
  postureWanted,
  premiumWanted,
  stepAutomation,
  type GameState,
  type NewGameSetup,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const config = bankConfig;
const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'POLICY-1', bankName: 'Juniper Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, ...over });
const engine = createEngine(config, { checkInvariants: true });
const { catalog } = engine;
const deposit = (id: string) => catalog.deposits.findIndex((p) => p.id === id);
const loan = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const need = marketDynamicsConfig.deposits.fundingNeed;
const lending = marketDynamicsConfig.loans.fundingNeed;
const house = playerDefaults.fundingBand;
const settingsWith = (change: (settings: ReturnType<typeof defaultSettings>) => void, style: 'handsOn' | 'balanced' | 'chair' = 'balanced') => {
  const settings = defaultSettings(catalog, catalog.deposits.map(() => 0.01), style);
  change(settings);
  return settings;
};

describe('the funding rule', () => {
  it('asks more of deposits and of loans the further loans outgrow funding, up to a limit, and the opposite with funding to spare', () => {
    expect(premiumWanted(need, 0)).toBe(0);
    expect(premiumWanted(need, 0.1)).toBeCloseTo(need.perLoanToDepositGap * 0.1, 12);
    expect(premiumWanted(need, 5)).toBe(need.maxPremium);
    expect(premiumWanted(need, -5)).toBe(-need.maxPremium);
    expect(postureWanted(lending, 0.1)).toBeCloseTo(lending.perLoanToDepositGap * 0.1, 12);
    expect(postureWanted(lending, 5)).toBe(lending.maxPosture);
    expect(postureWanted(lending, -5)).toBe(-lending.maxPosture);
    // Part of the way each month, never past where it is going.
    expect(moveToward(0, 0.004, 0.25)).toBeCloseTo(0.001, 12);
    fc.assert(
      fc.property(fc.double({ min: -2, max: 2, noNaN: true }), fc.double({ min: -2, max: 2, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (from, wanted, speed) => {
        const next = moveToward(from, wanted, speed);
        expect(next).toBeGreaterThanOrEqual(Math.min(from, wanted) - 1e-12);
        expect(next).toBeLessThanOrEqual(Math.max(from, wanted) + 1e-12);
      }),
    );
  });

  it('counts a ratio from the edge of its band, and nothing inside it or before there is one', () => {
    const band = { low: 0.6, high: 0.85 };
    expect(bandGap(0.95, band)).toBeCloseTo(0.1, 12);
    expect(bandGap(0.4, band)).toBeCloseTo(-0.2, 12);
    expect([bandGap(0.6, band), bandGap(0.7, band), bandGap(0.85, band), bandGap(null, band)]).toEqual([0, 0, 0, 0]);
  });

  it('is the rule the other banks follow: a bank whose loans outgrow its deposits moves by the same steps', () => {
    const model = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture(), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }));
    const banks = createIndustryState(model, rates);
    const month = createIndustryMonth(model);
    // Alder's loans grow by a fifth of its deposits against where it started.
    const L = model.sheet.count;
    const deposits = model.sheet.deposits.reduce((sum, entry) => sum + (banks.sheet[entry.line] as number), 0);
    const book = model.books[0] as (typeof model.books)[number];
    banks.sheet[book.line] = (banks.sheet[book.line] as number) + 0.2 * deposits;
    expect(L).toBeGreaterThan(0);
    month.decide(banks, rates, { deposits: need, loans: lending });
    expect(banks.depositPremium[0]).toBeCloseTo(moveToward(0, premiumWanted(need, 0.2), need.adjustmentPerMonth), 9);
    expect(banks.loanPosture[0]).toBeCloseTo(moveToward(0, postureWanted(lending, 0.2), lending.adjustmentPerMonth), 6);
    month.decide(banks, rates, { deposits: need, loans: lending });
    expect(banks.loanPosture[0]).toBeCloseTo(moveToward(moveToward(0, postureWanted(lending, 0.2), lending.adjustmentPerMonth), postureWanted(lending, 0.2), lending.adjustmentPerMonth), 6);
  });
});

describe('automated pricing', () => {
  it('steers by the player’s band in Policy and the house band when Delegated, and has nothing to add to an area run by hand', () => {
    const policy = settingsWith((settings) => (settings.fundingBand = { low: 0.3, high: 0.5 }));
    expect(policy.modes).toMatchObject({ depositPricing: 'policy', loanPricing: 'policy' });
    expect(bandOf(catalog, 'policy', policy)).toEqual({ low: 0.3, high: 0.5 });
    expect(bandOf(catalog, 'delegated', policy)).toEqual(house);
    // Loans at 70% of funding: over the player's band, inside the house's.
    const stepped = stepAutomation(catalog, policy, NO_AUTOMATION, 0.7);
    expect(stepped.depositPremium).toBeCloseTo(need.adjustmentPerMonth * premiumWanted(need, 0.2), 12);
    expect(stepped.loanPosture).toBeCloseTo(lending.adjustmentPerMonth * postureWanted(lending, 0.2), 12);
    const chair = settingsWith((settings) => (settings.fundingBand = { low: 0.3, high: 0.5 }), 'chair');
    expect(stepAutomation(catalog, chair, NO_AUTOMATION, 0.7)).toMatchObject({ depositPremium: 0, loanPosture: 0 });
    expect(stepAutomation(catalog, chair, NO_AUTOMATION, 0.2).loanPosture).toBeLessThan(0);
    // Month after month it closes on what the gap calls for, and never passes it.
    let at = { ...NO_AUTOMATION };
    for (let i = 0; i < 40; i++) at = stepAutomation(catalog, policy, at, 0.7);
    expect(at.depositPremium).toBeCloseTo(premiumWanted(need, 0.2), 6);
    expect(at.loanPosture).toBeCloseTo(postureWanted(lending, 0.2), 4);
    expect(at.loanPosture).toBeLessThanOrEqual(postureWanted(lending, 0.2));
    // Back inside the band it eases to nothing; taken back by hand it is dropped at once.
    expect(Math.abs(stepAutomation(catalog, policy, at, 0.4).depositPremium)).toBeLessThan(Math.abs(at.depositPremium));
    const byHand = settingsWith(() => undefined, 'handsOn');
    expect(stepAutomation(catalog, byHand, at, 0.7)).toEqual({ depositPremium: 0, loanPosture: 0, standards: [], tierSqueeze: [], floorMoves: [], mortgageTrigger: 0, allowanceOverlay: 0, standardsHeld: [], feeCuts: [], marketingCut: 0, marketingTilt: [], staffingLean: 0 });
    expect(stepAutomation(catalog, policy, NO_AUTOMATION, null)).toMatchObject({ depositPremium: 0, loanPosture: 0 });
  });

  it('pays the market, the player’s offset and what funding calls for, within the cap, except on what the player set by hand', () => {
    const savings = deposit('savings');
    const market = marketDepositRate(catalog, rates, savings);
    const settings = settingsWith((made) => {
      made.depositOffsetVsMarket = 0.002;
      made.depositRates[savings] = 0.0123;
    });
    expect(decideDepositRates(catalog, 'policy', settings, rates, null, 0.003)[savings]).toBeCloseTo(market + 0.002 + 0.003, 12);
    expect(decideDepositRates(catalog, 'delegated', settings, rates, null, -0.003)[savings]).toBeCloseTo(market - 0.003, 12);
    expect(decideDepositRates(catalog, 'manual', settings, rates, null, 0.003)[savings]).toBe(0.0123);
    expect(decideDepositRates(catalog, 'policy', settings, rates, null, 1)[savings]).toBe(playerDefaults.maxDepositRate);
    expect(decideDepositRates(catalog, 'policy', settings, rates, null, -1)[savings]).toBe(0);
    expect(decideDepositRates(catalog, 'policy', settings, rates, null, 0.003)[catalog.deposits.findIndex((p) => p.type === 'nib')]).toBe(0);
    settings.takenOver.deposits[savings] = true;
    expect(decideDepositRates(catalog, 'policy', settings, rates, null, 0.003)[savings]).toBe(0.0123);
    expect(decideDepositRates(catalog, 'policy', settings, rates, null, 0.003)[deposit('mmda')]).toBeCloseTo(marketDepositRate(catalog, rates, deposit('mmda')) + 0.005, 12);
  });

  it('moves loan pricing to the level nearest what funding calls for, no further than allowed', () => {
    const ci = loan('ci_term');
    const levels = tiersConfig.pricingLevels.map((level) => level.dispersions);
    const settings = settingsWith((made) => (made.loanPricingLevel[ci] = 3));
    const at = (posture: number, mode: 'manual' | 'policy' | 'delegated' = 'policy') => decideLoanPricing(catalog, mode, settings, posture)[ci];
    expect(at(0)).toBe(3);
    // Half-way to the next level, it moves.
    expect(at(((levels[3] as number) - (levels[2] as number)) / 2 - 0.01)).toBe(3);
    expect(at(((levels[3] as number) - (levels[2] as number)) / 2 + 0.01)).toBe(4);
    expect(at(lending.maxPosture)).toBe(5);
    // One level down at most by the house's moves, two up.
    expect(playerDefaults.loanPricingMoves).toEqual({ down: 1, up: 2 });
    expect(at(-lending.maxPosture)).toBe(2);
    settings.loanPricingMoves = { down: 2, up: 0 };
    expect([at(-lending.maxPosture), at(lending.maxPosture)]).toEqual([1, 3]);
    // A department head starts from the house level whatever the player had set, with the house's moves.
    settings.loanPricingLevel[ci] = 5;
    expect([at(0), at(-lending.maxPosture), at(0, 'delegated'), at(lending.maxPosture, 'delegated'), at(lending.maxPosture, 'manual')]).toEqual([5, 3, 3, 5, 5]);
    settings.takenOver.loans[ci] = true;
    expect(at(-lending.maxPosture)).toBe(5);
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), fc.double({ min: -3, max: 3, noNaN: true }), fc.integer({ min: 0, max: 4 }), fc.integer({ min: 0, max: 4 }), (base, posture, down, up) => {
        const made = settingsWith((s) => {
          s.loanPricingLevel[ci] = base;
          s.loanPricingMoves = { down, up };
        });
        const level = decideLoanPricing(catalog, 'policy', made, posture)[ci] as number;
        expect(level).toBeGreaterThanOrEqual(Math.max(1, base - down));
        expect(level).toBeLessThanOrEqual(Math.min(5, base + up));
        // Dearer funding never prices loans cheaper.
        expect(decideLoanPricing(catalog, 'policy', made, posture + 0.5)[ci] as number).toBeGreaterThanOrEqual(level);
      }),
    );
  });
});

describe('a game priced by policy', () => {
  const played = (months: number, change?: (game: GameState) => void, over: Partial<NewGameSetup> = {}) => {
    const game = engine.newGame(setup(over));
    // Games of pricing alone, which their de novo plan's band on growth would hold (2026-12-08: Phase 6 stage 4; the band has its tests in enforcement.test.ts).
    game.plan = null;
    // These are games of the funding rule alone: the policy asks no floor on what a loan returns and sells no mortgage for want of funding (both have their own tests, in policies.test.ts).
    engine.submitDecisions(game, { lendingPolicy: { returnFloor: 0 }, mortgagePolicy: { sellWhenFundingShort: false } });
    change?.(game);
    if (months > 0) engine.advance(game, { target: { months }, stopOn: [] });
    return game;
  };
  const last = (game: GameState) => game.summaries.at(-1);

  it('measures loans against deposits and capital', () => {
    const game = engine.newGame(setup());
    // A new bank has its capital and no loans.
    expect(fundingRatio(catalog, game.bank)).toBe(0);
    engine.advance(game, { target: { months: 12 }, stopOn: [] });
    const summary = last(game);
    expect(fundingRatio(catalog, game.bank)).toBeCloseTo((summary?.loans ?? 0) / ((summary?.deposits ?? 0) + (summary?.equity ?? 0)), 9);
  });

  it('with funding to spare pays less for deposits and prices loans to win, and says so in the digest with what it expects', () => {
    const game = played(0);
    const first = engine.advanceMonth(game);
    // The first month has nothing to compare with; the next one moves.
    expect(first.changes.filter((entry) => entry.kind === 'setting')).toEqual([]);
    expect(game.automation.depositPremium).toBeCloseTo(-need.maxPremium * need.adjustmentPerMonth, 12);
    engine.advance(game, { target: { months: 5 }, stopOn: [] });
    const savings = deposit('savings');
    expect(game.decisions?.depositRates[savings]).toBeCloseTo(marketDepositRate(catalog, rates, savings) + game.automation.depositPremium, 12);
    expect(game.automation.depositPremium).toBeLessThan(-0.003);
    expect(game.decisions?.loanPricingLevel).toEqual(catalog.loans.map(() => 2));
    // The player's own level is where the policy starts from, and stays as set.
    expect(game.settings.loanPricingLevel).toEqual(catalog.loans.map(() => 3));

    const second = played(2);
    const digest = delegationDigest(second);
    const ratio = digest.find((entry) => entry.control === 'depositRate.savings')?.reason?.ratio as number;
    expect(digest.find((entry) => entry.control === 'depositRate.savings')).toMatchObject({ area: 'depositPricing', mode: 'policy', unit: 'rate', reason: { code: 'fundingAmple', low: house.low, high: house.high }, effect: { kind: 'annualInterestCost' } });
    expect(ratio).toBeGreaterThanOrEqual(0);
    expect(ratio).toBeLessThan(house.low);
    // Less paid on what the product holds: a year's interest on the balance at the difference in rates.
    const entry = digest.find((made) => made.control === 'depositRate.savings');
    expect(entry?.effect?.amount).toBeLessThan(0);
    // Loan pricing moved in the bank's first month, which has nothing to be compared with. A bank given the band later shows the move.
    const later = played(3, (made) => engine.submitDecisions(made, { fundingBand: { low: 0, high: 2 } }));
    expect(later.decisions?.loanPricingLevel).toEqual(catalog.loans.map(() => 3));
    engine.submitDecisions(later, { fundingBand: house });
    engine.advanceMonth(later);
    const seen = monthChangeList(later).filter((made) => made.control.startsWith('loanPricingLevel.'));
    expect(seen).toHaveLength(catalog.loans.length);
    for (const made of seen) {
      expect(made).toMatchObject({ area: 'loanPricing', mode: 'policy', from: 3, to: 2, unit: 'level', reason: { code: 'fundingAmple' }, effect: { kind: 'newLendingShare' } });
      // One level cheaper wins more lending: e to the sensitivity times the dispersions given up.
      expect(made.effect?.amount).toBeCloseTo(Math.exp(standinConfig.loans.priceSensitivity * 0.253) - 1, 9);
    }
  });

  it('with loans outgrowing its funding pays up for deposits and prices loans dearer, and lends less than a bank that does not', () => {
    // A band the bank is over from the start of its second year.
    const tight = (game: GameState) => engine.submitDecisions(game, { fundingBand: { low: 0.05, high: 0.1 } });
    const game = played(24, tight);
    expect(fundingRatio(catalog, game.bank)).toBeGreaterThan(0.1);
    expect(game.automation.depositPremium).toBeGreaterThan(0);
    expect(game.automation.loanPosture).toBeGreaterThan(0);
    const mmda = deposit('mmda');
    expect(game.decisions?.depositRates[mmda]).toBeGreaterThan(marketDepositRate(catalog, rates, mmda));
    expect(Math.max(...(game.decisions?.loanPricingLevel ?? []))).toBeGreaterThan(3);
    const byHand = played(24, undefined, { style: 'handsOn' });
    expect(last(game)?.loans ?? 0).toBeLessThan(last(byHand)?.loans ?? 0);
    expect(last(game)?.deposits ?? 0).toBeGreaterThan(last(byHand)?.deposits ?? 0);
    // Somewhere on the way the digest said why.
    const reasons = new Set<string>();
    const watched = played(0, tight);
    for (let i = 0; i < 24; i++) for (const entry of engine.advanceMonth(watched).changes) if (entry.reason) reasons.add(`${entry.area}:${entry.reason.code}`);
    expect([...reasons].sort()).toEqual(expect.arrayContaining(['depositPricing:fundingShort', 'loanPricing:fundingShort']));
    // The decision screen shows the same pricing the month then uses.
    const view = decisionsView(catalog, game);
    expect(view.funding).toMatchObject({ band: { low: 0.05, high: 0.1 }, depositBand: { low: 0.05, high: 0.1 }, house: { band: house }, maxDepositPremium: need.maxPremium, maxLoanPosture: lending.maxPosture });
    expect(view.funding.ratio).toBeCloseTo(fundingRatio(catalog, game.bank) as number, 12);
    engine.advanceMonth(game);
    expect(game.automation).toMatchObject({ depositPremium: view.funding.depositPremium, loanPosture: view.funding.loanPosture });
    expect(game.decisions?.depositRates[mmda]).toBeCloseTo(view.deposits[mmda]?.rate as number, 12);
    expect(game.decisions?.loanPricingLevel).toEqual(view.loans.map((product) => product.decidedLevel));
  });

  it('lets the player take one product over, and hands it back when the area’s mode is set', () => {
    const game = played(6);
    const savings = deposit('savings');
    const ci = loan('ci_term');
    expect(game.decisions?.loanPricingLevel[ci]).toBe(2);
    // Taken over, a loan product starts from the level last decided for it; a deposit product from the rate last paid.
    const paid = game.decisions?.depositRates[savings] as number;
    expect(engine.submitDecisions(game, { takeOver: { deposits: { savings: true }, loans: { ci_term: true } } }).ok).toBe(true);
    expect(game.settings.takenOver.deposits[savings]).toBe(true);
    expect(game.settings.loanPricingLevel[ci]).toBe(2);
    expect(game.settings.depositRates[savings]).toBe(paid);
    engine.submitDecisions(game, { depositRates: { savings: 0.04 }, loanPricingLevel: { ci_term: 5 } });
    const turn = engine.advanceMonth(game);
    expect(game.decisions?.depositRates[savings]).toBe(0.04);
    expect(game.decisions?.loanPricingLevel[ci]).toBe(5);
    // Its changes are the player's own, and the other products are still the policy's.
    expect(turn.changes.find((entry) => entry.control === 'depositRate.savings')).toEqual({ month: 6, area: 'depositPricing', mode: 'manual', kind: 'setting', control: 'depositRate.savings', from: paid, to: 0.04, unit: 'rate' });
    expect(turn.changes.find((entry) => entry.control === 'loanPricingLevel.ci_term')).toMatchObject({ mode: 'manual', from: 2, to: 5 });
    expect(game.decisions?.loanPricingLevel[loan('auto_direct')]).toBe(2);
    const view = decisionsView(catalog, game);
    expect(view.deposits[savings]).toMatchObject({ takenOver: true, rate: 0.04 });
    expect(view.loans[ci]).toMatchObject({ takenOver: true, pricingLevel: 5, decidedLevel: 5 });
    expect(view.loans[loan('auto_direct')]).toMatchObject({ takenOver: false, pricingLevel: 3, decidedLevel: 2 });
    // Handed back one at a time, or all at once by setting the area's mode.
    engine.submitDecisions(game, { takeOver: { deposits: { savings: false } } });
    expect(game.settings.takenOver.deposits[savings]).toBe(false);
    engine.submitDecisions(game, { modes: { loanPricing: 'policy' } });
    expect(game.settings.takenOver.loans).toEqual(catalog.loans.map(() => false));
    // Nothing to take over in an area run by hand, or on an account that pays no interest.
    engine.submitDecisions(game, { modes: { depositPricing: 'manual' } });
    expect(engine.submitDecisions(game, { takeOver: { deposits: { savings: true } } }).issues).toEqual([{ control: 'takeOver.deposits.savings', code: 'notAllowed' }]);
    expect(engine.submitDecisions(game, { takeOver: { loans: { yachts: true } } }).issues).toEqual([{ control: 'takeOver.loans.yachts', code: 'unknown' }]);
    const nib = catalog.deposits.find((p) => p.type === 'nib')?.id ?? '';
    engine.submitDecisions(game, { modes: { depositPricing: 'policy' } });
    expect(engine.submitDecisions(game, { takeOver: { deposits: { [nib]: true } } }).issues).toEqual([{ control: `takeOver.deposits.${nib}`, code: 'notAllowed' }]);
  });

  it('starts a switch to Manual from what was last decided, so nothing moves', () => {
    const game = played(6);
    expect(game.decisions?.loanPricingLevel).toEqual(catalog.loans.map(() => 2));
    engine.submitDecisions(game, { modes: { loanPricing: 'manual', depositPricing: 'manual' } });
    expect(game.settings.loanPricingLevel).toEqual(catalog.loans.map(() => 2));
    const turn = engine.advanceMonth(game);
    // In the two areas taken by hand, the modes are all that changed (the securities policy may still invest the month's spare cash).
    expect(turn.changes.filter((entry) => entry.area === 'depositPricing' || entry.area === 'loanPricing').map((entry) => entry.control).sort()).toEqual(['mode.depositPricing', 'mode.loanPricing']);
    expect(game.automation).toMatchObject({ depositPremium: 0, loanPosture: 0, standards: [], floorMoves: [] });
    // A level set in the same patch is the player's choice.
    const other = played(6);
    engine.submitDecisions(other, { modes: { loanPricing: 'manual' }, loanPricingLevel: { ci_term: 4 } });
    expect(other.settings.loanPricingLevel[loan('ci_term')]).toBe(4);
    expect(other.settings.loanPricingLevel[loan('auto_direct')]).toBe(2);
  });

  it('lends no more than it has the money for, turning the rest away', () => {
    // By hand: loans priced to win and nothing paid on deposits, in a large county. More borrowers than a new bank's cash, lines and securities cover.
    // With lenders enough to close them all, so that money is what runs short.
    const closes = Object.fromEntries(Object.keys(staffingConfig.lenders.closesPerMonth).map((family) => [family, 1e9])) as typeof staffingConfig.lenders.closesPerMonth;
    const engine = createEngine({ ...config, staffing: { ...staffingConfig, lenders: { ...staffingConfig.lenders, closesPerMonth: closes } } }, { checkInvariants: true });
    const game = engine.newGame(setup({ style: 'handsOn', countyDeposits: 12_000_000_000 }));
    const priced = engine.submitDecisions(game, {
      loanPricingLevel: Object.fromEntries(catalog.loans.filter((_, i) => game.settings.loanOffered[i]).map((p) => [p.id, 1])),
      loanStandardsLevel: Object.fromEntries(catalog.loans.filter((_, i) => game.settings.loanOffered[i]).map((p) => [p.id, 1])),
      depositRates: Object.fromEntries(catalog.deposits.filter((p, i) => p.type !== 'nib' && game.settings.depositOffered[i]).map((p) => [p.id, 0])),
    });
    expect(priced.ok).toBe(true);
    const kinds = new Set<string>();
    let turnedAway = 0;
    for (let i = 0; i < 36; i++) {
      const minimum = Math.round((last(game)?.deposits ?? 0) * game.settings.minimumCashShareOfDeposits);
      const room = lendingCapacity(catalog, game.bank, game.rates, minimum);
      const before = last(game)?.loans ?? 0;
      const turn = engine.advanceMonth(game);
      for (const alert of turn.alerts) {
        kinds.add(alert.kind);
        if (alert.kind === 'loansTurnedAway') {
          turnedAway += alert.amount ?? 0;
          expect(alert).toMatchObject({ severity: 'amber', month: i });
          expect(alert.amount).toBeGreaterThan(0);
          // What it did lend is about what it had room for when the month opened, give or take the month's deposits.
          expect((turn.summary.loans - before) / 100).toBeLessThan(room / 100 + (turn.summary.deposits - (game.summaries.at(-2)?.deposits ?? 0)) / 100 + 1);
        }
      }
      expect(turn.summary.cash).toBeGreaterThanOrEqual(0);
    }
    expect(game.status).toBe('active');
    expect(turnedAway).toBeGreaterThan(0);
    expect(kinds.has('liquidityFailure')).toBe(false);
    // A bank with room lends all it is asked for.
    const calm = played(12, undefined, { style: 'handsOn' });
    expect(lendingCapacity(catalog, calm.bank, calm.rates, 0)).toBeGreaterThan(0);
    expect(calm.alerts.some((alert) => alert.kind === 'loansTurnedAway')).toBe(false);
  });

  it('checks the band and the moves a policy is given', () => {
    const game = engine.newGame(setup());
    expect(engine.submitDecisions(game, { fundingBand: { low: 0.7, high: 0.9 }, loanPricingMoves: { down: 0, up: 1 } }).ok).toBe(true);
    expect(game.settings).toMatchObject({ fundingBand: { low: 0.7, high: 0.9 }, loanPricingMoves: { down: 0, up: 1 } });
    expect(engine.submitDecisions(game, { fundingBand: { high: 0.5 } }).issues).toEqual([{ control: 'fundingBand', code: 'outOfRange', min: 0.7, max: 0.5 }]);
    expect(engine.submitDecisions(game, { fundingBand: { low: -0.1 } }).issues).toMatchObject([{ control: 'fundingBand.low', code: 'outOfRange' }]);
    expect(engine.submitDecisions(game, { loanPricingMoves: { up: 1.5 } }).issues).toMatchObject([{ control: 'loanPricingMoves.up', code: 'notWholeNumber' }]);
    expect(engine.submitDecisions(game, { loanPricingMoves: { down: 9 } }).issues).toMatchObject([{ control: 'loanPricingMoves.down', code: 'outOfRange', max: 4 }]);
    expect(game.settings).toMatchObject({ fundingBand: { low: 0.7, high: 0.9 }, loanPricingMoves: { down: 0, up: 1 } });
  });

  it('saves where automated pricing stands', () => {
    const game = played(9, (made) => engine.submitDecisions(made, { fundingBand: { low: 0.1, high: 0.2 }, takeOver: { loans: { ci_term: true } } }));
    expect(game.automation.loanPosture).not.toBe(0);
    const opened = engine.load(engine.save(game));
    expect(opened.automation).toEqual(game.automation);
    expect(opened.settings).toMatchObject({ fundingBand: { low: 0.1, high: 0.2 }, takenOver: { loans: catalog.loans.map((p) => p.id === 'ci_term') } });
    engine.advance(game, { target: { months: 6 }, stopOn: [] });
    engine.advance(opened, { target: { months: 6 }, stopOn: [] });
    expect(engine.hash(opened)).toBe(engine.hash(game));
    const broken = structuredClone(game);
    broken.settings.fundingBand = { low: 0.9, high: 0.2 };
    expect(() => engine.load(engine.save(broken))).toThrow(/prices by policy/);
  });
});

describe('a bank in the county markets, priced by policy', () => {
  // Markets of pricing alone: the fixture's larger bank sits just under $10 billion, where the other banks slow their growth (2026-12-09: Phase 6 stage 7), which would leave the bank run by hand more of its counties' money.
  const among = createEngine({ ...config, thresholds: { ...config.thresholds, thresholds: config.thresholds.thresholds.map((threshold) => ({ ...threshold, bunching: null })) } }, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
  const founded: NewGameSetup = { seed: 'POLICY-2', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) };
  const run = (style: 'handsOn' | 'balanced' | 'chair') => {
    const game = among.newGame({ ...founded, style });
    // Games of pricing alone, which their de novo plan's band on growth would hold (2026-12-08: Phase 6 stage 4).
    game.plan = null;
    // The Chair's marketing is run by policy, as the Balanced style runs it: a department head also moves spend between what it markets (2026-12-12: Phase 7 stage 9), which this test of pricing leaves out.
    if (style === 'chair') among.submitDecisions(game, { modes: { marketing: 'policy' } });
    // Three loan offices in large counties at once: far more borrowers than a new bank can fund.
    among.submitDecisions(game, { offices: [{ county: 0, kind: 'lpo' }, { county: 2, kind: 'lpo' }, { county: 2, kind: 'lpo' }] });
    const alerts = new Set<string>();
    let turnedAway = 0;
    for (let i = 0; i < 36 && game.status === 'active'; i++) {
      for (const alert of among.advanceMonth(game).alerts) {
        alerts.add(alert.kind);
        if (alert.kind === 'loansTurnedAway') turnedAway += alert.amount ?? 0;
      }
    }
    return { game, alerts, turnedAway };
  };

  it('keeps lending within what the bank can fund where a bank run by hand at the same settings runs short', () => {
    const { game: byHand, alerts: handAlerts, turnedAway: handTurnedAway } = run('handsOn');
    const { game: byPolicy, turnedAway: policyTurnedAway } = run('balanced');
    const { game: delegated } = run('chair');
    // No bank lends money it does not have: left alone it borrows all it can and turns the rest of its borrowers away, and stays open.
    expect([byHand.status, byPolicy.status, delegated.status]).toEqual(['active', 'active', 'active']);
    expect([...handAlerts]).toEqual(expect.arrayContaining(['borrowedFunds', 'loansTurnedAway']));
    expect(byHand.summaries.every((summary) => summary.cash >= 0)).toBe(true);
    const ratio = (game: GameState) => fundingRatio(among.catalog, game.bank) as number;
    // The policy prices loans up and pays up for deposits instead: it turns away far fewer borrowers it has approved, gathers more deposits while it is short of them and ends with loans near its band.
    // (2026-12-11, Phase 7 stage 3: the money its customers bring funds more of the bank run by hand's loans, so it turns fewer away than it did; the policy still turns away three fifths as many or fewer.)
    expect(policyTurnedAway).toBeLessThan(handTurnedAway * 0.65);
    expect(ratio(byHand)).toBeGreaterThan(ratio(byPolicy));
    expect(ratio(byPolicy)).toBeLessThan(house.high + 0.15);
    // It pays up from where its posture puts it, the middle bank of its counties (Phase 5 stage 10), which in these three counties pays well under what most of the money there is paid: so it is not the larger of the two in deposits, as it was while a policy priced off the rate the money is paid.
    expect(byPolicy.automation.depositPremium).toBeGreaterThan(0);
    const range = byPolicy.franchise?.surveyRange.time;
    expect(range?.median ?? 1).toBeLessThan((byPolicy.franchise?.survey.time ?? 0) - 0.005);
    const certificate = among.catalog.deposits.findIndex((p) => p.id === 'cd_12m');
    expect(byPolicy.decisions?.depositRates[certificate] ?? 1).toBeLessThan(byHand.decisions?.depositRates[certificate] ?? 0);
    expect(Math.max(...(byPolicy.decisions?.loanPricingLevel ?? []))).toBeGreaterThan(3);
    // A department head with the house band does as the policy does at its defaults.
    // Only a department head keeps a record of the credit tiers it gives up for want of capacity, and it has given up none.
    expect(delegated.automation.tierSqueeze).toEqual(among.catalog.families.map(() => 0));
    // Only a fee policy keeps a record of how far it has cut fees (none here), where a department head keeps the house's preset and none (2026-12-12: Phase 7 stage 9).
    expect(among.hash({ ...delegated, settings: byPolicy.settings, decisions: byPolicy.decisions, changes: byPolicy.changes, automation: { ...delegated.automation, tierSqueeze: [], feeCuts: byPolicy.automation.feeCuts } })).toBe(among.hash(byPolicy));
  });
});
