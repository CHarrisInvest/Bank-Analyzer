/**
 * Failure and resolution of the other banks (10_capital_and_regulation.md §10; 14 §5; 16 §7): the
 * least-cost test on a failing bank's figures worked by hand; a bank closed for its capital, sold
 * whole to a bank beside it, its books and offices joining the buyer's with every book and market
 * still tied; a payoff, whose depositors take their money to their county's other holders; a bank
 * closed for want of liquidity; the systemic risk exception and the special assessment that
 * recovers what it cost; and the player's post-mortem.
 */
import { bankConfig, cohortsConfig, depositBehaviorConfig, resolutionConfig, tiersConfig, type ResolutionConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  buildIndustryModel,
  createEngine,
  createIndustryCapital,
  createIndustryResolution,
  createIndustryState,
  FUND_AT,
  industryCreditParts,
  industryFailures,
  marketRatesFromMacro,
  money,
  resolutionOptions,
  SPECIAL_AT,
  type Bid,
  type FailingFigures,
  type GameState,
  type NewGameSetup,
} from '../src/index';
import { COSTLY } from './costly-config';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const M = 1e6;
const $ = (dollars: number) => money.fromDollars(dollars);
const SETUP: NewGameSetup = { seed: 'RESOLUTION-1', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), businessModel: 'consumer', style: 'handsOn' };
/** The fixture's banks: Alder lends in Fir and Larch, Birch in Fir and Maple, Cedar in Larch. */
const ALDER = 0;
const CEDAR = 2;

/** A failing bank worked by hand: $100M of assets, $92M of domestic deposits of which $12M uninsured, $5M owed to secured lenders. */
const FAILING: FailingFigures = {
  assets: 100 * M,
  deposits: 92 * M,
  insured: 80 * M,
  uninsured: 12 * M,
  core: 1,
  secured: 5 * M,
  loans: Float64Array.of(65 * M),
  expectedLoss: Float64Array.of(5 * M),
  cash: 10 * M,
  securities: 20 * M,
  premises: 2 * M,
  otherRealEstate: 1 * M,
  otherAssets: 2 * M,
};
const BID: Bid = { bidder: 7, premium: 0.01, margin: 0.03, fit: 1 };

/** Takes a bank's equity away, owing it instead as another liability: its books tie and its tier 1 is gone. */
function wipe(game: GameState, bank: number, engine: ReturnType<typeof createEngine>): void {
  const model = engine.industry;
  const state = game.industry;
  if (!model || !state) throw new Error('no banks');
  const L = model.sheet.count;
  let equity = 0;
  for (const line of model.sheet.equity) equity += state.sheet[bank * L + line] as number;
  const other = model.sheet.columns.indexOf('otherLiabilities');
  const shift = equity + 1 * M;
  state.sheet[bank * L + model.sheet.retainedEarnings] = (state.sheet[bank * L + model.sheet.retainedEarnings] as number) - shift;
  state.sheet[bank * L + other] = (state.sheet[bank * L + other] as number) + shift;
}

