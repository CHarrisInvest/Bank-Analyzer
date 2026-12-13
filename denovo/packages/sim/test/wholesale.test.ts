import { bankConfig, wholesaleDepositsConfig as wholesale } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accrueDepositInterest,
  applyDepositFlows,
  beginDepositMonth,
  brokeredAllowed,
  brokeredPosition,
  buildCatalog,
  buySecurities,
  capitalize,
  cashBalance,
  certificateDepth,
  certificateRate,
  checkBank,
  closePeriod,
  collateralPosition,
  collateralRequired,
  collectFees,
  presetSchedule,
  createDepositPlan,
  createEngine,
  createPlayerBank,
  defaultWholesaleSettings,
  depositRateCap,
  fundBank,
  houseFundingPlan,
  ORDINARY_STANDING,
  lendingCapacity,
  marketDepositRate,
  marketRatesFromMacro,
  money,
  planWholesale,
  publicFundsBid,
  segmentUninsured,
  shiftDeposits,
  treasuryYield,
  uninsuredDeposits,
  type DepositOrder,
  type GameState,
  type NewGameSetup,
  type PlayerBank,
  type WholesaleSettings,
  type WholesaleStanding,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const $ = money.fromDollars;
const catalog = buildCatalog(bankConfig);
const S = catalog.depositSegments.length;
const product = (id: string) => catalog.deposits.findIndex((p) => p.id === id);
const segment = (id: string) => catalog.depositSegments.findIndex((entry) => entry.id === id);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const brokered = product('brokered_cd');
const listing = product('listing_service_cd');
const funds = product('public_funds');
const reciprocal = product('reciprocal');
const mmda = product('mmda');
const certificate = (id: string) => catalog.certificates.findIndex((entry) => entry.terms.product === id);
const note = catalog.securities.findIndex((c) => c.id === 'ust_note');
const sound: WholesaleStanding = { brokeredAllowed: true, wellCapitalized: true, collateralValue: 0, totalAssets: $(28_500_000) };
const weights = () => Float64Array.from(catalog.deposits, (p) => bankConfig.standin.deposits.mix[p.id] ?? 0);

function newBank(): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
}
/** One month of deposits alone: what is planned in Treasury is carried out on the book. Returns what came of the plan. */
function month(bank: PlayerBank, period: number, settings: WholesaleSettings, orders: readonly DepositOrder[], standing: WholesaleStanding, flows: (plan: ReturnType<typeof createDepositPlan>) => void = () => {}) {
  const plan = createDepositPlan(catalog);
  flows(plan);
  const outcome = planWholesale(catalog, bank, settings, orders, plan, standing, weights());
  beginDepositMonth(catalog, bank.deposits, bank.ledger, period, plan.renewalShare, { rateRenewalShare: plan.rateRenewalShare, breakRate: plan.breakRate, breakStays: plan.renewalShare });
  applyDepositFlows(catalog, bank.deposits, bank.ledger, period, plan.inflow, plan.outflow);
  shiftDeposits(catalog, bank.deposits, bank.ledger, period, plan.shiftOut, plan.shiftInto, plan.shiftSteps);
  accrueDepositInterest(catalog, bank.deposits, bank.ledger, period);
  closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
  return { outcome, plan };
}
const settings = (change: (s: WholesaleSettings) => void = () => {}): WholesaleSettings => {
  const s = defaultWholesaleSettings(catalog);
  change(s);
  return s;
};
const due = (bank: PlayerBank, id: number, monthsAhead: number) => bank.deposits.ladder.balance[(bank.deposits.ladder.offsets[catalog.ladderOf[id] as number] as number) + monthsAhead - 1] as number;

describe('what money raised in Treasury costs', () => {
  it('prices a certificate off the Treasury yield for its term, with the placement fee in the rate', () => {
    const [b, l] = [certificate('brokered_cd'), certificate('listing_service_cd')];
    expect(certificateRate(catalog, rates, b, 12)).toBeCloseTo(0.0391 + 0.001 + 0.0015, 12);
    expect(certificateRate(catalog, rates, b, 60)).toBeCloseTo(0.0421 + 0.0025, 12);
    expect(certificateRate(catalog, rates, l, 12)).toBeCloseTo(0.0391 + 0.004, 12);
    // Never a rate below nothing; the fee is still paid.
    const zero = { ...rates, curveYields: rates.curveYields.map(() => -0.01) };
    expect(certificateRate(catalog, zero, b, 12)).toBeCloseTo(0.0015, 12);
    expect(catalog.certificates.map((entry) => entry.terms.product)).toEqual(['brokered_cd', 'listing_service_cd']);
    expect(catalog.deposits[brokered]?.termMonths).toBe(60);
  });

  it('quotes a bid for public funds over the federal funds rate, and pays local governments by their own rule where no market says', () => {
    expect(publicFundsBid(catalog, rates, -0.005)).toBeCloseTo(0.0313, 12);
    expect(publicFundsBid(catalog, rates, -0.05)).toBe(0);
    expect(marketDepositRate(catalog, rates, funds)).toBeCloseTo(0.0363 * wholesale.publicFunds.market.multiple, 12);
    expect(marketDepositRate(catalog, rates, mmda)).toBeCloseTo(0.0363 * bankConfig.standin.deposits.marketRates.mmda.multiple, 12);
  });

  it('caps what a bank short of capital may pay at 75 basis points over the national rate, or over the Treasury’s for a certificate', () => {
    expect(depositRateCap(catalog, rates, mmda)).toBeCloseTo(0.0363 + 0.0075, 12);
    expect(depositRateCap(catalog, rates, product('cd_12m'))).toBeCloseTo(1.2 * 0.0391 + 0.0075, 12);
    expect(depositRateCap(catalog, rates, product('cd_special'), 24)).toBeCloseTo(1.2 * treasuryYield(rates, 24) + 0.0075, 12);
    expect(depositRateCap(catalog, rates, product('dda_consumer'))).toBe(0);
    // What a rate board pays is under the cap: a bank short of capital can still sell there.
    expect(certificateRate(catalog, rates, certificate('listing_service_cd'), 12)).toBeLessThan(depositRateCap(catalog, rates, listing, 12));
  });
});

