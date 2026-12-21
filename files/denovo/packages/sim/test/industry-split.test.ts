import { bankConfig as config } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  bankAssets, buildIndustryModel, COST_INDEX_AT, createIndustryMonth, createIndustryState, industryCreditParts,
  industryFailures, marketRatesFromMacro, NO_CYCLE, RESULT_AT, RESULT_LINES, RESULT_MONTHS,
} from '../src/index';
import { derivedRng, parseSeed } from '../src/core/rng';
import type { IndustryAccrual, OpenIndustryMonth } from '../src/industry/month';
import { industryFixture } from './industry-fixture';

const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649,
  treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411,
  treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495,
});
const quiet = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false };
const funding = {
  runs: config.runs, borrowing: config.borrowing, capital: config.capital, loans: config.loanProducts,
  costs: config.industryCosts, enforcement: config.enforcement, resolution: config.resolution,
  concentration: { guidance: config.credit.concentration, books: config.exams.otherBanks },
};
const panel = (pooled: boolean) => buildIndustryModel(config.industry, config.tiers,
  config.cohorts.aiSeasoningBucketMonths, industryFixture(), industryCreditParts(config), pooled);
const model = panel(true);
const fresh = () => createIndustryState(model, rates);
const { sheet, books } = model;
const ci = books.findIndex((book) => book.id === 'ci');