describe('the least-cost test', () => {
  it('costs each resolution as worked by hand, and takes the whole bank', () => {
    const options = resolutionOptions(resolutionConfig, FAILING, 0, false, [BID]);
    const cost = (kind: string, lossShare = false) => options.find((option) => option.kind === kind && option.lossShare === lossShare)?.cost ?? Number.NaN;
    // A payoff: the receiver sells everything, $10M + $19.8M of securities + $60M of loans at 80% + $2.3M of the rest - 3% of the $90M it holds = $77.4M; secured lenders take $5M; depositors share $72.4M of $92M; the FDIC pays out the $80M insured and 0.5% of it.
    expect(cost('payoff') / M).toBeCloseTo(80 - 80 * (72.4 / 92) + 0.4, 9);
    // The insured deposits with the cash and securities, a premium of 1% on $80M: the receiver sells the loans and the rest for $50.3M less 3% of their $70M book.
    expect(cost('insuredDeposits') / M).toBeCloseTo(80 - 80 * ((10 + 20 + 48 + 2.3 - 2.1 + 0.8 - 5) / 92), 9);
    // Every deposit: the same, with the premium on $92M; the FDIC covers what the uninsured would have lost.
    expect(cost('allDeposits') / M).toBeCloseTo(92 - (10 + 20 + 48 + 2.3 - 2.1 + 0.92 - 5), 9);
    // The whole bank: its loans at $65M less the $5M they are expected to lose less a margin of 3%, the rest at the buyer's values ($4.1M), and the premium: $93.07M, $88.07M after the secured lenders.
    expect(cost('wholeBank') / M).toBeCloseTo(92 - 88.07, 9);
    expect(options.reduce((least, option) => (option.cost < least.cost ? option : least)).kind).toBe('wholeBank');
    // No loss share in calm times.
    expect(options.some((option) => option.lossShare)).toBe(false);
  });

  it('offers loss share in a crisis, and covers every depositor under the systemic risk exception', () => {
    const crisis = resolutionOptions(resolutionConfig, FAILING, 1, false, [BID]);
    const shared = crisis.find((option) => option.lossShare);
    // The FDIC takes 80% of the $5M expected loss and of the buyer's $1.95M margin: the buyer pays $5.56M more, which covers the deposits in full; the fund books 80% of $5M.
    expect((shared?.cost ?? 0) / M).toBeCloseTo(4, 9);
    const covered = resolutionOptions(resolutionConfig, FAILING, 0, true, []);
    expect(covered).toHaveLength(1);
    expect((covered[0]?.cost ?? 0) / M).toBeCloseTo(92 - 72.4 + 0.46, 9);
  });

  it('pays the depositors in full and costs nothing where what the bank holds covers them', () => {
    const sound: FailingFigures = { ...FAILING, deposits: 60 * M, insured: 55 * M, uninsured: 5 * M };
    for (const option of resolutionOptions(resolutionConfig, sound, 0, false, [BID])) {
      expect(option.recovery).toBe(1);
      expect(option.cost).toBe(option.kind === 'payoff' ? 0.005 * 55 * M : 0);
    }
  });
});