describe('certificates sold through brokers and rate boards', () => {
  it('sells what is asked at the term set, as far as the market takes it, to investors of no county', () => {
    const bank = newBank();
    bank.deposits.rate[brokered] = 0.045;
    const { outcome } = month(bank, 0, settings((s) => (s.certificates.brokered_cd = { termMonths: 24, renew: false })), [{ product: 'brokered_cd', amount: $(3_000_000) }], sound);
    expect(outcome).toMatchObject({ sold: [$(3_000_000), 0], refused: 0 });
    expect(bank.deposits.balance[brokered]).toBe($(3_000_000));
    expect(bank.deposits.segmentBalance[brokered * S + segment('wholesale')]).toBe($(3_000_000));
    expect(due(bank, brokered, 24)).toBe($(3_000_000));
    // In pieces under the insurance limit, and not money that came for a branch's rate.
    expect(uninsuredDeposits(catalog, bank.deposits)).toBe(0);
    expect(bank.deposits.rateBalance[brokered * S + segment('wholesale')]).toBe(0);
    // The market takes a tenth of a bank's assets in a month, and never less than $5 million of a small one's.
    expect(certificateDepth(catalog, certificate('brokered_cd'), $(28_500_000))).toBe($(5_000_000));
    expect(certificateDepth(catalog, certificate('brokered_cd'), $(400_000_000))).toBe($(40_000_000));
    expect(certificateDepth(catalog, certificate('listing_service_cd'), $(400_000_000))).toBe($(8_000_000));
    const second = month(bank, 1, settings(), [{ product: 'brokered_cd', amount: $(6_000_000) }, { product: 'brokered_cd', amount: $(2_000_000) }, { product: 'listing_service_cd', amount: $(400_000) }], sound);
    expect(second.outcome.sold).toEqual([$(5_000_000), $(400_000)]);
    expect(brokeredPosition(catalog, bank)).toMatchObject({ certificates: $(8_000_000), brokered: $(8_000_000) });
  });

  it('pays one out when it comes due, or sells it again where the bank has said to; and no holder of a brokered one has the money back early', () => {
    const run = (renew: boolean) => {
      const bank = newBank();
      const set = settings((s) => (s.certificates.brokered_cd = { termMonths: 3, renew }));
      bank.deposits.rate[brokered] = 0.02;
      month(bank, 0, set, [{ product: 'brokered_cd', amount: $(1_000_000) }], sound);
      // Rates have doubled: a certificate a holder could break would be broken.
      bank.deposits.rate[brokered] = 0.08;
      const plans = [1, 2, 3].map((period) => month(bank, period, set, [], sound).plan);
      expect(plans.every((plan) => plan.breakRate[brokered] === 0)).toBe(true);
      expect(bank.deposits.brokenEarly[brokered]).toBe(0);
      return bank;
    };
    expect(run(false).deposits.balance[brokered]).toBe(0);
    const renewed = run(true);
    expect(renewed.deposits.balance[brokered]).toBe($(1_000_000));
    expect(renewed.deposits.renewed[brokered]).toBe($(1_000_000));
    expect(due(renewed, brokered, 3)).toBe($(1_000_000));
    // A certificate from a rate board is a depositor's own: it can be broken for the penalty.
    const bank = newBank();
    bank.deposits.rate[listing] = 0.031;
    expect(month(bank, 0, settings(), [], sound).plan.breakRate[listing]).toBe(0.031);
  });

  it('is closed to a bank without the capital for brokered deposits: nothing is sold or sold again, and a rate board stays open', () => {
    const bank = newBank();
    const set = settings((s) => (s.certificates.brokered_cd = { termMonths: 3, renew: true }));
    month(bank, 0, set, [{ product: 'brokered_cd', amount: $(1_000_000) }], sound);
    month(bank, 1, set, [], sound);
    month(bank, 2, set, [], sound);
    const short = { ...sound, brokeredAllowed: false, wellCapitalized: false };
    const { outcome } = month(bank, 3, set, [{ product: 'brokered_cd', amount: $(500_000) }, { product: 'listing_service_cd', amount: $(500_000) }], short);
    expect(outcome.sold).toEqual([0, $(500_000)]);
    // What was asked for, and what came due to be sold again.
    expect(outcome.refused).toBe($(1_500_000));
    expect(bank.deposits.balance[brokered]).toBe(0);
    expect(bank.deposits.balance[listing]).toBe($(500_000));
    // The rule's categories: a bank not yet measured has just been capitalized.
    expect(brokeredAllowed(catalog, null)).toBe(true);
  });
});

