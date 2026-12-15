import { bankConfig, cohortsConfig, creditConfig, FUNDING_STEPS, industryConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, RUN_STEADYING, RUN_TERMS, runsConfig, runsConfigSchema, tiersConfig, type FundingStep } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  alarm,
  applyDepositFlows,
  bankDeposits,
  beginBorrowingMonth,
  buildCatalog,
  buildIndustryModel,
  buildMarketModel,
  buySecurities,
  capitalize,
  cashBalance,
  checkBank,
  closePeriod,
  collateralPosition,
  createDepositClearing,
  createDepositPlan,
  createEngine,
  createIndustryMonth,
  createIndustryRuns,
  createIndustryState,
  createMarketState,
  createPlayerBank,
  createRunsState,
  dealerCall,
  derivedRng,
  fundBank,
  fundingRoom,
  houseFundingPlan,
  houseWaterfall,
  industryCreditParts,
  industryFailures,
  industryRuns,
  liquidityMeasures,
  marketFailures,
  marketRatesFromMacro,
  money,
  NO_CYCLE,
  noteMarketStress,
  openHedge,
  ORDINARY_STANDING,
  planRun,
  playerRunTraits,
  QUIET_TRAITS,
  runChance,
  runnableBySegment,
  runnableDeposits,
  runRate,
  runScore,
  settleStock,
  stepAlarm,
  stepRun,
  uninsuredDeposits,
  worstSeverity,
  yearIncome,
  type FundingStanding,
  type GameState,
  type IndustryFundingParts,
  type NewGameSetup,
  type PlayerBank,
  type RunTraits,
  type WaterfallStep,
} from '../src/index';
import { COSTLY } from './costly-config';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const $ = money.fromDollars;
const M = 1e6;
const rules = runsConfig;
const catalog = buildCatalog(bankConfig);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const S = catalog.depositSegments.length;
const P = catalog.deposits.length;
const deposit = (id: string) => catalog.deposits.findIndex((p) => p.id === id);
const segment = (id: string) => catalog.depositSegments.findIndex((entry) => entry.id === id);
const note = catalog.securities.findIndex((c) => c.id === 'ust_note');
const term = (id: (typeof RUN_TERMS)[number]) => RUN_TERMS.indexOf(id);
const rng = (entity = 1, month = 0) => derivedRng(1234n, 'deposits', entity, month);

/** An ordinary community bank, as its depositors see it. */
const community: RunTraits = { uninsuredShare: 0.25, equityToAssets: 0.1, equityAllInToAssets: 0.085, lossShareOfEquity: 0, averageAccount: 30_000, relationshipShare: 0.95, assets: 400 * M };
/** A bank funded by large uninsured accounts, with sound capital; and the same bank with its equity gone all in. */
const exposed: RunTraits = { uninsuredShare: 0.9, equityToAssets: 0.08, equityAllInToAssets: 0.08, lossShareOfEquity: 0, averageAccount: 1_500_000, relationshipShare: 0.9, assets: 20_000 * M };
const underWater: RunTraits = { ...exposed, equityAllInToAssets: 0.005 };

function newBank(): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
}
/** Deposits of `dollars` from one kind of depositor in one product; `forRate` of them came for the rate. */
function funded(bank: PlayerBank, product: string, kind: string, dollars: number, forRate = 0): void {
  const inflow = new Float64Array(P * S);
  const rateIn = new Float64Array(P * S);
  inflow[deposit(product) * S + segment(kind)] = $(dollars);
  rateIn[deposit(product) * S + segment(kind)] = $(forRate);
  applyDepositFlows(catalog, bank.deposits, bank.ledger, 0, inflow, new Float64Array(P * S), { rateIn });
}
const steps = (...used: FundingStep[]): WaterfallStep[] => [...used.map((step) => ({ step, use: true })), ...FUNDING_STEPS.filter((step) => !used.includes(step)).map((step) => ({ step, use: false }))];

describe('the config of runs', () => {
  it('weighs every term, puts unease before a run and a run before certainty, and takes more of the uninsured than of the insured', () => {
    expect(Object.keys(rules.score.weights).sort()).toEqual([...RUN_TERMS].sort());
    expect(RUN_STEADYING.every((id) => RUN_TERMS.includes(id))).toBe(true);
    expect(rules.score.watch).toBeLessThan(rules.score.threshold);
    expect(rules.score.threshold).toBeLessThan(rules.score.certain);
    expect(rules.run.insuredShare).toBeLessThan(0.5);
    // 08 §8: a run takes 10% to 25% of uninsured balances in days.
    expect(rules.run.severity).toEqual({ lowest: 0.1, highest: 0.25 });
    expect(runsConfigSchema.safeParse({ ...rules, score: { ...rules.score, watch: rules.score.certain + 1 } }).success).toBe(false);
    expect(runsConfigSchema.safeParse({ ...rules, run: { ...rules.run, severity: { lowest: 0.5, highest: 0.1 } } }).success).toBe(false);
    // The stress scenario of the survival horizon opens with a run and has a jump in rates.
    expect(bankConfig.liquidity.stress.rateMove).toBeGreaterThan(0);
    expect(worstSeverity(rules)).toBeGreaterThan(bankConfig.liquidity.stress.runoffPerMonth.uninsured);
  });
});

