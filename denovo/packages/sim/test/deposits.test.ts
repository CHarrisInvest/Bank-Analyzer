import { bankConfig, depositBehaviorConfig as behavior, marketDynamicsConfig as dynamics } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  accrueDepositInterest,
  applyDepositFlows,
  beginDepositMonth,
  buildCatalog,
  capitalize,
  cashBalance,
  checkBank,
  closePeriod,
  costOfInterestBearing,
  createDepositPlan,
  createEngine,
  createPlayerBank,
  DEPOSIT_MARKET,
  DM,
  guestDepositPull,
  incomeStatement,
  marketRatesFromMacro,
  money,
  paidRate,
  plainDepositTerms,
  planMixShift,
  planMoneyFunds,
  priceDeposits,
  rateMoney,
  recordDepositCosts,
  segmentTerms,
  shiftDeposits,
  shiftedLines,
  tierAdd,
  type GameState,
  type NewGameSetup,
  type PlayerBank,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const $ = money.fromDollars;
const catalog = buildCatalog(bankConfig);
const S = catalog.depositSegments.length;
const P = catalog.deposits.length;
const K = catalog.depositKinds.length;
const product = (id: string) => catalog.deposits.findIndex((p) => p.id === id);
const segment = (id: string) => catalog.depositSegments.findIndex((entry) => entry.id === id);
const kind = (id: string) => catalog.depositKinds.indexOf(id as (typeof catalog.depositKinds)[number]);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
/** The policy rate the test banks open at: their depositors' holdings are as measured there. */
const REFERENCE = 0.0363;
const cells = () => new Float64Array(P * S);
const perProduct = () => new Float64Array(P);

function newBank(): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  bank.deposits.shiftReference = REFERENCE;
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
}
/** A bank with deposits already on its books: `[product, segment, dollars, dollars of it that came for the rate]`. */
function funded(holdings: readonly (readonly [string, string, number, number?])[], set: (bank: PlayerBank) => void = () => {}): PlayerBank {
  const bank = newBank();
  set(bank);
  const inflow = cells();
  const rateIn = cells();
  for (const [id, who, dollars, forRate] of holdings) {
    inflow[product(id) * S + segment(who)] = $(dollars);
    rateIn[product(id) * S + segment(who)] = $(forRate ?? 0);
  }
  beginDepositMonth(catalog, bank.deposits, bank.ledger, 0, perProduct());
  applyDepositFlows(catalog, bank.deposits, bank.ledger, 0, inflow, cells(), { rateIn });
  accrueDepositInterest(catalog, bank.deposits, bank.ledger, 0);
  closePeriod(catalog.chart, bank.ledger);
  return bank;
}
const month = (bank: PlayerBank, period: number, renew = perProduct(), terms: Parameters<typeof beginDepositMonth>[5] = {}) => {
  beginDepositMonth(catalog, bank.deposits, bank.ledger, period, renew, terms);
  applyDepositFlows(catalog, bank.deposits, bank.ledger, period, cells(), cells());
  accrueDepositInterest(catalog, bank.deposits, bank.ledger, period);
  closePeriod(catalog.chart, bank.ledger);
};

describe('money that came for the rate, in a county’s clearing', () => {
  const faced = new Array<number>(DEPOSIT_MARKET.length).fill(0);
  faced[DM.branchHeld] = 300e6;
  faced[DM.presence] = 3;
  faced[DM.localRate] = 0.02;
  faced[DM.dispersion] = 0.01;
  const plain = { rateShare: 0, attrition: 1, matched: 0, newMoney: 0, appeal: 1 };
  const pull = (rate: number, terms?: Parameters<typeof guestDepositPull>[8]) => guestDepositPull(dynamics, 'consumerSavings', faced, 0, 100e6, rate, 1, 300e6, terms);

  it('leaves at its own pace, and much faster once the bank pays below the market', () => {
    const setting = dynamics.deposits.segments.consumerSavings;
    const { churnPerYear, attritionSensitivity } = dynamics.deposits.rateMoney;
    // With nothing said, and with terms that say nothing, a bank's balances are all relationship money.
    expect(pull(0.02, plain)).toEqual(pull(0.02));
    expect(pull(0.02).lostRate).toBe(0);
    const half = pull(0.02, { ...plain, rateShare: 0.5 });
    expect(half.lostRate).toBeCloseTo((50e6 * churnPerYear) / 12, 6);
    expect(half.lost).toBeCloseTo((50e6 * churnPerYear) / 12 + (50e6 * (setting?.churnPerYear ?? 0)) / 12, 6);
    // Half a dispersion below the market: each kind of money answers by its own sensitivity.
    const below = pull(0.015, { ...plain, rateShare: 0.5 });
    expect(below.lostRate / half.lostRate).toBeCloseTo(Math.exp(attritionSensitivity * 0.5), 9);
    expect((below.lost - below.lostRate) / (half.lost - half.lostRate)).toBeCloseTo(Math.exp((setting?.attritionSensitivity ?? 0) * 0.5), 9);
    expect(below.lostRate / 50e6).toBeLessThanOrEqual(dynamics.deposits.maxAttritionPerMonth);
  });

  it('answers to a relationship rate, to bankers who match the market, and to a rate for new money', () => {
    const below = pull(0.015, plain);
    // A relationship rate slows the leaving of relationship money; matching half the gap halves how far below the market customers find the bank.
    expect(pull(0.015, { ...plain, attrition: 0.8 }).lost).toBeCloseTo(below.lost * 0.8, 6);
    expect(pull(0.015, { ...plain, matched: 0.5 }).lost).toBeCloseTo(pull(0.0175, plain).lost, 6);
    expect(pull(0.015, { ...plain, matched: 1 }).lost).toBeCloseTo(pull(0.02, plain).lost, 6);
    // A rate for new money draws as a higher rate would, and loses as the old one does; what it draws over the market's rate comes for the rate.
    const promoted = pull(0.02, { ...plain, newMoney: 0.005 });
    expect(promoted.pull).toBeCloseTo(pull(0.025).pull, 6);
    expect(promoted.lost).toBe(pull(0.02).lost);
    expect(promoted.drawn).toBeCloseTo(1 - Math.exp(-(dynamics.deposits.segments.consumerSavings?.priceSensitivity ?? 0) * 0.5), 12);
    expect(pull(0.02).drawn).toBe(0);
    expect(pull(0.015).drawn).toBe(0);
    // What a bank charges on its accounts multiplies its pull on new money, and leaves what it loses to the pace of leaving.
    expect(pull(0.02, { ...plain, appeal: 0.85 }).pull).toBeCloseTo(pull(0.02).pull * 0.85, 6);
    expect(pull(0.02, { ...plain, appeal: 0.85 }).lost).toBe(pull(0.02).lost);
  });
});