describe('industry books open through settlement', () => {
  it.each([
    { pooled: true, game: true }, { pooled: false, game: true },
    { pooled: true, game: false }, { pooled: false, game: false },
  ])('matches one-call resolution across a results rollover (pooled $pooled, game $game)', ({ pooled, game }) => {
    const banks = panel(pooled);
    function twin() {
      const observed: IndustryAccrual[] = [];
      const state = createIndustryState(banks, rates);
      const month = createIndustryMonth(banks, funding, (line) => observed.push(line));
      return { observed, state, month };
    }
    const single = twin(), split = twin();
    const seed = parseSeed('OPEN-BOOKS');
    for (let i = 0; i < RESULT_MONTHS + 1; i++) {
      const shifted = i % 4 < 2 ? rates : { ...rates, fedFunds: 0.05, prime: 0.08, iorb: 0.05 };
      const factors = new Float64Array(banks.count * sheet.deposits.length).fill(i === 2 ? 0.85 : 1.002);
      const lending = new Float64Array(banks.count * books.length).fill(-1);
      lending[ci] = i % 2 ? 0 : 12e6;
      const replacement = { rate: 0.0001, income: 360_000 };
      const env = {
        rates: { ...shifted, curveYields: [...shifted.curveYields] }, cycle: NO_CYCLE,
        daysInMonth: 28 + i % 4, quarterEnd: i % 3 === 2,
        ...(game && {
          credit: { rng: (bank: number) => derivedRng(seed, 'agents', bank, i) },
          loanOriginations: lending, loanRateDispersion: 0.01, depositLineFactor: factors,
          fiduciary: new Map([[0, replacement]]), facility: i === 2,
        }),
      };
      for (const { month, state } of [single, split]) {
        month.decide(state, shifted, undefined, null, game, { priceIndex: 100 + i, raise: i === 6 ? 0.04 : 0 });
      }
      // The geographic contest runs credit once before lending. The other path
      // leaves it to the month itself. Both must consume exactly one runoff.
      if (game) expect(split.month.runOff(split.state, env)).toStrictEqual(single.month.runOff(single.state, env));
      const expected = single.month.resolve(single.state, env);
      const tick = split.month.open(split.state, env);
      expect(split.state.loans).toStrictEqual(single.state.loans);
      expect(split.state.allowance).toStrictEqual(single.state.allowance);
      expect(split.state.resultsAt).toBe(i % RESULT_MONTHS);
      expect(split.observed).toHaveLength(i * banks.count);
      // Reuse caller-owned inputs before the delayed accrual.
      factors.fill(0);
      env.rates.curveYields.fill(0);
      env.rates.iorb = 0;
      replacement.income = 0;
      tick.accrue(split.state);
      expect(split.observed).toHaveLength(i * banks.count);
      expect(split.state.resultsAt).toBe(i % RESULT_MONTHS);
      expect(tick.close(split.state)).toStrictEqual(expected);
      expect(split.state).toStrictEqual(single.state);
      expect(split.observed).toStrictEqual(single.observed);
      expect(split.observed).toHaveLength((i + 1) * banks.count);
      expect(split.state.costIndex[COST_INDEX_AT.months]).toBe(game ? i + 1 : 0);
      expect(industryFailures(banks, split.state)).toEqual([]);
    }
  });

  it('lends once at 5, accrues on the open books and borrows only after settlement', () => {
    const state = fresh();
    const observed: IndustryAccrual[] = [];
    const month = createIndustryMonth(model, undefined, (line) => observed.push(line));
    const loanOriginations = new Float64Array(model.count * books.length);
    loanOriginations[ci] = 15e6;
    const D = sheet.deposits.length;
    const depositLineFactor = new Float64Array(model.count * D).fill(1);
    depositLineFactor.fill(0.75, D, 2 * D);
    const plug = sheet.count + sheet.plugBorrowing;
    const branch = 3 * sheet.count;
    state.stepDue[3] = 12_000;
    const retained = state.sheet[branch + sheet.retainedEarnings] as number;
    const { repaid, chargedOff } = month.runOff(state, quiet);
    const first = (values: Float64Array) => values.subarray(0, books.length).reduce((sum, x) => sum + x, 0);
    const tick = month.open(state, { ...quiet, loanOriginations, depositLineFactor });
    const face = 200e6 + 15e6 - (repaid[ci] as number) - (chargedOff[ci] as number);
    expect(state.sheet[sheet.columns.indexOf('loanCi')]).toBe(face);
    expect(state.sheet[sheet.cash]).toBeCloseTo(40e6 + first(repaid) - 15e6, 5);
    const acl = first(state.allowance);
    expect(state.sheet[sheet.allowance]).toBe(acl);
    expect(state.results[RESULT_AT.provision]).toBe(Math.fround(acl - 8e6 + first(chargedOff)));
    expect(state.stepDue[3]).toBe(12_000);
    expect(state.sheet[plug]).toBe(500e6);
    tick.accrue(state);
    expect(tick.balances(0).maturing).toBeCloseTo(100e6 * 0.1 / 3, 0);
    expect(state.sheet[plug]).toBe(500e6);
    expect(state.stepDue[3]).toBe(0);
    expect(state.sheet[branch + sheet.retainedEarnings]).toBe(retained);
    expect(observed).toHaveLength(0);
    // Branch 3 has $60M cash and $30M interest-bearing deposits. Its
    // unfiled fee, expense and tax rates come from the community peer.
    const margin = (60e6 * 0.0365 - 30e6 * 0.021) * 30 / 365;
    const profit = margin + (3e6 - 22e6) * (60 / 780) / 12 - 12_000;
    const tax = profit * 3 / 14.9;
    const branchOpen = tick.balances(3);
    expect(branchOpen.pretax).toBeCloseTo(profit, 0);
    expect(branchOpen.cash).toBeCloseTo(60e6 + profit, 0);
    // Bank 1 loses a quarter of $7.8B of deposits. Solve for the loan
    // which leaves 2% of assets in cash after borrowing increases assets.
    const short = tick.balances(1);
    expect(short.cash).toBeLessThan(0);
    const taxDue = short.pretax * 26 / 126;
    const assets = 9.3e9 - 7.8e9 / 4 + short.pretax - taxDue;
    const need = (0.02 * assets - (short.cash - taxDue)) / 0.98;
    tick.close(state);
    expect(state.resultsAt).toBe(1);
    expect(observed[3]?.tax).toBeCloseTo(tax, 0);
    expect(state.sheet[branch + sheet.retainedEarnings]).toBeCloseTo(retained + profit - tax, 0);
    expect(observed[1]?.tax).toBeCloseTo(taxDue, 5);
    expect(state.sheet[plug]).toBeCloseTo(500e6 + need, 4);
    expect(bankAssets(model, state, 1)).toBeCloseTo(assets + need, 4);
    expect(state.sheet[sheet.count + sheet.cash]).toBeCloseTo(0.02 * (assets + need), 4);
    expect(industryFailures(model, state)).toEqual([]);
  });

  it('binds runoff, accrual, balance reads and close to one panel and one slot', () => {
    const state = fresh(), other = fresh();
    const month = createIndustryMonth(model);
    month.runOff(state, quiet);
    expect(() => month.open(other, quiet)).toThrow(/runoff/);
    expect(() => month.runOff(state, quiet)).toThrow(/progress/);
    const tick = month.open(state, quiet);
    expect(() => tick.close(state)).toThrow(/continuation/);
    expect(() => tick.balances(0)).toThrow(/continuation/);
    expect(() => tick.accrue(other)).toThrow(/continuation/);
    expect(() => month.decide(other, rates)).toThrow(/progress/);
    expect(() => month.runOff(other, quiet)).toThrow(/progress/);
    expect(() => month.resolve(other, quiet)).toThrow(/progress/);
    expect(() => month.open(state, quiet)).toThrow(/progress/);
    tick.accrue(state);
    expect(() => tick.accrue(state)).toThrow(/continuation/);
    expect(() => tick.close(other)).toThrow(/continuation/);
    for (const bank of [-1, 0.5, NaN, model.count]) expect(() => tick.balances(bank)).toThrow(/bank/);
    state.resultsAt++;
    expect(() => tick.close(state)).toThrow(/continuation/);
    expect(() => tick.balances(0)).toThrow(/continuation/);
    state.resultsAt--;
    tick.close(state);
    expect(() => tick.close(state)).toThrow(/continuation/);
    expect(() => tick.balances(0)).toThrow(/continuation/);
    expect(() => tick.discard()).toThrow(/continuation/);
    expect(state.resultsAt).toBe(1);
    expect(other).toStrictEqual(fresh());
    expect(industryFailures(model, state)).toEqual([]);
  });

  it.each([false, true])('discards interrupted work without reusing it (accrued %s)', (accrued) => {
    const month = createIndustryMonth(model);
    const interrupted = fresh();
    const old = month.open(interrupted, { ...quiet, daysInMonth: 31, quarterEnd: true });
    if (accrued) old.accrue(interrupted);
    old.discard();
    const restored = fresh(), expected = fresh();
    const tick = month.open(restored, quiet);
    tick.accrue(restored);
    expect(() => old.discard()).toThrow(/continuation/);
    expect(() => old.accrue(interrupted)).toThrow(/continuation/);
    expect(() => old.balances(0)).toThrow(/continuation/);
    expect(() => old.close(interrupted)).toThrow(/continuation/);
    tick.close(restored);
    createIndustryMonth(model).resolve(expected, quiet);
    expect(restored).toStrictEqual(expected);
  });

  it('blocks re-entry and releases scratch when a closing observer throws', () => {
    const state = fresh();
    let tick: OpenIndustryMonth;
    let interrupt = true;
    const month = createIndustryMonth(model, undefined, () => {
      if (!interrupt) return;
      interrupt = false;
      expect(() => tick.balances(0)).toThrow(/continuation/);
      expect(() => tick.close(state)).toThrow(/continuation/);
      expect(() => tick.discard()).toThrow(/continuation/);
      expect(() => month.resolve(state, quiet)).toThrow(/progress/);
      throw new Error('Interrupted observation');
    });
    tick = month.open(state, quiet);
    tick.accrue(state);
    expect(() => tick.close(state)).toThrow(/Interrupted observation/);
    expect(() => tick.close(state)).toThrow(/continuation/);
    const restored = fresh(), expected = fresh();
    month.resolve(restored, quiet);
    createIndustryMonth(model).resolve(expected, quiet);
    expect(restored).toStrictEqual(expected);
  });

  it('refuses closed slots even when the scratch arrays held a live bank last month', () => {
    const month = createIndustryMonth(model);
    const state = fresh();
    month.resolve(state, quiet);
    state.closed[3] = 0;
    state.sheet.fill(0, 3 * sheet.count);
    state.securities.fill(0, 3 * model.securitiesBuckets.length);
    const tick = month.open(state, quiet);
    tick.accrue(state);
    expect(() => tick.balances(3)).toThrow(/bank/);
    tick.close(state);
    const at = (model.count + 3) * RESULT_LINES.length;
    expect(state.results.slice(at, at + RESULT_LINES.length)).toEqual(new Float32Array(RESULT_LINES.length));
    expect(industryFailures(model, state)).toEqual([]);
  });
});