describe('the run score', () => {
  it('leaves an ordinary bank calm, and a bank of large uninsured accounts too while its capital is sound', () => {
    expect(runScore(rules, community, 0)).toBeLessThan(0);
    expect(runScore(rules, QUIET_TRAITS, 1)).toBeLessThan(0);
    const sound = runScore(rules, exposed, 0);
    expect(sound).toBeGreaterThan(0.5);
    expect(sound).toBeLessThan(rules.score.threshold);
    // With its equity gone all in, a run is certain.
    expect(runScore(rules, underWater, 0)).toBeGreaterThanOrEqual(rules.score.certain);
  });

  it('says what each term adds, and the terms add up to the score', () => {
    const terms = new Float64Array(RUN_TERMS.length);
    const score = runScore(rules, { ...underWater, lossShareOfEquity: 0.1 }, 0.5, terms);
    expect(Array.from(terms).reduce((sum, part) => sum + part, 0)).toBeCloseTo(score, 12);
    for (const id of RUN_TERMS) expect(Math.sign(terms[term(id)] as number) * (RUN_STEADYING.includes(id) ? -1 : 1)).toBeGreaterThanOrEqual(0);
    expect(terms[term('uninsured')]).toBeCloseTo(rules.score.weights.uninsured * 0.9, 12);
    expect(terms[term('insured')]).toBeCloseTo(-rules.score.weights.insured * 0.1, 12);
    // A year's losses count in full at the share of equity the config names.
    expect(terms[term('losses')]).toBeCloseTo((rules.score.weights.losses * 0.1) / rules.score.lossesFullAtShareOfEquity, 12);
    // Accounts of $1.5 million are past where concentration counts in full.
    expect(terms[term('concentration')]).toBeCloseTo(rules.score.weights.concentration, 12);
  });

  it('reads the marks only as far as there is money they frighten', () => {
    const terms = new Float64Array(RUN_TERMS.length);
    // Two banks with their equity gone all in: one whose deposits are insured, one whose are not.
    const insured = runScore(rules, { ...community, uninsuredShare: 0.02, equityAllInToAssets: 0 }, 0, terms);
    expect(terms[term('allIn')]).toBeLessThan(0.05);
    expect(insured).toBeLessThan(rules.score.watch);
    runScore(rules, underWater, 0, terms);
    expect(terms[term('allIn')]).toBeGreaterThan(1);
    // What the books already show is not counted twice: the marks add what they take beyond it.
    runScore(rules, { ...underWater, equityToAssets: 0.005 }, 0, terms);
    expect(terms[term('allIn')]).toBe(0);
    expect(terms[term('capital')]).toBeGreaterThan(1.3);
  });

  it('spreads alarm only to a bank that is like those run on in both ways at once', () => {
    const calm = (traits: RunTraits) => runScore(rules, traits, 0);
    const feared = (traits: RunTraits) => runScore(rules, traits, 1);
    // Uninsured and sound: not alike. Under water and insured: hardly. Both: fully.
    expect(feared(exposed)).toBe(calm(exposed));
    expect(feared({ ...community, equityAllInToAssets: 0 }) - calm({ ...community, equityAllInToAssets: 0 })).toBeLessThan(0.6);
    expect(feared(underWater) - calm(underWater)).toBeGreaterThan(0.9 * rules.score.weights.contagion);
    // Halfway there in both, a bank is tipped by the alarm and not without it.
    const halfway: RunTraits = { ...exposed, uninsuredShare: 0.6, equityAllInToAssets: 0.04 };
    expect(calm(halfway)).toBeLessThan(rules.score.threshold);
    expect(feared(halfway)).toBeGreaterThan(rules.score.threshold);
  });

  it('takes the very largest banks for backed, and a bank with capital to spare for safe', () => {
    const terms = new Float64Array(RUN_TERMS.length);
    runScore(rules, exposed, 0, terms);
    expect(terms[term('backing')]).toBeCloseTo(0, 12);
    runScore(rules, { ...exposed, assets: rules.score.backed.to * 2 }, 0, terms);
    expect(terms[term('backing')]).toBeCloseTo(-rules.score.weights.backing, 12);
    runScore(rules, { ...exposed, assets: Math.sqrt(rules.score.backed.from * rules.score.backed.to) }, 0, terms);
    expect(terms[term('backing')]).toBeCloseTo(-rules.score.weights.backing / 2, 9);
    // A new bank with more capital than deposits, losing money as new banks do, with every deposit uninsured and come for the rate.
    const young: RunTraits = { uninsuredShare: 1, equityToAssets: 0.6, equityAllInToAssets: 0.6, lossShareOfEquity: 0.2, averageAccount: 2_000_000, relationshipShare: 0, assets: 40 * M };
    expect(runScore(rules, young, 0, terms)).toBeLessThan(rules.score.threshold);
    expect(terms[term('cushion')]).toBeCloseTo(-rules.score.weights.cushion, 12);
  });

  it('never falls as more is uninsured, as equity thins, as losses mount or as alarm rises', () => {
    const share = fc.double({ min: 0, max: 1, noNaN: true });
    const equity = fc.double({ min: -0.05, max: 0.3, noNaN: true });
    fc.assert(
      fc.property(share, share, equity, equity, share, share, share, share, (u1, u2, e1, e2, loss, stay, panic, more) => {
        const base: RunTraits = { uninsuredShare: Math.min(u1, u2), equityToAssets: Math.max(e1, e2), equityAllInToAssets: Math.max(e1, e2) - 0.02, lossShareOfEquity: loss * 0.5, averageAccount: 100_000, relationshipShare: stay, assets: 5_000 * M };
        const score = runScore(rules, base, panic * (1 - more));
        expect(runScore(rules, { ...base, uninsuredShare: Math.max(u1, u2) }, panic * (1 - more))).toBeGreaterThanOrEqual(score - 1e-12);
        expect(runScore(rules, { ...base, equityToAssets: Math.min(e1, e2), equityAllInToAssets: Math.min(e1, e2) - 0.02 }, panic * (1 - more))).toBeGreaterThanOrEqual(score - 1e-12);
        expect(runScore(rules, { ...base, lossShareOfEquity: base.lossShareOfEquity + 0.1 }, panic * (1 - more))).toBeGreaterThanOrEqual(score - 1e-12);
        expect(runScore(rules, base, panic)).toBeGreaterThanOrEqual(score - 1e-12);
      }),
    );
  });
});