describe('the deposit book, by why the money came', () => {
  it('keeps what came for the rate apart, takes withdrawals from it as told, and lets it settle', () => {
    const bank = funded([['savings', 'consumerSavings', 1_000_000, 400_000]], (made) => (made.deposits.rate[product('savings')] = 0));
    const { deposits } = bank;
    const cell = product('savings') * S + segment('consumerSavings');
    expect(deposits.rateBalance[cell]).toBe($(400_000));
    expect(rateMoney(catalog, deposits, product('savings'))).toBe($(400_000));
    // A fifth of it a year comes to stay for the relationship.
    beginDepositMonth(catalog, deposits, bank.ledger, 1, perProduct());
    const settled = Math.round(($(400_000) * behavior.rateMoney.settlesPerYear) / 12);
    expect(deposits.rateBalance[cell]).toBe($(400_000) - settled);
    // Withdrawals: the part named comes out of it; left unnamed, its share.
    const out = cells();
    const rateOut = cells();
    out[cell] = $(100_000);
    rateOut[cell] = $(100_000);
    applyDepositFlows(catalog, deposits, bank.ledger, 1, cells(), out, { rateOut });
    expect(deposits.rateBalance[cell]).toBe($(300_000) - settled);
    expect(deposits.segmentBalance[cell]).toBe($(900_000));
    accrueDepositInterest(catalog, deposits, bank.ledger, 1);
    closePeriod(catalog.chart, bank.ledger);
    beginDepositMonth(catalog, deposits, bank.ledger, 2, perProduct());
    const before = deposits.rateBalance[cell] as number;
    applyDepositFlows(catalog, deposits, bank.ledger, 2, cells(), out);
    expect(deposits.rateBalance[cell]).toBe(before - Math.round($(100_000) * (before / $(900_000))));
    expect(checkBank(catalog, bank)).toEqual([]);
    // The books say so if more is said to have come for the rate than is there.
    deposits.rateBalance[cell] = $(2_000_000);
    expect(checkBank(catalog, bank).join(' ')).toMatch(/of savings came for the rate/);
  });

  it('renews fewer of the certificates that were bought for their rate', () => {
    const cd = product('cd_3m');
    const bank = funded([['cd_3m', 'consumerTime', 600_000, 200_000]], (made) => (made.deposits.rate[cd] = 0.03));
    const renew = perProduct();
    const rateRenew = perProduct();
    renew[cd] = 0.75;
    rateRenew[cd] = 0.25;
    month(bank, 1, renew, { rateRenewalShare: rateRenew });
    month(bank, 2, renew, { rateRenewalShare: rateRenew });
    // A month's share of it settles before the certificates come due.
    const held = rateMoney(catalog, bank.deposits, cd);
    const forRate = held - Math.round((held * behavior.rateMoney.settlesPerYear) / 12);
    beginDepositMonth(catalog, bank.deposits, bank.ledger, 3, renew, { rateRenewalShare: rateRenew });
    const due = $(600_000);
    const renewed = Math.round((due - forRate) * 0.75) + Math.round(forRate * 0.25);
    expect(bank.deposits.matured[cd]).toBe(due);
    expect(bank.deposits.renewed[cd]).toBe(renewed);
    expect(bank.deposits.balance[cd]).toBe(renewed);
    // What is left of the money that came for the rate is the quarter of it that renewed.
    expect(rateMoney(catalog, bank.deposits, cd)).toBe(Math.round(forRate * 0.25));
    expect(checkBank(catalog, bank)).toEqual([]);
  });

  it('lets holders break a certificate when a better rate is worth more than the penalty', () => {
    const cd = product('cd_60m');
    const bank = funded([['cd_60m', 'consumerTime', 1_000_000]], (made) => (made.deposits.rate[cd] = 0.02));
    const breakRate = perProduct();
    const stays = perProduct();
    // At the rate they have, nobody breaks; nor where the gain is less than the penalty.
    breakRate[cd] = 0.02;
    month(bank, 1, perProduct(), { breakRate, breakStays: stays });
    expect(bank.deposits.brokenEarly[cd]).toBe(0);
    breakRate[cd] = 0.0202;
    month(bank, 2, perProduct(), { breakRate, breakStays: stays });
    expect(bank.deposits.brokenEarly[cd]).toBe(0);
    // Three points more for the 57 months left is worth far more than the penalty: the most that break in a month do.
    breakRate[cd] = 0.05;
    stays[cd] = 0.4;
    bank.deposits.rate[cd] = 0.05;
    const cash = cashBalance(catalog, bank);
    beginDepositMonth(catalog, bank.deposits, bank.ledger, 3, perProduct(), { breakRate, breakStays: stays });
    const broken = $(1_000_000) * behavior.earlyWithdrawal.mostPerMonth;
    const penalty = Math.round((broken * 0.02 * (catalog.deposits[cd]?.earlyWithdrawalPenaltyMonths ?? 0)) / 12);
    const again = Math.round((broken - penalty) * 0.4);
    expect(bank.deposits.brokenEarly[cd]).toBe(broken);
    expect(bank.deposits.penalties[cd]).toBe(penalty);
    expect(bank.deposits.balance[cd]).toBe($(1_000_000) - broken + again);
    // Paid out: what was broken, less the penalty and what was opened again; and last month's interest on the certificates.
    expect(cash - cashBalance(catalog, bank)).toBe(broken - penalty - again + Math.round(($(1_000_000) * 0.02) / 12));
    applyDepositFlows(catalog, bank.deposits, bank.ledger, 3, cells(), cells());
    accrueDepositInterest(catalog, bank.deposits, bank.ledger, 3);
    closePeriod(catalog.chart, bank.ledger);
    expect(checkBank(catalog, bank)).toEqual([]);
    // The penalty is kept against the month's interest expense.
    const expense = incomeStatement(catalog.chart, bank.ledger, 3, 3).totals.interestExpense;
    expect(expense).toBe((bank.deposits.interest[cd] as number) - penalty);
  });

  it('keeps new money on its rate for the months it was promised, and counts the cost in what the product pays', () => {
    const savings = product('savings');
    const bank = funded([['savings', 'consumerSavings', 1_000_000]], (made) => (made.deposits.rate[savings] = 0.01));
    const { deposits } = bank;
    const inflow = cells();
    inflow[savings * S + segment('consumerSavings')] = $(500_000);
    const promoAdd = perProduct();
    const promoMonths = perProduct();
    promoAdd[savings] = 0.02;
    promoMonths[savings] = 5;
    beginDepositMonth(catalog, deposits, bank.ledger, 1, perProduct());
    applyDepositFlows(catalog, deposits, bank.ledger, 1, inflow, cells(), { promoAdd, promoMonths });
    expect(deposits.promoBalance[savings]).toBe($(500_000));
    expect(deposits.promoAdd[savings]).toBeCloseTo(0.02, 12);
    priceDeposits(catalog, deposits, plainDepositTerms(catalog), () => 0);
    expect(deposits.paidAdd[savings]).toBeCloseTo((0.02 * $(500_000)) / (deposits.balance[savings] as number), 12);
    expect(paidRate(catalog, deposits, savings)).toBeCloseTo(0.01 + (0.02 * $(500_000)) / (deposits.balance[savings] as number), 12);
    accrueDepositInterest(catalog, deposits, bank.ledger, 1);
    closePeriod(catalog.chart, bank.ledger);
    // A fifth of it comes off the rate each month, of what is left: all of it is on the product's own rate within the year.
    beginDepositMonth(catalog, deposits, bank.ledger, 2, perProduct());
    expect(deposits.promoBalance[savings]).toBe($(400_000));
    applyDepositFlows(catalog, deposits, bank.ledger, 2, cells(), cells());
    expect(checkBank(catalog, bank)).toEqual([]);
    // Nothing is promoted on checking that pays nothing, or on a certificate.
    const none = funded([['dda_consumer', 'consumerTransaction', 1000], ['cd_12m', 'consumerTime', 1000]]);
    promoAdd.fill(0.02);
    promoMonths.fill(6);
    const more = cells();
    more[product('dda_consumer') * S + segment('consumerTransaction')] = $(1000);
    more[product('cd_12m') * S + segment('consumerTime')] = $(1000);
    beginDepositMonth(catalog, none.deposits, none.ledger, 1, perProduct());
    applyDepositFlows(catalog, none.deposits, none.ledger, 1, more, cells(), { promoAdd, promoMonths });
    expect(Array.from(none.deposits.promoBalance).every((held) => held === 0)).toBe(true);
  });

  it('moves money between the bank’s own accounts without moving cash, each kind of depositor its own', () => {
    const bank = funded([['dda_consumer', 'consumerTransaction', 1_000_000, 100_000], ['dda_business', 'smallBusiness', 500_000]], (made) => {
      made.deposits.rate[product('checking_interest')] = 0.004;
      made.deposits.rate[product('cd_12m')] = 0.04;
    });
    const { deposits } = bank;
    beginDepositMonth(catalog, deposits, bank.ledger, 1, perProduct());
    applyDepositFlows(catalog, deposits, bank.ledger, 1, cells(), cells());
    const settled = deposits.rateBalance[product('dda_consumer') * S + segment('consumerTransaction')] as number;
    const out = cells();
    const into = cells();
    out[product('dda_consumer') * S + segment('consumerTransaction')] = $(100_000);
    into[product('checking_interest') * S + segment('consumerTransaction')] = $(60_000);
    into[product('cd_12m') * S + segment('consumerTransaction')] = $(40_000);
    const steps = new Float64Array(behavior.mixShift.shifts.length);
    steps[0] = 0.1;
    const cash = cashBalance(catalog, bank);
    shiftDeposits(catalog, deposits, bank.ledger, 1, out, into, steps);
    expect(cashBalance(catalog, bank)).toBe(cash);
    expect(deposits.balance[product('dda_consumer')]).toBe($(900_000));
    expect(deposits.balance[product('checking_interest')]).toBe($(60_000));
    expect(deposits.balance[product('cd_12m')]).toBe($(40_000));
    expect(deposits.shifted[0]).toBeCloseTo(0.1, 12);
    expect(deposits.movedOut[product('dda_consumer')]).toBe($(100_000));
    // A tenth of the checking moved, and a tenth of the money in it that had come for the rate went along.
    const moved = Math.round(settled * 0.1);
    expect(rateMoney(catalog, deposits, product('dda_consumer'))).toBe(settled - moved);
    expect(rateMoney(catalog, deposits, product('checking_interest')) + rateMoney(catalog, deposits, product('cd_12m'))).toBe(moved);
    accrueDepositInterest(catalog, deposits, bank.ledger, 1);
    closePeriod(catalog.chart, bank.ledger);
    expect(checkBank(catalog, bank)).toEqual([]);
    // What one kind of depositor moves out it moves in: not another kind's money, not out of a certificate, not into a product that is not for it.
    const wrong = cells();
    wrong[product('dda_business') * S + segment('smallBusiness')] = $(100_000);
    expect(() => shiftDeposits(catalog, deposits, bank.ledger, 2, out, wrong, steps)).toThrow(/consumerTransaction moves 10000000 cents out of its accounts and 0 into others/);
    const fromCertificate = cells();
    fromCertificate[product('cd_12m') * S + segment('consumerTransaction')] = $(10);
    expect(() => shiftDeposits(catalog, deposits, bank.ledger, 2, fromCertificate, into, steps)).toThrow(/cannot be moved out of cd_12m/);
  });
});

