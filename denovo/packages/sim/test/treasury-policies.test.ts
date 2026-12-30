/**
 * Policy and Delegated modes for what Phase 5 added (26_automation_and_delegation.md §1, §2):
 * the posture deposits are priced at, the funding rule and the board's limits on liquidity, the
 * securities rule held to the investment policy, the rule for interest-rate risk, and the forward
 * sale of mortgages. Each rule is tested on its own arithmetic, then in a game.
 */
import { bankConfig, DECISION_AREAS, HEDGED_ITEMS, policiesConfig, RATE_RISK_MEASURES, type FundingStep } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  assembleDecisions,
  buildCatalog,
  buySecurities,
  capitalize,
  createEngine,
  createPlayerBank,
  decideForwardShare,
  decisionsView,
  defaultSettings,
  fundingCalls,
  fundingSignals,
  gamePositions,
  hedgeCall,
  houseInvestmentLimits,
  houseWaterfall,
  lendingWithinLimits,
  liquidityMeasures,
  marketRatesFromMacro,
  mixWithinPolicy,
  money,
  newIssueDuration,
  NO_AUTOMATION,
  NO_FUNDING_CALLS,
  NO_HEDGE_CALL,
  ORDINARY_STANDING,
  plannedPurchases,
  postureShift,
  publicFundsBidding,
  rateAtPosition,
  rateRiskStanding,
  SAVE_VERSION,
  securitiesCost,
  survivalShortfall,
  surveyedDepositRate,
  swapEffects,
  totalAssets,
  withHedgeOrders,
  type ChangeEntry,
  type DecisionPatch,
  type FundingSignals,
  type GameState,
  type InvestRule,
  type LiquidityMeasures,
  type NewGameSetup,
  type RateRiskSignals,
  type Shocked,
} from '../src/index';
import { COSTLY } from './costly-config';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const $ = money.fromDollars;
const catalog = buildCatalog(bankConfig);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const founded: NewGameSetup = { seed: 'TREASURY-1', bankName: 'Alder Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) };
/** A game whose rates never move, and one in three counties among four banks. */
const frozen = createEngine(bankConfig, { checkInvariants: true });
/** A bank that burns its cash, and so borrows overnight. */
const costly = createEngine(COSTLY, { checkInvariants: true });
const among = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
const inCounties: NewGameSetup = { ...founded, countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000 };
const product = (id: string) => catalog.deposits.findIndex((p) => p.id === id);
const security = (id: string) => catalog.securities.findIndex((c) => c.id === id);
const kind = (id: string) => (catalog.depositKinds as readonly string[]).indexOf(id);
const refused = (engine: typeof frozen, game: GameState, patch: DecisionPatch): string[] => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);
const played = (engine: typeof frozen, setup: NewGameSetup, months: number, patch?: DecisionPatch): GameState => {
  const game = engine.newGame(setup);
  if (patch) expect(refused(engine, game, patch)).toEqual([]);
  if (months > 0) engine.advance(game, { target: { months }, stopOn: [] });
  return game;
};
/** Plays on, month by month, keeping every month's change list and alerts. */
const follow = (engine: typeof frozen, game: GameState, months: number) => {
  const changes: ChangeEntry[] = [];
  const alerts: GameState['alerts'] = [];
  for (let m = 0; m < months && game.status === 'active'; m++) {
    const turn = engine.advanceMonth(game);
    changes.push(...turn.changes);
    alerts.push(...turn.alerts);
  }
  return { changes, alerts };
};
const settingsWith = (change: (settings: ReturnType<typeof defaultSettings>) => void, style: 'handsOn' | 'balanced' | 'chair' = 'balanced') => {
  const settings = defaultSettings(catalog, catalog.deposits.map(() => 0.01), style);
  change(settings);
  return settings;
};

describe('who decides the treasury', () => {
  it('has interest-rate risk as an area of its own in every style, by policy in the Balanced one', () => {
    expect(DECISION_AREAS).toContain('rateRisk');
    expect(bankConfig.player.styles.handsOn.rateRisk).toBe('manual');
    expect(bankConfig.player.styles.balanced.rateRisk).toBe('policy');
    expect(bankConfig.player.styles.chair.rateRisk).toBe('delegated');
    const game = frozen.newGame({ ...founded, rates });
    expect(game.settings.modes.rateRisk).toBe('policy');
    expect(refused(frozen, game, { modes: { rateRisk: 'delegated' } })).toEqual([]);
    frozen.advanceMonth(game);
    frozen.advanceMonth(game);
    expect(refused(frozen, game, { modes: { rateRisk: 'manual' } })).toEqual([]);
    expect(frozen.advanceMonth(game).changes).toContainEqual(expect.objectContaining({ kind: 'mode', area: 'rateRisk', control: 'mode.rateRisk', from: 'delegated', to: 'manual' }));
  });

  it('checks a change to a policy of the treasury before it is kept, and keeps it in a save', () => {
    const game = frozen.newGame({ ...founded, rates });
    expect(refused(frozen, game, { depositPolicy: { posture: { savings: 'lavish' } } })).toEqual(['depositPolicy.posture.savings: unknown']);
    expect(refused(frozen, game, { depositPolicy: { posture: { nib: 'top' } } })).toEqual(['depositPolicy.posture.nib: notAllowed']);
    expect(refused(frozen, game, { depositPolicy: { maxRate: { savings: 0.5 } } })).toEqual(['depositPolicy.maxRate.savings: outOfRange']);
    expect(refused(frozen, game, { depositPolicy: { maxRate: { brokered_cd: 0.03 } } })).toEqual(['depositPolicy.maxRate.brokered_cd: notAllowed']);
    expect(refused(frozen, game, { fundingPolicy: { joinHomeLoanBank: 'yes' as never } })).toEqual(['fundingPolicy.joinHomeLoanBank: unknown']);
    expect(refused(frozen, game, { fundingPolicy: { sellTheBank: true } as never })).toEqual(['fundingPolicy.sellTheBank: unknown']);
    expect(refused(frozen, game, { rateRiskPolicy: { hedgeBand: { low: 0.6, high: 0.4 } } })).toEqual(['rateRiskPolicy.hedgeBand: outOfRange']);
    expect(refused(frozen, game, { rateRiskPolicy: { swapMonths: 6 } })).toEqual(['rateRiskPolicy.swapMonths: outOfRange']);
    expect(refused(frozen, game, { securitiesPolicy: { heldToMaturityShare: 1.2 } })).toEqual(['securitiesPolicy.heldToMaturityShare: outOfRange']);
    // Nothing of a refused patch is kept.
    expect(game.settings.depositPolicy.posture).toEqual(catalog.depositKinds.map(() => catalog.policy.posture));
    const patch: DecisionPatch = {
      depositPolicy: { posture: { savings: 'top', time: 'above' }, maxRate: { savings: 0.03 }, newMoneyOnly: true },
      fundingPolicy: { joinHomeLoanBank: false, bidForPublicFunds: true },
      rateRiskPolicy: { hedgeBand: { low: 0.1, high: 0.5 }, swapMonths: 60 },
      securitiesPolicy: { targetShareOfAssets: 0.3, heldToMaturityShare: 0.25 },
    };
    expect(refused(frozen, game, patch)).toEqual([]);
    frozen.advance(game, { target: { months: 3 }, stopOn: [] });
    const reopened = frozen.load(frozen.save(game));
    expect(SAVE_VERSION).toBe(121); // 2026-12-29, what the desk put off of its fee for the pieces it kept, there only where it put some off. No account is new. 120 was, the same day, item 155: what a syndications desk paid on out of its fee, there only where it paid some. No account is new. 119 was, 2026-12-27, the pieces before Stage 36’s acceptance: the renewals of a business’s own agreement, there only once one is signed. No account is new. 118 was, 2026-12-26, the rest of Stage 34: the other banks’ businesses, interest missed at the desks, the allowance of owned companies. No account is new. 117 was its four repairs.
    expect(frozen.hash(reopened)).toBe(frozen.hash(game));
    expect(reopened.settings.depositPolicy).toEqual(game.settings.depositPolicy);
    expect(reopened.settings).toMatchObject({ fundingPolicy: { joinHomeLoanBank: false, useNetwork: policiesConfig.funding.house.useNetwork, bidForPublicFunds: true }, rateRiskPolicy: { hedgeBand: { low: 0.1, high: 0.5 }, swapMonths: 60 }, securitiesPolicy: { targetShareOfAssets: 0.3, heldToMaturityShare: 0.25 } });
    const view = decisionsView(catalog, reopened).policies;
    expect(view.depositPricing).toMatchObject({ posture: { savings: 'top', time: 'above', mmda: 'middle' }, newMoneyOnly: true, maxRate: { savings: 0.03 } });
    expect(view.rateRisk).toMatchObject({ rule: { hedgeBand: { low: 0.1, high: 0.5 }, swapMonths: 60 }, inForce: { swapMonths: 60 }, everyMonths: policiesConfig.rateRisk.everyMonths });
    frozen.advanceMonth(game);
    frozen.advanceMonth(reopened);
    expect(frozen.hash(reopened)).toBe(frozen.hash(game));
  });
});