describe('a run', () => {
  it('may begin from the threshold, is certain at the top, and never begins without a draw', () => {
    const { watch, threshold, certain } = rules.score;
    expect(runChance(rules, watch)).toBe(0);
    expect(runChance(rules, threshold)).toBe(0);
    expect(runChance(rules, (threshold + certain) / 2)).toBeCloseTo(0.5, 12);
    expect(runChance(rules, certain + 1)).toBe(1);
    expect(stepRun(rules, certain + 1, 0, 0, null)).toMatchObject({ months: 0, rate: 0, began: false });
    expect(stepRun(rules, threshold - 0.01, 0, 0, rng())).toMatchObject({ months: 0, began: false });
    const begun = stepRun(rules, certain, 0, 0, rng());
    expect(begun).toMatchObject({ months: 1, began: true, ended: false });
    expect(begun.rate).toBe(begun.severity);
  });

  it('is as hard as the score is high', () => {
    const { lowest, highest } = rules.run.severity;
    const speed = rules.run.digitalSpeed;
    let begun = 0;
    for (let entity = 0; entity < 400; entity++) {
      // Just over the threshold a run is rare and takes what 08 §8 says, at the speed money now moves.
      const mild = stepRun(rules, rules.score.threshold + 0.05, 0, 0, rng(entity));
      if (mild.began) {
        begun += 1;
        expect(mild.severity).toBeGreaterThanOrEqual(lowest * speed);
        expect(mild.severity).toBeLessThanOrEqual(highest * speed * 1.1 + 1e-12);
      }
      // Where one is certain it takes a multiple of that, and never more than everything.
      const hard = stepRun(rules, rules.score.certain + 0.5, 0, 0, rng(entity));
      expect(hard.began).toBe(true);
      expect(hard.severity).toBeGreaterThanOrEqual(Math.min(1, lowest * speed * rules.run.intensityAtCertain) - 1e-12);
      expect(hard.severity).toBeLessThanOrEqual(1);
    }
    // A chance of one in ten a month.
    expect(begun).toBeGreaterThan(15);
    expect(begun).toBeLessThan(80);
  });

  it('takes less each month, and ends when depositors are no longer uneasy or next to nothing is left to take', () => {
    expect(runRate(rules, 0.4, 1)).toBe(0.4);
    expect(runRate(rules, 0.4, 3)).toBeCloseTo(0.4 * rules.run.decayPerMonth ** 2, 12);
    const second = stepRun(rules, rules.score.threshold, 1, 0.4, null);
    expect(second).toMatchObject({ months: 2, severity: 0.4, began: false, ended: false });
    expect(second.rate).toBeCloseTo(0.4 * rules.run.decayPerMonth, 12);
    // Back under the level of unease: over.
    expect(stepRun(rules, rules.score.watch - 0.01, 2, 0.4, null)).toMatchObject({ months: 0, rate: 0, ended: true });
    // Still feared, it peters out.
    let step = { months: 1, severity: 0.4 };
    let lasted = 1;
    for (; lasted < 24; lasted++) {
      const next = stepRun(rules, rules.score.certain, step.months, step.severity, null);
      if (next.ended) break;
      step = next;
    }
    expect(lasted).toBeGreaterThan(3);
    expect(lasted).toBeLessThan(10);
  });
});

describe('a run on the player’s bank', () => {
  it('counts what is over the limit and secured by nothing', () => {
    const bank = newBank();
    funded(bank, 'mmda', 'commercial', 100_000_000);
    funded(bank, 'savings', 'consumerSavings', 100_000_000);
    const bySegment = runnableBySegment(catalog, bank.deposits, new Float64Array(S));
    expect(bySegment[segment('commercial')]).toBeGreaterThan($(70_000_000));
    expect(bySegment[segment('consumerSavings')]).toBeLessThan($(15_000_000));
    const plain = runnableDeposits(catalog, bank.deposits);
    expect(plain.held).toBe($(200_000_000));
    expect(plain.uninsured).toBe(uninsuredDeposits(catalog, bank.deposits));
    // Local governments' money is over the limit, and secured: it is not what a run reaches.
    funded(bank, 'public_funds', 'publicFunds', 50_000_000);
    expect(uninsuredDeposits(catalog, bank.deposits)).toBeGreaterThan(plain.uninsured + $(40_000_000));
    expect(runnableDeposits(catalog, bank.deposits)).toEqual(plain);
    // What is placed through a reciprocal network comes back insured.
    funded(bank, 'reciprocal', 'commercial', 30_000_000);
    expect(runnableDeposits(catalog, bank.deposits).uninsured).toBeLessThan(plain.uninsured);
  });

  it('is what its depositors see: its uninsured money, its capital, its losses, the size of its accounts and how its money came', () => {
    const bank = newBank();
    expect(playerRunTraits(catalog, bank, -$(5_000_000))).toEqual(QUIET_TRAITS);
    funded(bank, 'mmda', 'commercial', 100_000_000, 40_000_000);
    funded(bank, 'savings', 'consumerSavings', 100_000_000);
    const traits = playerRunTraits(catalog, bank, 0);
    expect(traits.uninsuredShare).toBeCloseTo(runnableDeposits(catalog, bank.deposits).uninsured / $(200_000_000), 12);
    expect(traits.relationshipShare).toBeCloseTo(0.8, 12);
    // A bank not yet measured has just been capitalized, and so loses nothing as a share of equity it can be held to.
    expect(traits).toMatchObject({ equityToAssets: 1, equityAllInToAssets: 1, lossShareOfEquity: 0 });
    // Commercial accounts average $1.2 million and savings accounts $15,000: few of the first, many of the second.
    expect(traits.averageAccount).toBeGreaterThan(25_000);
    expect(traits.averageAccount).toBeLessThan(40_000);
    expect(playerRunTraits(catalog, bank, -$(1_000_000)).lossShareOfEquity).toBe(1);
    expect(yearIncome([{ netIncome: 100 }, { netIncome: 300 }])).toBe(2400);
    expect(yearIncome([])).toBe(0);
  });

  it('takes its month out of the deposit plan: the uninsured most, the money that came for the rate first, and nothing the plan has already moved', () => {
    const bank = newBank();
    funded(bank, 'mmda', 'commercial', 100_000_000, 30_000_000);
    funded(bank, 'savings', 'consumerSavings', 100_000_000);
    funded(bank, 'cd_12m', 'consumerTime', 50_000_000);
    funded(bank, 'public_funds', 'publicFunds', 20_000_000);
    const plan = createDepositPlan(catalog);
    const mmda = deposit('mmda') * S + segment('commercial');
    const savings = deposit('savings') * S + segment('consumerSavings');
    plan.inflow[savings] = $(1_000_000);
    plan.inflowRate[savings] = $(1_000_000);
    plan.renewalShare[deposit('cd_12m')] = 0.8;
    plan.rateRenewalShare[deposit('cd_12m')] = 0.5;
    const runnable = runnableBySegment(catalog, bank.deposits, new Float64Array(S));
    const rate = 0.4;
    const fled = planRun(catalog, rules, bank.deposits, plan, rate);
    const calm = rules.run.insuredShare;
    const expected = (kind: string, held: number) => Math.round(rate * (runnable[segment(kind)] as number) + rate * calm * (held - (runnable[segment(kind)] as number)));
    expect(plan.outflow[mmda]).toBe(expected('commercial', $(100_000_000)));
    expect(plan.outflow[savings]).toBe(expected('consumerSavings', $(100_000_000)));
    expect(plan.outflow[mmda]).toBeGreaterThan(4 * (plan.outflow[savings] as number));
    // The money that came for the rate is the first to go.
    expect(plan.outflowRate[mmda]).toBe($(30_000_000));
    // Certificates wait until they are due, and then fewer renew; secured deposits stay; less new money comes.
    expect(plan.outflow[deposit('cd_12m') * S + segment('consumerTime')]).toBe(0);
    expect(plan.renewalShare[deposit('cd_12m')]).toBeLessThan(0.8);
    expect(plan.renewalShare[deposit('cd_12m')]).toBeGreaterThan(0.8 * (1 - rate));
    expect(plan.rateRenewalShare[deposit('cd_12m')] as number / 0.5).toBeCloseTo((plan.renewalShare[deposit('cd_12m')] as number) / 0.8, 12);
    expect(plan.outflow[deposit('public_funds') * S + segment('publicFunds')]).toBe(0);
    expect(plan.inflow[savings]).toBe($(600_000));
    expect(plan.inflowRate[savings]).toBe($(600_000));
    // Certificate holders took nothing this month.
    expect(fled).toBe((plan.outflow[mmda] as number) + (plan.outflow[savings] as number));
    // The plan can be carried out as it stands.
    applyDepositFlows(catalog, bank.deposits, bank.ledger, 0, plan.inflow, plan.outflow, { rateIn: plan.inflowRate, rateOut: plan.outflowRate });
    closePeriod(catalog.chart, bank.ledger);
    expect(checkBank(catalog, bank)).toEqual([]);
    // No run, nothing taken.
    const untouched = createDepositPlan(catalog);
    expect(planRun(catalog, rules, bank.deposits, untouched, 0)).toBe(0);
    expect(Array.from(untouched.outflow).every((amount) => amount === 0)).toBe(true);
  });

  it('never takes more than the plan has left in an account', () => {
    const bank = newBank();
    funded(bank, 'mmda', 'commercial', 10_000_000);
    const plan = createDepositPlan(catalog);
    const mmda = deposit('mmda') * S + segment('commercial');
    plan.outflow[mmda] = $(6_000_000);
    plan.shiftOut[mmda] = $(3_500_000);
    const fled = planRun(catalog, rules, bank.deposits, plan, 1);
    expect(fled).toBe($(500_000));
    expect((plan.outflow[mmda] as number) + (plan.shiftOut[mmda] as number)).toBe($(10_000_000));
  });
});