describe('pricing beyond one rate', () => {
  const mmda = product('mmda');
  const tiered = () => ({ ...plainDepositTerms(catalog), tierSpreads: catalog.deposits.map((p) => (p.id === 'mmda' ? [-0.005, 0, 0.01] : (p.tiers ?? []).map(() => 0))) });

  it('pays each kind of depositor the tiers its balances fall in', () => {
    const bank = funded([['mmda', 'consumerSavings', 1_000_000], ['mmda', 'commercial', 1_000_000]], (made) => (made.deposits.rate[mmda] = 0.02));
    const { deposits } = bank;
    const terms = tiered();
    const add = (who: string) => tierAdd(catalog, deposits, terms, mmda, segment(who));
    // A household's savings are mostly in small accounts, a larger business's almost all over $100,000.
    expect(add('commercial')).toBeGreaterThan(0.0095);
    expect(add('consumerSavings')).toBeLessThan(0.002);
    expect(add('consumerSavings')).toBeGreaterThan(-0.005);
    expect(tierAdd(catalog, deposits, plainDepositTerms(catalog), mmda, segment('commercial'))).toBe(0);
    expect(tierAdd(catalog, deposits, terms, product('savings'), segment('consumerSavings'))).toBe(0);
    // Each segment's shares of the tiers add to one.
    const tiers = catalog.depositTiers[mmda] as number;
    for (let s = 0; s < S; s++) expect(Array.from(catalog.depositTierShare.subarray((catalog.depositTierAt[mmda] as number) + s * tiers, (catalog.depositTierAt[mmda] as number) + (s + 1) * tiers)).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    // The product pays its rate and each kind's tiers, by what each kind holds; a tier never pays less than nothing.
    priceDeposits(catalog, deposits, terms, () => 0);
    expect(deposits.paidAdd[mmda]).toBeCloseTo((add('commercial') + add('consumerSavings')) / 2, 12);
    deposits.rate[mmda] = 0.001;
    expect(add('consumerSavings')).toBeGreaterThan(-0.001);
    priceDeposits(catalog, deposits, plainDepositTerms(catalog), () => 0);
    expect(Array.from(deposits.paidAdd).every((added) => added === 0)).toBe(true);
  });

  it('pays a relationship rate on relationship money, and the market’s rate to the customers its bankers may match it for', () => {
    const bank = funded([['mmda', 'commercial', 1_000_000, 250_000], ['mmda', 'consumerSavings', 1_000_000], ['dda_business', 'commercial', 500_000]], (made) => (made.deposits.rate[mmda] = 0.02));
    const { deposits } = bank;
    priceDeposits(catalog, deposits, { ...plainDepositTerms(catalog), relationshipBonus: 0.004 }, () => 0);
    expect(deposits.paidAdd[mmda]).toBeCloseTo((0.004 * 1_750_000) / 2_000_000, 12);
    expect(deposits.paidAdd[product('dda_business')]).toBe(0);
    // The market pays 3%: half of what larger businesses hold is matched, and none of households' savings.
    const matched = behavior.exception.matched.commercial ?? 0;
    priceDeposits(catalog, deposits, { ...plainDepositTerms(catalog), exceptionPricing: true }, () => 0.03);
    expect(deposits.paidAdd[mmda]).toBeCloseTo((0.01 * matched * 1_000_000) / 2_000_000, 12);
    priceDeposits(catalog, deposits, { ...plainDepositTerms(catalog), exceptionPricing: true }, () => 0.015);
    expect(deposits.paidAdd[mmda]).toBe(0);
    // What the clearing is told of each segment.
    const weights = Float64Array.from(catalog.deposits, (p) => (p.id === 'mmda' || p.id === 'dda_business' || p.id === 'savings' ? 1 : 0));
    const promoAdd = catalog.deposits.map((p) => (p.id === 'mmda' ? 0.01 : 0));
    const told = segmentTerms(catalog, deposits, { ...plainDepositTerms(catalog), relationshipBonus: 0.004, exceptionPricing: true, promoAdd }, weights, []);
    expect(told).toHaveLength(catalog.marketSegments);
    const commercial = told[segment('commercial')];
    expect(commercial?.rateShare).toBeCloseTo(250_000 / 1_500_000, 9);
    expect(commercial?.matched).toBe(matched);
    // Half of what larger businesses' relationship money holds is paid the rate; a promotion on money market accounts reaches them by the share they keep there.
    expect(commercial?.attrition).toBeCloseTo(Math.exp(-behavior.relationship.attritionPerDispersion * (0.004 / dynamics.deposits.minDispersion) * (750_000 / 1_500_000)), 9);
    expect(commercial?.newMoney).toBeCloseTo(0.01 * (catalog.segmentLines[segment('commercial') * K + kind('mmda')] as number), 12);
    // Savers split their new money between savings, which is not promoted, and money market accounts, which are.
    expect(told[segment('consumerSavings')]?.newMoney).toBeCloseTo(0.01 * (catalog.segmentLines[segment('consumerSavings') * K + kind('mmda')] as number), 12);
    // What customers add is the customers' (`game/customers.ts`): plain here.
    const plain = { rateShare: 0, attrition: 1, matched: 0, newMoney: 0, appeal: 1, sensitivity: 1, bring: 0, bringBase: 0, satisfied: 1 };
    expect(told[segment('consumerTransaction')]).toEqual(plain);
    expect(segmentTerms(catalog, deposits, plainDepositTerms(catalog), weights, [])[segment('consumerSavings')]).toEqual(plain);
  });
});

describe('money moving between kinds of account as rates move', () => {
  const [checking, savers] = behavior.mixShift.shifts;
  const offered = Float64Array.from(catalog.deposits, (p) => (catalog.depositOpening[product(p.id)] ? (bankConfig.standin.deposits.mix[p.id] ?? 0) : 0));

  it('leaves the segments’ holdings as measured at the reference rate, and tilts them as the shift goes', () => {
    const bank = newBank();
    const lines = shiftedLines(catalog, bank.deposits, new Float64Array(S * K));
    expect(Array.from(lines)).toEqual(Array.from(catalog.segmentLines));
    bank.deposits.shifted[0] = 0.1;
    shiftedLines(catalog, bank.deposits, lines);
    const row = (who: string) => Array.from(lines.subarray(segment(who) * K, (segment(who) + 1) * K));
    const base = (who: string, k: string) => catalog.segmentLines[segment(who) * K + kind(k)] as number;
    // A tenth of what households keep in checking that pays nothing goes to accounts that pay, by the shift's shares.
    expect(row('consumerTransaction')[kind('nib')]).toBeCloseTo(base('consumerTransaction', 'nib') * 0.9, 12);
    expect(row('consumerTransaction')[kind('time')]).toBeCloseTo(base('consumerTransaction', 'nib') * 0.1 * (checking?.to.time ?? 0), 12);
    for (const who of ['consumerTransaction', 'smallBusiness', 'commercial', 'consumerTime']) expect(row(who).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(row('consumerTime')).toEqual(Array.from(catalog.segmentLines.subarray(segment('consumerTime') * K, (segment('consumerTime') + 1) * K)));
    // Below the reference, more is kept in checking, and the lines still add to one.
    bank.deposits.shifted[0] = -0.1;
    shiftedLines(catalog, bank.deposits, lines);
    expect(row('consumerTransaction')[kind('nib')]).toBeCloseTo(base('consumerTransaction', 'nib') * 1.1, 12);
    expect(row('consumerTransaction').reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  });

  it('moves checking into accounts that pay as the policy rate rises, a twelfth of the way each month, and back at half the pace', () => {
    const bank = funded([['dda_consumer', 'consumerTransaction', 1_200_000], ['savings', 'consumerSavings', 600_000], ['dda_business', 'smallBusiness', 600_000]]);
    const { deposits } = bank;
    const plan = createDepositPlan(catalog);
    // At the reference rate nothing moves.
    planMixShift(catalog, deposits, REFERENCE, offered, plan);
    expect(Array.from(plan.shiftSteps)).toEqual([0, 0]);
    expect(Array.from(plan.shiftOut).every((amount) => amount === 0)).toBe(true);
    // Two points over it: appendix B's share of checking for each point, over a year.
    planMixShift(catalog, deposits, REFERENCE + 0.02, offered, plan);
    const step = ((checking?.perPoint ?? 0) * 2) / behavior.mixShift.adjustmentMonths;
    expect(plan.shiftSteps[0]).toBeCloseTo(step, 12);
    expect(plan.shiftSteps[1]).toBeCloseTo(((savers?.perPoint ?? 0) * 2) / behavior.mixShift.adjustmentMonths, 12);
    const from = product('dda_consumer') * S + segment('consumerTransaction');
    expect(plan.shiftOut[from]).toBe(Math.round($(1_200_000) * step));
    // Each kind of depositor moves into the products for it: households into interest checking, savings, money market accounts and certificates; businesses, with no interest checking on offer, into the other two.
    const into = (who: string) => catalog.deposits.map((p, i) => [p.id, plan.shiftInto[i * S + segment(who)] as number] as const).filter(([, amount]) => amount > 0);
    expect(into('consumerTransaction').reduce((sum, [, amount]) => sum + amount, 0)).toBe(plan.shiftOut[from]);
    expect(into('consumerTransaction').map(([id]) => id)).toEqual(expect.arrayContaining(['checking_interest', 'savings', 'mmda', 'cd_12m']));
    expect(into('smallBusiness').map(([id]) => id)).not.toContain('checking_interest');
    expect(into('smallBusiness').map(([id]) => id)).toEqual(expect.arrayContaining(['mmda', 'cd_12m']));
    // Savers move out of savings into money market accounts and certificates.
    expect(plan.shiftOut[product('savings') * S + segment('consumerSavings')]).toBe(Math.round($(600_000) * (plan.shiftSteps[1] as number)));
    shiftDeposits(catalog, deposits, bank.ledger, 1, plan.shiftOut, plan.shiftInto, plan.shiftSteps);
    expect(checkBank(catalog, bank)).toEqual([]);
    // The rate falls back to the reference: what moved starts back, at half the pace, from accounts without a term.
    planMixShift(catalog, deposits, REFERENCE, offered, plan);
    expect(plan.shiftSteps[0]).toBeCloseTo((-step * behavior.mixShift.reverseSpeed) / behavior.mixShift.adjustmentMonths, 12);
    expect(plan.shiftInto[from]).toBeGreaterThan(0);
    expect(catalog.timeDeposits.every((i) => Array.from(plan.shiftOut.subarray(i * S, (i + 1) * S)).every((amount) => amount === 0))).toBe(true);
    shiftDeposits(catalog, deposits, bank.ledger, 1, plan.shiftOut, plan.shiftInto, plan.shiftSteps);
    expect(checkBank(catalog, bank)).toEqual([]);
  });

  it('loses the money where the bank offers its owners nothing that pays', () => {
    const bank = funded([['dda_business', 'commercial', 1_000_000]]);
    const plan = createDepositPlan(catalog);
    const only = Float64Array.from(catalog.deposits, (p) => (p.id === 'dda_business' ? 1 : 0));
    planMixShift(catalog, bank.deposits, REFERENCE + 0.01, only, plan);
    const cell = product('dda_business') * S + segment('commercial');
    expect(plan.shiftOut[cell]).toBe(0);
    expect(plan.outflow[cell]).toBe(Math.round(($(1_000_000) * (checking?.perPoint ?? 0)) / behavior.mixShift.adjustmentMonths));
  });

  it('loses savings and money market balances to money market funds once a fund pays enough more', () => {
    const mmda = product('mmda');
    const bank = funded([['mmda', 'consumerSavings', 1_000_000, 200_000], ['checking_interest', 'consumerTransaction', 1_000_000]], (made) => {
      made.deposits.rate[mmda] = 0.02;
      made.deposits.rate[product('checking_interest')] = 0.001;
    });
    const plan = createDepositPlan(catalog);
    const funds = behavior.moneyFunds;
    const fundYield = 0.0381 - funds.fee;
    // A fund pays 1.51 points more than the account: a hundredth of a point past the threshold.
    planMoneyFunds(catalog, bank.deposits, rates, plainDepositTerms(catalog), plan);
    const cell = mmda * S + segment('consumerSavings');
    const past = fundYield - 0.02 - funds.threshold;
    expect(past).toBeGreaterThan(0);
    expect(plan.outflow[cell]).toBe(Math.round($(1_000_000) * funds.outflowPerPointPerMonth * (past / 0.01)));
    expect(plan.outflowRate[cell]).toBe(Math.round((plan.outflow[cell] as number) * 0.2));
    // Checking is not what a fund competes for; and an account within the threshold loses nothing.
    expect(plan.outflow[product('checking_interest') * S + segment('consumerTransaction')]).toBe(0);
    bank.deposits.rate[mmda] = 0.03;
    plan.outflow.fill(0);
    planMoneyFunds(catalog, bank.deposits, rates, plainDepositTerms(catalog), plan);
    expect(plan.outflow[cell]).toBe(0);
    // Far behind, the most that leaves in a month does.
    bank.deposits.rate[mmda] = 0;
    planMoneyFunds(catalog, bank.deposits, { ...rates, curveYields: rates.curveYields.map(() => 0.12) }, plainDepositTerms(catalog), plan);
    expect(plan.outflow[cell]).toBe($(1_000_000) * funds.mostPerMonth);
  });
});

describe('betas', () => {
  it('measures what the bank pays from the policy rate’s last turning point, which one step back does not move', () => {
    const savings = product('savings');
    const bank = funded([['savings', 'consumerSavings', 1_000_000], ['dda_consumer', 'consumerTransaction', 1_000_000]], (made) => (made.deposits.rate[savings] = 0.01));
    const { deposits } = bank;
    const { record } = deposits;
    const at = (policy: number, rate: number, period: number) => {
      deposits.rate[savings] = rate;
      recordDepositCosts(catalog, deposits, policy, period);
    };
    at(0.03, 0.01, 0);
    expect(record).toMatchObject({ turnMonth: 0, turnPolicyRate: 0.03, direction: 0 });
    expect(costOfInterestBearing(catalog, deposits)).toBeCloseTo(0.01, 12);
    at(0.0325, 0.011, 1);
    at(0.04, 0.014, 2);
    expect(record).toMatchObject({ turnMonth: 0, direction: 1, farMonth: 2, farPolicyRate: 0.04 });
    // A quarter point back is no turn.
    at(0.0375, 0.014, 3);
    expect(record).toMatchObject({ turnMonth: 0, direction: 1, farMonth: 2 });
    // Half a point back is: the count starts again from where the policy rate had gone furthest.
    at(0.035, 0.013, 4);
    expect(record).toMatchObject({ turnMonth: 2, turnPolicyRate: 0.04, direction: -1, farMonth: 4, farPolicyRate: 0.035 });
    expect(record.turnCost[savings]).toBeCloseTo(0.014, 12);
    expect(record.turnCostAll).toBeCloseTo(0.014, 12);
  });
});

describe('a game with the bank in its counties’ markets', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
  const setup: NewGameSetup = { seed: 'DEPOSITS-2', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), businessModel: 'consumer', style: 'handsOn' };
  const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1], then?: (game: GameState) => void) => {
    const game = engine.newGame(setup);
    if (patch) expect(engine.submitDecisions(game, patch).issues).toEqual([]);
    engine.advance(game, { target: { months }, stopOn: [] });
    then?.(game);
    return game;
  };
  const at = (id: string) => engine.catalog.deposits.findIndex((p) => p.id === id);
  const total = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);

  it('brings money for the rate to a bank that pays over its market, which then holds less of its deposits for the relationship', () => {
    const market = played(18);
    const over = played(18, undefined, undefined);
    const high = engine.newGame(setup);
    engine.submitDecisions(high, { depositRates: Object.fromEntries(engine.catalog.deposits.filter((p, i) => p.type !== 'nib' && high.settings.depositOffered[i]).map((p) => [p.id, (high.settings.depositRates[at(p.id)] as number) + 0.01])) });
    engine.advance(high, { target: { months: 18 }, stopOn: [] });
    expect(over.summaries.at(-1)?.deposits).toBe(market.summaries.at(-1)?.deposits);
    expect(high.summaries.at(-1)?.deposits ?? 0).toBeGreaterThan(market.summaries.at(-1)?.deposits ?? 0);
    const share = (game: GameState) => total(game.bank.deposits.rateBalance) / total(game.bank.deposits.balance);
    expect(share(high)).toBeGreaterThan(0.25);
    expect(share(high)).toBeGreaterThan(share(market) + 0.2);
    const view = engine.deposits(high);
    expect(view.forRateShare).toBeCloseTo(share(high), 9);
    // Money that came for the rate is repriced nearly point for point: the bank's projected beta is the higher for it.
    expect(view.betas.projectedRising).toBeGreaterThan(engine.deposits(market).betas.projectedRising);
    expect(view.betas.costInterestBearing).toBeGreaterThan(engine.deposits(market).betas.costInterestBearing + 0.005);
  });

  /** Plays a game month by month, and gives the months in which each alert of `kinds` was raised, with what it said. */
  const toldOf = (game: GameState, months: number, kinds: readonly string[]) => {
    const told: { kind: string; month: number; amount: number; ratio: number }[] = [];
    for (let month = 0; month < months && game.status === 'active'; month++) {
      engine.advanceMonth(game);
      for (const alert of game.alerts) if (kinds.includes(alert.kind)) told.push({ kind: alert.kind, month: alert.month, amount: alert.amount ?? 0, ratio: alert.ratio ?? 0 });
    }
    return told;
  };
  const allRates = (game: GameState, rate: (p: GameState['settings']['depositRates'][number], i: number) => number) =>
    Object.fromEntries(engine.catalog.deposits.flatMap((p, i) => (p.type !== 'nib' && game.settings.depositOffered[i] && p.source === 'customers' ? [[p.id, rate(game.settings.depositRates[i] as number, i)]] : [])));

  it('tells the player once when a quarter of its deposits came for the rate, and never a bank priced at its market', () => {
    const market = engine.newGame(setup);
    expect(toldOf(market, 18, ['depositsForRate'])).toEqual([]);
    const high = engine.newGame(setup);
    expect(engine.submitDecisions(high, { depositRates: allRates(high, (rate) => rate + 0.01) }).issues).toEqual([]);
    const told = toldOf(high, 18, ['depositsForRate']);
    expect(told).toHaveLength(1);
    const share = (game: GameState) => total(game.bank.deposits.rateBalance) / total(game.bank.deposits.balance);
    expect(share(high)).toBeGreaterThan(behavior.rateMoney.alertShare);
    expect(told[0]?.ratio).toBeGreaterThan(behavior.rateMoney.alertShare);
    expect(told[0]?.ratio).toBeLessThan(behavior.rateMoney.alertShare + 0.1);
    expect(high.bank.deposits.forRateFlagged).toBe(1);
  });

  it('tells the player once when money starts to leave for money market funds, with what left', () => {
    const game = engine.newGame(setup);
    // Savings and money market accounts that pay nothing, with a fund yielding over three points.
    expect(engine.submitDecisions(game, { depositRates: { savings: 0, mmda: 0 } }).issues).toEqual([]);
    const told = toldOf(game, 4, ['moneyFundsDrawing']);
    expect(told).toHaveLength(1);
    expect(told[0]?.amount).toBeGreaterThan(0);
    expect(told[0]?.ratio).toBeGreaterThanOrEqual(behavior.moneyFunds.alertShare);
    expect(total(game.bank.deposits.toMoneyFunds)).toBeGreaterThan(0);
    expect(game.bank.deposits.fundsFlagged).toBe(1);
    // A bank priced at its market loses nothing to the funds.
    expect(toldOf(engine.newGame(setup), 4, ['moneyFundsDrawing'])).toEqual([]);
  });

  it('tells the player in the month net interest income first falls below zero', () => {
    const game = engine.newGame(setup);
    expect(engine.submitDecisions(game, { depositRates: allRates(game, () => 0.09) }).issues).toEqual([]);
    const seen: number[] = [];
    const told: number[] = [];
    for (let month = 0; month < 12 && game.status === 'active'; month++) {
      engine.advanceMonth(game);
      seen.push(game.summaries.at(-1)?.netInterestIncome ?? 0);
      told.push(...game.alerts.filter((alert) => alert.kind === 'netInterestNegative').map((alert) => alert.amount ?? 0));
    }
    const first = seen.findIndex((income) => income < 0);
    expect(first).toBeGreaterThan(0);
    expect(told[0]).toBe(-(seen[first] as number));
    // Once for each time it turns: as many as the months in which it went from at least nothing to less.
    expect(told).toHaveLength(seen.filter((income, at) => income < 0 && (at === 0 || (seen[at - 1] as number) >= 0)).length);
  });

  it('offers a certificate special at the term and rate chosen, which brings money for the rate and is not renewed', () => {
    const special = at('cd_special');
    const game = engine.newGame(setup);
    const market = game.settings.depositRates[at('cd_12m')] as number;
    expect(engine.submitDecisions(game, { depositTerms: { special: { termMonths: 2, rate: 0.05 } } }).ok).toBe(false);
    expect(engine.submitDecisions(game, { depositTerms: { special: { termMonths: 61, rate: 0.05 } } }).ok).toBe(false);
    expect(engine.submitDecisions(game, { depositOffered: { cd_special: true } })).toMatchObject({ ok: false, issues: [{ code: 'notAllowed' }] });
    expect(engine.submitDecisions(game, { depositTerms: { special: { termMonths: 7, rate: market + 0.01 } } }).ok).toBe(true);
    engine.advance(game, { target: { months: 3 }, stopOn: [] });
    expect(game.decisions?.depositOffered[special]).toBe(true);
    expect(game.bank.deposits.rate[special]).toBeCloseTo(market + 0.01, 12);
    const held = game.bank.deposits.balance[special] as number;
    expect(held).toBeGreaterThan(0);
    // Every dollar of it came for the rate, less what has since settled.
    expect(total(game.bank.deposits.rateBalance.subarray(special * S, (special + 1) * S))).toBeGreaterThan(held * 0.95);
    // Withdrawn, it takes no new money, and what was sold is paid out at its seven months.
    expect(engine.submitDecisions(game, { depositTerms: { special: null } }).ok).toBe(true);
    const turn = engine.advanceMonth(game);
    expect(turn.changes).toContainEqual(expect.objectContaining({ control: 'depositSpecial', from: true, to: false, mode: 'manual' }));
    expect(game.bank.deposits.inflow[special]).toBe(0);
    engine.advance(game, { target: { months: 7 }, stopOn: [] });
    expect(game.bank.deposits.balance[special]).toBe(0);
  });

  it('checks tiers, promotions, a relationship rate and exception pricing, lists them, and leaves them to no department head', () => {
    const game = engine.newGame(setup);
    const refused = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);
    expect(refused({ depositTerms: { tierSpreads: { savings: [0, 0, 0] } } })).toEqual(['depositTerms.tierSpreads.savings: notAllowed']);
    expect(refused({ depositTerms: { tierSpreads: { mmda: [0, 0] } } })).toEqual(['depositTerms.tierSpreads.mmda: notAllowed']);
    expect(refused({ depositTerms: { tierSpreads: { mmda: [0, 0, 0.2] } } })).toEqual(['depositTerms.tierSpreads.mmda.2: outOfRange']);
    expect(refused({ depositTerms: { promotions: { cd_12m: { add: 0.01, months: 6 } } } })).toEqual(['depositTerms.promotions.cd_12m: notAllowed']);
    expect(refused({ depositTerms: { promotions: { savings: { add: 0.01, months: 0 } } } })).toEqual(['depositTerms.promotions.savings.months: outOfRange']);
    expect(refused({ depositTerms: { relationshipBonus: 0.5 } })).toEqual(['depositTerms.relationshipBonus: outOfRange']);
    engine.advanceMonth(game);
    expect(engine.submitDecisions(game, { depositTerms: { tierSpreads: { mmda: [-0.002, 0, 0.004] }, promotions: { savings: { add: 0.01, months: 6 } }, relationshipBonus: 0.002, exceptionPricing: true } }).ok).toBe(true);
    const turn = engine.advanceMonth(game);
    expect(turn.changes.filter((entry) => entry.area === 'depositPricing').map((entry) => `${entry.control}=${String(entry.to)}`)).toEqual(['depositPromotion.savings=0.01', 'depositTier.mmda.0=-0.002', 'depositTier.mmda.2=0.004', 'relationshipRate=0.002', 'exceptionPricing=true']);
    engine.advance(game, { target: { months: 6 }, stopOn: [] });
    // New savings money is on its rate; larger balances in money market accounts are paid more than the product's rate.
    expect(game.bank.deposits.promoBalance[at('savings')]).toBeGreaterThan(0);
    expect(game.bank.deposits.paidAdd[at('savings')]).toBeGreaterThan(0);
    expect(engine.deposits(game).products.find((entry) => entry.id === 'mmda')?.tiers.map((tier) => tier.spread)).toEqual([-0.002, 0, 0.004]);
    // A department head keeps to one rate for each product, and says so; taken back, pricing starts from there.
    expect(engine.submitDecisions(game, { modes: { depositPricing: 'delegated' } }).ok).toBe(true);
    const handed = engine.advanceMonth(game);
    // What the player had set is kept, and shown as theirs beside what is in force.
    expect(engine.deposits(game).ownTerms).toMatchObject({ relationshipBonus: 0.002, exceptionPricing: true });
    expect(engine.deposits(game).ownTerms.tierSpreads[at('mmda')]).toEqual([-0.002, 0, 0.004]);
    expect(engine.deposits(game).terms).toMatchObject({ relationshipBonus: 0, exceptionPricing: false });
    // Every kind of depositor with money at the bank has an account there, however small its share of one.
    for (const segment of engine.deposits(game).segments) expect(segment.accounts > 0, segment.id).toBe(segment.balance > 0);
    expect(handed.changes.filter((entry) => entry.mode === 'delegated').map((entry) => entry.control)).toEqual(expect.arrayContaining(['depositTier.mmda.2', 'depositPromotion.savings', 'relationshipRate', 'exceptionPricing']));
    expect(game.decisions?.depositTerms).toEqual(plainDepositTerms(engine.catalog));
    expect(engine.submitDecisions(game, { modes: { depositPricing: 'manual' } }).ok).toBe(true);
    expect(game.settings.depositTerms).toEqual(plainDepositTerms(engine.catalog));
    expect(engine.advanceMonth(game).changes.filter((entry) => entry.area === 'depositPricing').map((entry) => entry.control)).toEqual(['mode.depositPricing']);
  });

  it('reads the same after a save, and holds every invariant with every device in use', () => {
    const game = played(30, { depositTerms: { tierSpreads: { mmda: [-0.002, 0, 0.004] }, promotions: { savings: { add: 0.01, months: 6 }, mmda: { add: 0.005, months: 3 } }, special: { termMonths: 9, rate: 0.05 }, relationshipBonus: 0.003, exceptionPricing: true } });
    expect(game.status).toBe('active');
    const opened = engine.load(engine.save(game));
    expect(engine.hash(opened)).toBe(engine.hash(game));
    engine.advance(game, { target: { months: 6 }, stopOn: [] });
    engine.advance(opened, { target: { months: 6 }, stopOn: [] });
    expect(engine.hash(opened)).toBe(engine.hash(game));
    const view = engine.deposits(game);
    expect(view.terms).toMatchObject({ relationshipBonus: 0.003, exceptionPricing: true, special: { termMonths: 9, rate: 0.05 } });
    expect(view.betas.costAll).toBeLessThan(view.betas.costInterestBearing);
    expect(view.noninterestShare).toBeGreaterThan(0);
    for (const entry of view.products) expect(entry.forRate).toBeLessThanOrEqual(entry.balance + 1e-9);
  });
});