describe('closing a bank', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });

  it('closes a bank with no capital at the month end and sells it whole to a bank beside it, every book and market tied', () => {
    const game = engine.newGame(SETUP);
    engine.advanceMonth(game);
    game.plan = null; // A test of the other banks: the player's own plan is no part of it.
    const banks = game.industry;
    const markets = game.markets;
    if (!banks || !markets || !engine.industry || !engine.markets) throw new Error('the fixture has the banks and the markets');
    wipe(game, CEDAR, engine);
    const turn = engine.advanceMonth(game);
    expect(banks.closed[CEDAR]).toBe(1);
    const record = banks.failures[0];
    expect(record?.bank).toBe(CEDAR);
    expect(record?.reason).toBe('capital');
    // Its cash covers its depositors: every purchase costs the fund nothing, and the FDIC takes the whole bank.
    expect(record?.kind).toBe('wholeBank');
    // Alder has offices in Larch, where Cedar's were: it bids, and buys.
    expect(record?.buyer).toBe(ALDER);
    expect(record?.cost).toBeGreaterThanOrEqual(0);
    expect(record?.cost).toBeLessThan(record?.payoffCost ?? 0);
    // Cedar's books are empty; its offices and loans in the markets are Alder's.
    const L = engine.industry.sheet.count;
    expect(Array.from(banks.sheet.subarray(CEDAR * L, (CEDAR + 1) * L)).every((value) => value === 0)).toBe(true);
    expect(markets.owner[CEDAR]).toBe(ALDER);
    expect(industryFailures(engine.industry, banks)).toEqual([]);
    expect(turn.alerts.some((alert) => alert.kind === 'banksClosed' && alert.ratio === 1 && alert.assumed === 1)).toBe(true);
    // The read model and the months after: no bank re-rated, no closed bank counted, every invariant still holding.
    for (let month = 0; month < 6; month++) engine.advanceMonth(game);
    expect(banks.camels[CEDAR * 7 + 6]).toBe(0);
    const view = engine.failures(game);
    expect(view?.closed).toBe(1);
    expect(view?.open).toBe(engine.industry.count - 1);
    expect(view?.latest[0]?.buyer?.bank).toBe(ALDER);
    expect(view?.byKind.wholeBank).toBe(1);
    // A save opens to the same game.
    expect(engine.hash(engine.load(engine.save(game)))).toBe(engine.hash(game));
  });

  it('pays off a bank no one bids for: its depositors take their money to their county’s other holders, its loans to lenders that are not banks', () => {
    const lonely = createEngine({ ...bankConfig, resolution: { ...bankConfig.resolution, bidders: { ...bankConfig.resolution.bidders, most: 0 } } as ResolutionConfig }, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
    const game = lonely.newGame(SETUP);
    lonely.advanceMonth(game);
    game.plan = null;
    const banks = game.industry;
    const markets = game.markets;
    const model = lonely.markets;
    if (!banks || !markets || !model || !lonely.industry) throw new Error('the fixture has the banks and the markets');
    wipe(game, CEDAR, lonely);
    lonely.advanceMonth(game);
    const record = banks.failures[0];
    expect(record?.kind).toBe('payoff');
    expect(record?.buyer).toBe(-1);
    expect(markets.owner[CEDAR]).toBe(CEDAR);
    // Paying out its insured depositors costs the fund at least what paying them out costs.
    expect(record?.cost).toBeGreaterThanOrEqual(resolutionConfig.values.payoutCosts * ((record?.deposits ?? 0) - (record?.uninsured ?? 0)) - 1e-6);
    expect(banks.fund[FUND_AT.losses]).toBeCloseTo(record?.cost ?? 0, 6);
    // Its offices in Larch still hold its depositors' money until the next month's clearing moves it.
    const S = model.segments.length;
    const heldBy = (bank: number) => {
      let held = 0;
      for (let h = 0; h < model.holders; h++) if (model.holderKind[h] === 0 && markets.owner[model.holderOwner[h] as number] === bank) for (let s = 0; s < S; s++) held += markets.deposits[h * S + s] as number;
      return held;
    };
    expect(heldBy(CEDAR)).toBeGreaterThan(0);
    const alder = heldBy(ALDER);
    lonely.advanceMonth(game);
    expect(heldBy(CEDAR)).toBe(0);
    expect(heldBy(ALDER)).toBeGreaterThan(alder);
  });

  it('closes a bank that has borrowed beyond what anyone would lend it, for want of liquidity', () => {
    const game = engine.newGame(SETUP);
    engine.advanceMonth(game);
    game.plan = null;
    const banks = game.industry;
    if (!banks || !engine.industry) throw new Error('the fixture has the banks');
    const L = engine.industry.sheet.count;
    // Cedar owes $5M on its borrowing line beyond what anyone would lend it, and holds the cash.
    banks.sheet[CEDAR * L + engine.industry.sheet.plugBorrowing] = (banks.sheet[CEDAR * L + engine.industry.sheet.plugBorrowing] as number) + 5 * M;
    banks.sheet[CEDAR * L + engine.industry.sheet.cash] = (banks.sheet[CEDAR * L + engine.industry.sheet.cash] as number) + 5 * M;
    banks.emergency[CEDAR] = 5 * M;
    const step = createIndustryResolution(engine.industry, engine.markets, { config: bankConfig.resolution, capital: createIndustryCapital(engine.industry, bankConfig.capital), loans: bankConfig.loanProducts });
    const result = step.step(banks, game.markets, { month: 1, rng: null, alarm: 0, exceptionMonths: 0, exceptionDraw: null, fund: true, quarterEnd: false, playerUninsured: 0 });
    expect(result.closed.map((entry) => [entry.bank, entry.reason])).toEqual([[CEDAR, 'liquidity']]);
    expect(industryFailures(engine.industry, banks)).toEqual([]);
  });
});