describe('funding in a run', () => {
  const running: FundingStanding = { ...ORDINARY_STANDING, run: true };
  const first: FundingStanding = { ...running, windowInTime: rules.run.windowInTimeShare };
  /** A bank with $28.5M of capital and $100M of deposits, $110M of it in notes held to maturity. */
  const bank = () => {
    const made = newBank();
    funded(made, 'mmda', 'commercial', 100_000_000);
    buySecurities(catalog, made.securities, made.ledger, 0, rates, { classIndex: note, designation: 'htm', maturityMonths: 120, amount: $(110_000_000) });
    return made;
  };

  it('finds other banks’ lines pulled and brokers gone, as in the stress scenario its survival is reckoned on', () => {
    const made = bank();
    const waterfall = houseWaterfall(catalog);
    const calm = fundingRoom(catalog, made, rates, ORDINARY_STANDING, waterfall);
    const inRun = fundingRoom(catalog, made, rates, running, waterfall);
    expect(calm.fedFunds).toBeGreaterThan(0);
    expect(calm.brokered).toBeGreaterThan(0);
    expect(inRun).toMatchObject({ fedFunds: 0, brokered: 0 });
    expect(inRun.discountWindow).toBe(calm.discountWindow);
    // The config says which steps hold.
    for (const entry of bankConfig.liquidity.waterfall.steps) if (!entry.heldInStress) expect(inRun[entry.id]).toBe(0);
  });

  it('borrows at the window what can be pledged in time, in the month a run begins', () => {
    const made = bank();
    const waterfall = steps('fedFunds', 'discountWindow');
    const room = fundingRoom(catalog, made, rates, running, waterfall).discountWindow;
    expect(fundingRoom(catalog, made, rates, first, waterfall).discountWindow).toBe(Math.floor(room * rules.run.windowInTimeShare));
    // Short by more than a quarter of what its notes would secure: the first month leaves it short, a later one does not.
    const short = Math.floor(room * 0.6);
    const month = (standing: FundingStanding) => {
      const again = bank();
      beginBorrowingMonth(catalog, again, 0);
      again.deposits.inflow.fill(0);
      settleStock(catalog, again, 0);
      const result = fundBank(catalog, again, 0, rates, standing, { ...houseFundingPlan(catalog, cashBalance(catalog, again) + short), steps: waterfall });
      closePeriod(catalog.chart, again.ledger);
      expect(checkBank(catalog, again)).toEqual([]);
      return { result, owed: again.borrowings.discountWindow, lines: again.borrowed };
    };
    const later = month(running);
    expect(later.result.shortfall).toBe(0);
    expect(later.lines).toBe(0);
    expect(later.owed).toBeGreaterThanOrEqual(short);
    const atOnce = month(first);
    expect(atOnce.owed).toBeLessThanOrEqual(Math.floor(room * rules.run.windowInTimeShare) + 1);
    expect(atOnce.result.shortfall).toBeGreaterThan(short * 0.5);
    // In ordinary times its lines come first.
    expect(month(ORDINARY_STANDING).lines).toBeGreaterThan(0);
  });

  it('borrows against securities at what they cost while the emergency facility is open', () => {
    const made = bank();
    // Yields a point and a half higher: the notes are worth less than they cost.
    const higher = { ...rates, curveYields: rates.curveYields.map((y) => y + 0.015) };
    const marked = collateralPosition(catalog, made, higher);
    const atCost = collateralPosition(catalog, made, higher, undefined, true);
    expect(marked.heldToMaturity).toBeLessThan($(105_000_000));
    expect(marked.room.discountWindow).toBeLessThan(marked.heldToMaturity);
    expect(atCost.room.discountWindow).toBeGreaterThanOrEqual($(110_000_000) - 2);
    expect(atCost.room.discountWindow).toBeLessThanOrEqual($(110_000_000));
    // The other lenders lend as they did.
    expect(atCost.room.repurchase).toBe(marked.room.repurchase);
    const waterfall = houseWaterfall(catalog);
    expect(fundingRoom(catalog, made, higher, { ...ORDINARY_STANDING, facility: true }, waterfall).discountWindow).toBeGreaterThan(fundingRoom(catalog, made, higher, ORDINARY_STANDING, waterfall).discountWindow);
  });
});

