/**
 * The other banks' costs (industry/costs.ts; 13 §1; 14 §4.4, §4.5; OWNER_DECISIONS.md 7.8): built in a game
 * from what each filed, moving with its size, pay and prices, and a spending posture that follows its
 * efficiency; a replay of the banks' past keeps them as filed.
 */
import { bankConfig, cohortsConfig, creditConfig, industryConfig, loanProducts, macroModelConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  buildIndustryModel,
  COST_INDEX_AT,
  costParts,
  costsBuilt,
  createIndustryCosts,
  createIndustryMonth,
  createIndustryState,
  industryCostsView,
  industryCreditParts,
  marketRatesFromMacro,
  mergeCosts,
  NO_CYCLE,
  RESULT_AT,
  RESULT_LINES,
  RESULT_MONTHS,
  type IndustryModel,
  type IndustryState,
} from '../src/index';
import { FIXTURE_BANKS, industryFixture, type FixtureBank } from './industry-fixture';

const M = 1e6;
const config = bankConfig.industryCosts;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const build = (banks: readonly FixtureBank[] = FIXTURE_BANKS): IndustryModel => buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture({ banks }), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }), true);
const model = build();
const R = RESULT_LINES.length;
const quiet = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false };
const economy = { priceIndex: 320, raise: 0 };