describe('who may buy a failed bank', () => {
  const model = buildIndustryModel(bankConfig.industry, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture(), industryCreditParts(bankConfig), true, depositBehaviorConfig.mixShift);
  const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
  const capital = createIndustryCapital(model, bankConfig.capital);
  const L = model.sheet.count;
  /** The fixture's banks, each rated 2: Alder and Birch are twice Cedar's size or more, and in no county market any may bid. */
  const fresh = () => {
    const state = createIndustryState(model, rates);
    for (let b = 0; b < model.count; b++) state.camels.fill(2, b * 7, b * 7 + 7);
    return state;
  };
  /** Sets Alder's tier 1 to `tier1` by its retained earnings, owing the difference as another liability so that its books tie. */
  const tierOne = (state: ReturnType<typeof fresh>, tier1: number) => {
    const shift = capital.measure(state, ALDER).tier1 - tier1;
    state.sheet[ALDER * L + model.sheet.retainedEarnings] = (state.sheet[ALDER * L + model.sheet.retainedEarnings] as number) - shift;
    const other = model.sheet.columns.indexOf('otherLiabilities');
    state.sheet[ALDER * L + other] = (state.sheet[ALDER * L + other] as number) + shift;
  };
  /** Cedar's deposits, all core: what a bid's premium is paid on. */
  const cedarDeposits = (state: ReturnType<typeof fresh>) => model.sheet.deposits.reduce((sum, entry) => (entry.type === 'foreign' ? sum : sum + (state.sheet[CEDAR * L + entry.line] as number)), 0);

  it('leaves out a bidder whose leverage would fall under the line once its premium is out of its capital', () => {
    const resolution = createIndustryResolution(model, null, { config: bankConfig.resolution, capital, loans: bankConfig.loanProducts });
    const state = fresh();
    expect(resolution.bidders(state, null, CEDAR, true).map((entry) => entry.bank).sort()).toEqual([ALDER, 1]);
    // Alder's leverage over its assets and Cedar's, before the premium, a hair over 8%: the premium in calm (1% of $26M) takes it under.
    const assets = capital.measure(state, ALDER).leverageAssets + capital.measure(state, CEDAR).totalAssets;
    const premium = bankConfig.resolution.bids.premium.calm * cedarDeposits(state);
    expect(premium).toBeCloseTo(0.26 * M, 3);
    tierOne(state, bankConfig.resolution.bidders.proFormaLeverage * assets + premium / 2);
    expect(capital.measure(state, ALDER).leverageRatio).toBeGreaterThan(bankConfig.resolution.bidders.proFormaLeverage);
    expect(resolution.bidders(state, null, CEDAR, true).map((entry) => entry.bank)).toEqual([1]);
    // In a crisis a bid pays a quarter of that premium, and Alder may bid again.
    expect(resolution.bidders(state, null, CEDAR, true, 1).map((entry) => entry.bank).sort()).toEqual([ALDER, 1]);
  });

  it('leaves out a bidder well capitalized alone but not on its risk-based ratios once it has taken the failing bank', () => {
    const resolution = createIndustryResolution(model, null, { config: { ...bankConfig.resolution, bidders: { ...bankConfig.resolution.bidders, proFormaLeverage: 0.05 } }, capital, loans: bankConfig.loanProducts });
    const state = fresh();
    const alder = capital.measure(state, ALDER);
    const weighted = alder.riskWeightedAssets + capital.measure(state, CEDAR).riskWeightedAssets;
    const tier2 = alder.totalCapital - alder.tier1;
    const premium = bankConfig.resolution.bids.premium.calm * cedarDeposits(state);
    // Total capital of 9.9% of the risk-weighted assets of both, after the premium: under the 10% of well capitalized.
    tierOne(state, 0.099 * weighted - tier2 + premium);
    const alone = capital.measure(state, ALDER);
    expect(alone.category).toBe('wellCapitalized');
    expect(alone.totalRatio).toBeGreaterThanOrEqual(0.1);
    expect(resolution.bidders(state, null, CEDAR, true).map((entry) => entry.bank)).toEqual([1]);
    // At 10.1% it may bid.
    tierOne(state, 0.101 * weighted - tier2 + premium);
    expect(resolution.bidders(state, null, CEDAR, true).map((entry) => entry.bank).sort()).toEqual([ALDER, 1]);
  });
});