describe('the stress scenario of the survival horizon', () => {
  const measured = (bank: PlayerBank, standing: FundingStanding = ORDINARY_STANDING, waterfall = houseWaterfall(catalog)) => liquidityMeasures(catalog, bank, rates, standing, waterfall);

  it('opens with the worst run on what is uninsured and unsecured, and the window lending what can be pledged in time', () => {
    const bank = newBank();
    funded(bank, 'mmda', 'commercial', 200_000_000);
    buySecurities(catalog, bank.securities, bank.ledger, 0, rates, { classIndex: note, designation: 'htm', maturityMonths: 120, amount: $(215_000_000) });
    const measures = measured(bank);
    const runnable = runnableDeposits(catalog, bank.deposits).uninsured;
    const severity = worstSeverity(rules);
    const firstMonth = runnable * severity + ($(200_000_000) - runnable) * Math.max(bankConfig.liquidity.stress.runoffPerMonth.insured, severity * rules.run.insuredShare);
    expect(measures.stressFirstMonth).toBe(Math.round(firstMonth));
    // What it could draw on over the scenario would cover the first month; what can be pledged in time does not.
    expect(measures.stressSources).toBeGreaterThan(measures.stressFirstMonth);
    expect(measures.survivalDays).toBeLessThan(30);
    // The same bank funded by households' insured savings outlasts the first month.
    const insured = newBank();
    funded(insured, 'savings', 'consumerSavings', 200_000_000);
    buySecurities(catalog, insured.securities, insured.ledger, 0, rates, { classIndex: note, designation: 'htm', maturityMonths: 120, amount: $(215_000_000) });
    expect(measured(insured).survivalDays).toBeGreaterThan(90);
    // Secured deposits leave as insured ones do, though they count as uninsured.
    const publicFunds = newBank();
    funded(publicFunds, 'public_funds', 'publicFunds', 50_000_000);
    const held = measured(publicFunds);
    expect(held.uninsuredShare).toBeGreaterThan(0.9);
    expect(held.stressFirstMonth).toBeLessThan($(50_000_000) * 0.1);
  });

  it('has the dealer call for what a jump in rates would cost the bank’s swaps', () => {
    const bank = newBank();
    funded(bank, 'mmda', 'commercial', 50_000_000);
    expect(dealerCall(catalog, bank, rates, 0.01)).toBe(0);
    const before = measured(bank).stressFirstMonth;
    const written = openHedge(catalog, bank, 0, rates, { instrument: 'payFixedSwap', notional: $(20_000_000), termMonths: 60 }, $(20_000_000));
    expect(written).toBe($(20_000_000));
    const call = dealerCall(catalog, bank, rates, bankConfig.liquidity.stress.rateMove);
    // A point's fall costs a five-year swap that pays fixed about four and a half points of its notional.
    expect(call).toBeGreaterThan($(20_000_000) * 0.03);
    expect(call).toBeLessThan($(20_000_000) * 0.06);
    expect(dealerCall(catalog, bank, rates, 0)).toBe(0);
    expect(measured(bank).stressFirstMonth).toBe(before + call);
  });
});

describe('alarm and the emergency facility', () => {
  it('fades by half a month, is raised by runs at large banks and by stress among banks, and is stopped by the facility', () => {
    const runs = createRunsState();
    const { contagion, facility } = rules;
    expect(stepAlarm(rules, runs, contagion.systemicShareOfDeposits / 4, null)).toBe(false);
    expect(runs.panic).toBeCloseTo(0.25, 12);
    stepAlarm(rules, runs, 0, null);
    expect(runs.panic).toBeCloseTo(0.25 * contagion.persistence, 12);
    stepAlarm(rules, runs, 1, null);
    expect(runs.panic).toBe(1);
    noteMarketStress(rules, runs, 0.4);
    expect(runs.panic).toBe(1);
    runs.panic = 0.1;
    noteMarketStress(rules, runs, 0.4);
    expect(runs.panic).toBeCloseTo(0.4 * contagion.marketStressShare, 12);
    expect(alarm(runs)).toBe(runs.panic);
    // Below the level it opens at, never; without a draw, never; at it, in most months.
    expect(stepAlarm(rules, runs, 0, derivedRng(7n, 'events', 0, 0))).toBe(false);
    let opened = 0;
    for (let month = 0; month < 200; month++) {
      const state = createRunsState();
      state.panic = 1;
      expect(stepAlarm(rules, state, 0, null)).toBe(false);
      state.panic = 1;
      if (stepAlarm(rules, state, 1, derivedRng(7n, 'events', 0, month))) {
        opened += 1;
        expect(state.facilityMonths).toBe(facility.months);
        // Open, it stops the alarm from reaching any score, and counts down.
        expect(alarm(state)).toBe(0);
        expect(stepAlarm(rules, state, 1, derivedRng(7n, 'events', 0, month + 1))).toBe(false);
        expect(state.facilityMonths).toBe(facility.months - 1);
      }
    }
    expect(opened / 200).toBeGreaterThan(facility.chancePerMonth - 0.12);
    expect(opened / 200).toBeLessThan(facility.chancePerMonth + 0.12);
  });
});