describe('the posture a policy prices deposits at', () => {
  const range = { p10: 0.01, median: 0.02, p90: 0.05 };
  const survey = { nib: 0, ib_transaction: 0.012, savings: 0.026, mmda: 0.026, time: 0.04 };
  const ranges = { ib_transaction: { p10: 0.002, median: 0.006, p90: 0.02 }, savings: range, mmda: range, time: { p10: 0.025, median: 0.035, p90: 0.045 } };
  const savings = product('savings');
  const certificate = product('cd_12m');

  it('is a place in the market’s range: its low end, the middle bank, its high end, and in proportion between them', () => {
    expect(rateAtPosition(range, 0)).toBe(0.01);
    expect(rateAtPosition(range, 0.5)).toBe(0.02);
    expect(rateAtPosition(range, 1)).toBe(0.05);
    expect(rateAtPosition(range, 0.25)).toBeCloseTo(0.015, 12);
    expect(rateAtPosition(range, 0.75)).toBeCloseTo(0.035, 12);
    expect(rateAtPosition(range, 7)).toBe(0.05);
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.03, noNaN: true }), fc.double({ min: 0, max: 0.03, noNaN: true }), fc.double({ min: 0, max: 0.03, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (low, more, most, a, b) => {
        const spread = { p10: low, median: low + more, p90: low + more + most };
        // A higher posture never pays less, and no posture pays outside the range.
        expect(rateAtPosition(spread, Math.max(a, b))).toBeGreaterThanOrEqual(rateAtPosition(spread, Math.min(a, b)) - 1e-15);
        expect(rateAtPosition(spread, a)).toBeGreaterThanOrEqual(spread.p10 - 1e-15);
        expect(rateAtPosition(spread, a)).toBeLessThanOrEqual(spread.p90 + 1e-15);
      }),
    );
    // What a posture adds to the survey's own figure, which counts every bank by its balances; nothing where there is no range.
    expect(postureShift(range, 0.026, 0.5)).toBeCloseTo(-0.006, 12);
    expect(postureShift(undefined, 0.026, 0.5)).toBe(0);
    expect(postureShift(range, undefined, 1)).toBe(0);
  });

  it('prices each kind of account at its posture, plus the offset and what funding adds, and no higher than the policy’s most', () => {
    const postures = policiesConfig.depositPricing.postures;
    const at = (id: string) => postures.findIndex((entry) => entry.id === id);
    const decide = (settings: ReturnType<typeof defaultSettings>, premium = 0, spread: typeof ranges | null = ranges) => assembleDecisions(catalog, settings, rates, 0, survey, { ...NO_AUTOMATION, depositPremium: premium }, [], true, { surveyRange: spread }).depositRates;
    const house = settingsWith(() => undefined);
    const base = (i: number) => surveyedDepositRate(catalog, rates, i, survey);
    // A bank opens at the middle bank's rate: under the survey's figure here, where most of the money is paid more than the middle bank pays.
    expect(postures[catalog.policy.posture]?.id).toBe('middle');
    expect(decide(house)[savings]).toBeCloseTo(0.02, 12);
    expect(decide(house)[certificate]).toBeCloseTo(base(certificate) + (0.035 - 0.04), 12);
    // Without a range (a bank in no county market) it prices off the market's rate, as it always did.
    expect(decide(house, 0, null)[savings]).toBeCloseTo(base(savings), 12);
    const top = settingsWith((settings) => {
      settings.depositPolicy.posture[kind('savings')] = at('top');
      settings.depositPolicy.posture[kind('time')] = at('bottom');
      settings.depositOffsetVsMarket = 0.001;
    });
    expect(decide(top, 0.002)[savings]).toBeCloseTo(0.05 + 0.001 + 0.002, 12);
    expect(decide(top, 0.002)[certificate]).toBeCloseTo(base(certificate) + (0.025 - 0.04) + 0.001 + 0.002, 12);
    // The most the policy pays on a product holds whatever the posture and the premium ask.
    const capped = settingsWith((settings) => {
      settings.depositPolicy.posture[kind('savings')] = at('top');
      settings.depositPolicy.maxRate[savings] = 0.03;
    });
    expect(decide(capped, 0.004)[savings]).toBe(0.03);
    // A department head prices at the house's posture, with no cap but the highest rate there is; a bank run by hand at its own rates.
    const delegated = settingsWith((settings) => {
      settings.depositPolicy.posture[kind('savings')] = at('top');
      settings.depositPolicy.maxRate[savings] = 0.001;
    }, 'chair');
    expect(decide(delegated)[savings]).toBeCloseTo(0.02, 12);
    expect(decide(settingsWith(() => undefined, 'handsOn'))[savings]).toBe(0.01);
  });

  it('pays for funding on new money alone where that is the policy’s way', () => {
    const decide = (settings: ReturnType<typeof defaultSettings>, premium: number) => assembleDecisions(catalog, settings, rates, 0, survey, { ...NO_AUTOMATION, depositPremium: premium }, [], true, { surveyRange: ranges });
    const plain = decide(settingsWith(() => undefined), 0.004);
    const fresh = decide(settingsWith((settings) => (settings.depositPolicy.newMoneyOnly = true)), 0.004);
    // On every balance: the premium is in the rate, and no new money is paid more.
    expect(plain.depositRates[savings]).toBeCloseTo(0.024, 12);
    expect(plain.depositTerms.promoAdd[savings]).toBe(0);
    // On new money alone: the rate stands where the posture puts it, and new money is paid the premium over it for the months the policy says.
    expect(fresh.depositRates[savings]).toBeCloseTo(0.02, 12);
    expect(fresh.depositTerms.promoAdd[savings]).toBeCloseTo(0.004, 12);
    expect(fresh.depositTerms.promoMonths[savings]).toBe(policiesConfig.depositPricing.newMoney.months);
    // A certificate is new money whenever it is sold: its rate carries the premium either way. Checking that pays nothing has no rate to add to.
    expect(fresh.depositRates[certificate]).toBeCloseTo(plain.depositRates[certificate] as number, 12);
    expect(fresh.depositTerms.promoAdd[certificate]).toBe(0);
    expect(fresh.depositTerms.promoAdd[product('dda_consumer')]).toBe(0);
    // Funding to spare lowers the rate itself: a cut cannot be for new money alone.
    const ample = decide(settingsWith((settings) => (settings.depositPolicy.newMoneyOnly = true)), -0.003);
    expect(ample.depositRates[savings]).toBeCloseTo(0.017, 12);
    expect(ample.depositTerms.promoAdd[savings]).toBe(0);
    // The premium is paid on new money no further than a promotion may go.
    const far = decide(settingsWith((settings) => (settings.depositPolicy.newMoneyOnly = true)), 0.5);
    expect(far.depositTerms.promoAdd[savings]).toBe(bankConfig.depositBehavior.promotion.mostAdd);
  });

  it('prices a bank in the county markets at the middle bank of its counties, and higher at a higher posture', () => {
    const game = played(among, inCounties, 12);
    const view = decisionsView(catalog, game).policies.depositPricing;
    const market = view.market.savings;
    expect(market).toBeDefined();
    expect(market?.atPosture).toBe(market?.median);
    // Each posture's rate is there for the screen to set beside the survey: its ends at the lowest and the highest tenth, the middle bank between.
    expect(market?.byPosture.length).toBe(view.postures.length);
    expect(market?.byPosture[0]).toBe(market?.p10);
    expect(market?.byPosture[view.postures.findIndex((entry) => entry.id === 'middle')]).toBe(market?.median);
    expect(market?.byPosture.at(-1)).toBe(market?.p90);
    const paid = (state: GameState) => state.decisions?.depositRates[savings] ?? 0;
    const before = paid(game);
    // The same month played at the top of the market: savings are paid what the highest tenth of the banks there pay, less what was paid at the middle.
    const higher = among.load(among.save(game));
    expect(refused(among, higher, { depositPolicy: { posture: { savings: 'top' } } })).toEqual([]);
    among.advanceMonth(game);
    among.advanceMonth(higher);
    const spread = higher.franchise?.surveyRange.savings;
    expect(spread).toBeDefined();
    expect(paid(higher) - paid(game)).toBeGreaterThan(0);
    expect(paid(higher)).toBeGreaterThan(before);
    expect(decisionsView(catalog, higher).policies.depositPricing.posture.savings).toBe('top');
  });
});