describe('deposits secured by securities', () => {
  const holding = (securities: number) => {
    const bank = newBank();
    if (securities > 0) buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'afs', maturityMonths: 36, amount: $(securities) });
    return bank;
  };
  const arriving = (dollars: number) => (plan: ReturnType<typeof createDepositPlan>) => (plan.inflow[funds * S + segment('publicFunds')] = $(dollars));
  const standing = (bank: PlayerBank): WholesaleStanding => {
    const collateral = collateralPosition(catalog, bank, rates);
    return { ...sound, collateralValue: collateral.availableForSale + collateral.heldToMaturity };
  };

  it('takes no more than the bank’s securities can secure, and turns the rest away', () => {
    const bank = holding(10_500_000);
    // Notes bought at par are worth a few hundred dollars more a month on, as the curve slopes: the pledge is counted at what they would fetch.
    const worth = standing(bank).collateralValue;
    expect(Math.abs(worth - $(10_500_000))).toBeLessThan($(2_000));
    const room = Math.floor(worth / 1.05);
    const { outcome } = month(bank, 0, settings(), [], standing(bank), arriving(12_000_000));
    expect(bank.deposits.balance[funds]).toBe(room);
    expect(outcome).toMatchObject({ turnedAway: $(12_000_000) - room, unsecured: 0 });
    expect(collateralRequired(catalog, bank.deposits)).toBe(Math.ceil(room * 1.05));
    const position = collateralPosition(catalog, bank, rates);
    expect(position).toMatchObject({ required: Math.ceil(room * 1.05), availableForSale: worth });
    expect(position.freeToSell).toBeLessThanOrEqual(1);
    expect(position.spare).toBe(position.freeToSell);
    // With none to pledge, none is taken.
    const bare = holding(0);
    expect(month(bare, 0, settings(), [], standing(bare), arriving(1_000_000)).outcome.turnedAway).toBe($(1_000_000));
    expect(bare.deposits.balance[funds]).toBe(0);
  });

  it('loses what it can no longer secure', () => {
    const bank = holding(10_500_000);
    month(bank, 0, settings(), [], standing(bank), arriving(10_000_000));
    // Half its securities are gone: it can secure $5 million.
    const { outcome } = month(bank, 1, settings(), [], { ...sound, collateralValue: $(5_250_000) });
    expect(outcome.unsecured).toBe($(5_000_000));
    expect(bank.deposits.balance[funds]).toBeLessThanOrEqual($(5_000_000) + $(30_000));
    expect(bank.deposits.outflow[funds]).toBe($(5_000_000));
  });

  it('keeps pledged securities out of what the bank can sell or lend against, those held to maturity first', () => {
    const bank = holding(10_000_000);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'htm', maturityMonths: 36, amount: $(4_000_000) });
    month(bank, 0, settings(), [], standing(bank), arriving(8_000_000));
    const collateral = collateralPosition(catalog, bank, rates);
    expect(collateral.required).toBe($(8_400_000));
    expect(Math.abs(collateral.heldToMaturity - $(4_000_000))).toBeLessThan($(1_000));
    expect(Math.abs(collateral.availableForSale - $(10_000_000))).toBeLessThan($(2_000));
    // What is held to maturity is pledged first: the rest of the pledge comes out of what is for sale.
    expect(collateral.freeToSell).toBe(collateral.availableForSale - ($(8_400_000) - collateral.heldToMaturity));
    expect(collateral.spare).toBe(collateral.freeToSell);
    const cash = cashBalance(catalog, bank);
    const lines = Math.round(0.1 * (cash + $(14_000_000)));
    expect(Math.abs(lendingCapacity(catalog, bank, rates, 0) - (cash + collateral.freeToSell + lines))).toBeLessThan($(50_000));
    // Short of far more cash than it has: it borrows what its lines allow and sells what no pledge holds, and no more.
    const result = fundBank(catalog, bank, 1, rates, ORDINARY_STANDING, { ...houseFundingPlan(catalog, cash + $(60_000_000)), steps: [{ step: 'fedFunds', use: true }, { step: 'sellSecurities', use: true }] });
    expect(Math.abs(result.soldProceeds - collateral.freeToSell)).toBeLessThanOrEqual(2);
    expect(collateralPosition(catalog, bank, rates).freeToSell).toBeLessThanOrEqual(2);
    expect(collateralPosition(catalog, bank, rates).spare).toBeGreaterThanOrEqual(-2);
    expect(result.shortfall).toBeGreaterThan(0);
  });

  it('never plans more secured deposits than the collateral covers', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 20_000_000 }), fc.integer({ min: 0, max: 20_000_000 }), fc.integer({ min: 0, max: 20_000_000 }), fc.integer({ min: 0, max: 5_000_000 }), (held, more, collateral, leaving) => {
        const bank = holding(21_000_000);
        if (held > 0) month(bank, 0, settings(), [], standing(bank), arriving(held));
        const plan = createDepositPlan(catalog);
        const cell = funds * S + segment('publicFunds');
        plan.inflow[cell] = $(more);
        plan.outflow[cell] = Math.min($(leaving), bank.deposits.balance[funds] as number);
        const outcome = planWholesale(catalog, bank, settings(), [], plan, { ...sound, collateralValue: $(collateral) }, weights());
        const after = (bank.deposits.balance[funds] as number) - (plan.outflow[cell] as number) + (plan.inflow[cell] as number);
        expect(after).toBeGreaterThanOrEqual(0);
        expect(Math.ceil(after * 1.05)).toBeLessThanOrEqual($(collateral) + 1);
        // Nothing is turned away or sent off that the collateral would have covered.
        if (outcome.turnedAway + outcome.unsecured > 0) expect(Math.ceil((after + 1) * 1.05)).toBeGreaterThan($(collateral) - 2);
        expect(plan.outflow[cell] as number).toBeLessThanOrEqual(bank.deposits.balance[funds] as number);
      }),
      { numRuns: 80 },
    );
  });
});