describe('runs among the other banks', () => {
  const model = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture(), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }));
  const parts: IndustryFundingParts = { runs: rules, borrowing: bankConfig.borrowing, capital: bankConfig.capital, loans: loanProducts };
  const scorer = createIndustryRuns(model, parts);
  const L = model.sheet.count;
  const line = (name: string) => model.sheet.columns.indexOf(name);
  const ALDER = 0;
  /** Makes a bank's deposits all uninsured, thins its equity by $60 million and puts its securities far under water. */
  const fragile = (state: ReturnType<typeof createIndustryState>, bank: number) => {
    state.uninsured[bank] = bankDeposits(model, state, bank).domestic;
    state.securitiesGain[bank] = -60 * M;
    state.sheet[bank * L + line('otherLiabilities')] = (state.sheet[bank * L + line('otherLiabilities')] as number) + 60 * M;
    state.sheet[bank * L + line('retainedEarnings')] = (state.sheet[bank * L + line('retainedEarnings')] as number) - 60 * M;
  };
  const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false };

  it('scores each bank on its balance sheet and its filings', () => {
    const state = createIndustryState(model, rates);
    const traits = scorer.traits(state, ALDER);
    const held = bankDeposits(model, state, ALDER);
    expect(traits.uninsuredShare).toBeCloseTo(Math.max(0, held.uninsuredShare - held.publicFunds / held.domestic), 12);
    expect(traits.equityToAssets).toBeGreaterThan(0.05);
    expect(traits.equityToAssets).toBeLessThan(0.2);
    expect(traits.lossShareOfEquity).toBe(0);
    expect(traits.assets).toBeGreaterThan(700 * M);
    expect(scorer.runnableShare(state, ALDER)).toBe(traits.uninsuredShare);
    const month = scorer.step(state, 0, (bank) => rng(bank), true);
    expect(month).toMatchObject({ begun: 0, running: 0 });
    expect(month.deposits).toBeGreaterThan(held.domestic);
    expect(state.runScore[ALDER]).toBeCloseTo(runScore(rules, traits, 0), 5);
    expect(state.runScore[ALDER]).toBeLessThan(rules.score.watch);
    // Every bank's capital is now as it last reported it.
    expect(state.runEquity[ALDER]).toBeCloseTo(traits.equityToAssets, 6);
  });

  it('reads a bank’s capital when it reports, and runs on it then', () => {
    const state = createIndustryState(model, rates);
    scorer.step(state, 0, null, true);
    fragile(state, ALDER);
    // Between reports depositors know of the uninsured money and not of the marks.
    scorer.step(state, 0, (bank) => rng(bank), false);
    expect(state.runMonths[ALDER]).toBe(0);
    expect(state.runEquityAllIn[ALDER]).toBeGreaterThan(0.05);
    // No draw, no run.
    scorer.step(state, 0, null, true);
    expect(state.runScore[ALDER]).toBeGreaterThan(rules.score.certain);
    expect(state.runMonths[ALDER]).toBe(0);
    const month = scorer.step(state, 0, (bank) => rng(bank), false);
    expect(month).toMatchObject({ begun: 1, running: 1 });
    expect(month.begunDeposits).toBe(bankDeposits(model, state, ALDER).domestic);
    expect(state.runMonths[ALDER]).toBe(1);
    expect(state.runRate[ALDER]).toBeGreaterThan(0.2);
    expect(scorer.leavingShare(state, ALDER)).toBeCloseTo(state.runRate[ALDER] as number, 6);
    expect(scorer.leavingShare(state, 1)).toBe(0);
  });

  it('takes a run’s month off a bank’s balance sheet where no market holds its deposits, and the uninsured first', () => {
    const month = createIndustryMonth(model, parts);
    const state = createIndustryState(model, rates);
    const calm = createIndustryState(model, rates);
    fragile(state, ALDER);
    month.runs?.step(state, 0, (bank) => rng(bank), true);
    const rate = state.runRate[ALDER] as number;
    expect(rate).toBeGreaterThan(0);
    const before = bankDeposits(model, state, ALDER);
    // Decided as in a replay: in a game the fragile bank, its capital $60M down, would also hold its growth under its capital target.
    month.decide(state, rates, undefined, null, false);
    month.resolve(state, env);
    month.decide(calm, rates, undefined, null, false);
    month.resolve(calm, env);
    const after = bankDeposits(model, state, ALDER);
    const grown = bankDeposits(model, calm, ALDER).domestic / before.domestic;
    expect(after.domestic).toBeCloseTo(before.domestic * (1 - rate) * grown, 0);
    expect(state.runFled[ALDER]).toBeCloseTo(before.domestic * rate, 2);
    expect(state.uninsured[ALDER]).toBeCloseTo(after.domestic, 0);
    // The other banks are untouched by it.
    expect(bankDeposits(model, state, 1).domestic).toBe(bankDeposits(model, calm, 1).domestic);
    expect(industryFailures(model, state)).toEqual([]);
    const view = industryRuns(model, state, 5, rules.score.watch);
    expect(view).toMatchObject({ banks: model.count, running: 1 });
    expect(view.largest[0]).toMatchObject({ bank: ALDER, months: 1 });
    expect(view.fled).toBeCloseTo(before.domestic * rate, 2);
  });

  it('lends a bank what its lines and its collateral would raise, and counts the rest as emergency borrowing', () => {
    const state = createIndustryState(model, rates);
    const assets = scorer.traits(state, ALDER).assets;
    const sound = scorer.capacity(state, ALDER, assets, false);
    // Lines of a tenth of assets, securities less a haircut, loans at what a lender advances on each kind.
    expect(sound).toBeGreaterThan(assets * 0.4);
    expect(sound).toBeLessThan(assets * 0.9);
    // Under water, its securities secure less; at the facility they secure what they cost.
    state.securitiesGain[ALDER] = -30 * M;
    const marked = scorer.capacity(state, ALDER, assets, false);
    expect(marked).toBeCloseTo(sound - 30 * M * (1 - bankConfig.borrowing.collateral.securities.discountWindow.standard), 0);
    expect(scorer.capacity(state, ALDER, assets, true)).toBeCloseTo(sound + 100 * M * bankConfig.borrowing.collateral.securities.discountWindow.standard, 0);
    // A bank with its capital gone has no lender but those it already owes.
    state.sheet[ALDER * L + line('retainedEarnings')] = (state.sheet[ALDER * L + line('retainedEarnings')] as number) - 200 * M;
    state.sheet[ALDER * L + line('cash')] = (state.sheet[ALDER * L + line('cash')] as number) - 200 * M;
    expect(scorer.capacity(state, ALDER, assets - 200 * M, false)).toBe(40 * M);

    // Such a bank, run on: what it must borrow beyond that is emergency borrowing, and costs more.
    const month = createIndustryMonth(model, parts);
    const plain = createIndustryMonth(model);
    const run = createIndustryState(model, rates);
    const drained = (target: ReturnType<typeof createIndustryState>) => {
      target.sheet[ALDER * L + line('retainedEarnings')] = (target.sheet[ALDER * L + line('retainedEarnings')] as number) - 55 * M;
      target.sheet[ALDER * L + line('cash')] = 0;
      target.sheet[ALDER * L + line('secTreasuryAgency')] = (target.sheet[ALDER * L + line('secTreasuryAgency')] as number) - 15 * M;
      target.securities.fill(0, ALDER * model.securitiesBuckets.length, (ALDER + 1) * model.securitiesBuckets.length);
      target.securities[ALDER * model.securitiesBuckets.length] = 85 * M;
      fragile(target, ALDER);
    };
    drained(run);
    month.runs?.step(run, 0, (bank) => rng(bank), true);
    expect(run.runMonths[ALDER]).toBe(1);
    month.decide(run, rates);
    month.resolve(run, env);
    expect(run.emergency[ALDER]).toBeGreaterThan(50 * M);
    expect(run.emergency[ALDER]).toBeLessThanOrEqual(run.sheet[ALDER * L + line('otherBorrowings')] as number);
    expect(industryFailures(model, run)).toEqual([]);
    expect(industryRuns(model, run).onEmergency).toBe(1);
    const expense = (target: ReturnType<typeof createIndustryState>) => target.results[(((target.resultsAt + 11) % 12) * model.count + ALDER) * 11 + 1] as number;
    const owed = run.emergency[ALDER] as number;
    const first = expense(run);
    month.runs?.step(run, 0, null, false);
    month.decide(run, rates);
    month.resolve(run, env);
    // A month on emergency borrowing costs its spread over what the bank pays to borrow.
    expect(expense(run)).toBeGreaterThan(first + (owed * rules.otherBanks.emergencySpread * 30) / 365 - 200_000);
    // Built without the config for it, a month has no runs and no limit on what a bank borrows.
    expect(plain.runs).toBeNull();
    const old = createIndustryState(model, rates);
    drained(old);
    plain.decide(old, rates);
    plain.resolve(old, env);
    expect(old.emergency[ALDER]).toBe(0);
    expect(old.runFled[ALDER]).toBe(0);
  });

  it('takes a run out of the county markets, the uninsured kinds of depositor most, and keeps every market tied to its banks', () => {
    const markets = buildMarketModel(marketStructureConfig, marketDynamicsConfig, model, marketsFixture());
    const clearing = createDepositClearing(marketDynamicsConfig, markets, model);
    const month = createIndustryMonth(model, parts);
    const play = (run: boolean) => {
      const banks = createIndustryState(model, rates);
      const held = createMarketState(markets, model, banks);
      if (run) fragile(banks, ALDER);
      month.runs?.step(banks, 0, (bank) => rng(bank), true);
      month.decide(banks, rates);
      const running = month.runs;
      const factors = clearing.clear(held, banks, null, undefined, running ? { uninsuredShare: catalog.uninsuredShare, insuredShare: rules.run.insuredShare, runnableShare: (bank) => running.runnableShare(banks, bank) } : undefined);
      month.resolve(banks, { ...env, depositLineFactor: factors });
      return { banks, held };
    };
    const calm = play(false);
    const run = play(true);
    const rate = run.banks.runRate[ALDER] as number;
    expect(rate).toBeGreaterThan(0);
    const before = bankDeposits(model, createIndustryState(model, rates), ALDER).domestic;
    // All its deposits were uninsured: the month's share of them is gone, from its books and from its counties.
    expect(run.banks.runFled[ALDER]).toBeCloseTo(before * rate, -2);
    const lost = bankDeposits(model, calm.banks, ALDER).domestic - bankDeposits(model, run.banks, ALDER).domestic;
    expect(lost).toBeGreaterThan(before * rate * 0.9);
    expect(lost).toBeLessThan(before * rate * 1.1);
    const total = (state: typeof run.held) => Array.from(state.segments).reduce((sum, amount) => sum + amount, 0);
    expect(total(calm.held) - total(run.held)).toBeGreaterThan(before * rate * 0.8);
    expect(industryFailures(model, run.banks)).toEqual([]);
    // Only deposits were cleared here: the loan markets were left as they started.
    expect(marketFailures(markets, model, run.held, run.banks, 50).filter((failure) => failure.includes('deposits'))).toEqual([]);
    // A bank whose deposits are a quarter uninsured loses its larger depositors' money more than its households'.
    const banks = createIndustryState(model, rates);
    const held = createMarketState(markets, model, banks);
    banks.uninsured[ALDER] = bankDeposits(model, banks, ALDER).domestic * 0.25;
    banks.runRate[ALDER] = 0.5;
    const start = Float64Array.from(held.deposits);
    clearing.clear(held, banks, null, undefined, { uninsuredShare: catalog.uninsuredShare, insuredShare: rules.run.insuredShare, runnableShare: (bank) => scorer.runnableShare(banks, bank) });
    const K = markets.segments.length;
    const commercial = markets.segments.indexOf('commercial');
    const household = markets.segments.indexOf('consumerTransaction');
    const branch = Array.from({ length: markets.holders }, (_, h) => h).find((h) => markets.holderKind[h] === 0 && markets.holderOwner[h] === ALDER && (start[h * K + commercial] as number) > 0 && (start[h * K + household] as number) > 0) as number;
    const kept = (s: number) => (held.deposits[branch * K + s] as number) / (start[branch * K + s] as number);
    expect(kept(commercial)).toBeLessThan(kept(household) - 0.1);
  });
});