describe('the funding rule', () => {
  const order = houseWaterfall(catalog);
  const plan = { order, brokeredMonths: bankConfig.liquidity.waterfall.brokeredMonths, lot: 100_000 };
  const rule = { joinHomeLoanBank: true, useNetwork: true, bidForPublicFunds: false };
  const quiet: FundingSignals = { liquidityRatio: 0.4, liquidityFloor: 0.15, liquidShort: 0, liquidShortOnceDue: 0, survivalDays: 360, survivalLimit: 90, survivalShort: 0, concentration: 0.1, concentrationLimit: 0.25, borrowedOvernight: 0, member: false, lenderOpen: true, networkOpen: true, inNetwork: false, advanceRoom: 0, certificateRoom: $(5_000_000), wholesaleRoom: Number.POSITIVE_INFINITY };

  it('does nothing while the bank is inside its limits and has not had to borrow', () => {
    expect(fundingCalls(rule, quiet, plan)).toEqual({ ...NO_FUNDING_CALLS, certificateMonths: expect.any(Number) });
    expect(fundingCalls(rule, quiet, plan).why).toBeNull();
  });

  it('joins the Home Loan Bank once the bank has had to borrow overnight, where the rule and its capital allow', () => {
    const borrowed = { ...quiet, borrowedOvernight: $(2_000_000) };
    expect(fundingCalls(rule, borrowed, plan)).toMatchObject({ join: true, why: 'borrowed', advance: 0, certificates: 0 });
    expect(fundingCalls({ ...rule, joinHomeLoanBank: false }, borrowed, plan).join).toBe(false);
    expect(fundingCalls(rule, { ...borrowed, member: true }, plan).join).toBe(false);
    expect(fundingCalls(rule, { ...borrowed, lenderOpen: false }, plan).join).toBe(false);
  });

  it('sells certificates for the days the board asks the bank to survive, for longer than those days, and uses the network', () => {
    const short = { ...quiet, survivalDays: 40, survivalShort: $(1_234_567) };
    const calls = fundingCalls(rule, short, plan);
    // In whole lots of $1,000, rounded up; and for a term that does not come due inside the 90 days.
    expect(calls).toMatchObject({ certificates: $(1_235_000), network: true, join: true, advance: 0, why: 'survivalDays' });
    expect(calls.certificates % plan.lot).toBe(0);
    expect(calls.certificateMonths).toBe(4);
    expect(fundingCalls(rule, { ...short, survivalLimit: 360 }, plan).certificateMonths).toBe(13);
    // No further than the limits on brokered and wholesale funding, and the market, leave room for.
    expect(fundingCalls(rule, { ...short, certificateRoom: $(750_500) }, plan).certificates).toBe($(750_000));
    // An advance adds nothing to the days survived: none is taken for them, even by a member.
    expect(fundingCalls(rule, { ...short, member: true, advanceRoom: $(9_000_000) }, plan).advance).toBe(0);
    // A bank that does not turn to brokers sells none; one already in the network, or that a network will not take, joins none.
    const noBrokers = order.map((entry) => ({ ...entry, use: entry.step !== 'brokered' && entry.use }));
    expect(fundingCalls(rule, short, { ...plan, order: noBrokers }).certificates).toBe(0);
    expect(fundingCalls(rule, { ...short, inNetwork: true }, plan).network).toBe(false);
    expect(fundingCalls(rule, { ...short, networkOpen: false }, plan).network).toBe(false);
    expect(fundingCalls({ ...rule, useNetwork: false }, short, plan).network).toBe(false);
    // The network is also what answers deposits crowded into a few large accounts.
    expect(fundingCalls(rule, { ...quiet, concentration: 0.4 }, plan)).toMatchObject({ network: true, why: 'concentration', certificates: 0 });
  });

  it('raises money for a term to bring liquid assets back to the least the board allows, from the step the bank turns to first', () => {
    // Liquid assets $1.7M under 15% of assets: $2.0M raised and kept brings them back, since the balance sheet grows with it.
    const short = { ...quiet, liquidityRatio: 0.13, liquidShort: $(1_700_000) };
    const needed = $(2_000_000);
    // Not a member: certificates.
    expect(fundingCalls(rule, short, plan)).toMatchObject({ advance: 0, certificates: needed, why: 'liquidity' });
    // A member whose waterfall turns to an advance before brokers: the advance, as far as the lender goes, then certificates.
    const member = { ...short, member: true, advanceRoom: $(1_250_000) };
    expect(fundingCalls(rule, member, plan)).toMatchObject({ advance: $(1_250_000), certificates: $(750_000) });
    const brokersFirst = [...order].sort((a, b) => (a.step === 'brokered' ? -1 : b.step === 'brokered' ? 1 : 0));
    expect(fundingCalls(rule, member, { ...plan, order: brokersFirst })).toMatchObject({ advance: 0, certificates: needed });
    // What it still needs of its certificates as they come due is sold again: the shortfall is reckoned with them paid out.
    expect(fundingCalls(rule, { ...quiet, liquidShortOnceDue: $(850_000) }, plan)).toMatchObject({ certificates: $(1_000_000), why: 'liquidity' });
  });

  it('spends one allowance for wholesale funding, whichever steps raise it and in whichever order', () => {
    const brokersFirst = [...order].sort((a, b) => (a.step === 'brokered' ? -1 : b.step === 'brokered' ? 1 : 0));
    // $1M of room under the board's limit, and $2M wanted, which either source could raise: $1M in all, not $1M from each.
    const short = { ...quiet, member: true, liquidShort: $(1_700_000), advanceRoom: $(5_000_000), certificateRoom: $(5_000_000), wholesaleRoom: $(1_000_000) };
    expect(fundingCalls(rule, short, plan)).toMatchObject({ advance: $(1_000_000), certificates: 0 });
    expect(fundingCalls(rule, short, { ...plan, order: brokersFirst })).toMatchObject({ advance: 0, certificates: $(1_000_000) });
    // The review's bank: $19.25M of its $80M of liabilities is wholesale, so $1M more is 25%. With $1M from each it stood at 25.91%.
    for (const steps of [order, brokersFirst]) {
      const calls = fundingCalls(rule, short, { ...plan, order: steps }), raised = calls.advance + calls.certificates;
      expect(($(19_250_000) + raised) / ($(80_000_000) + raised)).toBe(0.25);
    }
    // Certificates for the days of survival spend of it first; what is left goes to the term steps, each within its own limit.
    expect(fundingCalls(rule, { ...short, survivalShort: $(600_000) }, plan)).toMatchObject({ advance: $(400_000), certificates: $(600_000) });
    expect(fundingCalls(rule, { ...short, advanceRoom: $(300_000) }, plan)).toMatchObject({ advance: $(300_000), certificates: $(700_000) });
    const dollars = fc.integer({ min: 0, max: 20_000_000 }).map($);
    fc.assert(
      fc.property(fc.record({ survivalShort: dollars, liquidShort: dollars, advanceRoom: dollars, certificateRoom: dollars, owed: dollars, liabilities: dollars, cap: fc.integer({ min: 0, max: 60 }), member: fc.boolean(), brokers: fc.boolean(), lot: fc.constantFrom(1, 100_000, 12_345_600) }), (x) => {
        const wholesale = Math.min(x.owed, x.liabilities), cap = x.cap / 100;
        const signals = { ...quiet, ...x, wholesaleRoom: Math.max(0, (cap * x.liabilities - wholesale) / (1 - cap)) };
        const calls = fundingCalls(rule, signals, { ...plan, order: x.brokers ? brokersFirst : order, lot: x.lot });
        const raised = calls.advance + calls.certificates;
        // Whole lots of each, within its own limit; and the share of wholesale funding no further over the board's limit than it stood, to the cent.
        for (const [amount, most] of [[calls.advance, x.advanceRoom], [calls.certificates, x.certificateRoom]] as const) {
          expect(amount % x.lot).toBe(0);
          expect(amount).toBeLessThanOrEqual(most);
        }
        if (raised > 0) expect(wholesale + raised).toBeLessThanOrEqual(cap * (x.liabilities + raised) + 1);
      }),
    );
  });

  it('keeps a bank whose two term steps both turn on the limit inside it', () => {
    // A member two years on. The board then asks for more liquid assets, and allows a little more wholesale funding than there is.
    const game = frozen.newGame({ ...founded, rates });
    expect(refused(frozen, game, { homeLoanBank: true })).toEqual([]);
    frozen.advance(game, { target: { months: 24 }, stopOn: [] });
    const measured = () => liquidityMeasures(catalog, game.bank, rates, ORDINARY_STANDING, order);
    const { wholesaleFunding, liabilities, liquidityRatio } = measured();
    const room = $(1_000_000), cap = (wholesaleFunding + room) / (liabilities + room);
    Object.assign(game.settings.liquidityLimits, { liquidity: (liquidityRatio ?? 0) + 0.1, wholesale: cap, brokered: 1 });
    const signals = fundingSignals(catalog, game);
    expect(signals.member).toBe(true);
    expect(signals.advanceRoom).toBeGreaterThan(room);
    expect(signals.certificateRoom).toBeGreaterThan(room);
    expect(signals.wholesaleRoom).toBeCloseTo(room, 0);
    const calls = fundingCalls(rule, signals, plan);
    const raised = calls.advance + calls.certificates;
    expect(raised).toBeGreaterThan(room - 2 * plan.lot);
    expect((wholesaleFunding + raised) / (liabilities + raised)).toBeLessThanOrEqual(cap);
  });

  it('bids for public funds while loans stand over the band, stops under it, and otherwise goes on as it was', () => {
    const band = { low: 0.6, high: 0.85 };
    expect(publicFundsBidding(false, 0.9, band)).toBe(true);
    expect(publicFundsBidding(true, 0.5, band)).toBe(false);
    expect(publicFundsBidding(true, 0.7, band)).toBe(true);
    expect(publicFundsBidding(false, 0.7, band)).toBe(false);
    expect(publicFundsBidding(true, null, band)).toBe(true);
  });

  it('holds lending to the least liquid assets and the most wholesale funding the board allows', () => {
    const measures = (over: Partial<LiquidityMeasures>): LiquidityMeasures => ({ ...liquidityMeasures(catalog, played(frozen, { ...founded, rates }, 1).bank, rates, ORDINARY_STANDING, order), ...over });
    const limits = { liquidity: 0.15, loansToDeposits: 1, wholesale: 0.25, brokered: 0.15, survivalDays: 90, concentration: 0.25 };
    const sound = { totalAssets: $(100_000_000), liquidAssets: $(40_000_000), liabilities: $(80_000_000), wholesaleFunding: $(4_000_000), mixJudged: true };
    // Inside every limit with room to spare: all the bank has and could borrow.
    expect(lendingWithinLimits(measures(sound), limits, $(6_000_000), $(3_000_000))).toEqual({ capacity: $(9_000_000), held: null });
    // No further than leaves liquid assets at the floor. $2M over it, and $6M of its own to lend: $2M, whatever it could borrow. (Until the review of
    // Phase 9 this held $5M as right, the $3M it could borrow on top: but it lends its own cash first, and would have ended at $12M of $100M.)
    expect(lendingWithinLimits(measures({ ...sound, liquidAssets: $(17_000_000) }), limits, $(6_000_000), $(3_000_000))).toEqual({ capacity: $(2_000_000), held: 'liquidity' });
    // Borrowing to lend adds to assets: with $6M of its own lent, $15.3M is 15% of $102M, so $2M of the $3M it could borrow.
    expect(lendingWithinLimits(measures({ ...sound, liquidAssets: $(21_300_000) }), limits, $(6_000_000), $(3_000_000))).toEqual({ capacity: $(8_000_000), held: 'liquidity' });
    // With no floor nothing is kept back for it.
    expect(lendingWithinLimits(measures({ ...sound, liquidAssets: $(6_000_000) }), { ...limits, liquidity: 0 }, $(6_000_000), $(3_000_000))).toEqual({ capacity: $(9_000_000), held: null });
    // Under the floor: nothing, until it is back.
    expect(lendingWithinLimits(measures({ ...sound, liquidAssets: $(14_000_000) }), limits, $(6_000_000), $(3_000_000))).toEqual({ capacity: 0, held: 'liquidity' });
    // On borrowed money no further than the most wholesale funding: (4 + x) / (80 + x) = 25% at x = 21.33.
    expect(lendingWithinLimits(measures(sound), limits, $(6_000_000), $(30_000_000)).capacity).toBe(Math.floor($(6_000_000) + ($(20_000_000) - $(4_000_000)) / 0.75));
    expect(lendingWithinLimits(measures(sound), limits, $(6_000_000), $(30_000_000)).held).toBe('wholesale');
    // A bank whose deposits are no more than its equity is not held to the mix of its funding.
    expect(lendingWithinLimits(measures({ ...sound, mixJudged: false }), limits, $(6_000_000), $(30_000_000))).toEqual({ capacity: $(36_000_000), held: null });
    // Cash short of the operating minimum is made up out of what is borrowed before any is lent.
    expect(lendingWithinLimits(measures(sound), limits, -$(1_000_000), $(3_000_000))).toEqual({ capacity: $(2_000_000), held: null });
    // And counts against the most wholesale funding as what is lent does: of the $21.33M it may borrow, $1M is not lent.
    expect(lendingWithinLimits(measures(sound), limits, -$(1_000_000), $(30_000_000))).toEqual({ capacity: Math.floor(($(20_000_000) - $(4_000_000)) / 0.75 - $(1_000_000)), held: 'wholesale' });
  });

  it('leaves liquid assets at or over the floor once what may be lent is lent, and stops no sooner than a limit makes it', () => {
    /** What a bank of $100M may lend, and where it stands once it has: its own cash paid out first, then what it borrows. */
    const lend = (x: { liquid: number; liabilities: number; wholesale: number; cash: number; borrowed: number; floor: number; cap: number }) => {
      const mix = { totalAssets: $(100_000_000), liquidAssets: x.liquid, liabilities: x.liabilities, wholesaleFunding: x.wholesale, mixJudged: true };
      const { capacity, held } = lendingWithinLimits(mix, { liquidity: x.floor, wholesale: x.cap }, x.cash, x.borrowed);
      const over = (lent: number) => {
        const own = Math.min(x.cash, lent), drawn = lent - own;
        // Cents over the floor, and under the most wholesale funding: a cent or two of either is the arithmetic's.
        return { floor: x.liquid - own - x.floor * (mix.totalAssets + drawn), cap: drawn > 0 ? x.cap * (x.liabilities + drawn) - (x.wholesale + drawn) : 0 };
      };
      return { capacity, held, over };
    };
    const base = { liquid: $(21_300_000), liabilities: $(80_000_000), wholesale: $(4_000_000), cash: $(6_000_000), borrowed: $(30_000_000), floor: 0.15 };
    // The floor binds; then, with $40M liquid, the cap on wholesale funding does: each is met exactly.
    const floored = lend({ ...base, cap: 0.25 }), capped = lend({ ...base, liquid: $(40_000_000), cap: 0.1 });
    expect([floored.capacity, floored.held, Math.round(floored.over(floored.capacity).floor)]).toEqual([$(8_000_000), 'liquidity', 0]);
    expect([capped.held, Math.round(capped.over(capped.capacity).cap)]).toEqual(['wholesale', 0]);
    expect(capped.over(capped.capacity).floor).toBeGreaterThan(0);
    const dollars = (most: number) => fc.integer({ min: 0, max: most }).map($);
    fc.assert(
      fc.property(fc.record({ liquid: dollars(60_000_000), liabilities: dollars(95_000_000), wholesale: dollars(40_000_000), cash: dollars(40_000_000), borrowed: dollars(40_000_000), floor: fc.integer({ min: 0, max: 60 }).map((n) => n / 100), cap: fc.integer({ min: 0, max: 100 }).map((n) => n / 100) }), (x) => {
        const { capacity, over } = lend({ ...x, wholesale: Math.min(x.wholesale, x.liabilities) });
        const after = over(capacity);
        if (capacity > 0) {
          expect(after.floor).toBeGreaterThan(-1);
          expect(after.cap).toBeGreaterThan(-1);
        }
        // It is all the bank has and could borrow, or ten dollars more would pass a limit.
        const more = over(capacity + $(10));
        if (capacity + $(10) <= x.cash + x.borrowed) expect(Math.min(more.floor, more.cap)).toBeLessThan(0);
      }),
    );
  });

  it('reckons what the bank would be short over the days it is to survive', () => {
    const measures = { stressOutflows: [$(10_000_000), $(4_000_000), $(2_000_000)], stressSources: $(12_000_000), stressSlow: $(3_000_000) } as unknown as LiquidityMeasures;
    // Ten days: a third of the first month's $10M, met out of the $9M that can be had in time.
    expect(survivalShortfall(measures, 10)).toBe(0);
    // Thirty days: $10M against $9M in time.
    expect(survivalShortfall(measures, 30)).toBe($(1_000_000));
    // Sixty days: $14M against all $12M; seventy-five: half of the third month's $2M more.
    expect(survivalShortfall(measures, 60)).toBe($(2_000_000));
    expect(survivalShortfall(measures, 75)).toBe($(3_000_000));
    expect(survivalShortfall({ ...measures, stressSources: $(50_000_000) } as LiquidityMeasures, 90)).toBe(0);
  });

  it('asks for an early shortfall however many days the bank is to survive', () => {
    // $10M leaves in the first month, $0.5M in each of the next two; $12M to draw on, $3M of it not in the first month: $1M short at day 30, and none at day 90.
    const early = { stressOutflows: [$(10_000_000), $(500_000), $(500_000)], stressSources: $(12_000_000), stressSlow: $(3_000_000) };
    for (const days of [30, 31, 45, 60, 90]) expect(survivalShortfall(early, days)).toBe($(1_000_000));
    // It lasts 27 days, and is short of a target of any more: part of a day counts as a day, as in the days it lasts.
    expect(survivalShortfall(early, 27)).toBe(0);
    expect(survivalShortfall(early, 27.5)).toBe(survivalShortfall(early, 28));
    expect(survivalShortfall(early, 28)).toBe(Math.ceil(($(10_000_000) * 28) / 30 - $(9_000_000)));
  });

  it('never asks for less over more days, asks for nothing exactly where the bank lasts them, and for enough to last them', () => {
    // A bank as it stands after two years, with its waterfall, with none of it and with the discount window alone.
    const bank = played(frozen, { ...founded, rates }, 24).bank;
    const house = houseWaterfall(catalog);
    const lasts = [house, house.map((entry) => ({ ...entry, use: false })), house.map((entry) => ({ ...entry, use: entry.step === 'discountWindow' }))].map((steps) => {
      const measures = liquidityMeasures(catalog, bank, rates, ORDINARY_STANDING, steps);
      for (let days = 1; days <= 360; days++) expect(survivalShortfall(measures, days) === 0).toBe(measures.survivalDays >= days);
      return measures.survivalDays;
    });
    expect(Math.min(...lasts)).toBeLessThan(360);
    const cents = fc.integer({ min: 0, max: $(50_000_000) });
    fc.assert(
      fc.property(fc.array(cents, { minLength: 12, maxLength: 12 }), cents, fc.double({ min: 0, max: 1, noNaN: true }), fc.integer({ min: 1, max: 360 }), fc.integer({ min: 1, max: 360 }), (stressOutflows, stressSources, share, one, other) => {
        const run = { stressOutflows, stressSources, stressSlow: Math.floor(stressSources * share) };
        const [fewer, more] = [Math.min(one, other), Math.max(one, other)];
        const short = survivalShortfall(run, more);
        expect(survivalShortfall(run, fewer)).toBeLessThanOrEqual(short);
        // With what it was short in hand, and a cent for the rounding, it lasts them.
        expect(survivalShortfall({ ...run, stressSources: stressSources + short + 1 }, more)).toBe(0);
        // And a dollar less than that is not enough.
        if (short > 100) expect(survivalShortfall({ ...run, stressSources: stressSources + short - 100 }, more)).toBeGreaterThan(0);
      }),
    );
  });

  it('has a department head apply to the Home Loan Bank the month after the bank first borrows overnight, join once it is granted, and say why', () => {
    const game = costly.newGame({ ...founded, rates, style: 'chair' });
    let applied: ChangeEntry[] = [];
    let borrowedBefore = false;
    for (let m = 0; m < 48 && applied.length === 0; m++) {
      const owed = game.bank.borrowed;
      const turn = costly.advanceMonth(game);
      applied = turn.changes.filter((entry) => entry.control === 'homeLoanBank' || entry.control === 'application.applied.homeLoanBank' || entry.control === 'funding.joinedHomeLoanBank');
      if (applied.length > 0) borrowedBefore = owed > 0;
      // Until it has borrowed it stays out.
      else expect(game.bank.borrowings.member).toBe(false);
    }
    expect(borrowedBefore).toBe(true);
    expect(applied.map((entry) => [entry.control, entry.area, entry.mode, entry.kind, entry.reason?.code])).toEqual([
      ['homeLoanBank', 'funding', 'delegated', 'setting', 'borrowedOvernight'],
      ['application.applied.homeLoanBank', 'funding', 'delegated', 'action', 'borrowedOvernight'],
    ]);
    expect(applied[0]?.reason?.value).toBeGreaterThan(0);
    expect(game.bank.borrowings.member).toBe(false);
    // The Home Loan Bank decides in its months; the bank joins in the month it is granted, the department head's doing.
    const months = bankConfig.applications.kinds.homeLoanBank.months;
    const turns = Array.from({ length: months }, () => costly.advanceMonth(game));
    const joined = turns[months - 1]?.changes.filter((entry) => entry.control === 'application.granted.homeLoanBank' || entry.control === 'funding.joinedHomeLoanBank') ?? [];
    expect(joined.map((entry) => [entry.control, entry.mode, entry.kind, entry.reason?.code])).toEqual([
      ['application.granted.homeLoanBank', 'manual', 'action', undefined],
      ['funding.joinedHomeLoanBank', 'delegated', 'action', 'borrowedOvernight'],
    ]);
    expect(game.bank.borrowings.member).toBe(true);
    // The setting follows: a member stays one when funding is taken back by hand, and nothing of funding moves that month but its mode.
    expect(game.settings.homeLoanBank).toBe(true);
    expect(refused(costly, game, { modes: { funding: 'manual' } })).toEqual([]);
    expect(costly.advanceMonth(game).changes.filter((entry) => entry.area === 'funding' && entry.kind === 'setting')).toEqual([]);
    expect(game.decisions?.homeLoanBank).toBe(true);
    // A bank whose rule says not to join stays out, however much it borrows; and one run by hand is left to its owner.
    const out = played(costly, { ...founded, rates }, 48, { fundingPolicy: { joinHomeLoanBank: false } });
    expect(out.bank.borrowings.member).toBe(false);
    expect(out.summaries.some((summary) => summary.borrowed > 0)).toBe(true);
    expect(played(costly, { ...founded, rates, style: 'handsOn' }, 48).bank.borrowings.member).toBe(false);
  });

  it('raises money and turns borrowers away to keep the liquid assets the board asks for, where a bank run by hand only hears of it', () => {
    // Two and a half years in, the board asks for more liquid assets than the bank has. (At two years it has 60.6%, and the rule now lends no further than
    // keeps it there: until the review of Phase 9 it lent the bank under the limit first, which is where this test began. See the test after this one.)
    const start = played(frozen, { ...founded, rates }, 30);
    expect(frozen.funding(start).limits.find((limit) => limit.id === 'liquidity')?.value).toBeLessThan(0.6);
    // A game of the funding rule, which its de novo plan's band on wholesale funding would hold (2026-12-08: Phase 6 stage 4; the band is tested in enforcement.test.ts).
    start.plan = null;
    const ask: DecisionPatch = { liquidityLimits: { liquidity: 0.6 } };
    const byPolicy = frozen.load(frozen.save(start));
    const byHand = frozen.load(frozen.save(start));
    expect(refused(frozen, byPolicy, ask)).toEqual([]);
    expect(refused(frozen, byHand, { ...ask, modes: { funding: 'manual' } })).toEqual([]);
    const ruled = follow(frozen, byPolicy, 12);
    const hand = follow(frozen, byHand, 12);
    // Both are told in the same month that the bank is outside the limit; by hand it stays outside, and the rule brings it back inside (while it waits two months for the Home Loan Bank to grant its membership, it may slip out once more: 2026-12-09, Phase 6 stage 6).
    const told = (run: typeof ruled) => run.alerts.filter((alert) => alert.kind === 'liquidityLimitBreached' && alert.limit === 'liquidity');
    expect(told(hand)).toHaveLength(1);
    expect(told(ruled)[0]?.month).toBe(told(hand)[0]?.month);
    // The rule sells brokered certificates and, once it has joined the Home Loan Bank, takes advances, each its own doing with the limit and where the bank stood against it.
    const sold = ruled.changes.filter((entry) => entry.control === 'deposits.sold.brokered_cd');
    const advances = ruled.changes.filter((entry) => entry.control === 'funding.advanceTaken');
    expect(sold.length).toBeGreaterThan(0);
    expect(advances.length).toBeGreaterThan(0);
    for (const entry of [...sold, ...advances]) {
      expect(entry).toMatchObject({ area: 'funding', mode: 'policy', kind: 'action', reason: { code: 'outsideLiquidityLimit', item: 'liquidity', limit: 0.6 } });
      expect(entry.reason?.value ?? 1).toBeLessThan(0.6);
    }
    expect(ruled.changes.filter((entry) => entry.control === 'homeLoanBank')).toMatchObject([{ mode: 'policy', reason: { code: 'outsideLiquidityLimit', item: 'liquidity' } }]);
    // It lends no further than the limit leaves: borrowers are turned away, and the alert names the limit.
    expect(ruled.alerts.some((alert) => alert.kind === 'loansTurnedAway' && alert.limit === 'liquidity')).toBe(true);
    // By hand nothing is raised and nobody is turned away for the limit.
    expect(hand.changes.filter((entry) => entry.control === 'deposits.sold.brokered_cd' || entry.control === 'funding.advanceTaken' || entry.control === 'homeLoanBank')).toEqual([]);
    expect(hand.alerts.some((alert) => alert.kind === 'loansTurnedAway' && alert.limit !== undefined)).toBe(false);
    const liquid = (game: GameState) => frozen.funding(game).limits.find((limit) => limit.id === 'liquidity')?.value ?? 0;
    expect(liquid(byPolicy)).toBeGreaterThan(liquid(byHand));
    expect(byPolicy.summaries.at(-1)?.loans ?? 0).toBeLessThan(byHand.summaries.at(-1)?.loans ?? 0);
    // What the rule reads and calls for is there for a screen to show.
    const view = decisionsView(catalog, byPolicy, frozen.policySignals(byPolicy)).policies.funding;
    expect(view.inForce.limitsBind).toBe(true);
    expect(view.signals?.liquidityFloor).toBe(0.6);
    expect(decisionsView(catalog, byHand, frozen.policySignals(byHand)).policies.funding).toMatchObject({ signals: null, calls: null, inForce: { limitsBind: false } });
  });

  it('never lends a bank that stands inside the least liquid assets the board allows out of them', () => {
    const game = played(frozen, { ...founded, rates }, 24);
    game.plan = null;
    const liquid = () => frozen.funding(game).limits.find((limit) => limit.id === 'liquidity')?.value ?? 0;
    // At 60.6% of assets, with a floor of 60%: it could borrow to lend past it, and turns borrowers away.
    expect(liquid()).toBeGreaterThan(0.6);
    expect(liquid()).toBeLessThan(0.61);
    expect(refused(frozen, game, { liquidityLimits: { liquidity: 0.6 } })).toEqual([]);
    let held = 0;
    for (let month = 0; month < 12; month++) {
      frozen.advanceMonth(game);
      expect(liquid()).toBeGreaterThanOrEqual(0.6);
      if (game.alerts.some((alert) => alert.kind === 'loansTurnedAway' && alert.limit === 'liquidity')) held += 1;
    }
    expect(held).toBeGreaterThan(0);
  });

  it('has a department head keep the house’s waterfall, terms and use of spare cash, and hands them back as they stand', () => {
    const own: { step: FundingStep; use: boolean }[] = [...order].reverse().map((entry) => ({ step: entry.step, use: true }));
    const game = played(frozen, { ...founded, rates }, 2, { waterfall: own, fundingTerms: { advanceMonths: 12 }, spareCash: 'reserves' });
    // By policy the waterfall is the player's own.
    expect(game.decisions?.waterfall).toEqual(own);
    expect(refused(frozen, game, { modes: { funding: 'delegated' } })).toEqual([]);
    const turn = frozen.advanceMonth(game);
    expect(game.decisions).toMatchObject({ waterfall: order, fundingTerms: { advanceMonths: bankConfig.liquidity.waterfall.advanceMonths }, spareCash: bankConfig.liquidity.spareCash.house });
    const handed = turn.changes.filter((entry) => entry.area === 'funding' && entry.kind === 'setting');
    expect(handed.map((entry) => entry.control)).toEqual(expect.arrayContaining(['waterfall.order', 'waterfall.advanceMonths', 'spareCash']));
    for (const entry of handed) expect(entry).toMatchObject({ mode: 'delegated', reason: { code: 'tookCharge' } });
    // Taken back by hand, funding starts from what the department head had in force.
    expect(refused(frozen, game, { modes: { funding: 'manual' } })).toEqual([]);
    expect(frozen.advanceMonth(game).changes.filter((entry) => entry.area === 'funding' && entry.kind === 'setting')).toEqual([]);
    expect(game.settings).toMatchObject({ waterfall: order, spareCash: bankConfig.liquidity.spareCash.house });
  });
});