describe('reciprocal deposits', () => {
  /** Larger businesses with $10 million in money market accounts and $5 million in checking; wealthy households with $2 million. */
  const large = () => {
    const bank = newBank();
    month(bank, 0, settings(), [], sound, (plan) => {
      plan.inflow[mmda * S + segment('commercial')] = $(10_000_000);
      plan.inflow[product('dda_business') * S + segment('commercial')] = $(5_000_000);
      plan.inflow[mmda * S + segment('highBalanceWealth')] = $(2_000_000);
      plan.inflow[mmda * S + segment('consumerSavings')] = $(3_000_000);
    });
    return bank;
  };
  const placing = settings((s) => (s.reciprocal = true));
  const share = (id: string) => catalog.uninsuredShare[segment(id)] as number;

  it('places, a third of the way each month, half of what large customers hold over the limit in money market accounts; and it comes back insured', () => {
    const bank = large();
    const before = uninsuredDeposits(catalog, bank.deposits);
    const businesses = segmentUninsured(catalog, bank.deposits, segment('commercial'));
    expect(businesses).toBe(Math.round($(10_000_000) * share('commercial')) + Math.round($(5_000_000) * share('commercial')));
    const wanted = Math.round($(10_000_000) * 0.5 * share('commercial'));
    month(bank, 1, placing, [], sound);
    const first = bank.deposits.segmentBalance[reciprocal * S + segment('commercial')] as number;
    expect(Math.abs(first - wanted / 3)).toBeLessThanOrEqual(1);
    // No cash moved and no customer left: the money is in another of the bank's accounts.
    expect(bank.deposits.movedOut[mmda]).toBe(bank.deposits.movedIn[reciprocal]);
    expect((bank.deposits.balance[mmda] as number) + (bank.deposits.balance[reciprocal] as number)).toBe($(15_000_000));
    expect(segmentUninsured(catalog, bank.deposits, segment('commercial'))).toBe(businesses - first);
    // A third of what is left to go each month: within a hundredth of a percent in two years, and all of it in five.
    for (let period = 2; period <= 24; period++) month(bank, period, placing, [], sound);
    expect(Math.abs((bank.deposits.segmentBalance[reciprocal * S + segment('commercial')] as number) / wanted - 1)).toBeLessThan(1e-4);
    for (let period = 25; period <= 60; period++) month(bank, period, placing, [], sound);
    expect(bank.deposits.segmentBalance[reciprocal * S + segment('commercial')]).toBe(wanted);
    expect(bank.deposits.segmentBalance[reciprocal * S + segment('highBalanceWealth')]).toBeGreaterThan(0);
    // Savers' accounts are under the limit and stay where they are.
    expect(bank.deposits.segmentBalance[reciprocal * S + segment('consumerSavings')]).toBe(0);
    const placed = bank.deposits.balance[reciprocal] as number;
    expect(Math.abs(before - uninsuredDeposits(catalog, bank.deposits) - placed)).toBeLessThanOrEqual(2);
    // The network is paid 12.5 basis points a year on what is placed.
    collectFees(catalog, bank.fees, bank.deposits, bank.ledger, 61, { schedules: bankConfig.fees.families.map((_, f) => presetSchedule(catalog, f, catalog.feeMarket)), features: bankConfig.fees.features.map(() => false), lines: catalog.segmentLines, economy: { purchasesPerCard: 24, prices: 1 }, policyRate: 0.04, primary: new Float64Array(S), newChecking: new Float64Array(S), users: 0, growth: 1 });
    expect(bank.fees.networkFees).toBe(Math.round((placed * 0.00125) / 12));
  });

  it('comes back to the customers’ own accounts when the bank leaves the network, or loses the capital for it', () => {
    for (const standing of [sound, { ...sound, wellCapitalized: false, brokeredAllowed: false }]) {
      const bank = large();
      for (let period = 1; period <= 12; period++) month(bank, period, placing, [], sound);
      expect(bank.deposits.balance[reciprocal]).toBeGreaterThan($(4_000_000));
      const before = bank.deposits.balance[reciprocal] as number;
      month(bank, 13, standing === sound ? settings() : placing, [], standing);
      expect(Math.abs((bank.deposits.balance[reciprocal] as number) - (before * 2) / 3)).toBeLessThanOrEqual(2);
      for (let period = 14; period <= 72; period++) month(bank, period, standing === sound ? settings() : placing, [], standing);
      expect(bank.deposits.balance[reciprocal]).toBe(0);
      expect(bank.deposits.balance[mmda]).toBe($(15_000_000));
    }
  });

  it('is left out of brokered deposits up to a fifth of liabilities at a well-capitalized bank rated 1 or 2, and counted whole at any other', () => {
    const bank = large();
    for (let period = 1; period <= 24; period++) month(bank, period, placing, [], sound);
    const placed = bank.deposits.balance[reciprocal] as number;
    // $20 million of liabilities: $4 million may be left out, at a bank not yet rated or rated 2.
    const position = brokeredPosition(catalog, bank);
    expect(position.reciprocal).toBe(placed);
    expect(position.reciprocalLeftOut).toBe($(4_000_000));
    expect(position.brokered).toBe(placed - $(4_000_000));
    expect(brokeredPosition(catalog, bank, 2)).toEqual(position);
    // Rated 3, it is no agent institution (12 U.S.C. 1831f(i)): all of it is brokered.
    expect(brokeredPosition(catalog, bank, 3)).toMatchObject({ reciprocalLeftOut: 0, brokered: placed });
    bank.capital = { wellCapitalized: false, category: 'adequatelyCapitalized' } as PlayerBank['capital'];
    expect(brokeredPosition(catalog, bank)).toMatchObject({ reciprocalLeftOut: 0, brokered: placed });
    expect(brokeredAllowed(catalog, bank.capital)).toBe(false);
    // With the FDIC's waiver an adequately capitalized bank may take brokered deposits; an undercapitalized one may not, waiver or no.
    expect(brokeredAllowed(catalog, bank.capital, true)).toBe(true);
    bank.capital = { wellCapitalized: false, category: 'undercapitalized' } as PlayerBank['capital'];
    expect(brokeredAllowed(catalog, bank.capital, true)).toBe(false);
  });

  it('moves each kind of customer’s money only between its own accounts', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 30_000_000 }), fc.integer({ min: 0, max: 30_000_000 }), fc.boolean(), fc.integer({ min: 1, max: 8 }), (businesses, wealthy, on, months) => {
        const bank = newBank();
        month(bank, 0, settings(), [], sound, (plan) => {
          plan.inflow[mmda * S + segment('commercial')] = $(businesses);
          plan.inflow[mmda * S + segment('highBalanceWealth')] = $(wealthy);
        });
        for (let period = 1; period <= months; period++) month(bank, period, placing, [], sound);
        if (!on) month(bank, months + 1, settings(), [], sound);
        const of = (who: string) => (bank.deposits.segmentBalance[mmda * S + segment(who)] as number) + (bank.deposits.segmentBalance[reciprocal * S + segment(who)] as number);
        expect(of('commercial')).toBe($(businesses));
        expect(of('highBalanceWealth')).toBe($(wealthy));
        // What is placed is never more than what was over the limit.
        expect(bank.deposits.segmentBalance[reciprocal * S + segment('commercial')] as number).toBeLessThanOrEqual(Math.round($(businesses) * share('commercial')));
        expect(uninsuredDeposits(catalog, bank.deposits)).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 60 },
    );
  });
});