describe('runs in a game', () => {
  const frozen = createEngine(bankConfig, { checkInvariants: true });
  /** A bank that loses money, which depositors weigh. */
  const losing = createEngine(COSTLY, { checkInvariants: true });
  const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'RUNS-1', bankName: 'Tidewater Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, ...over });
  const deposits = (game: GameState) => game.summaries.at(-1)?.deposits ?? 0;
  /** A bank two years old, with its depositors made as frightened as they can be: its score is measured again at the month's end. */
  const frightened = () => {
    const game = frozen.newGame(setup());
    frozen.advance(game, { target: { months: 24 }, stopOn: [] });
    game.runs.player.score = runsConfig.score.certain + 1;
    return game;
  };

  it('opens calm, scores the bank each month and reads its capital each quarter', () => {
    const game = frozen.newGame(setup());
    expect(game.runs).toMatchObject({ panic: 0, facilityMonths: 0, player: { score: 0, months: 0, rate: 0 } });
    frozen.advance(game, { target: { months: 5 }, stopOn: [] });
    const view = frozen.runs(game);
    expect(view.standing).toBe('calm');
    expect(view.score).toBeLessThan(0);
    expect(view.terms.map((entry) => entry.id)).toEqual([...RUN_TERMS]);
    expect(view.terms.reduce((sum, entry) => sum + entry.adds, 0)).toBeCloseTo(view.score, 12);
    expect(view).toMatchObject({ run: null, chance: 0, alarm: 0, facility: { open: false }, otherBanks: null });
    expect(view.worstFirstMonth).toBeCloseTo(view.exposed * worstSeverity(rules), 6);
    // Reported at the end of September and of December: in November it is September's.
    const reported = Array.from(game.runs.player.reported);
    expect(reported[0]).toBeGreaterThan(0.3);
    expect(reported[0]).not.toBeCloseTo(view.traits.equityToAssets, 6);
    frozen.advanceMonth(game);
    expect(game.runs.player.reported[0]).toBeCloseTo(frozen.runs(game).traits.equityToAssets, 12);
  });

  it('runs on a bank whose depositors are frightened: money leaves within the month, the waterfall answers, and it ends when they are calm again', () => {
    const game = frightened();
    const calm = structuredClone(game);
    calm.runs.player.score = 0;
    const before = deposits(game);
    const exposedBefore = runnableDeposits(frozen.catalog, game.bank.deposits).uninsured;
    const turn = frozen.advanceMonth(game);
    frozen.advanceMonth(calm);
    const run = turn.alerts.find((alert) => alert.kind === 'depositRun');
    expect(run).toMatchObject({ severity: 'red' });
    const own = game.runs.player;
    expect(own.months).toBe(1);
    expect(own.fled).toBe(run?.amount);
    expect(own.rate).toBe(run?.ratio);
    // A run this certain takes at least four tenths of what is uninsured, and a little of the rest.
    expect(own.fled).toBeGreaterThan(exposedBefore * 0.4);
    expect(deposits(calm) - deposits(game)).toBeGreaterThan(own.fled * 0.95);
    expect(deposits(game)).toBeLessThan(before);
    expect(frozen.runs(game)).toMatchObject({ standing: 'running', chance: 0, run: { months: 1, fledInRun: own.fled / 100 } });
    // No line from another bank was drawn on in it.
    expect(game.bank.borrowed).toBe(0);
    expect(game.status).toBe('active');
    // Its depositors look again at the month's end, find a sound bank, and the run is over.
    expect(own.score).toBeLessThan(rules.score.watch);
    const next = frozen.advanceMonth(game);
    expect(next.alerts.find((alert) => alert.kind === 'depositRunEnded')).toMatchObject({ amount: own.fledInRun });
    expect(game.runs.player.months).toBe(0);
    expect(next.alerts.some((alert) => alert.kind === 'depositRun')).toBe(false);
  });

  it('draws no run in a forecast, and carries one under way through it', () => {
    const game = frightened();
    const hash = frozen.hash(game);
    const calm = structuredClone(game);
    calm.runs.player.score = 0;
    // A forecast draws nothing: frightened or not, the months ahead are the same.
    expect(frozen.project(game, 6)).toEqual(frozen.project(calm, 6));
    expect(frozen.hash(game)).toBe(hash);
    // A run under way goes on in it, by its own arithmetic.
    game.runs.player.months = 1;
    game.runs.player.severity = 0.5;
    const ahead = frozen.project(game, 3);
    expect(ahead[0]?.deposits).toBeLessThan((frozen.project(calm, 3)[0]?.deposits ?? 0) * 0.98);
  });

  it('tells a bank when its depositors grow uneasy, once', () => {
    const game = losing.newGame(setup({ businessModel: 'commercial' }));
    losing.advance(game, { target: { months: 12 }, stopOn: [] });
    // Its capital reported as all but gone (July, with no report due until September), and a year of losses: the month's end finds its depositors uneasy.
    game.runs.player.reported.fill(0.001);
    const first = losing.advanceMonth(game);
    expect(game.runs.player.score).toBeGreaterThanOrEqual(rules.score.watch);
    expect(first.alerts.find((alert) => alert.kind === 'runRiskElevated')).toMatchObject({ severity: 'amber', ratio: game.runs.player.score });
    expect(game.runs.player.uneasy).toBe(1);
    expect(losing.runs(game).standing).not.toBe('calm');
    // Still uneasy a month on, it is not told again.
    const second = losing.advanceMonth(game);
    expect(second.alerts.some((alert) => alert.kind === 'runRiskElevated')).toBe(false);
  });

  it('replays a December run across the tax reset and January recovery', () => {
    const live = frozen.newGame(setup());
    frozen.advance(live, { target: { months: 29 }, stopOn: [] });
    expect(live.bank.tax.ytdTaxableIncome).not.toBe(0);
    live.runs.player.score = runsConfig.score.certain + 1;
    let resumed = frozen.load(frozen.save(live));
    for (const event of ['depositRun', 'depositRunEnded']) {
      const actual = frozen.advanceMonth(live);
      expect(actual.alerts.map(alert => alert.kind)).toContain(event);
      expect(frozen.advanceMonth(resumed)).toEqual(actual);
      expect(frozen.hash(resumed)).toBe(frozen.hash(live));
      expect(live.status).toBe('active');
      if (event === 'depositRun') {
        expect(live.runs.player.fled).toBeGreaterThan(0);
        expect(live.bank.tax.ytdTaxableIncome).toBe(0);
        resumed = frozen.load(frozen.save(resumed));
      } else {
        expect(live.bank.tax.ytdTaxableIncome).not.toBe(0);
      }
    }
  });

  it('keeps the run in a save', () => {
    const game = frightened();
    frozen.advanceMonth(game);
    const reopened = frozen.load(frozen.save(game));
    expect(frozen.hash(reopened)).toBe(frozen.hash(game));
    expect(reopened.runs).toEqual(game.runs);
    frozen.advanceMonth(game);
    frozen.advanceMonth(reopened);
    expect(frozen.hash(reopened)).toBe(frozen.hash(game));
  });

  it('runs on the other banks in their county markets, takes fright with them and opens the facility', () => {
    const engine = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
    const game = engine.newGame({ seed: 'RUNS-2', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
    const banks = game.industry as NonNullable<GameState['industry']>;
    const model = engine.industry as NonNullable<typeof engine.industry>;
    engine.advanceMonth(game);
    expect(game.runs.running).toBe(0);
    // The largest of them, with every deposit uninsured and its securities far under water: its next report starts a run.
    const largest = Array.from({ length: model.count }, (_, b) => b).sort((a, b) => bankDeposits(model, banks, b).domestic - bankDeposits(model, banks, a).domestic)[0] as number;
    banks.uninsured[largest] = bankDeposits(model, banks, largest).domestic;
    banks.securitiesGain[largest] = -bankDeposits(model, banks, largest).domestic * 0.2;
    const before = bankDeposits(model, banks, largest).domestic;
    const alerts: string[] = [];
    for (let month = 0; month < 4 && (banks.runMonths[largest] as number) === 0; month++) alerts.push(...engine.advanceMonth(game).alerts.map((alert) => alert.kind));
    expect(banks.runMonths[largest]).toBeGreaterThan(0);
    expect(bankDeposits(model, banks, largest).domestic).toBeLessThan(before * 0.9);
    expect(banks.runFled[largest]).toBeGreaterThan(before * 0.1);
    // It holds most of this small industry's deposits: depositors everywhere take fright, the player hears of it, and the facility opens within months.
    expect(alerts).toContain('banksRunOn');
    expect(game.runs.panic).toBe(1);
    expect(engine.runs(game).otherBanks).toMatchObject({ running: 1 });
    for (let month = 0; month < 12 && game.runs.facilityMonths === 0; month++) {
      game.runs.panic = 1;
      alerts.push(...engine.advanceMonth(game).alerts.map((alert) => alert.kind));
    }
    expect(alerts).toContain('emergencyFacilityOpened');
    expect(game.runs.facilityMonths).toBeGreaterThan(0);
    expect(engine.runs(game)).toMatchObject({ alarm: 0, facility: { open: true } });
    // Every invariant held through it, and a save of it opens.
    expect(engine.hash(engine.load(engine.save(game)))).toBe(engine.hash(game));
  });
});