describe('the securities rule held to the investment policy', () => {
  const note = security('ust_note');
  const mortgage = security('agency_mbs_30');
  const corporate = security('corp_ig');
  const municipal = security('muni_go_bq');
  const newBank = () => {
    const bank = createPlayerBank(catalog, 'Alder Bank');
    capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(57_000_000), preOpeningCosts: $(0) });
    return bank;
  };
  const mix = (shares: Record<string, number>) => catalog.securities.map((c) => shares[c.id] ?? 0);
  const limits = houseInvestmentLimits(catalog);
  const rule = (over: Partial<InvestRule>): InvestRule => ({ mix: mix({ ust_note: 1 }), method: 'bullet', maturityMonths: 36, ladderStepMonths: 12, durationYears: 3, heldToMaturityShare: 0, ...over });

  it('buys nothing of a class the policy does not allow, and no more of a sector than its share of the portfolio', () => {
    const bank = newBank();
    // Corporate bonds are not allowed: their fifth goes to the two others, in their proportions.
    const allowed = mixWithinPolicy(catalog, bank.securities, rates, mix({ ust_note: 0.4, agency_mbs_30: 0.4, corp_ig: 0.2 }), $(10_000_000), limits);
    expect(allowed.amount).toBe($(10_000_000));
    expect(allowed.mix[corporate]).toBe(0);
    expect(allowed.mix[note]).toBeCloseTo(0.5, 12);
    expect(allowed.mix[mortgage]).toBeCloseTo(0.5, 12);
    // Mortgage securities may be 60% of the portfolio: of a first purchase that is all in them, 60% is made and the rest is not invested.
    const capped = mixWithinPolicy(catalog, bank.securities, rates, mix({ agency_mbs_30: 1 }), $(10_000_000), limits);
    expect(capped.amount).toBe($(6_000_000));
    expect(capped.mix[mortgage]).toBe(1);
    // With another class to take it, what the sector may not take goes there.
    const shared = mixWithinPolicy(catalog, bank.securities, rates, mix({ agency_mbs_30: 0.9, ust_note: 0.1 }), $(10_000_000), limits);
    expect(shared.amount).toBe($(10_000_000));
    expect(shared.mix[mortgage]).toBeCloseTo(0.6, 9);
    expect(shared.mix[note]).toBeCloseTo(0.4, 9);
    // A sector already at its share of what is held takes only its share of what is added.
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: mortgage, designation: 'afs', maturityMonths: 360, amount: $(6_000_000) });
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(4_000_000) });
    const more = mixWithinPolicy(catalog, bank.securities, rates, mix({ agency_mbs_30: 1 }), $(5_000_000), limits);
    expect(more.amount / $(5_000_000)).toBeCloseTo(0.6, 2);
    // A rule that buys only what is not allowed buys nothing.
    expect(mixWithinPolicy(catalog, bank.securities, rates, mix({ corp_ig: 1 }), $(1_000_000), limits)).toEqual({ mix: catalog.securities.map(() => 0), amount: 0 });
    expect(plannedPurchases(catalog, bank.securities, rates, rule({ mix: mix({ corp_ig: 1 }) }), $(1_000_000), 0, limits)).toEqual([]);
    // Without the policy the rule buys as it says: that is a trade of the player's own.
    expect(plannedPurchases(catalog, bank.securities, rates, rule({ mix: mix({ corp_ig: 1 }) }), $(1_000_000), 0).map((purchase) => purchase.classIndex)).toEqual([corporate]);
  });

  it('never places more than it was given, nor more of a sector than the policy allows, whatever the mix', () => {
    const bank = newBank();
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(5_000_000) });
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: municipal, designation: 'afs', maturityMonths: 60, amount: $(2_000_000) });
    const held = $(7_000_000);
    fc.assert(
      fc.property(fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: catalog.securities.length, maxLength: catalog.securities.length }), fc.integer({ min: 1, max: 50_000_000 }), (weights, dollars) => {
        const total = weights.reduce((sum, weight) => sum + weight, 0);
        if (!(total > 0)) return;
        const amount = $(dollars);
        const within = mixWithinPolicy(catalog, bank.securities, rates, weights.map((weight) => weight / total), amount, limits);
        expect(within.amount).toBeLessThanOrEqual(amount);
        within.mix.forEach((share, c) => {
          if (limits.allowed[c] !== true) expect(share).toBe(0);
          expect(share).toBeGreaterThanOrEqual(0);
        });
        if (within.amount > 0) expect(within.mix.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 9);
        // Each sector's holding, with what is added, is no more than its share of the larger portfolio (to the dollar: what was held is at market value).
        const bySector = new Map<number, number>();
        within.mix.forEach((share, c) => bySector.set(catalog.securitySector[c] as number, (bySector.get(catalog.securitySector[c] as number) ?? 0) + share * within.amount));
        const sectors = ['treasury', 'agency', 'mortgage', 'municipal', 'corporate', 'assetBacked'] as const;
        sectors.forEach((sector, s) => {
          const before = sector === 'treasury' ? $(5_000_000) : sector === 'municipal' ? $(2_000_000) : 0;
          if ((bySector.get(s) ?? 0) > 0) expect(before + (bySector.get(s) ?? 0)).toBeLessThanOrEqual(limits.sectors[sector] * (held + amount) * 1.01 + 100);
        });
      }),
      { numRuns: 200 },
    );
  });

  it('buys no longer than keeps the portfolio inside the policy’s duration', () => {
    const bank = newBank();
    // Ten-year notes are longer than the five years the policy allows: the rule buys the note that is five years long, by the measure the policy is held to.
    const bought = plannedPurchases(catalog, bank.securities, rates, rule({ maturityMonths: 120 }), $(10_000_000), 0, limits);
    expect(bought).toHaveLength(1);
    expect(bought[0]?.maturityMonths ?? 0).toBeLessThan(120);
    expect(newIssueDuration(catalog, rates, note, bought[0]?.maturityMonths ?? 0)).toBeCloseTo(limits.durationYears, 0);
    // Three-year notes are inside it and are bought as the rule says, with the portfolio never measured; and a short portfolio has room for some long ones.
    expect(plannedPurchases(catalog, bank.securities, rates, rule({}), $(10_000_000), 0, limits)).toEqual([{ classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(10_000_000) }]);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'afs', maturityMonths: 13, amount: $(30_000_000) });
    expect(plannedPurchases(catalog, bank.securities, rates, rule({ maturityMonths: 120 }), $(5_000_000), 0, limits)[0]?.maturityMonths).toBe(120);
    // A rule that steers by duration aims no higher than the policy's.
    const steered = plannedPurchases(catalog, newBank().securities, rates, rule({ method: 'duration', durationYears: 9 }), $(10_000_000), 0, limits);
    expect(newIssueDuration(catalog, rates, note, steered[0]?.maturityMonths ?? 0)).toBeCloseTo(limits.durationYears, 0);
  });

  it('holds to maturity the share of the portfolio the rule names', () => {
    const bank = newBank();
    // Of a first purchase, the share itself.
    const first = plannedPurchases(catalog, bank.securities, rates, rule({ heldToMaturityShare: 0.4 }), $(10_000_000), 0);
    expect(first).toEqual([
      { classIndex: note, designation: 'htm', maturityMonths: 36, amount: $(4_000_000) },
      { classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(6_000_000) },
    ]);
    for (const purchase of first) buySecurities(catalog, bank.securities, bank.ledger, 0, rates, purchase);
    // Raised to 70%: the next purchase goes to maturity until the portfolio is there. $4M of $10M held; of $20M, $14M is wanted; so all $10M.
    expect(plannedPurchases(catalog, bank.securities, rates, rule({ heldToMaturityShare: 0.7 }), $(10_000_000), 1)).toEqual([{ classIndex: note, designation: 'htm', maturityMonths: 36, amount: $(10_000_000) }]);
    // Lowered to 10%: nothing more is held to maturity, and nothing is sold out of it.
    expect(plannedPurchases(catalog, bank.securities, rates, rule({ heldToMaturityShare: 0.1 }), $(10_000_000), 1)).toEqual([{ classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(10_000_000) }]);
    // Split across a mix, every class alike, to the cent.
    const mixed = plannedPurchases(catalog, newBank().securities, rates, rule({ mix: mix({ ust_note: 0.5, agency_debt: 0.5 }), heldToMaturityShare: 0.25 }), $(1_000_001), 0);
    expect(mixed.reduce((sum, purchase) => sum + purchase.amount, 0)).toBe($(1_000_001));
    expect(mixed.filter((purchase) => purchase.designation === 'htm').reduce((sum, purchase) => sum + purchase.amount, 0)).toBe(Math.round($(1_000_001) * 0.25));
    // While held to maturity is closed to the bank, everything is bought for sale.
    bank.securities.heldToMaturityFrom = 12;
    expect(plannedPurchases(catalog, bank.securities, rates, rule({ heldToMaturityShare: 1 }), $(1_000_000), 5).map((purchase) => purchase.designation)).toEqual(['afs']);
  });

  it('holds the portfolio to the size the rule means it to be, and to the split it names, in a game', () => {
    const house = played(frozen, { ...founded, rates }, 24);
    const sized = played(frozen, { ...founded, rates }, 24, { securitiesPolicy: { targetShareOfAssets: 0.2, heldToMaturityShare: 0.5 } });
    const share = (game: GameState) => (game.summaries.at(-1)?.securities ?? 0) / (game.summaries.at(-1)?.totalAssets ?? 1);
    // A bank opens with no cap on its portfolio, and holds most of its owners' money in securities.
    expect(share(house)).toBeGreaterThan(0.4);
    // Capped at a fifth of assets: the rule stops there (a little over where assets have shrunk since it bought), and the rest stays in cash.
    expect(share(sized)).toBeLessThan(0.25);
    expect(sized.summaries.at(-1)?.cash ?? 0).toBeGreaterThan((house.summaries.at(-1)?.cash ?? 0) * 2);
    const cost = securitiesCost(catalog, sized.bank.securities);
    expect(cost.htm / (cost.afs + cost.htm)).toBeCloseTo(0.5, 2);
    expect(securitiesCost(catalog, house.bank.securities).htm).toBe(0);
    // The two are settings of the rule: a change to either is in the change list, as the policy's own.
    const game = played(frozen, { ...founded, rates }, 2);
    expect(refused(frozen, game, { securitiesPolicy: { targetShareOfAssets: 0.35, heldToMaturityShare: 0.1 } })).toEqual([]);
    expect(frozen.advanceMonth(game).changes.filter((entry) => entry.control.startsWith('autoInvest.')).map((entry) => [entry.control, entry.from, entry.to, entry.mode])).toEqual([
      ['autoInvest.targetShareOfAssets', 1, 0.35, 'policy'],
      ['autoInvest.heldToMaturityShare', 0, 0.1, 'policy'],
    ]);
  });
});