/** A bank's assets as the last month ended. */
function lastAssets(state: IndustryState, bank: number, banks = model.count): number {
  const last = (((state.resultsAt - 1) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS;
  return state.results[(last * banks + bank) * R + RESULT_AT.assets] as number;
}

/** Writes a month's results for one bank: its revenue and its costs, a month each, and its assets. */
function record(state: IndustryState, bank: number, revenue: number, costs: number, assets: number): void {
  const at = (state.resultsAt * model.count + bank) * R;
  state.results[at + RESULT_AT.interestIncome] = revenue;
  state.results[at + RESULT_AT.interestExpense] = 0;
  state.results[at + RESULT_AT.noninterestIncome] = 0;
  state.results[at + RESULT_AT.noninterestExpense] = costs;
  state.results[at + RESULT_AT.assets] = assets;
  state.resultsAt = (state.resultsAt + 1) % RESULT_MONTHS;
}

describe('the other banks’ costs', () => {
  it('are built in a game’s first month at their share of each bank’s assets as filed, split as it filed them', () => {
    const state = createIndustryState(model, rates);
    const costs = createIndustryCosts(model, config);
    expect(costsBuilt(state)).toBe(false);
    costs.decide(state, economy, null, 0);
    expect(costsBuilt(state)).toBe(true);
    expect(state.costIndex[COST_INDEX_AT.reference]).toBe(320);
    const parts = new Float64Array(3);
    for (let b = 0; b < model.count; b++) {
      // Before its posture, which has taken its first month's step where a bank's year of results stands far from what it aims at (Cedar opened this spring, and Dogwood files nothing).
      const assets = lastAssets(state, b);
      costParts(config, state, b, assets, parts);
      const built = parts.reduce((sum, value) => sum + value, 0) + (state.marketingRate[b] as number) * assets;
      expect(built / ((costs.filedRate[b] as number) * assets)).toBeCloseTo(1, 6);
    }
    // Alder filed salaries of $14 million and the rest $8 million, its marketing among the rest; and 120 people.
    const people = costParts(config, state, 0, lastAssets(state, 0), parts);
    expect(people).toBeCloseTo(120, 6);
    const marketing = (model.marketingRate[0] as number) * 780 * M;
    expect((parts[0] as number) / ((parts[2] as number) + (parts[0] as number))).toBeCloseTo(14 / (14 + 8 - marketing / M), 6);
    // Its efficiency as filed is its peers' median at its size, the only bank of its group with a year of filings: it aims where it stands.
    expect(state.costPosture[0]).toBeCloseTo(1, 5);
  });

  it('move with the bank’s size in dollars of the start, its pay and prices, at the seeds’ powers', () => {
    const state = createIndustryState(model, rates);
    const costs = createIndustryCosts(model, config);
    costs.decide(state, economy, null, 0);
    const assets = lastAssets(state, 0);
    const before = new Float64Array(3);
    costParts(config, state, 0, assets, before);
    // A year on: pay up 4% by January's raise, prices up 3%, and the bank twice its size in dollars of the start.
    const later = { priceIndex: 320 * 1.03, raise: 0.04 };
    costs.decide(state, later, null, 0);
    expect(state.costIndex[COST_INDEX_AT.pay]).toBeCloseTo(1.04, 12);
    expect(state.costIndex[COST_INDEX_AT.prices]).toBeCloseTo(1.03, 12);
    const after = new Float64Array(3);
    const people = costParts(config, state, 0, assets * 2 * 1.03, after);
    expect((after[0] as number) / (before[0] as number)).toBeCloseTo(2 ** (config.scale.staff + config.scale.pay) * 1.04, 9);
    expect((after[1] as number) / Math.max(1e-9, before[1] as number)).toBeCloseTo(before[1] === 0 ? 0 : 2 ** config.scale.premises * 1.03, 9);
    expect((after[2] as number) / (before[2] as number)).toBeCloseTo(2 ** config.scale.other * 1.03, 9);
    expect(people).toBeCloseTo(120 * 2 ** config.scale.staff, 6);
    // Growing with prices alone, it is the same size: only the indexes move its costs.
    const flat = new Float64Array(3);
    costParts(config, state, 0, assets * 1.03, flat);
    expect((flat[2] as number) / (before[2] as number)).toBeCloseTo(1.03, 9);
  });

  it('spend more as revenue rises, closing the gap over months, until the bank’s efficiency is its own again', () => {
    const state = createIndustryState(model, rates);
    const costs = createIndustryCosts(model, config);
    costs.decide(state, economy, null, 0);
    const assets = lastAssets(state, 0);
    // Its revenue a fifth higher than it filed, month after month; its costs as built.
    const aim = (costs.peerEfficiency(assets) as number) + (costs.own[0] as number);
    let revenue = 0;
    for (let m = 0; m < RESULT_MONTHS; m++) {
      const at = (m * model.count) * R;
      revenue += (state.results[at + RESULT_AT.interestIncome] as number) - (state.results[at + RESULT_AT.interestExpense] as number) + (state.results[at + RESULT_AT.noninterestIncome] as number);
    }
    const monthly = (revenue * 1.2) / RESULT_MONTHS;
    const postures: number[] = [];
    for (let month = 0; month < 72; month++) {
      record(state, 0, monthly, costs.yearly(state, 0, assets) / RESULT_MONTHS, assets);
      costs.decide(state, economy, null, 0);
      postures.push(state.costPosture[0] as number);
    }
    // No faster than a share of the gap a month: about a twentieth more in the first months, near a fifth more after six years.
    expect(postures[0]).toBeGreaterThan(1);
    expect(postures[0]).toBeLessThan(1 + 0.2 / config.posture.monthsToClose + 1e-6);
    let spent = 0;
    for (let m = 0; m < RESULT_MONTHS; m++) spent += state.results[(m * model.count) * R + RESULT_AT.noninterestExpense] as number;
    expect(spent / (monthly * RESULT_MONTHS)).toBeCloseTo(aim, 2);
  });

  it('cut as revenue falls, and no further than the posture’s floor', () => {
    const state = createIndustryState(model, rates);
    const costs = createIndustryCosts(model, config);
    costs.decide(state, economy, null, 0);
    const assets = lastAssets(state, 0);
    for (let month = 0; month < 120; month++) {
      record(state, 0, 1, costs.yearly(state, 0, assets) / RESULT_MONTHS, assets);
      costs.decide(state, economy, null, 0);
    }
    expect(state.costPosture[0]).toBeCloseTo(config.posture.lowest, 6);
  });

  it('aim no higher than the peers’ median for a bank turning around, and close at the turnaround’s pace', () => {
    // Two banks of Alder's size, one spending a third more: each stands half the gap from their median.
    const dear: FixtureBank = { ...FIXTURE_BANKS[0], name: 'Elm Bank', values: { ...FIXTURE_BANKS[0]?.values, expSalaries: 20 * M } } as FixtureBank;
    const pair = build([...FIXTURE_BANKS, dear]);
    const costs = createIndustryCosts(pair, config);
    const elm = FIXTURE_BANKS.length;
    expect(costs.own[elm]).toBeGreaterThan(0);
    expect(costs.own[0]).toBeCloseTo(-(costs.own[elm] as number), 9);
    const plain = createIndustryState(pair, rates);
    const turned = createIndustryState(pair, rates);
    costs.decide(plain, economy, null, 0);
    costs.decide(turned, economy, (b) => b === elm, 1 / 6);
    // Without an action it aims at its own, where it stands; under one at its peers', a sixth of the gap at once.
    expect(plain.costPosture[elm]).toBeCloseTo(1, 5);
    const assets = lastAssets(turned, elm, pair.count);
    expect(turned.costPosture[elm]).toBeCloseTo(1 + (costs.peerEfficiency(assets) / (costs.filedEfficiency[elm] as number) - 1) / 6, 5);
    expect(turned.costPosture[elm]).toBeLessThan(0.99);
    expect(turned.costPosture[0]).toBe(plain.costPosture[0]);
  });

  it('go with a failed bank to its buyer, costing what both did before the deal', () => {
    const state = createIndustryState(model, rates);
    const costs = createIndustryCosts(model, config);
    costs.decide(state, economy, null, 0);
    state.costPosture[0] = 1.1;
    state.costPosture[1] = 0.9;
    const failedAssets = lastAssets(state, 0);
    const buyerAssets = lastAssets(state, 1);
    const spentBefore = (bank: number, assets: number) => {
      const parts = new Float64Array(3);
      costParts(config, state, bank, assets, parts);
      return parts.reduce((sum, value) => sum + value, 0) * (state.costPosture[bank] as number);
    };
    const peopleBefore = costParts(config, state, 1, buyerAssets, new Float64Array(3)) + costParts(config, state, 0, failedAssets, new Float64Array(3));
    const expected = spentBefore(1, buyerAssets) + spentBefore(0, failedAssets);
    const after = buyerAssets + failedAssets;
    mergeCosts(config, state, 0, 1, 1, { failed: failedAssets, buyer: buyerAssets, after });
    // The posture is kept to single precision.
    expect(spentBefore(1, after) / expected).toBeCloseTo(1, 6);
    expect(costParts(config, state, 1, after, new Float64Array(3)) / peopleBefore).toBeCloseTo(1, 6);
    expect(state.costPosture[1]).toBeGreaterThan(0.9);
    expect(state.costPosture[1]).toBeLessThan(1.1);
  });

  it('are kept as filed in a replay of the banks’ past, and as built in a game from the same start', () => {
    const parts = { runs: bankConfig.runs, borrowing: bankConfig.borrowing, capital: bankConfig.capital, loans: bankConfig.loanProducts };
    const filed = createIndustryMonth(model, parts);
    const replayed = createIndustryMonth(model, { ...parts, costs: config });
    const game = createIndustryMonth(model, { ...parts, costs: config });
    const a = createIndustryState(model, rates);
    const b = createIndustryState(model, rates);
    const c = createIndustryState(model, rates);
    for (let month = 0; month < 3; month++) {
      filed.decide(a, rates, undefined, null, false);
      replayed.decide(b, rates, undefined, null, false, economy);
      game.decide(c, rates, undefined, null, true, economy);
      filed.resolve(a, quiet);
      replayed.resolve(b, quiet);
      game.resolve(c, quiet);
    }
    expect(Array.from(b.results)).toEqual(Array.from(a.results));
    expect(Array.from(b.sheet)).toEqual(Array.from(a.sheet));
    expect(costsBuilt(b)).toBe(false);
    expect(costsBuilt(c)).toBe(true);
    // The game's first months spend what was filed, to a part in a hundred, where a bank's year of filings stood where it aims: nothing has moved yet.
    for (const bank of [0, 1]) {
      const at = (((c.resultsAt - 1 + RESULT_MONTHS) % RESULT_MONTHS) * model.count + bank) * R + RESULT_AT.noninterestExpense;
      const was = a.results[at] as number;
      if (was > 0) expect((c.results[at] as number) / was).toBeCloseTo(1, 2);
    }
  });

  it('are shown by size beside the banks’ own as filed', () => {
    const state = createIndustryState(model, rates);
    const costs = createIndustryCosts(model, config);
    expect(industryCostsView(model, config, costs, state).built).toBe(false);
    costs.decide(state, economy, null, 0);
    const view = industryCostsView(model, config, costs, state);
    expect(view.built).toBe(true);
    expect(view.groups.map((group) => group.banks)).toEqual([2, 1]);
    expect(view.groups[0]?.filedEfficiency).toBeCloseTo(costs.filedEfficiency[0] as number, 9);
    expect(view.employees).toBeGreaterThan(1220);
    expect(view.salaries + view.premises + view.other).toBeGreaterThan(0);
  });
});