describe('the systemic risk exception and the special assessment', () => {
  const model = buildIndustryModel(bankConfig.industry, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture(), industryCreditParts(bankConfig), true, depositBehaviorConfig.mixShift);
  const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
  // Every bank large enough to be systemic, and none exempt from the special assessment.
  const config: ResolutionConfig = { ...resolutionConfig, systemic: { ...resolutionConfig.systemic, assetsAtLeast: 0 }, special: { ...resolutionConfig.special, exemptUninsured: 0 } };

  it('is invoked when a large bank fails in a panic, covers the uninsured, and is recovered from every bank’s uninsured deposits over two years', () => {
    const state = createIndustryState(model, rates);
    const resolution = createIndustryResolution(model, null, { config, capital: createIndustryCapital(model, bankConfig.capital), loans: bankConfig.loanProducts });
    // Cedar fails with a fifth of its deposits uninsured.
    const L = model.sheet.count;
    let domestic = 0;
    for (const entry of model.sheet.deposits) domestic += state.sheet[CEDAR * L + entry.line] as number;
    state.uninsured[CEDAR] = domestic * 0.2;
    // And has lost all its cash: what it holds no longer covers its depositors.
    const cash = state.sheet[CEDAR * L + model.sheet.cash] as number;
    state.sheet[CEDAR * L + model.sheet.retainedEarnings] = (state.sheet[CEDAR * L + model.sheet.retainedEarnings] as number) - cash;
    state.sheet[CEDAR * L + model.sheet.cash] = 0;
    for (let b = 0; b < model.count; b++) state.camels.fill(2, b * 7, b * 7 + 7);
    const first = resolution.step(state, null, { month: 0, rng: null, alarm: 1, exceptionMonths: 0, exceptionDraw: null, fund: true, quarterEnd: false, playerUninsured: 0 });
    expect(first.invoked).toBe(true);
    expect(first.exceptionMonths).toBe(config.systemic.months - 1);
    expect(first.closed[0]?.systemic).toBe(true);
    const pending = state.special[SPECIAL_AT.pending] as number;
    expect(pending).toBeGreaterThan(0);
    // Not levied while the exception holds; levied at the quarter end after it has ended.
    const during = resolution.step(state, null, { month: 2, rng: null, alarm: 0, exceptionMonths: 5, exceptionDraw: null, fund: true, quarterEnd: true, playerUninsured: 0 });
    expect(during.levied).toBeNull();
    const after = resolution.step(state, null, { month: 14, rng: null, alarm: 0, exceptionMonths: 1, exceptionDraw: null, fund: true, quarterEnd: true, playerUninsured: 2 * M });
    expect(after.levied).not.toBeNull();
    let base = 2 * M;
    for (let b = 0; b < model.count; b++) base += state.specialBase[b] as number;
    // Two years at the rate on every base comes to what the exception cost.
    expect((after.levied ?? 0) * base * (config.special.quarters / 4)).toBeCloseTo(pending, 3);
    expect(state.special[SPECIAL_AT.quartersLeft]).toBe(config.special.quarters);
    expect(state.special[SPECIAL_AT.playerBase]).toBe(2 * M);
  });
});

describe('the player’s post-mortem', () => {
  const costly = createEngine(COSTLY, { checkInvariants: true });

  it('is nothing while the bank is open, and says where its equity went once it has failed', () => {
    const game = costly.newGame({ seed: 'POST-MORTEM', bankName: 'Doomed Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(300_000), surplus: $(2_700_000), preOpeningCosts: $(1_500_000), rates: marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 }) });
    game.plan = null;
    expect(costly.postMortem(game)).toBeNull();
    for (let month = 0; month < 120 && game.status === 'active'; month++) costly.advanceMonth(game);
    expect(game.status).toBe('failed');
    const post = costly.postMortem(game);
    expect(post?.month).toBe(game.failure?.month);
    expect(post?.reason).toBe(game.failure?.reason);
    expect(post?.path.length).toBe(game.summaries.length);
    expect(post?.timeline[0]?.event).toBe('opened');
    expect(post?.timeline[post.timeline.length - 1]?.event).toBe('failed');
    // Its equity's fall is its income statement over the months kept.
    const equity = post?.equity;
    if (!equity) throw new Error('a post-mortem has the bank’s equity');
    expect(equity.end - equity.start).toBeCloseTo(equity.netInterestIncome + equity.provision + equity.noninterestExpense + equity.other, 6);
    expect(post?.causes.length).toBeGreaterThan(0);
    expect(post?.causes.every((entry, i, all) => i === 0 || (all[i - 1]?.amount ?? 0) >= entry.amount)).toBe(true);
  });
});