describe('the rule for interest-rate risk', () => {
  const smallest = $(1_000_000);
  const flat = (base: number, up: number, down: number): Shocked => ({ base, up: [up, up, up], down: [down, down, down] });
  /** A swap that receives a fixed rate gains a cent of income, and of value, for each dollar of notional when rates fall, and loses as much when they rise; one that pays it, the other way. */
  const perCent: RateRiskSignals['perCent'] = {
    receiveFixedSwap: { netInterestIncome: flat(0, -0.01, 0.01), economicValue: flat(0, -0.02, 0.02) },
    payFixedSwap: { netInterestIncome: flat(0, 0.01, -0.01), economicValue: flat(0, 0.02, -0.02) },
  };
  const signals = (over: Partial<RateRiskSignals> = {}): RateRiskSignals => ({
    judged: true,
    open: true,
    figures: { netInterestIncome: flat($(5_000_000), $(5_200_000), $(4_800_000)), economicValue: flat($(30_000_000), $(29_000_000), $(30_500_000)) },
    limits: { netInterestIncome: [0.1, 0.15, 0.2], economicValue: [0.15, 0.25, 0.35] },
    shocksBp: [100, 200, 300],
    perCent,
    hedgeable: HEDGED_ITEMS.map(() => $(40_000_000)),
    hedged: HEDGED_ITEMS.map(() => 0),
    swaps: [],
    smallest,
    slots: 40,
    ...over,
  });
  const house = policiesConfig.rateRisk.house;
  const fixed = HEDGED_ITEMS.indexOf('fixedAssets');
  const floating = HEDGED_ITEMS.indexOf('floatingAssets');

  it('does nothing while the bank is inside every limit, is not judged, or has no standing hedge to keep', () => {
    expect(hedgeCall(house, signals())).toEqual(NO_HEDGE_CALL);
    const outside = signals({ figures: { netInterestIncome: flat($(5_000_000), $(5_600_000), $(4_000_000)), economicValue: flat($(30_000_000), $(29_000_000), $(30_500_000)) } });
    expect(hedgeCall(house, { ...outside, judged: false })).toEqual(NO_HEDGE_CALL);
    // No dealer will write it one, or it holds as many as it may: nothing is ordered, so nothing is refused.
    expect(hedgeCall(house, { ...outside, open: false })).toEqual(NO_HEDGE_CALL);
    expect(hedgeCall(house, { ...outside, slots: 0 })).toEqual(NO_HEDGE_CALL);
  });

  it('writes the swap that brings the bank back inside the limit it is furthest outside', () => {
    // A fall of a point would cost 20% of a year's net interest income, against 10% allowed: $4.0M where $4.5M is the least. Each dollar of a receive-fixed swap adds a cent: $50M brings it back.
    const outside = signals({ hedgeable: HEDGED_ITEMS.map(() => $(80_000_000)), figures: { netInterestIncome: flat($(5_000_000), $(5_600_000), $(4_000_000)), economicValue: flat($(30_000_000), $(29_000_000), $(30_500_000)) } });
    const call = hedgeCall(house, outside);
    expect(call).toMatchObject({ open: { instrument: 'receiveFixedSwap', notional: $(50_000_000), termMonths: house.swapMonths }, close: [], why: 'rateRiskOutside', item: 'netInterestIncome.100.down', limit: 0.1 });
    expect(call.value).toBeCloseTo(-0.2, 12);
    // A rise is what would cost it: a swap that pays the fixed rate.
    const rising = signals({ hedgeable: HEDGED_ITEMS.map(() => $(80_000_000)), figures: { netInterestIncome: flat($(5_000_000), $(5_100_000), $(4_900_000)), economicValue: flat($(30_000_000), $(21_000_000), $(31_000_000)) } });
    // Economic value after a rise of a point is $21.0M against $25.5M the least: $4.5M short at two cents a dollar is $225M of swaps. No more is written than leaves net interest income inside its own limit after a fall: $4.9M against $4.5M the least, room for $40M at a cent a dollar.
    expect(hedgeCall(house, rising)).toMatchObject({ open: { instrument: 'payFixedSwap', notional: $(40_000_000) }, why: 'rateRiskOutside', item: 'economicValue.100.up' });
  });

  it('hedges no more than the band allows of what there is to hedge, in whole steps, and not past another limit', () => {
    const outside = signals({ figures: { netInterestIncome: flat($(5_000_000), $(5_600_000), $(4_000_000)), economicValue: flat($(30_000_000), $(29_000_000), $(30_500_000)) } });
    // $50M is called for; there is $40M to hedge, $12.3M of it hedged already; the band allows three quarters.
    const banded = hedgeCall({ ...house, hedgeBand: { low: 0, high: 0.75 } }, { ...outside, hedged: HEDGED_ITEMS.map((_, at) => (at === floating ? $(12_300_000) : 0)) });
    expect(banded.open).toMatchObject({ instrument: 'receiveFixedSwap', notional: $(17_000_000) });
    // Less than a dealer writes: nothing.
    expect(hedgeCall({ ...house, hedgeBand: { low: 0, high: 0.75 } }, { ...outside, hedged: HEDGED_ITEMS.map((_, at) => (at === floating ? $(29_500_000) : 0)) })).toEqual(NO_HEDGE_CALL);
    // A swap that helps net interest income against a fall costs economic value when rates rise: no more is written than leaves the bank inside that limit. Value after a rise of a point is $26.0M against $25.5M the least: $0.5M to spare at two cents a dollar is $25M.
    const tight = signals({ hedgeable: HEDGED_ITEMS.map(() => $(80_000_000)), figures: { netInterestIncome: flat($(5_000_000), $(5_600_000), $(4_000_000)), economicValue: flat($(30_000_000), $(26_000_000), $(30_500_000)) } });
    expect(hedgeCall(house, tight).open).toMatchObject({ instrument: 'receiveFixedSwap', notional: $(25_000_000) });
  });

  it('closes the swaps that work against the bank before it writes one the other way', () => {
    const swaps = [
      { id: 3, instrument: 'payFixedSwap' as const, notional: $(20_000_000), opened: 10 },
      { id: 5, instrument: 'payFixedSwap' as const, notional: $(20_000_000), opened: 14 },
      { id: 6, instrument: 'payFixedSwap' as const, notional: $(20_000_000), opened: 20 },
    ];
    const outside = signals({ swaps, hedged: HEDGED_ITEMS.map((_, at) => (at === fixed ? $(60_000_000) : 0)), hedgeable: HEDGED_ITEMS.map(() => $(80_000_000)), figures: { netInterestIncome: flat($(5_000_000), $(5_600_000), $(4_000_000)), economicValue: flat($(30_000_000), $(29_000_000), $(30_500_000)) } });
    // $50M is called for: the two oldest are closed ($40M), and the third would be more than is needed. Nothing is written the other way this review.
    expect(hedgeCall(house, outside)).toMatchObject({ open: null, close: [3, 5], why: 'hedgeWorksAgainst', item: 'netInterestIncome.100.down' });
    // At least one, however little is called for.
    const little = signals({ swaps, hedged: outside.hedged, hedgeable: outside.hedgeable, figures: { netInterestIncome: flat($(5_000_000), $(5_600_000), $(4_490_000)), economicValue: flat($(30_000_000), $(29_000_000), $(30_500_000)) } });
    expect(hedgeCall(house, little).close).toEqual([3]);
  });

  it('closes swaps that have come to more than the band allows of what they are set against, and keeps the standing hedge the band asks for', () => {
    const swaps = [
      { id: 1, instrument: 'receiveFixedSwap' as const, notional: $(10_000_000), opened: 3 },
      { id: 2, instrument: 'receiveFixedSwap' as const, notional: $(10_000_000), opened: 9 },
    ];
    // $20M of swaps against $12M left to hedge: the oldest goes, and that brings them inside.
    const shrunk = signals({ swaps, hedged: HEDGED_ITEMS.map((_, at) => (at === floating ? $(20_000_000) : 0)), hedgeable: HEDGED_ITEMS.map((_, at) => (at === floating ? $(12_000_000) : $(40_000_000))) });
    const call = hedgeCall(house, shrunk);
    expect(call).toMatchObject({ open: null, close: [1], why: 'hedgesOverBand', item: 'floatingAssets', limit: house.hedgeBand.high });
    expect(call.value).toBeCloseTo(20 / 12, 12);
    // That is done whether or not the limits are judged: a hedge is one only while there is something to hedge.
    expect(hedgeCall(house, { ...shrunk, judged: false }).close).toEqual([1]);
    // A band that asks for a fifth of what is held at fixed rates to be hedged: a pay-fixed swap for it, while the bank is inside its limits.
    const standing = hedgeCall({ ...house, hedgeBand: { low: 0.2, high: 1 } }, signals());
    expect(standing).toMatchObject({ open: { instrument: 'payFixedSwap', notional: $(8_000_000) }, why: 'hedgesUnderBand', item: 'fixedAssets', value: 0, limit: 0.2 });
    // And no more of it than leaves the bank inside them: income after a fall of a point is $4.55M against $4.5M the least, room for $5M at a cent a dollar.
    const near = signals({ figures: { netInterestIncome: flat($(5_000_000), $(5_200_000), $(4_550_000)), economicValue: flat($(30_000_000), $(29_000_000), $(30_500_000)) } });
    expect(hedgeCall({ ...house, hedgeBand: { low: 0.2, high: 1 } }, near).open).toMatchObject({ instrument: 'payFixedSwap', notional: $(5_000_000) });
  });

  it('reckons what a swap does to both measures as the books then show it', () => {
    // A bank four years in, with deposits enough for the limits to be judged.
    const game = played(frozen, { ...founded, rates, style: 'handsOn' }, 40);
    const assets = totalAssets(catalog, game.bank.ledger.balances);
    const limits = game.settings.rateRiskLimits;
    const before = rateRiskStanding(catalog, game.bank, gamePositions(catalog, game), game.rates, limits);
    expect(before.judged).toBe(true);
    const S = bankConfig.rateRisk.limits.shocks.length;
    for (const instrument of ['payFixedSwap', 'receiveFixedSwap'] as const) {
      const notional = $(7_000_000);
      const per = swapEffects(catalog, game.rates, assets, instrument, 36);
      const hedged = withHedgeOrders(catalog, game, [{ kind: 'open', instrument, notional, termMonths: 36 }]);
      const after = rateRiskStanding(catalog, hedged.bank, gamePositions(catalog, hedged), hedged.rates, limits);
      // In proportion to the notional, to the dollar, for income and for value, with rates unmoved and after each move.
      expect(after.income - before.income).toBeCloseTo(notional * per.netInterestIncome.base, -2);
      expect(after.value - before.value).toBeCloseTo(notional * per.economicValue.base, -2);
      RATE_RISK_MEASURES.forEach((measure, m) => {
        for (let i = 0; i < S; i++) {
          expect((after.up[m * S + i] as number) - (before.up[m * S + i] as number)).toBeCloseTo(notional * (per[measure].up[i] as number), -2);
          expect((after.down[m * S + i] as number) - (before.down[m * S + i] as number)).toBeCloseTo(notional * (per[measure].down[i] as number), -2);
        }
      });
      // A swap that pays the fixed rate gains when rates rise; one that receives it, when they fall.
      const gains = instrument === 'payFixedSwap' ? per.economicValue.up : per.economicValue.down;
      const loses = instrument === 'payFixedSwap' ? per.economicValue.down : per.economicValue.up;
      expect(gains[0] as number).toBeGreaterThan(0);
      expect(loses[0] as number).toBeLessThan(0);
    }
  });

  it('brings a bank outside a limit back toward it at the next review, says why, and leaves a bank run by hand alone', () => {
    // The board allows next to no fall in net interest income: three years in, the bank is outside the limit.
    const tight: DecisionPatch = { rateRiskLimits: { netInterestIncome: { '100': 0.01, '200': 0.01, '300': 0.01 } } };
    const start = played(frozen, { ...founded, rates }, 26, { ...tight, modes: { rateRisk: 'manual' } });
    const standing = (game: GameState) => rateRiskStanding(catalog, game.bank, gamePositions(catalog, game), game.rates, game.settings.rateRiskLimits);
    expect(standing(start).outside.some(Boolean)).toBe(true);
    const byRule = frozen.load(frozen.save(start));
    const byHand = frozen.load(frozen.save(start));
    expect(refused(frozen, byRule, { modes: { rateRisk: 'policy' } })).toEqual([]);
    // Month 26 is no month of review; 27 is: the rule acts then and not before.
    expect(decisionsView(catalog, byRule, frozen.policySignals(byRule)).policies.rateRisk).toMatchObject({ nextReviewInMonths: 1, call: null });
    expect(frozen.advanceMonth(byRule).changes.filter((entry) => entry.control.startsWith('hedges.'))).toEqual([]);
    const ahead = decisionsView(catalog, byRule, frozen.policySignals(byRule)).policies.rateRisk;
    expect(ahead.nextReviewInMonths).toBe(0);
    expect(ahead.call?.open).not.toBeNull();
    const turn = frozen.advanceMonth(byRule);
    const written = turn.changes.filter((entry) => entry.control.startsWith('hedges.'));
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ area: 'rateRisk', mode: 'policy', kind: 'action', control: `hedges.opened.${ahead.call?.open?.instrument}`, to: ahead.call?.open?.notional, reason: { code: 'rateRiskOutside', limit: 0.01 } });
    expect(written[0]?.reason?.item).toMatch(/^netInterestIncome\.\d+\.(up|down)$/);
    expect(written[0]?.reason?.value ?? 0).toBeLessThan(-0.01);
    expect(turn.alerts.filter((alert) => alert.kind === 'hedgeRefused')).toEqual([]);
    expect(byRule.bank.hedges.held).toHaveLength(1);
    expect(byRule.bank.hedges.held[0]).toMatchObject({ termMonths: policiesConfig.rateRisk.house.swapMonths });
    // By hand, the same two months leave the bank where it was: outside, with no hedge.
    frozen.advance(byHand, { target: { months: 2 }, stopOn: [] });
    expect(byHand.bank.hedges.held).toEqual([]);
    // The measure the rule turned on is better for the swap: the worst of what a move would do is less bad than by hand.
    const item = (written[0]?.reason?.item ?? '').split('.');
    const at = RATE_RISK_MEASURES.indexOf(item[0] as (typeof RATE_RISK_MEASURES)[number]) * bankConfig.rateRisk.limits.shocks.length + bankConfig.rateRisk.limits.shocks.findIndex((shock) => String(Math.round(shock * 10_000)) === item[1]);
    expect(standing(byRule).change[at] as number).toBeGreaterThan(standing(byHand).change[at] as number);
    // A forecast holds the hedges as they stand and reviews nothing (a review values the whole balance sheet many times over): the same months ahead whether the rule or the player runs the area from here.
    const hash = frozen.hash(byRule);
    const ahead12 = frozen.forecast(byRule, { months: 12 });
    expect(frozen.hash(byRule)).toBe(hash);
    const handed = frozen.load(frozen.save(byRule));
    expect(refused(frozen, handed, { modes: { rateRisk: 'manual' } })).toEqual([]);
    expect(frozen.forecast(handed, { months: 12 }).months).toEqual(ahead12.months);
  });

  it('closes its swaps once the band no longer allows them, and writes none under a band of nothing', () => {
    const tight: DecisionPatch = { rateRiskLimits: { netInterestIncome: { '100': 0.01, '200': 0.01, '300': 0.01 } } };
    const game = played(frozen, { ...founded, rates }, 28, tight);
    expect(game.bank.hedges.held.length).toBeGreaterThan(0);
    const held = game.bank.hedges.held.map((hedge) => hedge.notional);
    expect(refused(frozen, game, { rateRiskPolicy: { hedgeBand: { low: 0, high: 0 } } })).toEqual([]);
    const { changes } = follow(frozen, game, 3);
    const closed = changes.filter((entry) => entry.control.startsWith('hedges.closed.'));
    expect(closed.map((entry) => entry.to)).toEqual(held);
    for (const entry of closed) expect(entry).toMatchObject({ area: 'rateRisk', mode: 'policy', reason: { code: 'hedgesOverBand', limit: 0 } });
    expect(game.bank.hedges.held).toEqual([]);
    // And from then on none is written, outside the limit as the bank is.
    expect(follow(frozen, game, 6).changes.filter((entry) => entry.control.startsWith('hedges.'))).toEqual([]);
  });
});