describe('a game with money raised in Treasury', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
  const setup: NewGameSetup = { seed: 'WHOLESALE-1', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), businessModel: 'consumer', style: 'handsOn' };
  type Patch = Parameters<typeof engine.submitDecisions>[1];
  const played = (months: number, patch?: Patch) => {
    const game = engine.newGame(setup);
    // Outside the de novo plan, whose band on wholesale funding would hold what is sold here (2026-12-08: Phase 6 stage 4; the band is tested in enforcement.test.ts).
    game.plan = null;
    if (patch) expect(engine.submitDecisions(game, patch).issues).toEqual([]);
    engine.advance(game, { target: { months }, stopOn: [] });
    return game;
  };
  const at = (id: string) => engine.catalog.deposits.findIndex((p) => p.id === id);
  const treasuries = { kind: 'buy' as const, classIndex: note, designation: 'afs' as const, maturityMonths: 60, amount: $(12_000_000) };
  const held = (game: GameState, id: string) => engine.deposits(game).segments.find((entry) => entry.id === id)?.balance ?? 0;
  const refused = (game: GameState, patch: Patch) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);

  it('opens raising nothing there: no local government’s money, no certificate, nothing placed', () => {
    const game = played(12);
    expect(game.settings.wholesale).toEqual({ certificates: { brokered_cd: { termMonths: 12, renew: false }, listing_service_cd: { termMonths: 12, renew: false } }, publicFunds: { bid: false, spread: wholesale.publicFunds.houseSpread }, reciprocal: false });
    expect(held(game, 'publicFunds')).toBe(0);
    const view = engine.wholesale(game);
    expect(view).toMatchObject({ wholesale: 0, brokered: 0, brokeredAllowed: true, wellCapitalized: true, rateCaps: null });
    expect(view.publicFunds).toMatchObject({ bidding: false, balance: 0, pledged: 0, collateralMultiple: 1.05 });
    expect(view.certificates.map((entry) => [entry.id, entry.termMonths, entry.renew, entry.allowed])).toEqual([['brokered_cd', 12, false, true], ['listing_service_cd', 12, false, true]]);
    expect(view.certificates[0]?.quotes.map((quote) => quote.termMonths)).toEqual([3, 6, 12, 18, 24, 36, 48, 60]);
    expect(engine.deposits(game).products.filter((entry) => entry.through === 'funding').every((entry) => !entry.offered && entry.balance === 0)).toBe(true);
  });

  it('wins local governments’ deposits by its bid, into public funds accounts alone, as far as its securities secure them', () => {
    // A bank with no securities has nothing to pledge: its bid brings nothing.
    const bare = played(12, { wholesale: { publicFunds: { bid: true } } });
    expect(held(bare, 'publicFunds')).toBe(0);
    expect(engine.wholesale(bare).publicFunds).toMatchObject({ bidding: true, room: 0 });
    const game = played(18, { orders: [treasuries], wholesale: { publicFunds: { bid: true, spread: 0 } } });
    const funds = engine.wholesale(game).publicFunds;
    expect(funds?.balance).toBeGreaterThan(1_000_000);
    expect(funds?.rate).toBeCloseTo(game.rates.fedFunds, 12);
    expect(funds?.marketRate).toBeGreaterThan(0);
    expect(held(game, 'publicFunds')).toBeCloseTo(funds?.balance ?? 0, 6);
    expect(game.decisions?.depositOffered[at('public_funds')]).toBe(true);
    expect(game.bank.deposits.rate[at('public_funds')]).toBeCloseTo(game.rates.fedFunds, 12);
    // No other product holds a cent of it.
    engine.catalog.deposits.forEach((p, i) => {
      if (p.id !== 'public_funds') expect(game.bank.deposits.segmentBalance[i * S + segment('publicFunds')]).toBe(0);
    });
    const collateral = engine.wholesale(game).collateral;
    expect(collateral.required).toBeCloseTo((funds?.balance ?? 0) * 1.05, 0);
    expect(collateral.spare).toBeGreaterThanOrEqual(0);
    expect(collateral.freeToSell).toBeCloseTo(collateral.availableForSale - collateral.required, 0);
    // A lower bid wins less; none at all, and what is there leaves within the year.
    const low = played(18, { orders: [treasuries], wholesale: { publicFunds: { bid: true, spread: -0.02 } } });
    expect(held(low, 'publicFunds')).toBeLessThan(held(game, 'publicFunds') * 0.6);
    expect(engine.submitDecisions(game, { wholesale: { publicFunds: { bid: false } } }).ok).toBe(true);
    const turn = engine.advanceMonth(game);
    expect(turn.changes).toContainEqual(expect.objectContaining({ area: 'funding', mode: 'manual', control: 'publicFunds.bid', from: true, to: false }));
    engine.advance(game, { target: { months: 12 }, stopOn: [] });
    expect(held(game, 'publicFunds')).toBeLessThan((funds?.balance ?? 0) * 0.1);
  });

  it('fills an order to sell securities only as far as its pledges allow', () => {
    // Notes enough that some are free of the pledge: local governments' money, drawn a little more by customers more satisfied than most (Phase 7 stage 4), took the last of $12 million.
    const game = played(18, { orders: [{ ...treasuries, amount: $(14_000_000) }], wholesale: { publicFunds: { bid: true, spread: 0 } } });
    const before = engine.wholesale(game).collateral;
    expect(before.required).toBeGreaterThan(0);
    expect(engine.submitDecisions(game, { orders: [{ kind: 'sell', classIndex: note, share: 1 }] }).ok).toBe(true);
    const turn = engine.advanceMonth(game);
    const sold = turn.changes.find((entry) => entry.control === 'securities.sold.ust_note');
    expect(sold?.to).toBeGreaterThan(0);
    expect(sold?.to as number).toBeLessThan($(before.availableForSale) * 0.999);
    const after = engine.wholesale(game).collateral;
    expect(after.availableForSale + after.heldToMaturity).toBeGreaterThanOrEqual(after.required * 0.98);
    expect(game.alerts.some((alert) => alert.kind === 'depositsUnsecured')).toBe(false);
  });

  it('sells certificates through brokers and a rate board, for the term set, and again as they come due where told to', () => {
    const game = engine.newGame(setup);
    // Outside the de novo plan, whose band on wholesale funding would hold what is sold here (2026-12-08: Phase 6 stage 4).
    game.plan = null;
    expect(refused(game, { depositOrders: [{ product: 'cd_12m', amount: $(1_000_000) }] })).toEqual(['depositOrders.0: unknown']);
    expect(refused(game, { depositOrders: [{ product: 'brokered_cd', amount: 0.5 }] })).toEqual(['depositOrders.0.amount: notWholeNumber']);
    expect(refused(game, { wholesale: { certificates: { brokered_cd: { termMonths: 2 } } } })).toEqual(['wholesale.certificates.brokered_cd.termMonths: outOfRange']);
    expect(refused(game, { wholesale: { certificates: { brokered_cd: { termMonths: 61 } } } })).toEqual(['wholesale.certificates.brokered_cd.termMonths: outOfRange']);
    expect(refused(game, { wholesale: { certificates: { cd_12m: { renew: true } } } })).toEqual(['wholesale.certificates.cd_12m: unknown']);
    expect(refused(game, { wholesale: { publicFunds: { spread: 0.5 } } })).toEqual(['wholesale.publicFunds.spread: outOfRange']);
    // The rate of what is raised in Treasury is the market's, and it is not added from Deposits.
    expect(refused(game, { depositRates: { brokered_cd: 0.01 } })).toEqual(['depositRates.brokered_cd: notAllowed']);
    expect(refused(game, { depositOffered: { brokered_cd: true } })).toEqual(['depositOffered.brokered_cd: notAllowed']);
    engine.advanceMonth(game);
    expect(engine.submitDecisions(game, { wholesale: { certificates: { brokered_cd: { termMonths: 6, renew: true }, listing_service_cd: { termMonths: 4 } } }, depositOrders: [{ product: 'brokered_cd', amount: $(4_000_000) }, { product: 'listing_service_cd', amount: $(3_000_000) }] }).ok).toBe(true);
    expect(engine.wholesale(game).certificates.map((entry) => entry.queued)).toEqual([4_000_000, 3_000_000]);
    const turn = engine.advanceMonth(game);
    const lines = turn.changes.filter((entry) => entry.area === 'funding').map((entry) => `${entry.control}=${String(entry.to)}`);
    // The rate board takes $1 million of a small bank's certificates in a month.
    expect(lines).toEqual(['certificates.renew.brokered_cd=true', 'certificates.termMonths.brokered_cd=6', 'certificates.termMonths.listing_service_cd=4', `deposits.sold.brokered_cd=${$(4_000_000)}`, `deposits.sold.listing_service_cd=${$(1_000_000)}`]);
    expect(game.settings.depositOrders).toEqual([]);
    const view = engine.wholesale(game);
    const [brokers, board] = view.certificates;
    expect(brokers).toMatchObject({ balance: 4_000_000, soldLastMonth: 4_000_000, queued: 0, termMonths: 6, renew: true });
    expect(brokers?.due).toEqual([0, 0, 0, 0, 0, 4_000_000]);
    expect(board?.due).toEqual([0, 0, 0, 1_000_000]);
    expect(brokers?.paid).toBeCloseTo(certificateRate(engine.catalog, engine.newGame(setup).rates, 0, 6), 2);
    expect(view.brokered).toBe(4_000_000);
    expect(view.wholesale).toBe(5_000_000);
    expect(view.brokeredShare).toBeGreaterThan(0);
    expect(engine.deposits(game).products.find((entry) => entry.id === 'brokered_cd')).toMatchObject({ offered: true, uninsured: 0 });
    // Seven months on: the brokered ones were sold again, the rate board's paid out.
    engine.advance(game, { target: { months: 7 }, stopOn: [] });
    expect(game.bank.deposits.balance[at('brokered_cd')]).toBe($(4_000_000));
    expect(game.bank.deposits.balance[at('listing_service_cd')]).toBe(0);
    expect(game.status).toBe('active');
  });

  it('closes brokered deposits and the network to a bank that is not well capitalized, and caps what it may pay', () => {
    const game = played(6, { wholesale: { certificates: { brokered_cd: { termMonths: 3, renew: true } } }, depositOrders: [{ product: 'brokered_cd', amount: $(2_000_000) }] });
    expect(game.bank.deposits.balance[at('brokered_cd')]).toBe($(2_000_000));
    // The month's decisions turn on capital as last measured: say it was found short.
    const short = () => (game.bank.capital = { ...(game.bank.capital as NonNullable<PlayerBank['capital']>), wellCapitalized: false, category: 'adequatelyCapitalized' });
    short();
    expect(refused(game, { depositOrders: [{ product: 'brokered_cd', amount: $(1_000_000) }] })).toEqual(['depositOrders.0: undercapitalized']);
    expect(refused(game, { wholesale: { reciprocal: true } })).toEqual(['wholesale.reciprocal: undercapitalized']);
    expect(refused(game, { wholesale: { certificates: { brokered_cd: { renew: true } } } })).toEqual(['wholesale.certificates.brokered_cd.renew: undercapitalized']);
    expect(engine.submitDecisions(game, { depositOrders: [{ product: 'listing_service_cd', amount: $(500_000) }] }).ok).toBe(true);
    const view = engine.wholesale(game);
    expect(view).toMatchObject({ wellCapitalized: false, brokeredAllowed: false });
    expect(view.certificates.map((entry) => entry.allowed)).toEqual([false, true]);
    expect(view.rateCaps?.find((entry) => entry.id === 'mmda')?.cap).toBeCloseTo(game.rates.fedFunds + 0.0075, 12);
    // It had meant to pay five points over the cap on money market accounts.
    const cap = depositRateCap(engine.catalog, game.rates, at('mmda'));
    expect(engine.submitDecisions(game, { depositRates: { mmda: cap + 0.05 }, depositTerms: { tierSpreads: { mmda: [0, 0, 0.01] } } }).ok).toBe(true);
    // Find the month its brokered certificates come due.
    let turn = engine.advanceMonth(game);
    expect(turn.alerts.map((alert) => alert.kind)).toContain('depositRatesCapped');
    expect(game.decisions?.depositRatesCapped).toBe(true);
    expect(game.decisions?.depositRates[at('mmda')]).toBeLessThan(cap + 0.05);
    expect(game.decisions?.depositTerms.tierSpreads[at('mmda')]).toEqual([0, 0, 0]);
    expect(game.bank.deposits.balance[at('listing_service_cd')]).toBe($(500_000));
    for (let i = 0; i < 4 && (game.bank.deposits.balance[at('brokered_cd')] as number) > 0; i++) {
      short();
      turn = engine.advanceMonth(game);
    }
    expect(game.bank.deposits.balance[at('brokered_cd')]).toBe(0);
    expect(turn.alerts).toContainEqual(expect.objectContaining({ kind: 'brokeredRefused', amount: $(2_000_000) }));
    // Well capitalized again by the next month's measure: nothing is capped.
    engine.advanceMonth(game);
    expect(game.decisions?.depositRatesCapped).toBe(false);
  });

  it('places large customers’ balances through the network: less is uninsured, and the network is paid', () => {
    const plain = played(30);
    const game = played(30, { wholesale: { reciprocal: true } });
    const view = engine.wholesale(game);
    expect(view.reciprocal?.balance).toBeGreaterThan(0);
    expect(view.reciprocal).toMatchObject({ placing: true, countedAsBrokered: 0, networkFee: 0.00125 });
    expect(view.reciprocal?.feeLastMonth).toBeCloseTo(((view.reciprocal?.balance ?? 0) * 0.00125) / 12, 1);
    expect(engine.deposits(game).uninsured).toBeLessThan(engine.deposits(plain).uninsured);
    expect(Math.abs(engine.deposits(game).uninsured - (engine.deposits(plain).uninsured - (view.reciprocal?.balance ?? 0)))).toBeLessThan(engine.deposits(plain).uninsured * 0.02);
    expect(engine.deposits(game).products.find((entry) => entry.id === 'reciprocal')).toMatchObject({ offered: true, uninsured: 0 });
    // The same customers, the same money: only where it is kept differs.
    expect(Math.abs((game.summaries.at(-1)?.deposits ?? 0) / (plain.summaries.at(-1)?.deposits ?? 1) - 1)).toBeLessThan(0.01);
    expect(game.bank.deposits.rate[at('reciprocal')]).toBe(game.bank.deposits.rate[at('mmda')]);
  });

  it('reads the same after a save with everything raised, and forecasts with it', () => {
    const game = played(20, { orders: [treasuries], wholesale: { publicFunds: { bid: true, spread: 0 }, reciprocal: true, certificates: { brokered_cd: { termMonths: 9, renew: true }, listing_service_cd: { termMonths: 12, renew: true } } }, depositOrders: [{ product: 'brokered_cd', amount: $(3_000_000) }, { product: 'listing_service_cd', amount: $(800_000) }] });
    expect(game.status).toBe('active');
    const opened = engine.load(engine.save(game));
    expect(engine.hash(opened)).toBe(engine.hash(game));
    expect(engine.wholesale(opened)).toEqual(engine.wholesale(game));
    const ahead = engine.forecast(game, { months: 12 });
    expect(ahead.failure).toBeNull();
    expect(ahead.months).toHaveLength(12);
    engine.advance(game, { target: { months: 6 }, stopOn: [] });
    engine.advance(opened, { target: { months: 6 }, stopOn: [] });
    expect(engine.hash(opened)).toBe(engine.hash(game));
    const view = engine.wholesale(game);
    expect(view.wholesale).toBeCloseTo(view.certificates.reduce((sum, entry) => sum + entry.balance, 0) + (view.publicFunds?.balance ?? 0) + (view.reciprocal?.balance ?? 0), 2);
  });
});