describe('mortgages sold forward, by who decides', () => {
  it('sells forward the share the player sets by hand and in Policy, and the house’s under a department head', () => {
    const house = policiesConfig.mortgageSales.house.forwardShare;
    const own = settingsWith((settings) => (settings.mortgageForwardShare = 0.35));
    expect(decideForwardShare(catalog, 'manual', own)).toBe(0.35);
    expect(decideForwardShare(catalog, 'policy', own)).toBe(0.35);
    expect(decideForwardShare(catalog, 'delegated', own)).toBe(house);
    // A bank opens selling forward what a department head would.
    expect(settingsWith(() => undefined).mortgageForwardShare).toBe(house);
    // Handed to a department head, the share moves to the house's in the month it takes charge, and comes back as it stands.
    const game = played(frozen, { ...founded, rates }, 2, { mortgageForwardShare: 0.35 });
    expect(refused(frozen, game, { modes: { mortgageSales: 'delegated' } })).toEqual([]);
    expect(frozen.advanceMonth(game).changes.filter((entry) => entry.control === 'loanSales.forwardShare')).toMatchObject([{ from: 0.35, to: house, mode: 'delegated', reason: { code: 'tookCharge' } }]);
    expect(refused(frozen, game, { modes: { mortgageSales: 'manual' } })).toEqual([]);
    expect(frozen.advanceMonth(game).changes.filter((entry) => entry.control === 'loanSales.forwardShare')).toEqual([]);
    expect(game.settings.mortgageForwardShare).toBe(house);
  });
});
